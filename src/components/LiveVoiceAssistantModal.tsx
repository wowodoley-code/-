import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  X, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  Bot, 
  User, 
  Radio, 
  PhoneOff, 
  RefreshCw, 
  Settings2, 
  ShieldAlert,
  Send,
  Loader2,
  Play,
  RotateCcw,
  Keyboard,
  ShieldCheck,
  Activity,
  Check,
  ChevronDown,
  Headphones,
  Music,
  Utensils,
  Syringe,
  BookOpen,
  CheckCircle2,
  Crown,
  Lock,
  Calculator,
  Layers,
  ChevronRight
} from 'lucide-react';
import { UserProfile, GlucoseReading, FoodLog, InsulinLog, MealContext, UserSubscription, PlanConfig, FoodItem } from '../types';
import { isFeatureEnabledInUserPlan } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  float32ToPcm16, 
  pcm16ToBase64, 
  base64ToPcm16,
  AudioPlaybackQueue,
  encodeWavFromFloat32,
  resampleFloat32,
  unlockWebAudio
} from '../utils/audioPcmUtils';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { calculateActiveInsulin, DoseInputForIOB } from '../modules/insulin/services/iobService';
import { loadSavedPortion, getLastUserPortion, savePortionToStorage, saveLastUserPortion } from '../utils/portionStorage';
import { animateFlyToDiary } from '../utils/flyToDiaryAnimation';
import { loadPostprandialSettings, schedulePostprandialReminder } from '../utils/glucoseTimer';
import { calculateFoodDeterministic } from '../utils/deterministicMath';

interface ProposedDiaryEntry {
  transcribedText?: string;
  humanSummary?: string;
  glucose?: {
    value: number;
    mealContext?: MealContext;
    notes?: string;
  };
  food?: {
    name: string;
    totalXE?: number;
    totalCarbs?: number;
    totalCalories?: number;
    totalProtein?: number;
    totalFat?: number;
    items?: Array<{
      name: string;
      weightGrams?: number;
      carbs?: number;
      xe?: number;
      calories?: number;
    }>;
  };
  insulin?: {
    drugName?: string;
    units: number;
    type?: 'bolus' | 'basal';
    foodBolus?: number;
    correctionBolus?: number;
    activeIOB?: number;
    ukUsed?: number;
    isfUsed?: number;
    targetGlucoseUsed?: number;
  };
}

interface LiveVoiceAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  insulinLogs: InsulinLog[];
  onAddGlucose?: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddFood?: (food: Omit<FoodLog, 'id'>) => void;
  onAddInsulin?: (insulin: Omit<InsulinLog, 'id'>) => void;
  onOpenVoiceDiary?: () => void;
  onNavigateToCalculator?: () => void;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

interface TranscriptItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  audioBase64?: string;
}

export interface VoiceOption {
  id: string;
  name: string;
  gender: 'female' | 'male';
  badge: string;
  description: string;
  sampleText: string;
  avatar: string;
  pitch: number;
  rate: number;
}

export const VOICES: VoiceOption[] = [
  {
    id: 'Aoede',
    name: 'Aoede',
    gender: 'female',
    badge: '🌸 Мелодичный и нежный',
    description: 'Мягкий, звонкий и певучий женский тембр',
    sampleText: 'Здравствуйте! Я ваш голосовой помощник DiabaAI, рада помочь вам с контролем сахара и расчетом ХЕ.',
    avatar: '🌸',
    pitch: 1.30,
    rate: 1.05,
  },
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'female',
    badge: '🌿 Спокойный и заботливый',
    description: 'Тёплый, умиротворяющий женский альт',
    sampleText: 'Добрый день! Я помогу проанализировать уровень глюкозы и рассчитать болюс на еду.',
    avatar: '🌿',
    pitch: 1.02,
    rate: 0.94,
  },
  {
    id: 'Leda',
    name: 'Leda',
    gender: 'female',
    badge: '✨ Чуткий и утончённый',
    description: 'Изящный, ясный и дружелюбный женский тембр',
    sampleText: 'Приветствую! Давайте проверим приём пищи и посчитаем количество углеводов.',
    avatar: '✨',
    pitch: 1.16,
    rate: 1.00,
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'male',
    badge: '☀️ Тёплый и дружелюбный',
    description: 'Мягкий, ободряющий мужской тенор',
    sampleText: 'Привет! Готов помочь вам рассчитать инсулин на еду и ответить на вопросы по диабету.',
    avatar: '☀️',
    pitch: 0.96,
    rate: 1.02,
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'male',
    badge: '🛡️ Уверенный и чёткий',
    description: 'Надёжный, строгий мужской баритон',
    sampleText: 'Здравствуйте! Я готов точно посчитать хлебные единицы и коррекционный болюс.',
    avatar: '🛡️',
    pitch: 0.82,
    rate: 0.94,
  },
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'male',
    badge: '⚓ Глубокий и рассудительный',
    description: 'Спокойный, основательный мужской бас',
    sampleText: 'Добрый день. Давайте вместе отследим показатели сахара и активный инсулин в организме.',
    avatar: '⚓',
    pitch: 0.68,
    rate: 0.88,
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'male',
    badge: '⚡ Энергичный и живой',
    description: 'Бодрый, позитивный и быстрый тембр',
    sampleText: 'Привет! Рассказывайте, что планируете съесть, и я быстро всё посчитаю!',
    avatar: '⚡',
    pitch: 1.10,
    rate: 1.15,
  },
];

let messageSequenceCounter = 0;
const generateUniqueMsgId = (prefix: 'u' | 'ai') => {
  messageSequenceCounter += 1;
  return `${prefix}-${Date.now()}-${messageSequenceCounter}-${Math.random().toString(36).substring(2, 8)}`;
};

export const LiveVoiceAssistantModal: React.FC<LiveVoiceAssistantModalProps> = ({
  isOpen,
  onClose,
  profile,
  glucoseReadings,
  foodLogs,
  insulinLogs,
  onAddGlucose,
  onAddFood,
  onAddInsulin,
  onOpenVoiceDiary,
  onNavigateToCalculator,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { t, language } = useTranslation();
  const hasPaidAccess = isFeatureEnabledInUserPlan(
    subscription,
    plansConfig,
    'live_voice_assistant',
    profile?.email
  );
  // Active sub-mode inside Live Voice: 'live_chat' (Live conversation + inline diary card) or 'voice_diary' (Integrated Voice Diary panel)
  const [activeSubMode, setActiveSubMode] = useState<'live_chat' | 'voice_diary'>('live_chat');
  const activeSubModeRef = useRef<'live_chat' | 'voice_diary'>('live_chat');

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [micVolume, setMicVolume] = useState<number>(0);
  const [selectedVoice, setSelectedVoice] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('diaba_preferred_voice') || 'Aoede';
    }
    return 'Aoede';
  });
  const [isVoicePickerOpen, setIsVoicePickerOpen] = useState(false);
  const [activeVoiceGenderTab, setActiveVoiceGenderTab] = useState<'female' | 'male'>('female');
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [liveInterimUserText, setLiveInterimUserText] = useState('');
  const [liveInterimAiText, setLiveInterimAiText] = useState('');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [micBlocked, setMicBlocked] = useState(false);
  const [activeModelLabel, setActiveModelLabel] = useState<string>('Gemini 4 Flash');
  
  // Interactive / Push-to-Talk states
  const [textInput, setTextInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRecordingPushToTalk, setIsRecordingPushToTalk] = useState(false);

  // Proposed Diary Entry State for Voice Diary confirmation (Consent Rule)
  const [pendingDiaryEntry, setPendingDiaryEntry] = useState<ProposedDiaryEntry | null>(null);
  const [diarySaveSuccess, setDiarySaveSuccess] = useState(false);

  // Editable Form States inside Chat / Integrated Voice Diary (saved ONLY on explicit user click)
  const [formIncludeGlucose, setFormIncludeGlucose] = useState<boolean>(true);
  const [formGlucoseValue, setFormGlucoseValue] = useState<string>('');
  const [formMealContext, setFormMealContext] = useState<MealContext>('before_meal');

  const [formIncludeFood, setFormIncludeFood] = useState<boolean>(false);
  const [formFoodName, setFormFoodName] = useState<string>('');
  const [formFoodXE, setFormFoodXE] = useState<string>('');
  const [formFoodCarbs, setFormFoodCarbs] = useState<string>('');
  const [formFoodCalories, setFormFoodCalories] = useState<string>('');
  const [formFoodItems, setFormFoodItems] = useState<Array<{
    name: string;
    weightGrams?: number;
    carbs?: number;
    xe?: number;
    calories?: number;
  }>>([]);

  const [formIncludeInsulin, setFormIncludeInsulin] = useState<boolean>(true);
  const [formInsulinUnits, setFormInsulinUnits] = useState<string>('');
  const [formInsulinType, setFormInsulinType] = useState<'bolus' | 'basal'>('bolus');
  const [formInsulinDrug, setFormInsulinDrug] = useState<string>('');

  // References for Live Session
  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const playbackQueueRef = useRef<AudioPlaybackQueue | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);

  // Dedicated References for Push-to-Talk (isolated from Live Session stream)
  const pttStreamRef = useRef<MediaStream | null>(null);
  const pttAudioCtxRef = useRef<AudioContext | null>(null);
  const pttProcessorRef = useRef<ScriptProcessorNode | null>(null);

  // State mirror refs to prevent stale closures inside WebSocket and ScriptProcessor callbacks
  const liveInterimUserTextRef = useRef<string>('');
  const liveInterimAiTextRef = useRef<string>('');
  const isMutedRef = useRef<boolean>(false);
  const isSpeakingRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const isRecordingPushToTalkRef = useRef<boolean>(false);
  const selectedVoiceRef = useRef<string>(selectedVoice);

  // Hands-Free VAD (Voice Activity Detection) Refs for Live On-Air mode without pressing mic button
  const vadRecordingRef = useRef<boolean>(false);
  const vadStartTimeRef = useRef<number>(0);
  const lastSpeechTimeRef = useRef<number>(0);
  const speechFramesCountRef = useRef<number>(0);
  const bargeInFramesCountRef = useRef<number>(0);
  const preRollChunksRef = useRef<Float32Array[]>([]);
  const vadSamplesRef = useRef<Float32Array[]>([]);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const capturedSamplesRef = useRef<Float32Array[]>([]);
  const pushToTalkStartTimeRef = useRef<number>(0);
  const pointerStartTimeRef = useRef<number>(0);
  const wasRecordingOnDownRef = useRef<boolean>(false);
  const voicePickerRef = useRef<HTMLDivElement | null>(null);

  const isRecognitionActiveRef = useRef(false);
  const isLiveSessionActiveRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  const liveSessionCounterRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const ttsAbortControllerRef = useRef<AbortController | null>(null);

  // Audio capture & adaptive VAD calibration refs
  const inputSampleRateRef = useRef<number>(16000);
  const pttSampleRateRef = useRef<number>(16000);
  const noiseFloorRef = useRef<number>(0.004);
  const utterancePeakRmsRef = useRef<number>(0);
  const zeroSignalFramesRef = useRef<number>(0);
  const zeroSignalWarnedRef = useRef<boolean>(false);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsSpeakDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fresh callback/state refs to prevent stale closures inside onaudioprocess
  const transcriptRef = useRef<TranscriptItem[]>(transcript);
  const sendInteractiveMessageRef = useRef<
    (msgText: string, audioBlob?: Blob, meta?: { durationMs?: number; fromVad?: boolean; peakRms?: number }) => Promise<void>
  >(async () => {});
  const getUserContextSummaryRef = useRef<() => any>(() => ({}));
  const applyProposedEntryToFormRef = useRef<(entry: ProposedDiaryEntry, spokenText?: string) => void>(() => {});

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    activeSubModeRef.current = activeSubMode;
  }, [activeSubMode]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isSubmittingRef.current = isSubmitting;
  }, [isSubmitting]);

  useEffect(() => {
    isRecordingPushToTalkRef.current = isRecordingPushToTalk;
  }, [isRecordingPushToTalk]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  const userUk = profile.carbohydrateRatio ?? profile.icr ?? 1.2;
  const userIsf = profile.insulinSensitivity ?? profile.sensitivityFactor ?? profile.isf ?? 2.0;
  const userTargetGlucose = profile.targetGlucose ?? 5.5;
  const sortedGlucoseReadings = useMemo(() => {
    return [...(glucoseReadings || [])].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [glucoseReadings]);
  const latestGlucoseReading = sortedGlucoseReadings[0] || null;

  const calculateCurrentIOB = () => {
    try {
      const bolusDoses: DoseInputForIOB[] = (insulinLogs || [])
        .filter(l => l.type === 'bolus')
        .map(l => ({
          id: l.id || String(Math.random()),
          units: l.units,
          timestamp: l.timestamp,
          tradeName: l.insulinName,
          category: 'rapid_acting',
          role: 'bolus'
        }));
      const iob = calculateActiveInsulin(bolusDoses);
      return iob.totalActiveUnits || 0;
    } catch {
      return 0;
    }
  };

  const isStatisticsOrHistoryQuery = (text: string): boolean => {
    const clean = (text || '').trim().toLowerCase();
    if (!clean) return false;
    const hasStatsOrHistoryIntent =
      /(?:средн[иа-я]*|статистик[а-я]*|динамик[а-я]*|аналитик[а-я]*|итог[иа]?|сводк[а-я]*|отч[её]т|обзор|гликирован[а-я]*|hba1c|\btir\b|целев[а-я]*\s+диапазон|сколько\s+(?:всего|было|замеров|хе|инсулина)|какой\s+(?:у\s+меня\s+)?(?:сейчас\s+|последн[иа-я]*\s+)?(?:сахар|ск|инсулин|болюс|уровень)|какой\s+был|какая\s+был[аи]|какая\s+последн|что\s+(?:у\s+меня\s+)?(?:с\s+сахаром|записано|я\s+ел)|сколько\s+я\s+(?:уколол|съел)|за\s+(?:весь|всё|все)\s+(?:период|время)|за\s+(?:последн[иа-я]*|текущ[иа-я]*|прошл[а-я]*)\s*(?:день|сутки|недел|месяц|квартал|год|\d+\s*(?:дн|день|недел|месяц|мес|час))|за\s+\d+\s*(?:дн|день|недел|месяц|мес|час)|за\s+(?:день|сутки|неделю|месяц|2\s*месяц|3\s*месяц|полгода|год)\b|истори[яюи]\s+дневник|посмотри\s+(?:в\s+)?дневник|проверь\s+дневник)/i.test(
        clean
      );
    const hasExplicitWriteOrBolusIntent =
      /(?:рассчитай|посчитай\s+(?:болюс|дозу|инсулин|мне)|сколько\s+(?:нужно|надо)?\s*(?:ввести|уколоть)|запиши|добавь|сохрани|внес[иь]|открой\s+(?:форм|запис)|выведи\s+(?:форм|запис)|покажи\s+форм)/i.test(
        clean
      );
    return hasStatsOrHistoryIntent && !hasExplicitWriteOrBolusIntent;
  };

  const hasExplicitDiaryFormRequest = (text: string): boolean => {
    const clean = (text || '').trim().toLowerCase();
    if (!clean) return false;
    return /(?:открой\s+(?:мне\s+)?(?:голосовой\s+)?(?:дневник|форм[уа]|запись|окошк|окно|граф[уа]|карточк)|вывед[иь]\s+(?:форм[уа]|запись|карточк)|покаж[иь]\s+форм[уа]|сделай\s+(?:форм[уа]|запись)|хочу\s+(?:сделать\s+)?запис|создай\s+запись|добавь\s+(?:в\s+)?дневник|запиши\s+(?:в\s+)?дневник|внес[иь]\s+(?:в\s+)?дневник|зафиксируй\s+(?:в\s+)?дневник)/i.test(
      clean
    );
  };

  const normalizeRussianSpokenNumbersClient = (text: string): string => {
    if (!text) return '';
    let s = text.toLowerCase();
    const wordMap: Array<[RegExp, string]> = [
      [/\bполтора\b/g, '1.5'],
      [/\bполторы\b/g, '1.5'],
      [/\bдва с половиной\b/g, '2.5'],
      [/\bдве с половиной\b/g, '2.5'],
      [/\bтри с половиной\b/g, '3.5'],
      [/\bчетыре с половиной\b/g, '4.5'],
      [/\bпять с половиной\b/g, '5.5'],
      [/\bшесть с половиной\b/g, '6.5'],
      [/\bсемь с половиной\b/g, '7.5'],
      [/\bвосемь с половиной\b/g, '8.5'],
      [/\bдевять с половиной\b/g, '9.5'],
      [/\bдесять с половиной\b/g, '10.5'],
      [/\bодиннадцать\b/g, '11'],
      [/\bдвенадцать\b/g, '12'],
      [/\bтринадцать\b/g, '13'],
      [/\bчетырнадцать\b/g, '14'],
      [/\bпятнадцать\b/g, '15'],
      [/\bшестнадцать\b/g, '16'],
      [/\bсемнадцать\b/g, '17'],
      [/\bвосемнадцать\b/g, '18'],
      [/\bдевятнадцать\b/g, '19'],
      [/\bдвадцать\b/g, '20'],
      [/\bдесять\b/g, '10'],
      [/\bдевять\b/g, '9'],
      [/\bвосемь\b/g, '8'],
      [/\bсемь\b/g, '7'],
      [/\bшесть\b/g, '6'],
      [/\bпять\b/g, '5'],
      [/\bчетыре\b/g, '4'],
      [/\bтри\b/g, '3'],
      [/\bдва\b/g, '2'],
      [/\bдве\b/g, '2'],
      [/\bодин\b/g, '1'],
      [/\bодна\b/g, '1'],
      [/\bноль\b/g, '0'],
    ];
    for (const [rx, val] of wordMap) {
      s = s.replace(rx, val);
    }
    s = s.replace(/(\d+)\s+(?:и|целых|запятая|точка)\s+(\d+)/g, '$1.$2');
    return s;
  };

  const hasUserDiaryMetricAnnouncement = (text: string): boolean => {
    const clean = normalizeRussianSpokenNumbersClient((text || '').trim());
    if (!clean || isStatisticsOrHistoryQuery(clean)) return false;

    const isGeneralOrHypotheticalQuestion =
      /^(?:почему|зачем|какой|какая|какое|что\s+будет|что\s+делать|можно\s+ли|полезн|вредн|стоит\s+ли|как\s+(?:работает|правильно|снизить|поднять)|норма\s+сахар|если\s+сахар|при\s+(?:каком\s+)?сахаре|вчера\s+(?:был|ел|уколол)|позавчера\s+(?:был|ел|уколол))/i.test(
        clean
      );

    // 1. Blood glucose logging intent (explicit current measurement or record request)
    const hasGlucoseAnnouncement =
      !isGeneralOrHypotheticalQuestion &&
      (/(?:запиши|внеси|добавь|зафиксируй|померил[аи]?|измерил[аи]?|намер[ие]л[аи]?|показал[ао]?|у\s+меня\s+(?:сейчас\s+)?(?:сахар|ск|глюкоз[ау])|сейчас\s+(?:сахар|ск)|сахар\s+в\s+крови)\s*[:=-]?\s*(\d+[.,]\d+|\d+)(?!\s*(?:час|утр|вечер|ноч|мин|месяц|мес\.?|недел|дн|день|суток|сутк|год|лет|раз|замер|хе|ед|г\b|гр|ккал|%))/i.test(
        clean
      ) ||
        /(?:^|[\s,])(?:сахар|ск|глюкоза)\s*[:=-]?\s*(\d+[.,]\d+|\d+)(?!\s*(?:час|утр|вечер|ноч|мин|месяц|мес\.?|недел|дн|день|суток|сутк|год|лет|раз|замер|хе|ед|г\b|гр|ккал|%))/i.test(
          clean
        ) ||
        /(\d+[.,]\d+|\d+)\s*(?:ммоль)/i.test(clean) ||
        /^\d+[.,]\d+$/.test(clean));
    if (hasGlucoseAnnouncement) return true;

    // 2. Food intake / planned meal / bread-unit (XE) calculation intent
    const isFoodAdviceQuestionOnly =
      /(?:можно\s+ли|полезн[оа]|вредн[оа]|поднимает\s+ли|повышает\s+ли|что\s+я\s+ел|сколько\s+я\s+съел|какой\s+ги\s+у)/i.test(
        clean
      ) &&
      !/(?:посчитай|рассчитай|вычисли)\s+[^.]{0,25}(?:хе|хлебн)|(?:запиши|внеси|добавь)/i.test(clean);

    if (isFoodAdviceQuestionOnly) return false;

    const hasFoodAnnouncement =
      /(?:^|[\s,])(?:я\s+)?(?:съел[аи]?|поел[аи]?|кушаю|кушал[аи]?|доел[аи]?|перекусил[аи]?|позавтракал[аи]?|пообедал[аи]?|поужинал[аи]?|буду\s+(?:сейчас\s+)?(?:есть|кушать|завтракать|обедать|ужинать)|планирую\s+(?:сейчас\s+)?(?:съесть|поесть|кушать)|собираюсь\s+(?:сейчас\s+)?(?:съесть|поесть|кушать)|хочу\s+(?:сейчас\s+)?(?:съесть|поесть))\b/i.test(
        clean
      ) ||
      /(?:посчитай|рассчитай|вычисли|переведи|сколько)\s+[^.]{0,30}(?:хе|х\.е\.|хлебн[а-я]*|углевод)/i.test(clean) ||
      /(?:посчитай|рассчитай|вычисли)\s+[^.]{0,25}(?:болюс|дозу)\s+(?:на|для|под)\s+/i.test(clean) ||
      /(?:запиши|добавь|внеси)\s+[^.]{0,30}(?:ед[уы]|пищ[уи]|блюд[оа]|продукт|завтрак|обед|ужин|перекус|хе|хлебн)/i.test(
        clean
      ) ||
      /(\d+[.,]?\d*)\s*(?:хе|х\.е\.|хлебн[а-я]*\s*ед|хлебных)/i.test(clean);
    if (hasFoodAnnouncement) return true;

    return false;
  };

  // Enrich any ProposedDiaryEntry or spoken text with deterministic food/dish breakdown (1 XE = 12g carbs)
  const enrichEntryWithDeterministicFood = (entry: ProposedDiaryEntry | null, spokenText: string): ProposedDiaryEntry | null => {
    const cleanText = (spokenText || entry?.transcribedText || '').trim();
    const isStatsQuery = cleanText ? isStatisticsOrHistoryQuery(cleanText) : false;
    if (isStatsQuery && (!entry || (!entry.glucose && !entry.food && !entry.insulin))) {
      return null;
    }

    const det = cleanText ? calculateFoodDeterministic(cleanText) : null;
    const hasDetItems = Boolean(det && det.items && det.items.length > 0);

    // Check if spoken text also has glucose or insulin if entry was null
    let base: ProposedDiaryEntry = entry ? { ...entry } : {};

    if (!base.glucose && cleanText && !isStatsQuery) {
      const lower = normalizeRussianSpokenNumbersClient(cleanText);
      const glucMatch =
        lower.match(
          /(?:сахар|ск|глюкоза|померил[аи]?|измерил[аи]?|сейчас)\s*(?:в\s*крови)?\s*[:=-]?\s*(\d+[.,]\d+|\d+)(?!\s*(?:месяц|мес\.?|недел|дн|день|суток|сутк|час|год|лет|раз|замер|хе|ед|г\b|гр|ккал|%))/i
        ) ||
        lower.match(/(\d+[.,]\d+|\d+)\s*(?:ммоль)/i) ||
        lower.match(/^(\d+[.,]\d+)$/);
      if (glucMatch) {
        const gVal = parseFloat(glucMatch[1].replace(',', '.'));
        if (gVal >= 1.5 && gVal <= 35.0) {
          let ctx: MealContext = 'before_meal';
          if (lower.includes('натощак') || lower.includes('утром')) ctx = 'fasting';
          else if (lower.includes('после еды') || lower.includes('через 2')) ctx = 'after_2h';
          else if (lower.includes('перед сном') || lower.includes('на ночь')) ctx = 'bedtime';
          base.glucose = { value: gVal, mealContext: ctx };
        }
      }
    }

    if (hasDetItems && det) {
      const detTitle = det.items.map(it => `${it.name}${it.weightGrams ? ` ${it.weightGrams}г` : ''}`).join(', ');
      if (!base.food) {
        base.food = {
          name: detTitle || 'Приём пищи',
          totalXE: det.totalXE,
          totalCarbs: det.totalCarbs,
          totalCalories: det.totalCalories,
          totalProtein: det.totalProteins,
          totalFat: det.totalFats,
          items: det.items.map(it => ({
            name: it.name,
            weightGrams: it.weightGrams,
            carbs: it.carbs,
            xe: it.xe,
            calories: it.calories,
          })),
        };
      } else {
        if (!base.food.items || base.food.items.length === 0) {
          base.food.items = det.items.map(it => ({
            name: it.name,
            weightGrams: it.weightGrams,
            carbs: it.carbs,
            xe: it.xe,
            calories: it.calories,
          }));
        }
        if (!base.food.name || base.food.name.includes('расчет голосом') || base.food.name === 'Прием пищи') {
          base.food.name = detTitle || base.food.name;
        }
        if (!base.food.totalXE && det.totalXE > 0) {
          base.food.totalXE = det.totalXE;
          base.food.totalCarbs = det.totalCarbs;
          base.food.totalCalories = det.totalCalories;
        }
      }
    }

    if (cleanText) {
      base.transcribedText = cleanText;
    }

    if (!base.glucose && !base.food && !base.insulin) {
      return null;
    }

    return base;
  };

  // Populate interactive form fields whenever AI or user opens/updates pendingDiaryEntry
  const applyProposedEntryToForm = (entry: ProposedDiaryEntry | null, spokenText?: string) => {
    const safeEntry: ProposedDiaryEntry = entry || { transcribedText: spokenText || '' };
    const enriched = enrichEntryWithDeterministicFood(safeEntry, spokenText || safeEntry.transcribedText || '') || safeEntry;
    setPendingDiaryEntry(enriched);
    setDiarySaveSuccess(false);

    const hasGluc = Boolean(enriched.glucose && Number(enriched.glucose.value) > 0);
    const glucVal = hasGluc ? Number(enriched.glucose!.value) : 0;
    setFormIncludeGlucose(hasGluc);
    setFormGlucoseValue(hasGluc ? String(glucVal) : '');
    setFormMealContext(enriched.glucose?.mealContext || 'before_meal');

    const hasFood = Boolean(enriched.food && (enriched.food.name || Number(enriched.food.totalXE) > 0 || Number(enriched.food.totalCarbs) > 0));
    setFormIncludeFood(hasFood);
    if (enriched.food) {
      const xe = enriched.food.totalXE !== undefined
        ? Number(enriched.food.totalXE)
        : (enriched.food.totalCarbs ? Number((enriched.food.totalCarbs / 12).toFixed(1)) : 0);
      const carbs = enriched.food.totalCarbs !== undefined
        ? Number(enriched.food.totalCarbs)
        : Math.round(xe * 12);
      const cals = enriched.food.totalCalories !== undefined
        ? Number(enriched.food.totalCalories)
        : Math.round(carbs * 4);
      setFormFoodName(enriched.food.name || 'Приём пищи');
      setFormFoodXE(xe > 0 ? String(xe) : '');
      setFormFoodCarbs(carbs > 0 ? String(carbs) : '');
      setFormFoodCalories(cals > 0 ? String(cals) : '');
      setFormFoodItems(enriched.food.items || []);
    } else {
      setFormFoodName('');
      setFormFoodXE('');
      setFormFoodCarbs('');
      setFormFoodCalories('');
      setFormFoodItems([]);
    }

    const hasIns = Boolean(enriched.insulin && Number(enriched.insulin.units) >= 0);
    const xeNum = enriched.food?.totalXE ? Number(enriched.food.totalXE) : (enriched.food?.totalCarbs ? Number(enriched.food.totalCarbs) / 12 : 0);
    const iobNum = calculateCurrentIOB();
    const foodBolusCalc = xeNum > 0 ? xeNum * userUk : 0;
    const corrBolusCalc = glucVal > userTargetGlucose ? (glucVal - userTargetGlucose) / userIsf : 0;
    const autoBolus = Number(Math.max(0, foodBolusCalc + corrBolusCalc - iobNum).toFixed(1));

    const insUnits = (enriched.insulin && Number(enriched.insulin.units) > 0)
      ? Number(enriched.insulin.units)
      : autoBolus;

    setFormIncludeInsulin(hasIns || insUnits > 0);
    setFormInsulinUnits(insUnits > 0 ? String(insUnits) : '0');
    setFormInsulinType(enriched.insulin?.type || 'bolus');
    setFormInsulinDrug(
      enriched.insulin?.drugName ||
      (enriched.insulin?.type === 'basal' ? profile.basalInsulinName : profile.bolusInsulinName) ||
      'НовоРапид'
    );
  };

  // Recalculate food items and XE from the food name input using deterministic reference DB (1 XE = 12g)
  const handleRecalculateFoodFromText = (customQuery?: string) => {
    const query = (customQuery ?? formFoodName).trim();
    if (!query) return;
    const det = calculateFoodDeterministic(query);
    if (det && det.items && det.items.length > 0) {
      const mappedItems = det.items.map(it => ({
        name: it.name,
        weightGrams: it.weightGrams,
        carbs: it.carbs,
        xe: it.xe,
        calories: it.calories,
      }));
      setFormFoodItems(mappedItems);
      setFormFoodXE(String(det.totalXE));
      setFormFoodCarbs(String(det.totalCarbs));
      setFormFoodCalories(String(det.totalCalories));
      setFormIncludeFood(true);
    }
  };

  // Transfer recognized food portion to XE Calculator
  const handleTransferToCalculator = () => {
    const parsedXE = parseFloat(String(formFoodXE).replace(',', '.')) || 0;
    const parsedCarbs = parseFloat(String(formFoodCarbs).replace(',', '.')) || Number((parsedXE * 12).toFixed(1));
    const parsedCalories = parseFloat(String(formFoodCalories).replace(',', '.')) || Math.round(parsedCarbs * 4);
    const parsedInsulin = parseFloat(String(formInsulinUnits).replace(',', '.'));
    const foodTitle = formFoodName.trim() || 'Приём пищи (Голосовой дневник)';

    const foodItems: FoodItem[] = formFoodItems.length > 0
      ? formFoodItems.map((it, idx) => {
          const itCarbs = Number(it.carbs ?? ((it.xe || 1) * 12));
          const itXE = Number(it.xe ?? (itCarbs / 12));
          return {
            id: `live-voice-calc-${Date.now()}-${idx}`,
            name: it.name,
            weightGrams: it.weightGrams || 100,
            carbs: Number(itCarbs.toFixed(1)),
            carbsGrams: Number(itCarbs.toFixed(1)),
            xe: Number(itXE.toFixed(1)),
            breadUnits: Number(itXE.toFixed(1)),
            calories: it.calories || Math.round(itCarbs * 4),
            gi: 45,
          };
        })
      : [
          {
            id: `live-voice-calc-${Date.now()}-0`,
            name: foodTitle,
            weightGrams: 200,
            carbs: parsedCarbs,
            carbsGrams: parsedCarbs,
            xe: parsedXE,
            breadUnits: parsedXE,
            calories: parsedCalories,
            gi: 45,
          },
        ];

    try {
      const nowIso = new Date().toISOString();
      const portionState = {
        items: foodItems,
        foodQuery: foodTitle,
        aiNote: `🎤 Голосовой дневник (Живой голос): "${foodTitle}"`,
        source: 'manual' as const,
        mealType: formMealContext === 'fasting' ? 'breakfast' : 'lunch',
        useCustomDateTime: false,
        entryDate: nowIso.split('T')[0],
        entryTime: new Date().toTimeString().slice(0, 5),
        customBolusDose: !isNaN(parsedInsulin) && parsedInsulin > 0 ? parsedInsulin : null,
      };
      savePortionToStorage(portionState);
      saveLastUserPortion({
        ...portionState,
        savedAt: nowIso,
        isCustomized: true,
      });
    } catch {}

    if (onNavigateToCalculator) {
      handleCloseModal();
      onNavigateToCalculator();
    }
  };

  // Live dynamic bolus breakdown based on the current editable form values
  const liveBolusBreakdown = useMemo(() => {
    const gVal = parseFloat(String(formGlucoseValue).replace(',', '.'));
    const xeVal = parseFloat(String(formFoodXE).replace(',', '.'));
    const validG = !isNaN(gVal) && gVal > 0 ? gVal : (latestGlucoseReading?.value || 0);
    const validXE = !isNaN(xeVal) && xeVal > 0 ? xeVal : 0;
    const activeIob = Number(calculateCurrentIOB().toFixed(1));

    const foodBolus = Number((validXE * userUk).toFixed(1));
    const correctionBolus = validG > userTargetGlucose
      ? Number(((validG - userTargetGlucose) / userIsf).toFixed(1))
      : 0;
    const totalRecommended = Number(Math.max(0, foodBolus + correctionBolus - activeIob).toFixed(1));

    return {
      validG,
      validXE,
      foodBolus,
      correctionBolus,
      activeIob,
      totalRecommended,
    };
  }, [formGlucoseValue, formFoodXE, latestGlucoseReading, userUk, userIsf, userTargetGlucose, insulinLogs]);

  // Open editable interactive diary & bolus form in chat strictly on explicit user request
  const handleOpenManualDiaryFormInChat = () => {
    applyProposedEntryToForm({
      transcribedText: 'Форма открыта по запросу пользователя',
    });

    setTimeout(() => {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // Close voice picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (voicePickerRef.current && !voicePickerRef.current.contains(e.target as Node)) {
        setIsVoicePickerOpen(false);
      }
    };
    if (isVoicePickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isVoicePickerOpen]);

  // Master close and disconnect handler
  const handleCloseModal = () => {
    endLiveSession();
    stopBrowserSpeechRecognition();
    onClose();
  };

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleCloseModal();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const clearBrowserTtsTimers = () => {
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    if (ttsSpeakDelayRef.current) {
      clearTimeout(ttsSpeakDelayRef.current);
      ttsSpeakDelayRef.current = null;
    }
  };

  const speakTextWithBrowserTTS = (text: string, voiceId?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setPreviewingVoiceId(null);
      return;
    }

    try {
      clearBrowserTtsTimers();
      window.speechSynthesis.cancel();

      const targetVoiceId = voiceId || selectedVoiceRef.current;
      const voiceOpt = VOICES.find(v => v.id === targetVoiceId) || VOICES[0];
      const isFemale = voiceOpt.gender === 'female';

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'en' ? 'en-US' : 'ru-RU';

      const allVoices = window.speechSynthesis.getVoices();
      let matchedVoice: SpeechSynthesisVoice | null = null;

      if (language === 'en') {
        const enVoices = allVoices.filter(v => v.lang.startsWith('en'));
        const femaleEn = enVoices.filter(v => /female|samantha|zira|victoria|karen|susan|jenny|aria/i.test(v.name));
        const maleEn = enVoices.filter(v => /male|david|george|alex|daniel|guy|mark/i.test(v.name));

        if (isFemale) {
          if (voiceOpt.id === 'Aoede' && femaleEn[0]) matchedVoice = femaleEn[0];
          else if (voiceOpt.id === 'Kore' && femaleEn[1]) matchedVoice = femaleEn[1];
          else if (voiceOpt.id === 'Leda' && femaleEn[2]) matchedVoice = femaleEn[2];
          else matchedVoice = femaleEn[0] || enVoices[0];
        } else {
          if (voiceOpt.id === 'Zephyr' && maleEn[0]) matchedVoice = maleEn[0];
          else if (voiceOpt.id === 'Fenrir' && maleEn[1]) matchedVoice = maleEn[1];
          else if (voiceOpt.id === 'Charon' && maleEn[2]) matchedVoice = maleEn[2];
          else matchedVoice = maleEn[0] || enVoices[Math.min(1, enVoices.length - 1)];
        }
      } else {
        const ruVoices = allVoices.filter(v => v.lang.startsWith('ru') || v.lang.includes('RU'));
        if (ruVoices.length > 1) {
          const femaleRu = ruVoices.filter(v => /female|женск|милена|milena|татьяна|tatyana|ирина|irina|елена|elena|виктория|victoria|катя|katya|google русский/i.test(v.name));
          const maleRu = ruVoices.filter(v => /male|мужск|юрий|yuri|павел|pavel|дмитрий|dmitry|александр|aleksandr|david|борис|максим/i.test(v.name));

          if (isFemale) {
            if (voiceOpt.id === 'Aoede' && femaleRu[0]) matchedVoice = femaleRu[0];
            else if (voiceOpt.id === 'Kore' && femaleRu[1]) matchedVoice = femaleRu[1];
            else if (voiceOpt.id === 'Leda' && femaleRu[2]) matchedVoice = femaleRu[2];
            else matchedVoice = femaleRu[0] || ruVoices[0];
          } else {
            if (voiceOpt.id === 'Zephyr' && maleRu[0]) matchedVoice = maleRu[0];
            else if (voiceOpt.id === 'Fenrir' && maleRu[1]) matchedVoice = maleRu[1];
            else if (voiceOpt.id === 'Charon' && maleRu[2]) matchedVoice = maleRu[2];
            else matchedVoice = maleRu[0] || ruVoices[Math.min(1, ruVoices.length - 1)];
          }
        } else if (ruVoices.length === 1) {
          matchedVoice = ruVoices[0];
        }
      }

      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.pitch = voiceOpt.pitch;
      utterance.rate = voiceOpt.rate;

      isSpeakingRef.current = true;
      setIsSpeaking(true);

      const finishSpeaking = () => {
        clearBrowserTtsTimers();
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        setPreviewingVoiceId(null);
      };

      utterance.onstart = () => {
        isSpeakingRef.current = true;
        setIsSpeaking(true);
      };
      utterance.onend = finishSpeaking;
      utterance.onerror = finishSpeaking;

      // Safety watchdog in case Chromium speechSynthesis stalls without firing onend
      const watchdogMs = Math.max(4500, Math.min(35000, text.length * 95 + 3500));
      ttsWatchdogRef.current = setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
        } catch {}
        finishSpeaking();
      }, watchdogMs);

      // Slight delay after cancel() prevents Chrome from dropping the new utterance silently
      ttsSpeakDelayRef.current = setTimeout(() => {
        ttsSpeakDelayRef.current = null;
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utterance);
        } catch {
          finishSpeaking();
        }
      }, 45);
    } catch (err) {
      console.warn('Browser TTS error:', err);
      clearBrowserTtsTimers();
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      setPreviewingVoiceId(null);
    }
  };

  const handleVoiceSelect = (newVoiceId: string, autoPlay = true) => {
    setSelectedVoice(newVoiceId);
    if (typeof window !== 'undefined') {
      localStorage.setItem('diaba_preferred_voice', newVoiceId);
    }
    // Update live websocket session without dropping microphone
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({
          type: 'change_voice',
          voice: newVoiceId,
          userContext: getUserContextSummary()
        }));
      } catch (err) {
        console.warn('Live voice switch error:', err);
      }
    }
    if (autoPlay) {
      const v = VOICES.find(item => item.id === newVoiceId);
      if (v) {
        previewVoice(v);
      }
    }
  };

  const previewVoice = async (voice: VoiceOption, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPreviewingVoiceId(voice.id);
    await ensureAudioContextRunning();

    // Stop any ongoing speech or playback
    clearBrowserTtsTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (playbackQueueRef.current) {
      playbackQueueRef.current.stopAll();
    }

    try {
      const res = await fetchWithRetry('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: voice.sampleText,
          voice: voice.id
        })
      });
      const data = await res.json();
      if (data.success && data.audioBase64) {
        const played = await playBase64PcmAudio(data.audioBase64, data.sampleRate || 24000, voice.sampleText);
        if (played) {
          setTimeout(() => setPreviewingVoiceId(null), 3500);
          return;
        }
      }
    } catch {
      // Fallback to tuned browser voice
    }
    speakTextWithBrowserTTS(voice.sampleText, voice.id);
  };

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, liveInterimUserText, liveInterimAiText, pendingDiaryEntry]);

  // Auto-start Live Hands-Free ("В прямом эфире") when modal opens + visibility resume
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isOpenRef.current) {
        void ensureAudioContextRunning();
      }
    };

    if (isOpen) {
      setPendingDiaryEntry(null);
      setDiarySaveSuccess(false);
      setActiveSubMode('live_chat');
      document.addEventListener('visibilitychange', handleVisibilityChange);
      if (hasPaidAccess) {
        checkMicPermission();
        void ensureAudioContextRunning();
        void startLiveSession();
      }
    } else {
      setPendingDiaryEntry(null);
      setDiarySaveSuccess(false);
      setActiveSubMode('live_chat');
      endLiveSession();
      stopBrowserSpeechRecognition();
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      endLiveSession();
      stopBrowserSpeechRecognition();
    };
  }, [isOpen, hasPaidAccess]);

  // Browser Speech Recognition for live captions strictly during active user speech
  const startSingleTurnSpeechRecognition = () => {
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) return;
      if (isRecognitionActiveRef.current) return;

      stopBrowserSpeechRecognition();

      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = language === 'en' ? 'en-US' : 'ru-RU';

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }
        if (interim || final) {
          lastSpeechTimeRef.current = Date.now();
          if (
            isLiveSessionActiveRef.current &&
            !isMutedRef.current &&
            !isSpeakingRef.current &&
            !isSubmittingRef.current &&
            !vadRecordingRef.current
          ) {
            vadRecordingRef.current = true;
            vadStartTimeRef.current = Date.now();
            vadSamplesRef.current = [...preRollChunksRef.current];
            setIsUserSpeaking(true);
          }
        }
        if (interim) {
          liveInterimUserTextRef.current = interim;
          setLiveInterimUserText(interim);
        }
        if (final && final.trim().length > 1) {
          const trimmedFinal = final.trim();
          liveInterimUserTextRef.current = trimmedFinal;
          setLiveInterimUserText(trimmedFinal);
        }
      };

      recognition.onerror = () => {
        isRecognitionActiveRef.current = false;
      };

      recognition.onend = () => {
        isRecognitionActiveRef.current = false;
      };

      isRecognitionActiveRef.current = true;
      recognition.start();
      speechRecognitionRef.current = recognition;
    } catch (e) {
      isRecognitionActiveRef.current = false;
    }
  };

  const stopBrowserSpeechRecognition = () => {
    isRecognitionActiveRef.current = false;
    if (speechRecognitionRef.current) {
      try {
        const rec = speechRecognitionRef.current;
        rec.onend = null;
        rec.onerror = null;
        rec.onresult = null;
        rec.stop();
        rec.abort();
      } catch {}
      speechRecognitionRef.current = null;
    }
  };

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

  const ensureAudioContextRunning = async () => {
    try {
      if (inputAudioCtxRef.current && inputAudioCtxRef.current.state === 'suspended') {
        await inputAudioCtxRef.current.resume();
      }
      if (playbackQueueRef.current) {
        await playbackQueueRef.current.unlock();
      }
      await unlockWebAudio();
    } catch {}
  };

  const formatLogTime = (ts: string) => {
    try {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return ts;
      const now = new Date();
      const isToday = d.toDateString() === now.toDateString();
      const timeStr = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      if (isToday) {
        return `Сегодня в ${timeStr}`;
      }
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      if (d.toDateString() === yesterday.toDateString()) {
        return `Вчера в ${timeStr}`;
      }
      const sameYear = d.getFullYear() === now.getFullYear();
      const dateStr = d.toLocaleDateString('ru-RU', sameYear
        ? { day: 'numeric', month: 'short' }
        : { day: 'numeric', month: 'short', year: 'numeric' }
      );
      return `${dateStr} в ${timeStr}`;
    } catch {
      return ts;
    }
  };

  const formatMealContext = (ctx?: string) => {
    switch (ctx) {
      case 'fasting': return 'натощак (утром)';
      case 'before_meal': return 'перед едой';
      case 'after_meal': return 'после еды';
      case 'after_1h': return 'через 1 час после еды';
      case 'after_2h': return 'через 2 часа после еды';
      case 'bedtime': return 'перед сном';
      case 'night': return 'ночью';
      case 'random': return 'случайный замер';
      default: return ctx || 'замер';
    }
  };

  const getUserContextSummary = () => {
    const minTarget = profile.targetRange?.min || 4.0;
    const maxTarget = profile.targetRange?.max || 7.8;

    const toMs = (ts?: string) => {
      if (!ts) return NaN;
      const t = new Date(ts).getTime();
      return Number.isFinite(t) ? t : NaN;
    };

    const getFoodXE = (f: any): number => {
      const raw = f?.breadUnits ?? f?.totalXE;
      if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
      const carbs = Number(f?.carbs ?? f?.totalCarbs ?? f?.carbsGrams ?? 0);
      return Number.isFinite(carbs) && carbs > 0 ? carbs / 12 : 0;
    };

    const getFoodCarbs = (f: any): number => {
      const raw = Number(f?.carbs ?? f?.totalCarbs ?? f?.carbsGrams ?? 0);
      if (Number.isFinite(raw) && raw > 0) return raw;
      const xe = Number(f?.breadUnits ?? f?.totalXE ?? 0);
      return Number.isFinite(xe) && xe > 0 ? xe * 12 : 0;
    };

    const toDateKey = (ms: number) => {
      const d = new Date(ms);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const formatShortDate = (ms: number) => {
      return new Date(ms).toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    };

    // 1. Validated & sorted readings, insulinLogs, and foodLogs across the entire history
    const sortedReadings = [...(glucoseReadings || [])]
      .filter(r => typeof r?.value === 'number' && Number.isFinite(r.value) && !isNaN(toMs(r.timestamp)))
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));
    const sortedInsulin = [...(insulinLogs || [])]
      .filter(i => typeof i?.units === 'number' && Number.isFinite(i.units) && !isNaN(toMs(i.timestamp)))
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));
    const sortedFood = [...(foodLogs || [])]
      .filter(f => !isNaN(toMs(f.timestamp)))
      .sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));

    const latestGluc = sortedReadings[0];
    const latestIns = sortedInsulin[0];
    const latestFd = sortedFood[0];

    // Detailed Latest Glucose
    let latestGlucoseDetails = 'Замеров сахара в дневнике пока нет';
    if (latestGluc) {
      let statusStr = 'в норме (целевой диапазон)';
      if (latestGluc.value < minTarget) statusStr = 'НИЖЕ нормы (риск гипогликемии!)';
      else if (latestGluc.value > maxTarget) statusStr = 'ВЫШЕ нормы (гипергликемия)';
      
      latestGlucoseDetails = `Сахар ${latestGluc.value} ммоль/л, замер сделан ${formatLogTime(latestGluc.timestamp)} (${formatMealContext(latestGluc.mealContext || latestGluc.context)}). Статус: ${statusStr}.${latestGluc.notes || latestGluc.note ? ` Заметка: "${latestGluc.notes || latestGluc.note}".` : ''}`;
    }

    // Detailed Latest Insulin
    let latestInsulinDetails = 'Инъекций инсулина в дневнике пока нет';
    if (latestIns) {
      const insTypeStr = latestIns.type === 'bolus' ? 'болюс (короткий/ультракороткий на еду или коррекцию)' : 'базальный (длинный/продленный фон)';
      const insNameStr = latestIns.insulinName || latestIns.brand || (latestIns.type === 'bolus' ? profile.bolusInsulinName : profile.basalInsulinName) || 'инсулин';
      const siteStr = latestIns.injectionSite ? `, место укола: ${latestIns.injectionSite}` : '';
      const noteStr = latestIns.notes || latestIns.note ? `, комментарий: "${latestIns.notes || latestIns.note}"` : '';
      
      latestInsulinDetails = `Введено ${latestIns.units} ед (${insTypeStr}, препарат: ${insNameStr}${siteStr}), введено ${formatLogTime(latestIns.timestamp)}${noteStr}.`;
    }

    // Detailed Latest Food & Composition
    let latestFoodDetails = 'Приемов пищи в дневнике пока нет';
    if (latestFd) {
      const xeVal = Number(getFoodXE(latestFd).toFixed(1));
      const carbsVal = Math.round(getFoodCarbs(latestFd));
      const calsVal = latestFd.calories || latestFd.totalCalories || 0;
      const protVal = latestFd.proteins || latestFd.proteinGrams || 0;
      const fatVal = latestFd.fats || latestFd.fatGrams || 0;

      let itemsStr = '';
      if (latestFd.items && latestFd.items.length > 0) {
        itemsStr = latestFd.items.map((it, idx) => {
          const itXe = it.xe || it.breadUnits || (it.carbs ? (it.carbs / 12).toFixed(1) : (it.carbsGrams ? (it.carbsGrams / 12).toFixed(1) : 0));
          const itCarbs = it.carbs || it.carbsGrams || 0;
          const wtStr = it.weightGrams ? `${it.weightGrams}г` : '';
          return `${idx + 1}. ${it.name} ${wtStr} (${itXe} ХЕ, ${itCarbs}г углеводов${it.calories ? `, ${it.calories} ккал` : ''})`;
        }).join('; ');
      } else if (latestFd.dishComposition) {
        itemsStr = latestFd.dishComposition;
      } else if (latestFd.notes) {
        itemsStr = latestFd.notes;
      } else {
        itemsStr = 'блюдо без детализации по отдельным ингредиентам';
      }

      latestFoodDetails = `Прием пищи "${latestFd.name || latestFd.foodName || 'Еда'}", записан ${formatLogTime(latestFd.timestamp)}. Суммарно: ${xeVal} ХЕ (${carbsVal}г углеводов, ${calsVal} ккал, белки: ${protVal}г, жиры: ${fatVal}г). Состав порции: ${itemsStr}.`;
    }

    // Check Active Portion from Portion Storage (Calculator)
    let activeCalculatorPortion = 'в калькуляторе нет активной порции';
    try {
      const savedPortion = loadSavedPortion() || getLastUserPortion();
      if (savedPortion && savedPortion.items && savedPortion.items.length > 0) {
        const totalPortionCarbs = savedPortion.items.reduce((acc, it) => acc + (it.carbs || it.carbsGrams || 0), 0);
        const totalPortionXE = savedPortion.items.reduce((acc, it) => acc + (it.xe || it.breadUnits || ((it.carbs || 0) / 12)), 0);
        const totalPortionCals = savedPortion.items.reduce((acc, it) => acc + (it.calories || 0), 0);
        const savedItemsStr = savedPortion.items.map((it, i) => {
          const itXe = it.xe || it.breadUnits || (it.carbs ? (it.carbs / 12).toFixed(1) : 0);
          return `${i + 1}. ${it.name} ${it.weightGrams ? `${it.weightGrams}г` : ''} (${itXe} ХЕ, ${it.carbs || 0}г угл)`;
        }).join('; ');
        activeCalculatorPortion = `Порция "${savedPortion.foodQuery || 'Текущая порция'}": ${totalPortionXE.toFixed(1)} ХЕ, ${totalPortionCarbs.toFixed(0)}г углеводов, ${totalPortionCals} ккал. Продукты: ${savedItemsStr}`;
      }
    } catch {}

    // 2. Full-period deterministic statistics across: Today (since 00:00), 24h (1 day), Week (7d), 1 month (30d), 2 months (60d), 3 months (90d), All time
    const now = new Date();
    const nowMs = now.getTime();
    const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const DAY_MS = 24 * 60 * 60 * 1000;

    const allTimestamps = [
      ...sortedReadings.map(r => toMs(r.timestamp)),
      ...sortedInsulin.map(i => toMs(i.timestamp)),
      ...sortedFood.map(f => toMs(f.timestamp)),
    ].filter(Number.isFinite);

    const earliestMs = allTimestamps.length > 0 ? Math.min(...allTimestamps) : nowMs;
    const latestAnyMs = allTimestamps.length > 0 ? Math.max(...allTimestamps) : nowMs;
    const totalAllTimeDays = allTimestamps.length > 0
      ? Math.max(1, Math.ceil((Math.max(nowMs, latestAnyMs) - earliestMs) / DAY_MS))
      : 0;

    const computeBucketStats = (label: string, startMs: number, endMs: number) => {
      const gList = sortedReadings.filter(r => {
        const ms = toMs(r.timestamp);
        return ms >= startMs && ms <= endMs;
      });
      const fList = sortedFood.filter(f => {
        const ms = toMs(f.timestamp);
        return ms >= startMs && ms <= endMs;
      });
      const iList = sortedInsulin.filter(i => {
        const ms = toMs(i.timestamp);
        return ms >= startMs && ms <= endMs;
      });

      const activeDaySet = new Set<string>([
        ...gList.map(r => toDateKey(toMs(r.timestamp))),
        ...fList.map(f => toDateKey(toMs(f.timestamp))),
        ...iList.map(i => toDateKey(toMs(i.timestamp))),
      ]);
      const activeDays = activeDaySet.size;

      const gCount = gList.length;
      const gValues = gList.map(r => r.value);
      const avgGlucose = gCount > 0 ? Number((gValues.reduce((s, v) => s + v, 0) / gCount).toFixed(1)) : null;
      const minGlucose = gCount > 0 ? Number(Math.min(...gValues).toFixed(1)) : null;
      const maxGlucose = gCount > 0 ? Number(Math.max(...gValues).toFixed(1)) : null;
      const inTarget = gValues.filter(v => v >= minTarget && v <= maxTarget).length;
      const belowTarget = gValues.filter(v => v < minTarget).length;
      const aboveTarget = gValues.filter(v => v > maxTarget).length;
      const tirPct = gCount > 0 ? Math.round((inTarget / gCount) * 100) : null;
      const hypoPct = gCount > 0 ? Math.round((belowTarget / gCount) * 100) : null;
      const hyperPct = gCount > 0 ? Math.round((aboveTarget / gCount) * 100) : null;
      const estHbA1c = avgGlucose !== null
        ? Math.max(4.0, Number(((avgGlucose * 18 + 46.7) / 28.7).toFixed(1)))
        : null;

      const totalXE = Number(fList.reduce((s, f) => s + getFoodXE(f), 0).toFixed(1));
      const totalCarbs = Math.round(fList.reduce((s, f) => s + getFoodCarbs(f), 0));
      const foodDaySet = new Set(fList.map(f => toDateKey(toMs(f.timestamp))));
      const avgXEPerDay = foodDaySet.size > 0 ? Number((totalXE / foodDaySet.size).toFixed(1)) : 0;

      const bolusUnits = Number(iList.filter(i => i.type === 'bolus').reduce((s, i) => s + i.units, 0).toFixed(1));
      const basalUnits = Number(iList.filter(i => i.type === 'basal').reduce((s, i) => s + i.units, 0).toFixed(1));
      const totalInsulin = Number((bolusUnits + basalUnits).toFixed(1));
      const insDaySet = new Set(iList.map(i => toDateKey(toMs(i.timestamp))));
      const avgInsulinPerDay = insDaySet.size > 0 ? Number((totalInsulin / insDaySet.size).toFixed(1)) : 0;

      const glucosePart = gCount > 0
        ? `СК средний: ${avgGlucose} ммоль/л (мин ${minGlucose} – макс ${maxGlucose}, замеров: ${gCount}, в норме TIR: ${tirPct}%, гипо: ${hypoPct}%, гипер: ${hyperPct}%, расч. HbA1c: ${estHbA1c}%)`
        : `СК: замеров нет (0)`;

      const foodPart = fList.length > 0
        ? `Еда: ${fList.length} приёмов, всего ${totalXE} ХЕ (${totalCarbs} г угл.), в ср. ${avgXEPerDay} ХЕ/акт.день`
        : `Еда: 0 записей`;

      const insPart = iList.length > 0
        ? `Инсулин: всего ${totalInsulin} ед (болюс ${bolusUnits} ед, базал ${basalUnits} ед, уколов: ${iList.length}, в ср. ${avgInsulinPerDay} ед/акт.день)`
        : `Инсулин: 0 записей`;

      return `- ${label}${activeDays > 0 ? ` [активных дней: ${activeDays}]` : ''}: ${glucosePart}; ${foodPart}; ${insPart}.`;
    };

    const periodStatistics = allTimestamps.length > 0
      ? [
          computeBucketStats(`Сегодня (с 00:00, ${formatShortDate(startOfTodayMs)})`, startOfTodayMs, nowMs),
          computeBucketStats('День (последние 24 часа)', nowMs - 1 * DAY_MS, nowMs),
          computeBucketStats('Неделя (последние 7 дней)', nowMs - 7 * DAY_MS, nowMs),
          computeBucketStats('1 месяц (последние 30 дней)', nowMs - 30 * DAY_MS, nowMs),
          computeBucketStats('2 месяца (последние 60 дней)', nowMs - 60 * DAY_MS, nowMs),
          computeBucketStats('3 месяца (последние 90 дней)', nowMs - 90 * DAY_MS, nowMs),
          computeBucketStats(`Весь период (${formatShortDate(earliestMs)} – ${formatShortDate(latestAnyMs)}, ${totalAllTimeDays} дн.)`, 0, Math.max(nowMs, latestAnyMs) + DAY_MS),
        ].join('\n')
      : 'Дневник полностью пуст — записей за весь период ещё нет.';

    // 3. All-time overview & extremes
    let allTimeExtremesAndOverview = 'Записей в дневнике за всё время пока нет.';
    if (allTimestamps.length > 0) {
      const totalActiveDays = new Set([
        ...sortedReadings.map(r => toDateKey(toMs(r.timestamp))),
        ...sortedFood.map(f => toDateKey(toMs(f.timestamp))),
        ...sortedInsulin.map(i => toDateKey(toMs(i.timestamp))),
      ]).size;

      let extremesStr = 'замеров СК нет';
      if (sortedReadings.length > 0) {
        let lowest = sortedReadings[0];
        let highest = sortedReadings[0];
        let totalSum = 0;
        for (const r of sortedReadings) {
          totalSum += r.value;
          if (r.value < lowest.value) lowest = r;
          if (r.value > highest.value) highest = r;
        }
        const allAvg = Number((totalSum / sortedReadings.length).toFixed(1));
        extremesStr = `средний СК за всё время: ${allAvg} ммоль/л; минимум: ${lowest.value} ммоль/л (${formatLogTime(lowest.timestamp)}, ${formatMealContext(lowest.mealContext || lowest.context)}); максимум: ${highest.value} ммоль/л (${formatLogTime(highest.timestamp)}, ${formatMealContext(highest.mealContext || highest.context)})`;
      }

      allTimeExtremesAndOverview = `Первая запись: ${formatShortDate(earliestMs)}, последняя запись: ${formatShortDate(latestAnyMs)} (охват ${totalAllTimeDays} календарн. дн., активных дней с записями: ${totalActiveDays}). Всего записей: замеров СК — ${sortedReadings.length}, приёмов пищи — ${sortedFood.length}, инъекций инсулина — ${sortedInsulin.length}. Показатели СК за весь период: ${extremesStr}.`;
    }

    // 4. Month-by-month breakdown covering 100% of all historical months
    const monthBuckets = new Map<string, {
      label: string;
      g: number[];
      xe: number;
      foodCount: number;
      foodDays: Set<string>;
      bolus: number;
      basal: number;
      insCount: number;
    }>();

    const getMonthEntry = (ms: number) => {
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!monthBuckets.has(key)) {
        const label = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
        monthBuckets.set(key, {
          label,
          g: [],
          xe: 0,
          foodCount: 0,
          foodDays: new Set<string>(),
          bolus: 0,
          basal: 0,
          insCount: 0,
        });
      }
      return monthBuckets.get(key)!;
    };

    sortedReadings.forEach(r => getMonthEntry(toMs(r.timestamp)).g.push(r.value));
    sortedFood.forEach(f => {
      const ms = toMs(f.timestamp);
      const entry = getMonthEntry(ms);
      entry.xe += getFoodXE(f);
      entry.foodCount += 1;
      entry.foodDays.add(toDateKey(ms));
    });
    sortedInsulin.forEach(i => {
      const entry = getMonthEntry(toMs(i.timestamp));
      if (i.type === 'bolus') entry.bolus += i.units;
      else entry.basal += i.units;
      entry.insCount += 1;
    });

    const monthlyDiarySummary = Array.from(monthBuckets.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([, m]) => {
        const gPart = m.g.length > 0
          ? `СК ср. ${(m.g.reduce((s, v) => s + v, 0) / m.g.length).toFixed(1)} (мин ${Math.min(...m.g).toFixed(1)}–макс ${Math.max(...m.g).toFixed(1)}, ${m.g.length} зам., TIR ${Math.round((m.g.filter(v => v >= minTarget && v <= maxTarget).length / m.g.length) * 100)}%)`
          : 'СК нет';
        const fPart = m.foodCount > 0
          ? `Еда ${m.xe.toFixed(1)} ХЕ (${m.foodCount} приёмов, ср. ${(m.xe / Math.max(1, m.foodDays.size)).toFixed(1)} ХЕ/дн)`
          : 'Еда 0';
        const iPart = m.insCount > 0
          ? `Инсулин ${(m.bolus + m.basal).toFixed(1)} ед (бол ${m.bolus.toFixed(1)}, баз ${m.basal.toFixed(1)})`
          : 'Инсулин 0';
        return `- ${m.label}: ${gPart}; ${fPart}; ${iPart}`;
      })
      .join('\n') || 'помесячных данных пока нет';

    // 5. Day-by-day digest (latest 90 active days) + weekly fallback digest for even older days
    const dayBuckets = new Map<string, {
      displayDate: string;
      g: number[];
      xe: number;
      foods: string[];
      bolus: number;
      basal: number;
    }>();

    const getDayEntry = (ms: number) => {
      const key = toDateKey(ms);
      if (!dayBuckets.has(key)) {
        dayBuckets.set(key, {
          displayDate: formatShortDate(ms),
          g: [],
          xe: 0,
          foods: [],
          bolus: 0,
          basal: 0,
        });
      }
      return dayBuckets.get(key)!;
    };

    sortedReadings.forEach(r => getDayEntry(toMs(r.timestamp)).g.push(r.value));
    sortedFood.forEach(f => {
      const entry = getDayEntry(toMs(f.timestamp));
      entry.xe += getFoodXE(f);
      const label = (f.name || f.foodName || '').trim();
      if (label && entry.foods.length < 4) {
        entry.foods.push(label.slice(0, 28));
      }
    });
    sortedInsulin.forEach(i => {
      const entry = getDayEntry(toMs(i.timestamp));
      if (i.type === 'bolus') entry.bolus += i.units;
      else entry.basal += i.units;
    });

    const sortedDayEntries = Array.from(dayBuckets.entries()).sort((a, b) => b[0].localeCompare(a[0]));
    const dailyDiaryDigest = sortedDayEntries
      .slice(0, 21)
      .map(([, d]) => {
        const gText = d.g.length > 0
          ? `СК ${(d.g.reduce((s, v) => s + v, 0) / d.g.length).toFixed(1)}(${d.g.length})`
          : 'СК-';
        const fText = d.xe > 0 ? `${d.xe.toFixed(1)}ХЕ` : '0ХЕ';
        const iText = d.bolus + d.basal > 0
          ? `${(d.bolus + d.basal).toFixed(1)}ед`
          : '0ед';
        return `${d.displayDate}: ${gText}; ${fText}; ${iText}`;
      })
      .join('\n') || 'дневная сводка отсутствует';

    let weeklyOlderDigest = '';
    if (sortedDayEntries.length > 21) {
      const olderDays = sortedDayEntries.slice(21);
      const weekMap = new Map<string, { start: string; end: string; g: number[]; xe: number; ins: number }>();
      for (const [key, d] of olderDays) {
        const dt = new Date(`${key}T12:00:00`);
        const dow = (dt.getDay() + 6) % 7; // Mon=0..Sun=6
        const monMs = dt.getTime() - dow * DAY_MS;
        const wkKey = toDateKey(monMs);
        if (!weekMap.has(wkKey)) {
          weekMap.set(wkKey, { start: formatShortDate(monMs), end: formatShortDate(monMs + 6 * DAY_MS), g: [], xe: 0, ins: 0 });
        }
        const wk = weekMap.get(wkKey)!;
        wk.g.push(...d.g);
        wk.xe += d.xe;
        wk.ins += d.bolus + d.basal;
      }
      weeklyOlderDigest = Array.from(weekMap.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .slice(0, 12)
        .map(([, w]) => {
          const gStr = w.g.length > 0
            ? `СК ${(w.g.reduce((s, v) => s + v, 0) / w.g.length).toFixed(1)}(${w.g.length})`
            : 'СК-';
          return `${w.start}–${w.end}: ${gStr}; ${w.xe.toFixed(1)}ХЕ; ${w.ins.toFixed(1)}ед`;
        })
        .join('\n');
    }

    // Combined recent diary feed (15 latest events for fast prompt prefill)
    const combinedLogStream = [
      ...sortedReadings.map(g => ({
        kind: 'glucose' as const,
        timestamp: g.timestamp,
        text: `[${formatLogTime(g.timestamp)}] ЗАМЕР САХАРА: ${g.value} ммоль/л (${formatMealContext(g.mealContext || g.context)})${g.notes || g.note ? ` (заметка: ${g.notes || g.note})` : ''}`
      })),
      ...sortedInsulin.map(i => ({
        kind: 'insulin' as const,
        timestamp: i.timestamp,
        text: `[${formatLogTime(i.timestamp)}] ИНЪЕКЦИЯ ИНСУЛИНА: ${i.units} ед (${i.type === 'bolus' ? 'болюс' : 'базал'}, препарат: ${i.insulinName || i.brand || profile.bolusInsulinName || 'инсулин'}${i.injectionSite ? `, место: ${i.injectionSite}` : ''})${i.notes || i.note ? ` (заметка: ${i.notes || i.note})` : ''}`
      })),
      ...sortedFood.map(f => {
        const xeVal = Number(getFoodXE(f).toFixed(1));
        let itemsSummary = '';
        if (f.items && f.items.length > 0) {
          itemsSummary = f.items.map(it => `${it.name}${it.weightGrams ? ` ${it.weightGrams}г` : ''} (${it.xe || it.breadUnits || 0} ХЕ)`).join(', ');
        } else if (f.dishComposition) {
          itemsSummary = f.dishComposition;
        }
        return {
          kind: 'food' as const,
          timestamp: f.timestamp,
          text: `[${formatLogTime(f.timestamp)}] ПРИЕМ ПИЩИ: ${f.name || f.foodName || 'Еда'} — ${xeVal} ХЕ (${Math.round(getFoodCarbs(f))}г угл, ${f.calories || f.totalCalories || 0} ккал)${itemsSummary ? `. Состав: ${itemsSummary}` : ''}`
        };
      })
    ].sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));

    const absoluteLatestRecord = combinedLogStream[0] ? combinedLogStream[0].text : 'в дневнике нет записей';
    const recentJournalStreamText = combinedLogStream.slice(0, 15).map(item => item.text).join('\n') || 'в дневнике нет недавних записей';

    const activeIobUnits = calculateCurrentIOB();

    return {
      name: profile.name || 'Пользователь',
      diabetesType: profile.diabetesType || '1 тип',
      carbohydrateRatio: userUk,
      insulinSensitivity: userIsf,
      targetGlucose: userTargetGlucose,
      targetMin: minTarget,
      targetMax: maxTarget,
      bolusInsulinName: profile.bolusInsulinName || 'НовоРапид / ультракороткий',
      basalInsulinName: profile.basalInsulinName || 'Туджео / Лантус / базальный',
      activeInsulinIOB: activeIobUnits,
      
      // Full-period analytics and multi-window statistics (day, week, 1m, 2m, 3m, all-time)
      allTimeExtremesAndOverview,
      periodStatistics,
      monthlyDiarySummary,
      dailyDiaryDigest,
      weeklyOlderDigest,

      // Detailed latest metrics for instant voice questions
      latestGlucose: latestGlucoseDetails,
      latestInsulin: latestInsulinDetails,
      latestFood: latestFoodDetails,
      latestFoodComposition: latestFoodDetails,
      lastDiaryEvent: absoluteLatestRecord,
      recentJournalStream: recentJournalStreamText,
      activeCalculatorPortion: activeCalculatorPortion,

      // Short summaries for quick reference
      recentGlucose: sortedReadings.slice(0, 5).map(g => `${g.value} ммоль/л (${formatLogTime(g.timestamp)}, ${formatMealContext(g.mealContext)})`).join('; ') || 'нет недавних замеров',
      recentFood: sortedFood.slice(0, 3).map(f => `${f.name || 'Еда'} (${formatLogTime(f.timestamp)}, ${Number(getFoodXE(f).toFixed(1))} ХЕ)`).join('; ') || 'нет записей',
      recentInsulin: sortedInsulin.slice(0, 3).map(i => `${i.units} ед (${formatLogTime(i.timestamp)}, ${i.type === 'bolus' ? 'болюс' : 'базал'} ${i.insulinName || ''})`).join('; ') || 'нет записей',
      
      formulaRule: '1 ХЕ = 12 г углеводов (ХЕ = углеводы / 12). Болюс на еду = ХЕ × УК. ДПС = (Сахар - Цель) / ФЧИ. Итоговый болюс = Болюс + ДПС - IOB.',
    };
  };

  const cleanupPushToTalkStream = () => {
    if (pttProcessorRef.current) {
      try {
        pttProcessorRef.current.onaudioprocess = null;
        pttProcessorRef.current.disconnect();
      } catch {}
      pttProcessorRef.current = null;
    }
    if (pttAudioCtxRef.current && pttAudioCtxRef.current.state !== 'closed') {
      pttAudioCtxRef.current.close().catch(() => {});
      pttAudioCtxRef.current = null;
    }
    if (pttStreamRef.current) {
      try {
        pttStreamRef.current.getTracks().forEach(t => {
          t.enabled = false;
          t.stop();
        });
      } catch {}
      pttStreamRef.current = null;
    }
  };

  const prepareWavFromChunks = (chunks: Float32Array[], sourceSampleRate: number): Blob => {
    const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    // Resample from actual device sampleRate (e.g. 44100 or 48000 Hz) to 16000 Hz before WAV encoding
    const resampled = resampleFloat32(merged, sourceSampleRate, 16000);

    // Gentle auto-gain normalization for quiet microphones so Whisper/Gemini STT hears soft speech clearly
    let peak = 0;
    for (let i = 0; i < resampled.length; i++) {
      const a = Math.abs(resampled[i]);
      if (a > peak) peak = a;
    }
    if (peak > 0.004 && peak < 0.22) {
      const gain = Math.min(8, 0.45 / peak);
      for (let i = 0; i < resampled.length; i++) {
        resampled[i] = Math.max(-1, Math.min(1, resampled[i] * gain));
      }
    }

    return encodeWavFromFloat32(resampled, 16000);
  };

  const startLiveSession = async () => {
    endLiveSession();
    const currentSessionNum = ++liveSessionCounterRef.current;
    isLiveSessionActiveRef.current = true;
    setIsConnecting(true);
    setConnectionError(null);

    try {
      // 1. Audio context for playback with accurate play-state listener + immediate unlock attempt
      const pq = new AudioPlaybackQueue(24000, (playing) => {
        isSpeakingRef.current = playing;
        setIsSpeaking(playing);
      });
      playbackQueueRef.current = pq;
      void pq.unlock();

      // 2. Microphone Stream for Continuous Hands-Free Live Mode
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Доступ к микрофону не поддерживается в этом браузере.');
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        setMicBlocked(false);
      } catch (micErr: any) {
        if (micErr.name === 'NotAllowedError' || micErr.name === 'PermissionDeniedError') {
          setMicBlocked(true);
        }
        throw new Error('Микрофон заблокирован. Разрешите доступ к микрофону в настройках браузера (значок 🔒 в строке URL).');
      }

      // Check if session was stopped while waiting for permission/stream
      if (!isLiveSessionActiveRef.current || liveSessionCounterRef.current !== currentSessionNum) {
        if (stream) {
          try {
            stream.getTracks().forEach(t => {
              t.enabled = false;
              t.stop();
            });
          } catch {}
        }
        return;
      }

      streamRef.current = stream;

      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (isLiveSessionActiveRef.current && liveSessionCounterRef.current === currentSessionNum) {
            setIsConnected(false);
            setConnectionError('Микрофон был отключён системой. Нажмите «Повторить», чтобы возобновить прямой эфир.');
          }
        };
      }

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      let inputAudioCtx: AudioContext;
      try {
        inputAudioCtx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        inputAudioCtx = new AudioCtx();
      }
      inputAudioCtxRef.current = inputAudioCtx;
      const actualSampleRate = inputAudioCtx.sampleRate || 16000;
      inputSampleRateRef.current = actualSampleRate;

      if (inputAudioCtx.state === 'suspended') {
        await inputAudioCtx.resume().catch(() => {});
      }

      inputAudioCtx.onstatechange = () => {
        if (!isLiveSessionActiveRef.current || liveSessionCounterRef.current !== currentSessionNum) return;
        if (inputAudioCtx.state === 'suspended') {
          inputAudioCtx.resume().catch(() => {});
        }
      };

      const source = inputAudioCtx.createMediaStreamSource(stream);
      const processor = inputAudioCtx.createScriptProcessor(2048, 1, 1);
      const silentGain = inputAudioCtx.createGain();
      silentGain.gain.value = 0;
      scriptProcessorRef.current = processor;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputAudioCtx.destination);

      // Immediately mark Hands-Free Live On-Air mode as active once mic stream is running
      setIsConnected(true);
      setIsConnecting(false);

      // Reset adaptive VAD buffers & calibration
      vadRecordingRef.current = false;
      speechFramesCountRef.current = 0;
      bargeInFramesCountRef.current = 0;
      noiseFloorRef.current = 0.004;
      utterancePeakRmsRef.current = 0;
      zeroSignalFramesRef.current = 0;
      zeroSignalWarnedRef.current = false;
      preRollChunksRef.current = [];
      vadSamplesRef.current = [];

      // Keep ~650ms of pre-roll chunks scaled to the actual hardware sample rate
      const maxPreRollChunks = Math.max(4, Math.min(18, Math.round((0.65 * actualSampleRate) / 2048)));

      // 3. Continuous Hands-Free Adaptive RMS Voice Activity Detection (VAD) Loop
      processor.onaudioprocess = (e) => {
        if (!isLiveSessionActiveRef.current || liveSessionCounterRef.current !== currentSessionNum) return;
        // Skip VAD if user is manually holding Push-to-Talk button or mic is muted
        if (isRecordingPushToTalkRef.current || isMutedRef.current) {
          if (vadRecordingRef.current) {
            vadRecordingRef.current = false;
            vadSamplesRef.current = [];
            speechFramesCountRef.current = 0;
            setIsUserSpeaking(false);
            setLiveInterimUserText('');
          }
          if (isMutedRef.current) {
            setMicVolume(0);
            setIsUserSpeaking(false);
          }
          return;
        }

        const inputData = e.inputBuffer.getChannelData(0);
        let sumSq = 0;
        let maxAbs = 0;
        for (let i = 0; i < inputData.length; i++) {
          const sample = inputData[i];
          const abs = sample < 0 ? -sample : sample;
          sumSq += sample * sample;
          if (abs > maxAbs) maxAbs = abs;
        }
        const rms = Math.sqrt(sumSq / inputData.length);

        // Detect stalled / completely zeroed mic input (hardware muted or revoked without track event)
        if (maxAbs < 1e-6) {
          zeroSignalFramesRef.current += 1;
          if (zeroSignalFramesRef.current >= 90 && !zeroSignalWarnedRef.current) {
            zeroSignalWarnedRef.current = true;
            setConnectionError('Микрофон не передаёт звук (нулевой сигнал). Проверьте микрофон и нажмите «Повторить».');
          }
        } else {
          zeroSignalFramesRef.current = 0;
          if (zeroSignalWarnedRef.current) {
            zeroSignalWarnedRef.current = false;
            setConnectionError(null);
          }
        }

        const vol = Math.min(100, Math.round(rms * 500));
        setMicVolume(vol);

        const chunkCopy = new Float32Array(inputData);

        // If AI is currently speaking, suppress normal mic input to avoid self-echo,
        // but allow clear loud barge-in interruption if the user speaks over the assistant
        if (isSpeakingRef.current) {
          if (vadRecordingRef.current) {
            vadRecordingRef.current = false;
            vadSamplesRef.current = [];
            speechFramesCountRef.current = 0;
            setIsUserSpeaking(false);
            setLiveInterimUserText('');
          }
          const bargeInThresh = Math.max(0.06, noiseFloorRef.current * 6);
          if (rms > bargeInThresh) {
            bargeInFramesCountRef.current += 1;
            if (bargeInFramesCountRef.current >= 4) {
              bargeInFramesCountRef.current = 0;
              if (ttsAbortControllerRef.current) {
                try {
                  ttsAbortControllerRef.current.abort();
                } catch {}
                ttsAbortControllerRef.current = null;
              }
              clearBrowserTtsTimers();
              if (playbackQueueRef.current) {
                playbackQueueRef.current.stopAll();
              }
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                try {
                  window.speechSynthesis.cancel();
                } catch {}
              }
              isSpeakingRef.current = false;
              setIsSpeaking(false);
            }
          } else {
            bargeInFramesCountRef.current = 0;
          }
          return;
        }

        // Wait while previous turn is being processed by Gemini
        if (isSubmittingRef.current) {
          if (vadRecordingRef.current) {
            vadRecordingRef.current = false;
            vadSamplesRef.current = [];
            speechFramesCountRef.current = 0;
            setIsUserSpeaking(false);
            setLiveInterimUserText('');
          }
          return;
        }

        // Update adaptive background noise floor gently when idle and quiet
        if (!vadRecordingRef.current && rms < 0.035 && maxAbs > 1e-6) {
          noiseFloorRef.current = noiseFloorRef.current * 0.96 + rms * 0.04;
        }

        const speechThreshold = Math.max(0.0065, Math.min(0.038, noiseFloorRef.current * 2.5));
        const strongSpeechThreshold = speechThreshold * 1.8;

        const now = Date.now();
        const isSpeechFrame = rms > speechThreshold;

        if (isSpeechFrame) {
          speechFramesCountRef.current += 1;
          lastSpeechTimeRef.current = now;
          if (rms > utterancePeakRmsRef.current) {
            utterancePeakRmsRef.current = rms;
          }

          // Start utterance capture immediately on strong voice or after 2 consecutive speech frames
          if (!vadRecordingRef.current && (speechFramesCountRef.current >= 2 || rms > strongSpeechThreshold)) {
            vadRecordingRef.current = true;
            vadStartTimeRef.current = now;
            utterancePeakRmsRef.current = rms;
            vadSamplesRef.current = [...preRollChunksRef.current, chunkCopy];
            setIsUserSpeaking(true);
            setLiveInterimUserText('🎙️ Слушаю вас...');
          } else if (vadRecordingRef.current) {
            vadSamplesRef.current.push(chunkCopy);
            const totalUtteranceDuration = now - vadStartTimeRef.current;
            if (totalUtteranceDuration >= 18000) {
              vadRecordingRef.current = false;
              speechFramesCountRef.current = 0;
              setIsUserSpeaking(false);
              setLiveInterimUserText('');

              const capturedChunks = vadSamplesRef.current;
              const peakRms = utterancePeakRmsRef.current;
              vadSamplesRef.current = [];
              preRollChunksRef.current = [];
              utterancePeakRmsRef.current = 0;

              const wavBlob = prepareWavFromChunks(capturedChunks, inputSampleRateRef.current);
              void sendInteractiveMessageRef.current('', wavBlob, {
                durationMs: totalUtteranceDuration,
                fromVad: true,
                peakRms,
              });
            }
          }
        } else {
          speechFramesCountRef.current = 0;

          if (!vadRecordingRef.current) {
            preRollChunksRef.current.push(chunkCopy);
            if (preRollChunksRef.current.length > maxPreRollChunks) {
              preRollChunksRef.current.shift();
            }
            setIsUserSpeaking(false);
          } else {
            // Currently recording an utterance in Hands-Free mode; append trailing silence
            vadSamplesRef.current.push(chunkCopy);
            const silenceDuration = now - lastSpeechTimeRef.current;
            const totalUtteranceDuration = now - vadStartTimeRef.current;

            // End of speech detected (~560ms of silence after speaking for snappy live turn-taking, or max 18s utterance)
            if (silenceDuration >= 560 || totalUtteranceDuration >= 18000) {
              vadRecordingRef.current = false;
              setIsUserSpeaking(false);
              setLiveInterimUserText('');

              const capturedChunks = vadSamplesRef.current;
              const peakRms = utterancePeakRmsRef.current;
              vadSamplesRef.current = [];
              preRollChunksRef.current = [];
              utterancePeakRmsRef.current = 0;

              const totalSamples = capturedChunks.reduce((acc, c) => acc + c.length, 0);
              const minSamples = Math.round(0.35 * inputSampleRateRef.current);
              if (totalUtteranceDuration >= 350 && totalSamples >= minSamples && peakRms > speechThreshold) {
                const wavBlob = prepareWavFromChunks(capturedChunks, inputSampleRateRef.current);
                void sendInteractiveMessageRef.current('', wavBlob, {
                  durationMs: totalUtteranceDuration,
                  fromVad: true,
                  peakRms,
                });
              }
            }
          }
        }
      };

    } catch (err: any) {
      if (liveSessionCounterRef.current !== currentSessionNum) return;
      console.warn('Failed to start Live session:', err);
      setIsConnecting(false);
      setIsConnected(false);
      setConnectionError(err.message || 'Микрофон или голосовая сессия недоступны. Вы можете писать текстом в поле ниже.');
    }
  };

  const endLiveSession = () => {
    isLiveSessionActiveRef.current = false;
    liveSessionCounterRef.current += 1;

    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {}
      abortControllerRef.current = null;
    }

    if (ttsAbortControllerRef.current) {
      try {
        ttsAbortControllerRef.current.abort();
      } catch {}
      ttsAbortControllerRef.current = null;
    }

    clearBrowserTtsTimers();

    vadRecordingRef.current = false;
    speechFramesCountRef.current = 0;
    bargeInFramesCountRef.current = 0;
    utterancePeakRmsRef.current = 0;
    zeroSignalFramesRef.current = 0;
    zeroSignalWarnedRef.current = false;
    preRollChunksRef.current = [];
    vadSamplesRef.current = [];

    setIsConnected(false);
    setIsConnecting(false);
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setIsUserSpeaking(false);
    setIsRecordingPushToTalk(false);
    isRecordingPushToTalkRef.current = false;
    setPreviewingVoiceId(null);
    setMicVolume(0);
    liveInterimAiTextRef.current = '';
    liveInterimUserTextRef.current = '';
    setLiveInterimAiText('');
    setLiveInterimUserText('');

    cleanupPushToTalkStream();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'session_close' }));
        }
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }

    if (playbackQueueRef.current) {
      playbackQueueRef.current.close();
      playbackQueueRef.current = null;
    }

    if (scriptProcessorRef.current) {
      try {
        scriptProcessorRef.current.onaudioprocess = null;
        scriptProcessorRef.current.disconnect();
      } catch {}
      scriptProcessorRef.current = null;
    }

    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      inputAudioCtxRef.current.onstatechange = null;
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach(t => {
          t.onended = null;
          t.enabled = false;
          t.stop();
        });
      } catch {}
      streamRef.current = null;
    }
  };

  const streamGeminiTtsAudio = async (
    replyText: string,
    voiceId: string,
    aiMsgId: string,
    sessionNumAtStart: number
  ) => {
    if (!replyText || (!isOpenRef.current && !isLiveSessionActiveRef.current)) return;

    if (ttsAbortControllerRef.current) {
      try {
        ttsAbortControllerRef.current.abort();
      } catch {}
      ttsAbortControllerRef.current = null;
    }

    const controller = new AbortController();
    ttsAbortControllerRef.current = controller;

    let firstChunkReceived = false;
    const firstChunkTimeout = setTimeout(() => {
      if (!firstChunkReceived) {
        try {
          controller.abort();
        } catch {}
      }
    }, 3800);

    try {
      await ensureAudioContextRunning();
      if (!playbackQueueRef.current) {
        playbackQueueRef.current = new AudioPlaybackQueue(24000, (playing) => {
          isSpeakingRef.current = playing;
          setIsSpeaking(playing);
        });
      } else {
        playbackQueueRef.current.setOnStateChange((playing) => {
          isSpeakingRef.current = playing;
          setIsSpeaking(playing);
        });
      }

      const webAudioUnlocked = await playbackQueueRef.current.unlock();
      if (!webAudioUnlocked) {
        // Fallback to unary /api/gemini/tts + HTMLAudio/browser if WebAudio remains suspended
        const ttsRes = await fetch('/api/gemini/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ text: replyText, voice: voiceId }),
        });
        clearTimeout(firstChunkTimeout);
        const ttsJson = await ttsRes.json();
        if (controller.signal.aborted) return;
        if (ttsJson?.audioBase64) {
          setTranscript(prev =>
            prev.map(item => item.id === aiMsgId ? { ...item, audioBase64: ttsJson.audioBase64 } : item)
          );
          const played = await playBase64PcmAudio(ttsJson.audioBase64, ttsJson.sampleRate || 24000, replyText);
          if (played) return;
        }
        speakTextWithBrowserTTS(replyText, voiceId);
        return;
      }

      const response = await fetch('/api/gemini/tts-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ text: replyText, voice: voiceId }),
      });

      if (!response.ok || !response.body) {
        clearTimeout(firstChunkTimeout);
        speakTextWithBrowserTTS(replyText, voiceId);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      const collectedPcmParts: Int16Array[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!isOpenRef.current || (isLiveSessionActiveRef.current && sessionNumAtStart !== liveSessionCounterRef.current)) {
          try {
            reader.cancel();
          } catch {}
          return;
        }

        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split('\n\n');
        sseBuffer = events.pop() || '';

        for (const ev of events) {
          const line = ev.split('\n').find(l => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let payload: any = null;
          try {
            payload = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (payload?.fallback && !firstChunkReceived) {
            clearTimeout(firstChunkTimeout);
            try {
              reader.cancel();
            } catch {}
            speakTextWithBrowserTTS(replyText, voiceId);
            return;
          }
          if (payload?.chunk) {
            if (!firstChunkReceived) {
              firstChunkReceived = true;
              clearTimeout(firstChunkTimeout);
            }
            const { pcm16 } = base64ToPcm16(payload.chunk);
            if (pcm16.length > 0) {
              collectedPcmParts.push(pcm16);
            }
            void playbackQueueRef.current?.enqueueChunk(payload.chunk, payload.sampleRate || 24000);
          }
        }
      }

      clearTimeout(firstChunkTimeout);

      if (!firstChunkReceived) {
        speakTextWithBrowserTTS(replyText, voiceId);
        return;
      }

      // Combine streamed PCM16 chunks so replay button works instantly without refetching
      if (collectedPcmParts.length > 0) {
        const totalSamples = collectedPcmParts.reduce((acc, p) => acc + p.length, 0);
        const merged = new Int16Array(totalSamples);
        let offset = 0;
        for (const p of collectedPcmParts) {
          merged.set(p, offset);
          offset += p.length;
        }
        const combinedB64 = pcm16ToBase64(merged.buffer);
        setTranscript(prev =>
          prev.map(item => item.id === aiMsgId ? { ...item, audioBase64: combinedB64 } : item)
        );
      }
    } catch (err: any) {
      clearTimeout(firstChunkTimeout);
      // Only fall back to browser TTS if NOT manually aborted because user closed/interrupted, OR if first-chunk timer aborted it
      const stillActive = isOpenRef.current && (!isLiveSessionActiveRef.current || sessionNumAtStart === liveSessionCounterRef.current);
      if (stillActive && !firstChunkReceived && ttsAbortControllerRef.current === controller) {
        speakTextWithBrowserTTS(replyText, voiceId);
      }
    } finally {
      clearTimeout(firstChunkTimeout);
      if (ttsAbortControllerRef.current === controller) {
        ttsAbortControllerRef.current = null;
      }
    }
  };

  // Hands-Free VAD, Push-to-Talk, or Send Text via Single-Pass Fast LLM + Progressive Streaming TTS
  const sendInteractiveMessage = async (
    msgText: string,
    audioBlob?: Blob,
    meta?: { durationMs?: number; fromVad?: boolean; peakRms?: number }
  ) => {
    const text = msgText.trim();
    if (!text && !audioBlob) return;
    if (isSubmittingRef.current) return;

    const sessionNumAtStart = liveSessionCounterRef.current;
    void ensureAudioContextRunning();

    // Cancel any previous in-flight TTS stream so stale audio never overlaps
    if (ttsAbortControllerRef.current) {
      try {
        ttsAbortControllerRef.current.abort();
      } catch {}
      ttsAbortControllerRef.current = null;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setConnectionError(null);

    const recentHistory = transcriptRef.current.slice(-4).map(item => ({
      sender: item.sender,
      text: item.text,
    }));

    // Add user message to transcript immediately with speech feedback
    const userMsgId = generateUniqueMsgId('u');
    setTranscript(prev => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        text: text || '🎙️ Голосовая фраза (распознавание...)',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
    ]);
    if (text) {
      setTextInput('');
    }

    const requestController = new AbortController();
    abortControllerRef.current = requestController;
    const requestTimeout = setTimeout(() => {
      try {
        requestController.abort();
      } catch {}
    }, 18000);

    try {
      let audioBase64 = '';
      if (audioBlob) {
        audioBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const res = reader.result as string;
            resolve(res.split(',')[1] || '');
          };
          reader.onerror = () => resolve('');
          reader.readAsDataURL(audioBlob);
        });
      }

      const res = await fetchWithRetry('/api/gemini/live-chat-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        maxRetries: 0,
        signal: requestController.signal,
        body: JSON.stringify({
          message: text,
          audioBase64,
          mimeType: audioBlob?.type || 'audio/wav',
          voice: selectedVoiceRef.current,
          userContext: getUserContextSummaryRef.current(),
          history: recentHistory,
          deferTts: true,
        })
      });

      if (!isOpenRef.current || (isLiveSessionActiveRef.current && sessionNumAtStart !== liveSessionCounterRef.current)) {
        return;
      }

      const json = await res.json();
      if (!json.success) {
        throw new Error(json.message || 'Ошибка ответа ассистента');
      }

      if (json.modelUsed) {
        if (json.modelUsed === 'gemini-4-argon') {
          setActiveModelLabel('Gemini 4 Argon');
        } else if (json.modelUsed === 'gemini-4-hydrogen') {
          setActiveModelLabel('Gemini 4 Flash');
        } else if (json.modelUsed === 'gemini-3.8-flash') {
          setActiveModelLabel('Gemini 3.8 Flash');
        } else if (json.modelUsed === 'gemini-3.1-flash-lite') {
          setActiveModelLabel('Gemini 3.1 Lite');
        } else {
          setActiveModelLabel(json.modelUsed);
        }
      }

      // If user spoke without typed text, update transcribed user text or notify cleanly if real speech wasn't understood
      let resolvedUserText = text;
      if (!text) {
        if (json.userText && String(json.userText).trim()) {
          const spokenText = String(json.userText).trim();
          resolvedUserText = spokenText;
          setTranscript(prev =>
            prev.map(item => item.id === userMsgId ? { ...item, text: spokenText } : item)
          );
        } else {
          setTranscript(prev => prev.filter(item => item.id !== userMsgId));
          const hadSustainedVoice = !meta?.fromVad || (meta?.durationMs ?? 0) >= 850;
          if (hadSustainedVoice) {
            const fallbackHint = json.replyText || 'Не удалось разобрать слова. Пожалуйста, скажите фразу чуть ближе к микрофону.';
            const hintMsgId = generateUniqueMsgId('ai');
            setTranscript(prev => [
              ...prev,
              {
                id: hintMsgId,
                sender: 'assistant',
                text: fallbackHint,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              }
            ]);
            speakTextWithBrowserTTS(fallbackHint, selectedVoiceRef.current);
          }
          return;
        }
      }

      // Open confirmation card ONLY when user announced glucose/food/insulin metrics OR explicitly requested to open the diary form
      const isStatsOrHistoryReq = resolvedUserText ? isStatisticsOrHistoryQuery(resolvedUserText) : false;
      const userAskedFormExplicitly = resolvedUserText ? hasExplicitDiaryFormRequest(resolvedUserText) : false;
      const userAnnouncedMetrics = resolvedUserText ? hasUserDiaryMetricAnnouncement(resolvedUserText) : false;
      const shouldAllowDiaryCard = !isStatsOrHistoryReq && (userAskedFormExplicitly || userAnnouncedMetrics);

      if (json.proposedDiaryEntry && shouldAllowDiaryCard) {
        applyProposedEntryToFormRef.current(json.proposedDiaryEntry, resolvedUserText);
      } else if (resolvedUserText && shouldAllowDiaryCard) {
        const localCandidate = enrichEntryWithDeterministicFood(
          { transcribedText: resolvedUserText },
          resolvedUserText
        );
        if (localCandidate && (localCandidate.glucose || localCandidate.food || localCandidate.insulin)) {
          applyProposedEntryToFormRef.current(localCandidate, resolvedUserText);
        } else {
          try {
            const parseRes = await fetchWithRetry('/api/gemini/voice-diary-parse', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              maxRetries: 0,
              body: JSON.stringify({
                textHint: resolvedUserText,
                language,
                profile: {
                  name: profile.name,
                  diabetesType: profile.diabetesType,
                  targetMin: profile.targetRange?.min || 4.0,
                  targetMax: profile.targetRange?.max || 7.8,
                  targetGlucose: userTargetGlucose,
                  carbohydrateRatio: userUk,
                  insulinSensitivity: userIsf,
                  bolusInsulinName: profile.bolusInsulinName || 'НовоРапид',
                  basalInsulinName: profile.basalInsulinName || 'Лантус',
                },
              }),
            });
            const parseJson = await parseRes.json();
            if (parseJson?.success && parseJson?.data) {
              const d = parseJson.data;
              const foodTotalXE = Number(d.food?.totalXE ?? (d.food?.totalCarbs ? Number((d.food.totalCarbs / 12).toFixed(1)) : 0));
              const foodTotalCarbs = Number(d.food?.totalCarbs ?? Math.round(foodTotalXE * 12));
              const hasParsedFood = Boolean(d.food && (foodTotalXE > 0 || foodTotalCarbs > 0 || (d.food.items && d.food.items.length > 0)));
              const parsedEntry: ProposedDiaryEntry = {
                transcribedText: d.transcribedText || resolvedUserText,
                humanSummary: d.humanSummary,
                glucose: d.glucose && Number(d.glucose.value) > 0
                  ? { value: Number(d.glucose.value), mealContext: d.glucose.mealContext || 'before_meal' }
                  : undefined,
                food: hasParsedFood
                  ? {
                      name: d.food.name || d.food.items?.map((i: any) => i.name).join(', ') || 'Приём пищи',
                      totalXE: foodTotalXE,
                      totalCarbs: foodTotalCarbs,
                      totalCalories: Number(d.food.totalCalories || Math.round(foodTotalCarbs * 4)),
                      items: d.food.items,
                    }
                  : undefined,
                insulin: d.insulin && Number(d.insulin.units) > 0
                  ? {
                      units: Number(d.insulin.units),
                      type: d.insulin.type === 'basal' ? 'basal' : 'bolus',
                      drugName: d.insulin.drugName || d.insulin.drug || (d.insulin.type === 'basal' ? (profile.basalInsulinName || 'Лантус') : (profile.bolusInsulinName || 'НовоРапид')),
                    }
                  : undefined,
              };
              if (parsedEntry.glucose || parsedEntry.food || parsedEntry.insulin) {
                applyProposedEntryToFormRef.current(parsedEntry, resolvedUserText);
              } else if (userAskedFormExplicitly) {
                applyProposedEntryToFormRef.current({ transcribedText: resolvedUserText }, resolvedUserText);
              }
            } else if (userAskedFormExplicitly) {
              applyProposedEntryToFormRef.current({ transcribedText: resolvedUserText }, resolvedUserText);
            }
          } catch {
            if (userAskedFormExplicitly) {
              applyProposedEntryToFormRef.current({ transcribedText: resolvedUserText }, resolvedUserText);
            }
          }
        }
      }

      // Add assistant response to transcript IMMEDIATELY without waiting for TTS synthesis
      const aiReply = json.replyText || 'Я вас слышу. Проверьте карточку записи ниже и подтвердите сохранение в дневник.';
      const aiMsgId = generateUniqueMsgId('ai');
      setTranscript(prev => [
        ...prev,
        {
          id: aiMsgId,
          sender: 'assistant',
          text: aiReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          audioBase64: json.audioBase64 || undefined,
        }
      ]);

      // Clear thinking spinner immediately so perceived latency ends right when reply text lands
      isSubmittingRef.current = false;
      setIsSubmitting(false);

      // Play audio immediately via streaming TTS (or returned audio if present)
      if (!isLiveSessionActiveRef.current && !isOpenRef.current) return;

      if (json.audioBase64) {
        const played = await playBase64PcmAudio(json.audioBase64, json.sampleRate || 24000, aiReply);
        if (!played) {
          speakTextWithBrowserTTS(aiReply, selectedVoiceRef.current);
        }
      } else {
        void streamGeminiTtsAudio(aiReply, selectedVoiceRef.current, aiMsgId, sessionNumAtStart);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || err?.status === 499) {
        setTranscript(prev => prev.filter(item => item.id !== userMsgId || Boolean(text)));
        if (isOpenRef.current && isLiveSessionActiveRef.current) {
          setConnectionError('ИИ отвечал слишком долго. Попробуйте повторить вопрос.');
        }
        return;
      }
      console.error('Interactive message error:', err);
      setConnectionError(err.message || 'Не удалось получить ответ. Попробуйте снова.');
    } finally {
      clearTimeout(requestTimeout);
      if (abortControllerRef.current === requestController) {
        abortControllerRef.current = null;
      }
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  sendInteractiveMessageRef.current = sendInteractiveMessage;
  getUserContextSummaryRef.current = getUserContextSummary;
  applyProposedEntryToFormRef.current = applyProposedEntryToForm;

  // Explicit User Consent Save Handler (DIABAAI Skill — saves the user-reviewed form values ONLY on button click)
  const handleConfirmSaveDiaryEntry = (e: React.MouseEvent) => {
    if (!pendingDiaryEntry) return;
    const nowIso = new Date().toISOString();
    let hasSaved = false;
    const savedSummaryParts: string[] = [];

    const parsedGlucose = parseFloat(String(formGlucoseValue).replace(',', '.'));
    const parsedXE = parseFloat(String(formFoodXE).replace(',', '.'));
    const parsedCarbs = parseFloat(String(formFoodCarbs).replace(',', '.'));
    const parsedCalories = parseFloat(String(formFoodCalories).replace(',', '.'));
    const parsedInsulin = parseFloat(String(formInsulinUnits).replace(',', '.'));

    // 1. Save Glucose Reading if checked and valid
    if (formIncludeGlucose && !isNaN(parsedGlucose) && parsedGlucose > 0 && onAddGlucose) {
      onAddGlucose({
        value: Number(parsedGlucose.toFixed(1)),
        mealContext: formMealContext || 'before_meal',
        timestamp: nowIso,
        notes: `🎤 Живой голос (Голосовой дневник): СК ${parsedGlucose.toFixed(1)} ммоль/л (${formatMealContext(formMealContext)})`,
      });
      hasSaved = true;
      savedSummaryParts.push(`СК ${parsedGlucose.toFixed(1)} ммоль/л`);
    }

    // 2. Save Food Log & Update Calculator if checked and valid
    if (formIncludeFood && (!isNaN(parsedXE) && parsedXE > 0 || !isNaN(parsedCarbs) && parsedCarbs > 0 || formFoodName.trim() || formFoodItems.length > 0) && onAddFood) {
      const fd = pendingDiaryEntry.food;
      const totalXE = !isNaN(parsedXE) && parsedXE > 0
        ? Number(parsedXE.toFixed(1))
        : (!isNaN(parsedCarbs) && parsedCarbs > 0 ? Number((parsedCarbs / 12).toFixed(1)) : 1.0);
      const totalCarbs = !isNaN(parsedCarbs) && parsedCarbs > 0
        ? Math.round(parsedCarbs)
        : Math.round(totalXE * 12);
      const totalCalories = !isNaN(parsedCalories) && parsedCalories > 0
        ? Math.round(parsedCalories)
        : Number(fd?.totalCalories ?? Math.round(totalCarbs * 4));
      const foodName = formFoodName.trim() || fd?.name || 'Приём пищи';

      const sourceItems = formFoodItems.length > 0 ? formFoodItems : (fd?.items || []);
      const foodItems = sourceItems.length > 0
        ? sourceItems.map((it, idx) => ({
            id: `live-voice-item-${Date.now()}-${idx}`,
            name: it.name,
            weightGrams: it.weightGrams || 100,
            carbs: Number((it.carbs ?? ((it.xe || 1) * 12)).toFixed(1)),
            carbsGrams: Number((it.carbs ?? ((it.xe || 1) * 12)).toFixed(1)),
            xe: Number((it.xe ?? ((it.carbs || 12) / 12)).toFixed(1)),
            breadUnits: Number((it.xe ?? ((it.carbs || 12) / 12)).toFixed(1)),
            calories: Math.round(it.calories ?? ((it.carbs ?? 12) * 4)),
            gi: 45,
          }))
        : [
            {
              id: `live-voice-item-${Date.now()}-0`,
              name: foodName,
              weightGrams: 200,
              carbs: totalCarbs,
              carbsGrams: totalCarbs,
              xe: totalXE,
              breadUnits: totalXE,
              calories: totalCalories,
              gi: 45,
            },
          ];

      onAddFood({
        foodName,
        name: foodName,
        dishComposition: foodName,
        breadUnits: totalXE,
        totalXE,
        carbsGrams: totalCarbs,
        totalCarbs,
        calories: totalCalories,
        totalCalories,
        items: foodItems,
        timestamp: nowIso,
        notes: `🎤 Живой голос (Голосовой дневник): "${foodName}" (${totalXE} ХЕ, ${totalCarbs}г угл.)`,
        aiAnalysis: `Голосовой дневник (подтверждено пользователем): ${foodName} (${totalXE} ХЕ, ${totalCarbs}г углеводов)`,
      });

      // Save to Portion Storage for XE Calculator
      try {
        const portionState = {
          items: foodItems,
          foodQuery: foodName,
          aiNote: `🎤 Голосовой дневник в Живом голосе: "${foodName}"`,
          source: 'manual' as const,
          mealType: 'lunch',
          useCustomDateTime: false,
          entryDate: new Date().toISOString().split('T')[0],
          entryTime: new Date().toTimeString().slice(0, 5),
          customBolusDose: (!isNaN(parsedInsulin) && parsedInsulin > 0) ? parsedInsulin : null,
        };
        savePortionToStorage(portionState);
        saveLastUserPortion({
          ...portionState,
          savedAt: nowIso,
          isCustomized: true,
        });
      } catch {}

      hasSaved = true;
      savedSummaryParts.push(`${foodName} (${totalXE} ХЕ)`);
    }

    // 3. Save Insulin Log if checked and valid
    if (formIncludeInsulin && !isNaN(parsedInsulin) && parsedInsulin > 0 && onAddInsulin) {
      const drugName = formInsulinDrug.trim() || (formInsulinType === 'basal' ? profile.basalInsulinName : profile.bolusInsulinName) || 'НовоРапид';
      onAddInsulin({
        type: formInsulinType,
        units: Number(parsedInsulin.toFixed(1)),
        insulinName: drugName,
        brand: drugName,
        timestamp: nowIso,
        notes: `🎤 Живой голос (Голосовой дневник): ${parsedInsulin.toFixed(1)} ед (${drugName}, ${formInsulinType === 'basal' ? 'базал' : `болюс: на еду ${liveBolusBreakdown.foodBolus} + ДПС ${liveBolusBreakdown.correctionBolus} − IOB ${liveBolusBreakdown.activeIob}`})`,
      });
      hasSaved = true;
      savedSummaryParts.push(`Инсулин ${parsedInsulin.toFixed(1)} ед (${drugName})`);
    }

    // Schedule 2-hour postprandial reminder if user logged a meal or bolus and has postprandial control enabled
    if (hasSaved && (formIncludeFood || (formIncludeInsulin && formInsulinType === 'bolus'))) {
      try {
        const ppSettings = loadPostprandialSettings();
        if (ppSettings.enabled && ppSettings.autoScheduleOnMealSave) {
          schedulePostprandialReminder({
            mealName: formFoodName.trim() || 'Приём пищи (Живой голос)',
            totalXE: !isNaN(parsedXE) && parsedXE > 0 ? parsedXE : undefined,
            carbsGrams: !isNaN(parsedCarbs) && parsedCarbs > 0 ? parsedCarbs : undefined,
            bolusUnits: !isNaN(parsedInsulin) && parsedInsulin > 0 ? parsedInsulin : undefined,
            insulinBrand: formInsulinDrug.trim() || profile.bolusInsulinName || 'Инсулин',
            source: 'live_voice',
          });
        }
      } catch {}
    }

    if (hasSaved) {
      setDiarySaveSuccess(true);
      try {
        animateFlyToDiary(e.currentTarget as HTMLElement, 'all');
      } catch {}

      setTranscript(prev => [
        ...prev,
        {
          id: generateUniqueMsgId('ai'),
          sender: 'assistant',
          text: `✅ Подтверждено и записано в дневник: ${savedSummaryParts.join(' • ')}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
      ]);

      setTimeout(() => {
        setPendingDiaryEntry(null);
        setDiarySaveSuccess(false);
      }, 1400);
    }
  };

  const handleCancelPendingDiaryEntry = () => {
    setPendingDiaryEntry(null);
    setTranscript(prev => [
      ...prev,
      {
        id: generateUniqueMsgId('ai'),
        sender: 'assistant',
        text: 'Форма записи закрыта. Никаких изменений в дневник не внесено.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
    ]);
  };

  const playBase64PcmAudio = async (base64Audio: string, sampleRate = 24000, _fallbackText?: string): Promise<boolean> => {
    try {
      if (!playbackQueueRef.current) {
        playbackQueueRef.current = new AudioPlaybackQueue(sampleRate, (playing) => {
          isSpeakingRef.current = playing;
          setIsSpeaking(playing);
        });
      } else {
        playbackQueueRef.current.setOnStateChange((playing) => {
          isSpeakingRef.current = playing;
          setIsSpeaking(playing);
        });
      }
      const played = await playbackQueueRef.current.enqueueChunk(base64Audio, sampleRate);
      if (!played) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
      return played;
    } catch (e) {
      console.warn('Playback error:', e);
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      return false;
    }
  };

  // Push-to-Talk audio recording (Hold-to-Talk / Press-to-Talk) isolated from Live Session
  const startPushToTalk = async () => {
    try {
      await ensureAudioContextRunning();
      cleanupPushToTalkStream();

      clearBrowserTtsTimers();
      if (playbackQueueRef.current) {
        playbackQueueRef.current.stopAll();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }

      isSpeakingRef.current = false;
      setIsSpeaking(false);
      isRecordingPushToTalkRef.current = true;
      setIsRecordingPushToTalk(true);
      setIsUserSpeaking(true);
      setConnectionError(null);
      capturedSamplesRef.current = [];
      liveInterimUserTextRef.current = '';
      setLiveInterimUserText('');
      pushToTalkStartTimeRef.current = Date.now();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { 
          channelCount: 1, 
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });
      pttStreamRef.current = stream;
      setMicBlocked(false);

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        audioCtx = new AudioCtx();
      }
      pttAudioCtxRef.current = audioCtx;
      pttSampleRateRef.current = audioCtx.sampleRate || 16000;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      pttProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!isRecordingPushToTalkRef.current) return;
        const inputData = e.inputBuffer.getChannelData(0);
        capturedSamplesRef.current.push(new Float32Array(inputData));

        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += Math.abs(inputData[i]);
        }
        const avg = sum / inputData.length;
        setMicVolume(Math.min(100, Math.round(avg * 400)));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);
    } catch (err: any) {
      console.warn('Push to talk error:', err);
      isRecordingPushToTalkRef.current = false;
      setIsRecordingPushToTalk(false);
      setIsUserSpeaking(false);
      stopBrowserSpeechRecognition();
      cleanupPushToTalkStream();
      const isDenied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError';
      if (isDenied) {
        setMicBlocked(true);
      }
      setConnectionError('Не удалось активировать микрофон. Разрешите доступ к микрофону в браузере.');
    }
  };

  const stopPushToTalk = async () => {
    if (!isRecordingPushToTalkRef.current && capturedSamplesRef.current.length === 0) return;

    isRecordingPushToTalkRef.current = false;
    setIsRecordingPushToTalk(false);
    setIsUserSpeaking(false);
    setMicVolume(0);
    stopBrowserSpeechRecognition();
    cleanupPushToTalkStream();

    try {
      const recordingDuration = Date.now() - pushToTalkStartTimeRef.current;
      const preRecognizedText = (liveInterimUserTextRef.current || liveInterimUserText).trim();
      liveInterimUserTextRef.current = '';
      setLiveInterimUserText('');

      if (capturedSamplesRef.current.length > 0) {
        const chunks = capturedSamplesRef.current;
        capturedSamplesRef.current = [];
        const totalSamples = chunks.reduce((acc, chunk) => acc + chunk.length, 0);

        if (recordingDuration < 250 && totalSamples < 4000 && !preRecognizedText) {
          return;
        }

        const wavBlob = prepareWavFromChunks(chunks, pttSampleRateRef.current);
        await sendInteractiveMessage(preRecognizedText, wavBlob, { durationMs: recordingDuration, fromVad: false });
      } else if (preRecognizedText) {
        await sendInteractiveMessage(preRecognizedText);
      }
    } catch (e) {
      console.warn('WAV encode error:', e);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseModal();
        } else {
          ensureAudioContextRunning();
        }
      }}
    >
      <div 
        className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[92vh] sm:h-[88vh] max-h-[820px]"
        onPointerDown={() => {
          void ensureAudioContextRunning();
        }}
        onClick={(e) => {
          e.stopPropagation();
          void ensureAudioContextRunning();
        }}
      >
        {/* Header with Top-Right Fixed Visibility */}
        <div className="flex items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3 border-b border-slate-800 bg-slate-950/90 gap-2">
          {/* Left Title & Status */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
                <Radio className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
              </div>
              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border-2 border-slate-900 ${
                isConnected && !isMuted ? 'bg-emerald-400 animate-ping' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-sky-400'
              }`} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-xs sm:text-base font-bold text-white truncate">
                  DiabaAI Живой Голос
                </h2>
                <span className={`inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full shrink-0 border ${
                  isConnected && !isMuted
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                }`}>
                  {isConnected && !isMuted ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>В прямом эфире • {activeModelLabel}</span>
                    </>
                  ) : (
                    <span>{activeModelLabel}</span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Right Actions: Integrated Voice Diary Toggle + Voice Selector + Close Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0" ref={voicePickerRef}>
            {/* Toggle Integrated Voice Diary Mode (does NOT auto-open entry form) */}
            <button
              type="button"
              onClick={() => {
                setActiveSubMode(prev => (prev === 'voice_diary' ? 'live_chat' : 'voice_diary'));
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold transition shadow-xs cursor-pointer active:scale-95 ${
                activeSubMode === 'voice_diary' || pendingDiaryEntry
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200 ring-2 ring-emerald-500/25'
                  : 'border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
              }`}
              title="Голосовой дневник внутри Живого голоса (запись с подтверждением)"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Голосовой дневник</span>
            </button>

            {/* Voice Selection Button & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsVoicePickerOpen(!isVoicePickerOpen)}
                className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                  isVoicePickerOpen 
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200 ring-2 ring-cyan-500/30' 
                    : 'bg-slate-800/90 border-slate-700 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                }`}
                title="Настроить голос ассистента"
              >
                <span className="text-sm">{VOICES.find(v => v.id === selectedVoice)?.avatar || '🌸'}</span>
                <span className="font-semibold text-white text-xs hidden sm:inline">{VOICES.find(v => v.id === selectedVoice)?.name || 'Aoede'}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isVoicePickerOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Voice Picker Dropdown Modal */}
              {isVoicePickerOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl z-50 p-3.5 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <Music className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-bold text-white">Голос ассистента</span>
                    </div>
                    <span className="text-[10px] text-slate-400">Нажмите для выбора или прослушивания</span>
                  </div>

                  {/* Gender Category Tabs */}
                  <div className="flex rounded-xl bg-slate-950/80 p-1 mb-3 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveVoiceGenderTab('female')}
                      className={`flex-1 py-1 px-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
                        activeVoiceGenderTab === 'female'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>👩</span>
                      <span>Женские голоса ({VOICES.filter(v => v.gender === 'female').length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveVoiceGenderTab('male')}
                      className={`flex-1 py-1 px-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
                        activeVoiceGenderTab === 'male'
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>👨</span>
                      <span>Мужские голоса ({VOICES.filter(v => v.gender === 'male').length})</span>
                    </button>
                  </div>

                  {/* Voices List for Active Tab */}
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                    {VOICES.filter(v => v.gender === activeVoiceGenderTab).map((v) => {
                      const isSelected = selectedVoice === v.id;
                      const isPreviewing = previewingVoiceId === v.id;
                      return (
                        <div
                          key={v.id}
                          onClick={() => handleVoiceSelect(v.id, false)}
                          className={`group relative p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                            isSelected
                              ? 'bg-gradient-to-r from-cyan-950/40 via-blue-950/30 to-indigo-950/20 border-cyan-500/60 shadow-md shadow-cyan-950/50'
                              : 'bg-slate-950/40 border-slate-800/80 hover:bg-slate-800/60 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="text-xl flex-shrink-0 w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-center">
                              {v.avatar}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                                  {v.name}
                                </span>
                                <span className="text-[10px] text-cyan-400 font-medium">
                                  {v.badge}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">
                                {v.description}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => previewVoice(v, e)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-medium flex items-center gap-1 transition-all ${
                                isPreviewing
                                  ? 'bg-cyan-500 text-slate-950 font-bold animate-pulse'
                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700'
                              }`}
                              title="Послушать образец голоса"
                            >
                              {isPreviewing ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Звучит...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  <span>Послушать</span>
                                </>
                              )}
                            </button>

                            <div className={`w-5 h-5 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-cyan-500 text-slate-950'
                                : 'border border-slate-700 text-transparent'
                            }`}>
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                    <span>Выбран: <strong className="text-cyan-300">{VOICES.find(v => v.id === selectedVoice)?.name || selectedVoice}</strong></span>
                    <button
                      type="button"
                      onClick={() => setIsVoicePickerOpen(false)}
                      className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-lg transition-colors"
                    >
                      Готово
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              id="voice-assistant-modal-close-btn"
              onClick={handleCloseModal}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-slate-800/90 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-slate-700/80 hover:border-rose-500/50 flex items-center justify-center transition-all shrink-0 cursor-pointer shadow-sm active:scale-90"
              title="Закрыть голосовой ассистент"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar: Live Voice Chat + Integrated Voice Diary with User Consent */}
        <div className="px-3 sm:px-6 py-1.5 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveSubMode('live_chat')}
              className={`flex-1 sm:flex-initial px-3 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeSubMode === 'live_chat'
                  ? 'bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-cyan-200 border border-cyan-500/40 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              <span>Живой эфир и диалог</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSubMode('voice_diary');
              }}
              className={`flex-1 sm:flex-initial px-3 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeSubMode === 'voice_diary'
                  ? 'bg-gradient-to-r from-emerald-500/25 to-teal-600/25 text-emerald-200 border border-emerald-500/50 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Голосовой дневник (с подтверждением)</span>
            </button>
          </div>

          {onOpenVoiceDiary && (
            <button
              type="button"
              onClick={() => {
                handleCloseModal();
                setTimeout(() => {
                  onOpenVoiceDiary();
                }, 150);
              }}
              className="hidden md:inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-sky-300 transition cursor-pointer shrink-0"
              title="Открыть отдельное окно голосового дневника"
            >
              <span>Отдельное окно</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Clinical Insulin Parameters Bar: УК, ФЧИ, Целевой СК, Последний СК (Compact 1-line on mobile & desktop) */}
        <div className="px-3 sm:px-6 py-1.5 bg-slate-950/80 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-slate-300 overflow-x-auto no-scrollbar whitespace-nowrap shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <span className="flex items-center gap-0.5 text-cyan-300 font-medium" title="Углеводный коэффициент (ед. инсулина на 1 ХЕ = 12г)">
              УК: <strong className="text-white font-bold">{userUk}</strong>
            </span>
            <span className="text-slate-700">·</span>
            <span className="flex items-center gap-0.5 text-amber-300 font-medium" title="Фактор чувствительности к инсулину (снижение СК на 1 ед)">
              ФЧИ: <strong className="text-white font-bold">{userIsf}</strong>
            </span>
            <span className="text-slate-700">·</span>
            <span className="flex items-center gap-0.5 text-slate-300 font-medium" title="Целевой уровень глюкозы в крови">
              Цель: <strong className="text-white font-bold">{userTargetGlucose}</strong>
            </span>
          </div>

          {/* Online Latest Glucose Reading with auto-update */}
          {latestGlucoseReading ? (
            <div 
              className="flex items-center gap-1.5 shrink-0 ml-auto" 
              title={`Последний зафиксированный замер сахара в дневнике: ${latestGlucoseReading.value} ммоль/л (${formatLogTime(latestGlucoseReading.timestamp)})`}
            >
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Последний СК:</span>
              <span className={`px-2 py-0.5 rounded-lg text-xs font-black border flex items-center gap-1 shadow-xs ${
                latestGlucoseReading.value < (profile.targetRange?.min || 4.0)
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                  : latestGlucoseReading.value > (profile.targetRange?.max || 7.8)
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
              }`}>
                <Activity className="w-3 h-3 shrink-0" />
                <span>{latestGlucoseReading.value} ммоль/л</span>
              </span>
              <span className="text-[10px] text-slate-400 font-medium hidden md:inline">
                ({formatLogTime(latestGlucoseReading.timestamp)})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1 text-slate-500 font-medium shrink-0 ml-auto text-[10px]">
              <span>СК: нет замеров</span>
            </div>
          )}
        </div>

        {/* Microphone Permission Diagnostic Banner */}
        {micBlocked && (
          <div className="px-6 py-3 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-200 shrink-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>
                Микрофон заблокирован браузером. Нажмите на значок <strong>🔒 в левом углу адресной строки</strong>, выберите «Разрешить микрофон» и нажмите «Проверить».
              </span>
            </div>
            <button
              onClick={() => {
                setMicBlocked(false);
                startLiveSession();
              }}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition-colors flex-shrink-0"
            >
              Проверить
            </button>
          </div>
        )}

        {/* Live On-Air Status Indicator Bar (Always visible when connected in Hands-Free mode) */}
        {(isConnected || isSpeaking || isRecordingPushToTalk || isUserSpeaking || micVolume > 8) && (
          <div className="px-4 py-1.5 bg-slate-950/90 border-b border-slate-800/80 flex items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2">
              {isSpeaking ? (
                <div className="flex items-center gap-1.5 text-cyan-300 font-bold text-[11px]">
                  <Volume2 className="w-3.5 h-3.5 animate-bounce" />
                  <span>DiabaAI говорит (можно перебить голосом)...</span>
                </div>
              ) : isRecordingPushToTalk || isUserSpeaking ? (
                <div className="flex items-center gap-1.5 text-rose-400 font-bold text-[11px]">
                  <Mic className="w-3.5 h-3.5 animate-pulse" />
                  <span>Слушаю вашу речь в прямом эфире...</span>
                </div>
              ) : isMuted ? (
                <div className="flex items-center gap-1.5 text-amber-400 font-bold text-[11px]">
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Микрофон на паузе</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[11px]">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  <span>
                    {activeSubMode === 'voice_diary'
                      ? 'Голосовой дневник — откроется при записи сахара или еды для расчёта ХЕ'
                      : 'Прямой эфир активен — говорите свободно без нажатия кнопок'}
                  </span>
                </div>
              )}
            </div>

            {/* Mini soundwave meter */}
            <div className="flex items-center gap-1 h-3.5">
              {[6, 15, 30, 50, 30, 15, 6].map((thresh, idx) => (
                <div
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-75 ${
                    micVolume >= thresh
                      ? isSpeaking
                        ? 'bg-cyan-400 scale-y-125'
                        : 'bg-emerald-400 scale-y-125'
                      : 'bg-slate-700/60'
                  }`}
                  style={{
                    height: `${Math.max(4, Math.min(14, (micVolume / 100) * 14 * (1 + (idx % 3) * 0.2)))}px`,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Live Transcript / Chat Log */}
        {!hasPaidAccess ? (
          <div className="flex-1 p-6 overflow-y-auto flex items-center justify-center">
            <div className="p-6 bg-gradient-to-br from-amber-500/10 via-cyan-500/10 to-indigo-500/10 border border-amber-500/30 rounded-2xl text-center space-y-4 max-w-lg w-full">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                <Crown className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  Доступно в тарифах PRO и VIP
                </div>
                <h4 className="text-lg font-bold text-white">
                  Живой голос + Голосовой дневник DiabaAI
                </h4>
                <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                  Интерактивный голосовой диалог и голосовой дневник в прямом эфире (7 реалистичных голосов: Aoede, Kore, Leda, Zephyr, Fenrir, Charon, Puck). Диктуйте показатели сахара, состав блюд и инсулин с проверкой и сохранением по вашему подтверждению.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left max-w-md mx-auto pt-1">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-cyan-400 mb-0.5">🎙️ Прямой эфир</div>
                  Общение голосом без нажатия кнопки микрофона
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-emerald-400 mb-0.5">🧮 УК, ФЧИ и ХЕ</div>
                  Персональный расчёт болюса и разбор состава блюд
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <div className="font-bold text-amber-400 mb-0.5">📒 Голосовой дневник</div>
                  Запись сахара, ХЕ и болюса строго с подтверждением
                </div>
              </div>
              {onOpenSubscriptionModal && (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseModal();
                    onOpenSubscriptionModal();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/20 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  Перейти к тарифам PRO / VIP
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
        <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-3 custom-scrollbar">
          {/* Quick Dictation Helper Banner when in Voice Diary mode */}
          {activeSubMode === 'voice_diary' && (
            <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-cyan-950/50 border border-emerald-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-emerald-200">
                    Голосовой дневник в Живом голосе (1 ХЕ = 12 г углеводов)
                  </span>
                </div>
                <span className="text-[10px] text-emerald-300/90 font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30">
                  Строго с подтверждением
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Окно записи заблокировано до вашего решения и открывается только при записи сахара в крови, указании продуктов (что съели или планируете съесть) для расчёта ХЕ, либо по вашей прямой просьбе. Примеры:
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {[
                  'Сахар 6.4 натощак',
                  'Сахар 8.2 перед едой, съел 200г гречки и яблоко, посчитай болюс',
                  'Съел овсянку 200г и банан, уколол 4 ед НовоРапида',
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => sendInteractiveMessage(sample)}
                    className="px-2.5 py-1 rounded-xl bg-slate-900/90 hover:bg-emerald-500/20 border border-slate-700/80 hover:border-emerald-500/40 text-[11px] text-slate-200 hover:text-emerald-200 transition cursor-pointer text-left"
                  >
                    «{sample}»
                  </button>
                ))}
                {!pendingDiaryEntry && (
                  <button
                    type="button"
                    onClick={handleOpenManualDiaryFormInChat}
                    className="px-2.5 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] text-emerald-300 font-semibold transition cursor-pointer"
                  >
                    + Открыть форму вручную
                  </button>
                )}
              </div>
            </div>
          )}

          {transcript.length === 0 && !liveInterimUserText && !liveInterimAiText && !pendingDiaryEntry && (
            <div className="h-full flex flex-col items-center justify-center text-center p-4 sm:p-6 text-slate-500 space-y-3 my-auto">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500/20 via-cyan-500/15 to-indigo-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-950/40 relative">
                <Radio className="w-7 h-7 animate-pulse" />
                {isConnected && !isMuted && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-900 animate-ping" />
                )}
              </div>
              <div className="space-y-1.5 max-w-md">
                <p className="text-sm font-bold text-white">
                  {isConnected && !isMuted
                    ? '🎙️ Вы в прямом эфире — говорите свободно!'
                    : 'Голосовой помощник и Голосовой дневник DiabaAI готовы'}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Не нужно нажимать кнопку микрофона — озвучьте показатели для записи: <span className="text-cyan-300 font-semibold">«У меня сахар 8.4, съел 200г гречки и яблоко, посчитай болюс»</span> или спросите статистику: <span className="text-emerald-300 font-semibold">«Какой средний сахар за день, неделю, месяц, 2–3 месяца и весь период?»</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSubMode('voice_diary')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Режим голосового дневника</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => sendInteractiveMessage('Покажи статистику и средний сахар за весь период, 3 месяца, 2 месяца, 1 месяц, неделю и за день')}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Статистика за весь период</span>
                </button>
              </div>
            </div>
          )}

          {transcript.map((item, idx) => (
            <div
              key={item.id ? `${item.id}-${idx}` : `chat-entry-${idx}`}
              className={`flex items-start gap-2.5 ${item.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {item.sender === 'assistant' && (
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white text-xs flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                  item.sender === 'user'
                    ? 'bg-sky-600 text-white rounded-tr-sm'
                    : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-sm'
                }`}
              >
                <p className="leading-relaxed">{item.text}</p>
                <div className="flex items-center justify-between gap-3 mt-1.5">
                  {item.sender === 'assistant' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await ensureAudioContextRunning();
                        if (item.audioBase64) {
                          const played = await playBase64PcmAudio(item.audioBase64, 24000, item.text);
                          if (!played) {
                            speakTextWithBrowserTTS(item.text, selectedVoice);
                          }
                        } else {
                          speakTextWithBrowserTTS(item.text, selectedVoice);
                        }
                      }}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-medium transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Прослушать ответ
                    </button>
                  )}
                  {item.sender === 'user' && (
                    <button
                      type="button"
                      onClick={() => {
                        const enriched = enrichEntryWithDeterministicFood(
                          { transcribedText: item.text },
                          item.text
                        );
                        applyProposedEntryToForm(enriched || { transcribedText: item.text }, item.text);
                      }}
                      className="text-[10px] text-sky-200 hover:text-white underline flex items-center gap-1 cursor-pointer"
                      title="Заполнить форму дневника из этой фразы"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>В форму дневника</span>
                    </button>
                  )}
                  <span className="text-[10px] text-slate-400/80 ml-auto">
                    {item.timestamp}
                  </span>
                </div>
              </div>
              {item.sender === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-700 flex items-center justify-center text-slate-300 text-xs flex-shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {/* Interim Real-time Captions */}
          {liveInterimUserText && (
            <div className="flex items-start gap-2.5 justify-end animate-fade-in">
              <div className="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm bg-sky-600/60 border border-sky-400/30 text-sky-100 italic rounded-tr-sm">
                <p>Вы: «{liveInterimUserText}»...</p>
              </div>
            </div>
          )}

          {liveInterimAiText && (
            <div className="flex items-start gap-2.5 justify-start animate-fade-in">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white text-xs flex-shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm bg-slate-800/80 border border-cyan-500/30 text-cyan-200 rounded-tl-sm animate-pulse">
                <p>{liveInterimAiText}</p>
              </div>
            </div>
          )}

          {/* Active processing indicator */}
          {isSubmitting && (
            <div className="flex items-start gap-2.5 justify-start animate-fade-in">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white text-xs flex-shrink-0 mt-0.5 shadow-md shadow-cyan-950/40">
                <Bot className="w-4 h-4" />
              </div>
              <div className="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm bg-slate-800 border border-slate-700/80 text-slate-300 rounded-tl-sm flex items-center gap-2.5 shadow-sm">
                <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
                <span className="text-xs text-slate-300">Думаю и формирую ответ...</span>
              </div>
            </div>
          )}

          {/* Interactive Voice Diary & Bolus Calculation Confirmation Card in Chat (Explicit Consent Rule) */}
          {pendingDiaryEntry && (
            <div className="my-2 p-3 sm:p-4 rounded-2xl border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-teal-950/50 shadow-xl shadow-emerald-950/30 animate-in fade-in zoom-in-95 duration-200 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/25">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-emerald-200 flex items-center gap-1.5">
                      <span>Голосовой дневник — Подтверждение записи</span>
                    </h4>
                    <p className="text-[10px] text-slate-300">
                      Данные будут записаны в дневник только после нажатия кнопки «Подтвердить и сохранить»
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                  По согласию
                </span>
              </div>

              {/* Recognized Voice Dictation Quote */}
              {pendingDiaryEntry.transcribedText && (
                <div className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200 flex items-start gap-2">
                  <Mic className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                      Распознанная фраза:
                    </span>
                    <span className="italic text-cyan-200">«{pendingDiaryEntry.transcribedText}»</span>
                  </div>
                </div>
              )}

              {/* 1. Blood Glucose Section */}
              <div className={`p-2.5 rounded-xl border transition-colors ${
                formIncludeGlucose ? 'bg-slate-950/70 border-emerald-500/40' : 'bg-slate-950/30 border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formIncludeGlucose}
                      onChange={(e) => setFormIncludeGlucose(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                    />
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white">Сахар крови (ммоль/л)</span>
                  </label>
                  <select
                    value={formMealContext}
                    onChange={(e) => setFormMealContext(e.target.value as MealContext)}
                    disabled={!formIncludeGlucose}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="before_meal">Перед едой</option>
                    <option value="fasting">Натощак</option>
                    <option value="after_2h">Через 2ч после еды</option>
                    <option value="bedtime">Перед сном</option>
                    <option value="random">Случайный замер</option>
                  </select>
                </div>

                {formIncludeGlucose && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const v = Math.max(1.0, (parseFloat(formGlucoseValue) || userTargetGlucose) - 0.5);
                        setFormGlucoseValue(v.toFixed(1));
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer"
                    >
                      −0.5
                    </button>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="35"
                      value={formGlucoseValue}
                      onChange={(e) => setFormGlucoseValue(e.target.value)}
                      placeholder="Напр. 7.8"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-center text-sm font-black text-emerald-300 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const v = Math.min(35.0, (parseFloat(formGlucoseValue) || userTargetGlucose) + 0.5);
                        setFormGlucoseValue(v.toFixed(1));
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer"
                    >
                      +0.5
                    </button>
                    <span className="text-xs text-slate-400 font-semibold shrink-0">ммоль/л</span>
                  </div>
                )}
              </div>

              {/* 2. Food, Multi-Item Dish Composition & XE Section */}
              <div className={`p-2.5 rounded-xl border transition-colors ${
                formIncludeFood ? 'bg-slate-950/70 border-amber-500/40' : 'bg-slate-950/30 border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formIncludeFood}
                      onChange={(e) => setFormIncludeFood(e.target.checked)}
                      className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                    />
                    <Utensils className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-white">Приём пищи и ХЕ (1 ХЕ = 12г угл.)</span>
                  </label>

                  {formIncludeFood && (
                    <button
                      type="button"
                      onClick={() => handleRecalculateFoodFromText(formFoodName)}
                      className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                      title="Автоматически рассчитать граммы, углеводы и ХЕ по названию блюд"
                    >
                      <Calculator className="w-3 h-3" />
                      <span>Пересчитать ХЕ по блюдам</span>
                    </button>
                  )}
                </div>

                {formIncludeFood && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={formFoodName}
                      onChange={(e) => setFormFoodName(e.target.value)}
                      onBlur={() => {
                        if (formFoodName.trim() && (!formFoodXE || parseFloat(formFoodXE) === 0)) {
                          handleRecalculateFoodFromText(formFoodName);
                        }
                      }}
                      placeholder="Напр.: 200г гречки, яблоко, хлеб..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />

                    {/* Multi-item Dish Composition List for XE Calculator */}
                    {formFoodItems.length > 0 && (
                      <div className="p-2 rounded-lg bg-slate-900/90 border border-amber-500/25 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-amber-300/90 font-bold">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3 h-3" />
                            Распознанный состав порции ({formFoodItems.length} поз.):
                          </span>
                          <span>1 ХЕ = 12 г угл.</span>
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                          {formFoodItems.map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/70 px-2 py-1 rounded border border-slate-800"
                            >
                              <span className="text-slate-200 font-medium truncate">
                                {item.name} <span className="text-slate-400">({item.weightGrams || 100}г)</span>
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-amber-300 font-bold">{item.xe} ХЕ</span>
                                <span className="text-slate-400 text-[10px]">{item.carbs}г угл.</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
                        <span className="text-[11px] text-amber-300 font-bold shrink-0">ХЕ:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="30"
                          value={formFoodXE}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormFoodXE(val);
                            const num = parseFloat(val);
                            if (!isNaN(num) && num >= 0) {
                              setFormFoodCarbs(String(Math.round(num * 12)));
                            }
                          }}
                          placeholder="0.0"
                          className="w-full bg-transparent text-right text-xs font-black text-white focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
                        <span className="text-[11px] text-slate-400 font-semibold shrink-0">Угл (г):</span>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="400"
                          value={formFoodCarbs}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormFoodCarbs(val);
                            const num = parseFloat(val);
                            if (!isNaN(num) && num >= 0) {
                              setFormFoodXE((num / 12).toFixed(1));
                            }
                          }}
                          placeholder="0"
                          className="w-full bg-transparent text-right text-xs font-bold text-slate-200 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1">
                        <span className="text-[11px] text-slate-400 font-semibold shrink-0">Ккал:</span>
                        <input
                          type="number"
                          step="10"
                          min="0"
                          max="3000"
                          value={formFoodCalories}
                          onChange={(e) => setFormFoodCalories(e.target.value)}
                          placeholder="0"
                          className="w-full bg-transparent text-right text-xs font-bold text-slate-200 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Bolus Calculation & Insulin Section */}
              <div className={`p-2.5 rounded-xl border transition-colors ${
                formIncludeInsulin ? 'bg-slate-950/70 border-sky-500/40' : 'bg-slate-950/30 border-slate-800 opacity-60'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formIncludeInsulin}
                      onChange={(e) => setFormIncludeInsulin(e.target.checked)}
                      className="w-4 h-4 rounded accent-sky-500 cursor-pointer"
                    />
                    <Syringe className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold text-white">Инсулин и расчёт болюса</span>
                  </label>
                  <select
                    value={formInsulinType}
                    onChange={(e) => {
                      const nextType = e.target.value as 'bolus' | 'basal';
                      setFormInsulinType(nextType);
                      setFormInsulinDrug(
                        nextType === 'basal'
                          ? (profile.basalInsulinName || 'Туджео / Лантус')
                          : (profile.bolusInsulinName || 'НовоРапид')
                      );
                    }}
                    disabled={!formIncludeInsulin}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-sky-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="bolus">Короткий (Болюс)</option>
                    <option value="basal">Длинный (Базал)</option>
                  </select>
                </div>

                {formIncludeInsulin && (
                  <div className="space-y-2">
                    {/* Live Bolus Formula Breakdown Box */}
                    {formInsulinType === 'bolus' && (
                      <div className="p-2 rounded-lg bg-sky-950/40 border border-sky-500/30 text-[11px] text-slate-200 space-y-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="text-slate-400">
                            На еду: <strong className="text-white">{liveBolusBreakdown.foodBolus} ед</strong> ({liveBolusBreakdown.validXE} ХЕ × УК {userUk})
                          </span>
                          <span className="text-slate-400">
                            + ДПС: <strong className="text-amber-300">{liveBolusBreakdown.correctionBolus} ед</strong>
                          </span>
                          {liveBolusBreakdown.activeIob > 0 && (
                            <span className="text-slate-400">
                              − Активный IOB: <strong className="text-rose-300">{liveBolusBreakdown.activeIob} ед</strong>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-sky-500/20">
                          <span className="font-semibold text-sky-300">
                            Расчётный болюс: <strong>{liveBolusBreakdown.totalRecommended} ЕД</strong>
                          </span>
                          {parseFloat(formInsulinUnits) !== liveBolusBreakdown.totalRecommended && (
                            <button
                              type="button"
                              onClick={() => setFormInsulinUnits(String(liveBolusBreakdown.totalRecommended))}
                              className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-500/40 text-[10px] font-bold transition cursor-pointer"
                            >
                              Подставить {liveBolusBreakdown.totalRecommended} ед
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const v = Math.max(0, (parseFloat(formInsulinUnits) || 0) - 0.5);
                          setFormInsulinUnits(v.toFixed(1));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer"
                      >
                        −0.5
                      </button>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={formInsulinUnits}
                        onChange={(e) => setFormInsulinUnits(e.target.value)}
                        placeholder="Доза ЕД"
                        className="w-24 sm:w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-center text-sm font-black text-sky-300 focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = Math.min(100, (parseFloat(formInsulinUnits) || 0) + 0.5);
                          setFormInsulinUnits(v.toFixed(1));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer"
                      >
                        +0.5
                      </button>
                      <input
                        type="text"
                        value={formInsulinDrug}
                        onChange={(e) => setFormInsulinDrug(e.target.value)}
                        placeholder="Препарат"
                        className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Explicit User Consent Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmSaveDiaryEntry}
                  disabled={diarySaveSuccess || (!formIncludeGlucose && !formIncludeFood && !formIncludeInsulin)}
                  className="flex-1 min-w-[200px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
                >
                  {diarySaveSuccess ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-slate-950 animate-bounce" />
                      <span>Подтверждено и сохранено в дневник!</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Подтвердить и сохранить в дневник</span>
                    </>
                  )}
                </button>

                {formIncludeFood && onNavigateToCalculator && (
                  <button
                    type="button"
                    onClick={handleTransferToCalculator}
                    disabled={diarySaveSuccess}
                    className="py-2.5 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                    title="Перенести распознанные продукты в Калькулятор ХЕ"
                  >
                    <Calculator className="w-3.5 h-3.5 text-amber-400" />
                    <span>В Калькулятор ХЕ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCancelPendingDiaryEntry}
                  disabled={diarySaveSuccess}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white font-semibold text-xs transition active:scale-95 cursor-pointer border border-slate-700"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}

          <div ref={transcriptEndRef} />
        </div>

        {/* Error Notice */}
        {connectionError && (
          <div className="px-6 py-2 bg-rose-500/10 border-t border-rose-500/20 text-rose-300 text-xs flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
              {connectionError}
            </span>
            <button
              onClick={() => {
                setConnectionError(null);
                startLiveSession();
              }}
              className="text-xs text-white bg-rose-600 px-2.5 py-1 rounded-lg hover:bg-rose-500 flex items-center gap-1 flex-shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Повторить
            </button>
          </div>
        )}

        {/* Input Bar & Controls Footer */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950 flex flex-col gap-2">
          {/* Text Question Input with Voice and Send Buttons */}
          <div className="flex items-center gap-2">
            {/* Send question button on the left */}
            <button
              type="button"
              onClick={() => sendInteractiveMessage(textInput)}
              disabled={!textInput.trim() || isSubmitting}
              className="p-2.5 bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 disabled:bg-slate-800 text-white disabled:text-slate-500 rounded-2xl transition-all shadow-md shrink-0 cursor-pointer disabled:cursor-not-allowed"
              title="Отправить вопрос или запись"
            >
              {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>

            {/* Text input */}
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendInteractiveMessage(textInput);
                }
              }}
              placeholder={
                activeSubMode === 'voice_diary'
                  ? 'Продиктуйте вслух или введите: «Сахар 6.5, гречка 200г, уколол 4 ед»...'
                  : isConnected && !isMuted
                  ? 'Вы в прямом эфире (говорите вслух) или напишите здесь...'
                  : 'Напишите вопрос или включите прямой эфир...'
              }
              className="flex-1 bg-slate-900 border border-slate-700 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 min-w-0"
            />

            {/* Hands-Free Live Indicator / Optional Pause Button */}
            <button
              type="button"
              id="voice-assistant-hold-to-talk-btn"
              onClick={() => {
                void ensureAudioContextRunning();
                if (isSpeaking) {
                  clearBrowserTtsTimers();
                  playbackQueueRef.current?.stopAll();
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    try {
                      window.speechSynthesis.cancel();
                    } catch {}
                  }
                  isSpeakingRef.current = false;
                  setIsSpeaking(false);
                  return;
                }
                if (!isConnected) {
                  void startLiveSession();
                } else {
                  setIsMuted(prev => !prev);
                }
              }}
              disabled={isSubmitting}
              className={`h-11 px-3 sm:px-4 rounded-2xl flex items-center justify-center gap-2 transition-all duration-200 select-none active:scale-95 cursor-pointer font-bold text-xs shrink-0 shadow-lg ${
                isSpeaking
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white ring-4 ring-cyan-500/40 animate-pulse'
                  : isUserSpeaking || micVolume > 10
                  ? 'bg-gradient-to-r from-rose-500 via-red-500 to-amber-500 text-white ring-4 ring-rose-500/40 shadow-rose-500/30'
                  : isConnected && !isMuted
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 text-slate-950 font-black shadow-emerald-500/25 ring-2 ring-emerald-400/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
              }`}
              title={
                isConnected && !isMuted
                  ? 'Прямой эфир включён (говорите без нажатия кнопки). Нажмите, чтобы поставить микрофон на паузу'
                  : 'Включить прямой эфир (Hands-Free)'
              }
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              ) : isSpeaking ? (
                <>
                  <Volume2 className="w-5 h-5 text-white animate-bounce" />
                  <span className="hidden sm:inline">Эфир: ИИ</span>
                </>
              ) : isUserSpeaking ? (
                <>
                  <Mic className="w-5 h-5 text-white animate-pulse" />
                  <span>Слушаю...</span>
                </>
              ) : isConnected && !isMuted ? (
                <>
                  <Radio className="w-4 h-4 animate-pulse" />
                  <span>В эфире</span>
                </>
              ) : (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>Пауза</span>
                </>
              )}
            </button>
          </div>

          {/* Quick status & bottom buttons */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-slate-400 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveSubMode(prev => (prev === 'voice_diary' ? 'live_chat' : 'voice_diary'));
                }}
                className={`px-2.5 py-1.5 rounded-xl border font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeSubMode === 'voice_diary'
                    ? 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                }`}
                title="Переключить режим Голосового дневника (форма подтверждения заблокирована в обычном разговоре и откроется только при записи сахара в крови, продуктов для расчёта ХЕ или по вашей просьбе)"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>📒 Голосовой дневник</span>
              </button>

              <button
                type="button"
                onClick={() => setTranscript([])}
                className="hover:text-white transition-colors flex items-center gap-1 px-2 py-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Очистить чат</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isConnected ? (
                <button
                  type="button"
                  onClick={() => setIsMuted(prev => !prev)}
                  className={`px-3 py-1.5 rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    isMuted
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                  }`}
                  title={isMuted ? 'Возобновить прямой эфир' : 'Приостановить микрофон'}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5 animate-pulse" />}
                  <span>{isMuted ? 'Микрофон на паузе' : 'Live эфир активен'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startLiveSession}
                  disabled={isConnecting}
                  className="px-3 py-1.5 bg-cyan-600/20 text-cyan-300 hover:bg-cyan-600/30 border border-cyan-500/30 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isConnecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Radio className="w-3.5 h-3.5" />
                  )}
                  <span>{isConnecting ? 'Подключение...' : 'Включить Live эфир'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-3.5 py-1.5 bg-rose-600/20 text-rose-300 hover:bg-rose-600 hover:text-white border border-rose-500/40 rounded-xl transition-all font-medium flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Полностью завершить работу ассистента и выключить микрофон"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>Завершить</span>
              </button>
            </div>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
};

