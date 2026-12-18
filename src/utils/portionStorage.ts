import { FoodItem } from '../types';

export const PORTION_STORAGE_KEY = 'diaba_last_portion_composition_v2';
export const LAST_USER_PORTION_KEY = 'diaba_last_user_portion_v3';

export interface SavedPortionState {
  items: FoodItem[];
  foodQuery: string;
  aiNote: string;
  savedAt: string;
  isCustomized?: boolean;
  isExplicitlyEmpty?: boolean;
  source?: 'ai_photo' | 'manual' | 'scanner' | 'recipe';
  mealType?: string;
  customItemName?: string;
  customItemWeight?: string;
  customItemCarbs?: string;
  customItemCalories?: string;
  customItemGI?: string;
  useCustomDateTime?: boolean;
  entryDate?: string;
  entryTime?: string;
  customBolusDose?: number | null;
  useGlargineUK?: boolean;
  deductActiveInsulin?: boolean;
  linkedFoodLogId?: string | null;
}

// Fallback items if absolutely nothing has ever been entered
export const DEFAULT_PORTION_ITEMS: FoodItem[] = [];

// In-memory session store
let sessionPortionState: SavedPortionState | null = null;

// Clean up legacy keys if needed safely without wiping current storage key
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('diaba_last_portion_composition');
  } catch (e) {
    // ignore
  }
}

/**
 * Durably saves the last valid user portion (from manual entry, voice diary or AI photo recognition)
 * This history is preserved exclusively for the "Последняя порция" button.
 */
export const saveLastUserPortion = (portion: SavedPortionState) => {
  if (typeof window === 'undefined') return;
  try {
    if (portion.items && portion.items.length > 0 && !portion.isExplicitlyEmpty) {
      const serialized = JSON.stringify({
        ...portion,
        savedAt: portion.savedAt || new Date().toISOString(),
      });
      localStorage.setItem(LAST_USER_PORTION_KEY, serialized);
    }
  } catch (e) {
    console.warn('Error saving last user portion to localStorage:', e);
  }
};

/**
 * Retrieves the last entered or AI photo recognized portion for manual restoration.
 * Falls back to recent food logs in diary if available.
 * NOTE: This is ONLY to be called for the "Последняя порция" button or checking its availability.
 */
export const getLastUserPortion = (): SavedPortionState | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_USER_PORTION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0 && !parsed.isExplicitlyEmpty) {
        return parsed;
      }
    }

    // Fallback: Check if there is any food log in localStorage diary
    const diaryRaw = localStorage.getItem('dia_food_logs_v2');
    if (diaryRaw) {
      const logs = JSON.parse(diaryRaw);
      if (Array.isArray(logs) && logs.length > 0) {
        const sorted = [...logs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        const latest = sorted.find((l) => Array.isArray(l.items) && l.items.length > 0);
        if (latest && latest.items.length > 0) {
          const isPhoto = typeof latest.aiAnalysis === 'string' && (latest.aiAnalysis.includes('фото') || latest.aiAnalysis.includes('Gemini'));
          const fallbackPortion: SavedPortionState = {
            items: latest.items,
            foodQuery: latest.items.map((i: FoodItem) => `${i.name} ${i.weightGrams}г`).join(', '),
            aiNote: latest.aiAnalysis || 'Последний прием пищи из дневника',
            savedAt: latest.timestamp,
            source: isPhoto ? 'ai_photo' : 'manual',
            isCustomized: true,
          };
          return fallbackPortion;
        }
      }
    }
  } catch (e) {
    console.warn('Error retrieving last user portion:', e);
  }
  return null;
};

/**
 * Loads the current active portion composition.
 * RULE: After clearing or when empty, NEVER automatically resurrect previous portions on tab switch or reload!
 * Restoring the previous portion is strictly on-demand via the "Последняя порция" button.
 */
export const loadSavedPortion = (): SavedPortionState => {
  // 1. In-memory session state if active
  if (sessionPortionState) {
    return sessionPortionState;
  }

  // 2. Check localStorage for the active portion state
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(PORTION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          sessionPortionState = parsed;
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading PORTION_STORAGE_KEY:', e);
    }
  }

  // 3. If nothing is stored, start with clean empty state (never auto-fallback to last portion!)
  const emptyState: SavedPortionState = {
    items: [],
    foodQuery: '',
    aiNote: '',
    savedAt: new Date().toISOString(),
    isCustomized: false,
    isExplicitlyEmpty: true,
  };
  sessionPortionState = emptyState;
  return emptyState;
};

/**
 * Updates the portion composition in RAM session memory and localStorage
 * and dispatches a window event so all views immediately sync their state.
 */
export const savePortionToStorage = (state: {
  items: FoodItem[];
  foodQuery?: string;
  aiNote?: string;
  isExplicitlyEmpty?: boolean;
  skipNotify?: boolean;
  source?: 'ai_photo' | 'manual' | 'scanner' | 'recipe';
  mealType?: string;
  customItemName?: string;
  customItemWeight?: string;
  customItemCarbs?: string;
  customItemCalories?: string;
  customItemGI?: string;
  useCustomDateTime?: boolean;
  entryDate?: string;
  entryTime?: string;
  customBolusDose?: number | null;
  useGlargineUK?: boolean;
  deductActiveInsulin?: boolean;
  linkedFoodLogId?: string | null;
}) => {
  const isEmpty = !state.items || state.items.length === 0 || Boolean(state.isExplicitlyEmpty);

  const payload: SavedPortionState = {
    items: state.items || [],
    foodQuery: state.foodQuery ?? '',
    aiNote: state.aiNote ?? '',
    savedAt: new Date().toISOString(),
    isCustomized: true,
    isExplicitlyEmpty: isEmpty,
    source: state.source,
    mealType: state.mealType,
    customItemName: state.customItemName,
    customItemWeight: state.customItemWeight,
    customItemCarbs: state.customItemCarbs,
    customItemCalories: state.customItemCalories,
    customItemGI: state.customItemGI,
    useCustomDateTime: state.useCustomDateTime,
    entryDate: state.entryDate,
    entryTime: state.entryTime,
    customBolusDose: state.customBolusDose,
    useGlargineUK: state.useGlargineUK,
    deductActiveInsulin: state.deductActiveInsulin,
    linkedFoodLogId: state.linkedFoodLogId !== undefined ? state.linkedFoodLogId : sessionPortionState?.linkedFoodLogId,
  };

  sessionPortionState = payload;

  if (typeof window !== 'undefined') {
    try {
      // Always store active portion state (even if empty)
      localStorage.setItem(PORTION_STORAGE_KEY, JSON.stringify(payload));

      // Only save to LAST_USER_PORTION_KEY if valid items were actually provided
      if (!isEmpty && state.items.length > 0) {
        localStorage.setItem(LAST_USER_PORTION_KEY, JSON.stringify(payload));
      }
    } catch (e) {
      console.warn('Error writing portion to localStorage:', e);
    }
  }

  if (typeof window !== 'undefined' && !state.skipNotify) {
    window.dispatchEvent(
      new CustomEvent('diaba_portion_updated', {
        detail: payload,
      })
    );
  }
};

