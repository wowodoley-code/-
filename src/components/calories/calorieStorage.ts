import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  WaterRecord,
  SportActivityLog,
  PhysicalActivityLevel,
  WeightGoalType,
} from '../../types';

export const STORAGE_CALORIE_GOAL_KEY = 'diaba_calorie_goal_v1';
export const STORAGE_MEALS_KEY = 'diaba_calorie_meals_v1';
export const STORAGE_WEIGHTS_KEY = 'diaba_calorie_weights_v1';
export const STORAGE_WATER_KEY = 'diaba_calorie_water_v1';
export const STORAGE_ACTIVITIES_KEY = 'diaba_calorie_sport_activities_v1';

// Strict cutoff date as per system instructions: ignore any data before 2026-07-30
export const MIN_DATA_DATE = '2026-07-30';

export const isDateValidAfterCutoff = (dateStr: string): boolean => {
  if (!dateStr) return false;
  return dateStr >= MIN_DATA_DATE;
};

// Mifflin - St Jeor Formula for BMR
export const calculateBMR = (
  weightKg: number,
  heightCm: number,
  ageYears: number,
  isMale: boolean = true
): number => {
  if (isMale) {
    return Math.round(10 * weightKg + 6.25 * heightCm - 5 * ageYears + 5);
  }
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * ageYears - 161);
};

export const ACTIVITY_MULTIPLIERS: Record<PhysicalActivityLevel, { multiplier: number; label: string; desc: string }> = {
  sedentary: { multiplier: 1.2, label: 'Минимальная (сидячий образ)', desc: 'Малоподвижный образ жизни, работа за столом' },
  light: { multiplier: 1.375, label: 'Легкая (1-3 тренировки в неделю)', desc: 'Легкие пробежки, зарядка, прогулки' },
  moderate: { multiplier: 1.55, label: 'Умеренная (3-5 тренировок в неделю)', desc: 'Регулярный фитнес, активные занятия' },
  active: { multiplier: 1.725, label: 'Высокая (6-7 тренировок в неделю)', desc: 'Интенсивные тренировки почти каждый день' },
  very_active: { multiplier: 1.9, label: 'Очень высокая (спортсмены / физ. труд)', desc: 'Тяжелый физический труд или двойные тренировки' },
};

export const calculateTDEE = (bmr: number, activityLevel: PhysicalActivityLevel): number => {
  const mult = ACTIVITY_MULTIPLIERS[activityLevel]?.multiplier || 1.375;
  return Math.round(bmr * mult);
};

export const calculateMacroGoals = (
  tdee: number,
  goalType: WeightGoalType,
  weightKg: number
): {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbsGrams: number;
  targetFiberGrams: number;
  targetXE: number;
  targetWaterMl: number;
} => {
  let targetCalories = tdee;
  if (goalType === 'lose') {
    // Healthy 15-20% deficit
    targetCalories = Math.max(1200, Math.round(tdee * 0.82));
  } else if (goalType === 'gain') {
    // 10-15% surplus
    targetCalories = Math.round(tdee * 1.12);
  }

  // Protein: 1.2 - 1.6 g per kg of bodyweight
  const targetProteinGrams = Math.round(weightKg * (goalType === 'lose' ? 1.5 : 1.3));
  const proteinKcal = targetProteinGrams * 4;

  // Fats: ~28-30% of total calories (0.8 - 1.0 g per kg)
  const fatKcal = targetCalories * 0.28;
  const targetFatGrams = Math.round(fatKcal / 9);

  // Carbs: Remaining calories
  const remainingKcalForCarbs = Math.max(0, targetCalories - proteinKcal - fatKcal);
  const targetCarbsGrams = Math.round(remainingKcalForCarbs / 4);

  // Standard 1 XE = 12g carbohydrates
  const targetXE = Number((targetCarbsGrams / 12).toFixed(1));

  // Fiber: ~14g per 1000 kcal
  const targetFiberGrams = Math.round((targetCalories / 1000) * 14);

  // Water: ~30-35 ml per kg
  const targetWaterMl = Math.round(weightKg * 33);

  return {
    targetCalories,
    targetProteinGrams,
    targetFatGrams,
    targetCarbsGrams,
    targetFiberGrams,
    targetXE,
    targetWaterMl,
  };
};

export const getDefaultCalorieGoal = (): CalorieGoal => {
  const bmr = calculateBMR(78.4, 178, 36, true);
  const tdee = calculateTDEE(bmr, 'light');
  const macros = calculateMacroGoals(tdee, 'lose', 78.4);

  return {
    targetCalories: macros.targetCalories,
    targetProteinGrams: macros.targetProteinGrams,
    targetFatGrams: macros.targetFatGrams,
    targetCarbsGrams: macros.targetCarbsGrams,
    targetFiberGrams: macros.targetFiberGrams,
    targetXE: macros.targetXE,
    targetWaterMl: macros.targetWaterMl,
    goalType: 'lose',
    activityLevel: 'light',
    bmr,
    tdee,
    startWeightKg: 80.0,
    currentWeightKg: 78.4,
    targetWeightKg: 74.0,
    customTarget: false,
    updatedAt: new Date().toISOString(),
  };
};

export const loadCalorieGoal = (): CalorieGoal => {
  try {
    const raw = localStorage.getItem(STORAGE_CALORIE_GOAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.targetCalories) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load calorie goal:', e);
  }
  return getDefaultCalorieGoal();
};

export const saveCalorieGoal = (goal: CalorieGoal): void => {
  try {
    localStorage.setItem(STORAGE_CALORIE_GOAL_KEY, JSON.stringify(goal));
  } catch (e) {
    console.warn('Failed to save calorie goal:', e);
  }
};

// Clean purge of any legacy demo seeds
const DEMO_RECORD_IDS = new Set([
  'w_1', 'w_2', 'w_3', 'w_4', 'w_5', 'w_6',
  'meal_1', 'meal_2', 'meal_3',
  'wat_1', 'wat_2', 'wat_3', 'wat_4',
  'act_1'
]);

export const loadWeightRecords = (): WeightRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_WEIGHTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Strict cutoff filter: >= 2026-07-30 and exclude legacy demo IDs
        const valid = parsed.filter(w => isDateValidAfterCutoff(w.date || w.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(w.id));
        return valid.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      }
    }
  } catch (e) {
    console.warn('Failed to load weights:', e);
  }
  return [];
};

export const saveWeightRecords = (records: WeightRecord[]): void => {
  try {
    const valid = records.filter(w => isDateValidAfterCutoff(w.date || w.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(w.id));
    localStorage.setItem(STORAGE_WEIGHTS_KEY, JSON.stringify(valid));
  } catch (e) {
    console.warn('Failed to save weights:', e);
  }
};

const getTodayDateString = (): string => {
  const d = new Date();
  const year = Math.max(d.getFullYear(), 2026);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const loadMealRecords = (): MealRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_MEALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(m => isDateValidAfterCutoff(m.date || m.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(m.id));
        return valid.sort((a, b) => new Date(b.timestamp || b.date).getTime() - new Date(a.timestamp || a.date).getTime());
      }
    }
  } catch (e) {
    console.warn('Failed to load meals:', e);
  }
  return [];
};

export const saveMealRecords = (meals: MealRecord[]): void => {
  try {
    const valid = meals.filter(m => isDateValidAfterCutoff(m.date || m.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(m.id));
    localStorage.setItem(STORAGE_MEALS_KEY, JSON.stringify(valid));
  } catch (e) {
    console.warn('Failed to save meals:', e);
  }
};

export const loadWaterRecords = (): WaterRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_WATER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(w => isDateValidAfterCutoff(w.date || w.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(w.id));
        return valid;
      }
    }
  } catch (e) {
    console.warn('Failed to load water records:', e);
  }
  return [];
};

export const saveWaterRecords = (records: WaterRecord[]): void => {
  try {
    const valid = records.filter(w => isDateValidAfterCutoff(w.date || w.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(w.id));
    localStorage.setItem(STORAGE_WATER_KEY, JSON.stringify(valid));
  } catch (e) {
    console.warn('Failed to save water records:', e);
  }
};

export const saveMealRecord = (meal: MealRecord): MealRecord[] => {
  const current = loadMealRecords();
  const existingIdx = current.findIndex(m => m.id === meal.id);
  let updated: MealRecord[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = meal;
  } else {
    updated = [meal, ...current];
  }
  saveMealRecords(updated);
  return updated;
};

export const deleteMealRecord = (mealId: string): MealRecord[] => {
  const current = loadMealRecords();
  const updated = current.filter(m => m.id !== mealId);
  saveMealRecords(updated);
  return updated;
};

export const saveWeightRecord = (record: WeightRecord): WeightRecord[] => {
  const current = loadWeightRecords();
  const existingIdx = current.findIndex(w => w.id === record.id || w.date === record.date);
  let updated: WeightRecord[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = { ...updated[existingIdx], ...record };
  } else {
    updated = [record, ...current];
  }
  updated.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  saveWeightRecords(updated);
  return updated;
};

export const deleteWeightRecord = (recordId: string): WeightRecord[] => {
  const current = loadWeightRecords();
  const updated = current.filter(w => w.id !== recordId);
  saveWeightRecords(updated);
  return updated;
};

export const loadTodayWater = (): number => {
  const records = loadWaterRecords();
  const today = getTodayDateString();
  return records
    .filter(r => (r.date || r.timestamp?.slice(0, 10)) === today)
    .reduce((sum, r) => sum + (r.amountMl || 0), 0);
};

export const deleteWaterRecord = (recordId: string): WaterRecord[] => {
  const records = loadWaterRecords();
  const updated = records.filter(r => r.id !== recordId);
  saveWaterRecords(updated);
  return updated;
};

export const addWaterMl = (amountMl: number, customTime?: string): number => {
  const records = loadWaterRecords();
  const today = getTodayDateString();
  const newRecord: WaterRecord = {
    id: `wat_${Date.now()}`,
    date: today,
    timestamp: customTime ? `${today}T${customTime}:00.000Z` : new Date().toISOString(),
    amountMl,
  };
  const updated = [...records, newRecord];
  saveWaterRecords(updated);
  return loadTodayWater();
};

export const loadSportActivities = (): SportActivityLog[] => {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVITIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(a => isDateValidAfterCutoff(a.date || a.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(a.id));
        return valid.sort((a, b) => new Date(b.timestamp || b.date).getTime() - new Date(a.timestamp || a.date).getTime());
      }
    }
  } catch (e) {
    console.warn('Failed to load sport activities:', e);
  }
  return [];
};

export const saveSportActivities = (activities: SportActivityLog[]): void => {
  try {
    const valid = activities.filter(a => isDateValidAfterCutoff(a.date || a.timestamp?.slice(0, 10)) && !DEMO_RECORD_IDS.has(a.id));
    localStorage.setItem(STORAGE_ACTIVITIES_KEY, JSON.stringify(valid));
  } catch (e) {
    console.warn('Failed to save sport activities:', e);
  }
};

export const saveSportActivity = (activity: SportActivityLog): SportActivityLog[] => {
  const current = loadSportActivities();
  const existingIdx = current.findIndex(a => a.id === activity.id);
  let updated: SportActivityLog[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = activity;
  } else {
    updated = [activity, ...current];
  }
  saveSportActivities(updated);
  return updated;
};

export const deleteSportActivity = (activityId: string): SportActivityLog[] => {
  const current = loadSportActivities();
  const updated = current.filter(a => a.id !== activityId);
  saveSportActivities(updated);
  return updated;
};

export const loadTodayActivities = (): SportActivityLog[] => {
  const all = loadSportActivities();
  const today = getTodayDateString();
  return all.filter(a => (a.date || a.timestamp?.slice(0, 10)) === today);
};


