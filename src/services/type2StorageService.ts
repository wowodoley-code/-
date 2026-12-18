import { MedicationItem, MedicationLog, WellbeingLog, UserReminder } from '../types';
import { syncDailyRemindersToServer } from './notificationService';

export const TYPE2_STORAGE_KEYS = {
  MEDICATIONS: 'diaba_type2_medications_v1',
  MEDICATION_LOGS: 'diaba_type2_medication_logs_v1',
  WELLBEING_LOGS: 'diaba_type2_wellbeing_logs_v1',
  REMINDERS: 'diaba_type2_reminders_v1',
};

const CUTOFF_TIMESTAMP = new Date('2026-07-30T00:00:00.000Z').getTime();

const filterFromCutoff = <T extends { timestamp?: string; date?: string; id?: string }>(items: T[]): T[] => {
  return items.filter((item) => {
    if (!item) return false;
    if (item.timestamp) {
      const t = new Date(item.timestamp).getTime();
      if (!isNaN(t) && t < CUTOFF_TIMESTAMP) return false;
    } else if (item.date) {
      const t = new Date(`${item.date}T00:00:00.000Z`).getTime();
      if (!isNaN(t) && t < CUTOFF_TIMESTAMP) return false;
    }
    return true;
  });
};

// ==================== MEDICATIONS ====================

export const loadMedications = (): MedicationItem[] => {
  try {
    const raw = localStorage.getItem(TYPE2_STORAGE_KEYS.MEDICATIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Failed to load medications:', e);
  }
  return [];
};

export const saveMedications = (meds: MedicationItem[]): void => {
  try {
    localStorage.setItem(TYPE2_STORAGE_KEYS.MEDICATIONS, JSON.stringify(meds));
    window.dispatchEvent(new CustomEvent('diaba:type2-medications-changed', { detail: meds }));
  } catch (e) {
    console.error('Failed to save medications:', e);
  }
};

export const addMedication = (med: Omit<MedicationItem, 'id'>): MedicationItem => {
  const current = loadMedications();
  const newMed: MedicationItem = {
    ...med,
    id: `med_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    isActive: med.isActive ?? true,
  };
  const updated = [newMed, ...current];
  saveMedications(updated);
  return newMed;
};

export const deleteMedication = (id: string): void => {
  const current = loadMedications();
  const updated = current.filter((m) => m.id !== id);
  saveMedications(updated);
};

export const updateMedication = (id: string, partial: Partial<MedicationItem>): void => {
  const current = loadMedications();
  const updated = current.map((m) => (m.id === id ? { ...m, ...partial } : m));
  saveMedications(updated);
};

// ==================== MEDICATION LOGS ====================

export const loadMedicationLogs = (): MedicationLog[] => {
  try {
    const raw = localStorage.getItem(TYPE2_STORAGE_KEYS.MEDICATION_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return filterFromCutoff(parsed);
    }
  } catch (e) {
    console.error('Failed to load medication logs:', e);
  }
  return [];
};

export const saveMedicationLogs = (logs: MedicationLog[]): void => {
  try {
    const filtered = filterFromCutoff(logs);
    localStorage.setItem(TYPE2_STORAGE_KEYS.MEDICATION_LOGS, JSON.stringify(filtered));
    window.dispatchEvent(new CustomEvent('diaba:type2-med-logs-changed', { detail: filtered }));
  } catch (e) {
    console.error('Failed to save medication logs:', e);
  }
};

export const addMedicationLog = (log: Omit<MedicationLog, 'id'>): MedicationLog => {
  const current = loadMedicationLogs();
  const newLog: MedicationLog = {
    ...log,
    id: `medlog_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
  };
  const updated = [newLog, ...current];
  saveMedicationLogs(updated);
  return newLog;
};

export const deleteMedicationLog = (id: string): void => {
  const current = loadMedicationLogs();
  const updated = current.filter((l) => l.id !== id);
  saveMedicationLogs(updated);
};

// ==================== WELLBEING LOGS ====================

export const loadWellbeingLogs = (): WellbeingLog[] => {
  try {
    const raw = localStorage.getItem(TYPE2_STORAGE_KEYS.WELLBEING_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return filterFromCutoff(parsed);
    }
  } catch (e) {
    console.error('Failed to load wellbeing logs:', e);
  }
  return [];
};

export const saveWellbeingLogs = (logs: WellbeingLog[]): void => {
  try {
    const filtered = filterFromCutoff(logs);
    localStorage.setItem(TYPE2_STORAGE_KEYS.WELLBEING_LOGS, JSON.stringify(filtered));
    window.dispatchEvent(new CustomEvent('diaba:type2-wellbeing-changed', { detail: filtered }));
  } catch (e) {
    console.error('Failed to save wellbeing logs:', e);
  }
};

export const addWellbeingLog = (log: Omit<WellbeingLog, 'id'>): WellbeingLog => {
  const current = loadWellbeingLogs();
  const newLog: WellbeingLog = {
    ...log,
    id: `wb_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
  };
  const updated = [newLog, ...current];
  saveWellbeingLogs(updated);
  return newLog;
};

export const deleteWellbeingLog = (id: string): void => {
  const current = loadWellbeingLogs();
  const updated = current.filter((w) => w.id !== id);
  saveWellbeingLogs(updated);
};

// ==================== REMINDERS ====================

export const DEFAULT_TYPE2_REMINDERS: UserReminder[] = [
  { id: 'rem_1', type: 'glucose', title: 'Измерить сахар натощак', time: '08:00', isEnabled: true },
  { id: 'rem_2', type: 'medication', title: 'Утренний прием лекарств', time: '08:30', isEnabled: true },
  { id: 'rem_3', type: 'food', title: 'Записать обед', time: '13:30', isEnabled: true },
  { id: 'rem_4', type: 'activity', title: 'Дневная прогулка (20-30 мин)', time: '16:00', isEnabled: true },
  { id: 'rem_5', type: 'medication', title: 'Вечерний прием лекарств', time: '19:30', isEnabled: true },
  { id: 'rem_6', type: 'glucose', title: 'Сахар перед сном', time: '22:00', isEnabled: true },
];

export const loadReminders = (): UserReminder[] => {
  try {
    const raw = localStorage.getItem(TYPE2_STORAGE_KEYS.REMINDERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Failed to load reminders:', e);
  }
  return DEFAULT_TYPE2_REMINDERS;
};

export const saveReminders = (reminders: UserReminder[]): void => {
  try {
    localStorage.setItem(TYPE2_STORAGE_KEYS.REMINDERS, JSON.stringify(reminders));
    window.dispatchEvent(new CustomEvent('diaba:type2-reminders-changed', { detail: reminders }));
    syncDailyRemindersToServer(reminders);
  } catch (e) {
    console.error('Failed to save reminders:', e);
  }
};

export const toggleReminder = (id: string): void => {
  const current = loadReminders();
  const updated = current.map((r) => (r.id === id ? { ...r, isEnabled: !r.isEnabled } : r));
  saveReminders(updated);
};

export const addReminder = (rem: Omit<UserReminder, 'id'>): UserReminder => {
  const current = loadReminders();
  const newRem: UserReminder = {
    ...rem,
    id: `rem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
  };
  const updated = [...current, newRem];
  saveReminders(updated);
  return newRem;
};

export const deleteReminder = (id: string): void => {
  const current = loadReminders();
  const updated = current.filter((r) => r.id !== id);
  saveReminders(updated);
};
