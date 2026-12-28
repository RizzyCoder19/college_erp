/**
 * Deterministic, accessible subject color system and week-date helpers
 * for the RPIHM CampusOS Academic Scheduling & Timetable Studio (G.3.6.3).
 */

export interface SubjectColorTheme {
  id: string;
  surface: string;
  border: string;
  accentBar: string;
  codePill: string;
  dot: string;
}

const SUBJECT_PALETTE: SubjectColorTheme[] = [
  {
    id: "cobalt",
    surface: "bg-blue-50/90 hover:bg-blue-50",
    border: "border-blue-200 hover:border-[#1657D9]",
    accentBar: "border-l-4 border-l-[#1657D9]",
    codePill: "bg-blue-100 text-[#0B1528] border border-blue-200/80",
    dot: "bg-[#1657D9]",
  },
  {
    id: "emerald",
    surface: "bg-emerald-50/90 hover:bg-emerald-50",
    border: "border-emerald-200 hover:border-emerald-600",
    accentBar: "border-l-4 border-l-emerald-600",
    codePill: "bg-emerald-100 text-emerald-950 border border-emerald-200/80",
    dot: "bg-emerald-600",
  },
  {
    id: "crimson",
    surface: "bg-rose-50/85 hover:bg-rose-50",
    border: "border-rose-200 hover:border-[#D92534]",
    accentBar: "border-l-4 border-l-[#D92534]",
    codePill: "bg-rose-100 text-rose-950 border border-rose-200/80",
    dot: "bg-[#D92534]",
  },
  {
    id: "amber",
    surface: "bg-amber-50/90 hover:bg-amber-50",
    border: "border-amber-200 hover:border-amber-600",
    accentBar: "border-l-4 border-l-amber-600",
    codePill: "bg-amber-100 text-amber-950 border border-amber-200/80",
    dot: "bg-amber-600",
  },
  {
    id: "indigo",
    surface: "bg-indigo-50/90 hover:bg-indigo-50",
    border: "border-indigo-200 hover:border-indigo-600",
    accentBar: "border-l-4 border-l-indigo-600",
    codePill: "bg-indigo-100 text-indigo-950 border border-indigo-200/80",
    dot: "bg-indigo-600",
  },
  {
    id: "teal",
    surface: "bg-teal-50/90 hover:bg-teal-50",
    border: "border-teal-200 hover:border-teal-600",
    accentBar: "border-l-4 border-l-teal-600",
    codePill: "bg-teal-100 text-teal-950 border border-teal-200/80",
    dot: "bg-teal-600",
  },
  {
    id: "violet",
    surface: "bg-violet-50/90 hover:bg-violet-50",
    border: "border-violet-200 hover:border-violet-600",
    accentBar: "border-l-4 border-l-violet-600",
    codePill: "bg-violet-100 text-violet-950 border border-violet-200/80",
    dot: "bg-violet-600",
  },
  {
    id: "slate-navy",
    surface: "bg-slate-100/90 hover:bg-slate-100",
    border: "border-slate-300 hover:border-[#0B1528]",
    accentBar: "border-l-4 border-l-[#0B1528]",
    codePill: "bg-slate-200 text-[#0B1528] border border-slate-300/80",
    dot: "bg-[#0B1528]",
  },
];

/**
 * Deterministic hash-based color lookup so each subject always keeps the same color
 * across renders, views, and refreshes.
 */
export function getSubjectColorTheme(subjectKey: string): SubjectColorTheme {
  let hash = 0;
  for (let i = 0; i < subjectKey.length; i++) {
    hash = (hash * 31 + subjectKey.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_PALETTE[hash % SUBJECT_PALETTE.length];
}

export const ACADEMIC_DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

export type AcademicDay = (typeof ACADEMIC_DAYS)[number];

export const DAY_SHORT_LABELS: Record<AcademicDay, string> = {
  MONDAY: "Mon",
  TUESDAY: "Tue",
  WEDNESDAY: "Wed",
  THURSDAY: "Thu",
  FRIDAY: "Fri",
  SATURDAY: "Sat",
};

export const DAY_FULL_LABELS: Record<AcademicDay, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
};

export function getTodayAcademicDay(now: Date = new Date()): AcademicDay {
  const jsDay = now.getDay(); // 0=Sun, 1=Mon ... 6=Sat
  if (jsDay >= 1 && jsDay <= 6) {
    return ACADEMIC_DAYS[jsDay - 1];
  }
  return "MONDAY";
}

/**
 * Returns Monday-Saturday dates for a given weekOffset (0 = current week).
 */
export function getWeekDates(weekOffset: number, baseDate: Date = new Date()): {
  monday: Date;
  saturday: Date;
  rangeLabel: string;
  dayDates: Record<AcademicDay, Date>;
} {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const jsDay = d.getDay();
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday + weekOffset * 7);

  const monday = new Date(d);
  const dayDates = {} as Record<AcademicDay, Date>;
  ACADEMIC_DAYS.forEach((day, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    dayDates[day] = dt;
  });

  const saturday = dayDates.SATURDAY;
  const fmt = (dt: Date) =>
    dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const rangeLabel = `${fmt(monday)} – ${fmt(saturday)} ${saturday.getFullYear()}`;

  return { monday, saturday, rangeLabel, dayDates };
}

export function formatDurationLabel(startTime: string, endTime: string): string {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return "";
  const mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

