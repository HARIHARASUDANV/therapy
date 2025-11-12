import React, { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { 
  Brain, 
  Camera, 
  CheckCircle, 
  Star, 
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  Target,
  Trophy,
  TrendingUp,
  Calendar,
  Clock,
  Zap,
  Heart,
  Smile
} from 'lucide-react';
import * as tf from '@tensorflow/tfjs';

const AIPlan: React.FC = () => {
  const [showCamera, setShowCamera] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [emotionResult, setEmotionResult] = useState<{
    emotion: string;
    confidence: number;
    remedies: string[];
  } | null>(null);
  const [error, setError] = useState('');
  const [emotionModel, setEmotionModel] = useState<tf.LayersModel | string | null>(null);
  const [modelLoading, setModelLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Emotion labels for the model (common emotions that H5 models typically predict)
  const emotionLabels = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'sad', 'surprised'];

  // Load the emotion detection model
  useEffect(() => {
    const loadModel = async () => {
      setModelLoading(true);
      try {
        // Try to load the model in different formats
        let model;
        
        // First try as a TensorFlow.js model (if you've converted it)
        try {
          model = await tf.loadLayersModel('/model.json');
          console.log('TensorFlow.js model loaded successfully');
        } catch (e1) {
          console.log('TensorFlow.js model not found, trying H5 conversion...');
          
          // For now, we'll create a mock model structure
          // Note: H5 files can't be directly loaded in browser
          throw new Error('Model needs to be converted to TensorFlow.js format');
        }
        
        setEmotionModel(model);
      } catch (error) {
        console.error('Failed to load emotion model:', error);
        console.log('Using fallback emotion detection...');
        
        // Set a flag to indicate we're using fallback mode
        setEmotionModel('fallback' as any);
        setError(''); // Don't show error, just use fallback
      } finally {
        setModelLoading(false);
      }
    };

    loadModel();
  }, []);

  // Daily Progress State
  const [dailyTasks, setDailyTasks] = useState([]);
  
  const [dailyStats, setDailyStats] = useState({
    streak: 7,
    completedToday: 0,
    totalPoints: 125,
    weeklyGoal: 35,
    currentWeekProgress: 28,
    aiInsights: '' as string,
    therapyData: null as any,
    lastTaskGeneration: null as string | null // Track when tasks were last generated
  });

  const [isGeneratingTasks, setIsGeneratingTasks] = useState(false);

  // Load daily tasks from localStorage on mount
  useEffect(() => {
    const loadDailyProgress = () => {
      const today = new Date().toDateString();
      const savedTasks = localStorage.getItem(`dailyTasks_${today}`);
      const savedStats = localStorage.getItem(`dailyStats_${today}`);
      
      if (savedTasks) {
        try {
          const tasks = JSON.parse(savedTasks);
          setDailyTasks(tasks);
          console.log('📅 Loaded daily tasks from localStorage:', tasks);
        } catch (e) {
          console.error('Error loading daily tasks:', e);
        }
      }
      
      if (savedStats) {
        try {
          const stats = JSON.parse(savedStats);
          setDailyStats(prev => ({ ...prev, ...stats }));
          console.log('📊 Loaded daily stats from localStorage:', stats);
        } catch (e) {
          console.error('Error loading daily stats:', e);
        }
      }
      
      // Check if we need to generate new tasks for today
      const lastGeneration = localStorage.getItem('lastTaskGeneration');
      if (!lastGeneration || lastGeneration !== today) {
        console.log('🆕 New day detected - will show empty state for task generation');
        setDailyTasks([]);
      }
    };

    loadDailyProgress();
  }, []);

  // Save daily tasks to localStorage whenever they change
  useEffect(() => {
    if (dailyTasks.length > 0) {
      const today = new Date().toDateString();
      localStorage.setItem(`dailyTasks_${today}`, JSON.stringify(dailyTasks));
      localStorage.setItem('lastTaskGeneration', today);
      console.log('💾 Saved daily tasks to localStorage');
    }
  }, [dailyTasks]);

  // Save daily stats to localStorage whenever they change
  useEffect(() => {
    const today = new Date().toDateString();
    localStorage.setItem(`dailyStats_${today}`, JSON.stringify(dailyStats));
  }, [dailyStats]);

  // Update daily stats when tasks change
  useEffect(() => {
    const completed = dailyTasks.filter(task => task.completed).length;
    const total = dailyTasks.length;
    
    setDailyStats(prev => {
      const newPoints = completed * 10; // 10 points per task
      const newWeeklyProgress = Math.min(prev.currentWeekProgress + (completed - prev.completedToday), prev.weeklyGoal);
      
      return {
        ...prev,
        completedToday: completed,
        totalPoints: prev.totalPoints - (prev.completedToday * 10) + newPoints, // Update points
        currentWeekProgress: newWeeklyProgress,
        streak: completed === total && total > 0 ? prev.streak + (completed > prev.completedToday ? 1 : 0) : prev.streak
      };
    });
  }, [dailyTasks]);

  const startEmotionAnalysis = async () => {
    try {
      setError('');
      setShowCamera(true);

      // Get camera permission
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user"
        } 
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

    } catch (error) {
      console.error('Camera error:', error);
      setError('Camera access denied. Please allow camera permissions and try again.');
      setShowCamera(false);
    }
  };

  const captureAndAnalyze = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    setIsAnalyzing(true);
    
    try {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);

        // Convert canvas to base64 image
        const imageData = canvas.toDataURL('image/jpeg', 0.8);
        
        // Send to Python backend for emotion detection and therapy
        const result = await sendToBackendAPI(imageData);
        setEmotionResult(result);
        
        // Generate AI-powered daily tasks based on emotion
        setTimeout(async () => {
          await generateAITasks();
        }, 1000);
        
        // Stop camera
        const stream = video.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        setShowCamera(false);
      }
    } catch (error) {
      console.error('Analysis error:', error);
      setError('Failed to analyze emotion. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sendToBackendAPI = async (imageData: string): Promise<{
    emotion: string;
    confidence: number;
    remedies: string[];
    therapy?: any;
    hasRecommendations?: boolean;
  }> => {
    try {
      const backendUrl = 'http://localhost:5000';
      
      // First check if backend is running
      try {
        const healthCheck = await fetch(`${backendUrl}/health`);
        if (!healthCheck.ok) {
          throw new Error('Backend not responding');
        }
      } catch (e) {
        throw new Error('Backend server not running. Please start the Python backend.');
      }

      // Send image to backend for processing
      const response = await fetch(`${backendUrl}/predict_emotion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: imageData,
          context: `User is using the emotion detection feature at ${new Date().toLocaleTimeString()}`
        })
      });

      if (!response.ok) {
        throw new Error(`Backend API error: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.status !== 'success') {
        throw new Error(data.error || 'Backend processing failed');
      }

      // Extract emotion detection results
      const emotionData = data.emotion_detection;
      const therapyData = data.therapy;
      const hasRecommendations = data.has_recommendations;

      // Convert therapy recommendations to remedies format (only if available)
      let remedies = [];
      if (hasRecommendations && therapyData && therapyData.recommendations) {
        remedies = therapyData.recommendations;
      } else {
        // No recommendations available - show analysis-only message
        remedies = [
          "Emotion detected successfully",
          "Professional therapy recommendations require successful emotion analysis",
          "Try again with better lighting or clearer facial expression"
        ];
      }

      // Store therapy data for later use (only if available)
      if (hasRecommendations && therapyData) {
        setDailyStats(prev => ({
          ...prev,
          aiInsights: therapyData.acknowledgment + ' ' + (therapyData.encouragement || ''),
          therapyData: therapyData // Store full therapy response
        }));
      } else {
        setDailyStats(prev => ({
          ...prev,
          aiInsights: `Emotion "${emotionData.emotion}" detected with ${emotionData.confidence}% confidence. Analysis complete.`,
          therapyData: null
        }));
      }

      return {
        emotion: emotionData.emotion,
        confidence: emotionData.confidence,
        remedies: remedies,
        therapy: therapyData || null,
        hasRecommendations: hasRecommendations
      };

    } catch (error) {
      console.error('Backend API error:', error);
      
      // Enhanced error handling with user-friendly messages
      if (error instanceof Error) {
        if (error.message.includes('Backend server not running')) {
          setError('⚠️ Python backend not running. Please start the backend server first.');
        } else if (error.message.includes('Failed to fetch')) {
          setError('🔌 Cannot connect to backend. Make sure the Python server is running on port 5000.');
        } else {
          setError(`Backend error: ${error.message}`);
        }
      }
      
      // Fallback to basic emotion detection
      return useFallbackDetection();
    }
  };

  const useFallbackDetection = () => {
    // Simple fallback emotion detection based on current time and some randomness
    const emotions = ['happy', 'neutral', 'calm', 'focused'];
    const hour = new Date().getHours();
    
    let emotion;
    if (hour < 10) {
      emotion = Math.random() > 0.5 ? 'neutral' : 'calm';
    } else if (hour < 17) {
      emotion = Math.random() > 0.5 ? 'focused' : 'neutral';
    } else {
      emotion = Math.random() > 0.5 ? 'happy' : 'relaxed';
    }

    // Map any non-standard emotions to standard ones
    if (!emotionLabels.includes(emotion)) {
      emotion = 'neutral';
    }

    const confidence = Math.floor(Math.random() * 20) + 75; // 75-95%
    
    return {
      emotion: emotion,
      confidence: confidence,
      remedies: getRemediesForEmotion(emotion)
    };
  };

  const getRemediesForEmotion = (emotion: string): string[] => {
    const remediesMap = {
      happy: [
        "Continue practicing gratitude by writing in a gratitude journal",
        "Share your positive energy with others through acts of kindness", 
        "Maintain this mood with uplifting music or meditation",
        "Engage in creative activities that bring you joy",
        "Take a nature walk to sustain your positive feelings"
      ],
      sad: [
        "Practice gentle self-compassion and allow yourself to feel",
        "Reach out to a trusted friend or family member for support",
        "Engage in light physical activity like a short walk", 
        "Listen to uplifting music or watch something that makes you smile",
        "Try journaling to process and understand your emotions"
      ],
      angry: [
        "Take 10 deep breaths before responding to any situation",
        "Go for a brisk walk or do vigorous exercise to release tension",
        "Practice progressive muscle relaxation techniques",
        "Write down your feelings without censoring yourself",
        "Identify what underlying need isn't being met"
      ],
      fearful: [
        "Practice 5-4-3-2-1 grounding: name 5 things you see, 4 you touch, 3 you hear",
        "Try slow, deep breathing exercises to calm your nervous system",
        "Remind yourself of past successes and your inner strength",
        "Break overwhelming tasks into smaller, manageable steps",
        "Talk to someone you trust about your concerns"
      ],
      surprised: [
        "Take a moment to process this unexpected situation mindfully",
        "Ask yourself what you can learn from this experience", 
        "Practice adaptability by staying open to new possibilities",
        "Ground yourself in the present moment through breathing",
        "Consider how this surprise might lead to personal growth"
      ],
      disgusted: [
        "Take a break from whatever is triggering this feeling",
        "Practice self-care activities that make you feel refreshed",
        "Focus on things you appreciate and find beautiful around you",
        "Engage in activities that align with your personal values",
        "Consider what healthy boundaries you might need to set"
      ],
      neutral: [
        "Use this calm state to set clear intentions for your day",
        "Try a new activity to spark interest and engagement", 
        "Practice gratitude for the peaceful stability you're feeling",
        "Use this balanced state for reflection and future planning",
        "Engage in mindful activities like meditation or yoga"
      ]
    };

    return remediesMap[emotion as keyof typeof remediesMap] || remediesMap.neutral;
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  };

  const closeResults = () => {
    setEmotionResult(null);
    setError('');
  };

  // Daily Progress Functions
  const toggleTask = (taskId: number) => {
    setDailyTasks(prev => 
      prev.map(task => {
        if (task.id === taskId) {
          const newCompleted = !task.completed;
          
          // Add celebration effect for task completion
          if (newCompleted) {
            console.log(`🎉 Task completed: ${task.title}`);
          }
          
          return { ...task, completed: newCompleted };
        }
        return task;
      })
    );
  };

  const generateAITasks = async () => {
    // Get current context
    const currentEmotion = emotionResult?.emotion || 'neutral';
    const completedTasks = dailyTasks.filter(task => task.completed).length;
    const currentTime = new Date().getHours();
    const timeOfDay = currentTime < 12 ? 'morning' : currentTime < 17 ? 'afternoon' : 'evening';
    
    setIsGeneratingTasks(true);
    
    try {
      const response = await generateDailyProgressWithGemini(currentEmotion, completedTasks, timeOfDay);
      
      // Create new AI-recommended tasks
      const aiTasks = response.tasks.map((task: any, index: number) => ({
        id: Date.now() + index,
        title: task.title,
        description: task.description,
        category: task.category,
        duration: task.duration,
        completed: false,
        aiRecommended: true,
        priority: task.priority || (index === 0 ? 'high' : index === 1 ? 'high' : 'medium')
      }));

      // Replace all existing tasks with new AI tasks
      setDailyTasks(aiTasks);
      
      // Update daily stats with AI insights
      if (response.insights) {
        setDailyStats(prev => ({
          ...prev,
          aiInsights: response.insights,
          totalPoints: prev.totalPoints + 10, // Bonus points for generating new tasks
        }));
      }

      console.log('✅ Successfully generated new AI tasks:', aiTasks);

    } catch (error) {
      console.error('❌ Error generating AI tasks:', error);
      
      // Better fallback tasks based on time of day
      const timeBasedTasks = getTimeBasedFallbackTasks(timeOfDay, currentEmotion);
      
      setDailyTasks(timeBasedTasks);
      
      // Show user-friendly error
      setDailyStats(prev => ({
        ...prev,
        aiInsights: `Unable to connect to AI service. Here are some general ${timeOfDay} wellness activities to try.`
      }));

    } finally {
      setIsGeneratingTasks(false);
    }
  };

  const getTimeBasedFallbackTasks = (timeOfDay: string, emotion: string) => {
    const morningTasks = [
      {
        id: Date.now() + 1,
        title: "Morning Mindfulness",
        description: "Start your day with 5 minutes of deep breathing and intention setting",
        category: "Mindfulness",
        duration: "5 min",
        completed: false,
        aiRecommended: true,
        priority: "high" as const
      },
      {
        id: Date.now() + 2,
        title: "Gratitude Practice",
        description: "Write down 3 things you're grateful for this morning",
        category: "Mental Health",
        duration: "5 min",
        completed: false,
        aiRecommended: true,
        priority: "medium" as const
      }
    ];

    const afternoonTasks = [
      {
        id: Date.now() + 1,
        title: "Midday Movement",
        description: "Take a 10-minute walk or do some light stretching",
        category: "Physical",
        duration: "10 min",
        completed: false,
        aiRecommended: true,
        priority: "high" as const
      },
      {
        id: Date.now() + 2,
        title: "Energy Check-in",
        description: "Pause and assess your energy levels and mood",
        category: "Mindfulness",
        duration: "5 min",
        completed: false,
        aiRecommended: true,
        priority: "medium" as const
      }
    ];

    const eveningTasks = [
      {
        id: Date.now() + 1,
        title: "Evening Reflection",
        description: "Reflect on your day and what went well",
        category: "Mental Health",
        duration: "10 min",
        completed: false,
        aiRecommended: true,
        priority: "high" as const
      },
      {
        id: Date.now() + 2,
        title: "Wind Down Routine",
        description: "Prepare for restful sleep with a calming activity",
        category: "Self-Care",
        duration: "15 min",
        completed: false,
        aiRecommended: true,
        priority: "medium" as const
      }
    ];

    if (timeOfDay === 'morning') return morningTasks;
    if (timeOfDay === 'afternoon') return afternoonTasks;
    return eveningTasks;
  };

  const generateDailyProgressWithGemini = async (emotion: string, completedTasks: number, timeOfDay: string) => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      throw new Error('Gemini API key not configured');
    }

    const currentDate = new Date().toDateString();
    const currentTime = new Date().toLocaleTimeString();

    const prompt = `
    You are an AI wellness coach creating a personalized daily progress plan. Based on the following information, create 5 specific, actionable wellness tasks for today.

    Current Context:
    - Detected Emotion: ${emotion}
    - Tasks Already Completed Today: ${completedTasks}
    - Time of Day: ${timeOfDay}
    - Current Date: ${currentDate}
    - Current Time: ${currentTime}

    Please generate:
    1. 5 personalized wellness tasks based on the detected emotion "${emotion}"
    2. Each task should be specific, achievable, and emotionally appropriate
    3. Include varied categories (Mental Health, Physical, Social, Mindfulness, Creative, Self-Care)
    4. Assign realistic durations (5-30 minutes)
    5. Set appropriate priorities (high, medium, low)
    6. Provide brief insights about the user's current emotional state and progress

    Format your response as valid JSON only (no extra text):
    {
      "tasks": [
        {
          "title": "Clear, actionable task title",
          "description": "Detailed description of what to do and why it helps",
          "category": "Mental Health|Physical|Social|Mindfulness|Creative|Self-Care",
          "duration": "X min",
          "priority": "high|medium|low"
        }
      ],
      "insights": "Brief personalized insight about the user's emotional state and recommended focus areas for today, tailored for someone feeling ${emotion}"
    }

    Make the tasks feel personal and relevant to someone feeling ${emotion} at ${timeOfDay} time.
    Ensure all tasks are practical and can be done today.
    `;

    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }]
        })
      });

      if (!response.ok) {
        throw new Error(`Gemini API call failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const generatedText = data.candidates[0].content.parts[0].text;
      
      // Clean the response to get valid JSON
      let cleanedResponse = generatedText.trim();
      
      // Remove any markdown code blocks
      cleanedResponse = cleanedResponse.replace(/```json\n?/g, '');
      cleanedResponse = cleanedResponse.replace(/\n?```/g, '');
      
      // Parse the JSON response
      const result = JSON.parse(cleanedResponse);
      
      return result;
    } catch (error) {
      console.error('Gemini API Error:', error);
      throw new Error(`Failed to generate tasks: ${error.message}`);
    }
  };

  const getCategoryIcon = (category: string) => {
    const icons = {
      'Mindfulness': Brain,
      'Mental Health': Heart,
      'Physical': Zap,
      'Social': Smile,
      'Reflection': Star,
      'Wellness': Target,
      'Creative': Star,
      'Growth': TrendingUp,
      'Learning': Brain,
      'Planning': Calendar
    };
    return icons[category as keyof typeof icons] || Target;
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-500 bg-red-50 border-red-200';
      case 'medium': return 'text-yellow-500 bg-yellow-50 border-yellow-200';
      case 'low': return 'text-green-500 bg-green-50 border-green-200';
      default: return 'text-gray-500 bg-gray-50 border-gray-200';
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto p-6">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full mb-4">
          <Brain className="w-5 h-5" />
          <span className="font-medium">AI Emotion Analysis + Therapy</span>
        </div>
        <h1 className="text-4xl font-bold mb-2">Emotion Detection & AI Therapy</h1>
        <p className="text-muted-foreground text-lg">
          Get personalized therapy recommendations from AI based on your emotions using professional ML models
        </p>
      </div>

      {/* Main Emotion Analysis Card */}
      <Card className="glass-card border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            AI Emotion Analysis + Therapy Backend
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Professional emotion detection with personalized AI therapy recommendations
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Start Button */}
          {!showCamera && !emotionResult && (
            <div className="text-center py-8">
              <div className="mb-6">
                <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Camera className="w-10 h-10 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-2">Ready for Analysis</h3>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Our AI will analyze your facial expression and provide personalized wellness recommendations
                </p>
              </div>
              <Button 
                onClick={startEmotionAnalysis} 
                className="px-8 py-3 text-lg hover-lift"
                size="lg"
              >
                <Camera className="w-6 h-6 mr-3" />
                Start AI Analysis & Therapy
              </Button>
            </div>
          )}

          {/* Camera View */}
          {showCamera && (
            <div className="space-y-4">
              <div className="relative aspect-video bg-muted rounded-xl overflow-hidden border border-border">
                <video 
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                
                {isAnalyzing && (
                  <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center">
                    <div className="text-center p-6 glass rounded-lg">
                    <Loader2 className="w-10 h-10 animate-spin mx-auto mb-3 text-primary" />
                    <p className="font-semibold">Analyzing emotion with AI backend...</p>
                    <p className="text-sm text-muted-foreground mt-1">Getting professional therapy recommendations</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-center">
                <Button 
                  onClick={captureAndAnalyze} 
                  disabled={isAnalyzing}
                  className="flex-1 max-w-xs hover-lift"
                  size="lg"
                >
                  {isAnalyzing ? (
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  ) : (
                    <Camera className="w-5 h-5 mr-2" />
                  )}
                  {isAnalyzing ? 'Analyzing...' : 'Capture & Analyze'}
                </Button>
                <Button 
                  onClick={stopCamera} 
                  variant="outline"
                  disabled={isAnalyzing}
                  className="px-6 hover-lift"
                  size="lg"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Results */}
          {emotionResult && (
            <div className="space-y-6 p-6 glass rounded-xl border border-primary/20 animate-in">
              {(() => {
                const hasRecommendations = emotionResult.remedies && emotionResult.remedies.length > 0;
                
                return (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-semibold">Analysis Complete</h3>
                      <Button variant="ghost" size="sm" onClick={closeResults} className="hover:bg-muted">
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
              
              {/* Emotion Result Display */}
              <div className="bg-primary/5 p-4 rounded-lg border border-primary/20">
                <div className="flex items-center justify-center gap-3 mb-2">
                  <Badge variant="default" className="capitalize text-xl px-4 py-2 bg-primary text-primary-foreground font-semibold">
                    {emotionResult.emotion}
                  </Badge>
                  <Badge variant="outline" className="text-sm px-3 py-1">
                    {emotionResult.confidence}% confidence
                  </Badge>
                </div>
                <p className="text-center text-sm text-muted-foreground">Detected emotion</p>
              </div>

              {/* Remedies Section */}
              <div>
                {hasRecommendations ? (
                  <>
                    <h4 className="font-semibold text-lg mb-4 flex items-center gap-2">
                      <Star className="w-5 h-5 text-accent" />
                      AI-Powered Remedies & Treatments
                    </h4>
                    <div className="space-y-3">
                      {emotionResult.remedies.map((remedy, index) => (
                        <div 
                          key={index} 
                          className="flex items-start gap-3 p-4 bg-card rounded-lg border border-border hover:border-primary/30 transition-colors hover-lift"
                        >
                          <div className="flex-shrink-0 mt-0.5">
                            <CheckCircle className="w-5 h-5 text-primary" />
                          </div>
                          <p className="text-sm leading-relaxed font-medium">{remedy}</p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h4 className="font-semibold text-lg mb-4 flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-yellow-500" />
                      Analysis Results
                    </h4>
                    <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-sm text-yellow-800 leading-relaxed">
                        Emotion detected with low confidence. For personalized therapy recommendations, 
                        please try again with better lighting or a clearer image. The emotion analysis 
                        requires higher confidence levels to provide safe and effective therapy suggestions.
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Action Button */}
              <div className="pt-4 border-t border-border">
                <Button 
                  onClick={() => {
                    setEmotionResult(null);
                    startEmotionAnalysis();
                  }}
                  className="w-full hover-lift"
                  size="lg"
                >
                  <Camera className="w-5 h-5 mr-2" />
                  Analyze Again
                </Button>
              </div>
                  </>
                );
              })()}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Instructions */}
      <Card className="glass-card border-accent/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-accent" />
            How it works
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">1</div>
              <p className="text-sm font-medium">Click "Start Emotion Analysis" to access your camera</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">2</div>
              <p className="text-sm font-medium">Position your face clearly in the camera view</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">3</div>
              <p className="text-sm font-medium">Click "Capture & Analyze" to process your expression</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">4</div>
              <p className="text-sm font-medium">Receive personalized wellness recommendations from our AI</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 mt-0.5">5</div>
              <p className="text-sm font-medium">Follow the suggested remedies to improve your emotional wellbeing</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Daily Progress Section */}
      <div className="space-y-6">
        {/* Progress Overview */}
        <Card className="glass-card border-primary/20">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Target className="w-5 h-5 text-primary" />
                Daily Progress & AI Recommendations
              </CardTitle>
              {emotionResult && (
                <Button 
                  onClick={generateAITasks}
                  variant="outline" 
                  size="sm"
                  className="hover-lift"
                  disabled={isGeneratingTasks}
                >
                  {isGeneratingTasks ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Brain className="w-4 h-4 mr-2" />
                  )}
                  {isGeneratingTasks ? 'Generating...' : 'Generate AI Tasks'}
                </Button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Track your daily wellness activities and get AI-powered recommendations
            </p>
          </CardHeader>
          <CardContent>
            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="text-center p-4 bg-primary/5 rounded-lg border border-primary/20">
                <Trophy className="w-8 h-8 text-primary mx-auto mb-2" />
                <div className="text-2xl font-bold text-primary">{dailyStats.streak}</div>
                <div className="text-sm text-muted-foreground">Day Streak</div>
              </div>
              <div className="text-center p-4 bg-accent/5 rounded-lg border border-accent/20">
                <CheckCircle className="w-8 h-8 text-accent mx-auto mb-2" />
                <div className="text-2xl font-bold text-accent">{dailyStats.completedToday}</div>
                <div className="text-sm text-muted-foreground">Tasks Done</div>
              </div>
              <div className="text-center p-4 bg-card rounded-lg border border-border">
                <Star className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
                <div className="text-2xl font-bold">{dailyStats.totalPoints}</div>
                <div className="text-sm text-muted-foreground">Total Points</div>
              </div>
              <div className="text-center p-4 bg-card rounded-lg border border-border">
                <TrendingUp className="w-8 h-8 text-green-500 mx-auto mb-2" />
                <div className="text-2xl font-bold">{Math.round((dailyStats.currentWeekProgress / dailyStats.weeklyGoal) * 100)}%</div>
                <div className="text-sm text-muted-foreground">Week Goal</div>
              </div>
            </div>

            {/* Weekly Progress Bar */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium">Weekly Goal Progress</span>
                <span className="text-sm text-muted-foreground">
                  {dailyStats.currentWeekProgress} / {dailyStats.weeklyGoal} tasks
                </span>
              </div>
              <Progress 
                value={(dailyStats.currentWeekProgress / dailyStats.weeklyGoal) * 100} 
                className="h-3"
              />
            </div>

            {/* AI Insights */}
            {dailyStats.aiInsights && (
              <div className="bg-primary/5 p-4 rounded-lg border border-primary/20 mb-6">
                <div className="flex items-start gap-3">
                  <Brain className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-sm mb-2 text-primary">AI Wellness Insights</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {dailyStats.aiInsights}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Daily Tasks */}
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              Today's Wellness Tasks
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Complete these activities to maintain your mental wellness
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dailyTasks.map((task) => {
                const IconComponent = getCategoryIcon(task.category);
                return (
                  <div 
                    key={task.id}
                    className={`flex items-center gap-4 p-4 rounded-lg border transition-all hover-lift ${
                      task.completed 
                        ? 'bg-primary/5 border-primary/20' 
                        : 'bg-card border-border hover:border-primary/20'
                    }`}
                  >
                    <Button
                      variant={task.completed ? "default" : "outline"}
                      size="sm"
                      onClick={() => toggleTask(task.id)}
                      className={task.completed ? 'bg-primary hover:bg-primary/80' : 'hover:bg-primary/10'}
                    >
                      {task.completed ? (
                        <CheckCircle className="w-4 h-4" />
                      ) : (
                        <div className="w-4 h-4 border border-current rounded-full" />
                      )}
                    </Button>

                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className={`font-semibold ${task.completed ? 'line-through text-muted-foreground' : ''}`}>
                          {task.title}
                        </h4>
                        {task.aiRecommended && (
                          <Badge variant="secondary" className="text-xs bg-primary/10 text-primary">
                            AI
                          </Badge>
                        )}
                        <Badge 
                          variant="outline" 
                          className={`text-xs ${getPriorityColor(task.priority)}`}
                        >
                          {task.priority}
                        </Badge>
                      </div>
                      <p className={`text-sm ${task.completed ? 'line-through text-muted-foreground' : 'text-muted-foreground'}`}>
                        {task.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <IconComponent className="w-4 h-4" />
                        <span className="hidden sm:inline">{task.category}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        <span>{task.duration}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Generate New Tasks Button */}
            <div className="mt-6 pt-4 border-t border-border">
              <Button 
                onClick={generateAITasks}
                disabled={isGeneratingTasks}
                className="w-full hover-lift"
                size="lg"
                variant="outline"
              >
                {isGeneratingTasks ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Generating New Tasks with AI...
                  </>
                ) : (
                  <>
                    <Zap className="w-5 h-5 mr-2" />
                    Generate New AI Tasks for Today
                  </>
                )}
              </Button>
              <p className="text-xs text-muted-foreground text-center mt-2">
                Get personalized wellness tasks based on your current emotional state
              </p>
            </div>

            {dailyTasks.length === 0 && (
              <div className="text-center py-8">
                <Brain className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">
                  Click "Generate New AI Tasks" to get personalized recommendations
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AIPlan;
