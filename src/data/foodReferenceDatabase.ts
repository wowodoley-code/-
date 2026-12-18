// Reference Food Database for DiabaAI according to Russian and International Diabetology Standards
// (НМИЦ эндокринологии им. И.И. Дедова Минздрава России / Клинические рекомендации РАЭ)
// Base standard: 1 XE = 12g carbohydrates (configurable to 10g or 12g).

import { MASTER_FOOD_DATABASE } from '../modules/nutrition/constants/foodDatabase';
import { NutritionCalculationService } from '../modules/nutrition/services/nutritionCalculationService';
import { NutritionDatabaseService } from '../modules/nutrition/services/nutritionDatabaseService';
import { FoodReferenceItem, UserRecipeItem, XeStandard } from '../modules/nutrition/types/nutrition.types';

export type { FoodReferenceItem, UserRecipeItem };

export const FOOD_CATEGORIES = [
  'Все',
  'Хлеб и выпечка',
  'Крупы и каши',
  'Макароны',
  'Картофель и крахмалистые',
  'Овощи',
  'Фрукты и ягоды',
  'Сухофрукты',
  'Молочные продукты',
  'Мясо, птица, рыба, яйца',
  'Бобовые',
  'Орехи и семена',
  'Сладости и сахар',
  'Напитки',
  'Готовые блюда и супы',
  'Для гипогликемии',
  'Мои продукты',
  'Мои рецепты',
] as const;

export const XE_STORAGE_KEY = 'diaba_carbs_per_xe_preference';
export const CUSTOM_USER_PRODUCTS_KEY = 'diabaai_custom_user_products_v1';
export const CUSTOM_USER_RECIPES_KEY = 'diabaai_custom_user_recipes_v1';

export function getCarbsPerXEPreference(): number {
  return NutritionDatabaseService.getXeStandard();
}

export function setCarbsPerXEPreference(val: number): void {
  const std = (val === 10 ? 10 : 12) as XeStandard;
  NutritionDatabaseService.setXeStandard(std);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(XE_STORAGE_KEY, String(std));
      window.dispatchEvent(new Event('diaba_xe_standard_changed'));
    } catch {
      // ignore
    }
  }
}

export const REFERENCE_FOOD_DATABASE: FoodReferenceItem[] = MASTER_FOOD_DATABASE;

export function loadUserCustomProducts(): FoodReferenceItem[] {
  return NutritionDatabaseService.getCustomFoods();
}

export function saveUserCustomProduct(product: FoodReferenceItem): void {
  NutritionDatabaseService.saveCustomFood(product);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('diaba_custom_foods_updated', { detail: product }));
    } catch {
      // ignore
    }
  }
}

export function saveUserCustomProducts(products: FoodReferenceItem[]): void {
  for (const p of products) {
    NutritionDatabaseService.saveCustomFood(p);
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('diaba_custom_foods_updated'));
    } catch {
      // ignore
    }
  }
}

export function removeUserCustomProductDuplicates(): { removedCount: number } {
  const res = NutritionDatabaseService.removeDuplicates();
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('diaba_custom_foods_updated'));
    } catch {
      // ignore
    }
  }
  return res;
}

export function loadUserCustomRecipes(): UserRecipeItem[] {
  return NutritionDatabaseService.getUserRecipes();
}

export function saveUserCustomRecipes(recipes: UserRecipeItem[]): void {
  for (const r of recipes) {
    NutritionDatabaseService.saveUserRecipe(r);
  }
}

export function calculatePortionNutrition(
  item: FoodReferenceItem,
  weightGrams: number,
  carbsInOneXE: number = 12
): {
  carbs: number;
  xe: number;
  kcal: number;
  protein: number;
  fat: number;
  fiber: number;
} {
  const std = (carbsInOneXE === 10 ? 10 : 12) as XeStandard;
  const res = NutritionCalculationService.calculatePortion(item, weightGrams, std);
  return {
    carbs: res.carbs,
    xe: res.xe,
    kcal: res.calories,
    protein: res.protein,
    fat: res.fat,
    fiber: res.fiber || 0,
  };
}

export function getAllFoodItems(): FoodReferenceItem[] {
  return [...loadUserCustomProducts(), ...MASTER_FOOD_DATABASE];
}

export function searchFoodInDatabase(query: string, category?: string): FoodReferenceItem[] {
  const all = getAllFoodItems();
  const q = query.trim().toLowerCase();
  return all.filter((item) => {
    if (category && category !== 'Все' && item.category !== category) {
      return false;
    }
    if (!q) return true;
    const nameMatch = item.name.toLowerCase().includes(q);
    const aliasMatch = item.aliases?.some((a) => a.toLowerCase().includes(q));
    return nameMatch || aliasMatch;
  });
}
