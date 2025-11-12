# Quick Start: Making the Model Functional

## Step 1: Train the Model

```bash
cd backend
python train_model.py
```

This will:
- ✅ Generate training data
- ✅ Train the Isolation Forest model
- ✅ Save model to `models/behavior_model.pkl`
- ✅ Create visualizations

## Step 2: Test the Model

```bash
python test_model.py
```

You should see:
```
✅ Model is available
🧪 Testing Behavioral Authentication Model
...
🎉 All tests passed! Model is working correctly.
```

## Step 3: Start the API

```bash
uvicorn app.main:app --reload
```

Check health:
```bash
curl http://localhost:8000/health
```

Expected response:
```json
{
  "status": "healthy",
  "model_available": true,
  "message": "Model is ready"
}
```

## Step 4: Test the API

```bash
# Login
curl -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"name": "Test User"}'

# Use the session_id from above, then ingest behavior
curl -X POST http://localhost:8000/api/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "test-user",
    "session_id": "your-session-id",
    "typing": {"avg_hold": 120, "avg_flight": 150},
    "mouse": {"speed": 2.5, "idle_time": 500},
    "device": {"screen_resolution": "1920x1080"}
  }'
```

## Troubleshooting

**"Model not found" error?**
```bash
# Train the model first
python train_model.py
```

**Model loads but scores are weird?**
- Check that you're using the same feature format
- Verify the model was trained recently
- Check logs for warnings

**Want to retrain with different data?**
- Edit `train_model.py` to load your data
- Adjust `contamination` parameter for sensitivity
- See `MODEL_SETUP.md` for details

## What's New?

✅ **Lazy Loading** - Model loads only when needed
✅ **Error Handling** - Graceful fallback if model missing
✅ **Health Checks** - `/health` endpoint shows model status
✅ **Better Scoring** - Normalized scores with confidence
✅ **Scaler Support** - Uses feature scaling if available
✅ **Startup Check** - Warns if model not available

## Next Steps

- See `MODEL_SETUP.md` for detailed documentation
- See `TESTING.md` for testing guide
- Customize model parameters in `train_model.py`

