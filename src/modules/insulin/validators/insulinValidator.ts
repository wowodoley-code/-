/**
 * DiabaAI — Clinical Safety & Medical Data Validators for Insulins
 * Strict enforcement against dosing confusion and unit/milliliter errors.
 */

export const MEDICAL_SAFETY_DISCLAIMER_RU =
  'Важно: информация и расчеты DiabaAI предназначены для ведения дневника и справочной поддержки. Они не заменяют консультацию врача и индивидуальный план лечения. Любые изменения доз инсулина должны согласовываться с лечащим врачом-эндокринологом.';

export const CLINICAL_LIMITS = {
  WARN_BOLUS_SINGLE_DOSE: 25,     // Единиц за 1 инъекцию (требует подтверждения)
  MAX_BOLUS_SINGLE_DOSE: 60,      // Критический лимит предупреждения
  WARN_BASAL_SINGLE_DOSE: 50,     // Единиц за 1 инъекцию
  MAX_BASAL_SINGLE_DOSE: 120,     // Критический лимит
  MAX_RECOMMENDED_IOB: 15,        // Предупреждение о высоком активном инсулине
};

export interface DoseValidationResult {
  isValid: boolean;
  error?: string;
  warning?: string;
  calculatedVolumeMl: number;
}

/**
 * Normalizes any concentration input (string, object with concentration, number, array, undefined, null)
 * to a standard string like 'U-100', 'U-200', 'U-300', 'U-40'.
 */
export function normalizeConcentration(input?: unknown): string {
  if (!input) return 'U-100';
  if (typeof input === 'string') return input;
  if (typeof input === 'number') return `U-${input}`;
  if (Array.isArray(input)) return input.length > 0 ? normalizeConcentration(input[0]) : 'U-100';
  if (typeof input === 'object' && input !== null) {
    if ('concentration' in input && (input as { concentration?: unknown }).concentration) {
      return normalizeConcentration((input as { concentration?: unknown }).concentration);
    }
  }
  return String(input);
}

/**
 * Calculates volume in milliliters from units and concentration string.
 * Example: 30 units of U-100 = 0.3 ml. 30 units of U-300 = 0.1 ml.
 */
export function calculateVolumeMl(units: number, concentrationInput: unknown = 'U-100'): number {
  if (!units || isNaN(units) || units <= 0) return 0;
  const concentrationStr = normalizeConcentration(concentrationInput);
  let unitsPerMl = 100;
  if (concentrationStr.includes('300')) unitsPerMl = 300;
  else if (concentrationStr.includes('200')) unitsPerMl = 200;
  else if (concentrationStr.includes('40')) unitsPerMl = 40;

  // Round to 3 decimal places (e.g. 0.060 ml)
  return Math.round((units / unitsPerMl) * 1000) / 1000;
}

/**
 * Validates an entered dose for safety, valid numbers, and clinical guardrails.
 */
export function validateInsulinDose(
  units: number | string,
  role: 'bolus' | 'basal' | 'correction' | 'mix',
  concentrationInput: unknown = 'U-100'
): DoseValidationResult {
  const num = typeof units === 'string' ? parseFloat(units.replace(',', '.')) : units;

  if (isNaN(num) || num <= 0) {
    return {
      isValid: false,
      error: 'Введите положительное число единиц инсулина',
      calculatedVolumeMl: 0,
    };
  }

  const calculatedVolumeMl = calculateVolumeMl(num, concentrationInput);

  if (role === 'bolus' || role === 'correction') {
    if (num > CLINICAL_LIMITS.MAX_BOLUS_SINGLE_DOSE) {
      return {
        isValid: false,
        error: `Внимание: доза болюса (${num} ЕД) превышает безопасный разовый лимит (${CLINICAL_LIMITS.MAX_BOLUS_SINGLE_DOSE} ЕД). Проверьте введенное число!`,
        calculatedVolumeMl,
      };
    }
    if (num > CLINICAL_LIMITS.WARN_BOLUS_SINGLE_DOSE) {
      return {
        isValid: true,
        warning: `Высокая разовая доза болюса (${num} ЕД = ${calculatedVolumeMl} мл). Убедитесь, что вы не перепутали единицы дозы с граммами углеводов или миллилитрами!`,
        calculatedVolumeMl,
      };
    }
  } else if (role === 'basal') {
    if (num > CLINICAL_LIMITS.MAX_BASAL_SINGLE_DOSE) {
      return {
        isValid: false,
        error: `Внимание: доза базала (${num} ЕД) превышает допустимый разовый порог (${CLINICAL_LIMITS.MAX_BASAL_SINGLE_DOSE} ЕД).`,
        calculatedVolumeMl,
      };
    }
    if (num > CLINICAL_LIMITS.WARN_BASAL_SINGLE_DOSE) {
      return {
        isValid: true,
        warning: `Высокая разовая доза длинного инсулина (${num} ЕД = ${calculatedVolumeMl} мл). Проверьте правильность введенного значения.`,
        calculatedVolumeMl,
      };
    }
  }

  return {
    isValid: true,
    calculatedVolumeMl,
  };
}
