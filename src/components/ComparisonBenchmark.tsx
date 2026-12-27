'use client';

import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowDown,
  ArrowUp,
  Search,
  Upload,
  Trash2,
  X,
  ChevronDown,
} from 'lucide-react';
import {
  AnyRoutineVersionId,
  DEFAULT_BASE_VERSION_ID,
  DEFAULT_TARGET_VERSION_ID,
  EVOLUTION_ORDER,
  ROUTINE_VERSIONS,
  RoutineVersionMeta,
  getAnyVersionMeta,
  isCustomVersionId,
  normalizeAnyVersionId,
} from '@/data/version-catalog';
import {
  BENCHMARK_CATEGORY_LABELS,
  BENCHMARK_METRICS,
  BenchmarkCategory,
  BenchmarkSortMode,
  CustomBenchmarkVersion,
  METRIC_GROUPS,
  MetricComparisonRow,
  buildAllComparisons,
  buildVerdictSummary,
  formatMetricValue,
  getBenchmarkValue,
  getRowRange,
  selectVerdictHighlights,
  sortMetricComparisons,
} from '@/lib/benchmark-metrics';
import {
  CUSTOM_ROUTINES_EVENT,
  CustomRoutineRecord,
  customRecordToMeta,
  deleteCustomRoutine,
  listCustomRoutines,
  parseCustomRoutineFile,
  saveCustomRoutine,
} from '@/lib/custom-routine';
import { ThemeToggle } from '@/components/ThemeToggle';

type OutcomeFilter = 'all' | 'better' | 'tie' | 'worse';
type ViewMode = 'grouped' | 'all' | 'matrix';

const SORT_LABELS: Record<BenchmarkSortMode, string> = {
  interesting: 'Biggest changes',
  impactful: 'Biggest wins',
  negative: 'Regressions first',
  least: 'Smallest changes',
};

const CATEGORY_KEYS: BenchmarkCategory[] = [
  'hard',
  'faculty',
  'senior',
  'students',
  'labs',
  'campus',
];

const QUICK_PAIRS: Array<{
  base: AnyRoutineVersionId;
  target: AnyRoutineVersionId;
  label: string;
}> = [
  { base: 'official-v5.1', target: 'v2.1', label: 'V5.1 → v2.1' },
  { base: 'v2.0', target: 'v2.1', label: 'v2.0 → v2.1' },
  { base: 'v1.9', target: 'v2.1', label: 'v1.9 → v2.1' },
];

function isValidSortMode(val: string | null): val is BenchmarkSortMode {
  return val === 'interesting' || val === 'impactful' || val === 'negative' || val === 'least';
}

function outcomeTextClass(outcome: MetricComparisonRow['outcome']): string {
  if (outcome === 'better') return 'text-emerald-700 dark:text-emerald-400';
  if (outcome === 'worse') return 'text-rose-700 dark:text-rose-400';
  return 'text-slate-500 dark:text-slate-400';
}

function TrendLine({
  series,
  baseId,
  targetId,
  format,
  customMetas,
}: {
  series: Array<{ versionId: AnyRoutineVersionId; value: number }>;
  baseId: AnyRoutineVersionId;
  targetId: AnyRoutineVersionId;
  format: 'int' | 'dec1' | 'dec2' | 'pct';
  customMetas?: RoutineVersionMeta[];
}) {
  const width = 104;
  const height = 24;
  const padX = 5;
  const padY = 4;

  const vals = series.map((s) => s.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;

  const pts = series.map((s, idx) => ({
    ...s,
    x: padX + (idx / Math.max(series.length - 1, 1)) * (width - padX * 2),
    y: max === min ? height / 2 : padY + (1 - (s.value - min) / span) * (height - padY * 2),
  }));

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-6 w-[104px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path
        d={pathD}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="text-slate-300 dark:text-slate-600"
      />
      {pts.map((p) => {
        const isBase = p.versionId === baseId;
        const isTarget = p.versionId === targetId;
        const meta = getAnyVersionMeta(p.versionId, customMetas);
        const r = isTarget ? 3.2 : isBase ? 2.8 : 1.5;
        const fillClass = isTarget
          ? 'fill-sky-500 stroke-white dark:stroke-[#0f172a]'
          : isBase
          ? 'fill-slate-500 stroke-white dark:stroke-[#0f172a]'
          : 'fill-slate-400/70 dark:fill-slate-500/70';
        return (
          <circle
            key={p.versionId}
            cx={p.x}
            cy={p.y}
            r={r}
            strokeWidth={isBase || isTarget ? 1.25 : 0}
            className={fillClass}
          >
            <title>
              {meta.shortLabel}: {formatMetricValue(p.value, format)}
            </title>
          </circle>
        );
      })}
    </svg>
  );
}

function StackedEntityBars({
  baseLabel,
  targetLabel,
  baseVal,
  targetVal,
  format,
  outcome,
  direction,
  compact = false,
}: {
  baseLabel: string;
  targetLabel: string;
  baseVal: number;
  targetVal: number;
  format: 'int' | 'dec1' | 'dec2' | 'pct';
  outcome: MetricComparisonRow['outcome'];
  direction: MetricComparisonRow['metric']['direction'];
  compact?: boolean;
}) {
  const max = Math.max(Math.abs(baseVal), Math.abs(targetVal), 0.0001);
  const basePct = baseVal === 0 ? 0 : Math.max(3, (Math.abs(baseVal) / max) * 100);
  const targetPct = targetVal === 0 ? 0 : Math.max(3, (Math.abs(targetVal) / max) * 100);

  const targetBarCls =
    outcome === 'better'
      ? 'bg-emerald-500'
      : outcome === 'worse'
      ? 'bg-rose-500'
      : direction === 'neutral'
      ? 'bg-sky-500'
      : 'bg-slate-400 dark:bg-slate-500';

  const labelWidth = compact ? 'w-11' : 'w-12';
  const valWidth = compact ? 'w-14' : 'w-16';
  const trackH = compact ? 'h-1.5' : 'h-2';

  return (
    <div className="space-y-1.5 w-full min-w-0">
      {/* Base entity (neutral slate) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`${labelWidth} shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400 truncate`}
        >
          {baseLabel}
        </span>
        <div
          className={`flex-1 ${trackH} rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden`}
          aria-hidden="true"
        >
          {basePct > 0 && (
            <div
              className="h-full rounded-full bg-slate-400/70 dark:bg-slate-500 transition-all duration-200"
              style={{ width: `${basePct}%` }}
            />
          )}
        </div>
        <span
          className={`${valWidth} shrink-0 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400`}
        >
          {formatMetricValue(baseVal, format)}
        </span>
      </div>

      {/* Target entity (foreground + outcome color) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`${labelWidth} shrink-0 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate`}
        >
          {targetLabel}
        </span>
        <div
          className={`flex-1 ${trackH} rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden`}
          aria-hidden="true"
        >
          {targetPct > 0 && (
            <div
              className={`h-full rounded-full ${targetBarCls} transition-all duration-200`}
              style={{ width: `${targetPct}%` }}
            />
          )}
        </div>
        <span
          className={`${valWidth} shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-slate-950 dark:text-white`}
        >
          {formatMetricValue(targetVal, format)}
        </span>
      </div>
    </div>
  );
}

function MetricRow({
  row,
  baseLabel,
  targetLabel,
  baseId,
  targetId,
  showTrend,
  customMetas,
}: {
  row: MetricComparisonRow;
  baseLabel: string;
  targetLabel: string;
  baseId: AnyRoutineVersionId;
  targetId: AnyRoutineVersionId;
  showTrend: boolean;
  customMetas: RoutineVersionMeta[];
}) {
  const { metric } = row;

  const gridCols = showTrend
    ? 'md:grid-cols-[minmax(210px,1.2fr)_minmax(200px,1.25fr)_116px_88px]'
    : 'md:grid-cols-[minmax(220px,1.25fr)_minmax(220px,1.35fr)_92px]';

  return (
    <div
      className={`grid grid-cols-1 ${gridCols} items-center gap-3 md:gap-4 px-4 sm:px-5 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/35`}
    >
      {/* Label + visible description */}
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3 md:block">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
              {metric.label}
            </span>
            {metric.direction !== 'neutral' && (
              <span
                className="inline-flex items-center text-slate-400 dark:text-slate-500"
                title={metric.direction === 'lower' ? 'Lower is better' : 'Higher is better'}
                aria-label={metric.direction === 'lower' ? 'Lower is better' : 'Higher is better'}
              >
                {metric.direction === 'lower' ? (
                  <ArrowDown className="h-3.5 w-3.5" />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" />
                )}
              </span>
            )}
            {metric.tradeoffNote && (
              <span className="inline-flex items-center rounded border border-amber-300/80 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-medium text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300">
                {metric.tradeoffNote}
              </span>
            )}
          </div>

          {/* Mobile delta */}
          <span
            className={`md:hidden shrink-0 font-mono text-xs font-semibold tabular-nums ${outcomeTextClass(
              row.outcome
            )}`}
          >
            {metric.direction === 'neutral' ? 'Count' : row.deltaLabel}
          </span>
        </div>

        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {metric.shortHint}
        </p>
      </div>

      {/* Stacked vertical Base over Target bars (both mobile and desktop) */}
      <StackedEntityBars
        baseLabel={baseLabel}
        targetLabel={targetLabel}
        baseVal={row.baseVal}
        targetVal={row.targetVal}
        format={metric.format}
        outcome={row.outcome}
        direction={metric.direction}
      />

      {/* Optional Trend */}
      {showTrend && (
        <div className="hidden md:flex items-center justify-center">
          <TrendLine
            series={row.series}
            baseId={baseId}
            targetId={targetId}
            format={metric.format}
            customMetas={customMetas}
          />
        </div>
      )}

      {/* Desktop Delta */}
      <div className="hidden md:flex items-center justify-end">
        <span
          className={`text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${outcomeTextClass(
            row.outcome
          )}`}
        >
          {metric.direction === 'neutral' ? 'Count' : row.deltaLabel}
        </span>
      </div>
    </div>
  );
}

export function ComparisonBenchmark() {
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [customRoutines, setCustomRoutines] = useState<CustomRoutineRecord[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [baseId, setBaseId] = useState<AnyRoutineVersionId>(() =>
    normalizeAnyVersionId(searchParams.get('base'), DEFAULT_BASE_VERSION_ID)
  );
  const [targetId, setTargetId] = useState<AnyRoutineVersionId>(() =>
    normalizeAnyVersionId(searchParams.get('target'), DEFAULT_TARGET_VERSION_ID)
  );
  const [sortMode, setSortMode] = useState<BenchmarkSortMode>(() => {
    const s = searchParams.get('sort');
    return isValidSortMode(s) ? s : 'interesting';
  });
  const [viewMode, setViewMode] = useState<ViewMode>('grouped');
  const [category, setCategory] = useState<'all' | BenchmarkCategory>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const load = () => {
      void listCustomRoutines().then(setCustomRoutines);
    };
    load();
    window.addEventListener(CUSTOM_ROUTINES_EVENT, load);
    return () => window.removeEventListener(CUSTOM_ROUTINES_EVENT, load);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('base', baseId);
    url.searchParams.set('target', targetId);
    url.searchParams.set('sort', sortMode);
    window.history.replaceState({}, '', url.toString());
  }, [baseId, targetId, sortMode]);

  const customMetas = useMemo(() => customRoutines.map(customRecordToMeta), [customRoutines]);
  const customBenchVersions = useMemo<CustomBenchmarkVersion[]>(
    () =>
      customRoutines.map((r) => ({
        id: r.id,
        shortLabel: r.shortLabel,
        metrics: r.benchmarks,
      })),
    [customRoutines]
  );
  const allMatrixIds = useMemo<AnyRoutineVersionId[]>(
    () => [...EVOLUTION_ORDER, ...customRoutines.map((r) => r.id)],
    [customRoutines]
  );

  const handleImportFile = useCallback(async (file: File) => {
    setImportError(null);
    setImporting(true);
    try {
      const rec = await parseCustomRoutineFile(file);
      await saveCustomRoutine(rec);
      const next = await listCustomRoutines();
      setCustomRoutines(next);
      setTargetId(rec.id);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not parse JSON file.');
    } finally {
      setImporting(false);
    }
  }, []);

  const handleDeleteCustom = useCallback(async () => {
    if (!isCustomVersionId(targetId)) return;
    await deleteCustomRoutine(targetId);
    const next = await listCustomRoutines();
    setCustomRoutines(next);
    setTargetId(DEFAULT_TARGET_VERSION_ID);
  }, [targetId]);

  const handleSwap = useCallback(() => {
    setBaseId(targetId);
    setTargetId(baseId);
  }, [baseId, targetId]);

  const baseMeta = useMemo(() => getAnyVersionMeta(baseId, customMetas), [baseId, customMetas]);
  const targetMeta = useMemo(
    () => getAnyVersionMeta(targetId, customMetas),
    [targetId, customMetas]
  );

  const allRows = useMemo(
    () => buildAllComparisons(baseId, targetId, customBenchVersions),
    [baseId, targetId, customBenchVersions]
  );

  const summary = useMemo(() => {
    let better = 0;
    let tie = 0;
    let worse = 0;
    for (const r of allRows) {
      if (r.metric.direction === 'neutral') continue;
      if (r.outcome === 'better') better += 1;
      else if (r.outcome === 'worse') worse += 1;
      else tie += 1;
    }
    const total = Math.max(better + tie + worse, 1);
    return {
      better,
      tie,
      worse,
      total,
      betterPct: (better / total) * 100,
      tiePct: (tie / total) * 100,
      worsePct: (worse / total) * 100,
    };
  }, [allRows]);

  const verdictText = useMemo(
    () => buildVerdictSummary(baseMeta.label, targetMeta.label, allRows),
    [baseMeta.label, targetMeta.label, allRows]
  );

  const highlights = useMemo(() => selectVerdictHighlights(allRows), [allRows]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchesSearch = useCallback(
    (row: MetricComparisonRow) => {
      if (!normalizedQuery) return true;
      return (
        row.metric.label.toLowerCase().includes(normalizedQuery) ||
        row.metric.shortHint.toLowerCase().includes(normalizedQuery) ||
        BENCHMARK_CATEGORY_LABELS[row.metric.category].toLowerCase().includes(normalizedQuery)
      );
    },
    [normalizedQuery]
  );

  const filteredByOutcomeAndSearch = useMemo(
    () =>
      allRows.filter((r) => {
        if (outcomeFilter !== 'all') {
          if (r.metric.direction === 'neutral') return false;
          if (r.outcome !== outcomeFilter) return false;
        }
        return matchesSearch(r);
      }),
    [allRows, outcomeFilter, matchesSearch]
  );

  const groupedSections = useMemo(() => {
    return METRIC_GROUPS.map((group) => {
      const rows = filteredByOutcomeAndSearch.filter((r) => r.metric.group === group.id);
      const groupAll = allRows.filter(
        (r) => r.metric.group === group.id && r.metric.direction !== 'neutral'
      );
      const gBetter = groupAll.filter((r) => r.outcome === 'better').length;
      const gWorse = groupAll.filter((r) => r.outcome === 'worse').length;
      return { group, rows, gBetter, gWorse };
    }).filter((s) => s.rows.length > 0);
  }, [filteredByOutcomeAndSearch, allRows]);

  const allTabRows = useMemo(() => {
    const list = filteredByOutcomeAndSearch.filter(
      (r) => category === 'all' || r.metric.category === category
    );
    return sortMetricComparisons(list, sortMode);
  }, [filteredByOutcomeAndSearch, category, sortMode]);

  const matrixMetrics = useMemo(() => {
    const allowed = new Set(
      filteredByOutcomeAndSearch
        .filter((r) => category === 'all' || r.metric.category === category)
        .map((r) => r.metric.key)
    );
    return BENCHMARK_METRICS.filter((m) => allowed.has(m.key));
  }, [filteredByOutcomeAndSearch, category]);

  const evolutionSpanLabel = useMemo(() => {
    const first = getAnyVersionMeta(EVOLUTION_ORDER[0], customMetas).shortLabel;
    const last = getAnyVersionMeta(
      EVOLUTION_ORDER[EVOLUTION_ORDER.length - 1],
      customMetas
    ).shortLabel;
    return `${first} → ${last}`;
  }, [customMetas]);

  const timetableHref = `/?base=${encodeURIComponent(baseId)}&target=${encodeURIComponent(
    targetId
  )}`;

  const renderVersionSelect = (
    value: AnyRoutineVersionId,
    onChange: (next: AnyRoutineVersionId) => void,
    dotClass: string,
    ariaLabel: string
  ) => {
    const selectedMeta = getAnyVersionMeta(value, customMetas);
    return (
      <label className="relative flex flex-1 sm:flex-initial items-center justify-center sm:justify-start gap-2 rounded-md px-2.5 py-1.5 min-h-[36px] hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer min-w-0">
        <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
        {/* Mobile: never truncate version number (V5.1 vs v2.1) */}
        <span
          className="sm:hidden inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap"
          aria-hidden="true"
        >
          <span>{selectedMeta.shortLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as AnyRoutineVersionId)}
          aria-label={ariaLabel}
          className="absolute inset-0 opacity-0 sm:static sm:opacity-100 sm:w-auto bg-transparent font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer pr-1"
        >
          {ROUTINE_VERSIONS.map((v) => (
            <option
              key={v.id}
              value={v.id}
              className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
            >
              {v.label}
            </option>
          ))}
          {customMetas.length > 0 && (
            <optgroup label="Imported">
              {customMetas.map((v) => (
                <option
                  key={v.id}
                  value={v.id}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {v.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-slate-100 antialiased transition-colors">
      {/* Slim Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-[#1e2c44] bg-white/95 dark:bg-[#080d1a]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* Row 1 Left (and Mobile Row 1 full) */}
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href={timetableHref}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Timetable</span>
              </Link>
              <span
                className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-[#1e2c44]"
                aria-hidden="true"
              />
              <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                Comparison
              </span>
            </div>

            {/* Mobile right actions */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Import routine JSON"
                title="Import routine JSON"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] h-9 w-9 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <Upload className="h-4 w-4" />
              </button>
              <ThemeToggle />
            </div>
          </div>

          {/* Center: Segmented Base / Swap / Target Selector */}
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] p-1 w-full sm:w-auto min-w-0">
            {renderVersionSelect(
              baseId,
              setBaseId,
              'bg-slate-400 dark:bg-slate-500',
              'Base routine version'
            )}
            <button
              type="button"
              onClick={handleSwap}
              aria-label={`Swap ${baseMeta.shortLabel} and ${targetMeta.shortLabel}`}
              title={`Swap ${baseMeta.shortLabel} and ${targetMeta.shortLabel}`}
              className="inline-flex items-center justify-center h-9 w-9 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            {renderVersionSelect(
              targetId,
              setTargetId,
              'bg-sky-500',
              'Target routine version'
            )}
            {isCustomVersionId(targetId) && (
              <button
                type="button"
                onClick={() => void handleDeleteCustom()}
                aria-label="Remove imported routine"
                title="Remove imported routine"
                className="inline-flex items-center justify-center h-9 w-9 rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 transition-colors shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Desktop Right Actions */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Importing…' : 'Import JSON'}</span>
            </button>
            <ThemeToggle />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleImportFile(f);
            }}
          />
        </div>
        {importError && (
          <div className="border-t border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 sm:px-6 py-2">
            <p className="mx-auto max-w-6xl text-xs text-rose-700 dark:text-rose-300">
              {importError}
            </p>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Page Heading & Quiet Quick-Compare Links */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {baseMeta.label}
              </span>
              <span className="font-normal text-slate-300 dark:text-slate-600" aria-hidden="true">
                →
              </span>
              <span>{targetMeta.label}</span>
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
              Fall 2026 CSE · 1,637 weekly classes · {allMatrixIds.length} versions
            </p>
          </div>

          <nav
            aria-label="Quick comparisons"
            className="flex items-center gap-4 overflow-x-auto pb-0.5 sm:pb-0 text-xs"
          >
            {QUICK_PAIRS.map((p) => {
              const active = baseId === p.base && targetId === p.target;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setBaseId(p.base);
                    setTargetId(p.target);
                  }}
                  className={`whitespace-nowrap pb-1 font-mono transition-colors border-b ${
                    active
                      ? 'border-sky-500 text-slate-950 dark:text-white font-semibold'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            {customRoutines.slice(0, 2).map((c) => {
              const active = baseId === 'official-v5.1' && targetId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setBaseId('official-v5.1');
                    setTargetId(c.id);
                  }}
                  className={`whitespace-nowrap pb-1 font-mono transition-colors border-b ${
                    active
                      ? 'border-sky-500 text-slate-950 dark:text-white font-semibold'
                      : 'border-transparent text-sky-700 hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300'
                  }`}
                >
                  V5.1 → {c.shortLabel}
                </button>
              );
            })}
          </nav>
        </section>

        {/* Single Unified Verdict Panel */}
        <section
          aria-label="Comparison summary"
          className="rounded-xl border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] overflow-hidden"
        >
          <div className="p-5 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-2xl">
                {verdictText}
              </p>

              {/* Clickable outcome filter controls */}
              <div
                role="group"
                aria-label="Filter metrics by outcome"
                className="grid grid-cols-2 sm:inline-flex sm:flex-nowrap items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-slate-50 dark:bg-[#080d1a] p-1 w-full sm:w-auto shrink-0"
              >
                {(
                  [
                    { id: 'all', label: 'All', count: summary.total, dot: null },
                    {
                      id: 'better',
                      label: 'Better',
                      count: summary.better,
                      dot: 'bg-emerald-500',
                    },
                    {
                      id: 'tie',
                      label: 'Same',
                      count: summary.tie,
                      dot: 'bg-slate-400 dark:bg-slate-500',
                    },
                    { id: 'worse', label: 'Worse', count: summary.worse, dot: 'bg-rose-500' },
                  ] as const
                ).map((opt) => {
                  const active = outcomeFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOutcomeFilter(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white border border-slate-200 dark:border-slate-700'
                          : 'border border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.dot && (
                        <span className={`h-2 w-2 rounded-full ${opt.dot}`} aria-hidden="true" />
                      )}
                      <span>{opt.label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean 3-segment ratio bar */}
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 gap-px">
              {summary.better > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setOutcomeFilter(outcomeFilter === 'better' ? 'all' : 'better')
                  }
                  aria-label={`Show ${summary.better} better metrics`}
                  style={{ width: `${summary.betterPct}%` }}
                  className="h-full bg-emerald-500 hover:bg-emerald-400 transition-colors"
                />
              )}
              {summary.tie > 0 && (
                <button
                  type="button"
                  onClick={() => setOutcomeFilter(outcomeFilter === 'tie' ? 'all' : 'tie')}
                  aria-label={`Show ${summary.tie} unchanged metrics`}
                  style={{ width: `${summary.tiePct}%` }}
                  className="h-full bg-slate-300 dark:bg-slate-600 hover:bg-slate-400 transition-colors"
                />
              )}
              {summary.worse > 0 && (
                <button
                  type="button"
                  onClick={() => setOutcomeFilter(outcomeFilter === 'worse' ? 'all' : 'worse')}
                  aria-label={`Show ${summary.worse} worse metrics`}
                  style={{ width: `${summary.worsePct}%` }}
                  className="h-full bg-rose-500 hover:bg-rose-400 transition-colors"
                />
              )}
            </div>
          </div>

          {/* 4 Diverse Key Takeaways inside single panel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-200 dark:border-[#1e2c44] divide-y sm:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#1e2c44]">
            {highlights.map((row, idx) => (
              <div
                key={row.metric.key}
                className={`p-4 sm:px-5 sm:py-4 flex flex-col justify-between gap-3 ${
                  idx % 2 === 1 ? 'sm:border-l sm:border-slate-200 sm:dark:border-[#1e2c44] lg:border-l-0' : ''
                } ${
                  idx >= 2 ? 'sm:border-t sm:border-slate-200 sm:dark:border-[#1e2c44] lg:border-t-0' : ''
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                    {row.metric.label}
                  </span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${outcomeTextClass(
                      row.outcome
                    )}`}
                  >
                    {row.deltaLabel}
                  </span>
                </div>
                <StackedEntityBars
                  baseLabel={baseMeta.shortLabel}
                  targetLabel={targetMeta.shortLabel}
                  baseVal={row.baseVal}
                  targetVal={row.targetVal}
                  format={row.metric.format}
                  outcome={row.outcome}
                  direction={row.metric.direction}
                  compact={true}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Single Clean Underline Tab & Context-Aware Controls Bar */}
        <section className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-slate-200 dark:border-[#1e2c44]">
          <div
            role="tablist"
            aria-label="Comparison view"
            className="flex items-center gap-6 overflow-x-auto"
          >
            {(
              [
                { id: 'grouped', label: 'Grouped' },
                { id: 'all', label: 'All metrics' },
                { id: 'matrix', label: 'Version matrix' },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={`whitespace-nowrap pb-3 text-sm font-medium border-b-2 transition-colors -mb-px ${
                    active
                      ? 'border-sky-500 text-slate-950 dark:text-white'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-2.5 md:pb-2">
            {viewMode !== 'grouped' && (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'all' | BenchmarkCategory)}
                aria-label="Filter by category"
                className="rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="all">All categories</option>
                {CATEGORY_KEYS.map((cat) => (
                  <option key={cat} value={cat}>
                    {BENCHMARK_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            )}

            {viewMode === 'all' && (
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as BenchmarkSortMode)}
                aria-label="Sort metrics"
                className="rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {(Object.keys(SORT_LABELS) as BenchmarkSortMode[]).map((k) => (
                  <option key={k} value={k}>
                    {SORT_LABELS[k]}
                  </option>
                ))}
              </select>
            )}

            <label className="relative flex items-center min-w-[180px] flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter metrics…"
                aria-label="Filter metrics"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] pl-8 pr-7 py-1.5 min-h-[36px] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          </div>
        </section>

        {/* Active View Content */}
        {viewMode === 'grouped' && (
          <div className="space-y-6">
            {groupedSections.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No metrics match the current filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOutcomeFilter('all');
                    setQuery('');
                  }}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              groupedSections.map(({ group, rows, gBetter, gWorse }) => (
                <section
                  key={group.id}
                  className="rounded-xl border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] overflow-hidden"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1e2c44] bg-slate-50/70 dark:bg-slate-900/50">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                        {group.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {group.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {gBetter} better
                      </span>
                      {gWorse > 0 && (
                        <span className="text-rose-700 dark:text-rose-400">
                          {gWorse} worse
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Desktop column header */}
                  <div className="hidden md:grid grid-cols-[minmax(220px,1.25fr)_minmax(220px,1.35fr)_92px] gap-4 px-5 py-2 border-b border-slate-100 dark:border-slate-800/80 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Metric</span>
                    <span className="font-mono">
                      <span>{baseMeta.shortLabel}</span>
                      <span className="text-slate-300 dark:text-slate-600"> / </span>
                      <span className="text-slate-900 dark:text-slate-100">
                        {targetMeta.shortLabel}
                      </span>
                    </span>
                    <span className="text-right">Change</span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {rows.map((row) => (
                      <MetricRow
                        key={row.metric.key}
                        row={row}
                        baseLabel={baseMeta.shortLabel}
                        targetLabel={targetMeta.shortLabel}
                        baseId={baseId}
                        targetId={targetId}
                        showTrend={false}
                        customMetas={customMetas}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {viewMode === 'all' && (
          <section className="rounded-xl border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] overflow-hidden">
            <div className="hidden md:grid grid-cols-[minmax(210px,1.2fr)_minmax(200px,1.25fr)_116px_88px] gap-4 px-5 py-2.5 border-b border-slate-200 dark:border-[#1e2c44] bg-slate-50/70 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Metric</span>
              <span className="font-mono">
                <span>{baseMeta.shortLabel}</span>
                <span className="text-slate-300 dark:text-slate-600"> / </span>
                <span className="text-slate-900 dark:text-slate-100">
                  {targetMeta.shortLabel}
                </span>
              </span>
              <span className="text-center font-mono">{evolutionSpanLabel}</span>
              <span className="text-right">Change</span>
            </div>

            {allTabRows.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No metrics match the current filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setOutcomeFilter('all');
                    setQuery('');
                  }}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {allTabRows.map((row) => (
                  <MetricRow
                    key={row.metric.key}
                    row={row}
                    baseLabel={baseMeta.shortLabel}
                    targetLabel={targetMeta.shortLabel}
                    baseId={baseId}
                    targetId={targetId}
                    showTrend={true}
                    customMetas={customMetas}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {viewMode === 'matrix' && (
          <section className="rounded-xl border border-slate-200 dark:border-[#1e2c44] bg-white dark:bg-[#0f172a] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-[#1e2c44] bg-slate-50/70 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400">
              <span>Click a version column to set Target. Shift+Click to set Base.</span>
              <span className="font-mono tabular-nums">
                Green = best in row · Red = worst in row
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1e2c44] bg-slate-50/50 dark:bg-slate-900/30">
                    <th className="sticky left-0 z-10 bg-slate-50 dark:bg-[#0f172a] px-4 py-3 text-left font-medium text-slate-500 dark:text-slate-400 min-w-[220px]">
                      Metric
                    </th>
                    {allMatrixIds.map((vid) => {
                      const m = getAnyVersionMeta(vid, customMetas);
                      const isBase = vid === baseId;
                      const isTarget = vid === targetId;
                      return (
                        <th
                          key={vid}
                          className={`px-3 py-3 text-right font-mono whitespace-nowrap cursor-pointer select-none transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70 ${
                            isTarget
                              ? 'border-t-2 border-t-sky-500 bg-sky-500/[0.06] text-slate-950 dark:text-white font-semibold'
                              : isBase
                              ? 'border-t-2 border-t-slate-400 dark:border-t-slate-500 bg-slate-500/[0.05] text-slate-700 dark:text-slate-200 font-semibold'
                              : 'border-t-2 border-t-transparent text-slate-500 dark:text-slate-400 font-medium'
                          }`}
                          title="Click: set Target · Shift+Click: set Base"
                          onClick={(e) => {
                            if (e.shiftKey) setBaseId(vid);
                            else setTargetId(vid);
                          }}
                        >
                          {m.shortLabel}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {matrixMetrics.length === 0 ? (
                    <tr>
                      <td
                        colSpan={allMatrixIds.length + 1}
                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        No metrics match the current filters.
                      </td>
                    </tr>
                  ) : (
                    matrixMetrics.map((metric) => {
                      const { min, max } = getRowRange(metric.key, customBenchVersions);
                      const hasSpread = max - min > 1e-6;
                      const bestVal =
                        metric.direction === 'lower'
                          ? min
                          : metric.direction === 'higher'
                          ? max
                          : null;
                      const worstVal =
                        metric.direction === 'lower'
                          ? max
                          : metric.direction === 'higher'
                          ? min
                          : null;

                      return (
                        <tr
                          key={metric.key}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-white dark:bg-[#0f172a] px-4 py-2.5 text-left min-w-[220px]">
                            <div className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {metric.label}
                            </div>
                          </td>
                          {allMatrixIds.map((vid) => {
                            const val = getBenchmarkValue(
                              vid,
                              metric.key,
                              customBenchVersions
                            );
                            const isBest =
                              hasSpread && bestVal !== null && Math.abs(val - bestVal) < 1e-6;
                            const isWorst =
                              hasSpread && worstVal !== null && Math.abs(val - worstVal) < 1e-6;
                            const isBase = vid === baseId;
                            const isTarget = vid === targetId;

                            const colTint = isTarget
                              ? 'bg-sky-500/[0.04]'
                              : isBase
                              ? 'bg-slate-500/[0.03]'
                              : '';

                            const textTone = isBest
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : isWorst
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-300';

                            return (
                              <td
                                key={vid}
                                className={`px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${colTint} ${textTone}`}
                              >
                                {formatMetricValue(val, metric.format)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Quiet Footer Note */}
        <footer className="pt-2 pb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Metrics sourced from <code className="font-mono">verify_schedule.py</code> and{' '}
            <code className="font-mono">audit_campus_quality.py</code> on Fall 2026 input.
          </span>
          <span className="font-mono">
            4 PM floor = 62 (37 fixed + 25 hardware labs)
          </span>
        </footer>
      </main>
    </div>
  );
}
