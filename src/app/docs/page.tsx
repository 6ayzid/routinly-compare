import React from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowUpRight, Check, Minus } from 'lucide-react';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Routinly v2.0 vs. Official V5.1 | Schedule Verification Report',
  description:
    'A verified constraint-by-constraint, faculty-ergonomics, and campus-operations comparison between Official Routine V5.1 (8 Nov 2026) and Routinly v2.0 (7-Macro-Slider CP-SAT + Ergonomic LNS).',
};

const HEADLINE_METRICS = [
  {
    value: '0',
    label: 'Hard Constraint Violations',
    baseline: '92 hard errors (77 transit) in Official V5.1',
    detail: 'All 15 hard checks pass cleanly in verify_schedule.py (19/19 adversarial mutations caught) across all 1,637 events.',
  },
  {
    value: '-62.7%',
    label: 'Last-Slot (4:00–5:30 PM) Classes',
    baseline: '166 events (105 theory) in Official V5.1',
    detail: 'Hits the exact mathematical floor of 62 events (37 fixed retakes + 25 unavoidable HW labs, 0 non-fixed theory) and cuts S6 active AC floors -31.0% (42 → 29).',
  },
  {
    value: '-31.4%',
    label: 'KT Elevator & Floor Load',
    baseline: '18,859 person-floors · 5,546 riders in V5.1',
    detail: 'Cuts KT person-floors to 12,928, elevator riders (≥2 flr or G1) by -27.4% (4,026), peak directional surge to 267 (-14.7%), and KT 3+ jumps by -50.6% (180 → 89).',
  },
  {
    value: '0%',
    label: 'Senior Faculty Fatigue & Missed Lunches',
    baseline: '5 ≥3-consec, 7 no-lunch & 1 5-day in V5.1',
    detail: '0/90 ≥3-consec days (max 2), 0/90 missed lunches, and 0 5-day weeks across all 26 active priority faculty — with 71.1% single-room days (vs. 48.8% in V5.1).',
  },
  {
    value: '-89.4%',
    label: 'All-Faculty Burnout & Missed Lunches',
    baseline: '132 ≥3-consec · 161 no-lunch in V5.1',
    detail: 'Cuts ≥3-consec teacher-days to 14 (1.7%), no-lunch days by -75.8% (39), Span-6 days by -76.2% (42 → 10), clopenings by -69.8% (43 → 13), and lifts same-course B2B prep to 70.8%.',
  },
  {
    value: '100%',
    label: 'Subsections on ≤ 4-Day Weeks & Healthier Days',
    baseline: '80.4% (222 / 276) & 6 overloads in V5.1',
    detail: 'All 276 subsections ≤ 4 days/wk (0 overload days), -86.4% Span-6 days (22 → 3), -40.0% 4-slot marathons (40 → 24), -26.2% no-lunch days (210 → 155), and 4.7× lab sandwiches (28 vs. 6).',
  },
];

const COMPARISON_ROWS: Array<{
  metric: string;
  v51: string;
  routinly: string;
  status: 'improved' | 'neutral' | 'tradeoff';
}> = [
  { metric: 'Scheduled Events', v51: '1,629', routinly: '1,637', status: 'neutral' },
  { metric: 'Room / Teacher / Section Overlaps', v51: '0', routinly: '0', status: 'neutral' },
  { metric: 'Total Hard Constraint Errors (15 Checks)', v51: '92', routinly: '0', status: 'improved' },
  { metric: 'KT ↔ ANX1 Transit Violations (verify_schedule)', v51: '77', routinly: '0', status: 'improved' },
  { metric: 'Teacher Off-Day / ANX1 / CSE112 Violations', v51: '18 / 6 / 4', routinly: '0 / 0 / 0', status: 'improved' },
  { metric: 'Room Capacity / Basement / Weekly Mismatches', v51: '1 / 1 / 10', routinly: '0 / 0 / 0', status: 'improved' },
  { metric: 'Last-Slot (4:00–5:30 PM) Events (Non-Fixed Theory)', v51: '166 (105 theory)', routinly: '62 (0 non-fixed theory)', status: 'improved' },
  { metric: 'KT Person-Floors Moved (Weekly Campus Total)', v51: '18,859', routinly: '12,928 (-31.4%)', status: 'improved' },
  { metric: 'KT Elevator Riders (≥2 Floors or G1 Basement)', v51: '5,546', routinly: '4,026 (-27.4%)', status: 'improved' },
  { metric: 'KT Peak Directional Elevator Surge (Single Slot)', v51: '313', routinly: '267 (-14.7%)', status: 'improved' },
  { metric: 'KT 3+ Floor Jumps (Students / Teachers / Total)', v51: '101 / 79 / 180', routinly: '55 / 34 / 89 (-50.6%)', status: 'improved' },
  { metric: 'Student Same-Room Back-to-Back Classes (KT)', v51: '49', routinly: '115 (2.3×)', status: 'improved' },
  { metric: 'Off-Peak Slot-6 Active AC Floors (Weekly Sum)', v51: '42', routinly: '29 (-31.0%)', status: 'improved' },
  { metric: 'Priority Faculty: 5-Day / ≥3-Consec / No-Lunch', v51: '1 / 5 / 7', routinly: '0 / 0 / 0', status: 'improved' },
  { metric: 'Priority Faculty 1-Room Days (Theory Rooms/Wk)', v51: '48.8% (3.58)', routinly: '71.1% (3.15)', status: 'improved' },
  { metric: 'All Faculty ≥3-Consec Slot Days (≥4-Consec)', v51: '132 (57)', routinly: '14 (8)', status: 'improved' },
  { metric: 'All Faculty No-Lunch Days (Cross-Lunch Labs)', v51: '161 (94)', routinly: '39 (34)', status: 'improved' },
  { metric: 'Faculty Span-6 (8:30–5:30) / Clopenings (S6→S1)', v51: '42 / 43', routinly: '10 / 13', status: 'improved' },
  { metric: 'Faculty Non-Lunch Gaps / Same-Course B2B Prep', v51: '228 / 56.9%', routinly: '156 / 70.8%', status: 'improved' },
  { metric: 'All Faculty 1-Room Days (Theory Rooms/Wk)', v51: '39.5% (5.11)', routinly: '53.3% (4.66)', status: 'improved' },
  { metric: 'Subsections on ≤ 4 Days/Wk (Total Active Days)', v51: '222 / 276 (1,068 d)', routinly: '276 / 276 (1,011 d)', status: 'improved' },
  { metric: 'Single-Event Subsection-Days / Overload Days (≥5)', v51: '186 / 6', routinly: '125 / 0', status: 'improved' },
  { metric: 'Student Span-6 (8:30–5:30) / Clopenings (S6→S1)', v51: '22 / 34', routinly: '3 / 8', status: 'improved' },
  { metric: 'Student No-Lunch Days / 4-Slot Marathons', v51: '210 / 40', routinly: '155 / 24', status: 'improved' },
  { metric: 'Non-Lunch Awkward Gap Days (Total Cohort Gaps)', v51: '174 (569)', routinly: '128 (562)', status: 'improved' },
  { metric: 'Exact C1–Theory–C2 Lab Sandwiches (C1/C2 Day Asym)', v51: '6 (22)', routinly: '28 (7)', status: 'improved' },
  { metric: 'Weekday Campus Load Balance (Std / Range)', v51: '66.1 / 191', routinly: '44.5 / 127', status: 'improved' },
  { metric: 'Teachers Active Sat & Thu / 6-Day / 5-Day (Trade-off)', v51: '22 / 1 / 56 (of 195)', routinly: '8 / 0 / 88 (of 194)', status: 'tradeoff' },
  { metric: 'Paired Split-Lab (C1, C2) Same-Day / Same-Room (Trade-off)', v51: '56 / 41 (of 144)', routinly: '45 / 42 (of 150)', status: 'tradeoff' },
  { metric: 'Section Daily Room Hops / Avg Rooms/Day (Near Tie)', v51: '591 (2.14)', routinly: '609 (2.15)', status: 'tradeoff' },
  { metric: 'Lab Course B2B Bench Reuse % (Trade-off)', v51: '59.6%', routinly: '50.6%', status: 'tradeoff' },
  { metric: 'Zero-Spare Peak Events / KT5 Theory Overflow (S6 Floor Cost)', v51: '207 / 108', routinly: '994 / 143', status: 'tradeoff' },
];

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950 dark:bg-black dark:text-zinc-50 antialiased selection:bg-zinc-900 selection:text-white dark:selection:bg-white dark:selection:text-black">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-black/10 dark:border-white/10 bg-white/80 dark:bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Timetable</span>
          </Link>
          <span className="text-xs font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
            Fall 2026 · Dept. of CSE
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-20 sm:py-28">
        {/* Hero */}
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Schedule Verification Report
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-6xl sm:leading-[1.05]">
            Zero hard errors.
            <br />
            Teacher-first ergonomics.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            An independent, constraint-by-constraint evaluation comparing the{' '}
            <span className="font-medium text-zinc-950 dark:text-zinc-200">
              Official Routine V5.1
            </span>{' '}
            (8 November 2026, 1,629 events) against the{' '}
            <span className="font-medium text-zinc-950 dark:text-zinc-200">
              Routinly v2.0
            </span>{' '}
            7-Macro-Slider CP-SAT &amp; Ergonomic LNS schedule with convex elevator surge optimization, last-slot floor minimization, and equity balancing (C03, seed 7, 1,637 events).
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 transition-colors"
            >
              <span>Compare in Timetable</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">
              Audited by <code className="font-mono text-xs">verify_schedule.py</code>,{' '}
              <code className="font-mono text-xs">audit_faculty_ergonomics.py</code> &amp;{' '}
              <code className="font-mono text-xs">audit_campus_quality.py</code>
            </span>
          </div>
        </section>

        {/* Headline Metrics Grid */}
        <section className="mt-24">
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 dark:border-white/10 dark:bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
            {HEADLINE_METRICS.map((item) => (
              <div
                key={item.label}
                className="flex flex-col justify-between bg-white p-8 dark:bg-zinc-950"
              >
                <div>
                  <div className="text-4xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white sm:text-5xl">
                    {item.value}
                  </div>
                  <div className="mt-3 text-base font-medium text-zinc-950 dark:text-zinc-100">
                    {item.label}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {item.detail}
                  </p>
                </div>
                <div className="mt-6 border-t border-black/5 pt-4 text-xs font-medium text-zinc-400 dark:border-white/5 dark:text-zinc-500">
                  {item.baseline}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Full Comparison Table */}
        <section className="mt-24">
          <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Constraint &amp; Quality Audit
              </h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Measured identically against the Fall 2026 departmental specification.
              </p>
            </div>
            <span className="text-xs text-zinc-400 dark:text-zinc-500">
              0 violations required on all hard constraints
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-black/10 bg-zinc-50/80 dark:border-white/10 dark:bg-zinc-900/50">
                  <th className="px-6 py-4 font-medium text-zinc-500 dark:text-zinc-400">
                    Constraint / Metric
                  </th>
                  <th className="px-6 py-4 text-right font-medium text-zinc-500 dark:text-zinc-400">
                    Official V5.1
                  </th>
                  <th className="px-6 py-4 text-right font-medium text-zinc-950 dark:text-white">
                    Routinly v2.0
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.metric}
                    className="bg-white transition-colors hover:bg-zinc-50/70 dark:bg-black dark:hover:bg-zinc-950"
                  >
                    <td className="px-6 py-4 font-medium text-zinc-800 dark:text-zinc-200">
                      {row.metric}
                    </td>
                    <td className="px-6 py-4 text-right tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.v51}
                    </td>
                    <td className="px-6 py-4 text-right tabular-nums font-semibold text-zinc-950 dark:text-white">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {row.routinly}
                        {row.status === 'improved' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : row.status === 'tradeoff' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <Minus className="h-3.5 w-3.5 text-zinc-400" />
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
            Amber markers (<AlertTriangle className="inline h-3 w-3 align-[-2px] text-amber-600 dark:text-amber-400" />) denote honest trade-offs or near-ties where Routinly v2.0 trails Official V5.1 — primarily 5-day faculty counts, split-lab same-day sync, lab bench reuse, and S1–S5 room-packing pressure from minimizing Slot 6 to its floor of 62.
          </p>
        </section>

        {/* Architecture Note */}
        <section className="mt-24 border-t border-black/10 pt-12 dark:border-white/10">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                7-Macro-Slider CP-SAT &amp; Phase-2 Campus Ops
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Routinly v2.0 compiles rooms, faculty off-days, retake merges,
                subsection lab splits, and KT ↔ ANX1 transit buffers into a
                two-phase CP-SAT model powered by 7 macro sliders (50 soft
                weights). Phase 1 runs Domain-Pinned LNS across student
                presence, wellbeing, split-lab symmetry, faculty ergonomics, and
                equity caps; Phase 2 assigns rooms per day using convex
                headcount-weighted elevator surge costs, section room
                stickiness, lab bench clustering, and off-peak AC floor
                consolidation.
              </p>
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Room Classification
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Basement rooms <code className="font-mono text-xs">G1-026</code>{' '}
                and <code className="font-mono text-xs">G1-027</code> are modeled
                as basement theory classrooms, while{' '}
                <code className="font-mono text-xs">G1-001..022</code> and{' '}
                <code className="font-mono text-xs">CTBA-01</code> remain
                strictly reserved for laboratory sessions.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
