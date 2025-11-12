# Model Setup Guide

This guide explains how to set up and use the behavioral authentication model.

## Quick Start

### 1. Train the Model

```bash
cd backend
python train_model.py
```

This will:
- Generate synthetic behavioral data
- Train an Isolation Forest model
- Save the model to `models/behavior_model.pkl`
- Create visualizations in `data/cluster_plot.png`

### 2. Verify Model is Working

```bash
# Start the API server
uvicorn app.main:app --reload

# Check health endpoint (in another terminal)
curl http://localhost:8000/health
```

You should see:
```json
{
  "status": "healthy",
  "model_available": true,
  "message": "Model is ready"
}
```

## Model Details

### Architecture

The model uses **Isolation Forest**, which is ideal for anomaly detection because:
- It learns what "normal" behavior looks like
- Doesn't require labeled attack data (unsupervised)
- Handles high-dimensional feature spaces well
- Fast inference for real-time scoring

### Features

The model uses 4 behavioral features:
1. **avg_hold** - Average key hold time (milliseconds)
2. **avg_flight** - Average time between keystrokes (milliseconds)
3. **mouse_speed** - Mouse movement speed (pixels/millisecond)
4. **idle_time** - Time between user actions (milliseconds)

### Training Data

The model is trained on synthetic data:
- **1000 normal samples** - Typical user behavior patterns
- **200 attack samples** - Anomalous/robotic behavior patterns

## Model Usage

### In Code

```python
from app.scoring import score_event, is_model_available

# Check if model is ready
if is_model_available():
    # Score a behavior event
    payload = {
        "typing": {"avg_hold": 120, "avg_flight": 150},
        "mouse": {"speed": 2.5, "idle_time": 500}
    }
    result = score_event(payload)
    print(result)
    # {
    #   "score": 45.2,      # Normalized trust score
    #   "label": "normal",  # "normal" or "anomaly"
    #   "raw_score": 4.52,  # Raw model score
    #   "confidence": 0.45  # Confidence (0-1)
    # }
```

### Via API

```bash
# Score an event
curl -X POST http://localhost:8000/api/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "user123",
    "session_id": "session456",
    "typing": {"avg_hold": 120, "avg_flight": 150},
    "mouse": {"speed": 2.5, "idle_time": 500},
    "device": {"screen_resolution": "1920x1080"}
  }'
```

## Retraining the Model

### When to Retrain

- After collecting real user data
- When false positive/negative rates are high
- When adding new features
- Periodically (e.g., monthly) to adapt to new patterns

### How to Retrain

1. **Option 1: Use synthetic data (current)**
   ```bash
   python train_model.py
   ```

2. **Option 2: Use real data (recommended for production)**
   - Export behavior events from database
   - Modify `train_model.py` to load real data
   - Train on actual user patterns

### Retraining with Real Data

Edit `train_model.py` to load from database:

```python
from app.db import SessionLocal
from app.models import BehaviorEvent
import pandas as pd

# Load real events
db = SessionLocal()
events = db.query(BehaviorEvent).all()

# Convert to DataFrame
data = []
for event in events:
    payload = event.payload
    data.append({
        'avg_hold': payload.get('typing', {}).get('avg_hold', 0),
        'avg_flight': payload.get('typing', {}).get('avg_flight', 0),
        'mouse_speed': payload.get('mouse', {}).get('speed', 0),
        'idle_time': payload.get('mouse', {}).get('idle_time', 0),
    })

df = pd.DataFrame(data)
# Continue with training...
```

## Model Performance

### Evaluation Metrics

After training, the model shows:
- Number of predicted normal vs anomaly samples
- Score distribution range
- Visualization plots

### Interpreting Scores

- **Score > 0**: Normal behavior (higher = more trustworthy)
- **Score < 0**: Anomalous behavior (more negative = more suspicious)
- **Label "normal"**: Model predicts legitimate user
- **Label "anomaly"**: Model detects suspicious patterns

### Thresholds

The API uses these thresholds:
- `score < 0` + `label == "anomaly"` → `action: "lock"` (high risk)
- `score >= 0` + `label == "anomaly"` → `action: "step_up"` (medium risk)
- `label == "normal"` → `action: "continue"` (low risk)

## Troubleshooting

### Model Not Found Error

```bash
# Train the model
python train_model.py

# Verify it exists
ls models/behavior_model.pkl
```

### Model Loading Errors

- Check file permissions
- Verify model file isn't corrupted
- Ensure all dependencies are installed: `pip install -r requirements.txt`

### Poor Performance

- Collect more training data
- Adjust `contamination` parameter in `train_model.py`
- Add more features (e.g., scroll patterns, click patterns)
- Try different algorithms (One-Class SVM, Local Outlier Factor)

### Model Too Strict/Loose

Adjust the `contamination` parameter:
- **Lower (0.05-0.10)**: Fewer false positives, more false negatives
- **Higher (0.20-0.30)**: More false positives, fewer false negatives

## Advanced Configuration

### Model Parameters

Edit `train_model.py` to tune:

```python
model = IsolationForest(
    contamination=0.15,      # Expected anomaly rate
    n_estimators=100,        # Number of trees (more = better, slower)
    max_samples='auto',      # Sample size for each tree
    random_state=42,          # For reproducibility
    n_jobs=-1                # Use all CPU cores
)
```

### Feature Engineering

Add more features in `extract_features()`:

```python
def extract_features(payload):
    # Existing features...
    scroll_speed = payload.get("scroll", {}).get("speed", 0)
    click_pattern = payload.get("clicks", {}).get("pattern", 0)
    # Add to feature array...
```

## Production Considerations

1. **Model Versioning**: Track model versions and performance
2. **A/B Testing**: Test new models before full deployment
3. **Monitoring**: Track false positive/negative rates
4. **Retraining Schedule**: Set up periodic retraining
5. **Backup Models**: Keep previous models for rollback

## Files

- `train_model.py` - Model training script
- `app/scoring.py` - Model loading and scoring
- `models/behavior_model.pkl` - Trained model (generated)
- `models/scaler.pkl` - Feature scaler (generated)
- `data/synthetic.csv` - Training data (generated)
- `data/cluster_plot.png` - Visualization (generated)

