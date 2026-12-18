import React, { useState, useEffect } from 'react';
import { 
  Syringe, 
  Clock, 
  ChevronDown, 
  ChevronUp, 
  ShieldCheck, 
  HelpCircle, 
  Zap, 
  TrendingDown, 
  CheckCircle2, 
  Info,
  Layers,
  Hourglass,
  LineChart,
} from 'lucide-react';
import { ActiveInsulinIOB, InsulinCategory } from '../types/insulin.types';
import { formatHoursMinutesRu } from '../../../utils/formatFood';
import { useTheme } from '../../../context/ThemeContext';
import { getStoredBolusAccountingMode } from '../services/iobService';
import { getBolusKineticsKpis } from '../../../data/insulinReferenceDatabase';
import { ActiveInsulinMiniChart } from './ActiveInsulinMiniChart';

interface ActiveInsulinWidgetProps {
  iob: ActiveInsulinIOB;
  language?: 'ru' | 'en';
  onRefresh?: () => void;
  compact?: boolean;
  isLight?: boolean;
  accountingMode?: 'strict_3h' | 'tail_60m';
  bolusBrand?: string;
}

export const ActiveInsulinWidget: React.FC<ActiveInsulinWidgetProps> = ({
  iob,
  language = 'ru',
  compact = false,
  isLight: propIsLight,
  accountingMode: propAccountingMode,
  bolusBrand,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [isGraphExpanded, setIsGraphExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('diaba_iob_widget_expanded');
      if (saved !== null) {
        return saved === 'true';
      }
      // On mobile screens default to compact view to optimize vertical space
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  });

  const handleToggleExpand = () => {
    setIsGraphExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('diaba_iob_widget_expanded', String(next));
      } catch {}
      return next;
    });
  };

  const { theme } = useTheme();
  const effectiveIsLight = propIsLight ?? (theme === 'light');

  // Internal 30-second live refresh ticker to ensure real-time countdown precision
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((prev) => prev + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const formatIsoToTime = (isoString?: string | null): string => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const isRu = language === 'ru';

  const effectiveAccountingMode = propAccountingMode || iob?.accountingMode || getStoredBolusAccountingMode();
  const isStrictMode = effectiveAccountingMode === 'strict_3h';

  // Dynamic bolus parameters pulled from the bolus reference database:
  const effectiveBolusBrand = bolusBrand || iob?.bolusBrand || (iob?.activeDoses && iob.activeDoses[0]?.brand) || '';
  const bolusKpis = getBolusKineticsKpis(effectiveBolusBrand || undefined);
  const activePhaseDisplay = iob?.activePhaseDisplayRu || bolusKpis.activePhaseDisplayRu;
  const residualActionDisplay = iob?.residualActionDisplayRu || bolusKpis.residualActionDisplayRu;
  const activePhaseHours = bolusKpis.activePhaseHours;
  const bolusNameRu = bolusKpis.sourceBolusName;

  // 1. Check if widget is active: either has active glucose-lowering units (> 0.0) or is within the residual 60m tail
  const hasActiveUnits = Boolean(iob && iob.totalActiveUnits > 0);
  const isInTail = Boolean(
    !isStrictMode &&
    iob &&
    (iob.isInResidualTail || iob.peakPhase === 'tail' || (iob.activeDoses && iob.activeDoses.length > 0 && iob.activeDoses.some((d) => d.isTailPhase)))
  );
  const isWidgetActive = Boolean(iob && (hasActiveUnits || isInTail));

  // 1. STATE: NO ACTIVE BOLUS (0.0 U and not in residual tail)
  if (!isWidgetActive) {
    if (compact) return null;
    return (
      <div 
        id="active-insulin-widget-zero"
        className={`${
          effectiveIsLight 
            ? 'bg-white border-slate-200/90 shadow-xs text-slate-600' 
            : 'bg-slate-900/60 border-slate-800 text-slate-400'
        } border rounded-2xl p-4 transition-all`}
      >
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl shrink-0 ${
              effectiveIsLight 
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-xs' 
                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            }`}>
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-sm font-black ${effectiveIsLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {isRu ? 'Активный инсулин (IOB)' : 'Active Insulin (IOB)'}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                  effectiveIsLight 
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}>
                  {isRu ? '0.0 ЕД в крови' : '0.0 U in blood'}
                </span>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border flex items-center gap-1 shadow-xs ${
                  effectiveIsLight 
                    ? 'bg-teal-50 text-teal-800 border-teal-300' 
                    : 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                }`}>
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>
                    {isStrictMode 
                      ? (isRu ? `Строго ${activePhaseDisplay}` : `Strict ${activePhaseHours}h`) 
                      : (isRu ? `${activePhaseDisplay} + остаточное действие (${residualActionDisplay})` : `${activePhaseHours}h + ${residualActionDisplay} tail`)}
                  </span>
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${effectiveIsLight ? 'text-slate-500' : 'text-slate-400'} leading-relaxed`}>
                {isRu 
                  ? (isStrictMode
                      ? `Ранее введенный короткий инсулин (${bolusNameRu}) отработал (учёт строго ${activePhaseDisplay} завершён). Новую дозу можно рассчитывать без вычета остатка.`
                      : `Ранее введенный короткий инсулин (${bolusNameRu}) полностью отработал (${activePhaseDisplay} активной фазы + ${residualActionDisplay} остаточного действия завершены). Новую дозу можно рассчитывать без вычета остатка.`)
                  : 'Prior bolus doses have fully decayed. New doses can be calculated without deductions.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                effectiveIsLight 
                  ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-100' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
              title={isRu ? 'Что такое IOB и зачем он нужен?' : 'What is IOB?'}
            >
              <HelpCircle className="w-4 h-4" />
              <span className="hidden sm:inline text-[11px]">{isRu ? 'Что это?' : 'Help'}</span>
            </button>
          </div>
        </div>

        {/* Educational Explainer Panel */}
        {showGuide && (
          <div className={`mt-3 pt-3 border-t text-xs space-y-2 animate-fadeIn ${
            effectiveIsLight ? 'border-slate-100 text-slate-700' : 'border-slate-800 text-slate-300'
          }`}>
            <div className={`p-3 rounded-xl border space-y-1.5 ${
              effectiveIsLight ? 'bg-sky-50/70 border-sky-200/80 text-sky-950' : 'bg-sky-950/30 border-sky-800/40 text-sky-200'
            }`}>
              <div className="flex items-center gap-1.5 font-bold text-xs text-sky-800 dark:text-sky-300">
                <Info className="w-4 h-4 shrink-0" />
                <span>{isRu ? 'Что такое IOB (Insulin on Board)?' : 'What is Insulin on Board (IOB)?'}</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                {isRu
                  ? 'IOB — это расчетная доза короткого/ультракороткого инсулина от ваших недавних уколов (на еду или коррекцию), которая всё ещё находится в кровотоке и продолжает снижать сахар.'
                  : 'IOB is the remaining amount of bolus insulin from recent meal or correction injections still actively reducing blood glucose.'}
              </p>
              <p className="text-[11px] leading-relaxed font-medium">
                {isRu
                  ? `⚡ Текущий режим учёта (${bolusNameRu}): «${isStrictMode ? `Строго ${activePhaseDisplay}` : `${activePhaseDisplay} + остаточное действие (${residualActionDisplay})`}». Он переключается в калькуляторе хлебных единиц в блоке «Защита от передозировки - Активный болюс».`
                  : `⚡ Current mode (${bolusNameRu}): «${isStrictMode ? `Strict ${activePhaseHours}h` : `${activePhaseHours}h + ${residualActionDisplay} tail`}». Configured in XE calculator.`}
              </p>
              <div className="pt-2">
                <span className="text-[11px] font-bold text-slate-500 block mb-1">
                  {isRu ? `Наглядный график кинетики (модель затухания на 1 ЕД ${bolusNameRu}):` : `Kinetic decay curve example (1 U ${bolusNameRu} model):`}
                </span>
                <ActiveInsulinMiniChart
                  iob={{
                    totalActiveUnits: 0.8,
                    totalInitialUnits: 1.0,
                    activeDoses: [
                      {
                        tradeName: bolusNameRu || 'НовоРапид',
                        category: (bolusKpis.sourceBolusName?.toLowerCase().includes('актрапид') ? 'short_acting' : bolusKpis.sourceBolusName?.toLowerCase().includes('фиасп') ? 'ultra_rapid' : 'rapid_acting') as InsulinCategory,
                        initialUnits: 1.0,
                        activeUnits: 0.8,
                        elapsedMinutes: 35,
                        percentRemaining: 80,
                        timestamp: new Date(Date.now() - 35 * 60000).toISOString(),
                        role: 'bolus',
                      },
                    ],
                    maxRemainingDurationMinutes: bolusKpis.activePhaseMinutes - 35,
                    estimatedCompletionTimeIso: new Date(
                      Date.now() - 35 * 60000 + (bolusKpis.activePhaseMinutes + (isStrictMode ? 0 : bolusKpis.residualActionMinutes)) * 60000
                    ).toISOString(),
                    overallPercentRemaining: 80,
                    accountingMode: effectiveAccountingMode,
                    bolusBrand: effectiveBolusBrand,
                  }}
                  isLight={effectiveIsLight}
                  isRu={isRu}
                  accountingMode={effectiveAccountingMode}
                  bolusBrand={effectiveBolusBrand}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. STATE: ACTIVE BOLUS OR RESIDUAL TAIL PHASE
  const isPause = Boolean(iob.isPauseActive);
  const pauseMins = iob.pauseMinutesRemaining || 0;
  const totalInjected = iob.totalInitialUnits || iob.activeDoses.reduce((acc, d) => acc + d.initialUnits, 0);

  // During pause, decay is strictly 0% (0.0 consumed), 100% active!
  const remainingPercent = isPause 
    ? 100 
    : isInTail
      ? 0
      : (iob.overallPercentRemaining ?? (totalInjected > 0 ? Math.round((iob.totalActiveUnits / totalInjected) * 100) : 100));
  const absorbedPercent = isPause ? 0 : Math.max(0, 100 - remainingPercent);
  const finishTimeFormatted = formatIsoToTime(iob.estimatedCompletionTimeIso);

  // Clinical phase determination
  const phase = isInTail ? 'tail' : (iob.peakPhase || (isPause ? 'pause' : 'decay'));
  const getPhaseBadge = () => {
    switch (phase) {
      case 'pause':
        return {
          icon: <Hourglass className="w-3.5 h-3.5 animate-pulse text-indigo-500 dark:text-indigo-300" />,
          title: isRu ? `Идёт пауза на разгон: ещё ${pauseMins} мин` : `Onset Pause: ${pauseMins}m left`,
          description: isRu 
            ? 'Инсулин всасывается из подкожного депо. Расход 0%, сахароснижающее действие начнется после паузы' 
            : 'Insulin is entering circulation from subcutaneous depot. Decay 0%, active lowering starts after pause',
          colorClass: effectiveIsLight 
            ? 'bg-gradient-to-r from-indigo-100 to-sky-100 text-indigo-950 border-indigo-300 shadow-xs' 
            : 'bg-gradient-to-r from-indigo-950/60 to-sky-950/40 text-indigo-200 border-indigo-500/50 shadow-xs',
        };
      case 'tail':
        return {
          icon: <Hourglass className="w-3.5 h-3.5 text-sky-500 animate-pulse" />,
          title: isRu 
            ? `Остаточное действие (хвост): ещё ${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes} мин` 
            : `Residual Tail: ${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes}m left`,
          description: isRu 
            ? 'Основное сахароснижение (3 ч) окончено. Идёт фаза остаточного действия 60 мин без пика (0.0 ЕД, доза на еду не блокируется)' 
            : 'Main 3h lowering ended. Soft 60m residual tail active without peak (0.0 U active)',
          colorClass: effectiveIsLight 
            ? 'bg-gradient-to-r from-sky-100 to-teal-100 text-sky-950 border-sky-300 shadow-xs' 
            : 'bg-gradient-to-r from-sky-950/60 to-teal-950/40 text-sky-200 border-sky-500/50 shadow-xs',
        };
      case 'onset':
        return {
          icon: <Clock className="w-3.5 h-3.5 animate-pulse text-amber-500" />,
          title: isRu ? 'Фаза разворачивания (0–25 мин)' : 'Onset Phase (0–25m)',
          description: isRu ? 'Инсулин только всасывается, основное действие впереди' : 'Insulin is being absorbed into circulation',
          colorClass: effectiveIsLight ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        };
      case 'peak':
        return {
          icon: <Zap className="w-3.5 h-3.5 animate-bounce text-rose-500" />,
          title: isRu ? 'Пик активности (~30–90 мин)' : 'Peak Activity (~30–90m)',
          description: isRu ? 'Максимальная скорость снижения сахара в крови прямо сейчас' : 'Maximum glucose-lowering velocity right now',
          colorClass: effectiveIsLight ? 'bg-rose-100 text-rose-900 border-rose-300' : 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        };
      case 'decay':
      default:
        return {
          icon: <TrendingDown className="w-3.5 h-3.5 text-teal-500" />,
          title: isStrictMode
            ? (isRu ? 'Фаза спада (строго до 3 часов)' : 'Decay Phase (Strict 3h limit)')
            : (isRu ? 'Фаза спада (до 3 ч + хвост 60 мин)' : 'Decay Phase (3h + 60m tail)'),
          description: isStrictMode
            ? (isRu ? 'Плавное завершение работы. Учёт завершится строго через 3 часа после укола' : 'Gradual finish. Accounting ends strictly at 3h post-injection')
            : (isRu ? 'Плавное завершение активной фазы (до 3 ч), затем последует 60 мин остаточного действия' : 'Active phase ends at 3h, followed by 60m residual tail'),
          colorClass: effectiveIsLight ? 'bg-teal-100 text-teal-900 border-teal-300' : 'bg-teal-500/20 text-teal-300 border-teal-500/40',
        };
    }
  };

  const phaseInfo = getPhaseBadge();

  return (
    <div 
      id="active-insulin-widget-card"
      className={`${
        isPause
          ? effectiveIsLight
            ? 'bg-gradient-to-br from-indigo-50/95 via-sky-50/60 to-white border-indigo-300/90 shadow-md shadow-indigo-500/10 ring-1 ring-indigo-400/40'
            : 'bg-gradient-to-br from-[#0c1826] via-[#0f2035] to-[#09111b] border-indigo-500/60 shadow-lg shadow-indigo-950/40 ring-1 ring-indigo-500/40'
          : isInTail
            ? effectiveIsLight
              ? 'bg-gradient-to-br from-sky-50/90 via-teal-50/40 to-white border-sky-300/90 shadow-md shadow-sky-500/5 ring-1 ring-sky-300/40'
              : 'bg-gradient-to-br from-[#091520] via-[#0b1b2a] to-[#07111a] border-sky-500/40 shadow-lg shadow-sky-950/30 ring-1 ring-sky-500/30'
            : effectiveIsLight 
              ? 'bg-gradient-to-br from-amber-50/90 via-orange-50/40 to-white border-amber-300/90 shadow-md shadow-amber-500/5' 
              : 'bg-[#0b151e] border-amber-500/40 shadow-lg shadow-amber-950/20'
      } border rounded-2xl ${
        isGraphExpanded ? 'p-3.5 sm:p-4 space-y-3' : 'p-3 sm:p-3.5 space-y-2'
      } transition-all duration-300`}
    >
      {/* Top Header Row */}
      <div className="flex items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className={`p-2 sm:p-2.5 rounded-xl shrink-0 ${
            isPause
              ? effectiveIsLight
                ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300 border border-indigo-200 shadow-xs'
                : 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
              : isInTail
                ? effectiveIsLight
                  ? 'bg-sky-100 text-sky-800 ring-1 ring-sky-300 border border-sky-200 shadow-xs'
                  : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                : effectiveIsLight
                  ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300 border border-amber-200 shadow-xs'
                  : 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/30'
          }`}>
            {isPause ? (
              <Hourglass className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
            ) : isInTail ? (
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-sky-600 dark:text-sky-400" />
            ) : (
              <Syringe className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className={`text-xs sm:text-sm font-black ${
                isPause
                  ? effectiveIsLight ? 'text-indigo-950' : 'text-indigo-100'
                  : isInTail
                    ? effectiveIsLight ? 'text-sky-950' : 'text-sky-100'
                    : effectiveIsLight ? 'text-amber-950' : 'text-amber-100'
              }`}>
                {isRu ? 'Активный инсулин (IOB)' : 'Active Insulin on Board (IOB)'}
              </span>

              {/* Bolus Accounting Mode Badge (from XE Calculator button) */}
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md font-extrabold border flex items-center gap-1 shadow-xs ${
                effectiveIsLight
                  ? 'bg-teal-50 text-teal-800 border-teal-300'
                  : 'bg-teal-500/20 text-teal-300 border-teal-500/40'
              }`}>
                {isStrictMode ? <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" /> : <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />}
                <span className="truncate max-w-[130px] sm:max-w-none">
                  {isStrictMode 
                    ? (isRu ? `Строго ${activePhaseDisplay}` : `Strict ${activePhaseHours}h`) 
                    : (isRu ? `${activePhaseDisplay} + остаток (${residualActionDisplay})` : `${activePhaseHours}h + ${residualActionDisplay} tail`)}
                </span>
              </span>

              {/* Pause countdown badge if active */}
              {isPause && (
                <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md font-extrabold border flex items-center gap-1 animate-pulse shadow-xs ${
                  effectiveIsLight
                    ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                    : 'bg-indigo-500/25 text-indigo-200 border-indigo-500/50'
                }`}>
                  <Hourglass className="w-2.5 h-2.5 shrink-0" />
                  <span>{isRu ? `Пауза: ${pauseMins}м` : `Pause: ${pauseMins}m`}</span>
                </span>
              )}

              {/* Time remaining badge */}
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md font-bold border flex items-center gap-1 ${
                isPause
                  ? effectiveIsLight
                    ? 'bg-sky-100 text-sky-900 border-sky-300'
                    : 'bg-sky-500/20 text-sky-200 border-sky-500/30'
                  : isInTail
                    ? effectiveIsLight
                      ? 'bg-sky-100 text-sky-900 border-sky-300'
                      : 'bg-sky-500/20 text-sky-200 border-sky-500/30'
                    : effectiveIsLight
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}>
                <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                <span>
                  {isInTail
                    ? (isRu 
                        ? `~${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes} мин` 
                        : `~${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes}m`)
                    : isStrictMode
                      ? (isRu 
                          ? `~${formatHoursMinutesRu(iob.maxRemainingDurationMinutes)}` 
                          : `~${formatHoursMinutesRu(iob.maxRemainingDurationMinutes)}`)
                      : (isRu 
                          ? `~${formatHoursMinutesRu(iob.mainActiveRemainingMinutes || iob.maxRemainingDurationMinutes)}` 
                          : `~${formatHoursMinutesRu(iob.mainActiveRemainingMinutes || iob.maxRemainingDurationMinutes)}`)}
                </span>
                {finishTimeFormatted && (
                  <span className="opacity-90 font-black">
                    (до {finishTimeFormatted})
                  </span>
                )}
              </span>
            </div>

            {isGraphExpanded && (
              <p className={`text-xs mt-0.5 font-medium truncate ${
                isPause
                  ? effectiveIsLight ? 'text-indigo-900/80' : 'text-indigo-200/90'
                  : isInTail
                    ? effectiveIsLight ? 'text-sky-900/80' : 'text-sky-200/90'
                    : effectiveIsLight ? 'text-amber-900/80' : 'text-amber-200/80'
              }`}>
                {isPause
                  ? (isRu 
                      ? `Идёт отсчёт паузы (${pauseMins} мин). Инсулин накапливается в депо, расход: 0.0 ЕД (0%)` 
                      : `Pause active (${pauseMins}m). Insulin in depot, 0% consumed.`)
                  : isInTail
                    ? (isRu
                        ? `Отображение от кнопки «${activePhaseDisplay} + остаточное действие (${residualActionDisplay})»: основная фаза завершена, идёт мягкий остаточный хвост`
                        : `${activePhaseHours}h + ${residualActionDisplay} mode: active lowering complete, soft residual tail active without peak`)
                    : isStrictMode
                      ? (isRu
                          ? `Отображение от кнопки «Строго ${activePhaseDisplay}»: учёт активного болюса ведётся строго до ${activePhaseDisplay} с момента укола`
                          : `Strict ${activePhaseHours}-hour mode: active bolus is accounted strictly up to ${activePhaseHours} hours post-injection`)
                      : (isRu
                          ? `Отображение от кнопки «${activePhaseDisplay} + остаточное действие (${residualActionDisplay})»: ${activePhaseDisplay} активного действия + ${residualActionDisplay} остаточного действия`
                          : `${activePhaseHours}h + ${residualActionDisplay} mode: ${activePhaseHours} hours active glucose lowering + ${residualActionDisplay} residual tail`)}
              </p>
            )}
          </div>
        </div>

        {/* Right Dosage Stat & Minimize/Expand toggle */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="text-right">
            <div className={`text-xl sm:text-3xl font-black tracking-tight leading-none ${
              isPause
                ? effectiveIsLight ? 'text-indigo-950' : 'text-indigo-200'
                : isInTail
                  ? effectiveIsLight ? 'text-sky-950' : 'text-sky-200'
                  : effectiveIsLight ? 'text-amber-900' : 'text-amber-300'
            }`}>
              {iob.totalActiveUnits}{' '}
              <span className={`text-xs sm:text-sm font-bold ${
                isPause 
                  ? 'text-indigo-700 dark:text-indigo-300' 
                  : isInTail
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-amber-700 dark:text-amber-400'
              }`}>
                {isRu ? 'ЕД' : 'U'}
              </span>
            </div>
            <div className={`text-[10px] font-semibold mt-0.5 ${
              isPause
                ? effectiveIsLight ? 'text-indigo-800/80' : 'text-indigo-300/80'
                : isInTail
                  ? effectiveIsLight ? 'text-sky-800/80' : 'text-sky-300/80'
                  : effectiveIsLight ? 'text-slate-600' : 'text-slate-400'
            }`}>
              {isPause 
                ? (isRu ? `из ${totalInjected} ЕД` : `of ${totalInjected} U`)
                : isInTail
                  ? (isRu ? `хвост (${iob.tailMinutesRemaining || 0}м)` : `tail (${iob.tailMinutesRemaining || 0}m)`)
                  : (isRu ? `из ${totalInjected} ЕД` : `of ${totalInjected} U`)}
            </div>
          </div>

          {/* Toggle Expand / Collapse Button */}
          <button
            type="button"
            onClick={handleToggleExpand}
            className={`px-2 py-1.5 sm:px-2.5 sm:py-1 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1 shadow-xs active:scale-95 ${
              !isGraphExpanded
                ? effectiveIsLight
                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ring-1 ring-amber-300/60'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 ring-1 ring-amber-500/30'
                : effectiveIsLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title={isGraphExpanded ? (isRu ? 'Минимизировать окно' : 'Minimize widget') : (isRu ? 'Раскрыть график и подробности' : 'Expand graph & details')}
          >
            <LineChart className="w-3.5 h-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
            <span className="hidden sm:inline">
              {isGraphExpanded ? (isRu ? 'Свернуть' : 'Minimize') : (isRu ? 'График' : 'Graph')}
            </span>
            {isGraphExpanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
          </button>
        </div>
      </div>

      {/* Minimized View Bar: Shown when collapsed to optimize mobile screen space */}
      {!isGraphExpanded && (
        <div 
          onClick={handleToggleExpand}
          className={`pt-1 border-t flex items-center justify-between gap-2 text-[10.5px] cursor-pointer hover:opacity-90 transition-opacity ${
            effectiveIsLight ? 'border-slate-200/80 text-slate-600' : 'border-slate-800/80 text-slate-300'
          }`}
          title={isRu ? 'Нажмите для раскрытия графика активности' : 'Click to expand activity graph'}
        >
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="flex items-center gap-1 shrink-0 font-bold">
              {phaseInfo.icon}
              <span className={effectiveIsLight ? 'text-slate-800' : 'text-slate-200'}>
                {phaseInfo.title}
              </span>
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 truncate">
              {isPause
                ? (isRu ? '100% в депо' : '100% in depot')
                : (isRu ? `Расход: ${absorbedPercent}%` : `Consumed: ${absorbedPercent}%`)}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 font-bold text-amber-600 dark:text-amber-400">
            <span>{isRu ? 'Открыть график' : 'View graph'}</span>
            <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
          </div>
        </div>
      )}

      {/* Expanded Sections (Graph, Phase Banner, Safety Alerts & Details) */}
      {isGraphExpanded && (
        <div className="space-y-3 pt-0.5 animate-in fade-in duration-200">

      {/* Clinical Phase & Safety Banner */}
      <div className={`px-3 py-2 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${phaseInfo.colorClass}`}>
        <div className="flex items-center gap-2">
          {phaseInfo.icon}
          <div>
            <span className="font-bold block text-[11px] sm:text-xs">{phaseInfo.title}</span>
            <span className="text-[10px] opacity-90">{phaseInfo.description}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGuide(!showGuide)}
          className={`self-start sm:self-center px-2 py-0.5 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 cursor-pointer shrink-0 ${
            effectiveIsLight 
              ? 'bg-white/80 hover:bg-white text-slate-800 border-indigo-200 dark:border-amber-300' 
              : 'bg-black/30 hover:bg-black/50 text-indigo-200 dark:text-amber-200 border-indigo-500/40'
          }`}
          title="Справка по расчету"
        >
          <HelpCircle className="w-3 h-3" />
          <span>{isRu ? 'Как это работает?' : 'How it works'}</span>
        </button>
      </div>

      {/* Visual Dynamic Absorption Progress Bar */}
      <div className="space-y-1.5 pt-0.5">
        <div className="flex items-center justify-between text-[10px] font-semibold">
          <span className={effectiveIsLight ? 'text-slate-600' : 'text-slate-400'}>
            {isPause 
              ? (isRu ? 'Расход инсулина: 0% (0.0 ЕД)' : 'Insulin consumed: 0% (0.0 U)')
              : isInTail
                ? (isRu ? 'Активная фаза (3 ч): 100% завершена' : 'Active 3h phase: 100% complete')
                : (isRu ? `Уже отработало: ${absorbedPercent}%` : `Absorbed: ${absorbedPercent}%`)}
          </span>
          <span className={`font-bold ${
            isPause
              ? effectiveIsLight ? 'text-indigo-900' : 'text-indigo-300'
              : isInTail
                ? effectiveIsLight ? 'text-sky-900' : 'text-sky-300'
                : effectiveIsLight ? 'text-amber-900' : 'text-amber-300'
          }`}>
            {isPause 
              ? (isRu ? `Осталось в организме: 100% (${iob.totalActiveUnits} ЕД) • Идёт пауза` : `On board: 100% (${iob.totalActiveUnits} U) • Pause`)
              : isInTail
                ? (isRu ? `Остаточное действие: ещё ${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes} мин` : `Residual tail: ${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes}m left`)
                : isStrictMode
                  ? (isRu ? `Осталось в крови: ${remainingPercent}% (${iob.totalActiveUnits} ЕД) • строго 3 ч` : `Active: ${remainingPercent}% (${iob.totalActiveUnits} U) • strict 3h`)
                  : (isRu ? `Осталось в крови: ${remainingPercent}% (${iob.totalActiveUnits} ЕД) • 3 ч + 60 мин` : `Active: ${remainingPercent}% (${iob.totalActiveUnits} U) • 3h + 60m`)}
          </span>
        </div>

        <div className={`w-full rounded-full h-2 overflow-hidden ${
          isPause
            ? effectiveIsLight ? 'bg-indigo-100 border border-indigo-200' : 'bg-indigo-950/80 border border-indigo-800/60'
            : isInTail
              ? effectiveIsLight ? 'bg-sky-100 border border-sky-200' : 'bg-sky-950/80 border border-sky-800/60'
              : effectiveIsLight ? 'bg-amber-200/60 border border-amber-300/60' : 'bg-slate-800/90 border border-slate-700/60'
        }`}>
          <div
            className={`h-full rounded-full transition-all duration-500 shadow-xs ${
              isPause
                ? 'bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500 animate-pulse'
                : isInTail
                  ? 'bg-gradient-to-r from-sky-400 via-teal-400 to-emerald-400'
                  : 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400'
            }`}
            style={{ width: `${Math.min(100, Math.max(5, remainingPercent))}%` }}
          />
        </div>
      </div>

      {/* Dynamic Mini-Chart: Active Insulin Decay Curve */}
      <ActiveInsulinMiniChart
        iob={iob}
        isLight={effectiveIsLight}
        isRu={isRu}
        accountingMode={effectiveAccountingMode}
        bolusBrand={effectiveBolusBrand}
        compact={compact}
      />

      {/* Safety Alert to prevent Insulin Stacking (Overdose Protection Block) */}
      <div className={`rounded-xl p-2.5 flex items-start gap-2 text-[11px] border ${
        isPause
          ? effectiveIsLight
            ? 'bg-indigo-100/80 border-indigo-300/80 text-indigo-950 font-medium'
            : 'bg-indigo-950/40 border border-indigo-800/60 text-indigo-200/90'
          : isInTail
            ? effectiveIsLight
              ? 'bg-sky-100/80 border-sky-300/80 text-sky-950 font-medium'
              : 'bg-sky-950/40 border border-sky-800/60 text-sky-200/90'
            : effectiveIsLight
              ? 'bg-amber-100/70 border-amber-300/80 text-amber-950 font-medium'
              : 'bg-amber-950/30 border border-amber-800/40 text-amber-200/90'
      }`}>
        {isPause ? (
          <Hourglass className={`w-4 h-4 shrink-0 mt-0.5 animate-pulse ${effectiveIsLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
        ) : isInTail ? (
          <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${effectiveIsLight ? 'text-sky-700' : 'text-sky-400'}`} />
        ) : (
          <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${effectiveIsLight ? 'text-amber-700' : 'text-amber-400'}`} />
        )}
        <div className="leading-snug">
          <strong>
            {isPause
              ? (isRu ? 'Идёт отсчёт паузы (разгон препарата): ' : 'Onset Pause Active: ')
              : isInTail
                ? (isRu ? `Защита от передозировки (${activePhaseDisplay} + остаточное действие ${residualActionDisplay}): ` : `Overdose Protection (${activePhaseHours}h + ${residualActionDisplay} tail): `)
                : isStrictMode
                  ? (isRu ? `Защита от передозировки (Строго ${activePhaseDisplay}): ` : `Overdose Protection (Strict ${activePhaseHours}h): `)
                  : (isRu ? `Защита от передозировки (${activePhaseDisplay} + остаточное действие ${residualActionDisplay}): ` : `Overdose Protection (${activePhaseHours}h + ${residualActionDisplay} tail): `)}
          </strong>
          <span>
            {isPause
              ? (isRu 
                  ? `Дождитесь завершения паузы (ещё ${pauseMins} мин). Расход инсулина начнётся только после всасывания в кровь. Не делайте повторных подколок и не спешите с едой!`
                  : `Please wait for pause completion (${pauseMins}m left). Insulin lowering velocity begins after pause. Do not stack doses!`)
              : isInTail
                ? (isRu
                    ? `Основное сахароснижающее действие (${activePhaseDisplay}) завершено. Сейчас идёт остаточное действие (ещё ${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes} мин) без выраженного пика. Новые дозы на еду рассчитываются без вычета (0.0 ЕД), поэтому расчетная доза не занижается, а риск гипогликемии предотвращен.`
                    : `Main ${activePhaseDisplay} lowering complete. Residual tail active (${iob.tailMinutesRemaining || iob.maxRemainingDurationMinutes}m left) without active IOB deductions.`)
                : isStrictMode
                  ? (isRu
                      ? `Информация отображается строго по правилу «Строго ${activePhaseDisplay}». До завершения ${activePhaseDisplay} (осталось ${formatHoursMinutesRu(iob.maxRemainingDurationMinutes)}) препарат продолжает снижать сахар. Корректирующие подколки не рекомендуются во избежание гипогликемии.`
                      : `Active bolus is strictly accounted up to ${activePhaseHours} hours post-injection. Avoid stacking before ${activePhaseHours} hours elapse.`)
                  : (isRu
                      ? `Информация отображается с учетом ${activePhaseDisplay} активной фазы (осталось ${formatHoursMinutesRu(iob.mainActiveRemainingMinutes || iob.maxRemainingDurationMinutes)}) и последующих ${residualActionDisplay} мягкого остаточного действия. Расчетная доза скорректирована для защиты от гипогликемии.`
                      : `${activePhaseHours} hours active phase + ${residualActionDisplay} residual tail mode active. Doses adjusted to prevent hypoglycemia.`)}
          </span>
        </div>
      </div>

      {/* Expand/Collapse Breakdown Button */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          className={`text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            isPause
              ? effectiveIsLight ? 'text-indigo-800 hover:text-indigo-950' : 'text-indigo-300 hover:text-indigo-100'
              : isInTail
                ? effectiveIsLight ? 'text-sky-800 hover:text-sky-950' : 'text-sky-300 hover:text-sky-100'
                : effectiveIsLight ? 'text-amber-800 hover:text-amber-950' : 'text-amber-300 hover:text-amber-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>
            {showDetails 
              ? (isRu ? 'Скрыть список уколов' : 'Hide dose breakdown') 
              : (isRu ? `Показать уколы (${iob.activeDoses.length})` : `Show doses (${iob.activeDoses.length})`)}
          </span>
          {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {finishTimeFormatted && (
          <span className={`text-[10px] font-semibold ${effectiveIsLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {isRu ? `Полное завершение: ${finishTimeFormatted}` : `Completion: ${finishTimeFormatted}`}
          </span>
        )}
      </div>

      {/* Explainer Panel for Help */}
      {showGuide && (
        <div className={`p-3 rounded-xl border text-xs space-y-2 animate-fadeIn ${
          effectiveIsLight ? 'bg-sky-50/80 border-sky-200 text-sky-950' : 'bg-sky-950/40 border-sky-800/40 text-sky-200'
        }`}>
          <div className="flex items-center gap-1.5 font-bold text-xs text-sky-800 dark:text-sky-300">
            <Info className="w-4 h-4 shrink-0" />
            <span>{isRu ? 'Как DiabaAI рассчитывает активный инсулин и режимы учёта?' : 'How DiabaAI handles IOB and accounting modes'}</span>
          </div>
          <p className="text-[11px] leading-relaxed">
            {isRu
              ? '1. Пауза на разгон (лаг-фаза): после инъекции требуется время (10–15 минут для аналогов, 30 минут для регулярного инсулина), пока препарат растворится и начнет поступать в капиллярное русло. Во время паузы расход равен 0% — вся введенная доза на 100% остаётся в организме.'
              : '1. Onset pause (lag phase): 10-15m for analogs, 30m for regular insulin. During this pause, consumption is strictly 0% and 100% of injected units remain in body.'}
          </p>
          <p className="text-[11px] leading-relaxed">
            {isRu
              ? `2. Текущий режим (${bolusNameRu}): «${isStrictMode ? `Строго ${activePhaseDisplay}` : `${activePhaseDisplay} + остаточное действие (${residualActionDisplay})`}». Этот режим синхронизирован с кнопкой во вкладке «Расчеты хлебных единиц» в блоке «Защита от передозировки - Активный болюс»:`
              : `2. Current mode (${bolusNameRu}): «${isStrictMode ? `Strict ${activePhaseHours}h` : `${activePhaseHours}h + ${residualActionDisplay} tail`}», controlled by the XE calculator button.`}
          </p>
          <ul className="text-[11px] list-disc list-inside space-y-1 pl-1">
            <li>
              <strong>{isRu ? `Строго ${activePhaseDisplay}` : `Strict ${activePhaseHours} Hours`}:</strong>{' '}
              {isRu ? `учёт активного болюса завершается строго через ${activePhaseDisplay} (${Math.round(activePhaseHours * 60)} минут) после инъекции.` : `active bolus accounting ends strictly at ${activePhaseHours * 60} minutes post-injection.`}
            </li>
            <li>
              <strong>{isRu ? `${activePhaseDisplay} + остаточное действие (${residualActionDisplay})` : `${activePhaseHours}h + ${residualActionDisplay} tail`}:</strong>{' '}
              {isRu ? `активная фаза снижения сахара длится до ${activePhaseDisplay}, после чего включаются ${residualActionDisplay} остаточного действия без пика (0.0 ЕД на вычет, новая доза на еду не блокируется).` : `${activePhaseHours}h active lowering phase followed by ${residualActionDisplay} soft residual tail without peak.`}
            </li>
          </ul>
        </div>
      )}

      {/* Breakdown Details List */}
      {showDetails && (
        <div className={`pt-2 border-t space-y-2 text-xs animate-in fade-in duration-150 ${
          isPause
            ? effectiveIsLight ? 'border-indigo-200/80' : 'border-indigo-500/25'
            : isInTail
              ? effectiveIsLight ? 'border-sky-200/80' : 'border-sky-500/25'
              : effectiveIsLight ? 'border-amber-200/80' : 'border-amber-500/20'
        }`}>
          <div className="space-y-2">
            {iob.activeDoses.map((dose, idx) => {
              const doseTime = formatIsoToTime(dose.timestamp);
              const completionTime = dose.totalDurationMinutes && dose.timestamp
                ? formatIsoToTime(new Date(new Date(dose.timestamp).getTime() + dose.totalDurationMinutes * 60 * 1000).toISOString())
                : '';
              const mainCompletionTime = dose.mainActiveDurationMinutes && dose.timestamp
                ? formatIsoToTime(new Date(new Date(dose.timestamp).getTime() + dose.mainActiveDurationMinutes * 60 * 1000).toISOString())
                : '';

              return (
                <div
                  key={dose.doseId || idx}
                  className={`rounded-xl border overflow-hidden text-[11px] ${
                    dose.isLagPhase
                      ? effectiveIsLight
                        ? 'bg-indigo-50/40 border-indigo-200 shadow-xs'
                        : 'bg-indigo-950/40 border-indigo-800/80'
                      : dose.isTailPhase
                        ? effectiveIsLight
                          ? 'bg-sky-50/40 border-sky-200 shadow-xs'
                          : 'bg-sky-950/40 border-sky-800/80'
                        : effectiveIsLight 
                          ? 'bg-white border-amber-200 shadow-xs' 
                          : 'bg-slate-900/90 border-slate-800'
                  }`}
                >
                  <div className={`p-2.5 border-b flex items-center justify-between gap-2 ${
                    dose.isLagPhase
                      ? effectiveIsLight
                        ? 'border-indigo-200 bg-indigo-100/60 text-indigo-950'
                        : 'border-indigo-800/80 bg-indigo-950/80 text-indigo-200'
                      : dose.isTailPhase
                        ? effectiveIsLight
                          ? 'border-sky-200 bg-sky-100/60 text-sky-950'
                          : 'border-sky-800/80 bg-sky-950/80 text-sky-200'
                        : effectiveIsLight
                          ? 'border-amber-100 bg-amber-50/50'
                          : 'border-slate-800/80 bg-slate-950/60'
                  }`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-black text-xs ${effectiveIsLight ? 'text-slate-900' : 'text-white'}`}>
                        {dose.tradeName}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider ${
                        dose.category === 'ultra_rapid'
                          ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                          : dose.category === 'short_acting'
                          ? 'bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30'
                          : 'bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30'
                      }`}>
                        {dose.category === 'ultra_rapid' ? 'Ультра' : dose.category === 'short_acting' ? 'Регуляр' : 'Аналог'}
                      </span>
                      {dose.isLagPhase && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 flex items-center gap-1 animate-pulse">
                          <Hourglass className="w-2.5 h-2.5" />
                          <span>Пауза: {dose.lagMinutesRemaining}м</span>
                        </span>
                      )}
                      {dose.isTailPhase && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/40 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          <span>Остаточный хвост</span>
                        </span>
                      )}
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-semibold border ${
                        effectiveIsLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}>
                        {isStrictMode ? `Строго ${activePhaseDisplay}` : `${activePhaseDisplay} + ${residualActionDisplay}`}
                      </span>
                    </div>

                    <div className={`font-bold text-xs ${
                      dose.isLagPhase
                        ? effectiveIsLight ? 'text-indigo-950' : 'text-indigo-200'
                        : dose.isTailPhase
                          ? effectiveIsLight ? 'text-sky-950' : 'text-sky-200'
                          : effectiveIsLight ? 'text-amber-900' : 'text-amber-300'
                    }`}>
                      {dose.activeUnits} ЕД <span className="text-[10px] font-medium text-slate-500">{dose.isTailPhase ? 'хвост' : 'активно'}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 text-[10px]">
                    <div>
                      <span className="block text-slate-400 font-bold uppercase text-[9px]">Введено</span>
                      <span className={`font-bold text-xs ${effectiveIsLight ? 'text-slate-800' : 'text-slate-200'}`}>
                        {dose.initialUnits} ЕД
                      </span>
                      {doseTime && <span className="block text-slate-500 text-[10px]">в {doseTime}</span>}
                    </div>

                    <div>
                      <span className="block text-slate-400 font-bold uppercase text-[9px]">Прошло времени</span>
                      <span className={`font-bold ${effectiveIsLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        {formatHoursMinutesRu(dose.elapsedMinutes)}
                      </span>
                      <span className="block text-slate-500 text-[10px]">назад</span>
                    </div>

                    <div>
                      <span className="block text-slate-400 font-bold uppercase text-[9px]">
                        {dose.isLagPhase ? 'Статус действия' : dose.isTailPhase ? 'Остаток хвоста' : 'Остаток действия'}
                      </span>
                      <span className={`font-bold ${
                        dose.isLagPhase
                          ? effectiveIsLight ? 'text-indigo-800' : 'text-indigo-300'
                          : dose.isTailPhase
                            ? effectiveIsLight ? 'text-sky-800' : 'text-sky-300'
                            : effectiveIsLight ? 'text-amber-800' : 'text-amber-300'
                      }`}>
                        {dose.isLagPhase 
                          ? `Пауза (ещё ${dose.lagMinutesRemaining}м)` 
                          : dose.isTailPhase
                            ? `Хвост (ещё ${dose.tailMinutesRemaining || 0}м)`
                            : isStrictMode
                              ? `${dose.percentRemaining}% дозы (строго ${activePhaseDisplay})`
                              : `${dose.percentRemaining}% дозы (акт. фаза)`}
                      </span>
                      <span className="block text-slate-500 text-[10px]">
                        {dose.isLagPhase ? 'расход: 0%' : dose.isTailPhase ? 'без пика (вычет 0.0 ЕД)' : 'ещё в работе'}
                      </span>
                    </div>

                    <div>
                      <span className="block text-slate-400 font-bold uppercase text-[9px]">
                        {isStrictMode ? `Завершение (строго ${activePhaseDisplay})` : 'Завершение действия'}
                      </span>
                      <span className={`font-bold ${effectiveIsLight ? 'text-slate-800' : 'text-slate-200'}`}>
                        {completionTime ? `до ${completionTime}` : '—'}
                      </span>
                      <span className="block text-slate-500 text-[10px]">
                        {isStrictMode 
                          ? `строго ${activePhaseDisplay}` 
                          : mainCompletionTime && mainCompletionTime !== completionTime
                            ? `акт. до ${mainCompletionTime} + ${residualActionDisplay}`
                            : 'полный распад'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className={`rounded-xl p-2 flex items-center justify-between text-[10px] ${
            effectiveIsLight ? 'text-slate-500' : 'text-slate-400'
          }`}>
            <span>
              {isRu 
                ? `Режим (${bolusNameRu}): ${isStrictMode ? `Строго ${activePhaseDisplay}` : `${activePhaseDisplay} + остаточное действие (${residualActionDisplay})`}` 
                : `Mode (${bolusNameRu}): ${isStrictMode ? `Strict ${activePhaseHours}h` : `${activePhaseHours}h + ${residualActionDisplay} tail`}`}
            </span>
            <span>{isRu ? 'Синхронизировано с калькулятором ХЕ' : 'Synced with XE calculator'}</span>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
};
