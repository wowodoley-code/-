import React, { useState } from 'react';
import { 
  ShieldCheck, 
  X, 
  ExternalLink, 
  Copy, 
  Check, 
  Lock, 
  Camera, 
  Brain, 
  Trash2, 
  FileText, 
  Mail, 
  Send,
  AlertTriangle,
  Globe
} from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight?: boolean;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  isLight = false,
}) => {
  const { t, language, setLanguage } = useTranslation();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [activeSection, setActiveSection] = useState<'all' | 'data' | 'camera' | 'security' | 'deletion'>('all');

  if (!isOpen) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicPrivacyUrl = `${currentOrigin}/privacy`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(publicPrivacyUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleOpenDirect = () => {
    window.open('/privacy', '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-3xl max-h-[90vh] bg-[#0d161d] border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#111e28]/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-black shadow-md shadow-emerald-500/20 shrink-0">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  {language === 'ru' ? 'Политика конфиденциальности' : 'Privacy Policy'}
                </h2>
                <span className="hidden min-[480px]:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30">
                  152-ФЗ / RuStor
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {language === 'ru' 
                  ? 'Официальный публичный регламент обработки данных DiabaAI'
                  : 'Official public data protection agreement for DiabaAI'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === 'ru' ? 'en' : 'ru')}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-300 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5"
              title={language === 'ru' ? 'Switch to English' : 'Переключить на русский'}
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="uppercase text-[11px]">{language === 'ru' ? 'EN' : 'RU'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              title={t('close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* RuStor Publication Link Box */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-sky-950/40 via-teal-950/30 to-slate-900 border-b border-slate-800/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Публичная веб-ссылка для консоли RuStor:' : 'Public Web URL for RuStor Console:'}</span>
              </span>
              <div className="font-mono text-[11px] text-slate-300 truncate bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800">
                {publicPrivacyUrl}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleCopyUrl}
                className="px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 font-bold border border-teal-500/40 flex items-center gap-1.5 transition active:scale-95 text-xs"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? (language === 'ru' ? 'Скопировано!' : 'Copied!') : (language === 'ru' ? 'Копировать' : 'Copy URL')}</span>
              </button>

              <button
                onClick={handleOpenDirect}
                className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold border border-sky-500/40 flex items-center gap-1.5 transition active:scale-95 text-xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Открыть' : 'Open Web'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Category Pills */}
        <div className="px-5 py-2.5 border-b border-slate-800/60 bg-[#0d161d] flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => setActiveSection('all')}
            className={`px-3 py-1 rounded-full transition whitespace-nowrap ${
              activeSection === 'all'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            {language === 'ru' ? 'Весь документ' : 'Full Policy'}
          </button>
          <button
            onClick={() => setActiveSection('data')}
            className={`px-3 py-1 rounded-full transition whitespace-nowrap ${
              activeSection === 'data'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            {language === 'ru' ? 'Категории данных' : 'Data Types'}
          </button>
          <button
            onClick={() => setActiveSection('camera')}
            className={`px-3 py-1 rounded-full transition whitespace-nowrap ${
              activeSection === 'camera'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            {language === 'ru' ? 'Камера и ИИ' : 'Camera & AI'}
          </button>
          <button
            onClick={() => setActiveSection('security')}
            className={`px-3 py-1 rounded-full transition whitespace-nowrap ${
              activeSection === 'security'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            {language === 'ru' ? 'Безопасность (152-ФЗ)' : 'Security'}
          </button>
          <button
            onClick={() => setActiveSection('deletion')}
            className={`px-3 py-1 rounded-full transition whitespace-nowrap ${
              activeSection === 'deletion'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-800/60 text-slate-400 hover:text-white'
            }`}
          >
            {language === 'ru' ? 'Удаление данных' : 'Data Deletion'}
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs sm:text-sm leading-relaxed text-slate-300">
          
          {/* Medical Notice */}
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-amber-200">
              <strong className="font-bold text-amber-300">
                {language === 'ru' ? 'Медицинский дисклеймер:' : 'Medical Disclaimer:'}
              </strong>
              <p>
                {language === 'ru'
                  ? 'Приложение DiabaAI является персональным электронным дневником самоконтроля и калькулятором хлебных единиц (ХЕ). Приложение не является медицинским изделием и не заменяет консультацию врача-эндокринолога.'
                  : 'DiabaAI is a personal self-management health diary and Bread Unit calculator. The application is not a certified medical device and does not substitute professional endocrinology medical consultations.'}
              </p>
            </div>
          </div>

          {/* Section 1: General Info */}
          {(activeSection === 'all' || activeSection === 'security') && (
            <div className="bg-[#111e28] border border-slate-800 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-sm text-teal-400 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>{language === 'ru' ? '1. Общие положения и оператор данных (152-ФЗ)' : '1. General Provisions & Data Controller'}</span>
              </h3>
              <p className="text-slate-300">
                {language === 'ru'
                  ? 'Настоящая Политика составлена в соответствии с требованиями Федерального закона от 27.07.2006 № 152-ФЗ «О персональных данных» и регламентами публикации мобильных приложений в магазине RuStor. Оператором обработки является команда разработчиков DiabaAI (контакт: wowodoley@gmail.com).'
                  : 'This policy is prepared in accordance with the Russian Federal Law No. 152-FZ "On Personal Data" and RuStor store developer publication guidelines. The controller is the DiabaAI development team (contact: wowodoley@gmail.com).'}
              </p>
            </div>
          )}

          {/* Section 2: Data Types */}
          {(activeSection === 'all' || activeSection === 'data') && (
            <div className="bg-[#111e28] border border-slate-800 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-sm text-teal-400 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                <span>{language === 'ru' ? '2. Состав и цели обработки данных' : '2. Types & Purposes of Data Processing'}</span>
              </h3>
              <ul className="list-disc list-inside space-y-1.5 text-slate-300 pl-1 text-xs sm:text-sm">
                <li><strong>{language === 'ru' ? 'Замеры сахара:' : 'Glucose readings:'}</strong> {language === 'ru' ? 'уровень глюкозы крови (ммоль/л), время замеров, контекст (натощак, до/после еды).' : 'blood glucose values (mmol/L), timestamps, contexts (fasting, meal context).'}</li>
                <li><strong>{language === 'ru' ? 'Питание и ХЕ:' : 'Nutrition & BU:'}</strong> {language === 'ru' ? 'состав порций, расчет углеводов и хлебных единиц (1 ХЕ = 12 г углеводов), калорийность.' : 'meal weights, carbs, Bread Units calculation (1 BU = 12g carbs), calories.'}</li>
                <li><strong>{language === 'ru' ? 'Инсулинотерапия:' : 'Insulin therapy:'}</strong> {language === 'ru' ? 'дозы болюса и базала (Гларгин), индивидуальные коэффициенты (УК / ICR, ФЧИ / ISF).' : 'bolus and basal insulin doses (Glargine), carbohydrate ratios (ICR), ISF factors.'}</li>
                <li><strong>{language === 'ru' ? 'Профиль:' : 'Profile:'}</strong> {language === 'ru' ? 'тип диабета, целевой диапазон гликемии, Telegram ID для синхронизации бота.' : 'diabetes type, glycemic target range, Telegram ID for bot synchronization.'}</li>
              </ul>
            </div>
          )}

          {/* Section 3: Camera & AI */}
          {(activeSection === 'all' || activeSection === 'camera') && (
            <div className="bg-[#111e28] border border-slate-800 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-sm text-teal-400 flex items-center gap-2">
                <Camera className="w-4 h-4" />
                <span>{language === 'ru' ? '3. Использование камеры и ИИ-распознавание' : '3. Camera Permissions & AI Recognition'}</span>
              </h3>
              <p className="text-slate-300">
                {language === 'ru'
                  ? 'Разрешение на доступ к камере запрашивается исключительно по инициативе пользователя для OCR-считывания экрана глюкометра, таблиц КБЖУ с упаковок и фото еды. Фотографии не публикуются в открытом доступе и не используются для биометрической идентификации.'
                  : 'Camera permission is requested solely upon user action for OCR reading of glucometer screens, packaging nutrition labels, and meal plate recognition. Photos are processed transiently and never used for biometric facial recognition.'}
              </p>
            </div>
          )}

          {/* Section 4: Security & Non-Disclosure */}
          {(activeSection === 'all' || activeSection === 'security') && (
            <div className="bg-[#111e28] border border-slate-800 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-sm text-teal-400 flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span>{language === 'ru' ? '4. Защита данных и неразглашение' : '4. Data Security & Confidentiality'}</span>
              </h3>
              <p className="text-slate-300">
                {language === 'ru'
                  ? 'Все соединения защищены шифрованием HTTPS/TLS. Мы гарантируем, что персональные медицинские показатели пользователей не продаются и не передаются маркетинговым агентствам, рекламным сетям или иным третьим лицам.'
                  : 'All network transmissions are secured via HTTPS/TLS encryption. We strictly do not sell, license, or share user health telemetry with third-party advertisers or data brokers.'}
              </p>
            </div>
          )}

          {/* Section 5: Deletion & User Rights */}
          {(activeSection === 'all' || activeSection === 'deletion') && (
            <div className="bg-[#111e28] border border-slate-800 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-sm text-rose-400 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span>{language === 'ru' ? '5. Право на удаление данных (Забвение)' : '5. User Rights & Data Deletion'}</span>
              </h3>
              <p className="text-slate-300">
                {language === 'ru'
                  ? 'Пользователь может в любой момент полностью удалить все сохраненные записи дневника в разделе «Настройки» либо направить запрос на полное стирание аккаунта на email: wowodoley@gmail.com. Серверные данные уничтожаются в течение 72 часов.'
                  : 'Users can delete all diary entries anytime via the in-app Settings menu or request full server account data erasure by contacting wowodoley@gmail.com. Server logs are purged within 72 hours.'}
              </p>
            </div>
          )}

          {/* Contacts Box */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400">
              {language === 'ru' ? 'Служба поддержки и контакты оператора:' : 'Support & Developer Contacts:'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Mail className="w-4 h-4 text-teal-400" />
                <span>Email: <a href="mailto:wowodoley@gmail.com" className="text-teal-400 underline">wowodoley@gmail.com</a></span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <Send className="w-4 h-4 text-sky-400" />
                <span>Telegram: <a href="https://t.me/DiabaAIBot" target="_blank" className="text-sky-400 underline">@DiabaAIBot</a></span>
              </div>
            </div>
          </div>

        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-[#111e28]/90 flex items-center justify-between gap-3">
          <button
            onClick={handleCopyUrl}
            className="text-xs text-teal-300 hover:text-teal-200 font-semibold flex items-center gap-1.5 transition"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedUrl ? (language === 'ru' ? 'Ссылка скопирована!' : 'Link copied!') : (language === 'ru' ? 'Скопировать веб-ссылку для RuStor' : 'Copy RuStor Web Link')}</span>
          </button>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition"
          >
            {t('close')}
          </button>
        </div>

      </div>
    </div>
  );
};
