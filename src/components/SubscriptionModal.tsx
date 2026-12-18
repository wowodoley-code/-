import React, { useState, useEffect } from 'react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { 
  X, 
  Check, 
  ShieldCheck, 
  Zap, 
  Crown, 
  CreditCard, 
  QrCode, 
  CheckCircle2, 
  Copy,
  Clock,
  Send,
  Sparkles,
  Camera,
  Image as ImageIcon,
  Upload,
  Key,
  Gift,
  Tag,
  AlertCircle,
  Eye,
  Activity,
  Bot,
  Coins,
  Wallet
} from 'lucide-react';
import { UserSubscription, SubscriptionPlan, PlanConfig, SbpRequisites, PaymentRequest, CryptoCurrency, CryptoRequisites } from '../types';
import { DEFAULT_PLANS_CONFIG, loadPlansConfig, loadSbpRequisites, loadCryptoRequisites, DEFAULT_CRYPTO_REQUISITES, formatCryptoAmount, activatePromoCode, detectCapabilityForFeatureText, CapabilityDefinition, calculatePlanExpiry, getSubscriptionRemainingText, getSubscriptionStatusDetails, isVipTrialAlreadyUsed, markVipTrialAsUsed, getWebUserId } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscription: UserSubscription;
  onUpdateSubscription: (newSub: UserSubscription) => void;
  telegramUser?: { id: number; username?: string; first_name?: string } | null;
  plansConfig?: PlanConfig[];
  sbpRequisites?: SbpRequisites;
  onAddPaymentRequest?: (req: PaymentRequest) => void;
}

const RUSSIAN_BANKS = [
  { name: 'Сбер (СберБанк)', nameEn: 'Sber (SberBank)', icon: '🟢' },
  { name: 'Т-Банк (Тинькофф)', nameEn: 'T-Bank (Tinkoff)', icon: '🟡' },
  { name: 'Альфа-Банк', nameEn: 'Alfa-Bank', icon: '🔴' },
  { name: 'ВТБ', nameEn: 'VTB', icon: '🔵' },
  { name: 'Райффайзенбанк', nameEn: 'Raiffeisenbank', icon: '🟡' },
  { name: 'Газпромбанк', nameEn: 'Gazprombank', icon: '🔹' },
  { name: 'Совкомбанк', nameEn: 'Sovcombank', icon: '🔴' },
];

const PLAN_TRANSLATIONS_EN: Record<string, { name: string; badge: string; period: string; subtitle: string; rolloverText?: string }> = {
  free: {
    name: 'Basic (Free)',
    badge: 'FREE',
    period: 'forever',
    subtitle: 'Core diary tracking & calculations',
  },
  pro: {
    name: 'PRO Premium',
    badge: 'Bestseller',
    period: '/ mo',
    subtitle: 'Advanced analytics & AI assistance',
  },
  vip_1m: {
    name: 'PRO for 1 ₽ (1 Month)',
    badge: '1 MONTH FOR 1 ₽',
    period: '1 ₽ / 1st mo',
    subtitle: '1st month for 1 ₽, then auto-renews PRO at 290 ₽/mo',
    rolloverText: '⚡ then 290 ₽/mo (PRO plan)',
  },
  vip_2w: {
    name: 'PRO for 1 ₽ (1 Month)',
    badge: '1 MONTH FOR 1 ₽',
    period: '1 ₽ / 1st mo',
    subtitle: '1st month for 1 ₽, then auto-renews PRO at 290 ₽/mo',
    rolloverText: '⚡ then 290 ₽/mo (PRO plan)',
  },
  vip: {
    name: 'VIP Annual',
    badge: 'Save 30%',
    period: '/ year',
    subtitle: 'Maximum unlimited access (-30%)',
  },
  vip_lifetime: {
    name: 'VIP Lifetime',
    badge: 'LIFETIME • UNLIMITED',
    period: 'forever',
    subtitle: 'Lifetime unlimited access without renewals',
  },
};

const CAPABILITY_NAMES_EN: Record<string, { name: string; shortName: string; badge?: string; desc?: string }> = {
  ai_food_scanner: {
    name: 'AI Meal Scanner & XE Recognition from Photos',
    shortName: 'AI Meal Scanner',
    badge: 'AI Vision',
    desc: 'Neural network meal photo analysis: automatic recognition of ingredients, weight, carbs, XE, and calories.'
  },
  bolus_calculator: {
    name: 'Personal Bolus Dose Calculation (ICR/ISF)',
    shortName: 'Bolus Calc (ICR/ISF)',
    badge: 'Bolus Calc',
    desc: 'Accurate clinical calculation of rapid-acting insulin and target blood sugar correction based on individual ICR, ISF, and Active Insulin (IOB).'
  },
  hba1c_forecast: {
    name: 'HbA1c Analysis & Forecasting',
    shortName: 'HbA1c & TIR Forecast',
    badge: 'Analytics',
    desc: 'Intelligent calculation of estimated HbA1c (eA1c), time in range percentage (TIR), and hypoglycemia risk assessment.'
  },
  telegram_bot: {
    name: 'Telegram Bot Connection & Real-Time Sync',
    shortName: 'Telegram Bot (@DiabaAIBot)',
    badge: 'Telegram',
    desc: 'Real-time synchronization with @DiabaAIBot: log blood glucose, meals, and insulin via voice and text directly in Telegram with instant cloud sync.'
  },
  export_reports: {
    name: 'Export Medical Reports to PDF & Excel for Doctor',
    shortName: 'Export PDF & Excel',
    badge: 'Export',
    desc: 'Generate official structured PDF diabetes reports and Excel/CSV exports for endocrinologists and clinical appointments.'
  },
  ai_chat: {
    name: 'Unlimited 24/7 Diabetes AI Consultant',
    shortName: 'AI Consultant 24/7',
    badge: 'AI 24/7',
    desc: 'Round-the-clock dialogue with personalized AI assistant: diabetes questions, trend analysis, voice input, and contextual advice.'
  },
  glucometer_ocr: {
    name: 'Priority Photo Recognition for Glucometers & Meals',
    shortName: 'Glucometer Screen OCR',
    badge: 'OCR',
    desc: 'Optical character recognition (OCR) of readings from any glucometer or sensor screen without manual typing.'
  },
  ai_dosage_recommendations: {
    name: 'Personal AI Insulin Dose Recommendations',
    shortName: 'AI Dose Advice',
    badge: 'AI Medical',
    desc: 'Smart recommendations for basal and bolus dose optimization, hypo analysis, and individual glycemic correction.'
  },
  priority_support: {
    name: 'Priority 24/7 Telegram Support',
    shortName: 'VIP Support 24/7',
    badge: 'VIP Care',
    desc: 'Dedicated care line and consultations from engineering team on Telegram with under 15 min response time.'
  },
  unlimited_history: {
    name: 'Complete Unlimited History Retention',
    shortName: 'Unlimited History',
    badge: 'Cloud Storage',
    desc: 'Perpetual access to all historical glucose, food, XE, calorie, and insulin records without auto-archival.'
  },
  basic_diary: {
    name: 'Blood Glucose & Insulin Diary Logging',
    shortName: 'Glucose & Insulin Diary',
    badge: 'Base',
    desc: 'Logging glucose readings, meal context (fasting, pre/post meal), rapid and long-acting insulin.'
  },
  basic_xe_calc: {
    name: 'Basic Bread Units (XE) Calculator',
    shortName: 'XE Calculator (Basic)',
    badge: 'Base',
    desc: 'Manual carb input with automatic conversion to Bread Units (XE) using the 1 XE = 12g standard.'
  },
  charts_view: {
    name: 'Blood Sugar Charts & Trend Analytics',
    shortName: 'Charts & Dynamics',
    badge: 'Base',
    desc: 'Visualization of daily and weekly blood sugar curves with target, high, and low range highlights.'
  },
  manual_food_entry: {
    name: 'Manual Meal Entry Logging',
    shortName: 'Manual Meal Entry',
    badge: 'Base',
    desc: 'Add dishes from database, portion breakdown, total macronutrients and calorie calculations.'
  },
  sport_calculator: {
    name: 'Sports & Sugar Drop Calculator (MET 1.0 Scale)',
    shortName: 'Sports Calculator (MET)',
    badge: 'FREE',
    desc: 'Precise calculation of burned calories, XE equivalent, and predicted glycemic drop using the MET 1.0 scale.'
  },
  ai_sport_consultant: {
    name: 'AI Workout & Sports Consulting',
    shortName: 'AI Sports Assistant',
    badge: 'PRO & VIP',
    desc: 'Smart workout breakdown with AI: peak sugar drop calculation, pre/post exercise XE snack advice, and nocturnal hypo defense.'
  },
  ai_nutritionist: {
    name: 'Personal 24/7 AI Dietitian & Nutritionist',
    shortName: 'AI Dietitian / Nutritionist',
    badge: 'PRO & VIP',
    desc: 'Custom nutrition advice, balanced macro meal plans, recipes, and calorie tracking based on food and weight diary.'
  },
  ai_weekly_nutrition_report: {
    name: 'Weekly AI Calories & Nutrition Report',
    shortName: 'Weekly AI Nutrition Report',
    badge: 'PRO & VIP',
    desc: 'Deep weekly analysis of food diary, calorie balance, macro ratios, weight trends, and personalized weekly advice.'
  },
  live_voice_assistant: {
    name: 'Live Voice AI Assistant',
    shortName: 'Live Voice Assistant',
    badge: 'PRO & VIP',
    desc: 'Real-time conversational voice assistant: spoken consultations, XE and bolus math by voice, and hands-free logging.'
  },
  voice_diary: {
    name: 'Voice Diary (Speech-to-Text Logging)',
    shortName: 'Voice Diary',
    badge: 'PRO & VIP',
    desc: 'Smart voice dictation of glucose, food (XE, macros, calories), and insulin with automated speech recognition.'
  }
};

const FEATURE_TRANSLATIONS_EN: Record<string, string> = {
  'Ведение дневника сахара и инсулина': 'Blood glucose & insulin diary logging',
  'Базовый калькулятор Хлебных Единиц (ХЕ)': 'Basic Bread Units (XE) calculator',
  'Калькулятор спорта и падения сахара (шкала MET 1.0)': 'Sports & sugar drop calculator (MET 1.0 scale)',
  'Калькулятор спорта и активности (шкала MET 1.0)': 'Sports & sugar drop calculator (MET 1.0 scale)',
  'Просмотр графиков и динамики сахара': 'Blood sugar charts & trend analytics',
  'Ручной ввод записей приема пищи': 'Manual meal entry logging',
  'Ручной ввод записей': 'Manual meal entry logging',
  'Всё из тарифа Базовый': 'Everything in Basic plan',
  'Консультации ИИ-ассистента по тренировкам и спорту': 'AI assistant workouts & sports consulting',
  'Консультации ИИ-ассистента по тренировкам и спорту навсегда': 'AI assistant workouts & sports consulting forever',
  'Персональный ИИ-диетолог и нутрициолог 24/7': 'Personal 24/7 AI dietitian & nutritionist',
  'Персональный ИИ-диетолог и нутрициолог 24/7 навсегда': 'Personal 24/7 AI dietitian & nutritionist forever',
  'Еженедельный ИИ-отчет по калориям и питанию': 'Weekly AI calories & nutrition report',
  'Еженедельный ИИ-отчет по калориям и питанию навсегда': 'Weekly AI calories & nutrition report forever',
  'AI-сканер блюд и распознавание ХЕ по фото': 'AI meal scanner & XE recognition from photos',
  'Живой голос (ИИ-ассистент)': 'Live Voice AI assistant',
  'Голосовой дневник (голосовой ввод записей)': 'Voice diary (speech-to-text logging)',
  'Персональный AI-Ассистент по диабету 24/7': 'Personal 24/7 Diabetes AI Assistant',
  'Безлимитный AI-консультант по диабету 24/7': 'Unlimited 24/7 Diabetes AI Consultant',
  'Безлимитный AI-консультант по диабету 24/7 навсегда': 'Unlimited 24/7 Diabetes AI Consultant forever',
  'Расчет болюса (короткий инсулин) и коррекции сахара (ICR/ISF)': 'Bolus calculation (rapid insulin) & correction (ICR/ISF)',
  'Персональный расчет дозы болюса (ICR/ISF)': 'Personal bolus dose calculation (ICR/ISF)',
  'Анализ и прогнозирование HbA1c (гликированного)': 'HbA1c analysis & 90-day forecasting',
  'Подключение и интеграция с Telegram-ботом': 'Telegram bot connection & real-time sync',
  'Экспорт отчетов в PDF и Excel для врача': 'Export medical reports to PDF & Excel for doctor',
  'Экспорт медицинских отчетов для врача (PDF / Excel)': 'Export medical reports for doctor (PDF / Excel)',
  'Первый месяц полного доступа PRO всего за 1 рубль': 'First month of full PRO access for only 1 ruble',
  'Автоматический переход через месяц на тариф PRO (290 ₽/мес)': 'Auto-transition after 1 month to PRO plan (290 ₽/mo)',
  'Все возможности тарифа PRO (расчет болюса, AI-сканер блюд, спорт MET, ИИ-консультант)': 'All PRO features (bolus calc, AI meal scanner, MET sports, AI consultant)',
  'Все возможности тарифа PRO (расчет болюса, сканер, спорт MET, ИИ-консультант)': 'All PRO features (bolus calc, meal scanner, MET sports, AI consultant)',
  'Приоритетное распознавание фото глюкометров и блюд': 'Priority photo recognition for glucometers & meals',
  'Приоритетное распознавание фото глюкометров': 'Priority photo recognition for glucometers',
  'Приоритетное распознавание фото блюд и глюкометров': 'Priority photo recognition for meals & glucometers',
  'Отмена продления в любой момент в 1 клик': 'Cancel auto-renewal anytime in 1 click',
  'Персональные рекомендации по дозам от AI': 'Personal AI dose & correction recommendations',
  'Персональные рекомендации по дозам и ДПС от AI': 'Personal AI insulin dose & correction (ISF) advice',
  'Приоритетная поддержка в Telegram': 'Priority Telegram support',
  'Приоритетная VIP поддержка в Telegram 24/7': 'Priority VIP 24/7 Telegram support',
  'Сохранение полной истории без ограничений': 'Unlimited complete history retention',
  'Полная история без ограничений по времени': 'Complete unlimited history with no time limits',
  'Пожизненный доступ ко всем VIP и PRO возможностям': 'Lifetime access to all VIP & PRO capabilities',
  'Без абонентской платы и без продлений навсегда': 'No recurring fees and no renewals forever',
  'Все будущие обновления и новые AI-модели включены': 'All future updates & new AI models included',
};

function translatePlanFeature(featureText: string, lang: string): string {
  if (lang !== 'en') return featureText;
  const trimmed = featureText.trim();
  if (FEATURE_TRANSLATIONS_EN[trimmed]) {
    return FEATURE_TRANSLATIONS_EN[trimmed];
  }
  const lower = trimmed.toLowerCase();
  for (const [ru, en] of Object.entries(FEATURE_TRANSLATIONS_EN)) {
    if (ru.toLowerCase() === lower) return en;
  }
  const cap = detectCapabilityForFeatureText(trimmed);
  if (cap && CAPABILITY_NAMES_EN[cap.id]?.name) {
    return CAPABILITY_NAMES_EN[cap.id].name;
  }
  if (lower.includes('спорт') || lower.includes('met') || lower.includes('активност')) {
    return 'Sports & sugar drop calculator (MET 1.0 scale)';
  }
  if (lower.includes('базовый') || lower.includes('free')) {
    return 'Everything in Basic plan';
  }
  if (lower.includes('живой голос') || lower.includes('live voice')) {
    return 'Live Voice AI assistant';
  }
  if (lower.includes('голосовой дневник')) {
    return 'Voice diary (speech-to-text logging)';
  }
  if (lower.includes('диетолог') || lower.includes('нутрициолог')) {
    return lower.includes('навсегда') 
      ? 'Personal 24/7 AI dietitian & nutritionist forever' 
      : 'Personal 24/7 AI dietitian & nutritionist';
  }
  if (lower.includes('отчет по калориям') || lower.includes('отчет по питанию')) {
    return lower.includes('навсегда') 
      ? 'Weekly AI calories & nutrition report forever' 
      : 'Weekly AI calories & nutrition report';
  }
  if (lower.includes('сканер') || lower.includes('блюд') || lower.includes('тарелк')) {
    return 'AI meal scanner & XE recognition from photos';
  }
  if (lower.includes('болюс') || lower.includes('icr') || lower.includes('isf')) {
    return 'Bolus calculation (rapid insulin) & correction (ICR/ISF)';
  }
  if (lower.includes('hba1c') || lower.includes('гликирован')) {
    return 'HbA1c analysis & 90-day forecasting';
  }
  if (lower.includes('telegram') || lower.includes('телеграм')) {
    return 'Telegram bot connection & real-time sync';
  }
  if (lower.includes('pdf') || lower.includes('excel') || lower.includes('врач')) {
    return 'Export medical reports to PDF & Excel for doctor';
  }
  if (lower.includes('глюкометр')) {
    return 'Priority photo recognition for glucometers';
  }
  if (lower.includes('рекомендации по дозам') || lower.includes('дпс')) {
    return 'Personal AI insulin dose & correction (ISF) advice';
  }
  if (lower.includes('поддержк')) {
    return lower.includes('24/7') ? 'Priority VIP 24/7 Telegram support' : 'Priority Telegram support';
  }
  if (lower.includes('истори') && (lower.includes('ограничен') || lower.includes('полн'))) {
    return 'Complete unlimited history with no time limits';
  }
  if (lower.includes('пожизнен') || (lower.includes('навсегда') && lower.includes('доступ'))) {
    return 'Lifetime access to all VIP & PRO capabilities';
  }
  if (lower.includes('без абонентской платы') || lower.includes('без продлений')) {
    return 'No recurring fees and no renewals forever';
  }
  if (lower.includes('будущие обновления')) {
    return 'All future updates & new AI models included';
  }
  if (lower.includes('отмена продления')) {
    return 'Cancel auto-renewal anytime in 1 click';
  }
  if (lower.includes('ручной ввод')) {
    return 'Manual meal entry logging';
  }
  return trimmed;
}

function translateCategoryLabel(catLabel: string, lang: string): string {
  if (lang !== 'en') return catLabel;
  const map: Record<string, string> = {
    'Искусственный интеллект': 'Artificial Intelligence',
    'Медицинские функции': 'Medical Features',
    'Медицинские алгоритмы': 'Medical Algorithms',
    'Клинические расчеты': 'Clinical Calculations',
    'Интеграции': 'Integrations',
    'Аналитика и отчеты': 'Analytics & Reports',
    'Аналитика и прогнозы': 'Analytics & Forecasting',
    'Аналитика и AI': 'Analytics & AI',
    'Отчетность': 'Reporting',
    'Хранение данных': 'Data Storage',
    'Поддержка': 'Support',
    'Базовые функции': 'Core Features',
    'Базовый функционал': 'Core Features',
  };
  return map[catLabel] || catLabel;
}

function translateCapabilityDescription(id: string, desc: string, lang: string): string {
  if (lang !== 'en') return desc;
  if (CAPABILITY_NAMES_EN[id]?.desc) {
    return CAPABILITY_NAMES_EN[id].desc!;
  }
  const descMap: Record<string, string> = {
    ai_food_scanner: 'Neural network meal photo analysis: automatic recognition of ingredients, weight, carbs, XE, and calories.',
    bolus_calculator: 'Accurate clinical calculation of rapid-acting insulin and target blood sugar correction based on individual ICR, ISF, and Active Insulin (IOB).',
    hba1c_forecast: 'Clinical glycosylated hemoglobin prediction based on 90-day time in range (TIR) and glucose dynamics.',
    telegram_bot: 'Instant synchronization with Telegram: voice and text logging of food and blood sugar with instant cloud sync.',
    export_reports: 'Generate comprehensive clinical PDF & Excel reports for your endocrinologist with TIR, mean glucose, and daily logs.',
    sport_calculator: 'Models the impact of physical activity on glycemia with burned Bread Units (XE) and sugar drop in mmol/L using the MET 1.0 scale.',
    ai_sport_consultant: 'Personal AI workout consultant: sugar drop prediction, recommended carb intake to prevent hypoglycemia, and night drop defense.',
    ai_nutritionist: 'Personal 24/7 AI dietitian: personalized macro & calorie analysis, weight goals, and nutritional guidance.',
    ai_weekly_nutrition_report: 'Comprehensive weekly nutritional clinical report: calorie balance vs target, macronutrient distribution, and weekly goals.',
    live_voice_assistant: 'Real-time conversational voice assistant: spoken consultations, XE and bolus math by voice, and hands-free logging.',
    voice_diary: 'Smart voice dictation of glucose, food (XE, macros, calories), and insulin with automated speech recognition.',
  };
  return descMap[id] || desc;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  subscription,
  onUpdateSubscription,
  telegramUser,
  plansConfig,
  sbpRequisites,
  onAddPaymentRequest,
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  // Always guarantee all 5 plans (Free, PRO, VIP 1 Месяц, VIP Годовой, VIP Навсегда) are present and visible
  const basePlans = plansConfig && plansConfig.length > 0 ? plansConfig : loadPlansConfig();
  const activePlans = DEFAULT_PLANS_CONFIG.map((def) => {
    const found = basePlans.find((p) => p && (p.id === def.id || (def.id === 'vip_1m' && p.id === 'vip_2w')));
    const isVipTrial = def.id === 'vip_1m' || def.id === 'vip_2w';
    const isVipLifetime = def.id === 'vip_lifetime';
    const isVipYear = def.id === 'vip';
    const isPro = def.id === 'pro';

    const transEn = PLAN_TRANSLATIONS_EN[def.id];

    let period = found ? (found.period || def.period) : def.period;
    let subtitle = found ? (found.subtitle || def.subtitle) : def.subtitle;
    let badge = found ? (found.badge !== undefined ? found.badge : def.badge) : def.badge;
    let name = found ? (found.name || def.name) : def.name;
    let rolloverText = found ? (found.rolloverText !== undefined ? found.rolloverText : def.rolloverText) : def.rolloverText;

    if (language === 'en') {
      name = transEn ? transEn.name : (found?.name || def.name);
      period = transEn ? transEn.period : (found?.period || def.period);
      subtitle = transEn ? transEn.subtitle : (found?.subtitle || def.subtitle);
      badge = transEn ? transEn.badge : (found?.badge !== undefined ? found.badge : def.badge);
      if (transEn?.rolloverText) {
        rolloverText = transEn.rolloverText;
      }
    } else {
      if (isVipTrial) {
        period = found?.period || '1 ₽ / 1-й месяц';
        subtitle = found?.subtitle || '1-й месяц за 1 ₽, затем автоподписка на PRO за 290 ₽/мес';
        badge = found?.badge !== undefined ? found.badge : '1 МЕСЯЦ ЗА 1 ₽';
      } else if (isVipLifetime) {
        period = found?.period || 'навсегда';
        subtitle = found?.subtitle || 'Работает всегда • Пожизненный безлимит без переключений';
        badge = found?.badge !== undefined ? found.badge : 'БЕССРОЧНО • РАБОТАЕТ ВСЕГДА';
      } else if (isVipYear) {
        period = found?.period || '1 год';
        subtitle = found?.subtitle || 'Действует ровно 1 год со времени активации, затем переключается на Free';
        badge = found?.badge !== undefined ? found.badge : '1 ГОД • ДАЛЕЕ FREE';
      } else if (isPro) {
        period = found?.period || '1 месяц';
        subtitle = found?.subtitle || 'Действует ровно 1 месяц со времени активации, затем переключается на Free';
        badge = found?.badge !== undefined ? found.badge : '1 МЕСЯЦ • ДАЛЕЕ FREE';
      }
    }

    let rawFeatures = (found?.features && found.features.length > 0) ? found.features : def.features;
    if (def.id === 'free' && !rawFeatures.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
      rawFeatures = [
        ...rawFeatures.slice(0, 2),
        'Калькулятор спорта и падения сахара (шкала MET 1.0)',
        ...rawFeatures.slice(2)
      ];
    }
    if (def.id === 'pro' && !rawFeatures.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
      rawFeatures = [
        rawFeatures[0] || 'Всё из тарифа Базовый',
        'Калькулятор спорта и падения сахара (шкала MET 1.0)',
        ...rawFeatures.slice(1)
      ];
    }

    const features = rawFeatures.map((f: string) => language === 'en' ? translatePlanFeature(f, 'en') : f);

    return {
      ...def,
      ...(found || {}),
      id: def.id,
      name,
      features,
      isActive: true,
      price: isVipTrial ? (typeof found?.price === 'number' ? found.price : 1) : (typeof found?.price === 'number' ? found.price : def.price),
      period,
      subtitle,
      badge,
      rolloverText,
    };
  });
  const sbpData = sbpRequisites || loadSbpRequisites();
  const storedCrypto = loadCryptoRequisites();
  const cryptoData: CryptoRequisites = storedCrypto || sbpData.crypto;
  const rawEnabledCoins = (['USDT', 'TON', 'BTC'] as CryptoCurrency[]).filter((coin) => {
    const w = cryptoData.wallets?.[coin] ?? DEFAULT_CRYPTO_REQUISITES.wallets[coin];
    return Boolean(w?.isEnabled);
  });
  const enabledCryptoCoins: CryptoCurrency[] =
    Boolean(cryptoData.isEnabled) && rawEnabledCoins.length === 0
      ? ['USDT', 'TON', 'BTC']
      : rawEnabledCoins;
  const isCryptoEnabled = Boolean(cryptoData.isEnabled) && enabledCryptoCoins.length > 0;
  const isSbpEnabled = sbpData.isEnabled !== false;

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(
    subscription.plan === 'free' ? 'pro' : subscription.plan
  );
  const [selectedPayChannel, setSelectedPayChannel] = useState<'sbp' | 'crypto' | 'yookassa'>('yookassa');
  const [selectedCryptoCoin, setSelectedCryptoCoin] = useState<CryptoCurrency>('USDT');
  const [cryptoTxHash, setCryptoTxHash] = useState<string>('');
  const [copiedCryptoAddress, setCopiedCryptoAddress] = useState<boolean>(false);
  const [copiedCryptoAmount, setCopiedCryptoAmount] = useState<boolean>(false);
  const [copiedCryptoMemo, setCopiedCryptoMemo] = useState<boolean>(false);
  const [selectedBank, setSelectedBank] = useState<string>(() => sbpData.bankName || 'Сбер (СберБанк)');
  const [transactionRef, setTransactionRef] = useState<string>(
    () => `SBP-${Math.floor(Math.random() * 899999 + 100000)}`
  );
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean>(false);
  const [paymentStep, setPaymentStep] = useState<'plans' | 'sbp_pay'>('plans');

  // YooKassa online payment state
  const [yooKassaPublic, setYooKassaPublic] = useState<{ isConfigured: boolean; isEnabled: boolean; isTestMode: boolean }>({
    isConfigured: true,
    isEnabled: true,
    isTestMode: false
  });
  const isYooKassaActive = yooKassaPublic.isConfigured && yooKassaPublic.isEnabled;
  const enabledChannelsCount =
    (isYooKassaActive ? 1 : 0) + (isCryptoEnabled ? 1 : 0) + (isSbpEnabled ? 1 : 0);
  const activePayChannel: 'sbp' | 'crypto' | 'yookassa' =
    selectedPayChannel === 'crypto' && !isCryptoEnabled
      ? (isYooKassaActive ? 'yookassa' : (isSbpEnabled ? 'sbp' : 'yookassa'))
      : selectedPayChannel === 'yookassa' && !isYooKassaActive
      ? (isSbpEnabled ? 'sbp' : (isCryptoEnabled ? 'crypto' : 'yookassa'))
      : selectedPayChannel === 'sbp' && !isSbpEnabled
      ? (isYooKassaActive ? 'yookassa' : (isCryptoEnabled ? 'crypto' : 'yookassa'))
      : selectedPayChannel;
  const activeCryptoCoin: CryptoCurrency = enabledCryptoCoins.includes(selectedCryptoCoin)
    ? selectedCryptoCoin
    : (enabledCryptoCoins[0] || 'USDT');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'yookassa' | 'sbp'>('yookassa');
  const [isCreatingYooKassaPayment, setIsCreatingYooKassaPayment] = useState<boolean>(false);
  const [yooKassaError, setYooKassaError] = useState<string | null>(null);
  const [pendingYooPaymentId, setPendingYooPaymentId] = useState<string | null>(null);
  const [isCheckingPayment, setIsCheckingPayment] = useState<boolean>(false);
  const [autoRenewCheckout, setAutoRenewCheckout] = useState<boolean>(true);
  const [isUpdatingAutoRenew, setIsUpdatingAutoRenew] = useState<boolean>(false);
  const [autoRenewNotice, setAutoRenewNotice] = useState<string | null>(null);
  const [showUnlinkConfirmModal, setShowUnlinkConfirmModal] = useState<boolean>(false);

  // Promo Code state
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [isRedeemingPromo, setIsRedeemingPromo] = useState<boolean>(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccessInfo, setPromoSuccessInfo] = useState<{ planName: string; durationDays: number; message: string } | null>(null);
  const [showPromoInput, setShowPromoInput] = useState<boolean>(false);
  const [featurePreviewModal, setFeaturePreviewModal] = useState<{
    title: string;
    capability: CapabilityDefinition | null;
  } | null>(null);

  const handleRedeemPromo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCode = promoCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setPromoError('Введите промокод активации');
      return;
    }

    setIsRedeemingPromo(true);
    setPromoError(null);

    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    try {
      const res = await activatePromoCode({
        userId: uId,
        username: uName,
        firstName: uFirst,
        code: cleanCode
      });

      if (res.success && res.subscription) {
        onUpdateSubscription(res.subscription);
        const days = res.promocode?.durationDays || (res.subscription.plan === 'vip' ? 365 : (res.subscription.plan === 'vip_1m' || res.subscription.plan === 'vip_2w') ? 30 : 30);
        setPromoSuccessInfo({
          planName: res.promocode?.planName || (res.subscription.plan === 'vip' ? 'VIP Годовой' : (res.subscription.plan === 'vip_1m' || res.subscription.plan === 'vip_2w') ? 'PRO за 1 ₽' : 'PRO Премиум'),
          durationDays: days,
          message: res.message
        });
        setPromoCodeInput('');
      } else {
        setPromoError(res.message || 'Не удалось активировать промокод');
      }
    } catch (err: any) {
      setPromoError(err?.message || 'Ошибка проверки промокода');
    } finally {
      setIsRedeemingPromo(false);
    }
  };

  const checkYooKassaPaymentStatus = async (paymentIdToCheck?: string) => {
    const pId = paymentIdToCheck || pendingYooPaymentId;
    if (!pId) return;

    setIsCheckingPayment(true);
    try {
      const res = await fetchWithRetry(`/api/yookassa/check-payment/${pId}`);
      const data = await res.json();
      if (data.success && (data.isPaid || data.paid || data.status === 'succeeded')) {
        if (data.subscription) {
          onUpdateSubscription(data.subscription);
        }
        try {
          localStorage.removeItem('diabaai_pending_yookassa_payment');
        } catch {}
        setPendingYooPaymentId(null);
        setPromoSuccessInfo({
          planName: selectedPlan === 'vip_lifetime' ? 'VIP Навсегда' : selectedPlan === 'vip' ? 'VIP Годовой' : selectedPlan === 'vip_1m' ? 'PRO за 1 ₽' : 'PRO Премиум',
          durationDays: selectedPlan === 'vip_lifetime' ? 36500 : selectedPlan === 'vip' ? 365 : 30,
          message: 'Оплата через ЮKassa успешно подтверждена! Тариф моментально активирован без листа ожидания.'
        });
      } else if (data.status === 'canceled') {
        try {
          localStorage.removeItem('diabaai_pending_yookassa_payment');
        } catch {}
        setPendingYooPaymentId(null);
        setYooKassaError('Платёж был отменён или истёк срок ожидания оплаты.');
      } else {
        setYooKassaError('Платёж пока находится в процессе обработки банком. Попробуйте проверить через минуту.');
      }
    } catch (err: any) {
      setYooKassaError(`Ошибка проверки статуса: ${err?.message || err}`);
    } finally {
      setIsCheckingPayment(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchWithRetry('/api/yookassa/public-config')
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setYooKassaPublic({
              isConfigured: Boolean(data.isConfigured),
              isEnabled: Boolean(data.isEnabled),
              isTestMode: Boolean(data.isTestMode)
            });
            if (data.isEnabled && data.isConfigured) {
              setSelectedPaymentMethod('yookassa');
            } else {
              setSelectedPaymentMethod('sbp');
            }
          }
        })
        .catch(err => console.warn('YooKassa public config check:', err));

      // Check if there was a pending payment in localStorage
      try {
        const saved = localStorage.getItem('diabaai_pending_yookassa_payment');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.paymentId && Date.now() - (parsed.timestamp || 0) < 24 * 60 * 60 * 1000) {
            setPendingYooPaymentId(parsed.paymentId);
            checkYooKassaPaymentStatus(parsed.paymentId);
          }
        }
      } catch {}
    }
  }, [isOpen]);

  const handleStartPayYooKassa = async () => {
    setIsCreatingYooKassaPayment(true);
    setYooKassaError(null);

    const is1RublePlan = selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1;

    if (is1RublePlan && !autoRenewCheckout) {
      setYooKassaError('Тариф за 1 ₽ подключается только при условии привязки банковской карты к ежемесячной оплате. Оплата через СБП для данного тарифа отключена.');
      setIsCreatingYooKassaPayment(false);
      return;
    }

    if ((selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') && isVipTrialAlreadyUsed(subscription)) {
      setYooKassaError('Тариф PRO 1 месяц за 1 ₽ доступен только 1 раз для каждого пользователя и уже был использован ранее.');
      setIsCreatingYooKassaPayment(false);
      return;
    }

    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    try {
      const returnUrl = window.location.href.split('#')[0];
      const res = await fetchWithRetry('/api/yookassa/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: selectedPlan,
          returnUrl,
          enableAutoRenew: is1RublePlan ? true : (autoRenewCheckout && selectedPlan !== 'vip_lifetime')
        })
      });
      const data = await res.json();
      if (data.success && data.confirmationUrl) {
        if (data.paymentId) {
          setPendingYooPaymentId(data.paymentId);
          try {
            localStorage.setItem('diabaai_pending_yookassa_payment', JSON.stringify({
              paymentId: data.paymentId,
              plan: selectedPlan,
              timestamp: Date.now()
            }));
          } catch {}
        }
        window.location.href = data.confirmationUrl;
      } else {
        setYooKassaError(data.message || 'Не удалось сформировать платёж ЮKassa');
      }
    } catch (err: any) {
      setYooKassaError(`Ошибка соединения с сервером платежей: ${err?.message || err}`);
    } finally {
      setIsCreatingYooKassaPayment(false);
    }
  };

  const handleToggleAutoRenew = async (newVal: boolean) => {
    setIsUpdatingAutoRenew(true);
    setAutoRenewNotice(null);

    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    try {
      const res = await fetchWithRetry('/api/subscription/toggle-autorenew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          username: uName,
          firstName: uFirst,
          autoRenew: newVal
        })
      });
      const data = await res.json();
      if (data.success && data.subscription) {
        onUpdateSubscription(data.subscription);
        setAutoRenewNotice(data.message);
      } else {
        setAutoRenewNotice(data.message || 'Не удалось изменить настройки автопродления');
      }
    } catch (err: any) {
      setAutoRenewNotice(`Ошибка связи с сервером: ${err?.message || err}`);
    } finally {
      setIsUpdatingAutoRenew(false);
      setTimeout(() => setAutoRenewNotice(null), 5000);
    }
  };

  const handleRemoveSavedCard = async () => {
    setShowUnlinkConfirmModal(false);

    setIsUpdatingAutoRenew(true);
    setAutoRenewNotice(null);

    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    try {
      const res = await fetchWithRetry('/api/subscription/remove-saved-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          username: uName,
          firstName: uFirst
        })
      });
      const data = await res.json();
      if (data.success && data.subscription) {
        onUpdateSubscription(data.subscription);
        setAutoRenewNotice('✅ Банковская карта успешно отвязана! Платёжный токен удалён, автопродление отключено. Ваш текущий тариф сохраняется до конца срока.');
      } else {
        setAutoRenewNotice(data.message || 'Не удалось отвязать карту');
      }
    } catch (err: any) {
      setAutoRenewNotice(`Ошибка: ${err?.message || err}`);
    } finally {
      setIsUpdatingAutoRenew(false);
      setTimeout(() => setAutoRenewNotice(null), 6000);
    }
  };

  if (!isOpen) return null;

  const currentPlanObj = activePlans.find((p) => p.id === selectedPlan) || activePlans[0];

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert('Размер фото чека не должен превышать 5 МБ');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setReceiptPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCopyPhone = () => {
    const textToCopy = sbpData.rawPhoneNumber || sbpData.phoneNumber.replace(/[^0-9+]/g, '');
    navigator.clipboard.writeText(textToCopy);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleCopyRef = () => {
    navigator.clipboard.writeText(transactionRef);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleActivateFreeVipTrial = async () => {
    if (isVipTrialAlreadyUsed(subscription)) {
      setPromoError('Тариф PRO на 1 месяц доступен только 1 раз для каждого пользователя и уже был использован ранее.');
      return;
    }

    setIsActivating(true);
    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    const expiryInfo = calculatePlanExpiry('vip_1m');

    const newSub: UserSubscription = {
      ...subscription,
      userId: uId,
      username: uName,
      firstName: uFirst,
      plan: 'vip_1m',
      status: 'active',
      activatedAt: expiryInfo.activatedAt,
      expiresAt: expiryInfo.expiresAt,
      hasUsedVipTrial: true,
      vipTrialActivatedAt: expiryInfo.activatedAt,
    };

    markVipTrialAsUsed(newSub);

    try {
      await fetchWithRetry('/api/subscription/manual-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: 'vip_1m',
          durationDays: 30,
        }),
      });
    } catch (e) {
      console.warn('Backend sync for free trial failed:', e);
    } finally {
      setIsActivating(false);
    }

    onUpdateSubscription(newSub);
    onClose();
  };

  const handleConfirmSbpPayment = async () => {
    if ((selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') && isVipTrialAlreadyUsed(subscription)) {
      alert('Тариф PRO 1 месяц за 1 ₽ доступен только 1 раз для каждого пользователя и уже был использован ранее.');
      return;
    }

    setIsActivating(true);
    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    if (selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') {
      markVipTrialAsUsed(subscription);
    }

    try {
      const res = await fetchWithRetry('/api/subscription/submit-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          plan: selectedPlan,
          paymentMethod: 'sbp',
          transactionRef: transactionRef,
          bank: selectedBank,
          username: uName,
          firstName: uFirst,
          amount: currentPlanObj.price,
          photoUrl: receiptPhoto || undefined,
        }),
      });

      const data = await res.json();
      if (data.success && data.paymentRequest) {
        if (onAddPaymentRequest) {
          onAddPaymentRequest({ ...data.paymentRequest, photoUrl: receiptPhoto || data.paymentRequest.photoUrl });
        }
        if (data.subscription) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        // Fallback request
        const reqId = `pay-req-${Date.now()}`;
        const newReq: PaymentRequest = {
          id: reqId,
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: selectedPlan,
          planName: currentPlanObj.name,
          amount: currentPlanObj.price,
          paymentMethod: 'sbp',
          transactionId: transactionRef,
          bank: selectedBank,
          photoUrl: receiptPhoto || undefined,
          createdAt: new Date().toISOString(),
          status: 'pending',
        };
        if (onAddPaymentRequest) onAddPaymentRequest(newReq);
        const planExpiry = calculatePlanExpiry(selectedPlan);
        onUpdateSubscription({
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: selectedPlan,
          status: 'pending_approval',
          activatedAt: planExpiry.activatedAt,
          expiresAt: planExpiry.expiresAt,
          paymentMethod: 'sbp',
          transactionId: transactionRef,
          pendingPaymentId: reqId,
        });
      }
      setPaymentSuccess(true);
    } catch (e) {
      console.warn('Backend payment submit failed, using local queue item:', e);
      const reqId = `pay-req-${Date.now()}`;
      const newReq: PaymentRequest = {
        id: reqId,
        userId: uId,
        username: uName,
        firstName: uFirst,
        plan: selectedPlan,
        planName: currentPlanObj.name,
        amount: currentPlanObj.price,
        paymentMethod: 'sbp',
        transactionId: transactionRef,
        bank: selectedBank,
        photoUrl: receiptPhoto || undefined,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };
      if (onAddPaymentRequest) onAddPaymentRequest(newReq);
      const planExpiry = calculatePlanExpiry(selectedPlan);
      onUpdateSubscription({
        userId: uId,
        username: uName,
        firstName: uFirst,
        plan: selectedPlan,
        status: 'pending_approval',
        activatedAt: planExpiry.activatedAt,
        expiresAt: planExpiry.expiresAt,
        paymentMethod: 'sbp',
        transactionId: transactionRef,
        pendingPaymentId: reqId,
      });
      setPaymentSuccess(true);
    } finally {
      setIsActivating(false);
    }
  };

  const handleConfirmCryptoPayment = async () => {
    if ((selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') && isVipTrialAlreadyUsed(subscription)) {
      alert('Тариф PRO 1 месяц за 1 ₽ доступен только 1 раз для каждого пользователя и уже был использован ранее.');
      return;
    }

    const currentCoinWallet = cryptoData.wallets[selectedCryptoCoin] || DEFAULT_CRYPTO_REQUISITES.wallets[selectedCryptoCoin];
    const calculatedCryptoAmount = formatCryptoAmount(currentPlanObj.price, selectedCryptoCoin, currentCoinWallet.rateRub);
    const txId = cryptoTxHash.trim() || `TXID-${selectedCryptoCoin}-${Math.floor(Math.random() * 899999 + 100000)}`;

    setIsActivating(true);
    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || 'Пользователь';

    if (selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') {
      markVipTrialAsUsed(subscription);
    }

    try {
      const res = await fetchWithRetry('/api/subscription/submit-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          plan: selectedPlan,
          paymentMethod: 'crypto',
          transactionRef: txId,
          bank: `Криптовалюта (${selectedCryptoCoin} - ${currentCoinWallet.network})`,
          cryptoCurrency: selectedCryptoCoin,
          cryptoNetwork: currentCoinWallet.network,
          cryptoAmount: calculatedCryptoAmount,
          cryptoWalletAddress: currentCoinWallet.address,
          username: uName,
          firstName: uFirst,
          amount: currentPlanObj.price,
          photoUrl: receiptPhoto || undefined,
        }),
      });

      const data = await res.json();
      if (data.success && data.paymentRequest) {
        if (onAddPaymentRequest) {
          onAddPaymentRequest({ ...data.paymentRequest, photoUrl: receiptPhoto || data.paymentRequest.photoUrl });
        }
        if (data.subscription) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        const reqId = `pay-req-${Date.now()}`;
        const newReq: PaymentRequest = {
          id: reqId,
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: selectedPlan,
          planName: currentPlanObj.name,
          amount: currentPlanObj.price,
          paymentMethod: 'crypto',
          cryptoCurrency: selectedCryptoCoin,
          cryptoNetwork: currentCoinWallet.network,
          cryptoAmount: calculatedCryptoAmount,
          cryptoWalletAddress: currentCoinWallet.address,
          transactionId: txId,
          bank: `Криптовалюта (${selectedCryptoCoin})`,
          photoUrl: receiptPhoto || undefined,
          createdAt: new Date().toISOString(),
          status: 'pending',
        };
        if (onAddPaymentRequest) onAddPaymentRequest(newReq);
        const planExpiry = calculatePlanExpiry(selectedPlan);
        onUpdateSubscription({
          userId: uId,
          username: uName,
          firstName: uFirst,
          plan: selectedPlan,
          status: 'pending_approval',
          activatedAt: planExpiry.activatedAt,
          expiresAt: planExpiry.expiresAt,
          paymentMethod: 'crypto',
          transactionId: txId,
          pendingPaymentId: reqId,
        });
      }
      setPaymentSuccess(true);
    } catch (e) {
      console.warn('Backend crypto payment submit failed, using local queue item:', e);
      const reqId = `pay-req-${Date.now()}`;
      const newReq: PaymentRequest = {
        id: reqId,
        userId: uId,
        username: uName,
        firstName: uFirst,
        plan: selectedPlan,
        planName: currentPlanObj.name,
        amount: currentPlanObj.price,
        paymentMethod: 'crypto',
        cryptoCurrency: selectedCryptoCoin,
        cryptoNetwork: currentCoinWallet.network,
        cryptoAmount: calculatedCryptoAmount,
        cryptoWalletAddress: currentCoinWallet.address,
        transactionId: txId,
        bank: `Криптовалюта (${selectedCryptoCoin})`,
        photoUrl: receiptPhoto || undefined,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };
      if (onAddPaymentRequest) onAddPaymentRequest(newReq);
      const planExpiry = calculatePlanExpiry(selectedPlan);
      onUpdateSubscription({
        userId: uId,
        username: uName,
        firstName: uFirst,
        plan: selectedPlan,
        status: 'pending_approval',
        activatedAt: planExpiry.activatedAt,
        expiresAt: planExpiry.expiresAt,
        paymentMethod: 'crypto',
        transactionId: txId,
        pendingPaymentId: reqId,
      });
      setPaymentSuccess(true);
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${isLight ? 'bg-slate-900/60' : 'bg-slate-950/80'} backdrop-blur-md animate-fadeIn`}>
      <div className={`${isLight ? 'bg-white border-slate-200 text-slate-900 shadow-2xl' : 'bg-[#0d161d] border-slate-800 text-white shadow-2xl'} border rounded-3xl w-full max-w-5xl max-h-[92vh] overflow-y-auto flex flex-col transition-colors`}>
        
        {/* Header */}
        <div className={`p-6 border-b ${isLight ? 'border-slate-200 bg-white/95 text-slate-900' : 'border-slate-800 bg-[#0d161d]/95 text-white'} flex items-center justify-between sticky top-0 backdrop-blur-md z-10 transition-colors`}>
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-2xl ${isLight ? 'bg-amber-100 text-amber-600 border border-amber-300' : 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-amber-500/30 text-amber-400'}`}>
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <h2 className={`text-xl font-black ${isLight ? 'text-slate-900' : 'text-white'} flex items-center gap-2`}>
                {t('sub_modal_title')}
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold border ${isLight ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'}`}>
                  {language === 'en' ? 'Fast Bank Transfer (SBP)' : 'СБП Оплата'}
                </span>
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {t('sub_modal_subtitle')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition ${isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 flex-1">
          {promoSuccessInfo ? (
            <div className="py-10 text-center space-y-5 max-w-lg mx-auto animate-fadeIn">
              <div className={`w-20 h-20 mx-auto rounded-3xl ${isLight ? 'bg-emerald-100 text-emerald-600 border-emerald-300 shadow-emerald-500/10' : 'bg-gradient-to-br from-emerald-500/20 via-teal-500/20 to-amber-500/20 text-emerald-400 border-emerald-500/40 shadow-emerald-500/10'} border flex items-center justify-center shadow-xl`}>
                <Sparkles className={`w-10 h-10 ${isLight ? 'text-emerald-600' : 'text-emerald-300'} animate-pulse`} />
              </div>
              <div>
                <span className={`text-[11px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${isLight ? 'text-emerald-700 bg-emerald-100 border-emerald-300' : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'}`}>
                  {language === 'ru' ? 'Успешная активация' : 'Successful Activation'}
                </span>
                <h3 className={`text-2xl font-black ${isLight ? 'text-slate-900' : 'text-white'} mt-2`}>
                  {language === 'ru' ? 'Промокод успешно активирован!' : 'Promo code activated successfully!'}
                </h3>
                <p className={`text-sm ${isLight ? 'text-slate-600' : 'text-slate-300'} mt-1`}>
                  {language === 'ru' ? 'Вам подключен тариф ' : 'You are now on plan '}
                  <strong className={isLight ? 'text-amber-600' : 'text-amber-300'}>{promoSuccessInfo.planName}</strong>
                  {language === 'ru' ? ' на ' : ' for '}
                  <strong className={isLight ? 'text-emerald-600' : 'text-emerald-400'}>
                    {promoSuccessInfo.durationDays} {language === 'ru' ? 'дн.' : 'days'}
                  </strong>
                </p>
              </div>

              <div className={`p-4 ${isLight ? 'bg-slate-50 border-emerald-300 text-slate-700' : 'bg-slate-900/90 border-emerald-500/30 text-slate-300'} border rounded-2xl text-xs space-y-2 text-left shadow-lg`}>
                <div className="flex items-center justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{language === 'ru' ? 'Статус подписки:' : 'Subscription status:'}</span>
                  <span className={`${isLight ? 'text-emerald-700' : 'text-emerald-300'} font-bold flex items-center gap-1.5`}>
                    <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                    {language === 'ru' ? 'Активна и доступна' : 'Active and available'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{language === 'ru' ? 'Активированный тариф:' : 'Activated plan:'}</span>
                  <span className={`${isLight ? 'text-slate-900' : 'text-white'} font-black`}>{promoSuccessInfo.planName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{language === 'ru' ? 'Срок доступа:' : 'Access duration:'}</span>
                  <span className={`${isLight ? 'text-amber-600' : 'text-amber-300'} font-bold`}>
                    {promoSuccessInfo.durationDays} {language === 'ru' ? 'дней' : 'days'}
                  </span>
                </div>
                <div className={`pt-2 border-t ${isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'} text-[11px]`}>
                  {language === 'ru'
                    ? '✨ Доступ ко всем AI-функциям, распознаванию блюд и глюкометров открыт немедленно!'
                    : '✨ Access to all AI features, food and glucometer recognition is unlocked immediately!'}
                </div>
              </div>

              <button
                onClick={() => {
                  setPromoSuccessInfo(null);
                  onClose();
                }}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 text-slate-950 font-black rounded-xl text-sm shadow-xl shadow-emerald-500/20 hover:brightness-110 active:scale-95 transition"
              >
                {language === 'en' ? 'Start Using' : 'Начать использование'}
              </button>
            </div>
          ) : paymentSuccess ? (
            <div className="py-12 text-center space-y-4 max-w-md mx-auto animate-fadeIn">
              <div className={`w-20 h-20 mx-auto rounded-full ${isLight ? 'bg-amber-100 text-amber-600 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/40'} border flex items-center justify-center`}>
                <Clock className="w-10 h-10 animate-pulse" />
              </div>
              <h3 className={`text-2xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {language === 'en' ? 'Payment submitted for verification!' : 'Платеж отправлен на подтверждение!'}
              </h3>
              <p className={`text-sm ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                {language === 'en' ? (
                  <>Application to activate plan <strong className={`${isLight ? 'text-amber-600' : 'text-amber-400'} uppercase`}>{currentPlanObj.name}</strong> was submitted to the <strong className={isLight ? 'text-amber-700' : 'text-amber-300'}>Waiting List</strong>.</>
                ) : (
                  <>Заявка на активацию тарифа <strong className={`${isLight ? 'text-amber-600' : 'text-amber-400'} uppercase`}>{selectedPlan}</strong> занесена в <strong className={isLight ? 'text-amber-700' : 'text-amber-300'}>Лист ожидания</strong>.</>
                )}
              </p>
              <div className={`p-4 ${isLight ? 'bg-slate-50 border-amber-300 text-slate-700' : 'bg-slate-900/90 border-amber-500/30 text-slate-300'} border rounded-2xl text-xs space-y-1.5 text-left`}>
                <div className="flex justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                    {language === 'en' ? 'Request Status:' : 'Статус заявки:'}
                  </span>
                  <span className={`${isLight ? 'text-amber-700' : 'text-amber-300'} font-bold flex items-center gap-1`}>
                    <Clock className={`w-3 h-3 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                    {language === 'en' ? '⏳ Under review by administrator' : '⏳ В обработке у администратора'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                    {selectedPayChannel === 'crypto' 
                      ? (language === 'en' ? 'Transaction Hash (TXID):' : 'ID транзакции (TXID):') 
                      : (language === 'en' ? 'SBP Transaction ID:' : 'ID транзакции СБП:')}
                  </span>
                  <span className={`font-mono ${isLight ? 'text-slate-900' : 'text-white'} font-bold`}>{transactionRef}</span>
                </div>
                <div className="flex justify-between">
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                    {selectedPayChannel === 'crypto' 
                      ? (language === 'en' ? 'Method / Cryptocurrency:' : 'Способ / Криптовалюта:') 
                      : (language === 'en' ? 'Bank:' : 'Банк:')}
                  </span>
                  <span className={`${isLight ? 'text-slate-800' : 'text-slate-200'} font-bold`}>
                    {selectedPayChannel === 'crypto' ? `💎 ${selectedCryptoCoin} (${cryptoData.wallets[selectedCryptoCoin]?.network || ''})` : selectedBank}
                  </span>
                </div>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {selectedPayChannel === 'crypto'
                  ? (language === 'en' 
                      ? 'After verifying the transaction on the blockchain, the administrator will approve the request and activate your plan. You will receive a Telegram notification.'
                      : 'После проверки поступления транзакции в блокчейне администратор подтвердит заявку и активирует тариф. Вы получите уведомление в Telegram.')
                  : (language === 'en'
                      ? 'After verifying the transfer in online banking, the administrator will activate access. You will receive a notification from the Telegram bot.'
                      : 'После проверки перевода в банк-клиенте администратор активирует доступ. Вы получите сообщение от Telegram-бота.')}
              </p>
              <button
                onClick={onClose}
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black rounded-xl text-sm shadow-lg shadow-amber-500/20 transition active:scale-95"
              >
                {language === 'en' ? 'Got it, close' : 'Понятно, закрыть'}
              </button>
            </div>
          ) : paymentStep === 'plans' ? (
            <div className="space-y-6">
              {/* Active Paid Subscription Info & Immediate Cancel Button */}
              {subscription.plan !== 'free' && subscription.status === 'active' && (() => {
                const statusDetails = getSubscriptionStatusDetails(subscription, language);
                const isLifetime = subscription.plan === 'vip_lifetime';
                const isVipYear = subscription.plan === 'vip';
                const isPro = subscription.plan === 'pro';
                const isVipMonth = subscription.plan === 'vip_1m' || subscription.plan === 'vip_2w';

                const actDateStr = subscription.activatedAt 
                  ? new Date(subscription.activatedAt).toLocaleString(language === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) 
                  : null;
                const expDateStr = isLifetime
                  ? (language === 'en' ? 'Perpetual (Forever • No downgrades)' : 'Бессрочно (Навсегда • Без переключений)')
                  : subscription.expiresAt
                  ? new Date(subscription.expiresAt).toLocaleString(language === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                  : (language === 'en' ? 'Perpetual' : 'Бессрочно');

                return (
                  <div className={`${isLight ? 'bg-gradient-to-r from-amber-50/70 via-indigo-50/50 to-white border-amber-400/50 shadow-md' : 'bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/40 border-amber-500/40 shadow-xl'} border rounded-2xl p-4 sm:p-5 space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className={`p-2.5 rounded-xl ${isLight ? 'bg-amber-100 border-amber-300 text-amber-600' : 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border-amber-500/30 text-amber-400'} border shrink-0 mt-0.5`}>
                          <Crown className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-xs font-black ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                              {language === 'en' ? 'Current Plan:' : 'Текущий тариф:'}
                            </span>
                            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'} border uppercase tracking-wide`}>
                              {isLifetime 
                                ? (language === 'en' ? '💎 VIP LIFETIME' : '💎 VIP НАВСЕГДА') 
                                : isVipYear 
                                ? (language === 'en' ? '👑 VIP ANNUAL' : '👑 VIP ГОДОВОЙ') 
                                : isPro 
                                ? (language === 'en' ? '🌟 PRO PREMIUM' : '🌟 PRO ПРЕМИУМ') 
                                : isVipMonth 
                                ? (language === 'en' ? '⚡ PRO (1 MONTH FOR 1 ₽)' : '⚡ PRO (1 МЕСЯЦ ЗА 1 ₽)') 
                                : subscription.plan.replace('_', ' ').toUpperCase()}
                            </span>
                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                              statusDetails.isLifetime 
                                ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40')
                                : statusDetails.isExpired 
                                ? (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/10 text-rose-300 border-rose-500/40')
                                : (isLight ? 'bg-teal-100 text-teal-800 border-teal-300' : 'bg-teal-500/10 text-teal-300 border-teal-500/40')
                            }`}>
                              {statusDetails.badgeText}
                            </span>
                          </div>
                          <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'} flex flex-wrap items-center gap-x-4 gap-y-1 pt-1`}>
                            {actDateStr && (
                              <span>
                                {language === 'en' ? '🚀 Activated: ' : '🚀 Активирован: '}
                                <strong className={`${isLight ? 'text-slate-800' : 'text-slate-100'} font-semibold`}>{actDateStr}</strong>
                              </span>
                            )}
                            <span>
                              {language === 'en' ? '⏳ Valid until: ' : '⏳ Действует до: '}
                              <strong className={`${isLight ? 'text-amber-700' : 'text-amber-300'} font-semibold`}>{expDateStr}</strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Strict duration rule badge */}
                    <div className={`text-[11px] rounded-xl ${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/60 border-slate-800 text-slate-300'} border p-3 space-y-1.5`}>
                      <div className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'} flex items-center gap-1.5`}>
                        <CheckCircle2 className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                        <span>{language === 'en' ? 'Plan validity rule:' : 'Правило действия тарифа:'}</span>
                      </div>
                      <p className={`${isLight ? 'text-slate-600' : 'text-slate-400'} leading-relaxed`}>
                        {isLifetime ? (
                          language === 'en' ? (
                            <>The <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>VIP Lifetime</strong> plan is permanently attached to your account and <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>always works</strong> with no time limits or plan changes.</>
                          ) : (
                            <>Тариф <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>VIP Навсегда</strong> привязан к вашему аккаунту навсегда и <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>работает всегда</strong> без ограничений по времени и без переключений.</>
                          )
                        ) : isVipYear ? (
                          language === 'en' ? (
                            <>The <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>VIP</strong> plan is active from activation time for <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>exactly 1 year (365 days)</strong>. After 1 year, the account automatically switches to the free <strong className={isLight ? 'text-slate-800 font-bold' : 'text-slate-200'}>Free</strong> plan.</>
                          ) : (
                            <>Тариф <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>VIP</strong> привязан ко времени активации и работает <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>ровно 1 год (365 дней)</strong>. По истечении 1 года аккаунт автоматически переключается на бесплатный тариф <strong className={isLight ? 'text-slate-800 font-bold' : 'text-slate-200'}>Free</strong>.</>
                          )
                        ) : isPro ? (
                          language === 'en' ? (
                            <>The <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>PRO</strong> plan is active for <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>exactly 1 month (30 days)</strong>. After 1 month, the account automatically reverts to <strong className={isLight ? 'text-slate-800 font-bold' : 'text-slate-200'}>Free</strong> (or renews if auto-renewal is active).</>
                          ) : (
                            <>Тариф <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>PRO</strong> привязан ко времени активации и работает <strong className={isLight ? 'text-amber-700 font-bold' : 'text-amber-300'}>ровно 1 месяц (30 дней)</strong>. По истечении месяца аккаунт автоматически переключается на бесплатный тариф <strong className={isLight ? 'text-slate-800 font-bold' : 'text-slate-200'}>Free</strong> (или продлевается при активном автопродлении).</>
                          )
                        ) : (
                          language === 'en' ? (
                            <>The promo plan for <strong className={isLight ? 'text-purple-700 font-bold' : 'text-purple-300'}>1 ₽</strong> is active for <strong className={isLight ? 'text-purple-700 font-bold' : 'text-purple-300'}>exactly 1 month (30 days)</strong>. Afterward, the subscription auto-renews to <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>PRO at 290 ₽/mo</strong> (can be disabled anytime in tariff plans).</>
                          ) : (
                            <>Промо-тариф за <strong className={isLight ? 'text-purple-700 font-bold' : 'text-purple-300'}>1 ₽</strong> действует <strong className={isLight ? 'text-purple-700 font-bold' : 'text-purple-300'}>ровно 1 месяц (30 дней)</strong>. По истечении срока подписка автоматически переходит на тариф <strong className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300'}>PRO за 290 ₽/мес</strong> (отключить можно в любой момент в тарифных планах).</>
                          )
                        )}
                      </p>
                    </div>

                    {/* Auto-Renewal (Рекуррентные автоплатежи) Control Card */}
                    {!isLifetime && (
                      <div className={`p-4 rounded-xl border ${isLight ? 'bg-white border-blue-200 shadow-xs' : 'bg-slate-950/80 border-blue-500/30'} space-y-3`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className={`p-2 rounded-lg ${isLight ? 'bg-blue-100 text-blue-700' : 'bg-blue-500/20 text-blue-300'} shrink-0 mt-0.5`}>
                              <CreditCard className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                  {language === 'en' ? 'Monthly Auto-payment (Auto-renewal)' : 'Ежемесячный автоплатёж (Автопродление)'}
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  subscription.autoRenew
                                    ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40')
                                    : (isLight ? 'bg-slate-100 text-slate-600 border-slate-300' : 'bg-slate-800 text-slate-400 border-slate-700')
                                }`}>
                                  {subscription.autoRenew ? (language === 'en' ? 'Enabled' : 'Включено') : (language === 'en' ? 'Disabled' : 'Отключено')}
                                </span>
                              </div>
                              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} pt-0.5`}>
                                {subscription.savedPaymentMethodId || subscription.cardLast4 ? (
                                  <>
                                    <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                                      {language === 'en' ? 'Linked card: ' : 'Привязанная карта: '}•••• {subscription.cardLast4 || '****'} {subscription.cardType ? `(${subscription.cardType.toUpperCase()})` : ''}
                                    </span>
                                    <span className="block mt-0.5">
                                      {subscription.autoRenew
                                        ? (language === 'en' 
                                            ? `Auto-renewal is active: payment will be charged on ${expDateStr}. The card can be unlinked in 1 click anytime without losing prepaid access.`
                                            : `Автопродление активно: списание по тарифу произойдёт ${expDateStr}. Карту можно отвязать в 1 клик в любой момент без потери оплаченного срока.`)
                                        : (language === 'en'
                                            ? 'Auto-renewal is disabled: no recurring charges will occur. Prepaid access remains valid until expiration.'
                                            : 'Автопродление отключено: повторных списаний не будет. Оплаченный доступ действует до окончания оплаченного срока.')}
                                    </span>
                                  </>
                                ) : (
                                  <span>
                                    {language === 'en' 
                                      ? 'No bank card linked (no automatic charges). Saved only with your consent during online checkout via YooKassa.'
                                      : 'Банковская карта не привязана (автосписания не производятся). Сохраняется только при вашем согласии при онлайн-оплате через ЮKassa.'}
                                  </span>
                                )}
                              </p>
                              {(subscription.rolloverTargetPlan === 'pro' || subscription.plan === 'vip_1m' || subscription.plan === 'vip_2w') && (
                                <div className={`mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                                  isLight ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-purple-950/60 text-purple-300 border border-purple-500/30'
                                }`}>
                                  <span>
                                    {language === 'en' 
                                      ? `🔄 Renewal: after 1 month switches to PRO (${subscription.rolloverPrice || 290} ₽/mo)`
                                      : `🔄 Продление: через месяц переход на тариф PRO (${subscription.rolloverPrice || 290} ₽/мес)`}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                            <button
                              type="button"
                              disabled={isUpdatingAutoRenew || (!subscription.autoRenew && !subscription.savedPaymentMethodId && !subscription.cardLast4)}
                              onClick={() => {
                                if (subscription.savedPaymentMethodId || subscription.cardLast4 || subscription.autoRenew) {
                                  setShowUnlinkConfirmModal(true);
                                } else {
                                  handleRemoveSavedCard();
                                }
                              }}
                              title={language === 'en' ? 'Unlink bank card in 1 click' : 'Отвязать банковскую карту в 1 клик'}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border shadow-xs ${
                                subscription.autoRenew || subscription.savedPaymentMethodId || subscription.cardLast4
                                  ? (isLight ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/40')
                                  : (isLight ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-slate-800 text-slate-500 border-slate-700')
                              } disabled:opacity-50`}
                            >
                              {isUpdatingAutoRenew ? (
                                <Clock className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <X className="w-3.5 h-3.5 text-rose-500" />
                              )}
                              <span>{language === 'en' ? 'Unlink card' : 'Отвязать карту'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={isUpdatingAutoRenew}
                              onClick={() => handleToggleAutoRenew(!subscription.autoRenew)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                                subscription.autoRenew
                                  ? (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700')
                                  : (isLight ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                              } disabled:opacity-50`}
                            >
                              <Zap className="w-3.5 h-3.5" />
                              <span>
                                {subscription.autoRenew 
                                  ? (language === 'en' ? 'Pause auto-renewal' : 'Приостановить продление') 
                                  : (language === 'en' ? 'Enable auto-renewal' : 'Включить автопродление')}
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Step-by-step Card Unlinking Scenario for complete clarity */}
                        <div className={`mt-3 p-3.5 rounded-xl border ${isLight ? 'bg-slate-50/90 border-slate-200 text-slate-800' : 'bg-slate-900/60 border-slate-800/80 text-slate-200'} text-xs space-y-2.5`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold">
                              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span className={isLight ? 'text-slate-900 font-extrabold' : 'text-white font-extrabold'}>
                                {language === 'en' ? 'Clear scenario for unlinking card and cancelling subscription:' : 'Понятный сценарий отвязки карты и отмены подписки:'}
                              </span>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              {language === 'en' ? 'In 1 click • No hidden charges' : 'В 1 клик • Без скрытых списаний'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-[11px]">
                            <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-950/70 border-slate-800'}`}>
                              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 mb-1">
                                <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-bold">1</span>
                                <span>{language === 'en' ? 'Click «Unlink card»' : 'Нажмите «Отвязать карту»'}</span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400 leading-snug">
                                {language === 'en' ? 'The button is right here. No need to call, contact support or wait for operator confirmation.' : 'Кнопка находится прямо здесь. Не требуется звонить, писать в поддержку или ждать подтверждения оператора.'}
                              </p>
                            </div>

                            <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-950/70 border-slate-800'}`}>
                              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 mb-1">
                                <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-bold">2</span>
                                <span>{language === 'en' ? 'Instant deletion' : 'Мгновенное удаление'}</span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400 leading-snug">
                                {language === 'en' ? 'The YooKassa payment token is wiped from the database. All future charges are blocked forever.' : 'Платёжный токен ЮKassa стирается из базы. Все будущие списания навсегда блокируются.'}
                              </p>
                            </div>

                            <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-950/70 border-slate-800'}`}>
                              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 mb-1">
                                <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-bold">3</span>
                                <span>{language === 'en' ? 'Prepaid period retained' : 'Оплаченный срок сохраняется'}</span>
                              </div>
                              <p className="text-slate-600 dark:text-slate-400 leading-snug">
                                {language === 'en' ? `The plan remains active until ${expDateStr}. Afterwards, access smoothly reverts to Basic Free.` : `Тариф продолжает действовать до ${expDateStr}. После окончания срока доступ плавно переходит на базовый Free.`}
                              </p>
                            </div>
                          </div>

                          <div className={`text-[11px] flex items-start sm:items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'} pt-0.5`}>
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                            <span>{language === 'en' ? '100% guarantee: no hidden fees or charges after unlinking card.' : '100% гарантия: никаких скрытых комиссий или списаний после отвязки карты.'}</span>
                          </div>
                        </div>

                        {autoRenewNotice && (
                          <div className={`text-xs p-2 rounded-lg ${isLight ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-blue-950/60 text-blue-300 border-blue-500/40'} border animate-fadeIn`}>
                            {autoRenewNotice}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Promo Code Activation Banner */}
              <div className={`${isLight ? 'bg-gradient-to-r from-indigo-50/80 via-purple-50/60 to-white border-indigo-200' : 'bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-slate-900/90 border-indigo-500/30'} border rounded-2xl p-4 sm:p-5 shadow-lg`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl ${isLight ? 'bg-indigo-100 text-indigo-700 border border-indigo-200' : 'bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 text-indigo-300'}`}>
                      <Key className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'} flex items-center gap-2`}>
                        {language === 'en' ? 'Activation via Promo Code' : 'Активация по промокоду'}
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${isLight ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'}`}>
                          PRO & VIP
                        </span>
                      </h4>
                      <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {language === 'en' ? 'Got a promo code from the administrator? Enter it for instant activation' : 'Получили промокод от администратора? Введите его для мгновенной активации'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPromoInput(!showPromoInput)}
                    className={`px-3 py-1.5 rounded-xl ${isLight ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-700 border-indigo-300' : 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-500/40 text-indigo-300'} border text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto`}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>{showPromoInput ? (language === 'en' ? 'Hide form' : 'Скрыть форму') : (language === 'en' ? 'Enter promo code' : 'Ввести промокод')}</span>
                  </button>
                </div>

                {(showPromoInput || promoCodeInput || promoError) && (
                  <form onSubmit={handleRedeemPromo} className={`mt-4 pt-3 border-t ${isLight ? 'border-indigo-100' : 'border-slate-800/80'} space-y-3 animate-fadeIn`}>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={promoCodeInput}
                          onChange={(e) => {
                            setPromoCodeInput(e.target.value.toUpperCase());
                            setPromoError(null);
                          }}
                          placeholder={language === 'en' ? 'Enter promo code (e.g.: PRO-XXXXX)' : 'Введите промокод (например: PRO-XXXXX)'}
                          className={`w-full ${isLight ? 'bg-white border-indigo-300 text-indigo-950 placeholder:text-slate-400 focus:border-indigo-500' : 'bg-slate-950 border-indigo-500/40 text-indigo-200 placeholder:text-slate-600 focus:border-indigo-400'} border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-mono focus:outline-none uppercase`}
                        />
                        {promoCodeInput && (
                          <button
                            type="button"
                            onClick={() => setPromoCodeInput('')}
                            className={`absolute right-3 top-2.5 ${isLight ? 'text-slate-400 hover:text-slate-700' : 'text-slate-500 hover:text-white'}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isRedeemingPromo || !promoCodeInput.trim()}
                        className="px-5 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
                      >
                        {isRedeemingPromo ? (
                          <>
                            <Sparkles className="w-4 h-4 animate-spin" />
                            <span>{language === 'en' ? 'Checking...' : 'Проверка...'}</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            <span>{language === 'en' ? 'Activate' : 'Активировать'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {promoError && (
                      <div className={`p-2.5 ${isLight ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'} border rounded-xl text-xs flex items-center gap-2`}>
                        <AlertCircle className={`w-4 h-4 ${isLight ? 'text-rose-600' : 'text-rose-400'} shrink-0`} />
                        <span>{promoError}</span>
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Plans Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {activePlans.map((plan) => {
                  const isSelected = selectedPlan === plan.id;
                  const isCurrent = (subscription.status === 'active' || (plan.id === 'free' && (subscription.plan === 'free' || subscription.status === 'expired'))) && subscription.plan === plan.id;
                  const isVipLifetime = plan.id === 'vip_lifetime';
                  const isVipTrial = plan.id === 'vip_1m' || plan.id === 'vip_2w';
                  const isVip = plan.id === 'vip' || isVipTrial || isVipLifetime;
                  const isPro = plan.id === 'pro';
                  const isTrialUsed = isVipTrial && isVipTrialAlreadyUsed(subscription);

                  return (
                    <div
                      key={plan.id}
                      onClick={() => !isTrialUsed && setSelectedPlan(plan.id)}
                      className={`relative rounded-3xl border p-4 sm:p-5 flex flex-col justify-between cursor-pointer transition-all duration-200 ${
                        isTrialUsed && !isCurrent
                          ? (isLight ? 'border-slate-200 bg-slate-100/60 opacity-75 grayscale-[0.2]' : 'border-slate-800 bg-slate-900/30 opacity-75 grayscale-[0.2]')
                          : isSelected
                          ? isVipLifetime
                            ? (isLight ? 'border-amber-400 bg-gradient-to-b from-amber-50 via-white to-white shadow-xl shadow-amber-500/15 ring-2 ring-amber-400/60 scale-[1.02]' : 'border-amber-400 bg-gradient-to-b from-amber-950/60 via-slate-900 to-slate-900 shadow-xl shadow-amber-500/25 ring-2 ring-amber-400/60 scale-[1.02]')
                            : isVip
                            ? isVipTrial
                              ? (isLight ? 'border-purple-400 bg-gradient-to-b from-purple-50 via-white to-white shadow-xl shadow-purple-500/15 ring-2 ring-purple-400/50 scale-[1.02]' : 'border-purple-500 bg-gradient-to-b from-purple-950/50 to-slate-900 shadow-xl shadow-purple-500/15 ring-2 ring-purple-500/50 scale-[1.02]')
                              : (isLight ? 'border-indigo-400 bg-gradient-to-b from-indigo-50 via-white to-white shadow-xl shadow-indigo-500/15 ring-2 ring-indigo-400/50 scale-[1.02]' : 'border-indigo-500 bg-gradient-to-b from-indigo-950/50 to-slate-900 shadow-xl shadow-indigo-500/15 ring-2 ring-indigo-500/50 scale-[1.02]')
                            : isPro
                            ? (isLight ? 'border-emerald-400 bg-gradient-to-b from-emerald-50 via-white to-white shadow-xl shadow-emerald-500/15 ring-2 ring-emerald-400/50 scale-[1.02]' : 'border-emerald-500 bg-gradient-to-b from-emerald-950/50 to-slate-900 shadow-xl shadow-emerald-500/10 ring-2 ring-emerald-500/50 scale-[1.02]')
                            : (isLight ? 'border-slate-300 bg-slate-100 shadow-lg ring-2 ring-slate-400/50' : 'border-slate-600 bg-slate-900/90 shadow-lg ring-2 ring-slate-500/50')
                          : isVipLifetime
                          ? (isLight ? 'border-amber-300 bg-gradient-to-b from-amber-50/40 to-white hover:border-amber-400 hover:shadow-md' : 'border-amber-500/40 bg-gradient-to-b from-amber-950/20 to-slate-900/70 hover:border-amber-400/70 hover:bg-slate-900/80')
                          : (isLight ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80 shadow-sm' : 'border-slate-800 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900/70')
                      }`}
                    >
                      {(plan.badge || isTrialUsed) && (
                        <div className={`absolute -top-3 right-3 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shadow-md ${
                          isTrialUsed && !isCurrent
                            ? 'bg-slate-700 text-slate-300'
                            : isVipLifetime
                            ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-white animate-pulse'
                            : isVipTrial
                            ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                            : isPro
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-emerald-500/30'
                            : 'bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950'
                        }`}>
                          {isTrialUsed && !isCurrent ? (language === 'en' ? 'Already Used (1x)' : 'Использован (1 раз)') : plan.badge}
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          {isVipLifetime ? (
                            <span className={`p-2 rounded-xl ${isLight ? 'bg-amber-100 text-amber-600 ring-1 ring-amber-300' : 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/50'}`}>
                              <Crown className={`w-5 h-5 ${isLight ? 'text-amber-600 fill-amber-500' : 'text-amber-300 fill-amber-300'}`} />
                            </span>
                          ) : isVip ? (
                            <span className={`p-2 rounded-xl ${isVipTrial ? (isLight ? 'bg-purple-100 text-purple-600' : 'bg-purple-500/20 text-purple-400') : (isLight ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/20 text-indigo-400')}`}>
                              <Crown className="w-5 h-5" />
                            </span>
                          ) : isPro ? (
                            <span className={`p-2 rounded-xl ${isLight ? 'bg-emerald-100 text-emerald-600 ring-1 ring-emerald-300' : 'bg-lime-500/20 text-lime-400 ring-1 ring-lime-400/40'}`}>
                              <Zap className="w-5 h-5" />
                            </span>
                          ) : (
                            <span className={`p-2 rounded-xl ${isLight ? 'bg-slate-100 text-slate-500' : 'bg-slate-800 text-slate-400'}`}>
                              <ShieldCheck className="w-5 h-5" />
                            </span>
                          )}
                          <div>
                            <h3 className={`text-base font-black ${
                              isLight 
                                ? (isPro ? 'text-emerald-700' : isVipLifetime ? 'text-amber-800' : isVip ? 'text-indigo-900' : 'text-slate-900') 
                                : (isPro ? 'text-lime-400' : 'text-white')
                            }`}>{plan.name}</h3>
                            <p className={`text-[10px] ${
                              isLight 
                                ? (isPro ? 'text-emerald-600 font-medium' : 'text-slate-500') 
                                : (isPro ? 'text-lime-300/90 font-medium' : 'text-slate-400')
                            }`}>
                              {isTrialUsed && !isCurrent
                                ? (language === 'en' ? 'Available once per account (already activated)' : 'Доступен 1 раз для каждого пользователя (использован)')
                                : plan.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className={`py-2 border-y ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
                          <div className="flex items-baseline gap-1">
                            <span className={`text-2xl sm:text-3xl font-black ${
                              isLight 
                                ? (isPro ? 'text-emerald-700' : isVipLifetime ? 'text-amber-800' : 'text-slate-900') 
                                : (isPro ? 'text-lime-400' : 'text-white')
                            }`}>
                              {plan.price === 0 ? (language === 'en' ? 'Free' : 'Бесплатно') : `${plan.price} ₽`}
                            </span>
                            {plan.price > 0 && (
                              <span className={`text-[11px] font-semibold ${
                                isLight 
                                  ? (isPro ? 'text-emerald-600' : 'text-slate-500') 
                                  : (isPro ? 'text-lime-300/90' : 'text-slate-400')
                              }`}>{plan.period}</span>
                            )}
                          </div>
                          {(plan.rolloverPlan === 'pro' || plan.rolloverPrice || plan.id === 'vip_1m' || plan.id === 'vip_2w' || plan.rolloverText) && (
                            <div className={`mt-1 text-[10px] font-bold ${isLight ? 'text-purple-700' : 'text-purple-300'}`}>
                              {plan.rolloverText !== undefined && plan.rolloverText !== ''
                                ? plan.rolloverText
                                : (language === 'en' ? `⚡ then ${plan.rolloverPrice || 290} ₽/mo (PRO plan)` : `⚡ далее ${plan.rolloverPrice || 290} ₽/мес (тариф PRO)`)}
                            </div>
                          )}
                        </div>

                        <ul className={`space-y-1.5 text-[11px] ${
                          isLight 
                            ? (isPro ? 'text-emerald-900' : 'text-slate-700') 
                            : (isPro ? 'text-lime-300' : 'text-slate-300')
                        }`}>
                          {plan.features.map((feat, idx) => {
                            const cap = detectCapabilityForFeatureText(feat);
                            return (
                              <li key={idx} className="flex items-start justify-between gap-1.5 group">
                                <div className="flex items-start gap-1.5 flex-1">
                                  <Check className={`w-3.5 h-3.5 ${
                                    isLight 
                                      ? (isPro ? 'text-emerald-600' : 'text-emerald-600') 
                                      : (isPro ? 'text-lime-400' : 'text-emerald-400')
                                  } shrink-0 mt-0.5`} />
                                  <span className={isLight ? (isPro ? 'text-emerald-950 font-medium' : 'text-slate-700') : (isPro ? 'text-lime-200 font-medium' : '')}>{feat}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFeaturePreviewModal({ title: feat, capability: cap });
                                  }}
                                  className={`p-1 rounded transition shrink-0 opacity-70 group-hover:opacity-100 ${
                                    isLight ? 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100' : 'text-slate-500 hover:text-lime-400 hover:bg-slate-800'
                                  }`}
                                  title={language === 'en' ? 'Open visual feature overview' : 'Открыть визуальный обзор функции'}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      <div className="pt-4">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isTrialUsed && !isCurrent) return;
                            setSelectedPlan(plan.id);
                            if (plan.id === 'free') {
                              onUpdateSubscription({
                                ...subscription,
                                plan: 'free',
                              });
                              onClose();
                            } else if (isVipTrial && (plan.price === 0 || !plan.price)) {
                              handleActivateFreeVipTrial();
                            } else {
                              setSelectedPayChannel('yookassa');
                              setPaymentStep('sbp_pay');
                            }
                          }}
                          disabled={isActivating || (isTrialUsed && !isCurrent)}
                          className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition ${
                            isCurrent
                              ? (isLight ? 'bg-slate-100 text-slate-500 border border-slate-200' : 'bg-slate-800 text-slate-400 border border-slate-700')
                              : isTrialUsed && !isCurrent
                              ? (isLight ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed' : 'bg-slate-800/80 text-slate-500 border border-slate-700/50 cursor-not-allowed')
                              : isVipLifetime
                              ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 hover:brightness-110 shadow-lg shadow-amber-500/25'
                              : isVipTrial
                              ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white hover:brightness-110 shadow-lg shadow-purple-500/20'
                              : isVip
                              ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white hover:brightness-110 shadow-lg shadow-indigo-500/20'
                              : isPro
                              ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 text-white hover:brightness-110 shadow-lg shadow-emerald-500/25 ring-1 ring-emerald-400/40'
                              : (isLight ? 'bg-slate-800 text-white hover:bg-slate-900 shadow-sm' : 'bg-slate-800 text-white hover:bg-slate-700')
                          }`}
                        >
                          {isCurrent
                            ? t('sub_btn_current')
                            : isTrialUsed && !isCurrent
                            ? (language === 'en' ? 'Used (1 Time Only)' : 'Использован (1 раз)')
                            : plan.id === 'free'
                            ? (language === 'en' ? 'Switch to Free' : 'Перейти на Free')
                            : isVipTrial && (plan.price === 0 || !plan.price)
                            ? (language === 'en' ? '⚡ Try PRO (1 Month)' : '⚡ Попробовать PRO (1 месяц)')
                            : isVipTrial
                            ? '⚡ PRO 1 ₽'
                            : isVipLifetime
                            ? (language === 'en'
                                ? `💎 VIP Lifetime (${['Card', isCryptoEnabled ? 'Crypto' : null, isSbpEnabled ? 'SBP' : null].filter(Boolean).join(' / ')})`
                                : `💎 Навсегда (${['Карта', isCryptoEnabled ? 'Крипта' : null, isSbpEnabled ? 'СБП' : null].filter(Boolean).join(' / ')})`)
                            : (language === 'en'
                                ? `Pay (${['Card', isCryptoEnabled ? 'Crypto' : null, isSbpEnabled ? 'SBP' : null].filter(Boolean).join(' / ')})`
                                : `Оплатить (${['Карта', isCryptoEnabled ? 'Крипта' : null, isSbpEnabled ? 'СБП' : null].filter(Boolean).join(' / ')})`)}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* SBP Payment Details Step */
            <div className="space-y-6 max-w-2xl mx-auto">
              <button
                onClick={() => setPaymentStep('plans')}
                className={`text-xs font-bold ${isLight ? 'text-amber-700 hover:text-amber-800' : 'text-amber-400 hover:text-amber-300'} flex items-center gap-1`}
              >
                ← {language === 'en' ? 'Back to plan selection' : 'Вернуться к выбору тарифа'}
              </button>

              <div className={`${isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-900/80 border-slate-800'} border rounded-3xl p-6 space-y-6`}>
                <div className={`flex items-center justify-between border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-4`}>
                  <div>
                    <span className={`text-[10px] font-black uppercase tracking-widest ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                      {language === 'en' ? 'Selected Plan:' : 'Выбранный тариф:'}
                    </span>
                    <h3 className={`text-xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>{currentPlanObj.name}</h3>
                  </div>
                  <div className="text-right">
                    <div className={`text-2xl font-black ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>{currentPlanObj.price} ₽</div>
                    <div className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{currentPlanObj.period}</div>
                  </div>
                </div>

                {/* PAYMENT CHANNEL SELECTOR (SBP vs Crypto vs YooKassa) */}
                <div className="space-y-2">
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block`}>
                    {language === 'en' ? 'Select payment method:' : 'Выберите способ оплаты:'}
                  </label>
                  <div className={`grid ${enabledChannelsCount >= 3 ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3' : enabledChannelsCount === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-2`}>
                    {isYooKassaActive && (
                      <button
                        type="button"
                        onClick={() => setSelectedPayChannel('yookassa')}
                        className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                          activePayChannel === 'yookassa'
                            ? (isLight ? 'bg-blue-50 border-blue-400 text-blue-950 shadow-sm ring-2 ring-blue-400/30' : 'bg-blue-500/20 border-blue-500 text-blue-300 shadow-sm ring-2 ring-blue-500/30')
                            : (isLight ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white')
                        }`}
                      >
                        <div className={`p-2 rounded-xl shrink-0 ${activePayChannel === 'yookassa' ? 'bg-blue-500 text-white' : 'bg-slate-800 text-blue-400'}`}>
                          <CreditCard className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black">{language === 'en' ? 'Card Online' : 'Карта онлайн'}</div>
                          <div className="text-[10px] opacity-75">{language === 'en' ? 'YooKassa (Card / Mir / Sber)' : 'ЮKassa (МИР / Сбер)'}</div>
                        </div>
                      </button>
                    )}

                    {isCryptoEnabled && (
                      <button
                        type="button"
                        onClick={() => setSelectedPayChannel('crypto')}
                        className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                          activePayChannel === 'crypto'
                            ? (isLight ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-sm ring-2 ring-amber-400/30' : 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-sm ring-2 ring-amber-500/30')
                            : (isLight ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white')
                        }`}
                      >
                        <div className={`p-2 rounded-xl shrink-0 ${activePayChannel === 'crypto' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-400'}`}>
                          <Coins className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black flex items-center gap-1">
                            <span>{language === 'en' ? 'Cryptocurrency' : 'Криптовалюта'}</span>
                            <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 font-mono">{enabledCryptoCoins.join('•')}</span>
                          </div>
                          <div className="text-[10px] opacity-75">{language === 'en' ? 'Instant calculation' : 'Моментальный расчёт'}</div>
                        </div>
                      </button>
                    )}

                    {isSbpEnabled && (
                      <button
                        type="button"
                        onClick={() => setSelectedPayChannel('sbp')}
                        className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                          activePayChannel === 'sbp'
                            ? (isLight ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-sm ring-2 ring-emerald-400/30' : 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm ring-2 ring-emerald-500/30')
                            : (isLight ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white')
                        }`}
                      >
                        <div className={`p-2 rounded-xl shrink-0 ${activePayChannel === 'sbp' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-emerald-400'}`}>
                          <QrCode className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black">{language === 'en' ? 'SBP Bank Transfer' : 'СБП перевод'}</div>
                          <div className="text-[10px] opacity-75">{language === 'en' ? 'By phone number' : 'По номеру телефона'}</div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* FLOW 1: CRYPTOCURRENCY PAYMENT (BTC, USDT, TON) */}
                {activePayChannel === 'crypto' && isCryptoEnabled && (() => {
                  const currentCoinWallet = cryptoData.wallets[activeCryptoCoin] || DEFAULT_CRYPTO_REQUISITES.wallets[activeCryptoCoin];
                  const calculatedCryptoAmount = formatCryptoAmount(currentPlanObj.price, activeCryptoCoin, currentCoinWallet.rateRub);

                  return (
                    <div className="space-y-5 animate-fadeIn">
                      {/* Coin Selector */}
                      <div className="space-y-2">
                        <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center justify-between`}>
                          <span>{language === 'en' ? 'Select coin to pay:' : 'Выберите монету для оплаты:'}</span>
                          <span className="text-[11px] font-normal text-amber-500 font-mono">
                            {language === 'en' 
                              ? `Rate: 1 ${activeCryptoCoin} ≈ ${currentCoinWallet.rateRub.toLocaleString('en-US')} ₽`
                              : `Курс: 1 ${activeCryptoCoin} ≈ ${currentCoinWallet.rateRub.toLocaleString('ru-RU')} ₽`}
                          </span>
                        </label>
                        <div className={`grid ${enabledCryptoCoins.length === 3 ? 'grid-cols-3' : enabledCryptoCoins.length === 2 ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                          {enabledCryptoCoins.map((coin) => {
                            const w = cryptoData.wallets[coin] || DEFAULT_CRYPTO_REQUISITES.wallets[coin];
                            const isSelected = activeCryptoCoin === coin;
                            const coinAmt = formatCryptoAmount(currentPlanObj.price, coin, w.rateRub);
                            return (
                              <button
                                key={coin}
                                type="button"
                                onClick={() => {
                                  setSelectedCryptoCoin(coin);
                                  setCryptoTxHash('');
                                  setTransactionRef(`TXID-${coin}-${Math.floor(Math.random() * 899999 + 100000)}`);
                                }}
                                className={`p-3 rounded-2xl border text-left transition-all ${
                                  isSelected
                                    ? (isLight
                                        ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-md ring-2 ring-amber-400/40'
                                        : 'bg-gradient-to-br from-amber-500/20 via-orange-500/10 to-slate-900 border-amber-500 text-white shadow-lg shadow-amber-500/10 ring-2 ring-amber-500/30')
                                    : (isLight
                                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700')
                                }`}
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm font-black flex items-center gap-1.5">
                                    {coin === 'BTC' ? '₿ BTC' : coin === 'USDT' ? '₮ USDT' : '💎 TON'}
                                  </span>
                                  {isSelected && (
                                    <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />
                                  )}
                                </div>
                                <div className="font-mono font-bold text-xs text-amber-400">
                                  {coinAmt} {coin}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                  {w.network.split(' ')[0]}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Current Wallet Details Card */}
                      <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'} border rounded-2xl p-4.5 space-y-4`}>
                        {/* Amount row */}
                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800/80">
                          <div>
                            <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} block`}>
                              {language === 'en' ? 'Amount to send:' : 'Сумма к переводу:'}
                            </span>
                            <div className="flex items-baseline gap-2">
                              <span className={`text-xl font-mono font-black ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                                {calculatedCryptoAmount} {selectedCryptoCoin}
                              </span>
                              <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                                (≈ {currentPlanObj.price.toLocaleString(language === 'en' ? 'en-US' : 'ru-RU')} ₽)
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(calculatedCryptoAmount);
                              setCopiedCryptoAmount(true);
                              setTimeout(() => setCopiedCryptoAmount(false), 2000);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition ${
                              isLight ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedCryptoAmount ? (language === 'en' ? 'Copied!' : 'Скопировано!') : (language === 'en' ? 'Copy' : 'Копировать')}</span>
                          </button>
                        </div>

                        {/* Network row */}
                        <div className="space-y-1">
                          <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} block`}>
                            {language === 'en' ? 'Network (Blockchain Network):' : 'Сеть перевода (Blockchain Network):'}
                          </span>
                          <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs font-bold ${
                            isLight ? 'bg-amber-50/80 border-amber-300 text-amber-900' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          }`}>
                            <span className="flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 text-amber-500" />
                              <span>{currentCoinWallet.network}</span>
                            </span>
                            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-500/20">
                              {language === 'en' ? 'Strictly this network' : 'Строго эта сеть'}
                            </span>
                          </div>
                        </div>

                        {/* Address row */}
                        <div className="space-y-1.5">
                          <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} block`}>
                            {language === 'en' ? 'Wallet address for payment:' : 'Адрес кошелька для перевода:'}
                          </span>
                          <div className={`p-3 rounded-xl border ${
                            isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900/90 border-slate-800 text-emerald-300'
                          } space-y-2`}>
                            <div className="font-mono text-xs break-all select-all font-bold">
                              {currentCoinWallet.address || (language === 'en' ? 'Wallet address not specified by administrator yet' : 'Адрес кошелька ещё не указан администратором')}
                            </div>
                            {currentCoinWallet.address && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(currentCoinWallet.address);
                                  setCopiedCryptoAddress(true);
                                  setTimeout(() => setCopiedCryptoAddress(false), 2000);
                                }}
                                className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                                  copiedCryptoAddress
                                    ? 'bg-emerald-500 text-slate-950 font-black'
                                    : (isLight ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300' : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40')
                                }`}
                              >
                                {copiedCryptoAddress ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>{language === 'en' ? 'Address copied to clipboard!' : 'Адрес скопирован в буфер!'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-4 h-4" />
                                    <span>{language === 'en' ? 'Copy wallet address' : 'Скопировать адрес кошелька'}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Memo / Tag if exists */}
                        {currentCoinWallet.memoOrTag && (
                          <div className="space-y-1.5">
                            <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} block`}>
                              Memo / Destination Tag:
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="flex-1 font-mono text-xs font-bold px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-amber-300">
                                {currentCoinWallet.memoOrTag}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(currentCoinWallet.memoOrTag || '');
                                  setCopiedCryptoMemo(true);
                                  setTimeout(() => setCopiedCryptoMemo(false), 2000);
                                }}
                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700"
                              >
                                {copiedCryptoMemo ? (language === 'en' ? 'Copied' : 'Скопировано') : (language === 'en' ? 'Copy' : 'Копировать')}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Global note */}
                        {cryptoData.note && (
                          <div className={`text-[11px] leading-relaxed ${isLight ? 'text-amber-800 bg-amber-50/60' : 'text-amber-300/90 bg-amber-500/10'} p-3 rounded-xl border border-amber-500/20`}>
                            ℹ️ {cryptoData.note}
                          </div>
                        )}
                      </div>

                      {/* TXID Input */}
                      <div className="space-y-2">
                        <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block`}>
                          {language === 'en' ? 'Transaction Hash (TXID) or transfer link:' : 'Хеш транзакции (TXID) или ссылка на перевод:'}
                        </label>
                        <input
                          type="text"
                          value={cryptoTxHash}
                          onChange={(e) => {
                            setCryptoTxHash(e.target.value);
                            setTransactionRef(e.target.value || `TXID-${selectedCryptoCoin}-${Math.floor(Math.random() * 899999 + 100000)}`);
                          }}
                          placeholder={language === 'en' 
                            ? `Paste transaction hash in ${currentCoinWallet.network.split(' ')[0]} network (e.g. 4a5e1e... or address)`
                            : `Вставьте Hash транзакции в сети ${currentCoinWallet.network.split(' ')[0]} (например: 4a5e1e... или адрес)`}
                          className={`w-full ${isLight ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-amber-600' : 'bg-slate-950 border-slate-800 text-white focus:border-amber-500'} border rounded-xl px-4 py-2.5 text-xs font-mono focus:outline-none`}
                        />
                        <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} block`}>
                          {language === 'en' 
                            ? 'Copy the Transaction Hash (TXID) from your crypto wallet or exchange after completing the transfer.'
                            : 'Скопируйте Transaction Hash (TXID) из вашего криптокошелька или биржи после отправки перевода.'}
                        </span>
                      </div>

                      {/* Screenshot upload */}
                      <div className={`space-y-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                        <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1.5`}>
                          <Camera className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                          <span>{language === 'en' ? 'Transfer screenshot from wallet (optional):' : 'Скриншот перевода из кошелька (опционально):'}</span>
                        </label>
                        <div className="flex items-center gap-3">
                          <label className={`px-3.5 py-2 rounded-xl ${isLight ? 'bg-slate-50 border-slate-300 hover:border-amber-500 text-slate-700 hover:text-slate-900' : 'bg-slate-950 border-slate-800 hover:border-amber-500 text-slate-300 hover:text-white'} border text-xs font-bold cursor-pointer transition flex items-center gap-2`}>
                            <Upload className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                            <span>{receiptPhoto ? (language === 'en' ? 'Change screenshot' : 'Изменить скриншот') : (language === 'en' ? 'Attach screenshot' : 'Прикрепить скриншот')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handlePhotoSelect}
                              className="hidden"
                            />
                          </label>
                          {receiptPhoto && (
                            <div className="relative group">
                              <img src={receiptPhoto} alt="Receipt" className="w-12 h-12 object-cover rounded-xl border border-amber-500/40 shadow-md" />
                              <button
                                type="button"
                                onClick={() => setReceiptPhoto(null)}
                                className="absolute -top-1.5 -right-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full p-1 shadow-md transition"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Submit button */}
                      <button
                        type="button"
                        onClick={handleConfirmCryptoPayment}
                        disabled={isActivating}
                        className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400 text-slate-950 font-black rounded-xl text-sm shadow-xl shadow-amber-500/25 hover:brightness-110 active:scale-95 transition disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isActivating ? (
                          <span>{language === 'en' ? 'Submitting verification request...' : 'Отправка заявки на подтверждение...'}</span>
                        ) : (
                          <>
                            <CheckCircle2 className="w-5 h-5" />
                            <span>
                              {language === 'en' 
                                ? `Confirm transfer of ${calculatedCryptoAmount} ${selectedCryptoCoin} (≈ ${currentPlanObj.price} ₽)`
                                : `Подтвердить перевод ${calculatedCryptoAmount} ${selectedCryptoCoin} (≈ ${currentPlanObj.price} ₽)`}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}

                {/* FLOW 2: YOOKASSA ONLINE PAYMENT FLOW */}
                {activePayChannel === 'yookassa' && isYooKassaActive && (
                  <div className="space-y-5 animate-fadeIn">
                    <div className={`${isLight ? 'bg-slate-50 border-blue-200' : 'bg-slate-950 border-blue-500/30'} border rounded-2xl p-5 space-y-4`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <CreditCard className={`w-5 h-5 ${isLight ? 'text-blue-600' : 'text-blue-400'}`} />
                          <span className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1
                              ? (language === 'en' ? 'Card payment with linking via YooKassa' : 'Оплата картой с привязкой через ЮKassa')
                              : (language === 'en' ? 'Online payment via YooKassa' : 'Оплата онлайн через ЮKassa')}
                          </span>
                        </div>
                        {yooKassaPublic.isTestMode && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'} border`}>
                            {language === 'en' ? 'Test Mode (Sandbox)' : 'Тестовый режим (Sandbox)'}
                          </span>
                        )}
                      </div>

                      {/* Supported payment badges */}
                      {(selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) ? (
                        <div className="space-y-2 pt-1 pb-1">
                          <div className="flex flex-wrap gap-2">
                            <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-emerald-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-emerald-400'} border text-[11px] font-black flex items-center gap-1`}>
                              🟢 {language === 'en' ? 'MIR Bank Card' : 'Банковская карта МИР'}
                            </span>
                            <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-blue-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-blue-400'} border text-[11px] font-black flex items-center gap-1`}>
                              🔵 Visa / Mastercard
                            </span>
                            <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-slate-100 border-slate-300 text-slate-400 line-through' : 'bg-slate-900/60 border-slate-800 text-slate-500 line-through'} border text-[11px] font-semibold flex items-center gap-1 opacity-70`}>
                              🚫 {language === 'en' ? 'SBP (unavailable for 1 ₽ plan)' : 'СБП (недоступно для тарифа 1 ₽)'}
                            </span>
                          </div>
                          <p className={`text-[11px] ${isLight ? 'text-purple-800' : 'text-purple-300'} font-medium`}>
                            {language === 'en' ? (
                              <>ℹ️ The 1 ₽ plan is activated <strong>only when entering bank card details</strong> for a monthly subscription. SBP payment is unavailable for the 1 ₽ plan.</>
                            ) : (
                              <>ℹ️ Тариф за 1 ₽ подключается <strong>только при заполнении реквизитов карты</strong> для ежемесячной подписки. Оплата через СБП для тарифа 1 ₽ недоступна.</>
                            )}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2 pt-1 pb-1">
                          <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-emerald-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-emerald-400'} border text-[11px] font-black flex items-center gap-1`}>
                            🟢 {language === 'en' ? 'MIR' : 'МИР'}
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-blue-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-blue-400'} border text-[11px] font-black flex items-center gap-1`}>
                            🔵 Visa / Mastercard
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-amber-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-amber-400'} border text-[11px] font-black flex items-center gap-1`}>
                            ⚡ {language === 'en' ? 'SBP (QR / Bank App)' : 'СБП (QR / Приложение банка)'}
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-emerald-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-emerald-300'} border text-[11px] font-black flex items-center gap-1`}>
                            🟢 SberPay
                          </span>
                          <span className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-slate-200 text-indigo-700 shadow-xs' : 'bg-slate-900 border-slate-800 text-indigo-300'} border text-[11px] font-black flex items-center gap-1`}>
                            🟣 Mir Pay
                          </span>
                        </div>
                      )}

                      <div className={`space-y-2 text-xs ${isLight ? 'text-slate-600 border-slate-200' : 'text-slate-300 border-slate-800/80'} border-t pt-3`}>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                          <span>
                            {language === 'en' ? (
                              <>Subscription is activated <strong>instantly</strong> after successful payment.</>
                            ) : (
                              <>Подписка активируется <strong>мгновенно</strong> после успешного списания.</>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                          <span>
                            {language === 'en'
                              ? 'Secure YooKassa gateway (Sberbank PJSC) with PCI DSS encryption.'
                              : 'Безопасный защищённый шлюз ЮKassa (ПАО Сбербанк) с шифрованием PCI DSS.'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                          <span>
                            {language === 'en'
                              ? 'An official digital receipt is sent to your email.'
                              : 'Официальный электронный чек высылается на вашу электронную почту.'}
                          </span>
                        </div>
                      </div>

                      {/* If there's a pending payment verification */}
                      {pendingYooPaymentId && (
                        <div className={`p-3.5 rounded-xl ${isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'} border text-xs space-y-2`}>
                          <div className="flex items-center justify-between">
                            <span className="font-bold flex items-center gap-1.5">
                              <Clock className={`w-4 h-4 ${isLight ? 'text-amber-600 animate-spin' : 'text-amber-400 animate-spin'}`} />
                              {language === 'en'
                                ? `Awaiting payment confirmation #${pendingYooPaymentId.slice(-8)}`
                                : `Ожидаем подтверждение платежа #${pendingYooPaymentId.slice(-8)}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => checkYooKassaPaymentStatus()}
                              disabled={isCheckingPayment}
                              className={`px-2.5 py-1 ${isLight ? 'bg-amber-500 text-white' : 'bg-amber-500 text-slate-950'} rounded-lg font-black text-[11px] hover:brightness-110 transition disabled:opacity-50`}
                            >
                              {isCheckingPayment
                                ? (language === 'en' ? 'Checking...' : 'Проверка...')
                                : (language === 'en' ? 'Check status' : 'Проверить статус')}
                            </button>
                          </div>
                          <p className={`text-[11px] ${isLight ? 'text-amber-800' : 'text-amber-200/80'}`}>
                            {language === 'en'
                              ? 'If you have already completed payment on YooKassa, click "Check status" for instant activation.'
                              : 'Если вы уже завершили оплату на сайте ЮKassa, нажмите «Проверить статус» для мгновенной активации.'}
                          </p>
                        </div>
                      )}

                      {/* Auto-Renewal checkbox before pay (excluded for lifetime) */}
                      {selectedPlan !== 'vip_lifetime' && selectedPlan !== 'vip_1m' && selectedPlan !== 'vip_2w' && (
                        <label className={`flex items-start gap-3 p-3 rounded-xl border ${isLight ? 'bg-blue-50/70 border-blue-200 text-slate-800' : 'bg-slate-950/80 border-blue-500/30 text-slate-200'} cursor-pointer hover:border-blue-400 transition`}>
                          <input
                            type="checkbox"
                            checked={autoRenewCheckout}
                            onChange={(e) => setAutoRenewCheckout(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded text-blue-600 bg-slate-900 border-slate-700 focus:ring-blue-500 cursor-pointer"
                          />
                          <div className="space-y-0.5 text-xs">
                            <span className="font-bold block">
                              {language === 'en' ? 'Enable monthly plan auto-renewal' : 'Включить ежемесячное автопродление тарифа'}
                            </span>
                            <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'} block leading-relaxed`}>
                              {language === 'en'
                                ? 'Payment will be charged automatically when the plan expires. Card and auto-renewal can be disabled anytime in 1 click in tariff plans.'
                                : 'Списание будет производиться автоматически по истечении срока тарифа. Карту и автосписание можно отключить в любой момент в 1 клик в тарифных планах.'}
                            </span>
                          </div>
                        </label>
                      )}

                      {(selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w') && (
                        <div className={`p-3.5 rounded-xl border ${!autoRenewCheckout ? (isLight ? 'bg-rose-50 border-rose-300 text-rose-950' : 'bg-rose-950/40 border-rose-500/40 text-rose-200') : (isLight ? 'bg-purple-50/90 border-purple-200 text-purple-950' : 'bg-purple-950/40 border-purple-500/40 text-purple-200')} text-xs space-y-3`}>
                          <div className="font-black flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
                            <span>
                              {language === 'en'
                                ? '⚡ Special offer: 1 ₽ for the first month → then PRO 290 ₽/mo'
                                : '⚡ Специальное предложение: 1 ₽ за первый месяц → далее PRO 290 ₽/мес'}
                            </span>
                          </div>
                          <p className={`text-[11px] ${isLight ? 'text-purple-800' : 'text-purple-300/90'} leading-relaxed`}>
                            {language === 'en' ? (
                              <>You pay only <strong>1 ₽</strong> for the first month of full access. After 30 days, the subscription auto-renews to the <strong>PRO plan at 290 ₽/mo</strong>. You can cancel renewal and unlink your card anytime in tariff plans before the billing date.</>
                            ) : (
                              <>Вы платите всего <strong>1 ₽</strong> за первый месяц полного доступа. Через 30 дней подписка автоматически продлевается на тариф <strong>PRO за 290 ₽/мес</strong>. Вы можете отменить продление и отвязать карту в любой момент в тарифных планах до даты списания.</>
                            )}
                          </p>
                          <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoRenewCheckout}
                              onChange={(e) => setAutoRenewCheckout(e.target.checked)}
                              className="mt-0.5 w-4 h-4 rounded text-purple-600 bg-slate-900 border-purple-400 focus:ring-purple-500 cursor-pointer"
                            />
                            <div className="space-y-0.5">
                              <span className="font-bold text-[11px] block">
                                {language === 'en'
                                  ? 'Link bank card for monthly billing (PRO 290 ₽/mo from month 2)'
                                  : 'Привязать банковскую карту к ежемесячной оплате (PRO 290 ₽/мес со 2-го месяца)'}
                              </span>
                              <span className={`text-[10px] ${isLight ? 'text-purple-700/80' : 'text-purple-300/70'} block`}>
                                {language === 'en'
                                  ? 'Required condition for the 1 ₽ plan. Payment is by card only (no SBP). You can unlink the card in 1 click.'
                                  : 'Обязательное условие тарифа за 1 ₽. Оплата производится только картой (без СБП). Отвязать карту можно в 1 клик.'}
                              </span>
                            </div>
                          </label>

                          {!autoRenewCheckout && (
                            <div className={`p-2.5 rounded-lg border ${isLight ? 'bg-rose-100/90 border-rose-300 text-rose-900' : 'bg-rose-950/80 border-rose-500/50 text-rose-200'} text-[11px] flex items-start gap-2 animate-fadeIn`}>
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <strong className="block font-bold">
                                  {language === 'en' ? '1 ₽ payment is unavailable when unchecked' : 'Оплата за 1 ₽ невозможна при снятой галочке'}
                                </strong>
                                <span>
                                  {language === 'en'
                                    ? 'The 1 ₽ plan is only available when linking a card for monthly billing. SBP payment on YooKassa is disabled for this plan; card details are required.'
                                    : 'Тариф за 1 ₽ подключается только при условии привязки карты к ежемесячной оплате. Переход на ЮКассу по оплате по СБП сделать нельзя, только при заполнении карты.'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {yooKassaError && (
                        <div className={`p-3 rounded-xl ${isLight ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'} border text-xs flex items-center gap-2`}>
                          <AlertCircle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                          <span>{yooKassaError}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleStartPayYooKassa}
                      disabled={isCreatingYooKassaPayment || ((selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) && !autoRenewCheckout)}
                      className={`w-full py-4 font-black rounded-xl text-sm shadow-xl transition flex items-center justify-center gap-2 ${
                        (selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) && !autoRenewCheckout
                          ? (isLight ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300 shadow-none' : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700 shadow-none')
                          : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 text-white shadow-blue-500/25 hover:brightness-110 active:scale-95'
                      }`}
                    >
                      {isCreatingYooKassaPayment ? (
                        <>
                          <Clock className="w-5 h-5 animate-spin" />
                          <span>{language === 'en' ? 'Proceeding to secure YooKassa checkout...' : 'Переход к безопасной оплате ЮKassa...'}</span>
                        </>
                      ) : (selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) && !autoRenewCheckout ? (
                        <>
                          <AlertCircle className="w-5 h-5 text-rose-500" />
                          <span>{language === 'en' ? 'Payment unavailable: card linking required' : 'Оплата невозможна: требуется привязка карты'}</span>
                        </>
                      ) : (selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) ? (
                        <>
                          <CreditCard className="w-5 h-5" />
                          <span>{language === 'en' ? 'Enter card and pay 1 ₽ in YooKassa' : 'Ввести карту и оплатить 1 ₽ в ЮKassa'}</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-5 h-5" />
                          <span>
                            {language === 'en'
                              ? `Proceed to pay ${currentPlanObj.price} ₽ in YooKassa`
                              : `Перейти к оплате ${currentPlanObj.price} ₽ в ЮKassa`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* SBP Payment Requisites Display */}
                {activePayChannel === 'sbp' && isSbpEnabled && (
                  <div className="space-y-6 animate-fadeIn">
                    {(selectedPlan === 'vip_1m' || selectedPlan === 'vip_2w' || currentPlanObj.price === 1) ? (
                      <div className={`p-4 rounded-2xl border ${isLight ? 'bg-rose-50 border-rose-300 text-rose-950' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'} space-y-3`}>
                        <div className="flex items-center gap-2 font-bold text-rose-600 dark:text-rose-400">
                          <AlertCircle className="w-5 h-5 shrink-0" />
                          <span>{language === 'en' ? 'SBP payment is unavailable for the 1 ₽ plan' : 'Оплата по СБП для тарифа 1 ₽ недоступна'}</span>
                        </div>
                        <p className="text-xs leading-relaxed">
                          {language === 'en'
                            ? 'The 1 ₽ plan is only available when linking a bank card for monthly billing via the YooKassa online gateway. Direct SBP transfer is not available for this plan.'
                            : 'Тариф за 1 ₽ подключается только при условии привязки карты к ежемесячной оплате через шлюз онлайн-оплаты ЮKassa. Оплата прямым переводом по СБП для данного тарифа не предусмотрена.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setPaymentStep('plans')}
                          className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition"
                        >
                          {language === 'en' ? '← Go back and choose a standard PRO or VIP plan' : '← Вернуться и выбрать стандартный тариф PRO или VIP'}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-4">
                  <div className={`flex items-center gap-2 text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    <QrCode className={`w-5 h-5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                    <span>{t('sub_pay_sbp_title')}</span>
                  </div>

                  <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'} border rounded-2xl p-4 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{t('sub_sbp_phone')}:</span>
                      <button
                        onClick={handleCopyPhone}
                        className={`${isLight ? 'text-amber-800 bg-amber-100 hover:bg-amber-200 border-amber-300' : 'text-amber-400 hover:text-amber-300 bg-amber-500/10 border-amber-500/30'} flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl border transition`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedPhone ? (language === 'en' ? 'Copied!' : 'Скопировано!') : sbpData.phoneNumber}</span>
                      </button>
                    </div>

                    <div className={`flex items-center justify-between text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{t('sub_sbp_name')}:</span>
                      <strong className={isLight ? 'text-slate-900' : 'text-white'}>{sbpData.recipientName}</strong>
                    </div>

                    {sbpData.bankName && (
                      <div className={`flex items-center justify-between text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{t('sub_sbp_bank')}:</span>
                        <span className={`${isLight ? 'text-emerald-700 font-bold' : 'text-emerald-300 font-bold'}`}>{sbpData.bankName}</span>
                      </div>
                    )}

                    {sbpData.note && (
                      <div className={`text-[11px] ${isLight ? 'text-amber-800 border-slate-200' : 'text-amber-300/90 border-slate-800'} pt-2 border-t`}>
                        💡 {language === 'en' && sbpData.note.includes('Переведите точную сумму')
                          ? 'Transfer the exact amount via SBP by phone number and click "Confirm Transfer".'
                          : sbpData.note}
                      </div>
                    )}
                  </div>
                </div>

                {/* Transaction Ref ID */}
                <div className="space-y-2">
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block`}>
                    {language === 'en' ? 'Binding Code / Transaction Ref ID:' : 'Код привязки / ID транзакции:'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      className={`flex-1 ${isLight ? 'bg-slate-50 border-slate-300 text-amber-800 focus:border-amber-600' : 'bg-slate-950 border-slate-800 text-amber-300 focus:border-amber-500'} border rounded-xl px-3 py-2 text-xs font-mono focus:outline-none`}
                    />
                    <button
                      onClick={handleCopyRef}
                      className={`px-3 py-2 ${isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'} rounded-xl text-xs font-bold flex items-center gap-1 border`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedRef ? (language === 'en' ? 'Copied' : 'Скопировано') : (language === 'en' ? 'Copy' : 'Копировать')}</span>
                    </button>
                  </div>
                </div>

                {/* Bank Selector */}
                <div className="space-y-2">
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block`}>
                    {language === 'en' ? 'Select your bank for transfer:' : 'Выберите ваш банк для перевода:'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {RUSSIAN_BANKS.map((b) => (
                      <button
                        key={b.name}
                        type="button"
                        onClick={() => setSelectedBank(b.name)}
                        className={`p-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition ${
                          selectedBank === b.name
                            ? (isLight ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-amber-500/20 border-amber-500 text-amber-300')
                            : (isLight ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white')
                        }`}
                      >
                        <span>{b.icon}</span>
                        <span className="truncate">{language === 'en' ? b.nameEn : b.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Photo / Screenshot Attachment */}
                <div className={`space-y-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1.5`}>
                    <Camera className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                    <span>{t('sub_upload_receipt')}</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <label className={`px-3.5 py-2 rounded-xl ${isLight ? 'bg-slate-50 border-slate-300 hover:border-amber-500 text-slate-700 hover:text-slate-900' : 'bg-slate-950 border-slate-800 hover:border-amber-500 text-slate-300 hover:text-white'} border text-xs font-bold cursor-pointer transition flex items-center gap-2`}>
                      <Upload className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                      <span>{receiptPhoto ? (language === 'en' ? 'Change receipt photo' : 'Изменить фото чека') : (language === 'en' ? 'Upload photo/screenshot' : 'Загрузить фото/скриншот')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                    </label>
                    {receiptPhoto && (
                      <div className="relative group">
                        <img src={receiptPhoto} alt="Receipt" className="w-12 h-12 object-cover rounded-xl border border-amber-500/40 shadow-md" />
                        <button
                          type="button"
                          onClick={() => setReceiptPhoto(null)}
                          className="absolute -top-1.5 -right-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full p-1 shadow-md transition"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Submit */}
                <button
                  onClick={handleConfirmSbpPayment}
                  disabled={isActivating}
                  className="w-full py-3.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-500 text-slate-950 font-black rounded-xl text-sm shadow-xl shadow-emerald-500/20 hover:brightness-110 active:scale-95 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isActivating ? (
                    <span>{language === 'en' ? 'Activating subscription...' : 'Активация подписки...'}</span>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>{t('sub_btn_submit_payment')} ({currentPlanObj.price} ₽)</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )}
        </div>
      </div>

      {/* Interactive Visual Feature Preview Modal */}
      {featurePreviewModal && (
        <div className={`fixed inset-0 z-[100] flex items-center justify-center p-4 ${isLight ? 'bg-slate-900/60' : 'bg-slate-950/85'} backdrop-blur-md animate-fadeIn`}>
          <div className={`relative w-full max-w-2xl ${isLight ? 'bg-white border-amber-300 shadow-2xl' : 'bg-[#0d161d] border-amber-500/40 shadow-2xl'} border rounded-3xl p-6 flex flex-col space-y-5 max-h-[90vh] overflow-y-auto`}>
            {/* Header */}
            <div className={`flex items-center justify-between border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-4`}>
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-2xl ${isLight ? 'bg-amber-100 border-amber-300 text-amber-700' : 'bg-amber-500/20 border-amber-500/40 text-amber-400'} border`}>
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full ${isLight ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'} border`}>
                    {language === 'en' ? 'Visual Feature Overview' : 'Визуальный обзор функции'}
                  </span>
                  <h3 className={`text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'} mt-1`}>
                    {featurePreviewModal.capability
                      ? (language === 'en' && CAPABILITY_NAMES_EN[featurePreviewModal.capability.id]?.name
                          ? CAPABILITY_NAMES_EN[featurePreviewModal.capability.id].name
                          : translatePlanFeature(featurePreviewModal.capability.name, language))
                      : translatePlanFeature(featurePreviewModal.title, language)}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setFeaturePreviewModal(null)}
                className={`p-2 rounded-xl ${isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'} transition`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="space-y-4">
              {featurePreviewModal.capability && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-xs px-2.5 py-1 rounded-lg ${isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'} font-bold border`}>
                    {language === 'en' ? 'Category' : 'Категория'}: {translateCategoryLabel(featurePreviewModal.capability.categoryLabel, language)}
                  </span>
                  <span className={`text-xs px-2.5 py-1 rounded-lg ${isLight ? 'bg-purple-50 text-purple-800 border-purple-200' : 'bg-purple-500/20 text-purple-300 border-purple-500/30'} font-bold border`}>
                    {language === 'en' ? 'Badge' : 'Метка'}: {language === 'en' && CAPABILITY_NAMES_EN[featurePreviewModal.capability.id]?.badge
                      ? CAPABILITY_NAMES_EN[featurePreviewModal.capability.id].badge
                      : featurePreviewModal.capability.badge}
                  </span>
                </div>
              )}

              <p className={`text-xs sm:text-sm ${isLight ? 'text-slate-700 bg-slate-50 border-slate-200' : 'text-slate-300 bg-slate-950/60 border-slate-800/80'} leading-relaxed p-3.5 rounded-2xl border`}>
                {featurePreviewModal.capability
                  ? translateCapabilityDescription(featurePreviewModal.capability.id, featurePreviewModal.capability.description, language)
                  : (language === 'en'
                      ? `The "${translatePlanFeature(featurePreviewModal.title, language)}" capability provides an enhanced user experience in the DiabaAI application.`
                      : `Возможность "${featurePreviewModal.title}" обеспечивает улучшенный пользовательский опыт в приложении DiabaAI.`)}
              </p>

              {/* Live Visual Simulation / Interactive Mockup Preview */}
              <div className={`${isLight ? 'bg-slate-50 border-amber-300' : 'bg-slate-950 border-amber-500/30'} border rounded-2xl p-4 space-y-3`}>
                <div className={`flex items-center justify-between text-xs font-bold ${isLight ? 'text-amber-800 border-slate-200' : 'text-amber-400 border-slate-800'} border-b pb-2`}>
                  <div className="flex items-center gap-1.5">
                    <Eye className={`w-4 h-4 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                    <span>{language === 'en' ? 'Interactive feature mockup in DiabaAI interface' : 'Интерактивный макет функции в интерфейсе DiabaAI'}</span>
                  </div>
                  <span className={`text-[10px] ${isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/20 text-amber-300'} px-2 py-0.5 rounded font-bold`}>Live Demo</span>
                </div>

                {/* Feature-specific mock rendering */}
                {featurePreviewModal.capability?.id === 'ai_food_scanner' && (
                  <div className={`space-y-2.5 text-xs ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    <div className={`p-3 ${isLight ? 'bg-white border-emerald-300 shadow-xs' : 'bg-slate-900 border-emerald-500/30'} rounded-xl border flex items-center justify-between`}>
                      <div className="flex items-center gap-2">
                        <div className={`w-10 h-10 rounded-lg ${isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'} border flex items-center justify-center font-bold`}>
                          📸 AI
                        </div>
                        <div>
                          <p className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {language === 'en' ? 'Meal photo: "Buckwheat with chicken"' : 'Фото блюда: "Гречневая каша с курицей"'}
                          </p>
                          <p className={`text-[11px] ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                            {language === 'en' ? 'AI accuracy: 98.4% • 2 ingredients detected' : 'Точность ИИ: 98.4% • Найдено 2 ингредиента'}
                          </p>
                        </div>
                      </div>
                      <span className={`${isLight ? 'text-amber-900 bg-amber-100 border-amber-300' : 'text-amber-300 bg-amber-500/10 border-amber-500/30'} font-mono font-bold text-sm px-2.5 py-1 rounded-lg border`}>
                        {language === 'en' ? '2.5 XE (30g Carbs)' : '2.5 ХЕ (30г Угл)'}
                      </span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'bolus_calculator' && (
                  <div className={`p-3 ${isLight ? 'bg-white border-indigo-200 shadow-xs' : 'bg-slate-900 border-indigo-500/30'} rounded-xl border space-y-2 text-xs`}>
                    <div className={`flex justify-between items-center ${isLight ? 'text-slate-700' : 'text-slate-300'} font-bold`}>
                      <span>{language === 'en' ? 'Glucose: ' : 'Глюкоза: '}<strong className={isLight ? 'text-amber-800' : 'text-amber-300'}>{language === 'en' ? '8.5 mmol/L' : '8.5 ммоль/л'}</strong></span>
                      <span>{language === 'en' ? 'Meal: ' : 'Еда: '}<strong className={isLight ? 'text-amber-800' : 'text-amber-300'}>{language === 'en' ? '4.2 XE' : '4.2 ХЕ'}</strong></span>
                      <span>{language === 'en' ? 'Ratio: ' : 'Коэффициент: '}<strong className={isLight ? 'text-indigo-800' : 'text-indigo-300'}>{language === 'en' ? '1.5 U/XE' : '1.5 ЕД/ХЕ'}</strong></span>
                    </div>
                    <div className={`pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'} flex justify-between items-center`}>
                      <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>{language === 'en' ? 'Recommended bolus:' : 'Рекомендуемый болюс:'}</span>
                      <span className={`text-sm font-black ${isLight ? 'text-emerald-800 bg-emerald-50 border-emerald-200' : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'} px-3 py-1 rounded-lg border`}>
                        {language === 'en' ? '6.3 U (meal) + 0.5 U (corr) = 6.8 U' : '6.3 ЕД (на еду) + 0.5 ЕД (ДПС) = 6.8 ЕД'}
                      </span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'hba1c_forecast' && (
                  <div className={`p-3 ${isLight ? 'bg-white border-purple-200 shadow-xs' : 'bg-slate-900 border-purple-500/30'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`${isLight ? 'text-slate-800' : 'text-slate-300'} font-bold`}>
                        {language === 'en' ? '90-day HbA1c forecast:' : 'Прогноз HbA1c на 90 дней:'}
                      </span>
                      <span className={`text-sm font-black ${isLight ? 'text-purple-800 bg-purple-100 border-purple-300' : 'text-purple-300 bg-purple-500/20 border-purple-500/40'} px-2.5 py-0.5 rounded-lg border`}>
                        {language === 'en' ? '6.1 % (Excellent control)' : '6.1 % (Отличная компенсация)'}
                      </span>
                    </div>
                    <div className={`w-full ${isLight ? 'bg-slate-200' : 'bg-slate-800'} h-2.5 rounded-full overflow-hidden flex`}>
                      <div className="bg-emerald-500 h-full" style={{ width: '84%' }} title={language === 'en' ? 'In target range (TIR)' : 'В целевом диапазоне (TIR)'} />
                      <div className="bg-amber-400 h-full" style={{ width: '12%' }} title={language === 'en' ? 'Above target' : 'Выше цели'} />
                      <div className="bg-rose-500 h-full" style={{ width: '4%' }} title={language === 'en' ? 'Below target' : 'Ниже цели'} />
                    </div>
                    <div className={`flex justify-between text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      <span>{language === 'en' ? 'In Range (TIR): 84%' : 'В норме (TIR): 84%'}</span>
                      <span>{language === 'en' ? 'Above Target: 12%' : 'Выше цели: 12%'}</span>
                      <span>{language === 'en' ? 'Hypoglycemia: 4%' : 'Гипогликемии: 4%'}</span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'telegram_bot' && (
                  <div className={`p-3 ${isLight ? 'bg-white border-sky-200 shadow-xs' : 'bg-slate-900 border-sky-500/30'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 ${isLight ? 'bg-sky-100 text-sky-800' : 'bg-sky-500/20 text-sky-300'} rounded font-bold`}>Telegram @DiabaAIBot</span>
                      <span className={`text-[10px] ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        {language === 'en' ? '● Online & Synced' : '● Онлайн & Синхронизировано'}
                      </span>
                    </div>
                    <div className={`${isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'} p-2.5 rounded-lg border font-mono text-[11px] space-y-1`}>
                      <p className={isLight ? 'text-sky-700' : 'text-sky-400'}>
                        {language === 'en' ? '💬 You: "Sugar 6.4, ate 150g buckwheat, injected 4 U"' : '💬 Вы: "Сахар 6.4, съел гречку 150г, вколол 4 ЕД"'}
                      </p>
                      <p className={isLight ? 'text-emerald-800' : 'text-emerald-300'}>
                        {language === 'en' ? '🤖 Bot: "✅ Entry saved! 2.5 XE • 4 U • BG 6.4 mmol/L"' : '🤖 Бот: "✅ Запись сохранена! 2.5 ХЕ • 4 ЕД • СК 6.4 ммоль/л"'}
                      </p>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'export_reports' && (
                  <div className={`p-3 ${isLight ? 'bg-white border-amber-300 shadow-xs' : 'bg-slate-900 border-amber-500/30'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {language === 'en' ? '📄 Endocrinologist PDF Report' : '📄 PDF-отчет эндокринолога'}
                      </span>
                      <span className={`text-[10px] ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'} px-2 py-0.5 rounded border`}>
                        {language === 'en' ? 'Ready to print' : 'Готов к печати'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {language === 'en'
                        ? 'Includes daily glucose charts, histograms, TIR breakdown, average insulin doses, and a complete list of diary records.'
                        : 'Содержит суточные графики, гистограммы, расчет TIR, усредненные дозы инсулина и список всех дневниковых записей.'}
                    </p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'sport_calculator' && (
                  <div className={`p-3 ${isLight ? 'bg-emerald-50/70 border-emerald-300 shadow-xs' : 'bg-gradient-to-r from-emerald-950/40 to-teal-950/30 border-emerald-500/40'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`font-bold ${isLight ? 'text-emerald-900' : 'text-emerald-300'} flex items-center gap-1.5`}>
                        <Activity className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                        {language === 'en' ? 'Sports & sugar drop calculator (MET 1.0)' : 'Калькулятор спорта и падения сахара (MET 1.0)'}
                      </span>
                      <span className={`text-[10px] ${isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'} px-2 py-0.5 rounded font-bold border`}>
                        {language === 'en' ? 'MET Scale' : 'Шкала MET'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-emerald-950' : 'text-slate-200'} leading-relaxed`}>
                      {language === 'en'
                        ? 'Automatically models the impact of physical activity on blood sugar with burned Bread Units (XE) and glucose drop in mmol/L based on individual ISF and carb ratio.'
                        : 'Автоматически моделирует влияние физической активности на гликемию с расчетом сожженных Хлебных Единиц (ХЕ) и падения сахара крови в ммоль/л на основе индивидуального ФЧИ и углеводного коэффициента.'}
                    </p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'ai_sport_consultant' && (
                  <div className={`p-3 ${isLight ? 'bg-emerald-50/70 border-emerald-300 shadow-xs' : 'bg-gradient-to-r from-emerald-950/40 to-teal-950/30 border-emerald-500/40'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`font-bold ${isLight ? 'text-emerald-900' : 'text-emerald-300'} flex items-center gap-1.5`}>
                        <Sparkles className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                        {language === 'en' ? 'AI assistant workouts & sports consulting' : 'Консультации ИИ-ассистента по тренировкам и спорту'}
                      </span>
                      <span className={`text-[10px] ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'} px-2 py-0.5 rounded font-bold border`}>
                        PRO / VIP
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-emerald-950' : 'text-slate-200'} leading-relaxed`}>
                      {language === 'en'
                        ? 'Personalized clinical workout analysis: peak blood sugar drop prediction, required XE to prevent hypoglycemia, insulin dose adjustment tips, and delayed nocturnal drop protection.'
                        : 'Персональный клинический анализ тренировки: прогноз пика падения сахара крови, расчет необходимых ХЕ для предотвращения гипогликемии, рекомендации по корректировке дозы инсулина и защита от отсроченных ночных спадов сахара.'}
                    </p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'ai_nutritionist' && (
                  <div className={`p-3 ${isLight ? 'bg-indigo-50/70 border-indigo-300 shadow-xs' : 'bg-gradient-to-r from-indigo-950/40 to-purple-950/30 border-indigo-500/40'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`font-bold ${isLight ? 'text-indigo-900' : 'text-indigo-300'} flex items-center gap-1.5`}>
                        <Bot className={`w-4 h-4 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                        {language === 'en' ? 'Personal 24/7 AI dietitian & nutritionist' : 'Персональный ИИ-диетолог и нутрициолог 24/7'}
                      </span>
                      <span className={`text-[10px] ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'} px-2 py-0.5 rounded font-bold border`}>
                        PRO / VIP
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-indigo-950' : 'text-slate-200'} leading-relaxed`}>
                      {language === 'en'
                        ? 'Individual diet and macro calculation tailored to your calorie log, weight goals, and nutritional profile. Instant answers to any dietitian questions.'
                        : 'Индивидуальный расчет рациона и БЖУ с учетом вашего дневника калорийности, целей по весу и особенностей питания. Быстрые ответы на любые вопросы по диетологии.'}
                    </p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'ai_weekly_nutrition_report' && (
                  <div className={`p-3 ${isLight ? 'bg-indigo-50/70 border-indigo-300 shadow-xs' : 'bg-gradient-to-r from-indigo-950/40 to-purple-950/30 border-indigo-500/40'} rounded-xl border space-y-2 text-xs`}>
                    <div className="flex justify-between items-center">
                      <span className={`font-bold ${isLight ? 'text-indigo-900' : 'text-indigo-300'} flex items-center gap-1.5`}>
                        <Sparkles className={`w-4 h-4 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                        {language === 'en' ? 'Weekly AI calories & nutrition report' : 'Еженедельный ИИ-отчет по калориям и питанию'}
                      </span>
                      <span className={`text-[10px] ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'} px-2 py-0.5 rounded font-bold border`}>
                        PRO / VIP
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-indigo-950' : 'text-slate-200'} leading-relaxed`}>
                      {language === 'en'
                        ? 'Comprehensive weekly clinical report: actual calories vs target, weight progress, macronutrient balance, and personalized advice for the upcoming week.'
                        : 'Комплексный еженедельный клинический отчет: сопоставление фактических калорий с нормой, прогресс по весу, баланс макронутриентов и персональные рекомендации на новую неделю.'}
                    </p>
                  </div>
                )}

                {!['ai_food_scanner', 'bolus_calculator', 'hba1c_forecast', 'telegram_bot', 'export_reports', 'sport_calculator', 'ai_sport_consultant', 'ai_nutritionist', 'ai_weekly_nutrition_report'].includes(
                  featurePreviewModal.capability?.id || ''
                ) && (
                  <div className={`p-3 ${isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900 border-slate-800 text-slate-300'} rounded-xl border text-xs space-y-1.5`}>
                    <div className={`flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-400'} font-bold`}>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {language === 'en'
                          ? 'Module is active and fully integrated into the DiabaAI ecosystem'
                          : 'Модуль активен и полностью интегрирован в экосистему DiabaAI'}
                      </span>
                    </div>
                    <p className={`${isLight ? 'text-slate-500' : 'text-slate-400'} text-[11px]`}>
                      {language === 'en'
                        ? 'This feature is available to users on eligible tariff plans without additional setup.'
                        : 'Эта функция доступна пользователям соответствующих тарифных планов без дополнительных настроек.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Tariffs availability */}
              {featurePreviewModal.capability && (
                <div className={`p-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'} rounded-2xl border space-y-2`}>
                  <span className={`text-xs font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'} block`}>
                    {language === 'en' ? 'Included by default in plans:' : 'Входит по умолчанию в тарифы:'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {featurePreviewModal.capability.defaultPlans.map((pId) => (
                      <span
                        key={pId}
                        className={`px-2.5 py-1 rounded-lg ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'} border text-xs font-bold uppercase`}
                      >
                        {pId === 'free'
                          ? (language === 'en' ? 'Basic (Free)' : 'Базовый (Free)')
                          : pId === 'pro'
                          ? (language === 'en' ? 'PRO Premium' : 'PRO Премиум')
                          : pId === 'vip_1m' || pId === 'vip_2w'
                          ? (language === 'en' ? 'PRO for 1 ₽' : 'PRO за 1 ₽')
                          : pId === 'vip_lifetime'
                          ? (language === 'en' ? 'VIP Lifetime' : 'VIP Навсегда')
                          : (language === 'en' ? 'VIP Annual' : 'VIP')}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer / Actions */}
            <div className={`pt-3 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'} flex items-center justify-between`}>
              <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-500'} font-medium`}>
                DiabaAI Capability Engine v2.4
              </span>
              <button
                onClick={() => setFeaturePreviewModal(null)}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-amber-500/20"
              >
                {language === 'en' ? 'Close Overview' : 'Закрыть обзор'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Modal Confirmation for Unlinking Card */}
      {showUnlinkConfirmModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fadeIn">
          <div className={`w-full max-w-md ${isLight ? 'bg-white text-slate-900 border-slate-200' : 'bg-slate-900 text-slate-100 border-slate-800'} rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${isLight ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/20 text-rose-400'}`}>
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">
                    {language === 'en' ? 'Unlink bank card?' : 'Отвязать банковскую карту?'}
                  </h3>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} font-mono mt-0.5`}>
                    •••• {subscription.cardLast4 || '****'} {subscription.cardType ? `(${subscription.cardType.toUpperCase()})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUnlinkConfirmModal(false)}
                className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-slate-100 text-slate-400' : 'hover:bg-slate-800 text-slate-500'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'} text-xs space-y-2.5`}>
              <span className={`font-bold block ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                {language === 'en' ? 'Security guarantees when unlinking:' : 'Гарантии безопасности при отвязке:'}
              </span>
              <ul className="space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    {language === 'en' ? (
                      <><strong>Card token will be deleted</strong> — card details are wiped from the database and YooKassa payment gateway.</>
                    ) : (
                      <><strong>Токен карты будет удалён</strong> — реквизиты стираются из базы данных и платёжного шлюза ЮKassa.</>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    {language === 'en' ? (
                      <><strong>Auto-renewal will be disabled</strong> — no future recurring charges will occur.</>
                    ) : (
                      <><strong>Автопродление отключится</strong> — никаких повторных списаний в будущем не произойдёт.</>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    {language === 'en' ? (
                      <><strong>Prepaid access is preserved</strong> — your current plan remains active in full until its expiration date.</>
                    ) : (
                      <><strong>Оплаченный доступ сохраняется</strong> — ваш текущий тариф действует в полном объёме до установленного срока.</>
                    )}
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowUnlinkConfirmModal(false)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              >
                {language === 'en' ? 'Cancel' : 'Отмена'}
              </button>
              <button
                type="button"
                disabled={isUpdatingAutoRenew}
                onClick={handleRemoveSavedCard}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition flex items-center justify-center gap-1.5 shadow-lg shadow-rose-600/20 disabled:opacity-50"
              >
                {isUpdatingAutoRenew ? (
                  <>
                    <Clock className="w-3.5 h-3.5 animate-spin" />
                    <span>{language === 'en' ? 'Unlinking...' : 'Отвязка...'}</span>
                  </>
                ) : (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>{language === 'en' ? 'Yes, unlink card' : 'Да, отвязать карту'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
