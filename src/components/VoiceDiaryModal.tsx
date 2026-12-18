import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Mic, 
  MicOff, 
  Sparkles, 
  Check, 
  Activity, 
  Utensils, 
  Syringe, 
  Pill, 
  Dumbbell, 
  AlertCircle, 
  Loader2, 
  CheckCircle2, 
  RotateCcw, 
  Volume2,
  Edit3,
  HelpCircle,
  Keyboard,
  ShieldCheck,
  Send,
  Calculator,
  ChevronRight,
  Layers,
  Crown,
  Lock
} from 'lucide-react';
import { GlucoseReading, FoodLog, InsulinLog, MealContext, UserProfile, FoodItem, UserSubscription, PlanConfig } from '../types';
import { isFeatureEnabledInUserPlan } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { animateFlyToDiary } from '../utils/flyToDiaryAnimation';
import { calculateFoodDeterministic } from '../utils/deterministicMath';
import { encodeWavFromFloat32 } from '../utils/audioPcmUtils';
import { savePortionToStorage, saveLastUserPortion } from '../utils/portionStorage';

interface VoiceDiaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddGlucose: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddFood: (food: Omit<FoodLog, 'id'>) => void;
  onAddInsulin: (insulin: Omit<InsulinLog, 'id'>) => void;
  profile: UserProfile;
  onNavigateToCalculator?: () => void;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

interface ParsedVoiceData {
  transcribedText: string;
  glucose?: {
    value: number;
    mealContext: MealContext;
    notes?: string;
  };
  food?: {
    name: string;
    totalXE: number;
    totalCarbs: number;
    totalCalories: number;
    totalProtein?: number;
    totalFat?: number;
    items?: Array<{
      name: string;
      weightGrams: number;
      carbs: number;
      xe: number;
      calories: number;
    }>;
  };
  insulin?: {
    drugName: string;
    units: number;
    type: 'bolus' | 'basal';
    concentration?: string;
    volumeMl?: number;
  };
  medication?: {
    name: string;
    dose: string;
    instructions?: string;
  };
  activity?: {
    name: string;
    durationMinutes: number;
    estimatedCalories?: number;
    notes?: string;
  };
  humanSummary?: string;
}

export const VoiceDiaryModal: React.FC<VoiceDiaryModalProps> = ({
  isOpen,
  onClose,
  onAddGlucose,
  onAddFood,
  onAddInsulin,
  profile,
  onNavigateToCalculator,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { t, language } = useTranslation();
  const hasPaidAccess = isFeatureEnabledInUserPlan(
    subscription,
    plansConfig,
    'voice_diary',
    profile?.email
  );
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedVoiceData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);

  // Selected items to save
  const [saveGlucose, setSaveGlucose] = useState(true);
  const [saveFood, setSaveFood] = useState(true);
  const [saveInsulin, setSaveInsulin] = useState(true);

  // Editable overrides
  const [editGlucoseVal, setEditGlucoseVal] = useState<string>('');
  const [editMealContext, setEditMealContext] = useState<MealContext>('random');
  const [editFoodXE, setEditFoodXE] = useState<string>('');
  const [editFoodCarbs, setEditFoodCarbs] = useState<string>('');
  const [editFoodCalories, setEditFoodCalories] = useState<string>('');
  const [editFoodName, setEditFoodName] = useState<string>('');
  const [editInsulinUnits, setEditInsulinUnits] = useState<string>('');
  const [editInsulinName, setEditInsulinName] = useState<string>('');
  const [editInsulinType, setEditInsulinType] = useState<'bolus' | 'basal'>('bolus');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecognitionRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>('');
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const capturedSamplesRef = useRef<Float32Array[]>([]);
  const animFrameRef = useRef<number | null>(null);

  const getTodayDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getCurrentTimeString = () => {
    const d = new Date();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  // Reset states on open/close
  useEffect(() => {
    if (isOpen) {
      setLiveTranscript('');
      liveTranscriptRef.current = '';
      setManualInput('');
      setParsedData(null);
      setErrorMessage(null);
      setSaveSuccess(false);
      setIsRecording(false);
      setIsProcessing(false);
      if (hasPaidAccess) {
        checkMicPermission();
      }
    } else {
      stopRecordingCleanup();
    }
  }, [isOpen, hasPaidAccess]);

  const checkMicPermission = async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (status.state === 'denied') {
          setMicBlocked(true);
        } else {
          setMicBlocked(false);
        }
      }
    } catch {}
  };

  const stopRecordingCleanup = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
    }
    if (scriptProcessorRef.current) {
      try {
        scriptProcessorRef.current.disconnect();
      } catch {}
      scriptProcessorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  // Live Audio Visualizer & PCM WAV Sample Collector
  const startVisualizerAndCollector = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      // Collect raw Float32 samples for lossless 16kHz WAV encoding
      capturedSamplesRef.current = [];
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      scriptProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        capturedSamplesRef.current.push(new Float32Array(inputData));
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const draw = () => {
        if (!analyserRef.current || !canvasRef.current) return;
        animFrameRef.current = requestAnimationFrame(draw);
        analyserRef.current.getByteFrequencyData(dataArray);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const barWidth = (canvas.width / dataArray.length) * 2;
        let x = 0;

        for (let i = 0; i < dataArray.length; i++) {
          const barHeight = (dataArray[i] / 255) * canvas.height * 0.9;
          const gradient = ctx.createLinearGradient(0, canvas.height - barHeight, 0, canvas.height);
          gradient.addColorStop(0, '#38bdf8');
          gradient.addColorStop(1, '#0284c7');

          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.roundRect(x, canvas.height - barHeight, barWidth - 2, barHeight, 3);
          ctx.fill();

          x += barWidth;
        }
      };

      draw();
    } catch (e) {
      console.warn('Visualizer init warning:', e);
    }
  };

  const startRecording = async () => {
    setErrorMessage(null);
    setParsedData(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    setSaveSuccess(false);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Ваш браузер не поддерживает запись аудио с микрофона');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      setMicBlocked(false);
      streamRef.current = stream;
      startVisualizerAndCollector(stream);

      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        // Build WAV Blob from captured Float32 samples
        let wavBlob: Blob | null = null;
        try {
          if (capturedSamplesRef.current.length > 0) {
            const totalSamples = capturedSamplesRef.current.reduce((acc, chunk) => acc + chunk.length, 0);
            const merged = new Float32Array(totalSamples);
            let offset = 0;
            for (const chunk of capturedSamplesRef.current) {
              merged.set(chunk, offset);
              offset += chunk.length;
            }
            wavBlob = encodeWavFromFloat32(merged, 16000);
          }
        } catch (e) {
          console.warn('WAV encode error, fallback to webm:', e);
        }

        const finalBlob = wavBlob || new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
        const textHintToSend = liveTranscriptRef.current || liveTranscript;
        await handleProcessVoiceInput(finalBlob, textHintToSend);
      };

      mediaRecorder.start(250);
      setIsRecording(true);

      // Browser Web Speech API for instant live captions while speaking
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = language === 'en' ? 'en-US' : 'ru-RU';
          recognition.continuous = true;
          recognition.interimResults = true;

          recognition.onresult = (e: any) => {
            let text = '';
            for (let i = 0; i < e.results.length; i++) {
              text += e.results[i][0].transcript + ' ';
            }
            const trimmed = text.trim();
            liveTranscriptRef.current = trimmed;
            setLiveTranscript(trimmed);
          };

          recognition.onerror = (e: any) => {
            console.warn('SpeechRecognition live event:', e?.error);
          };

          recognition.start();
          speechRecognitionRef.current = recognition;
        } catch (sRecErr) {
          console.warn('Web Speech API start error:', sRecErr);
        }
      }
    } catch (err: any) {
      console.error('Start recording error:', err);
      const isDenied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.message?.includes('Permission denied');
      if (isDenied) {
        setMicBlocked(true);
        setErrorMessage('Браузер заблокировал доступ к микрофону. Разрешите микрофон в настройках сайта или введите запись текстом ниже.');
      } else {
        setErrorMessage(err.message || 'Не удалось получить доступ к микрофону. Проверьте подключение устройства.');
      }
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = reader.result as string;
        const base64 = res.split(',')[1] || '';
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleProcessVoiceInput = async (blob: Blob | null, textHint: string) => {
    setIsProcessing(true);
    setErrorMessage(null);

    const safeText = (textHint || '').trim();

    try {
      let base64Audio = '';
      let mimeType = 'audio/wav';

      if (blob) {
        try {
          base64Audio = await blobToBase64(blob);
          mimeType = blob.type || 'audio/wav';
        } catch {}
      }

      const res = await fetchWithRetry('/api/gemini/voice-diary-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType,
          textHint: safeText,
          language,
          profile: {
            name: profile.name,
            diabetesType: profile.diabetesType,
            targetMin: profile.targetRange?.min || 4.0,
            targetMax: profile.targetRange?.max || 7.8,
            targetGlucose: profile.targetGlucose || 5.5,
            carbohydrateRatio: profile.carbohydrateRatio ?? profile.icr ?? 1.2,
            insulinSensitivity: profile.insulinSensitivity ?? profile.sensitivityFactor ?? profile.isf ?? 2.0,
            bolusInsulinName: profile.bolusInsulinName || 'НовоРапид',
            basalInsulinName: profile.basalInsulinName || 'Лантус',
          },
        }),
      });

      const json = await res.json();
      if (!json.success || !json.data) {
        throw new Error(json.message || 'Не удалось распознать запись');
      }

      const data: ParsedVoiceData = json.data;
      setParsedData(data);
      if (data.transcribedText) {
        setLiveTranscript(data.transcribedText);
        liveTranscriptRef.current = data.transcribedText;
      }

      // Initialize edit fields
      if (data.glucose) {
        setSaveGlucose(true);
        setEditGlucoseVal(String(data.glucose.value));
        setEditMealContext(data.glucose.mealContext || 'random');
      }
      if (data.food) {
        setSaveFood(true);
        const foodRaw = data.food as any;
        const name = foodRaw.name || foodRaw.foodName || 'Прием пищи';
        const totalXE = Number(foodRaw.totalXE ?? foodRaw.breadUnits ?? (foodRaw.totalCarbs ? (foodRaw.totalCarbs / 12) : 0));
        const totalCarbs = Number(foodRaw.totalCarbs ?? foodRaw.carbs ?? (totalXE * 12));
        const totalCalories = Number(foodRaw.totalCalories ?? foodRaw.calories ?? Math.round(totalCarbs * 4));

        let items = foodRaw.items;
        if (!items || !Array.isArray(items) || items.length === 0) {
          const det = calculateFoodDeterministic(data.transcribedText || safeText || name);
          if (det.items && det.items.length > 0) {
            items = det.items;
          }
        }

        const normalizedFood = {
          name,
          totalXE: parseFloat(totalXE.toFixed(1)),
          totalCarbs: parseFloat(totalCarbs.toFixed(1)),
          totalCalories,
          totalProtein: foodRaw.totalProtein ?? foodRaw.protein,
          totalFat: foodRaw.totalFat ?? foodRaw.fat,
          items: items || [
            {
              name,
              weightGrams: 200,
              carbs: parseFloat(totalCarbs.toFixed(1)),
              xe: parseFloat(totalXE.toFixed(1)),
              calories: totalCalories,
            }
          ],
        };

        setParsedData(prev => prev ? { ...prev, food: normalizedFood } : { transcribedText: data.transcribedText || safeText, food: normalizedFood });
        setEditFoodName(normalizedFood.name);
        setEditFoodXE(String(normalizedFood.totalXE));
        setEditFoodCarbs(String(normalizedFood.totalCarbs));
        setEditFoodCalories(String(normalizedFood.totalCalories || 0));
      }
      if (data.insulin) {
        setSaveInsulin(true);
        setEditInsulinUnits(String(data.insulin.units));
        setEditInsulinName(data.insulin.drugName || (data.insulin as any).insulinName || 'НовоРапид');
        setEditInsulinType(data.insulin.type || 'bolus');
      }
    } catch (err: any) {
      console.warn('Voice diary parsing fallback:', err);
      // Fallback: Use client deterministic parser on live transcript
      if (safeText.length > 0) {
        applyClientDeterministicParser(safeText);
      } else {
        setErrorMessage('Не удалось распознать голос. Пожалуйста, повторите фразу ближе к микрофону или введите текст вручную.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const applyClientDeterministicParser = (text: string) => {
    const lower = text.toLowerCase();
    const result: ParsedVoiceData = { transcribedText: text };

    // Glucose check
    const glucMatch = lower.match(/(?:сахар|ск|глюкоза)?\s*(\d+[.,]\d+|\d+)\s*(?:ммоль)?/i);
    if (glucMatch) {
      const val = parseFloat(glucMatch[1].replace(',', '.'));
      if (val >= 1.5 && val <= 35.0 && !lower.includes('ед') && !lower.includes('хе')) {
        let ctx: MealContext = 'random';
        if (lower.includes('натощак') || lower.includes('утром')) ctx = 'fasting';
        else if (lower.includes('до еды') || lower.includes('перед едой')) ctx = 'before_meal';
        else if (lower.includes('после еды') || lower.includes('через 2 часа')) ctx = 'after_meal';
        else if (lower.includes('перед сном') || lower.includes('на ночь')) ctx = 'bedtime';

        result.glucose = { value: val, mealContext: ctx };
        setSaveGlucose(true);
        setEditGlucoseVal(String(val));
        setEditMealContext(ctx);
      }
    }

    // Food & XE check using deterministic reference DB (1 XE = 12g carbs)
    const foodRes = calculateFoodDeterministic(text);
    if (foodRes.items && foodRes.items.length > 0) {
      result.food = {
        name: foodRes.items.map((i: any) => i.name).join(', ') || text,
        totalXE: foodRes.totalXE,
        totalCarbs: foodRes.totalCarbs,
        totalCalories: foodRes.totalCalories,
        totalProtein: foodRes.totalProteins,
        totalFat: foodRes.totalFats,
        items: foodRes.items,
      };
      setSaveFood(true);
      setEditFoodName(result.food.name);
      setEditFoodXE(String(result.food.totalXE));
      setEditFoodCarbs(String(result.food.totalCarbs));
      setEditFoodCalories(String(result.food.totalCalories));
    }

    // Insulin check
    const insMatch = lower.match(/(\d+[.,]?\d*)\s*(?:ед|единиц[а-я]*|укол)/i);
    if (insMatch || lower.includes('инсулин') || lower.includes('новорапид') || lower.includes('лантус') || lower.includes('тресиба')) {
      const units = insMatch ? parseFloat(insMatch[1].replace(',', '.')) : 3;
      const isBasal = lower.includes('лантус') || lower.includes('тресиба') || lower.includes('туджео') || lower.includes('база');
      const insName = lower.includes('лантус') ? 'Лантус' : lower.includes('тресиба') ? 'Тресиба' : lower.includes('фиасп') ? 'Фиасп' : 'НовоРапид';

      result.insulin = {
        drugName: insName,
        units,
        type: isBasal ? 'basal' : 'bolus',
      };
      setSaveInsulin(true);
      setEditInsulinUnits(String(units));
      setEditInsulinName(insName);
      setEditInsulinType(isBasal ? 'basal' : 'bolus');
    }

    setParsedData(result);
  };

  const syncAndNavigateToCalculator = () => {
    const xe = parseFloat(editFoodXE.replace(',', '.')) || (parsedData?.food?.totalXE ?? 0);
    const carbs = parseFloat(editFoodCarbs.replace(',', '.')) || (parsedData?.food?.totalCarbs ?? Number((xe * 12).toFixed(1)));
    const kcal = parseFloat(editFoodCalories.replace(',', '.')) || (parsedData?.food?.totalCalories ?? 0);
    const nowIso = new Date().toISOString();

    let foodItems: FoodItem[] = [];
    if (parsedData?.food?.items && parsedData.food.items.length > 0) {
      foodItems = parsedData.food.items.map((it: any, idx: number) => {
        const itCarbs = Number(it.carbs ?? ((it.xe ?? it.breadUnits ?? 1) * 12));
        const itXE = Number(it.xe ?? it.breadUnits ?? (itCarbs / 12));
        return {
          id: it.id || `voice-item-${Date.now()}-${idx}`,
          name: it.name,
          weightGrams: it.weightGrams || 100,
          carbs: parseFloat(itCarbs.toFixed(1)),
          carbsGrams: parseFloat(itCarbs.toFixed(1)),
          xe: parseFloat(itXE.toFixed(1)),
          breadUnits: parseFloat(itXE.toFixed(1)),
          calories: it.calories || Math.round(itCarbs * 4),
          proteins: it.proteins ?? it.protein,
          fats: it.fats ?? it.fat,
          gi: it.gi || 45,
        };
      });
    } else if (editFoodName || parsedData?.food?.name) {
      const name = editFoodName || parsedData?.food?.name || 'Прием пищи';
      const det = calculateFoodDeterministic(name);
      if (det.items && det.items.length > 0) {
        foodItems = det.items.map((it: any, idx: number) => ({
          id: `voice-item-${Date.now()}-${idx}`,
          name: it.name,
          weightGrams: it.weightGrams || 100,
          carbs: parseFloat(Number(it.carbs || 0).toFixed(1)),
          carbsGrams: parseFloat(Number(it.carbs || 0).toFixed(1)),
          xe: parseFloat(Number(it.xe || 0).toFixed(1)),
          breadUnits: parseFloat(Number(it.xe || 0).toFixed(1)),
          calories: it.calories || Math.round((it.carbs || 0) * 4),
          proteins: it.proteins,
          fats: it.fats,
          gi: it.gi || 45,
        }));
      } else {
        foodItems = [
          {
            id: `voice-item-${Date.now()}-0`,
            name,
            weightGrams: 200,
            carbs: parseFloat(carbs.toFixed(1)),
            carbsGrams: parseFloat(carbs.toFixed(1)),
            xe: parseFloat(xe.toFixed(1)),
            breadUnits: parseFloat(xe.toFixed(1)),
            calories: kcal,
            proteins: parsedData?.food?.totalProtein,
            fats: parsedData?.food?.totalFat,
            gi: 45,
          },
        ];
      }
    }

    const queryText = editFoodName || (foodItems.length > 0 ? foodItems.map((i) => `${i.name} ${i.weightGrams || 100}г`).join(', ') : '');

    if (foodItems.length > 0) {
      const portionState = {
        items: foodItems,
        foodQuery: queryText,
        aiNote: `🎤 Голосовой дневник: "${(liveTranscript || manualInput).slice(0, 80)}"`,
        source: 'manual' as const,
        mealType: editMealContext === 'fasting' ? 'breakfast' : editMealContext === 'before_meal' ? 'lunch' : 'snack',
        useCustomDateTime: true,
        entryDate: getTodayDateString(),
        entryTime: getCurrentTimeString(),
        customBolusDose: saveInsulin && editInsulinUnits ? parseFloat(editInsulinUnits.replace(',', '.')) : null,
      };

      savePortionToStorage(portionState);
      saveLastUserPortion({
        ...portionState,
        savedAt: nowIso,
        isCustomized: true,
      });
    }

    onClose();
    if (onNavigateToCalculator) {
      onNavigateToCalculator();
    }
  };

  const handleManualSubmit = () => {
    if (!manualInput.trim()) return;
    setLiveTranscript(manualInput.trim());
    liveTranscriptRef.current = manualInput.trim();
    handleProcessVoiceInput(null, manualInput.trim());
  };

  const handleSaveAllToDiary = (e: React.MouseEvent) => {
    const nowIso = new Date().toISOString();
    let hasSavedAny = false;

    // 1. Save Glucose
    if (saveGlucose && editGlucoseVal && parseFloat(editGlucoseVal) > 0) {
      const gVal = parseFloat(editGlucoseVal.replace(',', '.'));
      onAddGlucose({
        value: gVal,
        timestamp: nowIso,
        mealContext: editMealContext,
        notes: `🎤 Надиктовано: "${(liveTranscript || manualInput).slice(0, 80)}"`,
      });
      hasSavedAny = true;
    }

    // 2. Save Food to Diary & Save portion to XE Calculator
    if (saveFood && editFoodName && (parseFloat(editFoodXE) > 0 || parseFloat(editFoodCarbs) > 0)) {
      const xe = parseFloat(editFoodXE.replace(',', '.')) || 0;
      const carbs = parseFloat(editFoodCarbs.replace(',', '.')) || Number((xe * 12).toFixed(1));
      const kcal = parseFloat(editFoodCalories.replace(',', '.')) || 0;

      // Build complete individual FoodItem objects with full nutrient breakdown
      const foodItems: FoodItem[] = (parsedData?.food?.items && parsedData.food.items.length > 0)
        ? parsedData.food.items.map((it: any, idx: number) => {
            const itCarbs = Number(it.carbs ?? ((it.xe ?? it.breadUnits ?? 1) * 12));
            const itXE = Number(it.xe ?? it.breadUnits ?? (itCarbs / 12));
            return {
              id: it.id || `voice-item-${Date.now()}-${idx}`,
              name: it.name,
              weightGrams: it.weightGrams || 100,
              carbs: parseFloat(itCarbs.toFixed(1)),
              carbsGrams: parseFloat(itCarbs.toFixed(1)),
              xe: parseFloat(itXE.toFixed(1)),
              breadUnits: parseFloat(itXE.toFixed(1)),
              calories: it.calories || Math.round(itCarbs * 4),
              proteins: it.proteins ?? it.protein,
              fats: it.fats ?? it.fat,
              gi: it.gi || 45,
            };
          })
        : [
            {
              id: `voice-item-${Date.now()}-0`,
              name: editFoodName,
              weightGrams: 200,
              carbs: parseFloat(carbs.toFixed(1)),
              carbsGrams: parseFloat(carbs.toFixed(1)),
              xe: parseFloat(xe.toFixed(1)),
              breadUnits: parseFloat(xe.toFixed(1)),
              calories: kcal,
              proteins: parsedData?.food?.totalProtein,
              fats: parsedData?.food?.totalFat,
              gi: 45,
            },
          ];

      // A. Add to main Food Log (Diary)
      onAddFood({
        foodName: editFoodName,
        name: editFoodName,
        dishComposition: editFoodName,
        breadUnits: xe,
        totalXE: xe,
        carbsGrams: carbs,
        totalCarbs: carbs,
        calories: kcal,
        totalCalories: kcal,
        proteinGrams: parsedData?.food?.totalProtein,
        totalProteins: parsedData?.food?.totalProtein,
        fatGrams: parsedData?.food?.totalFat,
        totalFats: parsedData?.food?.totalFat,
        items: foodItems,
        timestamp: nowIso,
        mealType: editMealContext === 'fasting' ? 'breakfast' : editMealContext === 'before_meal' ? 'lunch' : 'snack',
        notes: `🎤 Голосовая запись: "${(liveTranscript || manualInput).slice(0, 80)}"`,
        aiAnalysis: parsedData?.humanSummary || `Голосовой расчет ХЕ: ${editFoodName} (${xe} ХЕ, ${carbs}г угл.)`,
      });

      // B. Save portion composition directly into XE Calculator (FoodXETracker / portionStorage)
      const portionState = {
        items: foodItems,
        foodQuery: editFoodName || foodItems.map((i) => `${i.name} ${i.weightGrams || 100}г`).join(', '),
        aiNote: `🎤 Голосовой дневник: "${(liveTranscript || manualInput).slice(0, 80)}"`,
        source: 'manual' as const,
        mealType: editMealContext === 'fasting' ? 'breakfast' : editMealContext === 'before_meal' ? 'lunch' : 'snack',
        useCustomDateTime: true,
        entryDate: getTodayDateString(),
        entryTime: getCurrentTimeString(),
        customBolusDose: saveInsulin && editInsulinUnits ? parseFloat(editInsulinUnits.replace(',', '.')) : null,
      };

      savePortionToStorage(portionState);
      saveLastUserPortion({
        ...portionState,
        savedAt: nowIso,
        isCustomized: true,
      });

      hasSavedAny = true;
    }

    // 3. Save Insulin
    if (saveInsulin && editInsulinUnits && parseFloat(editInsulinUnits) > 0) {
      const units = parseFloat(editInsulinUnits.replace(',', '.'));
      onAddInsulin({
        type: editInsulinType,
        units,
        timestamp: nowIso,
        notes: `🎤 ${editInsulinName || 'Инсулин'} (голос)`,
      });
      hasSavedAny = true;
    }

    if (hasSavedAny) {
      setSaveSuccess(true);
      animateFlyToDiary(e.currentTarget as HTMLElement, 'all');
      setTimeout(() => {
        onClose();
      }, 900);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[10030] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div 
        className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20 text-white">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Голосовой дневник DiabaAI
                <span className="text-[11px] font-semibold bg-sky-500/20 text-sky-400 px-2 py-0.5 rounded-full border border-sky-500/30">
                  Умный парсинг
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Надиктуйте или напишите сахар, ХЕ (1 ХЕ = 12г) и инсулин
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {!hasPaidAccess ? (
            <div className="p-6 bg-gradient-to-br from-amber-500/10 via-sky-500/10 to-indigo-500/10 border border-amber-500/30 rounded-2xl text-center space-y-4 my-2">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                <Crown className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  Доступно в тарифах PRO и VIP
                </div>
                <h4 className="text-lg font-bold text-white">
                  Голосовой дневник (голосовой ввод записей)
                </h4>
                <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                  Надиктуйте голосом уровень сахара, съеденные блюда и введённый инсулин — ИИ автоматически распознает речь, рассчитает ХЕ (1 ХЕ = 12 г углеводов), БЖУ и подготовит записи для сохранения в дневник.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left max-w-md mx-auto pt-1">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-sky-400 mb-0.5">🎤 Распознавание речи</div>
                  Умный парсинг сахара, еды и доз инсулина из одной фразы
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-emerald-400 mb-0.5">🍞 Авто-расчёт ХЕ</div>
                  Автоматический подсчёт ХЕ и отправка блюд в калькулятор
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-amber-400 mb-0.5">⚡ Запись в 1 клик</div>
                  Проверка перед сохранением в дневник самоконтроля
                </div>
              </div>
              {onOpenSubscriptionModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscriptionModal();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/20 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  Перейти к тарифам PRO / VIP
                </button>
              )}
            </div>
          ) : (
            <>
          {/* Microphone Permission Diagnostic Banner */}
          {micBlocked && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2 text-amber-200 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                Как разрешить доступ к микрофону:
              </div>
              <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed">
                <li>Нажмите на значок <strong>замочка 🔒 или настроек</strong> в начале адресной строки браузера (слева от URL).</li>
                <li>В пункте <strong>«Микрофон»</strong> переключите значение на <strong>«Разрешить» (Allow)</strong>.</li>
                <li>Нажмите кнопку <strong>«Проверить микрофон»</strong> ниже.</li>
              </ol>
              <div className="pt-1 flex items-center gap-2">
                <button
                  onClick={startRecording}
                  className="px-3 py-1.5 bg-amber-500 text-slate-950 font-bold rounded-lg hover:bg-amber-400 transition-colors flex items-center gap-1.5"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Проверить микрофон
                </button>
                <button
                  onClick={() => setShowManualInput(true)}
                  className="px-3 py-1.5 bg-slate-800 text-slate-200 font-medium rounded-lg hover:bg-slate-700 transition-colors flex items-center gap-1.5"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Ввести текстом
                </button>
              </div>
            </div>
          )}

          {/* Central Recording Controls */}
          <div className="flex flex-col items-center justify-center py-4 bg-slate-950/40 rounded-3xl border border-slate-800/80 p-6 text-center relative overflow-hidden">
            {/* Visualizer canvas */}
            <canvas
              ref={canvasRef}
              width={260}
              height={50}
              className={`mb-4 transition-opacity duration-300 ${isRecording ? 'opacity-100' : 'opacity-20'}`}
            />

            {/* Mic Pulse Button */}
            <button
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing}
              className={`relative group w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl ${
                isRecording
                  ? 'bg-rose-500 text-white ring-8 ring-rose-500/20 scale-105 shadow-rose-500/40 animate-pulse'
                  : isProcessing
                  ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  : 'bg-gradient-to-tr from-sky-500 via-blue-600 to-indigo-600 text-white hover:scale-105 shadow-sky-500/30'
              }`}
            >
              {isProcessing ? (
                <Loader2 className="w-10 h-10 animate-spin" />
              ) : isRecording ? (
                <MicOff className="w-10 h-10" />
              ) : (
                <Mic className="w-10 h-10" />
              )}
            </button>

            <div className="mt-4">
              <span className={`text-sm font-semibold ${isRecording ? 'text-rose-400' : isProcessing ? 'text-sky-400' : 'text-slate-300'}`}>
                {isRecording
                  ? 'Слушаю вас... Говорите свободно'
                  : isProcessing
                  ? 'ИИ распознает и рассчитывает ХЕ...'
                  : 'Нажмите микрофон и надиктуйте запись'}
              </span>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Пример: «Сахар 6.4 натощак, съел 200 грамм овсянки и яблоко, уколол 4 единицы НовоРапида»
              </p>
            </div>

            {/* Toggle manual text input */}
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowManualInput(!showManualInput)}
                className="text-xs text-sky-400 hover:text-sky-300 transition-colors flex items-center gap-1 font-medium"
              >
                <Keyboard className="w-3.5 h-3.5" />
                {showManualInput ? 'Скрыть текстовый ввод' : 'Или ввести текст / надиктовать клавиатурой'}
              </button>
            </div>
          </div>

          {/* Manual Input Fallback & Fast Presets */}
          {showManualInput && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3 animate-fade-in">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Текст записи для умного распознавания:</span>
                <span className="text-[11px] text-slate-500">1 ХЕ = 12 г</span>
              </label>
              <div className="relative">
                <textarea
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Например: Сахар 6.2 перед обедом, съел рис 150г и яблоко, уколол 3 ед"
                  rows={2}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 pr-12 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none resize-none"
                />
                <button
                  onClick={handleManualSubmit}
                  disabled={!manualInput.trim() || isProcessing}
                  className="absolute right-2.5 bottom-2.5 p-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 text-white disabled:text-slate-500 rounded-lg transition-colors shadow-md"
                  title="Распознать запись"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>

              {/* Fast Example Chips */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-[10px] text-slate-500 py-1">Быстрые примеры:</span>
                {[
                  'Сахар 5.6 натощак',
                  'Гречка 200г, яблоко 150г, 4 ед',
                  'Сахар 7.2 через 2 часа после еды',
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setManualInput(preset);
                      setLiveTranscript(preset);
                      liveTranscriptRef.current = preset;
                      handleProcessVoiceInput(null, preset);
                    }}
                    className="text-[11px] px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700/60 transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Transcript / Feedback */}
          {liveTranscript && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5 font-medium">
                <span className="flex items-center gap-1.5 text-sky-400">
                  <Volume2 className="w-3.5 h-3.5" />
                  Распознанный текст:
                </span>
                {isRecording && <span className="text-rose-400 text-[11px] animate-pulse">● Идет запись</span>}
              </div>
              <p className="text-sm text-slate-200 italic font-sans leading-relaxed">
                "{liveTranscript}"
              </p>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start gap-3 text-rose-300 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-400" />
              <div>
                <p className="font-semibold text-rose-200">Обратите внимание</p>
                <p className="text-xs mt-0.5">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Structured Recognized Items Preview */}
          {parsedData && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Распознанные данные для дневника:
                </h3>
                <span className="text-xs text-slate-500">
                  1 ХЕ = 12 г углеводов
                </span>
              </div>

              {/* 1. Glucose Card */}
              {(parsedData.glucose || editGlucoseVal) && (
                <div className={`p-4 rounded-2xl border transition-all ${
                  saveGlucose ? 'bg-rose-500/5 border-rose-500/30' : 'bg-slate-950/30 border-slate-800 opacity-60'
                }`}>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveGlucose}
                        onChange={(e) => setSaveGlucose(e.target.checked)}
                        className="w-4 h-4 rounded text-rose-500 focus:ring-rose-500 bg-slate-900 border-slate-700"
                      />
                      <span className="font-semibold text-sm text-white flex items-center gap-1.5">
                        <Activity className="w-4 h-4 text-rose-400" />
                        Уровень глюкозы крови
                      </span>
                    </label>
                    <span className="text-xs px-2 py-0.5 bg-rose-500/10 text-rose-300 rounded-lg border border-rose-500/20 font-medium">
                      {editMealContext === 'fasting' ? 'Натощак' : editMealContext === 'before_meal' ? 'До еды' : editMealContext === 'after_meal' ? 'После еды' : editMealContext === 'bedtime' ? 'Перед сном' : 'Замер'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Значение (ммоль/л):</label>
                      <input
                        type="number"
                        step="0.1"
                        value={editGlucoseVal}
                        onChange={(e) => setEditGlucoseVal(e.target.value)}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-base focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Контекст замера:</label>
                      <select
                        value={editMealContext}
                        onChange={(e) => setEditMealContext(e.target.value as MealContext)}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                      >
                        <option value="fasting">Натощак</option>
                        <option value="before_meal">До еды</option>
                        <option value="after_meal">После еды (2ч)</option>
                        <option value="bedtime">Перед сном</option>
                        <option value="night">Ночью</option>
                        <option value="random">Случайное</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Food / Bread Units Card with Detailed Dish Composition for XE Calculator */}
              {(parsedData.food || editFoodName) && (
                <div className={`p-4 rounded-2xl border transition-all ${
                  saveFood ? 'bg-amber-500/5 border-amber-500/30' : 'bg-slate-950/30 border-slate-800 opacity-60'
                }`}>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveFood}
                        onChange={(e) => setSaveFood(e.target.checked)}
                        className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 bg-slate-900 border-slate-700"
                      />
                      <span className="font-semibold text-sm text-white flex items-center gap-1.5">
                        <Utensils className="w-4 h-4 text-amber-400" />
                        Прием пищи и состав порции
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2.5 py-0.5 bg-amber-500/10 text-amber-300 font-bold rounded-lg border border-amber-500/20 flex items-center gap-1">
                        <Calculator className="w-3 h-3" />
                        {editFoodXE || '0'} ХЕ
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Общее название порции:</label>
                      <input
                        type="text"
                        value={editFoodName}
                        onChange={(e) => setEditFoodName(e.target.value)}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                      />
                    </div>

                    {/* Multi-dish breakdown list for XE calculator */}
                    {parsedData?.food?.items && parsedData.food.items.length > 0 && (
                      <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300/90">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3 h-3 text-amber-400" />
                            Состав порции (для Калькулятора ХЕ):
                          </span>
                          <span className="text-slate-400 font-normal">
                            {parsedData.food.items.length} {parsedData.food.items.length === 1 ? 'блюдо' : 'блюд(а)'}
                          </span>
                        </div>
                        <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                          {parsedData.food.items.map((item, idx) => (
                            <div 
                              key={idx} 
                              className="flex items-center justify-between text-xs py-1 px-2 bg-slate-900/90 rounded-lg border border-slate-800/80 text-slate-200"
                            >
                              <div className="truncate font-medium flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                <span className="truncate">{item.name}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 text-[11px] ml-2 font-mono">
                                <span className="text-slate-400">{item.weightGrams || 100}г</span>
                                <span className="text-amber-300 font-bold">
                                  {Number(item.xe ?? ((item.carbs || 0) / 12)).toFixed(1)} ХЕ
                                </span>
                                <span className="text-slate-400 hidden sm:inline">
                                  ({Number(item.carbs || 0).toFixed(1)}г угл.)
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-0.5">Итого ХЕ (12г):</label>
                        <input
                          type="number"
                          step="0.1"
                          value={editFoodXE}
                          onChange={(e) => {
                            setEditFoodXE(e.target.value);
                            const val = parseFloat(e.target.value) || 0;
                            setEditFoodCarbs(String(Number((val * 12).toFixed(1))));
                          }}
                          className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-amber-300 font-bold text-sm focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-0.5">Углеводы (г):</label>
                        <input
                          type="number"
                          step="0.1"
                          value={editFoodCarbs}
                          onChange={(e) => {
                            setEditFoodCarbs(e.target.value);
                            const val = parseFloat(e.target.value) || 0;
                            setEditFoodXE(String(Number((val / 12).toFixed(1))));
                          }}
                          className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-200 text-sm focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-0.5">Калории (ккал):</label>
                        <input
                          type="number"
                          value={editFoodCalories}
                          onChange={(e) => setEditFoodCalories(e.target.value)}
                          className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-200 text-sm focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-sky-400/90 pt-0.5">
                      <Sparkles className="w-3 h-3 text-sky-400 shrink-0" />
                      <span>Состав порции будет сохранён в историю и перенесён в <strong>Калькулятор ХЕ</strong>.</span>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Insulin Card */}
              {(parsedData.insulin || editInsulinUnits) && (
                <div className={`p-4 rounded-2xl border transition-all ${
                  saveInsulin ? 'bg-sky-500/5 border-sky-500/30' : 'bg-slate-950/30 border-slate-800 opacity-60'
                }`}>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveInsulin}
                        onChange={(e) => setSaveInsulin(e.target.checked)}
                        className="w-4 h-4 rounded text-sky-500 focus:ring-sky-500 bg-slate-900 border-slate-700"
                      />
                      <span className="font-semibold text-sm text-white flex items-center gap-1.5">
                        <Syringe className="w-4 h-4 text-sky-400" />
                        Инсулин
                      </span>
                    </label>
                    <span className="text-xs px-2.5 py-0.5 bg-sky-500/10 text-sky-300 font-bold rounded-lg border border-sky-500/20">
                      {editInsulinUnits || '0'} ед.
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 mt-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Доза (ед):</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editInsulinUnits}
                        onChange={(e) => setEditInsulinUnits(e.target.value)}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-sky-300 font-bold text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Препарат:</label>
                      <input
                        type="text"
                        value={editInsulinName}
                        onChange={(e) => setEditInsulinName(e.target.value)}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Тип:</label>
                      <select
                        value={editInsulinType}
                        onChange={(e) => setEditInsulinType(e.target.value as 'bolus' | 'basal')}
                        className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                      >
                        <option value="bolus">Болюс (еда/корр)</option>
                        <option value="basal">Базальный</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2.5">
          <button
            onClick={() => {
              setParsedData(null);
              setLiveTranscript('');
              liveTranscriptRef.current = '';
              setManualInput('');
              setErrorMessage(null);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Сбросить
          </button>

          <div className="flex items-center gap-2">
            {onNavigateToCalculator && (parsedData?.food || editFoodName || saveSuccess) && (
              <button
                type="button"
                onClick={syncAndNavigateToCalculator}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                title="Перенести состав порции в калькулятор хлебных единиц и посмотреть расчёты"
              >
                <Calculator className="w-3.5 h-3.5 text-amber-400" />
                Калькулятор ХЕ
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              </button>
            )}

            {parsedData ? (
              <button
                onClick={handleSaveAllToDiary}
                disabled={saveSuccess || (!saveGlucose && !saveFood && !saveInsulin)}
                className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg transition-all ${
                  saveSuccess
                    ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                    : 'bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-sky-500/20'
                }`}
              >
                {saveSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Сохранено в историю!
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Сохранить в историю
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition-colors"
              >
                Закрыть
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
