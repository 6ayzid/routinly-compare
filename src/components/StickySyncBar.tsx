'use client';

import React from 'react';
import Link from 'next/link';
import { DoorOpen, Search, GitCompareArrows } from 'lucide-react';
import { SectionMeta, ActiveRoutineTarget, CompareState } from '@/types/schedule';

interface StickySyncBarProps {
  section?: SectionMeta | null;
  subSection?: '1' | '2' | 'all';
  activeTarget?: ActiveRoutineTarget | null;
  compareState?: CompareState;
  hasSavedPreference?: boolean;
  onOpenSectionPicker: () => void;
  onOpenComparePicker?: () => void;
  onOpenRoomFinder?: () => void;
  comparisonHref?: string;
}

export function StickySyncBar({
  section,
  subSection,
  activeTarget,
  hasSavedPreference = true,
  onOpenSectionPicker,
  onOpenRoomFinder,
  comparisonHref = '/comparison',
}: StickySyncBarProps) {
  const isFaculty = activeTarget?.type === 'faculty';
  const faculty = isFaculty ? activeTarget.faculty : null;

  return (
    <aside
      aria-label="Quick Section and Subscription Controller"
      className="fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-lg print:hidden sm:hidden"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0.75rem))' }}
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 rounded-2xl border border-slate-200/90 bg-white/[0.97] p-1.5 px-2 sm:px-2.5 shadow-xl dark:border-slate-800/90 dark:bg-slate-950/[0.97]">
        {/* Left: Rounded-Full Routine Search Pill */}
        <button
          type="button"
          onClick={onOpenSectionPicker}
          aria-label={
            !hasSavedPreference
              ? 'Search section or teacher'
              : isFaculty && faculty
              ? `Change routine, currently Faculty ${faculty.name} (${faculty.code})`
              : `Change section, currently ${section?.displayName || 'section'}`
          }
          className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-slate-100/90 hover:bg-slate-200/90 hover:border-emerald-400/60 dark:border-slate-800/90 dark:bg-slate-900/90 dark:hover:bg-slate-800/90 px-2.5 h-9 transition-colors cursor-pointer text-left flex-1 min-w-0 group shadow-2xs"
        >
          <Search className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-600 dark:text-slate-500 dark:group-hover:text-emerald-400 shrink-0 transition-colors" />

          <div className="flex items-center gap-1.5 font-mono truncate min-w-0 flex-1">
            {!hasSavedPreference ? (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 font-sans truncate">
                Search routine...
              </span>
            ) : isFaculty && faculty ? (
              <>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-2xs shrink-0">
                  {faculty.code}
                </span>
                <span className="text-xs font-sans font-medium text-slate-600 dark:text-slate-300 truncate">
                  {faculty.name}
                </span>
              </>
            ) : (
              <>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-2xs shrink-0">
                  {section?.id || '—'}
                </span>
                {subSection && subSection !== 'all' ? (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                    • {section?.sectionLetter || ''}{subSection}
                  </span>
                ) : section?.batch ? (
                  <span className="text-xs font-sans text-slate-400 dark:text-slate-500 truncate">
                    {section.batch}
                  </span>
                ) : null}
              </>
            )}
          </div>
        </button>

        {/* Right: Rooms & Report Buttons */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onOpenRoomFinder && (
            <button
              type="button"
              onClick={onOpenRoomFinder}
              aria-label="Find empty rooms"
              className="flex items-center justify-center h-[36px] w-[36px] rounded-xl border border-slate-200 bg-slate-100/80 text-slate-600 hover:text-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-emerald-400 transition-colors cursor-pointer"
              title="Find empty rooms"
            >
              <DoorOpen className="h-4 w-4" />
            </button>
          )}

          <Link
            href={comparisonHref}
            aria-label="Open Benchmark Comparison"
            className="flex items-center gap-1.5 h-[36px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0"
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-blue-400 dark:text-blue-600" />
            <span>Compare</span>
          </Link>
        </div>
      </div>
    </aside>
  );
}
