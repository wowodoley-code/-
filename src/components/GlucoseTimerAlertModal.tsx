import React, { useEffect, useState } from 'react';
import { 
  GlucoseTimerState, 
  loadGlucoseTimerState, 
  saveGlucoseTimerState, 
  playTimerAlertSound, 
  sendSystemNotification 
} from '../utils/glucoseTimer';
import {
  HypoTrendAnalysisResult,
  scheduleHypo15MinRecheckTimer,
} from '../utils/hypoTrendAlert';
import { Bell, X, PlusCircle, RotateCcw, Utensils, Syringe, Target, ShieldCheck, ShieldAlert, TrendingDown, Timer } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

interface GlucoseTimerAlertModalProps {
  onOpenAddModal?: (initialContext?: string) => void;
  onOpenAddGlucoseModal?: (initialContext?: string) => void;
}

interface HypoAlertPayload {
  title: string;
  body: string;
  analysis: HypoTrendAnalysisResult;
  source: string;
  timestamp: number;
}

export const GlucoseTimerAlertModal: React.FC<GlucoseTimerAlertModalProps> = ({ 
  onOpenAddModal, 
  onOpenAddGlucoseModal 
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const [timerState, setTimerState] = useState<GlucoseTimerState>(loadGlucoseTimerState);
  const [hypoAlert, setHypoAlert] = useState<HypoAlertPayload | null>(null);

  // Listen for predictive hypoglycemia trendline alerts
  useEffect(() => {
    const handleHypoAlert = (e: Event) => {
      const custom = e as CustomEvent<HypoAlertPayload>;
      if (custom.detail?.analysis) {
        setHypoAlert(custom.detail);
      }
    };
    window.addEventListener('diaba_hypo_trend_alert_triggered', handleHypoAlert);
    return () => {
      window.removeEventListener('diaba_hypo_trend_alert_triggered', handleHypoAlert);
    };
  }, []);

  // Periodic check (every 1 second) + Service Worker push & visibility synchronization
  useEffect(() => {
    const checkTimer = () => {
      const current = loadGlucoseTimerState();
      const now = Date.now();

      if (current.isActive && current.targetTime && now >= current.targetTime && !current.isTriggered) {
        // Trigger alert!
        const triggeredState: GlucoseTimerState = {
          ...current,
          isActive: false,
          isTriggered: true,
        };
        saveGlucoseTimerState(triggeredState);
        setTimerState(triggeredState);

        // Sound alert
        if (current.soundEnabled !== false) {
          playTimerAlertSound();
        }

        // System notification
        const mealCtx = current.mealContext;
        let bodyText = isRu 
          ? 'Прошло 2 часа после приема пищи или инъекции. Проверьте уровень глюкозы.' 
          : '2 hours have passed since your meal/bolus. Please check your blood glucose.';

        if (mealCtx?.mealName || mealCtx?.totalXE) {
          bodyText = isRu
            ? `2ч после [${mealCtx.mealName || 'еды'}${mealCtx.totalXE ? ` • ${mealCtx.totalXE} ХЕ` : ''}]. Проверьте сахар крови (цель < ${mealCtx.targetMax || 7.8} ммоль/л).`
            : `2h after [${mealCtx.mealName || 'meal'}${mealCtx.totalXE ? ` • ${mealCtx.totalXE} BU` : ''}]. Check glucose (target < ${mealCtx.targetMax || 7.8} mmol/L).`;
        }

        sendSystemNotification(
          isRu ? '🩸 DiabaAI: Постпрандиальный контроль (2 часа)' : '🩸 DiabaAI: 2-Hour Postprandial Check',
          bodyText,
          mealCtx
        );
      } else {
        setTimerState(current);
      }
    };

    checkTimer();
    const interval = setInterval(checkTimer, 1000);

    const handleCustomUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<GlucoseTimerState>;
      if (customEvent.detail) {
        setTimerState(customEvent.detail);
      }
    };

    const handleSwPushAlert = (data: any) => {
      if (!data || data.type !== 'PUSH_MESSAGE_ALERTED' || !data.isGlucoseAlert) return;
      if (data.soundEnabled !== false) {
        playTimerAlertSound();
      }
      const current = loadGlucoseTimerState();
      if (current.isActive && !current.isTriggered) {
        const triggeredState: GlucoseTimerState = {
          ...current,
          isActive: false,
          isTriggered: true,
          mealContext: data.mealContext || current.mealContext,
        };
        saveGlucoseTimerState(triggeredState);
        setTimerState(triggeredState);
      }
    };

    const handleSwMessage = (event: MessageEvent) => {
      handleSwPushAlert(event.data);
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('diaba_chat_navigation');
        bc.onmessage = (event) => handleSwPushAlert(event.data);
      }
    } catch {}

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkTimer();
      }
    };

    window.addEventListener('diaba_glucose_timer_updated', handleCustomUpdate);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('diaba_glucose_timer_updated', handleCustomUpdate);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      if (bc) {
        bc.close();
      }
    };
  }, [isRu]);

  const openAdd = onOpenAddGlucoseModal || onOpenAddModal;

  // Render Predictive Hypoglycemia Trendline Alert Modal if active
  if (hypoAlert) {
    const { analysis } = hypoAlert;
    const isCritical = analysis.riskLevel === 'current_hypo' || analysis.riskLevel === 'imminent_hypo';
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div
          className={`bg-[#111e28] border-2 ${
            isCritical ? 'border-rose-500/90 shadow-[0_0_55px_rgba(244,63,94,0.45)]' : 'border-amber-500/80 shadow-[0_0_45px_rgba(245,158,11,0.35)]'
          } rounded-3xl p-6 max-w-md w-full text-slate-100 relative overflow-hidden`}
        >
          <div className="relative z-10 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div
                  className={`p-3 rounded-2xl border ${
                    isCritical
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-400 animate-bounce'
                      : 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                  }`}
                >
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      isCritical
                        ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                        : 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                    }`}
                  >
                    {isRu ? 'Прогноз по линии тренда' : 'Trendline Hypoglycemia Alert'}
                  </span>
                  <h3 className="text-lg font-extrabold text-white mt-0.5">
                    {analysis.riskLevel === 'current_hypo'
                      ? isRu
                        ? '🚨 Зафиксирована гипогликемия!'
                        : '🚨 Hypoglycemia Detected!'
                      : analysis.riskLevel === 'imminent_hypo'
                      ? isRu
                        ? `⚠️ Риск гипогликемии через ~${analysis.minutesToHypo ?? 30} мин!`
                        : `⚠️ Hypoglycemia Risk in ~${analysis.minutesToHypo ?? 30} min!`
                      : isRu
                      ? '📉 Заметное снижение уровня сахара'
                      : '📉 Noticeable Glucose Drop'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHypoAlert(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Trend Metrics Card */}
            <div className="p-3.5 rounded-2xl bg-[#091117] border border-rose-500/30 space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">{isRu ? 'Сейчас' : 'Current'}</div>
                  <div className="text-base font-black font-mono text-white">
                    {analysis.currentGlucose !== null ? analysis.currentGlucose.toFixed(1) : '--'}
                  </div>
                  <div className="text-[9px] text-slate-500">{isRu ? 'ммоль/л' : 'mmol/L'}</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">{isRu ? 'Тренд' : 'Slope'}</div>
                  <div className="text-base font-black font-mono text-rose-400 flex items-center justify-center gap-0.5">
                    <TrendingDown className="w-3.5 h-3.5" />
                    <span>{analysis.hourlySlopeMmol > 0 ? `+${analysis.hourlySlopeMmol}` : analysis.hourlySlopeMmol}</span>
                  </div>
                  <div className="text-[9px] text-slate-500">{isRu ? 'ммоль/л/ч' : 'mmol/L/h'}</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="text-[10px] text-slate-400">
                    {isRu ? `Прогноз (${analysis.horizonMinutes}м)` : `Proj (${analysis.horizonMinutes}m)`}
                  </div>
                  <div className="text-base font-black font-mono text-amber-300">
                    {analysis.projectedGlucoseAtHorizon !== null ? analysis.projectedGlucoseAtHorizon.toFixed(1) : '--'}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {analysis.predictedHypoTimeLabel ? `${isRu ? 'к ' : 'by '}${analysis.predictedHypoTimeLabel}` : isRu ? 'ммоль/л' : 'mmol/L'}
                  </div>
                </div>
              </div>

              <p className="text-slate-200 leading-relaxed pt-1">
                {isRu ? analysis.summaryRu : analysis.summaryEn}
              </p>

              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 font-semibold">
                {isRu ? analysis.actionRu : analysis.actionEn}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setHypoAlert(null);
                  openAdd?.('random');
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-extrabold text-xs shadow-lg flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 stroke-[2.5]" />
                <span>{isRu ? 'Внести замер СК' : 'Log Glucose'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  scheduleHypo15MinRecheckTimer(analysis.currentGlucose);
                  setHypoAlert(null);
                }}
                className="py-3 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                title={isRu ? 'Запустить таймер повторного замера через 15 минут (Правило 15–15)' : 'Start 15-minute recheck timer (15-15 Rule)'}
              >
                <Timer className="w-4 h-4" />
                <span>{isRu ? 'Таймер 15 мин' : '15m Timer'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!timerState.isTriggered) return null;

  const handleMeasureNow = () => {
    // Dismiss alert and open entry modal with 'after_2h'
    const dismissedState: GlucoseTimerState = {
      ...timerState,
      isTriggered: false,
      isActive: false,
      targetTime: null,
    };
    saveGlucoseTimerState(dismissedState);
    setTimerState(dismissedState);
    openAdd?.('after_2h');
  };

  const handleSnooze = (minutes: number = 15) => {
    const snoozedState: GlucoseTimerState = {
      ...timerState,
      isTriggered: false,
      isActive: true,
      startTime: Date.now(),
      targetTime: Date.now() + minutes * 60 * 1000,
      durationMinutes: minutes,
      label: isRu ? `Повторный замер через ${minutes} мин` : `Check again in ${minutes} min`,
    };
    saveGlucoseTimerState(snoozedState);
    setTimerState(snoozedState);
  };

  const handleDismiss = () => {
    const dismissedState: GlucoseTimerState = {
      ...timerState,
      isTriggered: false,
      isActive: false,
      targetTime: null,
    };
    saveGlucoseTimerState(dismissedState);
    setTimerState(dismissedState);
  };

  const mealCtx = timerState.mealContext;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#111e28] border-2 border-amber-500/80 rounded-3xl p-6 max-w-md w-full shadow-[0_0_50px_rgba(245,158,11,0.35)] text-slate-100 relative overflow-hidden">
        {/* Amber glow */}
        <div className="absolute -right-12 -top-12 w-48 h-48 bg-[radial-gradient(circle,rgba(245,158,11,0.3)_0%,transparent_70%)] rounded-full pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 animate-bounce">
                <Bell className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                  {isRu ? 'Постпрандиальный контроль (2 часа)' : 'Postprandial Check (2 Hours)'}
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {isRu ? 'Пора замерить глюкозу!' : 'Time to check glucose!'}
                </h3>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Meal Details Card if available */}
          {mealCtx && (mealCtx.mealName || mealCtx.totalXE || mealCtx.bolusUnits) ? (
            <div className="p-3.5 rounded-2xl bg-[#091117] border border-amber-500/30 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <Utensils className="w-3.5 h-3.5" />
                  <span>{mealCtx.mealName || (isRu ? 'Прием пищи' : 'Meal')}</span>
                </span>
                {mealCtx.totalXE !== undefined && (
                  <span className="font-bold text-teal-300 bg-teal-500/15 px-2 py-0.5 rounded-lg border border-teal-500/30">
                    {mealCtx.totalXE} {isRu ? 'ХЕ' : 'BU'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-300">
                {mealCtx.bolusUnits !== undefined && (
                  <span className="flex items-center gap-1 text-sky-300">
                    <Syringe className="w-3 h-3 text-sky-400" />
                    <span>{mealCtx.bolusUnits} {isRu ? 'ед.' : 'u.'} {mealCtx.insulinBrand || ''}</span>
                  </span>
                )}
                <span className="flex items-center gap-1 text-emerald-400 font-bold ml-auto">
                  <Target className="w-3 h-3" />
                  <span>{isRu ? 'Цель:' : 'Target:'} &lt; {mealCtx.targetMax || 7.8} {isRu ? 'ммоль/л' : 'mmol/L'}</span>
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-300 leading-relaxed bg-[#091117] p-3.5 rounded-2xl border border-slate-800">
              {isRu
                ? 'Прошло ровно 2 часа после приема пищи или болюса. Проведите контрольный замер сахара крови для оценки усвоения углеводов и действия инсулина.'
                : 'Exactly 2 hours have passed since your meal or bolus. Measure your blood glucose now to evaluate carbohydrate absorption and insulin action.'}
            </p>
          )}

          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 px-1">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span>
              {isRu 
                ? 'Стандарт ВОЗ и ADA: постпрандиальный сахар через 2ч в норме должен вернуться ниже 7.8 ммоль/л.'
                : 'ADA/WHO standard: postprandial glucose after 2 hours should return below 7.8 mmol/L.'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleMeasureNow}
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-teal-500/20 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 stroke-[2.5]" />
              <span>{isRu ? 'Замерить сейчас' : 'Measure Now'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSnooze(15)}
              className="py-3 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
              title={isRu ? 'Отложить напоминание на 15 минут' : 'Snooze reminder by 15 minutes'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>+15 {isRu ? 'мин' : 'min'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
