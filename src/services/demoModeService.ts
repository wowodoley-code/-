/**
 * DiabaAI Demo Mode Isolation Service
 * 
 * Guarantees:
 * 1. Demo data NEVER enters the user's real storage keys.
 * 2. Demo mode uses an isolated in-memory or sandbox store.
 * 3. An unmistakable visual banner is shown when Demo Mode is active.
 * 4. Exiting Demo Mode cleanly restores the real user environment.
 */

import { GlucoseReading, FoodLog, InsulinLog } from '../types';

const DEMO_ACTIVE_KEY = 'diaba_demo_mode_isolated_active';

export interface DemoSandboxData {
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  insulinLogs: InsulinLog[];
}

export class DemoModeService {
  private static inMemoryDemoData: DemoSandboxData | null = null;

  public static isDemoMode(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
  }

  public static enableDemoMode(): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    this.inMemoryDemoData = this.generateSampleDemoData();
    window.dispatchEvent(new CustomEvent('diaba_demo_mode_changed', { detail: { active: true } }));
  }

  public static disableDemoMode(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(DEMO_ACTIVE_KEY);
    this.inMemoryDemoData = null;
    window.dispatchEvent(new CustomEvent('diaba_demo_mode_changed', { detail: { active: false } }));
  }

  public static getDemoData(): DemoSandboxData {
    if (!this.inMemoryDemoData) {
      this.inMemoryDemoData = this.generateSampleDemoData();
    }
    return this.inMemoryDemoData;
  }

  private static generateSampleDemoData(): DemoSandboxData {
    // Isolated educational sample records, strictly labeled as demo
    const baseDate = '2026-08-01';
    
    const glucoseReadings: GlucoseReading[] = [
      {
        id: 'demo_sample_g1',
        timestamp: `${baseDate}T08:00:00.000Z`,
        value: 5.4,
        unit: 'mmol',
        context: 'fasting',
        note: 'Утренний замер натощак (Демо-пример)',
        source: 'manual',
      },
      {
        id: 'demo_sample_g2',
        timestamp: `${baseDate}T12:30:00.000Z`,
        value: 7.2,
        unit: 'mmol',
        context: 'after_meal',
        note: 'Через 2 часа после обеда (Демо-пример)',
        source: 'manual',
      },
      {
        id: 'demo_sample_g3',
        timestamp: `${baseDate}T19:00:00.000Z`,
        value: 5.8,
        unit: 'mmol',
        context: 'before_meal',
        note: 'Перед ужином (Демо-пример)',
        source: 'manual',
      },
    ];

    const foodLogs: FoodLog[] = [
      {
        id: 'demo_sample_f1',
        timestamp: `${baseDate}T08:15:00.000Z`,
        foodName: 'Овсяная каша с ягодами (Демо)',
        breadUnits: 2.5,
        totalXE: 2.5,
        carbsGrams: 30,
        calories: 220,
        calculatedInsulinDose: 3.0,
      },
      {
        id: 'demo_sample_f2',
        timestamp: `${baseDate}T13:00:00.000Z`,
        foodName: 'Гречка с куриным филе и салатом (Демо)',
        breadUnits: 3.0,
        totalXE: 3.0,
        carbsGrams: 36,
        calories: 380,
        calculatedInsulinDose: 3.6,
      },
    ];

    const insulinLogs: InsulinLog[] = [
      {
        id: 'demo_sample_i1',
        timestamp: `${baseDate}T08:10:00.000Z`,
        type: 'bolus',
        insulinName: 'НовоРапид',
        units: 3.0,
        injectionSite: 'Живот',
        note: 'Болюс на завтрак (Демо)',
      },
      {
        id: 'demo_sample_i2',
        timestamp: `${baseDate}T22:00:00.000Z`,
        type: 'basal',
        insulinName: 'Лантус',
        units: 12.0,
        injectionSite: 'Бедро',
        note: 'Базальный инсулин на ночь (Демо)',
      },
    ];

    return {
      glucoseReadings: glucoseReadings.map(g => ({ ...g, isDemo: true, userId: 'demo' })),
      foodLogs: foodLogs.map(f => ({ ...f, isDemo: true, userId: 'demo' })),
      insulinLogs: insulinLogs.map(i => ({ ...i, isDemo: true, userId: 'demo' })),
    };
  }
}
