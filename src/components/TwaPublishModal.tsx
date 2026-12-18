import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Smartphone, 
  CheckCircle, 
  Copy, 
  ExternalLink, 
  RefreshCw, 
  X, 
  Save, 
  FileJson, 
  FileText,
  AlertCircle,
  Download,
  Terminal,
  Globe,
  Check,
  Image as ImageIcon,
  Sparkles,
  Layers,
  FolderArchive,
  Box,
  Zap,
  Play,
  Share2
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { getWebUserId } from '../data/plansData';

interface TwaPublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight?: boolean;
  initialTab?: 'package' | 'rustor' | 'icons' | 'privacy' | 'google_play';
}

export interface TwaPublishViewProps {
  isLight?: boolean;
  initialTab?: 'package' | 'rustor' | 'icons' | 'privacy' | 'google_play';
}

export const FIXED_RUSTOR_SHA256 = 'FE:32:3D:BE:FD:C4:0D:DA:7B:20:08:69:20:64:55:C4:9F:95:B5:79:B6:4C:5C:FA:9D:B3:22:E4:E6:03:C8:B0';

export const TwaPublishView: React.FC<TwaPublishViewProps> = ({ isLight: isLightProp, initialTab }) => {
  const { theme } = useTheme();
  const isLight = isLightProp ?? (theme === 'light');
  const [packageName, setPackageName] = useState('ai.diaba.app');
  const [fingerprint, setFingerprint] = useState(FIXED_RUSTOR_SHA256);
  const [activeTab, setActiveTab] = useState<'package' | 'rustor' | 'icons' | 'privacy' | 'google_play'>(initialTab || 'package');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<any>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [versionCode, setVersionCode] = useState<number>(2);
  const [versionName, setVersionName] = useState<string>('1.0.1');

  useEffect(() => {
    loadAssetLinks();
  }, []);

  const loadAssetLinks = async () => {
    try {
      const res = await fetch('/api/twa/assetlinks');
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        const item = data.data[0];
        if (item.target?.package_name) setPackageName(item.target.package_name);
        if (Array.isArray(item.target?.sha256_cert_fingerprints) && item.target.sha256_cert_fingerprints.length > 0) {
          setFingerprint(item.target.sha256_cert_fingerprints.join('\n'));
        }
      }
    } catch (e) {
      console.warn('Failed to load assetlinks:', e);
    }
  };

  const handleDownloadZip = async () => {
    setIsDownloadingZip(true);
    try {
      const uId = getWebUserId();
      fetch('/api/users/track-install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          installSource: 'twa_zip',
          isStandalone: true,
          platform: 'web',
          deviceInfo: navigator.userAgent
        })
      }).catch(() => null);

      const link = document.createElement('a');
      link.href = `/api/twa/download-project-zip?versionCode=${versionCode}&versionName=${encodeURIComponent(versionName)}`;
      link.download = `DiabaAI-Android-v${versionName}-vc${versionCode}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {
      window.open(`/api/twa/download-project-zip?versionCode=${versionCode}&versionName=${encodeURIComponent(versionName)}`, '_blank');
    } finally {
      setTimeout(() => setIsDownloadingZip(false), 2500);
    }
  };

  const handleDownloadIcon = async (url: string, filename: string) => {
    try {
      setDownloadStatus(filename);
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      setTimeout(() => setDownloadStatus(null), 2500);
    } catch (e) {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadStatus(null);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const fps = fingerprint
        .split('\n')
        .map((f) => f.trim())
        .filter((f) => f.length > 0);

      const res = await fetch('/api/twa/assetlinks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: packageName.trim(),
          fingerprints: fps,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSaveStatus('Сохранено в /.well-known/assetlinks.json!');
        setTimeout(() => setSaveStatus(null), 3500);
      } else {
        setSaveStatus(`Ошибка: ${data.error || 'Не удалось сохранить'}`);
      }
    } catch (err: any) {
      setSaveStatus(`Ошибка: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestAssetLinks = async () => {
    setIsChecking(true);
    setCheckResult(null);
    try {
      const res = await fetch('/.well-known/assetlinks.json');
      if (res.ok) {
        const json = await res.json();
        setCheckResult({ ok: true, status: res.status, json });
      } else {
        setCheckResult({ ok: false, status: res.status, error: `HTTP status ${res.status}` });
      }
    } catch (e: any) {
      setCheckResult({ ok: false, error: e.message });
    } finally {
      setIsChecking(false);
    }
  };

  const copyToClipboard = (text: string, fieldId: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const assetlinksUrl = `${currentOrigin}/.well-known/assetlinks.json`;
  const manifestUrl = `${currentOrigin}/manifest.json`;
  const privacyUrl = `${currentOrigin}/privacy`;
  const pwabuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(currentOrigin)}`;

  const appIcons = [
    {
      name: 'Иконка для RuStor & Google Play Console',
      filename: 'diaba-ai-icon-512x512.png',
      url: '/icons/icon-512.png',
      previewUrl: '/icons/icon-512.png',
      resolution: '512 × 512 px',
      format: 'PNG (32-bit HD)',
      tag: 'RuStor / Store',
      tagColor: isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      description: 'Главная иконка для витрины каталога приложений в RuStor, Google Play, NashStore, AppGallery.',
    },
    {
      name: 'Иконка для лаунчера Android & PWA',
      filename: 'diaba-ai-icon-192x192.png',
      url: '/icons/icon-192.png',
      previewUrl: '/icons/icon-192.png',
      resolution: '192 × 192 px',
      format: 'PNG (HD)',
      tag: 'Android PWA',
      tagColor: isLight ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-sky-500/20 text-sky-300 border-sky-500/30',
      description: 'Иконка для установки на главный экран смартфонов Android и шторки уведомлений.',
    },
    {
      name: 'Адаптивная иконка со скруглением (Maskable)',
      filename: 'diaba-ai-icon-maskable-512.png',
      url: '/icons/icon-512-maskable.png',
      previewUrl: '/icons/icon-512-maskable.png',
      resolution: '512 × 512 px',
      format: 'PNG (Adaptive)',
      tag: 'Maskable',
      tagColor: isLight ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      description: 'Адаптивный значок с безопасной зоной (Safe Zone) для любых форм лаунчеров (круг, сквиркл).',
    },
    {
      name: 'Векторный логотип (SVG)',
      filename: 'diaba-ai-icon.svg',
      url: '/icons/icon.svg',
      previewUrl: '/icons/icon.svg',
      resolution: 'Вектор (Любой размер)',
      format: 'SVG Vector',
      tag: 'Source Vector',
      tagColor: isLight ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      description: 'Векторный исходник максимального качества для полиграфии, баннеров и промо-материалов.',
    },
    {
      name: 'Apple Touch Icon (iOS / iPadOS)',
      filename: 'diaba-ai-apple-touch-icon.png',
      url: '/icons/apple-touch-icon.png',
      previewUrl: '/icons/apple-touch-icon.png',
      resolution: '180 × 180 px',
      format: 'PNG (Apple HD)',
      tag: 'iOS / Safari',
      tagColor: isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-500/20 text-slate-300 border-slate-500/30',
      description: 'Иконка для добавления веб-приложения на домашний экран iPhone и iPad.',
    }
  ];

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors ${
        isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#111e28] border-slate-800'
      }`}>
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center font-black shadow-lg shadow-teal-500/20 shrink-0 ${
            isLight ? 'text-white' : 'text-slate-950'
          }`}>
            <Smartphone className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className={`font-black text-sm sm:text-base ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Установочные файлы, RuStor & Google Play
              </h2>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                isLight
                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                  : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
              }`}>
                APK & TWA Ready
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Скачивание готового Android-проекта (ZIP), генерация APK / AAB в 1 клик, Digital Asset Links и публикация в RuStor и Google Play
            </p>
          </div>
        </div>
      </div>

      {/* Tab Selector */}
      <div className={`flex items-center gap-1.5 p-1 rounded-2xl border shrink-0 text-xs font-bold overflow-x-auto transition-colors ${
        isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900/80 border-slate-800'
      }`}>
        <button
          onClick={() => setActiveTab('package')}
          className={`px-3 py-2 rounded-xl transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'package'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-sm'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>📦 Установочный файл & APK</span>
        </button>

        <button
          onClick={() => setActiveTab('rustor')}
          className={`px-3 py-2 rounded-xl transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'rustor'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-sm'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <span>🇷🇺</span>
          <span>Выгрузка в RuStor</span>
        </button>

        <button
          onClick={() => setActiveTab('google_play')}
          className={`px-3 py-2 rounded-xl transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'google_play'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-sm'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>AssetLinks & Google Play</span>
        </button>

        <button
          onClick={() => setActiveTab('icons')}
          className={`px-3 py-2 rounded-xl transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'icons'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-sm'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Иконки (512px / SVG)</span>
        </button>

        <button
          onClick={() => setActiveTab('privacy')}
          className={`px-3 py-2 rounded-xl transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'privacy'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-sm'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Политика (152-ФЗ)</span>
        </button>
      </div>

      {/* Body Content */}
      <div className="space-y-4 text-xs">

          {/* PACKAGE & INSTALLER TAB */}
          {activeTab === 'package' && (
            <div className="space-y-4">
              
              {/* Card 1: 1-Click Online APK & AAB Generator */}
              <div className={`p-4 sm:p-5 rounded-3xl border space-y-3.5 transition-colors ${
                isLight
                  ? 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/90 border-emerald-200 shadow-lg shadow-emerald-100/70'
                  : 'bg-gradient-to-br from-emerald-950/50 via-slate-900 to-teal-950/50 border-emerald-500/40 shadow-xl shadow-teal-950/30'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-400 to-teal-300 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-md">
                      <Zap className="w-6 h-6 stroke-[2.5]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          Способ 1: Собрать APK и AAB в 1 клик онлайн
                        </h3>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950">
                          Рекомендуется
                        </span>
                      </div>
                      <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        Официальный сервис Microsoft & Google (PWABuilder) мгновенно сгенерирует подписанный <strong>.apk</strong> для RuStor и <strong>.aab</strong> для Google Play Console без необходимости устанавливать тяжелый Android Studio.
                      </p>
                    </div>
                  </div>

                  <a
                    href={pwabuilderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs shadow-lg shadow-teal-500/20 active:scale-95 transition flex items-center justify-center gap-2 shrink-0 cursor-pointer text-center"
                  >
                    <span>Собрать APK в PWABuilder</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>

                <div className={`p-3 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] transition-colors ${
                  isLight
                    ? 'bg-white/90 border-emerald-200/80 text-emerald-800 shadow-xs'
                    : 'bg-black/40 border-emerald-500/20 text-emerald-300'
                }`}>
                  <div className={`flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Готовый <strong>.apk</strong> для RuStor</span>
                  </div>
                  <div className={`flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Готовый <strong>.aab</strong> для Google Play</span>
                  </div>
                  <div className={`flex items-center gap-2 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Встроенный ключ подписи Keystore</span>
                  </div>
                </div>
              </div>

              {/* Card 2: Download Full Android Studio & Gradle Project ZIP */}
              <div className={`p-4 sm:p-5 rounded-3xl border space-y-3.5 transition-colors ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#111e28] border-slate-800'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black shrink-0 border ${
                      isLight
                        ? 'bg-teal-50 text-teal-600 border-teal-200'
                        : 'bg-teal-500/20 text-teal-400 border-teal-500/30'
                    }`}>
                      <FolderArchive className="w-6 h-6 stroke-[2]" />
                    </div>
                    <div>
                      <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        Способ 2: Скачать готовый архив проекта (ZIP)
                      </h3>
                      <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Полный исходный Android Studio / Gradle проект с поддержкой Target SDK 34, AndroidX, иконками всех плотностей (mdpi–xxxhdpi), скриптами сборки и авто-билдом GitHub Actions.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    disabled={isDownloadingZip}
                    className={`px-5 py-3 rounded-2xl border font-bold text-xs shadow-sm active:scale-95 transition flex items-center justify-center gap-2 shrink-0 cursor-pointer ${
                      isLight
                        ? 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-300'
                        : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border-teal-500/40'
                    }`}
                  >
                    <Download className={`w-4 h-4 ${isDownloadingZip ? 'animate-bounce' : ''}`} />
                    <span>{isDownloadingZip ? 'Формирование ZIP...' : `Скачать проект ZIP (v${versionName})`}</span>
                  </button>
                </div>

                {/* Version Controls */}
                <div className={`p-3 rounded-2xl border flex flex-wrap items-center gap-3 text-[11px] ${
                  isLight
                    ? 'bg-white border-teal-200/80'
                    : 'bg-slate-950/90 border-teal-500/20'
                }`}>
                  <span className={`font-bold ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>⚙️ Версия сборки:</span>
                  <div className="flex items-center gap-1.5">
                    <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Version Code:</span>
                    <input
                      type="number"
                      min="1"
                      max="9999"
                      value={versionCode}
                      onChange={(e) => setVersionCode(parseInt(e.target.value, 10) || 1)}
                      className={`w-16 border rounded-lg px-2 py-1 text-center font-bold ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-emerald-700'
                          : 'bg-slate-900 border-slate-700 text-emerald-400'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Version Name:</span>
                    <input
                      type="text"
                      value={versionName}
                      onChange={(e) => setVersionName(e.target.value)}
                      className={`w-20 border rounded-lg px-2 py-1 text-center font-bold ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-teal-700'
                          : 'bg-slate-900 border-slate-700 text-teal-300'
                      }`}
                      placeholder="1.0.1"
                    />
                  </div>
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    (Для каждого обновления в RuStor/Google Play увеличивайте Version Code на +1)
                  </span>
                </div>

                <div className={`p-3 rounded-2xl border space-y-1 text-[11px] ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-950/70 border-slate-800/80 text-slate-300'
                }`}>
                  <span className={`font-bold block mb-1 ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>📦 Что входит в архив:</span>
                  <p>• <strong>app/</strong> — AndroidManifest.xml, strings, colors, styles, иконки всех разрешений</p>
                  <p>• <strong>.github/workflows/android-build.yml</strong> — автоматическая облачная сборка APK и AAB в GitHub Actions</p>
                  <p>• <strong>build-apk.sh / build-apk.bat</strong> — скрипты сборки в 1 клик для Windows, macOS и Linux</p>
                  <p>• <strong>generate-keystore.sh</strong> — генератор ключа подписи и отпечатка SHA-256</p>
                  <p>• <strong>README.md</strong> — подробная пошаговая инструкция на русском языке</p>
                </div>
              </div>

              {/* Card 3: Terminal CLI Build */}
              <div className={`p-4 rounded-3xl border space-y-2.5 transition-colors ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}>
                <div className={`flex items-center gap-2 font-bold text-xs ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                  <Terminal className="w-4 h-4" />
                  <span>Способ 3: Сборка через Bubblewrap CLI (Google) в терминале:</span>
                </div>
                <div className="relative">
                  <pre className={`font-mono text-[10px] p-3 rounded-xl overflow-x-auto border leading-relaxed transition-colors ${
                    isLight
                      ? 'bg-white text-teal-800 border-slate-200 shadow-inner'
                      : 'bg-black/60 text-teal-300 border-slate-800'
                  }`}>
                    # 1. Установка утилиты Google Bubblewrap{'\n'}
                    npm install -g @bubblewrap/cli{'\n\n'}
                    # 2. Инициализация из манифеста DiabaAI{'\n'}
                    bubblewrap init --manifest={manifestUrl}{'\n\n'}
                    # 3. Сборка готового APK и AAB{'\n'}
                    bubblewrap build
                  </pre>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`npm install -g @bubblewrap/cli\nbubblewrap init --manifest=${manifestUrl}\nbubblewrap build`, 'bubblewrap_code')}
                    className={`absolute top-2 right-2 px-2.5 py-1 rounded-lg font-bold text-[10px] flex items-center gap-1 transition cursor-pointer ${
                      isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {copiedField === 'bubblewrap_code' ? <Check className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'bubblewrap_code' ? 'Скопировано' : 'Копировать'}</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* RUSTOR TAB */}
          {activeTab === 'rustor' && (
            <div className="space-y-4">
              
              {/* RuStor Requirements Checklist */}
              <div className={`p-4 rounded-2xl border space-y-2.5 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#111e28] border-slate-800'
              }`}>
                <h3 className={`font-bold text-xs flex items-center gap-2 ${isLight ? 'text-teal-700' : 'text-teal-400'}`}>
                  <CheckCircle className="w-4 h-4" />
                  <span>Чек-лист готовности для Консоли RuStor:</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                  <div className={`flex items-center gap-2 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Политика 152-ФЗ по публичной ссылке</span>
                  </div>
                  <div className={`flex items-center gap-2 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Иконка 512x512 PNG HD качества</span>
                  </div>
                  <div className={`flex items-center gap-2 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>manifest.json (PWA / Standalone)</span>
                  </div>
                  <div className={`flex items-center gap-2 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Медицинский дисклеймер в описании</span>
                  </div>
                </div>
              </div>

              {/* RuStor App Icon Download Fast Card */}
              <div className={`p-4 border rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md transition-colors ${
                isLight
                  ? 'bg-gradient-to-br from-emerald-50 via-white to-teal-50 border-emerald-200'
                  : 'bg-gradient-to-br from-emerald-950/40 via-slate-900 to-teal-950/40 border-emerald-500/30'
              }`}>
                <div className="flex items-center gap-3.5">
                  <div className={`w-14 h-14 rounded-2xl border p-1 flex items-center justify-center shrink-0 shadow-md ${
                    isLight ? 'bg-white border-teal-200' : 'bg-slate-950 border-teal-500/40'
                  }`}>
                    <img 
                      src="/icons/icon-512.png" 
                      alt="DiabaAI Icon" 
                      className="w-full h-full object-contain rounded-xl"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>Иконка приложения для RuStor</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        isLight
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      }`}>
                        512 × 512 PNG
                      </span>
                    </div>
                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      Готовый файл для загрузки в поле «Иконка приложения» в Консоли разработчика RuStor
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadIcon('/icons/icon-512.png', 'diaba-ai-icon-512x512.png')}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-xs shadow-md active:scale-95 transition flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadStatus === 'diaba-ai-icon-512x512.png' ? 'Скачивается...' : 'Скачать 512x512 PNG'}</span>
                </button>
              </div>

              {/* URL Fields for RuStor */}
              <div className="space-y-2">
                <span className={`font-bold text-xs ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>Данные для карточки приложения в RuStor:</span>

                {/* Privacy Policy Link */}
                <div className={`p-3 rounded-xl border space-y-1.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                      <FileText className="w-3.5 h-3.5" />
                      <span>Ссылка на политику конфиденциальности (Обязательно для RuStor):</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(privacyUrl, 'rustor_privacy')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border flex items-center gap-1 transition cursor-pointer ${
                        isLight
                          ? 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200'
                          : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border-teal-500/30'
                      }`}
                    >
                      {copiedField === 'rustor_privacy' ? <Check className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'rustor_privacy' ? 'Скопировано!' : 'Копировать'}</span>
                    </button>
                  </div>
                  <div className={`font-mono text-[11px] break-all p-2 rounded-lg border ${
                    isLight
                      ? 'bg-white text-slate-800 border-slate-200'
                      : 'bg-black/40 text-slate-200 border-slate-800'
                  }`}>
                    {privacyUrl}
                  </div>
                </div>

                {/* Web Site Link */}
                <div className={`p-3 rounded-xl border space-y-1.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                      <Globe className="w-3.5 h-3.5" />
                      <span>Официальный сайт / веб-версия приложения:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(currentOrigin, 'rustor_origin')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border flex items-center gap-1 transition cursor-pointer ${
                        isLight
                          ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                          : 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border-sky-500/30'
                      }`}
                    >
                      {copiedField === 'rustor_origin' ? <Check className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'rustor_origin' ? 'Скопировано!' : 'Копировать'}</span>
                    </button>
                  </div>
                  <div className={`font-mono text-[11px] break-all p-2 rounded-lg border ${
                    isLight
                      ? 'bg-white text-slate-800 border-slate-200'
                      : 'bg-black/40 text-slate-200 border-slate-800'
                  }`}>
                    {currentOrigin}
                  </div>
                </div>
                {/* Fixed RuStor SHA-256 Fingerprint Card */}
                <div className={`p-3 rounded-xl border space-y-2 ${
                  isLight ? 'bg-emerald-50/70 border-emerald-200' : 'bg-emerald-950/20 border-emerald-500/30'
                }`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>SHA-256 Fingerprint (Зафиксирован в RuStor — изменяется только администратором):</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(fingerprint, 'rustor_sha256')}
                      className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border flex items-center gap-1 transition cursor-pointer ${
                        isLight
                          ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {copiedField === 'rustor_sha256' ? <Check className={`w-3 h-3 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'rustor_sha256' ? 'Скопировано!' : 'Копировать SHA-256'}</span>
                    </button>
                  </div>
                  <div className={`font-mono text-[11px] font-bold break-all p-2.5 rounded-lg border ${
                    isLight
                      ? 'bg-white text-emerald-900 border-emerald-200'
                      : 'bg-black/50 text-emerald-300 border-emerald-500/30'
                  }`}>
                    {fingerprint}
                  </div>
                </div>
              </div>

              {/* Version Code & Signing Key Tip for RuStor Updates */}
              <div className={`p-4 border rounded-2xl space-y-2 ${
                isLight
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-amber-950/30 border-amber-500/40'
              }`}>
                <div className={`flex items-center gap-2 font-bold text-xs ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Важно при загрузке обновления (Новой версии) в RuStor:</span>
                </div>
                <p className={`text-[11px] leading-relaxed ${isLight ? 'text-amber-900' : 'text-slate-300'}`}>
                  1. <strong>Совпадение ключей подписи (SHA-256):</strong> В коде приложения и <code className="font-mono">/.well-known/assetlinks.json</code> жестко зафиксирован ваш ключ RuStor (<code className="font-mono font-bold">FE:32:3D:BE:FD:C4:0D:DA:7B:20:08:69:20:64:55:C4:9F:95:B5:79:B6:4C:5C:FA:9D:B3:22:E4:E6:03:C8:B0</code>). При сборке новой версии APK в PWABuilder в разделе <strong>Signing Key</strong> обязательно выберите <strong>«Use mine» (Использовать мой ключ)</strong> и загрузите файл <code className="font-mono">signing.keystore</code> от самой первой сборки (не выбирайте «Generate new», иначе генератор создаст новый случайный ключ).
                </p>
                <p className={`text-[11px] leading-relaxed ${isLight ? 'text-amber-900' : 'text-slate-300'}`}>
                  2. <strong>Увеличение Version Code:</strong> При каждом обновлении увеличивайте порядковый номер версии (например, с 1 на <strong>2</strong> или <strong>3</strong>):
                </p>
                <div className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                  isLight
                    ? 'bg-white/90 border-amber-200 text-slate-700'
                    : 'bg-black/50 border-amber-500/20 text-slate-300'
                }`}>
                  <p>• <strong>В PWABuilder:</strong> при сборке нажмите <em>«Options»</em> и укажите <strong>App Version Code: 2</strong> (или 3, 4) и <strong>Version: 1.0.1</strong>.</p>
                  <p>• <strong>В архиве ZIP:</strong> во вкладке «Установочный файл & APK» укажите <strong>Version Code: 2</strong> и скачайте обновленный ZIP.</p>
                </div>
              </div>

              {/* Build APK Instructions */}
              <div className={`p-3.5 rounded-2xl border space-y-2 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}>
                <div className={`flex items-center gap-2 font-bold text-xs ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                  <Terminal className="w-4 h-4" />
                  <span>Сборка готового APK для RuStor за 2 минуты (через Bubblewrap / PWA2APK):</span>
                </div>
                <pre className={`font-mono text-[10px] p-2.5 rounded-xl overflow-x-auto border ${
                  isLight
                    ? 'bg-white text-teal-800 border-slate-200 shadow-inner'
                    : 'bg-black/60 text-teal-300 border-slate-800'
                }`}>
                  npm install -g @bubblewrap/cli{'\n'}
                  bubblewrap init --manifest={manifestUrl}{'\n'}
                  bubblewrap build
                </pre>
                <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Полученный файл <code className={`font-mono ${isLight ? 'text-teal-700 font-semibold' : 'text-teal-300'}`}>app-release-signed.apk</code> загрузите в Личный кабинет разработчика RuStor в раздел «Новая версия».
                </p>
              </div>

            </div>
          )}

          {/* ICONS & GRAPHICS TAB */}
          {activeTab === 'icons' && (
            <div className="space-y-4">
              <div className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#111e28] border-slate-800'
              }`}>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  isLight ? 'bg-teal-50 text-teal-600 border border-teal-200' : 'bg-teal-500/20 text-teal-400'
                }`}>
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    Иконки и графические ассеты DiabaAI
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Все форматы и разрешения подготовлены для публикации в RuStor, Google Play, NashStore, AppGallery и для iOS PWA. Нажмите «Скачать» для сохранения любого формата.
                  </p>
                </div>
              </div>

              {/* Icons List */}
              <div className="space-y-3">
                {appIcons.map((icon, idx) => (
                  <div 
                    key={idx}
                    className={`p-3.5 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 hover:border-teal-300'
                        : 'bg-[#091117] border-slate-800 hover:border-teal-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={`w-14 h-14 rounded-2xl border p-1.5 flex items-center justify-center shrink-0 shadow-inner ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                      }`}>
                        <img 
                          src={icon.previewUrl} 
                          alt={icon.name} 
                          className="w-full h-full object-contain rounded-xl"
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>{icon.name}</span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${icon.tagColor}`}>
                            {icon.resolution}
                          </span>
                        </div>
                        <p className={`text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {icon.description}
                        </p>
                        <div className={`flex items-center gap-2 text-[10px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          <span>Файл: <code className={isLight ? 'text-teal-700 font-semibold' : 'text-teal-300'}>{icon.filename}</code></span>
                          <span>•</span>
                          <span>{icon.format}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => window.open(icon.url, '_blank')}
                        className={`p-2 rounded-xl transition cursor-pointer ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                        }`}
                        title="Открыть изображение в оригинале"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadIcon(icon.url, icon.filename)}
                        className={`px-3.5 py-2 rounded-xl border font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 ${
                          isLight
                            ? 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200'
                            : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 hover:text-teal-200 border-teal-500/30'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{downloadStatus === icon.filename ? 'Сохранение...' : 'Скачать'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* RuStor Store Requirements Note */}
              <div className={`p-3.5 rounded-2xl border space-y-1.5 text-[11px] ${
                isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-900/90 border-slate-800 text-slate-300'
              }`}>
                <div className={`flex items-center gap-1.5 font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Требования магазинов к иконкам:</span>
                </div>
                <ul className={`list-disc pl-4 space-y-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <li><strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>RuStor:</strong> размер 512 × 512 px, формат PNG, максимальный вес до 1 МБ.</li>
                  <li><strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>Google Play Console:</strong> размер 512 × 512 px, 32-bit PNG, до 1024 КБ.</li>
                  <li><strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>PWA Manifest:</strong> используются размеры 192 × 192 и 512 × 512 px с флагом maskable.</li>
                </ul>
              </div>
            </div>
          )}

          {/* PRIVACY TAB */}
          {activeTab === 'privacy' && (
            <div className="space-y-3">
              <div className={`p-3.5 rounded-2xl border space-y-2 ${
                isLight
                  ? 'bg-teal-50/80 border-teal-200 text-teal-900'
                  : 'bg-teal-950/30 border-teal-800/40 text-teal-200'
              }`}>
                <div className={`flex items-center gap-2 font-bold text-xs ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
                  <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                  <span>Публичная страница Политики конфиденциальности</span>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Страница доступна без авторизации и соответствует стандартам 152-ФЗ РФ и правилам магазина приложений RuStor.
                </p>
              </div>

              <div className={`p-4 rounded-2xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'
              }`}>
                <span className={`text-xs font-bold block ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>Прямые ссылки на документ:</span>
                
                <div className={`flex items-center justify-between p-2.5 rounded-xl border ${
                  isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}>
                  <div className={`truncate mr-2 font-mono text-[11px] ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                    {privacyUrl}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(privacyUrl, 'priv_main')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        isLight
                          ? 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200'
                          : 'bg-teal-500/20 text-teal-300 hover:bg-teal-500/30'
                      }`}
                    >
                      {copiedField === 'priv_main' ? 'Скопировано!' : 'Копировать'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.open('/privacy', '_blank')}
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isLight
                          ? 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                          : 'bg-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className={`text-[11px] space-y-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <p>✅ Поддерживаемые алиасы URL: <code className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-300'}>/privacy</code>, <code className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-300'}>/privacy-policy</code>, <code className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-300'}>/politika-konfidencialnosti</code>, <code className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-300'}>/privacy.html</code></p>
                  <p>✅ Двуязычный режим: переключение между русским и английским языками в 1 клик</p>
                  <p>✅ Полная информация по камере, ИИ-распознаванию блюд, правам удаления данных и контактам</p>
                </div>
              </div>
            </div>
          )}

          {/* GOOGLE PLAY / TWA TAB */}
          {activeTab === 'google_play' && (
            <div className="space-y-4">
              {/* AssetLinks & TWA Configuration */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className={`font-bold text-xs flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    <FileJson className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                    Параметры Android-приложения (Digital Asset Links)
                  </label>
                  <button
                    type="button"
                    onClick={handleTestAssetLinks}
                    disabled={isChecking}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-[11px] transition cursor-pointer ${
                      isLight
                        ? 'bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200'
                        : 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-400'
                    }`}
                  >
                    <RefreshCw className={`w-3 h-3 ${isChecking ? 'animate-spin' : ''}`} />
                    <span>Проверить URL assetlinks</span>
                  </button>
                </div>

                {checkResult && (
                  <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${
                    checkResult.ok 
                      ? isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
                      : isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}>
                    {checkResult.ok ? <CheckCircle className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <AlertCircle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />}
                    <span>{checkResult.ok ? `AssetLinks доступен (HTTP ${checkResult.status})` : (checkResult.error || 'Ошибка проверки')}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <div>
                    <span className={`text-[11px] block mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      Android Package Name (Application ID):
                    </span>
                    <input
                      type="text"
                      value={packageName}
                      onChange={(e) => setPackageName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-mono font-semibold border focus:outline-none focus:border-teal-400 ${
                        isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                      }`}
                      placeholder="ai.diaba.app"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                      <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        SHA-256 Fingerprint (Зафиксированный в RuStor отпечаток сертификата, изменяется только администратором):
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      }`}>
                        Зафиксирован в RuStor
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={fingerprint}
                      onChange={(e) => setFingerprint(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-mono font-semibold border focus:outline-none focus:border-teal-400 ${
                        isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                      }`}
                      placeholder="FE:32:3D:BE:FD:C4:0D:DA:7B:20:08:69:20:64:55:C4:9F:95:B5:79:B6:4C:5C:FA:9D:B3:22:E4:E6:03:C8:B0"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-sm active:scale-95"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Сохранение...' : 'Обновить assetlinks.json'}</span>
                    </button>

                    {saveStatus && (
                      <span className={`text-[11px] font-bold animate-fade-in ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}>
                        {saveStatus}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Direct URLs */}
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className={`flex items-center justify-between p-2 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}>
                  <div className="truncate mr-2">
                    <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Manifest: </span>
                    <span className={isLight ? 'text-teal-700' : 'text-teal-300'}>{manifestUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(manifestUrl, 'manifest')}
                    className={`px-2 py-1 rounded transition shrink-0 cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {copiedField === 'manifest' ? 'Скопировано!' : 'Копировать'}
                  </button>
                </div>

                <div className={`flex items-center justify-between p-2 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}>
                  <div className="truncate mr-2">
                    <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>AssetLinks: </span>
                    <span className={isLight ? 'text-teal-700' : 'text-teal-300'}>{assetlinksUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(assetlinksUrl, 'assetlinks')}
                    className={`px-2 py-1 rounded transition shrink-0 cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {copiedField === 'assetlinks' ? 'Скопировано!' : 'Копировать'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
    </div>
  );
};

export const TwaPublishModal: React.FC<TwaPublishModalProps> = ({ isOpen, onClose, isLight: isLightProp }) => {
  const { theme } = useTheme();
  const isLight = isLightProp ?? (theme === 'light');
  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md animate-fade-in overflow-y-auto ${
      isLight ? 'bg-slate-900/40' : 'bg-black/80'
    }`}>
      <div className={`w-full max-w-3xl rounded-3xl p-5 sm:p-6 shadow-2xl border my-6 max-h-[90vh] flex flex-col ${
        isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0d161d] border-slate-800 text-white'
      }`}>
        <div className={`flex items-center justify-between pb-3 border-b shrink-0 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center font-black">
              <Smartphone className="w-4 h-4 stroke-[2.5]" />
            </div>
            <h2 className="font-black text-base">Публикация в RuStor & Google Play</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition cursor-pointer ${
              isLight
                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-3 pr-1">
          <TwaPublishView isLight={isLight} />
        </div>

        <div className={`pt-3 border-t flex justify-end shrink-0 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-5 py-2 rounded-xl font-bold text-xs transition cursor-pointer ${
              isLight
                ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
