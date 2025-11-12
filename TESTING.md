# Testing Guide for Behavioral Authentication System

This guide explains how to test all components of the behavioral authentication system.

## Table of Contents

1. [Backend API Testing](#backend-api-testing)
2. [Browser Extension Testing](#browser-extension-testing)
3. [Integration Testing](#integration-testing)
4. [Manual Testing](#manual-testing)

## Backend API Testing

### Prerequisites

```bash
cd backend
pip install -r requirements.txt
```

### Running Backend Tests

```bash
# Run all tests
pytest

# Run with coverage
pytest --cov=app --cov-report=html

# Run specific test file
pytest tests/test_api.py

# Run with verbose output
pytest -v -s
```

### Test Coverage

The backend tests cover:
- ✅ API endpoints (login, ingest)
- ✅ Database models (User, Session, BehaviorEvent, RiskLog)
- ✅ ML scoring module (feature extraction, anomaly detection)
- ✅ Error handling and edge cases

### Test Files

- `backend/tests/test_api.py` - API endpoint tests
- `backend/tests/test_scoring.py` - ML scoring tests
- `backend/tests/test_models.py` - Database model tests
- `backend/tests/conftest.py` - Test fixtures and configuration

## Browser Extension Testing

### Manual Testing Steps

1. **Load the Extension**
   - Open Chrome/Edge
   - Go to `chrome://extensions/` or `edge://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked"
   - Select the `extension` folder

2. **Test Basic Functionality**
   - Open any website
   - Click the extension icon
   - Verify the popup shows security status
   - Check that behavioral data is being collected

3. **Test Typing Pattern Detection**
   - Type normally on a page
   - Wait for baseline to establish
   - Type with unusual rhythm (very fast or very slow)
   - Check if anomaly is detected

4. **Test Mouse Pattern Detection**
   - Move mouse normally
   - Make very fast, robotic movements
   - Check if anomaly is detected

5. **Test Device Fingerprinting**
   - Load extension on one device
   - Note the device fingerprint
   - Try to simulate device change
   - Check if mismatch is detected

6. **Test Security Alerts**
   - Trigger multiple anomalies to exceed threshold (100+)
   - Verify security alert overlay appears
   - Test reset profile functionality

### Automated Extension Testing (Optional)

For automated testing, you can use tools like:
- **Puppeteer** or **Playwright** for browser automation
- **Jest** or **Mocha** for JavaScript unit tests
- **Chrome Extension Testing Framework**

Example setup (create `extension/tests/` directory):

```javascript
// extension/tests/background.test.js
describe('AuthenticationManager', () => {
  it('should log anomalies', () => {
    // Test implementation
  });
});
```

## Integration Testing

### End-to-End Test Flow

1. **Start Backend Server**
   ```bash
   cd backend
   uvicorn app.main:app --reload
   ```

2. **Test API Endpoints Manually**
   ```bash
   # Test root endpoint
   curl http://localhost:8000/
   
   # Test login
   curl -X POST http://localhost:8000/api/login \
     -H "Content-Type: application/json" \
     -d '{"name": "Test User"}'
   
   # Test ingest (use session_id from login)
   curl -X POST http://localhost:8000/api/ingest \
     -H "Content-Type: application/json" \
     -d '{
       "user_id": "test-user",
       "session_id": "session-id-from-login",
       "typing": {"avg_hold": 120, "avg_flight": 180},
       "mouse": {"speed": 2.5, "idle_time": 500},
       "device": {"screen_resolution": "1920x1080"}
     }'
   ```

3. **Test Extension-Backend Integration**
   - Configure extension to point to `http://localhost:8000`
   - Use extension on a webpage
   - Verify data is sent to backend
   - Check backend logs for received events

### Integration Test Script

Create `backend/tests/test_integration.py`:

```python
import requests
import time

BASE_URL = "http://localhost:8000"

def test_full_flow():
    # Login
    login_resp = requests.post(f"{BASE_URL}/api/login", 
                               json={"name": "Integration Test"})
    assert login_resp.status_code == 200
    data = login_resp.json()
    user_id = data["user_id"]
    session_id = data["session_id"]
    
    # Ingest multiple events
    for i in range(10):
        payload = {
            "user_id": user_id,
            "session_id": session_id,
            "typing": {"avg_hold": 120 + i, "avg_flight": 180 + i},
            "mouse": {"speed": 2.5, "idle_time": 500},
            "device": {"screen_resolution": "1920x1080"}
        }
        resp = requests.post(f"{BASE_URL}/api/ingest", json=payload)
        assert resp.status_code == 200
        time.sleep(0.1)
    
    print("Integration test passed!")

if __name__ == "__main__":
    test_full_flow()
```

## Manual Testing Checklist

### Backend
- [ ] Root endpoint returns success message
- [ ] Login creates new user and session
- [ ] Login with existing user_id reuses user
- [ ] Ingest endpoint accepts valid payload
- [ ] Ingest endpoint detects anomalies
- [ ] Database stores events correctly
- [ ] Risk logs are created

### Extension
- [ ] Extension loads without errors
- [ ] Popup displays correctly
- [ ] Typing patterns are captured
- [ ] Mouse movements are tracked
- [ ] Scroll events are recorded
- [ ] Device fingerprint is captured
- [ ] Anomalies trigger alerts
- [ ] Security breach overlay appears
- [ ] Profile reset works
- [ ] Export report works

### Integration
- [ ] Extension sends data to backend
- [ ] Backend processes extension data
- [ ] Trust scores are calculated
- [ ] Actions (continue/lock/step_up) are returned
- [ ] Multiple sessions work correctly

## Performance Testing

### Backend Load Testing

Use tools like `locust` or `ab` (Apache Bench):

```bash
# Install locust
pip install locust

# Create locustfile.py
# Run: locust -f locustfile.py
```

### Extension Performance

- Monitor memory usage in Chrome DevTools
- Check for memory leaks over time
- Verify event listeners don't cause performance issues
- Test with many tabs open

## Debugging Tests

### Backend Debugging

```bash
# Run with print statements
pytest -s

# Run with debugger
pytest --pdb

# Run specific failing test
pytest tests/test_api.py::TestLoginEndpoint::test_login_with_new_user -v
```

### Extension Debugging

1. **Background Script**
   - Open `chrome://extensions/`
   - Click "Inspect views: background page"
   - Check console for errors

2. **Content Script**
   - Open DevTools on any page
   - Check console for extension messages
   - Look for `[Behavioral Auth]` prefixed logs

3. **Popup**
   - Right-click extension icon
   - Select "Inspect popup"
   - Check console and network tabs

## Continuous Integration

Example GitHub Actions workflow (`.github/workflows/test.yml`):

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-python@v2
        with:
          python-version: '3.9'
      - run: |
          cd backend
          pip install -r requirements.txt
          pytest --cov=app --cov-report=xml
```

## Troubleshooting

### Common Issues

1. **Tests fail with "Model not found"**
   - Run `python train_model.py` to generate the model

2. **Database errors in tests**
   - Tests use in-memory DB, should be isolated
   - Check `conftest.py` fixtures

3. **Extension not loading**
   - Check `manifest.json` for errors
   - Verify all files exist
   - Check browser console for errors

4. **Backend connection refused**
   - Ensure backend is running: `uvicorn app.main:app`
   - Check CORS settings if testing from extension

## Additional Resources

- [Pytest Documentation](https://docs.pytest.org/)
- [FastAPI Testing](https://fastapi.tiangolo.com/tutorial/testing/)
- [Chrome Extension Testing](https://developer.chrome.com/docs/extensions/mv3/getstarted/)

