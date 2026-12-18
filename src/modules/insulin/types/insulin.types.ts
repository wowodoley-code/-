/**
 * DiabaAI — Clinical Safety & Medical Data Types for Insulins
 * Strict compliance with Endocrinology Guidelines & Pediatric/Adult Safety
 */

export type InsulinCategory =
  | 'ultra_rapid'           // Сверхбыстродействующий (Фиасп, Люмджев)
  | 'rapid_acting'          // Быстродействующий / Ультракороткий (НовоРапид, Хумалог, Апидра, РинЛиз, РинФаст)
  | 'short_acting'          // Короткого действия / Регуляр (Актрапид НМ, Хумулин Регуляр, Ринсулин Р)
  | 'intermediate_acting'   // Средней продолжительности / НПХ (Протафан НМ, Хумулин НПХ, Ринсулин НПХ)
  | 'long_acting'           // Длительного действия / Базальный (Лантус, Левемир, РинГлар, Басаглар)
  | 'ultra_long_acting'     // Сверхдлительного действия (Тресиба / Деглудек, Туджео U-300)
  | 'combination_premix';   // Комбинированный / Микс (НовоМикс 30, Хумалог Микс 25/50, Райзодег)

export type InjectionSite = 'abdomen' | 'arm' | 'thigh' | 'buttock' | 'other';

export interface InsulinReleaseForm {
  form: 'cartridge' | 'pen' | 'vial';
  formLabelRu: string; // e.g. "Шприц-ручка FlexPen 3 мл", "Картридж Penfill"
  volumeMl: number;    // e.g. 3.0 or 10.0
  totalUnits: number;  // e.g. 300 or 1000
}

export interface InsulinPharmacodynamics {
  onsetMinutesMin: number;
  onsetMinutesMax: number;
  onsetDisplay: string;         // e.g. "10–20 мин"
  peakHoursMin: number | null;  // null for peakless basals
  peakHoursMax: number | null;
  peakDisplay: string;          // e.g. "1–3 ч" or "Беспиковый"
  durationHoursMin: number;
  durationHoursMax: number;
  durationDisplay: string;      // e.g. "3–5 ч" or "До 24–42 ч"
  profileCurveType: 'flat' | 'sharp_peak' | 'dual_peak' | 'gradual';
  curveDescriptionRu: string;
}

export interface InsulinProduct {
  id: string;
  tradeName: string;            // e.g. "НовоРапид®"
  tradeNameRu: string;          // e.g. "НовоРапид"
  inn: string;                  // МНН, e.g. "Инсулин аспарт"
  innEn: string;                // e.g. "Insulin aspart"
  category: InsulinCategory;
  categoryLabelRu: string;
  manufacturer: string;         // e.g. "Novo Nordisk"
  country: string;              // e.g. "Дания"
  concentration: string;        // "U-100", "U-200", "U-300"
  unitsPerMl: number;           // 100, 200, 300
  releaseForms: InsulinReleaseForm[];
  compatibleDevices: string[];  // e.g. ["FlexPen", "Penfill", "Шприц U-100"]
  colorCode: string;            // HEX for branding / pen color recognition
  storageConditionsRu: string;  // Инструкция по хранению
  officialSources: Array<{
    name: string;
    registryCode?: string;
    url?: string;
  }>;
  pharmacodynamics: InsulinPharmacodynamics;
  descriptionRu: string;
  safetyNotesRu: string;
  isActive: boolean;
  isCustom?: boolean;
}

export interface UserInsulinProfile {
  id: string;
  userId: string;
  role: 'bolus' | 'basal' | 'mix';
  insulinProductId: string;
  tradeName: string;
  category: InsulinCategory;
  concentration: string;
  unitsPerMl: number;
  penStepUnits: 0.5 | 1.0;
  preferredDevice?: string;
  defaultDoseUnits?: number;
  preferredSites?: InjectionSite[];
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InsulinDoseRecord {
  id: string;
  userId: string;
  timestamp: string;
  insulinProductId: string;
  tradeName: string;
  category: InsulinCategory;
  role: 'bolus' | 'basal' | 'correction' | 'mix';
  units: number;
  concentration: string;
  calculatedVolumeMl: number;
  injectionSite?: InjectionSite;
  preInjectionGlucose?: number;
  targetGlucose?: number;
  linkedMealId?: string;
  linkedFoodText?: string;
  notes?: string;
  calculatedAt?: string;
}

export interface ActiveDoseBreakdown {
  doseId: string;
  tradeName: string;
  category: InsulinCategory;
  initialUnits: number;
  activeUnits: number;
  elapsedMinutes: number;
  totalDurationMinutes: number;
  percentRemaining: number;
  timestamp: string;
  isLagPhase?: boolean;
  lagMinutesRemaining?: number;
  onsetPauseMinutes?: number;
  isTailPhase?: boolean;
  tailMinutesRemaining?: number;
  mainPhaseRemainingMinutes?: number;
  mainActiveDurationMinutes?: number;
}

export interface ActiveInsulinIOB {
  totalActiveUnits: number;
  totalInitialUnits?: number;
  overallPercentRemaining?: number;
  peakPhase?: 'pause' | 'onset' | 'peak' | 'decay' | 'tail' | 'inactive';
  isPauseActive?: boolean;
  pauseMinutesRemaining?: number;
  activeDoses: ActiveDoseBreakdown[];
  hasActiveBolus: boolean;
  maxRemainingDurationMinutes: number;
  estimatedCompletionTimeIso: string | null;
  mainCompletionTimeIso?: string | null;
  clinicalDisclaimer: string;
  accountingMode?: 'strict_3h' | 'tail_60m';
  isInResidualTail?: boolean;
  tailMinutesRemaining?: number;
  mainActiveRemainingMinutes?: number;
  activePhaseMinutes?: number;
  residualActionMinutes?: number;
  activePhaseDisplayRu?: string;
  residualActionDisplayRu?: string;
  bolusBrand?: string;
}

export interface BolusCalculationResult {
  foodBolusUnits: number;
  correctionBolusUnits: number;
  activeInsulinDeductionUnits: number;
  totalCalculatedUnits: number;
  recommendedRoundedUnits: number;
  calculatedVolumeMl: number;
  parametersUsed: {
    carbsGrams: number;
    xe: number;
    currentGlucose?: number;
    targetGlucose?: number;
    icr: number;
    isf: number;
    activeInsulinUnits: number;
    penStep: number;
  };
  warningNotes: string[];
  clinicalDisclaimer: string;
}
