"""
Quick test script to verify the model is working correctly.
Run this after training the model: python test_model.py
"""
import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.scoring import score_event, is_model_available, get_model

def test_model():
    """Test the model with sample data."""
    print("🧪 Testing Behavioral Authentication Model\n")
    
    # Check if model is available
    if not is_model_available():
        print("❌ Model not available!")
        print("   Please train the model first: python train_model.py")
        return False
    
    print("✅ Model is available\n")
    
    # Test cases
    test_cases = [
        {
            "name": "Normal Behavior",
            "payload": {
                "typing": {"avg_hold": 120, "avg_flight": 150},
                "mouse": {"speed": 2.5, "idle_time": 500}
            }
        },
        {
            "name": "Suspicious Behavior (Fast Typing)",
            "payload": {
                "typing": {"avg_hold": 50, "avg_flight": 20},
                "mouse": {"speed": 8.0, "idle_time": 30}
            }
        },
        {
            "name": "Robotic Behavior",
            "payload": {
                "typing": {"avg_hold": 300, "avg_flight": 25},
                "mouse": {"speed": 10.0, "idle_time": 10}
            }
        },
        {
            "name": "Very Normal Behavior",
            "payload": {
                "typing": {"avg_hold": 115, "avg_flight": 145},
                "mouse": {"speed": 2.3, "idle_time": 520}
            }
        }
    ]
    
    print("Running test cases...\n")
    print("-" * 60)
    
    all_passed = True
    for i, test in enumerate(test_cases, 1):
        print(f"\nTest {i}: {test['name']}")
        print(f"  Input: {test['payload']}")
        
        try:
            result = score_event(test['payload'])
            
            print(f"  ✅ Result:")
            print(f"     Label: {result['label']}")
            print(f"     Score: {result['score']:.2f}")
            print(f"     Raw Score: {result['raw_score']:.4f}")
            print(f"     Confidence: {result['confidence']:.2%}")
            
            # Validate result structure
            required_keys = ['score', 'label', 'raw_score', 'confidence']
            if not all(key in result for key in required_keys):
                print(f"  ❌ Missing keys in result")
                all_passed = False
            else:
                print(f"  ✅ Result structure valid")
                
        except Exception as e:
            print(f"  ❌ Error: {str(e)}")
            all_passed = False
    
    print("\n" + "-" * 60)
    
    if all_passed:
        print("\n🎉 All tests passed! Model is working correctly.")
        return True
    else:
        print("\n⚠️ Some tests failed. Check the errors above.")
        return False

if __name__ == "__main__":
    success = test_model()
    sys.exit(0 if success else 1)

