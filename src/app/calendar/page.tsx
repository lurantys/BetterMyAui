"use client";

import { StyledSelect } from "@/components/ui/styled-select";
import { ScheduleTimeFields, formatTime12, getEndTimeForStart, timeToMinutes } from "@/components/schedule-time-fields";
import { CourseAutocompleteInput } from "@/components/course-autocomplete-input";

import {
  startTransition,
  useState,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Pencil,
} from "lucide-react";
import { PageIcon } from "@/components/page-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import dynamic from "next/dynamic";
import type { CalendarOptions, EventContentArg } from "@fullcalendar/core";
import { NavBar } from "@/components/nav-bar";

const FullCalendarWrapper = dynamic(
  () => import("@/components/full-calendar-wrapper"),
  { ssr: false }
);
const AdvisorChat = dynamic(() => import("@/components/advisor-chat").then((module) => module.AdvisorChat), {
  ssr: false,
});

const mobileScheduleQuery = "(width < 64rem)";
function subscribeToScheduleWidth(callback: () => void) {
  const media = window.matchMedia(mobileScheduleQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const isMobileSchedule = () => window.matchMedia(mobileScheduleQuery).matches;

import {
  type CalendarEvent,
  type SemesterSchedule,
  type CatalogCourse,
  loadSchedules,
  saveSchedules,
  loadPastSchedules,
  onStorageChange,
  generateId,
  getCourseColor,
  CURRENT_YEAR,
  TERM_OPTIONS,
  termLabel,
  sortSemestersChronologically,
} from "@/lib/store";

const DAY_MAP: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
};
const DAY_OPTIONS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
];

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return `rgba(107, 114, 128, ${alpha})`;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function eventsToCalendar(
  events: CalendarEvent[],
  prereqStatus?: Map<string, string[]>
) {
  return events.map((e) => {
    const color = getCourseColor(e.code);
    return {
      id: e.id,
      title: `${e.code} — ${e.title}`,
      daysOfWeek: e.daysOfWeek,
      startTime: e.startTime,
      endTime: e.endTime,
      backgroundColor: hexToRgba(color, 0.16),
      borderColor: color,
      extendedProps: {
        code: e.code,
        courseTitle: e.title,
        credits: e.credits,
        location: e.location,
        hasUnmetPrereqs: prereqStatus?.has(e.id) ?? false,
        unmetPrereqs: prereqStatus?.get(e.id) ?? [],
      },
    };
  });
}

interface EventForm {
  code: string;
  title: string;
  credits: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  location: string;
  prerequisite_courses: string[];
}

const EMPTY_FORM: EventForm = {
  code: "",
  title: "",
  credits: "3",
  daysOfWeek: [1, 3, 5],
  startTime: "09:00",
  endTime: "09:50",
  location: "",
  prerequisite_courses: [],
};

export default function CalendarPage() {
  const mobile = useSyncExternalStore(subscribeToScheduleWidth, isMobileSchedule, () => false);
  const [showMobileCourses, setShowMobileCourses] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisorClosing, setAdvisorClosing] = useState(false);
  const advisorButton = useRef<HTMLButtonElement>(null);
  const advisorClose = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (advisorOpen) advisorClose.current?.focus();
  }, [advisorOpen]);

  function closeAdvisor() {
    setAdvisorClosing(true);
    setAdvisorOpen(false);
  }
  const [schedules, setSchedules] = useState<SemesterSchedule[]>([]);
  const [pastSchedules, setPastSchedules] = useState<SemesterSchedule[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function chooseFormCourse(course: CatalogCourse) {
    setForm((previous) => ({
      ...previous,
      code: course.code,
      title: course.title,
      credits: String(course.credits),
      prerequisite_courses: course.prerequisite_courses,
    }));
    setErrors((previous) => ({ ...previous, code: "", title: "" }));
  }

  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  // Catalog search in left panel
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CatalogCourse[]>([]);
  const [searching, setSearching] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const stored = loadSchedules();
    startTransition(() => {
      const params = new URLSearchParams(window.location.search);
      if (!stored.length && params.get("setup") === "semester") setShowNewSem(true);
      if (stored.length > 0) {
        setSchedules(stored);
        const requested = params.get("semester");
        setActiveId(stored.find(s => s.id === requested)?.id ?? stored[0].id);
      }
      setPastSchedules(loadPastSchedules());
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    return onStorageChange(() => {
      const stored = loadSchedules();
      setSchedules(stored);
      setActiveId((current) => stored.some(({ id }) => id === current) ? current : stored[0]?.id ?? null);
    });
  }, []);

  useEffect(() => {
    if (loaded) {
      saveSchedules(schedules);
    }
  }, [schedules, loaded]);

  const activeSchedule = schedules.find((s) => s.id === activeId) ?? null;

  // Semester CRUD
  const addSemester = useCallback(
    (term: "fall" | "spring" | "summer", year: number) => {
      const exists = schedules.some((s) => s.term === term && s.year === year);
      if (exists) return;
      const sem: SemesterSchedule = {
        id: generateId(),
        term,
        year,
        courses: [],
      };
      setSchedules((prev) => [...prev, sem]);
      setActiveId(sem.id);
    },
    [schedules]
  );

  const removeSemester = useCallback(
    (id: string) => {
      setSchedules((prev) => prev.filter((s) => s.id !== id));
      setActiveId((prev) => {
        if (prev !== id) return prev;
        const remaining = schedules.filter((s) => s.id !== id);
        return remaining.length > 0 ? remaining[0].id : null;
      });
    },
    [schedules]
  );

  const updateCourses = useCallback(
    (courses: CalendarEvent[]) => {
      if (!activeId) return;
      setSchedules((prev) =>
        prev.map((s) => (s.id === activeId ? { ...s, courses } : s))
      );
    },
    [activeId]
  );

  // Modal for custom events
  const openAddModal = useCallback(() => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setShowModal(true);
  }, []);

  const openEditModal = useCallback(
    (eventId: string) => {
      if (!activeSchedule) return;
      const ev = activeSchedule.courses.find((e) => e.id === eventId);
      if (!ev) return;
      setEditingId(eventId);
      setForm({
        code: ev.code,
        title: ev.title,
        credits: ev.credits.toString(),
        daysOfWeek: [...ev.daysOfWeek],
        startTime: ev.startTime,
        endTime: ev.endTime,
        location: ev.location,
        prerequisite_courses: ev.prerequisite_courses ?? [],
      });
      setErrors({});
      setShowModal(true);
    },
    [activeSchedule]
  );

  const validate = useCallback((f: EventForm): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!f.code.trim()) errs.code = "Required";
    if (!f.title.trim()) errs.title = "Required";
    if (f.daysOfWeek.length === 0) errs.days = "Select at least one day";
    if (timeToMinutes(f.endTime) <= timeToMinutes(f.startTime))
      errs.time = "End must be after start";
    return errs;
  }, []);

  const handleSave = useCallback(() => {
    const errs = validate(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    const ev: CalendarEvent = {
      id: editingId || generateId(),
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      credits: parseInt(form.credits) || 3,
      daysOfWeek: form.daysOfWeek.sort(),
      startTime: form.startTime,
      endTime: form.endTime,
      location: form.location.trim(),
      color: getCourseColor(form.code.trim()),
      prerequisite_courses: form.prerequisite_courses,
      grade: editingId
        ? (activeSchedule?.courses.find((e) => e.id === editingId)?.grade ?? null)
        : null,
      gradePoints: editingId
        ? (activeSchedule?.courses.find((e) => e.id === editingId)?.gradePoints ?? null)
        : null,
    };

    if (editingId && activeSchedule) {
      updateCourses(
        activeSchedule.courses.map((e) => (e.id === editingId ? ev : e))
      );
    } else if (activeSchedule) {
      updateCourses([...activeSchedule.courses, ev]);
    }

    setShowModal(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }, [form, editingId, validate, activeSchedule, updateCourses]);

  const handleDelete = useCallback(
    (eventId: string) => {
      if (activeSchedule) {
        updateCourses(activeSchedule.courses.filter((e) => e.id !== eventId));
      }
      setShowModal(false);
      setEditingId(null);
    },
    [activeSchedule, updateCourses]
  );

  const toggleDay = useCallback((day: number) => {
    setForm((prev) => {
      const newDays = prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day].sort();
      return {
        ...prev,
        daysOfWeek: newDays,
        endTime: getEndTimeForStart(prev.startTime, newDays),
      };
    });
    setErrors((prev) => ({ ...prev, days: "" }));
  }, []);

  const handleEventClick = useCallback(
    (info: { event: { id: string } }) => {
      setDetailEventId(info.event.id);
      setShowDetailModal(true);
    },
    []
  );

  // Add course from catalog — opens modal pre-filled for time selection
  const addCourseFromCatalog = useCallback(
    (course: CatalogCourse) => {
      if (!activeSchedule) return;
      setEditingId(null);
      setForm({
        code: course.code,
        title: course.title,
        credits: course.credits.toString(),
        daysOfWeek: [],
        startTime: "09:00",
        endTime: "10:15",
        location: "",
        prerequisite_courses: course.prerequisite_courses,
      });
      setErrors({});
      setShowModal(true);
    },
    [activeSchedule]
  );

  // Check if a course is already in the active schedule
  const isCourseAdded = useCallback(
    (courseCode: string) => {
      if (!activeSchedule) return false;
      return activeSchedule.courses.some(
        (c) => c.code.toUpperCase() === courseCode.toUpperCase()
      );
    },
    [activeSchedule]
  );

  // Remove course by code from active schedule
  const removeCourseByCode = useCallback(
    (courseCode: string) => {
      if (!activeSchedule) return;
      updateCourses(
        activeSchedule.courses.filter(
          (c) => c.code.toUpperCase() !== courseCode.toUpperCase()
        )
      );
    },
    [activeSchedule, updateCourses]
  );

  // Catalog search
  useEffect(() => {
    if (!searchQuery.trim()) {
      return;
    }
    const timer = setTimeout(() => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      fetch(`/api/courses?q=${encodeURIComponent(searchQuery)}&limit=20`, {
        signal: controller.signal,
      })
        .then((r) => r.json())
        .then((d) => setSearchResults((d.courses ?? []).slice(0, 20)))
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const calendarEvents = activeSchedule ? activeSchedule.courses : [];
  const calendarEventRevision = JSON.stringify(calendarEvents.map(({ id, code, title, daysOfWeek, startTime, endTime, location }) => [
    id, code, title, daysOfWeek, startTime, endTime, location,
  ]));

  const initialDate = (() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return d.toISOString().split("T")[0];
  })();

  const prereqStatus = (() => {
    if (!activeSchedule) return new Map<string, string[]>();
    const sorted = sortSemestersChronologically(schedules);
    const activeIndex = sorted.findIndex((s) => s.id === activeSchedule.id);
    const takenBefore = new Set<string>();

    // All past semesters count as "taken before" any planned semester
    for (const sem of pastSchedules) {
      for (const c of sem.courses) {
        takenBefore.add(c.code.toUpperCase());
      }
    }

    // Planned semesters before the active one also count
    for (let i = 0; i < activeIndex; i++) {
      for (const c of sorted[i].courses) {
        takenBefore.add(c.code.toUpperCase());
      }
    }
    const result = new Map<string, string[]>();
    for (const course of activeSchedule.courses) {
      const unmet = (course.prerequisite_courses ?? []).filter(
        (p) => !takenBefore.has(p.toUpperCase())
      );
      if (unmet.length > 0) result.set(course.id, unmet);
    }
    return result;
  })();

  const totalCredits = activeSchedule
    ? activeSchedule.courses.reduce((sum, c) => sum + c.credits, 0)
    : 0;

  // Quick-add semester
  const [showNewSem, setShowNewSem] = useState(false);
  const [newTerm, setNewTerm] = useState<"fall" | "spring" | "summer">("fall");
  const [newYear, setNewYear] = useState(CURRENT_YEAR);

  const calendarOptions: CalendarOptions = {
    initialDate,
    initialView: mobile ? "timeGridDay" : "timeGridWeek",
    headerToolbar: {
      left: "title",
      center: "prev,next today",
      right: "",
    },
    buttonText: {
      today: "Today",
    },
    views: {
      timeGridWeek: {
        type: "timeGrid",
        duration: { days: 5 },
        buttonText: "Week",
        hiddenDays: [0, 6],
      },
    },
    slotMinTime: "08:00:00",
    slotMaxTime: "20:00:00",
    slotDuration: "00:30:00",
    snapDuration: "00:10:00",
    slotLabelInterval: "01:00:00",
    slotLabelFormat: {
      hour: "numeric",
      meridiem: "short",
    },
    dayHeaderFormat: {
      weekday: "short",
      day: "numeric",
    },
    allDaySlot: false,
    weekends: false,
    hiddenDays: [0, 6],
    events: eventsToCalendar(calendarEvents, prereqStatus),
    eventClick: handleEventClick,
    eventContent: (arg: EventContentArg) => {
      const { code, courseTitle, hasUnmetPrereqs } =
        arg.event.extendedProps as {
          code: string;
          courseTitle: string;
          hasUnmetPrereqs: boolean;
        };
      return (
        <div className="calendar-event-content">
          <div className="calendar-event-heading">
            <span className="calendar-event-code">{code}</span>
            {hasUnmetPrereqs && (
              <span
                className="calendar-event-alert"
                title="Missing prerequisites"
              />
            )}
          </div>
          <div className="calendar-event-name">{courseTitle}</div>
          {arg.timeText && (
            <div className="calendar-event-time">{arg.timeText}</div>
          )}
        </div>
      );
    },
    eventMinHeight: 26,
    eventShortHeight: 34,
    slotEventOverlap: false,
    scrollTime: "08:00:00",
    scrollTimeReset: false,
    stickyHeaderDates: true,
    height: "100%",
    expandRows: true,
    nowIndicator: true,
    nowIndicatorSnap: "auto",
  };

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  return (
    <div className="mobile-app-shell schedule-shell flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <NavBar active="/calendar" />

        <aside aria-label="Semester courses" className={`order-2 min-h-0 flex-1 flex-col bg-muted/20 lg:order-none lg:flex lg:w-[320px] lg:min-w-[280px] lg:flex-none ${showMobileCourses ? "flex" : "hidden"}`}>
          <div className="px-5 pb-4 pt-5">
            <p className="text-sm font-semibold text-foreground">Add courses</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Search the AUI course catalog
            </p>
            <div className="relative mt-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by code or title"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchResults([]);
                }}
                className="h-9 rounded-md border-0 bg-card pl-9 pr-9 text-sm shadow-none ring-1 ring-inset ring-border/70 focus-visible:ring-2 focus-visible:ring-primary/30"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults([]);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Course list */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {searchQuery.trim() ? (
              <>
                {searching && (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Searching...
                  </div>
                )}
                {!searching && searchResults.length === 0 && (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    No courses found.
                  </div>
                )}
                {searchResults.map((course) => {
                  const added = isCourseAdded(course.code);
                  return (
                    <div
                      key={course.code}
                      className="rounded-md px-3 py-3 transition-colors hover:bg-card/80"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-sans text-[13px] font-semibold text-foreground">
                              {course.code}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {course.credits} cr
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm text-foreground truncate">
                            {course.title}
                          </p>
                          {course.prerequisite_courses.length > 0 && (
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              Prereqs: {course.prerequisite_courses.join(", ")}
                            </p>
                          )}
                        </div>
                        {added ? (
                          <button
                            onClick={() => removeCourseByCode(course.code)}
                            className="inline-flex h-7 shrink-0 items-center rounded-md px-2 text-[11px] font-medium text-status-met transition-colors hover:bg-status-met/10"
                          >
                            Added
                          </button>
                        ) : (
                          <button
                            onClick={() => addCourseFromCatalog(course)}
                            disabled={!activeSchedule}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <>
                {/* Added courses list when no search */}
                {activeSchedule && activeSchedule.courses.length > 0 && (
                  <div>
                    <div className="px-3 pb-2 pt-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      In this semester
                    </div>
                    {activeSchedule.courses.map((ev) => {
                      const unmet = prereqStatus.get(ev.id);
                      return (
                        <div
                          key={ev.id}
                          className="cursor-pointer rounded-md px-3 py-2.5 transition-colors hover:bg-card/80"
                          onClick={() => {
                            setDetailEventId(ev.id);
                            setShowDetailModal(true);
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-7 w-0.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: getCourseColor(ev.code) }}
                                />
                                <span className="font-sans text-[13px] font-semibold text-foreground">
                                  {ev.code}
                                </span>
                                {unmet && unmet.length > 0 && (
                                  <span className="text-[10px] font-medium text-status-missing">
                                    Missing prereq
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground truncate">
                                {ev.title}
                              </p>
                              <p className="mt-0.5 text-[10px] text-muted-foreground">
                                {ev.daysOfWeek.map((d) => DAY_MAP[d]).join("/")}{" "}
                                {ev.startTime || ev.endTime
                                  ? `${formatTime12(ev.startTime)}–${formatTime12(ev.endTime)}`
                                  : "Time not set"}
                                {ev.location && ` · ${ev.location}`}
                              </p>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                updateCourses(
                                  activeSchedule.courses.filter((c) => c.id !== ev.id)
                                );
                              }}
                              aria-label={`Remove ${ev.code} from this semester`}
                              title={`Remove ${ev.code}`}
                              className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeSchedule && activeSchedule.courses.length === 0 && (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <PageIcon page="/catalog" className="mb-3 h-8 w-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">
                      Search for courses above to add them to your schedule.
                    </p>
                  </div>
                )}

                {!activeSchedule && (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <PageIcon page="/calendar" className="mb-3 h-8 w-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">
                      Create a semester to start building your schedule.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        <main className={`motion-page flex min-w-0 flex-col overflow-hidden bg-card ${mobile && showMobileCourses ? "shrink-0" : "flex-1"}`}>
          <div className="flex min-h-[58px] flex-wrap items-center gap-2 px-3 py-2 lg:flex-nowrap lg:gap-4 lg:px-5 lg:py-3">
            <div className="flex min-w-0 basis-full items-center gap-2 lg:flex-1 lg:gap-4">
              <h1 className="shrink-0 text-sm font-semibold tracking-[-0.01em] text-foreground">
                Schedule
              </h1>
              <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
                {schedules.map((s) => (
                  <div
                    key={s.id}
                    className="group relative flex shrink-0 items-center"
                  >
                    <button
                      onClick={() => setActiveId(s.id)}
                      className={`relative px-3 py-2 text-sm font-medium transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full ${
                        activeId === s.id
                          ? "text-foreground after:bg-primary"
                          : "text-muted-foreground after:bg-transparent hover:text-foreground"
                      }`}
                    >
                      {termLabel(s.term)} {s.year}
                    </button>
                    <button
                      onClick={() => removeSemester(s.id)}
                      className="mr-1 rounded p-1 text-muted-foreground transition-all hover:bg-destructive/10 hover:text-destructive lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                      aria-label={`Remove ${termLabel(s.term)} ${s.year}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {!showNewSem ? (
                  <button
                    onClick={() => setShowNewSem(true)}
                    className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    aria-label="Add semester"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <div className="motion-enter ml-1 flex shrink-0 items-center gap-1 rounded-md bg-muted p-1">
                    <StyledSelect label="Term" value={newTerm} options={TERM_OPTIONS} compact triggerClassName="h-7 text-xs"
                      onValueChange={(value) => setNewTerm(value as SemesterSchedule["term"])} />
                    <div className="flex items-center">
                      <button
                        onClick={() => setNewYear((y) => y - 1)}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                        aria-label="Previous year"
                      >
                        <ChevronLeft className="h-3 w-3" />
                      </button>
                      <span className="w-9 text-center text-xs font-medium tabular-nums text-foreground">
                        {newYear}
                      </span>
                      <button
                        onClick={() => setNewYear((y) => y + 1)}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                        aria-label="Next year"
                      >
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        addSemester(newTerm, newYear);
                        setShowNewSem(false);
                      }}
                      className="h-7 rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      Add
                    </button>
                    <button
                      onClick={() => setShowNewSem(false)}
                      className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
                      aria-label="Cancel"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <Button type="button" size="sm" variant="outline" className="lg:hidden" aria-pressed={showMobileCourses} onClick={() => setShowMobileCourses((shown) => !shown)}>
                {showMobileCourses ? "Calendar" : "Courses"}
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {totalCredits} credits
              </span>
              <Button
                onClick={openAddModal}
                size="sm"
                disabled={!activeId}
                className="h-8 rounded-md px-3 text-xs shadow-none focus-visible:ring-offset-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add course
              </Button>
            </div>
          </div>

          {mobile && showMobileCourses ? null : activeSchedule ? (
            <div className="motion-enter min-h-0 flex-1 px-2 pb-2 lg:px-4 lg:pb-4">
              <div className="calendar-container h-full overflow-hidden rounded-lg bg-background">
                <FullCalendarWrapper key={`${mobile ? "day" : "week"}-${activeSchedule.id}-${calendarEventRevision}`} {...calendarOptions} />
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center bg-background">
              <div className="text-center">
                <PageIcon page="/calendar" className="mx-auto mb-3 h-9 w-9 text-muted-foreground/25" />
                <p className="text-sm text-muted-foreground">
                  Add a semester to start planning your week.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>

      <button
        ref={advisorButton}
        type="button"
        aria-controls="schedule-advisor"
        aria-expanded={advisorOpen}
        onClick={() => { setAdvisorClosing(false); setAdvisorOpen(true); }}
        className="fixed bottom-5 right-5 z-40 hidden items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg transition hover:bg-primary/90 hover:shadow-xl motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95 lg:inline-flex"
      >
        <PageIcon page="/advisor" /> Advisor
      </button>
      {!mobile && (advisorOpen || advisorClosing) && (
        <aside
          id="schedule-advisor"
          aria-labelledby="schedule-advisor-title"
          inert={advisorClosing}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && advisorClosing) {
              setAdvisorClosing(false);
              advisorButton.current?.focus();
            }
          }}
          onKeyDown={(event) => { if (event.key === "Escape") closeAdvisor(); }}
          className={`fixed bottom-3 right-3 z-40 flex h-[min(42rem,calc(100dvh-1.5rem))] w-[min(29rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xl ${advisorClosing ? "advisor-panel-exit" : "advisor-panel-enter"}`}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 id="schedule-advisor-title" className="text-sm font-semibold">Schedule Advisor</h2>
            <Button ref={advisorClose} type="button" variant="ghost" size="icon" aria-label="Close Advisor" onClick={closeAdvisor}>
              <X className="size-4" />
            </Button>
          </header>
          <AdvisorChat
            compact
            selectedSemester={activeSchedule ?? undefined}
            onSchedulesApplied={setSchedules}
          />
        </aside>
      )}

      {/* Course Detail Modal */}
      {showDetailModal && detailEventId && activeSchedule && (() => {
        const ev = activeSchedule.courses.find((c) => c.id === detailEventId);
        if (!ev) return null;
        const unmet = prereqStatus.get(ev.id);
        return (
          <div
            className="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/45"
            onClick={() => { setShowDetailModal(false); setDetailEventId(null); }}
          >
            <div
              className="motion-dialog mx-3 max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-lg border border-border/70 bg-card p-4 sm:mx-4 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.16)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: getCourseColor(ev.code) }}
                  />
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{ev.code}</h2>
                    <p className="text-xs text-muted-foreground">{ev.title}</p>
                  </div>
                </div>
                <button
                  onClick={() => { setShowDetailModal(false); setDetailEventId(null); }}
                  className="rounded p-1 text-muted-foreground hover:text-foreground"
                >
                  <span className="text-lg">&times;</span>
                </button>
              </div>

              <div>
                <div className="grid grid-cols-2 border-y border-border/60">
                  <div className="py-3 pr-4">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Credits</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">{ev.credits}</p>
                  </div>
                  <div className="border-l border-border/60 py-3 pl-4">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Location</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">{ev.location || "—"}</p>
                  </div>
                </div>

                <div className="border-b border-border/60 py-3">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Schedule</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    {ev.daysOfWeek.map((d) => DAY_MAP[d]).join("/")}{" "}
                    {ev.startTime || ev.endTime
                      ? `${formatTime12(ev.startTime)}–${formatTime12(ev.endTime)}`
                      : "Time not set"}
                  </p>
                </div>

                {ev.prerequisite_courses && ev.prerequisite_courses.length > 0 && (
                  <div className="border-b border-border/60 py-3">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Prerequisites</p>
                    <p className="mt-1 text-sm text-foreground">
                      {ev.prerequisite_courses.join(", ")}
                    </p>
                  </div>
                )}

                {unmet && unmet.length > 0 && (
                  <div className="border-b border-border/60 py-3">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-status-missing">Missing Prerequisites</p>
                    <p className="mt-1 text-sm text-status-missing">
                      {unmet.join(", ")}
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setShowDetailModal(false);
                      setDetailEventId(null);
                      handleDelete(ev.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setShowDetailModal(false);
                      setDetailEventId(null);
                      openEditModal(ev.id);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add/Edit Custom Event Modal */}
      {showModal && (
        <div className="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/45">
          <div className="motion-dialog mx-3 max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-lg border border-border/70 bg-card p-4 sm:mx-4 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.16)]">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editingId ? "Edit Course" : "Add Course"}
              </h2>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingId(null);
                }}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <span className="text-lg">&times;</span>
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="schedule-course-code" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Course code <span className="text-destructive">*</span>
                  </label>
                  <CourseAutocompleteInput
                    id="schedule-course-code"
                    placeholder="e.g. CSC 2302"
                    value={form.code}
                    onSelect={chooseFormCourse}
                    onChange={(code) => {
                      setForm((prev) => ({ ...prev, code, prerequisite_courses: [] }));
                      setErrors((prev) => ({ ...prev, code: "" }));
                    }}
                  />
                  {errors.code && (
                    <p className="mt-0.5 text-[10px] text-destructive">
                      {errors.code}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Credits
                  </label>
                  <Input
                    type="number"
                    min="1"
                    max="6"
                    value={form.credits}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, credits: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div>
                <label htmlFor="schedule-course-title" className="mb-1 block text-xs font-medium text-muted-foreground">
                  Title <span className="text-destructive">*</span>
                </label>
                <CourseAutocompleteInput
                  id="schedule-course-title"
                  placeholder="e.g. Data Structures"
                  value={form.title}
                  onSelect={chooseFormCourse}
                  onChange={(title) => {
                    setForm((prev) => ({ ...prev, title }));
                    setErrors((prev) => ({ ...prev, title: "" }));
                  }}
                />
                {errors.title && (
                  <p className="mt-0.5 text-[10px] text-destructive">
                    {errors.title}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Days <span className="text-destructive">*</span>
                </label>
                <div className="flex gap-1.5">
                  {DAY_OPTIONS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(d.value)}
                      className={`flex h-8 w-8 items-center justify-center rounded-md border text-xs font-medium transition-colors ${
                        form.daysOfWeek.includes(d.value)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-transparent text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      {d.label.slice(0, 2)}
                    </button>
                  ))}
                </div>
                {errors.days && (
                  <p className="mt-0.5 text-[10px] text-destructive">
                    {errors.days}
                  </p>
                )}
              </div>

              <ScheduleTimeFields
                start={form.startTime}
                end={form.endTime}
                days={form.daysOfWeek}
                onChange={(startTime, endTime) => {
                  setForm((prev) => ({ ...prev, startTime, endTime }));
                  setErrors((prev) => ({ ...prev, time: "" }));
                }}
              />
              {errors.time && (
                <p className="text-[10px] text-destructive">{errors.time}</p>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Location
                </label>
                <Input
                  placeholder="e.g. Room 204"
                  value={form.location}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, location: e.target.value }))
                  }
                />
              </div>

              <div className="flex justify-between pt-2">
                {editingId ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(editingId)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowModal(false);
                      setEditingId(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleSave}>
                    {editingId ? "Save changes" : "Add to schedule"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
