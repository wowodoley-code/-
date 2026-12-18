import React, { useState, useRef, useEffect } from 'react';
import { UserProfile, DiabetesType, GlucoseReading, FoodLog, InsulinLog, CommunityChatNotificationSettings } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { LanguageDropdown } from './LanguageDropdown';
import { ZoomControl } from './ZoomControl';
import { InsulinReferenceModal } from './InsulinReferenceModal';
import { DataIntegrityManagerCard } from './DataIntegrityManagerCard';
import { findInsulinReference } from '../data/insulinReferenceDatabase';
import { CommunityChatNotificationModal } from './CommunityChatNotificationModal';
import { ChangeDiabetesTypeModal } from './type2/ChangeDiabetesTypeModal';
import { GoogleAuthCard } from './GoogleAuthCard';
import { syncAuthorizedAdminEmailsFromServer, checkIsAdminUser } from '../data/plansData';
import {
  getChatNotificationSettings,
  saveChatNotificationSettings,
  DEFAULT_CHAT_NOTIFICATION_SETTINGS
} from '../utils/communityChatNotifications';
import { 
  Settings, 
  Save, 
  User, 
  Heart, 
  Check, 
  X, 
  Download, 
  Upload, 
  FileCode, 
  Copy, 
  AlertCircle, 
  CheckCircle2, 
  Database, 
  RefreshCw, 
  ArrowRight, 
  FileText, 
  ShieldCheck,
  Sparkles,
  Layers,
  Syringe,
  Calculator,
  Activity,
  Clock,
  HelpCircle,
  Sliders,
  CheckSquare,
  Globe,
  Compass,
  Smartphone,
  Box,
  Zap,
  ExternalLink,
  FolderArchive,
  BookOpen,
  Bell,
  BellOff,
  Volume2,
  Vibrate,
  Footprints,
  Flame,
  TrendingDown,
  Utensils,
  Target,
  Send,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  PostprandialSettings,
  loadPostprandialSettings,
  savePostprandialSettings,
  loadGlucoseTimerState,
  saveGlucoseTimerState,
  requestNotificationPermission,
  cancelPostprandialReminder,
  sendTestPostprandialNotification,
  GlucoseTimerState,
} from '../utils/glucoseTimer';
import {
  getMotionActivitySettings,
  saveMotionActivitySettings,
  requestAccelerometerPermission,
  startMotionDetection,
  stopMotionDetection,
  getMotionDetectionState,
  simulateMotionActivity,
  setManualActivityLock,
  MotionActivitySettings,
  MotionDetectionState,
  MotionSensitivityLevel,
} from '../utils/motionActivityDetector';

interface SettingsPanelProps {
  profile: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
  glucoseReadings?: GlucoseReading[];
  foodLogs?: FoodLog[];
  insulinLogs?: InsulinLog[];
  onImportFullBackup?: (data: {
    profile?: Partial<UserProfile>;
    readings?: GlucoseReading[];
    foodLogs?: FoodLog[];
    insulinLogs?: InsulinLog[];
    mode: 'replace' | 'merge';
  }) => void;
  onOpenFirstVisitTabModal?: () => void;
  onStartDemoTour?: () => void;
}

interface ParsedBackupSummary {
  raw: any;
  exportDate?: string;
  patientName?: string;
  diabetesType?: string;
  glucoseCount: number;
  foodCount: number;
  insulinCount: number;
  skippedOldCount: number;
  hasProfile: boolean;
}

const MIN_DATE_CUTOFF = new Date("2026-07-30T00:00:00.000Z").getTime();

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ 
  profile, 
  onUpdateProfile,
  glucoseReadings = [],
  foodLogs = [],
  insulinLogs = [],
  onImportFullBackup,
  onOpenFirstVisitTabModal,
  onStartDemoTour,
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [form, setForm] = useState<UserProfile>(profile);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  // Dedicated string inputs for smooth, unrestricted typing and backspacing
  const [ageStr, setAgeStr] = useState<string>(profile.age !== undefined ? String(profile.age) : '32');
  const [heightStr, setHeightStr] = useState<string>(profile.height !== undefined ? String(profile.height) : '178');
  const [weightStr, setWeightStr] = useState<string>(profile.weight !== undefined ? String(profile.weight) : '74');
  const [minGlucoseStr, setMinGlucoseStr] = useState<string>(profile.targetRange?.min !== undefined ? String(profile.targetRange.min) : '4.0');
  const [maxGlucoseStr, setMaxGlucoseStr] = useState<string>(profile.targetRange?.max !== undefined ? String(profile.targetRange.max) : '7.8');
  const [targetGlucoseStr, setTargetGlucoseStr] = useState<string>(
    String(profile.glucoseCorrectionTarget ?? profile.targetGlucose ?? '4.0')
  );
  const [ukStr, setUkStr] = useState<string>(
    profile.carbohydrateRatio !== undefined ? String(profile.carbohydrateRatio) : (profile.icr !== undefined ? String(profile.icr) : '1.2')
  );
  const [isfStr, setIsfStr] = useState<string>(
    profile.insulinSensitivity !== undefined ? String(profile.insulinSensitivity) : (profile.isf !== undefined ? String(profile.isf) : '2.5')
  );
  const [isInsulinRefOpen, setIsInsulinRefOpen] = useState<boolean>(false);

  useEffect(() => {
    setForm(profile);
    setAgeStr(profile.age !== undefined ? String(profile.age) : '32');
    setHeightStr(profile.height !== undefined ? String(profile.height) : '178');
    setWeightStr(profile.weight !== undefined ? String(profile.weight) : '74');
    setMinGlucoseStr(profile.targetRange?.min !== undefined ? String(profile.targetRange.min) : '4.0');
    setMaxGlucoseStr(profile.targetRange?.max !== undefined ? String(profile.targetRange.max) : '7.8');
    setTargetGlucoseStr(String(profile.glucoseCorrectionTarget ?? profile.targetGlucose ?? '4.0'));
    setUkStr(profile.carbohydrateRatio !== undefined ? String(profile.carbohydrateRatio) : (profile.icr !== undefined ? String(profile.icr) : '1.2'));
    setIsfStr(profile.insulinSensitivity !== undefined ? String(profile.insulinSensitivity) : (profile.isf !== undefined ? String(profile.isf) : '2.5'));
  }, [profile]);

  // Accelerometer Motion Activity Recognition state
  const [motionSettings, setMotionSettings] = useState<MotionActivitySettings>(() => getMotionActivitySettings());
  const [motionState, setMotionState] = useState<MotionDetectionState>(() => getMotionDetectionState());
  const [isRequestingSensorPerm, setIsRequestingSensorPerm] = useState<boolean>(false);
  const [sensorFeedbackMsg, setSensorFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleSettingsChange = (e: Event) => {
      const custom = e as CustomEvent<MotionActivitySettings>;
      if (custom.detail) setMotionSettings(custom.detail);
    };
    const handleStateUpdate = (e: Event) => {
      const custom = e as CustomEvent<MotionDetectionState>;
      if (custom.detail) setMotionState(custom.detail);
    };

    window.addEventListener('diaba_motion_settings_changed', handleSettingsChange);
    window.addEventListener('diaba_motion_state_updated', handleStateUpdate);

    let cleanup: (() => void) | undefined;
    if (motionSettings.enabled) {
      cleanup = startMotionDetection((st) => setMotionState(st));
    }

    return () => {
      window.removeEventListener('diaba_motion_settings_changed', handleSettingsChange);
      window.removeEventListener('diaba_motion_state_updated', handleStateUpdate);
      if (cleanup) cleanup();
    };
  }, [motionSettings.enabled]);

  const handleToggleMotionRecognition = async (enabled: boolean) => {
    if (enabled) {
      setIsRequestingSensorPerm(true);
      const granted = await requestAccelerometerPermission();
      setIsRequestingSensorPerm(false);
      const updated = saveMotionActivitySettings({ enabled: true });
      setMotionSettings(updated);
      startMotionDetection((st) => setMotionState(st));
      setSensorFeedbackMsg(granted ? 'Акселерометр подключен и распознает активность' : 'Датчик включен (проверьте разрешения в браузере)');
      setTimeout(() => setSensorFeedbackMsg(null), 4000);
    } else {
      stopMotionDetection();
      const updated = saveMotionActivitySettings({ enabled: false });
      setMotionSettings(updated);
      setSensorFeedbackMsg('Распознавание активности отключено');
      setTimeout(() => setSensorFeedbackMsg(null), 3000);
    }
  };

  const handleUpdateMotionDiscount = (type: 'walking' | 'cycling' | 'running', val: number) => {
    const patch =
      type === 'walking'
        ? { walkingDiscountPercent: val }
        : type === 'cycling'
        ? { cyclingDiscountPercent: val }
        : { runningDiscountPercent: val };
    const updated = saveMotionActivitySettings(patch);
    setMotionSettings(updated);
  };

  const handleUpdateMotionAutoApply = (autoApply: boolean) => {
    const updated = saveMotionActivitySettings({ autoApplyInCalculator: autoApply });
    setMotionSettings(updated);
  };

  const handleUpdateExtraCarbsSuggestion = (extra: boolean) => {
    const updated = saveMotionActivitySettings({ extraCarbsSuggestion: extra });
    setMotionSettings(updated);
  };

  const handleUpdateMotionSensitivity = (sensitivity: MotionSensitivityLevel) => {
    const updated = saveMotionActivitySettings({ sensitivity });
    setMotionSettings(updated);
  };

  // Backup & Import state
  const [chatNotifSettings, setChatNotifSettings] = useState<CommunityChatNotificationSettings>(() => getChatNotificationSettings());
  const [isChatNotifModalOpen, setIsChatNotifModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const syncSettings = () => setChatNotifSettings(getChatNotificationSettings());
    window.addEventListener('diaba:chat-notification-settings-changed', syncSettings);
    return () => window.removeEventListener('diaba:chat-notification-settings-changed', syncSettings);
  }, []);

  // Intelligent Postprandial 2-Hour Reminders state
  const [postprandialSettings, setPostprandialSettings] = useState<PostprandialSettings>(() => loadPostprandialSettings());
  const [activeGlucoseTimer, setActiveGlucoseTimer] = useState<GlucoseTimerState>(() => loadGlucoseTimerState());
  const [testPushStatus, setTestPushStatus] = useState<string | null>(null);
  const [isSendingTestPush, setIsSendingTestPush] = useState<boolean>(false);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(0);

  useEffect(() => {
    const handleSettingsUpdated = (e: Event) => {
      const custom = e as CustomEvent<PostprandialSettings>;
      if (custom.detail) setPostprandialSettings(custom.detail);
    };
    const handleTimerUpdated = (e: Event) => {
      const custom = e as CustomEvent<GlucoseTimerState>;
      if (custom.detail) setActiveGlucoseTimer(custom.detail);
    };

    window.addEventListener('diaba_postprandial_settings_updated', handleSettingsUpdated);
    window.addEventListener('diaba_glucose_timer_updated', handleTimerUpdated);

    // Live countdown interval for active timer
    const interval = setInterval(() => {
      const current = loadGlucoseTimerState();
      setActiveGlucoseTimer(current);
      if (current.isActive && current.targetTime) {
        setTimerRemainingSec(Math.max(0, Math.floor((current.targetTime - Date.now()) / 1000)));
      } else {
        setTimerRemainingSec(0);
      }
    }, 1000);

    return () => {
      window.removeEventListener('diaba_postprandial_settings_updated', handleSettingsUpdated);
      window.removeEventListener('diaba_glucose_timer_updated', handleTimerUpdated);
      clearInterval(interval);
    };
  }, []);

  const handleUpdatePostprandialSettings = (patch: Partial<PostprandialSettings>) => {
    const updated = { ...postprandialSettings, ...patch };
    setPostprandialSettings(updated);
    savePostprandialSettings(updated);

    // When the user explicitly enables Postprandial Control or Web Push lockscreen notifications,
    // request permission & ensure the Service Worker PushSubscription is registered on the server
    if (patch.enabled === true || patch.notifyViaWebPush === true) {
      requestNotificationPermission().catch(() => null);
    }

    // If an active timer is running and soundEnabled changed, sync it with the server timer
    if (patch.soundEnabled !== undefined) {
      const currentTimer = loadGlucoseTimerState();
      if (currentTimer.isActive && currentTimer.targetTime && currentTimer.targetTime > Date.now()) {
        saveGlucoseTimerState({ ...currentTimer, soundEnabled: patch.soundEnabled });
      }
    }
  };

  const handleTestPostprandialPush = async () => {
    setIsSendingTestPush(true);
    setTestPushStatus(null);
    try {
      const res = await sendTestPostprandialNotification();
      setTestPushStatus(res.message);
      setTimeout(() => setTestPushStatus(null), 8000);
    } catch {
      setTestPushStatus(language === 'ru' ? 'Ошибка отправки тестового уведомления' : 'Failed to send test push');
      setTimeout(() => setTestPushStatus(null), 5000);
    } finally {
      setIsSendingTestPush(false);
    }
  };

  const handleCancelActiveTimer = () => {
    cancelPostprandialReminder();
    setActiveGlucoseTimer(loadGlucoseTimerState());
    setTimerRemainingSec(0);
  };

  const [importText, setImportText] = useState<string>('');
  const [showTextarea, setShowTextarea] = useState<boolean>(false);
  const [parsedSummary, setParsedSummary] = useState<ParsedBackupSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Interactive Bolus Simulation State for Testing
  const [simXE, setSimXE] = useState<string>('3.0');
  const [simGlucose, setSimGlucose] = useState<string>('8.5');

  // Confirmation modal for changing diabetes type
  const [pendingDiabetesType, setPendingDiabetesType] = useState<DiabetesType | null>(null);

  // Instant Auto-Save function that guarantees no lost settings
  const autoSaveProfile = (customForm?: Partial<UserProfile>) => {
    const activeForm = customForm ? { ...form, ...customForm } : form;

    const ageVal = customForm?.age !== undefined
      ? customForm.age
      : (parseInt(ageStr) || activeForm.age || 32);

    const heightVal = customForm?.height !== undefined
      ? customForm.height
      : (parseInt(heightStr) || activeForm.height || 178);

    const weightVal = customForm?.weight !== undefined
      ? customForm.weight
      : (parseFloat(weightStr.replace(',', '.')) || activeForm.weight || 74);

    const minG = customForm?.targetRange?.min !== undefined
      ? customForm.targetRange.min
      : (parseFloat(minGlucoseStr.replace(',', '.')) || activeForm.targetRange?.min || 4.0);

    const maxG = customForm?.targetRange?.max !== undefined
      ? customForm.targetRange.max
      : (parseFloat(maxGlucoseStr.replace(',', '.')) || activeForm.targetRange?.max || 7.8);

    const targetG = customForm?.glucoseCorrectionTarget !== undefined
      ? customForm.glucoseCorrectionTarget
      : customForm?.targetGlucose !== undefined
      ? customForm.targetGlucose
      : (parseFloat(targetGlucoseStr.replace(',', '.')) || activeForm.targetGlucose || activeForm.glucoseCorrectionTarget || 4.0);

    const ukVal = customForm?.carbohydrateRatio !== undefined
      ? customForm.carbohydrateRatio
      : (parseFloat(ukStr.replace(',', '.')) || activeForm.carbohydrateRatio || 1.2);

    const isfVal = customForm?.insulinSensitivity !== undefined
      ? customForm.insulinSensitivity
      : (parseFloat(isfStr.replace(',', '.')) || activeForm.insulinSensitivity || 2.5);

    const updatedProfile: UserProfile = {
      ...activeForm,
      age: ageVal,
      height: heightVal,
      weight: weightVal,
      targetRange: {
        min: minG,
        max: maxG,
      },
      glucoseCorrectionTarget: targetG,
      targetGlucose: targetG,
      carbohydrateRatio: ukVal,
      icr: ukVal,
      insulinSensitivity: isfVal,
      isf: isfVal,
    };
    onUpdateProfile(updatedProfile);
    const trimmedEmail = (activeForm.email || '').trim();
    try {
      if (trimmedEmail) {
        localStorage.setItem('diabaai_user_email', trimmedEmail);
        syncAuthorizedAdminEmailsFromServer().then(() => {
          if (!checkIsAdminUser(updatedProfile)) {
            localStorage.removeItem('diabaai_admin_email');
            localStorage.removeItem('diabaai_admin_authed');
          }
        });
      } else {
        localStorage.removeItem('diabaai_user_email');
        localStorage.removeItem('user_email');
        localStorage.removeItem('diabaai_admin_email');
        localStorage.removeItem('diabaai_admin_authed');
      }
    } catch (err) {
      console.warn('Could not save user email:', err);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    autoSaveProfile();
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const diabetesTypes: Array<{ key: DiabetesType; label: string }> = [
    { key: 'type1', label: language === 'ru' ? 'Диабет 1 типа' : 'Type 1 Diabetes' },
    { key: 'type2', label: language === 'ru' ? 'Диабет 2 типа' : 'Type 2 Diabetes' },
    { key: 'prediabetes', label: language === 'ru' ? 'Преддиабет' : 'Prediabetes' },
    { key: 'other', label: language === 'ru' ? 'Другой' : 'Other' },
    { key: 'unknown', label: language === 'ru' ? 'Не указано' : 'Not specified' },
  ];

  // Helper to generate current full JSON backup
  const generateCurrentBackupObject = () => {
    return {
      version: "3.7",
      appName: "DiabaAI",
      exportDate: new Date().toISOString(),
      cutoffDate: "2026-07-30T00:00:00.000Z",
      patientProfile: profile,
      readings: glucoseReadings,
      foodLogs: foodLogs,
      insulinLogs: insulinLogs,
      summary: {
        totalReadings: glucoseReadings.length,
        totalFoodLogs: foodLogs.length,
        totalInsulinLogs: insulinLogs.length,
      }
    };
  };

  // Download JSON Backup
  const handleDownloadBackup = () => {
    const backupObj = generateCurrentBackupObject();
    const jsonStr = JSON.stringify(backupObj, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DiabaAI_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Copy JSON to clipboard
  const handleCopyBackup = () => {
    const backupObj = generateCurrentBackupObject();
    navigator.clipboard.writeText(JSON.stringify(backupObj, null, 2));
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  // Validate and parse incoming JSON string or object
  const parseAndValidateJSON = (jsonString: string) => {
    setImportError(null);
    setImportSuccessMessage(null);
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error(language === 'ru' ? 'Данные не являются объектом JSON.' : 'Data is not a valid JSON object.');
      }

      // Check extracted fields
      const pProfile = parsed.patientProfile || parsed.profile || parsed.userProfile;
      const rawReadings = Array.isArray(parsed.readings) ? parsed.readings : (Array.isArray(parsed.glucoseReadings) ? parsed.glucoseReadings : []);
      const rawFoods = Array.isArray(parsed.foodLogs) ? parsed.foodLogs : (Array.isArray(parsed.foods) ? parsed.foods : []);
      const rawInsulins = Array.isArray(parsed.insulinLogs) ? parsed.insulinLogs : (Array.isArray(parsed.insulins) ? parsed.insulins : []);

      if (!pProfile && rawReadings.length === 0 && rawFoods.length === 0 && rawInsulins.length === 0) {
        throw new Error(language === 'ru' ? 'В файле не найдено записей дневника диабета или профиля.' : 'No diabetes diary logs or profile found in file.');
      }

      let skipped = 0;
      const filterCutoff = (list: any[]) => {
        return list.filter(item => {
          if (!item.timestamp) return false;
          const t = new Date(item.timestamp).getTime();
          if (isNaN(t) || t < MIN_DATE_CUTOFF) {
            skipped++;
            return false;
          }
          return true;
        });
      };

      const validReadings = filterCutoff(rawReadings);
      const validFoods = filterCutoff(rawFoods);
      const validInsulins = filterCutoff(rawInsulins);

      setParsedSummary({
        raw: {
          profile: pProfile,
          readings: validReadings,
          foodLogs: validFoods,
          insulinLogs: validInsulins,
        },
        exportDate: parsed.exportDate,
        patientName: pProfile?.name,
        diabetesType: pProfile?.diabetesType,
        glucoseCount: validReadings.length,
        foodCount: validFoods.length,
        insulinCount: validInsulins.length,
        skippedOldCount: skipped,
        hasProfile: !!pProfile,
      });
    } catch (err: any) {
      setParsedSummary(null);
      setImportError(
        language === 'ru'
          ? `Ошибка разбора JSON: ${err.message || 'Неверный формат файла'}`
          : `JSON parse error: ${err.message || 'Invalid file format'}`
      );
    }
  };

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setImportText(content);
        parseAndValidateJSON(content);
      }
    };
    reader.onerror = () => {
      setImportError(language === 'ru' ? 'Не удалось прочитать файл.' : 'Failed to read file.');
    };
    reader.readAsText(file);
    // Reset file input value so user can re-select the same file if needed
    e.target.value = '';
  };

  // Apply imported data
  const handleApplyImport = (mode: 'replace' | 'merge') => {
    if (!parsedSummary) return;

    if (onImportFullBackup) {
      onImportFullBackup({
        profile: parsedSummary.raw.profile,
        readings: parsedSummary.raw.readings,
        foodLogs: parsedSummary.raw.foodLogs,
        insulinLogs: parsedSummary.raw.insulinLogs,
        mode,
      });
    }

    if (parsedSummary.raw.profile) {
      setForm(prev => ({
        ...prev,
        ...parsedSummary.raw.profile,
        targetRange: {
          ...prev.targetRange,
          ...(parsedSummary.raw.profile?.targetRange || {})
        }
      }));
    }

    const actionText = language === 'ru'
      ? (mode === 'replace' ? 'полностью заменены' : 'объединены')
      : (mode === 'replace' ? 'fully replaced' : 'merged');

    setImportSuccessMessage(
      language === 'ru'
        ? `✅ Все данные успешно перенесены (${actionText})! Сахар: ${parsedSummary.glucoseCount}, Еда: ${parsedSummary.foodCount}, Инсулин: ${parsedSummary.insulinCount}${parsedSummary.hasProfile ? ', Профиль обновлен' : ''}.`
        : `✅ All data successfully transferred (${actionText})! Glucose: ${parsedSummary.glucoseCount}, Food: ${parsedSummary.foodCount}, Insulin: ${parsedSummary.insulinCount}${parsedSummary.hasProfile ? ', Profile updated' : ''}.`
    );
    setParsedSummary(null);
    setImportText('');
    setShowTextarea(false);

    setTimeout(() => {
      setImportSuccessMessage(null);
    }, 6000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* 0. Google Sign-In / OAuth Card */}
      <GoogleAuthCard
        profile={profile}
        onUpdateProfile={onUpdateProfile}
      />

      {/* 1. Main Profile Settings Form */}
      <form 
        id="settings-profile-general-card"
        onSubmit={handleSubmit} 
        className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-6 transition-colors`}
      >
        {/* Header */}
        <div className={`border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-4`}>
          <div className="space-y-1">
            <h2 className={`text-base sm:text-lg font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex flex-wrap items-center gap-2`}>
              <Settings className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>{language === 'ru' ? 'Индивидуальные Настройки Профиля' : 'Personal Profile Settings'}</span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${isLight ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/60'}`}>
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                <span>{language === 'ru' ? 'Автосохранение активно' : 'Auto-save active'}</span>
              </span>
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'ru' ? 'Параметры диабета, целевые диапазоны сахара и коэффициенты закрепляются автоматически' : 'Diabetes parameters, target glucose ranges and therapy ratios are automatically saved'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Col: Patient Bio & Type */}
          <div className="space-y-4">
            <h3 className="font-bold text-xs text-teal-600 dark:text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>{language === 'ru' ? 'Личные данные и Тип Диабета' : 'Personal Info & Diabetes Type'}</span>
            </h3>

            <div>
              <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                {language === 'ru' ? 'Имя пациента' : 'Patient name'}
              </label>
              <input
                type="text"
                value={form.name || ''}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onBlur={() => autoSaveProfile()}
                placeholder={language === 'ru' ? 'Имя пациента (например: Александр)' : 'Patient name (e.g. Alex)'}
                className={`w-full px-4 py-2.5 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-[#091117] border-slate-800 text-white placeholder:text-slate-600'} border rounded-xl text-xs focus:outline-none focus:border-teal-400 transition`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                {language === 'ru' ? 'Email аккаунта' : 'Account email'}
              </label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                onBlur={() => autoSaveProfile()}
                placeholder="example@mail.com"
                className={`w-full px-4 py-2.5 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-[#091117] border-slate-800 text-white placeholder:text-slate-600'} border rounded-xl text-xs focus:outline-none focus:border-teal-400 transition`}
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                {language === 'ru' ? 'Тип Диабета' : 'Diabetes Type'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {diabetesTypes.map((t) => (
                  <button
                    type="button"
                    key={t.key}
                    onClick={() => {
                      if (form.diabetesType === t.key) return;
                      setPendingDiabetesType(t.key);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-medium transition text-left cursor-pointer border ${
                      form.diabetesType === t.key
                        ? isLight
                          ? 'bg-teal-500/15 text-teal-800 border-teal-500/50 font-bold'
                          : 'bg-teal-500/20 text-teal-300 border-teal-500/60 font-bold shadow-md shadow-teal-500/10'
                        : isLight
                          ? 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                          : 'bg-[#091117] text-slate-300 border-slate-800 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={`block text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'} mb-1`}>
                  {language === 'ru' ? 'Возраст' : 'Age'}
                </label>
                <input
                  type="number"
                  value={ageStr}
                  onChange={(e) => {
                    setAgeStr(e.target.value);
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) setForm((prev) => ({ ...prev, age: val }));
                  }}
                  onBlur={() => autoSaveProfile()}
                  className={`w-full px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#091117] border-slate-800 text-white'} border rounded-xl text-xs font-semibold focus:outline-none focus:border-teal-400`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'} mb-1`}>
                  {language === 'ru' ? 'Рост (см)' : 'Height (cm)'}
                </label>
                <input
                  type="number"
                  value={heightStr}
                  onChange={(e) => {
                    setHeightStr(e.target.value);
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) setForm((prev) => ({ ...prev, height: val }));
                  }}
                  onBlur={() => autoSaveProfile()}
                  className={`w-full px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#091117] border-slate-800 text-white'} border rounded-xl text-xs font-semibold focus:outline-none focus:border-teal-400`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'} mb-1`}>
                  {language === 'ru' ? 'Вес (кг)' : 'Weight (kg)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={weightStr}
                  onChange={(e) => {
                    setWeightStr(e.target.value);
                    const val = parseFloat(e.target.value.replace(',', '.'));
                    if (!isNaN(val)) setForm((prev) => ({ ...prev, weight: val }));
                  }}
                  onBlur={() => autoSaveProfile()}
                  className={`w-full px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#091117] border-slate-800 text-white'} border rounded-xl text-xs font-semibold focus:outline-none focus:border-teal-400`}
                />
              </div>
            </div>
          </div>

          {/* Right Col: Target Ranges & Bolus Calculation */}
          <div className="space-y-5">
            <h3 className="font-bold text-xs text-teal-600 dark:text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
              <Heart className="w-4 h-4" />
              <span>{language === 'ru' ? 'Целевые Диапазоны & Инсулинотерапия' : 'Target Ranges & Insulin Therapy'}</span>
            </h3>

            {/* Target Ranges */}
            <div className={`grid grid-cols-2 gap-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-4 rounded-2xl border`}>
              <div>
                <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                  {language === 'ru' ? 'Мин. сахар (ммоль/л)' : 'Min. glucose (mmol/L)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={minGlucoseStr}
                  onChange={(e) => {
                    setMinGlucoseStr(e.target.value);
                    const val = parseFloat(e.target.value.replace(',', '.'));
                    if (!isNaN(val)) {
                      setForm((prev) => ({
                        ...prev,
                        targetRange: { ...prev.targetRange, min: val }
                      }));
                    }
                  }}
                  onBlur={() => autoSaveProfile()}
                  className={`w-full px-3 py-2 ${isLight ? 'bg-white border-slate-300 text-teal-700' : 'bg-[#111e28] border-slate-700 text-teal-300'} border rounded-xl text-sm font-bold focus:outline-none focus:border-teal-400`}
                />
              </div>

              <div>
                <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                  {language === 'ru' ? 'Макс. сахар (ммоль/л)' : 'Max. glucose (mmol/L)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={maxGlucoseStr}
                  onChange={(e) => {
                    setMaxGlucoseStr(e.target.value);
                    const val = parseFloat(e.target.value.replace(',', '.'));
                    if (!isNaN(val)) {
                      setForm((prev) => ({
                        ...prev,
                        targetRange: { ...prev.targetRange, max: val }
                      }));
                    }
                  }}
                  onBlur={() => autoSaveProfile()}
                  className={`w-full px-3 py-2 ${isLight ? 'bg-white border-slate-300 text-teal-700' : 'bg-[#111e28] border-slate-700 text-teal-300'} border rounded-xl text-sm font-bold focus:outline-none focus:border-teal-400`}
                />
              </div>
            </div>

            {/* DEDICATED SECTION: Расчет болюса (короткий инсулин) & Коррекция ммоль для свежего замера */}
            <div className={`${isLight ? 'bg-slate-50 border-teal-500/30 shadow-sm' : 'bg-[#091117] border-teal-500/40 shadow-xl shadow-black/40'} p-4 sm:p-5 rounded-2xl border space-y-4`}>
              <div className={`flex items-center justify-between border-b ${isLight ? 'border-slate-200' : 'border-slate-800/80'} pb-3`}>
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                    <Syringe className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-1.5`}>
                      <span>{language === 'ru' ? 'Расчет болюса (короткий инсулин)' : 'Bolus calculation (short-acting)'}</span>
                    </h4>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {language === 'ru' ? 'Настройка коэффициентов и коррекции свежего замера' : 'Ratio settings and correction for fresh readings'}
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${isLight ? 'bg-teal-500/10 text-teal-800 border-teal-500/30' : 'bg-teal-500/20 text-teal-300 border-teal-500/40'} border`}>
                  {language === 'ru' ? 'Болюс / ДПС' : 'Bolus / Correction'}
                </span>
              </div>

              {/* 1. Графа коррекции ммоль для свежего замера */}
              <div id="settings-target-glucose-card" className={`${isLight ? 'bg-white border-teal-500/40' : 'bg-[#111e28] border-teal-500/40'} border rounded-xl p-3.5 space-y-2`}>
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-bold ${isLight ? 'text-teal-800' : 'text-teal-300'} flex items-center gap-1.5`}>
                    <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{language === 'ru' ? 'Коррекция для свежего замера (Целевой СК)' : 'Target blood glucose for correction'}</span>
                  </label>
                  <span className={`text-[10px] ${isLight ? 'text-teal-700' : 'text-teal-400'} font-mono font-semibold`}>
                    {language === 'ru' ? 'ммоль/л' : 'mmol/L'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    step="0.1"
                    min="3.5"
                    max="10.0"
                    value={targetGlucoseStr}
                    onChange={(e) => {
                      setTargetGlucoseStr(e.target.value);
                      const val = parseFloat(e.target.value.replace(',', '.'));
                      if (!isNaN(val)) {
                        setForm((prev) => ({
                          ...prev,
                          glucoseCorrectionTarget: val,
                          targetGlucose: val
                        }));
                      }
                    }}
                    onBlur={() => autoSaveProfile()}
                    className={`w-32 px-3 py-2 ${isLight ? 'bg-slate-50 border-teal-500/60 text-teal-800' : 'bg-[#091117] border-teal-500/60 text-teal-300'} border rounded-xl text-base font-black focus:outline-none focus:ring-1 focus:ring-teal-400`}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[4.0, 5.0, 5.5, 6.0].map((preset) => {
                      const currentVal = parseFloat(targetGlucoseStr.replace(',', '.')) || (form.glucoseCorrectionTarget ?? form.targetGlucose ?? 4.0);
                      const isSelected = Math.abs(currentVal - preset) < 0.05;
                      return (
                        <button
                          type="button"
                          key={preset}
                          onClick={() => {
                            const formatted = preset.toFixed(1);
                            setTargetGlucoseStr(formatted);
                            setForm((prev) => ({
                              ...prev,
                              glucoseCorrectionTarget: preset,
                              targetGlucose: preset
                            }));
                            autoSaveProfile({
                              glucoseCorrectionTarget: preset,
                              targetGlucose: preset
                            });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            isSelected
                              ? 'bg-teal-500 text-slate-950 border-teal-400 shadow-sm font-bold'
                              : isLight
                                ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700 hover:text-white'
                          }`}
                        >
                          {preset.toFixed(1)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Срок актуальности свежего замера */}
              <div className={`${isLight ? 'bg-white border-slate-200' : 'bg-[#111e28] border-slate-800'} border rounded-xl p-3 space-y-2`}>
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1.5`}>
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{language === 'ru' ? 'Срок актуальности свежего замера для расчета' : 'Fresh reading validity timeframe for calculation'}</span>
                  </label>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[15, 30, 45, 60, 90].map((minutes) => {
                    const isSelected = (form.freshGlucoseMaxAgeMinutes ?? 30) === minutes;
                    return (
                      <button
                        type="button"
                        key={minutes}
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            freshGlucoseMaxAgeMinutes: minutes
                          }));
                          autoSaveProfile({ freshGlucoseMaxAgeMinutes: minutes });
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          isSelected
                            ? isLight
                              ? 'bg-teal-500/20 text-teal-800 border-teal-500/60 font-bold'
                              : 'bg-teal-500/20 text-teal-300 border-teal-500/60 font-bold shadow-sm shadow-teal-500/10'
                            : isLight
                              ? 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                              : 'bg-[#091117] text-slate-300 border-slate-800 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        {minutes} {language === 'ru' ? 'мин' : 'min'}
                      </button>
                    );
                  })}
                </div>
                <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'Замер моложе этого времени автоматически активирует расчет ДПС в калькуляторе ХЕ.'
                    : 'A reading taken within this timeframe automatically enables correction bolus in the BU calculator.'}
                </p>
              </div>

              {/* 3. Названия инсулинов & Справочник инсулинов */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} flex items-center gap-1.5`}>
                    <Syringe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{language === 'ru' ? 'Используемые препараты инсулина:' : 'Your insulin medications:'}</span>
                  </span>
                  <button
                    type="button"
                    id="btn-open-insulin-handbook-settings"
                    onClick={() => setIsInsulinRefOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/40 hover:bg-teal-500/25 transition cursor-pointer shadow-sm"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-teal-500" />
                    <span>{language === 'ru' ? 'Справочник инсулинов' : 'Insulin Handbook'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Bolus Insulin */}
                  <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#111e28] border-slate-800'} space-y-2`}>
                    <div className="flex items-center justify-between">
                      <label className={`block text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        {language === 'ru' ? 'Болюсный (короткий / ультракороткий)' : 'Bolus (short-acting)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsInsulinRefOpen(true)}
                        className="text-[10px] text-teal-600 dark:text-teal-400 hover:underline font-semibold"
                      >
                        {language === 'ru' ? 'Выбрать из базы' : 'Pick from database'}
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        value={form.bolusInsulinName || ''}
                        onChange={(e) => setForm({ ...form, bolusInsulinName: e.target.value })}
                        onBlur={() => autoSaveProfile()}
                        placeholder="NovoRapid / Humalog / Fiasp"
                        className={`w-full px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-[#091117] border-slate-700 text-white placeholder:text-slate-600'} border rounded-xl text-xs focus:outline-none focus:border-teal-400`}
                      />
                    </div>

                    {/* Quick presets */}
                    <div className="flex flex-wrap gap-1">
                      {['Фиасп', 'НовоРапид', 'Хумалог', 'Апидра', 'РинЛиз', 'РинФаст'].map((name) => (
                        <button
                          type="button"
                          key={name}
                          onClick={() => {
                            setForm((prev) => ({ ...prev, bolusInsulinName: name }));
                            autoSaveProfile({ bolusInsulinName: name });
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-medium border transition cursor-pointer ${
                            (form.bolusInsulinName || '').toLowerCase().includes(name.toLowerCase())
                              ? 'bg-teal-500 text-slate-950 border-teal-400 font-bold'
                              : isLight
                                ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>

                    {/* Pharmacokinetic summary pill if recognized in DB */}
                    {(() => {
                      const matched = findInsulinReference(form.bolusInsulinName || '');
                      if (!matched) return null;
                      return (
                        <div className={`p-2 rounded-lg text-[10px] ${isLight ? 'bg-teal-50/80 text-teal-900 border border-teal-200' : 'bg-teal-950/40 text-teal-300 border border-teal-800/60'} flex items-start gap-1.5`}>
                          <Clock className="w-3 h-3 text-teal-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">{matched.nameRu}</span>: начало {matched.onsetMinutes} мин, пик {matched.peakDescriptionRu}, действие {matched.durationDescriptionRu}.
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Basal Insulin */}
                  <div className={`p-3 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-[#111e28] border-slate-800'} space-y-2`}>
                    <div className="flex items-center justify-between">
                      <label className={`block text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        {language === 'ru' ? 'Базальный (длинный / фоновый)' : 'Basal (long-acting)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsInsulinRefOpen(true)}
                        className="text-[10px] text-teal-600 dark:text-teal-400 hover:underline font-semibold"
                      >
                        {language === 'ru' ? 'Выбрать из базы' : 'Pick from database'}
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        value={form.basalInsulinName || ''}
                        onChange={(e) => setForm({ ...form, basalInsulinName: e.target.value })}
                        onBlur={() => autoSaveProfile()}
                        placeholder="Lantus / Toujeo / Tresiba / Levemir"
                        className={`w-full px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-[#091117] border-slate-700 text-white placeholder:text-slate-600'} border rounded-xl text-xs focus:outline-none focus:border-teal-400`}
                      />
                    </div>

                    {/* Quick presets */}
                    <div className="flex flex-wrap gap-1">
                      {['Туджео', 'Лантус', 'Тресиба', 'Левемир', 'РинГлар', 'Протафан'].map((name) => (
                        <button
                          type="button"
                          key={name}
                          onClick={() => {
                            setForm((prev) => ({ ...prev, basalInsulinName: name }));
                            autoSaveProfile({ basalInsulinName: name });
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-medium border transition cursor-pointer ${
                            (form.basalInsulinName || '').toLowerCase().includes(name.toLowerCase())
                              ? 'bg-teal-500 text-slate-950 border-teal-400 font-bold'
                              : isLight
                                ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>

                    {/* Pharmacokinetic summary pill if recognized in DB */}
                    {(() => {
                      const matched = findInsulinReference(form.basalInsulinName || '');
                      if (!matched) return null;
                      return (
                        <div className={`p-2 rounded-lg text-[10px] ${isLight ? 'bg-teal-50/80 text-teal-900 border border-teal-200' : 'bg-teal-950/40 text-teal-300 border border-teal-800/60'} flex items-start gap-1.5`}>
                          <Clock className="w-3 h-3 text-teal-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">{matched.nameRu}</span>: {matched.peakDescriptionRu}, действие {matched.durationDescriptionRu}.
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* 4. Коэффициенты УК и ФЧИ (непосредственно над проверкой формулы расчета болюса) */}
              <div id="settings-insulin-ratios-block" className="space-y-2.5">
                {/* Медицинское предупреждение */}
                <div className={`p-3 rounded-2xl border flex items-start gap-2.5 shadow-sm ${
                  isLight
                    ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                    : 'bg-amber-950/30 border-amber-500/50 text-amber-200'
                }`}>
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <span className="font-extrabold block text-slate-900 dark:text-white">
                      {language === 'ru'
                        ? 'УК и ФЧИ заполнять с лечащим врачом-эндокринологом.'
                        : 'ICR and ISF should be filled with your attending endocrinologist.'}
                    </span>
                    <span className={`text-[11px] ${isLight ? 'text-amber-900' : 'text-amber-300/90'} mt-0.5 block`}>
                      {language === 'ru'
                        ? 'Индивидуальные значения подбираются лечащим врачом на основе ваших замеров гликемии и анализа питания.'
                        : 'Individual values must be set by your doctor based on glycemic logs and nutritional history.'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div id="settings-uk-input-card" className={`${isLight ? 'bg-white border-slate-200' : 'bg-[#111e28] border-slate-800'} p-3 rounded-xl border`}>
                    <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                      {language === 'ru' ? 'Углеводный Коэф. (УК)' : 'Carb Ratio (ICR)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={ukStr}
                      onChange={(e) => {
                        setUkStr(e.target.value);
                        const val = parseFloat(e.target.value.replace(',', '.'));
                        if (!isNaN(val)) setForm((prev) => ({ ...prev, carbohydrateRatio: val }));
                      }}
                      onBlur={() => autoSaveProfile()}
                      className={`w-full px-3 py-1.5 ${isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-[#091117] border-slate-700 text-white'} border rounded-lg text-xs font-bold focus:outline-none focus:border-teal-400`}
                    />
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 mt-1 block font-medium">
                      {language === 'ru' ? 'ед. на 1 ХЕ' : 'u per 1 BU'}
                    </span>
                  </div>

                  <div id="settings-isf-input-card" className={`${isLight ? 'bg-white border-slate-200' : 'bg-[#111e28] border-slate-800'} p-3 rounded-xl border`}>
                    <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                      {language === 'ru' ? 'Фактор Чувствит. (ФЧИ)' : 'Insulin Sensitivity (ISF)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={isfStr}
                      onChange={(e) => {
                        setIsfStr(e.target.value);
                        const val = parseFloat(e.target.value.replace(',', '.'));
                        if (!isNaN(val)) setForm((prev) => ({ ...prev, insulinSensitivity: val }));
                      }}
                      onBlur={() => autoSaveProfile()}
                      className={`w-full px-3 py-1.5 ${isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-[#091117] border-slate-700 text-white'} border rounded-lg text-xs font-bold focus:outline-none focus:border-teal-400`}
                    />
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 mt-1 block font-medium">
                      {language === 'ru' ? 'ммоль/л на 1 ед.' : 'mmol/L per 1 u'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5. Интерактивный симулятор / Тестер формулы расчета болюса */}
              <div className={`${isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-gradient-to-br from-[#0c1822] to-[#091117] border-slate-800'} border rounded-xl p-3.5 space-y-3`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} flex items-center gap-1.5`}>
                    <Calculator className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{language === 'ru' ? 'Проверка формулы расчета болюса:' : 'Bolus formula verification:'}</span>
                  </span>
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'} font-mono`}>
                    {language === 'ru'
                      ? `Болюс = (ХЕ × УК) + ((СК - ${form.glucoseCorrectionTarget ?? form.targetGlucose ?? 4.0}) / ФЧИ)`
                      : `Bolus = (BU × ICR) + ((BG - ${form.glucoseCorrectionTarget ?? form.targetGlucose ?? 4.0}) / ISF)`}
                  </span>
                </div>

                <div className={`grid grid-cols-2 gap-2 ${isLight ? 'bg-white border-slate-200' : 'bg-[#091117] border-slate-800/80'} p-2.5 rounded-xl border`}>
                  <div>
                    <label className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'} mb-1`}>
                      {language === 'ru' ? 'Тестовая еда (ХЕ)' : 'Test food (BU)'}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={simXE}
                      onChange={(e) => setSimXE(e.target.value)}
                      className={`w-full ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'} border rounded-lg px-2.5 py-1 text-xs font-bold`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'} mb-1`}>
                      {language === 'ru' ? 'Тестовый замер СК (ммоль/л)' : 'Test glucose (mmol/L)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={simGlucose}
                      onChange={(e) => setSimGlucose(e.target.value)}
                      className={`w-full ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'} border rounded-lg px-2.5 py-1 text-xs font-bold`}
                    />
                  </div>
                </div>

                {(() => {
                  const targetCorrection = form.glucoseCorrectionTarget ?? form.targetGlucose ?? 4.0;
                  const currentUK = form.carbohydrateRatio ?? 1.2;
                  const currentISF = form.insulinSensitivity ?? 2.5;
                  const parsedXE = parseFloat(simXE.replace(',', '.')) || 0;
                  const parsedGl = parseFloat(simGlucose.replace(',', '.')) || 0;

                  const mealUnits = parseFloat((parsedXE * currentUK).toFixed(1));
                  const excessGl = parsedGl - targetCorrection;
                  const corrUnits = currentISF > 0 ? parseFloat((excessGl / currentISF).toFixed(1)) : 0;
                  const totalUnits = Math.max(0, parseFloat((mealUnits + corrUnits).toFixed(1)));

                  return (
                    <div className={`p-2.5 rounded-lg ${isLight ? 'bg-teal-50 border-teal-200 text-slate-700' : 'bg-teal-950/40 border-teal-800/40 text-slate-300'} border text-xs space-y-1.5`}>
                      <div className="flex justify-between text-[11px]">
                        <span>
                          {language === 'ru'
                            ? `1. Доза на еду (${parsedXE} ХЕ × ${currentUK} ед/ХЕ):`
                            : `1. Food dose (${parsedXE} BU × ${currentUK} u/BU):`}
                        </span>
                        <span className={`font-bold ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
                          {mealUnits} {language === 'ru' ? 'ед.' : 'u'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span>
                          {language === 'ru'
                            ? `2. ДПС на замер (${parsedGl} - ${targetCorrection} ммоль/л) / ${currentISF}:`
                            : `2. Correction dose (${parsedGl} - ${targetCorrection} mmol/L) / ${currentISF}:`}
                        </span>
                        <span className={`font-bold ${corrUnits >= 0 ? (isLight ? 'text-amber-700' : 'text-amber-400') : (isLight ? 'text-emerald-700' : 'text-emerald-400')}`}>
                          {corrUnits >= 0 ? `+${corrUnits}` : corrUnits} {language === 'ru' ? 'ед.' : 'u'}
                        </span>
                      </div>
                      <div className={`flex justify-between items-center pt-1 border-t ${isLight ? 'border-teal-200' : 'border-teal-800/40'} text-xs`}>
                        <span className={`font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                          {language === 'ru' ? 'Итого рекомендуемый болюс:' : 'Total recommended bolus:'}
                        </span>
                        <span className={`text-sm font-black ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
                          {totalUnits} {language === 'ru' ? 'ед.' : 'u'} {form.bolusInsulinName || (language === 'ru' ? 'инсулина' : 'insulin')}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions (Save Button at the bottom of the block) */}
        <div className={`pt-5 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'} flex flex-col sm:flex-row items-center justify-between gap-4`}>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{language === 'ru' ? 'Все изменения профиля также сохраняются автоматически при вводе' : 'All profile changes are also automatically saved upon editing'}</span>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs rounded-2xl shadow-md shadow-teal-500/20 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            {isSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{isSaved ? (language === 'ru' ? 'Сохранено!' : 'Saved!') : (language === 'ru' ? 'Сохранить профиль' : 'Save Profile')}</span>
          </button>
        </div>
      </form>

      {/* Accelerometer Motion Activity Recognition Card for XE Calculator */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-5 transition-colors card-3d`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                <Footprints className="w-5 h-5 text-teal-500" />
                <span>{language === 'ru' ? 'Распознавание активности (акселерометр) для калькулятора ХЕ' : 'Motion Activity Recognition (Accelerometer) for BU Calculator'}</span>
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  motionSettings.enabled
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/35'
                    : 'bg-slate-500/20 text-slate-400 border border-slate-600/40'
                }`}
              >
                {motionSettings.enabled ? (language === 'ru' ? 'ВКЛЮЧЕНО' : 'ON') : (language === 'ru' ? 'ВЫКЛЮЧЕНО' : 'OFF')}
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'ru'
                ? 'Автоматическое определение ходьбы, бега и велосипеда через акселерометр и гироскоп (педалирование в кармане и фильтрация дорожной тряски) для защиты от гипогликемии.'
                : 'Automatic detection of walking, running, and cycling via mobile accelerometer & gyroscope (pocket pedaling and road vibration filter) to adjust bolus doses and prevent hypoglycemia.'}
            </p>
          </div>

          {/* Master Enable/Disable Switch (User explicit consent) */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={motionSettings.enabled}
                onChange={(e) => handleToggleMotionRecognition(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>
        </div>

        {sensorFeedbackMsg && (
          <div className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 animate-in fade-in ${
            motionSettings.enabled
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              : 'bg-slate-500/15 text-slate-300 border-slate-700'
          }`}>
            <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{sensorFeedbackMsg}</span>
          </div>
        )}

        {motionSettings.enabled && (
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            {/* Live Sensor Telemetry & Classification Display */}
            <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-950/60 border-slate-800'} space-y-3`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      motionState.currentActivity === 'running'
                        ? 'bg-rose-400'
                        : motionState.currentActivity === 'cycling'
                        ? 'bg-amber-400'
                        : motionState.currentActivity === 'walking'
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                    }`}></span>
                    <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      motionState.currentActivity === 'running'
                        ? 'bg-rose-500'
                        : motionState.currentActivity === 'cycling'
                        ? 'bg-amber-500'
                        : motionState.currentActivity === 'walking'
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                    }`}></span>
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                    <span>{language === 'ru' ? 'Текущий статус датчика:' : 'Current Sensor Status:'}</span>
                    <strong className={`font-mono ${
                      motionState.currentActivity === 'running'
                        ? 'text-rose-400'
                        : motionState.currentActivity === 'cycling'
                        ? 'text-amber-400'
                        : motionState.currentActivity === 'walking'
                        ? 'text-emerald-400'
                        : 'text-sky-400'
                    }`}>
                      {motionState.currentActivity === 'running'
                        ? (language === 'ru' ? '🏃 Бег (Running)' : '🏃 Running')
                        : motionState.currentActivity === 'cycling'
                        ? (language === 'ru' ? '🚴 Велосипед (Cycling)' : '🚴 Cycling')
                        : motionState.currentActivity === 'walking'
                        ? (language === 'ru' ? '🚶 Ходьба (Walking)' : '🚶 Walking')
                        : (language === 'ru' ? '🟢 В покое (Still)' : '🟢 Still (Rest)')}
                    </strong>
                    {motionState.isManualLocked && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/35 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{language === 'ru' ? 'Зафиксирован' : 'Locked'}</span>
                      </span>
                    )}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                  {motionState.cadence > 0 && (
                    <span className="font-bold text-teal-400">
                      {motionState.cadence}{' '}
                      {motionState.currentActivity === 'cycling'
                        ? language === 'ru'
                          ? 'об/мин'
                          : 'rpm'
                        : language === 'ru'
                        ? 'шаг/мин'
                        : 'steps/min'}
                    </span>
                  )}
                  {typeof motionState.rotationRateMagnitude === 'number' && motionState.rotationRateMagnitude > 0 && (
                    <span className="font-bold text-amber-400">
                      🌀 {motionState.rotationRateMagnitude}°/с
                    </span>
                  )}
                  <span>
                    A = {motionState.accelerationMagnitude} м/с²
                  </span>
                  {motionState.isManualLocked && (
                    <button
                      type="button"
                      onClick={() => setManualActivityLock(null)}
                      className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      title={language === 'ru' ? 'Снять фиксацию (авто-датчик)' : 'Unlock mode'}
                    >
                      <Unlock className="w-2.5 h-2.5" />
                      <span>{language === 'ru' ? 'Авто' : 'Auto'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Simulation / Activity mode buttons */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] font-semibold text-slate-500">
                  {language === 'ru' ? 'Режим активности (по умолчанию — по датчикам):' : 'Activity mode (default — by sensors):'}
                </span>
                <button
                  type="button"
                  onClick={() => setManualActivityLock(null)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 ${
                    !motionState.isManualLocked
                      ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-sm'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                  title={language === 'ru' ? 'Автоматическое определение по датчикам (акселерометр + гироскоп)' : 'Automatic sensor detection'}
                >
                  <span>📡 {language === 'ru' ? 'Авто (по датчикам)' : 'Auto (sensors)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (motionState.isManualLocked && motionState.currentActivity === 'walking') {
                      setManualActivityLock(null);
                    } else {
                      setManualActivityLock('walking');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 ${
                    motionState.currentActivity === 'walking'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                  title={language === 'ru' ? 'Включить вручную или снять фиксацию (вернуть авто-датчики)' : 'Lock/unlock Walking mode'}
                >
                  <span>🚶 {language === 'ru' ? 'Ходьба' : 'Walking'}</span>
                  {motionState.isManualLocked && motionState.currentActivity === 'walking' && (
                    <Lock className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (motionState.isManualLocked && motionState.currentActivity === 'cycling') {
                      setManualActivityLock(null);
                    } else {
                      setManualActivityLock('cycling');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 ${
                    motionState.currentActivity === 'cycling'
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-sm'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                  title={
                    language === 'ru'
                      ? 'Отключено по умолчанию — определяется автоматически по датчикам. Нажмите только для ручной фиксации'
                      : 'Disabled by default — auto-detected by sensors. Click only to manually lock'
                  }
                >
                  <span>🚴 {language === 'ru' ? 'Велосипед' : 'Cycling'}</span>
                  {motionState.isManualLocked && motionState.currentActivity === 'cycling' && (
                    <Lock className="w-3 h-3 text-slate-950" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (motionState.isManualLocked && motionState.currentActivity === 'running') {
                      setManualActivityLock(null);
                    } else {
                      setManualActivityLock('running');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 ${
                    motionState.currentActivity === 'running'
                      ? 'bg-rose-500 text-white border-rose-400 shadow-sm'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                  title={language === 'ru' ? 'Включить вручную или снять фиксацию (вернуть авто-датчики)' : 'Lock/unlock Running mode'}
                >
                  <span>🏃 {language === 'ru' ? 'Бег' : 'Running'}</span>
                  {motionState.isManualLocked && motionState.currentActivity === 'running' && (
                    <Lock className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>

            {/* Accelerometer Sensitivity Level */}
            <div className={`p-4 rounded-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'} space-y-3`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-teal-500" />
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {language === 'ru' ? 'Чувствительность датчика акселерометра:' : 'Accelerometer Sensitivity:'}
                  </span>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                  {motionSettings.sensitivity === 'low'
                    ? (language === 'ru' ? 'Низкая (Строгая фильтрация)' : 'Low (Strict)')
                    : motionSettings.sensitivity === 'high'
                    ? (language === 'ru' ? 'Высокая (Чуткая)' : 'High (Sensitive)')
                    : (language === 'ru' ? 'Стандартная (Откалиброванная)' : 'Normal (Calibrated)')}
                </span>
              </div>
              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {language === 'ru'
                  ? 'Отсекает ложные срабатывания, когда телефон лежит на столе, при наборе текста или мелких движениях руки.'
                  : 'Filters out false triggers when phone is on a table, texting, typing, or moving hands.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateMotionSensitivity('low')}
                  className={`p-2.5 rounded-xl text-left border transition cursor-pointer flex flex-col justify-between ${
                    motionSettings.sensitivity === 'low'
                      ? 'bg-teal-500/15 border-teal-500/50 text-teal-900 dark:text-teal-200 ring-1 ring-teal-400/50 font-bold'
                      : isLight
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-850 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-0.5">
                    <span>🛡️ {language === 'ru' ? 'Низкая (Строгая)' : 'Low (Strict)'}</span>
                    {motionSettings.sensitivity === 'low' && <Check className="w-3.5 h-3.5 text-teal-500" />}
                  </div>
                  <span className="text-[10.5px] opacity-80 font-normal">
                    {language === 'ru'
                      ? 'Максимальная защита от ложных шагов. Фиксирует только четкие ритмичные шаги.'
                      : 'Max protection against false steps. Requires firm, steady walking strides.'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateMotionSensitivity('normal')}
                  className={`p-2.5 rounded-xl text-left border transition cursor-pointer flex flex-col justify-between ${
                    (motionSettings.sensitivity === 'normal' || !motionSettings.sensitivity)
                      ? 'bg-teal-500/15 border-teal-500/50 text-teal-900 dark:text-teal-200 ring-1 ring-teal-400/50 font-bold'
                      : isLight
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-850 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-0.5">
                    <span>⚖️ {language === 'ru' ? 'Стандартная (Рекомендуется)' : 'Normal (Recommended)'}</span>
                    {(motionSettings.sensitivity === 'normal' || !motionSettings.sensitivity) && <Check className="w-3.5 h-3.5 text-teal-500" />}
                  </div>
                  <span className="text-[10.5px] opacity-80 font-normal">
                    {language === 'ru'
                      ? 'Откалибрована: отсекает вибрации стола и телефон в руке, точно определяет ходьбу и бег.'
                      : 'Calibrated: rejects desk vibrations and typing, accurately detects walks and runs.'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateMotionSensitivity('high')}
                  className={`p-2.5 rounded-xl text-left border transition cursor-pointer flex flex-col justify-between ${
                    motionSettings.sensitivity === 'high'
                      ? 'bg-teal-500/15 border-teal-500/50 text-teal-900 dark:text-teal-200 ring-1 ring-teal-400/50 font-bold'
                      : isLight
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-850 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-0.5">
                    <span>⚡ {language === 'ru' ? 'Высокая' : 'High (Sensitive)'}</span>
                    {motionSettings.sensitivity === 'high' && <Check className="w-3.5 h-3.5 text-teal-500" />}
                  </div>
                  <span className="text-[10.5px] opacity-80 font-normal">
                    {language === 'ru'
                      ? 'Для мягкой медленной ходьбы или свободного кармана верхней одежды.'
                      : 'For gentle strolls or when phone is loosely in an outer jacket pocket.'}
                  </span>
                </button>
              </div>
            </div>

            {/* Adjustable Parameters Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Walking Discount */}
              <div className={`p-4 rounded-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Footprints className="w-4 h-4 text-emerald-500" />
                    <span>{language === 'ru' ? 'Снижение болюса при ходьбе' : 'Walking Bolus Discount'}</span>
                  </label>
                  <span className="font-mono text-sm font-black text-emerald-400">
                    -{motionSettings.walkingDiscountPercent}%
                  </span>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'При прогулках мышцы сжигают сахар без инсулина. Рекомендуется -20%.'
                    : 'Muscles burn glucose without insulin during walks. -20% recommended.'}
                </p>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[15, 20, 25, 30].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleUpdateMotionDiscount('walking', pct)}
                      className={`py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border text-center ${
                        motionSettings.walkingDiscountPercent === pct
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm font-black'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Cycling Discount */}
              <div className={`p-4 rounded-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span>🚴</span>
                    <span>{language === 'ru' ? 'Снижение на велосипеде' : 'Cycling Bolus Discount'}</span>
                  </label>
                  <span className="font-mono text-sm font-black text-amber-400">
                    -{motionSettings.cyclingDiscountPercent || 30}%
                  </span>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'Велосипед активно включает крупные мышцы ног. Рекомендуется -30%.'
                    : 'Cycling engages large leg muscles and accelerates glucose uptake. -30% recommended.'}
                </p>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[20, 25, 30, 35].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleUpdateMotionDiscount('cycling', pct)}
                      className={`py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border text-center ${
                        (motionSettings.cyclingDiscountPercent || 30) === pct
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm font-black'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Running Discount */}
              <div className={`p-4 rounded-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-rose-500" />
                    <span>{language === 'ru' ? 'Снижение болюса при беге' : 'Running Bolus Discount'}</span>
                  </label>
                  <span className="font-mono text-sm font-black text-rose-400">
                    -{motionSettings.runningDiscountPercent}%
                  </span>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'Интенсивный бег резко усиливает чувствительность к инсулину. Рекомендуется -40%.'
                    : 'Intense running drastically raises insulin sensitivity. -40% recommended.'}
                </p>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[30, 40, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleUpdateMotionDiscount('running', pct)}
                      className={`py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border text-center ${
                        motionSettings.runningDiscountPercent === pct
                          ? 'bg-rose-500 text-white border-rose-400 shadow-sm font-black'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Application Mode in XE Calculator */}
            <div className={`p-4 rounded-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'} space-y-3`}>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-teal-500" />
                <span>{language === 'ru' ? 'Способ применения в Калькуляторе ХЕ:' : 'Application mode in BU Calculator:'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleUpdateMotionAutoApply(false)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    !motionSettings.autoApplyInCalculator
                      ? 'bg-teal-500/15 border-teal-500/50 text-teal-800 dark:text-teal-200 ring-1 ring-teal-400/50 font-bold'
                      : isLight
                      ? 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">{language === 'ru' ? 'Интерактивное подтверждение' : 'Interactive confirmation'}</span>
                    {!motionSettings.autoApplyInCalculator && <Check className="w-4 h-4 text-teal-500" />}
                  </div>
                  <span className="text-[11px] font-normal opacity-80">
                    {language === 'ru'
                      ? 'Калькулятор покажет бейдж активности с кнопкой «Применить скидку». Рекомендуется для строгого контроля.'
                      : 'Calculator shows an activity pill with an "Apply discount" button. Recommended for explicit control.'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateMotionAutoApply(true)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    motionSettings.autoApplyInCalculator
                      ? 'bg-teal-500/15 border-teal-500/50 text-teal-800 dark:text-teal-200 ring-1 ring-teal-400/50 font-bold'
                      : isLight
                      ? 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">{language === 'ru' ? 'Автоматическая коррекция' : 'Automatic correction'}</span>
                    {motionSettings.autoApplyInCalculator && <Check className="w-4 h-4 text-teal-500" />}
                  </div>
                  <span className="text-[11px] font-normal opacity-80">
                    {language === 'ru'
                      ? 'Скидка на активность сразу учитывается в итоговом расчете болюса при обнаружении ходьбы или бега.'
                      : 'Activity discount is automatically deducted in calculated bolus dose when motion is detected.'}
                  </span>
                </button>
              </div>

              {/* Extra Carbs Suggestion Toggle */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    {language === 'ru' ? 'Советы по углеводам (ХЕ) для защиты от гипогликемии' : 'Carb (BU) advice for hypo protection'}
                  </span>
                  <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru'
                      ? 'Подсказка принять +1.0 ХЕ при ходьбе или +2.0 ХЕ перед бегом вместо снижения инсулина.'
                      : 'Suggest taking +1.0 BU for walks or +2.0 BU before runs instead of bolus reduction.'}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={motionSettings.extraCarbsSuggestion}
                    onChange={(e) => handleUpdateExtraCarbsSuggestion(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-500"></div>
                </label>
              </div>
            </div>

            {/* Clinical Explanation Banner */}
            <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
              isLight ? 'bg-amber-50/70 border-amber-200 text-amber-900' : 'bg-amber-950/20 border-amber-500/30 text-amber-200/90'
            }`}>
              <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <strong className="block mb-0.5">
                  {language === 'ru' ? 'Клинический механизм GLUT4:' : 'Clinical GLUT4 Mechanism:'}
                </strong>
                <span>
                  {language === 'ru'
                    ? 'При мышечных сокращениях (ходьба, бег) транспортёры глюкозы GLUT4 перемещаются к клеточной мембране без потребности в инсулине, усиливая чувствительность к болюсу в 1.5–2 раза. Своевременная корректировка дозы на 20–40% надёжно предотвращает отсроченные гипогликемии.'
                    : 'During muscle contractions (walking, running), GLUT4 transporters move to cell membranes independently of insulin, boosting sensitivity 1.5–2x. Timely 20–40% dose reduction prevents exercise-induced hypoglycemia.'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Tab Configuration Card */}
      {onOpenFirstVisitTabModal && (
        <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-4 transition-colors card-3d`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                <Sliders className="w-5 h-5 text-teal-500" />
                <span>{language === 'ru' ? 'Передняя панель вкладок' : 'Front Tabs Panel Setup'}</span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-1`}>
                {language === 'ru'
                  ? 'Выбор предустановки: Главная + Расчет ХЕ, Контроль калорий, Пред-диабет, Спорт МЕТ 1.0 или индивидуальный состав кнопок'
                  : 'Choose presets: Home + BU calc, Calorie Control, Pre-diabetes, Sport MET 1.0 or custom tabs composition'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFirstVisitTabModal}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black text-xs transition shadow-md shadow-teal-500/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{language === 'ru' ? 'Выбрать режим панели' : 'Select Panel Preset'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive Demo Tour Card */}
      {onStartDemoTour && (
        <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-4 transition-colors card-3d`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                <Compass className="w-5 h-5 text-teal-500" />
                <span>{language === 'ru' ? 'Интерактивное обучение DiabaAI' : 'Interactive Demo Tour'}</span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-1`}>
                {language === 'ru'
                  ? 'Пошаговый тур с визуальными подсказками: расчет ХЕ (1 ХЕ = 12 г), быстрый ввод сахара, дневник калорий, программа пред-диабета и ИИ-помощник.'
                  : 'Step-by-step guided tour with interactive tooltips: BU calculation (1 BU = 12g), quick entry, calorie tracking, pre-diabetes, and AI assistant.'}
              </p>
            </div>
            <button
              type="button"
              id="settings-start-demo-tour-btn"
              onClick={onStartDemoTour}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black text-xs transition shadow-md shadow-teal-500/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{language === 'ru' ? 'Пройти обучение' : 'Start Demo Tour'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Interface Language Section */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 transition-colors`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
              <Globe className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>{t('settings_section_language')}</span>
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {t('settings_language_desc')}
            </p>
          </div>
          <div className="shrink-0 w-full sm:w-auto">
            <LanguageDropdown variant="settings" />
          </div>
        </div>
      </div>

      {/* Interface Zoom & Readability Section */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 transition-colors`}>
        <ZoomControl variant="settings" />
      </div>


      {/* Intelligent Postprandial 2-Hour Glucose Reminders & Web Push Card */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-5 transition-colors card-3d`}>
        {/* Card Header & Master Switch */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                <div className="p-1.5 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  <Clock className="w-5 h-5" />
                </div>
                <span>
                  {language === 'ru' 
                    ? 'Постпрандиальный контроль (2 часа после еды)' 
                    : 'Postprandial Glucose Push Alerts (2h after meal)'}
                </span>
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  postprandialSettings.enabled
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : isLight
                    ? 'bg-slate-100 text-slate-500 border border-slate-200'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {postprandialSettings.enabled
                  ? language === 'ru' ? `Включен (${postprandialSettings.durationMinutes} мин)` : `Enabled (${postprandialSettings.durationMinutes}m)`
                  : language === 'ru' ? 'Выключен' : 'Disabled'}
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'ru'
                ? 'Интеллектуальные push-уведомления и звуковые сигналы на телефон через 2 часа после записи приема пищи для контроля компенсации углеводов.'
                : 'Smart lockscreen push notifications and chimes 2 hours after logging meals to verify carbohydrate compensation and bolus efficacy.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => handleUpdatePostprandialSettings({ enabled: !postprandialSettings.enabled })}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                postprandialSettings.enabled ? 'bg-amber-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
              }`}
              role="switch"
              aria-checked={postprandialSettings.enabled}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  postprandialSettings.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Live Countdown Banner if Timer is Currently Running */}
        {activeGlucoseTimer.isActive && activeGlucoseTimer.targetTime && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-teal-500/10 border border-amber-500/40 shadow-lg space-y-2.5 animate-pulse-glow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                  <Clock className="w-4 h-4 animate-spin-slow" />
                </div>
                <div>
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-2">
                    <span>{language === 'ru' ? 'Идет отсчет до замера сахара' : 'Countdown to glucose check'}</span>
                    <span className="font-mono text-sm font-black text-white bg-slate-950/80 px-2 py-0.5 rounded-lg border border-amber-500/40">
                      {Math.floor(timerRemainingSec / 3600) > 0 ? `${Math.floor(timerRemainingSec / 3600)} ч ` : ''}
                      {Math.floor((timerRemainingSec % 3600) / 60)} мин {timerRemainingSec % 60} сек
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {language === 'ru' ? 'Замер запланирован на:' : 'Measurement scheduled at:'}{' '}
                    <strong className="text-amber-200">
                      {new Date(activeGlucoseTimer.targetTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                    </strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCancelActiveTimer}
                className="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-rose-400" />
                <span>{language === 'ru' ? 'Отменить таймер' : 'Cancel Timer'}</span>
              </button>
            </div>

            {/* Attached meal info if present */}
            {activeGlucoseTimer.mealContext && (activeGlucoseTimer.mealContext.mealName || activeGlucoseTimer.mealContext.totalXE) && (
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Utensils className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-semibold text-white">{activeGlucoseTimer.mealContext.mealName || (language === 'ru' ? 'Прием пищи' : 'Meal')}</span>
                  {activeGlucoseTimer.mealContext.totalXE !== undefined && (
                    <span className="text-teal-400 font-bold">({activeGlucoseTimer.mealContext.totalXE} {language === 'ru' ? 'ХЕ' : 'BU'})</span>
                  )}
                  {activeGlucoseTimer.mealContext.bolusUnits !== undefined && (
                    <span className="text-sky-300">+{activeGlucoseTimer.mealContext.bolusUnits} {language === 'ru' ? 'ед.' : 'u.'} {activeGlucoseTimer.mealContext.insulinBrand || ''}</span>
                  )}
                </span>
                <span className="text-emerald-400 text-[11px] font-bold">
                  {language === 'ru' ? 'Цель:' : 'Target:'} &lt; {activeGlucoseTimer.mealContext.targetMax || 7.8} {language === 'ru' ? 'ммоль/л' : 'mmol/L'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Configuration Body (when enabled) */}
        {postprandialSettings.enabled && (
          <div className="space-y-4 pt-1 animate-fade-in">
            {/* Interval Selector */}
            <div className="space-y-2">
              <label className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1.5`}>
                <Clock className="w-4 h-4 text-amber-500" />
                <span>{language === 'ru' ? 'Интервал времени до контрольного замера:' : 'Postprandial reminder interval:'}</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { mins: 60, labelRu: '1 час (60м)', labelEn: '1 hour (60m)', descRu: 'Быстрый подъем', descEn: 'Rapid rise' },
                  { mins: 90, labelRu: '1.5 часа (90м)', labelEn: '1.5 hours (90m)', descRu: 'Ранний пик', descEn: 'Early peak' },
                  { mins: 120, labelRu: '2 часа (120м)', labelEn: '2 hours (120m)', descRu: 'Золотой стандарт ADA', descEn: 'ADA standard', badge: 'ADA' },
                  { mins: 150, labelRu: '2.5 часа (150м)', labelEn: '2.5 hours (150m)', descRu: 'Медленная еда', descEn: 'Slow food' },
                  { mins: 180, labelRu: '3 часа (180м)', labelEn: '3 hours (180m)', descRu: 'Окончание болюса', descEn: 'Bolus tail' },
                ].map((opt) => {
                  const isSelected = postprandialSettings.durationMinutes === opt.mins;
                  return (
                    <button
                      key={opt.mins}
                      type="button"
                      onClick={() => handleUpdatePostprandialSettings({ durationMinutes: opt.mins })}
                      className={`p-3 rounded-2xl border text-left transition relative cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300 ring-2 ring-amber-500/30'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                          : 'bg-[#091117] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.badge && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-black bg-teal-500/20 text-teal-300 border border-teal-500/30">
                          {opt.badge}
                        </span>
                      )}
                      <div className="font-bold text-xs">
                        {language === 'ru' ? opt.labelRu : opt.labelEn}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                        {language === 'ru' ? opt.descRu : opt.descEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Feature Toggles */}
            <div className={`p-4 rounded-2xl ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} border space-y-3 text-xs`}>
              {/* 1. Auto schedule toggle */}
              <div 
                onClick={() => handleUpdatePostprandialSettings({ autoScheduleOnMealSave: !postprandialSettings.autoScheduleOnMealSave })}
                className="flex items-center justify-between cursor-pointer select-none py-1"
              >
                <div className="space-y-0.5 pr-4">
                  <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <Utensils className="w-4 h-4 text-teal-400" />
                    <span>{language === 'ru' ? 'Автозапуск при сохранении любого приема пищи' : 'Auto-schedule when saving any meal'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru'
                      ? 'В дневнике питания, калькуляторе ХЕ или подсчете калорий таймер начнется сразу с возможностью отмены'
                      : 'Automatically sets the 2-hour timer in the diary, BU calculator, or calorie tracker'}
                  </div>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${
                  postprandialSettings.autoScheduleOnMealSave ? 'bg-teal-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    postprandialSettings.autoScheduleOnMealSave ? 'translate-x-4' : 'translate-x-0'
                  }`} />
                </div>
              </div>

              {/* 2. Include meal details in push */}
              <div 
                onClick={() => handleUpdatePostprandialSettings({ includeMealDetailsInPush: !postprandialSettings.includeMealDetailsInPush })}
                className="flex items-center justify-between cursor-pointer select-none py-1 border-t border-slate-200 dark:border-slate-800/80 pt-2.5"
              >
                <div className="space-y-0.5 pr-4">
                  <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>{language === 'ru' ? 'Включать блюдо, расчет ХЕ и дозу болюса в текст пуша' : 'Include meal name, BU and bolus dose in push text'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru'
                      ? 'Например: «2ч после [Обед: Гречка с курицей • 4.2 ХЕ • 4 ед. НовоРапид]. Измерьте сахар. Цель: < 7.8 ммоль/л»'
                      : 'E.g., "2h after [Lunch: 4.2 BU • 4 u. NovoRapid]. Check glucose. Target: < 7.8 mmol/L"'}
                  </div>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${
                  postprandialSettings.includeMealDetailsInPush ? 'bg-amber-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    postprandialSettings.includeMealDetailsInPush ? 'translate-x-4' : 'translate-x-0'
                  }`} />
                </div>
              </div>

              {/* 3. Audio Chime */}
              <div 
                onClick={() => handleUpdatePostprandialSettings({ soundEnabled: !postprandialSettings.soundEnabled })}
                className="flex items-center justify-between cursor-pointer select-none py-1 border-t border-slate-200 dark:border-slate-800/80 pt-2.5"
              >
                <div className="space-y-0.5 pr-4">
                  <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <Volume2 className="w-4 h-4 text-teal-400" />
                    <span>{language === 'ru' ? 'Мелодичный звуковой сигнал при срабатывании' : 'Audio chime alert on trigger'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Гармоничный синтезированный аккорд Web Audio API' : 'Synthesized melodic Web Audio chime'}
                  </div>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${
                  postprandialSettings.soundEnabled ? 'bg-teal-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    postprandialSettings.soundEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`} />
                </div>
              </div>

              {/* 4. Vibration */}
              <div 
                onClick={() => handleUpdatePostprandialSettings({ vibrationEnabled: !postprandialSettings.vibrationEnabled })}
                className="flex items-center justify-between cursor-pointer select-none py-1 border-t border-slate-200 dark:border-slate-800/80 pt-2.5"
              >
                <div className="space-y-0.5 pr-4">
                  <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <Vibrate className="w-4 h-4 text-teal-400" />
                    <span>{language === 'ru' ? 'Виброотклик мобильного телефона' : 'Mobile phone vibration'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Паттерн тройной пульсирующей вибрации' : 'Triple pulse vibration pattern'}
                  </div>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${
                  postprandialSettings.vibrationEnabled ? 'bg-teal-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    postprandialSettings.vibrationEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`} />
                </div>
              </div>

              {/* 5. Web Push & Telegram */}
              <div 
                onClick={() => handleUpdatePostprandialSettings({ notifyViaWebPush: !postprandialSettings.notifyViaWebPush })}
                className="flex items-center justify-between cursor-pointer select-none py-1 border-t border-slate-200 dark:border-slate-800/80 pt-2.5"
              >
                <div className="space-y-0.5 pr-4">
                  <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                    <Smartphone className="w-4 h-4 text-sky-400" />
                    <span>{language === 'ru' ? 'Web Push на экран блокировки (Service Worker)' : 'Lock screen Web Push (Service Worker)'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Доставляется на заблокированный смартфон в фоновом режиме через сервер' : 'Delivered to your phone background/lockscreen'}
                  </div>
                </div>
                <div className={`w-9 h-5 rounded-full transition-colors relative flex items-center px-0.5 shrink-0 ${
                  postprandialSettings.notifyViaWebPush ? 'bg-sky-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                    postprandialSettings.notifyViaWebPush ? 'translate-x-4' : 'translate-x-0'
                  }`} />
                </div>
              </div>
            </div>

            {/* Test Push Button & Target Reminder */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs">
                <Target className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                  {language === 'ru' ? 'Целевой предел сахара через 2 часа:' : 'Target 2h postprandial limit:'}
                </span>
                <span className="font-bold font-mono text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                  &lt; {postprandialSettings.targetMaxMmol || 7.8} {language === 'ru' ? 'ммоль/л' : 'mmol/L'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestPostprandialPush}
                  disabled={isSendingTestPush}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-400 hover:from-amber-400 hover:to-orange-300 text-slate-950 font-black text-xs transition shadow-md shadow-amber-500/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-4 h-4" />
                  <span>
                    {isSendingTestPush
                      ? (language === 'ru' ? 'Отправка...' : 'Sending...')
                      : (language === 'ru' ? 'Проверить: Отправить тестовый Push' : 'Test: Send Sample Push')}
                  </span>
                </button>
              </div>
            </div>

            {testPushStatus && (
              <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-500/40 text-xs font-semibold text-teal-300 flex items-center gap-2 animate-fade-in">
                <Check className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{testPushStatus}</span>
              </div>
            )}

            {/* Clinical Reference Box */}
            <div className="p-3.5 rounded-2xl bg-slate-900/40 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="text-slate-200">
                  {language === 'ru' ? 'Клиническое обоснование 2-часового замера:' : 'Clinical rationale for 2-hour check:'}
                </strong>{' '}
                {language === 'ru'
                  ? 'Через 120 минут после еды завершается активная фаза всасывания углеводов и выходит на спад действие большинства ультракоротких аналогов инсулина (Апидра, НовоРапид, Хумалог, Фиасп). Сахар в норме должен опуститься ниже 7.8 ммоль/л. Своевременный замер защищает от незамеченной гипогликемии или позволяет вовремя ввести коррекционный болюс.'
                  : 'At 120 minutes post-meal, carbohydrate absorption plateaus and rapid-acting insulin analogues reach their tail phase. Glycemia should ideally return below 7.8 mmol/L. Timely verification prevents hidden late hypoglycemia or allows safe corrective action.'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Community Chat Push & Mobile Notifications Card */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-4 transition-colors card-3d`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
                <Bell className="w-5 h-5 text-teal-500" />
                <span>{language === 'ru' ? 'Оповещения чата пользователей' : 'Community Chat Notifications'}</span>
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  chatNotifSettings.enabled
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : isLight
                    ? 'bg-slate-100 text-slate-500 border border-slate-200'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {chatNotifSettings.enabled
                  ? language === 'ru' ? 'Включены' : 'Enabled'
                  : language === 'ru' ? 'Выключены' : 'Disabled'}
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'ru'
                ? 'Звуковые сигналы, вибрация мобильного телефона, системные уведомления и баннеры при появлении новых сообщений от участников сообщества.'
                : 'Audio chimes, phone vibration, push/system alerts, and in-app banners for new incoming peer messages.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsChatNotifModalOpen(true)}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black text-xs transition shadow-md shadow-teal-500/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Sliders className="w-4 h-4" />
            <span>{language === 'ru' ? 'Настроить оповещения' : 'Configure Alerts'}</span>
          </button>
        </div>

        {/* Quick status bar */}
        <div className={`p-3 rounded-2xl ${isLight ? 'bg-slate-50 border border-slate-200/80' : 'bg-[#0b1319] border border-slate-800'} flex flex-wrap items-center gap-3 text-xs`}>
          <div className="flex items-center gap-1.5">
            <Volume2 className={`w-3.5 h-3.5 ${chatNotifSettings.sound && chatNotifSettings.enabled ? 'text-teal-400' : 'text-slate-500'}`} />
            <span className={chatNotifSettings.sound && chatNotifSettings.enabled ? (isLight ? 'text-slate-700' : 'text-slate-200') : 'text-slate-500 line-through'}>
              {language === 'ru' ? 'Звук' : 'Sound'}
            </span>
          </div>
          <span className="text-slate-600 dark:text-slate-700">•</span>
          <div className="flex items-center gap-1.5">
            <Vibrate className={`w-3.5 h-3.5 ${chatNotifSettings.vibration && chatNotifSettings.enabled ? 'text-teal-400' : 'text-slate-500'}`} />
            <span className={chatNotifSettings.vibration && chatNotifSettings.enabled ? (isLight ? 'text-slate-700' : 'text-slate-200') : 'text-slate-500 line-through'}>
              {language === 'ru' ? 'Вибрация' : 'Vibration'}
            </span>
          </div>
          <span className="text-slate-600 dark:text-slate-700">•</span>
          <div className="flex items-center gap-1.5">
            <Smartphone className={`w-3.5 h-3.5 ${chatNotifSettings.systemPush && chatNotifSettings.enabled ? 'text-teal-400' : 'text-slate-500'}`} />
            <span className={chatNotifSettings.systemPush && chatNotifSettings.enabled ? (isLight ? 'text-slate-700' : 'text-slate-200') : 'text-slate-500 line-through'}>
              {language === 'ru' ? 'Push / Браузер' : 'Push / System'}
            </span>
          </div>
          <span className="text-slate-600 dark:text-slate-700">•</span>
          <div className="flex items-center gap-1.5">
            <Sparkles className={`w-3.5 h-3.5 ${chatNotifSettings.inAppBanner && chatNotifSettings.enabled ? 'text-teal-400' : 'text-slate-500'}`} />
            <span className={chatNotifSettings.inAppBanner && chatNotifSettings.enabled ? (isLight ? 'text-slate-700' : 'text-slate-200') : 'text-slate-500 line-through'}>
              {language === 'ru' ? 'Баннер в приложении' : 'In-app Banner'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Data Integrity, Schema Versioning & Auto Recovery Points */}
      <DataIntegrityManagerCard
        isLight={isLight}
        onDataRestored={() => window.location.reload()}
      />

      {/* 3. JSON Backup & Data Transfer Section */}
      <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'} border rounded-3xl p-6 space-y-6 transition-colors`}>
        {/* Header */}
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-4`}>
          <div>
            <h2 className={`text-lg font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
              <Database className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>{language === 'ru' ? 'Резервное копирование и Перенос данных (JSON)' : 'Backup & Data Transfer (JSON)'}</span>
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
              {language === 'ru'
                ? 'Экспорт и импорт полной базы дневника (сахар, еда, инсулин, настройки) для переноса на другое устройство или в другой браузер'
                : 'Export and import your complete diary database (glucose, food, insulin, profile) to transfer between devices or browsers'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyBackup}
              className={`px-3.5 py-2 ${isLight ? 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-200' : 'bg-[#091117] border-slate-800 text-slate-300 hover:text-white hover:bg-slate-900'} border rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer`}
              title={language === 'ru' ? 'Скопировать текущий JSON бэкап' : 'Copy current JSON backup'}
            >
              {isCopied ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
              <span>{isCopied ? (language === 'ru' ? 'Скопировано!' : 'Copied!') : (language === 'ru' ? 'Копировать' : 'Copy')}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBackup}
              className={`px-4 py-2 ${isLight ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100' : 'bg-teal-500/10 border-teal-500/30 text-teal-300 hover:bg-teal-500/20'} border font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer`}
              title={language === 'ru' ? 'Скачать файл бэкапа JSON' : 'Download JSON backup file'}
            >
              <Download className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>{language === 'ru' ? 'Скачать Бэкап' : 'Download Backup'}</span>
            </button>
          </div>
        </div>

        {/* Current Database Statistics Pill */}
        <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-3.5 rounded-2xl border text-xs`}>
          <div>
            <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
              {language === 'ru' ? 'Записей глюкозы:' : 'Glucose readings:'}
            </span>
            <span className="font-bold text-teal-600 dark:text-teal-400 text-sm">{glucoseReadings.length}</span>
          </div>
          <div>
            <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
              {language === 'ru' ? 'Записей еды (ХЕ):' : 'Food entries (BU):'}
            </span>
            <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">{foodLogs.length}</span>
          </div>
          <div>
            <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
              {language === 'ru' ? 'Инъекций инсулина:' : 'Insulin injections:'}
            </span>
            <span className="font-bold text-purple-600 dark:text-purple-400 text-sm">{insulinLogs.length}</span>
          </div>
          <div>
            <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
              {language === 'ru' ? 'Профиль:' : 'Profile:'}
            </span>
            <span className={`font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} text-sm truncate block`}>
              {profile.name || (language === 'ru' ? 'Пациент' : 'Patient')}
            </span>
          </div>
        </div>

        {/* Import Area */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs text-teal-600 dark:text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
              <Upload className="w-4 h-4" />
              <span>{language === 'ru' ? 'Импорт Бэкапа из JSON' : 'Import Backup from JSON'}</span>
            </h3>

            <button
              type="button"
              onClick={() => setShowTextarea(!showTextarea)}
              className="text-xs text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 flex items-center gap-1 transition cursor-pointer"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>
                {showTextarea
                  ? (language === 'ru' ? 'Скрыть текстовое поле' : 'Hide text field')
                  : (language === 'ru' ? 'Вставить текст JSON вручную' : 'Paste JSON text manually')}
              </span>
            </button>
          </div>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json,application/json"
            className="hidden"
          />

          {/* Drag & Drop / File Picker Box */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed ${isLight ? 'border-slate-300 bg-slate-50 hover:bg-slate-100' : 'border-slate-800 bg-[#091117] hover:bg-[#0c1620]'} hover:border-teal-500/50 rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 group`}
          >
            <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 dark:text-teal-400 group-hover:scale-105 transition">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                {language === 'ru' ? 'Нажмите для выбора файла ' : 'Click to select '}
                <span className="text-teal-600 dark:text-teal-400 font-bold">.json</span>
                {language === 'ru' ? ' или перетащите его сюда' : ' file or drag & drop it here'}
              </p>
              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                {language === 'ru'
                  ? 'Поддерживаются файлы бэкапа DiabaAI для полного переноса всех дневников'
                  : 'Supports DiabaAI backup files for complete diary migration'}
              </p>
            </div>
          </div>

          {/* Manual Textarea for JSON */}
          {showTextarea && (
            <div className={`space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-4 rounded-2xl border`}>
              <div className="flex items-center justify-between">
                <label className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {language === 'ru' ? 'Вставьте содержимое JSON бэкапа:' : 'Paste JSON backup content:'}
                </label>
                {importText && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportText('');
                      setParsedSummary(null);
                      setImportError(null);
                    }}
                    className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                  >
                    {language === 'ru' ? 'Очистить' : 'Clear'}
                  </button>
                )}
              </div>
              <textarea
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  if (e.target.value.trim()) {
                    parseAndValidateJSON(e.target.value);
                  } else {
                    setParsedSummary(null);
                    setImportError(null);
                  }
                }}
                placeholder='{"appName": "DiabaAI", "patientProfile": { ... }, "readings": [ ... ]}'
                rows={5}
                className={`w-full px-3 py-2 ${isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#111e28] border-slate-700 text-slate-200'} border rounded-xl text-xs font-mono focus:outline-none focus:border-teal-500`}
              />
            </div>
          )}

          {/* Error Message */}
          {importError && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-500 dark:text-rose-400 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          {/* Success Message Banner */}
          {importSuccessMessage && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold">{importSuccessMessage}</span>
            </div>
          )}

          {/* Parsed JSON Preview & Confirmation Card */}
          {parsedSummary && (
            <div className={`${isLight ? 'bg-white border-teal-500/40 shadow-lg' : 'bg-[#111e28] border-teal-500/40 shadow-2xl shadow-black/50'} border rounded-2xl p-5 space-y-4 animate-fadeIn`}>
              <div className={`flex items-center justify-between border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-3`}>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    {language === 'ru' ? 'Предпросмотр данных для импорта' : 'Import Data Preview'}
                  </h4>
                </div>
                {parsedSummary.exportDate && (
                  <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Дата создания: ' : 'Export date: '}
                    {new Date(parsedSummary.exportDate).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-3 rounded-xl border`}>
                  <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
                    {language === 'ru' ? '👤 Пациент:' : '👤 Patient:'}
                  </span>
                  <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    {parsedSummary.patientName || (language === 'ru' ? 'Не указано' : 'Not specified')}
                  </span>
                </div>
                <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-3 rounded-xl border`}>
                  <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
                    {language === 'ru' ? '🩸 Записей сахара:' : '🩸 Glucose logs:'}
                  </span>
                  <span className="font-bold text-teal-600 dark:text-teal-400">{parsedSummary.glucoseCount}</span>
                </div>
                <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-3 rounded-xl border`}>
                  <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
                    {language === 'ru' ? '🍽️ Записей еды (ХЕ):' : '🍽️ Food logs (BU):'}
                  </span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">{parsedSummary.foodCount}</span>
                </div>
                <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-3 rounded-xl border`}>
                  <span className={`${isLight ? 'text-slate-500' : 'text-slate-400'} block text-[11px]`}>
                    {language === 'ru' ? '💉 Инъекций:' : '💉 Injections:'}
                  </span>
                  <span className="font-bold text-purple-600 dark:text-purple-400">{parsedSummary.insulinCount}</span>
                </div>
              </div>

              {parsedSummary.skippedOldCount > 0 && (
                <p className={`text-[11px] ${isLight ? 'text-slate-600 bg-slate-100 border-slate-200' : 'text-slate-300 bg-slate-950/60 border-slate-800'} flex items-center gap-1.5 p-2.5 rounded-xl border`}>
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>
                    {language === 'ru'
                      ? `Автоматически отфильтровано ${parsedSummary.skippedOldCount} тестовых записей до 30.07.2026.`
                      : `Automatically filtered ${parsedSummary.skippedOldCount} test records prior to 30.07.2026.`}
                  </span>
                </p>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setParsedSummary(null);
                    setImportText('');
                  }}
                  className={`px-4 py-2.5 ${isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'} rounded-xl text-xs font-semibold transition cursor-pointer`}
                >
                  {language === 'ru' ? 'Отмена' : 'Cancel'}
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyImport('merge')}
                  className={`px-4 py-2.5 ${isLight ? 'bg-slate-100 hover:bg-slate-200 text-teal-800 border-teal-200' : 'bg-slate-800 hover:bg-slate-700 text-teal-300 border-teal-500/40'} border rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer`}
                  title={language === 'ru' ? 'Добавить новые записи, не удаляя существующие' : 'Add new entries without deleting existing ones'}
                >
                  <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>{language === 'ru' ? 'Объединить с текущими' : 'Merge with current'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyImport('replace')}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold rounded-xl text-xs shadow-md shadow-teal-500/20 active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  title={language === 'ru' ? 'Перезаписать все дневники и профиль данными из бэкапа' : 'Overwrite all diary logs and profile with backup data'}
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{language === 'ru' ? 'Заменить все данные (Полный перенос)' : 'Replace all data (Full transfer)'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Insulin Handbook Reference Modal */}
      <InsulinReferenceModal
        isOpen={isInsulinRefOpen}
        onClose={() => setIsInsulinRefOpen(false)}
        onSelectBolusInsulin={(name) => {
          setForm((prev) => ({ ...prev, bolusInsulinName: name }));
          autoSaveProfile({ bolusInsulinName: name });
        }}
        onSelectBasalInsulin={(name) => {
          setForm((prev) => ({ ...prev, basalInsulinName: name }));
          autoSaveProfile({ basalInsulinName: name });
        }}
        currentBolusName={form.bolusInsulinName}
        currentBasalName={form.basalInsulinName}
      />

      {/* Community Chat Notifications Configuration Modal */}
      <CommunityChatNotificationModal
        isOpen={isChatNotifModalOpen}
        onClose={() => setIsChatNotifModalOpen(false)}
        theme={theme}
        language={language}
      />

      {/* Change Diabetes Type Confirmation Modal */}
      <ChangeDiabetesTypeModal
        isOpen={pendingDiabetesType !== null}
        onClose={() => setPendingDiabetesType(null)}
        onConfirm={(newType) => {
          setForm((prev) => ({ ...prev, diabetesType: newType }));
          autoSaveProfile({ diabetesType: newType });
          setPendingDiabetesType(null);
        }}
        currentType={form.diabetesType || 'type1'}
        targetType={pendingDiabetesType || 'type1'}
      />

    </div>
  );
};
