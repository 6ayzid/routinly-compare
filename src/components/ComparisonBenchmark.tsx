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
  Sparkles,
  TrendingUp,
  TrendingDown,
  Equal,
  LayoutGrid,
  AlignLeft,
  Upload,
  Trash2,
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
  customRecordToMeta,
  deleteCustomRoutine,
  listCustomRoutines,
  parseCustomRoutineFile,
  saveCustomRoutine,
} from '@/lib/custom-routine';
import { ThemeToggle } from '@/components/ThemeToggle';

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
  { base: 'official-v5.1', target: 'v2.0', label: 'V5.1 → v2.0' },
  { base: 'v1.9', target: 'v2.0', label: 'v1.9 → v2.0' },
  { base: 'v1.8', target: 'v2.0', label: 'v1.8 → v2.0' },
  { base: 'v1.7', target: 'v2.0', label: 'v1.7 → v2.0' },
  { base: 'v1.5', target: 'v2.0', label: 'v1.5 → v2.0' },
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
  const width = 112;
  const height = 28;
  const padX = 6;
  const padY = 5;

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
      className="h-7 w-[112px] shrink-0 overflow-visible"
      aria-label={`7-version trend ${goodHint}`}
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
        const r = isTarget ? 3.5 : isBase ? 3 : 1.7;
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
            strokeWidth={isBase || isTarget ? 1.4 : 0}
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

function DualBar({
  baseVal,
  targetVal,
  format,
  baseLabel,
  targetLabel,
}: {
  baseVal: number;
  targetVal: number;
  format: 'int' | 'dec1' | 'dec2' | 'pct';
  baseLabel: string;
  targetLabel: string;
}) {
  const max = Math.max(Math.abs(baseVal), Math.abs(targetVal), 0.0001);
  const basePct = baseVal === 0 ? 0 : Math.max(2.5, (Math.abs(baseVal) / max) * 100);
  const targetPct = targetVal === 0 ? 0 : Math.max(2.5, (Math.abs(targetVal) / max) * 100);

  return (
    <div className="flex flex-col gap-1 min-w-0 w-full">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-12 shrink-0 font-mono text-[10px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
          {baseLabel}
        </span>
        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${basePct}%` }}
          />
        </div>
        <span className="w-14 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {formatMetricValue(baseVal, format)}
        </span>
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-12 shrink-0 font-mono text-[10px] font-bold text-blue-700/90 dark:text-blue-400/90 truncate">
          {targetLabel}
        </span>
        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-500 transition-all duration-300"
            style={{ width: `${targetPct}%` }}
          />
        </div>
        <span className="w-14 shrink-0 text-right font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-white">
          {formatMetricValue(targetVal, format)}
        </span>
      </div>
    </div>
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
  const max = Math.max(Math.abs(row.baseVal), Math.abs(row.targetVal), 0.0001);
  const basePct = row.baseVal === 0 ? 0 : Math.max(4, (Math.abs(row.baseVal) / max) * 100);
  const targetPct = row.targetVal === 0 ? 0 : Math.max(4, (Math.abs(row.targetVal) / max) * 100);

  const deltaColor =
    row.outcome === 'better'
      ? 'text-emerald-600 dark:text-emerald-400'
      : row.outcome === 'worse'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <div
      title={row.metric.shortHint}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          {row.metric.label}
        </span>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
          {BENCHMARK_CATEGORY_LABELS[row.metric.category]}
        </span>
      </div>

      <div className={`mt-2 text-3xl sm:text-4xl font-bold tracking-tight font-mono tabular-nums ${deltaColor}`}>
        {row.deltaLabel}
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${basePct}%` }} />
          </div>
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-blue-500 transition-all duration-300" style={{ width: `${targetPct}%` }} />
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">
            {baseLabel} {formatMetricValue(row.baseVal, row.metric.format)}
          </span>
          <span className="text-slate-300 dark:text-slate-700">→</span>
          <span className="font-bold text-blue-700 dark:text-blue-400">
            {targetLabel} {formatMetricValue(row.targetVal, row.metric.format)}
          </span>
        </div>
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

  // Keep URL shareable without triggering full Next.js route remounts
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
    const ranked = sortMetricComparisons(
      nonNeutral,
      sortMode === 'negative' ? 'negative' : sortMode === 'least' ? 'least' : sortMode
    );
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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-slate-100 antialiased transition-colors">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-2 max-w-6xl px-3 sm:px-6 py-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={timetableHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 hover:bg-slate-200/80 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Timetable</span>
            </Link>
            <span className="hidden md:inline font-mono text-xs font-bold tracking-tight text-slate-900 dark:text-white">
              Comparison
            </span>
          </div>

          {/* Center: Any-Pair Selector + Swap */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs">
            <label className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value as AnyRoutineVersionId)}
                aria-label="Base routine version"
                className="bg-transparent text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {ROUTINE_VERSIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {v.label}
                  </option>
                ))}
                {customMetas.length > 0 && (
                  <optgroup label="Imported">
                    {customMetas.map((v) => (
                      <option key={v.id} value={v.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {v.label}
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
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <label className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-lg hover:bg-blue-50/70 dark:hover:bg-blue-950/30 transition-colors cursor-pointer">
              <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value as AnyRoutineVersionId)}
                aria-label="Target routine version"
                className="bg-transparent text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {ROUTINE_VERSIONS.map((v) => (
                  <option key={v.id} value={v.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {v.label}
                  </option>
                ))}
                {customMetas.length > 0 && (
                  <optgroup label="Imported">
                    {customMetas.map((v) => (
                      <option key={v.id} value={v.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {v.label}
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
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-2.5 py-1.5 text-xs font-mono font-semibold text-blue-700 dark:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{importing ? 'Loading...' : 'Import JSON'}</span>
            </button>
            <Link
              href={timetableHref}
              className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <span>Open</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <ThemeToggle />
          </div>
        </div>
        {importError && (
          <div className="mx-auto max-w-6xl px-3 sm:px-6 pb-2 text-[11px] font-mono text-rose-600 dark:text-rose-400">
            {importError}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Compact Title & Quick Pairs */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-mono flex items-center gap-2 truncate">
              <span className="text-emerald-600 dark:text-emerald-400">{baseMeta.shortLabel}</span>
              <span className="text-slate-300 dark:text-slate-700">vs</span>
              <span className="text-blue-600 dark:text-blue-400">{targetMeta.shortLabel}</span>
            </h1>
            <span className="hidden md:inline text-[11px] font-mono text-slate-400 dark:text-slate-500">
              Fall 2026 · {allMatrixIds.length} versions
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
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
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800 dark:hover:border-slate-600'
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
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-blue-50 text-blue-700 border-blue-200 hover:border-blue-400 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                  }`}
                >
                  V5.1 → {c.shortLabel}
                </button>
              );
            })}
          </div>
        </section>

        {/* Visual Win / Same / Worse Ratio Bar (Clickable Filter) */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'better' ? 'all' : 'better')}
                className={`inline-flex items-center gap-1.5 font-bold cursor-pointer transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'better' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-emerald-700 dark:text-emerald-400">{summary.better}</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">better</span>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'tie' ? 'all' : 'tie')}
                className={`inline-flex items-center gap-1.5 font-bold cursor-pointer transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'tie' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span className="text-slate-700 dark:text-slate-300">{summary.tie}</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">same</span>
              </button>

              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'worse' ? 'all' : 'worse')}
                className={`inline-flex items-center gap-1.5 font-bold cursor-pointer transition-opacity ${
                  outcomeFilter !== 'all' && outcomeFilter !== 'worse' ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <span className="text-rose-700 dark:text-rose-400">{summary.worse}</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">worse</span>
              </button>
            </div>

            {outcomeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setOutcomeFilter('all')}
                className="text-[11px] font-mono text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 gap-[2px]">
            {summary.better > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'better' ? 'all' : 'better')}
                title={`${summary.better} better`}
                style={{ width: `${summary.betterPct}%` }}
                className="h-full bg-emerald-500 hover:bg-emerald-400 transition-all cursor-pointer"
              />
            )}
            {summary.tie > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'tie' ? 'all' : 'tie')}
                title={`${summary.tie} same`}
                style={{ width: `${summary.tiePct}%` }}
                className="h-full bg-slate-300 dark:bg-slate-600 hover:bg-slate-400 transition-all cursor-pointer"
              />
            )}
            {summary.worse > 0 && (
              <button
                type="button"
                onClick={() => setOutcomeFilter(outcomeFilter === 'worse' ? 'all' : 'worse')}
                title={`${summary.worse} worse`}
                style={{ width: `${summary.worsePct}%` }}
                className="h-full bg-rose-500 hover:bg-rose-400 transition-all cursor-pointer"
              />
            )}
          </div>
        </section>

        {/* 4 Dynamic Big-Number Spotlight Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* 4 Sort Pills */}
            <div
              role="group"
              aria-label="Sort benchmark metrics"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs"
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* A vs B / All 7 Matrix Toggle */}
            <div
              role="group"
              aria-label="Comparison layout"
              className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs"
            >
              <button
                type="button"
                onClick={() => setViewMode('pair')}
                aria-pressed={viewMode === 'pair'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                  viewMode === 'pair'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <AlignLeft className="h-3.5 w-3.5" />
                <span>A vs B</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                aria-pressed={viewMode === 'matrix'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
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

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_KEYS.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800 dark:hover:border-slate-600'
                  }`}
                >
                  {cat === 'all' ? 'All' : BENCHMARK_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
            <span className="ml-auto pl-2 font-mono text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
              {filteredRows.length}
            </span>
          </div>
        </section>

        {/* Main Data Surface */}
        {viewMode === 'pair' ? (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
            {/* Header Row */}
            <div className="hidden md:grid grid-cols-[minmax(180px,1.2fr)_minmax(220px,1.6fr)_120px_110px] items-center gap-4 px-5 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <span>Metric</span>
              <span>
                <span className="text-emerald-600 dark:text-emerald-400">{baseMeta.shortLabel}</span>
                {' / '}
                <span className="text-blue-600 dark:text-blue-400">{targetMeta.shortLabel}</span>
              </span>
              <span className="text-center">V5.1 → v2.0</span>
              <span className="text-right">Delta</span>
            </div>

            {filteredRows.length === 0 ? (
              <div className="py-12 text-center font-mono text-xs text-slate-400 dark:text-slate-500">
                0 matching metrics
              </div>
            ) : (
              filteredRows.map((row) => {
                const badgeCls =
                  row.outcome === 'better'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                    : row.outcome === 'worse'
                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
                    : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';

                const impactPct = Math.round(Math.abs(row.signedImpact) * 100);
                const impactColor =
                  row.outcome === 'better'
                    ? 'bg-emerald-500'
                    : row.outcome === 'worse'
                    ? 'bg-rose-500'
                    : 'bg-slate-300 dark:bg-slate-700';

                return (
                  <div
                    key={row.metric.key}
                    title={row.metric.shortHint}
                    className="grid grid-cols-1 md:grid-cols-[minmax(180px,1.2fr)_minmax(220px,1.6fr)_120px_110px] items-center gap-3 md:gap-4 px-4 sm:px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-900 transition-colors"
                  >
                    {/* Label + micro tag + direction */}
                    <div className="flex items-center justify-between md:justify-start gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {row.metric.label}
                          </span>
                          {row.metric.direction === 'lower' ? (
                            <ArrowDown className="h-3 w-3 text-slate-400 shrink-0" aria-label="lower is better" />
                          ) : row.metric.direction === 'higher' ? (
                            <ArrowUp className="h-3 w-3 text-slate-400 shrink-0" aria-label="higher is better" />
                          ) : null}
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {BENCHMARK_CATEGORY_LABELS[row.metric.category]}
                        </span>
                      </div>

                      {/* Mobile Delta Pill */}
                      <span
                        className={`md:hidden inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[11px] font-bold tabular-nums shrink-0 ${badgeCls}`}
                      >
                        {row.deltaLabel}
                      </span>
                    </div>

                    {/* Dual Proportional Bars */}
                    <DualBar
                      baseVal={row.baseVal}
                      targetVal={row.targetVal}
                      format={row.metric.format}
                      baseLabel={baseMeta.shortLabel}
                      targetLabel={targetMeta.shortLabel}
                    />

                    {/* 7-Version Sparkline */}
                    <div className="hidden md:flex items-center justify-center">
                      <Sparkline
                        series={row.series}
                        baseId={baseId}
                        targetId={targetId}
                        direction={row.metric.direction}
                        format={row.metric.format}
                        customMetas={customMetas}
                      />
                    </div>

                    {/* Delta Badge + Impact Bar */}
                    <div className="hidden md:flex flex-col items-end gap-1.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-xs font-bold tabular-nums ${badgeCls}`}
                      >
                        {row.deltaLabel}
                      </span>
                      <div className="w-16 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${impactColor} transition-all duration-300`}
                          style={{ width: `${Math.max(impactPct, 4)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        ) : (
          /* All 7 Heatmap Matrix View */
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70">
                    <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-left text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Metric
                    </th>
                    {allMatrixIds.map((vid) => {
                      const m = getAnyVersionMeta(vid, customMetas);
                      const isBase = vid === baseId;
                      const isTarget = vid === targetId;
                      return (
                        <th
                          key={vid}
                          className={`px-3 py-3 text-right whitespace-nowrap cursor-pointer select-none transition-colors hover:bg-slate-200/60 dark:hover:bg-slate-800/60 ${
                            isTarget
                              ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500'
                              : isBase
                              ? 'text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500'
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
                        title={metric.shortHint}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-[#0b1222] px-4 py-2.5 text-left font-sans font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {metric.label}
                        </td>
                        {allMatrixIds.map((vid) => {
                          const val = getBenchmarkValue(vid, metric.key, customBenchVersions);
                          const isBest = hasSpread && bestVal !== null && Math.abs(val - bestVal) < 1e-6;
                          const isWorst = hasSpread && worstVal !== null && Math.abs(val - worstVal) < 1e-6;
                          const isBase = vid === baseId;
                          const isTarget = vid === targetId;

                          let cellTone = 'text-slate-600 dark:text-slate-300';
                          if (isBest) {
                            cellTone = 'bg-emerald-50/90 text-emerald-800 font-bold dark:bg-emerald-950/50 dark:text-emerald-300';
                          } else if (isWorst) {
                            cellTone = 'bg-rose-50/60 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300';
                          }

                          return (
                            <td
                              key={vid}
                              className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${cellTone} ${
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
