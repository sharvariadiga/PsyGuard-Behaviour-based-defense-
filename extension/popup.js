// Popup Dashboard Logic
class DashboardController {
    constructor() {
      this.currentTab = null;
      this.stats = null;
      this.init();
    }
  
    async init() {
      await this.loadCurrentTab();
      await this.loadStats();
      this.render();
      
      // Auto-refresh every 2 seconds
      setInterval(() => {
        this.refresh();
      }, 2000);
    }
  
    async loadCurrentTab() {
      return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          this.currentTab = tabs[0];
          resolve();
        });
      });
    }
  
    async loadStats() {
      // Get stats from background script
      this.stats = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'GET_STATS' }, (response) => {
          resolve(response || { activeSessions: 0, totalAnomalies: 0, totalBreaches: 0, recentAnomalies: [] });
        });
      });
      
      // Get current tab status
      if (this.currentTab) {
        this.tabStatus = await new Promise((resolve) => {
          chrome.tabs.sendMessage(this.currentTab.id, { type: 'GET_STATUS' }, (response) => {
            if (chrome.runtime.lastError || !response) {
              // If no response, set default values
              resolve({ 
                anomalyScore: 0, 
                isAuthentic: true, 
                profileSize: { typing: 0, mouse: 0, scroll: 0 } 
              });
            } else {
              resolve(response);
            }
          });
        });
      } else {
        this.tabStatus = { 
          anomalyScore: 0, 
          isAuthentic: true, 
          profileSize: { typing: 0, mouse: 0, scroll: 0 } 
        };
      }
    }
  
    async refresh() {
      await this.loadStats();
      this.render();
    }
  
    render() {
      const content = document.getElementById('content');
      
      if (!this.stats) {
        content.innerHTML = '<p class="loading">Loading data...</p>';
        return;
      }
  
      const anomalyScore = this.tabStatus?.anomalyScore || 0;
      const isAuthentic = this.tabStatus?.isAuthentic !== false;
      
      let statusClass = 'status-safe';
      let statusText = 'Secure';
      let statusIcon = '✓';
      
      if (anomalyScore > 100) {
        statusClass = 'status-danger';
        statusText = 'High Risk';
        statusIcon = '⚠';
      } else if (anomalyScore > 50) {
        statusClass = 'status-warning';
        statusText = 'Suspicious';
        statusIcon = '⚡';
      }
      
      const progressClass = anomalyScore > 100 ? 'danger' : anomalyScore > 50 ? 'warning' : '';
      const progressWidth = Math.min(100, anomalyScore);
      
      content.innerHTML = `
        <div class="status-card">
          <div class="status-header">
            <span class="status-label">Security Status</span>
            <span class="status-value ${statusClass}">${statusIcon} ${statusText}</span>
          </div>
          
          <div class="metric">
            <span class="metric-label">Anomaly Score</span>
            <span class="metric-value ${statusClass}">${anomalyScore.toFixed(1)}</span>
          </div>
          
          <div class="progress-bar">
            <div class="progress-fill ${progressClass}" style="width: ${progressWidth}%"></div>
          </div>
        </div>
        
        <div class="status-card">
          <div class="status-label" style="margin-bottom: 10px;">Behavioral Monitoring</div>
          
          <div class="metric">
            <span class="metric-label">Typing Patterns</span>
            <span class="metric-value">${this.tabStatus?.profileSize?.typing || 0} samples</span>
          </div>
          
          <div class="metric">
            <span class="metric-label">Mouse Patterns</span>
            <span class="metric-value">${this.tabStatus?.profileSize?.mouse || 0} samples</span>
          </div>
          
          <div class="metric">
            <span class="metric-label">Scroll Patterns</span>
            <span class="metric-value">${this.tabStatus?.profileSize?.scroll || 0} samples</span>
          </div>
        </div>
        
        <div class="status-card">
          <div class="status-label" style="margin-bottom: 10px;">Global Statistics</div>
          
          <div class="info-grid">
            <div class="info-item">
              <div class="info-number">${this.stats.activeSessions}</div>
              <div class="info-label">Active Sessions</div>
            </div>
            
            <div class="info-item">
              <div class="info-number">${this.stats.totalAnomalies}</div>
              <div class="info-label">Total Anomalies</div>
            </div>
            
            <div class="info-item">
              <div class="info-number">${this.stats.totalBreaches}</div>
              <div class="info-label">Security Breaches</div>
            </div>
            
            <div class="info-item">
              <div class="info-number">${this.calculateTrustScore()}%</div>
              <div class="info-label">Trust Score</div>
            </div>
          </div>
        </div>
        
        ${this.renderRecentAnomalies()}
        
        <button class="button" id="reset-btn">Reset Profile & Baseline</button>
        <button class="button" id="export-btn">Export Security Report</button>
      `;
      
      // Add event listeners
      document.getElementById('reset-btn')?.addEventListener('click', () => {
        this.resetProfile();
      });
      
      document.getElementById('export-btn')?.addEventListener('click', () => {
        this.exportReport();
      });
    }
  
    renderRecentAnomalies() {
      if (!this.stats.recentAnomalies || this.stats.recentAnomalies.length === 0) {
        return '';
      }
      
      const anomaliesHtml = this.stats.recentAnomalies
        .slice(-5)
        .reverse()
        .map(anomaly => {
          const time = new Date(anomaly.timestamp).toLocaleTimeString();
          return `
            <div class="anomaly-item">
              <div>${anomaly.reason}</div>
              <div class="anomaly-time">Severity: ${anomaly.severity} • ${time}</div>
            </div>
          `;
        })
        .join('');
      
      return `
        <div class="status-card">
          <div class="status-label" style="margin-bottom: 10px;">Recent Anomalies</div>
          <div class="anomaly-list">
            ${anomaliesHtml}
          </div>
        </div>
      `;
    }
  
    calculateTrustScore() {
      const anomalyScore = this.tabStatus?.anomalyScore || 0;
      const trustScore = Math.max(0, 100 - anomalyScore);
      return Math.round(trustScore);
    }
  
    resetProfile() {
      if (confirm('This will reset your behavioral profile and establish a new baseline. Continue?')) {
        // Reset in content script
        if (this.currentTab) {
          chrome.tabs.sendMessage(this.currentTab.id, { type: 'RESET_PROFILE' }, (response) => {
            if (chrome.runtime.lastError) {
              console.log('Could not reset content script');
            }
          });
        }
        
        // Clear storage
        chrome.storage.local.remove([
          'typingBaseline',
          'mouseBaseline',
          'deviceFingerprint',
          'behaviorBaseline'
        ], () => {
          alert('Profile reset successfully! Please interact normally to establish a new baseline.');
          this.refresh();
        });
      }
    }
  
    exportReport() {
      chrome.storage.local.get(['anomalyHistory', 'breachHistory', 'deviceFingerprint'], (result) => {
        const anomalyScore = this.tabStatus?.anomalyScore || 0;
        const isAuthentic = this.tabStatus?.isAuthentic !== false;
        const anomalyHistory = result.anomalyHistory || [];
        const breachHistory = result.breachHistory || [];
        const deviceFP = result.deviceFingerprint || {};
        
        // Determine status color and text
        let statusColor = '#00ff88';
        let statusText = 'SECURE';
        if (anomalyScore > 100) {
          statusColor = '#ff4444';
          statusText = 'HIGH RISK';
        } else if (anomalyScore > 50) {
          statusColor = '#ffaa00';
          statusText = 'SUSPICIOUS';
        }
        
        // Generate PDF HTML
        const pdfHTML = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="UTF-8">
    <title>Behavioral Authentication Security Report</title>
    <style>
      @page {
        size: A4;
        margin: 20mm;
      }
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        line-height: 1.6;
        color: #333;
        max-width: 210mm;
        margin: 0 auto;
        padding: 20px;
      }
      .header {
        text-align: center;
        margin-bottom: 40px;
        border-bottom: 3px solid #667eea;
        padding-bottom: 20px;
      }
      .header h1 {
        color: #667eea;
        font-size: 32px;
        margin: 0 0 10px 0;
      }
      .header p {
        color: #666;
        font-size: 14px;
        margin: 5px 0;
      }
      .status-box {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 30px;
        border-radius: 10px;
        margin-bottom: 30px;
        text-align: center;
      }
      .status-score {
        font-size: 48px;
        font-weight: bold;
        margin: 10px 0;
        color: ${statusColor};
        text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
      }
      .status-label {
        font-size: 24px;
        font-weight: bold;
        margin: 10px 0;
      }
      .section {
        margin-bottom: 30px;
        page-break-inside: avoid;
      }
      .section h2 {
        color: #667eea;
        border-bottom: 2px solid #667eea;
        padding-bottom: 10px;
        font-size: 20px;
        margin-bottom: 15px;
      }
      .metric-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 15px;
        margin-bottom: 20px;
      }
      .metric-card {
        background: #f8f9fa;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        padding: 15px;
      }
      .metric-label {
        font-size: 12px;
        color: #666;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 5px;
      }
      .metric-value {
        font-size: 24px;
        font-weight: bold;
        color: #333;
      }
      .table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
      }
      .table th {
        background: #667eea;
        color: white;
        padding: 10px;
        text-align: left;
        font-size: 14px;
      }
      .table td {
        padding: 10px;
        border-bottom: 1px solid #e0e0e0;
        font-size: 12px;
      }
      .table tr:nth-child(even) {
        background: #f8f9fa;
      }
      .info-row {
        display: flex;
        justify-content: space-between;
        padding: 8px 0;
        border-bottom: 1px solid #e0e0e0;
      }
      .info-label {
        font-weight: 600;
        color: #666;
      }
      .info-value {
        color: #333;
      }
      .footer {
        margin-top: 50px;
        padding-top: 20px;
        border-top: 1px solid #e0e0e0;
        text-align: center;
        color: #666;
        font-size: 12px;
      }
      .badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: bold;
        text-transform: uppercase;
      }
      .badge-success {
        background: #00ff88;
        color: #004d2b;
      }
      .badge-warning {
        background: #ffaa00;
        color: #664400;
      }
      .badge-danger {
        background: #ff4444;
        color: #660000;
      }
      @media print {
        body {
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }
      }
    </style>
  </head>
  <body>
    <div class="header">
      <h1>🛡️ Behavioral Authentication Security Report</h1>
      <p>Generated on: ${new Date().toLocaleString()}</p>
      <p>Report ID: ${Date.now()}</p>
    </div>
  
    <div class="status-box">
      <div class="status-label">Current Security Status</div>
      <div class="status-score">${statusText}</div>
      <div style="font-size: 18px; margin-top: 10px;">
        Anomaly Score: <strong>${anomalyScore.toFixed(1)}</strong> / 100
      </div>
    </div>
  
    <div class="section">
      <h2>📊 System Statistics</h2>
      <div class="metric-grid">
        <div class="metric-card">
          <div class="metric-label">Active Sessions</div>
          <div class="metric-value">${this.stats?.activeSessions || 0}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Total Anomalies</div>
          <div class="metric-value">${this.stats?.totalAnomalies || 0}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Security Breaches</div>
          <div class="metric-value">${this.stats?.totalBreaches || 0}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Trust Score</div>
          <div class="metric-value">${this.calculateTrustScore()}%</div>
        </div>
      </div>
    </div>
  
    <div class="section">
      <h2>🔍 Behavioral Profile</h2>
      <div class="info-row">
        <span class="info-label">Typing Patterns Collected:</span>
        <span class="info-value">${this.tabStatus?.profileSize?.typing || 0} samples</span>
      </div>
      <div class="info-row">
        <span class="info-label">Mouse Patterns Collected:</span>
        <span class="info-value">${this.tabStatus?.profileSize?.mouse || 0} samples</span>
      </div>
      <div class="info-row">
        <span class="info-label">Scroll Patterns Collected:</span>
        <span class="info-value">${this.tabStatus?.profileSize?.scroll || 0} samples</span>
      </div>
      <div class="info-row">
        <span class="info-label">User Authentication:</span>
        <span class="info-value">
          ${isAuthentic ? '<span class="badge badge-success">Verified</span>' : '<span class="badge badge-danger">Suspicious</span>'}
        </span>
      </div>
    </div>
  
    <div class="section">
      <h2>💻 Device Fingerprint</h2>
      <div class="info-row">
        <span class="info-label">Screen Resolution:</span>
        <span class="info-value">${deviceFP.screenResolution || 'N/A'}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Platform:</span>
        <span class="info-value">${deviceFP.platform || 'N/A'}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Timezone:</span>
        <span class="info-value">${deviceFP.timezone || 'N/A'}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Language:</span>
        <span class="info-value">${deviceFP.language || 'N/A'}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Color Depth:</span>
        <span class="info-value">${deviceFP.colorDepth || 'N/A'} bit</span>
      </div>
    </div>
  
    ${anomalyHistory.length > 0 ? `
    <div class="section">
      <h2>⚠️ Recent Anomalies (Last 10)</h2>
      <table class="table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Reason</th>
            <th>Severity</th>
            <th>URL</th>
          </tr>
        </thead>
        <tbody>
          ${anomalyHistory.slice(-10).reverse().map(a => `
            <tr>
              <td>${new Date(a.timestamp).toLocaleString()}</td>
              <td>${a.reason}</td>
              <td><span class="badge ${a.severity > 30 ? 'badge-danger' : a.severity > 15 ? 'badge-warning' : 'badge-success'}">${a.severity}</span></td>
              <td>${a.url ? new URL(a.url).hostname : 'N/A'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}
  
    ${breachHistory.length > 0 ? `
    <div class="section">
      <h2>🚨 Security Breach Log</h2>
      <table class="table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Anomaly Score</th>
            <th>URL</th>
          </tr>
        </thead>
        <tbody>
          ${breachHistory.map(b => `
            <tr>
              <td>${new Date(b.timestamp).toLocaleString()}</td>
              <td><span class="badge badge-danger">${b.anomalyScore.toFixed(0)}</span></td>
              <td>${b.url ? new URL(b.url).hostname : 'N/A'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}
  
    <div class="footer">
      <p><strong>Behavioral Authentication Shield</strong> - AI-Powered Anti-Phishing Protection</p>
      <p>This report was automatically generated by the extension's monitoring system.</p>
    </div>
  </body>
  </html>`;
  
        // Create blob and download
        const blob = new Blob([pdfHTML], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const filename = `behavioral-auth-report-${Date.now()}.html`;
        
        // Open in new window for printing to PDF
        const printWindow = window.open(url, '_blank');
        if (printWindow) {
          printWindow.onload = () => {
            setTimeout(() => {
              printWindow.print();
            }, 500);
          };
        } else {
          // Fallback: download HTML file
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          
          alert('HTML report downloaded! Open it in your browser and use "Print to PDF" (Ctrl+P) to save as PDF.');
        }
      });
    }
  }
  
  // Initialize dashboard
  const dashboard = new DashboardController();
