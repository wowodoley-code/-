/**
 * DiabaAI — Active Insulin (IOB - Insulin on Board) Calculation Engine
 * Medically grounded pharmacodynamic decay curves with clinical safety disclaimers.
 */

import { InsulinCategory, ActiveInsulinIOB, ActiveDoseBreakdown } from '../types/insulin.types';
import { MEDICAL_SAFETY_DISCLAIMER_RU } from '../validators/insulinValidator';
import { getBolusKineticsKpis } from '../../../data/insulinReferenceDatabase';

export interface DoseInputForIOB {
  id: string;
  units: number;
  timestamp: string | number;
  tradeName?: string;
  category?: InsulinCategory;
  role?: 'bolus' | 'basal' | 'correction' | 'mix';
}

/**
 * Automatically infers insulin category from trade name.
 */
export function detectInsulinCategory(name?: string): InsulinCategory {
  if (!name) return 'rapid_acting';
  const clean = name.toLowerCase();
  if (
    clean.includes('фиасп') ||
    clean.includes('fiasp') ||
    clean.includes('люмджев') ||
    clean.includes('люмжев') ||
    clean.includes('lyumjev') ||
    clean.includes('ринфаст ник') ||
    clean.includes('ринфаст-ник') ||
    clean.includes('rinfast nik')
  ) {
    return 'ultra_rapid';
  }
  if (
    clean.includes('актрапид') ||
    clean.includes('actrapid') ||
    clean.includes('хумулин р') ||
    clean.includes('humulin r') ||
    clean.includes('ринсулин р') ||
    clean.includes('росинсулин р') ||
    clean.includes('генсулин р') ||
    clean.includes('биосулин р') ||
    clean.includes('инсуман рапид') ||
    clean.includes('insuman rapid') ||
    clean.includes('возулим-р') ||
    clean.includes('возулим р') ||
    clean.includes('wosulin-r') ||
    clean.includes('хумодар р') ||
    clean.includes('инсуран р') ||
    clean.includes('регуляр') ||
    clean.includes('regular')
  ) {
    return 'short_acting';
  }
  return 'rapid_acting';
}

/**
 * Extracts active bolus and correction doses from insulin logs.
 * Includes both meal boluses ('bolus') and correction doses ('correction' / ДПС).
 */
export function extractDosesForIOB(logs: Array<{
  id: string;
  type: string;
  units: number;
  timestamp: string | number;
  brand?: string;
  insulinName?: string;
}>): DoseInputForIOB[] {
  return (logs || [])
    .filter((log) => (log.type === 'bolus' || log.type === 'correction') && Number(log.units) > 0)
    .map((log) => {
      const tradeName = log.brand || log.insulinName || (log.type === 'correction' ? 'ДПС (Коррекция)' : 'Болюс');
      return {
        id: log.id,
        units: Number(log.units),
        timestamp: log.timestamp,
        tradeName,
        category: detectInsulinCategory(tradeName),
        role: (log.type === 'correction' ? 'correction' : 'bolus') as 'bolus' | 'correction',
      };
    });
}

/**
 * Clinical onset pause / lag phase duration before active glucose lowering begins:
 * - Ultra-rapid (Fiasp, Lyumjev): 10 min
 * - Regular short-acting (Actrapid, Humulin R): 30 min
 * - Rapid-acting analogs (NovoRapid, Humalog, Apidra): 15 min (standard pause)
 */
export function getOnsetPauseMinutesByCategory(category?: InsulinCategory): number {
  switch (category) {
    case 'ultra_rapid':
      return 10;
    case 'short_acting':
      return 30;
    case 'rapid_acting':
    default:
      return 15;
  }
}

/**
 * Standard pharmacodynamic active duration in minutes for bolus insulins:
 * - Ultra-rapid (Fiasp, Lyumjev): ~210 min (3.5 h)
 * - Rapid-acting (NovoRapid, Humalog, Apidra): ~270 min (4.5 h)
 * - Short-acting Regular (Actrapid, Humulin R): ~420 min (7.0 h)
 */
export function getDurationMinutesByCategory(category?: InsulinCategory): number {
  switch (category) {
    case 'ultra_rapid':
      return 210;
    case 'short_acting':
      return 420;
    case 'rapid_acting':
    default:
      return 270;
  }
}

/**
 * Bilinear / exponential approximation of active insulin decay with onset pause.
 * 
 * IMPORTANT: During onset pause (elapsedMinutes <= onsetPauseMinutes):
 * - Insulin is strictly in the absorption lag-phase.
 * - 0% consumed / 0% расход!
 * - 100% of injected dose remains in the subcutaneous depot / bloodstream.
 */
export function computeRemainingFraction(
  elapsedMinutes: number, 
  totalDurationMinutes: number,
  onsetPauseMinutes: number = 15
): { remainingFraction: number; isPause: boolean; pauseMinutesLeft: number } {
  if (elapsedMinutes <= 0) {
    return { remainingFraction: 1.0, isPause: true, pauseMinutesLeft: onsetPauseMinutes };
  }

  // DURING ONSET PAUSE: Exactly 100% active, 0% consumed!
  if (elapsedMinutes <= onsetPauseMinutes) {
    const pauseMinutesLeft = Math.max(0, onsetPauseMinutes - elapsedMinutes);
    return { remainingFraction: 1.0, isPause: true, pauseMinutesLeft };
  }

  if (elapsedMinutes >= totalDurationMinutes) {
    return { remainingFraction: 0.0, isPause: false, pauseMinutesLeft: 0 };
  }

  const activeElapsed = elapsedMinutes - onsetPauseMinutes;
  const activeDuration = Math.max(1, totalDurationMinutes - onsetPauseMinutes);
  const peakTime = activeDuration * 0.28;

  if (activeElapsed <= peakTime) {
    // Absorption peak phase
    const fraction = 1.0 - (0.15 * (activeElapsed / peakTime));
    return { remainingFraction: fraction, isPause: false, pauseMinutesLeft: 0 };
  } else {
    // Elimination phase
    const remainingTime = activeDuration - activeElapsed;
    const eliminationSpan = activeDuration - peakTime;
    const progress = Math.max(0, remainingTime / eliminationSpan);
    const fraction = 0.85 * Math.pow(progress, 1.4);
    return { remainingFraction: fraction, isPause: false, pauseMinutesLeft: 0 };
  }
}

/**
 * Reads stored accounting mode from localStorage or returns default 'tail_60m'
 */
export function getStoredBolusAccountingMode(): 'strict_3h' | 'tail_60m' {
  try {
    const saved = localStorage.getItem('diaba_bolus_accounting_mode');
    if (saved === 'strict_3h' || saved === 'strict_3_5h') return 'strict_3h';
    if (saved === 'tail_60m' || saved === 'tail_30m') return 'tail_60m';
  } catch {
    // Ignore in SSR/restricted environments
  }
  return 'tail_60m';
}

/**
 * Calculates current Active Insulin (IOB) across recent bolus doses.
 * Note: Basal doses are excluded from bolus IOB because basal insulin provides background coverage.
 * 
 * Complies with user preference from FoodXETracker:
 * - 'strict_3h': strictly 3 hours (180 min) from injection, no residual tail after 3 hours.
 * - 'tail_60m': 3 hours active glucose lowering (180 min) + 60 min residual tail (total 240 min).
 */
export function calculateActiveInsulin(
  doses: DoseInputForIOB[],
  referenceTimeMs: number = Date.now(),
  accountingMode?: 'strict_3h' | 'tail_60m',
  defaultBolusBrand?: string
): ActiveInsulinIOB {
  const effectiveMode = accountingMode || getStoredBolusAccountingMode();
  const isStrictMode = effectiveMode === 'strict_3h';
  
  // Dynamic IOB parameters from bolus database:
  const primaryBrand = doses.find(d => d.tradeName)?.tradeName || defaultBolusBrand || '';
  const bolusKpis = getBolusKineticsKpis(primaryBrand || undefined);
  const mainActiveMinutes = bolusKpis.activePhaseMinutes; // 180 min (3h) or 240 min (4h)
  const tailDurationMinutes = isStrictMode ? 0 : bolusKpis.residualActionMinutes; // 60 min or 120 min
  const totalWindowMinutes = mainActiveMinutes + tailDurationMinutes;

  const activeDoses: ActiveDoseBreakdown[] = [];
  let totalActiveUnits = 0;
  let maxRemainingMinutes = 0;
  let maxMainRemainingMinutes = 0;

  for (const dose of doses) {
    // Only count boluses and corrections
    if (dose.role && dose.role !== 'bolus' && dose.role !== 'correction') {
      continue;
    }

    const doseTimeMs = typeof dose.timestamp === 'number' ? dose.timestamp : new Date(dose.timestamp).getTime();
    if (isNaN(doseTimeMs)) continue;

    const elapsedMinutes = Math.max(0, Math.floor((referenceTimeMs - doseTimeMs) / (60 * 1000)));
    const onsetPauseMinutes = getOnsetPauseMinutesByCategory(dose.category);

    if (elapsedMinutes < totalWindowMinutes && dose.units > 0) {
      let remainingFraction = 0;
      let isPause = false;
      let pauseMinutesLeft = 0;
      let isTailPhase = false;
      let tailMinutesRemaining = 0;
      let mainPhaseRemainingMinutes = 0;

      if (elapsedMinutes <= onsetPauseMinutes) {
        // 1. Lag phase (Onset pause): 100% active, 0% consumed
        isPause = true;
        pauseMinutesLeft = Math.max(0, onsetPauseMinutes - elapsedMinutes);
        remainingFraction = 1.0;
        mainPhaseRemainingMinutes = Math.max(0, mainActiveMinutes - elapsedMinutes);
      } else if (elapsedMinutes < mainActiveMinutes) {
        // 2. Main active phase (strictly up to 3 hours / 180 min)
        mainPhaseRemainingMinutes = Math.max(0, mainActiveMinutes - elapsedMinutes);
        const activeElapsed = elapsedMinutes - onsetPauseMinutes;
        const activeDuration = Math.max(1, mainActiveMinutes - onsetPauseMinutes);
        const peakTime = activeDuration * 0.28;

        if (activeElapsed <= peakTime) {
          remainingFraction = 1.0 - (0.15 * (activeElapsed / peakTime));
        } else {
          const remainingTime = activeDuration - activeElapsed;
          const eliminationSpan = activeDuration - peakTime;
          const progress = Math.max(0, remainingTime / eliminationSpan);
          remainingFraction = 0.85 * Math.pow(progress, 1.4);
        }
      } else if (!isStrictMode && elapsedMinutes < totalWindowMinutes) {
        // 3. Residual tail phase (180m to 240m: 60 min soft tapering without peak)
        isTailPhase = true;
        remainingFraction = 0.0; // 0.0 active lowering units so it doesn't reduce next food bolus
        tailMinutesRemaining = Math.max(0, totalWindowMinutes - elapsedMinutes);
        mainPhaseRemainingMinutes = 0;
      }

      const remainingUnits = isTailPhase ? 0 : Math.round(dose.units * remainingFraction * 10) / 10;

      if (remainingUnits > 0.05 || (isTailPhase && tailMinutesRemaining > 0)) {
        if (!isTailPhase) {
          totalActiveUnits += remainingUnits;
        }

        const leftTotalMins = totalWindowMinutes - elapsedMinutes;
        if (leftTotalMins > maxRemainingMinutes) {
          maxRemainingMinutes = leftTotalMins;
        }

        const leftMainMins = Math.max(0, mainActiveMinutes - elapsedMinutes);
        if (leftMainMins > maxMainRemainingMinutes) {
          maxMainRemainingMinutes = leftMainMins;
        }

        activeDoses.push({
          doseId: dose.id,
          tradeName: dose.tradeName || 'Болюс',
          category: dose.category || 'rapid_acting',
          initialUnits: dose.units,
          activeUnits: remainingUnits,
          elapsedMinutes,
          totalDurationMinutes: totalWindowMinutes,
          mainActiveDurationMinutes: mainActiveMinutes,
          percentRemaining: isTailPhase ? 0 : Math.round(remainingFraction * 100),
          timestamp: new Date(doseTimeMs).toISOString(),
          isLagPhase: isPause,
          lagMinutesRemaining: pauseMinutesLeft,
          onsetPauseMinutes,
          isTailPhase,
          tailMinutesRemaining,
          mainPhaseRemainingMinutes,
        });
      }
    }
  }

  // Round total active units to 1 decimal place
  const roundedTotal = Math.round(totalActiveUnits * 10) / 10;

  // In strict_3h, completion is strictly when the 3-hour main phase ends
  // In tail_60m, estimated completion is the full window (4h), and main completion is the 3h active phase
  const estimatedCompletionTime = maxRemainingMinutes > 0
    ? new Date(referenceTimeMs + maxRemainingMinutes * 60 * 1000).toISOString()
    : null;
  const mainCompletionTime = maxMainRemainingMinutes > 0
    ? new Date(referenceTimeMs + maxMainRemainingMinutes * 60 * 1000).toISOString()
    : null;

  const totalInitialUnits = Math.round(activeDoses.reduce((acc, d) => acc + d.initialUnits, 0) * 10) / 10;
  const overallPercentRemaining = totalInitialUnits > 0
    ? Math.min(100, Math.max(0, Math.round((roundedTotal / totalInitialUnits) * 100)))
    : 0;

  // Residual tail status
  const isInResidualTail = !isStrictMode && activeDoses.length > 0 && activeDoses.every((d) => d.isTailPhase) && roundedTotal <= 0;
  const tailMinutesRemaining = isInResidualTail
    ? Math.max(...activeDoses.map((d) => d.tailMinutesRemaining || 0))
    : 0;

  // Determine current active clinical phase and whether pause is actively underway
  const dosesInPause = activeDoses.filter((d) => d.isLagPhase);
  const isPauseActive = dosesInPause.length > 0;
  const pauseMinutesRemaining = isPauseActive 
    ? Math.max(...dosesInPause.map((d) => d.lagMinutesRemaining || 0))
    : 0;

  let peakPhase: 'pause' | 'onset' | 'peak' | 'decay' | 'tail' | 'inactive' = 'inactive';
  if (isInResidualTail) {
    peakPhase = 'tail';
  } else if (roundedTotal > 0 && activeDoses.length > 0) {
    if (isPauseActive) {
      peakPhase = 'pause';
    } else {
      const minElapsed = Math.min(...activeDoses.map((d) => Math.max(0, d.elapsedMinutes - (d.onsetPauseMinutes || 15))));
      if (minElapsed <= 25) {
        peakPhase = 'onset';
      } else if (minElapsed <= 75) {
        peakPhase = 'peak';
      } else {
        peakPhase = 'decay';
      }
    }
  }

  const hasActiveBolus = roundedTotal > 0 || isInResidualTail;

  return {
    totalActiveUnits: roundedTotal,
    totalInitialUnits,
    overallPercentRemaining,
    peakPhase,
    isPauseActive,
    pauseMinutesRemaining,
    activeDoses,
    hasActiveBolus,
    maxRemainingDurationMinutes: isStrictMode ? maxMainRemainingMinutes : maxRemainingMinutes,
    mainActiveRemainingMinutes: maxMainRemainingMinutes,
    estimatedCompletionTimeIso: estimatedCompletionTime,
    mainCompletionTimeIso: mainCompletionTime,
    clinicalDisclaimer: MEDICAL_SAFETY_DISCLAIMER_RU,
    accountingMode: effectiveMode,
    isInResidualTail,
    tailMinutesRemaining,
    activePhaseMinutes: mainActiveMinutes,
    residualActionMinutes: bolusKpis.residualActionMinutes,
    activePhaseDisplayRu: bolusKpis.activePhaseDisplayRu,
    residualActionDisplayRu: bolusKpis.residualActionDisplayRu,
    bolusBrand: primaryBrand || bolusKpis.sourceBolusName,
  };
}
