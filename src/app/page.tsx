'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { SectionSelector } from '@/components/SectionSelector';
import { TimetableGrid } from '@/components/TimetableGrid';
import { TimetableSkeleton } from '@/components/TimetableSkeleton';
import { StickySyncBar } from '@/components/StickySyncBar';
import { RoomFinderModal } from '@/components/RoomFinderModal';
import { FacultyInfoModal } from '@/components/FacultyInfoModal';
import { SectionInfoModal } from '@/components/SectionInfoModal';
import {
  ALL_SECTIONS,
  getSectionById,
  splitSectionAndSubSection,
  normalizeParentSectionId,
} from '@/data/sections';
import { getFacultyByCode } from '@/data/faculty';
import { fetchRoutineVersionClient } from '@/lib/routine-version-client';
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
import { ClassEventOverride } from '@/types/events';
import {
  AnyRoutineVersionId,
  CustomVersionId,
  DEFAULT_BASE_VERSION_ID,
  DEFAULT_TARGET_VERSION_ID,
  getAnyVersionMeta,
  isCustomVersionId,
  normalizeAnyVersionId,
} from '@/data/version-catalog';
import {
  CUSTOM_ROUTINES_EVENT,
  CustomRoutineRecord,
  customRecordToMeta,
  deleteCustomRoutine,
  fetchCustomRoutineFromUrl,
  getCustomFacultyClasses,
  getCustomSectionClasses,
  listCustomRoutines,
  parseCustomRoutineFile,
  saveCustomRoutine,
} from '@/lib/custom-routine';
import { WifiOff, RefreshCw } from 'lucide-react';

const SYNCED_VERSION_KEY = 'diu_synced_routine_version';
const VERSION_VIEW_KEY = 'diu_compare_version_view';
const BASE_VERSION_KEY = 'diu_compare_base_version';
const TARGET_VERSION_KEY = 'diu_compare_target_version';
const CACHE_PREFIX = 'diu_cached_compare_v13';

function purgeOldVersionCaches(activeVersion: string) {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      // Invalidate and remove routine caches from legacy formats or old versions
      if (k.startsWith('diu_cached_routine_') || k.startsWith('diu_cached_compare_')) {
        if (!k.startsWith(`${CACHE_PREFIX}_${activeVersion}_`)) {
          keysToRemove.push(k);
        }
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(SYNCED_VERSION_KEY, activeVersion);
  } catch {
    // Ignore storage quota errors
  }
}

export default function Home() {
  // 1. Initialize Active Target State (Section or Faculty) - null when unselected
  const [activeTarget, setActiveTarget] = useState<ActiveRoutineTarget | null>(null);
  const [eventOverrides, setEventOverrides] = useState<ClassEventOverride[]>([]);

  const [hasSavedPreference, setHasSavedPreference] = useState(false);

  // Derived student helpers
  const selectedSection: SectionMeta | null =
    activeTarget && activeTarget.type === 'section' ? activeTarget.section : null;

  const selectedSubSection: '1' | '2' | 'all' =
    activeTarget && activeTarget.type === 'section' ? activeTarget.subSection : 'all';

  // 2. View Mode & Version Toggle (SSR-safe static defaults hydrated on mount)
  const viewMode = 'matrix';
  const [versionView, setVersionView] = useState<VersionViewMode>('both');
  const [baseVersionId, setBaseVersionId] = useState<AnyRoutineVersionId>(DEFAULT_BASE_VERSION_ID);
  const [targetVersionId, setTargetVersionId] = useState<AnyRoutineVersionId>(DEFAULT_TARGET_VERSION_ID);
  const [customRoutines, setCustomRoutines] = useState<CustomRoutineRecord[]>([]);
  const [customLoaded, setCustomLoaded] = useState(false);
  const [activeDay, setActiveDay] = useState<DayOfWeek>('SATURDAY');

  // 3. Modal Dialog Controls
  const [isSectionPickerOpen, setIsSectionPickerOpen] = useState(false);
  const [isRoomFinderOpen, setIsRoomFinderOpen] = useState(false);
  const [roomFinderInitialRoom, setRoomFinderInitialRoom] = useState<string | null>(null);
  const [isFacultyInfoOpen, setIsFacultyInfoOpen] = useState(false);
  const [facultyInfoCode, setFacultyInfoCode] = useState<string | null>(null);
  const [facultyInfoReturnSection, setFacultyInfoReturnSection] = useState<string | null>(null);
  const [facultyInfoInitial, setFacultyInfoInitial] = useState<FacultyMeta | null>(null);
  const [facultyInfoOrigin, setFacultyInfoOrigin] = useState<{ x: number; y: number } | null>(null);
  const [isSectionInfoOpen, setIsSectionInfoOpen] = useState(false);
  const [sectionInfoTargetId, setSectionInfoTargetId] = useState<string | null>(null);

  const handleOpenRoomFinder = (room?: string) => {
    setRoomFinderInitialRoom(room || null);
    setIsRoomFinderOpen(true);
  };

  const handleOpenFacultyInfo = (
    code: string,
    originOrReturnSection?: { x: number; y: number } | string | null,
    initial?: FacultyMeta | null,
    explicitOrigin?: { x: number; y: number } | null
  ) => {
    let returnSec: string | null = null;
    let origin: { x: number; y: number } | null = null;

    if (typeof originOrReturnSection === 'string') {
      returnSec = originOrReturnSection;
      origin = explicitOrigin || null;
    } else if (originOrReturnSection && typeof originOrReturnSection === 'object' && 'x' in originOrReturnSection) {
      origin = originOrReturnSection;
    }

    setFacultyInfoCode(code);
    setFacultyInfoReturnSection(returnSec);
    setFacultyInfoInitial(initial || getFacultyByCode(code) || null);
    setFacultyInfoOrigin(origin);
    setIsFacultyInfoOpen(true);
    setIsSectionInfoOpen(false);
  };

  const handleOpenSectionInfo = (sectionId: string) => {
    setSectionInfoTargetId(sectionId);
    setIsSectionInfoOpen(true);
  };

  // 4. Routine Data State
  const [isInitialized, setIsInitialized] = useState(false);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [liveSchedule, setLiveSchedule] = useState<RoutineClass[] | null>(null);
  const [secondaryLiveSchedule, setSecondaryLiveSchedule] = useState<RoutineClass[] | null>(null);

  const [routineVersion, setRoutineVersion] = useState<string>('v5.1');
  const [isOfflineCached, setIsOfflineCached] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // 5. Dual Version Compare State (Automatically active for loaded section/faculty)
  const compareState: CompareState = useMemo(
    () => ({
      active: true,
      primaryTarget: activeTarget,
      secondaryTarget: activeTarget,
      priority: 'primary',
      secondaryVisibility: 'block',
      showFreeTimeHighlight: false,
    }),
    [activeTarget]
  );

  // Hydrate persisted preferences, versionView, Dhaka weekday, and URL/localStorage target on mount
  useEffect(() => {
    try {
      let teacherToUse: string | null = null;
      let secToUse: string | null = null;
      let subToUse: string | null = null;

      // Hydrate Dhaka activeDay cleanly on client
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Dhaka',
          weekday: 'long',
        }).formatToParts(new Date());
        const weekday = parts.find((p) => p.type === 'weekday')?.value?.toUpperCase() || '';
        const dayMap: Record<string, DayOfWeek> = {
          SATURDAY: 'SATURDAY',
          SUNDAY: 'SUNDAY',
          MONDAY: 'MONDAY',
          TUESDAY: 'TUESDAY',
          WEDNESDAY: 'WEDNESDAY',
          THURSDAY: 'THURSDAY',
        };
        if (dayMap[weekday]) {
          setActiveDay(dayMap[weekday]);
        }
      } catch {
        // Ignore date format errors
      }

      // Hydrate routineVersion cleanly from localStorage
      try {
        const savedVer = localStorage.getItem(SYNCED_VERSION_KEY);
        if (savedVer && savedVer.trim()) {
          setRoutineVersion(savedVer.trim());
        }
      } catch {
        // Ignore
      }

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        teacherToUse = params.get('teacher') || params.get('t');
        secToUse = params.get('section') || params.get('s');
        subToUse = params.get('sub');

        const urlView = (params.get('view') || params.get('version_view') || '').toLowerCase();
        if (urlView === 'prev' || urlView === 'previous') {
          setVersionView('previous');
        } else if (urlView === 'new' || urlView === 'both') {
          setVersionView(urlView as VersionViewMode);
        } else {
          const savedView =
            localStorage.getItem(VERSION_VIEW_KEY) || localStorage.getItem('diu_routine_version_view');
          if (savedView === 'both' || savedView === 'new' || savedView === 'previous') {
            setVersionView(savedView);
          }
        }

        const urlBase = params.get('base');
        const urlTarget = params.get('target');
        const savedBase = localStorage.getItem(BASE_VERSION_KEY);
        const savedTarget = localStorage.getItem(TARGET_VERSION_KEY);
        setBaseVersionId(normalizeAnyVersionId(urlBase || savedBase, DEFAULT_BASE_VERSION_ID));
        setTargetVersionId(normalizeAnyVersionId(urlTarget || savedTarget, DEFAULT_TARGET_VERSION_ID));
      }

      let resolvedTarget: ActiveRoutineTarget | null = null;

      // 1. If explicit teacher in URL, prioritize
      if (teacherToUse) {
        const found = getFacultyByCode(teacherToUse);
        if (found) {
          resolvedTarget = { type: 'faculty', faculty: found };
        }
      }

      // 2. If explicit section in URL, prioritize (supporting shorthand like 68_D1, RE_A)
      if (!resolvedTarget) {
        const savedSub = (subToUse || localStorage.getItem('diu_routine_selected_subsection')) as
          | '1'
          | '2'
          | 'all'
          | null;
        const validSub: '1' | '2' | 'all' =
          savedSub === '1' || savedSub === '2' || savedSub === 'all' ? savedSub : 'all';

        if (secToUse) {
          const parsedUrlSec = splitSectionAndSubSection(secToUse);
          const found = getSectionById(parsedUrlSec.sectionId) || getSectionById(secToUse);
          if (found) {
            const resolvedSub =
              subToUse === '1' || subToUse === '2' || subToUse === 'all'
                ? subToUse
                : parsedUrlSec.subSection || validSub;
            resolvedTarget = { type: 'section', section: found, subSection: resolvedSub };
          }
        }

        // 3. Fallback to localStorage preferences
        if (!resolvedTarget) {
          const savedType = localStorage.getItem('diu_routine_selected_type');
          if (savedType === 'faculty') {
            const savedFaculty = localStorage.getItem('diu_routine_selected_faculty');
            if (savedFaculty) {
              const found = getFacultyByCode(savedFaculty);
              if (found) {
                resolvedTarget = { type: 'faculty', faculty: found };
              }
            }
          }
        }

        if (!resolvedTarget) {
          const localSec = localStorage.getItem('diu_routine_selected_section');
          if (localSec) {
            const normalizedLocal = normalizeParentSectionId(localSec);
            const found = getSectionById(normalizedLocal) || getSectionById(localSec);
            if (found) {
              resolvedTarget = { type: 'section', section: found, subSection: validSub };
            }
          }
        }
      }

      if (resolvedTarget) {
        setActiveTarget(resolvedTarget);
        setHasSavedPreference(true);
      } else {
        setHasSavedPreference(false);
        setIsSectionPickerOpen(true);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setIsInitialized(true);
    }
  }, []);

  // Save selected section to state, localStorage & URL
  const handleSelectSection = (newSec: SectionMeta, subSection?: '1' | '2' | 'all') => {
    const finalSub = subSection || 'all';
    const newTarget: ActiveRoutineTarget = { type: 'section', section: newSec, subSection: finalSub };
    setActiveTarget(newTarget);
    setLiveSchedule(null);
    setSecondaryLiveSchedule(null);
    setHasSavedPreference(true);

    try {
      localStorage.setItem('diu_routine_selected_type', 'section');
      localStorage.setItem('diu_routine_selected_section', newSec.id);
      localStorage.setItem('diu_routine_selected_subsection', finalSub);
      if (typeof window !== 'undefined') {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete('teacher');
        newUrl.searchParams.delete('t');
        if (finalSub !== 'all') {
          newUrl.searchParams.set('sub', finalSub);
        } else {
          newUrl.searchParams.delete('sub');
        }
        newUrl.searchParams.set('section', newSec.id);
        newUrl.searchParams.delete('compare');
        newUrl.searchParams.delete('c');
        window.history.replaceState({}, '', newUrl.toString());
      }
    } catch (e) {
      console.warn('LocalStorage / URL write error:', e);
    }
  };

  // Save selected subsection to state, localStorage & URL
  const handleSelectSubSection = (newSub: '1' | '2' | 'all') => {
    setActiveTarget((prev) => {
      if (prev && prev.type === 'section') {
        return { type: 'section', section: prev.section, subSection: newSub };
      }
      return prev;
    });
    setHasSavedPreference(true);
    try {
      localStorage.setItem('diu_routine_selected_subsection', newSub);
      if (typeof window !== 'undefined') {
        const newUrl = new URL(window.location.href);
        if (newSub !== 'all') {
          newUrl.searchParams.set('sub', newSub);
        } else {
          newUrl.searchParams.delete('sub');
        }
        window.history.replaceState({}, '', newUrl.toString());
      }
    } catch (e) {
      console.warn('LocalStorage write error:', e);
    }
  };

  // Save selected faculty to state, localStorage & URL
  const handleSelectFaculty = (newFaculty: FacultyMeta) => {
    const newTarget: ActiveRoutineTarget = { type: 'faculty', faculty: newFaculty };
    setActiveTarget(newTarget);
    setLiveSchedule(null);
    setSecondaryLiveSchedule(null);
    setHasSavedPreference(true);

    try {
      localStorage.setItem('diu_routine_selected_type', 'faculty');
      localStorage.setItem('diu_routine_selected_faculty', newFaculty.code);
      if (typeof window !== 'undefined') {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete('section');
        newUrl.searchParams.delete('s');
        newUrl.searchParams.delete('sub');
        newUrl.searchParams.set('teacher', newFaculty.code);
        newUrl.searchParams.delete('compare');
        newUrl.searchParams.delete('c');
        window.history.replaceState({}, '', newUrl.toString());
      }
    } catch (e) {
      console.warn('LocalStorage / URL write error:', e);
    }
  };

  const handleVersionViewChange = useCallback((mode: VersionViewMode) => {
    setVersionView(mode);
    try {
      localStorage.setItem(VERSION_VIEW_KEY, mode);
      localStorage.setItem('diu_routine_version_view', mode);
      if (typeof window !== 'undefined') {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.set('view', mode === 'previous' ? 'prev' : mode);
        newUrl.searchParams.delete('version_view');
        window.history.replaceState({}, '', newUrl.toString());
      }
    } catch {
      // Ignore storage / history errors
    }
  }, []);

  const persistVersionPair = useCallback((nextBase: AnyRoutineVersionId, nextTarget: AnyRoutineVersionId) => {
    try {
      localStorage.setItem(BASE_VERSION_KEY, nextBase);
      localStorage.setItem(TARGET_VERSION_KEY, nextTarget);
      if (typeof window !== 'undefined') {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.set('base', nextBase);
        newUrl.searchParams.set('target', nextTarget);
        window.history.replaceState({}, '', newUrl.toString());
      }
    } catch {
      // Ignore storage / history errors
    }
  }, []);

  const handleBaseVersionChange = useCallback(
    (nextBase: AnyRoutineVersionId) => {
      setBaseVersionId(nextBase);
      persistVersionPair(nextBase, targetVersionId);
    },
    [persistVersionPair, targetVersionId]
  );

  const handleTargetVersionChange = useCallback(
    (nextTarget: AnyRoutineVersionId) => {
      setTargetVersionId(nextTarget);
      persistVersionPair(baseVersionId, nextTarget);
    },
    [persistVersionPair, baseVersionId]
  );

  const handleImportCustomJson = useCallback(
    async (file: File) => {
      const rec = await parseCustomRoutineFile(file);
      await saveCustomRoutine(rec);
      const nextList = await listCustomRoutines();
      setCustomRoutines(nextList);
      setTargetVersionId(rec.id);
      persistVersionPair(baseVersionId, rec.id);
      setReloadTrigger((p) => p + 1);
    },
    [baseVersionId, persistVersionPair]
  );

  const handleDeleteCustomJson = useCallback(
    async (id: CustomVersionId) => {
      await deleteCustomRoutine(id);
      const nextList = await listCustomRoutines();
      setCustomRoutines(nextList);
      if (targetVersionId === id) {
        setTargetVersionId(DEFAULT_TARGET_VERSION_ID);
        persistVersionPair(baseVersionId, DEFAULT_TARGET_VERSION_ID);
      }
      if (baseVersionId === id) {
        setBaseVersionId(DEFAULT_BASE_VERSION_ID);
        persistVersionPair(DEFAULT_BASE_VERSION_ID, targetVersionId === id ? DEFAULT_TARGET_VERSION_ID : targetVersionId);
      }
    },
    [baseVersionId, targetVersionId, persistVersionPair]
  );

  useEffect(() => {
    const load = () => {
      void listCustomRoutines().then((list) => {
        setCustomRoutines(list);
        setCustomLoaded(true);
      });
    };
    load();
    window.addEventListener(CUSTOM_ROUTINES_EVENT, load);

    const params = new URLSearchParams(window.location.search);
    const importUrl = params.get('importUrl');
    if (importUrl && /^https?:\/\//i.test(importUrl)) {
      void fetchCustomRoutineFromUrl(importUrl)
        .then(async (rec) => {
          await saveCustomRoutine(rec);
          const nextList = await listCustomRoutines();
          setCustomRoutines(nextList);
          setCustomLoaded(true);
          setTargetVersionId(rec.id);
          persistVersionPair(baseVersionId, rec.id);
          setReloadTrigger((p) => p + 1);
        })
        .catch((err) => {
          console.error('[importUrl] Failed to load live routine:', err);
        })
        .finally(() => {
          const cleaned = new URL(window.location.href);
          cleaned.searchParams.delete('importUrl');
          window.history.replaceState({}, '', cleaned.toString());
        });
    }

    return () => window.removeEventListener(CUSTOM_ROUTINES_EVENT, load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwapVersions = useCallback(() => {
    const nextBase = targetVersionId;
    const nextTarget = baseVersionId;
    setBaseVersionId(nextBase);
    setTargetVersionId(nextTarget);
    persistVersionPair(nextBase, nextTarget);
  }, [baseVersionId, targetVersionId, persistVersionPair]);

  // System-wide Routine Version Update handler
  const handleSystemWideVersionUpdate = useCallback((newVer: string) => {
    const formatted = newVer.startsWith('v') ? newVer : `v${newVer}`;
    console.info(`[System Update] Triggering system-wide routine version update to ${formatted}`);
    purgeOldVersionCaches(formatted);
    setRoutineVersion(formatted);
    setReloadTrigger((prev) => prev + 1);
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSectionPickerOpen((prev) => !prev);
      } else if (e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsSectionPickerOpen(true);
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handleOpenRoomFinder();
      } else if (e.key === '?') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-keyboard-shortcuts'));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Check routine version on mount (deduplicated client fetcher)
  useEffect(() => {
    let isCancelled = false;

    fetchRoutineVersionClient().then((data) => {
      if (isCancelled || !data?.success || !data.version) return;

      const serverVersion = String(data.version).trim();
      const storedVersion =
        typeof window !== 'undefined'
          ? localStorage.getItem(SYNCED_VERSION_KEY)
          : null;

      if (storedVersion && serverVersion === storedVersion) {
        return;
      }

      console.info(
        `[Routine Version] Upstream routine version updated to ${serverVersion}. Purging previous cache.`
      );
      purgeOldVersionCaches(serverVersion);
      setRoutineVersion(serverVersion);
      setReloadTrigger((prev) => prev + 1);
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  // Cache helpers for offline and instant retrieval namespaced by routine version pair
  const getCacheKey = useCallback(
    (target: ActiveRoutineTarget, ver?: string, bVer?: AnyRoutineVersionId, tVer?: AnyRoutineVersionId) => {
      const v = ver || routineVersion;
      const bv = bVer || baseVersionId;
      const tv = tVer || targetVersionId;
      if (target.type === 'faculty') {
        return `${CACHE_PREFIX}_${v}_${bv}_vs_${tv}_t_${target.faculty.code.toUpperCase()}`;
      }
      return `${CACHE_PREFIX}_${v}_${bv}_vs_${tv}_s_${target.section.id}_sub_${target.subSection}`;
    },
    [routineVersion, baseVersionId, targetVersionId]
  );

  // Stable string primitive representing what routine needs to be fetched
  const activeScheduleKey = useMemo(() => {
    if (!activeTarget) return null;
    return activeTarget.type === 'faculty'
      ? `faculty:${activeTarget.faculty.code.toUpperCase()}`
      : `section:${activeTarget.section.id.toUpperCase()}:${activeTarget.subSection}`;
  }, [activeTarget]);

  // Keep target and reload triggers tracked across renders
  const activeTargetRef = useRef(activeTarget);
  useEffect(() => {
    activeTargetRef.current = activeTarget;
  }, [activeTarget]);

  // Dedicated effect to fetch & cache active event overrides for the selected section or department
  useEffect(() => {
    let isCancelled = false;
    const secId = activeTarget && activeTarget.type === 'section' ? activeTarget.section.id : 'ALL';
    const eventsCacheKey = `diu_cached_events_v2_${secId}`;

    try {
      if (typeof window !== 'undefined') {
        const raw = localStorage.getItem(eventsCacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.events)) {
            setEventOverrides(parsed.events);
          }
        }
      }
    } catch {
      // Ignore parse errors
    }

    const cacheBuster = reloadTrigger > 0 ? `&t=${Date.now()}` : '';
    fetch(`/api/events?section=${encodeURIComponent(secId)}${cacheBuster}`)
      .then((res) => res.json())
      .then((evData) => {
        if (!isCancelled && evData.success && Array.isArray(evData.events)) {
          setEventOverrides(evData.events);
          try {
            if (typeof window !== 'undefined') {
              localStorage.setItem(
                eventsCacheKey,
                JSON.stringify({ events: evData.events, cachedAt: Date.now() })
              );
            }
          } catch {
            // Ignore storage quota errors
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to load event overrides:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeTarget, reloadTrigger]);

  const lastReloadTriggerRef = useRef(reloadTrigger);

  // Fetch live schedule (both new and previous versions)
  useEffect(() => {
    if (!isInitialized || !hasSavedPreference || !activeScheduleKey || !activeTargetRef.current) {
      return;
    }

    let isCancelled = false;
    const currentTarget = activeTargetRef.current;
    const currentVersion = routineVersion;
    const baseIsCustom = isCustomVersionId(baseVersionId);
    const targetIsCustom = isCustomVersionId(targetVersionId);

    // Handle any combination involving imported custom JSON routines
    if (baseIsCustom || targetIsCustom) {
      if (!customLoaded) return;
      const baseRec = baseIsCustom ? customRoutines.find((r) => r.id === baseVersionId) : undefined;
      const targetRec = targetIsCustom ? customRoutines.find((r) => r.id === targetVersionId) : undefined;

      const resolveLocal = (rec: CustomRoutineRecord, role: 'previous' | 'new') => {
        if (currentTarget.type === 'faculty') {
          return getCustomFacultyClasses(rec.dataset, currentTarget.faculty.code, role).classes;
        }
        return getCustomSectionClasses(rec.dataset, currentTarget.section.id, currentTarget.subSection, role);
      };

      // Both sides custom — fully client-side
      if (baseIsCustom && targetIsCustom) {
        setSecondaryLiveSchedule(baseRec ? resolveLocal(baseRec, 'previous') : []);
        setLiveSchedule(targetRec ? resolveLocal(targetRec, 'new') : []);
        setIsOfflineCached(false);
        setFetchError(false);
        setIsScheduleLoading(false);
        return;
      }

      // One custom, one built-in — fetch the built-in side and combine
      setIsScheduleLoading(true);
      const builtinId = baseIsCustom ? targetVersionId : baseVersionId;
      const endpoint =
        currentTarget.type === 'faculty'
          ? `/api/schedule?teacher=${encodeURIComponent(currentTarget.faculty.code)}&base=${encodeURIComponent(builtinId)}&target=${encodeURIComponent(builtinId)}`
          : `/api/schedule?section=${encodeURIComponent(currentTarget.section.id)}&sub=${currentTarget.subSection}&base=${encodeURIComponent(builtinId)}&target=${encodeURIComponent(builtinId)}`;

      fetch(endpoint)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (isCancelled) return;
          if (baseIsCustom) {
            setSecondaryLiveSchedule(baseRec ? resolveLocal(baseRec, 'previous') : []);
            setLiveSchedule(Array.isArray(data.classes) ? data.classes : []);
          } else {
            setSecondaryLiveSchedule(Array.isArray(data.previousClasses) ? data.previousClasses : []);
            setLiveSchedule(targetRec ? resolveLocal(targetRec, 'new') : []);
          }
          setIsOfflineCached(false);
          setFetchError(false);
        })
        .catch(() => {
          if (!isCancelled) {
            if (baseIsCustom) {
              setSecondaryLiveSchedule(baseRec ? resolveLocal(baseRec, 'previous') : []);
              setLiveSchedule([]);
            } else {
              setSecondaryLiveSchedule([]);
              setLiveSchedule(targetRec ? resolveLocal(targetRec, 'new') : []);
            }
          }
        })
        .finally(() => {
          if (!isCancelled) setIsScheduleLoading(false);
        });

      return () => {
        isCancelled = true;
      };
    }

    const cacheKey = getCacheKey(currentTarget, currentVersion, baseVersionId, targetVersionId);
    const isManualReload = lastReloadTriggerRef.current !== reloadTrigger;
    lastReloadTriggerRef.current = reloadTrigger;

    // 1. Try reading cached schedule from localStorage
    let cachedData: { classes: RoutineClass[]; previousClasses?: RoutineClass[]; version?: string } | null = null;
    try {
      if (typeof window !== 'undefined') {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            Array.isArray(parsed.classes) &&
            parsed.classes.length > 0 &&
            Array.isArray(parsed.previousClasses)
          ) {
            const hasLegacyCommonSection =
              currentTarget.type === 'faculty' &&
              parsed.classes.some((c: RoutineClass) => c.sectionId === 'Common');

            if (!hasLegacyCommonSection) {
              cachedData = {
                classes: parsed.classes,
                previousClasses: parsed.previousClasses,
                version: parsed.version || currentVersion,
              };
            }
          }
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }

    // If cached data exists and not manual reload, use cached data
    if (cachedData && !isManualReload) {
      setLiveSchedule(cachedData.classes);
      setSecondaryLiveSchedule(cachedData.previousClasses || []);
      setIsOfflineCached(false);
      setFetchError(false);
      setIsScheduleLoading(false);
      return;
    }

    if (cachedData && isManualReload) {
      setLiveSchedule(cachedData.classes);
      setSecondaryLiveSchedule(cachedData.previousClasses || []);
      setIsScheduleLoading(true);
    } else {
      setLiveSchedule(null);
      setSecondaryLiveSchedule(null);
      setIsScheduleLoading(true);
      setFetchError(false);
      setIsOfflineCached(false);
    }

    const versionParam = `&v=${encodeURIComponent(currentVersion)}&base=${encodeURIComponent(baseVersionId)}&target=${encodeURIComponent(targetVersionId)}`;
    const cacheBuster = isManualReload ? `&t=${Date.now()}` : '';
    const endpoint =
      currentTarget.type === 'faculty'
        ? `/api/schedule?teacher=${encodeURIComponent(currentTarget.faculty.code)}${versionParam}${cacheBuster}`
        : `/api/schedule?section=${currentTarget.section.id}&sub=${currentTarget.subSection}${versionParam}${cacheBuster}`;

    fetch(endpoint, isManualReload ? { cache: 'no-store' } : undefined)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isCancelled && data.success) {
          if (Array.isArray(data.classes)) {
            setLiveSchedule(data.classes);
            setSecondaryLiveSchedule(Array.isArray(data.previousClasses) ? data.previousClasses : []);
            setIsOfflineCached(false);
            setFetchError(false);
            try {
              if (typeof window !== 'undefined') {
                localStorage.setItem(
                  cacheKey,
                  JSON.stringify({
                    classes: data.classes,
                    previousClasses: data.previousClasses || [],
                    version: data.version || currentVersion,
                    cachedAt: Date.now(),
                  })
                );
                localStorage.setItem(SYNCED_VERSION_KEY, currentVersion);
              }
            } catch {
              // Ignore storage quota errors
            }
          }
          if (data.version && data.version !== routineVersion) {
            setRoutineVersion(data.version);
            if (typeof window !== 'undefined') {
              localStorage.setItem(SYNCED_VERSION_KEY, data.version);
            }
          }
          if (data.faculty && currentTarget.type === 'faculty') {
            setActiveTarget((prev) => {
              if (!prev || prev.type !== 'faculty') return prev;
              const f = prev.faculty;
              const nf = data.faculty;
              if (
                f.phone === nf.phone &&
                f.room === nf.room &&
                f.name === nf.name &&
                f.designation === nf.designation &&
                f.department === nf.department &&
                f.email === nf.email
              ) {
                return prev;
              }
              return { ...prev, faculty: { ...f, ...nf } };
            });
          }
        } else if (!isCancelled && !data.success) {
          throw new Error(data.error || 'Failed to fetch schedule');
        }
      })
      .catch((err) => {
        console.warn('Live routine fetch failed:', err);
        if (!isCancelled) {
          if (cachedData) {
            setIsOfflineCached(true);
            setFetchError(false);
          } else {
            setFetchError(true);
          }
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsScheduleLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [activeScheduleKey, isInitialized, hasSavedPreference, reloadTrigger, routineVersion, baseVersionId, targetVersionId, getCacheKey, customRoutines, customLoaded]);

  // Current real schedule (New version)
  const currentSchedule = useMemo(() => {
    if (!hasSavedPreference || !activeTarget) {
      return [];
    }
    return liveSchedule || [];
  }, [hasSavedPreference, activeTarget, liveSchedule]);

  // Secondary real schedule (Previous version)
  const secondarySchedule = useMemo(() => {
    return secondaryLiveSchedule || [];
  }, [secondaryLiveSchedule]);

  // Common gap visualization is removed as per requirements
  const sharedFreeSlotsMap: Record<DayOfWeek, FreeTimeSlot[]> = useMemo(
    () => ({
      SATURDAY: [],
      SUNDAY: [],
      MONDAY: [],
      TUESDAY: [],
      WEDNESDAY: [],
      THURSDAY: [],
    }),
    []
  );

  const customVersionMetas = useMemo(
    () => customRoutines.map(customRecordToMeta),
    [customRoutines]
  );
  const baseMeta = useMemo(
    () => getAnyVersionMeta(baseVersionId, customVersionMetas),
    [baseVersionId, customVersionMetas]
  );
  const targetMeta = useMemo(
    () => getAnyVersionMeta(targetVersionId, customVersionMetas),
    [targetVersionId, customVersionMetas]
  );
  const comparisonHref = useMemo(
    () => `/comparison?base=${encodeURIComponent(baseVersionId)}&target=${encodeURIComponent(targetVersionId)}`,
    [baseVersionId, targetVersionId]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-slate-100 antialiased pb-24 sm:pb-0 print:pb-0 relative transition-colors duration-150">
      {/* Background Ambience */}
      <div
        className="fixed inset-0 pointer-events-none -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(16,185,129,0.06),rgba(14,165,233,0.03),transparent_60%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-15%,rgba(16,185,129,0.08),rgba(14,165,233,0.04),transparent_70%)] print:hidden"
        aria-hidden="true"
      />

      {/* Top HUD Navbar */}
      <Navbar
        selectedSection={selectedSection}
        selectedSubSection={selectedSubSection}
        activeTarget={activeTarget}
        compareState={compareState}
        hasSavedPreference={hasSavedPreference}
        isOffline={isOfflineCached}
        onRetryOffline={() => {
          setIsScheduleLoading(true);
          setReloadTrigger((prev) => prev + 1);
        }}
        onOpenSectionPicker={() => {
          setIsSectionPickerOpen(true);
        }}
        onOpenRoomFinder={() => handleOpenRoomFinder()}
        comparisonHref={comparisonHref}
      />

      {/* Official Academic Print Header */}
      <div className="hidden print:block mx-auto max-w-7xl 2xl:max-w-[1600px] px-4 pt-4 mb-3 border-b-2 border-slate-900 pb-2 w-full">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Daffodil International University
            </h1>
            <p className="text-xs font-semibold text-slate-700">
              Department of Computer Science &amp; Engineering • Class Schedule
            </p>
          </div>
          <div className="text-right font-mono text-xs text-slate-700">
            {activeTarget?.type === 'faculty' ? (
              <>
                <div><strong className="text-slate-900 font-bold">{activeTarget.faculty.name}</strong></div>
                <div>Department: {activeTarget.faculty.department}</div>
                <div>
                  Semester: Fall 2026 • Timezone: Asia/Dhaka (UTC+6) • Routine:{' '}
                  <strong className="font-bold">
                    {versionView === 'both'
                      ? `Comparison (${baseMeta.shortLabel} vs ${targetMeta.shortLabel})`
                      : versionView === 'new'
                      ? `${targetMeta.label}`
                      : `${baseMeta.label}`}
                  </strong>
                </div>
              </>
            ) : selectedSection ? (
              <>
                <div>Section: <strong className="text-slate-900 font-bold">{selectedSection.id}</strong> ({selectedSection.batch})</div>
                <div>Subgroup: {selectedSubSection === 'all' ? 'All Classes' : `Sub ${selectedSection.sectionLetter}${selectedSubSection}`}</div>
                <div>
                  Semester: Fall 2026 • Timezone: Asia/Dhaka (UTC+6) • Routine:{' '}
                  <strong className="font-bold">
                    {versionView === 'both'
                      ? `Comparison (${baseMeta.shortLabel} vs ${targetMeta.shortLabel})`
                      : versionView === 'new'
                      ? `${targetMeta.label}`
                      : `${baseMeta.label}`}
                  </strong>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <main id="main-content" className="flex-1 w-full mx-auto max-w-7xl 2xl:max-w-[1600px] px-2 sm:px-6 pt-2 sm:pt-4 pb-6 space-y-3 sm:space-y-4 print:py-0 print:px-2">
        {/* Semantic H1 matching exact title and brand query */}
        <h1 className="sr-only">DIU Routine Calendar Sync | Daffodil International University</h1>

        {/* Fetch failure when no cached routine is available */}
        {fetchError && currentSchedule.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 backdrop-blur-xs my-6">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-4">
              <WifiOff className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">
              Unable to Load Routine
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mb-5 leading-relaxed">
              We couldn&apos;t reach the server and no previously cached routine was found for this selection. Check your internet connection and try again.
            </p>
            <button
              onClick={() => {
                setFetchError(false);
                setIsScheduleLoading(true);
                setReloadTrigger((prev) => prev + 1);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Try Again
            </button>
          </div>
        ) : !isInitialized || !hasSavedPreference || (isScheduleLoading && currentSchedule.length === 0) ? (
          <TimetableSkeleton viewMode={viewMode} isLoading={isScheduleLoading} />
        ) : (
          <TimetableGrid
            section={selectedSection}
            subSection={selectedSubSection}
            activeTarget={activeTarget}
            classes={currentSchedule}
            eventOverrides={eventOverrides}
            compareState={compareState}
            secondaryClasses={secondarySchedule}
            sharedFreeSlotsMap={sharedFreeSlotsMap}
            viewMode={viewMode}
            versionView={versionView}
            onVersionViewChange={handleVersionViewChange}
            baseVersionId={baseVersionId}
            targetVersionId={targetVersionId}
            customVersions={customVersionMetas}
            onBaseVersionChange={handleBaseVersionChange}
            onTargetVersionChange={handleTargetVersionChange}
            onSwapVersions={handleSwapVersions}
            onImportCustomJson={handleImportCustomJson}
            onDeleteCustomVersion={handleDeleteCustomJson}
            activeDay={activeDay}
            onActiveDayChange={setActiveDay}
            routineVersion={routineVersion}
            onVersionChange={handleSystemWideVersionUpdate}
            onOpenFacultyInfo={(code, origin) => handleOpenFacultyInfo(code, origin)}
            onOpenSectionInfo={handleOpenSectionInfo}
          />
        )}
      </main>

      {/* Persistent Mobile Bottom Bar */}
      <StickySyncBar
        section={selectedSection}
        subSection={selectedSubSection}
        activeTarget={activeTarget}
        compareState={compareState}
        hasSavedPreference={hasSavedPreference}
        onOpenSectionPicker={() => {
          setIsSectionPickerOpen(true);
        }}
        onOpenRoomFinder={() => handleOpenRoomFinder()}
        comparisonHref={comparisonHref}
      />

      {/* Unified Search Modal for Sections and Teachers */}
      <SectionSelector
        sections={ALL_SECTIONS}
        selectedSection={selectedSection}
        selectedSubSection={selectedSubSection}
        activeTarget={activeTarget}
        onSelectSection={handleSelectSection}
        onSelectSubSection={handleSelectSubSection}
        onSelectFaculty={handleSelectFaculty}
        onOpenRoomFinder={handleOpenRoomFinder}
        isOpen={isSectionPickerOpen}
        onClose={() => {
          setIsSectionPickerOpen(false);
        }}
      />

      {/* Room Finder Modal */}
      <RoomFinderModal
        isOpen={isRoomFinderOpen}
        initialRoom={roomFinderInitialRoom}
        onClose={() => {
          setIsRoomFinderOpen(false);
          setRoomFinderInitialRoom(null);
        }}
        onNavigateToSection={(sectionId) => {
          const parsed = splitSectionAndSubSection(sectionId);
          const sec = getSectionById(parsed.sectionId) || getSectionById(sectionId);
          if (sec) {
            handleSelectSection(sec, parsed.subSection || 'all');
          }
        }}
        onNavigateToFaculty={(facultyCode) => {
          const fac = getFacultyByCode(facultyCode);
          if (fac) {
            handleSelectFaculty(fac);
          } else {
            handleSelectFaculty({
              code: facultyCode,
              name: facultyCode,
              department: 'CSE',
            });
          }
        }}
      />

      {/* Faculty Profile Modal */}
      <FacultyInfoModal
        isOpen={isFacultyInfoOpen}
        facultyCode={facultyInfoCode}
        originPoint={facultyInfoOrigin}
        returnSectionId={facultyInfoReturnSection}
        initialFaculty={
          facultyInfoInitial ||
          (activeTarget?.type === 'faculty' && activeTarget.faculty.code === facultyInfoCode
            ? activeTarget.faculty
            : facultyInfoCode
            ? getFacultyByCode(facultyInfoCode) || undefined
            : undefined)
        }
        onClose={() => {
          setIsFacultyInfoOpen(false);
          setFacultyInfoCode(null);
          setFacultyInfoReturnSection(null);
          setFacultyInfoInitial(null);
          setFacultyInfoOrigin(null);
        }}
        onBackToSection={(sectionId: string) => {
          const sec = getSectionById(sectionId);
          if (sec) {
            handleSelectSection(sec);
          }
        }}
        onNavigateToFaculty={(fac: FacultyMeta) => {
          handleSelectFaculty(fac);
        }}
      />

      {/* Section Information Modal */}
      <SectionInfoModal
        isOpen={isSectionInfoOpen}
        sectionId={sectionInfoTargetId}
        initialClasses={
          activeTarget?.type === 'section' &&
          sectionInfoTargetId &&
          normalizeParentSectionId(sectionInfoTargetId) === activeTarget.section.id
            ? currentSchedule
            : undefined
        }
        onClose={() => {
          setIsSectionInfoOpen(false);
          setSectionInfoTargetId(null);
        }}
        onNavigateToSection={(sec: SectionMeta) => {
          handleSelectSection(sec);
        }}
        onOpenFacultyInfo={(code, initial, origin) => {
          handleOpenFacultyInfo(code, sectionInfoTargetId || undefined, initial, origin);
        }}
      />

      {/* App Footer */}
      <footer className="mt-auto w-full border-t border-slate-200/80 bg-slate-100/50 py-5 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:bg-slate-950/50 dark:text-slate-400 print:hidden">
        <div className="mx-auto max-w-2xl px-4 space-y-2.5">
          <div className="flex items-center justify-center gap-4 text-[11px]">
            <Link href={comparisonHref} className="hover:text-emerald-600 dark:hover:text-emerald-400 underline transition-colors">
              Comparison
            </Link>
            <button
              type="button"
              onClick={() => setIsSectionPickerOpen(true)}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 underline transition-colors cursor-pointer"
            >
              Change Routine
            </button>
          </div>

          <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-3 text-xs">
            <a
              href="https://github.com/6ayzid"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-800 hover:text-emerald-600 dark:text-slate-200 dark:hover:text-emerald-400 transition-colors"
            >
              <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span>@6ayzid</span>
            </a>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">•</span>
            <a
              href="https://linkedin.com/in/6ayzid"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 transition-colors"
            >
              <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v7.6h2.8v-7.6h-2.8M7.86 6.5a1.63 1.63 0 1 0 0 3.26 1.63 1.63 0 0 0 0-3.26z" />
              </svg>
              <span>LinkedIn</span>
            </a>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">•</span>
            <a
              href="https://t.me/bayzidx"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-sky-500 dark:text-slate-400 dark:hover:text-sky-400 transition-colors"
            >
              <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
              </svg>
              <span>Telegram</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
