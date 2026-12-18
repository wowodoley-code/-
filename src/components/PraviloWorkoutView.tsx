import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Activity, 
  Clock, 
  Flame, 
  Calendar, 
  Sparkles, 
  Info, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowRight, 
  ArrowDown, 
  ArrowUp, 
  X, 
  Heart, 
  Dumbbell, 
  UserCheck, 
  RefreshCw, 
  Check, 
  LineChart as LineChartIcon, 
  History 
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  ReferenceLine 
} from 'recharts';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { fetchWithRetry } from '../utils/fetchWithRetry';

export type PraviloIntensity = 'low' | 'medium' | 'high';
export type PraviloFormat = 'with_instructor' | 'individual' | 'group' | 'solo';
export type PraviloMood = 'excellent' | 'good' | 'normal' | 'not_good' | 'bad';

export interface PraviloSymptoms {
  dizziness: boolean;
  weakness: boolean;
  pain: boolean;
  dyspnea: boolean;
  palpitations: boolean;
}

export interface PraviloWorkout {
  id: string;
  activityType: 'PRAVILO_TRAINER';
  date: string;
  startTime: string;
  duration: number; // minutes
  intensity: PraviloIntensity;
  format: PraviloFormat;
  instructorPresent: boolean;
  glucoseBefore?: number;
  glucoseDuring?: number;
  glucoseAfter?: number;
  glucoseLater?: number;
  glucoseBeforeTime?: string;
  glucoseAfterTime?: string;
  weight?: number;
  mood: PraviloMood;
  symptoms: PraviloSymptoms;
  caloriesEstimated?: number;
  notes?: string;
  aiAnalysis?: string;
  timestamp: string;
}

interface PraviloWorkoutViewProps {
  profile: any;
  glucoseReadings?: any[];
  onAddGlucoseReading?: (reading: any) => void;
  onLogActivity?: (activity: any) => void;
  onClose?: () => void;
  isLight?: boolean;
}

const STORAGE_KEY = 'diaba_pravilo_workouts';
const SAFETY_ACK_KEY = 'diaba_pravilo_safety_ack_v1';

export const PraviloWorkoutView: React.FC<PraviloWorkoutViewProps> = ({
  profile,
  glucoseReadings = [],
  onAddGlucoseReading,
  onLogActivity,
  onClose,
  isLight: propIsLight,
}) => {
  const { theme } = useTheme();
  const isLight = propIsLight !== undefined ? propIsLight : theme === 'light';
  const { language } = useTranslation();
  const isEn = language === 'en';

  // Sub-tabs navigation
  const [activeTab, setActiveTab] = useState<'workout' | 'trends' | 'history' | 'coach' | 'info'>('workout');
  const tabsNavRef = useRef<HTMLDivElement>(null);

  // Auto-scroll active sub-tab into view horizontally
  useEffect(() => {
    if (!tabsNavRef.current) return;
    const activeBtn = tabsNavRef.current.querySelector('[data-tab-active="true"]');
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeTab]);

  // Saved workouts state
  const [workouts, setWorkouts] = useState<PraviloWorkout[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const saveWorkouts = (newWorkouts: PraviloWorkout[]) => {
    setWorkouts(newWorkouts);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newWorkouts));
    } catch (e) {
      console.error('Failed to save pravilo workouts:', e);
    }
  };

  // Safety acknowledgment
  const [safetyAcknowledged, setSafetyAcknowledged] = useState<boolean>(() => {
    return localStorage.getItem(SAFETY_ACK_KEY) === 'true';
  });

  const [showSafetyDisclaimer, setShowSafetyDisclaimer] = useState<boolean>(!safetyAcknowledged);

  const handleAcknowledgeSafety = () => {
    setSafetyAcknowledged(true);
    setShowSafetyDisclaimer(false);
    localStorage.setItem(SAFETY_ACK_KEY, 'true');
  };

  // Pre-fill glucose from latest reading if available
  const latestGlucose = useMemo(() => {
    if (!glucoseReadings || glucoseReadings.length === 0) return null;
    const sorted = [...glucoseReadings].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    return sorted[0];
  }, [glucoseReadings]);

  // Form states
  const now = new Date();
  const defaultDate = now.toISOString().split('T')[0];
  const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const [date, setDate] = useState<string>(defaultDate);
  const [startTime, setStartTime] = useState<string>(defaultTime);
  const [durationInput, setDurationInput] = useState<string>('30');
  const duration = Math.max(1, parseInt(durationInput, 10) || 30);
  const [intensity, setIntensity] = useState<PraviloIntensity>('medium');
  const [format, setFormat] = useState<PraviloFormat>('with_instructor');
  const [instructorPresent, setInstructorPresent] = useState<boolean>(true);

  // Glucose before / after
  const [glucoseBeforeInput, setGlucoseBeforeInput] = useState<string>(() => {
    return latestGlucose ? String(latestGlucose.value) : '';
  });
  const [glucoseAfterInput, setGlucoseAfterInput] = useState<string>('');
  const [glucoseDuringInput, setGlucoseDuringInput] = useState<string>('');
  const [glucoseLaterInput, setGlucoseLaterInput] = useState<string>('');

  // Mood & Symptoms
  const [mood, setMood] = useState<PraviloMood>('good');
  const [symptoms, setSymptoms] = useState<PraviloSymptoms>({
    dizziness: false,
    weakness: false,
    pain: false,
    dyspnea: false,
    palpitations: false,
  });

  const [notes, setNotes] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // AI analysis state
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiAnalysisResult, setAiAnalysisResult] = useState<string | null>(null);

  // AI coach question dialog
  const [coachQuestion, setCoachQuestion] = useState<string>('');
  const [coachAnswer, setCoachAnswer] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);

  // Has severe symptoms or feeling bad
  const hasSevereSymptoms = mood === 'bad' || mood === 'not_good' || Object.values(symptoms).some(Boolean);

  // Parse glucose values
  const numGlucoseBefore = parseFloat(glucoseBeforeInput.replace(',', '.'));
  const numGlucoseAfter = parseFloat(glucoseAfterInput.replace(',', '.'));
  const hasBothGlucose = !isNaN(numGlucoseBefore) && !isNaN(numGlucoseAfter);
  const glucoseDelta = hasBothGlucose ? parseFloat((numGlucoseAfter - numGlucoseBefore).toFixed(1)) : null;

  // Weight & calories
  const userWeight = profile.weightKg || profile.weight || 70;
  // MET for Pravilo stretching/bodyweight traction ~ 2.8
  const praviloMet = intensity === 'low' ? 2.3 : intensity === 'high' ? 3.4 : 2.8;
  const estimatedCalories = Math.round((praviloMet * 3.5 * userWeight) / 200 * duration);

  const toggleSymptom = (key: keyof PraviloSymptoms) => {
    setSymptoms(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Submit workout
  const handleSaveWorkout = () => {
    const workoutId = `pravilo-${Date.now()}`;
    const newWorkout: PraviloWorkout = {
      id: workoutId,
      activityType: 'PRAVILO_TRAINER',
      date,
      startTime,
      duration,
      intensity,
      format,
      instructorPresent,
      glucoseBefore: !isNaN(numGlucoseBefore) ? numGlucoseBefore : undefined,
      glucoseDuring: parseFloat(glucoseDuringInput.replace(',', '.')) || undefined,
      glucoseAfter: !isNaN(numGlucoseAfter) ? numGlucoseAfter : undefined,
      glucoseLater: parseFloat(glucoseLaterInput.replace(',', '.')) || undefined,
      glucoseBeforeTime: !isNaN(numGlucoseBefore) ? startTime : undefined,
      glucoseAfterTime: !isNaN(numGlucoseAfter) ? `${String(Math.min(23, now.getHours())).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` : undefined,
      weight: userWeight,
      mood,
      symptoms,
      caloriesEstimated: estimatedCalories,
      notes,
      aiAnalysis: aiAnalysisResult || undefined,
      timestamp: new Date(`${date}T${startTime}:00`).toISOString(),
    };

    const updated = [newWorkout, ...workouts];
    saveWorkouts(updated);

    // If user entered glucose before or after, record to primary glucose readings
    if (onAddGlucoseReading && !isNaN(numGlucoseBefore)) {
      onAddGlucoseReading({
        timestamp: new Date(`${date}T${startTime}:00`).toISOString(),
        value: numGlucoseBefore,
        unit: profile.preferredUnit || 'mmol',
        context: 'random',
        note: isEn
          ? `Pravilo Trainer (pre-workout, ${duration} min)`
          : `Тренажёр ПравИло (до тренировки, ${duration} мин)`
      });
    }

    if (onAddGlucoseReading && !isNaN(numGlucoseAfter)) {
      const finishTime = new Date(`${date}T${startTime}:00`);
      finishTime.setMinutes(finishTime.getMinutes() + duration);
      onAddGlucoseReading({
        timestamp: finishTime.toISOString(),
        value: numGlucoseAfter,
        unit: profile.preferredUnit || 'mmol',
        context: 'random',
        note: isEn
          ? `Pravilo Trainer (post-workout, ${duration} min, ${glucoseDelta && glucoseDelta < 0 ? glucoseDelta : '+' + glucoseDelta} mmol/L)`
          : `Тренажёр ПравИло (после тренировки, ${duration} мин, ${glucoseDelta && glucoseDelta < 0 ? glucoseDelta : '+' + glucoseDelta} ммоль/л)`
      });
    }

    // Also log to diary
    if (onLogActivity) {
      const formatLabelRu = format === 'with_instructor' ? 'С инструктором' : format === 'individual' ? 'Индивидуально' : format === 'group' ? 'В группе' : 'Самостоятельно';
      const moodLabelRu = mood === 'excellent' ? 'Отлично' : mood === 'good' ? 'Хорошо' : mood === 'normal' ? 'Нормально' : mood === 'not_good' ? 'Не очень' : 'Плохо';

      onLogActivity({
        name: isEn ? 'Pravilo Trainer (stretching and decompression)' : 'Тренажёр ПравИло (растяжка и декомпрессия)',
        duration,
        calories: estimatedCalories,
        notes: isEn
          ? `Format: ${format === 'with_instructor' ? 'With instructor' : format === 'individual' ? 'Individual' : format === 'group' ? 'Group' : 'Solo'}. Glucose: ${numGlucoseBefore || '—'} → ${numGlucoseAfter || '—'} mmol/L. Well-being: ${mood}. ${notes}`
          : `Формат: ${formatLabelRu}. Сахар: ${numGlucoseBefore || '—'} → ${numGlucoseAfter || '—'} ммоль/л. Самочувствие: ${moodLabelRu}. ${notes}`,
        intensity
      });
    }

    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
      setActiveTab('history');
    }, 1500);
  };

  // Run AI analysis
  const handleRequestAIAnalysis = async () => {
    setAiLoading(true);
    setAiAnalysisResult(null);
    try {
      const currentWorkoutObj: Partial<PraviloWorkout> = {
        date,
        startTime,
        duration,
        intensity,
        format,
        instructorPresent,
        glucoseBefore: !isNaN(numGlucoseBefore) ? numGlucoseBefore : undefined,
        glucoseAfter: !isNaN(numGlucoseAfter) ? numGlucoseAfter : undefined,
        mood,
        symptoms,
      };

      const res = await fetchWithRetry('/api/gemini/pravilo-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workout: currentWorkoutObj,
          history: workouts,
          userProfile: profile
        }),
      });

      const data = await res.json();
      if (data.success && data.text) {
        setAiAnalysisResult(data.text);
      }
    } catch (e) {
      console.warn('AI Analysis failed:', e);
      setAiAnalysisResult(
        isEn
          ? 'Workout saved. Continue logging pre- and post-workout blood glucose for clinical analysis. ' +
            'In case of marked glucose drop, keep rapid-acting carbohydrates on hand.'
          : 'Тренировка зафиксирована. Продолжайте отмечать сахар до и после тренировки для построения клинической аналитики. ' +
            'При выраженном снижении сахара держите под рукой быстрые углеводы.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  // Ask AI coach a question
  const handleAskCoach = async (presetQuestion?: string) => {
    const q = (presetQuestion || coachQuestion).trim();
    if (!q) return;

    setCoachLoading(true);
    setCoachAnswer(null);

    try {
      const res = await fetchWithRetry('/api/gemini/pravilo-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          workout: workouts[0] || null,
          history: workouts,
          userProfile: profile
        }),
      });

      const data = await res.json();
      if (data.success && data.text) {
        setCoachAnswer(data.text);
      }
    } catch (e) {
      console.warn('Coach request failed:', e);
      setCoachAnswer(
        isEn
          ? 'In your diary, Pravilo workouts indicate a consistent glycemic response. ' +
            'To accurately identify personal trends, continue logging blood glucose before and after each session. ' +
            '⚠️ Informational recommendations do not replace medical advice from your endocrinologist.'
          : 'В вашем дневнике тренировки на ПравИло показывают стабильную реакцию гликемии. ' +
            'Для более точного выявления персональных трендов продолжайте регулярно фиксировать сахар до и после каждого занятия. ' +
            '⚠️ Информация носит справочный характер и не заменяет консультации эндокринолога.'
      );
    } finally {
      setCoachLoading(false);
    }
  };

  // Trend statistics
  const stats = useMemo(() => {
    if (workouts.length === 0) return null;
    const count = workouts.length;
    const avgDuration = Math.round(workouts.reduce((acc, w) => acc + w.duration, 0) / count);

    const withBefore = workouts.filter(w => typeof w.glucoseBefore === 'number');
    const avgBefore = withBefore.length > 0
      ? (withBefore.reduce((acc, w) => acc + (w.glucoseBefore || 0), 0) / withBefore.length).toFixed(1)
      : null;

    const withAfter = workouts.filter(w => typeof w.glucoseAfter === 'number');
    const avgAfter = withAfter.length > 0
      ? (withAfter.reduce((acc, w) => acc + (w.glucoseAfter || 0), 0) / withAfter.length).toFixed(1)
      : null;

    const withBoth = workouts.filter(w => typeof w.glucoseBefore === 'number' && typeof w.glucoseAfter === 'number');
    const avgDelta = withBoth.length > 0
      ? (withBoth.reduce((acc, w) => acc + ((w.glucoseAfter || 0) - (w.glucoseBefore || 0)), 0) / withBoth.length).toFixed(1)
      : null;

    return {
      count,
      avgDuration,
      avgBefore,
      avgAfter,
      avgDelta: avgDelta ? (parseFloat(avgDelta) > 0 ? `+${avgDelta}` : avgDelta) : null
    };
  }, [workouts]);

  // Chart data
  const beforeLegendKey = isEn ? 'Before Workout' : 'До тренировки';
  const afterLegendKey = isEn ? 'After Workout' : 'После тренировки';

  const chartData = useMemo(() => {
    return [...workouts]
      .reverse()
      .filter(w => typeof w.glucoseBefore === 'number' || typeof w.glucoseAfter === 'number')
      .map(w => ({
        label: `${w.date.slice(5)} ${w.startTime}`,
        [beforeLegendKey]: w.glucoseBefore || null,
        [afterLegendKey]: w.glucoseAfter || null,
      }));
  }, [workouts, beforeLegendKey, afterLegendKey]);

  return (
    <div className={`p-4 sm:p-6 rounded-3xl border transition-all ${
      isLight ? 'bg-white border-slate-200 shadow-xl' : 'bg-[#0f1722] border-slate-800 shadow-2xl text-slate-100'
    }`}>
      {/* Top Banner / Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-teal-500 to-emerald-400 flex items-center justify-center text-white text-2xl shadow-lg shadow-teal-500/20">
            🧘
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                {isEn ? 'Pravilo Trainer' : 'Тренажёр ПравИло'}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-400 border border-teal-500/30">
                {isEn ? 'Stretching · Flexibility' : 'Растяжка · Гибкость'}
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {isEn 
                ? 'Stretching and physical exercises on a specialized decompression trainer under instructor supervision.' 
                : 'Мягкое вытяжение и упражнения на специализированном декомпрессионном тренажёре под контролем инструктора.'}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition cursor-pointer self-end sm:self-center ${
              isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Sub-Tabs */}
      <div
        ref={tabsNavRef}
        className="flex items-center gap-1.5 overflow-x-auto py-3 border-b border-slate-200 dark:border-slate-800/80 no-scrollbar scroll-smooth overscroll-x-contain"
        style={{ scrollbarWidth: 'none' }}
      >
        <button
          data-tab-active={activeTab === 'workout' ? 'true' : 'false'}
          onClick={() => setActiveTab('workout')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 select-none ${
            activeTab === 'workout'
              ? (isLight ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20' : 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20')
              : (isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800')
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>{isEn ? 'Log Workout' : 'Запись тренировки'}</span>
        </button>

        <button
          data-tab-active={activeTab === 'trends' ? 'true' : 'false'}
          onClick={() => setActiveTab('trends')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 select-none ${
            activeTab === 'trends'
              ? (isLight ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20' : 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20')
              : (isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800')
          }`}
        >
          <LineChartIcon className="w-3.5 h-3.5" />
          <span>{isEn ? 'Trends & Statistics' : 'Тренды и статистика'}</span>
        </button>

        <button
          data-tab-active={activeTab === 'history' ? 'true' : 'false'}
          onClick={() => setActiveTab('history')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 select-none ${
            activeTab === 'history'
              ? (isLight ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20' : 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20')
              : (isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800')
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>{isEn ? `My Workouts (${workouts.length})` : `Мои тренировки (${workouts.length})`}</span>
        </button>

        <button
          data-tab-active={activeTab === 'coach' ? 'true' : 'false'}
          onClick={() => setActiveTab('coach')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 select-none ${
            activeTab === 'coach'
              ? (isLight ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20' : 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20')
              : (isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800')
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span>{isEn ? 'What Body Shows?' : 'Что показывает тело?'}</span>
        </button>

        <button
          data-tab-active={activeTab === 'info' ? 'true' : 'false'}
          onClick={() => setActiveTab('info')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 select-none ${
            activeTab === 'info'
              ? (isLight ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20' : 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20')
              : (isLight ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800')
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span>{isEn ? 'About Trainer' : 'О тренажёре'}</span>
        </button>
      </div>

      {/* Safety Notice Before First Workout */}
      {showSafetyDisclaimer && (
        <div className={`mt-4 p-4 rounded-2xl border ${
          isLight ? 'bg-amber-50/90 border-amber-300 text-amber-950' : 'bg-amber-500/10 border-amber-500/40 text-amber-200'
        }`}>
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs space-y-2">
              <div className="font-bold text-sm">
                {isEn ? 'Important Safety Rules Before First Workout' : 'Важные правила безопасности перед первой тренировкой'}
              </div>
              <p>
                {isEn 
                  ? 'Pravilo is a specialized trainer with a system of straps/ropes and pulleys for graded decompression and stretching exercises.' 
                  : 'ПравИло — это специализированный тренажёр с системой ремней, тросов и блоков для мягкой дозированной декомпрессии и растяжки.'}
                <strong>
                  {isEn 
                    ? ' The app does not evaluate medical safety and does not replace consultation with a physician.' 
                    : ' Приложение не оценивает медицинскую безопасность и не заменяет консультацию врача.'}
                </strong>
              </p>
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] leading-relaxed">
                {isEn 
                  ? '⚠️ Contraindications: cardiovascular insufficiency, acute cerebrovascular disorders, thrombophlebitis, history of myocardial infarction, epilepsy, pregnancy, severe unstable spinal disc herniations, early postoperative recovery period.' 
                  : '⚠️ Противопоказания: сердечно-сосудистая недостаточность, острые нарушения мозгового кровообращения, тромбофлебит, перенесённый инфаркт миокарда, эпилепсия, беременность, тяжёлые нестабильные грыжи межпозвонковых дисков, ранний послеоперационный период.'}
              </div>
              <p className="font-medium text-[11px]">
                {isEn 
                  ? '💉 For people with diabetes: if you use insulin or glucose-lowering medications with hypoglycemia risk, physical activity may lower blood glucose. Always check glucose before and after workouts and keep fast-acting carbs (juice, glucose tablets) close at hand.' 
                  : '💉 Для людей с диабетом: физическая активность стимулирует захват глюкозы мышцами и может снижать уровень сахара в крови. Всегда измеряйте сахар до и после занятия и держите под рукой быстрые углеводы (сок, декстрозу).'}
              </p>
              <div className="pt-1">
                <button
                  onClick={handleAcknowledgeSafety}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition cursor-pointer shadow-sm"
                >
                  {isEn ? 'I have read and agree with safety rules' : 'Ознакомлен(а) и согласен(на) с правилами'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: WORKOUT LOG FORM */}
      {activeTab === 'workout' && (
        <div className="mt-4 space-y-4">
          {/* Critical Safety Warning if user feels bad */}
          {hasSevereSymptoms && (
            <div className="p-4 rounded-2xl border bg-rose-500/15 border-rose-500/60 text-rose-200 animate-pulse flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-bold text-sm text-rose-300 block mb-1">
                  {isEn ? '🛑 Warning: Discontinue workout immediately!' : '🛑 Внимание: немедленно прекратите тренировку!'}
                </span>
                {isEn 
                  ? 'You reported significant discomfort or alarming symptoms (dizziness, pain, weakness, shortness of breath, palpitations). Please immediately stop exercise, rest safely, check blood glucose, and seek medical assistance if needed.' 
                  : 'Вы отметили выраженный дискомфорт или тревожные симптомы (головокружение, слабость, боль, одышка, тахикардия). Немедленно прекратите занятие, отдохните, измерьте сахар крови и при необходимости обратитесь к врачу.'}
              </div>
            </div>
          )}

          {/* Glucose Before & After Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Glucose Before */}
            <div className={`p-4 rounded-2xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-extrabold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isEn ? 'Glucose Before Workout' : 'Сахар до тренировки'}
                </span>
                <span className="text-[11px] font-bold text-teal-400">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g. 7.2"
                  value={glucoseBeforeInput}
                  onChange={e => setGlucoseBeforeInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-base font-bold border focus:border-teal-400 focus:outline-none transition ${
                    isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                />
                {latestGlucose && (
                  <button
                    type="button"
                    onClick={() => setGlucoseBeforeInput(String(latestGlucose.value))}
                    title={isEn ? 'Use latest reading from diary' : 'Использовать последний замер из дневника'}
                    className="px-2.5 py-2 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/40 text-xs font-bold whitespace-nowrap hover:bg-teal-500/30 transition cursor-pointer"
                  >
                    {isEn ? `From diary (${latestGlucose.value})` : `Из дневника (${latestGlucose.value})`}
                  </button>
                )}
              </div>

              <div className={`text-[11px] mt-2 flex items-center gap-1.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                <Clock className="w-3 h-3 text-teal-400" />
                <span>
                  {latestGlucose
                    ? (isEn 
                        ? `Latest reading in diary: ${latestGlucose.value} mmol/L (${new Date(latestGlucose.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` 
                        : `Последний замер в дневнике: ${latestGlucose.value} ммоль/л (${new Date(latestGlucose.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`)
                    : (isEn ? 'No pre-workout reading logged' : 'Нет замера перед тренировкой')}
                </span>
              </div>
            </div>

            {/* Glucose After */}
            <div className={`p-4 rounded-2xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-extrabold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isEn ? 'Glucose After Workout' : 'Сахар после тренировки'}
                </span>
                <span className="text-[11px] font-bold text-teal-400">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g. 5.8"
                  value={glucoseAfterInput}
                  onChange={e => setGlucoseAfterInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-base font-bold border focus:border-teal-400 focus:outline-none transition ${
                    isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                />
              </div>

              {/* Glucose Delta Display */}
              {hasBothGlucose && glucoseDelta !== null && (
                <div className="mt-2 flex items-center justify-between pt-2 border-t border-slate-700/40 text-xs">
                  <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>{isEn ? 'Change:' : 'Динамика:'}</span>
                  <div className={`px-2 py-0.5 rounded-lg font-bold flex items-center gap-1 ${
                    glucoseDelta < 0
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : glucoseDelta > 0
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-slate-700 text-slate-300'
                  }`}>
                    {glucoseDelta < 0 ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />}
                    <span>{glucoseDelta > 0 ? `+${glucoseDelta}` : glucoseDelta} {isEn ? 'mmol/L' : 'ммоль/л'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ADA Guideline Notice if glucose dropped */}
          {hasBothGlucose && glucoseDelta !== null && glucoseDelta < -1.0 && (
            <div className={`p-3 rounded-2xl border text-xs flex items-start gap-2.5 ${
              isLight ? 'bg-blue-50 border-blue-200 text-blue-900' : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
            }`}>
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">{isEn ? 'Clinical Note:' : 'Клиническая справка:'}</span>{' '}
                {isEn 
                  ? 'Physical activity can lower glucose during and after exercise. In individuals using insulin or certain glucose-lowering agents, hypoglycemia risk may persist for several hours (Standards of Care in Diabetes, ADA).' 
                  : 'Физическая активность может снижать сахар крови во время и после нагрузки. У людей, использующих инсулин, повышенный риск гипогликемии может сохраняться в течение нескольких часов (стандарты ADA).'}
              </div>
            </div>
          )}

          {/* Workout Parameters Grid */}
          <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
          }`}>
            {/* Date */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Date' : 'Дата'}
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                }`}
              />
            </div>

            {/* Start Time */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Start Time' : 'Время начала'}
              </label>
              <input
                type="time"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                }`}
              />
            </div>

            {/* Duration */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Duration (min)' : 'Длительность (мин)'}
              </label>
              <input
                type="number"
                min="1"
                max="300"
                step="1"
                placeholder="30"
                value={durationInput}
                onChange={e => setDurationInput(e.target.value)}
                onBlur={() => {
                  const val = parseInt(durationInput, 10);
                  if (isNaN(val) || val < 1) {
                    setDurationInput('30');
                  } else if (val > 300) {
                    setDurationInput('300');
                  } else {
                    setDurationInput(String(val));
                  }
                }}
                className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none focus:border-teal-400 ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                }`}
              />
            </div>

            {/* Intensity */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Intensity' : 'Интенсивность'}
              </label>
              <select
                value={intensity}
                onChange={e => setIntensity(e.target.value as PraviloIntensity)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold border focus:outline-none ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                }`}
              >
                <option value="low">{isEn ? 'Low (Relaxation)' : 'Низкая (Релакс)'}</option>
                <option value="medium">{isEn ? 'Medium (Stretching)' : 'Средняя (Растяжка)'}</option>
                <option value="high">{isEn ? 'High (Functional)' : 'Высокая (Силовая)'}</option>
              </select>
            </div>

            {/* Quick Duration Buttons */}
            <div className="col-span-2 sm:col-span-4 flex items-center gap-1.5 pt-1 overflow-x-auto">
              <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Quick:' : 'Быстро:'}
              </span>
              {[15, 20, 30, 45, 60].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDurationInput(String(m))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    duration === m
                      ? 'bg-teal-500 text-slate-950 shadow-sm'
                      : (isLight ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-slate-800 text-slate-400 hover:text-white')
                  }`}
                >
                  {isEn ? `${m} min` : `${m} мин`}
                </button>
              ))}
            </div>
          </div>

          {/* Format & Instructor */}
          <div className={`p-3.5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
          }`}>
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Workout Format' : 'Формат тренировки'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'with_instructor', labelEn: 'With instructor', labelRu: 'С инструктором', icon: UserCheck },
                { id: 'individual', labelEn: 'Individual', labelRu: 'Индивидуально', icon: Activity },
                { id: 'group', labelEn: 'Group', labelRu: 'В группе', icon: Dumbbell },
                { id: 'solo', labelEn: 'Solo', labelRu: 'Самостоятельно', icon: Heart },
              ].map(f => {
                const isSelected = format === f.id;
                const Icon = f.icon;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFormat(f.id as PraviloFormat);
                      if (f.id === 'with_instructor') setInstructorPresent(true);
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
                      isSelected
                        ? 'bg-teal-500/20 border-teal-500 text-teal-300 shadow-sm'
                        : (isLight ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200')
                    }`}
                  >
                    <Icon className="w-4 h-4 text-teal-400 shrink-0" />
                    <span className="truncate">{isEn ? f.labelEn : f.labelRu}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mood & Well-Being Selector */}
          <div className={`p-3.5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
          }`}>
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'How do you feel?' : 'Как самочувствие?'}
            </label>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {[
                { id: 'excellent', labelEn: 'Excellent', labelRu: 'Отлично', emoji: '😄' },
                { id: 'good', labelEn: 'Good', labelRu: 'Хорошо', emoji: '🙂' },
                { id: 'normal', labelEn: 'Normal', labelRu: 'Нормально', emoji: '😐' },
                { id: 'not_good', labelEn: 'Not great', labelRu: 'Не очень', emoji: '😕' },
                { id: 'bad', labelEn: 'Poor', labelRu: 'Плохо', emoji: '😣' },
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id as PraviloMood)}
                  className={`py-2 px-1 rounded-xl text-center border cursor-pointer transition flex flex-col items-center gap-1 ${
                    mood === m.id
                      ? 'bg-teal-500/20 border-teal-500 text-teal-300 ring-1 ring-teal-500'
                      : (isLight ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 text-slate-400')
                  }`}
                >
                  <span className="text-xl sm:text-2xl">{m.emoji}</span>
                  <span className="text-[10px] sm:text-xs font-bold truncate max-w-full">
                    {isEn ? m.labelEn : m.labelRu}
                  </span>
                </button>
              ))}
            </div>

            {/* Symptom Checkboxes */}
            <div className="mt-3 pt-3 border-t border-slate-700/40">
              <span className={`block text-[11px] font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isEn ? 'Any discomfort symptoms?' : 'Есть симптомы дискомфорта?'}
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'dizziness', labelEn: 'Dizziness', labelRu: 'Головокружение' },
                  { key: 'weakness', labelEn: 'Weakness', labelRu: 'Слабость' },
                  { key: 'pain', labelEn: 'Pain', labelRu: 'Боль' },
                  { key: 'dyspnea', labelEn: 'Dyspnea', labelRu: 'Одышка' },
                  { key: 'palpitations', labelEn: 'Palpitations', labelRu: 'Сердцебиение' },
                ].map(s => {
                  const active = symptoms[s.key as keyof PraviloSymptoms];
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleSymptom(s.key as keyof PraviloSymptoms)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                          : (isLight ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 text-slate-400')
                      }`}
                    >
                      <div className={`w-3 h-3 rounded-sm border flex items-center justify-center ${active ? 'bg-rose-500 border-rose-400' : 'border-slate-500'}`}>
                        {active && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                      </div>
                      <span>{isEn ? s.labelEn : s.labelRu}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Estimated Energy & Notes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Calories Card */}
            <div className={`p-4 rounded-2xl border flex flex-col justify-between ${
              isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-amber-500/10 border-amber-500/30'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-500">
                  {isEn ? 'Energy Burned' : 'Расход энергии'}
                </span>
                <Flame className="w-4 h-4 text-amber-500" />
              </div>
              <div className="my-2">
                <div className="text-2xl font-black text-amber-400">
                  ~{estimatedCalories} <span className="text-sm font-bold">{isEn ? 'kcal' : 'ккал'}</span>
                </div>
                <div className="text-[11px] text-amber-300/80 font-medium mt-1">
                  {isEn 
                    ? 'ℹ️ Estimated calculation based on MET (not a clinical lab measurement).' 
                    : 'ℹ️ Ориентировочный расчёт на основе MET (не заменяет лабораторных данных).'}
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className={`md:col-span-2 p-3.5 rounded-2xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'
            }`}>
              <label className={`block text-xs font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn ? 'Workout / Exercise Notes' : 'Заметки о тренировке и упражнениях'}
              </label>
              <textarea
                rows={2}
                placeholder={isEn ? 'Well-being, exercises performed, stretch level...' : 'Самочувствие, выполненные упражнения, уровень натяжения...'}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className={`w-full p-2.5 rounded-xl text-xs font-medium border focus:outline-none ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                }`}
              />
            </div>
          </div>

          {/* Action Buttons: Save + AI Analysis */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleSaveWorkout}
              disabled={saveSuccess}
              className="w-full sm:flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-teal-500/25 hover:from-teal-400 hover:to-emerald-400 transition active:scale-98 cursor-pointer flex items-center justify-center gap-2"
            >
              {saveSuccess ? (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{isEn ? 'Saved to Diary!' : 'Сохранено в дневник!'}</span>
                </>
              ) : (
                <>
                  <Calendar className="w-4 h-4" />
                  <span>{isEn ? 'Save Workout to Diary' : 'Сохранить тренировку в дневник'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRequestAIAnalysis}
              disabled={aiLoading}
              className={`w-full sm:w-auto py-3 px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              {aiLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-teal-400" />
                  <span>{isEn ? 'Analyzing workout...' : 'Анализ тренировки...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>{isEn ? 'Analyze with Gemini AI' : 'Анализ тренировки через ИИ'}</span>
                </>
              )}
            </button>
          </div>

          {/* AI Analysis Result Display */}
          {aiAnalysisResult && (
            <div className={`p-4 rounded-2xl border ${
              isLight ? 'bg-teal-50/70 border-teal-200 text-teal-950' : 'bg-teal-950/30 border-teal-500/40 text-teal-100'
            }`}>
              <div className="flex items-center gap-2 font-bold text-sm mb-2 text-teal-400">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{isEn ? 'Workout Analysis from DiabaAI' : 'Анализ тренировки от DiabaAI'}</span>
              </div>
              <div className="text-xs leading-relaxed whitespace-pre-line">
                {aiAnalysisResult}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TRENDS & CHARTS */}
      {activeTab === 'trends' && (
        <div className="mt-4 space-y-4">
          {/* Summary Stats Cards */}
          {stats ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
                <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'Workouts' : 'Тренировок'}
                </span>
                <div className="text-2xl font-black mt-1 text-teal-400">{stats.count}</div>
                <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                  {isEn ? 'in diary' : 'в дневнике'}
                </span>
              </div>

              <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
                <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'Avg Duration' : 'Ср. длительность'}
                </span>
                <div className="text-2xl font-black mt-1 text-sky-400">
                  {stats.avgDuration} <span className="text-xs">{isEn ? 'min' : 'мин'}</span>
                </div>
                <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                  {isEn ? 'per session' : 'за сессию'}
                </span>
              </div>

              <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
                <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'Glucose Before / After' : 'Сахар До / После'}
                </span>
                <div className="text-sm font-black mt-1.5 flex items-center gap-1">
                  <span className="text-slate-300">{stats.avgBefore || '—'}</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="text-teal-400">{stats.avgAfter || '—'}</span>
                </div>
                <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                  {isEn ? 'mmol/L' : 'ммоль/л'}
                </span>
              </div>

              <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
                <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'Avg Change' : 'Ср. изменение'}
                </span>
                <div className={`text-2xl font-black mt-1 ${
                  stats.avgDelta && stats.avgDelta.startsWith('-') ? 'text-emerald-400' : 'text-amber-400'
                }`}>
                  {stats.avgDelta || '—'} <span className="text-xs">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                </div>
                <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                  {isEn ? 'change' : 'динамика'}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl border border-dashed border-slate-700 text-xs text-slate-400">
              {isEn 
                ? 'No saved workouts yet. Log your first workout to view trends!' 
                : 'Пока нет сохранённых тренировок. Запишите первую тренировку, чтобы увидеть тренды!'}
            </div>
          )}

          {/* Disclaimer for Statistics */}
          <div className={`p-3 rounded-2xl border text-[11px] flex items-center gap-2 ${
            isLight ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}>
            <Info className="w-4 h-4 text-teal-400 shrink-0" />
            <span>
              {isEn 
                ? 'Average figures summarize your personal logs and do not constitute a medical prognosis.' 
                : 'Усреднённые показатели отражают ваш личный опыт и не являются медицинским прогнозом.'}
            </span>
          </div>

          {/* Chart */}
          <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
                {isEn ? 'Glucose & Pravilo Workouts (Dynamics)' : 'Динамика сахара при тренировках на ПравИло'}
              </span>
              <div className="flex items-center gap-3 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                    {isEn ? 'Before workout' : 'До тренировки'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-teal-400" />
                  <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                    {isEn ? 'After workout' : 'После тренировки'}
                  </span>
                </div>
              </div>
            </div>

            {chartData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#e2e8f0' : '#1e293b'} />
                    <XAxis dataKey="label" stroke={isLight ? '#64748b' : '#94a3b8'} fontSize={10} />
                    <YAxis stroke={isLight ? '#64748b' : '#94a3b8'} fontSize={10} domain={[3, 14]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isLight ? '#ffffff' : '#0f172a',
                        borderColor: isLight ? '#cbd5e1' : '#334155',
                        borderRadius: '0.75rem',
                        fontSize: '11px'
                      }}
                    />
                    <ReferenceLine y={4.0} stroke="#22c55e" strokeDasharray="3 3" strokeOpacity={0.6} />
                    <ReferenceLine y={7.8} stroke="#22c55e" strokeDasharray="3 3" strokeOpacity={0.6} />
                    <Line type="monotone" dataKey={beforeLegendKey} stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                    <Line type="monotone" dataKey={afterLegendKey} stroke="#14b8a6" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-40 flex items-center justify-center text-xs text-slate-500">
                {isEn ? 'Log pre- and post-workout glucose to display chart' : 'Зафиксируйте сахар до и после тренировки для построения графика'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: WORKOUTS HISTORY / CALENDAR */}
      {activeTab === 'history' && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {isEn ? `Saved Workouts (${workouts.length})` : `Сохранённые тренировки (${workouts.length})`}
            </span>
            {workouts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(isEn ? 'Clear all Pravilo workout history?' : 'Очистить всю историю тренировок на ПравИло?')) {
                    saveWorkouts([]);
                  }
                }}
                className="text-[11px] text-rose-400 hover:underline cursor-pointer"
              >
                {isEn ? 'Clear' : 'Очистить'}
              </button>
            )}
          </div>

          {workouts.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-slate-700 text-xs text-slate-400">
              {isEn 
                ? "No workouts recorded yet. Head over to 'Log Workout' tab!" 
                : "Тренировок пока нет. Перейдите во вкладку «Запись тренировки»!"}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {workouts.map(w => {
                const diff = typeof w.glucoseBefore === 'number' && typeof w.glucoseAfter === 'number'
                  ? parseFloat((w.glucoseAfter - w.glucoseBefore).toFixed(1))
                  : null;

                const intensityLabelRu = w.intensity === 'high' ? 'Высокая' : w.intensity === 'medium' ? 'Средняя' : 'Низкая';

                return (
                  <div
                    key={w.id}
                    className={`p-3.5 rounded-2xl border transition ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold text-xs">
                          {isEn ? `${w.duration}m` : `${w.duration}м`}
                        </div>
                        <div>
                          <div className="text-xs font-bold flex items-center gap-1.5">
                            <span>{w.date}</span>
                            <span className="text-slate-500">•</span>
                            <span>{w.startTime}</span>
                            {w.instructorPresent && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] bg-teal-500/20 text-teal-300 font-medium">
                                {isEn ? 'Instructor' : 'Инструктор'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {isEn ? 'Intensity' : 'Интенсивность'}: {isEn ? (w.intensity === 'high' ? 'High' : w.intensity === 'medium' ? 'Medium' : 'Low') : intensityLabelRu} · ~{w.caloriesEstimated || 0} {isEn ? 'kcal' : 'ккал'}
                          </div>
                        </div>
                      </div>

                      {/* Glycemia Badge */}
                      <div className="text-right">
                        {typeof w.glucoseBefore === 'number' || typeof w.glucoseAfter === 'number' ? (
                          <div className="text-xs font-bold flex items-center gap-1 justify-end">
                            <span className="text-amber-400">{w.glucoseBefore ?? '—'}</span>
                            <ArrowRight className="w-3 h-3 text-slate-500" />
                            <span className="text-teal-400">{w.glucoseAfter ?? '—'}</span>
                            <span className="text-[10px] text-slate-400 font-normal">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500">{isEn ? 'No readings' : 'Без замеров'}</span>
                        )}

                        {diff !== null && (
                          <span className={`text-[10px] font-bold block ${
                            diff < 0 ? 'text-emerald-400' : diff > 0 ? 'text-amber-400' : 'text-slate-400'
                          }`}>
                            {diff > 0 ? `+${diff}` : diff} {isEn ? 'mmol/L' : 'ммоль/л'}
                          </span>
                        )}
                      </div>
                    </div>

                    {w.notes && (
                      <p className={`text-[11px] mt-2 pt-2 border-t ${
                        isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-300'
                      }`}>
                        {w.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AI COACH («WHAT MY BODY SHOWS?») */}
      {activeTab === 'coach' && (
        <div className="mt-4 space-y-4">
          <div className={`p-4 rounded-2xl border ${
            isLight ? 'bg-teal-50 border-teal-200 text-teal-950' : 'bg-teal-950/20 border-teal-500/30 text-teal-200'
          }`}>
            <div className="flex items-center gap-2 font-bold text-sm mb-1 text-teal-400">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{isEn ? "AI Analyst: 'What My Body Shows?'" : "ИИ-аналитик «Что показывает тело?»"}</span>
            </div>
            <p className="text-xs leading-relaxed">
              {isEn 
                ? 'Ask the AI Coach a question. Insights are computed strictly from your personal workout and glycemia diary.' 
                : 'Задайте вопрос ИИ-тренеру. Ответ формируется строго на основе вашего личного дневника тренировок и гликемии.'}
            </p>
          </div>

          {/* Quick Preset Buttons */}
          <div>
            <span className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Quick Questions for Analysis:' : 'Быстрые вопросы для анализа:'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(isEn ? [
                'How does Pravilo affect my blood sugar?',
                'What time of day do I usually work out best?',
                'How has glucose changed after workouts over the past month?',
                'Were there any instances of significant glucose drops post-workout?',
                'How has my activity changed over the past month?'
              ] : [
                'Как ПравИло влияет на мой сахар крови?',
                'В какое время суток тренировки проходят лучше всего?',
                'Как менялся сахар после занятий за последний месяц?',
                'Были ли сильные падения сахара после тренировок?',
                'Как изменилась моя активность за последний месяц?'
              ]).map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setCoachQuestion(q);
                    handleAskCoach(q);
                  }}
                  disabled={coachLoading}
                  className={`p-3 rounded-xl border text-left text-xs font-semibold transition cursor-pointer flex items-center justify-between gap-2 ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/70 text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{q}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Custom Question Form */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder={isEn ? 'Or ask your own question about workouts...' : 'Или задайте свой вопрос о тренировках...'}
              value={coachQuestion}
              onChange={e => setCoachQuestion(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAskCoach()}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border focus:outline-none ${
                isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
              }`}
            />
            <button
              type="button"
              onClick={() => handleAskCoach()}
              disabled={coachLoading || !coachQuestion.trim()}
              className="px-4 py-2.5 rounded-xl bg-teal-500 text-slate-950 font-bold text-xs hover:bg-teal-400 transition cursor-pointer disabled:opacity-50 shrink-0 flex items-center gap-1.5"
            >
              {coachLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isEn ? 'Ask Coach' : 'Спросить тренера'}</span>
            </button>
          </div>

          {/* AI Coach Answer */}
          {coachAnswer && (
            <div className={`p-4 rounded-2xl border transition ${
              isLight ? 'bg-white border-teal-300 shadow-md text-slate-900' : 'bg-slate-900 border-teal-500/50 shadow-xl text-slate-100'
            }`}>
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-teal-400 mb-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{isEn ? 'AI Coach Response:' : 'Ответ ИИ-тренера:'}</span>
              </div>
              <div className="text-xs leading-relaxed whitespace-pre-line space-y-2">
                {coachAnswer}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: COMPREHENSIVE INFO & SAFETY GUIDE */}
      {activeTab === 'info' && (
        <div className="mt-4 space-y-4 text-xs leading-relaxed">
          {/* Definition */}
          <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
            <h3 className="text-sm font-bold text-teal-400 mb-2 flex items-center gap-2">
              <Activity className="w-4 h-4" />
              <span>{isEn ? 'What is the Pravilo Trainer?' : 'Что такое тренажёр ПравИло?'}</span>
            </h3>
            <p>
              {isEn 
                ? 'Pravilo is a specialized trainer with a system of straps/ropes, pulleys, and fixation points used for graded decompression and stretching exercises.' 
                : 'ПравИло — это специализированный тренажёр с системой ремней, тросов, блоков и фиксаторов, предназначенный для дозированного растяжения (тракции) и декомпрессии под собственным весом или с отягощениями.'}
            </p>
            <p className="mt-2">
              {isEn 
                ? 'Depending on the method and fitness level, exercises can be performed prone, supine, or in various suspended postures. Tension load should be increased gradually and strictly individually, especially for beginners.' 
                : 'В зависимости от методики и уровня подготовки, упражнения выполняются лежа лицом вниз, на спине или в различных подвесных положениях. Нагрузка увеличивается постепенно и строго индивидуально, особенно для начинающих.'}
            </p>
          </div>

          {/* Neutral Goals */}
          <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
            <h3 className="text-sm font-bold text-teal-400 mb-2">
              {isEn ? 'Potential Session Goals:' : 'Возможные цели и задачи занятий:'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold">
              {(isEn ? [
                '• Stretching & Decompression',
                '• Joint Mobility',
                '• Flexibility Training',
                '• Physical Conditioning',
                '• Coordination & Posture',
                '• Relaxation & Stress Relief',
                '• Muscle Engagement',
                '• Overall Well-being'
              ] : [
                '• Растяжка и декомпрессия',
                '• Подвижность суставов',
                '• Тренировка гибкости',
                '• Общая физическая форма',
                '• Координация и осанка',
                '• Расслабление и снятие стресса',
                '• Включение глубоких мышц',
                '• Общее самочувствие'
              ]).map(item => (
                <div key={item} className={`p-2 rounded-xl border ${
                  isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900/60 border-slate-800 text-slate-300'
                }`}>
                  {item}
                </div>
              ))}
            </div>
          </div>

          {/* STRICT MEDICAL BOUNDARIES: What Pravilo does NOT do */}
          <div className={`p-4 rounded-2xl border ${
            isLight ? 'bg-rose-50 border-rose-200 text-rose-950' : 'bg-rose-950/20 border-rose-500/40 text-rose-200'
          }`}>
            <h3 className="text-sm font-bold text-rose-400 mb-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              <span>{isEn ? 'Important: DiabaAI makes no medical claims' : 'Важно: DiabaAI не дает необоснованных медицинских обещаний'}</span>
            </h3>
            <div className="space-y-1.5 text-xs">
              <p>
                {isEn 
                  ? 'Even if commercial sites make bold claims, DiabaAI strictly adheres to evidence-based standards:' 
                  : 'Даже если в рекламе встречаются громкие обещания, DiabaAI строго придерживается доказательных стандартов:'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px] font-semibold text-rose-300">
                <div>{isEn ? "❌ 'Cures diabetes'" : '❌ «Лечит диабет»'}</div>
                <div>{isEn ? "❌ 'Cures spine diseases'" : '❌ «Лечит заболевания позвоночника»'}</div>
                <div>{isEn ? "❌ 'Replaces medications for lowering glucose'" : '❌ «Заменяет сахароснижающие препараты»'}</div>
                <div>{isEn ? "❌ 'Eliminates spinal disc herniations'" : '❌ «Избавляет от грыж межпозвонковых дисков»'}</div>
                <div>{isEn ? "❌ 'Replaces prescription drugs or insulin'" : '❌ «Заменяет назначенные врачом лекарства или инсулин»'}</div>
                <div>{isEn ? "❌ 'Flushes toxins'" : '❌ «Выводит шлаки и токсины»'}</div>
              </div>
              <p className="pt-2 text-[11px]">
                {isEn 
                  ? 'Pravilo is a form of physical activity and stretching. It is not a clinical treatment for diabetes or systemic pathology.' 
                  : 'ПравИло — это форма физической активности и растяжки, а не метод клинического лечения сахарного диабета или системных патологий.'}
              </p>
            </div>
          </div>

          {/* Contraindications */}
          <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#14202d] border-slate-800'}`}>
            <h3 className="text-sm font-bold text-amber-400 mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span>{isEn ? 'Medical Restrictions & Contraindications' : 'Медицинские ограничения и противопоказания'}</span>
            </h3>
            <p className="mb-2">
              {isEn 
                ? 'If you have any of the following conditions, exercising on Pravilo strictly requires prior physician consultation:' 
                : 'При наличии следующих состояний занятия на тренажёре ПравИло строго требуют предварительной консультации врача:'}
            </p>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300">
              <li>{isEn ? 'Cardiovascular disease, uncontrolled arterial hypertension' : 'Сердечно-сосудистые заболевания, неконтролируемая артериальная гипертензия'}</li>
              <li>{isEn ? 'Acute cerebrovascular incidents, history of myocardial infarction' : 'Острые нарушения мозгового кровообращения, перенесённый инфаркт миокарда'}</li>
              <li>{isEn ? 'Thrombophlebitis and deep vein thrombosis' : 'Тромбофлебит и тромбозы глубоких вен'}</li>
              <li>{isEn ? 'Epilepsy and seizure disorders' : 'Эпилепсия и судорожная готовность'}</li>
              <li>{isEn ? 'Pregnancy at any stage' : 'Беременность на любых сроках'}</li>
              <li>{isEn ? 'Severe spinal pathologies, acute pain episodes, vertebral instability' : 'Тяжёлые патологии позвоночника, острый болевой синдром, нестабильность позвонков'}</li>
              <li>{isEn ? 'Early postoperative recovery period' : 'Ранний послеоперационный период'}</li>
              <li>{isEn ? 'Proliferative diabetic retinopathy (risk from elevated intraocular pressure)' : 'Пролиферативная диабетическая ретинопатия (риск от повышения внутриглазного давления)'}</li>
            </ul>
          </div>

          {/* Diabetes Safety Summary */}
          <div className={`p-4 rounded-2xl border ${
            isLight ? 'bg-teal-50 border-teal-200 text-teal-950' : 'bg-teal-950/20 border-teal-500/30 text-teal-200'
          }`}>
            <h3 className="text-sm font-bold text-teal-400 mb-2">
              {isEn ? 'Diabetes Safety Guidelines for Exercise (ADA 2026):' : 'Безопасность при диабете при физической активности (ADA 2026):'}
            </h3>
            <div className="space-y-2 text-[11px]">
              <p>• <strong>{isEn ? 'Before workout:' : 'До тренировки:'}</strong> {isEn ? 'check glucose. If < 5.0 mmol/L before starting, consume 1 Bread Unit (10-12g) of fast carbs.' : 'проверьте уровень сахара. Если он < 5.0 ммоль/л перед началом, примите 1 ХЕ (10–12 г) быстрых углеводов.'}</p>
              <p>• <strong>{isEn ? 'Rapid carbs:' : 'Быстрые углеводы:'}</strong> {isEn ? 'always have fruit juice, dextrose, or glucose tablets nearby.' : 'держите под рукой сок, таблетки декстрозы или сладкую воду.'}</p>
              <p>• <strong>{isEn ? 'After workout:' : 'После тренировки:'}</strong> {isEn ? 'log your glucose. Beware of delayed post-exercise hypoglycemia 4–8 hours later.' : 'зафиксируйте сахар. Помните о риске отсроченной ночной гипогликемии через 4–8 часов.'}</p>
              <p className="font-bold text-teal-300">
                • <strong>{isEn ? 'Insulin:' : 'Инсулин:'}</strong> {isEn ? 'DiabaAI does not prescribe insulin doses. Any dose adjustments must be agreed upon with your endocrinologist.' : 'DiabaAI не назначает дозы инсулина. Любые изменения схем введения должны согласовываться с вашим лечащим врачом.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
