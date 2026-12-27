import { getFacultyByCode } from '@/data/faculty';
import { normalizeParentSectionId } from '@/data/sections';
import { getCourseName } from '@/lib/courses';
import { extractSubSectionId } from '@/lib/course-utils';
import { computeClientBenchmarks } from '@/lib/client-audit';
import type { CustomVersionId, RoutineVersionMeta } from '@/data/version-catalog';
import type { DayOfWeek, FacultyMeta, RoutineClass } from '@/types/schedule';

export interface CustomRoutineDataset {
  version: string;
  totalClasses?: number;
  totalSections?: number;
  totalTeachers?: number;
  sections: Record<string, RoutineClass[]>;
  teachers: Record<string, RoutineClass[]>;
}

export interface CustomRoutineRecord {
  id: CustomVersionId;
  label: string;
  shortLabel: string;
  fileName: string;
  importedAt: string;
  dataset: CustomRoutineDataset;
  benchmarks: Record<string, number>;
}

const DB_NAME = 'routinly_compare_custom_v1';
const STORE_NAME = 'routines';
export const CUSTOM_ROUTINES_EVENT = 'routinly-custom-routines-changed';

const SLOT_START_24 = ['08:30', '10:00', '11:30', '13:00', '14:30', '16:00'];
const SLOT_END_24 = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30'];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCustomRoutines(): Promise<CustomRoutineRecord[]> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return [];
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as CustomRoutineRecord[];
        list.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomRoutine(record: CustomRoutineRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  window.dispatchEvent(new CustomEvent(CUSTOM_ROUTINES_EVENT));
}

export async function deleteCustomRoutine(id: CustomVersionId): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  window.dispatchEvent(new CustomEvent(CUSTOM_ROUTINES_EVENT));
}

export function customRecordToMeta(rec: CustomRoutineRecord): RoutineVersionMeta {
  return {
    id: rec.id,
    label: rec.label,
    shortLabel: rec.shortLabel,
    tag: `Imported · ${rec.fileName}`,
    isOfficial: false,
    isLatest: false,
    isCustom: true,
    order: 100,
  };
}

interface RawSolverEvent {
  event_id?: string;
  course?: string;
  display_course?: string;
  component_type?: string;
  kind?: string;
  section?: string;
  subgroup?: string | null;
  teacher?: string;
  day?: string;
  start_slot?: number;
  duration?: number;
  room?: string;
}

function convertRawEventsToDataset(rawEvents: RawSolverEvent[], label: string): CustomRoutineDataset {
  const sections: Record<string, RoutineClass[]> = {};
  const teachers: Record<string, RoutineClass[]> = {};

  rawEvents.forEach((ev, idx) => {
    const rawSec = String(ev.section || '').trim();
    const display = String(ev.display_course || `${ev.course || ''}(${rawSec})`).trim();
    const cleaned = rawSec.replace(/\([^)]*\)/g, '').trim();
    let parentId = cleaned || 'Common';
    let sub: '1' | '2' | null = null;
    const m1 = cleaned.match(/^([0-9]+_[A-Za-z]+)([12])$/);
    const m2 = cleaned.match(/^(.+)_([12])$/);
    if (m1) {
      parentId = m1[1];
      sub = m1[2] as '1' | '2';
    } else if (m2) {
      parentId = m2[1];
      sub = m2[2] as '1' | '2';
    }
    const parts = parentId.split('_');
    const batch = /^\d+$/.test(parts[0]) ? parts[0] : 'Batch';
    const sectionLetter = batch !== 'Batch' && parts.length === 2 ? parts[1] : parentId;
    const sIdx = Math.max(1, Math.min(6, Number(ev.start_slot ?? 1)));
    const dur = Math.max(1, Number(ev.duration ?? 1));
    const eIdx = Math.max(sIdx, Math.min(6, sIdx + dur - 1));
    const dayUpper = String(ev.day || 'SATURDAY').trim().toUpperCase() as DayOfWeek;
    const cleanCourse = String(ev.course || display.split('(')[0]).trim().toUpperCase();
    const tCode = String(ev.teacher || '').trim().toUpperCase();
    const isLab = ev.component_type === 'lab' || ev.kind === 'lab' || dur >= 2;

    const item: RoutineClass = {
      id: ev.event_id || `${parentId}-${cleanCourse}-${idx + 1}`,
      batch,
      section: sectionLetter,
      sectionId: parentId,
      subSection: sub,
      courseCode: display,
      courseTitle: getCourseName(cleanCourse),
      teacherCode: tCode,
      teacherName: getFacultyByCode(tCode)?.name || tCode,
      room: String(ev.room || 'TBA').trim(),
      dayOfWeek: dayUpper,
      startTime: SLOT_START_24[sIdx - 1],
      endTime: SLOT_END_24[eIdx - 1],
      type: isLab ? 'Lab' : 'Theory',
      color: isLab ? 'blue' : 'indigo',
    };

    if (!sections[parentId]) sections[parentId] = [];
    sections[parentId].push(item);

    if (tCode) {
      if (!teachers[tCode]) teachers[tCode] = [];
      teachers[tCode].push(item);
    }
  });

  return {
    version: label,
    totalClasses: rawEvents.length,
    totalSections: Object.keys(sections).length,
    totalTeachers: Object.keys(teachers).length,
    sections,
    teachers,
  };
}

function slugify(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/\.json$/i, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'imported'
  );
}

export async function parseCustomRoutineFile(file: File): Promise<CustomRoutineRecord> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Record<string, unknown> | RawSolverEvent[];
  const baseName = file.name.replace(/\.json$/i, '');

  let dataset: CustomRoutineDataset;
  let embeddedAudit: Record<string, unknown> | null = null;
  let rawLabel = baseName;

  if (Array.isArray(parsed)) {
    dataset = convertRawEventsToDataset(parsed, baseName);
  } else if (parsed && typeof parsed === 'object') {
    if (typeof parsed.version === 'string' && parsed.version.trim()) {
      rawLabel = parsed.version.trim();
    }
    if (parsed.audit_metrics && typeof parsed.audit_metrics === 'object') {
      embeddedAudit = parsed.audit_metrics as Record<string, unknown>;
    }
    if (
      parsed.sections &&
      typeof parsed.sections === 'object' &&
      parsed.teachers &&
      typeof parsed.teachers === 'object'
    ) {
      dataset = {
        version: rawLabel,
        totalClasses: Number(parsed.totalClasses || 0),
        totalSections: Object.keys(parsed.sections as Record<string, unknown>).length,
        totalTeachers: Object.keys(parsed.teachers as Record<string, unknown>).length,
        sections: parsed.sections as Record<string, RoutineClass[]>,
        teachers: parsed.teachers as Record<string, RoutineClass[]>,
      };
    } else if (Array.isArray(parsed.schedule_events)) {
      dataset = convertRawEventsToDataset(
        parsed.schedule_events as RawSolverEvent[],
        rawLabel
      );
    } else {
      throw new Error(
        'Unsupported JSON format. Export a Compare JSON from Routinly or upload generated_schedule_events.json.'
      );
    }
  } else {
    throw new Error('Invalid JSON file.');
  }

  const shortClean = rawLabel
    .replace(/^Routinly\s+/i, '')
    .replace(/\s*\(Committee Studio\)\s*/i, '')
    .trim();
  const shortLabel = (shortClean || 'Custom').slice(0, 10);
  const slug = `${slugify(baseName)}-${Date.now().toString(36).slice(-4)}`;
  const benchmarks = computeClientBenchmarks(dataset, embeddedAudit);

  return {
    id: `custom:${slug}`,
    label: rawLabel.length > 32 ? `${rawLabel.slice(0, 30)}…` : rawLabel,
    shortLabel,
    fileName: file.name,
    importedAt: new Date().toISOString(),
    dataset,
    benchmarks,
  };
}

const DAY_ORDER: Record<string, number> = {
  SATURDAY: 0,
  SUNDAY: 1,
  MONDAY: 2,
  TUESDAY: 3,
  WEDNESDAY: 4,
  THURSDAY: 5,
};

export function getCustomSectionClasses(
  dataset: CustomRoutineDataset,
  sectionId: string,
  subSection: '1' | '2' | 'all' | null,
  role: 'previous' | 'new'
): RoutineClass[] {
  const normId = normalizeParentSectionId(sectionId);
  const raw = dataset.sections?.[normId] || dataset.sections?.[sectionId] || [];
  const enriched = raw.map((c) => ({
    ...c,
    courseTitle: getCourseName(c.courseCode) || c.courseTitle,
    teacherName: getFacultyByCode(c.teacherCode)?.name || c.teacherCode,
    subSection: c.subSection || extractSubSectionId(c) || null,
    versionType: role,
  }));
  if (!subSection || subSection === 'all') return enriched;
  return enriched.filter((c) => {
    const eff = c.subSection || extractSubSectionId(c);
    return !eff || eff === subSection;
  });
}

export function getCustomFacultyClasses(
  dataset: CustomRoutineDataset,
  teacherCode: string,
  role: 'previous' | 'new'
): { classes: RoutineClass[]; faculty: FacultyMeta } {
  const cleanCode = teacherCode.trim().toUpperCase();
  const faculty = getFacultyByCode(cleanCode) || {
    code: cleanCode,
    name: cleanCode,
    department: 'CSE',
  };
  const allCodes = new Set([cleanCode, ...(faculty.aliases || []).map((a) => a.toUpperCase())]);
  const collected: RoutineClass[] = [];
  for (const code of allCodes) {
    const arr = dataset.teachers?.[code];
    if (arr) collected.push(...arr);
  }
  const map = new Map<string, RoutineClass>();
  for (const c of collected) {
    const cleanCourse = c.courseCode.split('(')[0].trim();
    const key = `${c.dayOfWeek}_${c.startTime}_${c.endTime}_${cleanCourse}_${c.room}`;
    if (map.has(key)) {
      const ex = map.get(key)!;
      if (c.sectionId && !ex.sectionId.includes(c.sectionId)) {
        ex.sectionId = `${ex.sectionId}, ${c.sectionId}`;
      }
    } else {
      map.set(key, {
        ...c,
        courseTitle: getCourseName(c.courseCode) || c.courseTitle,
        teacherName: faculty.name,
        versionType: role,
      });
    }
  }
  const sorted = Array.from(map.values()).sort((a, b) => {
    const dd = (DAY_ORDER[a.dayOfWeek] ?? 0) - (DAY_ORDER[b.dayOfWeek] ?? 0);
    return dd !== 0 ? dd : a.startTime.localeCompare(b.startTime);
  });
  return { classes: sorted, faculty };
}
