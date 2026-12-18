import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';

interface ThemeToggleProps {
  variant?: 'header' | 'mobile' | 'settings';
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ variant = 'header', className = '' }) => {
  const { theme, toggleTheme, setTheme } = useTheme();
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const isDark = theme === 'dark';

  if (variant === 'settings') {
    return (
      <div className={`p-3.5 ${isDark ? 'bg-[#091117] border-slate-800/90' : 'bg-slate-50 border-slate-200'} rounded-2xl border space-y-3 ${className}`}>
        <div className="flex items-center justify-between">
          <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'} flex items-center gap-2`}>
            {isDark ? <Moon className="w-4 h-4 text-amber-400 fill-amber-400/30" /> : <Sun className="w-4 h-4 text-amber-500 fill-amber-500/30" />}
            <span>{isRu ? 'Тема оформления интерфейса' : 'Interface Theme'}</span>
          </span>
          <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
            isDark 
              ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30' 
              : 'bg-teal-500/10 text-teal-700 border border-teal-500/30'
          }`}>
            {isDark ? (isRu ? 'Тёмная' : 'Dark') : (isRu ? 'Светлая' : 'Light')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition border cursor-pointer ${
              isDark
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-md shadow-amber-500/10 ring-1 ring-amber-500/30'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Moon className="w-4 h-4 text-amber-400 fill-amber-400/40" />
            <span>{isRu ? 'Тёмная тема' : 'Dark Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition border cursor-pointer ${
              !isDark
                ? 'bg-amber-500/20 text-amber-800 border-amber-500/60 shadow-md shadow-amber-500/10 ring-1 ring-amber-500/30 font-bold'
                : 'bg-[#111e28] text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Sun className="w-4 h-4 text-amber-500" />
            <span>{isRu ? 'Светлая тема' : 'Light Mode'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <div className={`p-2 bg-slate-800/60 rounded-xl border border-slate-700/60 flex items-center justify-between ${className}`}>
        <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          {isDark ? <Moon className="w-3.5 h-3.5 text-amber-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
          <span>{isRu ? 'Тема оформления' : 'Theme'}:</span>
        </span>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-950 text-xs font-bold text-amber-300 border border-amber-500/30 transition active:scale-95"
          title={isRu ? 'Переключить тему оформления' : 'Toggle theme'}
        >
          {isDark ? (
            <>
              <Moon className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
              <span>{isRu ? 'Тёмная' : 'Dark'}</span>
            </>
          ) : (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-500 fill-amber-500/20" />
              <span>{isRu ? 'Светлая' : 'Light'}</span>
            </>
          )}
        </button>
      </div>
    );
  }

  // Header desktop variant (Point 1)
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition shadow-sm active:scale-95 cursor-pointer ${
        isDark
          ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-slate-700 hover:border-amber-500/50'
          : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 border-amber-400/50'
      } ${className}`}
      title={isDark ? (isRu ? 'Переключить на светлую тему' : 'Switch to Light mode') : (isRu ? 'Переключить на тёмную тему' : 'Switch to Dark mode')}
    >
      {isDark ? (
        <>
          <Moon className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30" />
          <span className="hidden lg:inline">{isRu ? 'Тёмная' : 'Dark'}</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 text-amber-500 fill-amber-500/30" />
          <span className="hidden lg:inline">{isRu ? 'Светлая' : 'Light'}</span>
        </>
      )}
    </button>
  );
};
