import { ActiveTab, UserProfile } from '../types';
import { NavTabId, DEFAULT_PINNED_TAB_IDS, ALL_NAV_TABS } from './navTabsConfig';

export const APP_STORAGE_KEYS = {
  ACTIVE_TAB: 'diaba_active_tab_v2',
  PINNED_TABS: 'diaba_pinned_nav_tabs_v2',
  FIRST_VISIT_DONE: 'diaba_first_visit_nav_selected_v1',
  PROFILE: 'dia_user_profile_v2',
  THEME: 'diabaai_theme',
  LANGUAGE: 'diabaai_language',
  USER_EMAIL: 'diabaai_user_email',
  GLUCOSE: 'dia_glucose_readings_v2',
  FOOD: 'dia_food_logs_v2',
  INSULIN: 'dia_insulin_logs_v2',
  SETTINGS_LAST_SAVED: 'diaba_settings_last_saved_timestamp',
  ADMIN_ACTIVE_TAB: 'diaba_admin_active_tab_v1',
  ADMIN_AUTHED: 'diabaai_admin_authed',
  ADMIN_EMAIL: 'diabaai_admin_email',
  ADMIN_LAST_SAVED: 'diaba_admin_last_saved_timestamp',
  YOOKASSA_CONFIG: 'diaba_yookassa_config_v1',
  ADMIN_PROMO_GEN: 'diaba_admin_promogen_params_v1',
  FOOD_DYNAMICS_ADMIN_ONLY: 'diaba_food_dynamics_admin_only_v1',
} as const;

/**
 * Load whether "Прогноз динамики сахара во времени" in Food XE Tracker is restricted to admin only.
 * Returns true if restricted (admin-only), or false if visible to all users.
 * Defaults to true.
 */
export function loadFoodDynamicsAdminOnly(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEYS.FOOD_DYNAMICS_ADMIN_ONLY);
    if (raw !== null) {
      return raw === 'true';
    }
  } catch (e) {
    console.warn('Failed to load food dynamics admin only setting:', e);
  }
  return true;
}

/**
 * Persist whether "Прогноз динамики сахара во времени" is restricted to admin only.
 * Dispatches a window event so all open views update immediately.
 */
export function saveFoodDynamicsAdminOnly(adminOnly: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEYS.FOOD_DYNAMICS_ADMIN_ONLY, String(adminOnly));
    window.dispatchEvent(new CustomEvent('diaba:food-dynamics-admin-only-changed', {
      detail: { adminOnly }
    }));
    fetch('/api/admin/food-dynamics-visibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminOnly })
    }).catch(() => {});
  } catch (e) {
    console.warn('Failed to save food dynamics admin only setting:', e);
  }
}

export type AdminActiveTab = 'pending' | 'promocodes' | 'chat' | 'plans' | 'sbp' | 'crypto' | 'yookassa' | 'users' | 'telemetry' | 'admins' | 'rustor';

/**
 * Load saved Admin Panel active tab
 */
export function loadSavedAdminActiveTab(fallback: AdminActiveTab = 'pending'): AdminActiveTab {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEYS.ADMIN_ACTIVE_TAB);
    const validTabs: AdminActiveTab[] = ['pending', 'promocodes', 'chat', 'plans', 'sbp', 'crypto', 'yookassa', 'users', 'telemetry', 'admins', 'rustor'];
    if (raw && validTabs.includes(raw as AdminActiveTab)) {
      return raw as AdminActiveTab;
    }
  } catch (e) {
    console.warn('Failed to load admin active tab:', e);
  }
  return fallback;
}

/**
 * Persist Admin Panel active tab
 */
export function saveAdminActiveTab(tab: AdminActiveTab): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEYS.ADMIN_ACTIVE_TAB, tab);
  } catch (e) {
    console.warn('Failed to save admin active tab:', e);
  }
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: '',
  email: '',
  diabetesType: 'type1',
  targetRange: { min: 4.0, max: 7.8 },
  glucoseCorrectionTarget: 4.0,
  targetGlucose: 4.0,
  carbohydrateRatio: 1.2,
  insulinSensitivity: 2.5,
  age: 32,
  weight: 74,
  height: 178,
};

/**
 * Load last active navigation tab from storage or URL parameters
 */
export function loadSavedActiveTab(fallback: ActiveTab = 'dashboard'): ActiveTab {
  if (typeof window === 'undefined') return fallback;
  try {
    // 1. Highest priority: Check URL query parameter (?tab=community_chat or ?openChat=true) or hash (#community_chat)
    // This allows push notifications on locked phone screens to open the chat directly!
    const searchParams = new URLSearchParams(window.location.search);
    const urlTab = searchParams.get('tab');
    const openChat = searchParams.get('openChat');

    if (openChat === 'true' || urlTab === 'community_chat' || urlTab === 'chat' || urlTab === 'community-chat') {
      return 'community_chat';
    }
    if (urlTab) {
      const matched = ALL_NAV_TABS.find((t) => t.activeTab === urlTab || t.id === urlTab);
      if (matched && matched.activeTab) {
        return matched.activeTab as ActiveTab;
      }
    }

    const hash = window.location.hash.replace(/^#/, '');
    if (hash === 'community_chat' || hash === 'chat' || hash === 'community-chat') {
      return 'community_chat';
    }

    // 2. Storage fallback
    const raw = localStorage.getItem(APP_STORAGE_KEYS.ACTIVE_TAB);
    if (raw && ALL_NAV_TABS.some((t) => t.activeTab === raw || t.id === raw)) {
      return raw as ActiveTab;
    }
  } catch (e) {
    console.warn('Failed to load active tab from storage or URL:', e);
  }
  return fallback;
}

/**
 * Persist current active navigation tab
 */
export function saveActiveTab(tab: ActiveTab): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEYS.ACTIVE_TAB, tab);
  } catch (e) {
    console.warn('Failed to save active tab to storage:', e);
  }
}

/**
 * Load user profile with fallback and auto-cleaning of outdated demo names
 */
export function loadSavedProfile(fallback: UserProfile = DEFAULT_USER_PROFILE): UserProfile {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEYS.PROFILE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (parsed.name === 'Александр В.' || parsed.name === 'Александр Смирнов') {
          parsed.name = '';
        }
        return {
          ...fallback,
          ...parsed,
          targetRange: {
            min: parsed.targetRange?.min ?? fallback.targetRange?.min ?? 4.0,
            max: parsed.targetRange?.max ?? fallback.targetRange?.max ?? 7.8,
          },
        };
      }
    }
  } catch (e) {
    console.warn('Failed to load user profile from storage:', e);
  }
  return fallback;
}

/**
 * Persist user profile and trigger timestamp update
 */
export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEYS.PROFILE, JSON.stringify(profile));
    localStorage.setItem(APP_STORAGE_KEYS.SETTINGS_LAST_SAVED, new Date().toISOString());
    const cleanEmail = (profile.email || '').trim();
    if (cleanEmail) {
      localStorage.setItem(APP_STORAGE_KEYS.USER_EMAIL, cleanEmail);
    } else {
      localStorage.removeItem(APP_STORAGE_KEYS.USER_EMAIL);
      localStorage.removeItem('user_email');
      localStorage.removeItem(APP_STORAGE_KEYS.ADMIN_EMAIL);
      localStorage.removeItem(APP_STORAGE_KEYS.ADMIN_AUTHED);
    }
  } catch (e) {
    console.warn('Failed to save user profile to storage:', e);
  }
}

/**
 * Check if initial setup/onboarding was completed
 */
export function isFirstVisitCompleted(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(APP_STORAGE_KEYS.FIRST_VISIT_DONE) === 'true';
  } catch {
    return true;
  }
}

/**
 * Mark first visit as completed so modal never reopens automatically
 */
export function markFirstVisitCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_STORAGE_KEYS.FIRST_VISIT_DONE, 'true');
  } catch (e) {
    console.warn('Failed to mark first visit completed:', e);
  }
}

/**
 * Load pinned nav tab IDs
 */
export function loadSavedPinnedTabs(isAdmin: boolean = false): NavTabId[] {
  if (typeof window === 'undefined') return DEFAULT_PINNED_TAB_IDS;
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEYS.PINNED_TABS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter((id) =>
          ALL_NAV_TABS.some((t) => t.id === id && (!t.adminOnly || isAdmin))
        ) as NavTabId[];
        if (valid.length > 0) return valid;
      }
    }
  } catch (e) {
    console.warn('Failed to load pinned tabs from storage:', e);
  }
  return DEFAULT_PINNED_TAB_IDS.filter((id) => {
    const tab = ALL_NAV_TABS.find((t) => t.id === id);
    return tab && (!tab.adminOnly || isAdmin);
  });
}

/**
 * Persist pinned nav tab IDs
 */
export function savePinnedTabs(tabIds: NavTabId[]): void {
  if (typeof window === 'undefined') return;
  try {
    const safeTabs = tabIds.length > 0 ? tabIds : (['dashboard'] as NavTabId[]);
    localStorage.setItem(APP_STORAGE_KEYS.PINNED_TABS, JSON.stringify(safeTabs));
  } catch (e) {
    console.warn('Failed to save pinned tabs to storage:', e);
  }
}

/**
 * Export all application parameters into a portable JSON backup object
 */
export function exportAllAppSettings(): Record<string, any> {
  const result: Record<string, any> = {
    exportDate: new Date().toISOString(),
    version: '4.0',
  };

  if (typeof window !== 'undefined') {
    for (const [name, key] of Object.entries(APP_STORAGE_KEYS)) {
      try {
        const val = localStorage.getItem(key);
        if (val !== null) {
          try {
            result[name] = JSON.parse(val);
          } catch {
            result[name] = val;
          }
        }
      } catch (e) {
        // ignore
      }
    }
  }

  return result;
}
