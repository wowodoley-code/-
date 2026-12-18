import React, { useState, useEffect } from 'react';
import { ShieldAlert, XCircle, ArrowRight } from 'lucide-react';
import { DemoModeService } from '../services/demoModeService';

interface DemoModeBannerProps {
  onExitDemo?: () => void;
}

export const DemoModeBanner: React.FC<DemoModeBannerProps> = ({ onExitDemo }) => {
  const [isActive, setIsActive] = useState<boolean>(DemoModeService.isDemoMode());

  useEffect(() => {
    const handleChanged = (e: any) => {
      setIsActive(Boolean(e.detail?.active));
    };
    window.addEventListener('diaba_demo_mode_changed', handleChanged);
    return () => window.removeEventListener('diaba_demo_mode_changed', handleChanged);
  }, []);

  if (!isActive) return null;

  const handleExit = () => {
    DemoModeService.disableDemoMode();
    if (onExitDemo) {
      onExitDemo();
    }
  };

  return (
    <div
      id="diaba-demo-mode-alert-banner"
      className="sticky top-0 z-50 w-full bg-amber-500/15 border-b border-amber-500/30 backdrop-blur-md px-4 py-2.5 text-amber-900 dark:text-amber-200 transition-all"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </span>
          <span>
            <strong className="font-semibold mr-1">Демонстрационный режим:</strong>
            Отображаются изолированные примеры записей. Ваши реальные данные в безопасности и не изменяются.
          </span>
        </div>
        <button
          id="btn-exit-demo-mode"
          onClick={handleExit}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium shadow-sm transition-colors whitespace-nowrap shrink-0"
        >
          <span>Выйти из демо-режима</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
