import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Flame,
  TrendingDown,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  Lightbulb,
  Compass,
  Minimize2,
  Maximize2,
  ArrowUpDown,
  Dumbbell,
  Clock,
  BookmarkCheck,
  AlertTriangle
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

export const SPORT_TOUR_COMPLETED_KEY = 'diaba_sport_tour_completed_v1';

export interface SportTourStep {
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
  icon: React.ElementType;
  iconColor: string;
  iconColorLight: string;
  accentBg: string;
}

const SPORT_TOUR_STEPS: SportTourStep[] = [
  // 1. ВВЕДЕНИЕ И ПЕРЕКЛЮЧАТЕЛЬ РЕЖИМОВ СПОРТА
  {
    id: 'step-sport-modes',
    targetSelector: '#sport-tab-mode-switcher, #sport-tab-btn-calc',
    badgeRu: 'Шаг 1 • Режимы',
    badgeEn: 'Step 1 • Modes',
    titleRu: 'Режимы тренировок',
    titleEn: 'Workout Modes',
    subtitleRu: 'Калькулятор MET 1.0 и ПравИло',
    subtitleEn: 'MET 1.0 Calculator & Pravilo',
    descriptionRu:
      '• Калькулятор (MET 1.0) — расчёт ккал, сожжённых ХЕ и падения сахара при беге, ходьбе, зале и плавании.\n• ПравИло — протокол мягкой растяжки позвоночника (ADA 2026).',
    descriptionEn:
      '• Calculator (MET 1.0) — calculates calories, burned XE and projected glucose drop.\n• Pravilo Trainer — gentle stretch protocol (ADA 2026).',
    tipRu: '💡 Мышцы поглощают глюкозу напрямую при нагрузке без инсулина (GLUT-4).',
    tipEn: '💡 Exercise triggers non-insulin mediated muscle glucose uptake (GLUT-4).',
    icon: Activity,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },

  // 2. ВЫБОР КАТЕГОРИИ
  {
    id: 'step-sport-categories',
    targetSelector: '#sport-category-filters',
    badgeRu: 'Шаг 2 • Категории',
    badgeEn: 'Step 2 • Categories',
    titleRu: 'Фильтры видов спорта',
    titleEn: 'Activity Categories',
    subtitleRu: 'Ходьба, бег, плавание, зал, йога',
    subtitleEn: 'Walking, running, swimming, gym, yoga',
    descriptionRu:
      'Кликните категорию для быстрой фильтрации. Все активности имеют научный метаболический эквивалент (MET).',
    descriptionEn:
      'Tap chips to filter. Activities feature scientific Metabolic Equivalent (MET) factors.',
    tipRu: '💡 Аэробные нагрузки снижают сахар быстрее силовых.',
    tipEn: '💡 Cardio lowers glucose rapidly, while weights may cause brief spikes.',
    icon: Dumbbell,
    iconColor: 'text-teal-400',
    iconColorLight: 'text-teal-600',
    accentBg: 'from-teal-500/20 to-sky-500/20',
  },

  // 3. ВЫБОР КОНКРЕТНОЙ НАГРУЗКИ
  {
    id: 'step-sport-activity-list',
    targetSelector: '#sport-selected-activity-item, #sport-activities-grid button:first-child, #sport-activities-grid',
    badgeRu: 'Шаг 3 • Нагрузка',
    badgeEn: 'Step 3 • Exercise',
    titleRu: 'Выбор вида спорта и MET',
    titleEn: 'Pick Exercise & MET Factor',
    subtitleRu: 'Интенсивность и коэффициент MET',
    subtitleEn: 'Intensity & MET rating',
    descriptionRu:
      'Кликните по карточке спорта. На ней видны MET (скорость сгорания глюкозы), тип и уровень нагрузки.',
    descriptionEn:
      'Tap any card: shows MET rating (glucose utilization rate), type and intensity.',
    tipRu: '💡 Чем выше MET, тем больше глюкозы потребляют мышцы в минуту.',
    tipEn: '💡 Higher MET means muscles utilize more glucose per minute.',
    icon: Flame,
    iconColor: 'text-amber-400',
    iconColorLight: 'text-amber-600',
    accentBg: 'from-amber-500/20 to-orange-500/20',
  },

  // 4. ПАРАМЕТРЫ ПОЛЬЗОВАТЕЛЯ И ДЛИТЕЛЬНОСТЬ
  {
    id: 'step-sport-parameters',
    targetSelector: '#sport-user-params-grid',
    badgeRu: 'Шаг 4 • Параметры',
    badgeEn: 'Step 4 • Parameters',
    titleRu: 'Что заполнять: Вес, Время, УК и ФЧИ',
    titleEn: 'Parameters: Weight, Time, ICR & ISF',
    subtitleRu: 'Вес, время (15–90 мин), УК и ФЧИ',
    subtitleEn: 'Weight, duration, ICR and ISF',
    descriptionRu:
      '• Вес и время — определяют расход энергии.\n• УК и ФЧИ — клинические коэффициенты (заполнять строго с эндокринологом!).',
    descriptionEn:
      '• Weight & Duration — total calorie burn.\n• ICR & ISF — sensitivity factors (tune strictly with endocrinologist!).',
    tipRu: '⚠️ Точные УК и ФЧИ защищают от гипогликемии во время тренировки.',
    tipEn: '⚠️ Accurate ratios protect you against exercise hypoglycemia.',
    icon: Clock,
    iconColor: 'text-sky-400',
    iconColorLight: 'text-sky-600',
    accentBg: 'from-sky-500/20 to-indigo-500/20',
  },

  // 5. РЕЗУЛЬТАТЫ РАСЧЁТА
  {
    id: 'step-sport-outcomes',
    targetSelector: '#sport-calculation-results',
    badgeRu: 'Шаг 5 • Результаты',
    badgeEn: 'Step 5 • Results',
    titleRu: 'Какие результаты вы получаете',
    titleEn: 'Your Calculation Results',
    subtitleRu: 'Ккал, эквивалент в ХЕ и падение сахара',
    subtitleEn: 'Calories, XE equivalent & glucose drop',
    descriptionRu:
      '🔥 Энергия — расход ккал по MET 1.0.\n🍞 ХЕ — сколько углеводов сожгли мышцы (1 ХЕ ≈ 110 ккал).\n📉 Падение сахара — прогноз снижения (≈ -X.X ммоль/л).',
    descriptionEn:
      '🔥 Calories — in kcal by MET 1.0.\n🍞 XE — carbohydrate equivalent (1 XE ≈ 110 kcal).\n📉 Glucose drop — projected drop (≈ -X.X mmol/L).',
    tipRu: '💡 Если падение больше запаса, съешьте рассчитанные ХЕ до старта!',
    tipEn: '💡 If projected drop exceeds safety margin, take recommended carbs beforehand.',
    icon: TrendingDown,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },

  // 6. МЕДИЦИНСКИЕ ОСОБЕННОСТИ И ПРЕДУПРЕЖДЕНИЯ
  {
    id: 'step-sport-diabetes-notes',
    targetSelector: '#sport-diabetes-notes-box',
    badgeRu: 'Шаг 6 • Клиника',
    badgeEn: 'Step 6 • Clinical Insights',
    titleRu: 'Особенности влияния на гликемию',
    titleEn: 'Glycemic Impact Warnings',
    subtitleRu: 'Пик падения сахара и риски ночной гипо',
    subtitleEn: 'Peak drop timing & nocturnal hypo risks',
    descriptionRu:
      'Предупреждения: когда ждать пик падения сахара, нужен ли перекус и есть ли риск ночной гипогликемии через 6–12 ч.',
    descriptionEn:
      'Alerts: when glucose drop peaks, whether mid-workout snack is needed, and delayed night hypo risks.',
    tipRu: '🛡️ Мышцы восполняют гликоген до 24 ч — держите быстрые углеводы ночью рядом.',
    tipEn: '🛡️ Glycogen recovery takes up to 24h — keep fast-acting carbs on nightstand.',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
    iconColorLight: 'text-amber-600',
    accentBg: 'from-amber-500/20 to-yellow-500/20',
  },

  // 7. ДЕЙСТВИЯ: ЗАПИСАТЬ В ДНЕВНИК И КОПИРОВАТЬ
  {
    id: 'step-sport-log-diary',
    targetSelector: '#sport-actions-toolbar, #sport-btn-log-diary',
    badgeRu: 'Шаг 7 • Сохранение',
    badgeEn: 'Step 7 • Logging',
    titleRu: 'Запись тренировки в Историю',
    titleEn: 'Log Workout to History',
    subtitleRu: 'Фиксация нагрузки в ленте диабета в 1 клик',
    subtitleEn: 'Record workout in 1 tap',
    descriptionRu:
      '• «Записать в историю» — сохраняет тренировку для учёта в последующих расчётах болюса.\n• «Копировать» — копирует отчёт для врача или тренера.',
    descriptionEn:
      '• "Log to History" — saves workout for bolus calculation.\n• "Copy" — copies formatted summary for coach or doctor.',
    tipRu: '💡 Запись тренировок помогает ИИ точнее рассчитывать болюс.',
    tipEn: '💡 Activity logs enable more accurate subsequent bolus calculations.',
    icon: BookmarkCheck,
    iconColor: 'text-teal-400',
    iconColorLight: 'text-teal-600',
    accentBg: 'from-teal-500/20 to-emerald-500/20',
  },

  // 8. КАК ОБЩАТЬСЯ И СПРОСИТЬ ИИ-АССИСТЕНТА
  {
    id: 'step-sport-ask-ai',
    targetSelector: '#btn-ask-ai-activity, #sport-actions-toolbar',
    badgeRu: 'Шаг 8 • ИИ-ассистент',
    badgeEn: 'Step 8 • AI Assistant',
    titleRu: 'Как спросить ИИ-ассистента',
    titleEn: 'Consulting Your AI Assistant',
    subtitleRu: 'Перекусы, дозы инсулина и ночные риски',
    subtitleEn: 'Pre/post meal carbs, doses and night risks',
    descriptionRu:
      'Нажмите «Спросить ИИ-ассистента» (PRO/VIP): параметры передаются в диалог. ИИ подскажет время пика, перекус до/во время/после и коррекцию дозы.',
    descriptionEn:
      'Tap "Ask AI Assistant" (PRO/VIP): metrics pass to chat. DiabaAI details peak timing, meal carbs and dose reduction.',
    tipRu: '🤖 ИИ учитывает ваш текущий сахар, активный инсулин (IOB) и тип диабета.',
    tipEn: '🤖 AI factors your current glucose, active insulin (IOB) and diabetes type.',
    icon: Sparkles,
    iconColor: 'text-amber-400',
    iconColorLight: 'text-amber-600',
    accentBg: 'from-amber-500/20 to-teal-500/20',
  },

  // 9. МОДУЛЬ ПРАВИЛО И ФИНАЛ
  {
    id: 'step-sport-pravilo-tab',
    targetSelector: '#sport-tab-btn-pravilo',
    badgeRu: 'Шаг 9 • ПравИло и финал',
    badgeEn: 'Step 9 • Pravilo & Done',
    titleRu: 'Тренажёр ПравИло и финал',
    titleEn: 'Pravilo Trainer Protocol & Done',
    subtitleRu: 'Мягкая функциональная растяжка',
    subtitleEn: 'Gentle functional stretch',
    descriptionRu:
      'Вкладка «ПравИло» позволяет вести дневник вытяжений и следить за сахаром до и после растяжки.\nОбучение завершено — приятных тренировок!',
    descriptionEn:
      'The "Pravilo" tab logs decompression stretches and tracks glucose trends.\nTour complete — have a safe workout!',
    tipRu: '🎉 Повторить обучение можно в любой момент кнопкой «Обучение по спорту» вверху!',
    tipEn: '🎉 Reopen this tour anytime by tapping "Sport Tour" at top right!',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
    iconColorLight: 'text-emerald-600',
    accentBg: 'from-emerald-500/20 to-teal-500/20',
  },
];

interface SportTourGuideProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchMode?: (mode: 'calculator' | 'pravilo') => void;
}

export const SportTourGuide: React.FC<SportTourGuideProps> = ({
  isOpen,
  onClose,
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

  const currentStep = SPORT_TOUR_STEPS[currentStepIndex] || SPORT_TOUR_STEPS[0];
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === SPORT_TOUR_STEPS.length - 1;

  // Reset measurement when tour opens
  useEffect(() => {
    if (isOpen) {
      setMeasuredCardHeight(0);
    }
  }, [isOpen]);

  // Dynamically measure actual card height to guarantee viewport containment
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

  // Mark tour as completed in localStorage
  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(SPORT_TOUR_COMPLETED_KEY, 'true');
    } catch (e) {
      console.warn('Could not save sport tour completion status:', e);
    }
    onClose();
  }, [onClose]);

  // Next step handler
  const handleNext = useCallback(() => {
    if (isLastStep) {
      finishTour();
    } else {
      setCurrentStepIndex((prev) => Math.min(prev + 1, SPORT_TOUR_STEPS.length - 1));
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

  // Helper function to check if element is visible and non-zero sized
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

  // Find scrollable parent container (modal or window)
  const getScrollParent = (node: HTMLElement | null): HTMLElement | Window => {
    if (!node) return window;
    let parent = node.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      const style = window.getComputedStyle(parent);
      const overflowY = style.overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
        return parent;
      }
      parent = parent.parentElement;
    }
    return window;
  };

  // Update target element highlight and smart scrolling
  const updateHighlight = useCallback(() => {
    if (!isOpen) return;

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
        const winH = window.innerHeight;
        const isFixed = window.getComputedStyle(matchedEl).position === 'fixed';
        const cardEstimatedH = isMinimized ? 44 : 260;

        if (!isFixed) {
          const initialRect = matchedEl.getBoundingClientRect();
          const scrollParent = getScrollParent(matchedEl);

          // Decide whether the card will prefer top or bottom
          const spaceAbove = initialRect.top;
          const spaceBelow = winH - initialRect.bottom;
          const preferTop = userPlacement === 'top' || (userPlacement === 'auto' && spaceAbove > spaceBelow && spaceAbove >= cardEstimatedH + 15);
          
          let desiredTargetTop = 75;
          if (preferTop) {
            // Target placed in lower half so card fits above without overlap
            desiredTargetTop = Math.max(cardEstimatedH + 20, Math.min(winH * 0.52, winH - initialRect.height - 35));
          } else {
            // Target placed in upper half so card fits below without overlap
            desiredTargetTop = Math.max(65, Math.min(winH * 0.22, winH - cardEstimatedH - initialRect.height - 25));
          }

          const currentTop = initialRect.top;
          const delta = currentTop - desiredTargetTop;

          if (Math.abs(delta) > 12) {
            try {
              if (scrollParent instanceof HTMLElement) {
                scrollParent.scrollBy({ top: delta, behavior: 'smooth' });
              } else {
                window.scrollBy({ top: delta, behavior: 'smooth' });
              }
            } catch {
              // fallback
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
          if (Date.now() - startTime < 800) {
            requestAnimationFrame(trackLoop);
          }
        };
        requestAnimationFrame(trackLoop);
      } else if (attempts < 8) {
        attempts++;
        setTimeout(findAndHighlight, 90);
      } else {
        setHighlightRect(null);
        setIsTargetVisible(false);
      }
    };

    setTimeout(findAndHighlight, 80);
  }, [isOpen, currentStep, isMinimized, userPlacement]);

  useEffect(() => {
    if (isOpen) {
      updateHighlight();
    }
  }, [isOpen, currentStepIndex, updateHighlight]);

  // Window resize & scroll listeners
  useEffect(() => {
    if (!isOpen) return;

    const handleResize = () => {
      updateHighlight();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
    };
  }, [isOpen, updateHighlight]);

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

  // Readable floating popover dimensions
  const cardW = Math.min(440, windowW - 16);
  const cardH = isMinimized
    ? 44
    : measuredCardHeight > 0
    ? measuredCardHeight
    : (windowH < 700 ? 250 : 285);

  let placement: 'top' | 'bottom' = 'bottom';
  let cardX = Math.max(10, (windowW - cardW) / 2);
  let cardY = Math.max(12, windowH - cardH - 20);
  let arrowX = Math.round(cardW / 2);

  if (highlightRect) {
    const tTop = highlightRect.top;
    const tBottom = highlightRect.bottom;
    const tLeft = highlightRect.left;
    const tWidth = highlightRect.width;
    const tCenterX = tLeft + tWidth / 2;

    const spaceAbove = tTop;
    const spaceBelow = windowH - tBottom;
    const bottomMargin = 20;

    if (userPlacement !== 'auto') {
      placement = userPlacement;
    } else {
      // Pick side with ample clearance
      if (spaceBelow >= cardH + 12) {
        placement = 'bottom';
      } else if (spaceAbove >= cardH + 12) {
        placement = 'top';
      } else {
        placement = spaceBelow >= spaceAbove ? 'bottom' : 'top';
      }
    }

    // Horizontal positioning: center on target, clamp strictly within viewport
    cardX = tCenterX - cardW / 2;
    cardX = Math.max(8, Math.min(windowW - cardW - 8, cardX));

    // Vertical positioning: adjacent with 8px clearance
    if (placement === 'bottom') {
      cardY = tBottom + 8;
      if (cardY + cardH > windowH - bottomMargin) {
        if (spaceAbove >= cardH + 10) {
          placement = 'top';
          cardY = tTop - cardH - 8;
        } else {
          cardY = Math.max(12, windowH - cardH - bottomMargin);
        }
      }
    } else {
      cardY = tTop - cardH - 8;
      if (cardY < 12) {
        if (spaceBelow >= cardH + 10) {
          placement = 'bottom';
          cardY = tBottom + 8;
        } else {
          cardY = 12;
        }
      }
    }

    // Safety clamp within viewport bounds
    cardY = Math.max(12, Math.min(windowH - cardH - bottomMargin, cardY));

    // Arrow caret horizontal alignment (pointing towards center of target)
    arrowX = Math.max(16, Math.min(cardW - 24, tCenterX - cardX));
  }

  return createPortal(
    <div
      id="diaba-sport-tour-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Интерактивное обучение по вкладке Спорт"
      className="fixed inset-0 z-[99999] overflow-hidden select-none"
    >
      {/* Spotlight SVG Mask (Crisp, semi-transparent backdrop) */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        style={{ zIndex: 100000 }}
        onClick={finishTour}
      >
        <defs>
          <mask id="diaba-sport-tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {isTargetVisible && highlightRect && (
              <rect
                x={Math.max(1, highlightRect.left - 4)}
                y={Math.max(1, highlightRect.top - 4)}
                width={highlightRect.width + 8}
                height={highlightRect.height + 8}
                rx="12"
                ry="12"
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
          fill={isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(5, 10, 18, 0.38)'}
          mask="url(#diaba-sport-tour-spotlight-mask)"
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
          className={`fixed pointer-events-none rounded-xl ring-2 transition-all duration-200 ${
            isLight
              ? 'ring-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
              : 'ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.55)]'
          }`}
        >
          {/* Subtle corner accents */}
          <span className="absolute -top-0.5 -left-0.5 w-2 h-2 border-t-2 border-l-2 border-emerald-400 rounded-tl" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 border-t-2 border-r-2 border-emerald-400 rounded-tr" />
          <span className="absolute -bottom-0.5 -left-0.5 w-2 h-2 border-b-2 border-l-2 border-emerald-400 rounded-bl" />
          <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 border-b-2 border-r-2 border-emerald-400 rounded-br" />
        </div>
      )}

      {/* MINIATURIZED FLOATING PILL */}
      {isMinimized ? (
        <div
          ref={cardRef}
          id="diaba-sport-tour-mini-pill"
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
              {currentStepIndex + 1}/{SPORT_TOUR_STEPS.length}: {isRu ? currentStep.titleRu : currentStep.titleEn}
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
        /* READABLE TOOLTIP CARD WITH DIRECT CARET ARROW */
        <div
          ref={cardRef}
          id="diaba-sport-tour-dialog-card"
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
            className={`border rounded-2xl p-3.5 sm:p-4 shadow-xl backdrop-blur-md overflow-hidden flex flex-col relative transition-all max-h-[calc(100vh-28px)] max-h-[calc(100dvh-28px)] ${
              isLight
                ? 'bg-white/95 border-emerald-600/30 text-slate-900 shadow-slate-400/30 ring-1 ring-slate-900/5'
                : 'bg-[#0a121d]/95 border-emerald-500/35 text-white shadow-xl shadow-black/80 ring-1 ring-white/10'
            }`}
          >
            {/* Direct Arrow Caret pointing to target element */}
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
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-md text-xs font-black uppercase tracking-wider border shrink-0 ${
                  isLight
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                }`}>
                  <Compass className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{currentStepIndex + 1}/{SPORT_TOUR_STEPS.length}</span>
                </span>
                <h4 className={`text-base sm:text-[18px] font-black leading-snug break-words ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isRu ? currentStep.titleRu : currentStep.titleEn}
                </h4>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {/* Flip Position Button */}
                <button
                  type="button"
                  id="diaba-sport-tour-flip-btn"
                  onClick={() => setUserPlacement(placement === 'bottom' ? 'top' : 'bottom')}
                  title={isRu ? 'Переместить вверх / вниз' : 'Flip position up / down'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>

                {/* Minimize Button */}
                <button
                  type="button"
                  id="diaba-sport-tour-minimize-btn"
                  onClick={() => setIsMinimized(true)}
                  title={isRu ? 'Свернуть в компактную полоску' : 'Minimize to pill'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    isLight ? 'text-slate-500 hover:text-emerald-700 hover:bg-slate-100' : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800/70'
                  }`}
                >
                  <Minimize2 className="w-4 h-4" />
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  id="diaba-sport-tour-close-btn"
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
            <div className="text-[15.5px] sm:text-[16.5px] leading-relaxed space-y-2.5 mb-3 relative z-10 overflow-y-auto pr-1 flex-1 min-h-0 max-h-[52vh]">
              <p className={`whitespace-pre-line font-normal ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                {isRu ? currentStep.descriptionRu : currentStep.descriptionEn}
              </p>

              {currentStep.tipRu && (
                <div className={`px-3 py-2 rounded-xl border text-[14px] sm:text-[15px] flex items-start gap-2 leading-snug ${
                  isLight
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                }`}>
                  <Lightbulb className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                  <span className="font-medium">{isRu ? currentStep.tipRu : currentStep.tipEn}</span>
                </div>
              )}
            </div>

            {/* Footer Buttons & Mini Dots */}
            <div className={`flex items-center justify-between gap-2 pt-2.5 border-t relative z-10 shrink-0 mt-auto ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}>
              <div className="shrink-0">
                {!isFirstStep ? (
                  <button
                    type="button"
                    id="diaba-sport-tour-prev-btn"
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
                    id="diaba-sport-tour-skip-btn"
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
                {SPORT_TOUR_STEPS.map((step, idx) => (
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
                  id="diaba-sport-tour-next-btn"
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
