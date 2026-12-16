import { loadConfirmedPlan } from "./save-degree-plan";
import type { DegreePlan } from "./degree-planner";
import {
  calculateSemesterGpa, careerTotals, getSemesterStatus, GRADE_OPTIONS,
  loadPastSchedules, loadProfile, loadSchedules, loadSemesters, type SemesterSchedule,
} from "./store";

function summarizePlan(plan: DegreePlan) {
  const { label, finish, projectedCredits, remaining, review, withinTarget, canSave } = plan;
  return {
    label, finish, projectedCredits, remaining, review, withinTarget, canSave,
    terms: plan.terms.map(({ term, year, credits, courses }) => ({
      term, year, credits, codes: courses.map(c => c.code),
    })),
  };
}

function planningRecords(major: string) {
  const confirmed = loadConfirmedPlan(major);
  let workspace;
  try {
    const saved = JSON.parse(localStorage.getItem("jenzabar_plus_degree_drafts_v1_" + major) ?? "null");
    if (saved) {
      const { targetSemesters, mode, maxCourses, includeFrench, includeSummer, summerTermLimit, preferences } = saved;
      workspace = {
        targetSemesters, mode, maxCourses, includeFrench, includeSummer, summerTermLimit, preferences,
        // Raw draft snapshots duplicate the entire personal record. Only include plan information.
        drafts: (saved.drafts ?? []).map((draft: { name?: string; result: { plans: DegreePlan[] } }) => ({
          name: draft.name, alternatives: draft.result.plans.map(summarizePlan),
        })),
      };
    }
  } catch {
    // A stale workspace must not prevent the advisor from reading the current schedule.
  }
  return {
    workspace,
    confirmed: confirmed ? { settings: confirmed.settings, plan: summarizePlan(confirmed.plan) } : null,
  };
}

function semesterRecord({ term, year, courses }: SemesterSchedule) {
  return {
    term, year, status: getSemesterStatus(term, year),
    semesterGpa: calculateSemesterGpa(courses),
    courses: courses.map(({ code, title, transcriptTitle, credits, grade, gradePoints,
      daysOfWeek, startTime, endTime, location, prerequisite_courses }) => ({
      code, title, transcriptTitle, credits, grade, gradePoints, daysOfWeek,
      startTime, endTime, location, prerequisite_courses,
    })),
  };
}

export function advisorStudentContext(selectedSemester?: { term: string; year: number }, planned = loadSchedules()) {
  const profile = loadProfile();
  const past = loadPastSchedules();
  const totals = careerTotals(past, planned, profile?.officialCumulativeGpa);
  const plannedSemesters = planned.map(semesterRecord);
  return JSON.stringify({
    profile: profile && {
      fullName: profile.fullName, major: profile.major, minor: profile.minor,
      specialization: profile.specialization, transcriptImported: profile.transcriptImported,
      officialCumulativeGpa: profile.officialCumulativeGpa,
    },
    careerSummary: {
      ...totals,
      gradingScale: GRADE_OPTIONS.map(({ letter, points }) => ({ grade: letter, points })),
    },
    selectedScheduleSemester: selectedSemester ? { term: selectedSemester.term, year: selectedSemester.year } : null,
    currentSemester: plannedSemesters.find(s => s.status === "current") ?? null,
    plannedSemesters,
    completedSemesters: past.map(semesterRecord),
    legacyGpaRecords: loadSemesters().map(({ name, courses }) => ({
      name, semesterGpa: calculateSemesterGpa(courses),
      courses: courses.map(({ code, credits, grade, gradePoints }) => ({ code, credits, grade, gradePoints })),
    })),
    degreePlanning: profile?.major ? planningRecords(profile.major) : null,
  });
}
