import React from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { useZoom } from '../context/ZoomContext';
import { useTranslation } from '../i18n/LanguageContext';

interface ZoomControlProps {
  variant?: 'compact' | 'drawer' | 'settings';
  className?: string;
}

export const ZoomControl: React.FC<ZoomControlProps> = ({ variant = 'compact', className = '' }) => {
  const { zoom, zoomPercent, zoomIn, zoomOut, resetZoom, isZoomed, setZoom } = useZoom();
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const presets = [1.0, 1.15, 1.3, 1.5];

  if (variant === 'settings') {
    return (
      <div className={`p-4 bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 ${className}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30">
              <ZoomIn className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>{isRu ? 'Масштаб интерфейса и читаемость' : 'UI Zoom & Readability'}</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRu
                  ? 'Стандартный браузерный зум двумя пальцами или быстрый выбор масштаба'
                  : 'Native browser two-finger zoom or quick preset controls'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-mono font-black px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
              {zoomPercent}%
            </span>
            {isZoomed && (
              <button
                type="button"
                onClick={resetZoom}
                title={isRu ? 'Сбросить к 100%' : 'Reset to 100%'}
                className="p-1 text-slate-400 hover:text-teal-500 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Preset buttons */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          {presets.map((lvl) => {
            const isSelected = Math.abs(zoom - lvl) < 0.04;
            const pct = Math.round(lvl * 100);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setZoom(lvl)}
                className={`py-2 px-1 text-center rounded-xl text-xs font-bold border transition cursor-pointer ${
                  isSelected
                    ? 'bg-teal-500 text-slate-950 border-teal-400 shadow-md font-black shadow-teal-500/20'
                    : 'bg-white dark:bg-[#111e28] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-teal-500/50'
                }`}
              >
                {pct}%
              </button>
            );
          })}
        </div>

        {/* Stepper buttons */}
        <div className="flex items-center justify-between pt-1 gap-2">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= 1.0}
            className="flex-1 py-2 px-3 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>{isRu ? 'Уменьшить' : 'Zoom Out'}</span>
          </button>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= 1.75}
            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>{isRu ? 'Увеличить' : 'Zoom In'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (variant === 'drawer') {
    return (
      <div className={`p-3 rounded-2xl border bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 space-y-2 ${className}`}>
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
            <ZoomIn className="w-3.5 h-3.5 text-teal-500" />
            <span>{isRu ? 'Масштаб экрана' : 'UI Zoom'}:</span>
          </span>
          <div className="flex items-center gap-1">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/30">
              {zoomPercent}%
            </span>
            {isZoomed && (
              <button
                type="button"
                onClick={resetZoom}
                title={isRu ? 'Сбросить масштаб (100%)' : 'Reset (100%)'}
                className="p-1 rounded-md text-slate-400 hover:text-teal-500 transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= 1.0}
            title={isRu ? 'Уменьшить шрифт и элементы' : 'Zoom out'}
            className="flex-1 py-1.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ZoomOut className="w-3 h-3" />
            <span>-10%</span>
          </button>

          <button
            type="button"
            onClick={resetZoom}
            className={`py-1.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
              !isZoomed
                ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            100%
          </button>

          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= 1.75}
            title={isRu ? 'Увеличить шрифт и элементы' : 'Zoom in'}
            className="flex-1 py-1.5 px-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 transition cursor-pointer hover:brightness-105 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs"
          >
            <ZoomIn className="w-3 h-3" />
            <span>+10%</span>
          </button>
        </div>
      </div>
    );
  }

  // Compact header button
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <button
        type="button"
        onClick={() => {
          if (zoom >= 1.5) {
            resetZoom();
          } else {
            zoomIn();
          }
        }}
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition shadow-sm active:scale-95 cursor-pointer ${
          isZoomed
            ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/50 ring-1 ring-teal-500/30'
            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
        }`}
        title={
          isRu
            ? `Масштаб: ${zoomPercent}%. Нажмите для увеличения или двумя пальцами на экране`
            : `Zoom: ${zoomPercent}%. Click to zoom in or pinch with two fingers`
        }
      >
        <ZoomIn className="w-3.5 h-3.5 text-teal-500" />
        <span className="text-[11px] font-mono font-bold">{zoomPercent}%</span>
      </button>
    </div>
  );
};
