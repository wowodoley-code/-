import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Activity,
  PlusCircle,
  Utensils,
  Syringe,
  Settings,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  Lightbulb,
  Compass,
  Minimize2,
  Maximize2,
  ArrowUpDown,
  MoreVertical,
  BarChart3,
  Clock,
  MessageSquare,
  Bot,
  ZoomIn,
} from 'lucide-react';
import { ActiveTab } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

export const DEMO_TOUR_COMPLETED_KEY = 'diaba_demo_tour_completed_v2';

export interface TourStep {
  id: string;
  badgeRu: string;
  badgeEn: string;
  titleRu: string;
  titleEn: string;
  subtitleRu: string;
  subtitleEn: string;
  descriptionRu: string;
  descriptionEn: string;
  tipRu?: string;
  tipEn?: string;
  targetSelector?: string;
  autoTab?: ActiveTab;
  icon: React.ElementType;
  iconColor: string;
  iconColorLight: string;
  accentBg: string;
  showPinchZoomGuide?: boolean;
}

const PinchToZoomVisual: React.FC<{ isLight: boolean; isRu: boolean }> = ({ isLight, isRu }) => {
  const screenBg = isLight ? '#f0fdf4' : '#0f172a';
  const phoneBorder = isLight ? '#0f766e' : '#2dd4bf';
  const arrowColor = isLight ? '#059669' : '#34d399';
  const fingerFill = isLight ? '#0f172a' : '#f8fafc';
  const fingerStroke = isLight ? '#059669' : '#2dd4bf';
  const textFill = isLight ? '#0f172a' : '#ffffff';

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-2.5 ${
        isLight
          ? 'bg-emerald-50/95 border-emerald-300 text-slate-950'
          : 'bg-emerald-500/15 border-emerald-400/45 text-white'
      }`}
    >
      {/* Top row: animated pinch-to-zoom illustration + large high-contrast heading */}
      <div className="flex items-center gap-3">
        <div
          className={`shrink-0 rounded-lg border p-1 flex items-center justify-center ${
            isLight ? 'bg-white border-emerald-200' : 'bg-[#071019] border-emerald-500/35'
          }`}
          aria-hidden="true"
        >
          <svg
            width="84"
            height="84"
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="block"
          >
            {/* Smartphone frame */}
            <rect
              x="10"
              y="6"
              width="80"
              height="88"
              rx="12"
              fill={screenBg}
              stroke={phoneBorder}
              strokeWidth="2.4"
            />
            {/* Top speaker notch */}
            <rect x="40" y="10.5" width="20" height="3" rx="1.5" fill={phoneBorder} opacity="0.55" />

            {/* Magnifying preview text in the center of the screen */}
            <g className="animate-pinch-text-preview">
              <text
                x="50"
                y="55"
                textAnchor="middle"
                fill={textFill}
                fontSize="18"
                fontWeight="800"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                Аа
              </text>
            </g>

            {/* Outward Arrow Top-Right (↗) */}
            <path
              d="M59 22H76V39"
              stroke={arrowColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M57 41L75 23"
              stroke={arrowColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Outward Arrow Bottom-Left (↙) */}
            <path
              d="M41 78H24V61"
              stroke={arrowColor}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M43 59L25 77"
              stroke={arrowColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Top-right finger (index finger spreading outward ↗) */}
            <g className="animate-pinch-top-right">
              <circle
                cx="65"
                cy="34"
                r="11"
                fill={arrowColor}
                opacity="0.22"
                className="animate-pinch-ripple"
              />
              {/* Angled finger capsule extending toward bottom-right */}
              <path
                d="M60.5 38.5C58.2 36.2 58.2 32.5 60.5 30.2C62.8 27.9 66.5 27.9 68.8 30.2L83 44.4C85.3 46.7 85.3 50.4 83 52.7C80.7 55 77 55 74.7 52.7L60.5 38.5Z"
                fill={fingerFill}
                stroke={fingerStroke}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Fingertip pad highlight */}
              <circle cx="64.8" cy="34.2" r="3.1" fill={arrowColor} />
            </g>

            {/* Bottom-left thumb (spreading outward ↙) */}
            <g className="animate-pinch-bottom-left">
              <circle
                cx="35"
                cy="66"
                r="11"
                fill={arrowColor}
                opacity="0.22"
                className="animate-pinch-ripple"
              />
              {/* Angled thumb capsule extending toward bottom */}
              <path
                d="M39.5 61.5C41.8 63.8 41.8 67.5 39.5 69.8L29.5 79.8C27.2 82.1 23.5 82.1 21.2 79.8C18.9 77.5 18.9 73.8 21.2 71.5L31.2 61.5C33.5 59.2 37.2 59.2 39.5 61.5Z"
                fill={fingerFill}
                stroke={fingerStroke}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Thumb tip pad highlight */}
              <circle cx="35.2" cy="65.8" r="3.1" fill={arrowColor} />
            </g>
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={`flex items-start gap-2 text-[18px] sm:text-[19px] font-extrabold leading-snug ${
              isLight ? 'text-emerald-900' : 'text-emerald-300'
            }`}
          >
            <ZoomIn className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              {isRu ? 'Увеличение экрана для слабовидящих' : 'Pinch-to-Zoom for Low Vision'}
            </span>
          </div>
        </div>
      </div>

      {/* Large, full-width, high-contrast explanation for visually impaired users */}
      <p
        className={`text-[16.5px] sm:text-[17.5px] leading-relaxed font-semibold ${
          isLight ? 'text-slate-950' : 'text-white'
        }`}
      >
        {isRu
          ? 'Если вам трудно прочитать мелкий текст, раздвиньте экран двумя пальцами (щепоткой) — всё написанное увеличится и станет хорошо видно.'
          : 'If small text is hard to read, spread two fingers apart on the screen (pinch out) to zoom in and see everything clearly.'}
      </p>
    </div>
  );
};

const TOUR_STEPS: TourStep[] = [
  // 1. БЫСТРЫЙ СТАРТ — ЗАПИСЬ БЕЗ НАСТРОЕК ИЛИ КАЛЬКУЛЯТОР БОЛЮСА
  {
    id: 'step-quick-start-intro',
    autoTab: 'dashboard',
    targetSelector: '#mobile-fab-add-entry, #header-new-entry-btn, #btn-glucose-card-new-entry',
    badgeRu: 'Шаг 1 • Важно знать',
    badgeEn: 'Step 1 • Quick Start',
    titleRu: 'Как начать пользоваться',
    titleEn: 'How to Get Started',
    subtitleRu: 'Простой дневник по кнопке «+» или расчёт болюса',
    subtitleEn: 'Simple diary via "+" button or Bolus Calculator',
    descriptionRu:
      'Если вы хотите использовать приложение просто для записи уровня сахара в крови и записи количества введенного инсулина (короткого, длинного), то никаких особых настроек делать не нужно. Просто нажмите на кнопку плюс внизу экрана и записывайте ваши показатели в дневник, а так же можно использовать расчет ХЕ просто в поле для записи название блюда, начните писать, выпадет список продуктов.\n\nНо если вы хотите пользоваться калькулятором расчета болюса, то необходимо в настройках записать с лечащим врачом ваши данные УК и ФЧИ. Обязательно с лечащим врачом.',
    descriptionEn:
      'If you want to use the app simply to log your blood sugar levels and the amount of injected insulin (rapid, long-acting), no special settings are required. Just tap the plus button at the bottom of the screen and record your readings in the diary; you can also calculate Bread Units (BU) right in the meal name field—start typing and a list of products will appear.\n\nHowever, if you want to use the bolus calculator, you must enter your ICR and ISF values in the settings together with your attending physician. Strictly with your attending physician.',
    icon: PlusCircle,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
    showPinchZoomGuide: true,
  },

  // 2. НАСТРОЙКИ — ГДЕ НАЙТИ
  {
    id: 'step-where-settings',
    autoTab: 'dashboard',
    targetSelector: '#header-mobile-menu-button, #header-nav-customize-tabs-btn, #header-desktop-tour-btn',
    badgeRu: 'Шаг 2 • Настройки',
    badgeEn: 'Step 2 • Settings',
    titleRu: 'Где найти Настройки',
    titleEn: 'Where to Find Settings',
    subtitleRu: 'Меню «три точки» (⋮ / ⋯) в верхней панели',
    subtitleEn: '3-dots menu (⋮ / ⋯) in the top header',
    descriptionRu:
      '• Начните работу с заполнения раздела «⚙️ Настройки».\n• Нажмите кнопку меню (⋮) в правом верхнем углу или кнопку (⋯) на панели вкладок, чтобы открыть настройки профиля и медицинские параметры.',
    descriptionEn:
      '• Start by configuring your "⚙️ Settings".\n• Tap the (⋮) menu button in the top-right corner or (⋯) on the tab bar to open profile and clinical settings.',
    tipRu: '💡 В этом же меню вы всегда можете повторно запустить обучение.',
    tipEn: '💡 You can restart this interactive guide anytime from the same menu.',
    icon: MoreVertical,
    iconColor: 'text-sky-400',
    iconColorLight: 'text-sky-600',
    accentBg: 'from-sky-500/20 to-teal-500/20',
  },

  // 3. НАСТРОЙКИ — ЧТО ЗАПОЛНИТЬ (ПРОФИЛЬ И ЦЕЛИ)
  {
    id: 'step-settings-profile',
    autoTab: 'settings',
    targetSelector: '#settings-profile-general-card',
    badgeRu: 'Шаг 3 • Профиль',
    badgeEn: 'Step 3 • Profile',
    titleRu: 'Что заполнить в Настройках',
    titleEn: 'What to Fill in Settings',
    subtitleRu: 'Имя, тип диабета, вес и целевой сахар',
    subtitleEn: 'Name, diabetes type, weight & target glucose',
    descriptionRu:
      '• Укажите ваше Имя (оно также нужно для отправки сообщений в Общем чате), выберите Тип диабета и Вес.\n• Задайте ваш целевой диапазон глюкозы (Мин. и Макс. ммоль/л) и целевой СК для расчёта коррекции.',
    descriptionEn:
      '• Enter your Name (required for posting in Community Chat), Diabetes Type, and Weight.\n• Set your Target Glucose Range (Min & Max mmol/L) and correction target.',
    tipRu: '💡 Все изменения в настройках сохраняются автоматически.',
    tipEn: '💡 All profile changes are saved automatically as you type.',
    icon: Settings,
    iconColor: 'text-teal-400',
    iconColorLight: 'text-teal-600',
    accentBg: 'from-teal-500/20 to-emerald-500/20',
  },

  // 4. НАСТРОЙКИ — КОЭФФИЦИЕНТЫ УК, ФЧИ И ИНСУЛИН
  {
    id: 'step-settings-ratios',
    autoTab: 'settings',
    targetSelector: '#settings-insulin-ratios-block, #settings-uk-input-card, #settings-profile-general-card',
    badgeRu: 'Шаг 4 • Коэффициенты',
    badgeEn: 'Step 4 • Clinical Ratios',
    titleRu: 'УК, ФЧИ и выбор инсулина',
    titleEn: 'ICR, ISF & Insulin Selection',
    subtitleRu: 'Индивидуальные коэффициенты и препараты',
    subtitleEn: 'Personal sensitivity ratios & insulin brands',
    descriptionRu:
      '• УК (углеводный коэф.) — сколько ед. короткого инсулина нужно на 1 ХЕ (12 г углеводов).\n• ФЧИ (чувствительность) — на сколько ммоль/л 1 ед. инсулина снижает сахар.\n• Ниже укажите ваши препараты болюсного и базального инсулина.',
    descriptionEn:
      '• ICR — rapid insulin units per 1 BU (12g carbs).\n• ISF — glucose drop (mmol/L) per 1 insulin unit.\n• Select your rapid (bolus) and long-acting (basal) insulin brands.',
    tipRu: '⚠️ Заполняйте УК и ФЧИ строго совместно с лечащим эндокринологом!',
    tipEn: '⚠️ Configure ICR and ISF strictly with your attending endocrinologist!',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
    iconColorLight: 'text-amber-600',
    accentBg: 'from-amber-500/20 to-orange-500/20',
  },

  // 5. ВКЛАДКА ДНЕВНИК — ПОСЛЕДНИЕ ИЗМЕРЕНИЯ
  {
    id: 'step-diary-latest-glucose',
    autoTab: 'dashboard',
    targetSelector: '#contour-primary-glucose-card, #type2-glucose-card, #header-nav-dashboard-button',
    badgeRu: 'Шаг 5 • История',
    badgeEn: 'Step 5 • History',
    titleRu: 'История: Последние измерения',
    titleEn: 'History: Latest Measurements',
    subtitleRu: 'Текущий сахар, таймер 2ч и активный инсулин',
    subtitleEn: 'Current glucose, 2h timer & active insulin (IOB)',
    descriptionRu:
      'Во вкладке «История» сверху показан ваш последний замер глюкозы:\n• Цветовой индикатор (зелёный — в норме, жёлтый — выше цели, красный — гипогликемия).\n• Таймер замера через 2 часа после еды и расчёт активного инсулина (IOB).',
    descriptionEn:
      'The top card on the History tab displays your latest glucose reading:\n• Color status (green — in range, amber — high, red — hypo).\n• 2-hour post-meal check timer and Active Insulin (IOB) tracker.',
    tipRu: '💡 Замер через 2 часа показывает, насколько точно отработала доза болюса.',
    tipEn: '💡 Checking glucose 2 hours post-meal verifies bolus accuracy.',
    icon: Activity,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },

  // 6. ВКЛАДКА ДНЕВНИК — ЖУРНАЛ ПОСЛЕДНИХ ЗАПИСЕЙ
  {
    id: 'step-diary-recent-log',
    autoTab: 'dashboard',
    targetSelector: '#diary-stream-filters-bar, #recent-diary-stream-card, #type2-dashboard-cards-grid',
    badgeRu: 'Шаг 6 • Журнал',
    badgeEn: 'Step 6 • Logbook',
    titleRu: 'Журнал последних записей',
    titleEn: 'Recent Records Logbook',
    subtitleRu: 'Хронология сахара, инсулина и еды',
    subtitleEn: 'Timeline of glucose, insulin & meals',
    descriptionRu:
      '• Хронология всех событий: замеры сахара, уколы болюса/базала с таймером действия и приёмы пищи (ХЕ).\n• Фильтры по категориям и быстрое редактирование любой записи в 1 клик.',
    descriptionEn:
      '• Chronological timeline: glucose readings, bolus/basal injections with timers, and meals (BU).\n• Filter by category and edit any record in 1 tap.',
    tipRu: '💡 Нажмите на карандаш у записи, чтобы быстро изменить её.',
    tipEn: '💡 Tap the pencil icon on any entry to edit its value.',
    icon: Clock,
    iconColor: 'text-teal-400',
    iconColorLight: 'text-teal-600',
    accentBg: 'from-teal-500/20 to-sky-500/20',
  },

  // 7. ВКЛАДКА ДНЕВНИК — СТАТИСТИКА
  {
    id: 'step-diary-statistics',
    autoTab: 'dashboard',
    targetSelector: '#stats-summary-grid-card, #type2-dashboard-cards-grid',
    badgeRu: 'Шаг 7 • Статистика',
    badgeEn: 'Step 7 • Statistics',
    titleRu: 'Статистика и динамика',
    titleEn: 'Statistics & Analytics',
    subtitleRu: 'TIR %, средний сахар и расчётный HbA1c',
    subtitleEn: 'TIR %, average glucose & estimated HbA1c',
    descriptionRu:
      'Автоматический расчёт за 7, 14, 30 и 90 дней:\n• Время в целевом диапазоне (TIR %)\n• Средний, мин. и макс. уровень сахара\n• Прогнозируемый гликированный гемоглобин (HbA1c)',
    descriptionEn:
      'Calculations across 7, 14, 30, and 90 days:\n• Time in Range (TIR %)\n• Average, min, and max glucose\n• Estimated HbA1c metric',
    tipRu: '💡 Регулярные замеры повышают точность расчёта HbA1c.',
    tipEn: '💡 Regular logging ensures accurate HbA1c calculations.',
    icon: BarChart3,
    iconColor: 'text-sky-400',
    iconColorLight: 'text-sky-600',
    accentBg: 'from-sky-500/20 to-indigo-500/20',
  },

  // 8. КНОПКА ПЛЮС (+) И ВИДЫ ЗАПИСЕЙ
  {
    id: 'step-plus-button-records',
    autoTab: 'dashboard',
    targetSelector: '#mobile-fab-add-entry, #header-new-entry-btn, #btn-glucose-card-new-entry',
    badgeRu: 'Шаг 8 • Кнопка (+)',
    badgeEn: 'Step 8 • Plus (+) Button',
    titleRu: 'Кнопка «+» и виды записей',
    titleEn: 'Plus (+) Button & Entry Types',
    subtitleRu: 'Глюкоза, Болюс, Базал и Еда',
    subtitleEn: 'Glucose, Bolus, Basal & Food',
    descriptionRu:
      'Кнопка «+» открывает быстрое добавление записей:\n• 🩸 Сахар в крови • 💉 Болюс на еду / ДПС\n• 🛡️ Базал (фон) • 🍽️ Еда, углеводы и ХЕ',
    descriptionEn:
      'Tap "+" to quickly log any of the 4 entry types:\n• 🩸 Blood Glucose • 💉 Bolus (meal/correction)\n• 🛡️ Basal insulin • 🍽️ Food carbs & BU',
    tipRu: '💡 Фиксируйте уколы сразу для точного расчёта активного инсулина (IOB).',
    tipEn: '💡 Log injections promptly for accurate Active Insulin (IOB) tracking.',
    icon: PlusCircle,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },

  // 9. ВКЛАДКА РАСЧЁТА ХЛЕБНЫХ ЕДИНИЦ И БОЛЮСА
  {
    id: 'step-food-and-bolus-calc',
    autoTab: 'food_calculator',
    targetSelector: '#food-recommended-bolus-box, #food-calculator-portion-block, #header-nav-food_calculator-button',
    badgeRu: 'Шаг 9 • Расчёт ХЕ и Болюса',
    badgeEn: 'Step 9 • BU & Bolus Calculator',
    titleRu: 'Расчёт ХЕ и дозы болюса',
    titleEn: 'Bread Units & Bolus Calculator',
    subtitleRu: '1 ХЕ = 12 г углеводов, ИИ-фото и расчёт укола',
    subtitleEn: '1 BU = 12g carbs, AI photo scan & smart bolus',
    descriptionRu:
      '• Добавляйте продукты из базы, голосом или по фото блюда (1 ХЕ = 12 г углеводов).\n• Калькулятор считает дозу на еду (ХЕ × УК), коррекцию (ДПС) и вычитает активный инсулин (IOB).',
    descriptionEn:
      '• Add foods from database, by voice, or AI camera scan (1 BU = 12g carbs).\n• Smart engine calculates meal dose (BU × ICR), correction, and subtracts Active Insulin (IOB).',
    tipRu: '🛡️ Вычет активного инсулина (IOB) защищает от наслоения доз.',
    tipEn: '🛡️ Active Insulin (IOB) deduction prevents insulin stacking.',
    icon: Utensils,
    iconColor: 'text-amber-400',
    iconColorLight: 'text-amber-600',
    accentBg: 'from-amber-500/20 to-emerald-500/20',
  },

  // 10. ВКЛАДКА ИИ-АССИСТЕНТА
  {
    id: 'step-ai-assistant-tab',
    autoTab: 'ai_chat',
    targetSelector: '#ai-chat-header-bar, #ai-chat-main-panel, #header-nav-ai_chat-button',
    badgeRu: 'Шаг 10 • ИИ-Ассистент',
    badgeEn: 'Step 10 • AI Assistant',
    titleRu: 'Вкладка «ИИ-Ассистент»',
    titleEn: '"AI Assistant" Tab',
    subtitleRu: 'Персональный аналитик дневника и питания 24/7',
    subtitleEn: 'Personal 24/7 diabetes diary & nutrition analyst',
    descriptionRu:
      '• ИИ-Ассистент видит ваш дневник глюкозы, активный инсулин, расчёты ХЕ и индивидуальные настройки.\n• Помогает разбирать причины гипо- и гипергликемий, оценивать приёмы пищи и отвечает на вопросы голосом или текстом.',
    descriptionEn:
      '• The AI Assistant analyzes your glucose diary, active insulin, BU calculations, and profile settings.\n• Helps identify causes of glucose spikes or lows and answers questions via text or voice.',
    tipRu: '💡 Используйте быстрые кнопки-подсказки в чате для мгновенного анализа.',
    tipEn: '💡 Use quick prompt chips in the chat for instant clinical insights.',
    icon: Bot,
    iconColor: 'text-teal-400',
    iconColorLight: 'text-teal-600',
    accentBg: 'from-teal-500/20 to-cyan-500/20',
  },

  // 11. ОБЩИЙ ЧАТ
  {
    id: 'step-community-chat-tab',
    autoTab: 'community_chat',
    targetSelector: '#community-chat-header, #community-chat-input-bar, #community-chat-main-container',
    badgeRu: 'Шаг 11 • Общий чат',
    badgeEn: 'Step 11 • Community Chat',
    titleRu: 'Общий чат сообщества',
    titleEn: 'Community Live Chat',
    subtitleRu: 'Задавайте вопросы участникам и @DiabaAI',
    subtitleEn: 'Ask questions to members & @DiabaAI',
    descriptionRu:
      '• В Общем чате вы можете задавать вопросы другим пользователям, делиться опытом и поддерживать друг друга.\n• Доступен голосовой ввод микрофоном и вызов умного помощника прямо в чате через кнопку @DiabaAI!',
    descriptionEn:
      '• Ask questions, share experiences, and connect with other DiabaAI community members in real time.\n• Features microphone voice typing and direct @DiabaAI assistant replies!',
    tipRu: '🎉 Обучение пройдено! Нажмите «Начать», чтобы перейти в Историю.',
    tipEn: '🎉 Tour complete! Tap "Start" to return to your History tab.',
    icon: MessageSquare,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },
];

interface DemoTourGuideProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab?: (tab: ActiveTab) => void;
  currentActiveTab?: ActiveTab;
}

export const DemoTourGuide: React.FC<DemoTourGuideProps> = ({
  isOpen,
  onClose,
  onSelectTab,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);
  const [isTargetVisible, setIsTargetVisible] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [userPlacement, setUserPlacement] = useState<'auto' | 'top' | 'bottom'>('auto');
  const [measuredCardHeight, setMeasuredCardHeight] = useState<number>(0);
  const cardRef = useRef<HTMLDivElement>(null);

  const currentStep = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === TOUR_STEPS.length - 1;

  // Reset to Step 1 when tour is opened
  useEffect(() => {
    if (isOpen) {
      setCurrentStepIndex(0);
      setIsMinimized(false);
      setUserPlacement('auto');
      setMeasuredCardHeight(0);
    }
  }, [isOpen]);

  // Dynamically measure actual card height to guarantee it never overlaps target buttons
  useEffect(() => {
    if (!isOpen) return;
    const el = cardRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.offsetHeight;
      if (h > 0 && Math.abs(h - measuredCardHeight) > 2) {
        setMeasuredCardHeight(h);
      }
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isOpen, currentStepIndex, isMinimized, measuredCardHeight]);

  // Complete tour handler
  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(DEMO_TOUR_COMPLETED_KEY, 'true');
      localStorage.setItem('diaba_demo_tour_completed', 'true');
    } catch (e) {
      console.warn('Could not save demo tour completion status:', e);
    }
    onSelectTab?.('dashboard');
    onClose();
  }, [onClose, onSelectTab]);

  // Next step handler
  const handleNext = useCallback(() => {
    if (isLastStep) {
      finishTour();
    } else {
      setCurrentStepIndex((prev) => Math.min(prev + 1, TOUR_STEPS.length - 1));
    }
  }, [isLastStep, finishTour]);

  // Previous step handler
  const handlePrev = useCallback(() => {
    setCurrentStepIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  // Reset manual placement override on step change
  useEffect(() => {
    setUserPlacement('auto');
  }, [currentStepIndex]);

  // Check if DOM element is visible and has non-zero dimensions
  const isElementVisible = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    } catch {
      return false;
    }
  };

  // Locate target element, scroll smoothly into view, and track its bounding box
  const updateHighlight = useCallback(() => {
    if (!isOpen) return;

    if (currentStep.autoTab && onSelectTab) {
      onSelectTab(currentStep.autoTab);
    }

    if (!currentStep.targetSelector) {
      setHighlightRect(null);
      setIsTargetVisible(false);
      return;
    }

    const selectors = currentStep.targetSelector.split(',').map((s) => s.trim());
    let attempts = 0;

    const findAndHighlight = () => {
      let matchedEl: HTMLElement | null = null;
      for (const sel of selectors) {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (isElementVisible(el)) {
          matchedEl = el;
          break;
        }
      }

      if (matchedEl) {
        // Horizontal scroll into view if inside horizontal nav container
        try {
          let parent = matchedEl.parentElement;
          while (parent && parent !== document.body) {
            if (parent.scrollWidth > parent.clientWidth + 10) {
              const parentRect = parent.getBoundingClientRect();
              const elRect = matchedEl.getBoundingClientRect();
              const scrollTarget =
                parent.scrollLeft + (elRect.left - parentRect.left) - parent.clientWidth / 2 + elRect.width / 2;
              parent.scrollTo({ left: Math.max(0, scrollTarget), behavior: 'smooth' });
            }
            parent = parent.parentElement;
          }
        } catch {
          // ignore
        }

        const winH = window.innerHeight;
        const isFixedOrSticky = (() => {
          let curr: HTMLElement | null = matchedEl;
          while (curr && curr !== document.body) {
            const pos = window.getComputedStyle(curr).position;
            if (pos === 'fixed' || pos === 'sticky') return true;
            curr = curr.parentElement;
          }
          return false;
        })();
        const initialRect = matchedEl.getBoundingClientRect();

        if (!isFixedOrSticky) {
          // If element is tall (e.g. a full card), align its top nicely below the sticky header
          if (initialRect.height > winH * 0.42) {
            const desiredTop = 82;
            const delta = initialRect.top - desiredTop;
            if (Math.abs(delta) > 16) {
              window.scrollBy({ top: delta, behavior: 'smooth' });
            }
          } else {
            const desiredCenterY = winH * 0.36;
            const currentCenterY = initialRect.top + initialRect.height / 2;
            const scrollDelta = currentCenterY - desiredCenterY;
            if (Math.abs(scrollDelta) > 24) {
              window.scrollBy({ top: scrollDelta, behavior: 'smooth' });
            }
          }
        }

        const rect = matchedEl.getBoundingClientRect();
        setHighlightRect(rect);
        setIsTargetVisible(true);

        const startTime = Date.now();
        const trackLoop = () => {
          if (!matchedEl) return;
          const currentRect = matchedEl.getBoundingClientRect();
          setHighlightRect(currentRect);
          if (Date.now() - startTime < 900) {
            requestAnimationFrame(trackLoop);
          }
        };
        requestAnimationFrame(trackLoop);
      } else if (attempts < 10) {
        attempts++;
        setTimeout(findAndHighlight, 90);
      } else {
        setHighlightRect(null);
        setIsTargetVisible(false);
      }
    };

    setTimeout(findAndHighlight, 90);
  }, [isOpen, currentStep, onSelectTab]);

  useEffect(() => {
    if (isOpen) {
      updateHighlight();
    }
  }, [isOpen, currentStepIndex, updateHighlight]);

  // Window resize & scroll listeners (never hijack user panning when zoomed or scrolling inside the tour card)
  useEffect(() => {
    if (!isOpen) return;

    const handleResize = () => {
      const vvScale = window.visualViewport?.scale ?? 1;
      if (vvScale > 1.05) return;
      updateHighlight();
    };

    const handleScroll = (e: Event) => {
      const vvScale = window.visualViewport?.scale ?? 1;
      if (vvScale > 1.05) return;
      if (cardRef.current && e.target instanceof Node && cardRef.current.contains(e.target)) {
        return;
      }
      if (!currentStep.targetSelector) return;
      const selectors = currentStep.targetSelector.split(',').map((s) => s.trim());
      for (const sel of selectors) {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (isElementVisible(el) && el) {
          setHighlightRect(el.getBoundingClientRect());
          break;
        }
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen, updateHighlight, currentStep]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishTour();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleNext, handlePrev, finishTour]);

  if (!isOpen) return null;

  const windowW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const windowH = typeof window !== 'undefined' ? window.innerHeight : 800;

  // Readable floating popover dimensions (optimized for maximum comfortable mobile & desktop reading)
  const cardW = Math.min(currentStep.showPinchZoomGuide ? 460 : 440, windowW - 16);
  const cardH = isMinimized
    ? 44
    : measuredCardHeight > 0
    ? measuredCardHeight
    : (windowH < 700 ? 280 : 320);

  let placement: 'top' | 'bottom' = 'bottom';
  let cardX = Math.max(10, (windowW - cardW) / 2);
  let cardY = Math.max(12, windowH - cardH - 16);
  let arrowX = Math.round(cardW / 2);

  const isCircular = Boolean(
    highlightRect &&
    Math.abs(highlightRect.width - highlightRect.height) < 14 &&
    highlightRect.width <= 75
  );

  if (highlightRect) {
    const tTop = Math.max(8, highlightRect.top);
    const tBottom = Math.min(windowH - 8, highlightRect.bottom);
    const tLeft = highlightRect.left;
    const tWidth = highlightRect.width;
    const tCenterX = tLeft + tWidth / 2;

    const clearance = 10;
    const spaceAbove = tTop;
    const spaceBelow = windowH - tBottom;
    const bottomMargin = 28;

    if (userPlacement !== 'auto') {
      placement = userPlacement;
    } else if (
      currentStep.id === 'step-quick-start-intro' ||
      currentStep.id === 'step-plus-button-records'
    ) {
      // Steps targeting the bottom (+) button: place strictly above
      placement = 'top';
    } else if (
      currentStep.id === 'step-diary-recent-log' ||
      currentStep.id === 'step-diary-statistics' ||
      currentStep.id === 'step-food-and-bolus-calc'
    ) {
      // Steps 5, 6, 8 target elements in middle/lower viewport area — place above if space permits or if target center is in lower half
      placement = spaceAbove >= 140 || tTop + tWidth / 2 > windowH * 0.35 ? 'top' : (spaceBelow >= spaceAbove ? 'bottom' : 'top');
    } else if (spaceBelow >= cardH + clearance) {
      placement = 'bottom';
    } else if (spaceAbove >= cardH + clearance) {
      placement = 'top';
    } else {
      placement = spaceBelow >= spaceAbove ? 'bottom' : 'top';
    }

    // Horizontal positioning: center on target, clamp strictly within viewport
    cardX = tCenterX - cardW / 2;
    cardX = Math.max(10, Math.min(windowW - cardW - 10, cardX));

    // Vertical positioning with automatic flip and guaranteed viewport containment
    if (placement === 'bottom') {
      cardY = tBottom + clearance;
      // If it would overflow viewport bottom, check if top has space
      if (cardY + cardH > windowH - bottomMargin) {
        if (spaceAbove >= cardH + clearance || tTop > windowH * 0.3) {
          placement = 'top';
          cardY = tTop - cardH - clearance;
        } else {
          cardY = Math.max(12, windowH - cardH - bottomMargin);
        }
      }
    } else {
      cardY = tTop - cardH - clearance;
      // If it would overflow viewport top, check if bottom has space
      if (cardY < 12) {
        if (spaceBelow >= cardH + clearance) {
          placement = 'bottom';
          cardY = tBottom + clearance;
        } else {
          cardY = 12;
        }
      }
    }

    // GUARANTEED SAFETY CLAMP: Card and all its buttons will NEVER fall outside viewport bounds
    cardY = Math.max(12, Math.min(windowH - cardH - bottomMargin, cardY));

    // Arrow caret horizontal alignment pointing towards target center
    arrowX = Math.max(18, Math.min(cardW - 24, tCenterX - cardX));
  }

  return createPortal(
    <div
      id="diaba-demo-tour-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isRu ? 'Интерактивное обучение по приложению DiabaAI' : 'DiabaAI Interactive Onboarding Tour'}
      className="fixed inset-0 z-[99999] select-none"
      style={{ touchAction: 'pan-x pan-y pinch-zoom' }}
    >
      {/* Spotlight SVG Mask (Crisp, semi-transparent backdrop like SportTourGuide) */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        style={{ zIndex: 100000 }}
        onClick={finishTour}
      >
        <defs>
          <mask id="diaba-demo-tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {isTargetVisible && highlightRect && (
              <rect
                x={Math.max(1, highlightRect.left - 4)}
                y={Math.max(1, highlightRect.top - 4)}
                width={highlightRect.width + 8}
                height={highlightRect.height + 8}
                rx={isCircular ? (highlightRect.width + 8) / 2 : 14}
                ry={isCircular ? (highlightRect.height + 8) / 2 : 14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={isLight ? 'rgba(15, 23, 42, 0.25)' : 'rgba(5, 10, 18, 0.42)'}
          mask="url(#diaba-demo-tour-spotlight-mask)"
        />
      </svg>

      {/* Target element spotlight beacon ring */}
      {isTargetVisible && highlightRect && (
        <div
          style={{
            position: 'fixed',
            top: `${Math.round(highlightRect.top - 3)}px`,
            left: `${Math.round(highlightRect.left - 3)}px`,
            width: `${Math.round(highlightRect.width + 6)}px`,
            height: `${Math.round(highlightRect.height + 6)}px`,
            zIndex: 100001,
          }}
          className={`fixed pointer-events-none ring-2 transition-all duration-200 ${
            isCircular ? 'rounded-full' : 'rounded-xl'
          } ${
            isLight
              ? 'ring-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
              : 'ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.55)]'
          }`}
        >
          {/* Subtle corner accents (rectangular only) */}
          {!isCircular && (
            <>
              <span className="absolute -top-0.5 -left-0.5 w-2.5 h-2.5 border-t-2 border-l-2 border-emerald-400 rounded-tl" />
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 border-t-2 border-r-2 border-emerald-400 rounded-tr" />
              <span className="absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 border-b-2 border-l-2 border-emerald-400 rounded-bl" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 border-b-2 border-r-2 border-emerald-400 rounded-br" />
            </>
          )}
        </div>
      )}

      {/* MINIATURIZED FLOATING PILL */}
      {isMinimized ? (
        <div
          ref={cardRef}
          id="diaba-demo-tour-mini-pill"
          style={{ zIndex: 100002 }}
          className="fixed bottom-3 inset-x-0 mx-auto w-fit max-w-[95vw] pointer-events-auto transition-all"
        >
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2 rounded-full border shadow-xl backdrop-blur-md transition-all ${
              isLight
                ? 'bg-white/95 border-emerald-600/40 text-slate-900 shadow-slate-400/40 ring-1 ring-slate-900/5'
                : 'bg-[#0b131e]/95 border-emerald-500/50 text-white shadow-black/80 ring-1 ring-white/10'
            }`}
          >
            <Compass className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-[13px] sm:text-sm font-extrabold truncate max-w-[190px] sm:max-w-[260px]">
              {currentStepIndex + 1}/{TOUR_STEPS.length}: {isRu ? currentStep.titleRu : currentStep.titleEn}
            </span>

            <button
              type="button"
              onClick={handleNext}
              className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-[13px] cursor-pointer transition active:scale-95"
            >
              {isLastStep ? (isRu ? 'Начать' : 'Start') : (isRu ? 'Далее' : 'Next')}
            </button>

            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              title={isRu ? 'Развернуть подсказку' : 'Expand'}
              className="p-1 rounded-full text-slate-400 hover:text-emerald-500 transition cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={finishTour}
              title={isRu ? 'Закрыть' : 'Close'}
              className="p-1 rounded-full text-slate-400 hover:text-rose-500 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* READABLE FLOATING POPOVER CARD WITH DIRECT CARET ARROW */
        <div
          ref={cardRef}
          id="diaba-demo-tour-dialog-card"
          style={{
            position: 'fixed',
            top: `${Math.round(cardY)}px`,
            left: `${Math.round(cardX)}px`,
            width: `${cardW}px`,
            maxHeight: `${Math.min(windowH - 24, Math.max(220, windowH - cardY - 24))}px`,
            zIndex: 100002,
          }}
          className="pointer-events-auto transition-all duration-200 flex flex-col"
        >
          <div
            className={`border rounded-2xl p-3.5 sm:p-4 shadow-xl backdrop-blur-md flex flex-col relative transition-all max-h-[calc(100vh-28px)] max-h-[calc(100dvh-28px)] overflow-hidden ${
              isLight
                ? 'bg-white/95 border-emerald-600/30 text-slate-900 shadow-slate-400/30 ring-1 ring-slate-900/5'
                : 'bg-[#0a121d]/95 border-emerald-500/35 text-white shadow-xl shadow-black/80 ring-1 ring-white/10'
            }`}
          >
            {/* Direct Arrow Caret pointing to target element (only when strictly adjacent) */}
            {placement === 'bottom' && highlightRect && cardY >= highlightRect.bottom - 4 ? (
              <div
                className={`absolute -top-1.5 w-3 h-3 rotate-45 border-t border-l ${
                  isLight ? 'bg-white border-emerald-600/30' : 'bg-[#0a121d] border-emerald-500/35'
                }`}
                style={{ left: `${Math.round(arrowX)}px` }}
              />
            ) : placement === 'top' && highlightRect && cardY + cardH <= highlightRect.top + 8 ? (
              <div
                className={`absolute -bottom-1.5 w-3 h-3 rotate-45 border-b border-r ${
                  isLight ? 'bg-white border-emerald-600/30' : 'bg-[#0a121d] border-emerald-500/35'
                }`}
                style={{ left: `${Math.round(arrowX)}px` }}
              />
            ) : null}

            {/* Header row: Step pill + Title + Action buttons */}
            <div className="flex items-start justify-between gap-2 mb-1.5 relative z-10 shrink-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-md text-xs font-black uppercase tracking-wider border shrink-0 ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    {currentStepIndex + 1}/{TOUR_STEPS.length}
                  </span>
                </span>
                <h4 className={`text-base sm:text-[18px] font-black leading-snug break-words ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isRu ? currentStep.titleRu : currentStep.titleEn}
                </h4>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {/* Flip Position Button */}
                <button
                  type="button"
                  id="diaba-demo-tour-flip-btn"
                  onClick={() => setUserPlacement(placement === 'bottom' ? 'top' : 'bottom')}
                  title={isRu ? 'Переместить окно вверх / вниз' : 'Flip position up / down'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>

                {/* Minimize Button */}
                <button
                  type="button"
                  id="diaba-demo-tour-minimize-btn"
                  onClick={() => setIsMinimized(true)}
                  title={isRu ? 'Свернуть в компактную полоску' : 'Minimize to pill'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isLight
                      ? 'text-slate-500 hover:text-emerald-700 hover:bg-slate-100'
                      : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800/70'
                  }`}
                >
                  <Minimize2 className="w-4 h-4" />
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  id="diaba-demo-tour-close-btn"
                  onClick={finishTour}
                  title={isRu ? 'Закрыть обучение' : 'Close tour'}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subtitle */}
            <div className={`text-[13.5px] sm:text-[14.5px] font-bold leading-snug mb-2 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
              {isRu ? currentStep.subtitleRu : currentStep.subtitleEn}
            </div>

            {/* Scrollable Description Body */}
            <div
              className={`text-[15.5px] sm:text-[16.5px] leading-relaxed space-y-2.5 mb-3 relative z-10 overflow-y-auto pr-1 flex-1 min-h-0 ${
                currentStep.showPinchZoomGuide ? 'max-h-[60vh]' : 'max-h-[52vh]'
              }`}
              style={{ touchAction: 'pan-x pan-y pinch-zoom' }}
            >
              {currentStep.showPinchZoomGuide && (
                <PinchToZoomVisual isLight={isLight} isRu={isRu} />
              )}

              <p className={`whitespace-pre-line font-normal ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                {isRu ? currentStep.descriptionRu : currentStep.descriptionEn}
              </p>

              {currentStep.tipRu && (
                <div
                  className={`px-3 py-2 rounded-xl border text-[14px] sm:text-[15px] flex items-start gap-2 leading-snug ${
                    isLight
                      ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                      : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  }`}
                >
                  <Lightbulb className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                  <span className="font-medium">{isRu ? currentStep.tipRu : currentStep.tipEn}</span>
                </div>
              )}
            </div>

            {/* Pinned Footer with Buttons & Mini Dots */}
            <div
              className={`flex items-center justify-between gap-2 pt-2.5 border-t relative z-10 shrink-0 mt-auto ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="shrink-0">
                {!isFirstStep ? (
                  <button
                    type="button"
                    id="diaba-demo-tour-prev-btn"
                    onClick={handlePrev}
                    className={`px-3 py-1.5 rounded-lg border text-xs sm:text-[13.5px] font-bold transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                      isLight
                        ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700'
                        : 'border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{isRu ? 'Назад' : 'Back'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    id="diaba-demo-tour-skip-btn"
                    onClick={finishTour}
                    className={`px-2 py-1.5 text-xs sm:text-[13.5px] font-semibold transition cursor-pointer ${
                      isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isRu ? 'Пропустить' : 'Skip'}
                  </button>
                )}
              </div>

              {/* Mini dots */}
              <div className="flex items-center gap-1 shrink-0 px-1">
                {TOUR_STEPS.map((step, idx) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setCurrentStepIndex(idx)}
                    title={isRu ? `Шаг ${idx + 1}` : `Step ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === currentStepIndex
                        ? 'w-4 bg-emerald-500'
                        : idx < currentStepIndex
                        ? 'w-1.5 bg-emerald-400/50'
                        : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>

              <div className="shrink-0">
                <button
                  type="button"
                  id="diaba-demo-tour-next-btn"
                  onClick={handleNext}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-[13px] sm:text-sm transition shadow-xs active:scale-95 flex items-center gap-1 cursor-pointer"
                >
                  <span>{isLastStep ? (isRu ? 'Начать' : 'Start') : (isRu ? 'Далее' : 'Next')}</span>
                  {isLastStep ? (
                    <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
