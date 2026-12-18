import { MASTER_FOOD_DATABASE } from '../constants/foodDatabase';
import { OFFICIAL_FOOD_CATEGORIES } from '../constants/foodCategories';
import {
  FoodCategoryMeta,
  FoodReferenceItem,
  FoodSearchFilter,
  UserRecipeItem,
  XeStandard,
} from '../types/nutrition.types';

import { getLocalizedFoodName } from '../utils/foodTranslator';

const CUSTOM_FOODS_STORAGE_KEY = 'diabaai_custom_foods_v2';
const USER_RECIPES_STORAGE_KEY = 'diabaai_user_recipes_v2';
const XE_STANDARD_STORAGE_KEY = 'diabaai_xe_standard';

export class NutritionDatabaseService {
  private static customFoodsCache: FoodReferenceItem[] | null = null;
  private static userRecipesCache: UserRecipeItem[] | null = null;

  /**
   * Get user's active XE Standard: 10g or 12g (default 12g)
   */
  public static getXeStandard(): XeStandard {
    try {
      const saved = localStorage.getItem(XE_STANDARD_STORAGE_KEY);
      if (saved === '10' || saved === '12') {
        return parseInt(saved, 10) as XeStandard;
      }
    } catch {
      // ignore
    }
    return 12;
  }

  /**
   * Set user's XE standard
   */
  public static setXeStandard(standard: XeStandard): void {
    try {
      localStorage.setItem(XE_STANDARD_STORAGE_KEY, standard.toString());
    } catch {
      // ignore
    }
  }

  /**
   * Get all categories metadata
   */
  public static getCategories(): FoodCategoryMeta[] {
    return OFFICIAL_FOOD_CATEGORIES;
  }

  /**
   * Get all custom foods added by user
   */
  public static getCustomFoods(): FoodReferenceItem[] {
    if (this.customFoodsCache) {
      return this.customFoodsCache;
    }
    try {
      const raw = localStorage.getItem(CUSTOM_FOODS_STORAGE_KEY);
      if (raw) {
        this.customFoodsCache = JSON.parse(raw);
        return this.customFoodsCache || [];
      }
    } catch (e) {
      console.error('Failed to load custom foods from localStorage', e);
    }
    this.customFoodsCache = [];
    return [];
  }

  /**
   * Check if a product with the same name already exists in custom foods
   */
  public static hasCustomFood(name: string): boolean {
    const clean = (name || '').toLowerCase().trim();
    if (!clean) return false;
    return this.getCustomFoods().some(
      (f) => (f.normalizedName || f.name || '').toLowerCase().trim() === clean
    );
  }

  /**
   * Save a new custom food item with automatic deduplication
   */
  public static saveCustomFood(food: FoodReferenceItem): void {
    const cleanName = (food.normalizedName || food.name || '').toLowerCase().trim();
    // Exclude matching id OR matching normalized name to guarantee NO duplicates
    const list = this.getCustomFoods().filter(
      (f) => f.id !== food.id && (f.normalizedName || f.name || '').toLowerCase().trim() !== cleanName
    );
    list.unshift(food);
    this.customFoodsCache = list;
    try {
      localStorage.setItem(CUSTOM_FOODS_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.error('Failed to save custom food to localStorage', e);
    }
  }

  /**
   * Count how many duplicate items currently exist in custom foods
   */
  public static countDuplicates(): number {
    const list = this.getCustomFoods();
    const seen = new Set<string>();
    let count = 0;
    for (const f of list) {
      const key = (f.normalizedName || f.name || '').toLowerCase().trim();
      if (!key) continue;
      if (seen.has(key)) {
        count++;
      } else {
        seen.add(key);
      }
    }
    return count;
  }

  /**
   * Remove duplicates from custom foods (keeps the first/latest occurrence of each food)
   */
  public static removeDuplicates(): { removedCount: number } {
    const list = this.getCustomFoods();
    const seenNames = new Set<string>();
    const seenIds = new Set<string>();
    const uniqueList: FoodReferenceItem[] = [];
    let removedCount = 0;

    for (const food of list) {
      const cleanName = (food.normalizedName || food.name || '').toLowerCase().trim();
      if (!cleanName || seenNames.has(cleanName) || seenIds.has(food.id)) {
        removedCount++;
        continue;
      }
      seenNames.add(cleanName);
      seenIds.add(food.id);
      uniqueList.push(food);
    }

    if (removedCount > 0) {
      this.customFoodsCache = uniqueList;
      try {
        localStorage.setItem(CUSTOM_FOODS_STORAGE_KEY, JSON.stringify(uniqueList));
      } catch (e) {
        console.error('Failed to save deduplicated custom foods', e);
      }
    }

    return { removedCount };
  }

  /**
   * Delete custom food
   */
  public static deleteCustomFood(id: string): void {
    const list = this.getCustomFoods().filter((f) => f.id !== id);
    this.customFoodsCache = list;
    try {
      localStorage.setItem(CUSTOM_FOODS_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.error('Failed to delete custom food from localStorage', e);
    }
  }

  /**
   * Get all user saved recipes
   */
  public static getUserRecipes(): UserRecipeItem[] {
    if (this.userRecipesCache) {
      return this.userRecipesCache;
    }
    try {
      const raw = localStorage.getItem(USER_RECIPES_STORAGE_KEY);
      if (raw) {
        this.userRecipesCache = JSON.parse(raw);
        return this.userRecipesCache || [];
      }
    } catch (e) {
      console.error('Failed to load recipes from localStorage', e);
    }
    this.userRecipesCache = [];
    return [];
  }

  /**
   * Save a user recipe
   */
  public static saveUserRecipe(recipe: UserRecipeItem): void {
    const list = this.getUserRecipes().filter((r) => r.id !== recipe.id);
    list.unshift(recipe);
    this.userRecipesCache = list;
    try {
      localStorage.setItem(USER_RECIPES_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.error('Failed to save recipe to localStorage', e);
    }
  }

  /**
   * Delete user recipe
   */
  public static deleteUserRecipe(id: string): void {
    const list = this.getUserRecipes().filter((r) => r.id !== id);
    this.userRecipesCache = list;
    try {
      localStorage.setItem(USER_RECIPES_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.error('Failed to delete recipe', e);
    }
  }

  /**
   * Get combined master + custom list
   */
  public static getAllFoods(): FoodReferenceItem[] {
    const custom = this.getCustomFoods();
    return [...custom, ...MASTER_FOOD_DATABASE];
  }

  /**
   * Search foods with query, category, state (raw/cooked), barcode, and aliases
   */
  public static searchFoods(filter: FoodSearchFilter): FoodReferenceItem[] {
    let dataset = this.getAllFoods();

    if (filter.categoryId && filter.categoryId !== 'all') {
      if (filter.categoryId === 'custom_user') {
        dataset = this.getCustomFoods();
      } else {
        dataset = dataset.filter((f) => f.categoryId === filter.categoryId);
      }
    }

    if (filter.state) {
      dataset = dataset.filter((f) => f.state === filter.state);
    }

    if (filter.barcode) {
      const barcodeClean = filter.barcode.trim();
      const match = dataset.find((f) => f.barcodes && f.barcodes.includes(barcodeClean));
      if (match) return [match];
    }

    if (filter.query && filter.query.trim()) {
      const q = filter.query.toLowerCase().trim();
      const tokens = q.split(/\s+/).filter(Boolean);

      dataset = dataset.filter((item) => {
        const nameRuMatch = item.name.toLowerCase().includes(q);
        const nameEnMatch = getLocalizedFoodName(item, true).toLowerCase().includes(q);
        const aliasMatch = item.aliases && item.aliases.some((a) => a.toLowerCase().includes(q));
        const brandMatch = item.brand && item.brand.toLowerCase().includes(q);
        const noteMatch = item.clinicalNote && item.clinicalNote.toLowerCase().includes(q);

        if (nameRuMatch || nameEnMatch || aliasMatch || brandMatch || noteMatch) {
          return true;
        }

        // Multi-token match
        return tokens.every(
          (tok) =>
            item.name.toLowerCase().includes(tok) ||
            getLocalizedFoodName(item, true).toLowerCase().includes(tok) ||
            (item.aliases && item.aliases.some((a) => a.toLowerCase().includes(tok)))
        );
      });

      // Sort by relevance (exact match or startsWith gets priority)
      dataset.sort((a, b) => {
        const aName = a.name.toLowerCase();
        const bName = b.name.toLowerCase();
        if (aName === q) return -1;
        if (bName === q) return 1;
        if (aName.startsWith(q) && !bName.startsWith(q)) return -1;
        if (!aName.startsWith(q) && bName.startsWith(q)) return 1;
        return 0;
      });
    }

    return dataset;
  }

  /**
   * Find product by exact or fuzzy name
   */
  public static findByName(name: string): FoodReferenceItem | undefined {
    const q = name.toLowerCase().trim();
    const all = this.getAllFoods();

    // 1. Exact name match
    let match = all.find((f) => f.name.toLowerCase() === q || f.normalizedName === q);
    if (match) return match;

    // 2. Exact alias match
    match = all.find((f) => f.aliases && f.aliases.some((a) => a.toLowerCase() === q));
    if (match) return match;

    // 3. Substring match
    match = all.find((f) => f.name.toLowerCase().includes(q) || (f.aliases && f.aliases.some((a) => a.toLowerCase().includes(q))));
    return match;
  }

  /**
   * Export all user data as JSON backup
   */
  public static exportDatabaseJSON(): string {
    const data = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      xeStandard: this.getXeStandard(),
      customFoods: this.getCustomFoods(),
      userRecipes: this.getUserRecipes(),
      totalMasterFoods: MASTER_FOOD_DATABASE.length,
    };
    return JSON.stringify(data, null, 2);
  }

  /**
   * Import custom foods and recipes from JSON
   */
  public static importDatabaseJSON(jsonStr: string): { importedFoods: number; importedRecipes: number } {
    try {
      const parsed = JSON.parse(jsonStr);
      let importedFoods = 0;
      let importedRecipes = 0;

      if (Array.isArray(parsed.customFoods)) {
        for (const food of parsed.customFoods) {
          if (food.name && typeof food.carbs_per_100g === 'number') {
            this.saveCustomFood(food);
            importedFoods++;
          }
        }
      }

      if (Array.isArray(parsed.userRecipes)) {
        for (const recipe of parsed.userRecipes) {
          if (recipe.name && Array.isArray(recipe.ingredients)) {
            this.saveUserRecipe(recipe);
            importedRecipes++;
          }
        }
      }

      if (parsed.xeStandard === 10 || parsed.xeStandard === 12) {
        this.setXeStandard(parsed.xeStandard);
      }

      return { importedFoods, importedRecipes };
    } catch (e) {
      console.error('Import failed', e);
      throw new Error('Некорректный формат файла резервной копии');
    }
  }
}
