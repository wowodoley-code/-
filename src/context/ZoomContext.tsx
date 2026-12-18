import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

interface ZoomContextType {
  zoom: number; // 1.0 to 1.75
  zoomPercent: number; // 100 to 175
  setZoom: (val: number | ((prev: number) => number)) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  isZoomed: boolean;
}

const STORAGE_KEY = 'diabaai_ui_zoom_level';
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 1.75;
const STEP_ZOOM = 0.1;

const ZoomContext = createContext<ZoomContextType>({
  zoom: 1.0,
  zoomPercent: 100,
  setZoom: () => {},
  zoomIn: () => {},
  zoomOut: () => {},
  resetZoom: () => {},
  isZoomed: false,
});

export const ZoomProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [zoom, setZoomState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const val = parseFloat(saved);
        if (!isNaN(val) && val >= MIN_ZOOM && val <= MAX_ZOOM) {
          return Math.round(val * 100) / 100;
        }
      }
    } catch {
      // safe fallback
    }
    return 1.0;
  });

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const clampZoom = useCallback((val: number): number => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, val));
    return Math.round(clamped * 100) / 100;
  }, []);

  const setZoom = useCallback(
    (action: number | ((prev: number) => number)) => {
      setZoomState((prev) => {
        const next = typeof action === 'function' ? action(prev) : action;
        const clamped = clampZoom(next);
        try {
          if (clamped === 1.0) {
            localStorage.removeItem(STORAGE_KEY);
          } else {
            localStorage.setItem(STORAGE_KEY, String(clamped));
          }
        } catch {
          // safe fallback
        }
        return clamped;
      });
    },
    [clampZoom]
  );

  const zoomIn = useCallback(() => {
    setZoom((prev) => Math.min(MAX_ZOOM, prev + STEP_ZOOM));
  }, [setZoom]);

  const zoomOut = useCallback(() => {
    setZoom((prev) => Math.max(MIN_ZOOM, prev - STEP_ZOOM));
  }, [setZoom]);

  const resetZoom = useCallback(() => {
    setZoom(1.0);
  }, [setZoom]);

  // Apply CSS custom variable & class to documentElement whenever zoom changes
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-user-zoom', String(zoom));
    if (zoom > 1.0) {
      root.classList.add('app-custom-zoomed');
    } else {
      root.classList.remove('app-custom-zoomed');
    }
  }, [zoom]);

  // Track native mobile pinch-to-zoom so single-axis touch-action / overscroll-contain
  // rules never trap or freeze panning when the user zooms in to read text.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const root = document.documentElement;

    const syncPinchZoomState = () => {
      if (vv.scale > 1.03) {
        root.classList.add('native-pinch-zoomed');
      } else {
        root.classList.remove('native-pinch-zoomed');
      }
    };

    syncPinchZoomState();
    vv.addEventListener('resize', syncPinchZoomState);
    vv.addEventListener('scroll', syncPinchZoomState);
    return () => {
      vv.removeEventListener('resize', syncPinchZoomState);
      vv.removeEventListener('scroll', syncPinchZoomState);
      root.classList.remove('native-pinch-zoomed');
    };
  }, []);

  const zoomPercent = Math.round(zoom * 100);
  const isZoomed = zoom > 1.0;

  return (
    <ZoomContext.Provider
      value={{
        zoom,
        zoomPercent,
        setZoom,
        zoomIn,
        zoomOut,
        resetZoom,
        isZoomed,
      }}
    >
      {children}
    </ZoomContext.Provider>
  );
};

export const useZoom = () => useContext(ZoomContext);
