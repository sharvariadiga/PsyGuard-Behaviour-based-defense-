/**
 * API Client for Behavioral Authentication Backend
 * Handles all communication with the FastAPI backend
 */

class APIClient {
  constructor() {
    // Default backend URL - change this to your backend URL
    this.baseURL = 'http://localhost:8000';
    this.userId = null;
    this.sessionId = null;
    
    // Load configuration from storage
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
    // Check if we have a valid session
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
    // Ensure we have a session
    const hasSession = await this.ensureSession();
    if (!hasSession) {
      return { success: false, error: 'Failed to establish session' };
    }

    // Calculate averages from behavior profile
    const typing = behaviorData.typing || [];
    const mouse = behaviorData.mouse || [];

    // Calculate typing averages
    let avgHold = 0;
    let avgFlight = 0;
    if (typing.length > 0) {
      const intervals = typing.map(t => t.interval || 0).filter(i => i > 0);
      if (intervals.length > 0) {
        avgFlight = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      }
      // Estimate hold time (simplified - in real app, track keydown/keyup)
      avgHold = avgFlight * 0.6; // Rough estimate
    }

    // Calculate mouse averages
    let avgSpeed = 0;
    let avgIdleTime = 0;
    if (mouse.length > 0) {
      const speeds = mouse.map(m => m.speed || 0).filter(s => s > 0);
      if (speeds.length > 0) {
        avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
      }
    }

    // Calculate idle time from timestamps
    const timestamps = behaviorData.timestamps || [];
    if (timestamps.length > 1) {
      const timeDiffs = [];
      for (let i = 1; i < timestamps.length; i++) {
        const diff = timestamps[i].timestamp - timestamps[i - 1].timestamp;
        if (diff > 100) { // Only count significant idle periods
          timeDiffs.push(diff);
        }
      }
      if (timeDiffs.length > 0) {
        avgIdleTime = timeDiffs.reduce((a, b) => a + b, 0) / timeDiffs.length;
      }
    }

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
      device: behaviorData.deviceInfo || {},
      context: {
        url: window.location?.href || '',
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

  setBaseURL(url) {
    this.baseURL = url;
    return this.saveConfig();
  }
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = APIClient;
}

