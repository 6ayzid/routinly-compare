import benchmarksJson from '@/data/benchmarks.json';
import { AnyRoutineVersionId, EVOLUTION_ORDER, isCustomVersionId } from '@/data/version-catalog';

export type BenchmarkCategory =
  | 'hard'
  | 'campus'
  | 'faculty'
  | 'senior'
  | 'students'
  | 'labs';

export type MetricGroupId =
  | 'rules'
  | 'faculty'
  | 'students'
  | 'labs'
  | 'campus';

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
  detail?: string;
  category: BenchmarkCategory;
  group: MetricGroupId;
  direction: MetricDirection;
  format: MetricFormat;
  importance: number;
  tradeoffNote?: string;
}

export interface MetricGroupDef {
  id: MetricGroupId;
  title: string;
  subtitle: string;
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
  hard: 'Hard rules',
  campus: 'Campus & elevators',
  faculty: 'Faculty',
  senior: 'Senior faculty',
  students: 'Students',
  labs: 'Split labs & equity',
};

export const METRIC_GROUPS: MetricGroupDef[] = [
  {
    id: 'rules',
    title: 'Schedule Safety & Hard Rules',
    subtitle: 'Clashes, weekly coverage, and the 4-day student cohort limit',
  },
  {
    id: 'faculty',
    title: 'Faculty Workload & Senior Protection',
    subtitle: 'Burnout, lunch breaks, working days, and senior faculty safeguards',
  },
  {
    id: 'students',
    title: 'Student Daily Experience',
    subtitle: 'Campus days, idle waits, lunch breaks, room movement, and fatigue',
  },
  {
    id: 'labs',
    title: 'Split-Lab Pairing & Fairness',
    subtitle: 'C1/C2 coordination, lab sandwiches, bench reuse, and weekday balance',
  },
  {
    id: 'campus',
    title: 'Campus, Elevators & 4:00 PM Floor',
    subtitle: 'Late-slot clearing, KT vertical traffic, lobby peaks, and room slack',
  },
];

export const BENCHMARK_METRICS: BenchmarkMetricDef[] = [
  // 1. Rules & Compliance
  {
    key: 'hard_errors',
    label: 'Schedule rule clashes',
    shortHint: 'Room, teacher, lab-pool, capacity, or transit violations checked by verifier',
    detail: 'Any non-zero value means a physically impossible or policy-breaking schedule, such as double-booked rooms or missing cross-campus travel gaps.',
    category: 'hard',
    group: 'rules',
    direction: 'lower',
    format: 'int',
    importance: 10,
  },
  {
    key: 'cohorts_le4_pct',
    label: 'Subsections on ≤4 days/week',
    shortHint: 'Share of 276 lab subgroups avoiding a 5-day campus week',
    detail: 'Reaching 100% ensures every individual student subgroup has at least two full days off besides Friday for study, rest, or commutes.',
    category: 'hard',
    group: 'rules',
    direction: 'higher',
    format: 'pct',
    importance: 9,
  },
  {
    key: 'parent_5d_sections',
    label: 'Parent sections spanning 5 days',
    shortHint: 'Sections whose combined C1 + C2 timetable still touches 5 days',
    detail: 'Even when each subgroup attends ≤4 days, a 5-day union means C1 and C2 visit campus on different days and share less common time.',
    category: 'hard',
    group: 'rules',
    direction: 'lower',
    format: 'int',
    importance: 6,
  },
  {
    key: 'events_count',
    label: 'Weekly class events',
    shortHint: 'Total scheduled theory and lab occurrences across the department',
    detail: 'Tracks full curriculum completeness rather than optimization quality; drops typically signal accidentally omitted or mislabeled classes.',
    category: 'hard',
    group: 'rules',
    direction: 'neutral',
    format: 'int',
    importance: 2,
  },

  // 2. Faculty Workload
  {
    key: 'teachers_5_days',
    label: 'Teachers working 5 days/week',
    shortHint: 'Real faculty scheduled on 5 of the 6 teaching days',
    detail: 'Consolidating teaching into 4 days or fewer protects dedicated research, grading, and advising time without extra weekly commutes.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'days_ge3_consec',
    label: '3+ back-to-back teaching slots',
    shortHint: 'Teacher-days with 4.5+ continuous hours without a break',
    detail: 'Three or more uninterrupted 90-minute sessions cause noticeable vocal fatigue and leave no window to reset between classes.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 10,
  },
  {
    key: 'days_ge4_consec',
    label: '4+ back-to-back teaching slots',
    shortHint: 'Teacher-days with 6+ continuous hours without a break',
    detail: 'Six straight hours of lecturing or lab supervision is severely draining and sharply reduces teaching energy in later slots.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'no_lunch_days',
    label: 'Teachers missing lunch break',
    shortHint: 'Teacher-days booked across both 11:30 AM and 1:00 PM slots',
    detail: 'Keeping at least one midday slot free gives faculty a real break for lunch, prayer, and rest before afternoon sessions.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 10,
  },
  {
    key: 'labs_cross_lunch',
    label: 'Labs crossing the lunch window',
    shortHint: '3-hour labs running from 11:30 AM through 2:30 PM',
    detail: 'Midday 3-hour labs occupy both lunch slots at once, blocking meal and prayer breaks for both the instructor and students.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'span6_days',
    label: 'Full-day teacher spans',
    shortHint: 'Teacher-days stretching from 8:30 AM all the way to 5:30 PM',
    detail: 'A 9-hour campus day stretches faculty across both peak rush hours even when total teaching load is light.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'clopenings',
    label: 'Late-to-early turnarounds',
    shortHint: 'Teachers ending at 5:30 PM and starting at 8:30 AM the next day',
    detail: 'Finishing late and returning for the first morning slot shrinks overnight recovery, especially for faculty with long commutes.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'non_lunch_gaps',
    label: 'Faculty idle gaps (non-lunch)',
    shortHint: 'Unwanted waiting slots outside the 11:30 AM–2:30 PM lunch break',
    detail: 'Isolated empty morning or afternoon slots fragment the workday into dead waits instead of usable uninterrupted blocks.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'same_course_b2b_pct',
    label: 'Same-course back-to-back teaching',
    shortHint: 'Share of consecutive teacher classes reusing the same lecture prep',
    detail: 'Teaching two sections of the same course in a row reduces mental context-switching and streamlines slide and board setup.',
    category: 'faculty',
    group: 'faculty',
    direction: 'higher',
    format: 'pct',
    importance: 7,
  },
  {
    key: 'pct_1_room_days',
    label: 'Single-room teacher-days',
    shortHint: 'Share of teaching days where faculty never change rooms',
    detail: 'Staying in one classroom eliminates packing up laptops, markers, and gear between consecutive lectures.',
    category: 'faculty',
    group: 'faculty',
    direction: 'higher',
    format: 'pct',
    importance: 7,
  },
  {
    key: 'avg_theory_rooms_week',
    label: 'Avg theory rooms per teacher/week',
    shortHint: 'Distinct classrooms visited weekly for theory lectures',
    detail: 'A smaller set of regular rooms builds familiarity with AV equipment and cuts hallway transitions throughout the week.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'dec2',
    importance: 6,
  },
  {
    key: 'kt_jumps_3plus',
    label: 'Faculty 3+ floor jumps',
    shortHint: 'Back-to-back KT classes separated by 3 or more floors',
    detail: 'Large vertical jumps force reliance on crowded Knowledge Tower elevators during tight transitions between lectures.',
    category: 'faculty',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },

  // 2b. Senior / Priority Faculty (same group, distinct category)
  {
    key: 'pri_5d',
    label: 'Senior faculty on 5 days/week',
    shortHint: 'Priority faculty scheduled across 5 teaching days',
    detail: 'Senior faculty carry extra thesis, administrative, and committee duties, so limiting teaching days preserves essential leadership time.',
    category: 'senior',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'pri_ge3_consec',
    label: 'Senior 3+ back-to-back days',
    shortHint: 'Priority faculty-days with 4.5+ hours straight',
    detail: 'Avoiding marathon lecture streaks reduces burnout and improves pacing across demanding senior teaching loads.',
    category: 'senior',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'pri_no_lunch',
    label: 'Senior faculty missing lunch',
    shortHint: 'Priority faculty-days booked across both 11:30 AM and 1:00 PM',
    detail: 'Guarantees senior faculty a protected midday pause for lunch, prayer, and meetings.',
    category: 'senior',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'pri_slot6',
    label: 'Senior 4:00 PM classes',
    shortHint: 'Priority faculty assigned to the late 4:00–5:30 PM slot (2 are fixed)',
    detail: 'Keeps senior faculty out of the final late-afternoon slot except where published retake or fixed classes require it.',
    category: 'senior',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'pri_1room_pct',
    label: 'Senior single-room days',
    shortHint: 'Share of priority faculty-days staying in one classroom',
    detail: 'Higher values mean less walking and fewer equipment setups between classes for priority faculty.',
    category: 'senior',
    group: 'faculty',
    direction: 'higher',
    format: 'pct',
    importance: 8,
  },
  {
    key: 'pri_kt_jumps_3plus',
    label: 'Senior 3+ floor jumps',
    shortHint: 'Priority faculty KT room transitions of 3+ floors',
    detail: 'Protects senior faculty from frequent multi-floor elevator waits between consecutive Knowledge Tower sessions.',
    category: 'senior',
    group: 'faculty',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },

  // 3. Student Daily Experience
  {
    key: 'cohort_active_days_total',
    label: 'Total active cohort-days',
    shortHint: 'Sum of weekly campus days across all 276 student subgroups',
    detail: 'Fewer total campus days directly reduce weekly commuting cost, travel fatigue, and peak hallway density across the department.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'cohort_single_event_days',
    label: 'One-event commute days',
    shortHint: 'Subgroup days requiring travel for just 1 class or 1 lab',
    detail: 'Students strongly dislike spending hours commuting for a single session; packing classes eliminates low-value trips.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'cohort_gaps_total',
    label: 'Total student idle gaps',
    shortHint: 'All empty slots between a subgroup’s first and last class of the day',
    detail: 'Measures total dead waiting time trapped on campus across all subgroups; lower counts deliver more compact schedules.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'cohort_non_lunch_gap_days',
    label: 'Non-lunch wait days',
    shortHint: 'Subgroup days with awkward idle gaps outside the lunch window',
    detail: 'Separates unwanted morning or late-afternoon waits from useful midday lunch breaks so students spend less time stranded.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'cohort_no_lunch_days',
    label: 'Students missing lunch break',
    shortHint: 'Subgroup days booked across both 11:30 AM and 1:00 PM slots',
    detail: 'Without an open midday slot, students cannot pause for lunch or prayer between morning and afternoon classes.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'cohort_4slot_marathon_days',
    label: '4-slot marathon days',
    shortHint: 'Subgroup days with 6 hours of classes in a single day',
    detail: 'Long 6-hour days lead to heavy cognitive fatigue and lower attention in afternoon lectures and labs.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'cohort_span6_days',
    label: 'Full-day student spans',
    shortHint: 'Subgroup days stretching from 8:30 AM to 5:30 PM',
    detail: 'Nine-hour campus days leave little daylight left for commuting home, assignments, part-time work, or rest.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'cohort_clopenings',
    label: 'Late-to-early student turnarounds',
    shortHint: 'Subgroups finishing at 5:30 PM and returning at 8:30 AM next morning',
    detail: 'Back-to-back late finish and early start compress sleep and study time, hitting distant commuters hardest.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'section_daily_room_hops',
    label: 'Daily section room switches',
    shortHint: 'Total room changes made between classes across all sections',
    detail: 'Fewer room hops keep student groups settled in one place and reduce hallway traffic between periods.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'cohort_checkerboard_islands',
    label: 'Isolated campus days',
    shortHint: 'Active day stranded between two days off (Mon–Thu checkerboard pattern)',
    detail: 'Grouping active days together avoids alternating on/off days and creates cleaner, multi-day off blocks.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'cohort_double_lab_days',
    label: 'Double-lab student days',
    shortHint: 'Subgroup days containing two separate 3-hour labs',
    detail: 'Six hours of hands-on lab work in one day is exhausting and makes completing reports and assessments harder.',
    category: 'students',
    group: 'students',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },

  // 4. Split-Lab Pairing & Fairness
  {
    key: 'sandwich_total',
    label: 'C1–Theory–C2 lab sandwiches',
    shortHint: 'Lab pairs scheduled neatly around their shared theory lecture',
    detail: 'Placing the shared theory between C1 and C2 labs aligns both subgroups on the same day while minimizing wasted gaps.',
    category: 'labs',
    group: 'labs',
    direction: 'higher',
    format: 'int',
    importance: 9,
  },
  {
    key: 'pct_same_day',
    label: 'Split labs on the same day',
    shortHint: 'Share of C1/C2 lab pairs scheduled on the same weekday',
    detail: 'Keeps sibling subgroups synchronized on the same weekly pace so coursework, deadlines, and shared theory stay aligned.',
    category: 'labs',
    group: 'labs',
    direction: 'higher',
    format: 'pct',
    importance: 8,
  },
  {
    key: 'pct_same_room',
    label: 'Split labs in the same room',
    shortHint: 'Share of C1/C2 lab pairs sharing one lab room on the same day',
    detail: 'Running both halves back-to-back in the same lab lets staff keep hardware and software environments set up identically.',
    category: 'labs',
    group: 'labs',
    direction: 'higher',
    format: 'pct',
    importance: 7,
  },
  {
    key: 'c1_c2_asymmetry_days',
    label: 'C1 vs C2 active-day gap',
    shortHint: 'Total difference in weekly campus days between sibling subgroups',
    detail: 'Lower asymmetry keeps schedules fair so one lab group is not stuck commuting an extra day compared to its peers.',
    category: 'labs',
    group: 'labs',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'lab_course_room_b2b_reuse_pct',
    label: 'Lab bench back-to-back reuse',
    shortHint: 'Consecutive sessions in the same lab keeping the same course setup',
    detail: 'Reusing lab rigs across back-to-back sessions reduces reset time between courses and minimizes hardware wear.',
    category: 'labs',
    group: 'labs',
    direction: 'higher',
    format: 'pct',
    importance: 6,
  },
  {
    key: 'weekday_load_std',
    label: 'Weekday load spread (std dev)',
    shortHint: 'Lower values balance class count evenly from Saturday to Thursday',
    detail: 'Flatter weekday distribution prevents overloaded crunch days that choke classrooms, labs, and campus transit.',
    category: 'labs',
    group: 'labs',
    direction: 'lower',
    format: 'dec1',
    importance: 7,
  },
  {
    key: 'retake_adjacent_batch_collisions',
    label: 'Retake adjacent-batch overlaps',
    shortHint: 'Retake slots conflicting with the next older batch’s core classes',
    detail: 'Fewer overlaps make it easier for students retaking a course from the previous batch to attend both classes without clashes.',
    category: 'labs',
    group: 'labs',
    direction: 'lower',
    format: 'int',
    importance: 6,
  },

  // 5. Campus, Elevators & 4 PM Floor
  {
    key: 'slot6_total',
    label: '4:00 PM late classes',
    shortHint: 'Classes in the 4:00–5:30 PM slot (exact physical minimum is 62)',
    detail: 'Room and fixed-event limits set a hard floor of 62 classes; getting closer to 62 clears the campus earlier for everyone.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 10,
  },
  {
    key: 'slot6_non_fixed_theory',
    label: 'Movable 4:00 PM theory classes',
    shortHint: 'Non-fixed theory lectures left in the final slot of the day',
    detail: 'Clearing movable theory out of the 4:00 PM slot ensures late classes are strictly limited to unavoidable labs and fixed slots.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'kt_person_floors_total',
    label: 'KT person-floors moved/week',
    shortHint: 'Headcount-weighted floor climbs and descents across KT building',
    detail: 'Weights each vertical floor jump by student headcount, measuring true total stair and elevator effort across Knowledge Tower.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 9,
  },
  {
    key: 'kt_elevator_riders_ge2_total',
    label: 'Weekly KT elevator trips',
    shortHint: 'Back-to-back moves of 2+ floors or involving the G1 basement',
    detail: 'Targets the exact transitions where students and faculty most often take the elevator instead of walking one flight.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'kt_elevator_peak_directional_surge',
    label: 'Peak directional elevator rush',
    shortHint: 'Highest single-slot rider volume moving one way (up or down)',
    detail: 'Worst-case directional spikes dictate real elevator queue wait times during the 10-minute bell transition.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'kt_lobby_rush_peak',
    label: 'High-floor lobby rush peak',
    shortHint: 'Peak arrivals/departures for KT floors 5 & 8 at 8:30 AM or dismissal',
    detail: 'Lowering peak high-floor headcounts relieves morning and dismissal bottlenecks at the ground-floor elevator lobby.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'kt_total_jumps_3plus',
    label: 'Combined 3+ floor jumps',
    shortHint: 'Student and faculty transitions jumping 3+ KT floors back-to-back',
    detail: 'Captures the steepest vertical trips across the building that almost always require elevator capacity.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 8,
  },
  {
    key: 'kt_same_room_b2b_students',
    label: 'Student same-room back-to-back',
    shortHint: 'Consecutive KT classes staying in the exact same room (zero walk)',
    detail: 'Students stay seated between periods with zero stair, elevator, or hallway congestion.',
    category: 'campus',
    group: 'campus',
    direction: 'higher',
    format: 'int',
    importance: 7,
  },
  {
    key: 'offpeak_active_floors_s6',
    label: 'Floors cooled at 4:00 PM',
    shortHint: 'KT floor-days kept active (AC/lights on) during the late 4:00 PM slot',
    detail: 'Packing late classes onto fewer floors reduces electricity, AC, and building-operations overhead after 4:00 PM.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 7,
  },
  {
    key: 'kt5_theory_overflow_count',
    label: 'Theory classes in KT-5xx labs',
    shortHint: 'Borrowed 50-seat KT5 rooms that keep 4:00 PM theory down to 0',
    detail: 'An intentional trade-off: temporarily using eligible 50-seat KT5 rooms frees earlier slots so theory finishes before 4:00 PM.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 6,
    tradeoffNote: '4 PM floor trade-off',
  },
  {
    key: 'zero_spare_room_events',
    label: 'Peak slots with 0 spare rooms',
    shortHint: 'Events scheduled when their room pool is 100% full in slots 1–5',
    detail: 'Reflects tighter daytime room packing needed to hit the 4:00 PM floor, leaving less slack for ad-hoc room swaps.',
    category: 'campus',
    group: 'campus',
    direction: 'lower',
    format: 'int',
    importance: 6,
    tradeoffNote: '4 PM floor trade-off',
  },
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
  if (Math.abs(diff) < 1e-6) return 'No change';

  if (metric.format === 'pct') {
    return `${diff > 0 ? '+' : ''}${diff.toFixed(1)} pp`;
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

  const magScale =
    metric.format === 'int'
      ? Math.min(
          1,
          Math.max(0.4, Math.log10(Math.max(Math.abs(baseVal), Math.abs(targetVal)) + 1) / Math.log10(25))
        )
      : 1;

  return {
    metric,
    baseVal,
    targetVal,
    rawDiff,
    outcome,
    signedImpact,
    deltaLabel: formatDeltaLabel(metric, baseVal, targetVal),
    interestingScore: Math.abs(signedImpact) * metric.importance * magScale,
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

export function selectVerdictHighlights(
  rows: MetricComparisonRow[]
): MetricComparisonRow[] {
  const byKey = new Map(rows.map((r) => [r.metric.key, r]));
  const isZeroDrop = (r: MetricComparisonRow) => r.targetVal === 0 && r.baseVal > 0;
  const used = new Set<string>();
  const picked: MetricComparisonRow[] = [];
  let zeroCount = 0;

  const tryPick = (keys: string[]) => {
    for (const k of keys) {
      const r = byKey.get(k);
      if (!r || used.has(k) || r.outcome === 'tie') continue;
      if (isZeroDrop(r) && zeroCount >= 1) continue;
      used.add(k);
      if (isZeroDrop(r)) zeroCount += 1;
      picked.push(r);
      return true;
    }
    return false;
  };

  // Slot 1: Schedule safety (or top split-lab swing when comparing two clash-free builds)
  tryPick(['hard_errors', 'sandwich_total', 'pct_same_day', 'cohorts_le4_pct']);
  // Slot 2: Most-felt faculty workload change
  tryPick(['teachers_5_days', 'no_lunch_days', 'days_ge3_consec', 'non_lunch_gaps', 'pri_1room_pct']);
  // Slot 3: Most-felt student / lab change
  tryPick(['cohort_single_event_days', 'sandwich_total', 'cohort_gaps_total', 'cohort_active_days_total', 'pct_same_day']);
  // Slot 4: Late-slot / campus / elevator change
  tryPick(['slot6_total', 'kt_elevator_riders_ge2_total', 'section_daily_room_hops', 'kt_person_floors_total', 'lab_course_room_b2b_reuse_pct']);

  // Fallback fill if fewer than 4 moved (e.g., identical pair)
  if (picked.length < 4) {
    const remaining = sortMetricComparisons(
      rows.filter((r) => r.metric.direction !== 'neutral' && !used.has(r.metric.key)),
      'interesting'
    );
    for (const r of remaining) {
      if (picked.length >= 4) break;
      if (isZeroDrop(r) && zeroCount >= 1) continue;
      used.add(r.metric.key);
      if (isZeroDrop(r)) zeroCount += 1;
      picked.push(r);
    }
  }
  if (picked.length < 4) {
    for (const r of rows) {
      if (picked.length >= 4) break;
      if (r.metric.direction !== 'neutral' && !used.has(r.metric.key)) {
        used.add(r.metric.key);
        picked.push(r);
      }
    }
  }

  return picked;
}

export function buildVerdictSummary(
  baseLabel: string,
  targetLabel: string,
  rows: MetricComparisonRow[]
): string {
  const scored = rows.filter((r) => r.metric.direction !== 'neutral');
  const better = scored.filter((r) => r.outcome === 'better').length;
  const worse = scored.filter((r) => r.outcome === 'worse');
  const tie = scored.filter((r) => r.outcome === 'tie').length;

  if (better === 0 && worse.length === 0) {
    return `${baseLabel} and ${targetLabel} score identically across all ${scored.length} tracked metrics.`;
  }

  const tradeoffWorse = worse.filter((r) => Boolean(r.metric.tradeoffNote)).length;
  const otherWorse = worse.length - tradeoffWorse;

  const parts = [`${targetLabel} improves ${better} of ${scored.length} metrics over ${baseLabel}`];
  if (tie > 0) parts.push(`${tie} unchanged`);
  if (worse.length > 0) {
    if (tradeoffWorse > 0 && otherWorse > 0) {
      parts.push(`${worse.length} worse (${tradeoffWorse} from emptying 4:00 PM)`);
    } else if (tradeoffWorse > 0) {
      parts.push(`${worse.length} worse (from emptying 4:00 PM)`);
    } else {
      parts.push(`${worse.length} worse`);
    }
  } else {
    parts.push('0 regressions');
  }
  return `${parts.join(', ')}.`;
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
