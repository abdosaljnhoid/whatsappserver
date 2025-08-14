const { createApp } = Vue;

createApp({
  data() {
    return {
      // Authentication
      isAuthenticated: false,
      password: '',
      loginError: '',
      isLoading: false,
      token: '',
      
      // Sessions
      sessions: {},
      qrCodes: {},
      newSessionId: '',
      isCreating: false,
      
      // Socket
      socket: null,
      
      // Notifications
      notifications: [],
      notificationId: 0,
      
      // Message Sending
      selectedSessionForMessage: '',
      messageData: {
        phoneNumber: '',
        message: ''
      },
      isSendingMessage: false,
      
      // UI State
      activeTab: 'messages',
      
      // API Documentation
      baseUrl: window.location.origin
    };
  },
  
  computed: {
    connectedSessions() {
      return Object.values(this.sessions).filter(session => session.state === 'connected').length;
    },
    
    connectedSessionsOnly() {
      const connected = {};
      Object.keys(this.sessions).forEach(sessionId => {
        if (this.sessions[sessionId].state === 'connected') {
          connected[sessionId] = this.sessions[sessionId];
        }
      });
      return connected;
    }
  },
  
  mounted() {
    this.checkAuth();
    this.initSocket();
  },
  
  methods: {
    // Authentication
    checkAuth() {
      const token = localStorage.getItem('whatsapp_token');
      if (token) {
        this.token = token;
        this.isAuthenticated = true;
        this.loadSessions();
      }
    },
    
    async login() {
      this.isLoading = true;
      this.loginError = '';
      
      try {
        const response = await fetch('/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ password: this.password })
        });
        
        const data = await response.json();
        
        if (data.success) {
          this.token = data.token;
          localStorage.setItem('whatsapp_token', data.token);
          this.isAuthenticated = true;
          this.password = '';
          this.loadSessions();
          this.showNotification('تم تسجيل الدخول بنجاح', 'success');
        } else {
          this.loginError = data.error || 'كلمة مرور خاطئة';
        }
      } catch (error) {
        this.loginError = 'خطأ في الاتصال بالخادم';
        console.error('Login error:', error);
      } finally {
        this.isLoading = false;
      }
    },
    
    logout() {
      localStorage.removeItem('whatsapp_token');
      this.isAuthenticated = false;
      this.token = '';
      this.sessions = {};
      this.qrCodes = {};
      this.showNotification('تم تسجيل الخروج', 'info');
    },
    
    // Socket.IO
    initSocket() {
      this.socket = io();
      
      this.socket.on('connect', () => {
        console.log('Connected to server');
      });
      
      this.socket.on('sessions', (sessions) => {
        this.sessions = sessions;
      });
      
      this.socket.on('sessionCreated', (data) => {
        // Add the new session to the sessions list immediately
        this.sessions[data.sessionId] = {
          sessionId: data.sessionId,
          state: data.state || 'connecting',
          info: data.info,
          lastSeen: data.lastSeen ? new Date(data.lastSeen) : new Date()
        };
        this.showNotification(`تم إنشاء الجلسة ${data.sessionId}`, 'success');
      });
      
      this.socket.on('sessionConnected', (data) => {
        if (this.sessions[data.sessionId]) {
          this.sessions[data.sessionId].state = 'connected';
          this.sessions[data.sessionId].user = data.user;
          this.sessions[data.sessionId].lastSeen = new Date();
        }
        this.qrCodes[data.sessionId] = null;
        this.showNotification(`تم اتصال الجلسة ${data.sessionId}`, 'success');
      });
      
      this.socket.on('sessionDisconnected', (data) => {
        if (this.sessions[data.sessionId]) {
          this.sessions[data.sessionId].state = 'disconnected';
          this.sessions[data.sessionId].lastSeen = new Date();
        }
        this.showNotification(`انقطع اتصال الجلسة ${data.sessionId}`, 'warning');
      });
      
      this.socket.on('sessionLoggedOut', (data) => {
        delete this.sessions[data.sessionId];
        delete this.qrCodes[data.sessionId];
        this.showNotification(`تم تسجيل خروج الجلسة ${data.sessionId}`, 'info');
      });
      
      this.socket.on('sessionRemoved', (data) => {
        delete this.sessions[data.sessionId];
        delete this.qrCodes[data.sessionId];
        this.showNotification(`تم حذف الجلسة ${data.sessionId}`, 'info');
      });
      
      this.socket.on('qrCode', (data) => {
        this.qrCodes[data.sessionId] = data.qrCode;
        if (this.sessions[data.sessionId]) {
          this.sessions[data.sessionId].state = 'connecting';
        }
      });
      
      this.socket.on('messageReceived', (data) => {
        // Handle incoming messages if needed
        console.log('Message received:', data);
      });
    },
    
    // API Calls
    async apiCall(endpoint, options = {}) {
      const defaultOptions = {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.token}`
        }
      };
      
      const response = await fetch(endpoint, { ...defaultOptions, ...options });
      
      if (response.status === 401) {
        this.logout();
        throw new Error('Unauthorized');
      }
      
      return response.json();
    },
    
    async loadSessions() {
      try {
        const data = await this.apiCall('/api/sessions');
        if (data.success) {
          this.sessions = data.sessions;
        }
      } catch (error) {
        console.error('Error loading sessions:', error);
        this.showNotification('خطأ في تحميل الجلسات', 'error');
      }
    },
    
    async createSession() {
      if (!this.newSessionId.trim()) {
        this.showNotification('يرجى إدخال معرف الجلسة', 'warning');
        return;
      }
      
      this.isCreating = true;
      
      try {
        const data = await this.apiCall('/api/sessions', {
          method: 'POST',
          body: JSON.stringify({ sessionId: this.newSessionId })
        });
        
        if (data.success) {
          this.newSessionId = '';
          // Reload sessions immediately to show the new session
          this.loadSessions();
          this.showNotification('تم إنشاء الجلسة بنجاح', 'success');
        } else {
          this.showNotification(data.error || 'خطأ في إنشاء الجلسة', 'error');
        }
      } catch (error) {
        console.error('Error creating session:', error);
        this.showNotification('خطأ في إنشاء الجلسة', 'error');
      } finally {
        this.isCreating = false;
      }
    },
    
    async deleteSession(sessionId) {
      if (!confirm(`هل أنت متأكد من حذف الجلسة ${sessionId}؟`)) {
        return;
      }
      
      try {
        const data = await this.apiCall(`/api/sessions/${sessionId}`, {
          method: 'DELETE'
        });
        
        if (data.success) {
          this.showNotification(`تم حذف الجلسة ${sessionId}`, 'success');
        } else {
          this.showNotification(data.error || 'خطأ في حذف الجلسة', 'error');
        }
      } catch (error) {
        console.error('Error deleting session:', error);
        this.showNotification('خطأ في حذف الجلسة', 'error');
      }
    },
    
    async refreshSession(sessionId) {
      try {
        const data = await this.apiCall(`/api/sessions/${sessionId}`);
        
        if (data.success) {
          this.sessions[sessionId] = data.session;
          this.showNotification(`تم تحديث الجلسة ${sessionId}`, 'success');
        } else {
          this.showNotification(data.error || 'خطأ في تحديث الجلسة', 'error');
        }
      } catch (error) {
        console.error('Error refreshing session:', error);
        this.showNotification('خطأ في تحديث الجلسة', 'error');
      }
    },
    
    async reconnectSession(sessionId) {
      try {
        // Delete and recreate session for reconnection
        await this.apiCall(`/api/sessions/${sessionId}`, {
          method: 'DELETE'
        });
        
        setTimeout(async () => {
          await this.apiCall('/api/sessions', {
            method: 'POST',
            body: JSON.stringify({ sessionId })
          });
        }, 1000);
        
        this.showNotification(`جاري إعادة اتصال الجلسة ${sessionId}`, 'info');
      } catch (error) {
        console.error('Error reconnecting session:', error);
        this.showNotification('خطأ في إعادة الاتصال', 'error');
      }
    },

    // Message Sending
    async sendMessage() {
      if (!this.selectedSessionForMessage || !this.messageData.phoneNumber || !this.messageData.message) {
        this.showNotification('يرجى ملء جميع الحقول المطلوبة', 'error');
        return;
      }
      
      this.isSendingMessage = true;
      
      try {
        // Format phone number (ensure it includes country code)
        let phoneNumber = this.messageData.phoneNumber.replace(/[^0-9]/g, '');
        if (!phoneNumber.startsWith('966') && !phoneNumber.startsWith('1') && !phoneNumber.startsWith('2')) {
          // If no country code, assume Saudi Arabia
          if (phoneNumber.startsWith('05')) {
            phoneNumber = '966' + phoneNumber.substring(1);
          } else if (phoneNumber.startsWith('5')) {
            phoneNumber = '966' + phoneNumber;
          }
        }
        
        const response = await this.apiCall(`/api/sessions/${this.selectedSessionForMessage}/send-message`, {
          method: 'POST',
          body: JSON.stringify({
            phoneNumber: phoneNumber + '@s.whatsapp.net',
            message: this.messageData.message
          })
        });
        
        if (response.success) {
          this.showNotification('تم إرسال الرسالة بنجاح', 'success');
          // Clear form
          this.messageData.phoneNumber = '';
          this.messageData.message = '';
        } else {
          throw new Error(response.error || 'فشل في إرسال الرسالة');
        }
      } catch (error) {
        console.error('Error sending message:', error);
        this.showNotification('خطأ في إرسال الرسالة: ' + error.message, 'error');
      } finally {
        this.isSendingMessage = false;
      }
    },

    // Utility methods
    getStatusColor(state) {
      switch (state) {
        case 'connected': return 'bg-green-500';
        case 'connecting': return 'bg-yellow-500 pulse';
        case 'disconnected': return 'bg-red-500';
        default: return 'bg-gray-500';
      }
    },
    
    getStatusText(state) {
      switch (state) {
        case 'connected': return 'متصل';
        case 'connecting': return 'جاري الاتصال';
        case 'disconnected': return 'منقطع';
        default: return 'غير معروف';
      }
    },
    
    getStatusBadgeClass(state) {
      switch (state) {
        case 'connected': return 'bg-green-100 text-green-800';
        case 'connecting': return 'bg-yellow-100 text-yellow-800';
        case 'disconnected': return 'bg-red-100 text-red-800';
        default: return 'bg-gray-100 text-gray-800';
      }
    },
    
    formatDate(date) {
      if (!date) return 'غير محدد';
      
      const now = new Date();
      const target = new Date(date);
      const diffMs = now - target;
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);
      
      if (diffMins < 1) return 'الآن';
      if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
      if (diffHours < 24) return `منذ ${diffHours} ساعة`;
      if (diffDays < 7) return `منذ ${diffDays} يوم`;
      
      return target.toLocaleDateString('ar-SA');
    },
    
    // Notifications
    showNotification(message, type = 'info') {
      const notification = {
        id: ++this.notificationId,
        message,
        type
      };
      
      this.notifications.push(notification);
      
      setTimeout(() => {
        this.removeNotification(notification.id);
      }, 5000);
    },
    
    removeNotification(id) {
      const index = this.notifications.findIndex(n => n.id === id);
      if (index > -1) {
        this.notifications.splice(index, 1);
      }
    },
    
    getNotificationClass(type) {
      switch (type) {
        case 'success': return 'bg-green-500';
        case 'error': return 'bg-red-500';
        case 'warning': return 'bg-yellow-500';
        case 'info': return 'bg-blue-500';
        default: return 'bg-gray-500';
      }
    },
    
    getNotificationIcon(type) {
      switch (type) {
        case 'success': return 'fas fa-check-circle';
        case 'error': return 'fas fa-exclamation-circle';
        case 'warning': return 'fas fa-exclamation-triangle';
        case 'info': return 'fas fa-info-circle';
        default: return 'fas fa-bell';
      }
    }
  }
}).mount('#app');