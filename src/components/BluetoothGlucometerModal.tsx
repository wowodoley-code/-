import React, { useState, useEffect, useRef } from 'react';
import {
  Bluetooth,
  Activity,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Clock,
  Sparkles,
  Info,
  ChevronRight,
  ShieldCheck,
  Radio,
  Check,
  ExternalLink,
  Laptop,
  Trash2,
  Zap,
  Sliders,
  Smartphone,
  Plus
} from 'lucide-react';
import {
  BluetoothGlucoseReading,
  PairedGlucometer,
  isWebBluetoothSupported,
  getPairedGlucometers,
  savePairedGlucometer,
  removePairedGlucometer,
  setGlucometerAutoSave,
  scanAndConnectBluetoothGlucometer,
  connectToPairedGlucometer
} from '../utils/bluetoothGlucometer';
import { MealContext, GlucoseReading } from '../types';
import { useTheme } from '../context/ThemeContext';

interface BluetoothGlucometerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveReadings: (readings: Array<{
    value: number;
    mealContext: MealContext;
    timestamp: string;
    notes?: string;
  }>) => void;
}

export const BluetoothGlucometerModal: React.FC<BluetoothGlucometerModalProps> = ({
  isOpen,
  onClose,
  onSaveReadings,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [connectedDeviceId, setConnectedDeviceId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receivedReadings, setReceivedReadings] = useState<BluetoothGlucoseReading[]>([]);
  const [selectedReadingIds, setSelectedReadingIds] = useState<Set<string>>(new Set());
  const [autoSavedReadingIds, setAutoSavedReadingIds] = useState<Set<string>>(new Set());
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [pairedList, setPairedList] = useState<PairedGlucometer[]>([]);
  const [globalAutoSave, setGlobalAutoSave] = useState<boolean>(true);
  const [autoSaveNotification, setAutoSaveNotification] = useState<string | null>(null);

  const activeConnectionRef = useRef<{ device: any; disconnect: () => void } | null>(null);
  const savedReadingsRef = useRef<Set<string>>(new Set());

  // Reload paired devices whenever modal opens
  const refreshPairedList = () => {
    const list = getPairedGlucometers();
    setPairedList(list);
  };

  useEffect(() => {
    if (isOpen) {
      setIsSupported(isWebBluetoothSupported());
      setSaveSuccess(false);
      setErrorMessage(null);
      setAutoSaveNotification(null);
      refreshPairedList();
    } else {
      handleDisconnect();
    }
  }, [isOpen]);

  const handleDisconnect = () => {
    if (activeConnectionRef.current) {
      activeConnectionRef.current.disconnect();
      activeConnectionRef.current = null;
    }
    setConnectedDevice(null);
    setConnectedDeviceId(null);
    setIsConnecting(false);
    setStatusMessage('');
  };

  const handleIncomingReading = (reading: BluetoothGlucoseReading, currentPaired?: PairedGlucometer | null) => {
    setReceivedReadings((prev) => {
      // Deduplicate by sequence/timestamp
      const exists = prev.some(
        (r) =>
          r.id === reading.id ||
          (Math.abs(new Date(r.timestamp).getTime() - new Date(reading.timestamp).getTime()) < 3000 &&
            r.value === reading.value)
      );
      if (exists) return prev;
      return [reading, ...prev];
    });

    // Check if auto-save is enabled for this glucometer (or global auto-save is active)
    const paired = currentPaired || pairedList.find((p) => p.id === connectedDeviceId || p.name === connectedDevice);
    const shouldAutoSave = paired ? paired.autoSaveToDiary : globalAutoSave;

    if (shouldAutoSave && !savedReadingsRef.current.has(reading.id)) {
      savedReadingsRef.current.add(reading.id);
      setAutoSavedReadingIds((prev) => new Set([...prev, reading.id]));

      // Save directly to diary
      onSaveReadings([
        {
          value: reading.value,
          mealContext: (reading.mealContext || 'random') as MealContext,
          timestamp: reading.timestamp,
          notes: `📲 Bluetooth замер с ${reading.deviceModel} (Автосохранение)`,
        },
      ]);

      setAutoSaveNotification(`⚡ Замер ${reading.value} ммоль/л от ${reading.deviceModel} сохранен в дневник!`);
      setTimeout(() => {
        setAutoSaveNotification(null);
      }, 5000);
    } else {
      // Auto select newly received reading for manual review
      setSelectedReadingIds((oldSet) => new Set([...oldSet, reading.id]));
    }

    refreshPairedList();
  };

  const handleConnectNew = async () => {
    setErrorMessage(null);
    setIsConnecting(true);
    setStatusMessage('Поиск Bluetooth устройств рядом...');

    try {
      const conn = await scanAndConnectBluetoothGlucometer(
        (reading) => handleIncomingReading(reading),
        (status) => setStatusMessage(status)
      );

      activeConnectionRef.current = conn;
      const devName = conn.device.name || 'Bluetooth Глюкометр';
      const devId = conn.device.id || devName;
      setConnectedDevice(devName);
      setConnectedDeviceId(devId);
      refreshPairedList();
    } catch (err: any) {
      console.warn('Bluetooth connection error:', err);
      if (err.name === 'NotFoundError' || err.message?.includes('User cancelled')) {
        setStatusMessage('Поиск отменен пользователем.');
      } else {
        setErrorMessage(
          err.message ||
            'Ошибка подключения по Bluetooth. Убедитесь, что Bluetooth включен на устройстве и глюкометре.'
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConnectPaired = async (paired: PairedGlucometer) => {
    setErrorMessage(null);
    setIsConnecting(true);
    setStatusMessage(`Подключение к сопряженному ${paired.name}...`);

    try {
      const conn = await connectToPairedGlucometer(
        paired,
        (reading) => handleIncomingReading(reading, paired),
        (status) => setStatusMessage(status)
      );

      activeConnectionRef.current = conn;
      const devName = conn.device.name || paired.name;
      const devId = conn.device.id || paired.id;
      setConnectedDevice(devName);
      setConnectedDeviceId(devId);
      refreshPairedList();
    } catch (err: any) {
      console.warn('Paired bluetooth connection error:', err);
      if (err.name === 'NotFoundError' || err.message?.includes('User cancelled')) {
        setStatusMessage('Подключение отменено пользователем.');
      } else {
        setErrorMessage(
          err.message ||
            `Не удалось подключиться к ${paired.name}. Включите Bluetooth на приборе и попробуйте снова.`
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleToggleAutoSave = (deviceId: string, currentVal: boolean) => {
    const newVal = !currentVal;
    setGlucometerAutoSave(deviceId, newVal);
    refreshPairedList();
  };

  const handleRemovePaired = (deviceId: string, name: string) => {
    if (confirm(`Разорвать сопряжение с глюкометром «${name}»?`)) {
      removePairedGlucometer(deviceId);
      if (connectedDeviceId === deviceId || connectedDevice === name) {
        handleDisconnect();
      }
      refreshPairedList();
    }
  };

  const toggleSelectReading = (id: string) => {
    setSelectedReadingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const nonAutoSaved = receivedReadings.filter((r) => !autoSavedReadingIds.has(r.id));
    if (selectedReadingIds.size === nonAutoSaved.length) {
      setSelectedReadingIds(new Set());
    } else {
      setSelectedReadingIds(new Set(nonAutoSaved.map((r) => r.id)));
    }
  };

  const handleManualConfirmSave = () => {
    const toSave = receivedReadings.filter((r) => selectedReadingIds.has(r.id) && !savedReadingsRef.current.has(r.id));
    if (toSave.length === 0) return;

    const formatted = toSave.map((r) => {
      savedReadingsRef.current.add(r.id);
      return {
        value: r.value,
        mealContext: (r.mealContext || 'random') as MealContext,
        timestamp: r.timestamp,
        notes: `📲 Bluetooth замер с ${r.deviceModel}`,
      };
    });

    onSaveReadings(formatted);
    setAutoSavedReadingIds((prev) => new Set([...prev, ...toSave.map((r) => r.id)]));
    setSelectedReadingIds(new Set());
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
    }, 3000);
  };

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-[10030] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md animate-in fade-in duration-200 ${
      isLight ? 'bg-slate-900/40' : 'bg-black/80'
    }`}>
      <div className={`rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border transition-colors ${
        isLight
          ? 'bg-white border-slate-200 text-slate-900 shadow-slate-300/60'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        
        {/* Header */}
        <div className={`p-4 sm:p-5 border-b flex items-start justify-between gap-3 shrink-0 transition-colors ${
          isLight
            ? 'border-slate-200 bg-gradient-to-r from-sky-50 via-white to-teal-50/70'
            : 'border-slate-800 bg-gradient-to-r from-sky-950/50 via-slate-900 to-teal-950/40'
        }`}>
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className={`w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-teal-400 flex items-center justify-center font-black shadow-lg shadow-sky-500/20 shrink-0 mt-0.5 ${
              isLight ? 'text-white' : 'text-slate-950'
            }`}>
              <Bluetooth className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className={`text-base sm:text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Bluetooth Глюкометр
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                    isLight
                      ? 'bg-teal-50 text-teal-700 border-teal-200'
                      : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                  }`}>
                    <Zap className={`w-3 h-3 ${isLight ? 'fill-teal-600 text-teal-600' : 'fill-teal-300'}`} />
                    <span>Постоянное сопряжение</span>
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Автоматическое сохранение замеров сахара в дневник
                </p>
              </div>

              {/* Поддерживаемые модели глюкометров */}
              <div className={`pt-1.5 border-t space-y-1.5 ${isLight ? 'border-slate-200/80' : 'border-slate-800/80'}`}>
                <div className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                  <span>Список поддерживаемых Bluetooth-глюкометров:</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                  {[
                    'Сателлит Online (Элта)',
                    'Contour Plus One / Next One',
                    'Accu-Chek Instant / Guide',
                    'OneTouch Verio Reflect / Flex',
                    'CareSens N Premier / Dual',
                    'Sinocare Safe AQ Air / Smart',
                    'Beurer GL50 Evo / Fora Diamond',
                  ].map((modelName) => (
                    <span
                      key={modelName}
                      className={`px-2 py-0.5 rounded-lg border font-semibold ${
                        isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-800/90 border-slate-700 text-slate-200'
                      }`}
                    >
                      {modelName}
                    </span>
                  ))}
                  <span className={`px-2 py-0.5 rounded-lg border font-semibold ${
                    isLight
                      ? 'bg-teal-50 border-teal-200 text-teal-700'
                      : 'bg-teal-500/15 border-teal-500/30 text-teal-300'
                  }`}>
                    + Любые приборы BLE GATT (0x1808)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className={`p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 scrollbar-thin ${
          isLight ? 'scrollbar-thumb-slate-300' : 'scrollbar-thumb-slate-700'
        }`}>
          
          {/* Auto-Save Live Toast Notification */}
          {autoSaveNotification && (
            <div className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-2 animate-fadeIn shadow-lg ${
              isLight
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-emerald-100'
                : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200 shadow-emerald-950/40'
            }`}>
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                <span>{autoSaveNotification}</span>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isLight ? 'bg-emerald-200/80 text-emerald-900' : 'bg-emerald-500/30 text-emerald-100'
              }`}>
                В дневнике
              </span>
            </div>
          )}

          {/* Unsupported Web Bluetooth Warning */}
          {!isSupported && (
            <div className={`p-4 rounded-2xl border text-xs space-y-2 ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}>
              <div className={`flex items-center gap-2 font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Web Bluetooth не поддерживается в этом браузере</span>
              </div>
              <p className={isLight ? 'text-amber-800' : 'text-slate-300'}>
                Для прямого подключения Bluetooth-глюкометров используйте:
              </p>
              <ul className={`list-disc list-inside space-y-1 pl-1 ${isLight ? 'text-amber-800' : 'text-slate-300'}`}>
                <li><strong>Android:</strong> Google Chrome, Яндекс.Браузер, Samsung Internet;</li>
                <li><strong>ПК / Mac:</strong> Google Chrome, Microsoft Edge, Opera;</li>
                <li><strong>iPhone / iPad:</strong> специализированный браузер с BLE (например, Bluefy) или наше приложение.</li>
              </ul>
            </div>
          )}

          {/* Connection Status & Active Connection Bar */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 shadow-inner transition-colors ${
            isLight
              ? 'bg-gradient-to-b from-slate-50 to-slate-100/90 border-slate-200'
              : 'bg-gradient-to-b from-slate-800/80 to-slate-900/80 border-slate-700'
          }`}>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                connectedDevice
                  ? isLight
                    ? 'bg-emerald-100 text-emerald-600 border border-emerald-300 animate-pulse'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse'
                  : isConnecting
                  ? isLight
                    ? 'bg-sky-100 text-sky-600 border border-sky-300'
                    : 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                  : isLight
                  ? 'bg-white border border-slate-200 text-slate-500 shadow-sm'
                  : 'bg-slate-700/60 text-slate-400'
              }`}>
                <Radio className={`w-5 h-5 ${isConnecting ? 'animate-spin' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className={`text-xs font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <span>Статус:</span>
                  <span className={
                    connectedDevice
                      ? isLight ? 'text-emerald-600 font-extrabold' : 'text-emerald-400 font-extrabold'
                      : isConnecting
                      ? isLight ? 'text-sky-600' : 'text-sky-400'
                      : isLight ? 'text-slate-500' : 'text-slate-400'
                  }>
                    {connectedDevice ? `Подключено: ${connectedDevice}` : isConnecting ? 'Поиск и сопряжение...' : 'Ожидание подключения'}
                  </span>
                </div>
                {statusMessage && (
                  <p className={`text-[11px] mt-0.5 truncate max-w-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {statusMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              {connectedDevice ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className={`w-full sm:w-auto px-3.5 py-2 rounded-xl font-bold text-xs transition border cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-600'
                  }`}
                >
                  Отключить
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectNew}
                  disabled={!isSupported || isConnecting}
                  className={`w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-400 hover:to-teal-400 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer ${
                    isLight ? 'text-white' : 'text-slate-950'
                  }`}
                >
                  {isConnecting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Поиск...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 stroke-[3]" />
                      <span>Сопрячь новый прибор</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Section: Paired Glucometers Registry (Permanent Pairing) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-black flex items-center gap-2 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                <Smartphone className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                <span>Сопряженные глюкометры ({pairedList.length}):</span>
              </span>
              <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Запоминаются навсегда
              </span>
            </div>

            {pairedList.length === 0 ? (
              <div className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : 'bg-slate-800/40 border-slate-700/60 text-slate-400'
              }`}>
                <div className="flex items-center gap-2">
                  <Info className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
                  <span>Нет сопряженных глюкометров. Нажмите «Сопрячь новый прибор» для привязки.</span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {pairedList.map((paired) => {
                  const isThisConnected = connectedDeviceId === paired.id || connectedDevice === paired.name;
                  return (
                    <div
                      key={paired.id}
                      className={`p-3.5 rounded-2xl border transition ${
                        isThisConnected
                          ? isLight
                            ? 'bg-gradient-to-r from-teal-50 to-white border-teal-300 shadow-sm'
                            : 'bg-gradient-to-r from-teal-950/40 to-slate-900 border-teal-500/60 shadow-md shadow-teal-950/30'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 hover:bg-slate-100/80'
                          : 'bg-slate-800/60 border-slate-700/70 hover:bg-slate-800/90'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isThisConnected
                              ? isLight
                                ? 'bg-teal-500 text-white font-black'
                                : 'bg-teal-500 text-slate-950 font-black'
                              : isLight
                              ? 'bg-white border border-slate-200 text-teal-600'
                              : 'bg-slate-700/80 text-teal-400'
                          }`}>
                            <Bluetooth className="w-4 h-4 stroke-[2.5]" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold text-xs truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                {paired.name}
                              </span>
                              {isThisConnected && (
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border animate-pulse ${
                                  isLight
                                    ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                }`}>
                                  Активен
                                </span>
                              )}
                            </div>
                            <p className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              {paired.lastReadingValue
                                ? `Последний замер: ${paired.lastReadingValue} ммоль/л`
                                : `Сопряжен ${new Date(paired.pairedAt).toLocaleDateString()}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-auto">
                          {/* Toggle Auto Save directly */}
                          <button
                            type="button"
                            onClick={() => handleToggleAutoSave(paired.id, paired.autoSaveToDiary)}
                            className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                              paired.autoSaveToDiary
                                ? isLight
                                  ? 'bg-teal-50 border-teal-300 text-teal-700 hover:bg-teal-100'
                                  : 'bg-teal-500/20 border-teal-500/40 text-teal-300 hover:bg-teal-500/30'
                                : isLight
                                ? 'bg-white border-slate-300 text-slate-500 hover:bg-slate-100'
                                : 'bg-slate-800 border-slate-600 text-slate-400 hover:bg-slate-700'
                            }`}
                            title="Автоматически записывать полученные замеры в дневник сахара"
                          >
                            <Zap className={`w-3 h-3 ${
                              paired.autoSaveToDiary
                                ? isLight ? 'fill-teal-600 text-teal-600' : 'fill-teal-300 text-teal-300'
                                : 'text-slate-400'
                            }`} />
                            <span>{paired.autoSaveToDiary ? 'Автосохранение ВКЛ' : 'Автосохранение ВЫКЛ'}</span>
                          </button>

                          {/* Fast Connect button if not connected */}
                          {!isThisConnected && (
                            <button
                              type="button"
                              onClick={() => handleConnectPaired(paired)}
                              disabled={isConnecting}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                isLight
                                  ? 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-300'
                                  : 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border-sky-500/40'
                              }`}
                            >
                              <RefreshCw className={`w-3 h-3 ${isConnecting ? 'animate-spin' : ''}`} />
                              <span>Подключить</span>
                            </button>
                          )}

                          {/* Delete/Forget Pairing */}
                          <button
                            type="button"
                            onClick={() => handleRemovePaired(paired.id, paired.name)}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isLight
                                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                : 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10'
                            }`}
                            title="Забыть устройство"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Error Message if any */}
          {errorMessage && (
            <div className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
              isLight
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Received Readings Section (With Live Badges & Manual Backup) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-black flex items-center gap-2 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                <Activity className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                <span>Журнал полученных замеров ({receivedReadings.length}):</span>
              </span>

              {receivedReadings.some((r) => !autoSavedReadingIds.has(r.id)) && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className={`text-xs font-semibold cursor-pointer ${
                    isLight ? 'text-sky-600 hover:text-sky-700' : 'text-sky-400 hover:text-sky-300'
                  }`}
                >
                  {selectedReadingIds.size > 0 ? 'Снять выделение' : 'Выбрать не сохраненные'}
                </button>
              )}
            </div>

            {receivedReadings.length === 0 ? (
              <div className={`p-6 rounded-2xl border text-center space-y-2 ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-slate-800/40 border-slate-700/60'
              }`}>
                <div className={`w-10 h-10 rounded-full mx-auto flex items-center justify-center ${
                  isLight ? 'bg-slate-200/80 text-slate-500' : 'bg-slate-800 text-slate-500'
                }`}>
                  <Clock className="w-5 h-5" />
                </div>
                <p className={`text-xs ${isLight ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>
                  Замеры еще не получены в этой сессии.
                </p>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                  Включите глюкометр и выполните замер — данные автоматически передадутся по Bluetooth.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {receivedReadings.map((reading) => {
                  const isAutoSaved = autoSavedReadingIds.has(reading.id);
                  const isSelected = selectedReadingIds.has(reading.id);
                  const isHypo = reading.value < 3.9;
                  const isHyper = reading.value > 10.0;
                  const dateFormatted = new Date(reading.timestamp).toLocaleString([], {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={reading.id}
                      onClick={() => !isAutoSaved && toggleSelectReading(reading.id)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition select-none ${
                        isAutoSaved
                          ? isLight
                            ? 'bg-emerald-50/70 border-emerald-200 shadow-sm'
                            : 'bg-emerald-950/30 border-emerald-500/40 shadow-sm'
                          : isSelected
                          ? isLight
                            ? 'bg-teal-50 border-teal-300 shadow-sm cursor-pointer'
                            : 'bg-teal-950/40 border-teal-500/60 shadow-md cursor-pointer'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 hover:bg-slate-100 opacity-80 cursor-pointer'
                          : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800 opacity-70 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                          isAutoSaved
                            ? isLight
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : isSelected
                            ? isLight
                              ? 'bg-teal-500 border-teal-500 text-white'
                              : 'bg-teal-500 border-teal-400 text-slate-950'
                            : isLight
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-600 bg-slate-900'
                        }`}>
                          {(isAutoSaved || isSelected) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-base font-black ${
                              isHypo
                                ? isLight ? 'text-rose-600' : 'text-rose-400'
                                : isHyper
                                ? isLight ? 'text-amber-600' : 'text-amber-400'
                                : isLight ? 'text-teal-700' : 'text-teal-300'
                            }`}>
                              {reading.value} ммоль/л
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded border truncate max-w-[120px] ${
                              isLight
                                ? 'bg-white text-slate-600 border-slate-200'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
                            }`}>
                              {reading.deviceModel}
                            </span>
                          </div>
                          <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {dateFormatted} {reading.rawSampleType ? `• ${reading.rawSampleType}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right flex items-center gap-2">
                        {isAutoSaved ? (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                            isLight
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          }`}>
                            <CheckCircle2 className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                            <span>В дневнике</span>
                          </span>
                        ) : (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isHypo
                              ? isLight
                                ? 'bg-rose-100 text-rose-700 border-rose-300'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : isHyper
                              ? isLight
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : isLight
                              ? 'bg-teal-100 text-teal-800 border-teal-300'
                              : 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                          }`}>
                            {isHypo ? 'Низкий' : isHyper ? 'Высокий' : 'В норме'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className={`p-4 sm:p-5 border-t flex items-center justify-between gap-3 shrink-0 transition-colors ${
          isLight
            ? 'border-slate-200 bg-slate-50/90'
            : 'border-slate-800 bg-slate-950/80'
        }`}>
          <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            {selectedReadingIds.size > 0 ? (
              <span>Выбрано вручную: <strong className={isLight ? 'text-teal-700' : 'text-teal-300'}>{selectedReadingIds.size}</strong></span>
            ) : (
              <span className={`text-[11px] flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <Zap className={`w-3.5 h-3.5 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                <span>Авто-сохранение активно для сопряженных приборов</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-2 rounded-xl font-semibold text-xs transition cursor-pointer ${
                isLight
                  ? 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              Закрыть
            </button>

            {selectedReadingIds.size > 0 && (
              <button
                type="button"
                onClick={handleManualConfirmSave}
                disabled={saveSuccess}
                className={`px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 font-black text-xs flex items-center gap-1.5 transition shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer ${
                  isLight ? 'text-white' : 'text-slate-950'
                }`}
              >
                {saveSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 animate-bounce" />
                    <span>Сохранено в историю!</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Сохранить в историю ({selectedReadingIds.size})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
