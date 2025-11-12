# Quick Start: Testing

## Run Tests in 3 Steps

### 1. Install Dependencies
```bash
cd backend
pip install -r requirements.txt
```

### 2. Run All Tests
```bash
pytest
```

### 3. View Results
Tests will show:
- ✅ Passing tests
- ❌ Failing tests with error details
- Summary of test coverage

## Common Commands

```bash
# Run all tests with verbose output
pytest -v

# Run only API tests
pytest tests/test_api.py

# Run only scoring tests
pytest tests/test_scoring.py

# Run with coverage report
pytest --cov=app --cov-report=term-missing

# Run specific test
pytest tests/test_api.py::TestLoginEndpoint::test_login_with_new_user
```

## What Gets Tested?

✅ **API Endpoints**
- Login endpoint creates users and sessions
- Ingest endpoint processes behavior data
- Error handling for invalid inputs

✅ **ML Scoring**
- Feature extraction from behavior data
- Anomaly detection
- Score calculation

✅ **Database Models**
- User creation and retrieval
- Session management
- Event storage

✅ **Integration**
- Complete user flows
- Multiple user sessions
- Data persistence

## Troubleshooting

**"Model not found" error?**
```bash
# Generate the ML model first
python train_model.py
```

**Import errors?**
```bash
# Make sure you're in the backend directory
cd backend
# Install dependencies
pip install -r requirements.txt
```

**Database errors?**
- Tests use in-memory databases, so this shouldn't happen
- If it does, check that SQLAlchemy is installed correctly

## Next Steps

- See `TESTING.md` for comprehensive testing guide
- See `tests/README.md` for detailed test documentation
- Add your own tests in `tests/` directory

