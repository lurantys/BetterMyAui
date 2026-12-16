"use client";

// Shared data store with cross-tab sync via BroadcastChannel + localStorage.
import { isPassingGrade } from "./grades";

// --- Calendar / scheduling types ---

export interface CalendarEvent {
  transcriptTitle?: string;
  id: string;
  code: string;
  title: string;
  credits: number;
  daysOfWeek: number[]; // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri
  startTime: string; // "09:00"
  endTime: string; // "10:15"
  location: string;
  color: string;
  prerequisite_courses: string[];
  grade: string | null;
  gradePoints: number | null;
}

export interface SemesterSchedule {
  id: string;
  term: "fall" | "spring" | "summer";
  year: number;
  courses: CalendarEvent[];
}

export interface CatalogCourse {
  code: string;
  title: string;
  credits: number;
  level: string;
  prerequisite_raw: string | null;
  prerequisite_courses: string[];
  corequisite_raw: string | null;
  corequisite_courses: string[];
  classification_requirement: string | null;
  other_requirement_notes: string | null;
  description: string;
}

// --- GPA types (used by /gpa page) ---

export interface CourseEntry {
  id: string;
  code: string;
  credits: number;
  grade: string;
  gradePoints: number | null;
}

export interface Semester {
  id: string;
  name: string;
  courses: CourseEntry[];
}

export interface StudentProfile {
  fullName: string;
  major: string | null;
  minor: string | null;
  specialization?: string;
  transcriptImported?: boolean;
  officialCumulativeGpa?: number;
}

// --- Storage keys ---

const STORAGE_PREFIX = "jenzabar_plus_";
const SCHEDULES_KEY = `${STORAGE_PREFIX}semester_schedules`;
const SEMESTERS_KEY = `${STORAGE_PREFIX}gpa_semesters`;
const PAST_SCHEDULES_KEY = `${STORAGE_PREFIX}past_semesters`;
const PROFILE_KEY = `${STORAGE_PREFIX}student_profile`;
const CHANNEL_NAME = `${STORAGE_PREFIX}sync`;

let channel: BroadcastChannel | null = null;
let listeners: Array<() => void> = [];

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined") return null;
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = () => {
        listeners.forEach((fn) => fn());
      };
    } catch {}
  }
  return channel;
}

export function onStorageChange(callback: () => void): () => void {
  listeners.push(callback);
  const bc = getChannel();
  if (!bc) {
    const handler = (e: StorageEvent) => {
      if (
        e.key === SCHEDULES_KEY ||
        e.key === SEMESTERS_KEY ||
        e.key === PAST_SCHEDULES_KEY ||
        e.key === PROFILE_KEY
      )
        callback();
    };
    window.addEventListener("storage", handler);
    return () => {
      listeners = listeners.filter((fn) => fn !== callback);
      window.removeEventListener("storage", handler);
    };
  }
  return () => {
    listeners = listeners.filter((fn) => fn !== callback);
  };
}

function broadcast() {
  const bc = getChannel();
  if (bc) {
    try { bc.postMessage("sync"); } catch {}
  }
}

function readStorageValue(key: string): string | null {
  const current = localStorage.getItem(key);
  if (current !== null) return current;

  const suffix = key.slice(STORAGE_PREFIX.length);
  for (const candidate of Object.keys(localStorage)) {
    if (candidate === key || !candidate.endsWith(`_${suffix}`)) continue;
    const value = localStorage.getItem(candidate);
    if (value !== null) {
      localStorage.setItem(key, value);
      localStorage.removeItem(candidate);
      return value;
    }
  }

  return null;
}

// --- Semester schedules (calendar) ---

export function loadSchedules(): SemesterSchedule[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = readStorageValue(SCHEDULES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function saveSchedules(schedules: SemesterSchedule[]) {
  localStorage.setItem(SCHEDULES_KEY, JSON.stringify(schedules));
  broadcast();
}

// --- Past semester schedules (manual entry for GPA tracking) ---

export function loadPastSchedules(): SemesterSchedule[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = readStorageValue(PAST_SCHEDULES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function savePastSchedules(schedules: SemesterSchedule[]) {
  localStorage.setItem(PAST_SCHEDULES_KEY, JSON.stringify(schedules));
  broadcast();
}

// --- GPA semesters ---

export function loadSemesters(): Semester[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = readStorageValue(SEMESTERS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function saveSemesters(semesters: Semester[]) {
  localStorage.setItem(SEMESTERS_KEY, JSON.stringify(semesters));
  broadcast();
}

export function loadProfile(): StudentProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = readStorageValue(PROFILE_KEY);
    if (!stored) return null;
    const profile = JSON.parse(stored) as Partial<StudentProfile>;
    return {
      fullName: typeof profile.fullName === "string" ? profile.fullName : "Student",
      major: typeof profile.major === "string" ? profile.major : null,
      minor: typeof profile.minor === "string" ? profile.minor : null,
      specialization: typeof profile.specialization === "string" ? profile.specialization : undefined,
      transcriptImported: profile.transcriptImported === true ? true : undefined,
      officialCumulativeGpa: typeof profile.officialCumulativeGpa === "number" && Number.isFinite(profile.officialCumulativeGpa) && profile.officialCumulativeGpa >= 0 && profile.officialCumulativeGpa <= 4
        ? profile.officialCumulativeGpa
        : undefined,
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: StudentProfile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  broadcast();
}

// --- Helpers ---

export function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const CURRENT_YEAR = new Date().getFullYear();

export const TERM_OPTIONS = [
  { value: "fall" as const, label: "Fall" },
  { value: "spring" as const, label: "Spring" },
  { value: "summer" as const, label: "Summer" },
];

export function termLabel(term: "fall" | "spring" | "summer"): string {
  return TERM_OPTIONS.find((t) => t.value === term)?.label ?? term;
}

export type SemesterStatus = "past" | "current" | "planned";

/** Approximate academic term from the local calendar: Spring Jan–May, Summer Jun–Jul, Fall Aug–Dec. */
export function getSemesterStatus(term: "fall" | "spring" | "summer", year: number, date = new Date()): SemesterStatus {
  const month = date.getMonth();
  const currentTerm = month <= 4 ? "spring" : month <= 6 ? "summer" : "fall";
  const currentYear = date.getFullYear();
  const order = { spring: 0, summer: 1, fall: 2 } as const;
  const semesterIndex = year * 3 + order[term];
  const currentIndex = currentYear * 3 + order[currentTerm];
  if (semesterIndex === currentIndex) return "current";
  return semesterIndex < currentIndex ? "past" : "planned";
}

// One definition of Career totals for the dashboard, My Career and Advisor.
export function careerTotals(past: SemesterSchedule[], calendar: SemesterSchedule[], officialGpa?: number) {
  const records = [...past, ...calendar];
  const current = records.filter(s => getSemesterStatus(s.term, s.year) === "current");
  const graded = [...past, ...calendar.filter(s => getSemesterStatus(s.term, s.year) !== "planned")];
  const completed = [...past, ...calendar.filter(s => getSemesterStatus(s.term, s.year) === "past")];
  const { qualityPoints, gradedCredits } = calculateGpaTotals(graded);
  return {
    cumulativeGpa: officialGpa ?? (gradedCredits ? qualityPoints / gradedCredits : null),
    cumulativeQualityPoints: qualityPoints,
    cumulativeGpaCredits: gradedCredits,
    earnedCredits: completed.flatMap(s => s.courses)
      .reduce((sum, c) => sum + (isPassingGrade(c.grade) ? c.credits : 0), 0),
    attemptingCredits: current.flatMap(s => s.courses)
      .reduce((sum, c) => sum + (["W", "I"].includes(c.grade?.toUpperCase() ?? "") ? 0 : c.credits), 0),
    totalCourses: records.reduce((sum, s) => sum + s.courses.length, 0),
  };
}

// --- GPA helpers ---

export const GRADE_OPTIONS = [
  { letter: "A+", points: 4.0 },
  { letter: "A", points: 4.0 },
  { letter: "A-", points: 3.67 },
  { letter: "B+", points: 3.33 },
  { letter: "B", points: 3.0 },
  { letter: "B-", points: 2.67 },
  { letter: "C+", points: 2.33 },
  { letter: "C", points: 2.0 },
  { letter: "C-", points: 1.67 },
  { letter: "D+", points: 1.33 },
  { letter: "D", points: 1.0 },
  { letter: "F", points: 0.0 },
  { letter: "W", points: null },
  { letter: "I", points: null },
  { letter: "P", points: null },
] as const;

export const GRADE_OPTIONS_GRADED = GRADE_OPTIONS.filter(
  (g) => g.points !== null
);

interface GradedItem {
  credits: number;
  grade: string | null;
  gradePoints: number | null;
}

function isGraded(c: GradedItem): boolean {
  return c.gradePoints !== null && c.grade !== null && !["W", "I", "P"].includes(c.grade);
}

function earnsCredits(c: GradedItem): boolean {
  return c.grade !== null && !["W", "I"].includes(c.grade);
}

export function calculateSemesterGpa(
  courses: GradedItem[]
): number | null {
  const graded = courses.filter(isGraded);
  if (graded.length === 0) return null;
  const totalPoints = graded.reduce(
    (sum, c) => sum + (c.gradePoints ?? 0) * c.credits,
    0
  );
  const totalCredits = graded.reduce((sum, c) => sum + c.credits, 0);
  return totalCredits === 0 ? 0 : totalPoints / totalCredits;
}

export function calculateCumulativeGpa(
  semesters: { courses: GradedItem[] }[]
): number {
  const { qualityPoints, gradedCredits } = calculateGpaTotals(semesters);
  return gradedCredits === 0 ? 0 : qualityPoints / gradedCredits;
}

export function calculateGpaTotals(
  semesters: { courses: GradedItem[] }[]
): { qualityPoints: number; gradedCredits: number } {
  let totalPoints = 0;
  let totalCredits = 0;
  for (const sem of semesters) {
    for (const course of sem.courses) {
      if (isGraded(course)) {
        totalPoints += (course.gradePoints ?? 0) * course.credits;
        totalCredits += course.credits;
      }
    }
  }
  return { qualityPoints: totalPoints, gradedCredits: totalCredits };
}

export function calculateTotalCredits(
  semesters: { courses: GradedItem[] }[]
): number {
  let total = 0;
  for (const sem of semesters) {
    for (const course of sem.courses) {
      if (earnsCredits(course)) {
        total += course.credits;
      }
    }
  }
  return total;
}

export function gpaColor(gpa: number): string {
  if (gpa >= 3.7) return "text-status-met";
  if (gpa >= 3.0) return "text-primary";
  if (gpa >= 2.0) return "text-status-missing";
  return "text-destructive";
}

export function gpaBarWidth(gpa: number): string {
  return `${Math.min((gpa / 4.0) * 100, 100)}%`;
}

// --- Calendar colors (AUI discipline palettes) ---

export const COURSE_COLORS: Record<string, string> = {
  ACC: "#7666a6",
  BIO: "#4f7d64",
  CHE: "#a8743b",
  COM: "#a65f7d",
  CSC: "#5277a3",
  ECO: "#4f8490",
  EGR: "#626fa3",
  ENG: "#a45d6a",
  FIN: "#5d8461",
  HIS: "#7b6393",
  MTH: "#a85e5e",
  MGT: "#a26f45",
  MKT: "#965e93",
  PHY: "#4e7f9d",
  PSY: "#7a6595",
  SOC: "#6b7280",
  STA: "#4f817a",
  PHI: "#716b9a",
  INS: "#4f7893",
  MIS: "#5f718f",
};

export const DEFAULT_COURSE_COLOR = "#64748b";

export function getCourseColor(code: string): string {
  const prefix = code.replace(/\s*\d+.*/, "").trim();
  return COURSE_COLORS[prefix] ?? DEFAULT_COURSE_COLOR;
}

// --- Semester ordering ---

const TERM_ORDER = { spring: 0, summer: 1, fall: 2 } as const;

export function sortSemestersChronologically(
  semesters: SemesterSchedule[]
): SemesterSchedule[] {
  return [...semesters].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return TERM_ORDER[a.term] - TERM_ORDER[b.term];
  });
}

// --- Prerequisite checking ---

export function getUnmetPrereqs(
  courseCode: string,
  prereqs: string[],
  allSchedules: SemesterSchedule[],
  activeScheduleId: string
): string[] {
  if (prereqs.length === 0) return [];

  const sorted = sortSemestersChronologically(allSchedules);
  const activeIndex = sorted.findIndex((s) => s.id === activeScheduleId);

  // Only passing grades in semesters BEFORE the active one satisfy prerequisites.
  const takenBefore = new Set<string>();
  for (let i = 0; i < activeIndex; i++) {
    for (const c of sorted[i].courses) {
      if (isPassingGrade(c.grade)) takenBefore.add(c.code.toUpperCase());
    }
  }

  return prereqs.filter((prereq) => !takenBefore.has(prereq.toUpperCase()));
}
