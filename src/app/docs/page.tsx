import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Check, Minus } from 'lucide-react';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Routinly vs. Official V5.1 | Schedule Verification Report',
  description:
    'A verified constraint-by-constraint and faculty-ergonomics comparison between Official Routine V5.1 (8 Nov 2026) and Routinly v1.9 Ergonomic LNS (Min Last-Slot + Active-Day Compaction).',
};

const HEADLINE_METRICS = [
  {
    value: '0',
    label: 'Hard Constraint Violations',
    baseline: '77 errors logged in Official V5.1',
    detail: 'All 15 hard checks pass cleanly in verify_schedule.py across all 1,637 scheduled events.',
  },
  {
    value: '-62.7%',
    label: 'Last-Slot (4:00–5:30 PM) Classes',
    baseline: '166 events in V5.1 · 262 in v1.7',
    detail: 'Hits the exact theoretical floor of 62 events (37 fixed retakes + 25 unavoidable HW labs, 0 non-fixed theory).',
  },
  {
    value: '0%',
    label: 'Senior Faculty Fatigue & No-Lunch Days',
    baseline: '5 ≥3-consec & 7 no-lunch days in V5.1',
    detail: '0/86 ≥3-consec days (max 2), 0/86 missed lunches, and 0 5-day weeks across all 26 active priority faculty.',
  },
  {
    value: '-93.9%',
    label: 'Faculty ≥3-Consecutive Days (All)',
    baseline: '132 (16.8%) in V5.1 · 161 no-lunch days',
    detail: 'Cuts ≥3-consec teacher-days to 8 (1.0%), no-lunch days to 37 (4.6%), and 5-day faculty to 56 (vs. 59 in V5.1).',
  },
  {
    value: '57',
    label: 'Exact C1–Theory–C2 Lab Sandwiches',
    baseline: '6 sandwiches (38.9% sync) in Official V5.1',
    detail: '57 Window-A sandwiches (0 in Slot 6; 67/150 same-day paired labs, 64 same-room) — 9.5× Official V5.1.',
  },
  {
    value: '100%',
    label: 'Subsections on ≤ 4-Day Weeks',
    baseline: '80.4% (222 / 276) & 6 overloads in V5.1',
    detail: 'All 276 subsections ≤ 4 days/wk (994 total active days, 72 single-event days) with -68.5% non-lunch gap days (162 → 51).',
  },
];

const COMPARISON_ROWS = [
  { metric: 'Scheduled Events', v51: '1,629', routinly: '1,637', status: 'neutral' },
  { metric: 'Room / Teacher / Section Overlaps', v51: '0', routinly: '0', status: 'neutral' },
  { metric: 'KT ↔ ANX1 Transit Violations (verify_schedule)', v51: '77', routinly: '0', status: 'improved' },
  { metric: 'Teacher Explicit Off-Day Violations', v51: '18', routinly: '0', status: 'improved' },
  { metric: 'ANX1 Exclusivity Violations', v51: '6', routinly: '0', status: 'improved' },
  { metric: 'CSE112 Meeting Rule Violations', v51: '4', routinly: '0', status: 'improved' },
  { metric: 'Room Capacity / Basement Theory Violations', v51: '1 / 1', routinly: '0 / 0', status: 'improved' },
  { metric: 'Same Course Twice / Weekly Meeting Mismatches', v51: '2 / 8', routinly: '0 / 0', status: 'improved' },
  { metric: 'Last-Slot (4:00–5:30 PM) Events (All / Non-Fixed Theory)', v51: '166 (105 theory)', routinly: '62 (0 non-fixed theory)', status: 'improved' },
  { metric: 'Priority Faculty ≥3-Consec Days (26 Active)', v51: '5 (6.2%)', routinly: '0 (0.0%)', status: 'improved' },
  { metric: 'Priority Faculty No-Lunch Days (S3 & S4 Busy)', v51: '7 (8.8%)', routinly: '0 (0.0%)', status: 'improved' },
  { metric: 'Priority Faculty 1-Room Days / Theory Rooms/Wk', v51: '48.8% / 3.58', routinly: '85.4% / 1.96', status: 'improved' },
  { metric: 'All Faculty ≥3-Consecutive Slot Days (≥4-Consec)', v51: '132 (57)', routinly: '8 (5)', status: 'improved' },
  { metric: 'All Faculty No-Lunch Days / Labs Crossing Lunch', v51: '161 / 94', routinly: '37 / 33', status: 'improved' },
  { metric: 'All Faculty 1-Room Teacher-Days (Theory Rooms/Wk)', v51: '39.5% (5.11)', routinly: '62.6% (3.99)', status: 'improved' },
  { metric: 'Paired Split-Lab (C1, C2) Same-Day (Same Room)', v51: '56 (41) / 144', routinly: '67 (64) / 150', status: 'improved' },
  { metric: 'Exact C1–Theory–C2 Sandwiches (Window-A)', v51: '6 (6)', routinly: '57 (57)', status: 'improved' },
  { metric: 'Subsections Attending ≤ 4 Days / Week (Total Active Days)', v51: '222 / 276 (80.4%)', routinly: '276 / 276 (994 days)', status: 'improved' },
  { metric: 'Single-Event Subsection-Days (1-Theory / 1-Lab Only)', v51: '398 (V4.1)', routinly: '72 (39 th / 33 lab)', status: 'improved' },
  { metric: 'Subsection-Days ≥ 5 Slots (Overload Days)', v51: '6', routinly: '0', status: 'improved' },
  { metric: 'Non-Lunch Awkward Gap Subsection-Days', v51: '162', routinly: '51', status: 'improved' },
  { metric: 'Subsection Gap Units (C1+C2, Lunch Window {S3,S4})', v51: '651 (437 lunch)', routinly: '527 (404 lunch)', status: 'improved' },
  { metric: 'Teachers Active Both Sat & Thu / 6-Day / 5-Day', v51: '22 / 1 / 59 (of 195)', routinly: '8 / 0 / 56 (of 194)', status: 'improved' },
  { metric: 'KT 3+ Floor Jumps (metrics.py)', v51: '175 (1.42 avg)', routinly: '95 (1.02 avg)', status: 'improved' },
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
              Routinly v1.9
            </span>{' '}
            Ergonomic LNS schedule with last-slot floor minimization and active-day compaction (seed 7, 1,637 events).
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
              <code className="font-mono text-xs">metrics.py</code> &amp;{' '}
              <code className="font-mono text-xs">audit_faculty_ergonomics.py</code>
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
                    Routinly v1.9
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
        </section>

        {/* Architecture Note */}
        <section className="mt-24 border-t border-black/10 pt-12 dark:border-white/10">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Two-Phase CP-SAT &amp; Domain-Pinned Ergonomic LNS
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Routinly compiles rooms, faculty off-days, retake merges,
                subsection lab splits, and KT ↔ ANX1 transit buffers into a
                two-phase CP-SAT model, then refines slot &amp; room assignments
                via structured Large Neighborhood Search—eliminating ≥3-slot
                streaks and missed lunches for senior faculty, pairing (C1, C2)
                labs into C1–Theory–C2 sandwiches, and pinning teachers to
                consistent classrooms.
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
