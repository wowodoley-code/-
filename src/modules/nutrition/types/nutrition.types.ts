// DiabaAI Comprehensive Nutrition & Bread Unit (ХЕ) System Types
// Complies with Russian (РАЭ / НМИЦ эндокринологии) and International Diabetology Standards

export type FoodState = 'RAW' | 'COOKED' | 'DRIED' | 'CANNED' | 'FROZEN' | 'OTHER';

export type FoodVerificationStatus = 'ACTIVE' | 'REQUIRES_REVIEW' | 'ARCHIVED' | 'USER_VERIFIED';

export type XEStandardType = 10 | 12;
export type XeStandard = XEStandardType;

export interface FoodCategoryMeta {
  id: string;
  nameRu: string;
  nameEn: string;
  iconName: string;
  description: string;
  displayOrder: number;
}

export interface FoodNutrientProfile {
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  fiberPer100g?: number;
  sugarsPer100g?: number;
  gi: number; // Glycemic Index (0-100)
  glPer100g?: number; // Glycemic Load
}

export interface FoodServingOption {
  id: string;
  labelRu: string;
  labelEn: string;
  weightGrams: number;
  isDefault?: boolean;
  notes?: string;
}

export interface FoodReferenceItem {
  id: string;
  name: string;
  normalizedName: string;
  category: string;
  categoryId: string;
  subcategoryId?: string;
  aliases: string[];
  unit: 'г' | 'мл';
  
  // Nutrition per 100g / 100ml
  kcal_per_100g: number;
  carbs_per_100g: number;
  protein_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g?: number;
  sugars_per_100g?: number;

  // Bread Units
  xe_per_100g: number; // Base 12g standard value
  xe_per_100g_10g_std?: number; // Base 10g standard value
  grams_per_xe: number; // Grams needed for 1 XE (under 12g standard)
  grams_per_xe_10g_std?: number; // Grams needed for 1 XE (under 10g standard)
  carbsPerXE?: number; // 10 or 12

  // Serving & Measurement
  default_portion_g: number;
  isCountable?: boolean;
  unitLabel?: string; // e.g. "шт", "кусок", "ст. ложка", "стакан"
  servingOptions?: FoodServingOption[];

  // Food metadata & state
  state: FoodState;
  preparationMethod?: string;
  ediblePartPercent?: number;
  gi?: number; // Glycemic Index
  gl?: number; // Glycemic Load
  clinicalNote?: string;
  
  // Brand & Barcode
  brand?: string;
  region?: string;
  barcodes?: string[];

  // Verification & Source
  source: 'reference' | 'custom' | 'label' | 'recipe' | 'usda' | 'minzdrav';
  source_type: 'reference' | 'user' | 'recipe';
  sourceId?: string;
  sourceVersion?: string;
  verifiedAt?: string;
  is_estimated: boolean;
  status?: FoodVerificationStatus;
  photoUrl?: string;
}

export interface PortionCalculationResult {
  foodId?: string;
  name: string;
  foodName?: string;
  category?: string;
  weightGrams: number;
  weightG?: number;
  unitCount?: number;
  carbs: number;
  xe: number;
  kcal: number;
  calories: number;
  protein: number;
  fat: number;
  fiber: number;
  sugars?: number;
  gi: number;
  gl?: number;
  glycemicLoad?: number;
  carbsPerXEUsed?: number;
  xeStandard?: XeStandard;
  isEstimated: boolean;
  sourceType?: 'reference' | 'user' | 'label' | 'recipe' | 'estimated';
  clinicalNote?: string;
}

export interface MealCalculationSummary {
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other';
  carbsPerXEStandard: number;
  items: PortionCalculationResult[];
  totalWeightGrams: number;
  totalCarbs: number;
  totalXE: number;
  totalKcal: number;
  totalProtein: number;
  totalFat: number;
  totalFiber: number;
  calculatedAt: string;
  notes?: string;
}

export interface UserRecipeIngredient {
  foodId?: string;
  name: string;
  weightGrams: number;
  carbs: number;
  calories: number;
  protein: number;
  fat: number;
  fiber?: number;
  xe: number;
}

export interface RecipeIngredientItem {
  foodItem: FoodReferenceItem;
  weightG: number;
}

export interface RecipeCalculationResult {
  recipeId: string;
  recipeName: string;
  servingsCount: number;
  totalWeightG: number;
  totalCarbs: number;
  totalXe: number;
  totalCalories: number;
  totalProtein: number;
  totalFat: number;
  totalFiber: number;
  perPortion: {
    weightG: number;
    carbs: number;
    xe: number;
    calories: number;
    protein: number;
    fat: number;
    fiber: number;
  };
  per100g: {
    carbs_per_100g: number;
    kcal_per_100g: number;
    protein_per_100g: number;
    fat_per_100g: number;
    xe_per_100g: number;
    grams_per_xe: number;
  };
  ingredients: PortionCalculationResult[];
  xeStandard: XeStandard;
}

export interface UserRecipeItem {
  id: string;
  name: string;
  portions: number;
  finalDishWeightGrams?: number;
  ingredients: UserRecipeIngredient[];
  totalCarbs: number;
  totalXE: number;
  totalCalories: number;
  totalProteins: number;
  totalFats: number;
  totalFiber?: number;
  
  // Per 100g of finished dish
  carbsPer100g?: number;
  kcalPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  
  // Per 1 single serving
  portionCarbs: number;
  portionXE: number;
  portionCalories: number;
  portionProtein?: number;
  portionFat?: number;
  
  createdAt: string;
  updatedAt?: string;
  carbsPerXEStandard?: number;
  notes?: string;
  instructions?: string;
}

export interface FoodSearchFilter {
  query?: string;
  categoryId?: string;
  state?: FoodState;
  barcode?: string;
  sourceType?: 'reference' | 'user' | 'recipe';
}
