// API Client for Behavioral Authentication Backend
class APIClient {
  constructor() {
    this.baseURL = 'http://localhost:8000';
    this.userId = null;
    this.sessionId = null;
    this.loadConfig();
  }

  async loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['apiBaseURL', 'userId', 'sessionId'], (result) => {
        if (result.apiBaseURL) {
          this.baseURL = result.apiBaseURL;
        }
        if (result.userId) {
          this.userId = result.userId;
        }
        if (result.sessionId) {
          this.sessionId = result.sessionId;
        }
        resolve();
      });
    });
  }

  async saveConfig() {
    return new Promise((resolve) => {
      chrome.storage.local.set({
        apiBaseURL: this.baseURL,
        userId: this.userId,
        sessionId: this.sessionId
      }, resolve);
    });
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const defaultOptions = {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const config = {
      ...defaultOptions,
      ...options,
      headers: {
        ...defaultOptions.headers,
        ...options.headers,
      },
    };

    if (config.body && typeof config.body === 'object') {
      config.body = JSON.stringify(config.body);
    }

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API Error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      return { success: true, data };
    } catch (error) {
      console.error(`[API] Request failed: ${endpoint}`, error);
      return { success: false, error: error.message };
    }
  }

  async checkHealth() {
    return this.request('/health');
  }

  async login(userName = 'Extension User') {
    const result = await this.request('/api/login', {
      method: 'POST',
      body: { name: userName },
    });

    if (result.success) {
      this.userId = result.data.user_id;
      this.sessionId = result.data.session_id;
      await this.saveConfig();
      console.log('[API] Logged in:', { userId: this.userId, sessionId: this.sessionId });
    }

    return result;
  }

  async ensureSession() {
    if (!this.userId || !this.sessionId) {
      console.log('[API] No session found, logging in...');
      const loginResult = await this.login();
      if (!loginResult.success) {
        return false;
      }
    }
    return true;
  }

  async ingestBehavior(behaviorData) {
    const hasSession = await this.ensureSession();
    if (!hasSession) {
      return { success: false, error: 'Failed to establish session' };
    }

    const typing = behaviorData.typing || [];
    const mouse = behaviorData.mouse || [];

    let avgHold = 0;
    let avgFlight = 0;
    if (typing.length > 0) {
      const intervals = typing.map(t => t.interval || 0).filter(i => i > 0);
      if (intervals.length > 0) {
        avgFlight = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      }
      avgHold = avgFlight * 0.6;
    }

    let avgSpeed = 0;
    let avgIdleTime = 0;
    if (mouse.length > 0) {
      const speeds = mouse.map(m => m.speed || 0).filter(s => s > 0);
      if (speeds.length > 0) {
        avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
      }
    }

    const timestamps = behaviorData.timestamps || [];
    if (timestamps.length > 1) {
      const timeDiffs = [];
      for (let i = 1; i < timestamps.length; i++) {
        const diff = timestamps[i].timestamp - timestamps[i - 1].timestamp;
        if (diff > 100) {
          timeDiffs.push(diff);
        }
      }
      if (timeDiffs.length > 0) {
        avgIdleTime = timeDiffs.reduce((a, b) => a + b, 0) / timeDiffs.length;
      }
    }

    const deviceInfo = behaviorData.deviceInfo || {};
    const payload = {
      user_id: this.userId,
      session_id: this.sessionId,
      typing: {
        avg_hold: avgHold,
        avg_flight: avgFlight,
        variance: this.calculateVariance(typing.map(t => t.interval || 0))
      },
      mouse: {
        speed: avgSpeed,
        idle_time: avgIdleTime,
        clicks: timestamps.filter(t => t.type === 'click').length
      },
      device: {
        screen_resolution: deviceInfo.screenResolution || '',
        timezone: deviceInfo.timezone || '',
        language: deviceInfo.language || '',
        platform: deviceInfo.platform || ''
      },
      context: {
        url: behaviorData.url || '',
        timestamp: new Date().toISOString()
      }
    };

    const result = await this.request('/api/ingest', {
      method: 'POST',
      body: payload,
    });

    if (result.success) {
      console.log('[API] Behavior ingested:', result.data);
      return {
        success: true,
        trustScore: result.data.trust_score,
        action: result.data.action,
        data: result.data
      };
    }

    return result;
  }

  calculateVariance(values) {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    return squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
  }
}

// Background Service Worker for Behavioral Authentication
class AuthenticationManager {
    constructor() {
      this.sessions = new Map();
      this.anomalyLog = [];
      this.apiClient = null;
      this.init();
    }
  
    init() {
      // Listen for messages from content scripts
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        this.handleMessage(request, sender, sendResponse);
        return true;
      });
  
      // Monitor tab changes
      chrome.tabs.onActivated.addListener((activeInfo) => {
        this.handleTabChange(activeInfo);
      });
  
      // Setup periodic cleanup
      chrome.alarms.create('cleanup', { periodInMinutes: 30 });
      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === 'cleanup') {
          this.cleanupOldSessions();
        }
      });
  
      // Initialize API client
      this.apiClient = new APIClient();
      // Check backend health on startup
      this.checkBackendHealth();

      console.log('[Background] Behavioral Authentication Manager initialized');
    }

    async checkBackendHealth() {
      if (!this.apiClient) return;
      
      try {
        const result = await this.apiClient.checkHealth();
        if (result.success) {
          console.log('[Background] Backend is healthy:', result.data);
        } else {
          console.warn('[Background] Backend health check failed:', result.error);
        }
      } catch (error) {
        console.warn('[Background] Backend not reachable:', error.message);
      }
    }
  
    handleMessage(request, sender, sendResponse) {
      switch (request.type) {
        case 'ANOMALY_DETECTED':
          this.logAnomaly(request.data, sender.tab);
          sendResponse({ status: 'logged' });
          break;
          
        case 'SECURITY_BREACH':
          this.handleSecurityBreach(request.data, sender.tab);
          sendResponse({ status: 'breach_recorded' });
          break;
          
        case 'UPDATE_PROFILE':
          this.updateSessionProfile(sender.tab.id, request.data);
          sendResponse({ status: 'updated' });
          break;
          
        case 'SEND_TO_BACKEND':
          this.sendToBackend(request.data, sender.tab).then(result => {
            sendResponse({ status: 'sent', result });
          });
          return true; // Async response
          
        case 'GET_STATS':
          this.getStatistics().then(stats => sendResponse(stats));
          return true;
          
        case 'INIT_BACKEND':
          this.initializeBackend().then(result => {
            sendResponse(result);
          });
          return true;
      }
    }

    async sendToBackend(behaviorData, tab) {
      if (!this.apiClient) {
        console.warn('[Background] API client not available');
        return { success: false, error: 'API client not initialized' };
      }

      try {
        const result = await this.apiClient.ingestBehavior(behaviorData);
        
        if (result.success) {
          // Update session with backend response
          const session = this.sessions.get(tab?.id);
          if (session) {
            session.backendTrustScore = result.trustScore;
            session.backendAction = result.action;
            session.lastBackendUpdate = Date.now();
          }

          // If backend detects anomaly, flag it locally too
          if (result.action === 'lock' || result.action === 'step_up') {
            console.warn('[Background] Backend detected anomaly:', result);
            // Could trigger additional security measures here
          }

          return result;
        } else {
          console.error('[Background] Failed to send to backend:', result.error);
          return result;
        }
      } catch (error) {
        console.error('[Background] Error sending to backend:', error);
        return { success: false, error: error.message };
      }
    }

    async initializeBackend() {
      if (!this.apiClient) {
        return { success: false, error: 'API client not available' };
      }

      try {
        // Check health first
        const healthResult = await this.apiClient.checkHealth();
        if (!healthResult.success) {
          return { success: false, error: 'Backend not reachable' };
        }

        // Login to get session
        const loginResult = await this.apiClient.login();
        return loginResult;
      } catch (error) {
        return { success: false, error: error.message };
      }
    }
  
    logAnomaly(data, tab) {
      const anomalyRecord = {
        ...data,
        tabId: tab?.id,
        url: tab?.url,
        title: tab?.title,
        logTime: Date.now()
      };
      
      this.anomalyLog.push(anomalyRecord);
      
      // Keep only last 100 anomalies
      if (this.anomalyLog.length > 100) {
        this.anomalyLog.shift();
      }
      
      // Store in persistent storage
      chrome.storage.local.get(['anomalyHistory'], (result) => {
        const history = result.anomalyHistory || [];
        history.push(anomalyRecord);
        
        if (history.length > 500) {
          history.splice(0, history.length - 500);
        }
        
        chrome.storage.local.set({ anomalyHistory: history });
      });
      
      console.warn('[Background] Anomaly logged:', data.reason);
    }
  
    handleSecurityBreach(data, tab) {
      console.error('[Background] SECURITY BREACH DETECTED:', data);
      
      // Store breach record
      chrome.storage.local.get(['breachHistory'], (result) => {
        const breaches = result.breachHistory || [];
        breaches.push({
          ...data,
          tabId: tab?.id,
          tabTitle: tab?.title,
          timestamp: Date.now()
        });
        
        chrome.storage.local.set({ breachHistory: breaches });
      });
      
      // Show notification
      chrome.notifications.create({
        type: 'basic',
        title: 'Security Breach Detected',
        message: `Suspicious behavior detected on: ${new URL(data.url).hostname}`,
        priority: 2
      });
      
      // Update badge
      chrome.action.setBadgeText({ text: '!' });
      chrome.action.setBadgeBackgroundColor({ color: '#FF0000' });
    }
  
    updateSessionProfile(tabId, profile) {
      this.sessions.set(tabId, {
        ...profile,
        lastUpdate: Date.now()
      });
      
      // Update badge based on anomaly score
      if (profile.anomalyScore > 100) {
        chrome.action.setBadgeText({ tabId, text: '!' });
        chrome.action.setBadgeBackgroundColor({ tabId, color: '#FF0000' });
      } else if (profile.anomalyScore > 50) {
        chrome.action.setBadgeText({ tabId, text: '⚠' });
        chrome.action.setBadgeBackgroundColor({ tabId, color: '#FFA500' });
      } else {
        chrome.action.setBadgeText({ tabId, text: '✓' });
        chrome.action.setBadgeBackgroundColor({ tabId, color: '#00AA00' });
      }
    }
  
    handleTabChange(activeInfo) {
      const tabId = activeInfo.tabId;
      
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime.lastError) return;
        
        // Check if we have a session for this tab
        const session = this.sessions.get(tabId);
        if (session) {
          console.log(`[Background] Switched to monitored tab: ${tab.url}`);
        }
      });
    }
  
    cleanupOldSessions() {
      const now = Date.now();
      const timeout = 1800000; // 30 minutes
      
      for (const [tabId, session] of this.sessions.entries()) {
        if (now - session.lastUpdate > timeout) {
          this.sessions.delete(tabId);
          console.log(`[Background] Cleaned up session for tab ${tabId}`);
        }
      }
    }
  
    async getStatistics() {
      const anomalyHistory = await new Promise(resolve => {
        chrome.storage.local.get(['anomalyHistory'], (result) => {
          resolve(result.anomalyHistory || []);
        });
      });
      
      const breachHistory = await new Promise(resolve => {
        chrome.storage.local.get(['breachHistory'], (result) => {
          resolve(result.breachHistory || []);
        });
      });
      
      return {
        activeSessions: this.sessions.size,
        totalAnomalies: anomalyHistory.length,
        totalBreaches: breachHistory.length,
        recentAnomalies: this.anomalyLog.slice(-10)
      };
    }
  }
  
  // Initialize the authentication manager
  const authManager = new AuthenticationManager();