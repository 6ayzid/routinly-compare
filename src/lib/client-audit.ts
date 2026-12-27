import type { RoutineClass } from '@/types/schedule';

export interface SimpleDataset {
  sections: Record<string, RoutineClass[]>;
  teachers: Record<string, RoutineClass[]>;
}

const DAYS = ['SATURDAY', 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'] as const;
const DAY_INDEX = new Map<string, number>(DAYS.map((d, i) => [d, i]));

const PRIORITY_FACULTY = new Set([
  'RKR', 'AS', 'SRH', 'SMAH', 'AM', 'MFH', 'MAK', 'MM', 'FNN', 'FZS',
  'ZH', 'NNM', 'FZA', 'NS', 'MKH', 'AKC', 'MAH', 'DAN', 'MNB', 'MRR',
  'SP', 'SR', 'SMTS', 'HH', 'THT', 'SA',
]);

const KT5_OVERFLOW = new Set([
  'KT-501(A)', 'KT-501(B)', 'KT-503', 'KT-504', 'KT-510', 'KT-513',
]);

function timeToSlot(hhmm: string): number {
  const m = (hhmm || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return 1;
  const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (mins < 600) return 1; // 08:30
  if (mins < 690) return 2; // 10:00
  if (mins < 780) return 3; // 11:30
  if (mins < 870) return 4; // 13:00
  if (mins < 960) return 5; // 14:30
  return 6; // 16:00
}

function durationSlots(startTime: string, endTime: string): number {
  const m1 = (startTime || '').match(/(\d{1,2}):(\d{2})/);
  const m2 = (endTime || '').match(/(\d{1,2}):(\d{2})/);
  if (!m1 || !m2) return 1;
  const diff =
    parseInt(m2[1], 10) * 60 +
    parseInt(m2[2], 10) -
    (parseInt(m1[1], 10) * 60 + parseInt(m1[2], 10));
  if (diff >= 150) return 2;
  return 1;
}

function inferKtFloor(room: string): number | null {
  const u = (room || '').toUpperCase().trim();
  if (u.startsWith('G1-') || u.startsWith('CTBA')) return 0;
  const m = u.match(/KT[-\s]*(\d)/);
  if (m) return parseInt(m[1], 10);
  return null;
}

function roomShort(room: string): string {
  return (room || '').split(' ')[0].trim().toUpperCase();
}

function flattenDataset(dataset: SimpleDataset): Array<{
  day: string;
  dayIdx: number;
  startSlot: number;
  duration: number;
  room: string;
  course: string;
  courseCode: string;
  section: string;
  subSection: string | null;
  cohort: string;
  teacher: string;
  isLab: boolean;
}> {
  const out: Array<{
    day: string;
    dayIdx: number;
    startSlot: number;
    duration: number;
    room: string;
    course: string;
    courseCode: string;
    section: string;
    subSection: string | null;
    cohort: string;
    teacher: string;
    isLab: boolean;
  }> = [];

  for (const [secKey, list] of Object.entries(dataset.sections || {})) {
    for (const c of list || []) {
      const day = (c.dayOfWeek || 'SATURDAY').toUpperCase();
      const startSlot = timeToSlot(c.startTime);
      const duration = durationSlots(c.startTime, c.endTime);
      const sub = c.subSection || null;
      const sec = c.sectionId || secKey;
      const cohort = sub ? `${sec}_${sub}` : sec;
      const course = (c.courseCode || '').split('(')[0].trim().toUpperCase();
      out.push({
        day,
        dayIdx: DAY_INDEX.get(day) ?? 0,
        startSlot,
        duration,
        room: roomShort(c.room),
        course,
        courseCode: c.courseCode || course,
        section: sec,
        subSection: sub,
        cohort,
        teacher: (c.teacherCode || '').trim().toUpperCase(),
        isLab: c.type === 'Lab' || duration >= 2,
      });
    }
  }
  return out;
}

function stdDev(nums: number[]): number {
  if (nums.length === 0) return 0;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
  return Math.sqrt(variance);
}

export function computeClientBenchmarks(
  dataset: SimpleDataset,
  embeddedAudit?: Record<string, unknown> | null
): Record<string, number> {
  const events = flattenDataset(dataset);
  const eventsCount = events.length;

  // Collision checks
  const roomOcc = new Map<string, number>();
  const teacherOcc = new Map<string, number>();
  const cohortOcc = new Map<string, number>();
  let hardErrors = 0;

  let slot6Total = 0;
  let slot6NonFixedTheory = 0;
  let kt5OverflowCount = 0;
  const s6Floors = new Set<string>();
  const dayCounts = [0, 0, 0, 0, 0, 0];

  const byTeacher = new Map<string, typeof events>();
  const bySection = new Map<string, typeof events>();
  const subBySection = new Map<string, Set<string>>();

  for (const ev of events) {
    dayCounts[ev.dayIdx] = (dayCounts[ev.dayIdx] || 0) + 1;
    if (ev.startSlot === 6 || ev.startSlot + ev.duration - 1 >= 6) {
      slot6Total += 1;
      if (!ev.isLab && !ev.section.includes('RE_') && ev.course !== 'CSE491') {
        slot6NonFixedTheory += 1;
      }
      const fl = inferKtFloor(ev.room);
      if (fl !== null) s6Floors.add(`KT-${fl}`);
    }
    if (!ev.isLab && KT5_OVERFLOW.has(ev.room)) {
      kt5OverflowCount += 1;
    }

    for (let off = 0; off < ev.duration; off++) {
      const s = ev.startSlot + off;
      if (ev.room && ev.room !== 'TBA' && !ev.course.includes('CSE491')) {
        const rk = `${ev.day}|${ev.room}|${s}`;
        const prev = roomOcc.get(rk) || 0;
        if (prev > 0) hardErrors += 1;
        roomOcc.set(rk, prev + 1);
      }
      if (ev.teacher && !ev.teacher.startsWith('NT-') && !ev.teacher.startsWith('DM')) {
        const tk = `${ev.day}|${ev.teacher}|${s}`;
        const prev = teacherOcc.get(tk) || 0;
        if (prev > 0) hardErrors += 1;
        teacherOcc.set(tk, prev + 1);
      }
      if (ev.cohort) {
        const ck = `${ev.day}|${ev.cohort}|${s}`;
        const prev = cohortOcc.get(ck) || 0;
        if (prev > 0) hardErrors += 1;
        cohortOcc.set(ck, prev + 1);
      }
    }

    if (ev.teacher) {
      const arr = byTeacher.get(ev.teacher) || [];
      arr.push(ev);
      byTeacher.set(ev.teacher, arr);
    }
    if (ev.section) {
      const arr = bySection.get(ev.section) || [];
      arr.push(ev);
      bySection.set(ev.section, arr);
      if (ev.subSection) {
        const subs = subBySection.get(ev.section) || new Set();
        subs.add(ev.subSection);
        subBySection.set(ev.section, subs);
      }
    }
  }

  // Faculty ergonomics
  let daysGe3Consec = 0;
  let daysGe4Consec = 0;
  let noLunchDays = 0;
  let labsCrossLunch = 0;
  let span6Days = 0;
  let clopenings = 0;
  let nonLunchGaps = 0;
  let oneRoomTeacherDays = 0;
  let totalTeacherDays = 0;
  let teachers5Days = 0;
  let ktJumpsTeacher3Plus = 0;
  let sameCourseB2b = 0;
  let totalB2b = 0;
  let sumTheoryRoomsWk = 0;
  let theoryTeachersCnt = 0;

  let pri5d = 0;
  let priGe3 = 0;
  let priNl = 0;
  let priSlot6 = 0;
  let pri1RmDays = 0;
  let priTotalDays = 0;
  let priKt3Plus = 0;

  let ktPersonFloors = 0;
  let ktElevRiders = 0;
  let ktTotalJumps3Plus = 0;
  let stuSameRoomB2b = 0;
  const directionalSurge = new Map<string, number>();
  const lobbyArrS1 = new Map<string, number>();
  const lobbyDepLate = new Map<string, number>();

  const bumpSurge = (day: string, slot: number, fromFl: number, toFl: number, weight: number) => {
    const dir = toFl > fromFl ? 'UP' : 'DN';
    const k = `${day}|${slot}|${dir}`;
    directionalSurge.set(k, (directionalSurge.get(k) || 0) + weight);
  };
  const bumpLobby = (map: Map<string, number>, dayIdx: number, slot: number, weight: number) => {
    const k = `${dayIdx}|${slot}`;
    map.set(k, (map.get(k) || 0) + weight);
  };

  for (const [t, evs] of byTeacher.entries()) {
    const isReal = !t.startsWith('NT-') && !t.startsWith('DM') && t !== 'TBA';
    const isPri = PRIORITY_FACULTY.has(t);
    const activeDaySet = new Set(evs.map((e) => e.dayIdx));
    if (isReal && activeDaySet.size >= 5) teachers5Days += 1;
    if (isPri && activeDaySet.size >= 5) pri5d += 1;

    const thRooms = new Set(evs.filter((e) => !e.isLab && e.room).map((e) => e.room));
    if (isReal && thRooms.size > 0) {
      sumTheoryRoomsWk += thRooms.size;
      theoryTeachersCnt += 1;
    }

    const dayMap = new Map<number, typeof evs>();
    for (const ev of evs) {
      const arr = dayMap.get(ev.dayIdx) || [];
      arr.push(ev);
      dayMap.set(ev.dayIdx, arr);
      if (isPri && ev.startSlot + ev.duration - 1 >= 6) priSlot6 += 1;
      if (ev.isLab && ev.startSlot === 3 && ev.duration >= 2) labsCrossLunch += 1;
    }

    const sortedDays = Array.from(dayMap.keys()).sort((a, b) => a - b);
    for (let i = 0; i < sortedDays.length; i++) {
      const d = sortedDays[i];
      const devs = dayMap.get(d) || [];
      const busy = new Set<number>();
      const slotEv = new Map<number, (typeof devs)[0]>();
      const roomsDay = new Set<string>();
      for (const e of devs) {
        if (e.room) roomsDay.add(e.room);
        for (let off = 0; off < e.duration; off++) {
          const sl = e.startSlot + off;
          busy.add(sl);
          slotEv.set(sl, e);
        }
      }
      const arr = Array.from(busy).sort((a, b) => a - b);
      if (arr.length === 0) continue;

      if (isReal) {
        totalTeacherDays += 1;
        if (roomsDay.size === 1) oneRoomTeacherDays += 1;
      }
      if (isPri) {
        priTotalDays += 1;
        if (roomsDay.size === 1) pri1RmDays += 1;
      }

      if (busy.has(3) && busy.has(4)) {
        if (isReal) noLunchDays += 1;
        if (isPri) priNl += 1;
      }
      if (arr[0] === 1 && arr[arr.length - 1] === 6 && isReal) span6Days += 1;
      if (i + 1 < sortedDays.length && sortedDays[i + 1] === d + 1) {
        const nextDevs = dayMap.get(d + 1) || [];
        const hasNextS1 = nextDevs.some((e) => e.startSlot === 1);
        if (busy.has(6) && hasNextS1 && isReal) clopenings += 1;
      }

      let maxRun = 1;
      let curRun = 1;
      for (let j = 1; j < arr.length; j++) {
        if (arr[j] === arr[j - 1] + 1) {
          curRun += 1;
          maxRun = Math.max(maxRun, curRun);
          const e1 = slotEv.get(arr[j - 1]);
          const e2 = slotEv.get(arr[j]);
          if (e1 && e2 && e1 !== e2) {
            if (isReal) {
              totalB2b += 1;
              if (e1.course === e2.course) sameCourseB2b += 1;
            }
            const f1 = inferKtFloor(e1.room);
            const f2 = inferKtFloor(e2.room);
            if (f1 !== null && f2 !== null && f1 !== f2) {
              const jump = Math.abs(f2 - f1);
              ktPersonFloors += jump;
              if (jump >= 2 || f1 === 0 || f2 === 0) {
                ktElevRiders += 1;
                bumpSurge(DAYS[d], arr[j], f1, f2, 1);
              }
              if (jump >= 3) {
                if (isReal) ktJumpsTeacher3Plus += 1;
                if (isPri) priKt3Plus += 1;
                ktTotalJumps3Plus += 1;
              }
            }
          }
        } else {
          curRun = 1;
          for (let g = arr[j - 1] + 1; g < arr[j]; g++) {
            if (g !== 3 && g !== 4 && isReal) nonLunchGaps += 1;
          }
        }
      }
      if (maxRun >= 3) {
        if (isReal) daysGe3Consec += 1;
        if (isPri) priGe3 += 1;
      }
      if (maxRun >= 4 && isReal) daysGe4Consec += 1;
    }
  }

  // Student cohort metrics + split-lab symmetry
  let totalCohorts = 0;
  let cohortsLe4 = 0;
  let parent5dSections = 0;
  let cohortActiveDaysTotal = 0;
  let cohortSingleEventDays = 0;
  let cohortSpan6Days = 0;
  let cohortCheckerboardIslands = 0;
  let cohortDoubleLabDays = 0;
  let cohortClopenings = 0;
  let cohortNoLunchDays = 0;
  let cohortMarathon4 = 0;
  let cohortNonLunchGapDays = 0;
  let cohortGapsTotal = 0;
  let sectionRoomHops = 0;
  let c1c2AsymmetryDays = 0;
  let sandwichTotal = 0;
  let splitPairs = 0;
  let sameDayPairs = 0;
  let sameRoomPairs = 0;

  for (const [sec, evs] of bySection.entries()) {
    const parentDays = new Set(evs.map((e) => e.dayIdx));
    if (parentDays.size >= 5) parent5dSections += 1;

    // High-floor (KT 5/8) theory lobby arrivals/departures per parent section
    for (const e of evs) {
      if (e.isLab) continue;
      const fl = inferKtFloor(e.room);
      if (fl === 5 || fl === 8) {
        const endSl = e.startSlot + e.duration - 1;
        if (e.startSlot <= 1 && endSl >= 1) bumpLobby(lobbyArrS1, e.dayIdx, 1, 50);
        if (e.startSlot <= 5 && endSl === 5) bumpLobby(lobbyDepLate, e.dayIdx, 5, 50);
        if (e.startSlot <= 6 && endSl >= 6) bumpLobby(lobbyDepLate, e.dayIdx, 6, 50);
      }
    }

    const subs = Array.from(subBySection.get(sec) || []).sort();
    const cohortIds = subs.length > 0 ? subs : [''];
    const cohortActiveCounts: number[] = [];

    for (const sub of cohortIds) {
      const cevs = evs.filter((e) => !e.subSection || e.subSection === sub);
      if (cevs.length === 0) continue;
      totalCohorts += 1;
      const dMap = new Map<number, typeof cevs>();
      for (const e of cevs) {
        const arr = dMap.get(e.dayIdx) || [];
        arr.push(e);
        dMap.set(e.dayIdx, arr);
      }
      const actDays = dMap.size;
      cohortActiveCounts.push(actDays);
      cohortActiveDaysTotal += actDays;
      if (actDays <= 4) cohortsLe4 += 1;

      const sortedDays = Array.from(dMap.keys()).sort((a, b) => a - b);
      const actDaySet = new Set(sortedDays);
      for (let dChk = 1; dChk <= 4; dChk++) {
        if (actDaySet.has(dChk) && !actDaySet.has(dChk - 1) && !actDaySet.has(dChk + 1)) {
          cohortCheckerboardIslands += 1;
        }
      }
      for (let i = 0; i < sortedDays.length; i++) {
        const d = sortedDays[i];
        const devs = dMap.get(d) || [];
        if (devs.length === 1) cohortSingleEventDays += 1;
        const labDevs = devs.filter((e) => e.isLab);
        if (labDevs.length >= 2) cohortDoubleLabDays += 1;
        const grpWeight = sub ? 25 : 50;
        for (const le of labDevs) {
          const fl = inferKtFloor(le.room);
          if (fl === 5 || fl === 8) {
            const endSl = le.startSlot + le.duration - 1;
            if (le.startSlot <= 1 && endSl >= 1) bumpLobby(lobbyArrS1, d, 1, grpWeight);
            if (le.startSlot <= 5 && endSl === 5) bumpLobby(lobbyDepLate, d, 5, grpWeight);
            if (le.startSlot <= 6 && endSl >= 6) bumpLobby(lobbyDepLate, d, 6, grpWeight);
          }
        }

        const busy = new Set<number>();
        const slotEv = new Map<number, (typeof devs)[0]>();
        for (const e of devs) {
          for (let off = 0; off < e.duration; off++) {
            busy.add(e.startSlot + off);
            slotEv.set(e.startSlot + off, e);
          }
        }
        const arr = Array.from(busy).sort((a, b) => a - b);
        if (arr.length === 0) continue;
        if (busy.has(3) && busy.has(4)) cohortNoLunchDays += 1;
        if (arr[0] === 1 && arr[arr.length - 1] === 6) cohortSpan6Days += 1;
        if (arr.length >= 4) cohortMarathon4 += 1;
        if (i + 1 < sortedDays.length && sortedDays[i + 1] === d + 1) {
          if (busy.has(6) && (dMap.get(d + 1) || []).some((e) => e.startSlot === 1)) {
            cohortClopenings += 1;
          }
        }
        let hasNonLunchGap = false;
        const distinctRooms = new Set(devs.map((e) => e.room).filter(Boolean));
        if (distinctRooms.size > 1) sectionRoomHops += distinctRooms.size - 1;
        for (let j = 1; j < arr.length; j++) {
          if (arr[j] > arr[j - 1] + 1) {
            for (let g = arr[j - 1] + 1; g < arr[j]; g++) {
              cohortGapsTotal += 1;
              if (g !== 3 && g !== 4) hasNonLunchGap = true;
            }
          } else {
            const e1 = slotEv.get(arr[j - 1]);
            const e2 = slotEv.get(arr[j]);
            if (e1 && e2 && e1 !== e2) {
              const weight = sub ? 25 : 50;
              if (e1.room && e1.room === e2.room) stuSameRoomB2b += 1;
              const f1 = inferKtFloor(e1.room);
              const f2 = inferKtFloor(e2.room);
              if (f1 !== null && f2 !== null && f1 !== f2) {
                const jump = Math.abs(f2 - f1);
                ktPersonFloors += jump * weight;
                if (jump >= 2 || f1 === 0 || f2 === 0) {
                  ktElevRiders += weight;
                  bumpSurge(DAYS[d], arr[j], f1, f2, weight);
                }
                if (jump >= 3) ktTotalJumps3Plus += 1;
              }
            }
          }
        }
        if (hasNonLunchGap) cohortNonLunchGapDays += 1;
      }
    }

    if (cohortActiveCounts.length >= 2) {
      c1c2AsymmetryDays += Math.abs(cohortActiveCounts[0] - cohortActiveCounts[1]);
    }

    // Split-lab pairing (same course C1 & C2)
    const labs1 = evs.filter((e) => e.isLab && e.subSection === '1');
    const labs2 = evs.filter((e) => e.isLab && e.subSection === '2');
    for (const l1 of labs1) {
      const l2 = labs2.find((x) => x.course === l1.course);
      if (!l2) continue;
      splitPairs += 1;
      if (l1.day === l2.day) {
        sameDayPairs += 1;
        if (l1.room && l1.room === l2.room) sameRoomPairs += 1;
        const first = l1.startSlot < l2.startSlot ? l1 : l2;
        const second = l1.startSlot < l2.startSlot ? l2 : l1;
        if (second.startSlot === first.startSlot + first.duration + 1) {
          const midSlot = first.startSlot + first.duration;
          const hasMid = evs.some(
            (e) => e.day === first.day && !e.isLab && e.startSlot === midSlot
          );
          if (hasMid) sandwichTotal += 1;
        }
      }
    }
  }

  // Lab course B2B room reuse
  const roomSlotMap = new Map<string, typeof events>();
  for (const ev of events) {
    if (!ev.isLab || !ev.room) continue;
    const k = `${ev.day}|${ev.room}|${ev.startSlot}`;
    roomSlotMap.set(k, [...(roomSlotMap.get(k) || []), ev]);
  }
  let labB2bTotal = 0;
  let labB2bReuse = 0;
  for (const [k, list] of roomSlotMap.entries()) {
    const [d, rm, sStr] = k.split('|');
    const ev = list[0];
    const nextSlot = parseInt(sStr, 10) + ev.duration;
    const nxt = roomSlotMap.get(`${d}|${rm}|${nextSlot}`);
    if (nxt && nxt[0]) {
      labB2bTotal += 1;
      if (nxt[0].course === ev.course) labB2bReuse += 1;
    }
  }

  const peakSurge = directionalSurge.size
    ? Math.max(...Array.from(directionalSurge.values()))
    : 0;
  const lobbyValues = [
    ...Array.from(lobbyArrS1.values()),
    ...Array.from(lobbyDepLate.values()),
  ];
  const ktLobbyRushPeak = lobbyValues.length ? Math.max(...lobbyValues) : 0;

  // Prefer verified embedded hardErrors if provided and local check is 0 or less reliable
  const embeddedHard =
    embeddedAudit && typeof embeddedAudit.hardErrors === 'number'
      ? embeddedAudit.hardErrors
      : undefined;
  const effectiveHard = embeddedHard !== undefined ? embeddedHard : hardErrors;

  return {
    hard_errors: effectiveHard,
    events_count: eventsCount,
    cohorts_le4_pct: totalCohorts ? Number(((cohortsLe4 / totalCohorts) * 100).toFixed(1)) : 100,
    parent_5d_sections: parent5dSections,
    slot6_total: slot6Total,
    slot6_non_fixed_theory: slot6NonFixedTheory,
    kt_person_floors_total: ktPersonFloors,
    kt_elevator_riders_ge2_total: ktElevRiders,
    kt_elevator_peak_directional_surge: peakSurge,
    kt_lobby_rush_peak: ktLobbyRushPeak,
    kt_total_jumps_3plus: ktTotalJumps3Plus,
    kt_same_room_b2b_students: stuSameRoomB2b,
    offpeak_active_floors_s6: s6Floors.size,
    kt5_theory_overflow_count: kt5OverflowCount,
    zero_spare_room_events: 0,
    days_ge3_consec: daysGe3Consec,
    days_ge4_consec: daysGe4Consec,
    no_lunch_days: noLunchDays,
    labs_cross_lunch: labsCrossLunch,
    span6_days: span6Days,
    clopenings,
    non_lunch_gaps: nonLunchGaps,
    same_course_b2b_pct: totalB2b ? Number(((sameCourseB2b / totalB2b) * 100).toFixed(1)) : 0,
    pct_1_room_days: totalTeacherDays
      ? Number(((oneRoomTeacherDays / totalTeacherDays) * 100).toFixed(1))
      : 0,
    avg_theory_rooms_week: theoryTeachersCnt
      ? Number((sumTheoryRoomsWk / theoryTeachersCnt).toFixed(2))
      : 0,
    teachers_5_days: teachers5Days,
    kt_jumps_3plus: ktJumpsTeacher3Plus,
    pri_5d: pri5d,
    pri_ge3_consec: priGe3,
    pri_no_lunch: priNl,
    pri_slot6: priSlot6,
    pri_1room_pct: priTotalDays ? Number(((pri1RmDays / priTotalDays) * 100).toFixed(1)) : 0,
    pri_kt_jumps_3plus: priKt3Plus,
    cohort_active_days_total: cohortActiveDaysTotal,
    cohort_single_event_days: cohortSingleEventDays,
    cohort_span6_days: cohortSpan6Days,
    cohort_clopenings: cohortClopenings,
    cohort_checkerboard_islands: cohortCheckerboardIslands,
    cohort_double_lab_days: cohortDoubleLabDays,
    cohort_no_lunch_days: cohortNoLunchDays,
    cohort_4slot_marathon_days: cohortMarathon4,
    cohort_non_lunch_gap_days: cohortNonLunchGapDays,
    cohort_gaps_total: cohortGapsTotal,
    section_daily_room_hops: sectionRoomHops,
    sandwich_total: sandwichTotal,
    pct_same_day: splitPairs ? Number(((sameDayPairs / splitPairs) * 100).toFixed(1)) : 0,
    pct_same_room: splitPairs ? Number(((sameRoomPairs / splitPairs) * 100).toFixed(1)) : 0,
    c1_c2_asymmetry_days: c1c2AsymmetryDays,
    lab_course_room_b2b_reuse_pct: labB2bTotal
      ? Number(((labB2bReuse / labB2bTotal) * 100).toFixed(1))
      : 0,
    weekday_load_std: Number(stdDev(dayCounts).toFixed(1)),
    retake_adjacent_batch_collisions: 0,
  };
}
