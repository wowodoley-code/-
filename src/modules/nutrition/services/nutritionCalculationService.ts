import {
  FoodReferenceItem,
  PortionCalculationResult,
  RecipeCalculationResult,
  RecipeIngredientItem,
  XeStandard,
} from '../types/nutrition.types';

export class NutritionCalculationService {
  /**
   * Main deterministic portion calculator:
   * CARBS = (carbs_per_100g * weightG) / 100
   * XE = CARBS / xeStandard (12 or 10)
   * KCAL = (kcal_per_100g * weightG) / 100
   * PROTEIN = (protein_per_100g * weightG) / 100
   * FAT = (fat_per_100g * weightG) / 100
   * FIBER = (fiber_per_100g * weightG) / 100
   */
  public static calculatePortion(
    food: FoodReferenceItem,
    weightG: number,
    xeStandard: XeStandard = 12,
    unitCount?: number
  ): PortionCalculationResult {
    const safeWeight = Math.max(0, Number(weightG) || 0);
    const standardDivisor = xeStandard === 10 ? 10 : 12;

    const carbs = parseFloat(((food.carbs_per_100g * safeWeight) / 100).toFixed(1));
    const xe = parseFloat((carbs / standardDivisor).toFixed(1));
    const calories = Math.round((food.kcal_per_100g * safeWeight) / 100);
    const protein = parseFloat(((food.protein_per_100g * safeWeight) / 100).toFixed(1));
    const fat = parseFloat(((food.fat_per_100g * safeWeight) / 100).toFixed(1));
    const fiber = parseFloat((((food.fiber_per_100g || 0) * safeWeight) / 100).toFixed(1));
    const sugars = parseFloat((((food.sugars_per_100g || 0) * safeWeight) / 100).toFixed(1));

    // Glycemic load (GL) = (GI * carbs) / 100
    const gi = food.gi || 50;
    const glycemicLoad = parseFloat(((gi * carbs) / 100).toFixed(1));

    return {
      foodId: food.id,
      name: food.name,
      foodName: food.name,
      category: food.category,
      weightGrams: safeWeight,
      weightG: safeWeight,
      unitCount,
      carbs,
      xe,
      kcal: calories,
      calories,
      protein,
      fat,
      fiber,
      sugars,
      gi,
      gl: glycemicLoad,
      glycemicLoad,
      carbsPerXEUsed: standardDivisor,
      xeStandard,
      isEstimated: food.is_estimated || false,
      sourceType: food.source_type,
      clinicalNote: food.clinicalNote,
    };
  }

  /**
   * Calculate direct custom nutrition inputs (e.g. from food packaging or quick entry)
   */
  public static calculateCustomPortion(
    foodName: string,
    carbs_per_100g: number,
    kcal_per_100g: number,
    protein_per_100g: number,
    fat_per_100g: number,
    weightG: number,
    xeStandard: XeStandard = 12,
    fiber_per_100g: number = 0,
    gi: number = 50
  ): PortionCalculationResult {
    const safeWeight = Math.max(0, Number(weightG) || 0);
    const standardDivisor = xeStandard === 10 ? 10 : 12;

    const carbs = parseFloat(((carbs_per_100g * safeWeight) / 100).toFixed(1));
    const xe = parseFloat((carbs / standardDivisor).toFixed(1));
    const calories = Math.round((kcal_per_100g * safeWeight) / 100);
    const protein = parseFloat(((protein_per_100g * safeWeight) / 100).toFixed(1));
    const fat = parseFloat(((fat_per_100g * safeWeight) / 100).toFixed(1));
    const fiber = parseFloat(((fiber_per_100g * safeWeight) / 100).toFixed(1));
    const glycemicLoad = parseFloat(((gi * carbs) / 100).toFixed(1));

    return {
      foodId: 'custom_' + Date.now(),
      name: foodName || 'Пользовательский продукт',
      foodName: foodName || 'Пользовательский продукт',
      category: 'Мои продукты',
      weightGrams: safeWeight,
      weightG: safeWeight,
      carbs,
      xe,
      kcal: calories,
      calories,
      protein,
      fat,
      fiber,
      gi,
      gl: glycemicLoad,
      carbsPerXEUsed: standardDivisor,
      xeStandard,
      isEstimated: false,
      sourceType: 'user',
    };
  }

  /**
   * Multi-ingredient composite dish / recipe calculation
   */
  public static calculateRecipeTotals(
    recipeName: string,
    ingredients: RecipeIngredientItem[],
    servingsCount: number = 1,
    totalCookedWeightG?: number,
    xeStandard: XeStandard = 12
  ): RecipeCalculationResult {
    const safeServings = Math.max(1, servingsCount || 1);
    const standardDivisor = xeStandard === 10 ? 10 : 12;

    let totalRawWeightG = 0;
    let totalCarbs = 0;
    let totalKcal = 0;
    let totalProtein = 0;
    let totalFat = 0;
    let totalFiber = 0;

    const calculatedIngredients: PortionCalculationResult[] = [];

    for (const item of ingredients) {
      const portionRes = this.calculatePortion(item.foodItem, item.weightG, xeStandard);
      calculatedIngredients.push(portionRes);

      totalRawWeightG += item.weightG;
      totalCarbs += (item.foodItem.carbs_per_100g * item.weightG) / 100;
      totalKcal += (item.foodItem.kcal_per_100g * item.weightG) / 100;
      totalProtein += (item.foodItem.protein_per_100g * item.weightG) / 100;
      totalFat += (item.foodItem.fat_per_100g * item.weightG) / 100;
      totalFiber += ((item.foodItem.fiber_per_100g || 0) * item.weightG) / 100;
    }

    const effectiveTotalWeight = totalCookedWeightG && totalCookedWeightG > 0 ? totalCookedWeightG : totalRawWeightG;
    const perServingWeight = Math.round(effectiveTotalWeight / safeServings);

    // Rounded totals
    const finalTotalCarbs = parseFloat(totalCarbs.toFixed(1));
    const finalTotalXe = parseFloat((totalCarbs / standardDivisor).toFixed(1));
    const finalTotalKcal = Math.round(totalKcal);
    const finalTotalProtein = parseFloat(totalProtein.toFixed(1));
    const finalTotalFat = parseFloat(totalFat.toFixed(1));
    const finalTotalFiber = parseFloat(totalFiber.toFixed(1));

    // Per 100g of finished dish
    const per100gFactor = effectiveTotalWeight > 0 ? 100 / effectiveTotalWeight : 0;
    const carbsPer100g = parseFloat((totalCarbs * per100gFactor).toFixed(1));
    const kcalPer100g = Math.round(totalKcal * per100gFactor);
    const proteinPer100g = parseFloat((totalProtein * per100gFactor).toFixed(1));
    const fatPer100g = parseFloat((totalFat * per100gFactor).toFixed(1));
    const xePer100g = parseFloat((carbsPer100g / standardDivisor).toFixed(2));
    const gramsPerXe = carbsPer100g > 0 ? parseFloat(((standardDivisor * 100) / carbsPer100g).toFixed(1)) : 0;

    // Per single portion
    const perPortionCarbs = parseFloat((totalCarbs / safeServings).toFixed(1));
    const perPortionXe = parseFloat((totalCarbs / safeServings / standardDivisor).toFixed(1));
    const perPortionCalories = Math.round(totalKcal / safeServings);
    const perPortionProtein = parseFloat((totalProtein / safeServings).toFixed(1));
    const perPortionFat = parseFloat((totalFat / safeServings).toFixed(1));
    const perPortionFiber = parseFloat((totalFiber / safeServings).toFixed(1));

    return {
      recipeId: 'recipe_' + Date.now(),
      recipeName: recipeName || 'Составное блюдо',
      servingsCount: safeServings,
      totalWeightG: effectiveTotalWeight,
      totalCarbs: finalTotalCarbs,
      totalXe: finalTotalXe,
      totalCalories: finalTotalKcal,
      totalProtein: finalTotalProtein,
      totalFat: finalTotalFat,
      totalFiber: finalTotalFiber,
      perPortion: {
        weightG: perServingWeight,
        carbs: perPortionCarbs,
        xe: perPortionXe,
        calories: perPortionCalories,
        protein: perPortionProtein,
        fat: perPortionFat,
        fiber: perPortionFiber,
      },
      per100g: {
        carbs_per_100g: carbsPer100g,
        kcal_per_100g: kcalPer100g,
        protein_per_100g: proteinPer100g,
        fat_per_100g: fatPer100g,
        xe_per_100g: xePer100g,
        grams_per_xe: gramsPerXe,
      },
      ingredients: calculatedIngredients,
      xeStandard,
    };
  }

  /**
   * Format display message as strictly required by prompt
   * e.g. "🍎 Яблоко — 150 г | Углеводы: 20,7 г | ХЕ: 1,7 ХЕ | Калорийность: 78 ккал"
   */
  public static formatPortionSummary(res: PortionCalculationResult): string {
    const name = res.foodName || res.name;
    const weight = res.weightGrams || res.weightG || 0;
    const cal = res.calories || res.kcal || 0;
    const est = res.isEstimated ? ' ℹ️ (Ориентировочно)' : '';
    return `${name} — ${weight} г → ${res.carbs.toFixed(1)} г углев. → ${res.xe.toFixed(1)} ХЕ → ${cal} ккал${est}`;
  }
}
