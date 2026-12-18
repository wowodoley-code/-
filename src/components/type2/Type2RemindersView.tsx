import React, { useState, useEffect } from 'react';
import { UserReminder, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Bell, 
  Plus, 
  Trash2, 
  Clock, 
  Check, 
  AlertCircle,
  Info,
  Smartphone,
  CheckCircle2,
  Send
} from 'lucide-react';
import { 
  loadReminders, 
  saveReminders, 
  toggleReminder, 
  addReminder, 
  deleteReminder 
} from '../../services/type2StorageService';
import {
  initPushNotifications,
  syncDailyRemindersToServer,
  testBackgroundPushAlert
} from '../../services/notificationService';

interface Type2RemindersViewProps {
  profile: UserProfile;
  isLight?: boolean;
}

export const Type2RemindersView: React.FC<Type2RemindersViewProps> = ({ profile, isLight = false }) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [reminders, setReminders] = useState<UserReminder[]>(() => loadReminders());
  const [showAddForm, setShowAddForm] = useState(false);
  const [pushPermissionStatus, setPushPermissionStatus] = useState<NotificationPermission>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });
  const [testStatusMsg, setTestStatusMsg] = useState<string | null>(null);
  const [isTestingPush, setIsTestingPush] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [type, setType] = useState<UserReminder['type']>('glucose');

  useEffect(() => {
    const handleStorageChange = () => setReminders(loadReminders());
    window.addEventListener('diaba:type2-reminders-changed', handleStorageChange);
    return () => window.removeEventListener('diaba:type2-reminders-changed', handleStorageChange);
  }, []);

  const handleEnablePush = async () => {
    setIsTestingPush(true);
    setTestStatusMsg(null);
    try {
      const ok = await initPushNotifications(true);
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setPushPermissionStatus(Notification.permission);
      }
      if (ok) {
        await syncDailyRemindersToServer(loadReminders());
        setTestStatusMsg(isRu ? '✅ Фоновые уведомления успешно включены! Расписание отправлено на сервер.' : '✅ Background notifications enabled!');
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        setTestStatusMsg(isRu ? '⚠️ Доступ к уведомлениям заблокирован в настройках вашего браузера/телефона.' : '⚠️ Notifications blocked in browser settings.');
      } else {
        setTestStatusMsg(isRu ? '💡 Нажмите "Разрешить" в появившемся диалоговом окне браузера (на iPhone установите приложение на экран «Домой»).' : '💡 Please accept the browser notification permission prompt.');
      }
    } catch (err: any) {
      setTestStatusMsg(err?.message || 'Ошибка включения push');
    } finally {
      setIsTestingPush(false);
    }
  };

  const handleTestPush5s = async () => {
    setIsTestingPush(true);
    setTestStatusMsg(null);
    try {
      const res = await testBackgroundPushAlert(5);
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setPushPermissionStatus(Notification.permission);
      }
      if (res && res.success !== false && res.hasSubscription !== false) {
        if (profile?.email) {
          syncDailyRemindersToServer(loadReminders()).catch(() => null);
        }
        setTestStatusMsg(isRu ? '⏳ Тестовый Push отправлен! Заблокируйте экран телефона — оповещение придет через 5 секунд.' : '⏳ Test push scheduled in 5 sec! Lock screen to verify.');
      } else {
        setTestStatusMsg(
          res?.message ||
            (isRu
              ? '⚠️ Не удалось активировать Web Push на этом устройстве. Проверьте разрешения браузера.'
              : '⚠️ Web Push is not active on this device. Please check browser notification permissions.')
        );
      }
    } catch (e: any) {
      setTestStatusMsg(isRu ? `⚠️ Не удалось отправить пуш: ${e?.message || 'Ошибка'}` : '⚠️ Failed to send test push');
    } finally {
      setIsTestingPush(false);
    }
  };

  const handleToggle = (id: string) => {
    toggleReminder(id);
    setReminders(loadReminders());
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addReminder({
      title: title.trim(),
      time,
      type,
      isEnabled: true,
      daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
    });

    setReminders(loadReminders());
    setTitle('');
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    deleteReminder(id);
    setReminders(loadReminders());
  };

  const getTypeLabel = (t: UserReminder['type']) => {
    const mapRu = {
      glucose: 'Глюкоза',
      medication: 'Лекарства',
      meal: 'Питание',
      activity: 'Активность',
      weight: 'Вес',
      custom: 'Свое',
    };
    const mapEn = {
      glucose: 'Glucose',
      medication: 'Medication',
      meal: 'Meal',
      activity: 'Activity',
      weight: 'Weight',
      custom: 'Custom',
    };
    return isRu ? mapRu[t] || t : mapEn[t] || t;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-transparent border border-teal-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Bell className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Напоминания самоконтроля' : 'Self-Control Reminders'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Настройте удобное расписание для замеров сахара, приема лекарств и прогулок.'
              : 'Set up reminders for glucose checks, medications and walks.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-5 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-teal-500/20 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{isRu ? 'Добавить напоминание' : 'Add Reminder'}</span>
        </button>
      </div>

      {/* Lock Screen Push & Background Reminders Status Card */}
      <div className="p-5 rounded-3xl border border-teal-500/30 bg-[#0d1821] text-white shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">
                  {isRu ? 'Фоновые Push-уведомления на заблокированный экран' : 'Background Lockscreen Push Notifications'}
                </h3>
                {pushPermissionStatus === 'granted' ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3" />
                    {isRu ? 'Активны' : 'Active'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/30">
                    <AlertCircle className="w-3 h-3" />
                    {isRu ? 'Требуется разрешение' : 'Requires permission'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {isRu 
                  ? 'Сервер отправляет Push-сигнал на ваш телефон в точное время, даже когда приложение закрыто и экран выключен.' 
                  : 'Server delivers push alerts to your phone at scheduled time even when closed.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch sm:self-auto">
            {pushPermissionStatus !== 'granted' && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isTestingPush}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-teal-500/20 cursor-pointer disabled:opacity-50"
              >
                <Bell className="w-4 h-4" />
                <span>{isRu ? 'Включить Push' : 'Enable Push'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTestPush5s}
              disabled={isTestingPush}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isRu ? 'Тест Push (5 сек)' : 'Test Push (5s)'}</span>
            </button>
          </div>
        </div>

        {testStatusMsg && (
          <div className="p-3 rounded-2xl bg-teal-950/80 border border-teal-500/40 text-xs font-semibold text-teal-200 animate-fade-in flex items-start gap-2">
            <Info className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
            <span>{testStatusMsg}</span>
          </div>
        )}
      </div>

      {/* Add Reminder Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="p-5 sm:p-6 rounded-3xl border border-teal-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu ? 'Новое напоминание' : 'New Reminder'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Текст напоминания *' : 'Reminder Title *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isRu ? 'Например: Замер сахара перед сном' : 'e.g. Bedtime glucose check'}
                required
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Тип' : 'Category'}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-teal-500"
              >
                <option value="glucose">{isRu ? 'Глюкоза' : 'Glucose'}</option>
                <option value="medication">{isRu ? 'Лекарства' : 'Medication'}</option>
                <option value="meal">{isRu ? 'Питание' : 'Meal'}</option>
                <option value="activity">{isRu ? 'Активность' : 'Activity'}</option>
                <option value="weight">{isRu ? 'Вес' : 'Weight'}</option>
                <option value="custom">{isRu ? 'Другое' : 'Other'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Время' : 'Time'}
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              {isRu ? 'Отмена' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-teal-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-teal-500/20 cursor-pointer"
            >
              {isRu ? 'Создать напоминание' : 'Create Reminder'}
            </button>
          </div>
        </form>
      )}

      {/* Reminders List */}
      <div className="space-y-3">
        {reminders.map((rem) => {
          return (
            <div
              key={rem.id}
              className={`p-4 rounded-2xl border transition flex items-center justify-between gap-4 ${
                rem.isEnabled
                  ? 'bg-white dark:bg-[#0c141d] border-slate-200 dark:border-slate-800 shadow-sm'
                  : 'bg-slate-50 dark:bg-[#080d12] border-slate-200 dark:border-slate-800/50 opacity-60'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {rem.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                    {getTypeLabel(rem.type)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="font-bold">{rem.time}</span>
                  <span>• {isRu ? 'Ежедневно' : 'Daily'}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Toggle switch */}
                <button
                  type="button"
                  onClick={() => handleToggle(rem.id)}
                  className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${
                    rem.isEnabled ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform transform ${
                      rem.isEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(rem.id)}
                  className="p-2 text-slate-400 hover:text-rose-500 transition rounded-lg hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
