import { RoutineClass } from '@/types/schedule';
import { RoutineVersionId } from '@/data/version-catalog';

export interface RoutineDataset {
  version: string;
  totalClasses?: number;
  totalSections?: number;
  totalTeachers?: number;
  sections: Record<string, RoutineClass[]>;
  teachers: Record<string, RoutineClass[]>;
  rooms?: Record<string, RoutineClass[]>;
}

const datasetCache = new Map<RoutineVersionId, RoutineDataset>();

export async function loadRoutineDataset(id: RoutineVersionId): Promise<RoutineDataset> {
  const cached = datasetCache.get(id);
  if (cached) return cached;

  let mod: { default: unknown };
  switch (id) {
    case 'official-v5.1':
      mod = await import('@/data/previous-routine.json');
      break;
    case 'v2.2':
      mod = await import('@/data/new-routine.json');
      break;
    case 'v2.1':
      mod = await import('@/data/versions/v2.1.json');
      break;
    case 'v2.0':
      mod = await import('@/data/versions/v2.0.json');
      break;
    case 'v1.9':
      mod = await import('@/data/versions/v1.9.json');
      break;
    case 'v1.8':
      mod = await import('@/data/versions/v1.8.json');
      break;
    case 'v1.7':
      mod = await import('@/data/versions/v1.7.json');
      break;
    case 'v1.6':
      mod = await import('@/data/versions/v1.6.json');
      break;
    case 'v1.5':
      mod = await import('@/data/versions/v1.5.json');
      break;
    default:
      mod = await import('@/data/new-routine.json');
      break;
  }

  const dataset = mod.default as RoutineDataset;
  datasetCache.set(id, dataset);
  return dataset;
}
