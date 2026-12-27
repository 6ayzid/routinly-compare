import { RoutineClass, SectionMeta, FacultyMeta } from '@/types/schedule';
import { ALL_SECTIONS, getSectionById, normalizeParentSectionId } from '@/data/sections';
import { getFacultyByCode } from '@/data/faculty';
import { getCourseName } from '@/lib/courses';
import { extractSubSectionId } from '@/lib/course-utils';
import {
  DEFAULT_BASE_VERSION_ID,
  DEFAULT_TARGET_VERSION_ID,
  RoutineVersionId,
  getVersionMeta,
} from '@/data/version-catalog';
import { loadRoutineDataset } from '@/lib/routine-versions';

/**
 * Retrieves all registered university sections (170+ sections across Batches 63-73)
 */
export function getAllSections(): SectionMeta[] {
  return ALL_SECTIONS;
}

/**
 * Retrieves section metadata by ID (e.g., '68_D' or '70_Q')
 */
export function getSection(id: string): SectionMeta | undefined {
  return getSectionById(id);
}

/**
 * Retrieves schedule entries for a section with subsection filtering across
 * any selected pair of routine versions (Base A vs Target B).
 */
export async function getScheduleWithMeta(
  sectionId: string,
  subSection?: '1' | '2' | 'all' | null,
  baseVersionId: RoutineVersionId = DEFAULT_BASE_VERSION_ID,
  targetVersionId: RoutineVersionId = DEFAULT_TARGET_VERSION_ID
): Promise<{
  classes: RoutineClass[];
  previousClasses: RoutineClass[];
  version: string;
  previousVersion: string;
  baseVersionId: RoutineVersionId;
  targetVersionId: RoutineVersionId;
}> {
  const normalizedId = normalizeParentSectionId(sectionId);
  const [baseDataset, targetDataset] = await Promise.all([
    loadRoutineDataset(baseVersionId),
    loadRoutineDataset(targetVersionId),
  ]);

  const rawTarget = (targetDataset.sections || {})[normalizedId] || [];
  const enrichedTarget: RoutineClass[] = rawTarget.map((c) => ({
    ...c,
    courseTitle: getCourseName(c.courseCode) || c.courseTitle,
    teacherName: getFacultyByCode(c.teacherCode)?.name || c.teacherCode,
    subSection: c.subSection || extractSubSectionId(c) || null,
    versionType: 'new',
  }));

  const rawBase = (baseDataset.sections || {})[normalizedId] || [];
  const enrichedBase: RoutineClass[] = rawBase.map((c) => ({
    ...c,
    courseTitle: getCourseName(c.courseCode) || c.courseTitle,
    teacherName: getFacultyByCode(c.teacherCode)?.name || c.teacherCode,
    subSection: c.subSection || extractSubSectionId(c) || null,
    versionType: 'previous',
  }));

  return {
    classes: filterBySubSection(enrichedTarget, subSection),
    previousClasses: filterBySubSection(enrichedBase, subSection),
    version: getVersionMeta(targetVersionId).shortLabel,
    previousVersion: getVersionMeta(baseVersionId).shortLabel,
    baseVersionId,
    targetVersionId,
  };
}

export async function getScheduleForSection(
  sectionId: string,
  subSection?: '1' | '2' | 'all' | null,
  targetVersionId: RoutineVersionId = DEFAULT_TARGET_VERSION_ID
): Promise<RoutineClass[]> {
  const res = await getScheduleWithMeta(sectionId, subSection, DEFAULT_BASE_VERSION_ID, targetVersionId);
  return res.classes;
}

const DAY_ORDER: Record<string, number> = {
  SATURDAY: 0,
  SUNDAY: 1,
  MONDAY: 2,
  TUESDAY: 3,
  WEDNESDAY: 4,
  THURSDAY: 5,
};

function deduplicateAndSortClasses(classes: RoutineClass[]): RoutineClass[] {
  const map = new Map<string, RoutineClass>();

  for (const c of classes) {
    const cleanCourse = c.courseCode.split('(')[0].trim();
    const key = `${c.dayOfWeek}_${c.startTime}_${c.endTime}_${cleanCourse}_${c.room}`;

    if (map.has(key)) {
      const existing = map.get(key)!;
      if (c.sectionId && !existing.sectionId.includes(c.sectionId)) {
        existing.sectionId = `${existing.sectionId}, ${c.sectionId}`;
      }
    } else {
      map.set(key, { ...c });
    }
  }

  const results = Array.from(map.values());
  results.sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.dayOfWeek] ?? 0) - (DAY_ORDER[b.dayOfWeek] ?? 0);
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });

  return results;
}

/**
 * Retrieves faculty schedules across any selected pair of routine versions (Base A vs Target B).
 */
export async function getScheduleForFacultyWithMeta(
  teacherCode: string,
  baseVersionId: RoutineVersionId = DEFAULT_BASE_VERSION_ID,
  targetVersionId: RoutineVersionId = DEFAULT_TARGET_VERSION_ID
): Promise<{
  classes: RoutineClass[];
  previousClasses: RoutineClass[];
  version: string;
  previousVersion: string;
  baseVersionId: RoutineVersionId;
  targetVersionId: RoutineVersionId;
  faculty: FacultyMeta;
}> {
  const cleanCode = teacherCode.trim().toUpperCase();
  const faculty = getFacultyByCode(cleanCode) || {
    code: cleanCode,
    name: cleanCode,
    department: 'CSE',
  };

  const allCodes = new Set<string>([
    cleanCode,
    ...(faculty.aliases || []).map((a) => a.toUpperCase()),
  ]);

  const [baseDataset, targetDataset] = await Promise.all([
    loadRoutineDataset(baseVersionId),
    loadRoutineDataset(targetVersionId),
  ]);

  const targetTeacherClasses: RoutineClass[] = [];
  const targetTeachersMap = (targetDataset.teachers || {}) as Record<string, RoutineClass[]>;
  for (const code of allCodes) {
    if (targetTeachersMap[code]) {
      targetTeacherClasses.push(...targetTeachersMap[code]);
    }
  }

  const baseTeacherClasses: RoutineClass[] = [];
  const baseTeachersMap = (baseDataset.teachers || {}) as Record<string, RoutineClass[]>;
  for (const code of allCodes) {
    if (baseTeachersMap[code]) {
      baseTeacherClasses.push(...baseTeachersMap[code]);
    }
  }

  const enrichedTarget = targetTeacherClasses.map((c) => ({
    ...c,
    courseTitle: getCourseName(c.courseCode) || c.courseTitle,
    teacherName: faculty.name,
    versionType: 'new' as const,
  }));

  const enrichedBase = baseTeacherClasses.map((c) => ({
    ...c,
    courseTitle: getCourseName(c.courseCode) || c.courseTitle,
    teacherName: faculty.name,
    versionType: 'previous' as const,
  }));

  return {
    classes: deduplicateAndSortClasses(enrichedTarget),
    previousClasses: deduplicateAndSortClasses(enrichedBase),
    version: getVersionMeta(targetVersionId).shortLabel,
    previousVersion: getVersionMeta(baseVersionId).shortLabel,
    baseVersionId,
    targetVersionId,
    faculty,
  };
}

export async function getScheduleForFaculty(teacherCode: string): Promise<RoutineClass[]> {
  const res = await getScheduleForFacultyWithMeta(teacherCode);
  return res.classes;
}

function filterBySubSection(
  classes: RoutineClass[],
  subSection?: '1' | '2' | 'all' | null
): RoutineClass[] {
  if (!subSection || subSection === 'all') {
    return classes;
  }
  return classes.filter((c) => {
    const effectiveSub = c.subSection || extractSubSectionId(c);
    // Keep all common theory classes
    if (!effectiveSub) {
      return true;
    }
    // Keep only the selected lab subsection (e.g. D1 or D2)
    return effectiveSub === subSection;
  });
}

/**
 * Google Sheet CSV Live Data Adapter
 */
export async function fetchScheduleFromGoogleSheet(
  csvUrl: string,
  targetSectionId: string
): Promise<RoutineClass[]> {
  const response = await fetch(csvUrl, { next: { revalidate: 60 } });
  if (!response.ok) {
    throw new Error(`Failed to fetch Google Sheet CSV: ${response.statusText}`);
  }
  const csvText = await response.text();
  const rows = csvText.split(/\r?\n/).filter((r) => r.trim().length > 0);
  if (rows.length <= 1) return [];

  const headers = rows[0].split(',').map((h) => h.trim().toLowerCase());
  const results: RoutineClass[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].split(',').map((c) => c.trim());
    if (cols.length < headers.length) continue;

    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = cols[idx];
    });

    if (rowObj.sectionid?.toUpperCase() === targetSectionId.toUpperCase()) {
      results.push({
        id: `${targetSectionId}-${rowObj.coursecode}-${rowObj.dayofweek}-${rowObj.starttime?.replace(':', '')}`,
        batch: targetSectionId.split('_')[0],
        section: targetSectionId.split('_')[1],
        sectionId: targetSectionId,
        subSection: (rowObj.subsection as '1' | '2') || null,
        courseCode: rowObj.coursecode || '',
        courseTitle: rowObj.coursetitle || '',
        teacherCode: rowObj.teachercode || '',
        teacherName: rowObj.teachername || '',
        room: rowObj.room || '',
        dayOfWeek: (rowObj.dayofweek?.toUpperCase() as RoutineClass['dayOfWeek']) || 'SATURDAY',
        startTime: rowObj.starttime || '08:30',
        endTime: rowObj.endtime || '10:00',
        type: (rowObj.type as 'Theory' | 'Lab') || 'Theory',
      });
    }
  }

  return results;
}
