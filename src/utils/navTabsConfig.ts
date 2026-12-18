import { ActiveTab } from '../types';

export type NavTabId =
  | 'dashboard'
  | 'prediabetes'
  | 'food_calculator'
  | 'calories'
  | 'sport'
  | 'insulin'
  | 'ai_chat'
  | 'stats'
  | 'telegram_bot'
  | 'settings'
  | 'admin'
  | 'community_chat';

export interface NavTabDef {
  id: NavTabId;
  activeTab?: ActiveTab;
  isActionModal?: boolean;
  labelKey: string;
  labelRu: string;
  labelEn: string;
  descriptionRu: string;
  descriptionEn: string;
  iconName: string;
  defaultPinned: boolean;
  adminOnly?: boolean;
}

export const ALL_NAV_TABS: NavTabDef[] = [
  {
    id: 'dashboard',
    activeTab: 'dashboard',
    labelKey: 'tab_dashboard',
    labelRu: 'История',
    labelEn: 'History',
    descriptionRu: 'Глюкоза, болюс, базал и последние замеры',
    descriptionEn: 'Glucose, bolus, basal and recent readings',
    iconName: 'Activity',
    defaultPinned: true,
  },
  {
    id: 'prediabetes',
    activeTab: 'prediabetes',
    labelKey: 'tab_prediabetes',
    labelRu: 'Пред-диабет',
    labelEn: 'Prediabetes',
    descriptionRu: 'FINDRISC, ИИ-анализ, цели и профилактика',
    descriptionEn: 'FINDRISC, AI analysis, goals and prevention',
    iconName: 'ShieldAlert',
    defaultPinned: true,
  },
  {
    id: 'food_calculator',
    activeTab: 'food_calculator',
    labelKey: 'tab_food',
    labelRu: 'Расчет ХЕ',
    labelEn: 'Food & XE',
    descriptionRu: 'Калькулятор продуктов, углеводы и дозы',
    descriptionEn: 'Food calculator, carbs and insulin doses',
    iconName: 'Utensils',
    defaultPinned: true,
  },
  {
    id: 'calories',
    activeTab: 'calories',
    labelKey: 'tab_calories',
    labelRu: 'Контроль калорий',
    labelEn: 'Calorie Control',
    descriptionRu: 'Калории, БЖУ, вес, умный холодильник и рационы',
    descriptionEn: 'Calories, macros, weight, smart fridge & meal plans',
    iconName: 'Flame',
    defaultPinned: true,
  },
  {
    id: 'sport',
    activeTab: 'sport',
    labelKey: 'tab_sport',
    labelRu: 'Спорт MET 1.0',
    labelEn: 'Sport MET',
    descriptionRu: 'Калькулятор физнагрузки и гликемии',
    descriptionEn: 'Physical activity & glycemia calculator',
    iconName: 'Dumbbell',
    defaultPinned: true,
  },
  {
    id: 'insulin',
    activeTab: 'insulin',
    labelKey: 'tab_insulin',
    labelRu: 'База инсулинов',
    labelEn: 'Insulin Base',
    descriptionRu: 'Справочник препаратов, профили действия, IOB и болюс',
    descriptionEn: 'Insulin registry, action curves, IOB and bolus',
    iconName: 'Syringe',
    defaultPinned: true,
  },
  {
    id: 'ai_chat',
    activeTab: 'ai_chat',
    labelKey: 'tab_ai_chat',
    labelRu: 'AI Ассистент',
    labelEn: 'AI Chat',
    descriptionRu: 'Диалог с медицинским ИИ-консультантом',
    descriptionEn: 'Dialogue with medical AI advisor',
    iconName: 'Sparkles',
    defaultPinned: true,
  },
  {
    id: 'stats',
    activeTab: 'stats',
    labelKey: 'tab_stats',
    labelRu: 'Аналитика',
    labelEn: 'Analytics',
    descriptionRu: 'Графики, TIR, вариабельность и тренды',
    descriptionEn: 'Charts, TIR, variability and trends',
    iconName: 'BarChart3',
    defaultPinned: true,
  },
  {
    id: 'settings',
    activeTab: 'settings',
    labelKey: 'tab_settings',
    labelRu: 'Настройки',
    labelEn: 'Settings',
    descriptionRu: 'Профиль, целевые диапазоны, коэффициенты',
    descriptionEn: 'Profile, target ranges, ICR/CF ratios',
    iconName: 'Settings',
    defaultPinned: false,
  },
  {
    id: 'telegram_bot',
    activeTab: 'telegram_bot',
    labelKey: 'tab_telegram',
    labelRu: 'Telegram Бот',
    labelEn: 'Telegram Bot',
    descriptionRu: 'Синхронизация и голосовой ввод через бота',
    descriptionEn: 'Sync and voice logging via Telegram bot',
    iconName: 'Send',
    defaultPinned: false,
  },
  {
    id: 'admin',
    activeTab: 'admin',
    labelKey: 'tab_admin',
    labelRu: 'Админка',
    labelEn: 'Admin Panel',
    descriptionRu: 'Управление тарифами, заявки СБП и пользователи',
    descriptionEn: 'Plans management, SBP requests and users',
    iconName: 'ShieldCheck',
    defaultPinned: false,
    adminOnly: true,
  },
  {
    id: 'community_chat',
    activeTab: 'community_chat',
    labelKey: 'tab_community_chat',
    labelRu: 'Чат пользователей',
    labelEn: 'Community Chat',
    descriptionRu: 'Общий чат участников сообщества и взаимная поддержка',
    descriptionEn: 'Community user chat and mutual peer support',
    iconName: 'MessageSquare',
    defaultPinned: true,
  },
];

export const STORAGE_PINNED_TABS_KEY = 'diaba_pinned_nav_tabs_v2';
export const FIRST_VISIT_TABS_KEY = 'diaba_first_visit_nav_selected_v1';

export type OnboardingTabPresetId = 'diabetes_xe' | 'calories' | 'prediabetes' | 'sport';

export interface OnboardingPresetDef {
  id: OnboardingTabPresetId;
  titleRu: string;
  titleEn: string;
  badgeRu: string;
  badgeEn: string;
  shortDescRu: string;
  shortDescEn: string;
  fullDescRu: string;
  fullDescEn: string;
  iconName: string;
  tabIds: NavTabId[];
  primaryModules: NavTabId[];
  initialActiveTab: ActiveTab;
  accentColor: string;
  gradientClass: string;
}

export const ONBOARDING_TAB_PRESETS: OnboardingPresetDef[] = [
  {
    id: 'diabetes_xe',
    titleRu: 'История + Расчет ХЕ',
    titleEn: 'History + Food & XE',
    badgeRu: 'Управление диабетом',
    badgeEn: 'Diabetes Management',
    shortDescRu: 'История гликемии, болюс и расчет хлебных единиц (ХЕ)',
    shortDescEn: 'Blood glucose history, bolus & exact carb/XE calculator',
    fullDescRu: 'Быстрый ввод сахара, расчет хлебных единиц (1 ХЕ = 12 г углеводов) по весу или этикеткам, дозировки инсулина и история.',
    fullDescEn: 'Quick blood glucose logging, bread unit calculation (1 XE = 12g carbs), insulin dosages and history.',
    iconName: 'Activity',
    tabIds: ['dashboard', 'food_calculator'],
    primaryModules: ['dashboard', 'food_calculator'],
    initialActiveTab: 'dashboard',
    accentColor: 'emerald',
    gradientClass: 'from-emerald-500/20 via-teal-500/10 to-transparent',
  },
  {
    id: 'calories',
    titleRu: 'Контроль калорий',
    titleEn: 'Calorie & Macro Control',
    badgeRu: 'КБЖУ и рацион',
    badgeEn: 'Calories & Meals',
    shortDescRu: 'Суточная норма калорий, баланс БЖУ и умный холодильник',
    shortDescEn: 'Daily calorie goal, macros and smart food planner',
    fullDescRu: 'Отслеживание калоража каждого приема пищи, расчет белков, жиров и углеводов, генератор сбалансированных меню и контроль веса.',
    fullDescEn: 'Track calorie budget for each meal, proteins/fats/carbs balance, balanced meal planning and weight control.',
    iconName: 'Flame',
    tabIds: ['calories'],
    primaryModules: ['calories'],
    initialActiveTab: 'calories',
    accentColor: 'amber',
    gradientClass: 'from-amber-500/20 via-orange-500/10 to-transparent',
  },
  {
    id: 'prediabetes',
    titleRu: 'Пред-диабет',
    titleEn: 'Prediabetes Prevention',
    badgeRu: 'Профилактика диабета',
    badgeEn: 'Prevention Center',
    shortDescRu: 'Оценка риска FINDRISC, анализы и ИИ-план профилактики',
    shortDescEn: 'FINDRISC risk score, lab tests and prevention roadmap',
    fullDescRu: 'Специализированный центр снижения риска диабета 2 типа: валидированная шкала FINDRISC, целевые показатели гликемии и рекомендации.',
    fullDescEn: 'Type 2 diabetes risk reduction: validated FINDRISC score, glycemic targets and personalized prevention steps.',
    iconName: 'ShieldAlert',
    tabIds: ['prediabetes'],
    primaryModules: ['prediabetes'],
    initialActiveTab: 'prediabetes',
    accentColor: 'teal',
    gradientClass: 'from-teal-500/20 via-cyan-500/10 to-transparent',
  },
  {
    id: 'sport',
    titleRu: 'Спорт МЕТ 1.0',
    titleEn: 'Sport MET 1.0',
    badgeRu: 'Физкультура & Фитнес',
    badgeEn: 'Activity & MET',
    shortDescRu: 'Метаболический эквивалент (MET) и влияние нагрузок на сахар',
    shortDescEn: 'Metabolic equivalent (MET) & exercise impact on glucose',
    fullDescRu: 'Точный расчет расхода калорий и снижения уровня сахара крови при ходьбе, беге, плавании и тренировках с учетом коэффициента MET.',
    fullDescEn: 'Accurate calorie expenditure and blood glucose drop estimation during walking, running, swimming & workouts with MET scale.',
    iconName: 'Dumbbell',
    tabIds: ['sport'],
    primaryModules: ['sport'],
    initialActiveTab: 'sport',
    accentColor: 'indigo',
    gradientClass: 'from-indigo-500/20 via-purple-500/10 to-transparent',
  },
];

export const DEFAULT_PINNED_TAB_IDS: NavTabId[] = [
  'dashboard',
  'prediabetes',
  'food_calculator',
  'calories',
  'sport',
  'insulin',
  'ai_chat',
  'community_chat',
  'stats',
];

const CHAT_PIN_MIGRATED_KEY = 'diaba_community_chat_pin_migrated_v1';

export const loadPinnedTabIds = (isAdmin: boolean = false): NavTabId[] => {
  try {
    const raw = localStorage.getItem(STORAGE_PINNED_TABS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Upgrade legacy 2-tab default so all sections are restored for mobile users
        const isLegacyTwoTabDefault =
          parsed.length === 2 &&
          parsed.includes('dashboard') &&
          parsed.includes('food_calculator');

        if (!isLegacyTwoTabDefault) {
          const validIds = parsed.filter((id: any) =>
            id !== 'settings' &&
            ALL_NAV_TABS.some((t) => t.id === id && (!t.adminOnly || isAdmin))
          ) as NavTabId[];
          if (validIds.length > 0) {
            // One-time safe migration to restore community_chat that was previously filtered out
            if (!localStorage.getItem(CHAT_PIN_MIGRATED_KEY)) {
              localStorage.setItem(CHAT_PIN_MIGRATED_KEY, '1');
              if (!validIds.includes('community_chat')) {
                const updated = [...validIds, 'community_chat' as NavTabId];
                localStorage.setItem(STORAGE_PINNED_TABS_KEY, JSON.stringify(updated));
                return updated;
              }
            }
            return validIds;
          }
        }
      }
    }
  } catch (e) {
    console.warn('Failed to load pinned nav tabs:', e);
  }

  try {
    localStorage.setItem(CHAT_PIN_MIGRATED_KEY, '1');
  } catch {}

  return DEFAULT_PINNED_TAB_IDS.filter((id) => {
    const tab = ALL_NAV_TABS.find((t) => t.id === id);
    return tab && (!tab.adminOnly || isAdmin);
  });
};

export const savePinnedTabIds = (tabIds: NavTabId[]): void => {
  try {
    // Keep at least one tab pinned to prevent empty nav bar
    const safeTabs = tabIds.length > 0 ? tabIds : ['dashboard'];
    localStorage.setItem(STORAGE_PINNED_TABS_KEY, JSON.stringify(safeTabs));
  } catch (e) {
    console.warn('Failed to save pinned nav tabs:', e);
  }
};
