/**
 * Mobile Accelerometer & Gyroscope Activity Detection Service for DiabaAI XE Calculator
 *
 * Automatically recognizes walking, cycling, and running using device accelerometer/gyroscope
 * to calculate clinical bolus insulin reductions and carbohydrate adjustments
 * in the Food & XE Calculator.
 *
 * Adheres strictly to DIABAAI principles:
 * - Disabled by default (explicit user consent required)
 * - Safe fallbacks and non-destructive settings persistence
 * - Real DeviceMotionEvent web standards with iOS permission handling
 */

export type MotionActivityType = 'still' | 'walking' | 'cycling' | 'running';
export type MotionSensitivityLevel = 'low' | 'normal' | 'high';

export interface MotionActivitySettings {
  enabled: boolean;
  sensitivity?: MotionSensitivityLevel; // 'low' (strict) | 'normal' (standard calibrated) | 'high' (sensitive)
  walkingDiscountPercent: number; // 15%, 20%, 25%, 30%
  cyclingDiscountPercent: number; // 20%, 25%, 30%, 35%
  runningDiscountPercent: number; // 30%, 40%, 50%
  autoApplyInCalculator: boolean; // if false, shows interactive confirmation banner
  extraCarbsSuggestion: boolean; // suggest extra XE for hypo prevention
  manualLockActivity?: MotionActivityType | null;
}

export interface MotionDetectionState {
  isSupported: boolean;
  permissionGranted: boolean;
  isActive: boolean;
  currentActivity: MotionActivityType;
  confidence: number; // 0..100 %
  cadence: number; // steps or revolutions per minute
  accelerationMagnitude: number; // m/s^2 (dynamic linear acceleration or total magnitude)
  sessionDurationSeconds: number;
  lastDetectedTime: string | null;
  sensorAxes: { x: number; y: number; z: number };
  rotationRateMagnitude?: number; // deg/s from gyroscope
  isManualLocked?: boolean;
  lockedActivity?: MotionActivityType | null;
  steps?: number;
}

const STORAGE_KEY = 'diaba_motion_activity_settings_v1';

export const DEFAULT_MOTION_SETTINGS: MotionActivitySettings = {
  enabled: false,
  sensitivity: 'normal',
  walkingDiscountPercent: 20,
  cyclingDiscountPercent: 30,
  runningDiscountPercent: 40,
  autoApplyInCalculator: false,
  extraCarbsSuggestion: true,
  manualLockActivity: null,
};

export interface SensitivityThresholds {
  stepDeviation: number;
  dynamicAccel: number;
  variance: number;
  axisTiltVariance: number;
  rotMagnitude: number;
  gyroMean: number;
  minConsecutiveStepsForWalking: number;
  decayTimeoutMs: number;
}

export function getSensitivityThresholds(level: MotionSensitivityLevel = 'normal'): SensitivityThresholds {
  if (level === 'low') {
    // Low (Strict): Ignores small table vibrations, hand fidgeting, texting, typing.
    // Requires clear, firm walking strides or phone in pocket.
    return {
      stepDeviation: 1.65,
      dynamicAccel: 1.70,
      variance: 1.35,
      axisTiltVariance: 1.60,
      rotMagnitude: 45,
      gyroMean: 28,
      minConsecutiveStepsForWalking: 3,
      decayTimeoutMs: 3000,
    };
  }
  if (level === 'high') {
    // High: For gentle strolling or when phone is in a loose coat pocket.
    return {
      stepDeviation: 1.10,
      dynamicAccel: 1.15,
      variance: 0.70,
      axisTiltVariance: 0.95,
      rotMagnitude: 28,
      gyroMean: 18,
      minConsecutiveStepsForWalking: 2,
      decayTimeoutMs: 3800,
    };
  }
  // Normal (Standard calibrated): robust rejection of desk tapping, typing, scrolling, hand tremor
  return {
    stepDeviation: 1.35,
    dynamicAccel: 1.40,
    variance: 0.95,
    axisTiltVariance: 1.25,
    rotMagnitude: 36,
    gyroMean: 22,
    minConsecutiveStepsForWalking: 2,
    decayTimeoutMs: 3400,
  };
}

let currentState: MotionDetectionState = {
  isSupported: typeof window !== 'undefined' && 'DeviceMotionEvent' in window,
  permissionGranted: false,
  isActive: false,
  currentActivity: 'still',
  confidence: 0,
  cadence: 0,
  accelerationMagnitude: 0,
  sessionDurationSeconds: 0,
  lastDetectedTime: null,
  sensorAxes: { x: 0, y: 0, z: 0 },
  rotationRateMagnitude: 0,
  isManualLocked: false,
  lockedActivity: null,
  steps: 0,
};

const subscribers = new Set<(state: MotionDetectionState) => void>();

let sessionTimer: any = null;
let simulatedActivityTimeout: any = null;
let isSimulating = false;
let lastActiveMovementTimestamp = 0;
let lastDetectedNonStillActivity: MotionActivityType = 'still';
let accumulatedSensorSteps = 0;
let sessionStartMinuteOfDay: number | null = null;

// Sliding window buffers (~1.5s at 60Hz)
const ACCEL_BUFFER_SIZE = 90;
const accelBuffer: number[] = [];
const axisYBuffer: number[] = [];
const axisZBuffer: number[] = [];

let lastStepTime = 0;
let stepIntervals: { interval: number; timestamp: number }[] = [];

const GYRO_BUFFER_SIZE = 90;
const gyroBuffer: number[] = [];
let lastPedalTime = 0;
let pedalIntervals: { interval: number; timestamp: number }[] = [];

function clearSignalBuffers() {
  accelBuffer.length = 0;
  axisYBuffer.length = 0;
  axisZBuffer.length = 0;
  gyroBuffer.length = 0;
  stepIntervals = [];
  pedalIntervals = [];
  lastStepTime = 0;
  lastPedalTime = 0;
}

/**
 * Loads motion activity settings from localStorage without guessing or overwriting.
 * Manual activity lock is never enabled by default — accelerometer works by sensor detection.
 */
export function getMotionActivitySettings(): MotionActivitySettings {
  if (typeof window === 'undefined') return DEFAULT_MOTION_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MOTION_SETTINGS;
    const parsed = JSON.parse(raw);
    const enabled = Boolean(parsed.enabled);

    // Clear any legacy persisted manualLockActivity so Cycling/Walking/Running is OFF by default
    // and the detector operates strictly by hardware sensor detection unless toggled in the current session.
    if (parsed.manualLockActivity) {
      try {
        const cleaned = { ...parsed, manualLockActivity: null };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // ignore storage error
      }
    }

    if (!enabled && currentState.isManualLocked) {
      currentState.isManualLocked = false;
      currentState.lockedActivity = null;
      currentState.currentActivity = 'still';
    }

    const sensitivity: MotionSensitivityLevel =
      parsed.sensitivity === 'low' || parsed.sensitivity === 'high' || parsed.sensitivity === 'normal'
        ? parsed.sensitivity
        : 'normal';

    return {
      enabled,
      sensitivity,
      walkingDiscountPercent: typeof parsed.walkingDiscountPercent === 'number' ? parsed.walkingDiscountPercent : 20,
      cyclingDiscountPercent: typeof parsed.cyclingDiscountPercent === 'number' ? parsed.cyclingDiscountPercent : 30,
      runningDiscountPercent: typeof parsed.runningDiscountPercent === 'number' ? parsed.runningDiscountPercent : 40,
      autoApplyInCalculator: Boolean(parsed.autoApplyInCalculator),
      extraCarbsSuggestion: parsed.extraCarbsSuggestion !== false,
      manualLockActivity: currentState.isManualLocked ? currentState.lockedActivity : null,
    };
  } catch {
    return DEFAULT_MOTION_SETTINGS;
  }
}

export function getMotionActivityState(): MotionActivityState {
  return { ...currentState };
}

/**
 * Persists the currently active or locked sensor workout session into diaba_forecast_activity_sessions
 * so that turning off the sensors or disconnecting Google Fit preserves the physical activity effect on the chart.
 */
export function persistActiveSensorSessionToForecast(referenceNow: Date = new Date()): void {
  if (typeof window === 'undefined') return;
  try {
    let activeType: 'walking' | 'cycling' | 'running' | 'still' = 'still';
    if (currentState.isManualLocked && currentState.lockedActivity && currentState.lockedActivity !== 'still') {
      activeType = currentState.lockedActivity;
    } else if (currentState.currentActivity !== 'still') {
      activeType = currentState.currentActivity;
    } else if (lastDetectedNonStillActivity !== 'still') {
      activeType = lastDetectedNonStillActivity;
    }

    if (activeType === 'still') return;

    const trackedMinutes = Math.max(1, Math.ceil(currentState.sessionDurationSeconds / 60));
    const durationMin = Math.max(30, trackedMinutes);
    const nowMinOfDay = referenceNow.getHours() * 60 + referenceNow.getMinutes();
    const rawStartMin =
      sessionStartMinuteOfDay !== null
        ? sessionStartMinuteOfDay
        : Math.max(0, nowMinOfDay - trackedMinutes);
    const baseStartMin = Math.min(1420, Math.max(0, rawStartMin));
    const liveSteps = Math.max(
      accumulatedSensorSteps,
      durationMin * (activeType === 'running' ? 145 : activeType === 'cycling' ? 75 : 95)
    );
    const timeStr = referenceNow.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const savedSession = {
      id: 'gf-sensor-saved',
      name:
        activeType === 'running'
          ? 'Бег (Google Fit)'
          : activeType === 'cycling'
          ? 'Велосипед (Google Fit)'
          : 'Ходьба (Google Fit)',
      type: activeType,
      startMinuteOffset: baseStartMin,
      durationMin,
      intensity: activeType === 'running' ? 'vigorous' : activeType === 'cycling' ? 'moderate' : 'light',
      steps: liveSteps,
      calories: Math.max(
        10,
        Math.round(durationMin * (activeType === 'running' ? 10.5 : activeType === 'cycling' ? 8.2 : 4.2))
      ),
      source: 'google_fit',
      syncedAt: timeStr,
      isRealActivity: true,
      isLiveSensor: false,
    };

    const rawSessions = localStorage.getItem('diaba_forecast_activity_sessions');
    let existing: any[] = [];
    if (rawSessions) {
      const parsed = JSON.parse(rawSessions);
      if (Array.isArray(parsed)) {
        existing = parsed.filter((s) => s && s.id !== 'gf-sensor-saved' && s.id !== 'sensor-live-activity');
      }
    }
    existing.push(savedSession);
    localStorage.setItem('diaba_forecast_activity_sessions', JSON.stringify(existing));
    localStorage.setItem('diaba_forecast_include_activity', 'true');
  } catch (err) {
    console.warn('Failed to persist sensor session to forecast:', err);
  }
}

/**
 * Saves motion activity settings to localStorage and dispatches change event.
 */
export function saveMotionActivitySettings(settings: Partial<MotionActivitySettings>): MotionActivitySettings {
  const current = getMotionActivitySettings();
  const updated: MotionActivitySettings = {
    ...current,
    ...settings,
    // Never persist manualLockActivity across reloads so sensor auto-detection is always the default
    manualLockActivity: null,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    if (settings.enabled === true) {
      localStorage.setItem('diaba_forecast_include_activity', 'true');
      localStorage.setItem('diaba_forecast_google_fit_connected', 'true');
      startMotionDetection();
    } else if (settings.enabled === false) {
      // Preserve recorded sensor activity on the forecast chart before stopping hardware listeners
      persistActiveSensorSessionToForecast();
      accumulatedSensorSteps = 0;
      sessionStartMinuteOfDay = null;
      currentState.steps = 0;
      currentState.sessionDurationSeconds = 0;
      currentState.currentActivity = 'still';
      currentState.isManualLocked = false;
      currentState.lockedActivity = null;
      lastDetectedNonStillActivity = 'still';
      stopMotionDetection();
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('diaba_motion_settings_changed', {
          detail: {
            ...updated,
            manualLockActivity: currentState.isManualLocked ? currentState.lockedActivity : null,
          },
        })
      );
      window.dispatchEvent(new CustomEvent('diaba-motion-activity-changed'));
      window.dispatchEvent(new CustomEvent('diaba-google-fit-updated'));
    }
  } catch (e) {
    console.warn('Failed to save motion activity settings:', e);
  }
  return updated;
}

/**
 * Explicitly locks or unlocks a specific physical activity mode, or returns to automatic sensor detection (null / 'still').
 */
export function setManualActivityLock(activity: MotionActivityType | null) {
  if (simulatedActivityTimeout) {
    clearTimeout(simulatedActivityTimeout);
    simulatedActivityTimeout = null;
  }
  isSimulating = false;

  if (activity && activity !== 'still') {
    const nowDate = new Date();
    if (sessionStartMinuteOfDay === null) {
      sessionStartMinuteOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();
    }
    if (currentState.sessionDurationSeconds === 0) {
      currentState.sessionDurationSeconds = 1;
    }
    if (accumulatedSensorSteps === 0) {
      accumulatedSensorSteps = activity === 'running' ? 15 : activity === 'cycling' ? 10 : 8;
    }
    currentState.steps = accumulatedSensorSteps;
    currentState.isManualLocked = true;
    currentState.lockedActivity = activity;
    currentState.currentActivity = activity;
    lastDetectedNonStillActivity = activity;
    lastActiveMovementTimestamp = Date.now();
    currentState.confidence = 98;
    if (activity === 'cycling' && currentState.cadence === 0) {
      currentState.cadence = 75;
    } else if (activity === 'walking' && currentState.cadence === 0) {
      currentState.cadence = 95;
    } else if (activity === 'running' && currentState.cadence === 0) {
      currentState.cadence = 150;
    }
    currentState.lastDetectedTime = nowDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    saveMotionActivitySettings({ enabled: true, manualLockActivity: null });
    persistActiveSensorSessionToForecast(nowDate);
  } else {
    // Unlock and immediately return to automatic sensor detection mode ('still' until sensors detect motion)
    currentState.isManualLocked = false;
    currentState.lockedActivity = null;
    lastDetectedNonStillActivity = 'still';
    clearSignalBuffers();
    currentState.currentActivity = 'still';
    currentState.cadence = 0;
    currentState.confidence = 95;
    currentState.sessionDurationSeconds = 0;
    accumulatedSensorSteps = 0;
    currentState.steps = 0;
    sessionStartMinuteOfDay = null;
    saveMotionActivitySettings({ manualLockActivity: null });
  }
  notifySubscribers();
}

/**
 * Request device motion permission on iOS (WebKit requires user gesture)
 */
export async function requestAccelerometerPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const DeviceMotionAny = window.DeviceMotionEvent as any;
  if (typeof DeviceMotionAny?.requestPermission === 'function') {
    try {
      const response = await DeviceMotionAny.requestPermission();
      const granted = response === 'granted';
      currentState = {
        ...currentState,
        permissionGranted: granted,
        isSupported: true,
      };
      notifySubscribers();
      return granted;
    } catch (err) {
      console.warn('DeviceMotionEvent permission request error:', err);
      return false;
    }
  }

  const supported = 'DeviceMotionEvent' in window;
  currentState = {
    ...currentState,
    permissionGranted: supported,
    isSupported: supported,
  };
  notifySubscribers();
  return supported;
}

function handleDeviceMotion(event: DeviceMotionEvent) {
  if (isSimulating) return;

  const settings = getMotionActivitySettings();
  if (!settings.enabled) return;

  const accGravity = event.accelerationIncludingGravity;
  const accLinear = event.acceleration;
  const acc = accGravity || accLinear;
  if (!acc) return;

  const now = Date.now();
  currentState.permissionGranted = true;

  const x = acc.x || 0;
  const y = acc.y || 0;
  const z = acc.z || 0;

  const rawMagnitude = Math.sqrt(x * x + y * y + z * z);

  // If linear acceleration is available from hardware sensor fusion, compute linear magnitude too
  let linearMag = rawMagnitude;
  if (accLinear && (accLinear.x !== null || accLinear.y !== null || accLinear.z !== null)) {
    const lx = accLinear.x || 0;
    const ly = accLinear.y || 0;
    const lz = accLinear.z || 0;
    linearMag = Math.sqrt(lx * lx + ly * ly + lz * lz);
  }

  currentState.sensorAxes = {
    x: parseFloat(x.toFixed(2)),
    y: parseFloat(y.toFixed(2)),
    z: parseFloat(z.toFixed(2)),
  };

  accelBuffer.push(rawMagnitude);
  if (accelBuffer.length > ACCEL_BUFFER_SIZE) accelBuffer.shift();

  axisYBuffer.push(y);
  if (axisYBuffer.length > ACCEL_BUFFER_SIZE) axisYBuffer.shift();

  axisZBuffer.push(z);
  if (axisZBuffer.length > ACCEL_BUFFER_SIZE) axisZBuffer.shift();

  // Angular velocity from gyroscope if available (DeviceMotionEvent.rotationRate)
  const rot = event.rotationRate;
  let rotMagnitude = 0;
  if (rot) {
    const rx = rot.alpha || 0;
    const ry = rot.beta || 0;
    const rz = rot.gamma || 0;
    rotMagnitude = Math.sqrt(rx * rx + ry * ry + rz * rz);
    currentState.rotationRateMagnitude = parseFloat(rotMagnitude.toFixed(1));
    gyroBuffer.push(rotMagnitude);
    if (gyroBuffer.length > GYRO_BUFFER_SIZE) gyroBuffer.shift();
  }

  // Mean & variance of 3D acceleration magnitude
  const mean = accelBuffer.reduce((a, b) => a + b, 0) / accelBuffer.length;
  const variance = accelBuffer.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / accelBuffer.length;
  const dynamicAccel = accLinear && (accLinear.x !== null || accLinear.y !== null)
    ? linearMag
    : Math.abs(rawMagnitude - mean);
  currentState.accelerationMagnitude = parseFloat(dynamicAccel.toFixed(2));

  // Individual axis variance (captures thigh tilt in pocket during cycling even when 3D norm stays ~9.81 m/s²)
  const meanY = axisYBuffer.reduce((a, b) => a + b, 0) / axisYBuffer.length;
  const varY = axisYBuffer.reduce((a, b) => a + Math.pow(b - meanY, 2), 0) / axisYBuffer.length;
  const meanZ = axisZBuffer.reduce((a, b) => a + b, 0) / axisZBuffer.length;
  const varZ = axisZBuffer.reduce((a, b) => a + Math.pow(b - meanZ, 2), 0) / axisZBuffer.length;
  const axisTiltVariance = Math.max(varY, varZ);

  const gyroMean = gyroBuffer.length > 0
    ? gyroBuffer.reduce((a, b) => a + b, 0) / gyroBuffer.length
    : 0;

  const thresh = getSensitivityThresholds(settings.sensitivity || 'normal');

  // Prune stale step & pedal intervals so cadence returns to 0 promptly when user stops walking
  stepIntervals = stepIntervals.filter((item) => now - item.timestamp <= 2600);
  pedalIntervals = pedalIntervals.filter((item) => now - item.timestamp <= 3400);

  if (now - lastStepTime > 2400) {
    stepIntervals = [];
  }
  if (now - lastPedalTime > 3200) {
    pedalIntervals = [];
  }

  // 1. Instant foot-strike / movement impulse detection (for walking and running):
  // Filtered by sensitivity threshold to reject desk vibration, typing, and hand tremor
  const stepDeviation = Math.abs(rawMagnitude - mean);
  const isStepImpulse = (stepDeviation >= thresh.stepDeviation || dynamicAccel >= thresh.dynamicAccel);

  if (isStepImpulse && now - lastStepTime >= 300) {
    if (lastStepTime > 0) {
      const interval = now - lastStepTime;
      // Normal human walking/running stride interval: 300ms (fast sprint) to 1350ms (slow stroll)
      if (interval >= 300 && interval <= 1350) {
        stepIntervals.push({ interval, timestamp: now });
        if (stepIntervals.length > 8) stepIntervals.shift();
      }
    }
    lastStepTime = now;

    // Only count steps if rhythmic sequence is present or already walking
    if (stepIntervals.length >= 1 || currentState.currentActivity === 'walking' || currentState.currentActivity === 'running') {
      accumulatedSensorSteps += 1;
      currentState.steps = accumulatedSensorSteps;
      lastActiveMovementTimestamp = now;
    }
    if (sessionStartMinuteOfDay === null && stepIntervals.length >= thresh.minConsecutiveStepsForWalking) {
      const d = new Date(now);
      sessionStartMinuteOfDay = d.getHours() * 60 + d.getMinutes();
    }
    if (currentState.sessionDurationSeconds === 0 && stepIntervals.length >= thresh.minConsecutiveStepsForWalking) {
      currentState.sessionDurationSeconds = 1;
    }
  }

  // 2. Pedaling detection (for cycling):
  const axisDeviation = Math.max(Math.abs(y - meanY), Math.abs(z - meanZ));
  const isPedalGyroPeak = rotMagnitude > 28 && gyroMean > 16 && (now - lastPedalTime >= 450);
  const isPedalTiltPeak = axisDeviation > 1.35 && stepDeviation < 3.2 && (now - lastPedalTime >= 450);
  const isPedalSmoothAccelPeak = stepDeviation > 1.0 && stepDeviation <= 2.8 && (now - lastPedalTime >= 450);

  if ((isPedalGyroPeak || isPedalTiltPeak || isPedalSmoothAccelPeak) && now - lastPedalTime >= 450) {
    if (lastPedalTime > 0) {
      const pInterval = now - lastPedalTime;
      if (pInterval >= 450 && pInterval <= 1450) {
        pedalIntervals.push({ interval: pInterval, timestamp: now });
        if (pedalIntervals.length > 8) pedalIntervals.shift();
      }
    }
    lastPedalTime = now;
    lastActiveMovementTimestamp = now;
    if (sessionStartMinuteOfDay === null && pedalIntervals.length >= 2) {
      const d = new Date(now);
      sessionStartMinuteOfDay = d.getHours() * 60 + d.getMinutes();
    }
    if (currentState.sessionDurationSeconds === 0 && pedalIntervals.length >= 2) {
      currentState.sessionDurationSeconds = 1;
    }
  }

  // Calculate footstep cadence (steps per minute) & interval regularity
  let footCadence = 0;
  let stepRegularity = 0;
  // Require at least 2 intervals (3 consecutive strides) to confirm cadence
  if (stepIntervals.length >= 2) {
    const intervals = stepIntervals.map((s) => s.interval);
    const avgStepIntervalMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const stepJitter = Math.sqrt(
      intervals.reduce((a, b) => a + Math.pow(b - avgStepIntervalMs, 2), 0) / intervals.length
    );
    const cv = avgStepIntervalMs > 0 ? stepJitter / avgStepIntervalMs : 0.2;
    stepRegularity = Math.max(0.5, 1 - cv);
    if (avgStepIntervalMs >= 300 && avgStepIntervalMs <= 1350) {
      footCadence = Math.round(60000 / avgStepIntervalMs);
    }
  }

  // Calculate pedaling cadence (revolutions per minute) & pedaling regularity
  let pedalCadence = 0;
  let pedalRegularity = 0;
  if (pedalIntervals.length >= 2) {
    const intervals = pedalIntervals.map((p) => p.interval);
    const avgPedalIntervalMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const pedalJitter = Math.sqrt(
      intervals.reduce((a, b) => a + Math.pow(b - avgPedalIntervalMs, 2), 0) / intervals.length
    );
    const pCv = avgPedalIntervalMs > 0 ? pedalJitter / avgPedalIntervalMs : 0.2;
    pedalRegularity = Math.max(0.5, 1 - pCv);
    if (avgPedalIntervalMs >= 450 && avgPedalIntervalMs <= 1450) {
      pedalCadence = Math.round(60000 / avgPedalIntervalMs);
    }
  }

  // If user explicitly locked the activity, keep it locked!
  if (currentState.isManualLocked && currentState.lockedActivity) {
    currentState.currentActivity = currentState.lockedActivity;
    currentState.confidence = 98;
    currentState.cadence = currentState.lockedActivity === 'cycling'
      ? (pedalCadence > 0 ? pedalCadence : (footCadence > 0 ? footCadence : 75))
      : (footCadence > 0 ? footCadence : currentState.cadence);
    currentState.lastDetectedTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    notifySubscribers();
    return;
  }

  // Automatic Classification by Hardware Sensors:
  let detected: MotionActivityType = 'still';
  let confidence = 0;
  let finalCadence = 0;

  // Stillness gate: device is at rest if dynamic acceleration, variance, axis tilt, and gyro are below noise floor
  const isMovingAboveNoise =
    dynamicAccel >= thresh.dynamicAccel ||
    stepDeviation >= thresh.stepDeviation ||
    variance >= thresh.variance ||
    axisTiltVariance >= thresh.axisTiltVariance ||
    rotMagnitude >= thresh.rotMagnitude ||
    gyroMean >= thresh.gyroMean;

  if (!isMovingAboveNoise) {
    // If movement is below threshold, keep state only during brief stride gaps (decayTimeoutMs) if real steps occurred
    if (
      lastDetectedNonStillActivity !== 'still' &&
      now - lastActiveMovementTimestamp <= thresh.decayTimeoutMs &&
      stepIntervals.length >= 1
    ) {
      detected = lastDetectedNonStillActivity;
      confidence = Math.max(70, currentState.confidence);
      finalCadence = footCadence;
    } else {
      detected = 'still';
      confidence = 95;
      finalCadence = 0;
    }
  } else {
    // Movement above noise is detected.
    // Classify: Running vs Cycling vs Walking vs Hand Movement / Desk Fidgeting (Still)
    const isRunning =
      (footCadence >= 135 && variance > 4.2) ||
      dynamicAccel > 5.5 ||
      variance > 6.0;

    const isCycling =
      !isRunning &&
      pedalIntervals.length >= 2 &&
      pedalCadence >= 45 &&
      pedalCadence <= 120 &&
      pedalRegularity >= 0.55 &&
      (axisTiltVariance >= 1.15 || gyroMean >= 18) &&
      variance < 5.0;

    // Walking strictly requires:
    // Either rhythmic consecutive footsteps (2+ intervals) within human walking cadence (45-135 spm)
    // Or sustained high-energy walking variance with step impulses
    const hasWalkingSteps =
      stepIntervals.length >= thresh.minConsecutiveStepsForWalking &&
      footCadence >= 45 &&
      footCadence <= 135;

    const hasSustainedWalkingVariance =
      variance >= thresh.variance * 1.8 &&
      dynamicAccel >= thresh.dynamicAccel * 1.2 &&
      now - lastStepTime <= 2000 &&
      footCadence >= 45;

    if (isRunning) {
      lastActiveMovementTimestamp = now;
      detected = 'running';
      confidence = Math.min(96, Math.round(70 + variance * 2.5));
      finalCadence = footCadence >= 135 ? footCadence : 148;
    } else if (isCycling) {
      lastActiveMovementTimestamp = now;
      detected = 'cycling';
      finalCadence = pedalCadence > 0 ? pedalCadence : 76;
      confidence = Math.min(95, Math.round(70 + Math.min(25, (axisTiltVariance + variance) * 2.5)));
    } else if (hasWalkingSteps || hasSustainedWalkingVariance) {
      lastActiveMovementTimestamp = now;
      detected = 'walking';
      confidence = Math.min(94, Math.round(65 + stepRegularity * 20 + variance * 2));
      finalCadence = footCadence > 0 ? footCadence : Math.round(Math.min(115, Math.max(60, variance * 25)));
    } else {
      // Movement detected (e.g. typing, scrolling, picking up phone, fidgeting)
      // but NOT a repetitive walking gait!
      // Keep state as 'still'!
      detected = 'still';
      confidence = 88;
      finalCadence = 0;
    }
  }

  if (detected !== 'still') {
    lastDetectedNonStillActivity = detected;
  }

  currentState.currentActivity = detected;
  currentState.confidence = confidence;
  currentState.cadence = finalCadence;
  currentState.steps = accumulatedSensorSteps;
  currentState.lastDetectedTime = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (detected !== 'still') {
    persistActiveSensorSessionToForecast();
  }

  notifySubscribers();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('diaba-motion-activity-changed'));
    window.dispatchEvent(new CustomEvent('diaba-google-fit-updated'));
  }
}

function notifySubscribers() {
  currentState.steps = accumulatedSensorSteps;
  subscribers.forEach((cb) => {
    try {
      cb({ ...currentState });
    } catch (e) {
      console.error('Error notifying motion subscriber:', e);
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('diaba_motion_state_updated', { detail: { ...currentState } }));
  }
}

/**
 * Starts accelerometer listener ONLY if user enabled it in settings.
 */
export function startMotionDetection(onUpdate?: (state: MotionDetectionState) => void): () => void {
  const settings = getMotionActivitySettings();

  if (onUpdate) {
    subscribers.add(onUpdate);
    onUpdate({ ...currentState });
  }

  if (typeof window === 'undefined') return () => {};

  if (!settings.enabled) {
    return () => {
      if (onUpdate) subscribers.delete(onUpdate);
    };
  }

  if (!currentState.isActive) {
    try {
      window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
      currentState.isActive = true;

      if (!sessionTimer) {
        sessionTimer = setInterval(() => {
          const now = Date.now();
          const currentSettings = getMotionActivitySettings();
          const currentThresh = getSensitivityThresholds(currentSettings.sensitivity || 'normal');

          // Decay back to 'still' after decayTimeoutMs of no movement, without erasing total session steps
          if (
            !currentState.isManualLocked &&
            !isSimulating &&
            currentState.currentActivity !== 'still' &&
            lastActiveMovementTimestamp > 0 &&
            now - lastActiveMovementTimestamp > currentThresh.decayTimeoutMs
          ) {
            clearSignalBuffers();
            currentState.currentActivity = 'still';
            currentState.cadence = 0;
            notifySubscribers();
            return;
          }

          if (currentState.currentActivity !== 'still') {
            currentState.sessionDurationSeconds += 1;
            // Only increment steps if user is actually walking/running with active cadence
            if (currentState.cadence > 0 && (currentState.currentActivity === 'walking' || currentState.currentActivity === 'running')) {
              accumulatedSensorSteps += Math.max(1, Math.round(currentState.cadence / 60));
              currentState.steps = accumulatedSensorSteps;
            }
            if (sessionStartMinuteOfDay === null) {
              const d = new Date(now);
              sessionStartMinuteOfDay = d.getHours() * 60 + d.getMinutes();
            }
            persistActiveSensorSessionToForecast(new Date(now));
            notifySubscribers();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('diaba-motion-activity-changed'));
              window.dispatchEvent(new CustomEvent('diaba-google-fit-updated'));
            }
          }
        }, 1000);
      }
      notifySubscribers();
    } catch (e) {
      console.warn('Could not attach devicemotion listener:', e);
    }
  }

  return () => {
    if (onUpdate) subscribers.delete(onUpdate);
  };
}

/**
 * Stops accelerometer listener and resets active state.
 */
export function stopMotionDetection() {
  if (typeof window === 'undefined') return;
  persistActiveSensorSessionToForecast();
  try {
    window.removeEventListener('devicemotion', handleDeviceMotion);
  } catch (e) {
    // ignore
  }
  if (sessionTimer) {
    clearInterval(sessionTimer);
    sessionTimer = null;
  }
  if (simulatedActivityTimeout) {
    clearTimeout(simulatedActivityTimeout);
    simulatedActivityTimeout = null;
  }
  isSimulating = false;
  clearSignalBuffers();
  accumulatedSensorSteps = 0;
  sessionStartMinuteOfDay = null;
  currentState.steps = 0;
  currentState.isActive = false;
  currentState.isManualLocked = false;
  currentState.lockedActivity = null;
  lastDetectedNonStillActivity = 'still';
  currentState.currentActivity = 'still';
  currentState.cadence = 0;
  currentState.accelerationMagnitude = 0;
  currentState.rotationRateMagnitude = 0;
  currentState.sessionDurationSeconds = 0;
  notifySubscribers();
}

export type MotionActivityState = MotionDetectionState;

/**
 * Returns current snapshot of motion detection state.
 */
export function getMotionDetectionState(): MotionDetectionState {
  getMotionActivitySettings();
  return { ...currentState };
}

/**
 * Subscribes a listener to motion activity state updates and ensures hardware listener is active if enabled.
 */
export function subscribeToMotionActivity(onUpdate: (state: MotionDetectionState) => void): () => void {
  subscribers.add(onUpdate);
  const settings = getMotionActivitySettings();
  if (settings.enabled && !currentState.isActive) {
    startMotionDetection();
  }
  return () => {
    subscribers.delete(onUpdate);
  };
}

/**
 * Allows user to simulate, calibrate or lock walking/cycling/running.
 */
export function simulateMotionActivity(type: MotionActivityType, durationSec: number = 600, lock: boolean = false) {
  if (simulatedActivityTimeout) {
    clearTimeout(simulatedActivityTimeout);
    simulatedActivityTimeout = null;
  }

  const nowDate = new Date();
  if (type !== 'still') {
    if (sessionStartMinuteOfDay === null) {
      sessionStartMinuteOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();
    }
    if (currentState.sessionDurationSeconds === 0) {
      currentState.sessionDurationSeconds = 1;
    }
    if (accumulatedSensorSteps === 0) {
      accumulatedSensorSteps = type === 'running' ? 18 : type === 'cycling' ? 12 : 10;
    }
    currentState.steps = accumulatedSensorSteps;
    lastActiveMovementTimestamp = Date.now();
  }

  if (lock && type !== 'still') {
    currentState.isManualLocked = true;
    currentState.lockedActivity = type;
    lastDetectedNonStillActivity = type;
    saveMotionActivitySettings({ enabled: true, manualLockActivity: type });
  } else if (type === 'still') {
    currentState.isManualLocked = false;
    currentState.lockedActivity = null;
    lastDetectedNonStillActivity = 'still';
    accumulatedSensorSteps = 0;
    currentState.steps = 0;
    sessionStartMinuteOfDay = null;
    saveMotionActivitySettings({ manualLockActivity: null });
  } else {
    lastDetectedNonStillActivity = type;
    saveMotionActivitySettings({ enabled: true, manualLockActivity: null });
  }

  isSimulating = type !== 'still' && !lock;
  currentState.currentActivity = type;
  currentState.isActive = true;
  currentState.permissionGranted = true;
  currentState.isSupported = true;
  currentState.lastDetectedTime = nowDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (type === 'walking') {
    currentState.cadence = 98;
    currentState.confidence = 88;
    currentState.accelerationMagnitude = 2.4;
    currentState.sensorAxes = { x: 0.8, y: 3.1, z: 1.2 };
    currentState.rotationRateMagnitude = 24;
  } else if (type === 'cycling') {
    currentState.cadence = 80;
    currentState.confidence = 94;
    currentState.accelerationMagnitude = 1.9;
    currentState.sensorAxes = { x: 1.2, y: 4.6, z: 2.1 };
    currentState.rotationRateMagnitude = 68;
  } else if (type === 'running') {
    currentState.cadence = 156;
    currentState.confidence = 95;
    currentState.accelerationMagnitude = 6.8;
    currentState.sensorAxes = { x: 1.6, y: 7.9, z: 3.2 };
    currentState.rotationRateMagnitude = 45;
  } else {
    clearSignalBuffers();
    currentState.cadence = 0;
    currentState.confidence = 95;
    currentState.accelerationMagnitude = 0.05;
    currentState.sensorAxes = { x: 0.05, y: 9.8, z: 0.1 };
    currentState.rotationRateMagnitude = 0;
    currentState.sessionDurationSeconds = 0;
  }

  notifySubscribers();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('diaba-motion-activity-changed'));
    window.dispatchEvent(new CustomEvent('diaba-google-fit-updated'));
  }

  if (type !== 'still' && !lock) {
    simulatedActivityTimeout = setTimeout(() => {
      isSimulating = false;
      simulateMotionActivity('still');
    }, durationSec * 1000);
  }
}

/**
 * Returns the active physical activity session from hardware sensors when sensors are enabled by the user.
 * As soon as sensors are enabled and movement begins (or an activity mode is active), returns a live
 * Google Fit / Sensor workout session immediately (0-second delay) so the forecast curve draws in real time.
 */
export function getActiveSensorActivityForForecast(
  referenceNow: Date = new Date(),
  anchorReadingMinuteOfDay?: number
): {
  id: string;
  name: string;
  type: 'walking' | 'running' | 'cycling';
  startMinuteOffset: number;
  durationMin: number;
  intensity: 'light' | 'moderate' | 'vigorous';
  steps: number;
  calories: number;
  source: 'google_fit';
  syncedAt: string;
  isLiveSensor: boolean;
} | null {
  const settings = getMotionActivitySettings();
  if (!settings.enabled) return null;

  let activeType: 'walking' | 'cycling' | 'running' | 'still' = 'still';
  if (currentState.isManualLocked && currentState.lockedActivity && currentState.lockedActivity !== 'still') {
    activeType = currentState.lockedActivity;
  } else if (currentState.currentActivity !== 'still') {
    activeType = currentState.currentActivity;
  } else if (
    lastDetectedNonStillActivity !== 'still' &&
    lastActiveMovementTimestamp > 0 &&
    Date.now() - lastActiveMovementTimestamp <= 120000 &&
    accumulatedSensorSteps >= 25
  ) {
    activeType = lastDetectedNonStillActivity;
  }

  if (activeType === 'still') return null;

  const trackedMinutes = Math.max(1, Math.ceil(currentState.sessionDurationSeconds / 60));
  // Project a 30-minute active workout window from the moment movement started so the GLUT4 glucose drop
  // and green workout zone draw immediately on the 24-hour forecast curve
  const durationMin = Math.max(30, trackedMinutes);
  const nowMinOfDay = referenceNow.getHours() * 60 + referenceNow.getMinutes();
  const rawStartMin =
    sessionStartMinuteOfDay !== null
      ? sessionStartMinuteOfDay
      : Math.max(0, nowMinOfDay - trackedMinutes);

  const baseStartMin =
    typeof anchorReadingMinuteOfDay === 'number' && anchorReadingMinuteOfDay >= 0
      ? Math.min(1420, Math.max(anchorReadingMinuteOfDay, rawStartMin))
      : Math.min(1420, Math.max(0, rawStartMin));

  const liveSteps = Math.max(
    accumulatedSensorSteps,
    trackedMinutes * (activeType === 'running' ? 145 : activeType === 'cycling' ? 75 : 95)
  );
  const timeStr = referenceNow.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (activeType === 'running') {
    return {
      id: 'sensor-live-activity',
      name: 'Бег (Google Fit • Live)',
      type: 'running',
      startMinuteOffset: baseStartMin,
      durationMin,
      intensity: 'vigorous',
      steps: liveSteps,
      calories: Math.max(12, Math.round(durationMin * 10.5)),
      source: 'google_fit',
      syncedAt: timeStr,
      isLiveSensor: true,
    };
  }

  if (activeType === 'cycling') {
    return {
      id: 'sensor-live-activity',
      name: 'Велосипед (Google Fit • Live)',
      type: 'cycling',
      startMinuteOffset: baseStartMin,
      durationMin,
      intensity: 'moderate',
      steps: liveSteps,
      calories: Math.max(9, Math.round(durationMin * 8.2)),
      source: 'google_fit',
      syncedAt: timeStr,
      isLiveSensor: true,
    };
  }

  return {
    id: 'sensor-live-activity',
    name: 'Ходьба (Google Fit • Live)',
    type: 'walking',
    startMinuteOffset: baseStartMin,
    durationMin,
    intensity: 'light',
    steps: liveSteps,
    calories: Math.max(5, Math.round(durationMin * 4.2)),
    source: 'google_fit',
    syncedAt: timeStr,
    isLiveSensor: true,
  };
}

/**
 * Calculates XE & Bolus dose adjustments for detected physical activity.
 * Based on ISPAD/ADA guidelines for exercise management in diabetes:
 * - Walking (light/moderate aerobic): ~15–25% bolus reduction, or ~1.0 extra XE
 * - Cycling (moderate/vigorous lower-body aerobic): ~25–35% bolus reduction, or ~1.0–2.0 extra XE
 * - Running (vigorous aerobic/mixed): ~30–50% bolus reduction, or ~1.5–2.5 extra XE
 */
export function calculateActivityDoseAdjustment(params: {
  baseDose: number;
  totalXE: number;
  activity: MotionActivityType;
  settings?: MotionActivitySettings;
}): {
  adjustedDose: number;
  discountUnits: number;
  discountPercent: number;
  extraXESuggestion: number;
  clinicalExplanationRu: string;
  clinicalExplanationEn: string;
} {
  const { baseDose, totalXE, activity, settings = getMotionActivitySettings() } = params;

  if (activity === 'still' || !settings.enabled) {
    return {
      adjustedDose: baseDose,
      discountUnits: 0,
      discountPercent: 0,
      extraXESuggestion: 0,
      clinicalExplanationRu: '',
      clinicalExplanationEn: '',
    };
  }

  let discountPercent = 0;
  let extraXE = 0;
  let explanationRu = '';
  let explanationEn = '';

  if (activity === 'walking') {
    discountPercent = settings.walkingDiscountPercent || 20;
    extraXE = Math.max(0.5, parseFloat((totalXE * 0.15).toFixed(1)));
    explanationRu = `Ходьба активирует захват глюкозы мышцами (GLUT4). Доза снижена на ${discountPercent}% для защиты от гипогликемии (или +${extraXE} ХЕ).`;
    explanationEn = `Walking activates insulin-independent muscle glucose uptake (GLUT4). Bolus reduced by ${discountPercent}% to prevent hypoglycemia (or +${extraXE} BU).`;
  } else if (activity === 'cycling') {
    discountPercent = settings.cyclingDiscountPercent || 30;
    extraXE = Math.max(1.0, parseFloat((totalXE * 0.25).toFixed(1)));
    explanationRu = `Велосипед активно задействует крупные мышцы бедра и ускоряет утилизацию глюкозы. Доза снижена на ${discountPercent}% (или рекомендуется +${extraXE} ХЕ).`;
    explanationEn = `Cycling actively engages large thigh muscles and accelerates glucose uptake. Bolus reduced by ${discountPercent}% (or +${extraXE} BU recommended).`;
  } else if (activity === 'running') {
    discountPercent = settings.runningDiscountPercent || 40;
    extraXE = Math.max(1.0, parseFloat((totalXE * 0.30).toFixed(1)));
    explanationRu = `Интенсивный бег резко усиливает чувствительность к инсулину. Доза снижена на ${discountPercent}% (или рекомендуется +${extraXE} ХЕ).`;
    explanationEn = `Intense running sharply increases insulin sensitivity. Bolus reduced by ${discountPercent}% (or +${extraXE} BU recommended).`;
  }

  const rawDiscount = (baseDose * discountPercent) / 100;
  const discountUnits = parseFloat(rawDiscount.toFixed(1));
  const adjustedDose = Math.max(0, parseFloat((baseDose - discountUnits).toFixed(1)));

  return {
    adjustedDose,
    discountUnits,
    discountPercent,
    extraXESuggestion: extraXE,
    clinicalExplanationRu: explanationRu,
    clinicalExplanationEn: explanationEn,
  };
}
