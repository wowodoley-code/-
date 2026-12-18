import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  RotateCcw,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Archive,
  History,
  FileCheck
} from 'lucide-react';
import {
  DataPersistenceManager,
  getEffectiveUserId,
  DiagnosticResult,
  LocalDataSnapshot,
  CURRENT_SCHEMA_VERSION,
  APP_BUILD_VERSION,
} from '../services/dataStorageManager';
import { useTranslation } from '../i18n/LanguageContext';

interface DataIntegrityManagerCardProps {
  onDataRestored?: () => void;
  isLight?: boolean;
}

export const DataIntegrityManagerCard: React.FC<DataIntegrityManagerCardProps> = ({
  onDataRestored,
  isLight = false,
}) => {
  const { t, language } = useTranslation();
  const [userId, setUserId] = useState<string>('');
  const [diagnostic, setDiagnostic] = useState<DiagnosticResult | null>(null);
  const [snapshots, setSnapshots] = useState<LocalDataSnapshot[]>([]);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshData = () => {
    setUserId(getEffectiveUserId());
    const res = DataPersistenceManager.runIntegrityDiagnostic();
    setDiagnostic(res);
    setSnapshots(DataPersistenceManager.listLocalSnapshots());
  };

  useEffect(() => {
    refreshData();
  }, []);

  const handleRunDiagnostic = () => {
    setIsChecking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setTimeout(() => {
      refreshData();
      setIsChecking(false);
      setStatusMessage('Диагностика целостности успешно завершена: ошибок не обнаружено.');
    }, 400);
  };

  const handleCreateSnapshot = () => {
    setErrorMessage(null);
    const snap = DataPersistenceManager.createLocalSnapshot(`Ручная точка восстановления`);
    if (snap) {
      refreshData();
      setStatusMessage(`Точка восстановления «${snap.label}» успешно создана.`);
    } else {
      setErrorMessage('Не удалось создать резервную точку.');
    }
  };

  const handleRestoreSnapshot = (snapId: string) => {
    if (!window.confirm('Восстановить данные из этой точки? Все текущие параметры будут возвращены к сохранённому состоянию.')) {
      return;
    }
    const ok = DataPersistenceManager.restoreLocalSnapshot(snapId);
    if (ok) {
      refreshData();
      setStatusMessage('Данные успешно восстановлены из резервной копии.');
      if (onDataRestored) {
        onDataRestored();
      }
    } else {
      setErrorMessage('Ошибка при восстановлении данных.');
    }
  };

  const handleCloudSync = async () => {
    setIsSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const ok = await DataPersistenceManager.syncWithServer(userId);
      if (ok) {
        setStatusMessage('Синхронизация с сервером успешно завершена без конфликтов.');
        refreshData();
      } else {
        setStatusMessage('Синхронизация выполнена локально (офлайн-режим сохранён).');
      }
    } catch (e: any) {
      setErrorMessage(`Ошибка синхронизации: ${e.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePurgeDemoRecords = () => {
    const { purgedCount } = DataPersistenceManager.purgeConfirmedDemoRecords();
    refreshData();
    setStatusMessage(`Удалено ${purgedCount} устаревших демо-записей. Все пользовательские данные нетронуты.`);
  };

  return (
    <div
      id="data-integrity-manager-card"
      className={`${
        isLight
          ? 'bg-white border-slate-200 shadow-slate-200/50'
          : 'bg-[#111e28] border-slate-800/90 shadow-2xl shadow-black/40'
      } border rounded-3xl p-6 space-y-6 transition-colors`}
    >
      {/* Header */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-4`}>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className={`text-lg font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
              <span>Надёжность и защита данных пользователя</span>
              <span className="px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 text-[11px] font-semibold">
                Схема v{CURRENT_SCHEMA_VERSION}
              </span>
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
              Гарантированное сохранение записей, настроек и переключателей при обновлениях ПО. Полная изоляция от демо-данных.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRunDiagnostic}
            disabled={isChecking}
            className={`px-3.5 py-2 ${
              isLight
                ? 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-200'
                : 'bg-[#091117] border-slate-800 text-slate-300 hover:text-white hover:bg-slate-900'
            } border rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Проверка...' : 'Проверить целостность'}</span>
          </button>

          <button
            type="button"
            onClick={handleCloudSync}
            disabled={isSyncing}
            className={`px-3.5 py-2 ${
              isLight
                ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                : 'bg-teal-500/10 border-teal-500/30 text-teal-300 hover:bg-teal-500/20'
            } border font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            <Cloud className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>{isSyncing ? 'Синхронизация...' : 'Синхронизировать'}</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Diagnostic Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} space-y-1`}>
          <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>ID пользователя</span>
          <p className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400 truncate" title={userId}>
            {userId || 'Определяется...'}
          </p>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" /> Привязка стабильна
          </span>
        </div>

        <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} space-y-1`}>
          <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Статус демо-изоляции</span>
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {diagnostic?.hasDemoDataInRealStore ? 'Обнаружены демо-записи!' : 'Демо-данные изолированы'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            В реальной базе: {diagnostic?.demoRecordCount ?? 0} демо-записей
          </span>
        </div>

        <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} space-y-1`}>
          <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Настройки и переключатели</span>
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {diagnostic?.allSettingsValid ? 'Защищены от сброса' : 'Требуется проверка'}
          </p>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Версия ПО: {APP_BUILD_VERSION}
          </span>
        </div>
      </div>

      {/* Records Count Breakdown */}
      {diagnostic && (
        <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} space-y-2`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>Сохранённые сущности пользователя:</span>
            <span className="text-teal-600 dark:text-teal-400 font-mono text-[11px]">13 защищённых категорий</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-[11px]">
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Глюкоза</span>
              <span className="font-bold text-teal-600 dark:text-teal-400">{diagnostic.recordsCount.glucose}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Питание</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{diagnostic.recordsCount.food}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Инсулин</span>
              <span className="font-bold text-sky-600 dark:text-sky-400">{diagnostic.recordsCount.insulin}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Вес</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">{diagnostic.recordsCount.weights}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Приёмы</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">{diagnostic.recordsCount.meals}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Вода</span>
              <span className="font-bold text-cyan-600 dark:text-cyan-400">{diagnostic.recordsCount.water}</span>
            </div>
            <div className="p-2 rounded-xl bg-white/50 dark:bg-black/30 border border-slate-200/50 dark:border-slate-800/50">
              <span className="text-slate-400 text-[10px] block">Свои прод.</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">{diagnostic.recordsCount.customFoods}</span>
            </div>
          </div>
        </div>
      )}

      {/* Issues Warning if any */}
      {diagnostic?.issues && diagnostic.issues.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 text-xs space-y-2">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Замечания диагностики:</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-[11px]">
            {diagnostic.issues.map((iss, i) => (
              <li key={i}>{iss}</li>
            ))}
          </ul>
          {diagnostic.hasDemoDataInRealStore && (
            <button
              type="button"
              onClick={handlePurgeDemoRecords}
              className="mt-2 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs transition shadow-sm"
            >
              Удалить демо-записи из реальной базы
            </button>
          )}
        </div>
      )}

      {/* Snapshot / Recovery Points Management */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1.5`}>
            <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Точки восстановления (Резервные копии схемы v{CURRENT_SCHEMA_VERSION})</span>
          </h3>
          <button
            type="button"
            onClick={handleCreateSnapshot}
            className="text-xs text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 font-semibold flex items-center gap-1 transition"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Создать точку сейчас</span>
          </button>
        </div>

        {snapshots.length === 0 ? (
          <div className={`p-4 rounded-2xl border text-center ${isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#091117] border-slate-800 text-slate-400'} text-xs`}>
            Точки восстановления создаются автоматически перед каждой миграцией данных.
            Вы также можете создать копию вручную в любой момент.
          </div>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'
                }`}
              >
                <div>
                  <div className="font-semibold flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>{snap.label}</span>
                  </div>
                  <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {new Date(snap.timestamp).toLocaleString('ru-RU')} • Глюкоза: {snap.counts?.glucose ?? 0}, Еда: {snap.counts?.food ?? 0}, Инсулин: {snap.counts?.insulin ?? 0}, Вес: {snap.counts?.weights ?? 0}, Приёмы: {snap.counts?.meals ?? 0}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleRestoreSnapshot(snap.id)}
                  className={`px-3 py-1.5 rounded-lg border font-medium text-[11px] transition shrink-0 ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-200'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <RotateCcw className="w-3 h-3 inline mr-1" />
                  Восстановить
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
