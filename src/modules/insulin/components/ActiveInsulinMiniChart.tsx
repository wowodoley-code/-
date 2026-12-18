import React, { useMemo, useState, useRef, useCallback } from 'react';
import { TrendingDown, Clock } from 'lucide-react';
import { ActiveInsulinIOB } from '../types/insulin.types';
import { calculateActiveInsulin, DoseInputForIOB } from '../services/iobService';
import { getBolusKineticsKpis } from '../../../data/insulinReferenceDatabase';

interface ActiveInsulinMiniChartProps {
  iob: ActiveInsulinIOB;
  isLight: boolean;
  isRu: boolean;
  accountingMode?: 'strict_3h' | 'tail_60m';
  bolusBrand?: string;
  compact?: boolean;
}

interface ChartSamplePoint {
  timeMs: number;
  timeLabel: string;
  minutesFromStart: number;
  activeUnits: number;
  isPast: boolean;
  isNow: boolean;
  phase: 'pause' | 'onset' | 'peak' | 'decay' | 'tail' | 'inactive';
}

export const ActiveInsulinMiniChart: React.FC<ActiveInsulinMiniChartProps> = ({
  iob,
  isLight,
  isRu,
  accountingMode = 'tail_60m',
  bolusBrand,
  compact = false,
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Format timestamp to Russian/24h time HH:MM
  const formatTime = useCallback((timeMs: number): string => {
    try {
      const d = new Date(timeMs);
      return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }, []);

  // Prepare input doses for calculateActiveInsulin
  const dosesForCalc: DoseInputForIOB[] = useMemo(() => {
    if (!iob?.activeDoses || iob.activeDoses.length === 0) return [];
    return iob.activeDoses
      .map((d) => ({
        timestamp: typeof d.timestamp === 'number' ? d.timestamp : new Date(d.timestamp).getTime(),
        units: d.initialUnits,
        brand: d.brand || d.tradeName,
        tradeName: d.tradeName,
        category: d.category,
        role: d.role || 'bolus',
        doseId: d.doseId,
      }))
      .filter((d) => !isNaN(typeof d.timestamp === 'number' ? d.timestamp : 0));
  }, [iob?.activeDoses]);

  // Bolus kinetics parameters
  const effectiveBrand = bolusBrand || iob?.bolusBrand || (iob?.activeDoses && iob.activeDoses[0]?.brand) || '';
  const bolusKpis = useMemo(() => getBolusKineticsKpis(effectiveBrand || undefined), [effectiveBrand]);
  const isStrictMode = accountingMode === 'strict_3h';

  // Compute curve samples across the time window using calculateActiveInsulin
  const { samples, maxUnits, nowIndex, startTimeMs, endTimeMs, nowMs } = useMemo(() => {
    const currentNow = Date.now();

    // If no active doses, return empty
    if (dosesForCalc.length === 0) {
      return {
        samples: [] as ChartSamplePoint[],
        maxUnits: 1,
        nowIndex: -1,
        startTimeMs: currentNow,
        endTimeMs: currentNow + 180 * 60000,
        nowMs: currentNow,
      };
    }

    // 1. Earliest injection timestamp
    const doseTimes = dosesForCalc.map((d) => (typeof d.timestamp === 'number' ? d.timestamp : new Date(d.timestamp).getTime()));
    const earliestDoseMs = Math.min(...doseTimes);

    // 2. Completion timestamp from IOB or calculated from kinetics
    let completionMs: number;
    if (iob?.estimatedCompletionTimeIso) {
      const parsed = new Date(iob.estimatedCompletionTimeIso).getTime();
      completionMs = !isNaN(parsed) && parsed > currentNow ? parsed : currentNow + 60 * 60000;
    } else {
      const durationMins = bolusKpis.activePhaseMinutes + (isStrictMode ? 0 : bolusKpis.residualActionMinutes);
      completionMs = Math.max(...doseTimes) + durationMins * 60000;
    }

    // Window boundaries: span from injection to completion with small padding
    const startMs = earliestDoseMs;
    const endMs = Math.max(completionMs, currentNow + 10 * 60000);
    const totalSpanMs = Math.max(60000, endMs - startMs);

    // Generate ~35 sampled timestamps including exact nowMs and injection times
    const sampleTimeSet = new Set<number>();
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const t = Math.round(startMs + (totalSpanMs * i) / steps);
      sampleTimeSet.add(t);
    }
    // Anchor critical points
    sampleTimeSet.add(earliestDoseMs);
    sampleTimeSet.add(currentNow);
    sampleTimeSet.add(completionMs);

    // Sort timestamps chronologically
    const sortedTimes = Array.from(sampleTimeSet).sort((a, b) => a - b);

    // Evaluate calculateActiveInsulin at each sample time
    const resultSamples: ChartSamplePoint[] = [];
    let peakUnits = 0;

    sortedTimes.forEach((t) => {
      // Doses active at time t must have been administered at or before t
      const activeAtT = dosesForCalc.filter((d) => {
        const dTime = typeof d.timestamp === 'number' ? d.timestamp : new Date(d.timestamp).getTime();
        return !isNaN(dTime) && dTime <= t;
      });

      let calculatedUnits = 0;
      let phase: 'pause' | 'onset' | 'peak' | 'decay' | 'tail' | 'inactive' = 'decay';

      if (activeAtT.length > 0) {
        const safeMode: 'strict_3h' | 'tail_60m' = accountingMode === 'strict_3h' ? 'strict_3h' : 'tail_60m';
        const snapshot = calculateActiveInsulin(activeAtT, t, safeMode, effectiveBrand);
        calculatedUnits = Math.max(0, snapshot.totalActiveUnits);
        phase = snapshot.isPauseActive ? 'pause' : snapshot.isInResidualTail ? 'tail' : snapshot.peakPhase || 'decay';
      }

      if (calculatedUnits > peakUnits) {
        peakUnits = calculatedUnits;
      }

      resultSamples.push({
        timeMs: t,
        timeLabel: formatTime(t),
        minutesFromStart: Math.round((t - startMs) / 60000),
        activeUnits: calculatedUnits,
        isPast: t <= currentNow,
        isNow: Math.abs(t - currentNow) < 30000,
        phase,
      });
    });

    // Find sample closest to current moment
    let closestNowIdx = 0;
    let minDiff = Infinity;
    resultSamples.forEach((s, idx) => {
      const diff = Math.abs(s.timeMs - currentNow);
      if (diff < minDiff) {
        minDiff = diff;
        closestNowIdx = idx;
      }
    });

    const calculatedMax = Math.max(
      peakUnits,
      iob.totalActiveUnits || 0,
      iob.totalInitialUnits || 0,
      0.5
    );

    return {
      samples: resultSamples,
      maxUnits: calculatedMax,
      nowIndex: closestNowIdx,
      startTimeMs: startMs,
      endTimeMs: endMs,
      nowMs: currentNow,
    };
  }, [dosesForCalc, iob?.estimatedCompletionTimeIso, iob?.totalActiveUnits, iob?.totalInitialUnits, bolusKpis, isStrictMode, accountingMode, effectiveBrand, formatTime]);

  // SVG coordinate dimensions
  const viewBoxWidth = 360;
  const viewBoxHeight = compact ? 56 : 96;
  const paddingLeft = 32;
  const paddingRight = 14;
  const paddingTop = compact ? 6 : 10;
  const paddingBottom = compact ? 12 : 22;

  const chartWidth = viewBoxWidth - paddingLeft - paddingRight;
  const chartHeight = viewBoxHeight - paddingTop - paddingBottom;
  const spanMs = Math.max(60000, endTimeMs - startTimeMs);

  // Map data point to SVG (x, y) coordinates
  const getCoords = useCallback(
    (point: ChartSamplePoint) => {
      const x = paddingLeft + ((point.timeMs - startTimeMs) / spanMs) * chartWidth;
      const normalizedY = point.activeUnits / (maxUnits || 1);
      const y = paddingTop + chartHeight - normalizedY * chartHeight;
      return { x: Math.max(paddingLeft, Math.min(viewBoxWidth - paddingRight, x)), y: Math.max(paddingTop, Math.min(paddingTop + chartHeight, y)) };
    },
    [paddingLeft, startTimeMs, spanMs, chartWidth, maxUnits, paddingTop, chartHeight, viewBoxWidth, paddingRight]
  );

  // Generate smooth Catmull-Rom SVG path
  const { linePath, areaPath, pointsWithCoords } = useMemo(() => {
    if (samples.length === 0) {
      return { linePath: '', areaPath: '', pointsWithCoords: [] };
    }

    const coords = samples.map((s) => ({ ...s, ...getCoords(s) }));

    if (coords.length === 1) {
      const p = coords[0];
      return {
        linePath: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
        areaPath: '',
        pointsWithCoords: coords,
      };
    }

    // Catmull-Rom to Cubic Bezier curve
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(0, i - 1)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(coords.length - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    const baselineY = paddingTop + chartHeight;
    const closedArea = `${d} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    return {
      linePath: d,
      areaPath: closedArea,
      pointsWithCoords: coords,
    };
  }, [samples, getCoords, paddingTop, chartHeight]);

  // Current moment coordinate
  const currentNowCoord = useMemo(() => {
    if (nowIndex >= 0 && pointsWithCoords[nowIndex]) {
      return pointsWithCoords[nowIndex];
    }
    // Fallback direct coordinate
    const x = paddingLeft + ((nowMs - startTimeMs) / spanMs) * chartWidth;
    const normalizedY = (iob?.totalActiveUnits || 0) / (maxUnits || 1);
    const y = paddingTop + chartHeight - normalizedY * chartHeight;
    return { x, y, activeUnits: iob?.totalActiveUnits || 0, timeLabel: formatTime(nowMs) };
  }, [nowIndex, pointsWithCoords, nowMs, startTimeMs, spanMs, chartWidth, iob?.totalActiveUnits, maxUnits, paddingTop, chartHeight, paddingLeft, formatTime]);

  // Interactive scrubber on mouse/touch
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || pointsWithCoords.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const svgX = (clientX / rect.width) * viewBoxWidth;

    // Find point with closest X coordinate
    let closestIdx = 0;
    let closestDist = Infinity;
    pointsWithCoords.forEach((p, idx) => {
      const dist = Math.abs(p.x - svgX);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });
    setHoverIndex(closestIdx);
  };

  const handlePointerLeave = () => {
    setHoverIndex(null);
  };

  // Active inspected point (hovered or current moment)
  const activeInspectedPoint = hoverIndex !== null && pointsWithCoords[hoverIndex]
    ? pointsWithCoords[hoverIndex]
    : pointsWithCoords[nowIndex] || null;

  // Determine palette theme based on phase
  const isPause = Boolean(iob?.isPauseActive);
  const isInTail = Boolean(!isStrictMode && (iob?.isInResidualTail || iob?.peakPhase === 'tail'));

  const strokeColor = isPause
    ? isLight ? '#4f46e5' : '#818cf8'
    : isInTail
    ? isLight ? '#0284c7' : '#38bdf8'
    : isLight ? '#d97706' : '#f59e0b';

  const gradientStartColor = isPause ? '#6366f1' : isInTail ? '#0ea5e9' : '#f59e0b';
  const baselineY = paddingTop + chartHeight;
  const halfY = paddingTop + chartHeight / 2;

  if (samples.length === 0) {
    return null;
  }

  return (
    <div className={`rounded-xl border transition-all ${
      isLight 
        ? 'bg-slate-50/70 border-slate-200/90 text-slate-700' 
        : 'bg-slate-900/50 border-slate-800/80 text-slate-300'
    } p-3 space-y-2`}>
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <TrendingDown className={`w-3.5 h-3.5 ${isPause ? 'text-indigo-500' : isInTail ? 'text-sky-500' : 'text-amber-500'}`} />
          <span className={isLight ? 'text-slate-900' : 'text-slate-100'}>
            {isRu ? 'График затухания активного болюса' : 'Active Bolus Decay Curve'}
          </span>
          <span className="text-[10px] font-normal text-slate-500">
            ({isRu ? 'модель IOB' : 'IOB curve'})
          </span>
        </div>

        {/* Live point readout */}
        {activeInspectedPoint && (
          <div className="flex items-center gap-2 text-[11px] font-medium">
            <span className="text-slate-400">
              {activeInspectedPoint.isNow
                ? (isRu ? 'Сейчас' : 'Now')
                : activeInspectedPoint.timeLabel}:
            </span>
            <span className={`font-black ${
              isPause 
                ? isLight ? 'text-indigo-800' : 'text-indigo-300' 
                : isInTail 
                ? isLight ? 'text-sky-800' : 'text-sky-300' 
                : isLight ? 'text-amber-900' : 'text-amber-300'
            }`}>
              {activeInspectedPoint.activeUnits} {isRu ? 'ЕД' : 'U'}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">
              ({activeInspectedPoint.phase === 'pause'
                ? (isRu ? 'пауза' : 'pause')
                : activeInspectedPoint.phase === 'tail'
                ? (isRu ? 'хвост' : 'tail')
                : activeInspectedPoint.phase === 'peak'
                ? (isRu ? 'пик' : 'peak')
                : (isRu ? 'спад' : 'decay')})
            </span>
          </div>
        )}
      </div>

      {/* SVG Micro Chart */}
      <div className="relative select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          className="w-full h-auto overflow-visible cursor-crosshair"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          role="img"
          aria-label={isRu ? 'График затухания активного инсулина' : 'Active insulin decay graph'}
        >
          <defs>
            <linearGradient id="activeInsulinAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={gradientStartColor} stopOpacity={isLight ? 0.35 : 0.45} />
              <stop offset="85%" stopColor={gradientStartColor} stopOpacity={isLight ? 0.04 : 0.02} />
              <stop offset="100%" stopColor={gradientStartColor} stopOpacity={0.0} />
            </linearGradient>

            <linearGradient id="pastAreaTint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isLight ? '#94a3b8' : '#475569'} stopOpacity={0.12} />
              <stop offset="100%" stopColor={isLight ? '#94a3b8' : '#475569'} stopOpacity={0.0} />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          <line
            x1={paddingLeft}
            y1={baselineY}
            x2={viewBoxWidth - paddingRight}
            y2={baselineY}
            stroke={isLight ? 'rgba(148, 163, 184, 0.4)' : 'rgba(71, 85, 105, 0.5)'}
            strokeWidth="1"
          />
          <line
            x1={paddingLeft}
            y1={halfY}
            x2={viewBoxWidth - paddingRight}
            y2={halfY}
            stroke={isLight ? 'rgba(148, 163, 184, 0.2)' : 'rgba(71, 85, 105, 0.25)'}
            strokeWidth="1"
            strokeDasharray="2 3"
          />
          <line
            x1={paddingLeft}
            y1={paddingTop}
            x2={viewBoxWidth - paddingRight}
            y2={paddingTop}
            stroke={isLight ? 'rgba(148, 163, 184, 0.2)' : 'rgba(71, 85, 105, 0.25)'}
            strokeWidth="1"
            strokeDasharray="2 3"
          />

          {/* Y-axis values */}
          <text
            x={paddingLeft - 4}
            y={baselineY - 1}
            textAnchor="end"
            fontSize="8"
            fontFamily="monospace"
            fill={isLight ? '#94a3b8' : '#64748b'}
          >
            0.0
          </text>
          <text
            x={paddingLeft - 4}
            y={halfY + 3}
            textAnchor="end"
            fontSize="8"
            fontFamily="monospace"
            fill={isLight ? '#94a3b8' : '#64748b'}
          >
            {(maxUnits / 2).toFixed(1)}
          </text>
          <text
            x={paddingLeft - 4}
            y={paddingTop + 6}
            textAnchor="end"
            fontSize="8"
            fontFamily="monospace"
            fill={isLight ? '#94a3b8' : '#64748b'}
          >
            {maxUnits.toFixed(1)}
          </text>

          {/* Filled Area under Curve */}
          {areaPath && (
            <path
              d={areaPath}
              fill="url(#activeInsulinAreaGradient)"
              className="transition-all duration-300"
            />
          )}

          {/* Smooth Line of Active Insulin */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />
          )}

          {/* Vertical indicator for Current Time (Сейчас) */}
          {currentNowCoord && (
            <g>
              <line
                x1={currentNowCoord.x}
                y1={paddingTop}
                x2={currentNowCoord.x}
                y2={baselineY}
                stroke={isLight ? '#0284c7' : '#38bdf8'}
                strokeWidth="1.25"
                strokeDasharray="3 2"
                opacity="0.85"
              />
              {/* Pulsing ring */}
              <circle
                cx={currentNowCoord.x}
                cy={currentNowCoord.y}
                r="6"
                fill="none"
                stroke={isLight ? '#0284c7' : '#38bdf8'}
                strokeWidth="1"
                opacity="0.5"
                className="animate-ping"
              />
              {/* Center point */}
              <circle
                cx={currentNowCoord.x}
                cy={currentNowCoord.y}
                r="3.5"
                fill={isLight ? '#0284c7' : '#38bdf8'}
                stroke={isLight ? '#ffffff' : '#0f172a'}
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Hovered point scrubber indicator */}
          {hoverIndex !== null && pointsWithCoords[hoverIndex] && (
            <g>
              <line
                x1={pointsWithCoords[hoverIndex].x}
                y1={paddingTop}
                x2={pointsWithCoords[hoverIndex].x}
                y2={baselineY}
                stroke={isLight ? '#e11d48' : '#fb7185'}
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle
                cx={pointsWithCoords[hoverIndex].x}
                cy={pointsWithCoords[hoverIndex].y}
                r="4.5"
                fill={isLight ? '#e11d48' : '#fb7185'}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* X-axis Time Labels */}
          {!compact && (
            <g fontSize="8.5" fill={isLight ? '#64748b' : '#94a3b8'} fontFamily="sans-serif">
              {/* Start Time */}
              <text x={paddingLeft} y={baselineY + 14} textAnchor="start">
                {formatTime(startTimeMs)}
              </text>

              {/* Current Time Marker */}
              {currentNowCoord && (
                <text
                  x={currentNowCoord.x}
                  y={baselineY + 14}
                  textAnchor="middle"
                  fontWeight="bold"
                  fill={isLight ? '#0284c7' : '#38bdf8'}
                >
                  {isRu ? 'Сейчас' : 'Now'} ({formatTime(nowMs)})
                </text>
              )}

              {/* End Time */}
              <text x={viewBoxWidth - paddingRight} y={baselineY + 14} textAnchor="end">
                {formatTime(endTimeMs)} {isRu ? '(0.0 ЕД)' : '(0.0 U)'}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Explanatory Caption below Chart */}
      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
          <span>
            {isRu
              ? `Расчёт спада: ${isStrictMode ? `строго ${bolusKpis.activePhaseHours}ч` : `${bolusKpis.activePhaseHours}ч + ${bolusKpis.residualActionMinutes}м хвост`}`
              : `Decay curve: ${isStrictMode ? `strict ${bolusKpis.activePhaseHours}h` : `${bolusKpis.activePhaseHours}h + ${bolusKpis.residualActionMinutes}m tail`}`}
          </span>
        </span>
        <span className="italic">
          {isRu ? 'Наведите для просмотра значений по минутам' : 'Hover to inspect time & units'}
        </span>
      </div>
    </div>
  );
};
