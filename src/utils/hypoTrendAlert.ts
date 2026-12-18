import { GlucoseReading, UserProfile } from '../types';
import { getWebUserId } from '../data/plansData';
import { requestNotificationPermission, schedulePostprandialReminder } from './glucoseTimer';
import {
  getSavedActivitySessions,
  PhysicalActivitySession,
} from './googleFitService';
import { getActiveSensorActivityForForecast, getMotionActivitySettings } from './motionActivityDetector';

export type ActivityHypoPhase = 'none' | 'planned' | 'active' | 'recently_completed';

export interface ActivityHypoSnackAdvice {
  hasActivityFactor: boolean;
  phase: ActivityHypoPhase;
  phaseLabelRu: string;
  phaseLabelEn: string;
  sessionName: string | null;
  activityType: PhysicalActivitySession['type'] | null;
  intensity: PhysicalActivitySession['intensity'] | null;
  durationMin: number;
  minutesUntilStart: number | null;
  minutesSinceEnd: number | null;
  estimatedActivityDropMmol: number;
  additionalHourlySlopeMmol: number;
  projectedGlucoseWithActivity: number | null;
  projectedGlucoseWithoutActivity: number | null;
  adjustedRiskLevel: 'none' | 'watch' | 'imminent_hypo' | 'current_hypo';
  fastCarbsGrams: number;
  slowCarbsGrams: number;
  totalSnackCarbsGrams: number;
  totalSnackXE: number;
  snackTimingRu: string;
  snackTimingEn: string;
  snackAdviceRu: string;
  snackAdviceEn: string;
  suggestedFoodsRu: string[];
  suggestedFoodsEn: string[];
  aiPromptContextRu: string;
  aiPromptContextEn: string;
}

export interface HypoTrendAlertSettings {
  enabled: boolean;                  // Master toggle for predictive hypo trend notifications
  horizonMinutes: number;            // Lookahead window in minutes (30, 45, 60, 90)
  hypoThresholdMmol: number;         // Threshold (default 3.9 mmol/L)
  earlyWarningMmol: number;          // Early caution threshold (default 4.4 mmol/L)
  minDropRateMmolPerHour: number;    // Minimum downward slope magnitude (e.g. 0.6 mmol/L/h)
  soundEnabled: boolean;             // Play urgent predictive alert tone
  vibrationEnabled: boolean;         // Vibrate mobile device
  notifyViaWebPush: boolean;         // System / ServiceWorker Web Push
  notifyViaInAppBanner: boolean;     // In-app alert modal / banner
  notifyViaTelegram: boolean;        // Telegram bot push
  cooldownMinutes: number;           // Minimum interval between auto-notifications (default 30m)
}

export interface HypoTrendAnalysisResult {
  hasEnoughData: boolean;
  riskLevel: 'none' | 'watch' | 'imminent_hypo' | 'current_hypo';
  currentGlucose: number | null;
  currentTimestamp: string | null;
  hourlySlopeMmol: number;           // Negative when falling, e.g. -1.6 mmol/L/h
  projectedGlucoseAtHorizon: number | null;
  minutesToHypo: number | null;      // Estimated minutes until crossing below hypoThresholdMmol
  predictedHypoTimeLabel: string | null;
  hypoThreshold: number;
  horizonMinutes: number;
  recommendedFastCarbsGrams: number; // Clinical 15-15 rule / activity-adjusted fast carbs
  recommendedFastCarbsXE: number;
  recommendedSlowCarbsGrams?: number;
  recommendedTotalSnackCarbsGrams?: number;
  recommendedTotalSnackXE?: number;
  activitySnackAdvice?: ActivityHypoSnackAdvice;
  summaryRu: string;
  summaryEn: string;
  actionRu: string;
  actionEn: string;
  // Projected points for trendline visualization
  projectedPoints: Array<{
    minuteOffsetFromLatest: number;
    timestampMs: number;
    timeLabel: string;
    projectedValue: number;
  }>;
}

export const STORAGE_HYPO_TREND_SETTINGS_KEY = 'diaba_hypo_trend_alert_settings_v1';
export const STORAGE_HYPO_TREND_LAST_ALERT_KEY = 'diaba_hypo_trend_last_alert_ts_v1';

export const DEFAULT_HYPO_TREND_SETTINGS: HypoTrendAlertSettings = {
  enabled: true,
  horizonMinutes: 60,
  hypoThresholdMmol: 3.9,
  earlyWarningMmol: 4.4,
  minDropRateMmolPerHour: 0.6,
  soundEnabled: true,
  vibrationEnabled: true,
  notifyViaWebPush: true,
  notifyViaInAppBanner: true,
  notifyViaTelegram: true,
  cooldownMinutes: 30,
};

/**
 * Load user predictive hypoglycemia alert settings from localStorage.
 * Strictly preserves explicit boolean false values (DIABAAI Consent Rule).
 */
export const loadHypoTrendSettings = (profileHypoThreshold?: number): HypoTrendAlertSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_HYPO_TREND_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          enabled: parsed.enabled !== undefined && parsed.enabled !== null ? Boolean(parsed.enabled) : DEFAULT_HYPO_TREND_SETTINGS.enabled,
          horizonMinutes: typeof parsed.horizonMinutes === 'number' ? parsed.horizonMinutes : DEFAULT_HYPO_TREND_SETTINGS.horizonMinutes,
          hypoThresholdMmol: typeof parsed.hypoThresholdMmol === 'number' ? parsed.hypoThresholdMmol : (profileHypoThreshold || DEFAULT_HYPO_TREND_SETTINGS.hypoThresholdMmol),
          earlyWarningMmol: typeof parsed.earlyWarningMmol === 'number' ? parsed.earlyWarningMmol : DEFAULT_HYPO_TREND_SETTINGS.earlyWarningMmol,
          minDropRateMmolPerHour: typeof parsed.minDropRateMmolPerHour === 'number' ? parsed.minDropRateMmolPerHour : DEFAULT_HYPO_TREND_SETTINGS.minDropRateMmolPerHour,
          soundEnabled: parsed.soundEnabled !== undefined && parsed.soundEnabled !== null ? Boolean(parsed.soundEnabled) : DEFAULT_HYPO_TREND_SETTINGS.soundEnabled,
          vibrationEnabled: parsed.vibrationEnabled !== undefined && parsed.vibrationEnabled !== null ? Boolean(parsed.vibrationEnabled) : DEFAULT_HYPO_TREND_SETTINGS.vibrationEnabled,
          notifyViaWebPush: parsed.notifyViaWebPush !== undefined && parsed.notifyViaWebPush !== null ? Boolean(parsed.notifyViaWebPush) : DEFAULT_HYPO_TREND_SETTINGS.notifyViaWebPush,
          notifyViaInAppBanner: parsed.notifyViaInAppBanner !== undefined && parsed.notifyViaInAppBanner !== null ? Boolean(parsed.notifyViaInAppBanner) : DEFAULT_HYPO_TREND_SETTINGS.notifyViaInAppBanner,
          notifyViaTelegram: parsed.notifyViaTelegram !== undefined && parsed.notifyViaTelegram !== null ? Boolean(parsed.notifyViaTelegram) : DEFAULT_HYPO_TREND_SETTINGS.notifyViaTelegram,
          cooldownMinutes: typeof parsed.cooldownMinutes === 'number' ? parsed.cooldownMinutes : DEFAULT_HYPO_TREND_SETTINGS.cooldownMinutes,
        };
      }
    }
  } catch (err) {
    console.error('Error loading hypo trend settings:', err);
  }
  return {
    ...DEFAULT_HYPO_TREND_SETTINGS,
    hypoThresholdMmol: profileHypoThreshold || DEFAULT_HYPO_TREND_SETTINGS.hypoThresholdMmol,
  };
};

/**
 * Save user predictive hypoglycemia alert settings to localStorage.
 */
export const saveHypoTrendSettings = (settings: HypoTrendAlertSettings): void => {
  try {
    localStorage.setItem(STORAGE_HYPO_TREND_SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('diaba_hypo_trend_settings_updated', { detail: settings }));
  } catch (err) {
    console.error('Error saving hypo trend settings:', err);
  }
};

/**
 * Play distinct urgent two-tone warning sound for predictive hypoglycemia
 */
export const playHypoWarningSound = (): void => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => null);
    }

    // Urgent clinical double-pulse alert pattern (880Hz -> 659Hz -> 880Hz -> 659Hz)
    const pulses = [
      { freq: 880, start: 0.0, dur: 0.14 },
      { freq: 659.25, start: 0.16, dur: 0.16 },
      { freq: 880, start: 0.38, dur: 0.14 },
      { freq: 659.25, start: 0.54, dur: 0.22 },
    ];

    pulses.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);

      gain.gain.setValueAtTime(0, ctx.currentTime + start);
      gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    });
  } catch (e) {
    console.warn('Hypo warning audio playback error:', e);
  }
};

/**
 * Evaluates planned (upcoming), active (ongoing), or recently completed physical activity
 * to calculate its impact on hypoglycemia risk and generate precise snack recommendations
 * (fast vs. slow carbohydrates, timing, and food examples) for the user and AI assistant.
 */
export const evaluateActivityHypoRiskAndSnackAdvice = (options?: {
  currentGlucose?: number | null;
  baseHourlySlopeMmol?: number;
  hypoThresholdMmol?: number;
  earlyWarningMmol?: number;
  horizonMinutes?: number;
  sessions?: PhysicalActivitySession[];
  referenceNow?: Date;
}): ActivityHypoSnackAdvice => {
  const currentGlucose =
    typeof options?.currentGlucose === 'number' && !isNaN(options.currentGlucose)
      ? options.currentGlucose
      : null;
  const baseSlope = options?.baseHourlySlopeMmol ?? 0;
  const hypoThreshold = options?.hypoThresholdMmol ?? 3.9;
  const earlyWarning = options?.earlyWarningMmol ?? 4.4;
  const horizonMinutes = options?.horizonMinutes ?? 60;
  const nowDate = options?.referenceNow ?? new Date();
  const nowMinOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();

  const sensorSettings = getMotionActivitySettings();
  const liveSensor = sensorSettings.enabled ? getActiveSensorActivityForForecast(nowDate) : null;
  // Always load saved sessions so recently completed or planned workouts remain accounted for even after sensors are turned off
  const savedSessions = options?.sessions ?? getSavedActivitySessions();

  const allSessions: PhysicalActivitySession[] = [...savedSessions];
  if (liveSensor && !allSessions.some((s) => s.id === liveSensor.id || s.isLiveSensor)) {
    allSessions.push(liveSensor);
  }

  const defaultNoActivity: ActivityHypoSnackAdvice = {
    hasActivityFactor: false,
    phase: 'none',
    phaseLabelRu: 'Нет активной или недавней тренировки',
    phaseLabelEn: 'No active, planned, or recent workout',
    sessionName: null,
    activityType: null,
    intensity: null,
    durationMin: 0,
    minutesUntilStart: null,
    minutesSinceEnd: null,
    estimatedActivityDropMmol: 0,
    additionalHourlySlopeMmol: 0,
    projectedGlucoseWithActivity:
      currentGlucose !== null
        ? parseFloat(Math.max(1.8, currentGlucose + baseSlope * (horizonMinutes / 60)).toFixed(1))
        : null,
    projectedGlucoseWithoutActivity:
      currentGlucose !== null
        ? parseFloat(Math.max(1.8, currentGlucose + baseSlope * (horizonMinutes / 60)).toFixed(1))
        : null,
    adjustedRiskLevel: 'none',
    fastCarbsGrams: 0,
    slowCarbsGrams: 0,
    totalSnackCarbsGrams: 0,
    totalSnackXE: 0,
    snackTimingRu: 'По необходимости',
    snackTimingEn: 'As needed',
    snackAdviceRu: 'Активных, запланированных или недавно завершённых тренировок не обнаружено.',
    snackAdviceEn: 'No planned, active, or recently completed workouts detected.',
    suggestedFoodsRu: [],
    suggestedFoodsEn: [],
    aiPromptContextRu: 'Физическая активность: запланированных или недавно завершённых тренировок в ближайшем окне нет.',
    aiPromptContextEn: 'Physical activity: no planned, ongoing, or recently completed workouts in the current window.',
  };

  // Respect explicit user toggle if they specifically disabled activity in forecast AND have no sessions
  if (allSessions.length === 0) {
    return defaultNoActivity;
  }

  // Classify each session into active, planned (within next 120 min), or recently_completed (within last 180 min)
  interface ClassifiedSession {
    session: PhysicalActivitySession;
    phase: Exclude<ActivityHypoPhase, 'none'>;
    minutesUntilStart: number | null;
    minutesSinceEnd: number | null;
    priorityScore: number;
  }

  const classified: ClassifiedSession[] = [];
  for (const s of allSessions) {
    const startMin = s.startMinuteOffset;
    const endMin = s.startMinuteOffset + Math.max(5, s.durationMin);

    if (nowMinOfDay >= startMin && nowMinOfDay <= endMin) {
      classified.push({
        session: s,
        phase: 'active',
        minutesUntilStart: 0,
        minutesSinceEnd: 0,
        priorityScore: 300 + s.durationMin,
      });
    } else if (startMin > nowMinOfDay && startMin <= nowMinOfDay + Math.max(horizonMinutes, 120)) {
      const untilStart = startMin - nowMinOfDay;
      classified.push({
        session: s,
        phase: 'planned',
        minutesUntilStart: untilStart,
        minutesSinceEnd: null,
        priorityScore: 200 - untilStart,
      });
    } else if (nowMinOfDay > endMin && nowMinOfDay <= endMin + 180) {
      const sinceEnd = nowMinOfDay - endMin;
      classified.push({
        session: s,
        phase: 'recently_completed',
        minutesUntilStart: null,
        minutesSinceEnd: sinceEnd,
        priorityScore: 180 - sinceEnd,
      });
    }
  }

  if (classified.length === 0) {
    return defaultNoActivity;
  }

  // Pick highest priority session (active > planned > recently_completed)
  classified.sort((a, b) => b.priorityScore - a.priorityScore);
  const chosen = classified[0];
  const { session, phase, minutesUntilStart, minutesSinceEnd } = chosen;

  const baseMinRate =
    session.intensity === 'vigorous'
      ? 0.068
      : session.intensity === 'moderate'
      ? 0.048
      : 0.032;

  const intensityLabelRu =
    session.intensity === 'vigorous'
      ? 'высокая интенсивность'
      : session.intensity === 'moderate'
      ? 'средняя интенсивность'
      : 'лёгкая интенсивность';

  let additionalHourlySlopeMmol = 0;
  let estimatedActivityDropMmol = 0;

  if (phase === 'active') {
    const endMin = session.startMinuteOffset + Math.max(5, session.durationMin);
    const remainingActiveMin = Math.max(10, endMin - nowMinOfDay);
    const activeDrop = baseMinRate * remainingActiveMin;
    const postWindowMin = Math.max(0, horizonMinutes - remainingActiveMin);
    const postDrop = baseMinRate * 0.35 * postWindowMin;
    estimatedActivityDropMmol = parseFloat(Math.min(5.0, activeDrop + postDrop).toFixed(1));
    additionalHourlySlopeMmol = -parseFloat((baseMinRate * 60).toFixed(2));
  } else if (phase === 'planned') {
    const untilStart = minutesUntilStart ?? 30;
    const fullWorkoutDrop = baseMinRate * session.durationMin;
    estimatedActivityDropMmol = parseFloat(Math.min(5.0, fullWorkoutDrop).toFixed(1));
    // Hourly slope reflects upcoming GLUT4 drop starting in `untilStart` minutes
    const activeMinInHorizon = Math.max(
      15,
      Math.min(session.durationMin, Math.max(horizonMinutes, 60) - Math.min(untilStart, 45))
    );
    additionalHourlySlopeMmol = -parseFloat(
      ((baseMinRate * activeMinInHorizon) / (Math.max(horizonMinutes, 60) / 60)).toFixed(2)
    );
  } else {
    // recently_completed: post-exercise glycogen replenishment & +25..35% insulin sensitivity boost (decays over 180 min)
    const sinceEnd = minutesSinceEnd ?? 30;
    const decay = Math.exp(-sinceEnd / 115);
    const postHourlyRate = baseMinRate * 60 * 0.42 * decay;
    additionalHourlySlopeMmol = -parseFloat(Math.max(0.35, postHourlyRate).toFixed(2));
    const remainingRecoveryHorizon = Math.min(horizonMinutes, Math.max(20, 180 - sinceEnd));
    estimatedActivityDropMmol = parseFloat(
      Math.max(0.4, Math.abs(additionalHourlySlopeMmol) * (remainingRecoveryHorizon / 60)).toFixed(1)
    );
  }

  const refGlucose = currentGlucose ?? 5.8;
  const projWithoutActivity = parseFloat(
    Math.max(1.8, refGlucose + baseSlope * (horizonMinutes / 60)).toFixed(1)
  );
  const combinedSlope = parseFloat(
    Math.max(-6.0, Math.min(6.0, baseSlope + additionalHourlySlopeMmol)).toFixed(2)
  );
  const projWithActivity = parseFloat(
    Math.max(
      1.8,
      Math.min(
        projWithoutActivity - estimatedActivityDropMmol * 0.65,
        refGlucose + combinedSlope * (horizonMinutes / 60)
      )
    ).toFixed(1)
  );

  // Determine activity-adjusted risk level & tailored snack composition (fast carbs vs slow carbs)
  let adjustedRiskLevel: ActivityHypoSnackAdvice['adjustedRiskLevel'] = 'none';
  let fastCarbsGrams = 0;
  let slowCarbsGrams = 0;
  let snackTimingRu = '';
  let snackTimingEn = '';
  let snackAdviceRu = '';
  let snackAdviceEn = '';
  let suggestedFoodsRu: string[] = [];
  let suggestedFoodsEn: string[] = [];

  if (refGlucose < hypoThreshold) {
    adjustedRiskLevel = 'current_hypo';
  } else if (
    projWithActivity < hypoThreshold ||
    (phase === 'planned' && refGlucose - estimatedActivityDropMmol < hypoThreshold) ||
    (phase === 'active' && refGlucose < hypoThreshold + 0.9)
  ) {
    adjustedRiskLevel = 'imminent_hypo';
  } else if (
    projWithActivity <= earlyWarning + 0.4 ||
    (phase === 'planned' && refGlucose < 5.8) ||
    (phase === 'recently_completed' && refGlucose < 5.3)
  ) {
    adjustedRiskLevel = 'watch';
  }

  if (phase === 'planned') {
    const mins = minutesUntilStart ?? 20;
    snackTimingRu = `За 15–25 мин до тренировки (старт через ${mins} мин)`;
    snackTimingEn = `15–25 min before workout (starts in ${mins} min)`;

    if (adjustedRiskLevel === 'current_hypo' || adjustedRiskLevel === 'imminent_hypo') {
      fastCarbsGrams = refGlucose < 4.8 ? 15 : 10;
      slowCarbsGrams = session.durationMin >= 30 ? 15 : 10;
      suggestedFoodsRu = [
        `${fastCarbsGrams} г быстрых угл. (100–150 мл фруктового сока или ½ спелого банана)`,
        `+ ${slowCarbsGrams} г медленных угл. (цельнозерновой тост с арахисовой пастой/сыром или злаковый батончик)`,
      ];
      suggestedFoodsEn = [
        `${fastCarbsGrams}g fast carbs (100–150ml fruit juice or ½ ripe banana)`,
        `+ ${slowCarbsGrams}g slow carbs (whole-grain toast with cheese/nut butter or oat bar)`,
      ];
      snackAdviceRu = `Запланирована активность «${session.name}» (${session.durationMin} мин, ${intensityLabelRu}) через ${mins} мин. Ожидаемый спад сахара от нагрузки: -${estimatedActivityDropMmol} ммоль/л (прогноз с нагрузкой: ${projWithActivity} ммоль/л против ${projWithoutActivity} ммоль/л без неё). Чтобы избежать гипогликемии во время тренировки, съешьте комбинированный перекус за 15–20 мин до старта: ${fastCarbsGrams} г быстрых + ${slowCarbsGrams} г медленных углеводов (всего ${fastCarbsGrams + slowCarbsGrams} г = ${((fastCarbsGrams + slowCarbsGrams) / 12).toFixed(1)} ХЕ) без подколки инсулина.`;
      snackAdviceEn = `Planned workout "${session.name}" (${session.durationMin} min) in ${mins} min with expected drop of -${estimatedActivityDropMmol} mmol/L. Take ${fastCarbsGrams}g fast + ${slowCarbsGrams}g slow carbs (${((fastCarbsGrams + slowCarbsGrams) / 12).toFixed(1)} XE) 15–20 min before starting without bolus insulin.`;
    } else if (adjustedRiskLevel === 'watch') {
      fastCarbsGrams = 0;
      slowCarbsGrams = 15;
      suggestedFoodsRu = [
        '15 г сложных углеводов: яблоко среднего размера, ½ банана или цельнозерновой хлебец с творогом/сыром',
      ];
      suggestedFoodsEn = [
        '15g complex carbs: medium apple, ½ banana, or whole-grain crispbread with cottage cheese',
      ];
      snackAdviceRu = `Через ${mins} мин запланирована тренировка «${session.name}» (${session.durationMin} мин, спад ~-${estimatedActivityDropMmol} ммоль/л). Перед стартом рекомендуется профилактический перекус из ${slowCarbsGrams} г медленных углеводов (1.2 ХЕ) для плавного поддержания гликемии на время нагрузки.`;
      snackAdviceEn = `Planned workout "${session.name}" in ${mins} min (expected drop ~-${estimatedActivityDropMmol} mmol/L). Eat ${slowCarbsGrams}g slow-release carbs (1.2 XE) before starting.`;
    } else {
      fastCarbsGrams = 0;
      slowCarbsGrams = 0;
      suggestedFoodsRu = ['При СК > 6.5 ммоль/л перекус перед стартом не требуется; держите 15 г декстрозы/сока при себе'];
      suggestedFoodsEn = ['Pre-workout snack not required above 6.5 mmol/L; keep 15g glucose/juice handy'];
      snackAdviceRu = `Запланирована активность «${session.name}» через ${mins} мин (ожидаемый спад -${estimatedActivityDropMmol} ммоль/л). Текущий запас сахара достаточен для старта без перекуса, но возьмите с собой 15 г быстрых углеводов.`;
      snackAdviceEn = `Planned workout "${session.name}" in ${mins} min (-${estimatedActivityDropMmol} mmol/L). Current glucose is sufficient to start without a snack; carry 15g fast carbs.`;
    }
  } else if (phase === 'active') {
    snackTimingRu = 'Немедленно (прямо во время текущей нагрузки)';
    snackTimingEn = 'Immediately (during ongoing exercise)';

    if (adjustedRiskLevel === 'current_hypo' || adjustedRiskLevel === 'imminent_hypo') {
      fastCarbsGrams = refGlucose < 3.9 || projWithActivity < 3.3 ? 20 : 15;
      slowCarbsGrams = session.durationMin >= 40 ? 10 : 0;
      suggestedFoodsRu = [
        `${fastCarbsGrams} г быстрых жидких/гелевых углеводов: 150–200 мл сока, декстроза в таблетках или углеводный гель`,
        ...(slowCarbsGrams > 0 ? [`После стабилизации СК: +${slowCarbsGrams} г медленных углеводов (банан или злаковый батончик)`] : []),
      ];
      suggestedFoodsEn = [
        `${fastCarbsGrams}g fast liquid/gel carbs: 150–200ml juice, glucose tablets, or energy gel`,
        ...(slowCarbsGrams > 0 ? [`After stabilizing: +${slowCarbsGrams}g slow carbs (banana or oat bar)`] : []),
      ];
      snackAdviceRu = `Сейчас идёт активная нагрузка «${session.name}» (${session.durationMin} мин, активный захват глюкозы мышцами GLUT4 со скоростью ${additionalHourlySlopeMmol} ммоль/л/ч). Высокий риск гипогликемии! Приостановите тренировку и примите ${fastCarbsGrams} г быстрых легкоусвояемых углеводов (${(fastCarbsGrams / 12).toFixed(1)} ХЕ: сок, декстроза)${slowCarbsGrams > 0 ? ` и дополнительно ${slowCarbsGrams} г медленных углеводов` : ''}.`;
      snackAdviceEn = `Active workout "${session.name}" in progress (${additionalHourlySlopeMmol} mmol/L/h GLUT4 uptake). Pause exercise and take ${fastCarbsGrams}g fast-acting carbs immediately.`;
    } else {
      fastCarbsGrams = 10;
      slowCarbsGrams = 0;
      suggestedFoodsRu = ['10–12 г быстрых углеводов при первых признаках снижения (100 мл сока или 2–3 таблетки декстрозы)'];
      suggestedFoodsEn = ['10–12g fast carbs at first signs of dropping (100ml juice or 2–3 glucose tablets)'];
      snackAdviceRu = `Идёт физическая активность «${session.name}» (расчётный спад -${estimatedActivityDropMmol} ммоль/л). Во время движения используйте только быстрые легкоусвояемые углеводы (сок, декстрозу) при снижении СК ниже 5.0 ммоль/л.`;
      snackAdviceEn = `Active workout "${session.name}" (-${estimatedActivityDropMmol} mmol/L expected drop). Use fast-absorbing carbs if glucose dips below 5.0 mmol/L.`;
    }
  } else {
    // recently_completed (0..180 min after exercise)
    const sinceMin = minutesSinceEnd ?? 30;
    snackTimingRu = `Сейчас (прошло ${sinceMin} мин после тренировки, открыто гликогеновое окно)`;
    snackTimingEn = `Now (${sinceMin} min post-workout, glycogen recovery window active)`;

    if (adjustedRiskLevel === 'current_hypo' || adjustedRiskLevel === 'imminent_hypo') {
      fastCarbsGrams = refGlucose < 4.2 ? 15 : 10;
      slowCarbsGrams = 15;
      suggestedFoodsRu = [
        `Сначала ${fastCarbsGrams} г быстрых углеводов (100–150 мл сока или мёд/декстроза) для быстрого подъёма СК`,
        `Затем ${slowCarbsGrams} г медленных углеводов + белок (творог 5% с ягодами/фруктом, тост с индейкой/сыром или кефир с овсянкой) для закрытия гликогенового окна`,
      ];
      suggestedFoodsEn = [
        `First ${fastCarbsGrams}g fast carbs (100–150ml juice or glucose) to raise blood sugar`,
        `Then ${slowCarbsGrams}g slow carbs + protein (cottage cheese with berries, turkey/cheese toast, or yogurt with oats) to prevent delayed post-exercise hypo`,
      ];
      snackAdviceRu = `Тренировка «${session.name}» завершилась ${sinceMin} мин назад: мышцы активно восполняют гликоген (+25–35% к чувствительности к инсулину еще ${Math.max(15, 180 - sinceMin)} мин, дополнительный спад -${estimatedActivityDropMmol} ммоль/л). Высокий риск отсроченной постнагрузочной гипогликемии! Примите ${fastCarbsGrams} г быстрых углеводов и обязательно добавьте ${slowCarbsGrams} г медленных углеводов с белком (суммарно ${fastCarbsGrams + slowCarbsGrams} г = ${((fastCarbsGrams + slowCarbsGrams) / 12).toFixed(1)} ХЕ) для удержания сахара.`;
      snackAdviceEn = `Workout "${session.name}" ended ${sinceMin} min ago: post-exercise glycogen replenishment causes an extra -${estimatedActivityDropMmol} mmol/L drop. Take ${fastCarbsGrams}g fast carbs plus ${slowCarbsGrams}g slow carbs with protein to prevent delayed hypoglycemia.`;
    } else if (adjustedRiskLevel === 'watch') {
      fastCarbsGrams = 0;
      slowCarbsGrams = 15;
      suggestedFoodsRu = [
        '15 г медленных углеводов + белок: творог (120–150 г) с ягодами/яблоком, стакан кефира/йогурта с хлебцем или бутерброд с сыром/птицей',
      ];
      suggestedFoodsEn = [
        '15g slow carbs + protein: cottage cheese with berries/apple, yogurt with crispbread, or cheese/turkey sandwich',
      ];
      snackAdviceRu = `После тренировки «${session.name}» (завершена ${sinceMin} мин назад) сохраняется повышенная чувствительность к инсулину и захват глюкозы мышцами (ещё ~-${estimatedActivityDropMmol} ммоль/л). Рекомендуется восстановительный перекус из ${slowCarbsGrams} г сложных углеводов с белком (1.2 ХЕ) для защиты от отсроченной гипогликемии.`;
      snackAdviceEn = `Post-workout recovery after "${session.name}" (${sinceMin} min ago, extra -${estimatedActivityDropMmol} mmol/L drop). Eat ${slowCarbsGrams}g complex carbs with protein (1.2 XE) to prevent delayed hypoglycemia.`;
    } else {
      fastCarbsGrams = 0;
      slowCarbsGrams = 10;
      suggestedFoodsRu = [
        'При желании легкий белково-углеводный перекус (10 г медленных угл.: натуральный йогурт с ягодами или орехи с долькой яблока)',
      ];
      suggestedFoodsEn = [
        'Optional light protein-carb snack (10g slow carbs: plain yogurt with berries or nuts with apple slices)',
      ];
      snackAdviceRu = `Тренировка «${session.name}» завершена ${sinceMin} мин назад (постнагрузочное снижение ~-${estimatedActivityDropMmol} ммоль/л, прогноз ${projWithActivity} ммоль/л). Уровень сахара безопасный; при плановом перекусе отдайте предпочтение белку и медленным углеводам.`;
      snackAdviceEn = `Workout "${session.name}" completed ${sinceMin} min ago (post-exercise drop ~-${estimatedActivityDropMmol} mmol/L, projected ${projWithActivity} mmol/L). Prefer protein + slow carbs if snacking.`;
    }
  }

  const totalSnackCarbsGrams = fastCarbsGrams + slowCarbsGrams;
  const totalSnackXE = parseFloat((totalSnackCarbsGrams / 12).toFixed(1));

  const phaseLabelRu =
    phase === 'planned'
      ? `Запланирована через ${minutesUntilStart} мин`
      : phase === 'active'
      ? 'Идёт прямо сейчас'
      : `Завершена ${minutesSinceEnd} мин назад (постнагрузочное окно)`;

  const phaseLabelEn =
    phase === 'planned'
      ? `Planned in ${minutesUntilStart} min`
      : phase === 'active'
      ? 'Active right now'
      : `Completed ${minutesSinceEnd} min ago (post-workout recovery)`;

  const aiPromptContextRu = [
    `🏃 УЧЁТ ФИЗИЧЕСКОЙ АКТИВНОСТИ И РИСКА ГИПОГЛИКЕМИИ (МОДУЛЬ HYPO-TREND):`,
    `- Тренировка: «${session.name}» (${session.durationMin} мин, ${intensityLabelRu})`,
    `- Статус активности: ${phaseLabelRu}`,
    `- Ожидаемый дополнительный спад сахара от нагрузки (GLUT4 + чувствительность к инсулину): -${estimatedActivityDropMmol} ммоль/л (вклад в скорость: ${additionalHourlySlopeMmol} ммоль/л/ч)`,
    `- Прогноз СК через ${horizonMinutes} мин: Направление 1 (с физ. активностью) = ${projWithActivity} ммоль/л | Направление 2 (без физ. активности) = ${projWithoutActivity} ммоль/л`,
    `- Уровень риска гипогликемии с учётом активности: ${adjustedRiskLevel.toUpperCase()}`,
    `- Рекомендуемый перекус: ${totalSnackCarbsGrams} г углеводов (${totalSnackXE} ХЕ) = ${fastCarbsGrams} г быстрых + ${slowCarbsGrams} г медленных углеводов (${snackTimingRu})`,
    `- Совет по перекусу: ${snackAdviceRu}`,
    `- Примеры продуктов: ${suggestedFoodsRu.join('; ')}`,
  ].join('\n');

  const aiPromptContextEn = [
    `🏃 PHYSICAL ACTIVITY & HYPOGLYCEMIA RISK CONTEXT:`,
    `- Workout: "${session.name}" (${session.durationMin} min, ${session.intensity})`,
    `- Status: ${phaseLabelEn}`,
    `- Expected activity glucose drop: -${estimatedActivityDropMmol} mmol/L (${additionalHourlySlopeMmol} mmol/L/h)`,
    `- Projected glucose in ${horizonMinutes}m: With activity = ${projWithActivity} mmol/L | Without activity = ${projWithoutActivity} mmol/L`,
    `- Activity-adjusted hypo risk: ${adjustedRiskLevel.toUpperCase()}`,
    `- Recommended snack: ${totalSnackCarbsGrams}g carbs (${totalSnackXE} XE) = ${fastCarbsGrams}g fast + ${slowCarbsGrams}g slow carbs (${snackTimingEn})`,
    `- Snack advice: ${snackAdviceEn}`,
  ].join('\n');

  return {
    hasActivityFactor: true,
    phase,
    phaseLabelRu,
    phaseLabelEn,
    sessionName: session.name,
    activityType: session.type,
    intensity: session.intensity,
    durationMin: session.durationMin,
    minutesUntilStart,
    minutesSinceEnd,
    estimatedActivityDropMmol,
    additionalHourlySlopeMmol,
    projectedGlucoseWithActivity: projWithActivity,
    projectedGlucoseWithoutActivity: projWithoutActivity,
    adjustedRiskLevel,
    fastCarbsGrams,
    slowCarbsGrams,
    totalSnackCarbsGrams,
    totalSnackXE,
    snackTimingRu,
    snackTimingEn,
    snackAdviceRu,
    snackAdviceEn,
    suggestedFoodsRu,
    suggestedFoodsEn,
    aiPromptContextRu,
    aiPromptContextEn,
  };
};

/**
 * Analyze chronological glucose readings from the chart to compute linear/weighted trendline
 * and predict potential hypoglycemia before it happens, accounting for planned, active,
 * or recently completed physical activity.
 */
export const analyzeReadingsTrendForHypo = (
  readings: GlucoseReading[],
  profile?: UserProfile,
  customSettings?: HypoTrendAlertSettings,
  customActivitySessions?: PhysicalActivitySession[]
): HypoTrendAnalysisResult => {
  const settings = customSettings || loadHypoTrendSettings(profile?.hypoThreshold);
  const hypoThreshold = settings.hypoThresholdMmol || profile?.hypoThreshold || 3.9;
  const horizonMinutes = settings.horizonMinutes || 60;

  const emptyResult: HypoTrendAnalysisResult = {
    hasEnoughData: false,
    riskLevel: 'none',
    currentGlucose: null,
    currentTimestamp: null,
    hourlySlopeMmol: 0,
    projectedGlucoseAtHorizon: null,
    minutesToHypo: null,
    predictedHypoTimeLabel: null,
    hypoThreshold,
    horizonMinutes,
    recommendedFastCarbsGrams: 0,
    recommendedFastCarbsXE: 0,
    recommendedSlowCarbsGrams: 0,
    recommendedTotalSnackCarbsGrams: 0,
    recommendedTotalSnackXE: 0,
    summaryRu: 'Недостаточно недавних замеров для построения линии тренда',
    summaryEn: 'Not enough recent readings to compute trendline projection',
    actionRu: 'Внесите минимум 2 замера сахара для расчёта скорости снижения.',
    actionEn: 'Add at least 2 glucose readings to calculate rate of change.',
    projectedPoints: [],
  };

  if (!readings || readings.length === 0) return emptyResult;

  const sorted = [...readings]
    .filter((r) => typeof r.value === 'number' && !isNaN(new Date(r.timestamp).getTime()))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (sorted.length === 0) return emptyResult;

  const latest = sorted[sorted.length - 1];
  const latestMs = new Date(latest.timestamp).getTime();
  const currentGlucose = latest.value;

  let baseSlopePerHour = 0;
  if (sorted.length >= 2) {
    const windowPoints = sorted.slice(-4).filter((r) => {
      const dtHours = (latestMs - new Date(r.timestamp).getTime()) / 3600000;
      return dtHours >= 0 && dtHours <= 6;
    });

    const pointsForSlope = windowPoints.length >= 2 ? windowPoints : sorted.slice(-2);
    const prevPoint = pointsForSlope[pointsForSlope.length - 2];
    const prevMs = new Date(prevPoint.timestamp).getTime();
    const dtHoursPair = Math.max(0.1, Math.min(4.0, (latestMs - prevMs) / 3600000));

    const pairSlopePerHour = (currentGlucose - prevPoint.value) / dtHoursPair;

    let regressionSlopePerHour = pairSlopePerHour;
    if (pointsForSlope.length >= 3) {
      const t0 = new Date(pointsForSlope[0].timestamp).getTime();
      const xs = pointsForSlope.map((p) => (new Date(p.timestamp).getTime() - t0) / 3600000);
      const ys = pointsForSlope.map((p) => p.value);
      const n = xs.length;
      const meanX = xs.reduce((a, b) => a + b, 0) / n;
      const meanY = ys.reduce((a, b) => a + b, 0) / n;
      let num = 0;
      let den = 0;
      for (let i = 0; i < n; i++) {
        num += (xs[i] - meanX) * (ys[i] - meanY);
        den += (xs[i] - meanX) * (xs[i] - meanX);
      }
      if (den > 0.01) {
        regressionSlopePerHour = num / den;
      }
    }

    baseSlopePerHour = pairSlopePerHour * 0.7 + regressionSlopePerHour * 0.3;
  }

  // Evaluate planned, active, or recently completed physical activity impact & snack advice
  const activitySnackAdvice = evaluateActivityHypoRiskAndSnackAdvice({
    currentGlucose,
    baseHourlySlopeMmol: baseSlopePerHour,
    hypoThresholdMmol: hypoThreshold,
    earlyWarningMmol: settings.earlyWarningMmol,
    horizonMinutes,
    sessions: customActivitySessions,
  });

  const hasActiveExercise =
    activitySnackAdvice.hasActivityFactor && activitySnackAdvice.additionalHourlySlopeMmol < 0;

  if (sorted.length < 2 && !hasActiveExercise) {
    if (currentGlucose < hypoThreshold) {
      return {
        ...emptyResult,
        hasEnoughData: true,
        riskLevel: 'current_hypo',
        currentGlucose,
        currentTimestamp: latest.timestamp,
        projectedGlucoseAtHorizon: currentGlucose,
        minutesToHypo: 0,
        recommendedFastCarbsGrams: 15,
        recommendedFastCarbsXE: 1.5,
        recommendedSlowCarbsGrams: 0,
        recommendedTotalSnackCarbsGrams: 15,
        recommendedTotalSnackXE: 1.5,
        activitySnackAdvice,
        summaryRu: `Зафиксирована гипогликемия: ${currentGlucose.toFixed(1)} ммоль/л (ниже ${hypoThreshold.toFixed(1)})`,
        summaryEn: `Hypoglycemia detected: ${currentGlucose.toFixed(1)} mmol/L (below ${hypoThreshold.toFixed(1)})`,
        actionRu: 'Немедленно примите 15 г быстрых углеводов (1.5 ХЕ: сок, сахар, декстроза) и измерьте СК через 15 минут.',
        actionEn: 'Take 15g of fast-acting carbs immediately and recheck blood glucose in 15 minutes.',
      };
    }
    return {
      ...emptyResult,
      currentGlucose,
      currentTimestamp: latest.timestamp,
      activitySnackAdvice,
    };
  }

  // Combine historical slope with planned/active/post-exercise GLUT4 glucose uptake
  const rawHourlySlope = hasActiveExercise
    ? baseSlopePerHour + activitySnackAdvice.additionalHourlySlopeMmol
    : baseSlopePerHour;
  const hourlySlopeMmol = parseFloat(Math.max(-6.0, Math.min(6.0, rawHourlySlope)).toFixed(2));

  const projectedAtHorizon = hasActiveExercise && activitySnackAdvice.projectedGlucoseWithActivity !== null
    ? activitySnackAdvice.projectedGlucoseWithActivity
    : parseFloat(Math.max(1.8, currentGlucose + hourlySlopeMmol * (horizonMinutes / 60)).toFixed(1));

  // Build projected trendline points (every 15 min up to horizonMinutes)
  const projectedPoints: HypoTrendAnalysisResult['projectedPoints'] = [];
  const stepMin = 15;
  for (let m = stepMin; m <= horizonMinutes; m += stepMin) {
    const tMs = latestMs + m * 60000;
    const val = parseFloat(Math.max(1.8, currentGlucose + hourlySlopeMmol * (m / 60)).toFixed(1));
    const d = new Date(tMs);
    projectedPoints.push({
      minuteOffsetFromLatest: m,
      timestampMs: tMs,
      timeLabel: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      projectedValue: val,
    });
  }

  // Case 1: Already in hypoglycemia
  if (currentGlucose < hypoThreshold) {
    const fastCarbs = Math.max(currentGlucose < 3.0 ? 20 : 15, activitySnackAdvice.fastCarbsGrams);
    const slowCarbs = activitySnackAdvice.slowCarbsGrams;
    const totalCarbs = fastCarbs + slowCarbs;
    return {
      hasEnoughData: true,
      riskLevel: 'current_hypo',
      currentGlucose,
      currentTimestamp: latest.timestamp,
      hourlySlopeMmol,
      projectedGlucoseAtHorizon: projectedAtHorizon,
      minutesToHypo: 0,
      predictedHypoTimeLabel: new Date(latestMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      hypoThreshold,
      horizonMinutes,
      recommendedFastCarbsGrams: fastCarbs,
      recommendedFastCarbsXE: parseFloat((fastCarbs / 10).toFixed(1)),
      recommendedSlowCarbsGrams: slowCarbs,
      recommendedTotalSnackCarbsGrams: totalCarbs,
      recommendedTotalSnackXE: parseFloat((totalCarbs / 12).toFixed(1)),
      activitySnackAdvice,
      summaryRu: `Гипогликемия сейчас: ${currentGlucose.toFixed(1)} ммоль/л (тренд ${hourlySlopeMmol > 0 ? '+' : ''}${hourlySlopeMmol} ммоль/л/ч)${hasActiveExercise ? ` • Активность: ${activitySnackAdvice.sessionName} (${activitySnackAdvice.phaseLabelRu})` : ''}`,
      summaryEn: `Active hypoglycemia: ${currentGlucose.toFixed(1)} mmol/L (trend ${hourlySlopeMmol > 0 ? '+' : ''}${hourlySlopeMmol} mmol/L/h)`,
      actionRu: hasActiveExercise
        ? activitySnackAdvice.snackAdviceRu
        : `Правило 15–15: примите ${fastCarbs} г быстрых углеводов (${(fastCarbs / 10).toFixed(1)} ХЕ) и перепроверьте сахар через 15 минут.`,
      actionEn: hasActiveExercise
        ? activitySnackAdvice.snackAdviceEn
        : `15-15 Rule: take ${fastCarbs}g fast carbs and recheck blood glucose in 15 minutes.`,
      projectedPoints,
    };
  }

  // Case 2: Downward trendline or planned/post-exercise activity predicts crossing below hypoThreshold
  if (
    hourlySlopeMmol <= -Math.abs(settings.minDropRateMmolPerHour) ||
    activitySnackAdvice.adjustedRiskLevel === 'imminent_hypo'
  ) {
    const effectiveDropRate = Math.max(0.5, Math.abs(hourlySlopeMmol));
    const deltaToHypo = Math.max(0.1, currentGlucose - hypoThreshold);
    const hoursToHypo = deltaToHypo / effectiveDropRate;
    const minutesToHypo = Math.max(1, Math.round(hoursToHypo * 60));

    if (
      minutesToHypo <= horizonMinutes ||
      projectedAtHorizon < hypoThreshold ||
      activitySnackAdvice.adjustedRiskLevel === 'imminent_hypo'
    ) {
      const hypoTimeMs = latestMs + minutesToHypo * 60000;
      const hypoTimeLabel = new Date(hypoTimeMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const defaultFast = Math.abs(hourlySlopeMmol) >= 2.0 || projectedAtHorizon < 3.2 ? 20 : 15;
      const fastCarbs = hasActiveExercise
        ? Math.max(10, activitySnackAdvice.fastCarbsGrams || defaultFast)
        : defaultFast;
      const slowCarbs = hasActiveExercise ? activitySnackAdvice.slowCarbsGrams : 0;
      const totalCarbs = fastCarbs + slowCarbs;

      return {
        hasEnoughData: true,
        riskLevel: 'imminent_hypo',
        currentGlucose,
        currentTimestamp: latest.timestamp,
        hourlySlopeMmol,
        projectedGlucoseAtHorizon: projectedAtHorizon,
        minutesToHypo,
        predictedHypoTimeLabel: hypoTimeLabel,
        hypoThreshold,
        horizonMinutes,
        recommendedFastCarbsGrams: fastCarbs,
        recommendedFastCarbsXE: parseFloat((fastCarbs / 10).toFixed(1)),
        recommendedSlowCarbsGrams: slowCarbs,
        recommendedTotalSnackCarbsGrams: totalCarbs,
        recommendedTotalSnackXE: parseFloat((totalCarbs / 12).toFixed(1)),
        activitySnackAdvice,
        summaryRu: hasActiveExercise
          ? `Риск гипогликемии через ~${minutesToHypo} мин (к ${hypoTimeLabel}) с учётом активности «${activitySnackAdvice.sessionName}» (${activitySnackAdvice.phaseLabelRu}): сахар снизится с ${currentGlucose.toFixed(1)} до ${projectedAtHorizon.toFixed(1)} ммоль/л (без активности: ${activitySnackAdvice.projectedGlucoseWithoutActivity?.toFixed(1)} ммоль/л)`
          : `Риск гипогликемии через ~${minutesToHypo} мин (к ${hypoTimeLabel}): при скорости ${hourlySlopeMmol} ммоль/л/ч сахар снизится с ${currentGlucose.toFixed(1)} до ${projectedAtHorizon.toFixed(1)} ммоль/л`,
        summaryEn: hasActiveExercise
          ? `Hypoglycemia risk in ~${minutesToHypo} min (by ${hypoTimeLabel}) with activity "${activitySnackAdvice.sessionName}" (${activitySnackAdvice.phaseLabelEn}): glucose projects from ${currentGlucose.toFixed(1)} to ${projectedAtHorizon.toFixed(1)} mmol/L`
          : `Hypoglycemia risk in ~${minutesToHypo} min (by ${hypoTimeLabel}): at ${hourlySlopeMmol} mmol/L/h glucose projects from ${currentGlucose.toFixed(1)} to ${projectedAtHorizon.toFixed(1)} mmol/L`,
        actionRu: hasActiveExercise
          ? activitySnackAdvice.snackAdviceRu
          : `Примите упреждающе ${fastCarbs} г быстрых углеводов (${(fastCarbs / 10).toFixed(1)} ХЕ), чтобы предотвратить падение ниже ${hypoThreshold.toFixed(1)} ммоль/л.`,
        actionEn: hasActiveExercise
          ? activitySnackAdvice.snackAdviceEn
          : `Take ${fastCarbs}g of fast-acting carbs preemptively to prevent dropping below ${hypoThreshold.toFixed(1)} mmol/L.`,
        projectedPoints,
      };
    }

    // Case 3: Early warning (approaching 4.4 mmol/L, steep drop, or pre/post-workout caution)
    if (
      projectedAtHorizon <= settings.earlyWarningMmol ||
      hourlySlopeMmol <= -1.5 ||
      activitySnackAdvice.adjustedRiskLevel === 'watch'
    ) {
      const fastCarbs = hasActiveExercise ? activitySnackAdvice.fastCarbsGrams : 10;
      const slowCarbs = hasActiveExercise ? activitySnackAdvice.slowCarbsGrams : 0;
      const totalCarbs = fastCarbs + slowCarbs || 10;
      return {
        hasEnoughData: true,
        riskLevel: 'watch',
        currentGlucose,
        currentTimestamp: latest.timestamp,
        hourlySlopeMmol,
        projectedGlucoseAtHorizon: projectedAtHorizon,
        minutesToHypo: minutesToHypo <= 180 ? minutesToHypo : null,
        predictedHypoTimeLabel: null,
        hypoThreshold,
        horizonMinutes,
        recommendedFastCarbsGrams: fastCarbs || 10,
        recommendedFastCarbsXE: parseFloat(((fastCarbs || 10) / 10).toFixed(1)),
        recommendedSlowCarbsGrams: slowCarbs,
        recommendedTotalSnackCarbsGrams: totalCarbs,
        recommendedTotalSnackXE: parseFloat((totalCarbs / 12).toFixed(1)),
        activitySnackAdvice,
        summaryRu: hasActiveExercise
          ? `Внимание (${activitySnackAdvice.sessionName} — ${activitySnackAdvice.phaseLabelRu}): прогноз через ${horizonMinutes} мин — ${projectedAtHorizon.toFixed(1)} ммоль/л (спад от нагрузки -${activitySnackAdvice.estimatedActivityDropMmol} ммоль/л)`
          : `Заметное снижение сахара (${hourlySlopeMmol} ммоль/л/ч): прогноз через ${horizonMinutes} мин — ${projectedAtHorizon.toFixed(1)} ммоль/л`,
        summaryEn: hasActiveExercise
          ? `Watch (${activitySnackAdvice.sessionName} — ${activitySnackAdvice.phaseLabelEn}): projected in ${horizonMinutes} min — ${projectedAtHorizon.toFixed(1)} mmol/L`
          : `Noticeable downward trend (${hourlySlopeMmol} mmol/L/h): projected in ${horizonMinutes} min — ${projectedAtHorizon.toFixed(1)} mmol/L`,
        actionRu: hasActiveExercise
          ? activitySnackAdvice.snackAdviceRu
          : 'Держите под рукой быстрые углеводы (10–15 г) и контролируйте динамику.',
        actionEn: hasActiveExercise
          ? activitySnackAdvice.snackAdviceEn
          : 'Keep fast-acting carbs (10-15g) handy and monitor your trend.',
        projectedPoints,
      };
    }
  }

  return {
    hasEnoughData: true,
    riskLevel: activitySnackAdvice.adjustedRiskLevel !== 'none' ? activitySnackAdvice.adjustedRiskLevel : 'none',
    currentGlucose,
    currentTimestamp: latest.timestamp,
    hourlySlopeMmol,
    projectedGlucoseAtHorizon: projectedAtHorizon,
    minutesToHypo: null,
    predictedHypoTimeLabel: null,
    hypoThreshold,
    horizonMinutes,
    recommendedFastCarbsGrams: activitySnackAdvice.fastCarbsGrams,
    recommendedFastCarbsXE: parseFloat((activitySnackAdvice.fastCarbsGrams / 10).toFixed(1)),
    recommendedSlowCarbsGrams: activitySnackAdvice.slowCarbsGrams,
    recommendedTotalSnackCarbsGrams: activitySnackAdvice.totalSnackCarbsGrams,
    recommendedTotalSnackXE: activitySnackAdvice.totalSnackXE,
    activitySnackAdvice,
    summaryRu: hasActiveExercise
      ? `Тренд с учётом активности «${activitySnackAdvice.sessionName}» (${activitySnackAdvice.phaseLabelRu}): прогноз через ${horizonMinutes} мин — ${projectedAtHorizon.toFixed(1)} ммоль/л (без нагрузки: ${activitySnackAdvice.projectedGlucoseWithoutActivity?.toFixed(1)} ммоль/л)`
      : `Линия тренда стабильна (${hourlySlopeMmol > 0 ? '+' : ''}${hourlySlopeMmol} ммоль/л/ч) • Прогноз через ${horizonMinutes} мин: ${projectedAtHorizon.toFixed(1)} ммоль/л`,
    summaryEn: hasActiveExercise
      ? `Trend with activity "${activitySnackAdvice.sessionName}" (${activitySnackAdvice.phaseLabelEn}): ${horizonMinutes}m projection is ${projectedAtHorizon.toFixed(1)} mmol/L`
      : `Trendline stable (${hourlySlopeMmol > 0 ? '+' : ''}${hourlySlopeMmol} mmol/L/h) • ${horizonMinutes}m projection: ${projectedAtHorizon.toFixed(1)} mmol/L`,
    actionRu: hasActiveExercise
      ? activitySnackAdvice.snackAdviceRu
      : 'Риск гипогликемии в ближайший час не прогнозируется.',
    actionEn: hasActiveExercise
      ? activitySnackAdvice.snackAdviceEn
      : 'No hypoglycemia risk predicted within the lookahead window.',
    projectedPoints,
  };
};

/**
 * Trigger predictive hypoglycemia notification (Web Push, System Notification, Audio, Server/Telegram).
 * Respects user settings and cooldown unless `force = true` (explicit user click).
 */
export const triggerHypoTrendNotification = async (
  analysis: HypoTrendAnalysisResult,
  options?: { force?: boolean; source?: string }
): Promise<{ sent: boolean; message: string }> => {
  const settings = loadHypoTrendSettings(analysis.hypoThreshold);
  const isForced = Boolean(options?.force);

  if (!isForced && !settings.enabled) {
    return { sent: false, message: 'Предиктивные уведомления отключены пользователем.' };
  }

  if (!isForced) {
    try {
      const lastRaw = localStorage.getItem(STORAGE_HYPO_TREND_LAST_ALERT_KEY);
      if (lastRaw) {
        const parsed = JSON.parse(lastRaw);
        const elapsedMin = (Date.now() - (parsed.timestamp || 0)) / 60000;
        if (elapsedMin < (settings.cooldownMinutes || 30) && parsed.latestReadingTs === analysis.currentTimestamp) {
          return { sent: false, message: 'Уведомление по данному тренду уже отправлено недавно.' };
        }
      }
    } catch {}
  }

  try {
    localStorage.setItem(
      STORAGE_HYPO_TREND_LAST_ALERT_KEY,
      JSON.stringify({
        timestamp: Date.now(),
        latestReadingTs: analysis.currentTimestamp,
        riskLevel: analysis.riskLevel,
      })
    );
  } catch {}

  if (settings.soundEnabled) {
    playHypoWarningSound();
  }

  if (settings.vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([400, 150, 400, 150, 500]);
    } catch {}
  }

  const title =
    analysis.riskLevel === 'current_hypo'
      ? `🚨 ГИПОГЛИКЕМИЯ: ${analysis.currentGlucose?.toFixed(1)} ммоль/л!`
      : `⚠️ Риск гипогликемии через ~${analysis.minutesToHypo ?? 30} мин!`;

  const body = `${analysis.summaryRu}. ${analysis.actionRu}`;

  // 1. Dispatch in-app event so UI banner/toast can display immediately
  if (settings.notifyViaInAppBanner || isForced) {
    window.dispatchEvent(
      new CustomEvent('diaba_hypo_trend_alert_triggered', {
        detail: {
          title,
          body,
          analysis,
          source: options?.source || 'chart_trendline',
          timestamp: Date.now(),
        },
      })
    );
  }

  // 2. Send Server Web Push & Telegram notification
  let serverPushSent = false;
  if (settings.notifyViaWebPush || settings.notifyViaTelegram || isForced) {
    const userId = getWebUserId();
    try {
      const res = await fetch('/api/push/hypo-trend-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          title,
          body,
          analysis,
          settings,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.pushSent) {
          serverPushSent = true;
        }
      }
    } catch {}
  }

  // 3. Local Browser / Service Worker Notification fallback ONLY IF server push was not sent
  if (!serverPushSent && (settings.notifyViaWebPush || isForced)) {
    const permGranted = await requestNotificationPermission();
    if (permGranted && typeof window !== 'undefined' && 'Notification' in window) {
      const pushData = {
        url: '/?tab=diary&quickGlucose=true',
        tab: 'diary',
        quickGlucose: true,
        hypoAlert: true,
      };
      let shownViaSw = false;
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, {
              body,
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
              tag: 'diaba_hypo_trend_alert',
              renotify: false,
              requireInteraction: true,
              vibrate: [400, 150, 400, 150, 500],
              data: pushData,
              actions: [{ action: 'open_app', title: '🩸 Внести замер СК' }],
            } as NotificationOptions);
            shownViaSw = true;
          }
        } catch {}
      }
      if (!shownViaSw) {
        try {
          new Notification(title, {
            body,
            icon: '/icons/icon-192.png',
            tag: 'diaba_hypo_trend_alert',
          });
        } catch {}
      }
    }
  }

  return {
    sent: true,
    message: 'Предиктивное уведомление о риске гипогликемии отправлено!',
  };
};

/**
 * Explicitly schedule a 15-minute recheck timer (Clinical 15-15 Rule) ONLY when user clicks the button.
 */
export const scheduleHypo15MinRecheckTimer = (currentGlucose?: number | null) => {
  return schedulePostprandialReminder({
    mealName: `Правило 15–15: проверка после быстрых углеводов${currentGlucose ? ` (СК был ${currentGlucose.toFixed(1)})` : ''}`,
    totalXE: 1.5,
    carbsGrams: 15,
    durationMinutes: 15,
    source: 'hypo_15_15_recheck',
  });
};
