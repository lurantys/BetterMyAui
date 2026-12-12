import assert from "node:assert/strict";
import { test } from "node:test";
import type { CalendarEvent, SemesterSchedule } from "../src/lib/store";
import { getUnmetPrereqs } from "../src/lib/store";
import { isPassingGrade } from "../src/lib/grades";

function scheduleCourse(code: string, grade: string | null): CalendarEvent {
  return {
    id: code,
    code,
    title: code,
    credits: 3,
    daysOfWeek: [],
    startTime: "",
    endTime: "",
    location: "",
    color: "",
    prerequisite_courses: [],
    grade,
    gradePoints: null,
  };
}

function schedule(id: string, term: SemesterSchedule["term"], year: number, courses: CalendarEvent[]): SemesterSchedule {
  return { id, term, year, courses };
}

test("prerequisite checks require a passing grade in an earlier semester", () => {
  const active = schedule("spring-2027", "spring", 2027, []);
  const earlier = (grade: string | null) => schedule("fall-2026", "fall", 2026, [scheduleCourse("MTH 1303", grade)]);

  for (const grade of ["A", "B+", "C-", "D", "P"]) {
    assert.deepEqual(getUnmetPrereqs("CSC 2302", ["MTH 1303"], [active, earlier(grade)], active.id), []);
  }

  for (const grade of ["F", "W", "I", "NG", "WIP", null]) {
    assert.deepEqual(getUnmetPrereqs("CSC 2302", ["MTH 1303"], [active, earlier(grade)], active.id), ["MTH 1303"]);
  }
});

test("prerequisite completion ignores courses in the active or a future semester", () => {
  const active = schedule("spring-2027", "spring", 2027, [scheduleCourse("MTH 1303", "A")]);
  const future = schedule("fall-2027", "fall", 2027, [scheduleCourse("MTH 1303", "A")]);

  assert.deepEqual(getUnmetPrereqs("CSC 2302", ["MTH 1303"], [future, active], active.id), ["MTH 1303"]);
});

test("shared passing-grade rule trims input and excludes nonpassing statuses", () => {
  assert.equal(isPassingGrade(" p "), true);
  assert.equal(isPassingGrade(" d+ "), true);
  for (const grade of ["F", "W", "I", "NG", "WIP", null, undefined]) {
    assert.equal(isPassingGrade(grade), false);
  }
});
