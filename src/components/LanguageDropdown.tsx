import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { SUPPORTED_LANGUAGES, Language } from '../i18n/types';
import { Globe, Check, ChevronDown } from 'lucide-react';

interface LanguageDropdownProps {
  variant?: 'header' | 'mobile' | 'settings';
  className?: string;
}

export const LanguageDropdown: React.FC<LanguageDropdownProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { language, setLanguage, t } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentOption = SUPPORTED_LANGUAGES.find((opt) => opt.code === language) || SUPPORTED_LANGUAGES[0];

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectLanguage = (langCode: Language) => {
    setLanguage(langCode);
    setIsOpen(false);
  };

  if (variant === 'settings') {
    return (
      <div className={`space-y-3 ${className}`}>
        <div className="grid grid-cols-2 gap-2.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelectLanguage(lang.code)}
                className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                  isSelected
                    ? isLight
                      ? 'bg-gradient-to-r from-teal-50 to-emerald-50 border-teal-500/50 text-teal-950 shadow-md shadow-teal-500/10 font-bold'
                      : 'bg-gradient-to-r from-teal-500/20 to-emerald-500/20 border-teal-500/60 text-white shadow-md shadow-teal-500/20 font-bold'
                    : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900'
                      : 'bg-[#091117] hover:bg-slate-900 border-slate-800 text-slate-200 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl" role="img" aria-label={lang.name}>
                    {lang.flag}
                  </span>
                  <div className="text-left">
                    <p className="text-xs font-bold">{lang.nativeName}</p>
                    <p className="text-[10px] text-slate-400">{lang.name}</p>
                  </div>
                </div>
                {isSelected && (
                  <div className="w-5 h-5 rounded-full bg-teal-500 text-slate-950 flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        id="language-selector-button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        title={t('header_language')}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition shadow-sm active:scale-95 ${
          isOpen
            ? 'bg-slate-800 text-teal-300 border-teal-500/50 ring-2 ring-teal-500/20'
            : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border-slate-700 hover:border-slate-600'
        }`}
      >
        <span className="text-sm leading-none" role="img" aria-label={currentOption.name}>
          {currentOption.flag}
        </span>
        <span className="tracking-wide uppercase text-[11px] font-extrabold">{currentOption.code}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-teal-400' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          id="language-selector-dropdown"
          className="absolute right-0 mt-2 w-48 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-800 p-1.5 shadow-2xl z-50 animate-fadeIn"
          role="menu"
          aria-orientation="vertical"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800/80 mb-1 flex items-center gap-1.5">
            <Globe className="w-3 h-3 text-teal-400" />
            <span>{t('header_language')}</span>
          </div>

          <div className="space-y-1">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  id={`lang-option-${lang.code}`}
                  onClick={() => handleSelectLanguage(lang.code)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-gradient-to-r from-teal-500/20 to-emerald-500/10 text-teal-300 border border-teal-500/30 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                  role="menuitem"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base leading-none" role="img" aria-label={lang.name}>
                      {lang.flag}
                    </span>
                    <span className="text-xs">{lang.nativeName}</span>
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-teal-400 stroke-[2.5]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
