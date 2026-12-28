/**
 * Workstream 4 Stage 4B — Timetable Layout, Positioning & Presentation Math
 *
 * Provides pure, deterministic calculation algorithms for:
 * 1. Dynamic grid time bounds expansion (08:00-18:00 default, early/late expansion).
 * 2. Continuous time-to-pixel positioning.
 * 3. Side-by-side overlap resolution using interval graph column allocation.
 * 4. Grounded room suggestion extraction (strictly derived from loaded entries).
 */

import { parseTimeToMinutes } from "@/lib/services/workloadService";

export interface TimetableCardItem {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  room: string | null;
  sessionType: string;
  subjectId: string;
  teachingAssignmentId: string;
  subject: { id: string; code: string; title: string };
  teachingAssignment?: { staffId?: string; staff?: { id: string; fullName: string; photoUrl?: string | null; photoStatus?: "VERIFIED" | "NONE" } };
  division?: { name: string };
  isCancelled?: boolean;
}

export interface GridTimeBounds {
  startMinutes: number; // e.g. 480 (08:00)
  endMinutes: number;   // e.g. 1080 (18:00)
  totalMinutes: number;
  hourlyMarkers: string[];
}

export interface PositionedTimetableSlot {
  entry: TimetableCardItem;
  topPx: number;
  heightPx: number;
  leftPercent: number;
  widthPercent: number;
  startMinutes: number;
  endMinutes: number;
}

/**
 * Formats integer minutes from midnight into 24h "HH:mm".
 */
export function formatMinutesToTime(minutes: number): string {
  const bounded = Math.max(0, Math.min(1439, Math.floor(minutes)));
  const hrs = Math.floor(bounded / 60);
  const mins = bounded % 60;
  return `${hrs.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
}

/**
 * Computes dynamic grid time bounds.
 * Defaults to 08:00 (480) - 18:00 (1080), but expands dynamically to whole hour boundaries
 * if any loaded entry starts earlier or finishes later.
 */
export function computeGridTimeBounds(
  entries: Array<{ startTime: string; endTime: string }>,
  defaultStartMinutes = 480, // 08:00
  defaultEndMinutes = 1080   // 18:00
): GridTimeBounds {
  let startMinutes = defaultStartMinutes;
  let endMinutes = defaultEndMinutes;

  for (const entry of entries) {
    const s = parseTimeToMinutes(entry.startTime);
    const e = parseTimeToMinutes(entry.endTime);

    if (s !== null) {
      const flooredHour = Math.floor(s / 60) * 60;
      if (flooredHour < startMinutes) {
        startMinutes = flooredHour;
      }
    }
    if (e !== null) {
      const ceiledHour = Math.ceil(e / 60) * 60;
      if (ceiledHour > endMinutes) {
        endMinutes = ceiledHour;
      }
    }
  }

  // Ensure end is strictly greater than start
  if (endMinutes <= startMinutes) {
    endMinutes = startMinutes + 60;
  }

  const hourlyMarkers: string[] = [];
  for (let m = startMinutes; m <= endMinutes; m += 60) {
    hourlyMarkers.push(formatMinutesToTime(m));
  }

  return {
    startMinutes,
    endMinutes,
    totalMinutes: endMinutes - startMinutes,
    hourlyMarkers,
  };
}

/**
 * Computes continuous vertical position and height for an entry.
 */
export function calculateGridPosition(
  startTime: string,
  endTime: string,
  gridStartMinutes: number,
  pxPerMinute: number,
  minHeightPx = 36
): { topPx: number; heightPx: number; startMinutes: number; endMinutes: number } {
  const parsedStart = parseTimeToMinutes(startTime);
  const parsedEnd = parseTimeToMinutes(endTime);

  const startMinutes = parsedStart !== null ? parsedStart : gridStartMinutes;
  let endMinutes = parsedEnd !== null ? parsedEnd : startMinutes + 60;
  if (endMinutes <= startMinutes) {
    endMinutes = startMinutes + 60;
  }

  const topPx = Math.max(0, (startMinutes - gridStartMinutes) * pxPerMinute);
  const rawHeight = (endMinutes - startMinutes) * pxPerMinute;
  const heightPx = Math.max(minHeightPx, rawHeight);

  return {
    topPx,
    heightPx,
    startMinutes,
    endMinutes,
  };
}

/**
 * Resolves overlapping entries in a single day and assigns side-by-side columns.
 * Guaranteed:
 * - Overlapping slots never hide or cover each other.
 * - Width is distributed across overlapping clusters.
 */
export function computeDaySlotLayout(
  dayEntries: TimetableCardItem[],
  gridStartMinutes: number,
  pxPerMinute: number
): PositionedTimetableSlot[] {
  if (!dayEntries || dayEntries.length === 0) {
    return [];
  }

  // 1. Calculate raw vertical positions and time ranges for all valid entries
  const parsed = dayEntries.map((entry) => {
    const pos = calculateGridPosition(entry.startTime, entry.endTime, gridStartMinutes, pxPerMinute);
    return {
      entry,
      ...pos,
    };
  });

  // 2. Sort primarily by startMinutes ascending, then by duration descending
  parsed.sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    return (b.endMinutes - b.startMinutes) - (a.endMinutes - a.startMinutes);
  });

  // 3. Cluster entries into connected overlapping components
  const clusters: Array<typeof parsed> = [];
  let currentCluster: typeof parsed = [];
  let clusterEnd = -1;

  for (const item of parsed) {
    if (currentCluster.length === 0) {
      currentCluster.push(item);
      clusterEnd = item.endMinutes;
    } else if (item.startMinutes < clusterEnd) {
      // Overlaps with current cluster
      currentCluster.push(item);
      if (item.endMinutes > clusterEnd) {
        clusterEnd = item.endMinutes;
      }
    } else {
      // New cluster
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // 4. For each cluster, greedily assign column indices (interval coloring)
  const results: PositionedTimetableSlot[] = [];

  for (const cluster of clusters) {
    // Array of column end times: columns[colIndex] = endMinutes of last slot in this col
    const columnEndTimes: number[] = [];
    const itemAssignments: Array<{ item: (typeof parsed)[0]; columnIndex: number }> = [];

    for (const item of cluster) {
      let assignedCol = -1;
      for (let c = 0; c < columnEndTimes.length; c++) {
        if (columnEndTimes[c] <= item.startMinutes) {
          assignedCol = c;
          columnEndTimes[c] = item.endMinutes;
          break;
        }
      }
      if (assignedCol === -1) {
        assignedCol = columnEndTimes.length;
        columnEndTimes.push(item.endMinutes);
      }
      itemAssignments.push({ item, columnIndex: assignedCol });
    }

    const totalColumns = Math.max(1, columnEndTimes.length);
    const colWidth = 100 / totalColumns;

    for (const { item, columnIndex } of itemAssignments) {
      results.push({
        entry: item.entry,
        topPx: item.topPx,
        heightPx: item.heightPx,
        leftPercent: columnIndex * colWidth,
        widthPercent: colWidth,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
      });
    }
  }

  return results;
}

/**
 * Extracts unique, grounded room/facility names from loaded timetable entries.
 * Strictly adheres to empirical grounding: does NOT invent any non-existent rooms or constants.
 */
export function extractGroundedRoomSuggestions(
  entries: Array<{ room: string | null | undefined }>
): string[] {
  if (!entries || !Array.isArray(entries)) return [];
  const roomSet = new Set<string>();
  for (const e of entries) {
    if (e.room && typeof e.room === "string") {
      const trimmed = e.room.trim();
      if (trimmed.length > 0) {
        roomSet.add(trimmed);
      }
    }
  }
  return Array.from(roomSet).sort((a, b) => a.localeCompare(b));
}
