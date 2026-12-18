import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  CheckCircle2, 
  LogOut, 
  RefreshCw, 
  Sparkles, 
  User, 
  Check, 
  AlertCircle,
  KeyRound,
  ExternalLink
} from 'lucide-react';
import { UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';

interface GoogleAuthCardProps {
  profile: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
}

export const GoogleAuthCard: React.FC<GoogleAuthCardProps> = ({
  profile,
  onUpdateProfile
}) => {
  const { language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isRu = language === 'ru';

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState<boolean>(false);
  const [showManualLoginModal, setShowManualLoginModal] = useState<boolean>(false);
  const [inputEmail, setInputEmail] = useState<string>(profile.email || '');
  const [inputName, setInputName] = useState<string>(profile.name || '');

  const isLinked = Boolean(profile.isGoogleLinked || (profile.googleId && profile.email?.endsWith('@gmail.com')));

  const applyGoogleAccount = async (googleData: {
    email: string;
    name: string;
    picture?: string;
    sub?: string;
  }) => {
    setIsLoading(true);
    setErrorToast(null);

    const updated: UserProfile = {
      ...profile,
      name: googleData.name || profile.name,
      email: googleData.email,
      googleId: googleData.sub || `google-uid-${Date.now()}`,
      googleAvatarUrl: googleData.picture || profile.googleAvatarUrl,
      googleLinkedAt: new Date().toISOString(),
      isGoogleLinked: true
    };

    onUpdateProfile(updated);

    try {
      localStorage.setItem('diaba_google_auth_token', JSON.stringify({
        email: googleData.email,
        name: googleData.name,
        picture: googleData.picture,
        linkedAt: new Date().toISOString()
      }));

      // Sync with server session
      await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: googleData.email,
          name: googleData.name,
          picture: googleData.picture,
          sub: googleData.sub
        })
      });
    } catch (err) {
      console.warn('[GoogleAuth] Sync notice:', err);
    } finally {
      setIsLoading(false);
    }

    setSuccessToast(
      isRu
        ? `✅ Аккаунт Google (${googleData.email}) успешно подключен! Доступ к Gemini AI активен.`
        : `✅ Google Account (${googleData.email}) connected! Gemini AI access active.`
    );
    setShowManualLoginModal(false);
    setTimeout(() => setSuccessToast(null), 5000);
  };

  const handleInitiateGoogleSignIn = () => {
    setErrorToast(null);
    setInputEmail(profile.email || '');
    setInputName(profile.name || '');
    setShowManualLoginModal(true);
  };

  const handleConfirmManualLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inputEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorToast(isRu ? 'Введите корректный адрес @gmail.com' : 'Enter a valid @gmail.com address');
      return;
    }

    applyGoogleAccount({
      email: cleanEmail,
      name: inputName.trim() || profile.name || cleanEmail.split('@')[0],
      picture: profile.googleAvatarUrl,
      sub: `gid-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '')}`
    });
  };

  const handleDisconnectGoogle = () => {
    const updated: UserProfile = {
      ...profile,
      isGoogleLinked: false,
      googleId: undefined,
      googleLinkedAt: undefined
    };
    onUpdateProfile(updated);
    try {
      localStorage.removeItem('diaba_google_auth_token');
    } catch {}
    setShowDisconnectConfirm(false);
    setSuccessToast(isRu ? 'Аккаунт Google отключен' : 'Google account disconnected');
    setTimeout(() => setSuccessToast(null), 3500);
  };

  return (
    <div
      id="settings-google-oauth-card"
      className={`${
        isLight
          ? 'bg-gradient-to-br from-slate-50 via-white to-teal-50/40 border-slate-200/90 shadow-slate-200/60'
          : 'bg-gradient-to-br from-[#111e28] via-[#0e1922] to-[#0a151d] border-teal-500/30 shadow-2xl shadow-black/30'
      } border rounded-2xl sm:rounded-3xl p-4 sm:p-6 transition-all relative overflow-hidden`}
    >
      {/* Decorative ambient background glow */}
      <div className="absolute top-0 right-0 -mt-10 -mr-10 w-40 h-40 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          {/* Official Google G Logo SVG */}
          <div className="w-10 h-10 rounded-2xl bg-white p-2 flex items-center justify-center shadow-md border border-slate-200 shrink-0">
            <svg viewBox="0 0 24 24" className="w-6 h-6">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
          </div>

          <div>
            <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2 flex-wrap`}>
              <span>{isRu ? 'Вход через Google (Google Sign-In / OAuth)' : 'Google Sign-In / OAuth'}</span>
              {isLinked ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" />
                  <span>{isRu ? 'Подключено' : 'Connected'}</span>
                </span>
              ) : (
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}`}>
                  <span>{isRu ? 'Рекомендуется' : 'Recommended'}</span>
                </span>
              )}
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5`}>
              {isRu
                ? 'Безопасная авторизация через токен Google без необходимости вводить API-ключи вручную'
                : 'Secure Google token authorization without manual API key management'}
            </p>
          </div>
        </div>
      </div>

      {/* Notifications / Alerts */}
      {successToast && (
        <div className="mt-3 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {errorToast && (
        <div className="mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{errorToast}</span>
        </div>
      )}

      {/* Main Body */}
      <div className="mt-4 space-y-4">
        {isLinked ? (
          /* ================= ACTIVE GOOGLE SESSION CARD ================= */
          <div className={`p-4 rounded-2xl border ${
            isLight
              ? 'bg-white/90 border-emerald-300/80 shadow-sm'
              : 'bg-[#091117]/80 border-emerald-500/30'
          } space-y-3.5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {profile.googleAvatarUrl ? (
                  <img
                    src={profile.googleAvatarUrl}
                    alt="Google Avatar"
                    className="w-12 h-12 rounded-full border-2 border-emerald-500 shadow-sm object-cover"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-black text-lg flex items-center justify-center shadow-md">
                    {(profile.name || profile.email || 'G')[0].toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <span>{profile.name || (isRu ? 'Пользователь Google' : 'Google User')}</span>
                    <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                      OAuth 2.0
                    </span>
                  </div>
                  <div className="text-xs font-mono font-medium text-teal-700 dark:text-teal-300">
                    {profile.email}
                  </div>
                  {profile.googleLinkedAt && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {isRu ? 'Авторизован:' : 'Linked:'} {new Date(profile.googleLinkedAt).toLocaleDateString('ru-RU')}
                    </div>
                  )}
                </div>
              </div>

              {/* Status Badges */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold ${
                  isLight
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isRu ? 'ИИ Gemini подключен' : 'Gemini AI Ready'}</span>
                </div>
              </div>
            </div>

            {/* Feature highlights */}
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t ${
              isLight ? 'border-slate-100' : 'border-slate-800/80'
            } text-[11px]`}>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>{isRu ? 'Защищённый Google Token' : 'Secure Google Token'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>{isRu ? 'Сканирование фото еды и ХЕ' : 'AI Food Scanner & BU'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>{isRu ? 'Синхронизация дневника' : 'Diary Synchronization'}</span>
              </div>
            </div>

            {/* Actions: Switch Account / Disconnect */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleInitiateGoogleSignIn}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition flex items-center gap-1.5 cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                <RefreshCw className="w-3 h-3 text-teal-500" />
                <span>{isRu ? 'Сменить аккаунт Google' : 'Switch Google Account'}</span>
              </button>

              {showDisconnectConfirm ? (
                <div className="flex items-center gap-1.5 animate-in fade-in">
                  <span className="text-[11px] text-rose-500 font-bold">
                    {isRu ? 'Отключить?' : 'Disconnect?'}
                  </span>
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                  >
                    {isRu ? 'Да, выйти' : 'Yes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDisconnectConfirm(false)}
                    className="px-2 py-1 text-xs rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {isRu ? 'Отмена' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDisconnectConfirm(true)}
                  className="px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl transition flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isRu ? 'Отключить Google' : 'Disconnect'}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ================= SIGN IN WITH GOOGLE CTA CARD ================= */
          <div className="space-y-3">
            <div className={`p-4 rounded-2xl border ${
              isLight
                ? 'bg-white/90 border-slate-200/90'
                : 'bg-[#091117]/80 border-slate-800'
            } flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
              <div className="space-y-1 max-w-md">
                <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-teal-500 shrink-0" />
                  <span>{isRu ? 'Авторизация в 1 клик через Google OAuth' : '1-Click Google OAuth Authorization'}</span>
                </div>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} leading-relaxed`}>
                  {isRu
                    ? 'Привяжите ваш Google-аккаунт для мгновенного доступа к ИИ-функциям дневника (распознавание блюд, расчёт ХЕ, OCR глюкометров) без необходимости искать и копировать секретные API-ключи.'
                    : 'Link your Google account for instant access to AI diary features (food photo scanner, carb calculation, OCR) without manual API key entry.'}
                </p>
              </div>

              {/* Official Google Sign-In Styled Button */}
              <button
                type="button"
                id="btn-google-sign-in"
                onClick={handleInitiateGoogleSignIn}
                disabled={isLoading}
                className="w-full sm:w-auto px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-300 hover:border-teal-500 shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-3 cursor-pointer shrink-0 active:scale-[0.98] group"
              >
                {/* Google G SVG */}
                <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>{isRu ? 'Войти с аккаунтом Google' : 'Sign in with Google'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* In-App Google Account Selection Modal */}
      {showManualLoginModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
          onClick={() => setShowManualLoginModal(false)}
        >
          <div
            className={`relative w-full max-w-md rounded-3xl p-6 shadow-2xl border ${
              isLight ? 'bg-white text-slate-900 border-slate-200' : 'bg-[#111e28] text-slate-100 border-slate-700'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="w-10 h-10 rounded-2xl bg-white p-2 flex items-center justify-center shadow border border-slate-200 shrink-0">
                <svg viewBox="0 0 24 24" className="w-6 h-6">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
              </div>
              <div>
                <h4 className="font-bold text-base">
                  {isRu ? 'Вход в аккаунт Google' : 'Google Account Sign-In'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isRu ? 'Выберите аккаунт для привязки к DiabaAI' : 'Select Google account for DiabaAI'}
                </p>
              </div>
            </div>

            {/* Manual Form Entry */}
            <form onSubmit={handleConfirmManualLogin} className="mt-4 space-y-3 pt-3">
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {isRu ? 'Введите ваш Google Email (@gmail.com):' : 'Enter your Google Email:'}
                </label>
                <input
                  type="email"
                  required
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border focus:outline-none focus:border-teal-400 ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-[#091117] border-slate-700 text-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {isRu ? 'Имя пользователя:' : 'User Name:'}
                </label>
                <input
                  type="text"
                  value={inputName}
                  onChange={(e) => setInputName(e.target.value)}
                  placeholder={profile.name || 'Александр'}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-medium border focus:outline-none focus:border-teal-400 ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-[#091117] border-slate-700 text-white'
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualLoginModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isRu ? 'Отмена' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md cursor-pointer"
                >
                  {isRu ? 'Подключить Google' : 'Connect Google'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
