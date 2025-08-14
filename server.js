const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const config = require('./config');
const WhatsAppService = require('./services/whatsappService');

// Memory optimization for shared hosting
if (config.memory && config.memory.enableGC) {
  // Force garbage collection periodically
  setInterval(() => {
    if (global.gc) {
      global.gc();
      console.log('Memory cleanup performed');
    }
  }, config.memory.gcInterval || 30000);
}

// Monitor memory usage
setInterval(() => {
  const memUsage = process.memoryUsage();
  const memUsageMB = {
    rss: Math.round(memUsage.rss / 1024 / 1024),
    heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
    heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
    external: Math.round(memUsage.external / 1024 / 1024)
  };
  
  // Log memory usage if it's high
  if (memUsageMB.heapUsed > 400) {
    console.warn('High memory usage detected:', memUsageMB);
  }
}, 60000); // Check every minute

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: config.api.cors
});

// Initialize WhatsApp service
const whatsappService = new WhatsAppService();

// Middleware
app.use(cors(config.api.cors));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// File upload configuration
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxFileSize },
  fileFilter: (req, file, cb) => {
    if (config.upload.allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('File type not allowed'), false);
    }
  }
});

// Authentication middleware for API
const authenticateAPI = (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || token !== config.auth.apiToken) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  next();
};

// Authentication middleware for web interface
const authenticateWeb = (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  try {
    jwt.verify(token, config.auth.jwtSecret);
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Web login endpoint
app.post('/login', async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password || password !== config.auth.webPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    
    const token = jwt.sign({ authenticated: true }, config.auth.jwtSecret, { expiresIn: '24h' });
    res.json({ success: true, token });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Routes

// Get all sessions
app.get('/api/sessions', authenticateWeb, (req, res) => {
  try {
    const sessions = whatsappService.getAllSessions();
    res.json({ success: true, sessions });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new session
app.post('/api/sessions', authenticateWeb, async (req, res) => {
  try {
    const { sessionId } = req.body;
    
    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }
    
    const result = await whatsappService.createSession(sessionId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get session status
app.get('/api/sessions/:sessionId', authenticateWeb, (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = whatsappService.getSession(sessionId);
    
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    res.json({
      success: true,
      session: {
        id: sessionId,
        state: session.state,
        info: session.info,
        lastSeen: session.lastSeen,
        user: session.socket?.user || null
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get QR code for session
app.get('/api/sessions/:sessionId/qr', authenticateWeb, (req, res) => {
  try {
    const { sessionId } = req.params;
    const qrCode = whatsappService.getQRCode(sessionId);
    
    if (!qrCode) {
      return res.status(404).json({ error: 'QR code not available' });
    }
    
    res.json({ success: true, qrCode });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete session
app.delete('/api/sessions/:sessionId', authenticateWeb, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const result = await whatsappService.removeSession(sessionId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message
app.post('/api/sessions/:sessionId/send', authenticateWeb, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { to, message, type = 'text' } = req.body;
    
    if (!to || !message) {
      return res.status(400).json({ error: 'Recipient and message are required' });
    }
    
    let messageContent;
    
    switch (type) {
      case 'text':
        messageContent = { text: message };
        break;
      case 'image':
        messageContent = { image: { url: message }, caption: req.body.caption || '' };
        break;
      case 'video':
        messageContent = { video: { url: message }, caption: req.body.caption || '' };
        break;
      case 'audio':
        messageContent = { audio: { url: message }, mimetype: 'audio/mp4' };
        break;
      case 'document':
        messageContent = { document: { url: message }, fileName: req.body.fileName || 'document' };
        break;
      default:
        messageContent = { text: message };
    }
    
    const result = await whatsappService.sendMessage(sessionId, to, messageContent);
    res.json({ success: true, messageId: result.key.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send simple message (for frontend interface)
app.post('/api/sessions/:sessionId/send-message', authenticateWeb, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { phoneNumber, message } = req.body;
    
    if (!phoneNumber || !message) {
      return res.status(400).json({ error: 'Phone number and message are required' });
    }
    
    // Validate session exists and is connected
    const session = whatsappService.getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    if (session.state !== 'connected') {
      return res.status(400).json({ error: 'Session is not connected' });
    }
    
    const messageContent = { text: message };
    const result = await whatsappService.sendMessage(sessionId, phoneNumber, messageContent);
    
    res.json({ 
      success: true, 
      messageId: result.key.id,
      timestamp: result.messageTimestamp
    });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ error: error.message });
  }
});

// Send media file
app.post('/api/sessions/:sessionId/send-media', authenticateWeb, upload.single('file'), async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { to, caption = '' } = req.body;
    const file = req.file;
    
    if (!to || !file) {
      return res.status(400).json({ error: 'Recipient and file are required' });
    }
    
    let messageContent;
    
    if (file.mimetype.startsWith('image/')) {
      messageContent = { image: file.buffer, caption };
    } else if (file.mimetype.startsWith('video/')) {
      messageContent = { video: file.buffer, caption };
    } else if (file.mimetype.startsWith('audio/')) {
      messageContent = { audio: file.buffer, mimetype: file.mimetype };
    } else {
      messageContent = { document: file.buffer, fileName: file.originalname, mimetype: file.mimetype };
    }
    
    const result = await whatsappService.sendMessage(sessionId, to, messageContent);
    res.json({ success: true, messageId: result.key.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



// Web interface routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Socket.IO for real-time updates
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  // Send current sessions to new client
  socket.emit('sessions', whatsappService.getAllSessions());
  
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// WhatsApp service event listeners
whatsappService.on('sessionCreated', (data) => {
  io.emit('sessionCreated', data);
  // Send updated sessions list to all clients
  io.emit('sessions', whatsappService.getAllSessions());
});

whatsappService.on('sessionConnected', (data) => {
  io.emit('sessionConnected', data);
});

whatsappService.on('sessionDisconnected', (data) => {
  io.emit('sessionDisconnected', data);
});

whatsappService.on('sessionLoggedOut', (data) => {
  io.emit('sessionLoggedOut', data);
  // Send updated sessions list to all clients
  io.emit('sessions', whatsappService.getAllSessions());
});

whatsappService.on('sessionRemoved', (data) => {
  io.emit('sessionRemoved', data);
  // Send updated sessions list to all clients
  io.emit('sessions', whatsappService.getAllSessions());
});

whatsappService.on('qrCode', (data) => {
  io.emit('qrCode', data);
});

whatsappService.on('messageReceived', (data) => {
  io.emit('messageReceived', data);
});

// Error handling
app.use((error, req, res, next) => {
  console.error('Error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// Ensure required directories exist
fs.ensureDirSync(config.whatsapp.sessionDir);
fs.ensureDirSync(path.dirname(config.logging.file));

// Start server
server.listen(config.server.port, config.server.host, async () => {
  console.log(`🚀 WhatsApp Baileys Server running on http://${config.server.host}:${config.server.port}`);
  console.log(`📱 Web Interface: http://${config.server.host}:${config.server.port}`);
  console.log(`🔑 API Token: ${config.auth.apiToken}`);
  console.log(`🔒 Web Password: ${config.auth.webPassword}`);
  
  // Initialize WhatsApp service and restore existing sessions
  console.log('🔄 Initializing WhatsApp service and restoring sessions...');
  await whatsappService.initializeService();
  console.log('✅ WhatsApp service initialization completed');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

module.exports = { app, server, whatsappService };