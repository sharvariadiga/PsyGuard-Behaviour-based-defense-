# Testing Guide

This directory contains comprehensive tests for the Behavioral Authentication backend.

## Setup

1. Install testing dependencies:
```bash
cd backend
pip install -r requirements.txt
```

2. Ensure the ML model exists:
```bash
# The model should be at backend/models/behavior_model.pkl
# If missing, run: python train_model.py
```

## Running Tests

### Run all tests
```bash
pytest
```

### Run specific test file
```bash
pytest tests/test_api.py
pytest tests/test_scoring.py
pytest tests/test_models.py
```

### Run with verbose output
```bash
pytest -v
```

### Run with coverage report
```bash
pytest --cov=app --cov-report=html
```

### Run specific test
```bash
pytest tests/test_api.py::TestLoginEndpoint::test_login_with_new_user
```

## Test Structure

### `test_api.py`
Tests for FastAPI endpoints:
- Root endpoint (`/`)
- Login endpoint (`/api/login`)
- Ingest endpoint (`/api/ingest`)
- Error handling and edge cases

### `test_scoring.py`
Unit tests for the ML scoring module:
- Feature extraction
- Event scoring
- Anomaly detection logic

### `test_models.py`
Database model tests:
- User model
- Session model
- BehaviorEvent model
- RiskLog model

### `conftest.py`
Pytest fixtures and configuration:
- Database session fixtures
- Test client fixtures
- Sample data fixtures

## Test Database

Tests use an in-memory SQLite database that is created fresh for each test. This ensures:
- Tests are isolated
- No side effects between tests
- Fast test execution

## Writing New Tests

1. Create test functions with `test_` prefix
2. Use fixtures from `conftest.py` (e.g., `client`, `db_session`)
3. Follow the existing test patterns
4. Use descriptive test names

Example:
```python
def test_my_new_feature(client, sample_behavior_payload):
    """Test description."""
    response = client.post("/api/my-endpoint", json=sample_behavior_payload)
    assert response.status_code == 200
```

## Continuous Integration

These tests are designed to run in CI/CD pipelines. They:
- Don't require external services
- Use in-memory databases
- Are deterministic
- Run quickly

