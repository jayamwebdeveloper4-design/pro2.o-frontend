// src/api/chatWebSocketService.js
import { io } from 'socket.io-client';

class ChatSocketIOService {
  constructor() {
    this.socket = null;
    this.listeners = new Set();
    this.userInfo = null;
    this.currentThreadId = null;
    this.currentThreadEmpId = null;
    this.watchedIp = null;
    this.status = 'disconnected'; // 'disconnected' | 'connecting' | 'connected'
  }

  getServerUrl() {
    const envUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_IMAGE_URL || window.location.origin;
    try {
      const parsed = new URL(envUrl);
      return `${parsed.protocol}//${parsed.host}`;
    } catch (e) {
      return 'http://localhost:3014';
    }
  }

  setStatus(status) {
    if (this.status !== status) {
      this.status = status;
      this.emit({ type: 'status_change', status });
    }
  }

  getStatus() {
    return this.status;
  }

  isConnected() {
    return Boolean(this.socket && this.socket.connected);
  }

  connect(userInfo = null) {
    if (userInfo) {
      this.userInfo = userInfo;
    }

    if (this.socket && this.socket.connected) {
      if (this.userInfo) {
        this.socket.emit('auth', {
          userId: this.userInfo.userId || this.userInfo.employeeId || this.userInfo.id,
          role: this.userInfo.role || 'Admin',
          name: this.userInfo.name || ''
        });
      }
      return;
    }

    if (this.socket) {
      return;
    }

    const serverUrl = this.getServerUrl();
    this.setStatus('connecting');
    console.log('[Socket.IO] Connecting to server:', serverUrl);

    try {
      this.socket = io(serverUrl, {
        transports: ['polling', 'websocket'],
        upgrade: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 10000,
        withCredentials: true
      });

      this.socket.on('connect', () => {
        const transport = this.socket.io?.engine?.transport?.name || 'unknown';
        console.log(`%c🟢 [WebSocket / Socket.IO] Connected successfully via WebSocket (transport: ${transport}, id: ${this.socket.id})`, 'color: #00a884; font-weight: bold;');
        this.setStatus('connected');

        if (this.userInfo) {
          this.socket.emit('auth', {
            userId: this.userInfo.userId || this.userInfo.employeeId || this.userInfo.id,
            role: this.userInfo.role || 'Admin',
            name: this.userInfo.name || ''
          });
        }

        if (this.currentThreadId) {
          this.socket.emit('join_thread', {
            requestId: this.currentThreadId,
            employeeId: this.currentThreadEmpId
          });
        }

        if (this.currentProjectId) {
          this.socket.emit('join_project_chat', {
            projectId: this.currentProjectId
          });
        }

        if (this.watchedIp) {
          this.socket.emit('watch_ip', { ipAddress: this.watchedIp });
        }
      });

      if (this.socket.io?.engine) {
        this.socket.io.engine.on('upgrade', (transport) => {
          console.log(`%c⚡ [WebSocket / Socket.IO] Transport upgraded to pure WebSocket: ${transport.name}`, 'color: #00a884; font-weight: bold;');
        });
      }

      this.socket.on('disconnect', (reason) => {
        console.log('[Socket.IO] Disconnected:', reason);
        this.setStatus('disconnected');
      });

      this.socket.on('connect_error', (error) => {
        console.warn('[Socket.IO] Connection error:', error?.message);
        this.setStatus('disconnected');
      });

      this.socket.on('new_message', (data) => {
        console.log('%c📩 [WebSocket / Socket.IO] Message received successfully via WebSocket:', 'color: #53bdeb; font-weight: bold;', data);
        this.emit({ type: 'new_message', ...data });
      });

      this.socket.on('project_chat_message', (data) => {
        console.log('%c📩 [WebSocket / Socket.IO] Real-time Project Chat message received:', 'color: #00a884; font-weight: bold;', data);
        this.emit({ type: 'project_chat_message', ...data });
      });

      this.socket.on('project_chat_typing', (data) => {
        this.emit({ type: 'project_chat_typing', ...data });
      });

      this.socket.on('project_chat_seen', (data) => {
        console.log('%c👀 [WebSocket / Socket.IO] Project Chat Seen event received:', 'color: #53bdeb; font-weight: bold;', data);
        this.emit({ type: 'project_chat_seen', ...data });
      });

      this.socket.on('user_presence_change', (data) => {
        console.log('%c🟢 [WebSocket / Socket.IO] User presence change:', 'color: #00a884; font-weight: bold;', data);
        this.emit({ type: 'user_presence_change', ...data });
      });

      this.socket.on('messages_seen', (data) => {
        this.emit({ type: 'messages_seen', ...data });
      });

      this.socket.on('messages_deleted', (data) => {
        console.log('%c🗑️ [WebSocket / Socket.IO] Messages deleted event received via WebSocket:', 'color: #ea4335; font-weight: bold;', data);
        this.emit({ type: 'messages_deleted', ...data });
      });

      this.socket.on('project_messages_deleted', (data) => {
        console.log('%c🗑️ [WebSocket / Socket.IO] Project messages deleted event received via WebSocket:', 'color: #ea4335; font-weight: bold;', data);
        this.emit({ type: 'project_messages_deleted', ...data });
      });

      this.socket.on('typing', (data) => {
        this.emit({ type: 'typing', ...data });
      });

      this.socket.on('system_refresh_request', (data) => {
        console.log('%c🚀 [WebSocket / Socket.IO] System Refresh Request received:', 'color: #00a884; font-weight: bold;', data);
        this.emit({ type: 'system_refresh_request', ...data });
        window.dispatchEvent(new CustomEvent('app-update-available', { detail: data }));
      });

      this.socket.on('allowed_ips_changed', (data) => {
        console.log('%c🌐 [WebSocket / Socket.IO] Allowed IPs changed event received:', 'color: #00a884; font-weight: bold;', data);
        this.emit({ type: 'allowed_ips_changed', ...data });
      });

      this.socket.on('ip_status_changed', (data) => {
        console.log('%c🌐 [WebSocket / Socket.IO] IP status changed event received:', 'color: #00a884; font-weight: bold;', data);
        this.emit({ type: 'ip_status_changed', ...data });
      });
    } catch (err) {
      console.warn('[Socket.IO] Init error:', err);
      this.setStatus('disconnected');
    }
  }

  broadcastSystemRefresh(message = '') {
    if (!this.socket || !this.socket.connected) {
      this.connect();
    }
    if (this.socket) {
      this.socket.emit('system_broadcast_refresh', {
        message: message || 'A new update has been deployed. Please refresh your browser to get the latest version.'
      });
      return true;
    }
    return false;
  }

  watchIp(ipAddress) {
    if (!ipAddress) return;
    this.watchedIp = String(ipAddress).trim();
    if (!this.socket || !this.socket.connected) {
      this.connect();
    } else {
      this.socket.emit('watch_ip', { ipAddress: this.watchedIp });
    }
  }

  unwatchIp(ipAddress = null) {
    const ip = ipAddress || this.watchedIp;
    if (this.socket && this.socket.connected && ip) {
      this.socket.emit('unwatch_ip', { ipAddress: ip });
    }
    if (!ipAddress || this.watchedIp === ipAddress) {
      this.watchedIp = null;
    }
  }

  joinProjectChat(projectId) {
    this.currentProjectId = projectId;
    if (this.socket && this.socket.connected && projectId) {
      this.socket.emit('join_project_chat', { projectId });
    }
  }

  leaveProjectChat() {
    if (this.currentProjectId && this.socket && this.socket.connected) {
      this.socket.emit('leave_project_chat', { projectId: this.currentProjectId });
    }
    this.currentProjectId = null;
  }

  sendProjectMessage(payload, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        return reject(new Error('Socket.IO is not connected'));
      }

      const tempId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`;
      const timer = setTimeout(() => {
        reject(new Error('Socket.IO message send timeout'));
      }, timeoutMs);

      this.socket.emit('send_project_message', { ...payload, tempId }, (res) => {
        clearTimeout(timer);
        if (res && res.success) {
          resolve(res);
        } else {
          reject(new Error(res?.message || 'Failed to send message'));
        }
      });
    });
  }

  sendProjectTyping({ projectId, threadId, isTyping, senderName }) {
    if (this.socket && this.socket.connected && projectId) {
      this.socket.emit('send_project_typing', { projectId, threadId, isTyping, senderName });
    }
  }

  joinThread(requestId, employeeId = null) {
    this.currentThreadId = requestId;
    this.currentThreadEmpId = employeeId;
    if (this.socket && this.socket.connected && requestId) {
      this.socket.emit('join_thread', { requestId, employeeId });
    }
  }

  leaveThread() {
    if (this.currentThreadId && this.socket && this.socket.connected) {
      this.socket.emit('leave_thread', { requestId: this.currentThreadId });
    }
    this.currentThreadId = null;
    this.currentThreadEmpId = null;
  }

  markSeen(requestId, role, employeeId, employeeName, requestIds = [], targetEmployeeId = null, targetEmployeeName = null) {
    if (this.socket && this.socket.connected && (requestId || (requestIds && requestIds.length > 0))) {
      this.socket.emit('mark_seen', {
        requestId,
        role,
        employeeId,
        employeeName,
        requestIds,
        targetEmployeeId,
        targetEmployeeName
      });
    }
  }

  markProjectChatSeen({ projectId, threadId, userId, name }) {
    if (this.socket && this.socket.connected && projectId) {
      this.socket.emit('mark_project_chat_seen', { projectId, threadId, userId, name });
    }
  }

  sendTyping(requestId, isTyping, senderName) {
    if (this.socket && this.socket.connected && requestId) {
      this.socket.emit('typing', { requestId, isTyping, senderName });
    }
  }

  deleteMessages({ requestId, communicationIds, employeeId, employeeName }) {
    if (this.socket && this.socket.connected && communicationIds && communicationIds.length > 0) {
      this.socket.emit('delete_messages', { requestId, communicationIds, employeeId, employeeName });
    }
  }

  deleteProjectMessages({ projectId, messageIds, userId, name }) {
    if (this.socket && this.socket.connected && messageIds && messageIds.length > 0) {
      this.socket.emit('delete_project_messages', { projectId, messageIds, userId, name });
    }
  }

  /**
   * Send message over Socket.IO with automatic timeout.
   * If socket is not connected or timeout expires, rejects so caller can seamlessly fall back to HTTP!
   */
  sendMessage({ requestId, message, senderRole, senderName, targetEmployeeId, targetEmployeeName }, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        return reject(new Error('Socket.IO is not connected'));
      }

      const tempId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      console.log('%c🚀 [WebSocket / Socket.IO] Sending message via WebSocket...', 'color: #008069; font-weight: bold;', {
        recipient: targetEmployeeName,
        message: message?.slice(0, 50)
      });

      const timer = setTimeout(() => {
        reject(new Error('Socket.IO message send timeout'));
      }, timeoutMs);

      this.socket.emit('send_message', {
        tempId,
        requestId,
        message,
        senderRole,
        senderName,
        targetEmployeeId,
        targetEmployeeName
      }, (res) => {
        clearTimeout(timer);
        if (res && res.success) {
          console.log('%c✅ [WebSocket / Socket.IO] Message sent successfully via WebSocket!', 'color: #00a884; font-weight: bold;', res);
          resolve(res);
        } else {
          console.warn('[WebSocket / Socket.IO] Message send error response:', res);
          reject(new Error(res?.message || 'Failed to send message'));
        }
      });
    });
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  emit(event) {
    this.listeners.forEach((cb) => {
      try {
        cb(event);
      } catch (err) {
        console.error('[Socket.IO] Listener error:', err);
      }
    });
  }
}

// Export singleton instance (matching previous export interface)
export const chatWebSocketService = new ChatSocketIOService();
export default chatWebSocketService;
