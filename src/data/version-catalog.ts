export type RoutineVersionId =
  | 'official-v5.1'
  | 'v2.2'
  | 'v2.1'
  | 'v2.0'
  | 'v1.9'
  | 'v1.8'
  | 'v1.7'
  | 'v1.6'
  | 'v1.5';

export type CustomVersionId = `custom:${string}`;
export type AnyRoutineVersionId = RoutineVersionId | CustomVersionId;

export interface RoutineVersionMeta {
  id: AnyRoutineVersionId;
  label: string;
  shortLabel: string;
  tag: string;
  isOfficial: boolean;
  isLatest: boolean;
  isCustom?: boolean;
  order: number;
}

export const ROUTINE_VERSIONS: RoutineVersionMeta[] = [
  {
    id: 'v2.2',
    label: 'Routinly v2.2',
    shortLabel: 'v2.2',
    tag: 'Latest · 22 5d Tea · 77 Sandwiches',
    isOfficial: false,
    isLatest: true,
    order: 8,
  },
  {
    id: 'v2.1',
    label: 'Routinly v2.1',
    shortLabel: 'v2.1',
    tag: '35 5d Tea · 65 Sandwiches',
    isOfficial: false,
    isLatest: false,
    order: 7,
  },
  {
    id: 'v2.0',
    label: 'Routinly v2.0',
    shortLabel: 'v2.0',
    tag: 'Elevators & Equity',
    isOfficial: false,
    isLatest: false,
    order: 6,
  },
  {
    id: 'v1.9',
    label: 'Routinly v1.9',
    shortLabel: 'v1.9',
    tag: 'Compact Days · 56 5d Tea',
    isOfficial: false,
    isLatest: false,
    order: 5,
  },
  {
    id: 'v1.8',
    label: 'Routinly v1.8',
    shortLabel: 'v1.8',
    tag: 'Min Slot-6 (62 Floor)',
    isOfficial: false,
    isLatest: false,
    order: 4,
  },
  {
    id: 'v1.7',
    label: 'Routinly v1.7',
    shortLabel: 'v1.7',
    tag: 'Lab Sandwiches (55)',
    isOfficial: false,
    isLatest: false,
    order: 3,
  },
  {
    id: 'v1.6',
    label: 'Routinly v1.6',
    shortLabel: 'v1.6',
    tag: 'First Ergonomics LNS',
    isOfficial: false,
    isLatest: false,
    order: 2,
  },
  {
    id: 'v1.5',
    label: 'Routinly v1.5',
    shortLabel: 'v1.5',
    tag: 'Hard-Constraint Base',
    isOfficial: false,
    isLatest: false,
    order: 1,
  },
  {
    id: 'official-v5.1',
    label: 'Official V5.1',
    shortLabel: 'V5.1',
    tag: 'Published · 8 Nov 2026',
    isOfficial: true,
    isLatest: false,
    order: 0,
  },
];

export const EVOLUTION_ORDER: RoutineVersionId[] = [
  'official-v5.1',
  'v1.5',
  'v1.6',
  'v1.7',
  'v1.8',
  'v1.9',
  'v2.0',
  'v2.1',
  'v2.2',
];

export const DEFAULT_BASE_VERSION_ID: RoutineVersionId = 'official-v5.1';
export const DEFAULT_TARGET_VERSION_ID: RoutineVersionId = 'v2.2';

const VERSION_MAP = new Map<string, RoutineVersionMeta>(
  ROUTINE_VERSIONS.map((v) => [v.id, v])
);

export function isCustomVersionId(id: string | null | undefined): id is CustomVersionId {
  return typeof id === 'string' && id.startsWith('custom:');
}

export function isValidVersionId(id: string | null | undefined): id is RoutineVersionId {
  if (!id) return false;
  return VERSION_MAP.has(id.trim());
}

export function normalizeVersionId(
  id: string | null | undefined,
  fallback: RoutineVersionId
): RoutineVersionId {
  if (!id) return fallback;
  const trimmed = id.trim().toLowerCase();
  if (
    trimmed === 'v5.1' ||
    trimmed === '5.1' ||
    trimmed === 'prev' ||
    trimmed === 'previous' ||
    trimmed === 'official'
  ) {
    return 'official-v5.1';
  }
  if (trimmed === 'new' || trimmed === 'latest') {
    return 'v2.2';
  }
  if (isValidVersionId(trimmed)) return trimmed;
  if (isValidVersionId(id)) return id;
  return fallback;
}

export function normalizeAnyVersionId(
  id: string | null | undefined,
  fallback: AnyRoutineVersionId,
  customIds?: string[]
): AnyRoutineVersionId {
  if (isCustomVersionId(id)) {
    if (!customIds || customIds.includes(id)) return id;
  }
  if (isCustomVersionId(fallback)) {
    if (!id) return fallback;
  }
  return normalizeVersionId(id, isCustomVersionId(fallback) ? DEFAULT_TARGET_VERSION_ID : fallback);
}

export function getVersionMeta(id: RoutineVersionId): RoutineVersionMeta {
  return VERSION_MAP.get(id) || VERSION_MAP.get(DEFAULT_TARGET_VERSION_ID)!;
}

export function getAnyVersionMeta(
  id: AnyRoutineVersionId,
  customList?: RoutineVersionMeta[]
): RoutineVersionMeta {
  if (isCustomVersionId(id)) {
    const found = customList?.find((c) => c.id === id);
    if (found) return found;
    const raw = id.slice('custom:'.length) || 'Custom';
    return {
      id,
      label: raw,
      shortLabel: raw.slice(0, 8),
      tag: 'Imported JSON',
      isOfficial: false,
      isLatest: false,
      isCustom: true,
      order: 99,
    };
  }
  return getVersionMeta(id);
}
