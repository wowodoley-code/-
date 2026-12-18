import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Move,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

interface ZoomableImageViewerModalProps {
  isOpen: boolean;
  imageUrl: string | null;
  title?: string;
  onClose: () => void;
}

interface Point {
  x: number;
  y: number;
}

const MIN_SCALE = 1.0;
const MAX_SCALE = 5.0;

export const ZoomableImageViewerModal: React.FC<ZoomableImageViewerModalProps> = ({
  isOpen,
  imageUrl,
  title,
  onClose,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [scale, setScale] = useState<number>(1);
  const [position, setPosition] = useState<Point>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Refs for synchronous, zero-lag multi-pointer gesture math (no stale closures)
  const scaleRef = useRef<number>(1);
  const positionRef = useRef<Point>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Unified multi-pointer tracker: works identically for 1-finger pan, 2-finger pinch+pan, stylus, and mouse
  const activePointersRef = useRef<Map<number, Point>>(new Map());
  const lastSinglePointRef = useRef<Point | null>(null);
  const lastPinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const pointerMovedDistRef = useRef<number>(0);

  // Clamp pan offset so every corner of zoomed text can be centered comfortably,
  // while never losing the image completely off-screen.
  const clampPosition = useCallback((x: number, y: number, targetScale: number): Point => {
    if (targetScale <= 1.01) {
      return { x: 0, y: 0 };
    }

    const container = containerRef.current;
    const img = imgRef.current;

    if (!container || !img || img.offsetWidth === 0 || img.offsetHeight === 0) {
      const fallbackLimit = 900 * targetScale;
      return {
        x: Math.max(-fallbackLimit, Math.min(fallbackLimit, x)),
        y: Math.max(-fallbackLimit, Math.min(fallbackLimit, y)),
      };
    }

    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const scaledW = img.offsetWidth * targetScale;
    const scaledH = img.offsetHeight * targetScale;

    // Allow panning past exact image edges by 30% of viewport so corner text is effortless to read
    const maxX = Math.max(0, (scaledW - cw) / 2) + cw * 0.3;
    const maxY = Math.max(0, (scaledH - ch) / 2) + ch * 0.3;

    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }, []);

  const commitTransform = useCallback(
    (nextScale: number, nextPos: Point) => {
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(nextScale * 1000) / 1000));
      const clampedPos = clampPosition(nextPos.x, nextPos.y, clampedScale);
      scaleRef.current = clampedScale;
      positionRef.current = clampedPos;
      setScale(clampedScale);
      setPosition(clampedPos);
    },
    [clampPosition]
  );

  // Zoom around a specific client coordinate (keeps the text under fingers/cursor pinned in place)
  const zoomAtClientPoint = useCallback(
    (targetScale: number, clientX: number, clientY: number) => {
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(targetScale * 1000) / 1000));
      const prevScale = scaleRef.current;
      const prevPos = positionRef.current;

      if (clampedScale <= 1.01) {
        commitTransform(1, { x: 0, y: 0 });
        return;
      }

      const container = containerRef.current;
      if (!container) {
        commitTransform(clampedScale, prevPos);
        return;
      }

      const rect = container.getBoundingClientRect();
      const relX = clientX - (rect.left + rect.width / 2);
      const relY = clientY - (rect.top + rect.height / 2);
      const ratio = clampedScale / prevScale;

      const nextX = (prevPos.x - relX) * ratio + relX;
      const nextY = (prevPos.y - relY) * ratio + relY;

      commitTransform(clampedScale, { x: nextX, y: nextY });
    },
    [commitTransform]
  );

  // Reset scale and position whenever modal opens with a new image
  useEffect(() => {
    if (isOpen) {
      activePointersRef.current.clear();
      lastSinglePointRef.current = null;
      lastPinchRef.current = null;
      lastTapRef.current = null;
      scaleRef.current = 1;
      positionRef.current = { x: 0, y: 0 };
      setScale(1);
      setPosition({ x: 0, y: 0 });
      setIsDragging(false);
      setIsFullscreen(false);
    }
  }, [isOpen, imageUrl]);

  // Prevent browser native scroll/pinch/pull-to-refresh inside the stage using non-passive listeners
  useEffect(() => {
    if (!isOpen) return;
    const el = containerRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.2 : 0.84;
      const nextScale = scaleRef.current * factor;
      zoomAtClientPoint(nextScale, e.clientX, e.clientY);
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      // Allow tapping toolbar buttons, block browser hijack on the canvas itself
      if ((e.target as HTMLElement | null)?.closest('button, input, a, select')) return;
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    el.addEventListener('touchmove', handleNativeTouchMove, { passive: false });

    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
      el.removeEventListener('touchmove', handleNativeTouchMove);
    };
  }, [isOpen, zoomAtClientPoint]);

  // Handle zoom in/out with clamped bounds (1x to 5x)
  const handleZoomIn = useCallback(() => {
    const nextScale = Math.min(MAX_SCALE, Math.round((scaleRef.current + 0.4) * 100) / 100);
    commitTransform(nextScale, positionRef.current);
  }, [commitTransform]);

  const handleZoomOut = useCallback(() => {
    const nextScale = Math.max(MIN_SCALE, Math.round((scaleRef.current - 0.4) * 100) / 100);
    if (nextScale <= 1.01) {
      commitTransform(1, { x: 0, y: 0 });
    } else {
      const ratio = nextScale / scaleRef.current;
      commitTransform(nextScale, {
        x: positionRef.current.x * ratio,
        y: positionRef.current.y * ratio,
      });
    }
  }, [commitTransform]);

  const handleReset = useCallback(() => {
    commitTransform(1, { x: 0, y: 0 });
  }, [commitTransform]);

  // Pan by offset (used by keyboard arrow keys or on-screen compass buttons)
  const panBy = useCallback(
    (dx: number, dy: number) => {
      commitTransform(scaleRef.current, {
        x: positionRef.current.x + dx,
        y: positionRef.current.y + dy,
      });
    },
    [commitTransform]
  );

  // Double-click (mouse) to toggle zoom centered on clicked point
  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, a, select')) return;
    e.preventDefault();
    e.stopPropagation();
    if (scaleRef.current > 1.2) {
      handleReset();
    } else {
      zoomAtClientPoint(2.5, e.clientX, e.clientY);
    }
  };

  // Unified Pointer Events: handles 1-finger pan, 2-finger pinch + simultaneous pan, and smooth 2→1 finger transitions
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, a, select')) return;

    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    const pt: Point = { x: e.clientX, y: e.clientY };
    activePointersRef.current.set(e.pointerId, pt);
    pointerMovedDistRef.current = 0;
    setIsDragging(true);

    if (activePointersRef.current.size === 1) {
      lastSinglePointRef.current = pt;
      lastPinchRef.current = null;
    } else if (activePointersRef.current.size >= 2) {
      const pts = Array.from<Point>(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      lastPinchRef.current = {
        dist: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
      };
      lastSinglePointRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();

    const prevPt = activePointersRef.current.get(e.pointerId)!;
    const nextPt: Point = { x: e.clientX, y: e.clientY };
    pointerMovedDistRef.current += Math.hypot(nextPt.x - prevPt.x, nextPt.y - prevPt.y);
    activePointersRef.current.set(e.pointerId, nextPt);

    if (activePointersRef.current.size === 1) {
      const last = lastSinglePointRef.current ?? prevPt;
      const dx = nextPt.x - last.x;
      const dy = nextPt.y - last.y;
      lastSinglePointRef.current = nextPt;

      if (dx !== 0 || dy !== 0) {
        // Allow free movement in all directions when zoomed (and subtle drag responsiveness even near 1x)
        const targetScale = scaleRef.current;
        if (targetScale > 1.01) {
          commitTransform(targetScale, {
            x: positionRef.current.x + dx,
            y: positionRef.current.y + dy,
          });
        }
      }
    } else if (activePointersRef.current.size >= 2) {
      const pts = Array.from<Point>(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const newDist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const newMidX = (p1.x + p2.x) / 2;
      const newMidY = (p1.y + p2.y) / 2;

      const prevPinch = lastPinchRef.current;
      if (prevPinch && prevPinch.dist > 0) {
        const distRatio = newDist / prevPinch.dist;
        const prevScale = scaleRef.current;
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prevScale * distRatio));
        const actualScaleRatio = nextScale / prevScale;

        const container = containerRef.current;
        const rect = container?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
        const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

        const relX = prevPinch.midX - cx;
        const relY = prevPinch.midY - cy;
        const panDx = newMidX - prevPinch.midX;
        const panDy = newMidY - prevPinch.midY;

        const nextX = (positionRef.current.x - relX) * actualScaleRatio + relX + panDx;
        const nextY = (positionRef.current.y - relY) * actualScaleRatio + relY + panDy;

        commitTransform(nextScale, { x: nextX, y: nextY });
      }

      lastPinchRef.current = { dist: newDist, midX: newMidX, midY: newMidY };
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, isCancel: boolean) => {
    const hadPointer = activePointersRef.current.has(e.pointerId);
    if (!hadPointer) return;

    const endedPoint = activePointersRef.current.get(e.pointerId)!;
    activePointersRef.current.delete(e.pointerId);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (activePointersRef.current.size === 1) {
      // Seamless transition from 2-finger pinch to 1-finger pan without lifting!
      const remaining = Array.from<Point>(activePointersRef.current.values())[0];
      lastSinglePointRef.current = { x: remaining.x, y: remaining.y };
      lastPinchRef.current = null;
      return;
    }

    if (activePointersRef.current.size >= 2) {
      const pts = Array.from<Point>(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      lastPinchRef.current = {
        dist: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
      };
      return;
    }

    // All pointers released
    lastSinglePointRef.current = null;
    lastPinchRef.current = null;
    setIsDragging(false);

    // Touch double-tap detection (zooms straight to tapped spot or resets to 100%)
    if (!isCancel && e.pointerType === 'touch' && pointerMovedDistRef.current < 14) {
      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (prevTap && now - prevTap.time < 320 && Math.hypot(endedPoint.x - prevTap.x, endedPoint.y - prevTap.y) < 36) {
        lastTapRef.current = null;
        if (scaleRef.current > 1.2) {
          handleReset();
        } else {
          zoomAtClientPoint(2.5, endedPoint.x, endedPoint.y);
        }
      } else {
        lastTapRef.current = { time: now, x: endedPoint.x, y: endedPoint.y };
      }
    }

    if (scaleRef.current <= 1.02) {
      commitTransform(1, { x: 0, y: 0 });
    }
  };

  // Keyboard accessibility (Esc to close, + / - to zoom, 0 to reset, arrows to pan)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        handleZoomOut();
      } else if (e.key === '0') {
        handleReset();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        panBy(60, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        panBy(-60, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        panBy(0, 60);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        panBy(0, -60);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handleZoomIn, handleZoomOut, handleReset, panBy]);

  if (!isOpen || !imageUrl) return null;

  const isZoomed = scale > 1.05;
  const isPanned = Math.abs(position.x) > 1 || Math.abs(position.y) > 1;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col bg-slate-950/95 backdrop-blur-lg select-none touch-none animate-in fade-in duration-150 ${
        isFullscreen ? 'p-0' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title || (isRu ? 'Просмотр изображения' : 'Image viewer')}
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 bg-slate-900/95 border-b border-slate-800/90 z-20 shrink-0 shadow-lg">
        <div className="flex items-center gap-2 text-slate-200 min-w-0">
          <div className="p-1.5 rounded-lg bg-teal-500/20 text-teal-400 shrink-0">
            <Move className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs sm:text-sm font-bold truncate max-w-[140px] sm:max-w-md">
              {title || (isRu ? 'Увеличенное изображение' : 'Zoomed Image')}
            </span>
            <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30 shrink-0">
              {Math.round(scale * 100)}%
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Zoom Out */}
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-xs active:scale-95"
            title={isRu ? 'Уменьшить (-)' : 'Zoom out (-)'}
            aria-label={isRu ? 'Уменьшить' : 'Zoom out'}
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          {/* Reset Zoom & Position */}
          <button
            type="button"
            onClick={handleReset}
            disabled={!isZoomed && !isPanned}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
            title={isRu ? 'Сбросить масштаб и положение (100%)' : 'Reset zoom and position (100%)'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">100%</span>
          </button>

          {/* Zoom In */}
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            className="p-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-black hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-sm active:scale-95"
            title={isRu ? 'Увеличить (+)' : 'Zoom in (+)'}
            aria-label={isRu ? 'Увеличить' : 'Zoom in'}
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer shadow-xs active:scale-95 hidden sm:flex items-center justify-center"
            title={isFullscreen ? (isRu ? 'Обычный вид' : 'Normal view') : (isRu ? 'На весь экран' : 'Fullscreen')}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <div className="w-px h-5 bg-slate-700/80 mx-1" />

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 transition cursor-pointer active:scale-95"
            title={isRu ? 'Закрыть (Esc)' : 'Close (Esc)'}
            aria-label={isRu ? 'Закрыть' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Interactive Stage with Unified Multi-Pointer Zoom & Free Pan */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        onDoubleClick={handleDoubleClick}
        style={{ touchAction: 'none' }}
        className={`relative flex-1 overflow-hidden flex items-center justify-center p-2 sm:p-4 select-none ${
          isDragging ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : 'cursor-zoom-in'
        }`}
      >
        {/* Animated & Pannable Image Canvas */}
        <div
          style={{
            transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${scale})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 0.12s cubic-bezier(0.2, 0, 0, 1)',
            willChange: 'transform',
          }}
          className="max-w-full max-h-full flex items-center justify-center pointer-events-none"
        >
          <img
            ref={imgRef}
            src={imageUrl}
            alt={title || (isRu ? 'Увеличенное изображение' : 'Zoomed view')}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className="max-w-[92vw] max-h-[82vh] sm:max-w-[88vw] sm:max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-slate-700/70 select-none bg-black/40"
          />
        </div>

        {/* Floating Pan Navigation Compass for Quick Precision Adjustment */}
        {isZoomed && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-4 right-4 z-20 flex flex-col items-center gap-1 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-2xl border border-slate-700/70 shadow-xl opacity-90 hover:opacity-100 transition"
          >
            <button
              type="button"
              onClick={() => panBy(0, 80)}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
              title={isRu ? 'Сдвинуть вверх (показать верх)' : 'Pan up'}
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => panBy(80, 0)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
                title={isRu ? 'Сдвинуть влево (показать левую часть)' : 'Pan left'}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-1.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 transition text-[9px] font-bold cursor-pointer"
                title={isRu ? 'Центрировать' : 'Center'}
              >
                100%
              </button>
              <button
                type="button"
                onClick={() => panBy(-80, 0)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
                title={isRu ? 'Сдвинуть вправо (показать правую часть)' : 'Pan right'}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => panBy(0, -80)}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
              title={isRu ? 'Сдвинуть вниз (показать низ)' : 'Pan down'}
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Floating Helper Tip */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none z-10 px-4 py-1.5 rounded-full bg-slate-900/90 backdrop-blur-md border border-slate-700/80 text-[11px] font-medium text-slate-300 shadow-2xl flex items-center gap-2 max-w-[92vw]">
          <Move className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="truncate">
            {isRu
              ? 'Водите пальцем/мышью для перемещения • Два пальца или колесо для зума • Двойное нажатие — зум'
              : 'Drag to pan freely • Pinch or wheel to zoom • Double tap/click to zoom'}
          </span>
        </div>
      </div>
    </div>
  );
};
