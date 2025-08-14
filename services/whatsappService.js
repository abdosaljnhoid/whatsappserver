const { makeWASocket, DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const fs = require('fs-extra');
const path = require('path');
const QRCode = require('qrcode');
const pino = require('pino');
const config = require('../config');
const EventEmitter = require('events');

class WhatsAppService extends EventEmitter {
  constructor() {
    super();
    this.sessions = new Map();
    this.qrCodes = new Map();
    this.reconnectAttempts = new Map();
    this.logger = pino({ level: config.logging.level });
    
    // Memory optimization settings
    this.maxSessions = config.memory?.maxSessions || 10;
    this.maxConnections = config.memory?.maxConnections || 50;
    
    // Start cleanup interval
    this.startCleanupInterval();
  }
  
  startCleanupInterval() {
    // Clean up inactive sessions and memory every minute
    setInterval(() => {
      this.cleanupInactiveSessions();
      this.cleanupMemory();
    }, config.whatsapp?.cleanupInterval || 60000);
  }
  
  cleanupInactiveSessions() {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      // Remove sessions that have been disconnected for more than 10 minutes
      if (session.state === 'disconnected' && 
          session.lastActivity && 
          (now - session.lastActivity) > 600000) {
        this.logger.info(`Cleaning up inactive session: ${sessionId}`);
        this.removeSession(sessionId);
      }
    }
  }
  
  cleanupMemory() {
    // Force garbage collection if available
    if (global.gc && this.sessions.size > 5) {
      global.gc();
      this.logger.info('Memory cleanup performed for WhatsApp service');
    }
  }

  async initializeService() {
    try {
      this.logger.info('Initializing WhatsApp service...');
      await this.restoreExistingSessions();
      this.logger.info('WhatsApp service initialized successfully');
    } catch (error) {
      this.logger.error('Error initializing WhatsApp service:', error);
    }
  }

  async restoreExistingSessions() {
    try {
      const sessionDir = config.whatsapp.sessionDir;
      
      if (!await fs.pathExists(sessionDir)) {
        this.logger.info('No session directory found, skipping session restoration');
        return;
      }

      const sessionFolders = await fs.readdir(sessionDir);
      const validSessions = [];

      for (const sessionId of sessionFolders) {
        const sessionPath = path.join(sessionDir, sessionId);
        const credsPath = path.join(sessionPath, 'creds.json');
        
        // Check if it's a directory and has credentials file
        const stat = await fs.stat(sessionPath);
        if (stat.isDirectory() && await fs.pathExists(credsPath)) {
          validSessions.push(sessionId);
        }
      }

      if (validSessions.length === 0) {
        this.logger.info('No valid sessions found to restore');
        return;
      }

      this.logger.info(`Found ${validSessions.length} sessions to restore: ${validSessions.join(', ')}`);

      // Restore sessions one by one with delay to avoid overwhelming
      for (const sessionId of validSessions) {
        try {
          this.logger.info(`Restoring session: ${sessionId}`);
          await this.createSession(sessionId);
          
          // Add delay between session restorations
          await new Promise(resolve => setTimeout(resolve, 2000));
        } catch (error) {
          this.logger.error(`Failed to restore session ${sessionId}:`, error.message);
        }
      }

      this.logger.info('Session restoration completed');
    } catch (error) {
      this.logger.error('Error during session restoration:', error);
    }
  }

  async createSession(sessionId) {
    try {
      if (this.sessions.has(sessionId)) {
        throw new Error('Session already exists');
      }
      
      // Check if we've reached the maximum number of sessions
      if (this.sessions.size >= this.maxSessions) {
        throw new Error(`Maximum number of sessions (${this.maxSessions}) reached. Please remove inactive sessions first.`);
      }

      const sessionDir = path.join(config.whatsapp.sessionDir, sessionId);
      await fs.ensureDir(sessionDir);

      const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
      const { version, isLatest } = await fetchLatestBaileysVersion();

      const socket = makeWASocket({
        version,
        logger: this.logger,
        printQRInTerminal: false,
        auth: state,
        connectTimeoutMs: config.whatsapp.connectionTimeout,
        defaultQueryTimeoutMs: config.whatsapp.connectionTimeout,
        keepAliveIntervalMs: config.whatsapp.keepAliveInterval,
        emitOwnEvents: true,
        markOnlineOnConnect: true,
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
        patchMessageBeforeSending: (message) => {
          const requiresPatch = !!(message.buttonsMessage || message.templateMessage || message.listMessage);
          if (requiresPatch) {
            message = { viewOnceMessage: { message: { messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} }, ...message } } };
          }
          return message;
        },
        browser: ['WhatsApp Web API', 'Chrome', '1.0.0'],
        retryRequestDelayMs: config.whatsapp.retryDelay
      });

      this.setupSocketEvents(socket, sessionId, saveCreds);
      this.sessions.set(sessionId, {
        socket,
        state: 'connecting',
        info: null,
        lastSeen: new Date(),
        createdAt: new Date()
      });

      this.reconnectAttempts.set(sessionId, 0);
      
      // Save session metadata
      await this.saveSessionMetadata(sessionId);
      
      this.logger.info(`Session ${sessionId} created`);
      // Emit with full session data
      const sessionData = this.sessions.get(sessionId);
      this.emit('sessionCreated', { 
        sessionId, 
        state: sessionData.state,
        info: sessionData.info,
        lastSeen: sessionData.lastSeen
      });
      
      return { success: true, sessionId };
    } catch (error) {
      this.logger.error(`Error creating session ${sessionId}:`, error);
      throw error;
    }
  }

  async saveSessionMetadata(sessionId) {
    try {
      const sessionData = this.sessions.get(sessionId);
      if (!sessionData) return;

      const metadata = {
        sessionId,
        createdAt: sessionData.createdAt || new Date(),
        lastSeen: sessionData.lastSeen,
        state: sessionData.state
      };

      const metadataPath = path.join(config.whatsapp.sessionDir, sessionId, 'metadata.json');
      await fs.writeJson(metadataPath, metadata, { spaces: 2 });
    } catch (error) {
      this.logger.error(`Error saving metadata for session ${sessionId}:`, error);
    }
  }

  setupSocketEvents(socket, sessionId, saveCreds) {
    socket.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      if (qr) {
        try {
          const qrCode = await QRCode.toDataURL(qr);
          this.qrCodes.set(sessionId, qrCode);
          this.emit('qrCode', { sessionId, qrCode });
          this.logger.info(`QR Code generated for session ${sessionId}`);
        } catch (error) {
          this.logger.error(`Error generating QR code for session ${sessionId}:`, error);
        }
      }

      if (connection === 'close') {
        const disconnectReason = lastDisconnect?.error?.output?.statusCode;
        const errorMessage = lastDisconnect?.error?.message || 'Unknown error';
        
        this.logger.info(`Session ${sessionId} disconnected. Reason: ${disconnectReason}, Message: ${errorMessage}`);
        
        const shouldReconnect = disconnectReason !== DisconnectReason.loggedOut && 
                               disconnectReason !== DisconnectReason.badSession;
        
        if (shouldReconnect && config.whatsapp.autoReconnect) {
          const attempts = this.reconnectAttempts.get(sessionId) || 0;
          
          if (attempts < config.whatsapp.maxReconnectAttempts) {
            this.reconnectAttempts.set(sessionId, attempts + 1);
            this.logger.info(`Reconnecting session ${sessionId}, attempt ${attempts + 1}/${config.whatsapp.maxReconnectAttempts}`);
            this.updateSessionState(sessionId, 'reconnecting');
            
            setTimeout(() => {
              this.reconnectSession(sessionId);
            }, config.whatsapp.reconnectInterval);
          } else {
            this.logger.error(`Max reconnection attempts (${config.whatsapp.maxReconnectAttempts}) reached for session ${sessionId}`);
            this.updateSessionState(sessionId, 'disconnected');
            this.emit('sessionDisconnected', { sessionId, reason: 'max_attempts_reached', error: errorMessage });
          }
        } else {
          const reason = disconnectReason === DisconnectReason.loggedOut ? 'logged_out' : 'bad_session';
          this.logger.info(`Session ${sessionId} ${reason}`);
          this.removeSession(sessionId);
          this.emit('sessionLoggedOut', { sessionId, reason });
        }
      } else if (connection === 'open') {
        this.reconnectAttempts.set(sessionId, 0);
        this.qrCodes.delete(sessionId);
        this.updateSessionState(sessionId, 'connected', socket.user);
        this.emit('sessionConnected', { sessionId, user: socket.user });
        this.logger.info(`Session ${sessionId} connected as ${socket.user?.name || socket.user?.id || 'Unknown'}`);
      }
    });

    socket.ev.on('creds.update', saveCreds);

    socket.ev.on('messages.upsert', (messageUpdate) => {
      this.emit('messageReceived', { sessionId, messages: messageUpdate.messages });
    });

    socket.ev.on('presence.update', (presenceUpdate) => {
      this.emit('presenceUpdate', { sessionId, presence: presenceUpdate });
    });
  }

  async reconnectSession(sessionId) {
    try {
      const sessionData = this.sessions.get(sessionId);
      if (!sessionData) return;

      this.logger.info(`Attempting to reconnect session ${sessionId}...`);
      
      // Close existing socket gracefully
      if (sessionData.socket) {
        try {
          sessionData.socket.end();
        } catch (e) {
          this.logger.warn(`Error closing socket for ${sessionId}:`, e.message);
        }
      }

      // Remove from sessions map
      this.sessions.delete(sessionId);
      
      // Wait before reconnecting to avoid rapid reconnection
      await new Promise(resolve => setTimeout(resolve, config.whatsapp.retryDelay));

      // Create new session
      await this.createSession(sessionId);
      this.logger.info(`Session ${sessionId} reconnected successfully`);
    } catch (error) {
      this.logger.error(`Error reconnecting session ${sessionId}:`, error.message);
      // Update session state to show error
      this.updateSessionState(sessionId, 'error');
    }
  }

  updateSessionState(sessionId, state, info = null) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.state = state;
      session.lastSeen = new Date();
      session.lastActivity = Date.now(); // Track last activity for cleanup
      if (info) session.info = info;
      
      // Save updated metadata
      this.saveSessionMetadata(sessionId).catch(error => {
        this.logger.error(`Error updating metadata for session ${sessionId}:`, error);
      });
    }
  }

  async removeSession(sessionId) {
    try {
      const session = this.sessions.get(sessionId);
      if (session && session.socket) {
        session.socket.end();
      }
      
      this.sessions.delete(sessionId);
      this.qrCodes.delete(sessionId);
      this.reconnectAttempts.delete(sessionId);
      
      // Remove session files
      const sessionDir = path.join(config.whatsapp.sessionDir, sessionId);
      if (await fs.pathExists(sessionDir)) {
        await fs.remove(sessionDir);
      }
      
      this.logger.info(`Session ${sessionId} removed`);
      this.emit('sessionRemoved', { sessionId });
      
      return { success: true };
    } catch (error) {
      this.logger.error(`Error removing session ${sessionId}:`, error);
      throw error;
    }
  }

  getSession(sessionId) {
    return this.sessions.get(sessionId);
  }

  getAllSessions() {
    const sessions = {};
    for (const [id, session] of this.sessions) {
      sessions[id] = {
        state: session.state,
        info: session.info,
        lastSeen: session.lastSeen,
        user: session.socket?.user || null
      };
    }
    return sessions;
  }

  getQRCode(sessionId) {
    return this.qrCodes.get(sessionId);
  }

  async sendMessage(sessionId, to, message, options = {}) {
    try {
      const session = this.sessions.get(sessionId);
      if (!session || session.state !== 'connected') {
        throw new Error('Session not connected');
      }

      const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`;
      const result = await session.socket.sendMessage(jid, message, options);
      
      this.logger.info(`Message sent from session ${sessionId} to ${jid}`);
      return result;
    } catch (error) {
      this.logger.error(`Error sending message from session ${sessionId}:`, error);
      throw error;
    }
  }


}

module.exports = WhatsAppService;