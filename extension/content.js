
// Behavioral Authentication Content Script
class BehavioralAuthenticator {
    constructor() {
      this.behaviorProfile = {
        typing: [],
        mouse: [],
        scroll: [],
        deviceInfo: {},
        timestamps: []
      };
      
      this.anomalyScore = 0;
      this.sessionStartTime = Date.now();
      this.isAuthentic = true;
      this.warningCount = 0;
      
      this.loadWarningCount();
      this.init();
    }
  
    init() {
      this.captureDeviceFingerprint();
      this.setupEventListeners();
      this.startContinuousMonitoring();
      this.loadBaselineProfile();
    }
  
    // Capture device characteristics
    captureDeviceFingerprint() {
      const deviceInfo = {
        screenResolution: `${screen.width}x${screen.height}`,
        colorDepth: screen.colorDepth,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        platform: navigator.platform,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: navigator.deviceMemory || 'unknown',
        touchSupport: 'ontouchstart' in window,
        timestamp: Date.now()
      };
  
      // Check for sudden device changes (phishing indicator)
      chrome.storage.local.get(['deviceFingerprint'], (result) => {
        if (result.deviceFingerprint) {
          const changes = this.compareDevices(result.deviceFingerprint, deviceInfo);
          if (changes > 3) {
            this.flagAnomaly('Device fingerprint mismatch', 40);
          }
        }
        chrome.storage.local.set({ deviceFingerprint: deviceInfo });
      });
  
      this.behaviorProfile.deviceInfo = deviceInfo;
    }
  
    compareDevices(old, current) {
      let changes = 0;
      const keys = ['screenResolution', 'timezone', 'language', 'platform'];
      keys.forEach(key => {
        if (old[key] !== current[key]) changes++;
      });
      return changes;
    }
  
    // Setup behavioral event listeners
    setupEventListeners() {
      // Typing pattern analysis
      let lastKeyTime = 0;
      document.addEventListener('keydown', (e) => {
        const currentTime = Date.now();
        const timeDiff = currentTime - lastKeyTime;
        
        if (lastKeyTime > 0 && timeDiff < 2000) {
          this.behaviorProfile.typing.push({
            interval: timeDiff,
            key: e.key.length === 1 ? 'char' : 'special',
            timestamp: currentTime
          });
          
          // Keep only last 50 keystrokes
          if (this.behaviorProfile.typing.length > 50) {
            this.behaviorProfile.typing.shift();
          }
          
          this.analyzeTypingPattern();
        }
        
        lastKeyTime = currentTime;
      });
  
      // Mouse movement tracking
      let lastMouseTime = 0;
      let mouseMovements = [];
      
      document.addEventListener('mousemove', (e) => {
        const currentTime = Date.now();
        
        if (currentTime - lastMouseTime > 100) { // Sample every 100ms
          mouseMovements.push({
            x: e.clientX,
            y: e.clientY,
            timestamp: currentTime
          });
          
          if (mouseMovements.length > 2) {
            const speed = this.calculateMouseSpeed(
              mouseMovements[mouseMovements.length - 2],
              mouseMovements[mouseMovements.length - 1]
            );
            
            this.behaviorProfile.mouse.push({
              speed,
              timestamp: currentTime
            });
            
            if (this.behaviorProfile.mouse.length > 30) {
              this.behaviorProfile.mouse.shift();
            }
            
            this.analyzeMousePattern();
          }
          
          if (mouseMovements.length > 10) {
            mouseMovements.shift();
          }
          
          lastMouseTime = currentTime;
        }
      });
  
      // Scroll pattern tracking
      let lastScrollTime = 0;
      
      document.addEventListener('scroll', (e) => {
        const currentTime = Date.now();
        const scrollY = window.scrollY;
        
        if (currentTime - lastScrollTime > 200) {
          this.behaviorProfile.scroll.push({
            position: scrollY,
            timestamp: currentTime
          });
          
          if (this.behaviorProfile.scroll.length > 20) {
            this.behaviorProfile.scroll.shift();
          }
          
          this.analyzeScrollPattern();
          lastScrollTime = currentTime;
        }
      });
  
      // Click pattern tracking
      document.addEventListener('click', (e) => {
        this.behaviorProfile.timestamps.push({
          type: 'click',
          x: e.clientX,
          y: e.clientY,
          timestamp: Date.now()
        });
        
        if (this.behaviorProfile.timestamps.length > 30) {
          this.behaviorProfile.timestamps.shift();
        }
      });
    }
  
    calculateMouseSpeed(prev, current) {
      const dx = current.x - prev.x;
      const dy = current.y - prev.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const timeDiff = current.timestamp - prev.timestamp;
      return timeDiff > 0 ? distance / timeDiff : 0;
    }
  
    analyzeTypingPattern() {
      if (this.behaviorProfile.typing.length < 10) return;
      
      const recent = this.behaviorProfile.typing.slice(-10);
      const avgInterval = recent.reduce((sum, t) => sum + t.interval, 0) / recent.length;
      const variance = recent.reduce((sum, t) => sum + Math.pow(t.interval - avgInterval, 2), 0) / recent.length;
      
      chrome.storage.local.get(['typingBaseline'], (result) => {
        if (result.typingBaseline) {
          const baseline = result.typingBaseline;
          const avgDiff = Math.abs(avgInterval - baseline.avgInterval);
          const varDiff = Math.abs(variance - baseline.variance);
          
          // Detect unusual typing patterns
          if (avgDiff > baseline.avgInterval * 0.5 || varDiff > baseline.variance * 2) {
            this.flagAnomaly('Typing pattern anomaly detected', 25);
          }
        } else {
          // Establish baseline
          chrome.storage.local.set({
            typingBaseline: { avgInterval, variance }
          });
        }
      });
    }
  
    analyzeMousePattern() {
      if (this.behaviorProfile.mouse.length < 10) return;
      
      const recent = this.behaviorProfile.mouse.slice(-10);
      const avgSpeed = recent.reduce((sum, m) => sum + m.speed, 0) / recent.length;
      
      chrome.storage.local.get(['mouseBaseline'], (result) => {
        if (result.mouseBaseline) {
          const baseline = result.mouseBaseline;
          const speedDiff = Math.abs(avgSpeed - baseline.avgSpeed);
          
          // Detect robotic or unusual mouse movements
          if (speedDiff > baseline.avgSpeed * 0.7) {
            this.flagAnomaly('Mouse movement anomaly detected', 20);
          }
          
          // Detect too consistent movements (bot-like)
          const stdDev = Math.sqrt(recent.reduce((sum, m) => 
            sum + Math.pow(m.speed - avgSpeed, 2), 0) / recent.length);
          
          if (stdDev < 0.1) {
            this.flagAnomaly('Robotic mouse movement detected', 35);
          }
        } else {
          chrome.storage.local.set({
            mouseBaseline: { avgSpeed }
          });
        }
      });
    }
  
    analyzeScrollPattern() {
      if (this.behaviorProfile.scroll.length < 5) return;
      
      const recent = this.behaviorProfile.scroll.slice(-5);
      const scrollSpeeds = [];
      
      for (let i = 1; i < recent.length; i++) {
        const distance = Math.abs(recent[i].position - recent[i-1].position);
        const time = recent[i].timestamp - recent[i-1].timestamp;
        scrollSpeeds.push(distance / time);
      }
      
      const avgScrollSpeed = scrollSpeeds.reduce((a, b) => a + b, 0) / scrollSpeeds.length;
      
      // Detect automated scrolling (too fast or too consistent)
      if (avgScrollSpeed > 5) {
        this.flagAnomaly('Automated scrolling detected', 15);
      }
    }
  
    flagAnomaly(reason, severity) {
      this.anomalyScore += severity;
      
      console.warn(`[Behavioral Auth] Anomaly detected: ${reason} (Severity: ${severity})`);
      
      // Send to background script
      chrome.runtime.sendMessage({
        type: 'ANOMALY_DETECTED',
        data: {
          reason,
          severity,
          totalScore: this.anomalyScore,
          timestamp: Date.now()
        }
      });
      
      // Critical threshold - likely phishing
      if (this.anomalyScore > 100) {
        this.isAuthentic = false;
        this.triggerSecurityAlert();
      }
      
      // Decay anomaly score over time
      setTimeout(() => {
        this.anomalyScore = Math.max(0, this.anomalyScore - severity * 0.5);
      }, 60000);
    }
  
    triggerSecurityAlert() {
      const existingAlert = document.getElementById('behavioral-auth-alert');
      if (existingAlert) {
        existingAlert.remove();
        if (document.body.dataset.behaviorPrevOverflow !== undefined) {
          document.body.style.overflow = document.body.dataset.behaviorPrevOverflow || '';
          delete document.body.dataset.behaviorPrevOverflow;
        } else {
          document.body.style.overflow = '';
        }
      }

      this.warningCount += 1;
      this.saveWarningCount();

      const requiresChallenge = this.warningCount >= 2;

      const overlay = document.createElement('div');
      overlay.id = 'behavioral-auth-alert';
      overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(255, 0, 0, 0.95);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-family: Arial, sans-serif;
        padding: 20px;
      `;

      const challengeHTML = requiresChallenge
        ? `
          <div class="security-challenge" style="margin-top: 30px; text-align: left;">
            <p style="font-size: 16px; margin-bottom: 10px;">Before we can continue, please answer this security challenge:</p>
            <label for="security-answer" style="display: block; font-size: 15px; margin-bottom: 6px;">What is your parents' anniversary date?</label>
            <input id="security-answer" type="text" placeholder="Enter the date" style="width: 100%; padding: 12px; border-radius: 6px; border: none; font-size: 16px; margin-bottom: 12px;" />
            <button id="verify-answer" style="
              width: 100%;
              padding: 14px;
              font-size: 16px;
              background: #ff8800;
              border: none;
              border-radius: 6px;
              color: white;
              cursor: pointer;
              font-weight: bold;
            ">Verify & Re-authenticate</button>
            <div id="security-error" style="color:#ffb3b3; margin-top: 12px; display:none; font-size: 14px;">Incorrect answer. Screen remains locked.</div>
          </div>
        `
        : `
          <button id="dismiss-alert" style="
            margin-top: 30px;
            padding: 15px 40px;
            font-size: 18px;
            background: #ff4444;
            border: none;
            border-radius: 5px;
            color: white;
            cursor: pointer;
            font-weight: bold;
          ">Close & Re-authenticate</button>
        `;

      overlay.innerHTML = `
        <div style="text-align: center; padding: 40px; background: #1a1a1a; border-radius: 12px; max-width: 520px; width: 100%;">
          <h1 style="font-size: 32px; margin-bottom: 20px;">⚠️ SECURITY ALERT</h1>
          <h2 style="font-size: 24px; margin-bottom: 20px;">Suspicious Activity Detected</h2>
          <p style="font-size: 18px; line-height: 1.6;">
            Our behavioral authentication system has detected unusual patterns that suggest 
            this session may not be initiated by the legitimate user.
          </p>
          <p style="font-size: 16px; margin-top: 20px;">
            Anomaly Score: <strong>${this.anomalyScore.toFixed(0)}</strong>/100
          </p>
          ${challengeHTML}
        </div>
      `;

      if (!document.body.dataset.behaviorPrevOverflow) {
        document.body.dataset.behaviorPrevOverflow = document.body.style.overflow || '';
      }
      document.body.style.overflow = 'hidden';

      document.body.appendChild(overlay);

      const releaseScreen = () => {
        const prevOverflow = document.body.dataset.behaviorPrevOverflow;
        overlay.remove();
        document.body.style.overflow = prevOverflow || '';
        delete document.body.dataset.behaviorPrevOverflow;
      };

      setTimeout(() => {
        if (requiresChallenge) {
          const answerInput = overlay.querySelector('#security-answer');
          const verifyButton = overlay.querySelector('#verify-answer');
          const errorMessage = overlay.querySelector('#security-error');

          if (answerInput && verifyButton) {
            const validateAnswer = () => {
              const normalized = (answerInput.value || '').trim().toLowerCase().replace(/\s+/g, ' ');
              const expected = '30 november 1995';
              if (normalized === expected) {
                console.log('[Behavioral Auth] Security challenge passed');
                releaseScreen();
                this.resetProfile();
              } else {
                console.warn('[Behavioral Auth] Security challenge failed');
                if (errorMessage) {
                  errorMessage.style.display = 'block';
                }
                answerInput.value = '';
                answerInput.focus();
              }
            };

            verifyButton.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              validateAnswer();
            });

            answerInput.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                validateAnswer();
              }
            });

            answerInput.focus();
          } else {
            console.error('[Behavioral Auth] Security challenge controls missing');
          }
        } else {
          const dismissBtn = overlay.querySelector('#dismiss-alert');
          if (dismissBtn) {
            dismissBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              releaseScreen();
              this.resetProfile();
              alert('Profile has been reset. Please interact normally to re-authenticate.');
            });
          } else {
            overlay.addEventListener('click', (e) => {
              if (e.target && e.target.id === 'dismiss-alert') {
                e.preventDefault();
                e.stopPropagation();
                releaseScreen();
                this.resetProfile();
                alert('Profile has been reset. Please interact normally to re-authenticate.');
              }
            });
          }
        }
      }, 100);

      chrome.runtime.sendMessage({
        type: 'SECURITY_BREACH',
        data: {
          url: window.location.href,
          anomalyScore: this.anomalyScore,
          timestamp: Date.now()
        }
      });
    }
  
    startContinuousMonitoring() {
      // Periodic profile update
      setInterval(() => {
        this.updateProfile();
      }, 30000); // Every 30 seconds
      
      // Session timeout check
      setInterval(() => {
        const sessionDuration = Date.now() - this.sessionStartTime;
        if (sessionDuration > 3600000) { // 1 hour
          this.flagAnomaly('Unusually long session', 10);
        }
      }, 60000);
    }
  
    updateProfile() {
      const profile = {
        typing: this.behaviorProfile.typing.slice(-20),
        mouse: this.behaviorProfile.mouse.slice(-20),
        scroll: this.behaviorProfile.scroll.slice(-10),
        deviceInfo: this.behaviorProfile.deviceInfo,
        anomalyScore: this.anomalyScore,
        isAuthentic: this.isAuthentic,
        profileSize: {
          typing: this.behaviorProfile.typing.length,
          mouse: this.behaviorProfile.mouse.length,
          scroll: this.behaviorProfile.scroll.length
        },
        timestamp: Date.now()
      };
      
      chrome.runtime.sendMessage({
        type: 'UPDATE_PROFILE',
        data: profile
      });
    }

    loadWarningCount() {
      chrome.storage.local.get(['warningCount'], (result) => {
        if (typeof result.warningCount === 'number') {
          this.warningCount = result.warningCount;
        }
      });
    }

    saveWarningCount() {
      chrome.storage.local.set({ warningCount: this.warningCount });
    }
  
    loadBaselineProfile() {
      chrome.storage.local.get(['behaviorBaseline'], (result) => {
        if (result.behaviorBaseline) {
          console.log('[Behavioral Auth] Baseline profile loaded');
        } else {
          console.log('[Behavioral Auth] Establishing new baseline...');
        }
      });
    }
  
    resetProfile() {
      this.anomalyScore = 0;
      this.sessionStartTime = Date.now();
      this.isAuthentic = true;
      this.behaviorProfile.typing = [];
      this.behaviorProfile.mouse = [];
      this.behaviorProfile.scroll = [];
      this.behaviorProfile.timestamps = [];
      
      chrome.storage.local.remove([
        'typingBaseline',
        'mouseBaseline',
        'behaviorBaseline'
      ], () => {
        console.log('[Behavioral Auth] Baselines cleared. Please interact normally to establish a new profile.');
      });
    }
  }
  
  // Initialize behavioral authenticator
  const authenticator = new BehavioralAuthenticator();
  
  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'GET_STATUS') {
      sendResponse({
        isAuthentic: authenticator.isAuthentic,
        anomalyScore: authenticator.anomalyScore,
        profileSize: {
          typing: authenticator.behaviorProfile.typing.length,
          mouse: authenticator.behaviorProfile.mouse.length,
          scroll: authenticator.behaviorProfile.scroll.length
        }
      });
    } else if (request.type === 'RESET_PROFILE') {
      authenticator.resetProfile();
      sendResponse({ success: true });
    }
    return true;
  });
