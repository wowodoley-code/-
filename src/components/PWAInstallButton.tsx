import React, { useState } from 'react';
import { Download, Smartphone, Share, Check, X, Monitor, ExternalLink, Sparkles, HelpCircle } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useTranslation } from '../i18n/LanguageContext';

interface PWAInstallButtonProps {
  isLight?: boolean;
  className?: string;
  variant?: 'button' | 'badge' | 'header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  isLight,
  className = '',
  variant = 'header',
}) => {
  const {
    canPromptDirectly,
    isInstalled,
    isStandalone,
    isIOS,
    isAndroid,
    isDesktop,
    isInIframe,
    installPWA
  } = usePWAInstall();
  const { language } = useTranslation();

  const [showInstallModal, setShowInstallModal] = useState(false);
  const [activePlatformTab, setActivePlatformTab] = useState<'android' | 'ios' | 'desktop'>(() => {
    if (isIOS) return 'ios';
    if (isAndroid) return 'android';
    return 'desktop';
  });
  const [justInstalled, setJustInstalled] = useState(false);

  // If already running in standalone mode (already launched as installed PWA / TWA), show active badge or null
  if (isStandalone || isInstalled) {
    if (variant === 'badge') {
      return (
        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
          isLight ? 'bg-teal-100 text-teal-800 border border-teal-300' : 'bg-teal-950/80 text-teal-300 border border-teal-800/60'
        } ${className}`}>
          <Check className="w-3.5 h-3.5 text-teal-500" />
          <span>{language === 'ru' ? 'Приложение установлено' : 'App Installed'}</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }

    // If native prompt is directly available and not in iframe, try it first
    if (canPromptDirectly && !isInIframe) {
      const success = await installPWA();
      if (success) {
        setJustInstalled(true);
        setTimeout(() => setJustInstalled(false), 4000);
        return;
      }
    }

    // If native prompt is not available, or in iframe, or failed/dismissed, show interactive guide modal
    if (isIOS) {
      setActivePlatformTab('ios');
    } else if (isAndroid) {
      setActivePlatformTab('android');
    } else {
      setActivePlatformTab('desktop');
    }
    setShowInstallModal(true);
  };

  const handleOpenInNewTab = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('source', 'pwa_prompt');
      window.open(url.toString(), '_blank', 'noopener,noreferrer');
    } catch {
      window.open(window.location.href, '_blank');
    }
  };

  const handleTriggerNativeInstall = async () => {
    const success = await installPWA();
    if (success) {
      setJustInstalled(true);
      setShowInstallModal(false);
      setTimeout(() => setJustInstalled(false), 4000);
    }
  };

  return (
    <>
      <button
        type="button"
        id="btn-pwa-install"
        onClick={handleInstallClick}
        title={language === 'ru' ? 'Установить DiabaAI на телефон или рабочий стол' : 'Install DiabaAI on phone or desktop'}
        className={`group relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-bold text-xs transition active:scale-95 shadow-sm cursor-pointer ${
          isLight
            ? 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white shadow-teal-700/20'
            : 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 shadow-emerald-950/50'
        } ${className}`}
      >
        {justInstalled ? (
          <>
            <Check className="w-4 h-4 text-white" />
            <span>{language === 'ru' ? 'Установлено!' : 'Installed!'}</span>
          </>
        ) : (
          <>
            <Smartphone className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
            <span>{language === 'ru' ? 'Установить приложение' : 'Install App'}</span>
            {canPromptDirectly && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" title="Доступна быстрая установка" />
            )}
          </>
        )}
      </button>

      {/* Comprehensive Multi-Platform PWA Installation Assistant Modal */}
      {showInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setShowInstallModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl border max-h-[90vh] overflow-y-auto ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/50 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500/30 to-emerald-500/20 flex items-center justify-center text-teal-400 border border-teal-500/30">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
                    {language === 'ru' ? 'Установка DiabaAI' : 'Install DiabaAI'}
                    <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                      PWA
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {language === 'ru' ? 'Быстрый запуск на телефоне или компьютере' : 'Fast launch on phone or desktop'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800/60 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* In-Iframe Environment Warning & Direct Action */}
            {isInIframe && (
              <div className="mt-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <ExternalLink className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-amber-200">
                      {language === 'ru' ? 'Приложение открыто в окне предпросмотра' : 'App is running inside preview frame'}
                    </p>
                    <p className="text-[11px] text-amber-300/90 leading-relaxed">
                      {language === 'ru'
                        ? 'Браузеры (Chrome, Safari, Edge) блокируют установку веб-приложений из фрейма. Откройте в отдельной вкладке — браузер сразу позволит установить DiabaAI!'
                        : 'Browsers block PWA installation from inside iframes. Open in a standalone tab to install in 1 click!'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenInNewTab}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-950/40 transition active:scale-98 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{language === 'ru' ? 'Открыть в новой вкладке для установки' : 'Open in new tab to install'}</span>
                </button>
              </div>
            )}

            {/* Direct Native Install Button if prompt is ready */}
            {canPromptDirectly && !isInIframe && (
              <div className="mt-4 p-3.5 rounded-2xl bg-teal-500/15 border border-teal-500/40 text-teal-200 text-xs">
                <p className="font-bold text-teal-300 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-teal-400" />
                  {language === 'ru' ? 'Ваш браузер готов к быстрой установке' : 'Browser is ready for direct install'}
                </p>
                <button
                  type="button"
                  onClick={handleTriggerNativeInstall}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-teal-950/50 transition active:scale-98 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{language === 'ru' ? 'Установить в 1 клик' : 'Install in 1 Click'}</span>
                </button>
              </div>
            )}

            {/* Platform Selection Tabs */}
            <div className="mt-4 flex items-center p-1 rounded-xl bg-slate-800/80 border border-slate-700/60 text-xs">
              <button
                type="button"
                onClick={() => setActivePlatformTab('android')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
                  activePlatformTab === 'android'
                    ? 'bg-teal-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePlatformTab('ios')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
                  activePlatformTab === 'ios'
                    ? 'bg-teal-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>iPhone/iPad</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePlatformTab('desktop')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1.5 transition ${
                  activePlatformTab === 'desktop'
                    ? 'bg-teal-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Компьютер' : 'Desktop'}</span>
              </button>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="py-4 space-y-3.5 text-xs">
              {activePlatformTab === 'android' && (
                <>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      1
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          В браузере <strong>Google Chrome</strong>, <strong>Яндекс</strong> или <strong>Samsung Internet</strong> нажмите на три точки (меню{' '}
                          <span className="font-bold px-1 py-0.5 rounded bg-slate-800 text-slate-200">⋮</span>) в правом верхнем углу.
                        </>
                      ) : (
                        <>In Chrome, tap the three dots (<span className="font-bold">⋮</span>) menu in the top right corner.</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      2
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          Выберите пункт <strong>«Установить приложение»</strong> или <strong>«Добавить на главный экран»</strong>.
                        </>
                      ) : (
                        <>Select <strong>«Install app»</strong> or <strong>«Add to Home screen»</strong>.</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      3
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          Нажмите <strong>«Установить»</strong>. Иконка DiabaAI появится на рабочем столе телефона и будет открываться без рамок браузера, с быстрым офлайн-доступом!
                        </>
                      ) : (
                        <>Tap <strong>«Install»</strong>. DiabaAI will appear on your home screen with offline capability!</>
                      )}
                    </p>
                  </div>
                </>
              )}

              {activePlatformTab === 'ios' && (
                <>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      1
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          В браузере Safari нажмите кнопку <strong>«Поделиться»</strong>{' '}
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                            <Share className="w-3 h-3 inline mr-1" /> иконка со стрелкой
                          </span>{' '}
                          на нижней панели.
                        </>
                      ) : (
                        <>
                          In Safari browser tap <strong>«Share»</strong>{' '}
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                            <Share className="w-3 h-3 inline mr-1" /> arrow icon
                          </span>{' '}
                          on the bottom bar.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      2
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>Прокрутите список действий вниз и выберите <strong>«На экран «Домой»»</strong> (Add to Home Screen).</>
                      ) : (
                        <>Scroll down the options and choose <strong>«Add to Home Screen»</strong>.</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      3
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>Нажмите <strong>«Добавить»</strong> в правом верхнем углу. DiabaAI появится на рабочем столе как полноценное iOS-приложение!</>
                      ) : (
                        <>Tap <strong>«Add»</strong> in the top right. DiabaAI will appear on your home screen!</>
                      )}
                    </p>
                  </div>
                </>
              )}

              {activePlatformTab === 'desktop' && (
                <>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      1
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          В браузере (Chrome, Edge, Яндекс) обратите внимание на <strong>правую часть адресной строки</strong> — там отображается значок установки{' '}
                          <span className="font-bold px-1.5 py-0.5 rounded bg-slate-800 text-teal-300">⊕</span> или значок монитора.
                        </>
                      ) : (
                        <>Look at the right side of the URL address bar in Chrome or Edge for the install icon (<span className="font-bold">⊕</span>).</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      2
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          Либо откройте меню браузера (<strong>⋮</strong>) и нажмите <strong>«Установить приложение DiabaAI»</strong>.
                        </>
                      ) : (
                        <>Or open browser menu (<span className="font-bold">⋮</span>) and click <strong>«Install DiabaAI»</strong>.</>
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-teal-500/20 text-teal-400 font-black flex items-center justify-center shrink-0 text-xs">
                      3
                    </span>
                    <p className="pt-0.5 leading-relaxed">
                      {language === 'ru' ? (
                        <>
                          Приложение откроется в отдельном чистом окне без вкладок и адресной строки, с ярлыком на рабочем столе ПК!
                        </>
                      ) : (
                        <>The app will launch in a clean standalone desktop window with a desktop shortcut!</>
                      )}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition border border-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Открыть в новой вкладке' : 'Open in New Tab'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition"
              >
                {language === 'ru' ? 'Понятно' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
