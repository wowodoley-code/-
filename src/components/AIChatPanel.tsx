import React, { useState, useEffect, useRef } from 'react';
import { ChatMessage, UserProfile, GlucoseReading, FoodLog, InsulinLog, UserSubscription, PlanConfig } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  Send, 
  Bot, 
  User, 
  Sparkles, 
  ShieldAlert, 
  Lock, 
  Crown, 
  Clock, 
  Trash2, 
  History, 
  Mic, 
  MicOff, 
  Loader2, 
  Sliders,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { isFeatureEnabledInUserPlan, isSubscriptionActive } from '../data/plansData';
import { useTheme } from '../context/ThemeContext';
import { loadSavedPortion, getLastUserPortion } from '../utils/portionStorage';
import { calculateActiveInsulin, DoseInputForIOB } from '../modules/insulin/services/iobService';
import { InsulinService } from '../modules/insulin/services/insulinService';
import { saveUserProfile } from '../utils/appSettingsManager';
import { analyzeReadingsTrendForHypo, evaluateActivityHypoRiskAndSnackAdvice } from '../utils/hypoTrendAlert';

interface ActionPreviewItem {
  label: string;
  oldValue: string | number;
  newValue: string | number;
}

interface DiabaAction {
  id: string;
  type: 'update_profile' | 'update_settings';
  title: string;
  description: string;
  patch: Partial<UserProfile>;
  preview?: ActionPreviewItem[];
}

function parseMessageActions(rawText: string, messageId: string): { cleanText: string; action: DiabaAction | null } {
  if (!rawText) return { cleanText: '', action: null };
  const actionRegex = /<<<DIABA_ACTION:(\{[\s\S]*?\})>>>/;
  const match = rawText.match(actionRegex);
  if (!match) {
    return { cleanText: rawText, action: null };
  }
  try {
    const parsed = JSON.parse(match[1]);
    const cleanText = rawText.replace(actionRegex, '').trim();
    return {
      cleanText,
      action: {
        id: `act-${messageId}`,
        type: parsed.type || 'update_profile',
        title: parsed.title || 'Изменение настроек',
        description: parsed.description || '',
        patch: parsed.patch || {},
        preview: parsed.preview || [],
      }
    };
  } catch (e) {
    console.warn('Failed to parse DIABA_ACTION JSON:', e);
    return { cleanText: rawText.replace(actionRegex, '').trim(), action: null };
  }
}

interface AIChatPanelProps {
  profile: UserProfile;
  onUpdateProfile?: (updater: UserProfile | ((prev: UserProfile) => UserProfile)) => void;
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  insulinLogs?: InsulinLog[];
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
  onOpenSportCalculator?: () => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onOpenVoiceDiary?: () => void;
  onOpenLiveVoiceAssistant?: () => void;
}

const CHAT_STORAGE_KEY = 'dia_ai_chat_messages_v2';
const APPLIED_ACTIONS_KEY = 'diaba_ai_chat_applied_actions_v1';
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
const MIN_DATE_CUTOFF = new Date("2026-07-30T00:00:00.000Z").getTime();

// Helper to filter messages strictly within last 5 days and >= MIN_DATE_CUTOFF
const filter5DayMessages = (msgs: ChatMessage[]): ChatMessage[] => {
  const now = Date.now();
  const cutoff = Math.max(now - FIVE_DAYS_MS, MIN_DATE_CUTOFF);

  return msgs.filter((m) => {
    let msgTime = 0;
    if ((m as any).createdAt) {
      msgTime = new Date((m as any).createdAt).getTime();
    } else if (m.timestamp) {
      const parsed = new Date(m.timestamp).getTime();
      if (!isNaN(parsed)) {
        msgTime = parsed;
      }
    }
    // Keep messages without a valid numeric timestamp or valid messages within the cutoff window
    if (!msgTime || isNaN(msgTime)) return true;
    return msgTime >= cutoff;
  });
};

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  profile,
  onUpdateProfile,
  glucoseReadings,
  foodLogs,
  insulinLogs = [],
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
  onOpenSportCalculator,
  initialPrompt,
  onClearInitialPrompt,
  onOpenVoiceDiary,
  onOpenLiveVoiceAssistant,
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const isFreePlan = !subscription || subscription.plan === 'free' || !isSubscriptionActive(subscription);
  const isProOrVip = !isFreePlan && (
    subscription?.plan === 'pro' ||
    subscription?.plan === 'vip' ||
    subscription?.plan === 'vip_1m' ||
    subscription?.plan === 'vip_2w' ||
    subscription?.plan === 'vip_lifetime'
  );
  const isFeatureAllowed = isProOrVip && isFeatureEnabledInUserPlan(subscription, plansConfig, 'ai_chat');
  const isLocked = !isFeatureAllowed;

  // Track applied / dismissed actions in session
  const [appliedActions, setAppliedActions] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(APPLIED_ACTIONS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [dismissedActions, setDismissedActions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      localStorage.setItem(APPLIED_ACTIONS_KEY, JSON.stringify(appliedActions));
    } catch {}
  }, [appliedActions]);

  // Load chat history from localStorage with 5-day retention filter
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const defaultWelcome: ChatMessage = {
      id: 'm-welcome',
      sender: 'assistant',
      text: language === 'en'
        ? `Hello, ${profile.name || 'friend'}! I am your personal DiabaAI assistant with full access to your logbook, XE carb calculations, active portion composition, and settings. You can ask me any question about your glucose data, request bolus calculations, or ask me to update your settings (e.g. "set target glucose to 5.5" or "change carb ratio to 1.4")!`
        : `Здравствуйте, ${profile.name || 'друг'}! Я ваш персональный ИИ-ассистент DiabaAI с полным доступом к вашему дневнику (сахар, еда, инсулин), расчетам ХЕ, активной порции и всем настройкам приложения. Вы можете спросить меня о любых показателях или попросить изменить настройки (например: «поставь целевой сахар 5.5» или «измени углеводный коэффициент на 1.4»)!`,
      timestamp: new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    } as any;

    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const filtered = filter5DayMessages(parsed);
          if (filtered.length > 0) {
            return filtered;
          }
        }
      }
    } catch (e) {
      console.error('Failed to load chat history from localStorage:', e);
    }
    return [defaultWelcome];
  });

  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognizedTextAccumulator = useRef<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const stopAllRecording = () => {
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.warn('Speech recognition stop error:', e);
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.warn('MediaRecorder stop error:', e);
      }
    }
  };

  const startMediaRecorderFallback = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        try {
          stream.getTracks().forEach((track) => track.stop());
        } catch {}

        if (recognizedTextAccumulator.current.trim().length > 0) {
          return;
        }

        if (audioChunksRef.current.length > 0) {
          try {
            setIsTranscribing(true);
            setSpeechStatus(language === 'en' ? 'Transcribing speech...' : 'Обработка и расшифровка аудио...');
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = async () => {
              const base64Audio = (reader.result as string).split(',')[1];
              if (base64Audio) {
                try {
                  const res = await fetchWithRetry('/api/gemini/transcribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      audioBase64: base64Audio,
                      mimeType: audioBlob.type || 'audio/webm',
                    }),
                  });
                  const data = await res.json();
                  if (data.success && data.text) {
                    setInput(data.text);
                    setSpeechStatus(null);
                  }
                } catch (err) {
                  console.error('Gemini audio transcribe error:', err);
                }
              }
              setIsTranscribing(false);
            };
          } catch (e) {
            setIsTranscribing(false);
          }
        }
      };

      mediaRecorder.start();
    } catch (err) {
      console.warn('MediaRecorder init error:', err);
    }
  };

  const holdStartTimeRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);

  const startListeningVoice = () => {
    if (isListening) return;
    recognizedTextAccumulator.current = '';
    setIsListening(true);
    setSpeechStatus(language === 'en' ? 'Voice recording... Speak your question' : 'Запись голоса... Говорите');

    startMediaRecorderFallback();

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = language === 'en' ? 'en-US' : 'ru-RU';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event: any) => {
          let fullTranscript = '';
          for (let i = 0; i < event.results.length; i++) {
            fullTranscript += event.results[i][0].transcript;
          }
          if (fullTranscript) {
            recognizedTextAccumulator.current = fullTranscript;
            setInput(fullTranscript);
            setSpeechStatus(language === 'en' ? 'Typing from voice...' : 'Печатаю с голоса...');
          }
        };

        recognition.onerror = (event: any) => {
          console.warn('SpeechRecognition browser error:', event.error);
        };

        recognition.onend = () => {};

        recognitionRef.current = recognition;
        recognition.start();
      } catch (err) {
        console.warn('Failed to start Web SpeechRecognition:', err);
      }
    }
  };

  const handleMicMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    if (isLocked) return;
    holdStartTimeRef.current = Date.now();
    isHoldingRef.current = true;
    startListeningVoice();
  };

  const handleMicMouseUp = (e: React.MouseEvent | React.TouchEvent) => {
    if (isLocked) return;
    const duration = Date.now() - holdStartTimeRef.current;
    if (isHoldingRef.current && duration > 350) {
      // Was a deliberate hold, release to stop recording
      stopAllRecording();
    }
    isHoldingRef.current = false;
  };

  // Toggle voice speech recognition + audio recording fallback
  const toggleListening = () => {
    if (isListening) {
      stopAllRecording();
    } else {
      startListeningVoice();
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  useEffect(() => {
    try {
      const filtered = filter5DayMessages(messages);
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(filtered));
    } catch (e) {
      console.error('Failed to save chat history to localStorage:', e);
    }
  }, [messages]);

  const suggestedQuestions = language === 'en' ? [
    '📋 Show all my current settings and target glucose',
    '📊 Analyze my average readings and TIR over 7 days',
    '🍽️ What is in my current portion calculator and how many XE?',
    '⚙️ Set my target glucose to 5.5 mmol/L',
    '💉 How much active insulin (IOB) is in my body right now?',
  ] : [
    '📋 Покажи все мои текущие настройки и целевой сахар',
    '📊 Анализируй мои замеры и TIR за 7 дней',
    '🍽️ Что сейчас в калькуляторе порции и сколько там ХЕ?',
    '⚙️ Установи мой целевой сахар 5.5 ммоль/л',
    '💉 Сколько активного инсулина (IOB) у меня сейчас?',
  ];

  // Compute live metrics summary from main page data to pass to AI context
  const computeStatsSummary = () => {
    const now = new Date();
    const cutoff7d = new Date();
    cutoff7d.setDate(now.getDate() - 7);

    const sortedGlucose = [...glucoseReadings].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const latestReading = sortedGlucose[0];

    const readings7d = sortedGlucose.filter((r) => new Date(r.timestamp) >= cutoff7d);
    let avg7d = 0;
    let tir7d = 0;
    let estHbA1c = 0;

    if (readings7d.length > 0) {
      const sum = readings7d.reduce((acc, r) => acc + r.value, 0);
      avg7d = parseFloat((sum / readings7d.length).toFixed(1));

      const minT = profile.targetRange?.min ?? 4.0;
      const maxT = profile.targetRange?.max ?? 7.8;
      const inRange = readings7d.filter((r) => r.value >= minT && r.value <= maxT).length;
      tir7d = Math.round((inRange / readings7d.length) * 100);

      const avgMgDl = avg7d * 18;
      estHbA1c = Math.max(4.0, parseFloat(((avgMgDl + 46.7) / 28.7).toFixed(1)));
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const todayFood = foodLogs.filter((f) => f.timestamp && f.timestamp.startsWith(todayStr));
    const todayXE = parseFloat(
      todayFood.reduce((acc, f) => acc + (f.totalXE || f.breadUnits || 0), 0).toFixed(1)
    );

    const todayInsulin = insulinLogs.filter((i) => i.timestamp && i.timestamp.startsWith(todayStr));
    const todayBolus = todayInsulin
      .filter((i) => i.type === 'bolus')
      .reduce((acc, i) => acc + i.units, 0);
    const todayBasal = todayInsulin
      .filter((i) => i.type === 'basal')
      .reduce((acc, i) => acc + i.units, 0);

    return {
      latestGlucose: latestReading
        ? {
            value: latestReading.value,
            context: latestReading.context || latestReading.mealContext || 'измерение',
            time: new Date(latestReading.timestamp).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }
        : null,
      avg7d,
      tir7d,
      estHbA1c,
      todayXE,
      todayBolus,
      todayBasal,
      totalGlucoseReadings: glucoseReadings.length,
      totalFoodLogs: foodLogs.length,
      totalInsulinLogs: insulinLogs.length,
    };
  };

  const handleApplyAction = (action: DiabaAction) => {
    if (!action || !action.patch) return;

    if (onUpdateProfile) {
      onUpdateProfile((prev) => {
        const updated: UserProfile = {
          ...prev,
          ...action.patch,
          targetRange: action.patch.targetRange ? {
            min: action.patch.targetRange.min ?? prev.targetRange?.min ?? 4.0,
            max: action.patch.targetRange.max ?? prev.targetRange?.max ?? 7.8,
          } : prev.targetRange,
        };
        saveUserProfile(updated);
        return updated;
      });
    }

    // If insulin assigned changed, also synchronize with InsulinService
    if (action.patch.bolusInsulinName) {
      InsulinService.getAllInsulins().then((all) => {
        const prod = all.find(p => p.tradeNameRu === action.patch.bolusInsulinName || p.tradeName === action.patch.bolusInsulinName);
        if (prod) {
          InsulinService.saveUserProfile({
            id: `profile-bolus-${Date.now()}`,
            userId: 'current-user',
            role: 'bolus',
            insulinProductId: prod.id,
            tradeName: prod.tradeNameRu,
            category: prod.category,
            concentration: prod.concentration,
            unitsPerMl: prod.unitsPerMl,
            penStepUnits: 1.0,
            preferredDevice: prod.compatibleDevices[0] || 'Шприц-ручка',
            preferredSites: ['abdomen', 'arm'],
            isActive: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      });
    }

    if (action.patch.basalInsulinName) {
      InsulinService.getAllInsulins().then((all) => {
        const prod = all.find(p => p.tradeNameRu === action.patch.basalInsulinName || p.tradeName === action.patch.basalInsulinName);
        if (prod) {
          InsulinService.saveUserProfile({
            id: `profile-basal-${Date.now()}`,
            userId: 'current-user',
            role: 'basal',
            insulinProductId: prod.id,
            tradeName: prod.tradeNameRu,
            category: prod.category,
            concentration: prod.concentration,
            unitsPerMl: prod.unitsPerMl,
            penStepUnits: 1.0,
            preferredDevice: prod.compatibleDevices[0] || 'Шприц-ручка',
            preferredSites: ['thigh', 'buttock'],
            isActive: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      });
    }

    // Trigger storage & custom events
    try {
      window.dispatchEvent(new CustomEvent('diaba_settings_updated'));
      window.dispatchEvent(new CustomEvent('diaba_insulin_profile_changed'));
    } catch {}

    setAppliedActions(prev => ({ ...prev, [action.id]: true }));
  };

  const handleDismissAction = (action: DiabaAction) => {
    setDismissedActions(prev => ({ ...prev, [action.id]: true }));
  };

  const handleSendMessage = async (textToSend?: string) => {
    if (isLocked) {
      onOpenSubscriptionModal?.();
      return;
    }

    const query = textToSend || input;
    if (!query.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    } as any;

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    if (!textToSend) setInput('');
    setIsLoading(true);

    const statsSummary = computeStatsSummary();

    // 1. Gather active portion composition
    const activePortion = loadSavedPortion();
    const lastUserPortion = getLastUserPortion();

    // 2. Compute active IOB
    const bolusDoses: DoseInputForIOB[] = insulinLogs
      .filter((log) => log.type === 'bolus')
      .map((log) => ({
        id: log.id,
        units: log.units,
        timestamp: log.timestamp,
        tradeName: log.brand || log.insulinName || 'Болюс',
        role: 'bolus',
      }));
    const activeIob = calculateActiveInsulin(bolusDoses);

    // 3. User assigned insulins
    const assignedProfiles = InsulinService.getUserProfiles();
    const bolusProf = assignedProfiles.find(p => p.role === 'bolus');
    const basalProf = assignedProfiles.find(p => p.role === 'basal');

    // 4. Activity-aware hypoglycemia risk & snack advice
    const hypoTrendAnalysis = analyzeReadingsTrendForHypo(glucoseReadings, profile);
    const activityHypoSnackAdvice =
      hypoTrendAnalysis.activitySnackAdvice ||
      evaluateActivityHypoRiskAndSnackAdvice({
        currentGlucose: statsSummary.latestGlucose?.value ?? null,
        hypoThresholdMmol: profile?.hypoThreshold || 3.9,
      });

    try {
      const res = await fetchWithRetry('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          userProfile: profile,
          glucoseReadings,
          foodLogs,
          insulinLogs,
          activePortion,
          lastUserPortion,
          activeIob,
          assignedInsulins: {
            bolus: bolusProf ? { tradeName: bolusProf.tradeName, concentration: bolusProf.concentration } : null,
            basal: basalProf ? { tradeName: basalProf.tradeName, concentration: basalProf.concentration } : null,
          },
          statsSummary,
          hypoTrendAnalysis,
          activityHypoSnackAdvice,
        }),
      });
      const data = await res.json();
      if (data.success && data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: data.reply,
            timestamp: new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }),
            createdAt: new Date().toISOString(),
          } as any,
        ]);
      }
    } catch (e) {
      console.error(e);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          sender: 'assistant',
          text: language === 'en'
            ? 'Unfortunately, an error occurred while connecting to the AI server. Please try again.\n\n⚠️ AI recommendations are informational only and do not replace professional medical advice.'
            : 'К сожалению, произошла ошибка подключения к серверу ИИ. Попробуйте еще раз.\n\n⚠️ Рекомендации являются информационными и не заменяют консультацию эндокринолога.',
          timestamp: new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }),
          createdAt: new Date().toISOString(),
        } as any,
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const lastSentPromptRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && initialPrompt !== lastSentPromptRef.current) {
      lastSentPromptRef.current = initialPrompt;
      const promptToSend = initialPrompt.trim();
      onClearInitialPrompt?.();
      handleSendMessage(promptToSend);
    }
  }, [initialPrompt]);

  const handleClearHistory = () => {
    const defaultWelcome: ChatMessage = {
      id: `m-welcome-${Date.now()}`,
      sender: 'assistant',
      text: language === 'en'
        ? 'History cleared. I continue tracking all your metrics from the main page, logbook, XE calculator and settings! How can I help you?'
        : 'История очищена. Я продолжаю отслеживать все ваши показатели дневника, калькулятора ХЕ и настроек! Чем могу помочь?',
      timestamp: new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    } as any;
    setMessages([defaultWelcome]);
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify([defaultWelcome]));
  };

  return (
    <div id="ai-chat-main-panel" className={`card-3d rounded-3xl p-4 sm:p-6 shadow-xl flex flex-col h-[78vh] max-w-4xl mx-auto border transition-colors ${
      isLight 
        ? 'bg-white border-slate-200 text-slate-900 shadow-slate-200/60' 
        : 'bg-[#111e28] border-slate-800 text-white'
    }`}>
      {/* Top Header */}
      <div id="ai-chat-header-bar" className={`flex items-center justify-between border-b pb-3.5 mb-3.5 gap-2 flex-wrap ${
        isLight ? 'border-slate-200' : 'border-slate-800'
      }`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-teal-500 to-emerald-400 p-0.5 flex items-center justify-center shrink-0 shadow-sm">
            <div className={`w-full h-full rounded-full flex items-center justify-center ${
              isLight ? 'bg-white' : 'bg-[#0d161d]'
            }`}>
              <Bot className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            </div>
          </div>
          <div>
            <h3 className={`font-bold text-sm flex items-center gap-2 flex-wrap ${
              isLight ? 'text-slate-900' : 'text-slate-100'
            }`}>
              <span>{t('ai_chat_title')}</span>
              {isLocked ? (
                <button
                  type="button"
                  onClick={onOpenSubscriptionModal}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-300 shadow-xs cursor-pointer hover:bg-amber-500/25 transition active:scale-95"
                  title="Нажмите для подключения тарифа PRO или VIP"
                >
                  <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 stroke-[2.5]" />
                  <span>PRO / VIP</span>
                </button>
              ) : (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-xs ${
                  isLight ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                }`}>
                  <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>PRO / VIP Активен</span>
                </span>
              )}
            </h3>
            <p className={`text-[11px] mt-0.5 hidden xs:block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'en'
                ? 'Full access: diary, XE calculations, IOB & user settings'
                : 'Полный доступ: дневник, расчеты ХЕ, IOB и настройки'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleClearHistory}
            title={language === 'en' ? 'Clear chat history' : 'Очистить историю'}
            className={`p-2 rounded-xl transition cursor-pointer border ${
              isLight 
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200' 
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white border-slate-700'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 sm:pr-2 mb-3 scrollbar-thin">
        {messages.map((m) => {
          const { cleanText, action } = parseMessageActions(m.text, m.id);
          const isApplied = action && appliedActions[action.id];
          const isDismissed = action && dismissedActions[action.id];

          return (
            <div
              key={m.id}
              className={`flex items-start gap-2.5 ${m.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold shadow-xs ${
                  m.sender === 'user'
                    ? 'bg-teal-500 text-slate-950'
                    : isLight
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-slate-800 text-teal-400'
                }`}
              >
                {m.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-xl p-3.5 rounded-2xl text-xs leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-teal-500 text-slate-950 font-medium rounded-tr-none shadow-xs'
                    : isLight
                    ? 'bg-slate-50 text-slate-800 border border-slate-200 rounded-tl-none shadow-xs'
                    : 'bg-[#091117] text-slate-200 border border-slate-800 rounded-tl-none'
                }`}
              >
                <div className="whitespace-pre-wrap">{cleanText}</div>

                {/* Interactive Action Confirmation Card (Explicit User Consent) */}
                {action && (
                  <div className={`mt-3 p-3 rounded-2xl border transition-all ${
                    isApplied
                      ? isLight
                        ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                        : 'bg-emerald-950/40 border-emerald-600/50 text-emerald-200'
                      : isDismissed
                      ? isLight
                        ? 'bg-slate-100 border-slate-300 text-slate-500 opacity-80'
                        : 'bg-slate-900 border-slate-800 text-slate-500 opacity-70'
                      : isLight
                      ? 'bg-white border-teal-300 shadow-sm'
                      : 'bg-slate-900/90 border-teal-500/40 shadow-md'
                  }`}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <Sliders className={`w-4 h-4 shrink-0 ${
                          isApplied 
                            ? 'text-emerald-600 dark:text-emerald-400' 
                            : 'text-teal-600 dark:text-teal-400'
                        }`} />
                        <span className="font-extrabold text-[11px] uppercase tracking-wide">
                          {action.title}
                        </span>
                      </div>
                      {isApplied && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Применено</span>
                        </span>
                      )}
                      {isDismissed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          <span>Отклонено</span>
                        </span>
                      )}
                    </div>

                    {action.description && (
                      <p className={`text-[11px] mb-2.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        {action.description}
                      </p>
                    )}

                    {action.preview && action.preview.length > 0 && (
                      <div className={`space-y-1 p-2 rounded-xl border mb-3 text-[11px] ${
                        isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}>
                        {action.preview.map((p, pIdx) => (
                          <div key={pIdx} className="flex items-center justify-between gap-2">
                            <span className={isLight ? 'text-slate-500 font-medium' : 'text-slate-400 font-medium'}>
                              {p.label}:
                            </span>
                            <div className="flex items-center gap-1.5 font-bold">
                              <span className="line-through text-slate-400 text-[10px]">{p.oldValue}</span>
                              <ArrowRight className="w-3 h-3 text-teal-500" />
                              <span className={isLight ? 'text-teal-900' : 'text-teal-300'}>{p.newValue}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {!isApplied && !isDismissed && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleDismissAction(action)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer border ${
                            isLight
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                          }`}
                        >
                          Отклонить
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyAction(action)}
                          className="px-3.5 py-1.5 rounded-xl text-[11px] font-black bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 transition shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Применить изменения</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <span
                  className={`block text-[10px] mt-1.5 text-right ${
                    m.sender === 'user' ? 'text-slate-800' : isLight ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {m.timestamp}
                </span>
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-400 italic">
            <Bot className="w-4 h-4 text-teal-400 animate-pulse" />
            <span>{language === 'en' ? 'AI is analyzing diary, XE calculator, and settings...' : 'ИИ анализирует дневник, калькулятор ХЕ и настройки...'}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompt Chips at bottom of chat */}
      <div 
        onClick={() => {
          if (isLocked) {
            onOpenSubscriptionModal?.();
          }
        }}
        className={`flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-2 border-t scrollbar-none transition ${
          isLocked
            ? isLight ? 'border-amber-300 bg-amber-50/50 px-2 py-1.5 rounded-xl cursor-pointer' : 'border-amber-500/30 bg-amber-500/[0.03] px-2 py-1.5 rounded-xl cursor-pointer'
            : isLight ? 'border-slate-200' : 'border-slate-800/80'
        }`}
      >
        <div className="flex items-center gap-1.5 shrink-0 ml-1 mr-0.5">
          <Sparkles className={`w-3.5 h-3.5 ${isLocked ? 'text-amber-500' : 'text-teal-500'} shrink-0`} />
          {isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-500/20 to-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 uppercase tracking-wider shadow-xs">
              <Lock className="w-2.5 h-2.5 stroke-[2.5]" />
              PRO / VIP
            </span>
          )}
        </div>
        {suggestedQuestions.map((q, idx) => (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              if (isLocked) {
                e.stopPropagation();
                onOpenSubscriptionModal?.();
                return;
              }
              handleSendMessage(q);
            }}
            disabled={isLoading}
            className={`px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap transition shrink-0 flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer ${
              isLocked
                ? isLight
                  ? 'bg-amber-100/70 text-amber-950 border border-amber-300 hover:bg-amber-200/80 shadow-xs'
                  : 'bg-amber-500/10 text-amber-200 border border-amber-500/30 hover:bg-amber-500/20 shadow-sm'
                : isLight
                ? 'bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-900 border border-slate-200'
                : 'bg-[#091117] text-slate-300 border border-slate-800 hover:bg-teal-500/20 hover:text-teal-300'
            }`}
            title={isLocked ? (language === 'en' ? 'Prompt suggestions are available in PRO and VIP' : 'Быстрые подсказки доступны в тарифах PRO и VIP') : undefined}
          >
            {isLocked && <Lock className="w-3 h-3 text-amber-500 shrink-0 stroke-[2.5]" />}
            <span>{q}</span>
          </button>
        ))}
      </div>

      {/* Chat Input Bar */}
      <div className={`flex flex-col gap-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
        {(isListening || isTranscribing || speechStatus) && (
          <div className={`flex items-center gap-2 px-3 py-1.5 border rounded-xl text-xs transition ${
            isListening 
              ? isLight ? 'bg-rose-50 border-rose-200 text-rose-900 animate-pulse' : 'bg-rose-500/10 border-rose-500/30 text-rose-300 animate-pulse'
              : isTranscribing
              ? isLight ? 'bg-teal-50 border-teal-200 text-teal-900' : 'bg-teal-500/10 border-teal-500/30 text-teal-300'
              : isLight ? 'bg-slate-100 border-slate-200 text-teal-800' : 'bg-slate-900 border-slate-800 text-teal-400'
          }`}>
            {isTranscribing ? (
              <Loader2 className="w-4 h-4 text-teal-600 dark:text-teal-400 animate-spin shrink-0" />
            ) : isListening ? (
              <Mic className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <span className="font-medium">{speechStatus || (isListening ? (language === 'en' ? 'Voice input active... Speak now' : 'Голосовой ввод активен... Говорите') : (language === 'en' ? 'Done' : 'Готово'))}</span>
          </div>
        )}

        <div 
          onClick={() => {
            if (isLocked) {
              onOpenSubscriptionModal?.();
            }
          }}
          className={`flex items-center gap-2 transition ${
            isLocked ? 'cursor-pointer' : ''
          }`}
        >
          {/* Main Text Input (Spans full available width on left) */}
          <div 
            onClick={(e) => {
              if (isLocked) {
                e.stopPropagation();
                onOpenSubscriptionModal?.();
              }
            }}
            className="relative flex-1 flex items-center cursor-pointer min-w-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => !isLocked && setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              readOnly={isLocked}
              placeholder={
                isLocked
                  ? (language === 'en' ? '🔒 AI Assistant requires PRO or VIP (tap to unlock)...' : '🔒 ИИ-ассистент доступен в тарифах PRO и VIP (нажмите для перехода)...')
                  : isListening
                  ? (language === 'en' ? '🎙️ Listening... Speak now or release' : '🎙️ Слушаю... Говорите или отпустите')
                  : isTranscribing
                  ? t('ai_chat_transcribing')
                  : (language === 'en' ? 'Ask Diaba AI about diary, XE, settings...' : 'Спросите Diaba AI о дневнике, ХЕ, настройках...')
              }
              disabled={isTranscribing}
              className={`w-full px-4 py-3 border rounded-2xl text-xs transition ${
                isLocked
                  ? isLight
                    ? 'border-amber-300 bg-amber-50 text-amber-950 placeholder-amber-500'
                    : 'border-amber-500/40 bg-amber-500/[0.04] text-amber-200/90 placeholder-amber-400/70 shadow-inner'
                  : isListening
                  ? 'border-rose-500/60 ring-2 ring-rose-500/20 bg-rose-500/[0.03]'
                  : isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-teal-500 shadow-xs'
                  : 'bg-[#091117] border-slate-800 text-slate-100 focus:border-teal-500'
              }`}
            />
            {isLocked && (
              <div className="absolute right-3 pointer-events-none flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 rounded-lg border border-amber-300 dark:border-amber-500/30">
                <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>PRO/VIP</span>
              </div>
            )}
          </div>

          {/* Right Bottom Corner: Hold-to-Talk / Tap Mic Button */}
          <button
            type="button"
            onMouseDown={handleMicMouseDown}
            onMouseUp={handleMicMouseUp}
            onTouchStart={handleMicMouseDown}
            onTouchEnd={handleMicMouseUp}
            onMouseLeave={() => {
              if (isHoldingRef.current) {
                handleMicMouseUp({} as any);
              }
            }}
            onClick={(e) => {
              if (isLocked) {
                e.stopPropagation();
                onOpenSubscriptionModal?.();
                return;
              }
              // If not held for long, toggle
              const duration = Date.now() - holdStartTimeRef.current;
              if (duration < 350) {
                toggleListening();
              }
            }}
            disabled={isTranscribing}
            title={
              isLocked
                ? (language === 'en' ? 'Voice input is available in PRO and VIP' : 'Голосовой ввод доступен в тарифах PRO и VIP')
                : isListening
                ? (language === 'en' ? 'Recording active. Tap or release to stop' : 'Запись активна. Нажмите или отпустите для завершения')
                : (language === 'en' ? 'Hold to talk or tap for voice input' : 'Зажмите для записи голоса или нажмите')
            }
            className={`px-3.5 py-3 rounded-2xl text-xs font-semibold transition flex items-center justify-center shrink-0 border cursor-pointer select-none active:scale-95 ${
              isLocked
                ? isLight
                  ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                : isListening
                ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white border-rose-400 animate-pulse shadow-lg shadow-rose-500/30 scale-105'
                : isLight
                ? 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100 hover:border-sky-300 shadow-xs'
                : 'bg-[#091117] text-sky-400 border-slate-800 hover:text-sky-300 hover:border-sky-500/40 hover:bg-slate-900'
            } disabled:opacity-50`}
          >
            {isLocked ? (
              <div className="flex items-center gap-1">
                <Mic className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 stroke-[2.5]" />
              </div>
            ) : isListening ? (
              <div className="flex items-center gap-1">
                <Mic className="w-4 h-4 animate-bounce" />
                <span className="text-[10px] font-black uppercase hidden xs:inline tracking-wider">Голос</span>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <Mic className="w-4 h-4" />
              </div>
            )}
          </button>

          {/* Right Bottom Corner: Send Message Button */}
          <button
            type="button"
            onClick={(e) => {
              if (isLocked) {
                e.stopPropagation();
                onOpenSubscriptionModal?.();
                return;
              }
              handleSendMessage();
            }}
            disabled={isLoading || isTranscribing || (!isLocked && !input.trim())}
            title={
              isLocked
                ? (language === 'en' ? 'Send message is available in PRO and VIP' : 'Отправка сообщений доступна в тарифах PRO и VIP')
                : t('support_btn_send')
            }
            className={`px-4 py-3 font-bold rounded-2xl text-xs shadow-md active:scale-95 transition flex items-center justify-center shrink-0 cursor-pointer ${
              isLocked
                ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black shadow-lg shadow-amber-500/25 active:scale-95'
                : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-teal-500/20 disabled:opacity-50'
            }`}
          >
            {isLocked ? (
              <div className="flex items-center gap-1.5 font-black">
                <Lock className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                <span className="text-[11px] uppercase tracking-wider">PRO / VIP</span>
              </div>
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
