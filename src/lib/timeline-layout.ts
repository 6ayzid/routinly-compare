import { RoutineClass } from '@/types/schedule';
import { timeToMinutes } from './time-utils';

export const TIMELINE_START_HOUR = 8.5; // 8:30 AM (510 mins)
export const TIMELINE_END_HOUR = 17.5; // 5:30 PM (1050 mins)
export const TIMELINE_TOTAL_MINUTES = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * 60; // 540 mins

export interface TimeSlotColumn {
  id: string;
  start: string;
  end: string;
  label: string;
  shortLabel: string;
  startPercent: number;
  widthPercent: number;
}

export const TIME_SLOT_COLUMNS: TimeSlotColumn[] = [
  { id: 'slot-1', start: '08:30', end: '10:00', label: '8:30 – 10:00', shortLabel: '8:30', startPercent: 0, widthPercent: 100 / 6 },
  { id: 'slot-2', start: '10:00', end: '11:30', label: '10:00 – 11:30', shortLabel: '10:00', startPercent: (1 / 6) * 100, widthPercent: 100 / 6 },
  { id: 'slot-3', start: '11:30', end: '13:00', label: '11:30 – 1:00', shortLabel: '11:30', startPercent: (2 / 6) * 100, widthPercent: 100 / 6 },
  { id: 'slot-4', start: '13:00', end: '14:30', label: '1:00 – 2:30', shortLabel: '1:00', startPercent: (3 / 6) * 100, widthPercent: 100 / 6 },
  { id: 'slot-5', start: '14:30', end: '16:00', label: '2:30 – 4:00', shortLabel: '2:30', startPercent: (4 / 6) * 100, widthPercent: 100 / 6 },
  { id: 'slot-6', start: '16:00', end: '17:30', label: '4:00 – 5:30', shortLabel: '4:00', startPercent: (5 / 6) * 100, widthPercent: 100 / 6 },
];

export interface HourlyMark {
  hour: number;
  label: string;
  topPercent: number;
}

export const HOURLY_MARKS: HourlyMark[] = TIME_SLOT_COLUMNS.map((slot, idx) => ({
  hour: TIMELINE_START_HOUR + idx * 1.5,
  label: slot.label,
  topPercent: slot.startPercent,
}));

export interface PositionedEvent {
  event: RoutineClass;
  topPercent: number;    // Horizontal start % along 08:30–17:30
  heightPercent: number; // Horizontal width % along 08:30–17:30
  leftPercent: number;   // Sub-lane start % (vertical in swapped matrix)
  widthPercent: number;  // Sub-lane height % (vertical in swapped matrix)
  laneIndex: number;
  laneCount: number;
  startMinutes: number;
  endMinutes: number;
  formattedRange: string;
}

/**
 * Formats a 24-hour time range to Google Calendar compact style:
 * e.g. ("08:30", "11:30") -> "8:30 – 11:30am"
 * e.g. ("13:00", "14:30") -> "1 – 2:30pm"
 * e.g. ("14:30", "16:00") -> "2:30 – 4pm"
 * e.g. ("16:00", "17:30") -> "4 – 5:30pm"
 */
export function formatGCalTimeRange(start24: string, end24: string): string {
  const formatSingle = (timeStr: string, includePeriod: boolean) => {
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10) || 0;
    const period = h >= 12 ? 'pm' : 'am';
    h = h % 12;
    if (h === 0) h = 12;
    const timeFormatted = m === 0 ? `${h}` : `${h}:${m.toString().padStart(2, '0')}`;
    return includePeriod ? `${timeFormatted}${period}` : timeFormatted;
  };

  const [sH] = start24.split(':').map(Number);
  const [eH] = end24.split(':').map(Number);
  const samePeriod = (sH >= 12 && eH >= 12) || (sH < 12 && eH < 12);

  const startPart = formatSingle(start24, !samePeriod);
  const endPart = formatSingle(end24, true);

  return `${startPart} – ${endPart}`;
}

/**
 * Positions classes onto a continuous 08:30–17:30 timeline with collision detection and lane sharing.
 */
export function layoutDayEvents(classes: RoutineClass[]): PositionedEvent[] {
  if (!classes || classes.length === 0) return [];

  const timelineStartMins = TIMELINE_START_HOUR * 60;
  const timelineEndMins = TIMELINE_END_HOUR * 60;

  // 1. Calculate time bounds for each class
  const baseEvents = classes.map((c) => {
    const startMinutes = timeToMinutes(c.startTime);
    const endMinutes = timeToMinutes(c.endTime);

    const clampedStart = Math.max(timelineStartMins, startMinutes);
    const clampedEnd = Math.min(timelineEndMins, endMinutes);

    const topPercent = Math.max(0, ((clampedStart - timelineStartMins) / TIMELINE_TOTAL_MINUTES) * 100);
    const heightPercent = Math.max(3, ((clampedEnd - clampedStart) / TIMELINE_TOTAL_MINUTES) * 100);

    return {
      event: c,
      startMinutes,
      endMinutes,
      topPercent,
      heightPercent,
      formattedRange: formatGCalTimeRange(c.startTime, c.endTime),
    };
  });

  // Sort by start time ascending, then by duration descending, then previous before new
  baseEvents.sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    const durA = a.endMinutes - a.startMinutes;
    const durB = b.endMinutes - b.startMinutes;
    if (durA !== durB) return durB - durA;
    if (a.event.versionType === 'previous' && b.event.versionType === 'new') return -1;
    if (a.event.versionType === 'new' && b.event.versionType === 'previous') return 1;
    return 0;
  });

  // 2. Group into overlapping clusters (interval partitioning)
  const clusters: typeof baseEvents[] = [];
  let currentCluster: typeof baseEvents = [];
  let clusterMaxEnd = -1;

  for (const ev of baseEvents) {
    if (currentCluster.length === 0) {
      currentCluster.push(ev);
      clusterMaxEnd = ev.endMinutes;
    } else if (ev.startMinutes < clusterMaxEnd) {
      currentCluster.push(ev);
      clusterMaxEnd = Math.max(clusterMaxEnd, ev.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterMaxEnd = ev.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // 3. Assign lanes/columns within each cluster
  const result: PositionedEvent[] = [];

  for (const cluster of clusters) {
    const columns: number[] = [];
    const eventCols: number[] = [];

    for (const ev of cluster) {
      let placedCol = -1;
      for (let i = 0; i < columns.length; i++) {
        if (ev.startMinutes >= columns[i]) {
          columns[i] = ev.endMinutes;
          placedCol = i;
          break;
        }
      }
      if (placedCol === -1) {
        columns.push(ev.endMinutes);
        placedCol = columns.length - 1;
      }
      eventCols.push(placedCol);
    }

    const numCols = columns.length;

    for (let i = 0; i < cluster.length; i++) {
      const ev = cluster[i];
      const colIndex = eventCols[i];
      const leftPercent = (colIndex / numCols) * 100;
      const widthPercent = 100 / numCols;

      result.push({
        ...ev,
        leftPercent,
        widthPercent,
        laneIndex: colIndex,
        laneCount: numCols,
      });
    }
  }

  return result;
}

/**
 * Calculates current time line position in percentage (0 to 100) along 08:30–17:30.
 * Returns null if outside the 8:30 AM – 5:30 PM timeline.
 */
export function getCurrentTimePercent(currentMinutes: number): number | null {
  const startMins = TIMELINE_START_HOUR * 60; // 510
  const endMins = TIMELINE_END_HOUR * 60;     // 1050

  if (currentMinutes < startMins || currentMinutes > endMins) {
    return null;
  }

  return ((currentMinutes - startMins) / TIMELINE_TOTAL_MINUTES) * 100;
}

export const getCurrentTimeTopPercent = getCurrentTimePercent;
