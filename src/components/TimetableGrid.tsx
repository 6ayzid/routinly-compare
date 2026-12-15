'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback, useLayoutEffect } from 'react';
import {
  Clock,
  MapPin,
  ChevronLeft,
  ChevronRight,
  X,
  User,
  ArrowUpRight,
  GraduationCap,
  ZoomIn,
  ZoomOut,
  Calendar,
} from 'lucide-react';
import {
  DayOfWeek,
  RoutineClass,
  SectionMeta,
  FacultyMeta,
  ActiveRoutineTarget,
  CompareState,
  FreeTimeSlot,
  VersionViewMode,
} from '@/types/schedule';
import { getFacultyByCode, registerDynamicFaculty } from '@/data/faculty';
import {
  getCourseShortTitle,
  getLabSubsectionBadge,
  parseRoomParts,
  extractSubSectionId,
} from '@/lib/course-utils';
import { COURSE_CATALOG } from '@/lib/courses';
import {
  formatTime12,
  getDhakaClock,
  DhakaClockState,
  ContinuousScheduleDay,
  getContinuousScheduleDays,
  timeToMinutes,
} from '@/lib/time-utils';
import {
  TIME_SLOT_COLUMNS,
  layoutDayEvents,
  getCurrentTimePercent,
  PositionedEvent,
  TIMELINE_START_HOUR,
  TIMELINE_END_HOUR,
} from '@/lib/timeline-layout';
import { getTargetLabel } from '@/lib/compare-utils';
import { VersionBadge } from './VersionBadge';
import { ClassEventOverride } from '@/types/events';
import { getDepartmentHoliday, DepartmentHoliday } from '@/data/holidays';
import { isMidtermExamPeriod } from '@/data/midterm-exams';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface TimetableGridProps {
  section?: SectionMeta | null;
  subSection?: '1' | '2' | 'all';
  activeTarget?: ActiveRoutineTarget | null;
  classes: RoutineClass[];
  eventOverrides?: ClassEventOverride[];
  compareState?: CompareState;
  secondaryClasses?: RoutineClass[];
  sharedFreeSlotsMap?: Record<DayOfWeek, FreeTimeSlot[]>;
  viewMode?: 'matrix' | 'agenda';
  onViewModeChange?: (mode: 'matrix' | 'agenda') => void;
  activeDay?: DayOfWeek;
  onActiveDayChange?: (day: DayOfWeek) => void;
  routineVersion?: string;
  onVersionChange?: (newVersion: string) => void;
  onOpenFacultyInfo?: (facultyCode: string, originPoint?: { x: number; y: number } | null) => void;
  onOpenSectionInfo?: (sectionId: string) => void;
  versionView?: VersionViewMode;
  onVersionViewChange?: (mode: VersionViewMode) => void;
}

export interface AugmentedPositionedEvent extends PositionedEvent {
  isHighPriority?: boolean;
  isBlockMode?: boolean;
  targetBadge?: string;
  isPrimaryTarget?: boolean;
  override?: ClassEventOverride;
}

interface DayRowScheduleData {
  day: ContinuousScheduleDay;
  holiday: DepartmentHoliday | null;
  isExamPeriod: boolean;
  prevPositioned: AugmentedPositionedEvent[];
  newPositioned: AugmentedPositionedEvent[];
  singlePositioned: AugmentedPositionedEvent[];
  offGridOverrides: ClassEventOverride[];
  prevMaxLanes: number;
  newMaxLanes: number;
  singleMaxLanes: number;
}

interface ExpandedCardState {
  item: RoutineClass;
  targetBadge?: string;
  override?: ClassEventOverride;
  dayLabel: string;
  isoDate: string;
  isLiveNow: boolean;
  rect: {
    top: number;
    right: number;
    bottom: number;
    left: number;
    width: number;
    height: number;
  };
}

function formatDateRangeTitle(days: ContinuousScheduleDay[]): string {
  if (!days || days.length === 0) return 'Fall 2026';
  const first = days[0];
  const last = days[days.length - 1];
  if (first.monthShort === last.monthShort && first.year === last.year) {
    return `${first.monthShort} ${first.dayNumber} – ${last.dayNumber}, ${first.year}`;
  }
  if (first.year === last.year) {
    return `${first.monthShort} ${first.dayNumber} – ${last.monthShort} ${last.dayNumber}, ${last.year}`;
  }
  return `${first.monthShort} ${first.dayNumber}, ${first.year} – ${last.monthShort} ${last.dayNumber}, ${last.year}`;
}

function isRoutineClassLiveNow(
  ev: PositionedEvent,
  day: ContinuousScheduleDay,
  clock: DhakaClockState
): boolean {
  if (!day.isToday || clock.totalMinutes <= 0) return false;
  return clock.totalMinutes >= ev.startMinutes && clock.totalMinutes <= ev.endMinutes;
}

const LANE_HEIGHT_SINGLE = 68;
const LANE_HEIGHT_BOTH = 62;
const MIN_TRACK_WIDTH = 780;
const OFFGRID_COL_WIDTH = 150;

export function TimetableGrid({
  section,
  subSection = 'all',
  activeTarget,
  classes,
  eventOverrides = [],
  secondaryClasses,
  routineVersion = 'v5.1',
  onVersionChange,
  onOpenFacultyInfo,
  onOpenSectionInfo,
  versionView: versionViewProp,
  onVersionViewChange,
}: TimetableGridProps) {
  const isFaculty = activeTarget?.type === 'faculty';

  // Week navigation state (0 = current Dhaka week Sat–Fri)
  const [weekOffset, setWeekOffset] = useState(0);

  // Horizontal time zoom (1.0x to 2.2x)
  const [timeZoom, setTimeZoom] = useState(1.0);

  // Deterministic SSR-safe versionView state
  const [internalVersionView, setInternalVersionView] = useState<VersionViewMode>(
    versionViewProp || 'both'
  );
  const activeVersionView: VersionViewMode = versionViewProp || internalVersionView;

  const handleSetVersionView = useCallback(
    (mode: VersionViewMode) => {
      setInternalVersionView(mode);
      onVersionViewChange?.(mode);
    },
    [onVersionViewChange]
  );

  // Expanded fixed card popover state (rendered once outside scroll container)
  const [expandedCard, setExpandedCard] = useState<ExpandedCardState | null>(null);
  const [expandedFacultyDetails, setExpandedFacultyDetails] = useState<FacultyMeta | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Scroll sync & container dimension measurement refs
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const headerTrackRef = useRef<HTMLDivElement>(null);
  const headerBarRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [viewportMetrics, setViewportMetrics] = useState({ width: 1280, height: 800, navbarH: 56 });
  const rafScrollRef = useRef<number | null>(null);

  // Live Dhaka clock (hydrated on client only)
  const [currentDhakaTime, setCurrentDhakaTime] = useState<DhakaClockState>({
    day: null,
    isFriday: false,
    totalMinutes: 0,
    minuteInt: 0,
    formatted12: '',
    formatted24: '',
  });

  useEffect(() => {
    setCurrentDhakaTime(getDhakaClock());
    const interval = setInterval(() => {
      setCurrentDhakaTime(getDhakaClock());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Measure scroll container and viewport dimensions
  useIsomorphicLayoutEffect(() => {
    const updateViewport = () => {
      if (typeof window === 'undefined') return;
      const rawNav = getComputedStyle(document.documentElement).getPropertyValue('--navbar-height');
      const navbarH = parseFloat(rawNav) || (window.innerWidth >= 640 ? 61 : 53);
      setViewportMetrics({
        width: window.innerWidth,
        height: window.innerHeight,
        navbarH,
      });
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);

    const el = scrollContainerRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      setContainerWidth(el.clientWidth);
      ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setContainerWidth(Math.round(entry.contentRect.width));
        }
      });
      ro.observe(el);
    }

    return () => {
      window.removeEventListener('resize', updateViewport);
      ro?.disconnect();
    };
  }, []);

  // Lazily fetch richer faculty contact/room info when expanding a card
  useEffect(() => {
    const tCode = expandedCard?.item.teacherCode?.trim();
    if (!tCode) {
      setExpandedFacultyDetails(null);
      return;
    }

    const localFac = getFacultyByCode(tCode);
    setExpandedFacultyDetails(localFac || null);

    let active = true;
    fetch(`/api/faculty/info?code=${encodeURIComponent(tCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && data.faculty) {
          registerDynamicFaculty(data.faculty);
          setExpandedFacultyDetails(data.faculty);
        }
      })
      .catch(() => {
        // Silent fallback
      });

    return () => {
      active = false;
    };
  }, [expandedCard?.item.teacherCode]);

  // Dismiss expanded card on outside click, Escape, resize, or week/version change
  useEffect(() => {
    if (!expandedCard) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (popoverRef.current && popoverRef.current.contains(e.target as Node)) return;
      setExpandedCard(null);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpandedCard(null);
      }
    };

    const handleResize = () => setExpandedCard(null);

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [expandedCard]);

  // Continuous 7-day window for the active week (Saturday – Friday)
  const weekDays = useMemo(
    () => getContinuousScheduleDays(weekOffset, weekOffset),
    [weekOffset]
  );

  const dateRangeTitle = useMemo(() => formatDateRangeTitle(weekDays), [weekDays]);

  const handlePrev = useCallback(() => {
    setExpandedCard(null);
    setWeekOffset((prev) => Math.max(-4, prev - 1));
  }, []);

  const handleNext = useCallback(() => {
    setExpandedCard(null);
    setWeekOffset((prev) => Math.min(8, prev + 1));
  }, []);

  const scrollToToday = useCallback(() => {
    setExpandedCard(null);
    setWeekOffset(0);
  }, []);

  // Keyboard shortcuts for week nav & version comparison
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === '1' || key === 'p') {
        handleSetVersionView('previous');
      } else if (key === '2' || key === 'b') {
        handleSetVersionView('both');
      } else if (key === '3' || key === 'n') {
        handleSetVersionView('new');
      } else if (key === 't') {
        scrollToToday();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSetVersionView, scrollToToday, handlePrev, handleNext]);

  const isComparing = activeVersionView === 'both';

  // Compute day-by-day rows for Previous, New, and Overrides
  const { dayRows, hasAnyOffGridOverrides } = useMemo(() => {
    const rows: DayRowScheduleData[] = weekDays.map((d) => {
      const holiday = getDepartmentHoliday(d.isoDate);
      if (d.isFriday || holiday) {
        return {
          day: d,
          holiday,
          isExamPeriod: false,
          prevPositioned: [],
          newPositioned: [],
          singlePositioned: [],
          offGridOverrides: [],
          prevMaxLanes: 1,
          newMaxLanes: 1,
          singleMaxLanes: 1,
        };
      }

      const isExamPeriod = isMidtermExamPeriod(d.isoDate);

      const prevClasses: RoutineClass[] = isExamPeriod
        ? []
        : (secondaryClasses || [])
            .filter((c) => c.dayOfWeek === d.dayKey)
            .map((c) => ({ ...c, versionType: 'previous' as const }));

      const newClasses: RoutineClass[] = isExamPeriod
        ? []
        : (classes || [])
            .filter((c) => c.dayOfWeek === d.dayKey)
            .map((c) => ({ ...c, versionType: 'new' as const }));

      // Filter overrides for this date
      const activeDayOverrides = (eventOverrides || []).filter((ev) => {
        if (ev.status === 'CANCELLED') return false;
        if (ev.date) {
          const matchesIso = d.isoDate && ev.date.trim() === d.isoDate.trim();
          const dayNum = String(parseInt(ev.date.split('-')[2] || '0', 10));
          const matchesDayNum =
            d.dayNumber === dayNum && (!ev.dayOfWeek || d.dayKey === ev.dayOfWeek);
          if (!matchesIso && !matchesDayNum) return false;
        } else if (ev.dayOfWeek && ev.dayOfWeek !== d.dayKey) {
          return false;
        }
        return true;
      });

      // Sub-section filter for overrides (exams apply to whole section)
      const filteredDayOverrides = activeDayOverrides.filter((ev) => {
        if (ev.type === 'exam') return true;
        if (!subSection || subSection === 'all') return true;
        const evSub = extractSubSectionId(ev, section?.sectionLetter);
        if (evSub && evSub !== subSection) return false;
        return true;
      });

      // Avoid duplicating if override already matches an active regular class
      const referencePool =
        activeVersionView === 'previous'
          ? prevClasses
          : activeVersionView === 'new'
          ? newClasses
          : [...prevClasses, ...newClasses];

      const isMatchingRegularClass = (ev: ClassEventOverride) => {
        const evClean = (ev.courseCode || '').split('(')[0].trim().toUpperCase();
        const evSub = extractSubSectionId(ev, section?.sectionLetter);
        return referencePool.some((c) => {
          const cClean = c.courseCode.split('(')[0].trim().toUpperCase();
          if (cClean !== evClean) return false;
          if (ev.startTime && c.startTime && ev.startTime !== c.startTime) return false;
          const cSub = c.subSection || extractSubSectionId(c, section?.sectionLetter);
          if (evSub && cSub && evSub !== cSub) return false;
          return true;
        });
      };

      const standaloneOverrides = filteredDayOverrides.filter((ev) => !isMatchingRegularClass(ev));

      const onGridOverrides: ClassEventOverride[] = [];
      const offGridOverrides: ClassEventOverride[] = [];

      for (const ev of standaloneOverrides) {
        if (!ev.startTime) {
          offGridOverrides.push(ev);
          continue;
        }
        const sMin = timeToMinutes(ev.startTime);
        if (isNaN(sMin)) {
          offGridOverrides.push(ev);
          continue;
        }
        const eMin = ev.endTime ? timeToMinutes(ev.endTime) : sMin + 90;
        if (sMin < TIMELINE_END_HOUR * 60 && eMin > TIMELINE_START_HOUR * 60) {
          onGridOverrides.push(ev);
        } else {
          offGridOverrides.push(ev);
        }
      }

      const syntheticOverrides = onGridOverrides.map((ev) => {
        const isLab =
          ev.courseCode.toLowerCase().includes('lab') || ev.title.toLowerCase().includes('lab');
        const extractedSub =
          ev.type === 'exam' ? null : extractSubSectionId(ev, section?.sectionLetter);
        const startMin = timeToMinutes(ev.startTime!);
        const endMin = ev.endTime ? timeToMinutes(ev.endTime) : startMin + 90;
        const endH = Math.floor(endMin / 60);
        const endM = endMin % 60;
        const defaultEndTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

        const rClass: RoutineClass = {
          id: ev.id,
          batch: section?.batch || '',
          section: section?.sectionLetter || '',
          sectionId: ev.sectionId,
          subSection: extractedSub,
          courseCode: ev.courseCode,
          courseTitle: ev.title || ev.courseCode,
          teacherCode: '',
          room: ev.room || 'TBD',
          dayOfWeek: d.dayKey as DayOfWeek,
          startTime: ev.startTime!,
          endTime: ev.endTime || defaultEndTime,
          type: isLab ? 'Lab' : 'Theory',
          color:
            ev.type === 'exam'
              ? 'rose'
              : ev.type === 'quiz' || ev.type === 'ct'
              ? 'amber'
              : 'sky',
        };
        return { routineClass: rClass, override: ev };
      });

      const overrideMap = new Map(syntheticOverrides.map((s) => [s.routineClass.id, s.override]));
      const syntheticClasses = syntheticOverrides.map((s) => s.routineClass);

      const decorateEvents = (list: PositionedEvent[]): AugmentedPositionedEvent[] =>
        list.map((pe) => {
          const override = overrideMap.get(pe.event.id);
          const isNew = pe.event.versionType === 'new';
          return {
            ...pe,
            isHighPriority: true,
            isBlockMode: false,
            targetBadge: override
              ? override.type === 'exam'
                ? 'Exam'
                : override.type.toUpperCase()
              : isNew
              ? 'New (Routinly)'
              : 'Prev (v5.1)',
            isPrimaryTarget: isNew || Boolean(override),
            override,
          };
        });

      const prevPositioned = decorateEvents(layoutDayEvents(prevClasses));
      const newPositioned = decorateEvents(layoutDayEvents([...newClasses, ...syntheticClasses]));

      const singleSource =
        activeVersionView === 'previous'
          ? [...prevClasses, ...syntheticClasses]
          : [...newClasses, ...syntheticClasses];
      const singlePositioned = decorateEvents(layoutDayEvents(singleSource));

      const prevMaxLanes = prevPositioned.reduce((m, e) => Math.max(m, e.laneCount), 1);
      const newMaxLanes = newPositioned.reduce((m, e) => Math.max(m, e.laneCount), 1);
      const singleMaxLanes = singlePositioned.reduce((m, e) => Math.max(m, e.laneCount), 1);

      return {
        day: d,
        holiday,
        isExamPeriod,
        prevPositioned,
        newPositioned,
        singlePositioned,
        offGridOverrides,
        prevMaxLanes,
        newMaxLanes,
        singleMaxLanes,
      };
    });

    return {
      dayRows: rows,
      hasAnyOffGridOverrides: rows.some((r) => r.offGridOverrides.length > 0),
    };
  }, [weekDays, classes, secondaryClasses, activeVersionView, eventOverrides, subSection, section]);

  // Synchronize sticky horizontal Time Header Bar with matrix horizontal scroll
  const handleMatrixScroll = useCallback(() => {
    if (expandedCard) {
      setExpandedCard(null);
    }
    const el = scrollContainerRef.current;
    if (!el || !headerTrackRef.current) return;

    if (rafScrollRef.current !== null) {
      cancelAnimationFrame(rafScrollRef.current);
    }
    rafScrollRef.current = requestAnimationFrame(() => {
      if (headerTrackRef.current && scrollContainerRef.current) {
        headerTrackRef.current.style.transform = `translate3d(${-scrollContainerRef.current.scrollLeft}px, 0, 0)`;
      }
    });
  }, [expandedCard]);

  // Keep header transform synced after zoom or layout resize
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el && headerTrackRef.current) {
      headerTrackRef.current.style.transform = `translate3d(${-el.scrollLeft}px, 0, 0)`;
    }
  }, [timeZoom, containerWidth, hasAnyOffGridOverrides]);

  // Grab-to-scroll on horizontal matrix & Ctrl+Wheel horizontal zoom
  const handlePointerDragStart = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('a')) return;

    const scroller = scrollContainerRef.current;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;

    const startX = e.clientX;
    const startScrollLeft = scroller.scrollLeft;
    let dragged = false;

    const handleMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      if (!dragged && Math.abs(dx) > 4) {
        dragged = true;
        scroller.classList.add('is-dragging');
        headerBarRef.current?.classList.add('is-dragging');
      }
      if (dragged) {
        scroller.scrollLeft = startScrollLeft - dx;
      }
    };

    const handleUp = () => {
      scroller.classList.remove('is-dragging');
      headerBarRef.current?.classList.remove('is-dragging');
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        setTimeZoom((prev) => Math.min(2.2, Math.max(1.0, Math.round((prev + delta) * 100) / 100)));
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Live current-time vertical guide percentage (0–100 across 08:30–17:30)
  const currentTimePercent = useMemo(() => {
    if (currentDhakaTime.totalMinutes <= 0) return null;
    return getCurrentTimePercent(currentDhakaTime.totalMinutes);
  }, [currentDhakaTime.totalMinutes]);

  const activeCurrentSlotIndex = useMemo(() => {
    if (weekOffset !== 0 || currentDhakaTime.totalMinutes <= 0 || currentDhakaTime.isFriday) return -1;
    const mins = currentDhakaTime.totalMinutes;
    return TIME_SLOT_COLUMNS.findIndex((s) => {
      const sm = timeToMinutes(s.start);
      const em = timeToMinutes(s.end);
      return mins >= sm && mins < em;
    });
  }, [weekOffset, currentDhakaTime.totalMinutes, currentDhakaTime.isFriday]);

  // Exact pixel alignment between Sticky Header Time Track and Scrollable Matrix Body
  const isSmOrLarger = viewportMetrics.width >= 640;
  const dayColPx = isComparing ? (isSmOrLarger ? 134 : 96) : (isSmOrLarger ? 96 : 64);
  const offGridPx = hasAnyOffGridOverrides ? OFFGRID_COL_WIDTH : 0;
  const baseTrackPx = Math.max(
    containerWidth > 0 ? containerWidth - dayColPx - offGridPx : MIN_TRACK_WIDTH,
    MIN_TRACK_WIDTH
  );
  const trackPx = Math.round(baseTrackPx * timeZoom);
  const totalMatrixWidthPx = dayColPx + trackPx + offGridPx;
  const headerTrackWidthPx = trackPx + offGridPx;

  const targetMeta = getTargetLabel(activeTarget);

  // Expanded fixed popover geometry strictly clamped inside viewport below navbar
  const getExpandedPopoverStyle = useCallback((): React.CSSProperties => {
    if (!expandedCard) return {};
    const { rect } = expandedCard;
    const margin = 12;
    const popW = Math.min(340, Math.max(260, viewportMetrics.width - margin * 2));
    const estH = expandedCard.override?.description ? 305 : 225;
    const topFloor = viewportMetrics.navbarH + margin;
    const maxBottom = viewportMetrics.height - margin;

    let left = rect.left;
    if (left + popW > viewportMetrics.width - margin) {
      left = Math.max(margin, rect.right - popW);
    }
    left = Math.max(margin, Math.min(left, viewportMetrics.width - popW - margin));

    let top = rect.bottom + 8;
    if (top + estH > maxBottom) {
      const aboveTop = rect.top - estH - 8;
      top = aboveTop >= topFloor ? aboveTop : Math.max(topFloor, maxBottom - estH);
    }
    top = Math.max(topFloor, Math.min(top, Math.max(topFloor, maxBottom - 160)));

    return {
      position: 'fixed',
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: `${Math.round(popW)}px`,
      maxHeight: `${Math.max(180, Math.round(maxBottom - top))}px`,
      zIndex: 70,
    };
  }, [expandedCard, viewportMetrics]);

  // Render an individual horizontal event card inside a time track
  const renderEventCard = (
    pe: AugmentedPositionedEvent,
    day: ContinuousScheduleDay,
    laneHeight: number,
    inDualBand: boolean
  ) => {
    const isLiveNow = isRoutineClassLiveNow(pe, day, currentDhakaTime);
    const cleanCourse = pe.event.courseCode.split('(')[0].trim().toUpperCase();
    const labBadge = getLabSubsectionBadge(pe.event, section);
    const roomParts = parseRoomParts(pe.event.room);
    const roomCompact = pe.event.room
      ? roomParts.prefix
        ? `${roomParts.prefix}-${roomParts.number}`
        : roomParts.number
      : 'TBA';
    const override = pe.override;
    const isCancelled = override?.type === 'cancelled';

    let cardColorClasses = '';
    if (isCancelled) {
      cardColorClasses =
        'bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-700/80 line-through opacity-80';
    } else if (override?.type === 'quiz' || override?.type === 'ct') {
      cardColorClasses =
        'bg-amber-500 text-amber-950 border-amber-600/70 hover:bg-amber-400 shadow-xs';
    } else if (override?.type === 'exam') {
      cardColorClasses =
        'bg-blue-600 text-white border-blue-700 hover:bg-blue-500 shadow-xs';
    } else if (override) {
      cardColorClasses =
        'bg-sky-600 text-white border-sky-700 hover:bg-sky-500 shadow-xs';
    } else if (pe.event.versionType === 'previous') {
      cardColorClasses =
        'bg-emerald-600 text-white border-emerald-700/80 hover:bg-emerald-500 shadow-xs';
    } else {
      cardColorClasses =
        'bg-blue-600 text-white border-blue-700/80 hover:bg-blue-500 shadow-xs';
    }

    const isSelected = expandedCard?.item.id === pe.event.id && expandedCard.isoDate === day.isoDate;
    const topPx = pe.laneIndex * laneHeight + (inDualBand ? 4 : 5);
    const heightPx = laneHeight - (inDualBand ? 6 : 8);

    const shortTitle = getCourseShortTitle(cleanCourse, pe.event.courseTitle, pe.event.type === 'Lab');
    const secOrTeacher = isFaculty
      ? pe.event.sectionId && pe.event.sectionId !== 'Common'
        ? `${pe.event.sectionId}${pe.event.subSection || ''}`
        : pe.event.batch || ''
      : pe.event.teacherCode || '';

    return (
      <button
        key={`${pe.event.id}-${day.isoDate}-${pe.event.versionType || 'std'}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          setExpandedCard({
            item: pe.event,
            targetBadge: pe.targetBadge,
            override,
            dayLabel: day.fullFormatted,
            isoDate: day.isoDate,
            isLiveNow,
            rect: {
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              left: r.left,
              width: r.width,
              height: r.height,
            },
          });
        }}
        style={{
          left: `calc(${pe.topPercent}% + 3px)`,
          width: `calc(${pe.heightPercent}% - 6px)`,
          top: `${topPx}px`,
          height: `${heightPx}px`,
        }}
        aria-label={`${cleanCourse} ${shortTitle} in ${roomCompact}, ${pe.formattedRange}`}
        className={`group absolute rounded-xl border px-2 py-1 text-left transition-all cursor-pointer overflow-hidden flex flex-col justify-between ${cardColorClasses} ${
          isLiveNow ? 'ring-2 ring-rose-500 ring-offset-1 dark:ring-offset-[#080d1a]' : ''
        } ${isSelected ? 'ring-2 ring-slate-900 dark:ring-white scale-[1.01] z-10' : 'z-[2]'}`}
      >
        {/* Top Row: Course Code + Badges + Room */}
        <div className="flex items-center justify-between gap-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            {isLiveNow && (
              <span className="h-1.5 w-1.5 rounded-full bg-rose-300 animate-pulse shrink-0" />
            )}
            <span className="font-mono text-[11px] sm:text-xs font-extrabold tracking-tight truncate">
              {cleanCourse}
            </span>
            {labBadge && (
              <span
                className={`px-1 py-0 rounded text-[9px] font-mono font-bold shrink-0 ${
                  isCancelled
                    ? 'bg-rose-200 text-rose-900'
                    : override?.type === 'quiz' || override?.type === 'ct'
                    ? 'bg-amber-950/15 text-amber-950'
                    : 'bg-white/20 text-white'
                }`}
              >
                {labBadge}
              </span>
            )}
            {override && (
              <span className="px-1 rounded text-[8.5px] font-mono font-bold uppercase bg-black/20 text-white shrink-0">
                {override.type === 'exam' ? 'Exam' : override.type}
              </span>
            )}
          </div>

          <span
            className={`font-mono text-[10px] font-bold px-1.5 py-0.2 rounded shrink-0 truncate max-w-[46%] ${
              isCancelled
                ? 'bg-rose-200/70 text-rose-900'
                : override?.type === 'quiz' || override?.type === 'ct'
                ? 'bg-amber-950/15 text-amber-950'
                : 'bg-black/20 text-white'
            }`}
          >
            {roomCompact}
          </span>
        </div>

        {/* Bottom Row: Teacher/Section + Title + Compact Time */}
        <div className="flex items-center justify-between gap-1.5 min-w-0 text-[10px] leading-tight opacity-95">
          <div className="flex items-center gap-1 min-w-0 truncate">
            {secOrTeacher && (
              <span className="font-mono font-bold shrink-0">{secOrTeacher}</span>
            )}
            {secOrTeacher && shortTitle && <span className="opacity-70 shrink-0">·</span>}
            <span className="truncate font-medium opacity-90">{shortTitle}</span>
          </div>
          <span className="font-mono text-[9.5px] opacity-85 shrink-0 hidden sm:inline">
            {pe.formattedRange}
          </span>
        </div>
      </button>
    );
  };

  // Fixed viewport-clamped expanded card content body
  const renderExpandedCardBody = (card: ExpandedCardState) => {
    const { item, targetBadge, override, dayLabel, isLiveNow } = card;
    const isLab = item.type === 'Lab';
    const cleanCode = item.courseCode.split('(')[0].trim().toUpperCase();
    const fac =
      expandedFacultyDetails || (item.teacherCode ? getFacultyByCode(item.teacherCode) : null);

    const rawItemTitle = (item.courseTitle || '').trim();
    const cleanItemTitleCode = rawItemTitle
      .replace(/\s*lab\s*/i, '')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase();
    const isItemTitleJustCode =
      !rawItemTitle ||
      rawItemTitle.toLowerCase() === 'unknown' ||
      cleanItemTitleCode === cleanCode.replace(/[^A-Za-z0-9]/g, '');
    const displayCourseTitle = isItemTitleJustCode
      ? COURSE_CATALOG[cleanCode]?.name || item.courseTitle || cleanCode
      : item.courseTitle;

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col h-full min-h-0 space-y-2 text-left select-text"
      >
        {/* Top Header: Version badge, Type, Lab/Section & Close */}
        <div className="shrink-0 flex items-center justify-between gap-1 pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {targetBadge && (
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold ${
                  item.versionType === 'previous'
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60'
                    : item.versionType === 'new'
                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300 border border-blue-300/60 dark:border-blue-700/60'
                    : 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200'
                }`}
              >
                {targetBadge}
              </span>
            )}
            {override ? (
              <span className="px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold uppercase bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60">
                {override.type === 'ct'
                  ? 'CT'
                  : override.type === 'quiz'
                  ? 'Quiz'
                  : override.type === 'online'
                  ? 'Online'
                  : override.type?.toUpperCase() || 'Event'}
              </span>
            ) : (
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold ${
                  isLab
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                }`}
              >
                {isLab ? 'Lab' : 'Theory'}
              </span>
            )}
            {(() => {
              const labBadge = getLabSubsectionBadge(item, section);
              if (!labBadge) return null;
              return (
                <span className="px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold bg-amber-400 text-amber-950 border border-amber-500/60 shadow-2xs">
                  {labBadge}
                </span>
              );
            })()}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpandedCard(null);
            }}
            aria-label="Close details"
            className="flex items-center justify-center h-6 w-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Course Title & Code */}
        <div className="shrink-0">
          <h3 className="font-bold text-xs sm:text-[13px] text-slate-900 dark:text-white leading-snug">
            {displayCourseTitle}
          </h3>
          <div className="font-mono text-[10.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
            {cleanCode}
          </div>
        </div>

        {/* Time & Room Details */}
        <div className="shrink-0 space-y-1 font-mono text-[10.5px] text-slate-700 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70 rounded-lg p-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {formatTime12(item.startTime)} – {formatTime12(item.endTime)}
            </span>
            <span className="text-slate-400 shrink-0">•</span>
            <span className="truncate min-w-0 text-slate-500 dark:text-slate-400">{dayLabel}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {(() => {
                if (!item.room) return 'TBA';
                const { prefix, number } = parseRoomParts(item.room);
                return prefix ? `${prefix} ${number}` : number;
              })()}
            </span>
          </div>
        </div>

        {/* Live Session Indicator */}
        {isLiveNow && (
          <div className="shrink-0 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[10px] font-mono font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span>Class in session now</span>
          </div>
        )}

        {/* Scrollable Override Notice */}
        {override?.description && override.type !== 'regular' && (
          <div
            className={`min-h-0 flex-1 overflow-y-auto scrollbar-thin rounded-lg border p-2 text-[10.5px] font-sans leading-snug whitespace-pre-line ${
              override.type === 'cancelled'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                : override.type === 'exam'
                ? 'border-blue-300 dark:border-blue-800 bg-blue-50/90 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                : 'border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-slate-700 dark:text-slate-300'
            }`}
          >
            {override.description}
          </div>
        )}

        {/* Footer Action: Teacher Profile (Student mode) or Section Routine (Faculty mode) */}
        {isFaculty ? (
          (() => {
            const secBadge =
              item.sectionId && item.sectionId !== 'Common'
                ? item.subSection && !item.sectionId.endsWith(item.subSection)
                  ? `${item.sectionId}${item.subSection}`
                  : item.sectionId
                : item.batch && item.section
                ? `${item.batch}_${item.section}`
                : item.batch && item.batch !== 'Batch'
                ? item.batch
                : null;
            if (!secBadge) return null;
            const targetSec =
              item.sectionId && item.sectionId !== 'Common'
                ? item.sectionId
                : item.batch && item.section
                ? `${item.batch}_${item.section}`
                : item.batch?.replace(/([A-Za-z]+)[12]$/, '$1');
            return (
              <div className="shrink-0 flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-800 text-[10.5px] font-mono">
                <div className="min-w-0 flex items-center gap-1.5 truncate">
                  <GraduationCap className="h-3 w-3 text-slate-400 shrink-0" />
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                    {secBadge}
                  </span>
                </div>

                {onOpenSectionInfo && targetSec && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedCard(null);
                      onOpenSectionInfo(targetSec);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors shrink-0 cursor-pointer"
                  >
                    <span>Routine</span>
                    <ArrowUpRight className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })()
        ) : (
          item.teacherCode && (
            <div className="shrink-0 flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-800 text-[10.5px] font-mono">
              <div className="min-w-0 flex items-center gap-1 truncate">
                <User className="h-3 w-3 text-slate-400 shrink-0" />
                <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                  {fac?.name || item.teacherName || item.teacherCode}
                </span>
                <span className="text-slate-400 shrink-0">({item.teacherCode})</span>
              </div>

              {onOpenFacultyInfo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setExpandedCard(null);
                    onOpenFacultyInfo(item.teacherCode, {
                      x: Math.round(rect.left + rect.width / 2),
                      y: Math.round(rect.top + rect.height / 2),
                    });
                  }}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors shrink-0 cursor-pointer"
                >
                  <span>Profile</span>
                  <ArrowUpRight className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          )
        )}
      </div>
    );
  };

  return (
    <section
      aria-labelledby="timetable-heading"
      className="w-full space-y-3 sm:space-y-4 transition-colors"
    >
      {/* Top Action Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 print:hidden select-none">
        {/* Left: Date Range, VersionBadge, Target Info */}
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2
              id="timetable-heading"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5 shrink-0"
            >
              <Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline" />
              <span>{dateRangeTitle}</span>
            </h2>

            <VersionBadge
              routineVersion={routineVersion}
              onVersionChange={onVersionChange}
            />

            {activeTarget && (
              <button
                type="button"
                onClick={(e) => {
                  if (activeTarget.type === 'faculty') {
                    const r = e.currentTarget.getBoundingClientRect();
                    onOpenFacultyInfo?.(activeTarget.faculty.code, {
                      x: Math.round(r.left + r.width / 2),
                      y: Math.round(r.top + r.height / 2),
                    });
                  } else {
                    onOpenSectionInfo?.(activeTarget.section.id);
                  }
                }}
                title="View section/faculty details"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-400 dark:hover:border-emerald-500/60 px-2 py-0.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer truncate max-w-[200px]"
              >
                <span>{targetMeta.short || targetMeta.badge}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Week Nav, Time Zoom & 3-Way Routine Comparison Switcher */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          {/* Week Navigation & Today */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={handlePrev}
              disabled={weekOffset <= -4}
              aria-label="Previous week"
              title="Previous week (←)"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={scrollToToday}
              title="Jump to current week (T)"
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
                weekOffset === 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={weekOffset >= 8}
              aria-label="Next week"
              title="Next week (→)"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Horizontal Time Zoom Controls */}
          <div className="hidden sm:inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() =>
                setTimeZoom((prev) => Math.max(1.0, Math.round((prev - 0.2) * 100) / 100))
              }
              disabled={timeZoom <= 1.0}
              aria-label="Zoom out time scale"
              title="Zoom out time slots"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimeZoom(1.0)}
              title="Reset time zoom to 100%"
              className="px-2 py-1 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer min-w-[44px] text-center"
            >
              {Math.round(timeZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() =>
                setTimeZoom((prev) => Math.min(2.2, Math.round((prev + 0.2) * 100) / 100))
              }
              disabled={timeZoom >= 2.2}
              aria-label="Zoom in time scale"
              title="Zoom in time slots (Ctrl + Scroll)"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3-Way Version Comparison Pill Switcher (Prev v5.1 / Both / New Routinly) */}
          <div
            role="group"
            aria-label="Routine Version Filter"
            className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900 p-0.5 shadow-2xs"
          >
            <button
              type="button"
              onClick={() => handleSetVersionView('previous')}
              aria-pressed={activeVersionView === 'previous'}
              title="Show Official Published Routine (v5.1) — Shortcut: 1 or P"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold transition-all cursor-pointer ${
                activeVersionView === 'previous'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  activeVersionView === 'previous' ? 'bg-white' : 'bg-emerald-500'
                }`}
              />
              <span>Prev (v5.1)</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetVersionView('both')}
              aria-pressed={activeVersionView === 'both'}
              title="Compare Both Routines Side by Side — Shortcut: 2 or B"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold transition-all cursor-pointer ${
                activeVersionView === 'both'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <span>Both</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetVersionView('new')}
              aria-pressed={activeVersionView === 'new'}
              title="Show Routinly Optimized Routine — Shortcut: 3 or N"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold transition-all cursor-pointer ${
                activeVersionView === 'new'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  activeVersionView === 'new' ? 'bg-white' : 'bg-blue-500'
                }`}
              />
              <span>New (Routinly)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Swapped-Axes Timetable Surface: Time = Horizontal X-Axis, Day = Vertical Y-Axis */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 calendar-matrix-surface shadow-xs relative">
        {/* Sticky Outer Time Axis Header Bar */}
        <div
          ref={headerBarRef}
          style={{ top: 'var(--navbar-height, 53px)' }}
          className="calendar-header-bar sticky z-30 flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md rounded-t-2xl select-none"
        >
          {/* Corner Cell (sticky aligned over left Day column) */}
          <div
            style={{ width: `${dayColPx}px` }}
            className="shrink-0 px-2 py-2.5 border-r border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center"
          >
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Day / Time
            </span>
          </div>

          {/* Horizontal Clipped Track Synced via GPU translate3d */}
          <div className="flex-1 overflow-hidden">
            <div
              ref={headerTrackRef}
              style={{
                width: `${headerTrackWidthPx}px`,
                minWidth: '100%',
              }}
              className="flex will-change-transform"
            >
              <div
                style={{ width: `${trackPx}px`, minWidth: hasAnyOffGridOverrides ? undefined : '100%' }}
                className="grid grid-cols-6 divide-x divide-slate-200/80 dark:divide-slate-800/80 shrink-0"
              >
                {TIME_SLOT_COLUMNS.map((slot, idx) => {
                  const isActiveSlot = idx === activeCurrentSlotIndex;
                  return (
                    <div
                      key={slot.id}
                      className={`px-2 py-2.5 flex flex-col items-center justify-center text-center transition-colors ${
                        isActiveSlot
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/40'
                          : ''
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] sm:text-xs font-bold whitespace-nowrap ${
                          isActiveSlot
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {slot.label}
                      </span>
                      <span className="text-[9.5px] font-mono text-slate-400 dark:text-slate-500 hidden md:inline">
                        {slot.start}–{slot.end}
                      </span>
                    </div>
                  );
                })}
              </div>

              {hasAnyOffGridOverrides && (
                <div
                  style={{ width: `${OFFGRID_COL_WIDTH}px` }}
                  className="shrink-0 px-2 py-2.5 border-l border-slate-200 dark:border-slate-800 flex items-center justify-center bg-amber-50/50 dark:bg-amber-950/20"
                >
                  <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
                    6 PM+
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Matrix Region (Horizontal Time Scroll, Sticky Left Day Column) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleMatrixScroll}
          onMouseDown={handlePointerDragStart}
          role="region"
          aria-label="Weekly class timetable"
          tabIndex={0}
          className="calendar-matrix-scroll rounded-b-2xl focus:outline-none"
        >
          <div
            style={{
              width: `${totalMatrixWidthPx}px`,
              minWidth: '100%',
            }}
            className="divide-y divide-slate-200/80 dark:divide-slate-800/80"
          >
            {dayRows.map((rowData, rowIndex) => {
              const {
                day,
                holiday,
                isExamPeriod,
                prevPositioned,
                newPositioned,
                singlePositioned,
                offGridOverrides,
                prevMaxLanes,
                newMaxLanes,
                singleMaxLanes,
              } = rowData;

              const showMonthHint =
                rowIndex === 0 || day.dayNumber === '1' || day.monthShort !== dayRows[rowIndex - 1]?.day.monthShort;

              // Calculate vertical heights for row and sub-bands
              const isNonTeachingDay = day.isFriday || Boolean(holiday);
              const showDualBands =
                isComparing &&
                !isNonTeachingDay &&
                !isExamPeriod &&
                (prevPositioned.length > 0 || newPositioned.length > 0);

              const prevBandHeight =
                prevPositioned.length === 0
                  ? 28
                  : Math.max(70, prevMaxLanes * LANE_HEIGHT_BOTH + 10);
              const newBandHeight =
                newPositioned.length === 0
                  ? 28
                  : Math.max(70, newMaxLanes * LANE_HEIGHT_BOTH + 10);

              const singleBandHeight = isNonTeachingDay
                ? 52
                : singlePositioned.length === 0
                ? 44
                : Math.max(76, singleMaxLanes * LANE_HEIGHT_SINGLE + 12);

              return (
                <div
                  key={day.isoDate}
                  className={`flex items-stretch ${
                    day.isToday ? 'bg-emerald-50/20 dark:bg-emerald-950/10' : ''
                  }`}
                >
                  {/* Sticky Left Day Column (100% opaque so scrolled cards never bleed through) */}
                  <div
                    style={{ width: `${dayColPx}px` }}
                    className={`sticky left-0 z-20 shrink-0 border-r border-slate-200 dark:border-slate-800 flex items-stretch transition-colors ${
                      day.isToday
                        ? 'bg-emerald-50 dark:bg-[#0c1d22]'
                        : 'bg-white dark:bg-[#080d1a]'
                    }`}
                  >
                    <div className="flex-1 min-w-0 px-1 sm:px-2 py-2 flex flex-col items-center justify-center text-center">
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-[11px] sm:text-xs font-mono font-bold uppercase ${
                            day.isToday
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : day.isFriday
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {day.dayShort}
                        </span>
                        {showMonthHint && (
                          <span className="text-[9.5px] font-mono text-slate-400 dark:text-slate-500 hidden sm:inline">
                            {day.monthShort}
                          </span>
                        )}
                      </div>

                      <div
                        className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs sm:text-sm font-bold ${
                          day.isToday
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {day.dayNumber}
                      </div>

                      {isNonTeachingDay ? (
                        <span className="mt-0.5 text-[9px] font-mono font-semibold text-slate-400 dark:text-slate-500">
                          {holiday ? 'Holiday' : 'Off'}
                        </span>
                      ) : isComparing && showDualBands ? (
                        <span className="mt-0.5 text-[9px] font-mono text-slate-400 dark:text-slate-500 hidden sm:inline">
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            {prevPositioned.length}
                          </span>
                          /
                          <span className="text-blue-600 dark:text-blue-400 font-bold">
                            {newPositioned.length}
                          </span>
                        </span>
                      ) : null}
                    </div>

                    {/* Pinned Version Strip Aligned 1:1 with Dual Sub-Bands */}
                    {isComparing && showDualBands && (
                      <div className="w-[36px] sm:w-[54px] shrink-0 border-l border-slate-100 dark:border-slate-800/80 flex flex-col">
                        <div
                          style={{ height: `${prevBandHeight}px` }}
                          className="flex items-center justify-center px-1 bg-emerald-50/50 dark:bg-emerald-950/20"
                        >
                          <span className="text-[8.5px] sm:text-[9.5px] font-mono font-bold uppercase tracking-tight text-emerald-700 dark:text-emerald-400">
                            v5.1
                          </span>
                        </div>
                        <div className="border-t border-dashed border-slate-200/90 dark:border-slate-800/90" />
                        <div
                          style={{ height: `${newBandHeight}px` }}
                          className="flex items-center justify-center px-1 bg-blue-50/50 dark:bg-blue-950/20"
                        >
                          <span className="sm:hidden text-[8.5px] font-mono font-bold uppercase tracking-tight text-blue-700 dark:text-blue-400">
                            New
                          </span>
                          <span className="hidden sm:inline text-[9.5px] font-mono font-bold tracking-tight text-blue-700 dark:text-blue-400">
                            Routinly
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Horizontal Time Track */}
                  <div
                    style={{
                      width: `${trackPx}px`,
                    }}
                    className="relative flex-1 timeline-slot-grid"
                  >
                    {/* Live Current-Time Vertical Indicator on Today Row */}
                    {day.isToday && currentTimePercent !== null && (
                      <div
                        style={{ left: `${currentTimePercent}%` }}
                        className="absolute top-0 bottom-0 w-[2px] bg-rose-500 z-10 pointer-events-none"
                        aria-hidden="true"
                      >
                        <div className="h-2 w-2 rounded-full bg-rose-500 -translate-x-[3px] -translate-y-0.5 shadow-xs" />
                      </div>
                    )}

                    {holiday ? (
                      <div
                        style={{ height: '52px' }}
                        className="flex items-center justify-start sm:justify-center px-3"
                      >
                        <div
                          style={{ left: `${dayColPx + 12}px` }}
                          title={holiday.description}
                          className="sticky sm:static inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50/90 px-3 py-1 text-xs font-mono font-semibold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
                        >
                          <span>Holiday</span>
                          <span className="opacity-60">•</span>
                          <span>{holiday.name}</span>
                        </div>
                      </div>
                    ) : day.isFriday ? (
                      <div
                        style={{ height: '52px' }}
                        className="flex items-center justify-start sm:justify-center px-3"
                      >
                        <span
                          style={{ left: `${dayColPx + 12}px` }}
                          className="sticky sm:static rounded-full border border-slate-200/80 bg-slate-100/70 px-3 py-0.5 text-[11px] font-mono text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
                        >
                          Friday · Weekly Off
                        </span>
                      </div>
                    ) : isComparing && showDualBands ? (
                      <div className="flex flex-col">
                        {/* Top Sub-Band: Prev (v5.1) Emerald */}
                        <div
                          style={{ height: `${prevBandHeight}px` }}
                          className="relative bg-emerald-50/20 dark:bg-emerald-950/10"
                        >
                          {prevPositioned.length === 0 ? (
                            <div className="h-full flex items-center justify-start sm:justify-center px-3">
                              <span
                                style={{ left: `${dayColPx + 12}px` }}
                                className="sticky sm:static text-[10.5px] font-mono text-emerald-700/70 dark:text-emerald-400/70"
                              >
                                v5.1 · Day off
                              </span>
                            </div>
                          ) : (
                            prevPositioned.map((pe) =>
                              renderEventCard(pe, day, LANE_HEIGHT_BOTH, true)
                            )
                          )}
                        </div>

                        {/* Subtle Horizontal Dashed Divider */}
                        <div className="border-t border-dashed border-slate-200/90 dark:border-slate-800/90" />

                        {/* Bottom Sub-Band: New (Routinly) Blue */}
                        <div
                          style={{ height: `${newBandHeight}px` }}
                          className="relative bg-blue-50/20 dark:bg-blue-950/10"
                        >
                          {newPositioned.length === 0 ? (
                            <div className="h-full flex items-center justify-start sm:justify-center px-3">
                              <span
                                style={{ left: `${dayColPx + 12}px` }}
                                className="sticky sm:static text-[10.5px] font-mono text-blue-700/70 dark:text-blue-400/70"
                              >
                                Routinly · Day off
                              </span>
                            </div>
                          ) : (
                            newPositioned.map((pe) =>
                              renderEventCard(pe, day, LANE_HEIGHT_BOTH, true)
                            )
                          )}
                        </div>
                      </div>
                    ) : (
                      /* Single-Version Band OR Exam Period / Empty Day Band */
                      <div style={{ height: `${singleBandHeight}px` }} className="relative">
                        {singlePositioned.length === 0 ? (
                          <div className="h-full flex items-center justify-start sm:justify-center px-3">
                            <span
                              style={{ left: `${dayColPx + 12}px` }}
                              className="sticky sm:static text-[11px] font-mono text-slate-400 dark:text-slate-500"
                            >
                              No classes scheduled
                            </span>
                          </div>
                        ) : (
                          singlePositioned.map((pe) =>
                            renderEventCard(pe, day, LANE_HEIGHT_SINGLE, false)
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {/* Conditional Far-Right 6 PM+ Column */}
                  {hasAnyOffGridOverrides && (
                    <div
                      style={{ width: `${OFFGRID_COL_WIDTH}px` }}
                      className="shrink-0 border-l border-slate-200 dark:border-slate-800 p-1.5 flex flex-col gap-1 justify-center bg-amber-50/20 dark:bg-amber-950/10"
                    >
                      {offGridOverrides.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const r = e.currentTarget.getBoundingClientRect();
                            const synthItem: RoutineClass = {
                              id: ev.id,
                              batch: section?.batch || '',
                              section: section?.sectionLetter || '',
                              sectionId: ev.sectionId,
                              subSection: null,
                              courseCode: ev.courseCode,
                              courseTitle: ev.title || ev.courseCode,
                              teacherCode: '',
                              room: ev.room || 'TBD',
                              dayOfWeek: day.dayKey as DayOfWeek,
                              startTime: ev.startTime || '18:00',
                              endTime: ev.endTime || '19:30',
                              type: 'Theory',
                            };
                            setExpandedCard({
                              item: synthItem,
                              targetBadge: ev.type.toUpperCase(),
                              override: ev,
                              dayLabel: day.fullFormatted,
                              isoDate: day.isoDate,
                              isLiveNow: false,
                              rect: {
                                top: r.top,
                                right: r.right,
                                bottom: r.bottom,
                                left: r.left,
                                width: r.width,
                                height: r.height,
                              },
                            });
                          }}
                          className="w-full rounded-lg border border-amber-300/80 bg-amber-100/90 hover:bg-amber-200/80 dark:border-amber-700/60 dark:bg-amber-950/60 px-2 py-1 text-left cursor-pointer"
                        >
                          <div className="font-mono text-[10px] font-bold text-amber-950 dark:text-amber-200 truncate">
                            {ev.courseCode}
                          </div>
                          <div className="font-mono text-[9.5px] text-amber-800 dark:text-amber-300 truncate">
                            {ev.startTime ? formatTime12(ev.startTime) : 'Evening'}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Single Viewport-Clamped Fixed Expanded Card Popover (Outside Scrolling Matrix) */}
      {expandedCard && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label="Class details"
          style={getExpandedPopoverStyle()}
          className="rounded-2xl border border-slate-200 bg-white/98 p-3.5 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/98 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 print:hidden"
        >
          {renderExpandedCardBody(expandedCard)}
        </div>
      )}
    </section>
  );
}
