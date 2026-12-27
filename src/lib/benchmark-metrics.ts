import benchmarksJson from '@/data/benchmarks.json';
import { AnyRoutineVersionId, EVOLUTION_ORDER, isCustomVersionId } from '@/data/version-catalog';

export type BenchmarkCategory =
  | 'hard'
  | 'campus'
  | 'faculty'
  | 'senior'
  | 'students'
  | 'labs';

export type MetricDirection = 'lower' | 'higher' | 'neutral';
export type MetricFormat = 'int' | 'dec1' | 'dec2' | 'pct';
export type BenchmarkSortMode = 'interesting' | 'impactful' | 'negative' | 'least';
export type MetricOutcome = 'better' | 'worse' | 'tie';

export interface CustomBenchmarkVersion {
  id: AnyRoutineVersionId;
  shortLabel: string;
  metrics: Record<string, number>;
}

export interface BenchmarkMetricDef {
  key: string;
  label: string;
  shortHint: string;
  category: BenchmarkCategory;
  direction: MetricDirection;
  format: MetricFormat;
  importance: number;
}

export interface MetricComparisonRow {
  metric: BenchmarkMetricDef;
  baseVal: number;
  targetVal: number;
  rawDiff: number;
  outcome: MetricOutcome;
  signedImpact: number;
  deltaLabel: string;
  interestingScore: number;
  impactfulScore: number;
  series: Array<{ versionId: AnyRoutineVersionId; value: number }>;
}

export const BENCHMARK_CATEGORY_LABELS: Record<BenchmarkCategory, string> = {
  hard: 'Hard',
  campus: 'Campus',
  faculty: 'Faculty',
  senior: 'Senior',
  students: 'Students',
  labs: 'Labs',
};

export const BENCHMARK_METRICS: BenchmarkMetricDef[] = [
  // Hard
  { key: 'hard_errors', label: 'Hard Violations', shortHint: 'verify_schedule.py failures', category: 'hard', direction: 'lower', format: 'int', importance: 10 },
  { key: 'cohorts_le4_pct', label: 'Subsections <=4d', shortHint: '% of 276 subgroups', category: 'hard', direction: 'higher', format: 'pct', importance: 9 },
  { key: 'parent_5d_sections', label: '5-Day Sections', shortHint: 'Parent sections on 5 days', category: 'hard', direction: 'lower', format: 'int', importance: 6 },
  { key: 'events_count', label: 'Scheduled Events', shortHint: 'Total weekly occurrences', category: 'hard', direction: 'neutral', format: 'int', importance: 2 },

  // Campus & Elevators
  { key: 'slot6_total', label: 'Last-Slot (4:00 PM)', shortHint: 'Exact floor = 62', category: 'campus', direction: 'lower', format: 'int', importance: 10 },
  { key: 'slot6_non_fixed_theory', label: 'Late Theory (S6)', shortHint: 'Non-fixed theory at 4 PM', category: 'campus', direction: 'lower', format: 'int', importance: 9 },
  { key: 'kt_person_floors_total', label: 'KT Person-Floors', shortHint: 'Total floors moved / wk', category: 'campus', direction: 'lower', format: 'int', importance: 9 },
  { key: 'kt_elevator_riders_ge2_total', label: 'Elevator Riders', shortHint: '>=2 flr or G1 trips', category: 'campus', direction: 'lower', format: 'int', importance: 8 },
  { key: 'kt_elevator_peak_directional_surge', label: 'Peak Elevator Surge', shortHint: 'Worst single-slot rush', category: 'campus', direction: 'lower', format: 'int', importance: 8 },
  { key: 'kt_total_jumps_3plus', label: 'KT 3+ Floor Jumps', shortHint: 'Students + faculty combined', category: 'campus', direction: 'lower', format: 'int', importance: 8 },
  { key: 'kt_same_room_b2b_students', label: 'Student Same-Room B2B', shortHint: 'Zero-walk KT transitions', category: 'campus', direction: 'higher', format: 'int', importance: 7 },
  { key: 'offpeak_active_floors_s6', label: 'S6 Active AC Floors', shortHint: 'Floors cooled at 4 PM', category: 'campus', direction: 'lower', format: 'int', importance: 7 },
  { key: 'kt5_theory_overflow_count', label: 'KT5 Theory Overflow', shortHint: 'Theory in KT-5xx labs', category: 'campus', direction: 'lower', format: 'int', importance: 6 },
  { key: 'zero_spare_room_events', label: 'Zero-Spare Peak', shortHint: 'Events w/ 0 backup rooms', category: 'campus', direction: 'lower', format: 'int', importance: 6 },

  // Faculty
  { key: 'days_ge3_consec', label: '>=3 Consec Slots', shortHint: 'Faculty fatigue days', category: 'faculty', direction: 'lower', format: 'int', importance: 10 },
  { key: 'days_ge4_consec', label: '>=4 Consec Slots', shortHint: 'Extreme burnout days', category: 'faculty', direction: 'lower', format: 'int', importance: 9 },
  { key: 'no_lunch_days', label: 'Faculty No-Lunch', shortHint: 'Both S3 & S4 busy', category: 'faculty', direction: 'lower', format: 'int', importance: 10 },
  { key: 'labs_cross_lunch', label: 'Cross-Lunch Labs', shortHint: 'Labs spanning 11:30-2:30', category: 'faculty', direction: 'lower', format: 'int', importance: 8 },
  { key: 'span6_days', label: 'Faculty Span-6', shortHint: '8:30 AM to 5:30 PM days', category: 'faculty', direction: 'lower', format: 'int', importance: 8 },
  { key: 'clopenings', label: 'Faculty Clopenings', shortHint: 'S6 followed by S1 next day', category: 'faculty', direction: 'lower', format: 'int', importance: 7 },
  { key: 'non_lunch_gaps', label: 'Faculty Idle Gaps', shortHint: 'Non-lunch wait slots', category: 'faculty', direction: 'lower', format: 'int', importance: 7 },
  { key: 'same_course_b2b_pct', label: 'Same-Course B2B', shortHint: '% back-to-back prep reuse', category: 'faculty', direction: 'higher', format: 'pct', importance: 7 },
  { key: 'pct_1_room_days', label: '1-Room Teacher Days', shortHint: 'Zero room switches / day', category: 'faculty', direction: 'higher', format: 'pct', importance: 7 },
  { key: 'avg_theory_rooms_week', label: 'Avg Rooms / Wk', shortHint: 'Theory rooms per teacher', category: 'faculty', direction: 'lower', format: 'dec2', importance: 6 },
  { key: 'teachers_5_days', label: '5-Day Teachers', shortHint: 'Active 5 days/wk', category: 'faculty', direction: 'lower', format: 'int', importance: 8 },
  { key: 'kt_jumps_3plus', label: 'Faculty 3+ Jumps', shortHint: 'KT jumps >=3 floors', category: 'faculty', direction: 'lower', format: 'int', importance: 7 },

  // Senior (Priority)
  { key: 'pri_5d', label: 'Senior 5-Day', shortHint: 'Priority faculty >=5 days', category: 'senior', direction: 'lower', format: 'int', importance: 9 },
  { key: 'pri_ge3_consec', label: 'Senior >=3 Consec', shortHint: 'Priority fatigue days', category: 'senior', direction: 'lower', format: 'int', importance: 9 },
  { key: 'pri_no_lunch', label: 'Senior No-Lunch', shortHint: 'Priority missed lunch', category: 'senior', direction: 'lower', format: 'int', importance: 9 },
  { key: 'pri_slot6', label: 'Senior Late (S6)', shortHint: '4:00 PM priority classes', category: 'senior', direction: 'lower', format: 'int', importance: 8 },
  { key: 'pri_1room_pct', label: 'Senior 1-Room Days', shortHint: 'Priority single-room %', category: 'senior', direction: 'higher', format: 'pct', importance: 8 },
  { key: 'pri_kt_jumps_3plus', label: 'Senior 3+ Jumps', shortHint: 'Priority KT floor jumps', category: 'senior', direction: 'lower', format: 'int', importance: 7 },

  // Students
  { key: 'cohort_active_days_total', label: 'Active Cohort-Days', shortHint: 'Sum of subgroup days/wk', category: 'students', direction: 'lower', format: 'int', importance: 8 },
  { key: 'cohort_single_event_days', label: '1-Event Days', shortHint: 'Single class/lab commutes', category: 'students', direction: 'lower', format: 'int', importance: 8 },
  { key: 'cohort_span6_days', label: 'Student Span-6', shortHint: '8:30 AM to 5:30 PM days', category: 'students', direction: 'lower', format: 'int', importance: 8 },
  { key: 'cohort_clopenings', label: 'Student Clopenings', shortHint: 'S6 -> S1 next morning', category: 'students', direction: 'lower', format: 'int', importance: 7 },
  { key: 'cohort_no_lunch_days', label: 'Student No-Lunch', shortHint: 'Both S3 & S4 busy', category: 'students', direction: 'lower', format: 'int', importance: 8 },
  { key: 'cohort_4slot_marathon_days', label: '4-Slot Marathons', shortHint: '6-hour continuous days', category: 'students', direction: 'lower', format: 'int', importance: 8 },
  { key: 'cohort_non_lunch_gap_days', label: 'Awkward Gap Days', shortHint: 'Non-lunch wait days', category: 'students', direction: 'lower', format: 'int', importance: 7 },
  { key: 'cohort_gaps_total', label: 'Total Cohort Gaps', shortHint: 'All idle student slots', category: 'students', direction: 'lower', format: 'int', importance: 7 },
  { key: 'section_daily_room_hops', label: 'Section Room Hops', shortHint: 'Room switches per day', category: 'students', direction: 'lower', format: 'int', importance: 6 },

  // Labs & Balance
  { key: 'sandwich_total', label: 'Lab Sandwiches', shortHint: 'C1-Theory-C2 blocks', category: 'labs', direction: 'higher', format: 'int', importance: 9 },
  { key: 'pct_same_day', label: 'Split-Lab Same Day', shortHint: '% C1 & C2 paired', category: 'labs', direction: 'higher', format: 'pct', importance: 7 },
  { key: 'pct_same_room', label: 'Split-Lab Same Room', shortHint: '% C1 & C2 shared room', category: 'labs', direction: 'higher', format: 'pct', importance: 6 },
  { key: 'c1_c2_asymmetry_days', label: 'C1/C2 Day Asymmetry', shortHint: 'Unequal active days', category: 'labs', direction: 'lower', format: 'int', importance: 7 },
  { key: 'lab_course_room_b2b_reuse_pct', label: 'Lab Bench Reuse', shortHint: '% B2B same lab room', category: 'labs', direction: 'higher', format: 'pct', importance: 6 },
  { key: 'weekday_load_std', label: 'Weekday Load Std', shortHint: 'Lower = even campus days', category: 'labs', direction: 'lower', format: 'dec1', importance: 7 },
  { key: 'retake_adjacent_batch_collisions', label: 'Retake Collisions', shortHint: 'Adjacent batch overlaps', category: 'labs', direction: 'lower', format: 'int', importance: 6 },
];

type VersionsBenchMap = Record<string, Record<string, number>>;
const BENCHMARK_DATA = (benchmarksJson as { versions: VersionsBenchMap }).versions;

export function getBenchmarkValue(
  versionId: AnyRoutineVersionId,
  key: string,
  customVersions?: CustomBenchmarkVersion[]
): number {
  if (isCustomVersionId(versionId)) {
    const found = customVersions?.find((c) => c.id === versionId);
    return found?.metrics?.[key] ?? 0;
  }
  return BENCHMARK_DATA[versionId]?.[key] ?? 0;
}

export function formatMetricValue(value: number, format: MetricFormat): string {
  if (!Number.isFinite(value)) return '—';
  switch (format) {
    case 'pct':
      return `${value.toFixed(1)}%`;
    case 'dec1':
      return value.toFixed(1);
    case 'dec2':
      return value.toFixed(2);
    case 'int':
    default:
      return Math.round(value).toLocaleString('en-US');
  }
}

export function formatDeltaLabel(
  metric: BenchmarkMetricDef,
  baseVal: number,
  targetVal: number
): string {
  const diff = targetVal - baseVal;
  if (Math.abs(diff) < 1e-6) return '0%';

  if (metric.format === 'pct') {
    return `${diff > 0 ? '+' : ''}${diff.toFixed(1)}pp`;
  }
  if (targetVal === 0 && baseVal > 0) return '→ 0';
  if (baseVal === 0 && targetVal > 0) return `+${formatMetricValue(targetVal, metric.format)}`;
  if (baseVal > 0 && targetVal / baseVal >= 2.2) return `${(targetVal / baseVal).toFixed(1)}×`;

  const pct = (diff / Math.abs(baseVal)) * 100;
  if (Math.abs(pct) > 999) {
    return `${diff > 0 ? '+' : ''}${formatMetricValue(diff, metric.format)}`;
  }
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

export function computeMetricComparison(
  metric: BenchmarkMetricDef,
  baseId: AnyRoutineVersionId,
  targetId: AnyRoutineVersionId,
  customVersions?: CustomBenchmarkVersion[]
): MetricComparisonRow {
  const baseVal = getBenchmarkValue(baseId, metric.key, customVersions);
  const targetVal = getBenchmarkValue(targetId, metric.key, customVersions);
  const rawDiff = targetVal - baseVal;

  const denom = Math.max(Math.abs(baseVal), Math.abs(targetVal), 1);
  const normDelta = rawDiff / denom;

  let outcome: MetricOutcome = 'tie';
  let signedImpact = 0;

  if (Math.abs(rawDiff) >= 1e-6 && metric.direction !== 'neutral') {
    if (metric.direction === 'lower') {
      signedImpact = -normDelta;
      outcome = rawDiff < 0 ? 'better' : 'worse';
    } else {
      signedImpact = normDelta;
      outcome = rawDiff > 0 ? 'better' : 'worse';
    }
  }

  signedImpact = Math.max(-1, Math.min(1, signedImpact));

  const allIds: AnyRoutineVersionId[] = [
    ...EVOLUTION_ORDER,
    ...(customVersions?.map((c) => c.id) || []),
  ];
  const series = allIds.map((vid) => ({
    versionId: vid,
    value: getBenchmarkValue(vid, metric.key, customVersions),
  }));

  return {
    metric,
    baseVal,
    targetVal,
    rawDiff,
    outcome,
    signedImpact,
    deltaLabel: formatDeltaLabel(metric, baseVal, targetVal),
    interestingScore: Math.abs(signedImpact) * metric.importance,
    impactfulScore: signedImpact * (0.6 + 0.04 * metric.importance),
    series,
  };
}

export function buildAllComparisons(
  baseId: AnyRoutineVersionId,
  targetId: AnyRoutineVersionId,
  customVersions?: CustomBenchmarkVersion[]
): MetricComparisonRow[] {
  return BENCHMARK_METRICS.map((m) =>
    computeMetricComparison(m, baseId, targetId, customVersions)
  );
}

export function sortMetricComparisons(
  rows: MetricComparisonRow[],
  sortMode: BenchmarkSortMode
): MetricComparisonRow[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    switch (sortMode) {
      case 'interesting': {
        const diff = b.interestingScore - a.interestingScore;
        if (Math.abs(diff) > 1e-6) return diff;
        return b.signedImpact - a.signedImpact;
      }
      case 'impactful': {
        const diff = b.impactfulScore - a.impactfulScore;
        if (Math.abs(diff) > 1e-6) return diff;
        return b.metric.importance - a.metric.importance;
      }
      case 'negative': {
        const diff = a.signedImpact - b.signedImpact;
        if (Math.abs(diff) > 1e-6) return diff;
        return b.metric.importance - a.metric.importance;
      }
      case 'least': {
        const diff = Math.abs(a.signedImpact) - Math.abs(b.signedImpact);
        if (Math.abs(diff) > 1e-6) return diff;
        return a.metric.importance - b.metric.importance;
      }
      default:
        return 0;
    }
  });
  return copy;
}

export function getRowRange(
  key: string,
  customVersions?: CustomBenchmarkVersion[]
): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  const allIds: AnyRoutineVersionId[] = [
    ...EVOLUTION_ORDER,
    ...(customVersions?.map((c) => c.id) || []),
  ];
  for (const vid of allIds) {
    const val = getBenchmarkValue(vid, key, customVersions);
    if (val < min) min = val;
    if (val > max) max = val;
  }
  return { min, max };
}
