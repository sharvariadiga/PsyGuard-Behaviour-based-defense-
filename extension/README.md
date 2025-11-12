# Behavioral Authentication Extension

Browser extension that monitors user behavior and connects to the backend API for anomaly detection.

## Setup

### 1. Start the Backend

```bash
cd backend
# Train the model first (if not already done)
python train_model.py

# Start the API server
uvicorn app.main:app --reload
```

The backend should be running at `http://localhost:8000`

### 2. Load the Extension

1. Open Chrome/Edge browser
2. Go to `chrome://extensions/` or `edge://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `extension` folder

### 3. Verify Connection

1. Open the browser console (F12)
2. Check the background script console:
   - Right-click extension icon → "Inspect popup" → Go to "Background page" tab
3. You should see: `[Background] Backend is healthy: {...}`

## How It Works

### Data Flow

1. **Content Script** (`content.js`)
   - Monitors typing, mouse, scroll events on web pages
   - Collects behavioral data
   - Sends data to background script every 30 seconds

2. **Background Script** (`background.js`)
   - Receives behavioral data from content scripts
   - Uses `APIClient` to send data to backend API
   - Manages sessions and user authentication
   - Handles API responses and updates local state

3. **Backend API** (`backend/app/main.py`)
   - Receives behavioral data via `/api/ingest`
   - Scores behavior using ML model
   - Returns trust score and action (continue/lock/step_up)
   - Stores events in database

### API Integration

The extension automatically:
- ✅ Logs in to backend on first use
- ✅ Sends behavioral data every 30 seconds
- ✅ Receives trust scores from ML model
- ✅ Handles connection errors gracefully
- ✅ Falls back to local-only mode if backend unavailable

## Configuration

### Change Backend URL

Edit `background.js` or use storage API:

```javascript
chrome.storage.local.set({ apiBaseURL: 'http://your-backend:8000' });
```

### Manual Backend Initialization

You can manually trigger backend connection:

```javascript
chrome.runtime.sendMessage({ type: 'INIT_BACKEND' }, (response) => {
  console.log('Backend initialized:', response);
});
```

## Testing

### Test Backend Connection

1. Open any website
2. Open DevTools console
3. Type and move mouse around
4. Check background console for API calls
5. Check backend logs for received events

### Verify Data Flow

1. Check extension popup - should show security status
2. Check backend database - should have new events
3. Check backend logs - should show scoring results

## Troubleshooting

### Extension Not Connecting to Backend

**Check:**
1. Backend is running: `curl http://localhost:8000/health`
2. CORS is enabled (should be automatic)
3. Extension has permissions in manifest
4. Check browser console for errors

**Fix:**
- Ensure backend is running on port 8000
- Check firewall settings
- Verify `host_permissions` in manifest.json

### No Data Being Sent

**Check:**
1. Content script is running (check page console)
2. Background script is active (check background console)
3. Enough behavioral data collected (need 5+ typing or mouse events)

**Fix:**
- Interact with page (type, move mouse)
- Wait 30 seconds for automatic send
- Check background console for errors

### CORS Errors

**Symptoms:**
- Console shows CORS errors
- API requests fail

**Fix:**
- Ensure backend has CORS middleware enabled
- Check `allow_origins` includes extension origins
- Verify backend is running

## Files

- `content.js` - Monitors behavior on web pages
- `background.js` - Handles API communication
- `api.js` - API client (embedded in background.js)
- `popup.js` - Extension popup UI
- `popup.html` - Extension popup HTML
- `mainfest.json` - Extension configuration

## API Endpoints Used

- `GET /health` - Check backend health
- `POST /api/login` - Create user session
- `POST /api/ingest` - Send behavioral data

## Development

### Debug Mode

Enable verbose logging:
- Background script: Check console
- Content script: Check page console
- Backend: Check FastAPI logs

### Test Locally

1. Start backend: `uvicorn app.main:app --reload`
2. Load extension in browser
3. Visit any website
4. Interact with page
5. Check all consoles for data flow

## Security Notes

- Extension only sends behavioral patterns, not sensitive data
- All communication is local (localhost) by default
- No personal information is transmitted
- Behavioral data is anonymized

