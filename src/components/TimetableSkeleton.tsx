'use client';

import React from 'react';
import { TIME_SLOT_COLUMNS } from '@/lib/timeline-layout';

interface TimetableSkeletonProps {
  viewMode?: 'matrix' | 'agenda';
  isLoading?: boolean;
}

const SKELETON_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

export function TimetableSkeleton({ isLoading = false }: TimetableSkeletonProps) {
  return (
    <div
      className={`w-full space-y-3 sm:space-y-4 select-none${
        isLoading ? ' animate-skeleton-fast' : ''
      }`}
      aria-busy={isLoading ? 'true' : 'false'}
      aria-label={isLoading ? 'Loading timetable schedule' : 'Timetable placeholder'}
    >
      {/* Top Action Header Placeholder */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-2">
          <div className="h-6 w-36 sm:w-48 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-5 w-11 rounded-md bg-slate-200/80 dark:bg-slate-800/80" />
          <div className="h-5 w-24 sm:w-32 rounded-md bg-slate-200/60 dark:bg-slate-800/60 hidden sm:block" />
        </div>

        <div className="flex items-center gap-2">
          <div className="h-8 w-28 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 hidden sm:block" />
          <div className="h-8 w-44 rounded-xl bg-slate-200/80 dark:bg-slate-800/80" />
        </div>
      </div>

      {/* Swapped-Axes Matrix Skeleton: Top Time Slot Headers + Vertical Day Rows */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080d1a] overflow-hidden shadow-xs">
        {/* Top Time Axis Header */}
        <div className="flex border-b border-slate-200/90 dark:border-slate-800/90 bg-slate-50/80 dark:bg-slate-900/60">
          <div className="w-16 sm:w-24 shrink-0 px-2 py-3 border-r border-slate-200/80 dark:border-slate-800/80 flex items-center justify-center">
            <div className="h-3 w-10 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="flex-1 grid grid-cols-6 divide-x divide-slate-200/70 dark:divide-slate-800/70 min-w-[540px]">
            {TIME_SLOT_COLUMNS.map((slot) => (
              <div key={slot.id} className="px-2 py-3 flex items-center justify-center">
                <div className="h-3.5 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        </div>

        {/* 6 Horizontal Day Rows */}
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          {SKELETON_DAYS.map((day, rowIdx) => (
            <div key={day} className="flex items-stretch min-h-[78px]">
              {/* Left Day Pillar */}
              <div className="w-16 sm:w-24 shrink-0 px-2 py-3 border-r border-slate-200/80 dark:border-slate-800/80 flex flex-col items-center justify-center gap-1.5 bg-slate-50/40 dark:bg-slate-900/20">
                <div className="h-3 w-7 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-6 w-6 rounded-full bg-slate-200/80 dark:bg-slate-800/80" />
              </div>

              {/* Staggered Horizontal Card Bars Across 6 Slots */}
              <div className="flex-1 grid grid-cols-6 gap-2 p-2.5 items-center min-w-[540px]">
                <div
                  className={`h-14 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/40 p-2 space-y-1.5 ${
                    rowIdx % 2 === 0 ? 'col-start-1 col-span-2' : 'col-start-2 col-span-1'
                  }`}
                >
                  <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-2.5 w-1/2 rounded bg-slate-200/70 dark:bg-slate-700/70" />
                </div>

                <div
                  className={`h-14 rounded-xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/40 p-2 space-y-1.5 ${
                    rowIdx % 2 === 0 ? 'col-start-4 col-span-1' : 'col-start-3 col-span-2'
                  }`}
                >
                  <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-2.5 w-1/3 rounded bg-slate-200/70 dark:bg-slate-700/70" />
                </div>

                {rowIdx % 3 !== 2 && (
                  <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-700/30 p-2 space-y-1.5 col-start-6 col-span-1">
                    <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-2.5 w-1/2 rounded bg-slate-200/60 dark:bg-slate-700/60" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
