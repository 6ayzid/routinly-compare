'use client';

import React, { useMemo, useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ArrowDown,
  ArrowUp,
  Equal,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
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
  MetricComparisonRow,
  buildAllComparisons,
  formatMetricValue,
  getBenchmarkValue,
  getRowRange,
  sortMetricComparisons,
} from '@/lib/benchmark-metrics';
import {
  CUSTOM_ROUTINES_EVENT,
  CustomRoutineRecord,
  ROUTINLY_LIVE_COMPARE_URL,
  customRecordToMeta,
  deleteCustomRoutine,
  fetchCustomRoutineFromUrl,
  listCustomRoutines,
  parseCustomRoutineFile,
  saveCustomRoutine,
} from '@/lib/custom-routine';
import { ThemeToggle } from '@/components/ThemeToggle';
import { MetricInfoPopover } from '@/components/MetricInfoPopover';

type OutcomeFilter = 'all' | 'better' | 'worse' | 'tie';
type ViewMode = 'pair' | 'matrix';

const SORT_OPTIONS: Array<{
  id: BenchmarkSortMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'interesting', label: 'Most Interesting', icon: Sparkles },
  { id: 'impactful', label: 'Most Impactful', icon: TrendingUp },
  { id: 'negative', label: 'Most Negative', icon: TrendingDown },
  { id: 'least', label: 'Least Impact', icon: Equal },
];

const QUICK_PAIRS: Array<{ base: AnyRoutineVersionId; target: AnyRoutineVersionId; label: string }> = [
  { base: 'official-v5.1', target: 'v2.1', label: 'V5.1 → v2.1' },
  { base: 'v2.0', target: 'v2.1', label: 'v2.0 → v2.1' },
  { base: 'v1.9', target: 'v2.1', label: 'v1.9 → v2.1' },
  { base: 'v1.8', target: 'v2.1', label: 'v1.8 → v2.1' },
  { base: 'v1.5', target: 'v2.1', label: 'v1.5 → v2.1' },
];

const CATEGORY_KEYS: Array<'all' | BenchmarkCategory> = [
  'all',
  'hard',
  'campus',
  'faculty',
  'senior',
  'students',
  'labs',
];

function isValidSortMode(val: string | null): val is BenchmarkSortMode {
  return val === 'interesting' || val === 'impactful' || val === 'negative' || val === 'least';
}

function Sparkline({
  series,
  baseId,
  targetId,
  direction,
  format,
  customMetas,
}: {
  series: Array<{ versionId: AnyRoutineVersionId; value: number }>;
  baseId: AnyRoutineVersionId;
  targetId: AnyRoutineVersionId;
  direction: 'lower' | 'higher' | 'neutral';
  format: 'int' | 'dec1' | 'dec2' | 'pct';
  customMetas?: RoutineVersionMeta[];
}) {
  const width = 96;
  const height = 22;
  const padX = 5;
  const padY = 4;

  const vals = series.map((s) => s.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;

  const pts = series.map((s, idx) => {
    const x = padX + (idx / Math.max(series.length - 1, 1)) * (width - padX * 2);
    const y =
      max === min
        ? height / 2
        : padY + (1 - (s.value - min) / span) * (height - padY * 2);
    return { ...s, x, y };
  });

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const goodHint = direction === 'lower' ? '↓' : direction === 'higher' ? '↑' : '';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="inline-block h-[22px] w-[96px] shrink-0 overflow-visible align-middle"
      aria-label={`Version trend ${goodHint}`}
    >
      <path
        d={pathD}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="text-slate-300 dark:text-slate-700"
      />
      {pts.map((p) => {
        const isBase = p.versionId === baseId;
        const isTarget = p.versionId === targetId;
        const meta = getAnyVersionMeta(p.versionId, customMetas);
        const r = isTarget ? 3.2 : isBase ? 2.8 : 1.5;
        const fillClass = isTarget
          ? 'fill-blue-500 stroke-white dark:stroke-slate-950'
          : isBase
          ? 'fill-emerald-500 stroke-white dark:stroke-slate-950'
          : 'fill-slate-400/70 dark:fill-slate-600';
        return (
          <circle
            key={p.versionId}
            cx={p.x}
            cy={p.y}
            r={r}
            strokeWidth={isBase || isTarget ? 1.3 : 0}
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

function MetricLabelWithInfo({
  label,
  explanation,
  detail,
  direction,
  category,
  tradeoffNote,
  textClassName,
}: {
  label: string;
  explanation: string;
  detail?: string;
  direction?: 'lower' | 'higher' | 'neutral';
  category?: string;
  tradeoffNote?: string;
  textClassName: string;
}) {
  const lastSpace = label.lastIndexOf(' ');
  const prefix = lastSpace >= 0 ? label.slice(0, lastSpace + 1) : '';
  const lastWord = lastSpace >= 0 ? label.slice(lastSpace + 1) : label;

  return (
    <span className={textClassName}>
      {prefix}
      <span className="whitespace-nowrap">
        {lastWord}
        <span className="inline-flex align-middle ml-1 -mt-0.5">
          <MetricInfoPopover
            title={label}
            explanation={explanation}
            detail={detail}
            direction={direction}
            category={category}
            tradeoffNote={tradeoffNote}
          />
        </span>
      </span>
    </span>
  );
}

function SpotlightCard({
  row,
  baseLabel,
  targetLabel,
}: {
  row: MetricComparisonRow;
  baseLabel: string;
  targetLabel: string;
}) {
  const deltaColor =
    row.outcome === 'better'
      ? 'text-emerald-600 dark:text-emerald-400'
      : row.outcome === 'worse'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700 sm:p-4">
      <div className="flex items-start justify-between gap-1.5">
        <span className="font-mono text-[10px] leading-snug uppercase tracking-wider text-slate-500 dark:text-slate-400 sm:text-[11px] line-clamp-2">
          {row.metric.label}
        </span>
        <MetricInfoPopover
          title={row.metric.label}
          explanation={row.metric.shortHint}
          detail={row.metric.detail}
          direction={row.metric.direction}
          category={BENCHMARK_CATEGORY_LABELS[row.metric.category]}
          tradeoffNote={row.metric.tradeoffNote}
        />
      </div>

      <div className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums sm:mt-2 sm:text-3xl ${deltaColor}`}>
        {row.deltaLabel}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-100 pt-2 font-mono text-[10.5px] tabular-nums dark:border-slate-800 sm:text-[11px]">
        <span className="truncate text-emerald-700 dark:text-emerald-400">
          {baseLabel} {formatMetricValue(row.baseVal, row.metric.format)}
        </span>
        <span className="shrink-0 text-slate-300 dark:text-slate-700">→</span>
        <span className="truncate font-bold text-blue-700 dark:text-blue-400">
          {targetLabel} {formatMetricValue(row.targetVal, row.metric.format)}
        </span>
      </div>
    </div>
  );
}

export function ComparisonBenchmark() {
  const searchParams = useSearchParams();

  const [customRoutines, setCustomRoutines] = useState<CustomRoutineRecord[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [baseId, setBaseId] = useState<AnyRoutineVersionId>(() =>
    normalizeAnyVersionId(searchParams.get('base'), DEFAULT_BASE_VERSION_ID)
  );
  const [targetId, setTargetId] = useState<AnyRoutineVersionId>(() =>
    normalizeAnyVersionId(searchParams.get('target'), DEFAULT_TARGET_VERSION_ID)
  );

  useEffect(() => {
    const load = () => {
      void listCustomRoutines().then(setCustomRoutines);
    };
    load();
    window.addEventListener(CUSTOM_ROUTINES_EVENT, load);
    return () => window.removeEventListener(CUSTOM_ROUTINES_EVENT, load);
  }, []);

  const customMetas = useMemo(() => customRoutines.map(customRecordToMeta), [customRoutines]);
  const customBenchVersions = useMemo<CustomBenchmarkVersion[]>(
    () => customRoutines.map((r) => ({ id: r.id, shortLabel: r.shortLabel, metrics: r.benchmarks })),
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
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }, []);

  const handleImportFromUrl = useCallback(async (url: string) => {
    setImportError(null);
    setImporting(true);
    try {
      const rec = await fetchCustomRoutineFromUrl(url);
      await saveCustomRoutine(rec);
      const next = await listCustomRoutines();
      setCustomRoutines(next);
      setTargetId(rec.id);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Live pull failed');
    } finally {
      setImporting(false);
    }
  }, []);

  const importedUrlRef = React.useRef<string | null>(null);
  useEffect(() => {
    const rawUrl = searchParams.get('importUrl');
    if (!rawUrl || importedUrlRef.current === rawUrl) return;
    importedUrlRef.current = rawUrl;
    void handleImportFromUrl(rawUrl).finally(() => {
      if (typeof window !== 'undefined') {
        const cleaned = new URL(window.location.href);
        cleaned.searchParams.delete('importUrl');
        window.history.replaceState({}, '', cleaned.toString());
      }
    });
  }, [searchParams, handleImportFromUrl]);

  const handleDeleteCustom = useCallback(async () => {
    if (!isCustomVersionId(targetId)) return;
    await deleteCustomRoutine(targetId);
    const next = await listCustomRoutines();
    setCustomRoutines(next);
    setTargetId(DEFAULT_TARGET_VERSION_ID);
  }, [targetId]);

  const [sortMode, setSortMode] = useState<BenchmarkSortMode>(() => {
    const s = searchParams.get('sort');
    return isValidSortMode(s) ? s : 'interesting';
  });
  const [category, setCategory] = useState<'all' | BenchmarkCategory>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('pair');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('base', baseId);
    url.searchParams.set('target', targetId);
    url.searchParams.set('sort', sortMode);
    window.history.replaceState({}, '', url.toString());
  }, [baseId, targetId, sortMode]);

  const handleSwap = useCallback(() => {
    setBaseId(targetId);
    setTargetId(baseId);
  }, [baseId, targetId]);

  const baseMeta = useMemo(() => getAnyVersionMeta(baseId, customMetas), [baseId, customMetas]);
  const targetMeta = useMemo(() => getAnyVersionMeta(targetId, customMetas), [targetId, customMetas]);

  const allRows = useMemo(
    () => buildAllComparisons(baseId, targetId, customBenchVersions),
    [baseId, targetId, customBenchVersions]
  );

  const summary = useMemo(() => {
    let better = 0;
    let worse = 0;
    let tie = 0;
    for (const r of allRows) {
      if (r.metric.direction === 'neutral') continue;
      if (r.outcome === 'better') better++;
      else if (r.outcome === 'worse') worse++;
      else tie++;
    }
    const total = Math.max(better + worse + tie, 1);
    return {
      better,
      worse,
      tie,
      total,
      betterPct: (better / total) * 100,
      tiePct: (tie / total) * 100,
      worsePct: (worse / total) * 100,
    };
  }, [allRows]);

  const spotlightRows = useMemo(() => {
    const nonNeutral = allRows.filter((r) => r.metric.direction !== 'neutral');
    const ranked = sortMetricComparisons(nonNeutral, sortMode);
    return ranked.slice(0, 4);
  }, [allRows, sortMode]);

  const filteredRows = useMemo(() => {
    const list = allRows.filter((r) => {
      if (category !== 'all' && r.metric.category !== category) return false;
      if (outcomeFilter !== 'all' && r.outcome !== outcomeFilter) return false;
      return true;
    });
    return sortMetricComparisons(list, sortMode);
  }, [allRows, category, outcomeFilter, sortMode]);

  const matrixMetrics = useMemo(() => {
    const allowed = new Set(filteredRows.map((r) => r.metric.key));
    return BENCHMARK_METRICS.filter((m) => allowed.has(m.key));
  }, [filteredRows]);

  const timetableHref = `/?base=${encodeURIComponent(baseId)}&target=${encodeURIComponent(targetId)}`;

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-900 antialiased transition-colors dark:bg-[#080d1a] dark:text-slate-100">
      {/* Single-Row Sticky Top Bar (fits 375px–1440px without wrapping) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-13 max-w-6xl flex-nowrap items-center justify-between gap-1.5 px-2.5 sm:h-14 sm:gap-2 sm:px-6">
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={timetableHref}
              aria-label="Back to Timetable"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 transition-colors hover:bg-slate-200/80 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs sm:font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Timetable</span>
            </Link>
            <span className="hidden font-mono text-xs font-bold tracking-tight text-slate-900 dark:text-white md:inline">
              Comparison
            </span>
          </div>

          {/* Center: Compact Any-Pair Selector + Swap */}
          <div className="flex min-w-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:gap-1 sm:p-1">
            <label className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-lg py-1 pl-1.5 pr-0.5 transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 sm:gap-1.5 sm:pl-2 sm:pr-1">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 sm:h-2 sm:w-2" />
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value as AnyRoutineVersionId)}
                aria-label="Base routine version"
                className="max-w-[74px] cursor-pointer truncate bg-transparent font-mono text-[11px] font-bold text-slate-900 focus:outline-none dark:text-white sm:max-w-[110px] sm:text-xs"
              >
                {ROUTINE_VERSIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {v.shortLabel}
                  </option>
                ))}
                {customMetas.length > 0 && (
                  <optgroup label="Imported">
                    {customMetas.map((v) => (
                      <option key={v.id} value={v.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {v.shortLabel}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <button
              type="button"
              onClick={handleSwap}
              aria-label={`Swap ${baseMeta.shortLabel} and ${targetMeta.shortLabel}`}
              title={`Swap ${baseMeta.shortLabel} and ${targetMeta.shortLabel}`}
              className="shrink-0 cursor-pointer rounded-lg p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white sm:p-1.5"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <label className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-lg py-1 pl-1.5 pr-0.5 transition-colors hover:bg-blue-50/70 dark:hover:bg-blue-950/30 sm:gap-1.5 sm:pl-2 sm:pr-1">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500 sm:h-2 sm:w-2" />
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value as AnyRoutineVersionId)}
                aria-label="Target routine version"
                className="max-w-[74px] cursor-pointer truncate bg-transparent font-mono text-[11px] font-bold text-slate-900 focus:outline-none dark:text-white sm:max-w-[110px] sm:text-xs"
              >
                {ROUTINE_VERSIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {v.shortLabel}
                  </option>
                ))}
                {customMetas.length > 0 && (
                  <optgroup label="Imported">
                    {customMetas.map((v) => (
                      <option key={v.id} value={v.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {v.shortLabel}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            {isCustomVersionId(targetId) && (
              <button
                type="button"
                onClick={() => void handleDeleteCustom()}
                title="Remove imported routine"
                aria-label="Remove imported routine"
                className="shrink-0 cursor-pointer rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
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
            <button
              type="button"
              disabled={importing}
              onClick={() => void handleImportFromUrl(ROUTINLY_LIVE_COMPARE_URL)}
              aria-label="Pull latest live routine from Routinly"
              title="Pull latest generated routine from routinly.cloud.run"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 font-mono text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60 sm:h-auto sm:w-auto sm:gap-1 sm:px-2.5 sm:py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${importing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Live</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import routine JSON"
              title="Import routine JSON"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-blue-200 bg-blue-50 font-mono text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60 sm:h-auto sm:w-auto sm:gap-1 sm:px-2.5 sm:py-1.5"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{importing ? 'Loading...' : 'Import JSON'}</span>
            </button>
            <Link
              href={timetableHref}
              className="hidden items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 md:inline-flex"
            >
              <span>Open</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <ThemeToggle />
          </div>
        </div>
        {importError && (
          <div className="mx-auto max-w-6xl px-3 pb-2 font-mono text-[11px] text-rose-600 dark:text-rose-400 sm:px-6">
            {importError}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-3 py-5 sm:space-y-6 sm:px-6 sm:py-8">
        {/* Title & Quick Pairs */}
        <section className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="flex items-center gap-2 truncate font-mono text-xl font-bold tracking-tight sm:text-2xl">
              <span className="text-emerald-600 dark:text-emerald-400">{baseMeta.shortLabel}</span>
              <span className="text-slate-300 dark:text-slate-700">vs</span>
              <span className="text-blue-600 dark:text-blue-400">{targetMeta.shortLabel}</span>
            </h1>
            <span className="hidden font-mono text-[11px] text-slate-400 dark:text-slate-500 md:inline">
              Fall 2026 · {allMatrixIds.length} versions
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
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
                  className={`cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-600'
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
                  className={`cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-400 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                  }`}
                >
                  V5.1 → {c.shortLabel}
                </button>
              );
            })}
          </div>
        </section>

        {/* Visual Win / Same / Worse Ratio Bar (Clickable Filter) */}
        <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'better' ? 'all' : 'better')}
                className={`inline-flex cursor-pointer items-center gap-1.5 font-bold transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'better' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-emerald-700 dark:text-emerald-400">{summary.better}</span>
                <span className="font-normal text-slate-500 dark:text-slate-400">better</span>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'tie' ? 'all' : 'tie')}
                className={`inline-flex cursor-pointer items-center gap-1.5 font-bold transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'tie' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="text-slate-700 dark:text-slate-300">{summary.tie}</span>
                <span className="font-normal text-slate-500 dark:text-slate-400">same</span>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'worse' ? 'all' : 'worse')}
                className={`inline-flex cursor-pointer items-center gap-1.5 font-bold transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'worse' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <span className="text-rose-700 dark:text-rose-400">{summary.worse}</span>
                <span className="font-normal text-slate-500 dark:text-slate-400">worse</span>
              </button>
            </div>

            {outcomeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setOutcomeFilter('all')}
                className="cursor-pointer font-mono text-[11px] text-blue-600 hover:underline dark:text-blue-400"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {summary.better > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'better' ? 'all' : 'better')}
                title={`${summary.better} better`}
                style={{ width: `${summary.betterPct}%` }}
                className="h-full cursor-pointer bg-emerald-500 transition-all hover:bg-emerald-400"
              />
            )}
            {summary.tie > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'tie' ? 'all' : 'tie')}
                title={`${summary.tie} same`}
                style={{ width: `${summary.tiePct}%` }}
                className="h-full cursor-pointer bg-slate-300 transition-all hover:bg-slate-400 dark:bg-slate-600"
              />
            )}
            {summary.worse > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'worse' ? 'all' : 'worse')}
                title={`${summary.worse} worse`}
                style={{ width: `${summary.worsePct}%` }}
                className="h-full cursor-pointer bg-rose-500 transition-all hover:bg-rose-400"
              />
            )}
          </div>
        </section>

        {/* 4 Compact Spotlight Cards (no stacked mini-bars) */}
        <section className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {spotlightRows.map((row) => (
            <SpotlightCard
              key={row.metric.key}
              row={row}
              baseLabel={baseMeta.shortLabel}
              targetLabel={targetMeta.shortLabel}
            />
          ))}
        </section>

        {/* Sort + Category + View Toggle Bar */}
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Sort benchmark metrics"
              className="inline-flex flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
            >
              {SORT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortMode(opt.id)}
                    aria-pressed={active}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Comparison layout"
              className="inline-flex shrink-0 items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setViewMode('pair')}
                aria-pressed={viewMode === 'pair'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition-colors ${
                  viewMode === 'pair'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>A vs B</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                aria-pressed={viewMode === 'matrix'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition-colors ${
                  viewMode === 'matrix'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>All {allMatrixIds.length}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORY_KEYS.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  {cat === 'all' ? 'All' : BENCHMARK_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
            <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-slate-400 dark:text-slate-500">
              {filteredRows.length}
            </span>
          </div>
        </section>

        {/* Main Data Surface: Clean Side-by-Side Table (ZERO stacked DualBars) */}
        {viewMode === 'pair' ? (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
            <table className="w-full table-fixed border-collapse text-left md:table-auto">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 font-mono text-[10px] uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-500">
                  <th className="px-3 py-2.5 font-medium sm:px-5">Metric</th>
                  <th className="w-[58px] px-1.5 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 sm:w-auto sm:px-4">
                    {baseMeta.shortLabel}
                  </th>
                  <th className="w-[58px] px-1.5 py-2.5 text-right font-bold text-blue-700 dark:text-blue-400 sm:w-auto sm:px-4">
                    {targetMeta.shortLabel}
                  </th>
                  <th className="hidden px-4 py-2.5 text-center font-medium md:table-cell">
                    Trend
                  </th>
                  <th className="w-[74px] px-2.5 py-2.5 text-right font-medium sm:w-auto sm:px-5">
                    Delta
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center font-mono text-xs text-slate-400 dark:text-slate-500">
                      0 matching metrics
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const badgeCls =
                      row.outcome === 'better'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : row.outcome === 'worse'
                        ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400';

                    return (
                      <tr
                        key={row.metric.key}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900"
                      >
                        <td className="px-3 py-2.5 sm:px-5 sm:py-3">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <MetricLabelWithInfo
                              label={row.metric.label}
                              explanation={row.metric.shortHint}
                              detail={row.metric.detail}
                              direction={row.metric.direction}
                              category={BENCHMARK_CATEGORY_LABELS[row.metric.category]}
                              tradeoffNote={row.metric.tradeoffNote}
                              textClassName="text-[12px] font-semibold leading-snug text-slate-900 dark:text-white sm:text-sm"
                            />
                            {row.metric.direction === 'lower' ? (
                              <ArrowDown className="hidden h-3 w-3 shrink-0 text-slate-400 sm:inline" aria-label="lower is better" />
                            ) : row.metric.direction === 'higher' ? (
                              <ArrowUp className="hidden h-3 w-3 shrink-0 text-slate-400 sm:inline" aria-label="higher is better" />
                            ) : null}
                            <span className="hidden shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-slate-500 dark:bg-slate-800 dark:text-slate-400 lg:inline">
                              {BENCHMARK_CATEGORY_LABELS[row.metric.category]}
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono text-[11px] tabular-nums text-emerald-700/85 dark:text-emerald-400/85 sm:px-4 sm:py-3 sm:text-xs">
                          {formatMetricValue(row.baseVal, row.metric.format)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-2.5 text-right font-mono text-[11px] font-bold tabular-nums text-slate-950 dark:text-white sm:px-4 sm:py-3 sm:text-xs">
                          {formatMetricValue(row.targetVal, row.metric.format)}
                        </td>
                        <td className="hidden px-4 py-2.5 text-center md:table-cell">
                          <Sparkline
                            series={row.series}
                            baseId={baseId}
                            targetId={targetId}
                            direction={row.metric.direction}
                            format={row.metric.format}
                            customMetas={customMetas}
                          />
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right sm:px-5 sm:py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums sm:px-2.5 sm:text-xs ${badgeCls}`}
                          >
                            {row.deltaLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </section>
        ) : (
          /* All Versions Heatmap Matrix View */
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/70">
                    <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-left text-[10px] uppercase tracking-wider text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                      Metric
                    </th>
                    {allMatrixIds.map((vid) => {
                      const m = getAnyVersionMeta(vid, customMetas);
                      const isBase = vid === baseId;
                      const isTarget = vid === targetId;
                      return (
                        <th
                          key={vid}
                          className={`cursor-pointer select-none whitespace-nowrap px-3 py-3 text-right transition-colors hover:bg-slate-200/60 dark:hover:bg-slate-800/60 ${
                            isTarget
                              ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                              : isBase
                              ? 'border-b-2 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                          title="Click: Target B · Shift+Click: Base A"
                          onClick={(e) => {
                            if (e.shiftKey) setBaseId(vid);
                            else setTargetId(vid);
                          }}
                        >
                          <span className="inline-flex items-center gap-1">
                            {(isBase || isTarget) && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isTarget ? 'bg-blue-500' : 'bg-emerald-500'
                                }`}
                              />
                            )}
                            {m.shortLabel}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {matrixMetrics.map((metric) => {
                    const { min, max } = getRowRange(metric.key, customBenchVersions);
                    const hasSpread = max - min > 1e-6;
                    const bestVal = metric.direction === 'lower' ? min : metric.direction === 'higher' ? max : null;
                    const worstVal = metric.direction === 'lower' ? max : metric.direction === 'higher' ? min : null;

                    return (
                      <tr
                        key={metric.key}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900"
                      >
                        <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-2.5 text-left font-sans font-semibold text-slate-900 dark:bg-[#0b1222] dark:text-slate-100">
                          <div className="inline-flex items-center gap-1.5">
                            <span>{metric.label}</span>
                            <MetricInfoPopover
                              title={metric.label}
                              explanation={metric.shortHint}
                              detail={metric.detail}
                              direction={metric.direction}
                              category={BENCHMARK_CATEGORY_LABELS[metric.category]}
                              tradeoffNote={metric.tradeoffNote}
                            />
                          </div>
                        </td>
                        {allMatrixIds.map((vid) => {
                          const val = getBenchmarkValue(vid, metric.key, customBenchVersions);
                          const isBest = hasSpread && bestVal !== null && Math.abs(val - bestVal) < 1e-6;
                          const isWorst = hasSpread && worstVal !== null && Math.abs(val - worstVal) < 1e-6;
                          const isBase = vid === baseId;
                          const isTarget = vid === targetId;

                          let cellTone = 'text-slate-600 dark:text-slate-300';
                          if (isBest) {
                            cellTone = 'bg-emerald-50/90 font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300';
                          } else if (isWorst) {
                            cellTone = 'bg-rose-50/60 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300';
                          }

                          return (
                            <td
                              key={vid}
                              className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${cellTone} ${
                                isTarget
                                  ? 'ring-1 ring-inset ring-blue-400/50'
                                  : isBase
                                  ? 'ring-1 ring-inset ring-emerald-400/50'
                                  : ''
                              }`}
                            >
                              {formatMetricValue(val, metric.format)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
