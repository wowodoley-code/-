import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { Language } from './types';
import { translations, TranslationKey } from './translations';

const LANGUAGE_STORAGE_KEY = 'diaba_preferred_language';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (date: Date | string) => string;
  formatDateTime: (date: Date | string) => string;
  formatRelativeDayTime: (date: Date | string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as Language | null;
      if (saved && (saved === 'ru' || saved === 'en')) {
        return saved;
      }
      // Check browser language
      const browserLang = navigator.language.toLowerCase();
      if (browserLang.startsWith('en')) {
        return 'en';
      }
    } catch (e) {
      console.warn('Could not read language from localStorage', e);
    }
    return 'ru';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      document.documentElement.lang = lang;
    } catch (e) {
      console.warn('Could not save language to localStorage', e);
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = (key: TranslationKey, params?: Record<string, string | number>): string => {
    const langDict = translations[language] || translations.ru;
    let str = (langDict as any)[key] || (translations.ru as any)[key] || key;

    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        str = str.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramValue));
      });
    }

    return str;
  };

  const locale = language === 'ru' ? 'ru-RU' : 'en-US';

  const formatDate = (date: Date | string, options?: Intl.DateTimeFormatOptions): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(locale, options || { day: 'numeric', month: 'short' });
  };

  const formatTime = (date: Date | string): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  };

  const formatDateTime = (date: Date | string): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';
    return `${formatDate(d, { day: 'numeric', month: 'short' })} ${formatTime(d)}`;
  };

  const formatRelativeDayTime = (date: Date | string): string => {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    const timeStr = formatTime(d);
    if (isToday) {
      return language === 'ru' ? `сегодня в ${timeStr}` : `today at ${timeStr}`;
    }
    if (isYesterday) {
      return language === 'ru' ? `вчера в ${timeStr}` : `yesterday at ${timeStr}`;
    }
    const dateFormatted = d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
    return language === 'ru' ? `${dateFormatted} в ${timeStr}` : `${dateFormatted} at ${timeStr}`;
  };

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      formatDate,
      formatTime,
      formatDateTime,
      formatRelativeDayTime,
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useTranslation = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return context;
};
