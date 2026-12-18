/**
 * DiabaAI — Unified Insulin Service & Repository Client
 * Seamlessly manages Official Registry, User Profiles, Dose Records and LocalStorage Sync.
 */

import { InsulinProduct, UserInsulinProfile, InsulinDoseRecord, InsulinCategory } from '../types/insulin.types';
import { OFFICIAL_INSULIN_DATABASE } from '../constants/insulinDatabase';
import { calculateVolumeMl } from '../validators/insulinValidator';

const USER_INSULIN_PROFILES_KEY = 'diaba_user_insulin_profiles';
const INSULIN_DOSE_RECORDS_KEY = 'diaba_insulin_dose_records';
const CUSTOM_INSULINS_KEY = 'diaba_custom_insulins';

export class InsulinService {
  /**
   * Get all insulins (Built-in verified registry + any custom products)
   */
  static async getAllInsulins(): Promise<InsulinProduct[]> {
    try {
      const res = await fetch('/api/insulins');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.insulins) && data.insulins.length > 0) {
          return data.insulins;
        }
      }
    } catch (e) {
      console.warn('Network error fetching /api/insulins, using local registry fallback');
    }

    // Fallback: merge official database with custom local items
    const localCustom = this.getLocalCustomInsulins();
    const map = new Map<string, InsulinProduct>();
    OFFICIAL_INSULIN_DATABASE.forEach(item => map.set(item.id, item));
    localCustom.forEach(item => map.set(item.id, item));
    return Array.from(map.values());
  }

  /**
   * Get insulin by ID
   */
  static async getInsulinById(id: string): Promise<InsulinProduct | null> {
    const list = await this.getAllInsulins();
    return list.find(item => item.id === id) || null;
  }

  /**
   * Filter & search insulins
   */
  static async searchInsulins(query: string, category?: InsulinCategory | 'all'): Promise<InsulinProduct[]> {
    const all = await this.getAllInsulins();
    const cleanQ = query.trim().toLowerCase();

    return all.filter(item => {
      if (category && category !== 'all' && item.category !== category) {
        return false;
      }
      if (!cleanQ) return true;

      return (
        item.tradeName.toLowerCase().includes(cleanQ) ||
        item.tradeNameRu.toLowerCase().includes(cleanQ) ||
        item.inn.toLowerCase().includes(cleanQ) ||
        item.innEn.toLowerCase().includes(cleanQ) ||
        item.manufacturer.toLowerCase().includes(cleanQ) ||
        item.categoryLabelRu.toLowerCase().includes(cleanQ)
      );
    });
  }

  /**
   * Get User's Active Insulin Profiles ("Мой инсулин")
   */
  static getUserProfiles(): UserInsulinProfile[] {
    try {
      const raw = localStorage.getItem(USER_INSULIN_PROFILES_KEY);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const hasUserTouched = localStorage.getItem('diaba_user_insulin_profiles_configured');
          if (hasUserTouched || parsed.length > 0) {
            return parsed;
          }
        }
      }
    } catch (e) {
      console.warn('Failed to parse user insulin profiles from localStorage', e);
    }

    // Default pre-configured profiles (e.g. NovoRapid bolus & Lantus basal) ONLY on first-ever launch
    const defaults: UserInsulinProfile[] = [
      {
        id: 'default-user-bolus',
        userId: 'current-user',
        role: 'bolus',
        insulinProductId: 'novorapid-u100',
        tradeName: 'НовоРапид',
        category: 'rapid_acting',
        concentration: 'U-100',
        unitsPerMl: 100,
        penStepUnits: 1.0,
        preferredDevice: 'FlexPen',
        preferredSites: ['abdomen', 'arm'],
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'default-user-basal',
        userId: 'current-user',
        role: 'basal',
        insulinProductId: 'lantus-u100',
        tradeName: 'Лантус',
        category: 'long_acting',
        concentration: 'U-100',
        unitsPerMl: 100,
        penStepUnits: 1.0,
        preferredDevice: 'SoloStar',
        preferredSites: ['thigh', 'buttock'],
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    try {
      localStorage.setItem(USER_INSULIN_PROFILES_KEY, JSON.stringify(defaults));
    } catch {}
    return defaults;
  }

  /**
   * Save or Update a User's Insulin Profile
   */
  static async saveUserProfile(profile: UserInsulinProfile): Promise<void> {
    const list = this.getUserProfiles();
    const existingIdx = list.findIndex(p => p.role === profile.role);

    if (existingIdx >= 0) {
      list[existingIdx] = { ...profile, updatedAt: new Date().toISOString() };
    } else {
      list.push({ ...profile, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }

    // Deduplicate strictly by role: one active profile per role!
    const roleMap = new Map<string, UserInsulinProfile>();
    for (const p of list) {
      if (p.role) {
        roleMap.set(p.role, p);
      }
    }
    const cleanList = Array.from(roleMap.values());

    try {
      localStorage.setItem(USER_INSULIN_PROFILES_KEY, JSON.stringify(cleanList));
      localStorage.setItem('diaba_user_insulin_profiles_configured', 'true');
      if (profile.insulinProductId) {
        localStorage.setItem('diaba_last_selected_insulin_id', profile.insulinProductId);
      }
      if (profile.role === 'bolus') {
        localStorage.setItem('diaba_last_selected_bolus_brand', profile.tradeName);
      } else if (profile.role === 'basal') {
        localStorage.setItem('diaba_last_selected_basal_brand', profile.tradeName);
      }
    } catch (e) {
      console.warn('Error writing user insulin profile to localStorage', e);
    }

    // Sync with root profile across all known profile storage keys
    try {
      const keys = ['dia_user_profile_v2', 'diaba_user_profile'];
      for (const k of keys) {
        const savedProfile = localStorage.getItem(k);
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile);
          if (parsed && typeof parsed === 'object') {
            if (profile.role === 'bolus') {
              parsed.bolusInsulinName = profile.tradeName;
            } else if (profile.role === 'basal') {
              parsed.basalInsulinName = profile.tradeName;
            }
            localStorage.setItem(k, JSON.stringify(parsed));
          }
        }
      }
      // Also sync unified settings snapshot
      const settingsRaw = localStorage.getItem('diaba_user_settings_v4');
      if (settingsRaw) {
        const parsedSettings = JSON.parse(settingsRaw);
        if (parsedSettings && typeof parsedSettings === 'object') {
          if (profile.role === 'bolus') parsedSettings.bolusInsulinName = profile.tradeName;
          if (profile.role === 'basal') parsedSettings.basalInsulinName = profile.tradeName;
          localStorage.setItem('diaba_user_settings_v4', JSON.stringify(parsedSettings));
        }
      }
    } catch {}

    // Dispatch global event for instant UI update across all components
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('diaba_insulin_profile_changed', {
          detail: { role: profile.role, profile, allProfiles: cleanList }
        }));
      }
    } catch {}

    // Server-side sync attempt
    try {
      await fetch('/api/user-insulins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile }),
      });
    } catch (e) {
      // Offline-friendly
    }
  }

  /**
   * Remove or Unset a User's Insulin Profile
   */
  static async removeUserProfile(role: 'bolus' | 'basal'): Promise<void> {
    const list = this.getUserProfiles().filter(p => p.role !== role);
    try {
      localStorage.setItem(USER_INSULIN_PROFILES_KEY, JSON.stringify(list));
      localStorage.setItem('diaba_user_insulin_profiles_configured', 'true');
    } catch (e) {
      console.warn('Error clearing user insulin profile in localStorage', e);
    }

    // Sync with root profile across all storage keys
    try {
      const keys = ['dia_user_profile_v2', 'diaba_user_profile'];
      for (const k of keys) {
        const savedProfile = localStorage.getItem(k);
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile);
          if (parsed && typeof parsed === 'object') {
            if (role === 'bolus') {
              parsed.bolusInsulinName = '';
            } else if (role === 'basal') {
              parsed.basalInsulinName = '';
            }
            localStorage.setItem(k, JSON.stringify(parsed));
          }
        }
      }
      const settingsRaw = localStorage.getItem('diaba_user_settings_v4');
      if (settingsRaw) {
        const parsedSettings = JSON.parse(settingsRaw);
        if (parsedSettings && typeof parsedSettings === 'object') {
          if (role === 'bolus') parsedSettings.bolusInsulinName = '';
          if (role === 'basal') parsedSettings.basalInsulinName = '';
          localStorage.setItem('diaba_user_settings_v4', JSON.stringify(parsedSettings));
        }
      }
      if (role === 'bolus') {
        localStorage.removeItem('diaba_last_selected_bolus_brand');
      } else if (role === 'basal') {
        localStorage.removeItem('diaba_last_selected_basal_brand');
      }
    } catch {}

    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('diaba_insulin_profile_changed', {
          detail: { role, profile: null, allProfiles: list }
        }));
      }
    } catch {}
  }

  /**
   * Log an insulin dose injection
   */
  static async logInsulinDose(dose: Omit<InsulinDoseRecord, 'id' | 'calculatedVolumeMl'>): Promise<InsulinDoseRecord> {
    const calculatedVolumeMl = calculateVolumeMl(dose.units, dose.concentration);
    const newRecord: InsulinDoseRecord = {
      ...dose,
      id: `dose-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      calculatedVolumeMl,
      calculatedAt: new Date().toISOString(),
    };

    const records = this.getDoseRecords();
    records.unshift(newRecord);

    try {
      localStorage.setItem(INSULIN_DOSE_RECORDS_KEY, JSON.stringify(records.slice(0, 500)));
    } catch (e) {
      console.warn('Failed to save dose record to localStorage', e);
    }

    // Server sync
    try {
      await fetch('/api/insulin-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ record: newRecord }),
      });
    } catch {}

    return newRecord;
  }

  /**
   * Get all dose records
   */
  static getDoseRecords(): InsulinDoseRecord[] {
    try {
      const raw = localStorage.getItem(INSULIN_DOSE_RECORDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to load insulin records from localStorage', e);
    }
    return [];
  }

  /**
   * Get custom user/admin added insulins
   */
  static getLocalCustomInsulins(): InsulinProduct[] {
    try {
      const raw = localStorage.getItem(CUSTOM_INSULINS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }

  /**
   * Save custom insulin
   */
  static async saveCustomInsulin(product: InsulinProduct): Promise<void> {
    const list = this.getLocalCustomInsulins();
    const idx = list.findIndex(i => i.id === product.id);
    if (idx >= 0) {
      list[idx] = product;
    } else {
      list.push(product);
    }
    try {
      localStorage.setItem(CUSTOM_INSULINS_KEY, JSON.stringify(list));
    } catch {}

    try {
      await fetch('/api/insulins/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product }),
      });
    } catch {}
  }
}
