/**
 * DiabaAI — Bolus & Correction Calculation Service
 * Fully transparent, compliant with Endocrinology guidelines and clinical safety rules.
 * Never prescribes or injects autonomously — returns clear formula steps for user review.
 */

import { BolusCalculationResult } from '../types/insulin.types';
import { MEDICAL_SAFETY_DISCLAIMER_RU, calculateVolumeMl, CLINICAL_LIMITS } from '../validators/insulinValidator';

export interface BolusCalculationInput {
  carbsGrams: number;
  currentGlucose?: number;
  targetGlucose?: number;
  icr: number;               // Углеводный коэффициент (ЕД на 1 ХЕ = 12г или ЕД на 10-12г)
  isf: number;               // Фактор чувствительности к инсулину (ммоль/л на 1 ЕД)
  activeInsulinUnits?: number; // IOB
  penStep?: 0.5 | 1.0;
  concentrationStr?: string; // e.g. "U-100"
}

export function calculateRecommendedBolus(input: BolusCalculationInput): BolusCalculationResult {
  const {
    carbsGrams = 0,
    currentGlucose,
    targetGlucose = 6.0,
    icr = 1.2,
    isf = 1.8,
    activeInsulinUnits = 0,
    penStep = 0.5,
    concentrationStr = 'U-100',
  } = input;

  const xe = Math.round((carbsGrams / 12) * 10) / 10;
  const warnings: string[] = [];

  // 1. Food Bolus Calculation: XE * ICR
  // If ICR is given as units per 1 XE (12g):
  const foodBolusRaw = xe * icr;
  const foodBolusUnits = Math.round(foodBolusRaw * 100) / 100;

  // 2. Correction Bolus Calculation: (Current Glucose - Target Glucose) / ISF
  let correctionBolusRaw = 0;
  if (currentGlucose !== undefined && currentGlucose > 0 && isf > 0) {
    if (currentGlucose < 3.9) {
      warnings.push(`⚠️ Внимание: Глюкоза ${currentGlucose} ммоль/л — признак гипогликемии! Сначала примите быстрые углеводы (1–1.5 ХЕ: сок, сахар).`);
    } else if (currentGlucose > 13.0) {
      warnings.push(`⚠️ Внимание: Высокая гликемия (${currentGlucose} ммоль/л). Проверьте наличие кетонов в моче/крови при повторных показателях.`);
    }
    const diff = currentGlucose - targetGlucose;
    correctionBolusRaw = diff / isf;
  }
  const correctionBolusUnits = Math.round(correctionBolusRaw * 100) / 100;

  // 3. IOB Deduction:
  // Standard medical practice: active insulin reduces the CORRECTION bolus first so that food coverage isn't dangerously stripped.
  let netCorrection = correctionBolusRaw;
  let activeInsulinDeduction = 0;

  if (activeInsulinUnits > 0) {
    if (correctionBolusRaw > 0) {
      activeInsulinDeduction = Math.min(correctionBolusRaw, activeInsulinUnits);
      netCorrection = Math.max(0, correctionBolusRaw - activeInsulinUnits);
    } else {
      // If glucose is normal/low, active insulin may still reduce food bolus if user is at risk of stacking
      warnings.push(`ℹ️ У вас еще активно ${activeInsulinUnits} ЕД ранее введенного инсулина (IOB).`);
    }
  }

  // Total raw bolus
  let totalRaw = foodBolusUnits + netCorrection;
  if (totalRaw < 0) totalRaw = 0;

  // Step rounding (e.g. 0.5 or 1.0 unit pen step)
  const step = penStep || 0.5;
  const recommendedRoundedUnits = Math.round(totalRaw / step) * step;

  if (recommendedRoundedUnits > CLINICAL_LIMITS.WARN_BOLUS_SINGLE_DOSE) {
    warnings.push(`⚠️ Расчетная доза (${recommendedRoundedUnits} ЕД) превышает 25 ЕД. Рекомендуется перепроверить количество углеводов.`);
  }

  const calculatedVolumeMl = calculateVolumeMl(recommendedRoundedUnits, concentrationStr);

  return {
    foodBolusUnits,
    correctionBolusUnits,
    activeInsulinDeductionUnits: Math.round(activeInsulinDeduction * 10) / 10,
    totalCalculatedUnits: Math.round(totalRaw * 10) / 10,
    recommendedRoundedUnits,
    calculatedVolumeMl,
    parametersUsed: {
      carbsGrams,
      xe,
      currentGlucose,
      targetGlucose,
      icr,
      isf,
      activeInsulinUnits,
      penStep: step,
    },
    warningNotes: warnings,
    clinicalDisclaimer: MEDICAL_SAFETY_DISCLAIMER_RU,
  };
}
