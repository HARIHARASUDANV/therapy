"""
Emotion Detection and Therapy Recommendation API
Flask backend that uses H5 model for emotion detection and Gemini for therapy recommendations
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np
import base64
import os
import google.generativeai as genai
from PIL import Image, ImageOps
import io
import logging
import json
import random
import tensorflow as tf

# Alternative: Direct TensorFlow import (uncomment to force import and see errors)
# import tensorflow as tf

# Set TensorFlow environment variables before import
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'  # Reduce TensorFlow logging

# Import TensorFlow with error handling - this will show errors if there are compatibility issues
try:
    import tensorflow as tf
    TF_AVAILABLE = True
    print("✅ TensorFlow loaded successfully")
    print(f"📦 TensorFlow version: {tf.__version__}")
except ImportError as e:
    TF_AVAILABLE = False
    tf = None
    print(f"❌ TensorFlow import failed: {e}")
    print("🔄 Continuing with mock emotion detection...")
except Exception as e:
    TF_AVAILABLE = False
    tf = None
    print(f"❌ TensorFlow compatibility error: {e}")
    print("💡 Try: pip install tensorflow==2.15.0")
    print("🔄 Continuing with mock emotion detection...")

# Load environment variables
from dotenv import load_dotenv
load_dotenv()

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # Enable CORS for React frontend

# Global variables for model and configuration
emotion_model = None
emotion_labels = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'sad', 'surprised']

# Configure Gemini API
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', 'your_gemini_api_key_here')
if GEMINI_API_KEY and GEMINI_API_KEY != 'your_gemini_api_key_here':
    genai.configure(api_key=GEMINI_API_KEY)

def load_emotion_model():
    """Load the H5 emotion detection model with enhanced error handling"""
    global emotion_model
    
    if not TF_AVAILABLE:
        logger.warning("🚫 TensorFlow not available. Using mock emotion detection.")
        return False
        
    try:
        # Try multiple possible model paths
        model_paths = [
            './models/Emo0.1.h5',
            './public/Emo0.1.h5', 
            './Emo0.1.h5',
            '../models/Emo0.1.h5'
        ]
        
        model_path = None
        for path in model_paths:
            if os.path.exists(path):
                model_path = path
                break
                
        if not model_path:
            logger.warning("📁 No emotion model file found in expected locations")
            logger.info("🔍 Searched paths: " + ", ".join(model_paths))
            return False
        
        # Load model with error handling
        emotion_model = tf.keras.models.load_model(model_path)
        logger.info(f"✅ Emotion model loaded successfully from: {model_path}")
        logger.info(f"📊 Model input shape: {emotion_model.input_shape}")
        logger.info(f"📊 Model output shape: {emotion_model.output_shape}")
        return True
        
    except Exception as e:
        logger.error(f"❌ Failed to load emotion model: {str(e)}")
        emotion_model = None
        return False

def preprocess_image(image_data):
    """Preprocess image for emotion prediction using PIL only"""
    try:
        # Decode base64 image
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        image_bytes = base64.b64decode(image_data)
        image = Image.open(io.BytesIO(image_bytes))
        
        # Convert to RGB if needed
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        # Convert to grayscale using PIL
        gray_image = ImageOps.grayscale(image)
        
        # Resize to model input size (48x48 is common for emotion models)
        target_size = 48
        resized = gray_image.resize((target_size, target_size), Image.Resampling.LANCZOS)
        
        # Convert to numpy array
        image_array = np.array(resized)
        
        # Normalize pixel values to 0-1
        normalized = image_array.astype('float32') / 255.0
        
        # Reshape for model input [batch_size, height, width, channels]
        reshaped = normalized.reshape(1, target_size, target_size, 1)
        
        return reshaped
        
    except Exception as e:
        logger.error(f"Error preprocessing image: {str(e)}")
        raise

def predict_emotion(processed_image):
    """Predict emotion using the loaded model or provide realistic mock data"""
    global emotion_model
    
    # Enhanced mock emotion data when TensorFlow is not available
    if not TF_AVAILABLE or emotion_model is None:
        # Generate more realistic mock emotions
        emotions = ['happy', 'neutral', 'sad', 'angry', 'surprised', 'fearful', 'disgusted']
        weights = [0.25, 0.30, 0.15, 0.10, 0.08, 0.07, 0.05]  # Realistic distribution
        
        primary_emotion = random.choices(emotions, weights=weights)[0]
        confidence = random.randint(70, 95)
        
        # Generate realistic prediction distribution
        all_predictions = {}
        remaining_confidence = 100 - confidence
        
        for emotion in emotions:
            if emotion == primary_emotion:
                all_predictions[emotion] = confidence
            else:
                # Distribute remaining confidence among other emotions
                all_predictions[emotion] = random.randint(1, max(1, remaining_confidence // (len(emotions) - 1)))
        
        # Normalize to 100%
        total = sum(all_predictions.values())
        for emotion in all_predictions:
            all_predictions[emotion] = round((all_predictions[emotion] / total) * 100, 1)
        
        logger.info(f"🎭 Mock emotion detected: {primary_emotion} ({confidence}%)")
        
        return {
            'emotion': primary_emotion,
            'confidence': confidence,
            'all_predictions': all_predictions,
            'analysis_successful': True,
            'mock_data': True
        }
    
    # Real TensorFlow prediction
    try:
        # Predict using the loaded model
        predictions = emotion_model.predict(processed_image, verbose=0)
        
        # Get the highest probability emotion
        predicted_index = np.argmax(predictions[0])
        confidence = float(predictions[0][predicted_index])
        
        detected_emotion = emotion_labels[predicted_index]
        confidence_percentage = int(confidence * 100)
        
        # Check confidence threshold
        min_confidence = 60
        if confidence_percentage < min_confidence:
            raise Exception(f"Emotion confidence too low ({confidence_percentage}%) - need higher confidence for recommendations")
        
        # Create detailed predictions
        all_predictions = {
            emotion_labels[i]: round(float(predictions[0][i]) * 100, 1) 
            for i in range(len(emotion_labels))
        }
        
        logger.info(f"🎯 Real emotion detected: {detected_emotion} ({confidence_percentage}%)")
        
        return {
            'emotion': detected_emotion,
            'confidence': confidence_percentage,
            'all_predictions': all_predictions,
            'analysis_successful': True,
            'mock_data': False
        }
        
    except Exception as e:
        logger.error(f"❌ Error predicting emotion: {str(e)}")
        raise

def get_therapy_recommendations(emotion, confidence, user_context=None):
    """Generate therapy recommendations using Gemini AI ONLY - no hardcoded fallbacks"""
    try:
        if GEMINI_API_KEY == 'your_gemini_api_key_here' or not GEMINI_API_KEY:
            raise Exception("Gemini API key not configured - cannot generate therapy recommendations")
        
        # Create the model
        model = genai.GenerativeModel('gemini-pro')
        
        # Create a focused prompt for therapy based on detected emotion
        context_info = ""
        if user_context:
            context_info = f"\nUser context: {user_context}"
        
        prompt = f"""
        You are a compassionate and professional mental health therapist. 

        EMOTION DETECTED: {emotion} (Confidence: {confidence}%)
        {context_info}
        
        Based SOLELY on the detected emotion "{emotion}", please provide personalized therapy recommendations:
        
        1. Brief empathetic acknowledgment of their emotional state
        2. 5 specific therapeutic interventions/coping strategies for someone feeling {emotion}
        3. Immediate wellness techniques they can use right now
        4. Encouraging words for their journey
        5. When to seek additional professional help
        
        Keep your response warm, evidence-based, and specific to the {emotion} emotion.
        
        Format your response as a JSON object with these exact keys:
        {{
            "emotion_acknowledged": "{emotion}",
            "confidence_level": {confidence},
            "acknowledgment": "Brief empathetic response to feeling {emotion}",
            "therapy_recommendations": [
                "Specific therapy technique 1 for {emotion}",
                "Specific therapy technique 2 for {emotion}",
                "Specific therapy technique 3 for {emotion}",
                "Specific therapy technique 4 for {emotion}",
                "Specific therapy technique 5 for {emotion}"
            ],
            "immediate_coping": [
                "Quick technique 1 for {emotion}",
                "Quick technique 2 for {emotion}",
                "Quick technique 3 for {emotion}"
            ],
            "encouragement": "Supportive message for someone feeling {emotion}",
            "seek_help_when": "When to consider professional help for {emotion}"
        }}
        """
        
        response = model.generate_content(prompt)
        
        # Parse the response
        response_text = response.text.strip()
        
        # Clean the JSON response
        if '```json' in response_text:
            response_text = response_text.split('```json')[1].split('```')[0]
        elif '```' in response_text:
            response_text = response_text.split('```')[1]
        
        import json
        therapy_response = json.loads(response_text)
        
        logger.info(f"Generated therapy recommendations for emotion: {emotion} from Gemini AI")
        
        return therapy_response
        
    except Exception as e:
        logger.error(f"Error generating therapy recommendations: {str(e)}")
        # NO FALLBACK - raise exception to indicate no recommendations available
        raise Exception(f"Failed to generate therapy recommendations from Gemini: {str(e)}")

@app.route('/health', methods=['GET'])
def health_check():
    """Enhanced health check endpoint with detailed status"""
    try:
        import datetime
        tensorflow_status = "available" if TF_AVAILABLE else "unavailable"
        model_status = "loaded" if emotion_model is not None else "not_loaded"
        gemini_status = "configured" if (GEMINI_API_KEY and GEMINI_API_KEY != 'your_gemini_api_key_here') else "not_configured"
        
        return jsonify({
            'status': 'healthy',
            'timestamp': datetime.datetime.now().isoformat(),
            'services': {
                'tensorflow': tensorflow_status,
                'emotion_model': model_status,
                'gemini_ai': gemini_status
            },
            'capabilities': {
                'emotion_detection': TF_AVAILABLE and emotion_model is not None,
                'mock_emotions': True,
                'therapy_recommendations': gemini_status == 'configured'
            },
            'version': '1.0.0'
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'error': str(e)
        }), 500

@app.route('/predict_emotion', methods=['POST'])
def predict_emotion_endpoint():
    """Main endpoint for emotion detection and therapy recommendations"""
    try:
        data = request.get_json()
        
        if 'image' not in data:
            return jsonify({'error': 'No image data provided'}), 400
        
        image_data = data['image']
        user_context = data.get('context', '')
        
        # Preprocess image
        processed_image = preprocess_image(image_data)
        
        # Predict emotion - this will fail if model not loaded or confidence too low
        emotion_result = predict_emotion(processed_image)
        
        # Only get therapy recommendations if emotion analysis was successful
        therapy_recommendations = None
        if emotion_result.get('analysis_successful', False):
            try:
                therapy_recommendations = get_therapy_recommendations(
                    emotion_result['emotion'], 
                    emotion_result['confidence'],
                    user_context
                )
                logger.info(f"Generated therapy recommendations for {emotion_result['emotion']}")
            except Exception as therapy_error:
                logger.warning(f"Failed to generate therapy recommendations: {therapy_error}")
                # Continue without therapy recommendations
        
        # Build response
        response = {
            'emotion_detection': emotion_result,
            'status': 'success'
        }
        
        # Only include therapy if it was generated
        if therapy_recommendations:
            response['therapy'] = therapy_recommendations
            response['has_recommendations'] = True
        else:
            response['has_recommendations'] = False
            response['message'] = 'Emotion detected but no recommendations generated'
        
        return jsonify(response)
        
    except Exception as e:
        logger.error(f"Error in predict_emotion endpoint: {str(e)}")
        
        # Return error response with clear message
        error_response = {
            'error': str(e),
            'status': 'error',
            'has_recommendations': False
        }
        
        # Special handling for analysis failures
        if 'model not loaded' in str(e).lower():
            error_response['error'] = 'Emotion analysis model not available'
        elif 'confidence too low' in str(e).lower():
            error_response['error'] = 'Could not analyze emotion with sufficient confidence'
        
        return jsonify(error_response), 500

@app.route('/test_emotion', methods=['GET'])
def test_emotion():
    """Test endpoint with mock emotion for development"""
    try:
        import random
        mock_emotion = random.choice(emotion_labels)
        mock_confidence = random.randint(75, 95)
        
        # Only test if Gemini is available
        if GEMINI_API_KEY and GEMINI_API_KEY != 'your_gemini_api_key_here':
            therapy_recommendations = get_therapy_recommendations(mock_emotion, mock_confidence)
            
            return jsonify({
                'emotion_detection': {
                    'emotion': mock_emotion,
                    'confidence': mock_confidence,
                    'all_predictions': {label: round(random.random(), 3) for label in emotion_labels},
                    'analysis_successful': True
                },
                'therapy': therapy_recommendations,
                'has_recommendations': True,
                'status': 'success (mock data with real Gemini therapy)'
            })
        else:
            return jsonify({
                'emotion_detection': {
                    'emotion': mock_emotion,
                    'confidence': mock_confidence,
                    'all_predictions': {label: round(random.random(), 3) for label in emotion_labels},
                    'analysis_successful': True
                },
                'has_recommendations': False,
                'status': 'success (mock data - no Gemini API configured)'
            })
        
    except Exception as e:
        logger.error(f"Error in test endpoint: {str(e)}")
        return jsonify({
            'error': str(e),
            'status': 'error'
        }), 500

if __name__ == '__main__':
    print("=" * 60)
    print("🚀 EMOTION DETECTION & THERAPY API")
    print("=" * 60)
    
    # Load the emotion model
    model_loaded = load_emotion_model()
    
    if model_loaded:
        print("✅ Emotion detection model: LOADED")
    elif TF_AVAILABLE:
        print("⚠️  Emotion detection model: NOT FOUND (using mock data)")
    else:
        print("⚠️  TensorFlow: NOT AVAILABLE (using mock emotions)")
    
    # Check Gemini configuration
    if GEMINI_API_KEY and GEMINI_API_KEY != 'your_gemini_api_key_here':
        print("✅ Gemini AI: CONFIGURED")
        print("🧠 Therapy recommendations: ENABLED")
    else:
        print("❌ Gemini AI: NOT CONFIGURED")
        print("💡 Set GEMINI_API_KEY environment variable for therapy features")
    
    print("=" * 60)
    print("� Server starting on: http://localhost:5000")
    print("� Available endpoints:")
    print("   📊 GET  /health         - System health check")
    print("   🎭 POST /predict_emotion - Emotion analysis + therapy")
    print("   🧪 GET  /test_emotion   - Test with mock data")
    print("=" * 60)
    
    try:
        app.run(debug=True, host='0.0.0.0', port=5000)
    except KeyboardInterrupt:
        print("\n👋 Server stopped by user")
    except Exception as e:
        print(f"\n❌ Server error: {e}")
        logger.error(f"Server startup failed: {e}")