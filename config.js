const dotenv = require('dotenv');
dotenv.config();

module.exports = {
  // Server Configuration
  server: {
    port: process.env.PORT || 3000,
    host: process.env.HOST || 'localhost'
  },

  // Authentication
  auth: {
    // Change this password for web interface access
    webPassword: process.env.WEB_PASSWORD || 'admin123',
    // API Token for accessing endpoints
    apiToken: process.env.API_TOKEN || 'your-secure-api-token-here',
    // JWT Secret for session management
    jwtSecret: process.env.JWT_SECRET || 'your-jwt-secret-key-here'
  },

  // Memory optimization for shared hosting
  memory: {
    // Node.js memory limits (in MB)
    maxOldSpaceSize: 512, // Limit to 512MB for shared hosting
    maxSemiSpaceSize: 64,  // Limit semi-space to 64MB
    // Garbage collection settings
    enableGC: true,
    gcInterval: 30000, // Force GC every 30 seconds
    // Process limits
    maxConnections: 50, // Limit concurrent connections
    maxSessions: 10 // Limit active WhatsApp sessions
  },

  // WhatsApp Configuration
  whatsapp: {
    // Session storage directory
    sessionDir: './sessions',
    // Auto reconnect settings
    autoReconnect: true,
    reconnectInterval: 15000, // 15 seconds - increased for memory efficiency
    maxReconnectAttempts: 3, // reduced to prevent memory leaks
    // QR Code timeout
    qrTimeout: 90000, // 90 seconds - reduced to save memory
    // Connection timeout
    connectionTimeout: 45000, // 45 seconds - reduced timeout
    // Additional stability settings
    keepAliveInterval: 45000, // 45 seconds - increased interval
    retryDelay: 5000, // 5 seconds delay before retry
    // Memory optimization
    cleanupInterval: 60000, // Clean up every minute
    maxMessageHistory: 100 // Limit message history to save memory
  },

  // API Configuration
  api: {
    // Rate limiting
    rateLimit: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100 // limit each IP to 100 requests per windowMs
    },
    // CORS settings
    cors: {
      origin: process.env.CORS_ORIGIN || '*',
      credentials: true
    }
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/app.log'
  },

  // File upload settings
  upload: {
    maxFileSize: 50 * 1024 * 1024, // 50MB
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'audio/mpeg', 'application/pdf']
  }
};