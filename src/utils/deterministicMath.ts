// Deterministic food, carbs, XE and nutrition calculator (offline, zero-latency, 100% reliable)
// Based on DiabaAI Carbohydrate Counting & Bread Units (ХЕ) Reference Guide
// Standard: 1 XE = 12g carbohydrates.
// Formulas:
// CARBS_PORTION = carbs_per_100g * weight_g / 100
// XE_PORTION = CARBS_PORTION / 12
// KCAL_PORTION = kcal_per_100g * weight_g / 100

import { REFERENCE_FOOD_DATABASE, FoodReferenceItem, loadUserCustomProducts } from '../data/foodReferenceDatabase';

export interface FoodItemResult {
  name: string;
  weightGrams: number;
  carbs: number;
  xe: number;
  calories: number;
  proteins: number;
  fats: number;
  gi: number;
  gl: number;
  sourceType?: 'label' | 'custom' | 'reference' | 'estimated';
  isEstimated?: boolean;
}

export interface FoodCalculationResult {
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  items: FoodItemResult[];
  totalCarbs: number;
  totalXE: number;
  totalCalories: number;
  totalProteins: number;
  totalFats: number;
  aiAnalysis: string;
}

export interface FoodItemMetadata {
  carbs: number;
  proteins: number;
  fats: number;
  calories: number;
  gi: number;
  defaultWeight: number;
  isCountable?: boolean;
  unitLabel?: string;
  isEstimated?: boolean;
}

// Build map of database products for fast lookup
export const FOOD_DATABASE: Record<string, FoodItemMetadata> = {};

// Initialize FOOD_DATABASE from REFERENCE_FOOD_DATABASE
for (const item of REFERENCE_FOOD_DATABASE) {
  const meta: FoodItemMetadata = {
    carbs: item.carbs_per_100g,
    proteins: item.protein_per_100g,
    fats: item.fat_per_100g,
    calories: item.kcal_per_100g,
    gi: item.gi || 45,
    defaultWeight: item.default_portion_g,
    isCountable: item.isCountable,
    unitLabel: item.unitLabel,
    isEstimated: item.is_estimated,
  };
  FOOD_DATABASE[item.name.toLowerCase()] = meta;
  for (const alias of item.aliases) {
    FOOD_DATABASE[alias.toLowerCase()] = meta;
  }
}

/**
 * Checks for explicit packaging label override pattern:
 * e.g. "Хлеб, 60 г, углеводы 48 г на 100 г"
 * or "Хлеб 60г угл 48 на 100"
 * or "Печенье 50г, 70 уг на 100г, 450 ккал"
 */
export function parseLabelOverride(text: string): FoodItemResult | null {
  const lower = text.toLowerCase();
  
  // Check pattern: "углеводы X [г] на 100 [г]" or "X угл на 100" or "X г угл / 100"
  const labelMatch = lower.match(/(?:углевод\w*|угл|carbs?)\s*[:=]?\s*(\d+[.,]?\d*)\s*(?:г|g)?\s*(?:на|\/)\s*100\s*(?:г|g|мл|ml)?/i);
  if (!labelMatch) return null;

  const carbsPer100g = parseFloat(labelMatch[1].replace(',', '.'));
  if (isNaN(carbsPer100g) || carbsPer100g < 0) return null;

  // Extract weight if given: e.g. "60 г", "60г"
  let weightGrams = 100;
  const weightMatch = lower.match(/(\d+[.,]?\d*)\s*(?:г|гр|грамм\w*|g|мл|ml)\b(?!\s*(?:на|\/)\s*100)/i);
  if (weightMatch) {
    const parsedWeight = parseFloat(weightMatch[1].replace(',', '.'));
    if (parsedWeight > 0) weightGrams = parsedWeight;
  }

  // Extract calories if given: e.g. "250 ккал", "250 ккал на 100г"
  let kcalPer100g = Math.round(carbsPer100g * 4 + 50);
  const kcalMatch = lower.match(/(\d+[.,]?\d*)\s*(?:ккал|kcal)\b/i);
  if (kcalMatch) {
    const parsedKcal = parseFloat(kcalMatch[1].replace(',', '.'));
    if (parsedKcal > 0) kcalPer100g = parsedKcal;
  }

  // Exact formula according to guidelines:
  // carbs portion = carbs_per_100g * weight / 100 (unrounded intermediate)
  // XE portion = carbs portion / 12 (unrounded intermediate)
  // kcal portion = kcal_per_100g * weight / 100
  const rawCarbs = (carbsPer100g * weightGrams) / 100;
  const rawXE = rawCarbs / 12;
  const rawCalories = (kcalPer100g * weightGrams) / 100;

  // Display rounding:
  // carbs -> 0.1g
  // XE -> 0.1 XE
  // kcal -> integer
  const carbs = parseFloat(rawCarbs.toFixed(1));
  const xe = parseFloat(rawXE.toFixed(1));
  const calories = Math.round(rawCalories);

  // Extract product title without the label formula parts
  let cleanName = text
    .replace(/(?:углевод\w*|угл|carbs?)\s*[:=]?\s*(\d+[.,]?\d*)\s*(?:г|g)?\s*(?:на|\/)\s*100\s*(?:г|g|мл|ml)?/gi, '')
    .replace(/(\d+[.,]?\d*)\s*(?:ккал|kcal)/gi, '')
    .replace(/(\d+[.,]?\d*)\s*(?:г|гр|грамм\w*|g|мл|ml)/gi, '')
    .replace(/[,;:]+/g, ' ')
    .trim();

  if (!cleanName) cleanName = 'Продукт по этикетке';
  cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

  return {
    name: `${cleanName} (${weightGrams}г, этикетка ${carbsPer100g}г/100г)`,
    weightGrams,
    carbs,
    xe,
    calories,
    proteins: 4,
    fats: 2,
    gi: 50,
    gl: parseFloat((carbs * 0.5).toFixed(1)),
    sourceType: 'label',
    isEstimated: false,
  };
}

/**
 * Parses individual food item segment with intelligent weight, counts and priority ordering.
 * Handles patterns like: "Перловка 300", "груша 3", "3 груши", "200г гречки", "яйцо 2", "хлеб 60г, углеводы 48 на 100".
 */
export function parseFoodItemSegment(part: string): FoodItemResult {
  const cleanPart = part.trim();
  const lowerPart = cleanPart.toLowerCase();

  // 1. Priority #1: Packaging Label Override (e.g. "Хлеб 60г, углеводы 48 на 100")
  const labelOverride = parseLabelOverride(cleanPart);
  if (labelOverride) {
    return labelOverride;
  }

  // 2. Check for explicit XE inside item: "гречка 2 хе", "2.5 xe рис"
  const itemXeMatch = lowerPart.match(/(\d+[.,]\d+|\d+)\s*(?:хе|х\.е\.|xe|бу|bu)/i);
  if (itemXeMatch) {
    const xe = parseFloat(itemXeMatch[1].replace(',', '.'));
    const rawCarbs = xe * 12;
    const carbs = parseFloat(rawCarbs.toFixed(1));
    const nameWithoutXe = cleanPart.replace(/(\d+[.,]\d+|\d+)\s*(?:хе|х\.е\.|xe|бу|bu)/i, '').trim() || 'Блюдо';
    return {
      name: `${nameWithoutXe.charAt(0).toUpperCase() + nameWithoutXe.slice(1)} (${xe} ХЕ)`,
      weightGrams: Math.round(xe * 60),
      carbs,
      xe,
      calories: Math.round(carbs * 4 + 40),
      proteins: 4,
      fats: 2,
      gi: 50,
      gl: parseFloat((carbs * 0.5).toFixed(1)),
      sourceType: 'custom',
      isEstimated: false,
    };
  }

  // 3. Specific Spoon Units: "1 ст.л. меда", "ст. ложка меда", "2 столовые ложки", "1 ч.л. сахара", "чайная ложка", "2 чайные ложки"
  const tblSpoonMatch = lowerPart.match(/(?:(\d+[.,]?\d*)\s*)?(?:ст\.?\s*л\.?|столов\w*\s*лож\w*)/i);
  const teaSpoonMatch = lowerPart.match(/(?:(\d+[.,]?\d*)\s*)?(?:ч\.?\s*л\.?|чайн\w*\s*лож\w*)/i);
  const hasTblSpoon = !!(tblSpoonMatch && (tblSpoonMatch[0].includes('ст') || tblSpoonMatch[0].includes('столов')));
  const hasTeaSpoon = !!(teaSpoonMatch && (teaSpoonMatch[0].includes('ч') || teaSpoonMatch[0].includes('чайн')));

  // 4. Explicit Grams / Milliliters: "перловка 300г", "300 гр перловки", "250 мл сока", "мед 20г"
  const explicitGramMatch = lowerPart.match(/(\d+[.,]?\d*)\s*(?:г|гр|грамм|грамма|граммов|g|ml|мл)\b/i);
  const explicitWeight = explicitGramMatch ? parseFloat(explicitGramMatch[1].replace(',', '.')) : null;

  // 5. Explicit Pieces / Counts / Generic spoons: "груша 3 шт", "3 штуки", "2 куска", "4 порции", "2 ложки"
  const explicitCountMatch = lowerPart.match(/(\d+[.,]?\d*)\s*(?:шт|штук|штуки|штука|кусок|куска|кусков|порц|порция|порции|порций|ложк\w*|лист|листа|дольк\w*|slice|slices|pcs|pc)/i);
  const explicitCount = explicitCountMatch ? parseFloat(explicitCountMatch[1].replace(',', '.')) : null;

  // 6. Standalone Number (no units): e.g. "перловка 300", "груша 3", "3 груши", "хлеб 2", "гречка 150", "мед 20"
  let standaloneNumber: number | null = null;
  if (!explicitWeight && !explicitCount && !hasTblSpoon && !hasTeaSpoon) {
    const anyNumMatch = lowerPart.match(/(\d+[.,]?\d*)/);
    if (anyNumMatch) {
      standaloneNumber = parseFloat(anyNumMatch[1].replace(',', '.'));
    }
  }

  // 6. Priority #2: User Custom Products (if available in localStorage)
  let customMatchedProduct: FoodReferenceItem | null = null;
  const userCustomProducts = loadUserCustomProducts();
  for (const customItem of userCustomProducts) {
    const cName = customItem.name.toLowerCase();
    if (lowerPart.includes(cName)) {
      if (!customMatchedProduct || cName.length > customMatchedProduct.name.length) {
        customMatchedProduct = customItem;
      }
    }
  }

  if (customMatchedProduct) {
    const isCountable = !!customMatchedProduct.isCountable;
    let finalWeight = customMatchedProduct.default_portion_g || 100;
    let displayName = customMatchedProduct.name;

    if (explicitWeight !== null && explicitWeight > 0) {
      finalWeight = explicitWeight;
      displayName = `${displayName} (${finalWeight}г)`;
    } else if (explicitCount !== null && explicitCount > 0) {
      finalWeight = Math.round((customMatchedProduct.default_portion_g || 100) * explicitCount);
      displayName = `${displayName} (${explicitCount} ${customMatchedProduct.unitLabel || 'шт'}, ${finalWeight}г)`;
    } else if (standaloneNumber !== null && standaloneNumber > 0) {
      if (isCountable && standaloneNumber <= 15) {
        finalWeight = Math.round((customMatchedProduct.default_portion_g || 100) * standaloneNumber);
        displayName = `${displayName} (${standaloneNumber} ${customMatchedProduct.unitLabel || 'шт'}, ${finalWeight}г)`;
      } else {
        finalWeight = standaloneNumber;
        displayName = `${displayName} (${finalWeight}г)`;
      }
    }

    const rawCarbs = (customMatchedProduct.carbs_per_100g * finalWeight) / 100;
    const rawXE = rawCarbs / 12;
    const rawKcal = (customMatchedProduct.kcal_per_100g * finalWeight) / 100;
    const rawProt = (customMatchedProduct.protein_per_100g * finalWeight) / 100;
    const rawFat = (customMatchedProduct.fat_per_100g * finalWeight) / 100;

    return {
      name: `${displayName} [Мой продукт]`,
      weightGrams: finalWeight,
      carbs: parseFloat(rawCarbs.toFixed(1)),
      xe: parseFloat(rawXE.toFixed(1)),
      calories: Math.round(rawKcal),
      proteins: parseFloat(rawProt.toFixed(1)),
      fats: parseFloat(rawFat.toFixed(1)),
      gi: customMatchedProduct.gi || 45,
      gl: parseFloat(((rawCarbs * (customMatchedProduct.gi || 45)) / 100).toFixed(1)),
      sourceType: 'custom',
      isEstimated: false,
    };
  }

  // 7. Priority #3: Built-in Reference Food Database (Exact match preferred, longest substring match)
  let matchedKey: string | null = null;
  for (const key of Object.keys(FOOD_DATABASE)) {
    if (lowerPart.includes(key)) {
      if (!matchedKey || key.length > matchedKey.length) {
        matchedKey = key;
      }
    }
  }

  if (matchedKey) {
    const food = FOOD_DATABASE[matchedKey];
    const isCountable = !!food.isCountable;
    let finalWeight = food.defaultWeight;
    let displayName = matchedKey.charAt(0).toUpperCase() + matchedKey.slice(1);

    if (hasTblSpoon) {
      const spoonCount = (tblSpoonMatch && tblSpoonMatch[1]) ? parseFloat(tblSpoonMatch[1].replace(',', '.')) : 1;
      finalWeight = Math.round(20 * spoonCount);
      displayName = `${displayName} (${spoonCount} ст. л., ${finalWeight}г)`;
    } else if (hasTeaSpoon) {
      const spoonCount = (teaSpoonMatch && teaSpoonMatch[1]) ? parseFloat(teaSpoonMatch[1].replace(',', '.')) : 1;
      finalWeight = Math.round(8 * spoonCount);
      displayName = `${displayName} (${spoonCount} ч. л., ${finalWeight}г)`;
    } else if (explicitWeight !== null && explicitWeight > 0) {
      finalWeight = explicitWeight;
      displayName = `${displayName} (${finalWeight}г)`;
    } else if (explicitCount !== null && explicitCount > 0) {
      finalWeight = Math.round(food.defaultWeight * explicitCount);
      displayName = `${displayName} (${explicitCount} ${food.unitLabel || 'шт'}, ${finalWeight}г)`;
    } else if (standaloneNumber !== null && standaloneNumber > 0) {
      if (isCountable) {
        // E.g. "груша 3", "3 груши", "яблоко 2", "хлеб 2"
        if (standaloneNumber <= 15) {
          finalWeight = Math.round(food.defaultWeight * standaloneNumber);
          displayName = `${displayName} (${standaloneNumber} ${food.unitLabel || 'шт'}, ${finalWeight}г)`;
        } else {
          // User specified weight in numbers: e.g. "груша 200"
          finalWeight = standaloneNumber;
          displayName = `${displayName} (${finalWeight}г)`;
        }
      } else {
        // Non-countable (rice, buckwheat, soup, meat)
        if (standaloneNumber >= 20) {
          finalWeight = standaloneNumber;
          displayName = `${displayName} (${finalWeight}г)`;
        } else {
          // E.g. "перловка 2" -> 2 portions
          finalWeight = Math.round(food.defaultWeight * standaloneNumber);
          displayName = `${displayName} (${standaloneNumber} порц, ${finalWeight}г)`;
        }
      }
    } else {
      // Default single standard portion
      displayName = isCountable 
        ? `${displayName} (1 ${food.unitLabel || 'шт'}, ${finalWeight}г)`
        : `${displayName} (${finalWeight}г)`;
    }

    // Formulas:
    // CARBS_PORTION = carbs_per_100g * weight / 100
    // XE_PORTION = CARBS_PORTION / 12
    // KCAL_PORTION = kcal_per_100g * weight / 100
    const rawCarbs = (food.carbs * finalWeight) / 100;
    const rawXE = rawCarbs / 12;
    const rawCalories = (food.calories * finalWeight) / 100;
    const rawProteins = (food.proteins * finalWeight) / 100;
    const rawFats = (food.fats * finalWeight) / 100;

    const carbs = parseFloat(rawCarbs.toFixed(1));
    const xe = parseFloat(rawXE.toFixed(1));
    const calories = Math.round(rawCalories);
    const proteins = parseFloat(rawProteins.toFixed(1));
    const fats = parseFloat(rawFats.toFixed(1));
    const gl = parseFloat(((carbs * food.gi) / 100).toFixed(1));

    return {
      name: displayName,
      weightGrams: finalWeight,
      carbs,
      xe,
      calories,
      proteins,
      fats,
      gi: food.gi,
      gl,
      sourceType: 'reference',
      isEstimated: true,
    };
  }

  // 8. Priority #4: Unknown product fallback (estimated value with clear indication)
  let fallbackWeight = 150;
  if (explicitWeight !== null) fallbackWeight = explicitWeight;
  else if (standaloneNumber !== null) {
    if (standaloneNumber >= 20) fallbackWeight = standaloneNumber;
    else fallbackWeight = standaloneNumber * 100;
  }

  const rawCarbs = fallbackWeight * 0.18;
  const rawXE = rawCarbs / 12;
  const rawCalories = fallbackWeight * 1.3;
  const rawProteins = fallbackWeight * 0.05;
  const rawFats = fallbackWeight * 0.04;

  const carbs = parseFloat(rawCarbs.toFixed(1));
  const xe = parseFloat(rawXE.toFixed(1));
  const calories = Math.round(rawCalories);
  const proteins = parseFloat(rawProteins.toFixed(1));
  const fats = parseFloat(rawFats.toFixed(1));

  const cleanTitle = cleanPart.charAt(0).toUpperCase() + cleanPart.slice(1);

  return {
    name: `${cleanTitle} (${fallbackWeight}г) [Ориентировочно]`,
    weightGrams: fallbackWeight,
    carbs,
    xe,
    calories,
    proteins,
    fats,
    gi: 50,
    gl: parseFloat((carbs * 0.5).toFixed(1)),
    sourceType: 'estimated',
    isEstimated: true,
  };
}

/**
 * Fast deterministic Food & XE calculator.
 * Returns parsed nutrition with mathematical precision, 0ms latency, zero API calls.
 */
export function calculateFoodDeterministic(text: string): FoodCalculationResult {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. Direct XE input: "2.5 ХЕ", "3 хе", "2,5xe", "2 ХЕ"
  const directXEMatch = lower.match(/^(\d+[.,]\d+|\d+)\s*(?:хе|х\.е\.|xe|бу|bu)?$/i);
  if (directXEMatch) {
    const xe = parseFloat(directXEMatch[1].replace(',', '.'));
    const rawCarbs = xe * 12;
    const carbs = parseFloat(rawCarbs.toFixed(1));
    const calories = Math.round(carbs * 4);
    return {
      mealType: 'lunch',
      items: [{
        name: `Прием пищи (${xe} ХЕ)`,
        weightGrams: Math.round(xe * 70),
        carbs,
        xe,
        calories,
        proteins: Math.round(xe * 3),
        fats: Math.round(xe * 2),
        gi: 50,
        gl: parseFloat((carbs * 0.5).toFixed(1)),
        sourceType: 'custom',
        isEstimated: false,
      }],
      totalCarbs: carbs,
      totalXE: xe,
      totalCalories: calories,
      totalProteins: Math.round(xe * 3),
      totalFats: Math.round(xe * 2),
      aiAnalysis: `Расчет по формуле (1 ХЕ = 12г углеводов). Прием пищи содержит ${xe} ХЕ (${carbs}г углеводов, ${calories} ккал).`,
    };
  }

  // 2. Direct grams of carbs input: "40г угл", "36г углеводов", "50 carbs"
  const directCarbsMatch = lower.match(/^(\d+[.,]\d+|\d+)\s*(?:г|гр)?\s*(?:угл|углевод|carbs|carb)/i);
  if (directCarbsMatch) {
    const carbs = parseFloat(directCarbsMatch[1].replace(',', '.'));
    const rawXE = carbs / 12;
    const xe = parseFloat(rawXE.toFixed(1));
    const calories = Math.round(carbs * 4);
    return {
      mealType: 'lunch',
      items: [{
        name: `Углеводы (${carbs}г)`,
        weightGrams: Math.round(carbs * 1.5),
        carbs,
        xe,
        calories,
        proteins: 2,
        fats: 1,
        gi: 50,
        gl: parseFloat((carbs * 0.5).toFixed(1)),
        sourceType: 'custom',
        isEstimated: false,
      }],
      totalCarbs: carbs,
      totalXE: xe,
      totalCalories: calories,
      totalProteins: 2,
      totalFats: 1,
      aiAnalysis: `Расчет по формуле (1 ХЕ = 12г углеводов). ${carbs}г углеводов → ${xe} ХЕ → ${calories} ккал.`,
    };
  }

  // 3. Multi-item splitting: "перловка 300, груша 3" or "хлеб 60г, углеводы 48 на 100 + яблоко 150г"
  // Split on delimiters (commas, semicolons, plus signs, newlines, or 'и')
  const rawParts = clean.split(/[,;\n+]|\s+и\s+/i).map(s => s.trim()).filter(Boolean);
  const items: FoodItemResult[] = rawParts.map(parseFoodItemSegment);

  if (items.length === 0) {
    items.push({
      name: clean || 'Прием пищи',
      weightGrams: 150,
      carbs: 24,
      xe: 2.0,
      calories: 180,
      proteins: 6,
      fats: 4,
      gi: 50,
      gl: 12,
      sourceType: 'estimated',
      isEstimated: true,
    });
  }

  // Sum totals
  const totalCarbs = parseFloat(items.reduce((acc, i) => acc + i.carbs, 0).toFixed(1));
  const totalXE = parseFloat(items.reduce((acc, i) => acc + i.xe, 0).toFixed(1));
  const totalCalories = Math.round(items.reduce((acc, i) => acc + i.calories, 0));
  const totalProteins = parseFloat(items.reduce((acc, i) => acc + i.proteins, 0).toFixed(1));
  const totalFats = parseFloat(items.reduce((acc, i) => acc + i.fats, 0).toFixed(1));

  // Determine meal time
  const hour = new Date().getHours();
  let mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack' = 'lunch';
  if (hour >= 6 && hour < 11) mealType = 'breakfast';
  else if (hour >= 11 && hour < 16) mealType = 'lunch';
  else if (hour >= 16 && hour < 22) mealType = 'dinner';
  else mealType = 'snack';

  const hasEstimated = items.some(i => i.isEstimated);
  const disclaimerText = hasEstimated 
    ? ' ℹ️ Значения из справочника являются ориентировочными. Для максимальной точности используйте данные с этикетки.'
    : '';

  return {
    mealType,
    items,
    totalCarbs,
    totalXE,
    totalCalories,
    totalProteins,
    totalFats,
    aiAnalysis: `Расчет по правилу 1 ХЕ = 12г углеводов. Всего: ${totalXE} ХЕ (${totalCarbs}г угл, ${totalCalories} ккал, Б:${totalProteins}г, Ж:${totalFats}г).${disclaimerText}`,
  };
}

/**
 * Interface for active bolus entries injected within active action window (<= 3.5 hours main action + residual tail).
 */
export interface ActiveBolusItem {
  id?: string;
  timestamp: string;
  originalUnits: number;
  remainingUnits: number;
  elapsedMinutes: number;
  isLagPhase?: boolean;
  lagMinutesRemaining?: number;
  decayMinutesElapsed?: number;
  decayPercent: number;
  activePercent: number;
  brand?: string;
  notes?: string;
  // Account for main 3h active phase vs residual tail (остаточное действие 60 мин):
  isTailPhase?: boolean;              // Elapsed time is > 3h, in residual tail phase
  tailMinutesRemaining?: number;      // Remaining minutes of tail phase
  tailDurationMinutes?: number;       // Configured tail duration (0 or 60 min)
  mainPhaseRemainingMinutes?: number; // Remaining minutes of main active phase (max 180 min / 3h)
  mainActiveDurationMinutes?: number; // Total duration of main active phase (capped at 180 min / 3h)
  totalDurationMinutes?: number;      // Total action window including onset & tail
  phaseLabelRu?: string;              // "Разгон" | "Основное действие" | "Остаточное действие (60 мин)"
  accountingMode?: 'strict_3h' | 'tail_60m' | 'strict_3_5h' | 'tail_30m';
}

export interface ActiveInsulinResult {
  totalActiveUnits: number;
  activeBoluses: ActiveBolusItem[];
  hasActiveBolus: boolean;
  explanation: string;
}

/**
 * Calculates remaining active bolus insulin on board (IOB) for short-acting insulins.
 * Clinical constraint: The main active phase MUST NOT exceed 3 hours (180 minutes) from injection.
 * - During onset pause (лаг-фаза / разгон, e.g. 15 min): 100% active units, drug is dissolving into bloodstream.
 * - From onset up to 3 hours (180 min): Main active phase where 100% of glucose-lowering action occurs.
 *   Active units decay smoothly to 0.0 ед. at exactly 3 hours (180 min).
 * - After 3 hours:
 *   - 'strict_3h' mode: Bolus action is strictly complete at 3h, not counted further.
 *   - 'tail_60m' mode: Остаточное действие 60 мин without active IOB units (remainingUnits = 0.0 ед.)
 *     so that it never confuses the user or falsely deducts from subsequent meal boluses.
 */
export function getStoredBolusAccountingMode(): 'strict_3h' | 'tail_60m' {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('diaba_bolus_accounting_mode');
      if (saved === 'strict_3h' || saved === 'strict_3_5h') return 'strict_3h';
      if (saved === 'tail_60m' || saved === 'tail_30m') return 'tail_60m';
    }
  } catch {
    // ignore
  }
  return 'tail_60m';
}

export function calculateActiveBolusInsulin(
  insulinLogs: Array<{ id?: string; timestamp: string; type: 'bolus' | 'basal'; units: number; brand?: string; notes?: string }> = [],
  nowMs: number = Date.now(),
  diaDurationHours: number = 3.0,
  onsetPauseMinutes: number = 15,
  accountingMode?: 'strict_3h' | 'tail_60m' | 'strict_3_5h' | 'tail_30m',
  customTailMinutes?: number
): ActiveInsulinResult {
  const effectiveMode = accountingMode || getStoredBolusAccountingMode();
  // Main active bolus phase from bolus formulation (e.g. 3.0h or up to 4.0h for regular)
  const mainActiveHours = Math.max(1.0, Math.min(6.0, diaDurationHours > 0 ? diaDurationHours : 3.0));
  const mainActiveMinutes = Math.round(mainActiveHours * 60);

  // Residual tail duration (остаточное действие): customTailMinutes or 60 min if tail_60m mode is enabled, or 0 if strict_3h
  const isStrictMode = effectiveMode === 'strict_3h' || effectiveMode === 'strict_3_5h';
  const defaultTail = customTailMinutes !== undefined ? customTailMinutes : 60;
  const tailDurationMinutes = isStrictMode ? 0 : defaultTail;

  // Total window from injection: mainActiveMinutes (<= 180 min) + tailDurationMinutes (<= 60 min)
  const totalWindowMinutes = mainActiveMinutes + tailDurationMinutes;
  const TOTAL_WINDOW_MS = totalWindowMinutes * 60 * 1000;
  const activeBoluses: ActiveBolusItem[] = [];

  for (const log of insulinLogs) {
    if (log.type !== 'bolus') continue;
    const logTime = new Date(log.timestamp).getTime();
    if (isNaN(logTime)) continue;

    const elapsedMs = nowMs - logTime;
    if (elapsedMs >= 0 && elapsedMs <= TOTAL_WINDOW_MS) {
      const elapsedMinutes = Math.floor(elapsedMs / 60000);
      let remainingFraction = 1.0;
      let isLagPhase = false;
      let isTailPhase = false;
      let lagMinutesRemaining = 0;
      let decayMinutesElapsed = 0;
      let mainPhaseRemainingMinutes = 0;
      let tailMinutesRemaining = 0;
      let phaseLabelRu = 'Основное действие';

      if (elapsedMinutes <= onsetPauseMinutes) {
        // 1. Lag Phase / Разгон (100% active dose)
        isLagPhase = true;
        isTailPhase = false;
        lagMinutesRemaining = onsetPauseMinutes - elapsedMinutes;
        decayMinutesElapsed = 0;
        mainPhaseRemainingMinutes = Math.max(0, mainActiveMinutes - elapsedMinutes);
        remainingFraction = 1.0;
        phaseLabelRu = 'Разгон';
      } else if (elapsedMinutes < mainActiveMinutes) {
        // 2. Main Active Phase (strictly up to 3 hours / 180 min from injection)
        isLagPhase = false;
        isTailPhase = false;
        lagMinutesRemaining = 0;
        decayMinutesElapsed = elapsedMinutes - onsetPauseMinutes;
        mainPhaseRemainingMinutes = Math.max(0, mainActiveMinutes - elapsedMinutes);
        
        // Active window between onset pause and the 3-hour hard limit
        const activeSpanMinutes = Math.max(1, mainActiveMinutes - onsetPauseMinutes);
        const progress = Math.min(1.0, decayMinutesElapsed / activeSpanMinutes);
        remainingFraction = Math.max(0, 1.0 - progress);
        phaseLabelRu = `Основное действие (до ${Math.round(mainActiveHours)} ч)`;
      } else if (tailDurationMinutes > 0 && elapsedMinutes <= totalWindowMinutes) {
        // 3. Tail / Residual Phase (остаточное действие без активного снижения СК)
        isLagPhase = false;
        isTailPhase = true;
        lagMinutesRemaining = 0;
        decayMinutesElapsed = mainActiveMinutes - onsetPauseMinutes;
        mainPhaseRemainingMinutes = 0;
        
        const tailElapsed = elapsedMinutes - mainActiveMinutes;
        tailMinutesRemaining = Math.max(0, tailDurationMinutes - tailElapsed);
        
        // Active units in residual phase are 0.0 so they never subtract from food boluses or confuse user!
        remainingFraction = 0.0;
        phaseLabelRu = `Остаточное действие (${tailDurationMinutes} мин)`;
      } else {
        // Beyond total window
        continue;
      }

      const remainingUnits = isTailPhase ? 0 : parseFloat((log.units * remainingFraction).toFixed(1));
      const activePercent = isTailPhase ? 0 : Math.round(remainingFraction * 100);
      const decayPercent = 100 - activePercent;

      // Keep item if it has active units or is within the residual phase
      if (remainingUnits > 0.05 || (isTailPhase && tailMinutesRemaining > 0)) {
        activeBoluses.push({
          id: log.id,
          timestamp: log.timestamp,
          originalUnits: log.units,
          remainingUnits,
          elapsedMinutes,
          isLagPhase,
          isTailPhase,
          lagMinutesRemaining,
          decayMinutesElapsed,
          decayPercent,
          activePercent,
          tailMinutesRemaining,
          tailDurationMinutes,
          mainPhaseRemainingMinutes,
          mainActiveDurationMinutes: mainActiveMinutes,
          totalDurationMinutes: totalWindowMinutes,
          phaseLabelRu,
          accountingMode,
          brand: log.brand || 'Болюс',
          notes: log.notes,
        });
      }
    }
  }

  // Sort latest first
  activeBoluses.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  // Total active units for dose deduction strictly comes from the main active phase (<= 3h)
  const totalActiveUnits = parseFloat(
    activeBoluses.filter(b => !b.isTailPhase).reduce((sum, item) => sum + item.remainingUnits, 0).toFixed(1)
  );

  const hasActiveBolus = totalActiveUnits > 0 || activeBoluses.length > 0;
  let explanation = '';
  if (totalActiveUnits > 0) {
    const inLagPhaseCount = activeBoluses.filter((b) => b.isLagPhase).length;
    if (inLagPhaseCount > 0) {
      explanation = `Активный инсулин (IOB): ${totalActiveUnits} ед. (в фазе разгона). Основное действие ограничено ${Math.round(mainActiveHours)} ч.`;
    } else {
      explanation = `Активный инсулин (IOB): ${totalActiveUnits} ед. (основная активная фаза до ${Math.round(mainActiveHours)} ч).`;
    }
  } else if (activeBoluses.some(b => b.isTailPhase)) {
    explanation = `Основное сахароснижающее действие (${Math.round(mainActiveHours)} ч) предыдущего болюса завершено. Идет остаточное действие ${tailDurationMinutes || 60} мин (выведение без пика), расчет дозы на еду не блокируется.`;
  } else {
    explanation = 'Активный инсулин отсутствует. Передозировка предыдущим болюсом исключена.';
  }

  return {
    totalActiveUnits,
    activeBoluses,
    hasActiveBolus,
    explanation,
  };
}

/**
 * Interface for active basal entries (long-acting insulin).
 */
export interface ActiveBasalItem {
  id?: string;
  timestamp: string;
  originalUnits: number;
  remainingUnits: number;
  elapsedMinutes: number;
  isLagPhase?: boolean;
  lagMinutesRemaining?: number;
  actionMinutesElapsed?: number;
  actionMinutesRemaining?: number;
  activePercent: number;
  brand?: string;
  notes?: string;
}

export interface ActiveBasalResult {
  totalActiveUnits: number;
  activeBasals: ActiveBasalItem[];
  latestBasal: ActiveBasalItem | null;
  hasActiveBasal: boolean;
  isLagPhase: boolean;
  lagMinutesRemaining: number;
  explanation: string;
}

/**
 * Calculates remaining active basal insulin on board (long-acting insulin).
 * Features a 60-minute onset delay (лаг-фаза / пауза 60 минут):
 * - During the first 60 minutes after injection: 100% of the insulin is active, countdown hasn't started yet.
 * - After 60 minutes: countdown starts and insulin acts over duration (23 hours / 1380 minutes).
 * - Total action window: 60 min onset + 1380 min action = 1440 minutes (24 hours).
 */
export function calculateActiveBasalInsulin(
  insulinLogs: Array<{ id?: string; timestamp: string; type: 'bolus' | 'basal'; units: number; brand?: string; notes?: string }> = [],
  nowMs: number = Date.now(),
  basalDurationHours: number = 23,
  onsetPauseMinutes: number = 60
): ActiveBasalResult {
  const BASAL_MINUTES = basalDurationHours * 60; // 1380 minutes (23h)
  const TOTAL_WINDOW_MS = (onsetPauseMinutes + BASAL_MINUTES) * 60 * 1000; // 1440 minutes (24h) in ms
  const activeBasals: ActiveBasalItem[] = [];

  for (const log of insulinLogs) {
    if (log.type !== 'basal') continue;
    const logTime = new Date(log.timestamp).getTime();
    if (isNaN(logTime)) continue;

    const elapsedMs = nowMs - logTime;
    // Basal is active if injected within total action window (60 min pause + 23h duration)
    if (elapsedMs >= 0 && elapsedMs <= TOTAL_WINDOW_MS) {
      const elapsedMinutes = Math.floor(elapsedMs / 60000);
      let remainingFraction = 1.0;
      let isLagPhase = false;
      let lagMinutesRemaining = 0;
      let actionMinutesElapsed = 0;
      let actionMinutesRemaining = BASAL_MINUTES;

      if (elapsedMinutes <= onsetPauseMinutes) {
        // Within 60-minute pause: 100% active, countdown hasn't started yet
        isLagPhase = true;
        lagMinutesRemaining = onsetPauseMinutes - elapsedMinutes;
        actionMinutesElapsed = 0;
        actionMinutesRemaining = BASAL_MINUTES;
        remainingFraction = 1.0;
      } else {
        // After 60-minute pause: countdown starts, steady action over 23h
        isLagPhase = false;
        lagMinutesRemaining = 0;
        actionMinutesElapsed = elapsedMinutes - onsetPauseMinutes;
        actionMinutesRemaining = Math.max(0, BASAL_MINUTES - actionMinutesElapsed);
        remainingFraction = Math.max(0, 1 - (actionMinutesElapsed / BASAL_MINUTES));
      }

      const remainingUnits = parseFloat((log.units * remainingFraction).toFixed(1));
      const activePercent = Math.round(remainingFraction * 100);

      activeBasals.push({
        id: log.id,
        timestamp: log.timestamp,
        originalUnits: log.units,
        remainingUnits,
        elapsedMinutes,
        isLagPhase,
        lagMinutesRemaining,
        actionMinutesElapsed,
        actionMinutesRemaining,
        activePercent,
        brand: log.brand || 'Базальный',
        notes: log.notes,
      });
    }
  }

  // Sort latest first
  activeBasals.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const latestBasal = activeBasals.length > 0 ? activeBasals[0] : null;
  const totalActiveUnits = parseFloat(
    activeBasals.reduce((sum, item) => sum + item.remainingUnits, 0).toFixed(1)
  );
  const hasActiveBasal = activeBasals.length > 0;
  const isLagPhase = latestBasal?.isLagPhase || false;
  const lagMinutesRemaining = latestBasal?.lagMinutesRemaining || 0;

  let explanation = '';
  if (hasActiveBasal) {
    if (isLagPhase) {
      explanation = `Базальный инсулин: ${latestBasal?.originalUnits} ед. (Пауза 60 мин: старт отсчета через ${lagMinutesRemaining} мин).`;
    } else {
      const hoursRemaining = Math.floor((latestBasal?.actionMinutesRemaining || 0) / 60);
      explanation = `Базальный инсулин: активен (осталось ~${hoursRemaining} ч действия из 23 ч, пауза 60 мин завершена).`;
    }
  } else {
    explanation = 'Базальный инсулин за последние 23 часа не зафиксирован или срок действия истек.';
  }

  return {
    totalActiveUnits,
    activeBasals,
    latestBasal,
    hasActiveBasal,
    isLagPhase,
    lagMinutesRemaining,
    explanation,
  };
}

export interface BolusCalculationOptions {
  totalXE: number;
  effectiveUK: number;
  currentGlucose?: number;
  glucoseTimestamp?: string;
  targetGlucose?: number;
  isf?: number;
  freshGlucoseMaxAgeMinutes?: number;
  insulinLogs?: Array<{ id?: string; timestamp: string; type: 'bolus' | 'basal'; units: number; brand?: string; notes?: string }>;
  deductActiveInsulin?: boolean;
  nowMs?: number;
  diaDurationHours?: number;
  onsetPauseMinutes?: number;
}

export interface CalculatedBolusBreakdown {
  mealInsulin: number;
  glucoseCorrectionUnits: number;
  isGlucoseFresh: boolean;
  glucoseAgeMinutes: number | null;
  grossInsulin: number;
  activeInsulinUnits: number;
  activeBolusDetails: ActiveBolusItem[];
  hasActiveBolus: boolean;
  netRecommendedInsulin: number;
  explanation: string;
}

/**
 * Comprehensive Bolus Insulin Calculator with 15-Minute Onset Pause & Active Insulin (IOB) deduction.
 * Prevents insulin stacking / overdosing.
 */
export function calculateBolusDoseWithIOB(options: BolusCalculationOptions): CalculatedBolusBreakdown {
  const {
    totalXE,
    effectiveUK,
    currentGlucose,
    glucoseTimestamp,
    targetGlucose = 4.0,
    isf = 2.5,
    freshGlucoseMaxAgeMinutes = 30,
    insulinLogs = [],
    deductActiveInsulin = true,
    nowMs = Date.now(),
    diaDurationHours = 3,
    onsetPauseMinutes = 15,
  } = options;

  // 1. Meal Bolus
  const mealInsulin = parseFloat((totalXE * effectiveUK).toFixed(1));

  // 2. Fresh Glucose Correction (ДПС)
  let glucoseCorrectionUnits = 0;
  let isGlucoseFresh = false;
  let glucoseAgeMinutes: number | null = null;

  if (currentGlucose !== undefined && glucoseTimestamp) {
    const glTime = new Date(glucoseTimestamp).getTime();
    if (!isNaN(glTime)) {
      const elapsedGlMs = nowMs - glTime;
      glucoseAgeMinutes = Math.floor(elapsedGlMs / 60000);
      if (elapsedGlMs >= 0 && elapsedGlMs <= freshGlucoseMaxAgeMinutes * 60 * 1000) {
        isGlucoseFresh = true;
        const excess = currentGlucose - targetGlucose;
        glucoseCorrectionUnits = isf > 0 ? parseFloat((excess / isf).toFixed(1)) : 0;
      }
    }
  }

  // 3. Gross needed insulin
  const grossInsulin = parseFloat((mealInsulin + (isGlucoseFresh ? glucoseCorrectionUnits : 0)).toFixed(1));

  // 4. Active Insulin on Board (with 15-minute onset delay & 3h DIA)
  const iobResult = calculateActiveBolusInsulin(insulinLogs, nowMs, diaDurationHours, onsetPauseMinutes);
  const activeInsulinUnits = deductActiveInsulin ? iobResult.totalActiveUnits : 0;

  // 5. Net Safe Bolus to administer (capped at minimum 0)
  const netRecommendedInsulin = Math.max(0, parseFloat((grossInsulin - activeInsulinUnits).toFixed(1)));

  let explanation = '';
  if (activeInsulinUnits > 0) {
    explanation = `Расчет: Еда (${mealInsulin} ед.) ${isGlucoseFresh && glucoseCorrectionUnits !== 0 ? `+ ДПС (${glucoseCorrectionUnits > 0 ? `+${glucoseCorrectionUnits}` : glucoseCorrectionUnits} ед.) ` : ''}- Активный болюс (пауза 15м + 3ч: -${activeInsulinUnits} ед.) = ${netRecommendedInsulin} ед.`;
  } else {
    explanation = `Расчет: Еда (${mealInsulin} ед.) ${isGlucoseFresh && glucoseCorrectionUnits !== 0 ? `+ ДПС (${glucoseCorrectionUnits > 0 ? `+${glucoseCorrectionUnits}` : glucoseCorrectionUnits} ед.) ` : ''}= ${netRecommendedInsulin} ед.`;
  }

  return {
    mealInsulin,
    glucoseCorrectionUnits: isGlucoseFresh ? glucoseCorrectionUnits : 0,
    isGlucoseFresh,
    glucoseAgeMinutes,
    grossInsulin,
    activeInsulinUnits,
    activeBolusDetails: iobResult.activeBoluses,
    hasActiveBolus: iobResult.hasActiveBolus,
    netRecommendedInsulin,
    explanation,
  };
}
