# Extension Setup Guide

## Quick Start

### 1. Start Backend

```bash
cd backend

# Train model (if not done)
python train_model.py

# Start API server
uvicorn app.main:app --reload
```

Backend runs at: `http://localhost:8000`

### 2. Load Extension

1. Open Chrome/Edge
2. Go to `chrome://extensions/` or `edge://extensions/`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked**
5. Select the `extension` folder

### 3. Verify Connection

1. Open any website
2. Right-click extension icon → **Inspect popup**
3. Go to **Background page** tab
4. Check console for: `[Background] Backend is healthy`

## How It Works

```
User Interaction (typing, mouse)
    ↓
Content Script (content.js)
    ↓
Background Script (background.js)
    ↓
Backend API (FastAPI)
    ↓
ML Model Scoring
    ↓
Response (trust_score, action)
```

## Testing

### Test Data Flow

1. **Start backend**: `uvicorn app.main:app --reload`
2. **Load extension** in browser
3. **Visit any website** (e.g., google.com)
4. **Type and move mouse** on the page
5. **Wait 30 seconds** (automatic send interval)
6. **Check backend logs** - should see API requests
7. **Check extension popup** - should show security status

### Verify API Calls

**Background Console:**
- Should see: `[API] Behavior ingested: {...}`
- Should see: `[Background] Backend is healthy`

**Backend Logs:**
- Should see: `POST /api/ingest`
- Should see: `INFO: Scoring event...`

**Database:**
- Check `backend/behavior.db` for new events
- Use SQLite browser or: `sqlite3 behavior.db "SELECT * FROM events LIMIT 5;"`

## Troubleshooting

### Extension Not Connecting

**Problem:** Backend not reachable

**Solution:**
1. Check backend is running: `curl http://localhost:8000/health`
2. Check firewall/antivirus blocking port 8000
3. Verify extension has permissions in manifest.json
4. Check browser console for CORS errors

### No Data Being Sent

**Problem:** Extension not sending behavioral data

**Solution:**
1. Interact with page (type, move mouse)
2. Wait 30 seconds for automatic send
3. Check content script is running (page console)
4. Check background script is active (background console)
5. Verify enough data collected (need 5+ events)

### CORS Errors

**Problem:** Browser blocking API requests

**Solution:**
- Backend CORS is already configured
- If still issues, check backend logs
- Verify `allow_origins=["*"]` in main.py

### Model Not Working

**Problem:** Backend returns errors about model

**Solution:**
```bash
cd backend
python train_model.py
# Verify model exists
ls models/behavior_model.pkl
```

## Configuration

### Change Backend URL

Edit `background.js` line 4:
```javascript
this.baseURL = 'http://your-backend:8000';
```

Or use storage API:
```javascript
chrome.storage.local.set({ apiBaseURL: 'http://your-backend:8000' });
```

### Manual Testing

Test API connection:
```javascript
// In background console
chrome.runtime.sendMessage({ type: 'INIT_BACKEND' }, (response) => {
  console.log(response);
});
```

## Files Overview

- `content.js` - Monitors behavior on web pages
- `background.js` - Handles API communication (includes APIClient)
- `popup.js` - Extension popup UI
- `popup.html` - Extension popup HTML
- `mainfest.json` - Extension configuration

## Next Steps

- See `extension/README.md` for detailed documentation
- Check backend logs for API activity
- Monitor extension popup for security status
- Review database for stored events

