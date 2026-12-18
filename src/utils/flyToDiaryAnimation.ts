/**
 * Utility to trigger the "Fly to Diary Tab" animation strictly when clicking "Добавить в дневник".
 * Spawns an animated flying badge at the source button position that arcs upwards
 * directly into the "Дневник" navigation tab in the top header bar.
 */

export function getDiaryTabElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  // 1. Direct ID match for Dashboard / Diary tab button (only if visible)
  const byId = document.getElementById('header-nav-dashboard-button');
  if (byId) {
    const rect = byId.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return byId;
  }

  // 1b. Desktop tabs dropdown trigger button
  const desktopTrigger = document.getElementById('header-desktop-tabs-trigger');
  if (desktopTrigger) {
    const rect = desktopTrigger.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return desktopTrigger;
  }

  // 2. Search nav tabs container for button with text "История" / "Дневник"
  const navWrapper = document.getElementById('header-nav-tabs-wrapper');
  if (navWrapper) {
    const buttons = Array.from(navWrapper.querySelectorAll('button'));
    for (const btn of buttons) {
      if (
        btn.textContent &&
        (btn.textContent.includes('История') ||
          btn.textContent.includes('History') ||
          btn.textContent.includes('Дневник') ||
          btn.textContent.includes('Dashboard'))
      ) {
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return btn;
      }
    }
  }

  // 3. Fallback to main header area
  const header = document.getElementById('main-app-header');
  if (header) {
    const buttons = Array.from(header.querySelectorAll('button'));
    for (const btn of buttons) {
      if (
        btn.textContent &&
        (btn.textContent.includes('История') ||
          btn.textContent.includes('History') ||
          btn.textContent.includes('Дневник') ||
          btn.textContent.includes('Dashboard'))
      ) {
        return btn;
      }
    }
  }

  return null;
}

export function animateFlyToDiary(sourceEl?: HTMLElement | null, labelText: string = 'Запись в Историю') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    // Locate target "Дневник" tab in Header
    const diaryTab = getDiaryTabElement();

    let endX = window.innerWidth / 2;
    let endY = 32; // Top header vertical center default

    if (diaryTab) {
      const rect = diaryTab.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        endX = rect.left + rect.width / 2;
        endY = rect.top + rect.height / 2;
      }
    }

    // Determine start position (source element or center)
    let startX = window.innerWidth / 2;
    let startY = window.innerHeight * 0.7;

    if (sourceEl) {
      const rect = sourceEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        startX = rect.left + rect.width / 2;
        startY = rect.top + rect.height / 2;
      }
    }

    // Create flying badge element
    const flyingEl = document.createElement('div');
    flyingEl.className =
      'animate-fly-to-diary flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 text-slate-950 font-black text-xs shadow-2xl border-2 border-white/90 ring-4 ring-teal-400/40 pointer-events-none select-none backdrop-blur-md z-[10000]';
    
    flyingEl.innerHTML = `
      <div className="w-5 h-5 rounded-full bg-slate-950/20 flex items-center justify-center shrink-0">
        <svg class="w-3.5 h-3.5 text-slate-950 stroke-[3]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"></path>
          <path d="M6 6h10"></path>
          <path d="M6 10h10"></path>
        </svg>
      </div>
      <span class="whitespace-nowrap tracking-tight font-black text-xs">${labelText}</span>
      <svg class="w-4 h-4 fill-amber-300 text-amber-300 animate-spin shrink-0" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/>
      </svg>
    `;

    flyingEl.style.left = '0px';
    flyingEl.style.top = '0px';
    flyingEl.style.setProperty('--start-x', `${startX - 65}px`);
    flyingEl.style.setProperty('--start-y', `${startY - 20}px`);
    flyingEl.style.setProperty('--target-x', `${endX - 45}px`);
    flyingEl.style.setProperty('--target-y', `${endY - 15}px`);

    document.body.appendChild(flyingEl);

    // Initial haptic vibrate
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(25);
      }
    } catch (e) {
      // ignore
    }

    // Trigger pulse on target "Дневник" tab when flight completes
    setTimeout(() => {
      if (diaryTab) {
        diaryTab.classList.remove('animate-diary-tab-hit');
        // Force reflow
        void diaryTab.offsetWidth;
        diaryTab.classList.add('animate-diary-tab-hit');
        setTimeout(() => {
          diaryTab.classList.remove('animate-diary-tab-hit');
        }, 750);
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([20, 35, 20]);
        }
      } catch (e) {
        // ignore
      }

      if (flyingEl && flyingEl.parentNode) {
        flyingEl.parentNode.removeChild(flyingEl);
      }
    }, 800);
  } catch (err) {
    console.warn('Fly-to-diary animation error:', err);
  }
}


