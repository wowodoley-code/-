import React, { useState, useEffect } from 'react';
import { GlucoseReading, InsulinLog, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { calculateActiveBasalInsulin, calculateActiveBolusInsulin } from '../utils/deterministicMath';
import { 
  ArrowUp, 
  ArrowDown, 
  ArrowRight, 
  ArrowUpRight, 
  ArrowDownRight, 
  Apple, 
  Clock, 
  Syringe, 
  PlusCircle, 
  AlertTriangle, 
  Camera, 
  Hourglass,
  Bell,
  Sliders,
  Bluetooth
} from 'lucide-react';
import { 
  GlucoseTimerState, 
  loadGlucoseTimerState, 
  saveGlucoseTimerState, 
  requestNotificationPermission 
} from '../utils/glucoseTimer';
import { GlucoseTimerSettingsModal } from './GlucoseTimerSettingsModal';

interface GlucoseCardProps {
  latestReading?: GlucoseReading;
  previousReading?: GlucoseReading;
  profile: UserProfile;
  insulinLogs?: InsulinLog[];
  onOpenAddModal: () => void;
  onOpenOCR: () => void;
  onOpenFoodScanner?: () => void;
  onOpenSportCalculator?: () => void;
  onOpenBluetooth?: () => void;
  bolusAccountingMode?: 'strict_3h' | 'tail_60m';
}

export const GlucoseCard: React.FC<GlucoseCardProps> = ({
  latestReading,
  previousReading,
  profile,
  insulinLogs = [],
  onOpenAddModal,
  onOpenOCR,
  onOpenFoodScanner,
  onOpenSportCalculator,
  onOpenBluetooth,
  bolusAccountingMode,
}) => {
  const { t, language, formatRelativeDayTime, formatDateTime, formatDate, formatTime } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [timerState, setTimerState] = useState<GlucoseTimerState>(loadGlucoseTimerState);
  const [isTimerSettingsOpen, setIsTimerSettingsOpen] = useState<boolean>(false);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(0);

  useEffect(() => {
    const update = () => {
      const state = loadGlucoseTimerState();
      setTimerState(state);
      if (state.isActive && state.targetTime) {
        const remaining = Math.max(0, Math.floor((state.targetTime - Date.now()) / 1000));
        setTimerRemainingSec(remaining);
      } else {
        setTimerRemainingSec(0);
      }
    };

    update();
    const interval = setInterval(update, 1000);
    const handleUpdateEvent = (e: Event) => {
      const customEvent = e as CustomEvent<GlucoseTimerState>;
      if (customEvent.detail) {
        setTimerState(customEvent.detail);
      }
    };
    window.addEventListener('diaba_glucose_timer_updated', handleUpdateEvent);
    return () => {
      clearInterval(interval);
      window.removeEventListener('diaba_glucose_timer_updated', handleUpdateEvent);
    };
  }, []);

  const handleToggleTimer = async () => {
    if (timerState.isActive) {
      setIsTimerSettingsOpen(true);
    } else {
      await requestNotificationPermission();
      const now = Date.now();
      const newState: GlucoseTimerState = {
        isActive: true,
        startTime: now,
        targetTime: now + 120 * 60 * 1000,
        durationMinutes: 120,
        label: 'Замер глюкозы через 2 часа',
        isTriggered: false,
        soundEnabled: timerState.soundEnabled !== false,
      };
      saveGlucoseTimerState(newState);
      setTimerState(newState);
    }
  };

  const formatTimerShort = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${h}ч ${m}м`;
    }
    return `${m}м ${s}с`;
  };

  if (!latestReading) {
    return (
      <div
        id="contour-primary-glucose-card"
        className="bg-[#111e28] border border-slate-800 rounded-3xl p-6 text-center text-slate-400"
      >
        <p className="mb-3 text-sm">{t('gc_no_readings')}</p>
        <button
          onClick={onOpenAddModal}
          className="px-4 py-2 bg-teal-500 text-slate-950 rounded-full font-semibold text-xs"
        >
          {t('gc_enter_first')}
        </button>
      </div>
    );
  }

  const NOW_MS = Date.now();

  // Find latest bolus (short-acting) and basal (long-acting) insulin injections
  const sortedInsulin = [...insulinLogs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const latestBolus = sortedInsulin.find((log) => log.type === 'bolus');
  const latestBasal = sortedInsulin.find((log) => log.type === 'basal');

  // Bolus calculation with 15-minute onset pause and 3h main active phase (synced with bolusAccountingMode)
  const activeBolusInfo = calculateActiveBolusInsulin(insulinLogs, NOW_MS, 3.0, 15, bolusAccountingMode);
  const latestActiveBolus = activeBolusInfo.activeBoluses[0];

  // Basal calculation with 60-minute onset pause and 23h duration
  const activeBasalInfo = calculateActiveBasalInsulin(insulinLogs, NOW_MS, 23, 60);
  const hasBasalActive = activeBasalInfo.hasActiveBasal;
  const latestBasalActive = activeBasalInfo.latestBasal;

  const formatInsulinTime = (log?: InsulinLog | { timestamp: string } | null) => {
    if (!log) return null;
    return formatRelativeDayTime(log.timestamp);
  };

  const latestBolusTimeFormatted = formatInsulinTime(latestBolus);
  const latestBasalTimeFormatted = formatInsulinTime(latestBasalActive || latestBasal);

  const value = latestReading.value;
  const isHypo = value < profile.hypoThreshold;
  const isHyper = value > profile.hyperThreshold;
  const isTarget = value >= profile.targetRange.min && value <= profile.targetRange.max;

  // Calculate trend arrow
  let trendIcon = <ArrowRight className="w-6 h-6 text-teal-400" />;
  let trendText = t('trend_stable');
  if (previousReading) {
    const diff = value - previousReading.value;
    if (diff >= 1.5) {
      trendIcon = <ArrowUp className="w-7 h-7 text-amber-400 animate-bounce" />;
      trendText = t('trend_rising_fast');
    } else if (diff > 0.4) {
      trendIcon = <ArrowUpRight className="w-6 h-6 text-amber-300" />;
      trendText = t('trend_rising_moderate');
    } else if (diff <= -1.5) {
      trendIcon = <ArrowDown className="w-7 h-7 text-rose-400 animate-pulse" />;
      trendText = t('trend_falling_fast');
    } else if (diff < -0.4) {
      trendIcon = <ArrowDownRight className="w-6 h-6 text-rose-300" />;
      trendText = t('trend_falling_moderate');
    }
  }

  // Meal context translation
  const mealContextLabels: Record<string, string> = {
    fasting: t('context_fasting'),
    before_meal: t('context_before_meal'),
    after_meal: t('context_after_meal'),
    after_1h: t('context_after_1h'),
    after_2h: t('context_after_2h'),
    bedtime: t('context_bedtime'),
    night: t('context_night'),
    random: t('context_random')
  };

  // Border & Glow styling matching Contour aesthetics
  let pillBorderClass = "border-2 border-teal-500 shadow-[0_0_25px_rgba(20,184,166,0.25)]";
  let statusBadgeClass = "bg-teal-500/20 text-teal-300 border border-teal-500/40";
  let statusText = t('status_target');

  if (isHypo) {
    pillBorderClass = "border-2 border-rose-500 shadow-[0_0_25px_rgba(244,63,94,0.35)] animate-pulse";
    statusBadgeClass = "bg-rose-500/20 text-rose-300 border border-rose-500/40";
    statusText = t('status_hypo');
  } else if (isHyper) {
    pillBorderClass = "border-2 border-amber-500 shadow-[0_0_25px_rgba(245,158,11,0.3)]";
    statusBadgeClass = "bg-amber-500/20 text-amber-300 border border-amber-500/40";
    statusText = t('status_hyper');
  }

  const readingDate = new Date(latestReading.timestamp);
  const timeFormatted = formatTime(readingDate);
  const dateFormatted = formatDate(readingDate, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div
      id="contour-primary-glucose-card"
      className="card-3d bg-white dark:bg-[#111e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md dark:shadow-2xl relative overflow-hidden transition-colors"
    >
      {/* Background ambient glow without GPU buffer corruption */}
      <div className={`absolute -right-16 -top-16 w-56 h-56 rounded-full pointer-events-none opacity-20 ${
        isHypo
          ? 'bg-[radial-gradient(circle,rgba(244,63,94,0.7)_0%,transparent_70%)]'
          : isHyper
          ? 'bg-[radial-gradient(circle,rgba(245,158,11,0.7)_0%,transparent_70%)]'
          : 'bg-[radial-gradient(circle,rgba(20,184,166,0.7)_0%,transparent_70%)]'
      }`} />

      {/* Top Bar Info */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-medium">{t('gc_last_reading')}</span>
          <div className="flex items-center gap-2 mt-0.5">
            <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 capitalize">{dateFormatted}, {timeFormatted}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <span className={`text-xs px-3 py-1 rounded-full font-semibold flex items-center gap-1.5 ${statusBadgeClass}`}>
            {isHypo && <AlertTriangle className="w-3.5 h-3.5" />}
            {statusText}
          </span>

          {/* 2-Hour Postprandial Glucose Check Timer Toggle Button */}
          <button
            id="btn-glucose-2h-timer-toggle"
            type="button"
            onClick={handleToggleTimer}
            title={
              timerState.isActive
                ? (language === 'ru' ? "Таймер замера 2ч активен (нажмите для настройки/отключения)" : "2h check timer active (click to configure/disable)")
                : (language === 'ru' ? "Включить таймер замера глюкозы через 2 часа" : "Enable 2-hour postprandial glucose timer")
            }
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer select-none ${
              timerState.isActive
                ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/60 shadow-md shadow-amber-500/20'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Bell className={`w-3.5 h-3.5 ${timerState.isActive ? 'text-amber-600 dark:text-amber-400 animate-bounce' : 'text-slate-500 dark:text-slate-400'}`} />
            <span>
              {timerState.isActive
                ? (language === 'ru' ? `⏱️ 2ч: ${formatTimerShort(timerRemainingSec)}` : `⏱️ 2h: ${formatTimerShort(timerRemainingSec)}`)
                : (language === 'ru' ? '⏱️ Таймер 2ч' : '⏱️ 2h Timer')}
            </span>
          </button>

          {onOpenFoodScanner && (
            <button
              onClick={onOpenFoodScanner}
              title={t('gc_ai_food_scanner')}
              className="px-2.5 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40 transition flex items-center gap-1 text-xs font-bold"
            >
              <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">{t('gc_ai_food_scanner')}</span>
            </button>
          )}

          {onOpenBluetooth && (
            <button
              id="btn-glucose-bluetooth"
              type="button"
              onClick={onOpenBluetooth}
              title={language === 'ru' ? "Синхронизация по Bluetooth (Сателлит Online, Contour, Accu-Chek)" : "Bluetooth sync (Satellite Online, Contour, Accu-Chek)"}
              className="px-2.5 py-1.5 rounded-full bg-sky-50 dark:bg-sky-500/20 hover:bg-sky-100 dark:hover:bg-sky-500/30 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 transition flex items-center gap-1.5 text-xs font-bold active:scale-95 cursor-pointer shadow-xs"
            >
              <Bluetooth className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
              <span className="hidden sm:inline">Bluetooth</span>
            </button>
          )}

          <button
            onClick={onOpenOCR}
            title={t('gc_scan_ocr')}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-teal-600 dark:text-teal-400 border border-slate-200 dark:border-slate-700 transition active:scale-95"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active 2-Hour Postprandial Timer Countdown Strip */}
      {timerState.isActive && timerRemainingSec > 0 && (
        <div className="mb-3 flex justify-center">
          <div className="w-full max-w-md bg-amber-50 dark:bg-gradient-to-r dark:from-amber-950/40 dark:via-[#091117] dark:to-teal-950/40 border border-amber-200 dark:border-amber-500/50 rounded-2xl p-3 flex items-center justify-between gap-3 text-xs shadow-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/40 shrink-0 animate-pulse">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1.5 truncate">
                  <span>{language === 'ru' ? 'Замер через 2 часа:' : '2-hour check:'}</span>
                  <span className="text-amber-700 dark:text-amber-400 font-extrabold font-mono">
                    {formatTimerShort(timerRemainingSec)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {language === 'ru' ? 'Оповещение в ' : 'Alert at '}
                  {timerState.targetTime ? new Date(timerState.targetTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsTimerSettingsOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold transition shrink-0"
            >
              {language === 'ru' ? 'Настроить' : 'Configure'}
            </button>
          </div>
        </div>
      )}

      {/* Primary Contour Giant Pill Indicator */}
      <div className="my-3 flex justify-center">
        <div
          id="contour-glucose-value-pill"
          className={`tile-3d w-full max-w-md bg-slate-50 dark:bg-[#091117] rounded-full py-5 px-8 flex items-center justify-between transition-all duration-300 ${pillBorderClass}`}
        >
          {/* Trend arrow section */}
          <div className="flex items-center gap-2">
            <div className="p-2.5 rounded-full bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
              {trendIcon}
            </div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 hidden sm:inline">{trendText}</span>
          </div>

          {/* Big Glucose Value */}
          <div className="text-center">
            <div className="flex items-baseline justify-center gap-2">
              <span className={`text-5xl font-extrabold tracking-tight ${
                isHypo ? 'text-rose-600 dark:text-rose-400' : isHyper ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'
              }`}>
                {value.toFixed(1).replace('.', ',')}
              </span>
              <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 underline decoration-teal-500/50 underline-offset-4">
                {t('mmol_l').split('/')[0]}<br />{t('mmol_l').split('/')[1] || 'l'}
              </span>
            </div>
          </div>

          {/* Meal Context Badge */}
          <div className="flex flex-col items-end">
            <span className="text-xs text-slate-700 dark:text-slate-400 flex items-center gap-1 font-medium bg-white dark:bg-slate-900/80 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-800">
              <Apple className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              {mealContextLabels[latestReading.mealContext] || t('context_random')}
            </span>
          </div>
        </div>
      </div>

      {/* Second Elongated Box: Insulin Preparations (Long & Short Acting Data) */}
      <div className="mb-4 flex justify-center">
        <div 
          onClick={onOpenAddModal}
          title={t('modal_add_title')}
          className="tile-3d w-full max-w-lg bg-slate-50 dark:bg-[#091117] rounded-2xl sm:rounded-3xl p-3 sm:py-3.5 sm:px-5 border border-slate-200 dark:border-slate-700/80 shadow-sm dark:shadow-[0_0_20px_rgba(99,102,241,0.15)] flex items-center justify-between gap-3 sm:gap-4 transition-all duration-300 hover:border-indigo-500/60 cursor-pointer group"
        >
          {/* Short-Acting / Bolus Insulin (Короткий) */}
          <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center shrink-0 border transition-colors shadow-xs ${
              isLight
                ? 'bg-indigo-100/90 border-indigo-200 text-indigo-700 group-hover:bg-indigo-200/90'
                : 'bg-indigo-950/90 border-indigo-500/40 text-indigo-400 group-hover:bg-indigo-900/60'
            }`}>
              <Syringe className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              {/* Row 1: Category Badge + Brand + Status Chip */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[11px] sm:text-xs font-bold tracking-wide px-2 py-0.5 rounded-lg border shrink-0 transition-colors shadow-xs ${
                  isLight
                    ? 'bg-indigo-100 text-indigo-950 border-indigo-300'
                    : 'bg-indigo-900/60 text-indigo-200 border-indigo-500/50'
                }`}>
                  {t('stream_bolus_badge')}
                </span>
                <span className={`text-xs sm:text-sm font-bold truncate ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}>
                  {latestBolus?.brand || profile.bolusInsulinName || (language === 'ru' ? 'Инсулин' : 'Insulin')}
                </span>
                {latestActiveBolus?.isLagPhase ? (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border animate-pulse flex items-center gap-0.5 shrink-0 ${
                    isLight
                      ? 'bg-amber-100 text-amber-950 border-amber-300'
                      : 'bg-amber-950/80 text-amber-200 border-amber-500/50'
                  }`}>
                    <Hourglass className="w-2.5 h-2.5" />
                    {language === 'ru' ? `Пауза ${latestActiveBolus.lagMinutesRemaining}м` : `Lag ${latestActiveBolus.lagMinutesRemaining}m`}
                  </span>
                ) : activeBolusInfo.hasActiveBolus ? (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${
                    isLight
                      ? 'bg-indigo-50 text-indigo-950 border-indigo-200'
                      : 'bg-indigo-950/60 text-indigo-200 border-indigo-500/40'
                  }`}>
                    IOB: {activeBolusInfo.totalActiveUnits} {t('units_short')}
                  </span>
                ) : null}
              </div>

              {/* Row 2: Dose & Time */}
              <div className="flex items-baseline gap-2 mt-1">
                {latestBolus ? (
                  <>
                    <span className={`text-sm sm:text-base font-extrabold tracking-tight ${
                      isLight ? 'text-indigo-900' : 'text-indigo-300'
                    }`}>
                      {latestBolus.units} {t('units_short')}
                    </span>
                    <span className={`text-xs font-semibold truncate ${
                      isLight ? 'text-slate-600' : 'text-slate-300'
                    }`}>
                      {latestBolusTimeFormatted}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={`text-xs font-semibold ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}>
                      {t('gc_not_injected_today')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Vertical Divider */}
          <div className="h-9 w-[1px] bg-slate-200 dark:bg-slate-700/80 shrink-0" />

          {/* Long-Acting / Basal Insulin (Длинный) */}
          <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 justify-end text-right">
            <div className="min-w-0 flex-1">
              {/* Row 1: Status Chip + Brand + Category Badge */}
              <div className="flex items-center gap-1.5 justify-end flex-wrap">
                {activeBasalInfo.isLagPhase ? (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border animate-pulse flex items-center gap-0.5 shrink-0 ${
                    isLight
                      ? 'bg-amber-100 text-amber-950 border-amber-300'
                      : 'bg-amber-950/80 text-amber-200 border-amber-500/50'
                  }`}>
                    <Hourglass className="w-2.5 h-2.5" />
                    Пауза {activeBasalInfo.lagMinutesRemaining}м
                  </span>
                ) : hasBasalActive ? (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-950 border-emerald-300'
                      : 'bg-emerald-950/80 text-emerald-200 border-emerald-500/40'
                  }`}>
                    ~{Math.floor((latestBasalActive?.actionMinutesRemaining || 0) / 60)}ч
                  </span>
                ) : null}
                <span className={`text-xs sm:text-sm font-bold truncate ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}>
                  {latestBasalActive?.brand || latestBasal?.brand || profile.basalInsulinName || (language === 'ru' ? 'Инсулин' : 'Insulin')}
                </span>
                <span className={`text-[11px] sm:text-xs font-bold tracking-wide px-2 py-0.5 rounded-lg border shrink-0 transition-colors shadow-xs ${
                  isLight
                    ? 'bg-sky-100 text-sky-950 border-sky-300'
                    : 'bg-sky-900/60 text-sky-200 border-sky-500/50'
                }`}>
                  {t('stream_basal_badge')}
                </span>
              </div>

              {/* Row 2: Time & Dose */}
              <div className="flex items-baseline justify-end gap-2 mt-1">
                {hasBasalActive && latestBasalActive ? (
                  <>
                    <span className={`text-xs font-semibold truncate ${
                      isLight ? 'text-slate-600' : 'text-slate-300'
                    }`}>
                      {latestBasalTimeFormatted}
                    </span>
                    <span className={`text-sm sm:text-base font-extrabold tracking-tight ${
                      isLight ? 'text-sky-950' : 'text-sky-300'
                    }`}>
                      {latestBasalActive.originalUnits} {t('units_short')}
                    </span>
                  </>
                ) : latestBasal ? (
                  <>
                    <span className={`text-xs font-semibold truncate ${
                      isLight ? 'text-slate-600' : 'text-slate-300'
                    }`}>
                      {latestBasalTimeFormatted}
                    </span>
                    <span className={`text-sm sm:text-base font-extrabold tracking-tight ${
                      isLight ? 'text-amber-950' : 'text-amber-300'
                    }`}>
                      {latestBasal.units} {t('units_short')}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={`text-xs font-bold ${
                      isLight ? 'text-amber-900' : 'text-amber-300'
                    }`}>
                      {t('gc_not_injected_today')}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center shrink-0 border transition-colors shadow-xs ${
              activeBasalInfo.isLagPhase
                ? isLight
                  ? 'bg-amber-100/90 border-amber-300 text-amber-800'
                  : 'bg-amber-950/90 border-amber-500/40 text-amber-400 animate-pulse'
                : hasBasalActive
                ? isLight
                  ? 'bg-sky-100/90 border-sky-200 text-sky-700 group-hover:bg-sky-200/90'
                  : 'bg-sky-950/90 border-sky-500/40 text-sky-400 group-hover:bg-sky-900/60'
                : isLight
                ? 'bg-amber-100/90 border-amber-300 text-amber-800'
                : 'bg-amber-950/90 border-amber-500/40 text-amber-400'
            }`}>
              <Syringe className="w-4 h-4 sm:w-4.5 sm:h-4.5 transform rotate-90" />
            </div>
          </div>
        </div>
      </div>

      {/* Target Range info & Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-800/80 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span>{t('gc_target_range_label')}: <strong className="text-teal-400 font-semibold">{profile.targetRange.min} - {profile.targetRange.max} {t('mmol_l')}</strong></span>
          {latestReading.notes && (
            <span className="text-slate-300 italic truncate max-w-xs">"{latestReading.notes}"</span>
          )}
        </div>

        <button
          id="btn-glucose-card-new-entry"
          type="button"
          onClick={onOpenAddModal}
          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-extrabold text-xs shadow-md shadow-teal-500/20 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer select-none"
        >
          <PlusCircle className="w-4 h-4 stroke-[2.5] shrink-0" />
          <span>{t('header_new_entry')}</span>
        </button>
      </div>

      {/* 2-Hour Timer Settings Modal */}
      <GlucoseTimerSettingsModal
        isOpen={isTimerSettingsOpen}
        onClose={() => setIsTimerSettingsOpen(false)}
      />
    </div>
  );
};

