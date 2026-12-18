import { PlanConfig, UserSubscription, SubscriptionPlan } from '../types';

export type CapabilityKey = 
  | 'basic_diary'
  | 'basic_xe_calc'
  | 'charts_view'
  | 'manual_food_entry'
  | 'ai_food_scanner'
  | 'bolus_calculator'
  | 'hba1c_forecast'
  | 'telegram_bot'
  | 'export_reports'
  | 'ai_chat'
  | 'glucometer_ocr'
  | 'ai_dosage_recommendations'
  | 'priority_support'
  | 'unlimited_history'
  | 'sport_calculator'
  | 'ai_sport_consultant'
  | 'ai_nutritionist'
  | 'ai_weekly_nutrition_report'
  | 'live_voice_assistant'
  | 'voice_diary';

export interface CapabilityDefinition {
  id: CapabilityKey;
  name: string;
  shortName: string;
  category: 'core' | 'ai' | 'medical' | 'integrations' | 'support' | 'analytics';
  categoryLabel: string;
  description: string;
  badge: string;
  iconName: string;
  keywords: string[];
  defaultPlans: SubscriptionPlan[];
}

export const CAPABILITY_REGISTRY: CapabilityDefinition[] = [
  // 1. AI Food Scanner
  {
    id: 'ai_food_scanner',
    name: 'AI-сканер блюд и распознавание ХЕ по фото',
    shortName: 'AI-сканер блюд',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Анализ фотографий тарелок с едой нейросетью: автоматическое определение ингредиентов, веса, углеводов, ХЕ и калорийности.',
    badge: 'AI Vision',
    iconName: 'Camera',
    keywords: [
      'ai-сканер блюд',
      'сканер блюд',
      'распознавание хе по фото',
      'фото блюд',
      'сканирование фото',
      'ai-сканер',
      'распознавание блюд',
      'фото тарелки'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 2. Bolus / ICR / ISF Calculator
  {
    id: 'bolus_calculator',
    name: 'Персональный расчет дозы болюса (ICR/ISF)',
    shortName: 'Расчет болюса (ICR/ISF)',
    category: 'medical',
    categoryLabel: 'Медицинские алгоритмы',
    description: 'Точный клинический расчет дозы инсулина на еду по углеводному коэффициенту (ICR), фактору чувствительности (ISF), целевому СК и активному инсулину (IOB).',
    badge: 'Bolus Calc',
    iconName: 'Calculator',
    keywords: [
      'расчет дозы болюса',
      'icr/isf',
      'расчет болюса',
      'расчет дозы',
      'дпс',
      'калькулятор болюса',
      'углеводный коэффициент',
      'фактор чувствительности'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 3. HbA1c Analytics & Forecasting
  {
    id: 'hba1c_forecast',
    name: 'Анализ и прогнозирование HbA1c (гликированного)',
    shortName: 'Прогноз HbA1c & TIR',
    category: 'analytics',
    categoryLabel: 'Аналитика и прогнозы',
    description: 'Интеллектуальный расчет расчетного гликированного гемоглобина (eA1c), процента нахождения в целевом диапазоне (TIR) и анализ риска гипогликемий.',
    badge: 'Analytics',
    iconName: 'Activity',
    keywords: [
      'hba1c',
      'гликирован',
      'прогнозирование hba1c',
      'анализ и прогнозирование hba1c',
      'tir',
      'время в диапазоне',
      'аналитика сахара'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 4. Telegram Bot Integration
  {
    id: 'telegram_bot',
    name: 'Подключение и интеграция с Telegram-ботом',
    shortName: 'Telegram-бот (@DiabaAIBot)',
    category: 'integrations',
    categoryLabel: 'Интеграции',
    description: 'Синхронизация с ботом @DiabaAIBot: ввод сахара, еды и инсулина голосовыми и текстовыми сообщениями прямо из Telegram с мгновенным зачислением в дневник.',
    badge: 'Telegram',
    iconName: 'Bot',
    keywords: [
      'telegram-бот',
      'телеграм',
      'telegram',
      'подключение и интеграция с telegram',
      'бот в telegram',
      'уведомления в telegram'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 5. PDF & Excel Medical Reports Export
  {
    id: 'export_reports',
    name: 'Экспорт отчетов в PDF и Excel для врача',
    shortName: 'Экспорт PDF & Excel',
    category: 'analytics',
    categoryLabel: 'Отчетность',
    description: 'Формирование официального структурированного PDF-отчета дневника диабета и Excel/CSV выгрузок для эндокринолога и распечатки на прием.',
    badge: 'Export',
    iconName: 'Download',
    keywords: [
      'экспорт отчетов',
      'pdf',
      'excel',
      'экспорт в pdf',
      'отчет для врача',
      'выгрузка данных',
      'распечатка дневника'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 6. AI 24/7 Diabetes Consultant
  {
    id: 'ai_chat',
    name: 'Безлимитный AI-консультант по диабету 24/7',
    shortName: 'AI-консультант 24/7',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Круглосуточный диалог с персонализированным ИИ-ассистентом: ответы на вопросы по диабету, анализ трендов, голосовой ввод и контекстные советы.',
    badge: 'AI 24/7',
    iconName: 'Sparkles',
    keywords: [
      'ai-консультант',
      'консультант по диабету 24/7',
      'ai-чат',
      'безлимитный ai-консультант',
      'ai ассистент',
      'ии консультант',
      'чат с ии'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 7. Glucometer Screen OCR
  {
    id: 'glucometer_ocr',
    name: 'Приоритетное распознавание фото глюкометров и блюд',
    shortName: 'OCR экрана глюкометра',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Оптическое распознавание (OCR) цифр с дисплея любого глюкометра или датчика по фотографии без ручного ввода цифр.',
    badge: 'OCR',
    iconName: 'Camera',
    keywords: [
      'распознавание фото глюкометров',
      'фото глюкометров',
      'ocr глюкометра',
      'экран глюкометра',
      'распознавание с камеры глюкометра'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 8. AI Personalized Dosage Recommendations
  {
    id: 'ai_dosage_recommendations',
    name: 'Персональные рекомендации по дозам от AI',
    shortName: 'AI рекомендации доз',
    category: 'medical',
    categoryLabel: 'Медицинские алгоритмы',
    description: 'Интеллектуальные подсказки по оптимизации базальных и болюсных доз, анализу гипо-событий и индивидуальной корректировке сахара.',
    badge: 'AI Medical',
    iconName: 'Zap',
    keywords: [
      'рекомендации по дозам от ai',
      'рекомендации по дозам',
      'дозы от ai',
      'советы по дозам',
      'ai подсказки дозировки'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 9. Priority 24/7 Telegram Support
  {
    id: 'priority_support',
    name: 'Приоритетная поддержка в Telegram',
    shortName: 'VIP Поддержка 24/7',
    category: 'support',
    categoryLabel: 'Поддержка',
    description: 'Выделенная линия заботы и консультаций от команды разработчиков в Telegram со временем ответа до 15 минут.',
    badge: 'VIP Care',
    iconName: 'Crown',
    keywords: [
      'приоритетная поддержка',
      'поддержка в telegram',
      'vip поддержка',
      'служба заботы',
      'приоритетная vip поддержка'
    ],
    defaultPlans: ['vip_1m', 'vip', 'vip_lifetime']
  },

  // 10. Unlimited History Storage
  {
    id: 'unlimited_history',
    name: 'Сохранение полной истории без ограничений',
    shortName: 'Безлимитная история',
    category: 'analytics',
    categoryLabel: 'Хранение данных',
    description: 'Бессрочный доступ ко всем историческим записям сахара, питания, ХЕ, калорий и инъекций без авто-архивации.',
    badge: 'Cloud Storage',
    iconName: 'Clock',
    keywords: [
      'полная история',
      'без ограничений',
      'сохранение полной истории',
      'безлимитная история',
      'полная история без ограничений по времени'
    ],
    defaultPlans: ['vip_1m', 'vip', 'vip_lifetime']
  },

  // 11. Base Diary (Free)
  {
    id: 'basic_diary',
    name: 'Ведение дневника сахара и инсулина',
    shortName: 'Дневник сахара и инсулина',
    category: 'core',
    categoryLabel: 'Базовый функционал',
    description: 'Ввод показателей глюкозы, выбор контекста (натощак, до/после еды), фиксация короткого и продленного инсулина.',
    badge: 'Base',
    iconName: 'Check',
    keywords: [
      'ведение дневника',
      'дневник сахара',
      'сахара и инсулина',
      'базовый учет'
    ],
    defaultPlans: ['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 12. Base XE Calculator (Free)
  {
    id: 'basic_xe_calc',
    name: 'Базовый калькулятор Хлебных Единиц (ХЕ)',
    shortName: 'Калькулятор ХЕ (Базовый)',
    category: 'core',
    categoryLabel: 'Базовый функционал',
    description: 'Ручной ввод граммов углеводов и автоматический перевод в Хлебные Единицы по стандарту 1 ХЕ = 12 г.',
    badge: 'Base',
    iconName: 'Check',
    keywords: [
      'базовый калькулятор хлебных единиц',
      'базовый калькулятор хе',
      'калькулятор хлебных единиц'
    ],
    defaultPlans: ['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 13. Charts & Sugar Dynamics (Free)
  {
    id: 'charts_view',
    name: 'Просмотр графиков и динамики сахара',
    shortName: 'Графики и динамика',
    category: 'core',
    categoryLabel: 'Базовый функционал',
    description: 'Визуализация суточных и недельных кривых сахара крови с подсветкой целевого, повышенного и пониженного диапазонов.',
    badge: 'Base',
    iconName: 'Activity',
    keywords: [
      'просмотр графиков',
      'графики и динамики',
      'графики сахара',
      'динамика сахара'
    ],
    defaultPlans: ['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 14. Manual Food Entry (Free)
  {
    id: 'manual_food_entry',
    name: 'Ручной ввод записей приема пищи',
    shortName: 'Ручной ввод еды',
    category: 'core',
    categoryLabel: 'Базовый функционал',
    description: 'Добавление блюд из справочника, сохранение структуры порции, расчет суммарных БЖУ и калорий.',
    badge: 'Base',
    iconName: 'Check',
    keywords: [
      'ручной ввод записей',
      'ручной ввод приема пищи',
      'ручной ввод еды',
      'ручной ввод'
    ],
    defaultPlans: ['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 15. Sport Activity & Glycemia MET Calculator (FREE & PRO)
  {
    id: 'sport_calculator',
    name: 'Калькулятор спорта и падения сахара (шкала MET 1.0)',
    shortName: 'Калькулятор спорта (MET)',
    category: 'core',
    categoryLabel: 'Базовый функционал',
    description: 'Точный расчет сожженных калорий, эквивалента в ХЕ и прогнозирование падения гликемии по шкале MET 1.0 с учетом индивидуальных УК и ФЧИ.',
    badge: 'FREE',
    iconName: 'Activity',
    keywords: [
      'калькулятор спорта',
      'спорт и активность',
      'спорт',
      'активность',
      'met 1.0',
      'шкала met',
      'сожженные хе',
      'падение сахара'
    ],
    defaultPlans: ['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 16. AI Sport & Workout Consultant (PRO & VIP)
  {
    id: 'ai_sport_consultant',
    name: 'Консультации ИИ-ассистента по тренировкам и спорту',
    shortName: 'ИИ-ассистент по спорту',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Интеллектуальный разбор тренировок с ИИ: расчет пика падения сахара, необходимость перекусов (ХЕ) до, во время и после нагрузки, коррекция доз инсулина и предотвращение отсроченных ночных гипогликемий.',
    badge: 'PRO & VIP',
    iconName: 'Sparkles',
    keywords: [
      'консультации ии-ассистента по тренировкам',
      'ии-ассистент по спорту',
      'спросить ии-ассистента',
      'спросить ии',
      'ии спорт',
      'консультации по тренировкам',
      'спорт ии',
      'анализ тренировок ии'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 17. AI Dietitian & Nutritionist 24/7 (PRO & VIP)
  {
    id: 'ai_nutritionist',
    name: 'Персональный ИИ-диетолог и нутрициолог 24/7',
    shortName: 'ИИ-диетолог / Нутрициолог',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Индивидуальные консультации по питанию, составлению сбалансированного рациона БЖУ, рецептам и контролю калорий на основе вашего дневника питания и веса.',
    badge: 'PRO & VIP',
    iconName: 'Bot',
    keywords: [
      'ии-диетолог',
      'диетолог',
      'нутрициолог',
      'ии-нутрициолог',
      'консультант по питанию',
      'чат с диетологом',
      'ai диетолог',
      'ai нутрициолог',
      'диетолог diabaai'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 18. AI Weekly Nutrition & Calorie Report (PRO & VIP)
  {
    id: 'ai_weekly_nutrition_report',
    name: 'Еженедельный ИИ-отчет по калориям и питанию',
    shortName: 'ИИ-отчет по калориям',
    category: 'analytics',
    categoryLabel: 'Аналитика и AI',
    description: 'Глубокий еженедельный анализ дневника питания, дефицита/профицита калорий, баланса БЖУ, динамики снижения веса и сожженных калорий с персональными советами на следующую неделю.',
    badge: 'PRO & VIP',
    iconName: 'Sparkles',
    keywords: [
      'сформировать ии-отчет',
      'ии-отчет по калориям',
      'еженедельный отчет',
      'ии-аналитик питания',
      'отчет по калориям',
      'анализ питания ии'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 19. Realtime Live Voice Assistant (PRO & VIP)
  {
    id: 'live_voice_assistant',
    name: 'Живой голос (ИИ-ассистент)',
    shortName: 'Живой голос (ИИ-ассистент)',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Голосовой диалог в реальном времени с ИИ-ассистентом DiabaAI: консультации голосом, расчет ХЕ и болюса на слух и ведение дневника без рук.',
    badge: 'PRO & VIP',
    iconName: 'Sparkles',
    keywords: [
      'живой голос (ии-ассистент)',
      'живой голос',
      'голосовой ии',
      'голосовой ассистент',
      'live voice',
      'диалог голосом'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  },

  // 20. Voice Diary (PRO & VIP)
  {
    id: 'voice_diary',
    name: 'Голосовой дневник (голосовой ввод записей)',
    shortName: 'Голосовой дневник',
    category: 'ai',
    categoryLabel: 'Искусственный интеллект',
    description: 'Умная голосовая диктовка показателей сахара, еды (ХЕ, БЖУ, калорий) и инсулина с автоматическим распознаванием и занесением в дневник.',
    badge: 'PRO & VIP',
    iconName: 'Mic',
    keywords: [
      'голосовой дневник',
      'голосовой ввод записей',
      'голосовой ввод дневника',
      'диктовка дневника',
      'voice diary'
    ],
    defaultPlans: ['pro', 'vip_1m', 'vip', 'vip_lifetime']
  }
];

/**
 * Find capability by its exact key
 */
export const getCapabilityById = (id: CapabilityKey | string): CapabilityDefinition | undefined => {
  return CAPABILITY_REGISTRY.find(c => c.id === id);
};

/**
 * Match a raw feature string from a PlanConfig to its canonical system Capability
 */
export const detectCapabilityForFeatureText = (featureText: string): CapabilityDefinition | undefined => {
  if (!featureText || typeof featureText !== 'string') return undefined;
  const clean = featureText.trim().toLowerCase();

  // 1. Direct match by exact capability name
  for (const cap of CAPABILITY_REGISTRY) {
    if (cap.name.toLowerCase() === clean || cap.shortName.toLowerCase() === clean) {
      return cap;
    }
  }

  // 2. Keyword/alias substring match
  for (const cap of CAPABILITY_REGISTRY) {
    for (const kw of cap.keywords) {
      if (clean.includes(kw.toLowerCase())) {
        return cap;
      }
    }
  }

  return undefined;
};

/**
 * Resolves all effective feature strings and capability keys for a given plan,
 * recursively expanding inherited plans (e.g. "Всё из тарифа Базовый", "Все возможности тарифа PRO").
 */
export const resolvePlanCapabilities = (
  planId: SubscriptionPlan | string,
  plansConfig?: PlanConfig[]
): { featureStrings: string[]; capabilityKeys: Set<CapabilityKey> } => {
  const activePlans = Array.isArray(plansConfig) && plansConfig.length > 0 ? plansConfig : [];
  const plan = activePlans.find(p => p.id === planId);

  const featureStrings: string[] = [];
  const capabilityKeys = new Set<CapabilityKey>();

  if (!plan) {
    return { featureStrings, capabilityKeys };
  }

  const visitedPlans = new Set<string>();

  const collect = (pId: string) => {
    if (visitedPlans.has(pId)) return;
    visitedPlans.add(pId);

    const targetPlan = activePlans.find(p => p.id === pId);
    if (!targetPlan) return;

    for (const feat of targetPlan.features || []) {
      featureStrings.push(feat);
      const cap = detectCapabilityForFeatureText(feat);
      if (cap) {
        capabilityKeys.add(cap.id);
      }

      // Check for inheritance phrases
      const featLower = feat.toLowerCase();
      if (featLower.includes('всё из тарифа базовый') || featLower.includes('все возможности тарифа базовый')) {
        collect('free');
      } else if (featLower.includes('все возможности тарифа pro') || featLower.includes('всё из тарифа pro') || featLower.includes('все функции pro')) {
        collect('pro');
      } else if (featLower.includes('все возможности vip') || featLower.includes('все vip и pro возможностям')) {
        collect('vip');
        collect('pro');
        collect('free');
      }
    }
  };

  collect(planId);

  // Standard tier hierarchy fallback: VIP includes PRO & Free if not explicitly overridden
  if (planId === 'vip' || planId === 'vip_lifetime' || planId === 'vip_1m' || planId === 'vip_2w') {
    collect('pro');
    collect('free');
  } else if (planId === 'pro') {
    collect('free');
  }

  return { featureStrings, capabilityKeys };
};

/**
 * Checks if a specific capability is active and available for the current user's subscription.
 * This is dynamically bound to whatever features the admin has assigned to each plan in `plansConfig`!
 */
export const hasFeatureAccess = (
  capabilityKey: CapabilityKey,
  subscription?: UserSubscription,
  plansConfig?: PlanConfig[]
): boolean => {
  // 1. Lifetime VIP bypass
  if (subscription?.plan === 'vip_lifetime') {
    return true;
  }

  // 2. Determine user's active plan ID with expiration check
  const isExp = subscription?.expiresAt ? new Date(subscription.expiresAt).getTime() <= Date.now() : false;
  const isSubActive = subscription?.status === 'active' && !isExp && subscription?.plan !== 'free';
  const effectivePlanId: SubscriptionPlan = isSubActive && subscription?.plan ? subscription.plan : 'free';

  // 3. Resolve all effective capabilities for this user's plan
  const { capabilityKeys, featureStrings } = resolvePlanCapabilities(effectivePlanId, plansConfig);

  // 4. Check if the capability key is in the plan's bound capability set
  if (capabilityKeys.has(capabilityKey)) {
    return true;
  }

  // 5. Secondary check: check if any feature string in user's plan matches any keyword of this capability
  const capDef = getCapabilityById(capabilityKey);
  if (capDef) {
    for (const feat of featureStrings) {
      const featLower = feat.toLowerCase();
      if (capDef.keywords.some(kw => featLower.includes(kw.toLowerCase()))) {
        return true;
      }
    }

    // 6. Default fallback to registry defaultPlans only if plansConfig was not provided
    if ((!plansConfig || plansConfig.length === 0) && capDef.defaultPlans.includes(effectivePlanId)) {
      return true;
    }
  }

  return false;
};

/**
 * Finds which plans in `plansConfig` currently have a specific capability enabled.
 */
export const getPlansWithCapability = (
  capabilityKey: CapabilityKey,
  plansConfig?: PlanConfig[]
): PlanConfig[] => {
  const activePlans = plansConfig && plansConfig.length > 0 ? plansConfig : [];
  return activePlans.filter(p => {
    const { capabilityKeys } = resolvePlanCapabilities(p.id, plansConfig);
    return capabilityKeys.has(capabilityKey);
  });
};

/**
 * Move or toggle a capability on a plan in `plansConfig`
 */
export const toggleCapabilityInPlan = (
  plans: PlanConfig[],
  planId: SubscriptionPlan,
  capabilityKey: CapabilityKey,
  enable: boolean
): PlanConfig[] => {
  const capDef = getCapabilityById(capabilityKey);
  if (!capDef) return plans;

  return plans.map(plan => {
    if (plan.id !== planId) return plan;

    if (enable) {
      // Check if already present
      const alreadyHas = plan.features.some(f => detectCapabilityForFeatureText(f)?.id === capabilityKey);
      if (alreadyHas) return plan;
      return {
        ...plan,
        features: [...plan.features, capDef.name]
      };
    } else {
      // Remove capability
      return {
        ...plan,
        features: plan.features.filter(f => detectCapabilityForFeatureText(f)?.id !== capabilityKey)
      };
    }
  });
};
