import React, { useState } from 'react';
import { GlucoseReading, FoodLog, UserProfile, AIAnalysisResult, UserSubscription, PlanConfig } from '../types';
import { Sparkles, Brain, AlertTriangle, Lightbulb, TrendingUp, RefreshCw, ShieldAlert, Lock, Crown } from 'lucide-react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { isFeatureEnabledInUserPlan } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';

interface AIInsightsPanelProps {
  readings: GlucoseReading[];
  foodLogs: FoodLog[];
  profile: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

const AI_ANALYSIS_STORAGE_KEY = 'diaba_last_ai_analysis_cache_v2';

const defaultAnalysisRu = {
  summary: [
    'За последние дни измерения находятся в хорошем целевом диапазоне (4.0 - 7.8 ммоль/л).',
    'Утренние показатели натощак в среднем составляют 5.6 ммоль/л.',
  ],
  insights: [
    'После вечерних 30-минутных прогулок сахар снижается стабильно на 1.5–2.0 ммоль/л.',
    'После приема блюд с высоким гликемическим индексом (паста, выпечка) пик сахара через 2 часа может повышаться.',
    'Случайные снижения сахара связаны с пропусками перекусов после инъекций болюса.',
  ],
  recommendations: [
    'Попробуйте уменьшить количество быстрых углеводов на ужин и сместить акцент на клетчатку и белки.',
    'Сохраняйте правило проходить 20–30 минут пешком после приема пищи.',
    'При первых симптомах гипогликемии держите под рукой 15–20г быстроусвояемых углеводов (сок, таблетки глюкозы).',
  ],
  riskAssessment: {
    level: 'low',
    message: 'Риск ночных гипогликемий низкий. Динамика сахара под контролем.',
  },
  timeInRangePercentage: 82,
  estimatedHbA1c: {
    percentage: 6.4,
    mmolMol: 46,
  },
};

const defaultAnalysisEn = {
  summary: [
    'Over the past days, readings have stayed well within the target range (4.0 - 7.8 mmol/L).',
    'Fasting morning glucose averages 5.6 mmol/L.',
  ],
  insights: [
    'After 30-minute evening walks, blood glucose consistently drops by 1.5–2.0 mmol/L.',
    'Meals with a high glycemic index (pasta, pastries) can cause a higher postprandial peak after 2 hours.',
    'Occasional glucose dips are associated with skipped snacks after bolus insulin injections.',
  ],
  recommendations: [
    'Try reducing fast-acting carbohydrates at dinner and focus more on fiber and protein.',
    'Maintain the habit of walking for 20–30 minutes after meals.',
    'Keep 15–20g of fast-acting carbs (juice, glucose tablets) on hand at the first signs of hypoglycemia.',
  ],
  riskAssessment: {
    level: 'low',
    message: 'Low risk of nocturnal hypoglycemia. Glucose dynamics are well controlled.',
  },
  timeInRangePercentage: 82,
  estimatedHbA1c: {
    percentage: 6.4,
    mmolMol: 46,
  },
};

const RU_TO_EN_MAP: Record<string, string> = {
  'После вечерних 30-минутных прогулок сахар снижается стабильно на 1.5–2.0 ммоль/л.':
    'After 30-minute evening walks, blood glucose consistently drops by 1.5–2.0 mmol/L.',
  'После приема блюд с высоким гликемическим индексом (паста, выпечка) пик сахара через 2 часа может повышаться.':
    'Meals with a high glycemic index (pasta, pastries) can cause a higher postprandial peak after 2 hours.',
  'Случайные снижения сахара связаны с пропусками перекусов после инъекций болюса.':
    'Occasional glucose dips are associated with skipped snacks after bolus insulin injections.',
  'Попробуйте уменьшить количество быстрых углеводов на ужин и сместить акцент на клетчатку и белки.':
    'Try reducing fast-acting carbohydrates at dinner and focus more on fiber and protein.',
  'Сохраняйте правило проходить 20–30 минут пешком после приема пищи.':
    'Maintain the habit of walking for 20–30 minutes after meals.',
  'При первых симптомах гипогликемии держите под рукой 15–20г быстроусвояемых углеводов (сок, таблетки глюкозы).':
    'Keep 15–20g of fast-acting carbs (juice, glucose tablets) on hand at the first signs of hypoglycemia.',
  'Наблюдается общая тенденция к повышению сахара после приема пищи.':
    'An overall tendency toward elevated post-meal blood glucose is observed.',
  'Показатели сахара демонстрируют хорошую стабильность.':
    'Blood glucose readings demonstrate good overall stability.',
  'Поддерживайте привычный режим питания и физической активности.':
    'Maintain your regular nutrition and physical activity routine.',
  'Ведите регулярный учет хлебных единиц (ХЕ) для точной дозировки болюсного инсулина.':
    'Keep regular track of bread units (BU) for accurate bolus insulin dosing.',
};

const EN_TO_RU_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(RU_TO_EN_MAP).map(([ru, en]) => [en, ru])
);

const localizeAnalysisItem = (item: string, lang: 'ru' | 'en'): string => {
  if (lang === 'en') {
    if (RU_TO_EN_MAP[item]) return RU_TO_EN_MAP[item];
    const countMatch = item.match(/^Зафиксировано (\d+) измерений сахара\.$/);
    if (countMatch) return `Recorded ${countMatch[1]} blood glucose readings.`;
    return item;
  } else {
    if (EN_TO_RU_MAP[item]) return EN_TO_RU_MAP[item];
    const countMatch = item.match(/^Recorded (\d+) blood glucose readings\.$/);
    if (countMatch) return `Зафиксировано ${countMatch[1]} измерений сахара.`;
    return item;
  }
};

export const AIInsightsPanel: React.FC<AIInsightsPanelProps> = ({
  readings,
  foodLogs,
  profile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const isUnlocked = isFeatureEnabledInUserPlan(subscription, plansConfig, 'hba1c_forecast');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // Persistent AI Analysis state loaded from localStorage
  const [analysis, setAnalysis] = useState<any>(() => {
    try {
      const saved = localStorage.getItem(AI_ANALYSIS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.data) {
          return parsed.data;
        }
      }
    } catch (e) {
      console.error('Failed to load saved AI analysis from localStorage:', e);
    }
    return isRu ? defaultAnalysisRu : defaultAnalysisEn;
  });

  const [lastUpdated, setLastUpdated] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(AI_ANALYSIS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.updatedAt) {
          return parsed.updatedAt;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  });

  const handleRunAnalysis = async () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    setIsGenerating(true);
    try {
      const res = await fetchWithRetry('/api/gemini/daily-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          glucoseReadings: readings,
          foodLogs,
          profile,
          language,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        const nowIso = new Date().toISOString();
        setAnalysis(data.data);
        setLastUpdated(nowIso);
        try {
          localStorage.setItem(
            AI_ANALYSIS_STORAGE_KEY,
            JSON.stringify({
              data: data.data,
              updatedAt: nowIso,
            })
          );
        } catch (e) {
          console.error('Failed to persist AI analysis:', e);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  const localizedInsights: string[] = Array.isArray(analysis?.insights)
    ? analysis.insights.map((item: string) => localizeAnalysisItem(item, language))
    : (isRu ? defaultAnalysisRu.insights : defaultAnalysisEn.insights);

  const localizedRecommendations: string[] = Array.isArray(analysis?.recommendations)
    ? analysis.recommendations.map((item: string) => localizeAnalysisItem(item, language))
    : (isRu ? defaultAnalysisRu.recommendations : defaultAnalysisEn.recommendations);

  return (
    <div className="card-3d bg-white dark:bg-[#111e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md dark:shadow-xl space-y-5 transition-colors">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">
            <Brain className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>{isRu ? 'Ежедневная ИИ-Аналитика & Тренды' : 'Daily AI Analytics & Trends'}</span>
            {lastUpdated && (
              <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-200 dark:border-teal-500/20">
                {isRu ? 'Сохранено:' : 'Saved:'}{' '}
                {new Date(lastUpdated).toLocaleString(isRu ? 'ru-RU' : 'en-US', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isRu
              ? 'Сохраняет последний анализ записей до следующего обновления'
              : 'Preserves the latest diary analysis until the next refresh'}
          </p>
        </div>

        <button
          onClick={handleRunAnalysis}
          disabled={isGenerating}
          className="px-4 py-2 bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/40 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-100 dark:hover:bg-teal-500/30 transition shadow-sm shrink-0"
        >
          {isUnlocked ? (
            <>
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>
                {isGenerating
                  ? isRu
                    ? 'Анализирую...'
                    : 'Analyzing...'
                  : isRu
                  ? 'Обновить ИИ анализ'
                  : 'Refresh AI Analysis'}
              </span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{isRu ? 'Разблокировать в PRO' : 'Unlock in PRO'}</span>
            </>
          )}
        </button>
      </div>

      {!isUnlocked && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <strong className="block text-amber-900 dark:text-amber-300 font-bold">
                {isRu
                  ? 'Анализ HbA1c и индивидуальные дозы ICR/ISF'
                  : 'HbA1c Analysis & Individual ICR/ISF Doses'}
              </strong>
              {isRu ? (
                <>
                  Персональный ИИ-анализ трендов доступен подписчикам тарифов <strong>PRO</strong> и <strong>VIP</strong>.
                </>
              ) : (
                <>
                  Personal AI trend analysis is available for <strong>PRO</strong> and <strong>VIP</strong> subscribers.
                </>
              )}
            </div>
          </div>
          <button
            onClick={onOpenSubscriptionModal}
            className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-black rounded-xl text-xs hover:brightness-110 shadow transition shrink-0 flex items-center gap-1"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isRu ? 'Подключить' : 'Upgrade'}</span>
          </button>
        </div>
      )}

      {/* Mandatory Medical Warning Box */}
      <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 rounded-2xl flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800 dark:text-amber-200 font-medium leading-relaxed">
          {isRu
            ? '⚠️ Рекомендации являются информационными и не заменяют консультацию эндокринолога.'
            : '⚠️ Recommendations are for informational purposes only and do not replace consultation with an endocrinologist.'}
        </p>
      </div>

      {/* Grid of Key Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Box 1: Discovered Patterns */}
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-4 rounded-2xl space-y-3">
          <h4 className="text-xs font-bold text-teal-700 dark:text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4" />
            <span>{isRu ? 'Выявленные паттерны сахара' : 'Detected Glucose Patterns'}</span>
          </h4>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            {localizedInsights.map((item: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-teal-400 shrink-0 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Box 2: Personalised Tips */}
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-4 rounded-2xl space-y-3">
          <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4" />
            <span>{isRu ? 'Персональные советы' : 'Personalized Recommendations'}</span>
          </h4>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            {localizedRecommendations.map((item: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
