import React, { useState, useEffect } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { getDiaryTabElement } from '../utils/flyToDiaryAnimation';

interface FlyingParticle {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  title: string;
}

export const FlyToDiaryOverlay: React.FC = () => {
  const [particles, setParticles] = useState<FlyingParticle[]>([]);

  useEffect(() => {
    const handleFlyEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{
        x?: number;
        y?: number;
        title?: string;
        element?: HTMLElement;
      }>;

      const detail = customEvent.detail || {};

      // 1. Determine Start Position
      let startX = detail.x;
      let startY = detail.y;

      if ((startX === undefined || startY === undefined) && detail.element) {
        const rect = detail.element.getBoundingClientRect();
        startX = rect.left + rect.width / 2;
        startY = rect.top + rect.height / 2;
      }

      if (startX === undefined || startY === undefined) {
        startX = window.innerWidth / 2;
        startY = window.innerHeight * 0.7;
      }

      // 2. Determine Target Position strictly targeting "Дневник" button
      let targetX = window.innerWidth / 2;
      let targetY = 32;

      const diaryTab = getDiaryTabElement();

      if (diaryTab) {
        const rect = diaryTab.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          targetX = rect.left + rect.width / 2;
          targetY = rect.top + rect.height / 2;
        }
      }

      const id = 'particle-' + Math.random().toString(36).substring(2, 9);
      const newParticle: FlyingParticle = {
        id,
        startX,
        startY,
        targetX,
        targetY,
        title: detail.title || 'Запись в Историю',
      };

      setParticles((prev) => [...prev, newParticle]);

      // Haptic feedback on launch
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(25);
        }
      } catch (err) {
        // ignore
      }

      // After 800ms animation finishes, trigger pulse impact strictly on Diary tab
      setTimeout(() => {
        if (diaryTab) {
          diaryTab.classList.remove('animate-diary-tab-hit');
          void diaryTab.offsetWidth; // Force reflow
          diaryTab.classList.add('animate-diary-tab-hit');

          setTimeout(() => {
            diaryTab.classList.remove('animate-diary-tab-hit');
          }, 750);
        }

        try {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate([20, 35, 20]);
          }
        } catch (err) {
          // ignore
        }

        setParticles((prev) => prev.filter((p) => p.id !== id));
      }, 800);
    };

    window.addEventListener('diaba_fly_to_diary', handleFlyEvent);

    // Global click listener strictly for buttons with "добавить в дневник", "сохранить в дневник", "в дневник"
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const btn = target.closest('button') || target.closest('[role="button"]');
      if (!btn) return;

      const text = (btn.textContent || '').toLowerCase().trim();
      
      // Trigger on buttons that save/add entries into History / Diary
      const isDiaryAddButton =
        text.includes('добавить в историю') ||
        text.includes('сохранить в историю') ||
        text.includes('записать в историю') ||
        text.includes('в историю') ||
        text.includes('добавить в дневник') ||
        text.includes('сохранить в дневник') ||
        text.includes('в дневник') ||
        text.includes('добавить запись') ||
        text.includes('сохранить запись');

      if (isDiaryAddButton) {
        const rect = btn.getBoundingClientRect();
        window.dispatchEvent(
          new CustomEvent('diaba_fly_to_diary', {
            detail: {
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
              title: text.includes('хе') || text.includes('еды') ? 'Еда в Историю' : 'Запись в Историю',
            },
          })
        );
      }
    };

    window.addEventListener('click', handleGlobalClick, { capture: true });

    return () => {
      window.removeEventListener('diaba_fly_to_diary', handleFlyEvent);
      window.removeEventListener('click', handleGlobalClick, { capture: true });
    };
  }, []);

  if (particles.length === 0) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-[10050] overflow-hidden">
      {particles.map((p) => {
        return (
          <div
            key={p.id}
            className="animate-fly-to-diary flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 text-slate-950 font-black text-xs shadow-2xl border-2 border-white/90 ring-4 ring-teal-400/30 backdrop-blur-md select-none"
            style={
              {
                '--start-x': `${p.startX - 65}px`,
                '--start-y': `${p.startY - 20}px`,
                '--target-x': `${p.targetX - 45}px`,
                '--target-y': `${p.targetY - 15}px`,
              } as React.CSSProperties
            }
          >
            <div className="w-5 h-5 rounded-full bg-slate-950/20 flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5 stroke-[3] text-slate-950" />
            </div>
            <span className="whitespace-nowrap tracking-tight font-black text-xs">{p.title}</span>
            <Sparkles className="w-4 h-4 fill-amber-300 text-amber-300 animate-spin" />
          </div>
        );
      })}
    </div>
  );
};

