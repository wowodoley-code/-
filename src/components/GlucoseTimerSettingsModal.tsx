import React, { useState, useEffect } from 'react';
import { 
  GlucoseTimerState, 
  loadGlucoseTimerState, 
  saveGlucoseTimerState, 
  playTimerAlertSound, 
  requestNotificationPermission 
} from '../utils/glucoseTimer';
import { Clock, Bell, Volume2, VolumeX, X, Play, Square, Check, AlertCircle, Sparkles } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

interface GlucoseTimerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DURATION_OPTIONS = [
  { minutes: 120, label: '2 часа (120 мин)', desc: 'Стандартный замер через 2ч после еды' },
  { minutes: 90, label: '1.5 часа (90 мин)', desc: 'Ранний постпрандиальный пик' },
  { minutes: 60, label: '1 час (60 мин)', desc: 'Оценка быстрого подъема' },
  { minutes: 180, label: '3 часа (180 мин)', desc: 'Окончание действия ультракороткого инсулина' },
];

export const GlucoseTimerSettingsModal: React.FC<GlucoseTimerSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  const [timerState, setTimerState] = useState<GlucoseTimerState>(loadGlucoseTimerState);
  const [selectedDuration, setSelectedDuration] = useState<number>(120);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [notificationGranted, setNotificationGranted] = useState<boolean>(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  useEffect(() => {
    if (isOpen) {
      const state = loadGlucoseTimerState();
      setTimerState(state);
      setSelectedDuration(state.durationMinutes || 120);
      setSoundEnabled(state.soundEnabled !== false);
    }
  }, [isOpen]);

  // Live countdown ticker
  useEffect(() => {
    if (!isOpen) return;

    const updateCountdown = () => {
      const current = loadGlucoseTimerState();
      setTimerState(current);
      if (current.isActive && current.targetTime) {
        const remaining = Math.max(0, Math.floor((current.targetTime - Date.now()) / 1000));
        setRemainingSeconds(remaining);
      } else {
        setRemainingSeconds(0);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartTimer = async (durationMins: number = selectedDuration) => {
    // Request notification permission
    const granted = await requestNotificationPermission();
    setNotificationGranted(granted);

    const now = Date.now();
    const newState: GlucoseTimerState = {
      isActive: true,
      startTime: now,
      targetTime: now + durationMins * 60 * 1000,
      durationMinutes: durationMins,
      label: `Замер глюкозы через ${Math.floor(durationMins / 60)} ч ${durationMins % 60 ? `${durationMins % 60}м` : ''}`,
      isTriggered: false,
      soundEnabled,
    };
    saveGlucoseTimerState(newState);
    setTimerState(newState);
    onClose();
  };

  const handleCancelTimer = () => {
    const newState: GlucoseTimerState = {
      ...timerState,
      isActive: false,
      targetTime: null,
      isTriggered: false,
    };
    saveGlucoseTimerState(newState);
    setTimerState(newState);
  };

  const handleToggleSound = () => {
    const newSound = !soundEnabled;
    setSoundEnabled(newSound);
    if (timerState.isActive) {
      const updated = { ...timerState, soundEnabled: newSound };
      saveGlucoseTimerState(updated);
      setTimerState(updated);
    }
  };

  const handleTestSound = () => {
    playTimerAlertSound();
  };

  const formatRemaining = (totalSec: number) => {
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hours > 0) {
      return `${hours} ч ${mins} мин ${secs} сек`;
    }
    return `${mins} мин ${secs} сек`;
  };

  const targetDateStr = timerState.targetTime
    ? new Date(timerState.targetTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#111e28] border border-slate-700/80 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-100 relative overflow-hidden">
        {/* Glow */}
        <div className="absolute -right-16 -top-16 w-48 h-48 bg-[radial-gradient(circle,rgba(20,184,166,0.25)_0%,transparent_70%)] rounded-full pointer-events-none" />

        <div className="relative z-10 space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Таймер замера глюкозы (2 часа)
                </h3>
                <p className="text-xs text-slate-400">
                  Оповещение для контроля сахара после еды
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Active Timer State Display */}
          {timerState.isActive && remainingSeconds > 0 ? (
            <div className="bg-[#091117] border border-amber-500/40 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  Таймер активен
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  Сработает в: <strong className="text-white">{targetDateStr}</strong>
                </span>
              </div>

              <div className="text-center py-2">
                <div className="text-3xl font-extrabold text-amber-400 tracking-tight font-mono">
                  {formatRemaining(remainingSeconds)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  до замера постпрандиальной глюкозы
                </div>
              </div>

              {/* Progress bar */}
              {timerState.startTime && timerState.targetTime && (
                <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-amber-500 to-teal-400 h-full transition-all duration-1000"
                    style={{
                      width: `${Math.min(100, Math.max(0, ((Date.now() - timerState.startTime) / (timerState.targetTime - timerState.startTime)) * 100))}%`
                    }}
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelTimer}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold transition flex items-center justify-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Отключить таймер</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartTimer(selectedDuration)}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition"
                >
                  Перезапустить
                </button>
              </div>
            </div>
          ) : (
            /* Duration selection */
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-300 block">
                Выберите длительность напоминания:
              </label>
              <div className="grid grid-cols-1 gap-2">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => setSelectedDuration(opt.minutes)}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between transition-all ${
                      selectedDuration === opt.minutes
                        ? 'bg-teal-950/40 border-teal-500/80 text-white shadow-sm shadow-teal-500/10'
                        : 'bg-[#091117] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        {opt.label}
                        {opt.minutes === 120 && (
                          <span className="text-[10px] font-extrabold bg-teal-500/20 text-teal-300 px-1.5 py-0.2 rounded border border-teal-500/30">
                            Рекомендовано
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                    </div>
                    {selectedDuration === opt.minutes && (
                      <div className="w-5 h-5 rounded-full bg-teal-500 text-slate-950 flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sound & Notification Settings */}
          <div className="bg-[#091117] border border-slate-800 rounded-2xl p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span className="font-semibold text-slate-300">Звуковой сигнал при срабатывании</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestSound}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold border border-slate-700"
                  title="Проверить звучание"
                >
                  Тест звука 🔊
                </button>
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`w-9 h-5 rounded-full transition-colors relative ${
                    soundEnabled ? 'bg-teal-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.75 transition-transform ${
                      soundEnabled ? 'left-4.5' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 flex items-start gap-1.5 pt-1 border-t border-slate-800/80">
              <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
              <span>
                Оповещение сработает со звуковым сигналом и всплывающим окном на экране, даже если вы переключите вкладку приложения.
              </span>
            </div>
          </div>

          {/* Action button */}
          {!timerState.isActive && (
            <button
              type="button"
              onClick={() => handleStartTimer(selectedDuration)}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-extrabold text-xs shadow-lg shadow-teal-500/20 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4 stroke-[2.5]" />
              <span>Включить таймер на {selectedDuration / 60} ч ({selectedDuration} мин)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
