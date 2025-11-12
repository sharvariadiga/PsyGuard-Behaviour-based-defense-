"""
Train behavioral authentication model using Isolation Forest.

This script generates synthetic behavioral data and trains an anomaly detection model.
Run this script to create/update the model: python train_model.py
"""
import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
import joblib
import os
import matplotlib.pyplot as plt
from pathlib import Path

# Configuration
DATA_DIR = Path("data")
MODEL_DIR = Path("models")
DATA_DIR.mkdir(exist_ok=True)
MODEL_DIR.mkdir(exist_ok=True)

RANDOM_STATE = 42
CONTAMINATION = 0.15  # Expected proportion of anomalies

print("🔄 Generating synthetic behavioral data...")

# Generate normal user behavior data
# Normal typing: moderate hold times, reasonable flight times
# Normal mouse: moderate speed, some idle time
normal = pd.DataFrame({
    'avg_hold': np.random.normal(120, 20, 1000),      # ms - key hold time
    'avg_flight': np.random.normal(150, 30, 1000),    # ms - time between keys
    'mouse_speed': np.random.normal(2.5, 0.5, 1000),  # pixels/ms
    'idle_time': np.random.normal(500, 100, 1000),   # ms - idle between actions
    'label': 0
})

# Generate attack/anomalous behavior data
# Attack patterns: very different timing, robotic movements
attack = pd.DataFrame({
    'avg_hold': np.random.normal(250, 50, 200),       # Much longer holds
    'avg_flight': np.random.normal(30, 10, 200),      # Very short flights (typing too fast)
    'mouse_speed': np.random.normal(8, 2, 200),       # Very fast mouse
    'idle_time': np.random.normal(50, 20, 200),       # Very little idle (robotic)
    'label': 1
})

# Combine datasets
df = pd.concat([normal, attack], ignore_index=True)

# Shuffle the data
df = df.sample(frac=1, random_state=RANDOM_STATE).reset_index(drop=True)

# Save dataset
csv_path = DATA_DIR / "synthetic.csv"
df.to_csv(csv_path, index=False)
print(f"✅ Synthetic dataset created: {csv_path}")
print(f"   - Normal samples: {len(normal)}")
print(f"   - Attack samples: {len(attack)}")
print(f"   - Total samples: {len(df)}")

# Prepare features for training
feature_cols = ['avg_hold', 'avg_flight', 'mouse_speed', 'idle_time']
X = df[feature_cols].values

# Optional: Scale features (IsolationForest can work without scaling, but it helps)
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

print("🤖 Training Isolation Forest model...")

# Train Isolation Forest
# IsolationForest is good for anomaly detection - it learns what's "normal"
model = IsolationForest(
    contamination=CONTAMINATION,
    random_state=RANDOM_STATE,
    n_estimators=100,
    max_samples='auto',
    n_jobs=-1  # Use all CPU cores
)

model.fit(X_scaled)

# Evaluate on training data (for info)
predictions = model.predict(X_scaled)
scores = model.decision_function(X_scaled)

normal_predicted = (predictions == 1).sum()
anomaly_predicted = (predictions == -1).sum()

print(f"📊 Model evaluation:")
print(f"   - Predicted normal: {normal_predicted}")
print(f"   - Predicted anomalies: {anomaly_predicted}")
print(f"   - Score range: [{scores.min():.2f}, {scores.max():.2f}]")

# Save model and scaler
model_path = MODEL_DIR / "behavior_model.pkl"
scaler_path = MODEL_DIR / "scaler.pkl"

joblib.dump(model, model_path)
joblib.dump(scaler, scaler_path)

print(f"✅ Model saved: {model_path}")
print(f"✅ Scaler saved: {scaler_path}")

# Create visualization
print("📈 Creating visualization...")
plt.figure(figsize=(12, 5))

# Plot 1: Mouse speed vs Typing hold time
plt.subplot(1, 2, 1)
plt.scatter(df['mouse_speed'], df['avg_hold'], c=df['label'], 
           cmap='RdYlGn', alpha=0.6, s=20)
plt.xlabel("Mouse Speed (pixels/ms)")
plt.ylabel("Typing Hold Time (ms)")
plt.title("Behavioral Clusters (Normal vs Attack)")
plt.colorbar(label='Label (0=Normal, 1=Attack)')
plt.grid(True, alpha=0.3)

# Plot 2: Flight time vs Idle time
plt.subplot(1, 2, 2)
plt.scatter(df['avg_flight'], df['idle_time'], c=df['label'], 
           cmap='RdYlGn', alpha=0.6, s=20)
plt.xlabel("Typing Flight Time (ms)")
plt.ylabel("Idle Time (ms)")
plt.title("Timing Patterns")
plt.colorbar(label='Label (0=Normal, 1=Attack)')
plt.grid(True, alpha=0.3)

plt.tight_layout()
plot_path = DATA_DIR / "cluster_plot.png"
plt.savefig(plot_path, dpi=150, bbox_inches='tight')
print(f"✅ Visualization saved: {plot_path}")

print("\n🎉 Model training complete!")
print(f"\nTo use the model, ensure it's loaded in app/scoring.py")
print(f"Model will be automatically loaded when the API starts.")