import React, { useState, useRef, useEffect } from 'react';
import { GlucoseReading, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar,
  ReferenceLine,
  LabelList,
} from 'recharts';
import { BarChart3, Move } from 'lucide-react';
import {
  HypoTrendAlertSettings,
  loadHypoTrendSettings,
} from '../utils/hypoTrendAlert';

interface InteractiveChartsProps {
  readings: GlucoseReading[];
  profile: UserProfile;
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export const InteractiveCharts: React.FC<InteractiveChartsProps> = ({ readings, profile }) => {
  const { t, language, formatTime } = useTranslation();
  const [chartType, setChartType] = useState<'timeline' | 'distribution' | 'meal_comparison'>('timeline');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(0);
  const hasInitialRightScrollRef = useRef<boolean>(false);

  // Measure visible chart viewport width so 1 screen width strictly represents 3 days
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const innerWidth = Math.max(260, el.clientWidth - 32);
      setViewportWidth(innerWidth);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        updateWidth();
      });
      observer.observe(el);
      return () => observer.disconnect();
    } else {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
  }, []);

  // User-consented hypo threshold setting
  const [hypoSettings, setHypoSettings] = useState<HypoTrendAlertSettings>(() =>
    loadHypoTrendSettings(profile.hypoThreshold)
  );

  useEffect(() => {
    const onSettingsSync = (e: Event) => {
      const custom = e as CustomEvent<HypoTrendAlertSettings>;
      if (custom.detail) {
        setHypoSettings(custom.detail);
      } else {
        setHypoSettings(loadHypoTrendSettings(profile.hypoThreshold));
      }
    };
    window.addEventListener('diaba_hypo_trend_settings_updated', onSettingsSync);
    return () => {
      window.removeEventListener('diaba_hypo_trend_settings_updated', onSettingsSync);
    };
  }, [profile.hypoThreshold]);

  // Zoom & Pan state for interactive chart scaling
  const [zoom, setZoom] = useState<number>(1.0); // 1.0 (100%) to 3.0 (300%)
  const zoomRef = useRef<number>(1.0);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Mouse drag-to-scroll state for desktop/touchpad
  const isMouseDraggingRef = useRef<boolean>(false);
  const mouseDragStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number }>({
    x: 0,
    y: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  // Dynamic font scale calculations to ensure crisp, legible vector typography at all zoom levels
  const baseAxisFontSize = 13;
  const baseValueFontSize = 12;
  const baseRefFontSize = 12;

  const dynamicAxisFontSize = Math.round(baseAxisFontSize * (1 + (zoom - 1) * 0.35));
  const dynamicValueFontSize = Math.round(baseValueFontSize * (1 + (zoom - 1) * 0.4));
  const dynamicRefFontSize = Math.round(baseRefFontSize * (1 + (zoom - 1) * 0.35));
  const dynamicDotRadius = Math.round(4.5 * (1 + (zoom - 1) * 0.3));

  const handleResetZoom = () => {
    setZoom(1.0);
    zoomRef.current = 1.0;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  // Pinch-to-zoom multi-touch tracking refs
  const initialPinchDistRef = useRef<number>(0);
  const initialPinchZoomRef = useRef<number>(1.0);
  const touchStartPosRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number }>({
    x: 0,
    y: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const lastTapTimeRef = useRef<number>(0);
  const hasMovedRef = useRef<boolean>(false);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, select')) return;

      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        initialPinchDistRef.current = dist;
        initialPinchZoomRef.current = zoomRef.current;
        hasMovedRef.current = true;
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        touchStartPosRef.current = {
          x: t.clientX,
          y: t.clientY,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
        };
        hasMovedRef.current = false;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        if (initialPinchDistRef.current > 0) {
          const scale = dist / initialPinchDistRef.current;
          const targetZoom = Math.min(3.0, Math.max(1.0, parseFloat((initialPinchZoomRef.current * scale).toFixed(2))));
          setZoom(targetZoom);
          zoomRef.current = targetZoom;
        }
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        const dx = t.clientX - touchStartPosRef.current.x;
        const dy = t.clientY - touchStartPosRef.current.y;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          hasMovedRef.current = true;
          if (zoomRef.current > 1.05) {
            e.preventDefault();
            el.scrollLeft = touchStartPosRef.current.scrollLeft - dx;
            el.scrollTop = touchStartPosRef.current.scrollTop - dy;
          }
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        initialPinchDistRef.current = 0;
        const now = Date.now();
        if (!hasMovedRef.current && now - lastTapTimeRef.current < 320) {
          if (zoomRef.current > 1.2) {
            setZoom(1.0);
            zoomRef.current = 1.0;
          } else {
            setZoom(1.8);
            zoomRef.current = 1.8;
          }
          lastTapTimeRef.current = 0;
        } else {
          lastTapTimeRef.current = now;
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        const delta = -e.deltaY;
        const factor = delta > 0 ? 1.15 : 0.85;
        setZoom((prev) => {
          const next = Math.min(3.0, Math.max(1.0, parseFloat((prev * factor).toFixed(2))));
          zoomRef.current = next;
          return next;
        });
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Sort all readings chronologically across the entire period (no period filter toggles)
  const sortedReadings = React.useMemo(() => {
    return [...readings].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }, [readings]);

  // Calculate the full time window (always at least 3 days on screen, extending across the entire period)
  const timelineRange = React.useMemo(() => {
    const nowMs = Date.now();
    if (sortedReadings.length === 0) {
      return {
        minTs: nowMs - THREE_DAYS_MS,
        maxTs: nowMs,
        spanMs: THREE_DAYS_MS,
        threeDayWindowsCount: 1,
      };
    }
    const firstReadingTs = new Date(sortedReadings[0].timestamp).getTime();
    const lastReadingTs = new Date(sortedReadings[sortedReadings.length - 1].timestamp).getTime();
    const maxTs = Math.max(lastReadingTs, firstReadingTs + 60 * 1000);
    // Guarantee at least a full 3-day (72h) window on screen
    const minTs = Math.min(firstReadingTs, maxTs - THREE_DAYS_MS);
    const spanMs = Math.max(THREE_DAYS_MS, maxTs - minTs);
    const threeDayWindowsCount = Math.max(1, spanMs / THREE_DAYS_MS);

    return {
      minTs,
      maxTs,
      spanMs,
      threeDayWindowsCount,
    };
  }, [sortedReadings]);

  // Scale canvas width so 1 visible viewport = 3 days, and the user can smoothly pan across the entire history
  const chartWidthStyle = React.useMemo(() => {
    const effectiveViewportPx = viewportWidth > 0 ? viewportWidth : 680;
    const widthByThreeDayWindows = effectiveViewportPx * timelineRange.threeDayWindowsCount;
    const baseWidthPx = Math.max(effectiveViewportPx, widthByThreeDayWindows);
    const scaledWidthPx = Math.round(baseWidthPx * zoom);

    return {
      width: `${scaledWidthPx}px`,
      minWidth: '100%',
      height: zoom > 1.05 ? `${Math.round(320 * (1 + (zoom - 1) * 0.45))}px` : '100%',
    };
  }, [viewportWidth, timelineRange.threeDayWindowsCount, zoom]);

  // Generate daily ticks across [minTs, maxTs] so each visible 3-day viewport shows 3 days clearly
  const timelineTicks = React.useMemo(() => {
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const ticks: number[] = [];
    const { minTs, maxTs } = timelineRange;
    for (let t = minTs; t <= maxTs; t += ONE_DAY_MS) {
      ticks.push(t);
    }
    if (ticks.length === 0 || maxTs - ticks[ticks.length - 1] > ONE_DAY_MS * 0.25) {
      ticks.push(maxTs);
    }
    return ticks;
  }, [timelineRange]);

  const formatTimelineTick = React.useCallback(
    (ts: number) => {
      if (!Number.isFinite(ts)) return '';
      const d = new Date(ts);
      const dayMonth = d.toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
        day: 'numeric',
        month: 'short',
      });
      const timeStr = formatTime(d.toISOString());
      return `${dayMonth} ${timeStr}`;
    },
    [language, formatTime]
  );

  // Position scroll on the latest 3-day window once when opening the timeline so the user sees the recent 3 days and can pan across all history
  useEffect(() => {
    if (chartType !== 'timeline') {
      hasInitialRightScrollRef.current = false;
      return;
    }
    const el = scrollContainerRef.current;
    if (!el || viewportWidth <= 0 || sortedReadings.length === 0) return;

    if (!hasInitialRightScrollRef.current) {
      hasInitialRightScrollRef.current = true;
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollLeft = Math.max(
            0,
            scrollContainerRef.current.scrollWidth - scrollContainerRef.current.clientWidth
          );
        }
      });
    }
  }, [chartType, viewportWidth, sortedReadings.length]);

  // Dynamic Y-axis domain (purely based on actual readings)
  const yDomain = React.useMemo(() => {
    if (sortedReadings.length === 0) return [2, 18];
    const vals = sortedReadings.map((r) => r.value);
    const minVal = Math.max(1.5, Math.min(3.0, Math.min(...vals) - 1.0));
    const maxVal = Math.max(16.0, Math.max(...vals) + 1.5, profile.targetRange.max + 1.0);
    return [Math.floor(minVal), Math.ceil(maxVal)];
  }, [sortedReadings, profile.targetRange.max]);

  // Custom vector dot with crisply rendered data value label
  const renderCustomDot = (props: any) => {
    const { cx, cy, payload, value, index } = props;
    if (typeof cx !== 'number' || typeof cy !== 'number' || typeof value !== 'number') return null;

    const isHypo = value < (hypoSettings.hypoThresholdMmol || profile.hypoThreshold);
    const isHyper = value > profile.hyperThreshold;
    const dotFill = isHypo ? '#f43f5e' : isHyper ? '#f59e0b' : '#14b8a6';
    const textFill = isHypo ? '#fb7185' : isHyper ? '#fcd34d' : '#38bdf8';

    return (
      <g key={`custom-dot-${index}-${payload?.ts || payload?.dateStr}`}>
        <circle
          cx={cx}
          cy={cy}
          r={dynamicDotRadius}
          fill={dotFill}
          stroke="#091117"
          strokeWidth={2}
          shapeRendering="geometricPrecision"
        />
        <text
          x={cx}
          y={cy - dynamicDotRadius - 5}
          textAnchor="middle"
          fill={textFill}
          fontSize={dynamicValueFontSize}
          fontWeight="bold"
          fontFamily="monospace"
          textRendering="geometricPrecision"
          filter="drop-shadow(0px 1px 3px rgba(0, 0, 0, 0.95))"
        >
          {value.toFixed(1)}
        </text>
      </g>
    );
  };

  // Prepare chronological area chart data across the entire period
  const chartData = React.useMemo(() => {
    return sortedReadings.map((r) => {
      const d = new Date(r.timestamp);
      const ts = d.getTime();
      const dateFormatted = d.toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
        day: 'numeric',
        month: 'short',
      });
      const timeFormatted = formatTime(r.timestamp);
      return {
        ts,
        dateStr: `${dateFormatted} ${timeFormatted}`,
        timeOnly: timeFormatted,
        value: r.value as number | null,
        targetMin: profile.targetRange.min,
        targetMax: profile.targetRange.max,
        context: r.mealContext || 'measurement',
      };
    });
  }, [sortedReadings, language, formatTime, profile.targetRange.min, profile.targetRange.max]);

  // Calculate Distribution Pie Data
  const lowCount = readings.filter((r) => r.value < profile.hypoThreshold).length;
  const highCount = readings.filter((r) => r.value > profile.hyperThreshold).length;
  const targetCount = readings.filter(
    (r) => r.value >= profile.hypoThreshold && r.value <= profile.hyperThreshold
  ).length;

  const pieData = [
    { name: t('status_target'), value: targetCount, color: '#10b981' },
    { name: t('status_hypo'), value: lowCount, color: '#f43f5e' },
    { name: t('status_hyper'), value: highCount, color: '#f59e0b' },
  ];

  // Calculate meal context average glucose
  const contextGroups: Record<string, number[]> = {};
  readings.forEach((r) => {
    const ctx = r.mealContext || 'random';
    if (!contextGroups[ctx]) contextGroups[ctx] = [];
    contextGroups[ctx].push(r.value);
  });

  const mealBarData = Object.keys(contextGroups).map((key) => {
    const vals = contextGroups[key];
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const labels: Record<string, string> = {
      fasting: t('context_fasting'),
      before_meal: t('context_before_meal'),
      after_meal: t('context_after_meal'),
      after_1h: t('context_after_1h'),
      after_2h: t('context_after_2h'),
      bedtime: t('context_bedtime'),
      night: t('context_night'),
      random: t('context_random'),
    };
    return {
      name: labels[key] || key,
      average: parseFloat(avg.toFixed(1)),
    };
  });

  return (
    <div className="bg-[#111e28] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-5">
      {/* Header & View Switcher (No period buttons — 3 days on screen, smooth pan across entire history) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-400" />
            <span>{t('charts_title')}</span>
          </h3>
          <p className="text-xs text-slate-400">
            {language === 'ru'
              ? 'На экране отображаются 3 дня — протягивайте график пальцем или мышью на весь период'
              : 'Displays 3 days on screen — drag with finger or mouse across the entire history'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chart View Mode Tabs */}
          <div className="flex items-center gap-1 bg-[#091117] p-1 rounded-full border border-slate-800">
            <button
              onClick={() => setChartType('timeline')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                chartType === 'timeline'
                  ? 'bg-teal-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('charts_timeline')}
            </button>
            <button
              onClick={() => setChartType('distribution')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                chartType === 'distribution'
                  ? 'bg-teal-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('charts_distribution')}
            </button>
            <button
              onClick={() => setChartType('meal_comparison')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                chartType === 'meal_comparison'
                  ? 'bg-teal-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('charts_meals')}
            </button>
          </div>
        </div>
      </div>

      {/* Chart Canvas Area with Dynamic Typography and Full-Length Horizontal Scroll */}
      <div
        ref={scrollContainerRef}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement)?.closest('button, a, input, select')) return;
          if (!scrollContainerRef.current) return;
          isMouseDraggingRef.current = true;
          mouseDragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            scrollLeft: scrollContainerRef.current.scrollLeft,
            scrollTop: scrollContainerRef.current.scrollTop,
          };
        }}
        onMouseMove={(e) => {
          if (!isMouseDraggingRef.current || !scrollContainerRef.current) return;
          const dx = e.clientX - mouseDragStartRef.current.x;
          const dy = e.clientY - mouseDragStartRef.current.y;
          scrollContainerRef.current.scrollLeft = mouseDragStartRef.current.scrollLeft - dx;
          if (zoom > 1.05) {
            scrollContainerRef.current.scrollTop = mouseDragStartRef.current.scrollTop - dy;
          }
        }}
        onMouseUp={() => {
          isMouseDraggingRef.current = false;
        }}
        onMouseLeave={() => {
          isMouseDraggingRef.current = false;
        }}
        className={`bg-[#091117] border border-slate-800/80 rounded-2xl p-4 overflow-x-auto select-none scrollbar-thin scrollbar-thumb-teal-500/40 scrollbar-track-slate-800 relative transition-all cursor-grab active:cursor-grabbing ${
          zoom > 1.05
            ? 'overflow-y-auto max-h-[75vh] sm:max-h-[520px] shadow-2xl ring-1 ring-teal-500/40'
            : 'overflow-y-hidden h-80'
        }`}
        style={{
          touchAction: zoom > 1.05 ? 'none' : 'pan-x pan-y',
          overscrollBehavior: 'contain',
        }}
      >
        {/* Floating Reset Badge in Zoomed State */}
        {zoom > 1 && (
          <div className="sticky top-2 right-2 float-right z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/85 backdrop-blur-md border border-teal-500/50 text-[11px] text-teal-300 font-mono shadow-xl">
            <Move className="w-3.5 h-3.5 text-teal-400 shrink-0 animate-pulse" />
            <span className="font-bold">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={handleResetZoom}
              className="ml-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer transition active:scale-95"
            >
              {language === 'ru' ? 'Сброс' : 'Reset'}
            </button>
          </div>
        )}

        {chartType === 'timeline' && (
          <div className="h-full" style={chartWidthStyle}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{
                  top: Math.round(22 * (1 + (zoom - 1) * 0.3)),
                  right: Math.round(25 * (1 + (zoom - 1) * 0.2)),
                  left: -10,
                  bottom: Math.round(10 * (1 + (zoom - 1) * 0.2)),
                }}
              >
                <defs>
                  <linearGradient id="glucoseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="ts"
                  type="number"
                  scale="time"
                  domain={[timelineRange.minTs, timelineRange.maxTs]}
                  ticks={timelineTicks}
                  tickFormatter={formatTimelineTick}
                  stroke="#94a3b8"
                  tickLine={{ stroke: '#475569' }}
                  tick={{
                    fill: '#cbd5e1',
                    fontSize: dynamicAxisFontSize,
                    fontWeight: 600,
                  }}
                  height={Math.round(28 * (1 + (zoom - 1) * 0.25))}
                />
                <YAxis
                  domain={yDomain}
                  stroke="#94a3b8"
                  tickLine={{ stroke: '#475569' }}
                  tick={{
                    fill: '#cbd5e1',
                    fontSize: dynamicAxisFontSize,
                    fontWeight: 600,
                  }}
                  width={Math.round(36 * (1 + (zoom - 1) * 0.2))}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: `${Math.round(12 * (1 + (zoom - 1) * 0.25))}px`,
                    fontWeight: 'bold',
                  }}
                  labelFormatter={(label: any, payload: any) => {
                    if (payload && payload.length > 0 && payload[0]?.payload?.dateStr) {
                      return payload[0].payload.dateStr;
                    }
                    return typeof label === 'number' ? formatTimelineTick(label) : String(label);
                  }}
                  formatter={(val: any) => [`${val} ${t('mmol_l')}`, t('nav_glucose')]}
                />

                {/* Target Range Reference Lines with Enlarged Vector Labels */}
                <ReferenceLine
                  y={profile.targetRange.max}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: `${language === 'ru' ? 'Макс' : 'Max'}: ${profile.targetRange.max}`,
                    fill: '#fcd34d',
                    fontSize: dynamicRefFontSize,
                    fontWeight: 'bold',
                    position: 'insideTopRight',
                  }}
                />
                <ReferenceLine
                  y={profile.targetRange.min}
                  stroke="#10b981"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: `${language === 'ru' ? 'Мин' : 'Min'}: ${profile.targetRange.min}`,
                    fill: '#6ee7b7',
                    fontSize: dynamicRefFontSize,
                    fontWeight: 'bold',
                    position: 'insideBottomRight',
                  }}
                />
                <ReferenceLine
                  y={hypoSettings.hypoThresholdMmol || profile.hypoThreshold}
                  stroke="#f43f5e"
                  strokeDasharray="3 3"
                  strokeWidth={1.75}
                  label={{
                    value: `${language === 'ru' ? 'Гипо' : 'Hypo'}: ${(hypoSettings.hypoThresholdMmol || profile.hypoThreshold).toFixed(1)}`,
                    fill: '#fda4af',
                    fontSize: dynamicRefFontSize,
                    fontWeight: 'bold',
                    position: 'insideBottomLeft',
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#14b8a6"
                  strokeWidth={Math.max(3, Math.round(3 * (1 + (zoom - 1) * 0.3)))}
                  fillOpacity={1}
                  fill="url(#glucoseGrad)"
                  dot={renderCustomDot}
                  activeDot={{
                    r: Math.round(7 * (1 + (zoom - 1) * 0.3)),
                    fill: '#38bdf8',
                    stroke: '#0f172a',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartType === 'distribution' && (
          <div className="h-full w-full min-w-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={95}
                  paddingAngle={4}
                  dataKey="value"
                  label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}
                  labelLine={{ stroke: '#64748b', strokeWidth: 1.5 }}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: `${dynamicAxisFontSize}px`,
                    fontWeight: 'bold',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartType === 'meal_comparison' && (
          <div className="h-full w-full min-w-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mealBarData} margin={{ top: 25, right: 20, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="name"
                  stroke="#94a3b8"
                  tickLine={{ stroke: '#475569' }}
                  tick={{ fill: '#cbd5e1', fontSize: dynamicAxisFontSize, fontWeight: 600 }}
                />
                <YAxis
                  domain={[0, 16]}
                  stroke="#94a3b8"
                  tickLine={{ stroke: '#475569' }}
                  tick={{ fill: '#cbd5e1', fontSize: dynamicAxisFontSize, fontWeight: 600 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: `${dynamicAxisFontSize}px`,
                    fontWeight: 'bold',
                  }}
                />
                <Bar dataKey="average" fill="#0d9488" radius={[8, 8, 0, 0]}>
                  <LabelList
                    dataKey="average"
                    position="top"
                    fill="#38bdf8"
                    fontSize={dynamicValueFontSize}
                    fontWeight="bold"
                    formatter={(v: number) => `${v.toFixed(1)}`}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
