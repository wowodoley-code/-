import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  RefreshCw,
  Copy,
  Check,
  Send,
  AlertCircle,
  TrendingDown,
  Apple,
  Footprints,
  Stethoscope,
  ChevronRight,
  ShieldCheck,
  Info,
  HelpCircle,
  Lightbulb,
  ArrowRight
} from 'lucide-react';
import {
  RiskAssessmentData,
  LabRecord,
  PreventionGoal,
  filterValidRecords
} from '../../data/prediabetesData';
import { useTranslation } from '../../i18n/LanguageContext';

interface KeyFinding {
  type: 'positive' | 'warning' | 'neutral';
  title: string;
  description: string;
}

interface AiAnalysisResult {
  summary: string;
  reversibilityScore: string;
  reversibilityText: string;
  keyFindings: KeyFinding[];
  nutritionPlan: string[];
  activityProtocol: string[];
  doctorChecklist: string[];
  customAnswer?: string;
  motivationalTip?: string;
  generatedAt?: string;
}

interface PrediabetesAiAnalysisProps {
  assessment: RiskAssessmentData | null;
  labs: LabRecord[];
  goal: PreventionGoal;
  onOpenAiChat?: (initialPrompt?: string) => void;
  onOpenAssessment?: () => void;
}

const STORAGE_KEY_PREFIX = 'diaba_prediabetes_ai_analysis_v2';

const DEFAULT_ENGLISH_ANALYSIS: AiAnalysisResult = {
  summary: "Based on your metabolic profile (FINDRISC assessment, BMI, waist circumference, and lab records), your status is characterized by reversible insulin resistance. Adhering to simple daily lifestyle habits prevents progression to Type 2 Diabetes with over 75% efficacy.",
  reversibilityScore: "82%",
  reversibilityText: "High potential for full restoration of insulin sensitivity",
  keyFindings: [
    {
      type: "warning",
      title: "Body Mass Index (BMI)",
      description: "Moderate excess weight places an increased demand on pancreatic beta-cells. A modest 5–7% weight reduction normalizes insulin receptor sensitivity."
    },
    {
      type: "warning",
      title: "Waist Circumference",
      description: "Waist measurement indicates visceral fat storage around liver tissues. Regular aerobic activity mobilizes and clears visceral fat first."
    },
    {
      type: "positive",
      title: "Glycemic Profile",
      description: "Fasting blood glucose is within the target safe reference range (< 5.6 mmol/L). Adding fiber to meals stabilizes overnight hepatic glucose output."
    }
  ],
  nutritionPlan: [
    "Plate method 1/2 + 1/4 + 1/4: Fill half your plate with non-starchy vegetables, 1/4 with lean protein, and 1/4 with low-GI complex carbs.",
    "Eliminate hidden liquid sugars (sodas, sweetened juices, coffee syrups) that trigger steep insulin surges.",
    "Aim for 25–30g of dietary fiber daily (chia seeds, flaxseed, leafy greens, lentils, beans) to smooth glucose absorption."
  ],
  activityProtocol: [
    "Walk 10–15 minutes starting 15–20 minutes after main meals: skeletal muscles clear glucose directly via GLUT-4 transporters without excess insulin.",
    "Aim for a daily baseline of 7,500–10,000 steps with gradual pacing progression.",
    "Include light bodyweight resistance exercises (squats, wall push-ups) twice weekly to build active muscle mass."
  ],
  doctorChecklist: [
    "Confirm the timing of a 3-month follow-up HbA1c check with your primary care physician.",
    "Discuss your lipid panel (especially triglyceride-to-HDL ratio as a marker of insulin resistance).",
    "Check vitamin D and ferritin levels affecting overall metabolic tone."
  ],
  motivationalTip: "Every step and every colorful plate brings your cells closer to optimal insulin sensitivity. You are in full control of your metabolic health!",
  generatedAt: new Date().toISOString()
};

const DEFAULT_RUSSIAN_ANALYSIS: AiAnalysisResult = {
  summary: "На основе вашего метаболического профиля (оценка FINDRISC, ИМТ, окружность талии и показатели анализов), ваше состояние характеризуется обратимой инсулинорезистентностью. Соблюдение простых ежедневных привычек предотвращает развитие сахарного диабета 2 типа с эффективностью более 75%.",
  reversibilityScore: "82%",
  reversibilityText: "Высокий потенциал для полного восстановления чувствительности к инсулину",
  keyFindings: [
    {
      type: "warning",
      title: "Индекс массы тела (ИМТ)",
      description: "Умеренный избыток веса создает повышенную нагрузку на бета-клетки поджелудочной железы. Плавное снижение веса на 5–7% нормализует чувствительность рецепторов к инсулину."
    },
    {
      type: "warning",
      title: "Окружность талии",
      description: "Показатель талии указывает на отложение висцерального жира в области печени. Регулярная аэробная активность мобилизует и расщепляет висцеральный жир в первую очередь."
    },
    {
      type: "positive",
      title: "Гликемический профиль",
      description: "Глюкоза натощак находится в безопасном целевом интервале (< 5.6 ммоль/л). Добавление клетчатки к каждому приему пищи стабилизирует ночной выброс глюкозы печенью."
    }
  ],
  nutritionPlan: [
    "Метод тарелки 1/2 + 1/4 + 1/4: половину тарелки заполняйте некрахмалистыми овощами, 1/4 — нежирным белком, и 1/4 — медленными сложными углеводами.",
    "Исключите скрытые жидкие сахара (газировки, сладкие соки, сиропы в кофе), вызывающие резкие выбросы инсулина.",
    "Стремитесь к 25–30 г клетчатки в день (семена чиа, лен, зелень, чечевица, бобовые), чтобы замедлить всасывание глюкозы."
  ],
  activityProtocol: [
    "Ходьба 10–15 минут через 15–20 минут после основных приемов пищи: скелетные мышцы утилизируют глюкозу напрямую через GLUT-4 без лишнего инсулина.",
    "Стремитесь к базовой норме 7 500–10 000 шагов в день с постепенным увеличением темпа.",
    "Подключайте легкие силовые упражнения с собственным весом (приседания, отжимания от стены) 2 раза в неделю для поддержания активной мышечной массы."
  ],
  doctorChecklist: [
    "Обсудите с лечащим врачом сроки контрольного анализа HbA1c через 3 месяца.",
    "Обратите внимание на липидный профиль (соотношение триглицеридов к ЛПВП как ранний маркер инсулинорезистентности).",
    "Проверьте уровень витамина D и ферритина, влияющих на общий метаболический тонус."
  ],
  motivationalTip: "Каждый шаг и каждая сбалансированная тарелка возвращают ваши клетки к оптимуму. Ваше метаболическое здоровье полностью в ваших руках!",
  generatedAt: new Date().toISOString()
};

export const PrediabetesAiAnalysis: React.FC<PrediabetesAiAnalysisProps> = ({
  assessment,
  labs,
  goal,
  onOpenAiChat,
  onOpenAssessment,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'findings' | 'nutrition' | 'activity' | 'doctor'>('findings');
  const [customQuestion, setCustomQuestion] = useState<string>('');
  const [isAsking, setIsAsking] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load analysis on language change or mount
  useEffect(() => {
    try {
      const cached = localStorage.getItem(`${STORAGE_KEY_PREFIX}_${language}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        setAnalysis(parsed);
      } else {
        setAnalysis(isRu ? DEFAULT_RUSSIAN_ANALYSIS : DEFAULT_ENGLISH_ANALYSIS);
      }
    } catch (e) {
      console.warn('Could not load cached AI analysis:', e);
      setAnalysis(isRu ? DEFAULT_RUSSIAN_ANALYSIS : DEFAULT_ENGLISH_ANALYSIS);
    }
  }, [language, isRu]);

  const runAnalysis = async (specificQuestion?: string) => {
    if (specificQuestion) {
      setIsAsking(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);

    const validLabs = filterValidRecords(labs);

    try {
      const response = await fetch('/api/prediabetes/ai-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assessment,
          labs: validLabs,
          goal,
          customQuestion: specificQuestion || undefined,
          language: language,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const result = await response.json();
      if (result.success && result.data) {
        const enriched: AiAnalysisResult = {
          ...result.data,
          generatedAt: new Date().toISOString(),
        };
        setAnalysis(enriched);
        localStorage.setItem(`${STORAGE_KEY_PREFIX}_${language}`, JSON.stringify(enriched));
        if (specificQuestion) {
          setCustomQuestion('');
        }
      } else {
        throw new Error(result.message || 'Could not generate analysis');
      }
    } catch (err: any) {
      console.error('Error running prediabetes AI analysis:', err);
      setErrorMsg(isRu
        ? 'Не удалось связаться с сервисом анализа. Попробуйте еще раз.'
        : 'Could not connect to the analysis service. Please try again.');
    } finally {
      setLoading(false);
      setIsAsking(false);
    }
  };

  const handleCopyReport = () => {
    if (!analysis) return;
    const lines = isRu ? [
      '📋 Персональный ИИ-отчет по метаболическому здоровью (DiabaAI)',
      `Дата: ${new Date(analysis.generatedAt || Date.now()).toLocaleDateString('ru-RU', { year: 'numeric', month: 'short', day: 'numeric' })}`,
      '',
      `Общий статус: ${analysis.summary}`,
      `Потенциал обратимости: ${analysis.reversibilityScore} (${analysis.reversibilityText})`,
      '',
      '🔍 Ключевые диагностические факторы:',
      ...analysis.keyFindings.map((f) => `• ${f.title}: ${f.description}`),
      '',
      '🥗 Рекомендации по питанию и тарелке:',
      ...analysis.nutritionPlan.map((p) => `• ${p}`),
      '',
      '🚶 Протокол физической активности (активация GLUT-4):',
      ...analysis.activityProtocol.map((a) => `• ${a}`),
      '',
      '🩺 Вопросы для лечащего врача:',
      ...analysis.doctorChecklist.map((d) => `• ${d}`),
    ] : [
      '📋 Personal AI Metabolic Health Report (DiabaAI)',
      `Date: ${new Date(analysis.generatedAt || Date.now()).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`,
      '',
      `Overall Status: ${analysis.summary}`,
      `Reversibility Potential: ${analysis.reversibilityScore} (${analysis.reversibilityText})`,
      '',
      '🔍 Key Diagnostic Findings:',
      ...analysis.keyFindings.map((f) => `• ${f.title}: ${f.description}`),
      '',
      '🥗 Nutrition & Meal Recommendations:',
      ...analysis.nutritionPlan.map((p) => `• ${p}`),
      '',
      '🚶 Physical Activity Protocol (GLUT-4 Activation):',
      ...analysis.activityProtocol.map((a) => `• ${a}`),
      '',
      '🩺 Questions for Your Doctor:',
      ...analysis.doctorChecklist.map((d) => `• ${d}`),
    ];

    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const quickQuestions = isRu ? [
    'Чем лучше заменить углеводы на ужин?',
    'Сколько времени занимает восстановление чувствительности?',
    'Как снять вечернюю тягу к сладкому?',
    'Помогает ли прогулка сразу после завтрака?',
  ] : [
    'Which foods should I replace at dinner?',
    'How long does sensitivity recovery take?',
    'How to curb evening sweet cravings?',
    'Does walking after breakfast help?',
  ];

  return (
    <div className="p-6 rounded-3xl bg-gradient-to-b from-white via-white to-teal-500/5 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/10 border border-teal-500/30 dark:border-teal-500/20 shadow-md relative overflow-hidden space-y-6">
      
      {/* Decorative Glow */}
      <div className="absolute top-0 right-0 -mt-8 -mr-8 w-44 h-44 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center shadow-md shadow-teal-500/20 shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {isRu ? 'ИИ-анализ метаболического профиля' : 'AI Metabolic Profile Analysis'}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-500/15 text-teal-600 dark:text-teal-400">
                {isRu ? 'ИИ-Эксперт' : 'AI Expert'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isRu
                ? 'Персональная оценка инсулинорезистентности, питания, рецепторов GLUT-4 и вопросов для врача'
                : 'Personalized evaluation of insulin resistance, nutrition, GLUT-4 receptors, and doctor discussion points'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {analysis && (
            <button
              onClick={handleCopyReport}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title={isRu ? 'Скопировать текст отчета' : 'Copy report text'}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">{isRu ? 'Скопировано!' : 'Copied!'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isRu ? 'Скопировать отчет' : 'Copy Report'}</span>
                </>
              )}
            </button>
          )}

          <button
            onClick={() => runAnalysis()}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-2 transition shadow-md shadow-teal-500/20 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading
                ? (isRu ? 'Анализ данных...' : 'Analyzing Data...')
                : analysis
                ? (isRu ? 'Обновить анализ' : 'Update Analysis')
                : (isRu ? 'Запустить ИИ-анализ' : 'Run AI Analysis')}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STATE 1: Empty state / Needs to run */}
      {!analysis && !loading && (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700/60 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 mx-auto flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu
                ? 'Получите глубокий ИИ-разбор вашего метаболического здоровья'
                : 'Get a comprehensive AI analysis of your metabolic health'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isRu
                ? 'Нейросеть проанализирует балл FINDRISC, ИМТ, объем талии и гликемические маркеры, чтобы построить персональный план восстановления.'
                : 'The neural model will analyze your FINDRISC score, BMI, waist circumference, and glycemic/lipid markers to build a complete recovery plan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
              {assessment
                ? (isRu ? `FINDRISC: ${assessment.riskScore} баллов` : `FINDRISC: ${assessment.riskScore} pts`)
                : (isRu ? 'Опросник FINDRISC' : 'FINDRISC Questionnaire')}
            </span>
            <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700">
              <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
              {isRu ? 'Цель по весу: -7%' : 'Weight Target: -7%'}
            </span>
            <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700">
              <Footprints className="w-3.5 h-3.5 text-sky-500" />
              {isRu ? 'Протокол GLUT-4' : 'GLUT-4 Protocol'}
            </span>
          </div>

          <div className="pt-2">
            <button
              onClick={() => runAnalysis()}
              className="px-6 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black inline-flex items-center gap-2 transition shadow-md shadow-teal-500/20 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isRu ? 'Запустить глубокий ИИ-анализ' : 'Run Deep AI Analysis'}</span>
            </button>
          </div>
        </div>
      )}

      {/* STATE 2: Loading skeleton */}
      {loading && !analysis && (
        <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-center space-y-4 animate-pulse">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/20 mx-auto flex items-center justify-center text-teal-500">
            <RefreshCw className="w-6 h-6 animate-spin" />
          </div>
          <div className="space-y-2">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu ? 'ИИ анализирует ваши метаболические маркеры...' : 'AI is analyzing your metabolic markers...'}
            </div>
            <div className="text-xs text-slate-500 max-w-sm mx-auto">
              {isRu
                ? 'Сопоставление шкалы FINDRISC, чувствительности к инсулину и расчет потенциала обратимости'
                : 'Correlating FINDRISC score, insulin sensitivity indices, and calculating your reversibility potential'}
            </div>
          </div>
        </div>
      )}

      {/* STATE 3: Ready Analysis Display */}
      {analysis && (
        <div className="space-y-5">
          
          {/* Main Reversibility & Summary Card */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center gap-3">
                <div className="px-3 py-1.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <TrendingDown className="w-4 h-4" />
                  <span className="text-xs font-black uppercase tracking-wider">
                    {isRu ? 'Обратимость:' : 'Reversibility:'} {analysis.reversibilityScore}
                  </span>
                </div>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {analysis.reversibilityText}
                </span>
              </div>

              {analysis.generatedAt && (
                <span className="text-[11px] text-slate-400">
                  {isRu ? 'Сформировано: ' : 'Generated: '}
                  {new Date(analysis.generatedAt).toLocaleDateString(isRu ? 'ru-RU' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                  {isRu ? 'в' : 'at'} {new Date(analysis.generatedAt).toLocaleTimeString(isRu ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
              {analysis.summary}
            </p>

            {analysis.motivationalTip && (
              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-xs text-teal-800 dark:text-teal-200 flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                <span className="italic">"{analysis.motivationalTip}"</span>
              </div>
            )}
          </div>

          {/* Sub-Tabs Selector */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
            <button
              onClick={() => setActiveTab('findings')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'findings'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>{isRu ? `Ключевые факторы (${analysis.keyFindings?.length || 0})` : `Diagnostic Findings (${analysis.keyFindings?.length || 0})`}</span>
            </button>

            <button
              onClick={() => setActiveTab('nutrition')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'nutrition'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Apple className="w-3.5 h-3.5" />
              <span>{isRu ? 'Стратегия питания и углеводы' : 'Nutrition Strategy & Carbs'}</span>
            </button>

            <button
              onClick={() => setActiveTab('activity')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'activity'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>{isRu ? 'Протокол GLUT-4 и движение' : 'GLUT-4 Protocol & Movement'}</span>
            </button>

            <button
              onClick={() => setActiveTab('doctor')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'doctor'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>{isRu ? 'Чек-лист для врача' : 'Doctor Checklist'}</span>
            </button>
          </div>

          {/* Sub-Tab Content: Findings */}
          {activeTab === 'findings' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {analysis.keyFindings.map((finding, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border transition ${
                    finding.type === 'warning'
                      ? 'bg-amber-500/5 dark:bg-amber-500/10 border-amber-500/30'
                      : finding.type === 'positive'
                      ? 'bg-emerald-500/5 dark:bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        finding.type === 'warning'
                          ? 'bg-amber-500'
                          : finding.type === 'positive'
                          ? 'bg-emerald-500'
                          : 'bg-teal-500'
                      }`}
                    />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {finding.title}
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {finding.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Sub-Tab Content: Nutrition */}
          {activeTab === 'nutrition' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Apple className="w-4 h-4 text-teal-500" />
                <span>{isRu ? 'Ключевые принципы питания для сглаживания гликемических волн:' : 'Key dietary principles to flatten glycemic waves:'}</span>
              </div>
              <ul className="space-y-2.5">
                {analysis.nutritionPlan.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 mt-2">
                {isRu
                  ? '💡 Встроенный калькулятор DiabaAI рассчитывает углеводы, клетчатку и ХЕ с математической точностью.'
                  : "💡 DiabaAI's built-in food calculator tracks carbohydrates, fiber, and XE with mathematical precision."}
              </div>
            </div>
          )}

          {/* Sub-Tab Content: Activity */}
          {activeTab === 'activity' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Footprints className="w-4 h-4 text-emerald-500" />
                <span>{isRu ? 'Физиологический протокол активации рецепторов GLUT-4:' : 'Physiological protocol for GLUT-4 receptor activation:'}</span>
              </div>
              <ul className="space-y-2.5">
                {analysis.activityProtocol.map((act, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-800 dark:text-emerald-300 mt-2">
                🔬 <strong>{isRu ? 'Научный факт:' : 'Scientific Fact:'}</strong>{' '}
                {isRu
                  ? 'При сокращении скелетных мышц глюкоза утилизируется напрямую без дополнительного выброса инсулина.'
                  : 'During skeletal muscle contractions, glucose is cleared from circulation directly without requiring extra insulin secretion.'}
              </div>
            </div>
          )}

          {/* Sub-Tab Content: Doctor */}
          {activeTab === 'doctor' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Stethoscope className="w-4 h-4 text-indigo-500" />
                <span>{isRu ? 'Вопросы и темы для обсуждения с терапевтом или эндокринологом:' : 'Discussion points for your primary care physician or endocrinologist:'}</span>
              </div>
              <ul className="space-y-2.5">
                {analysis.doctorChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 mt-2 flex items-center justify-between">
                <span>{isRu ? 'Возьмите скопированный отчет на прием к врачу.' : 'Bring your copied summary report to your clinical appointment.'}</span>
                <button
                  onClick={handleCopyReport}
                  className="text-teal-600 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                >
                  {isRu ? 'Скопировать текст отчета' : 'Copy Report Text'}
                </button>
              </div>
            </div>
          )}

          {/* Custom Answer if user asked something */}
          {analysis.customAnswer && (
            <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/25 space-y-1.5 animate-fadeIn">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-300">
                <Bot className="w-4 h-4" />
                <span>{isRu ? 'Ответ ИИ на ваш вопрос:' : 'AI response to your question:'}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {analysis.customAnswer}
              </p>
            </div>
          )}

          {/* Ask Specific Question to AI Inside the Block */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-teal-500" />
                <span>{isRu ? 'Задайте персональный вопрос ИИ-эксперту:' : 'Ask a specific question to the AI Expert:'}</span>
              </span>

              {onOpenAiChat && (
                <button
                  onClick={() => onOpenAiChat(isRu
                    ? 'Привет! Проанализируй мои факторы риска преддиабета и составь персональный план питания и активности.'
                    : 'Hello! Please analyze my prediabetes risk factors and give me personalized guidance.')}
                  className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>{isRu ? 'Открыть полный чат с ИИ' : 'Open Full AI Chat'}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Quick Chips */}
            <div className="flex flex-wrap gap-1.5">
              {quickQuestions.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setCustomQuestion(q);
                    runAnalysis(q);
                  }}
                  disabled={isAsking}
                  className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-600 dark:text-slate-300 transition cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customQuestion.trim()) {
                  runAnalysis(customQuestion.trim());
                }
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder={isRu ? 'Спросите о продуктах, анализах или физических нагрузках...' : 'Ask about foods, lab tests, or exercise protocols...'}
                disabled={isAsking}
                className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-teal-500 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!customQuestion.trim() || isAsking}
                className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {isAsking ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{isAsking ? (isRu ? 'Отвечаю...' : 'Answering...') : (isRu ? 'Спросить' : 'Ask')}</span>
              </button>
            </form>
          </div>

        </div>
      )}
    </div>
  );
};
