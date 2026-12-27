'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  GitCompareArrows,
  DoorOpen,
  Search,
  WifiOff,
} from 'lucide-react';
import { SectionMeta, ActiveRoutineTarget, CompareState } from '@/types/schedule';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Tooltip } from '@/components/ui/Tooltip';

interface NavbarProps {
  selectedSection?: SectionMeta | null;
  selectedSubSection?: '1' | '2' | 'all';
  activeTarget?: ActiveRoutineTarget | null;
  compareState?: CompareState;
  hasSavedPreference?: boolean;
  isOffline?: boolean;
  onRetryOffline?: () => void;
  onOpenSectionPicker: () => void;
  onOpenComparePicker?: () => void;
  onRemoveCompare?: () => void;
  onOpenRoomFinder?: () => void;
  comparisonHref?: string;
}

export function Navbar({
  selectedSection,
  selectedSubSection,
  activeTarget,
  hasSavedPreference = true,
  isOffline = false,
  onRetryOffline,
  onOpenSectionPicker,
  onOpenRoomFinder,
  comparisonHref = '/comparison',
}: NavbarProps) {
  const isFaculty = activeTarget?.type === 'faculty';
  const faculty = isFaculty ? activeTarget.faculty : null;
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === 'undefined') return;

    const updateNavbarHeight = () => {
      const height = Math.round(el.getBoundingClientRect().height * 100) / 100;
      if (height > 0) {
        document.documentElement.style.setProperty('--navbar-height', `${height}px`);
      }
    };

    updateNavbarHeight();
    const ro = new ResizeObserver(updateNavbarHeight);
    ro.observe(el);
    window.addEventListener('resize', updateNavbarHeight);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateNavbarHeight);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/[0.97] dark:border-slate-800 dark:bg-slate-950/[0.97] sm:bg-white/95 sm:dark:bg-slate-950/95 sm:backdrop-blur-md transition-colors print:hidden"
    >
      <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] items-center justify-between px-3 py-2 sm:px-6 gap-2 sm:gap-4">
        {/* Left: Brand Identity */}
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 hover:opacity-90 transition-opacity shrink-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-emerald-50 text-emerald-600 dark:border-slate-800 dark:bg-slate-900 dark:text-emerald-400">
            <CalendarDays className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="font-bold tracking-tight text-slate-900 dark:text-white text-xs sm:text-base truncate block">
              DIU Routine
            </span>
            <span className="text-[10px] text-slate-400 hidden sm:block font-mono">
              CSE Department
            </span>
          </div>
        </Link>

        {/* Center: Rounded-Full Single-Mode Search Pill */}
        <div className="hidden sm:flex items-center justify-center flex-1 max-w-xl mx-2 lg:mx-6">
          <button
            type="button"
            onClick={onOpenSectionPicker}
            aria-label={
              !hasSavedPreference
                ? 'Search section or teacher'
                : isFaculty && faculty
                ? `Change routine, currently Faculty ${faculty.name} (${faculty.code})`
                : `Change section, currently ${selectedSection?.displayName || 'none'}`
            }
            title="Search section, teacher, room..."
            className="flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-slate-100/90 hover:bg-slate-200/90 hover:border-emerald-400/60 dark:border-slate-800/90 dark:bg-slate-900/90 dark:hover:bg-slate-800/90 dark:hover:border-emerald-500/50 transition-colors cursor-pointer group shadow-2xs h-10 sm:h-11 px-3.5 sm:px-4 w-full min-w-[240px] sm:min-w-[300px] md:min-w-[340px] max-w-[420px]"
          >
            <Search className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 dark:text-slate-500 dark:group-hover:text-emerald-400 shrink-0 transition-colors" />

            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!hasSavedPreference ? (
                <span className="text-xs text-slate-400 dark:text-slate-500 truncate">
                  Search routine...
                </span>
              ) : isFaculty && faculty ? (
                <>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-2xs shrink-0">
                    {faculty.code}
                  </span>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {faculty.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-2xs shrink-0">
                    {selectedSection?.id || '—'}
                  </span>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate flex items-center gap-1.5">
                    {selectedSubSection && selectedSubSection !== 'all' ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        • {selectedSection?.sectionLetter || ''}{selectedSubSection}
                      </span>
                    ) : (
                      <span className="hidden md:inline text-slate-400 dark:text-slate-500">
                        All Classes
                      </span>
                    )}
                    {selectedSection?.batch && (
                      <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                        {selectedSection.batch}
                      </span>
                    )}
                  </span>
                </>
              )}
            </div>

            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-400 dark:text-slate-500 ml-auto shrink-0 shadow-2xs group-hover:border-emerald-300 dark:group-hover:border-emerald-700 transition-colors">
              /
            </kbd>
          </button>
        </div>

        {/* Right: Offline Retry, Rooms, Stats & Report Link, Theme Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {isOffline && (
            <Tooltip content="Offline (saved routine) · Click to retry" side="bottom">
              <button
                type="button"
                onClick={onRetryOffline}
                aria-label="Offline saved routine, click to retry"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <WifiOff className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}

          {onOpenRoomFinder && (
            <Tooltip content="Find empty rooms & room occupancy" side="bottom">
              <button
                type="button"
                onClick={onOpenRoomFinder}
                className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 rounded-xl px-2 lg:px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors min-h-[36px] cursor-pointer"
                aria-label="Find empty rooms"
              >
                <DoorOpen className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">Rooms</span>
              </button>
            </Tooltip>
          )}

          <Link
            href={comparisonHref}
            prefetch={true}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white rounded-xl px-2.5 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 transition-colors min-h-[36px] border border-slate-200 dark:border-slate-700 shadow-2xs"
            aria-label="Open Benchmark Comparison"
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-medium">Comparison</span>
          </Link>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
