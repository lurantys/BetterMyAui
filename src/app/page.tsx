"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Award,
  ChartNoAxesColumn,
  CircleAlert,
  Clock3,
  ChevronRight,
  Check,
  Plus,
  Upload,
} from "lucide-react";
import { PageIcon } from "@/components/page-icon";
import { GpaEye } from "@/components/gpa-visibility";
import { NavBar } from "@/components/nav-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  careerTotals,
  getSemesterStatus,
  getUnmetPrereqs,
  loadPastSchedules,
  loadProfile,
  loadSchedules,
  loadSemesters,
  onStorageChange,
  sortSemestersChronologically,
  termLabel,
  type CalendarEvent,
  type Semester,
  type SemesterSchedule,
  type StudentProfile,
} from "@/lib/store";

interface WorkspaceSnapshot {
  profile: StudentProfile | null;
  schedules: SemesterSchedule[];
  pastSchedules: SemesterSchedule[];
  gpaSemesters: Semester[];
}


const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  profile: null,
  schedules: [],
  pastSchedules: [],
  gpaSemesters: [],
};

function getWorkspaceSnapshotKey(): string {
  return JSON.stringify({
    profile: loadProfile(),
    schedules: loadSchedules(),
    pastSchedules: loadPastSchedules(),
    gpaSemesters: loadSemesters(),
  } satisfies WorkspaceSnapshot);
}

function getServerWorkspaceSnapshotKey(): string {
  return "";
}

const subscribeToNothing = () => () => {};

function getClientHydrationSnapshot(): boolean {
  return true;
}

function getServerHydrationSnapshot(): boolean {
  return false;
}


function parseTime(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return now;
}

function groupMeetings(courses: CalendarEvent[]) {
  return weekdays.map((_, i) => courses
    .filter(course => course.daysOfWeek.includes(i + 1) && parseTime(course.startTime) >= 0 &&
      parseTime(course.endTime) > parseTime(course.startTime))
    .sort((a, b) => parseTime(a.startTime) - parseTime(b.startTime)));
}

function formatCredits(credits: number): string {
  return `${credits} ${credits === 1 ? "credit" : "credits"}`;
}

function formatSemester(schedule: SemesterSchedule | null): string {
  return schedule ? `${termLabel(schedule.term)} ${schedule.year}` : "Not planned";
}

export default function Home() {
  const workspaceKey = useSyncExternalStore(
    onStorageChange,
    getWorkspaceSnapshotKey,
    getServerWorkspaceSnapshotKey
  );
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot
  );
  const workspace = useMemo(
    () =>
      workspaceKey
        ? (JSON.parse(workspaceKey) as WorkspaceSnapshot)
        : EMPTY_SNAPSHOT,
    [workspaceKey]
  );

  const hasData =
    workspace.profile !== null ||
    workspace.schedules.length > 0 ||
    workspace.pastSchedules.length > 0 ||
    workspace.gpaSemesters.length > 0;
  const now = useMinuteClock();
  const ordered = sortSemestersChronologically(workspace.schedules);
  const activeSchedule = ordered.find(s => getSemesterStatus(s.term, s.year, now) !== "past") ?? ordered.at(-1) ?? null;
  const historySchedules = useMemo(
    () =>
      sortSemestersChronologically([
        ...workspace.pastSchedules,
        ...workspace.schedules,
      ]),
    [workspace.pastSchedules, workspace.schedules]
  );
  const totals = careerTotals(workspace.pastSchedules, workspace.schedules, workspace.profile?.officialCumulativeGpa);
  const cumulativeGpa = totals.cumulativeGpa ?? undefined;
  const hasTranscript = Boolean(workspace.profile?.transcriptImported || cumulativeGpa !== undefined ||
    historySchedules.some((semester) => semester.courses.some((course) => course.transcriptTitle)));
  const completedCredits = totals.earnedCredits;
  const activeCredits =
    activeSchedule?.courses.reduce((sum, course) => sum + course.credits, 0) ?? 0;

  const alerts = useMemo(() => {
    if (!activeSchedule) return [];

    return activeSchedule.courses.flatMap((course) =>
      getUnmetPrereqs(
        course.code,
        course.prerequisite_courses,
        historySchedules,
        activeSchedule.id
      ).map((prerequisite) => ({
        course: course.code,
        prerequisite,
      }))
    );
  }, [activeSchedule, historySchedules]);

  return (
    <div className="mobile-app-shell relative flex min-h-screen bg-background text-foreground">
      <NavBar active="/" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="absolute right-4 top-4 z-30 rounded-md bg-card lg:hidden">
          <ThemeToggle />
        </div>

        <main className="home-canvas motion-page flex min-h-screen flex-1 flex-col p-0">
          {!hydrated ? (
            <LoadingState />
          ) : (
            <CommandCenter
              isNew={!hasData}
              activeSchedule={activeSchedule}
              activeCredits={activeCredits}
              cumulativeGpa={cumulativeGpa}
              completedCredits={completedCredits}
              now={now}
              alerts={alerts}
              hasTranscript={hasTranscript}
            />

          )}
        </main>

        <footer className="px-6 py-5 text-center text-xs text-muted-foreground">
          Al Akhawayn University, P.O. Box 104, Hassan II Avenue, 53000 Ifrane, Morocco
        </footer>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-6xl items-center justify-center" aria-busy="true">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      <span className="sr-only">Loading your workspace</span>
    </div>
  );
}

const TRANSCRIPT_IMPORT_HREF = "/gpa?import=transcript";

const SKIP_TRANSCRIPT_KEY = "jenzabar_plus_skip_transcript";

function GettingStarted({ imported, skipped, onSkip, semester, hasCourses, scheduled, scheduleUrl }: {
  skipped: boolean;
  onSkip: () => void;
  scheduled: boolean;
  imported: boolean;
  semester: boolean;
  hasCourses: boolean;
  scheduleUrl: string;
}) {
  const steps = [
    { label: "Import your transcript", detail: "Optional. Fill in your GPA and earned credits.", href: TRANSCRIPT_IMPORT_HREF, done: imported || skipped },
    { label: "Create a semester", detail: "Choose your term and year.", href: "/calendar?setup=semester", done: semester },
    { label: hasCourses && !scheduled ? "Set meeting times" : "Add your courses",
      detail: hasCourses ? "Open each course to enter its days and times." : semester ? "Choose classes and set meeting times." : "Browse the catalog while you plan.",
      href: semester ? scheduleUrl : "/catalog", done: scheduled },
  ];
  return (
    <section className="rounded-3xl bg-card p-6 sm:p-8">
      <h2 className="text-2xl font-semibold tracking-tight">Getting started</h2>
      <p aria-live="polite" className="mt-1 text-sm text-muted-foreground">{steps.filter(step => step.done).length} of {steps.length} steps complete</p>
      <ol className="mt-4 divide-y divide-border/70">
        {steps.map((step, index) => {
          const content = <>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary">
              {step.done ? <Check aria-label="Completed" className="size-5" /> : index + 1}
            </span>
            <span className="flex-1">
              <span className="font-semibold">{step.label}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{index === 0 && skipped && !imported ? "Skipped" : step.done ? "Completed" : step.detail}</span>
            </span>
          </>;
          return (
            <li key={step.label}>
              {step.done ? <div className="flex items-center gap-4 py-6">{content}</div> : (
                <Link href={step.href} className="flex items-center gap-4 py-6 transition-colors hover:text-primary">
                  {content}<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
              {index === 0 && !step.done && (
                <button type="button" onClick={onSkip} className="soft-button -mt-4 mb-2 ml-12 min-h-11 rounded-full px-1 text-sm font-medium text-primary hover:underline">
                  Skip for now
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CommandCenter({
  isNew,
  activeSchedule,
  activeCredits,
  cumulativeGpa,
  completedCredits,
  now,
  alerts,
  hasTranscript,
}: {
  isNew: boolean;
  activeSchedule: SemesterSchedule | null;
  activeCredits: number;
  cumulativeGpa?: number;
  completedCredits: number;
  now: Date;
  alerts: Array<{ course: string; prerequisite: string }>;
  hasTranscript: boolean;
}) {
  const [showGpa, setShowGpa] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const courses = activeSchedule?.courses ?? [];
  const week = groupMeetings(courses);
  const meetings = week.flat();
  const firstHour = Math.floor(Math.min(480, ...meetings.map(c => parseTime(c.startTime))) / 60);
  const lastHour = Math.ceil(Math.max(1020, ...meetings.map(c => parseTime(c.endTime))) / 60);
  const hours = lastHour - firstHour;
  const current = activeSchedule && getSemesterStatus(activeSchedule.term, activeSchedule.year, now) === "current";
  const today = now.getDay() - 1;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const nextOffset = Array.from({ length: 8 }, (_, offset) => offset).find(offset =>
    week[((current ? today + 7 : 0) + offset) % 7]?.some(course =>
      !current || offset > 0 || parseTime(course.endTime) > minutes));
  const nextDay = nextOffset === undefined ? undefined : ((current ? today + 7 : 0) + nextOffset) % 7;
  const followingWeek = Boolean(current && today >= 0 && today + (nextOffset ?? 0) >= 7);
  const dates = weekdays.map((_, i) => {
    const date = new Date(now);
    date.setDate(now.getDate() + i - today + (followingWeek ? 7 : 0));
    return date;
  });
  const weekRange = current && new Intl.DateTimeFormat("en-US", {
    month: "long", day: "numeric", year: "numeric",
  }).formatRange(dates[0], dates[4]);
  const day = chosen ?? nextDay ?? week.findIndex(events => events.length);
  const agenda = week[day] ?? [];
  const scheduleUrl = activeSchedule ? "/calendar?semester=" + encodeURIComponent(activeSchedule.id) : "/calendar";
  const [skipped, setSkipped] = useState(() => {
    try {
      return localStorage.getItem(SKIP_TRANSCRIPT_KEY) === "true";
    } catch {
      return false;
    }
  });
  function skipTranscript() {
    setSkipped(true);
    try {
      localStorage.setItem(SKIP_TRANSCRIPT_KEY, "true");
    } catch {
      // The choice still applies while this dashboard is open.
    }
  }
  const emptyCalendar = meetings.length === 0;
  const onboarding = emptyCalendar || (!hasTranscript && !skipped);
  const setupUrl = activeSchedule ? scheduleUrl : "/calendar?setup=semester";
  const missing = courses.filter(course => !meetings.includes(course));
  const next = current && day === nextDay ? agenda.find(c => followingWeek || day !== today || parseTime(c.endTime) > minutes) : undefined;

  return (
    <div className="home-content mx-auto w-full max-w-[96rem] px-4 pb-12 pt-6 sm:px-9 lg:pt-12 2xl:pt-16">
      <header className="mb-9 flex flex-wrap items-center justify-between gap-4 pr-14 lg:pr-0">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl 2xl:text-[2.75rem]">{isNew ? "Welcome to Jenzabar+" : current ? followingWeek || today === -1 ? "Next week" : "This week" : "Semester overview"}</h1>
          <p className="mt-2 text-muted-foreground">
            {weekRange && <>{weekRange} &middot; </>}
            {isNew ? "Let's set up your academic workspace." : activeSchedule ? formatSemester(activeSchedule) : "Choose a semester to start planning."}
          </p>
        </div>
        {!emptyCalendar && (
          <Link href={scheduleUrl} className="soft-button inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            <PageIcon page="/calendar" /> Open schedule
          </Link>
        )}
      </header>

      <div className="home-options grid gap-5 xl:grid-cols-[minmax(0,2.15fr)_minmax(20rem,1fr)] 2xl:gap-7">
        <section aria-label="Weekly timetable" className="relative min-w-0 rounded-3xl bg-card p-3 sm:p-6 2xl:p-8">
          <div aria-hidden={emptyCalendar} className="grid grid-cols-[2.5rem_repeat(5,minmax(0,1fr))] sm:grid-cols-[3.5rem_repeat(5,minmax(0,1fr))]">
            <div className="grid place-items-center text-muted-foreground"><Clock3 className="size-4" /></div>
            {weekdays.map((name, i) => {
              const date = dates[i];
              return (
                <button disabled={emptyCalendar} key={name} onClick={() => setChosen(i)} aria-pressed={day === i}
                  aria-label={name + ", " + week[i].length + " classes"}
                  className="soft-button group flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:text-primary sm:flex-row sm:gap-2 sm:text-base">
                  <span className="group-aria-pressed:font-semibold">{name.slice(0, 3)}</span>{current && <span className="grid size-8 place-items-center rounded-full font-semibold tabular-nums group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground sm:size-9">{date.getDate()}</span>}
                </button>
              );
            })}
            <div className="relative my-5 h-80 sm:h-[clamp(23rem,39vh,31rem)]">
              {Array.from({length: hours + 1}, (_, i) => i % (hours > 16 ? 3 : 2) === 0 && (
                <span key={i} className="absolute -translate-y-1/2 text-[10px] tabular-nums text-muted-foreground sm:text-sm" style={{top: (100 * i / hours) + "%"}}>{firstHour + i}:00</span>
              ))}
            </div>
            {week.map((events, i) => (
              <button disabled={emptyCalendar} key={i} type="button" aria-label={"View " + weekdays[i] + " agenda"} onClick={() => setChosen(i)}
                className="relative my-5 text-left transition-colors hover:bg-accent/30 data-[selected=true]:bg-primary/[0.035]" data-selected={day === i}>
                {Array.from({length: hours + 1}, (_, h) => (
                  <span key={h} className={h % (hours > 16 ? 3 : 2) === 0 ? "absolute inset-x-0 border-t border-border/70" : "absolute inset-x-0 border-t border-dashed border-border/35"} style={{top: 100 * h / hours + "%"}} />
                ))}
                {events.map(course => {
                  const start = parseTime(course.startTime);
                  const end = parseTime(course.endTime);
                  const overlaps = events.filter(other => parseTime(other.startTime) < end && parseTime(other.endTime) > start);
                  const width = 100 / overlaps.length;
                  return (
                    <span key={course.id} title={course.code + " " + course.startTime + " - " + course.endTime}
                      className="absolute flex items-center justify-center overflow-hidden rounded-lg border-l-[3px] px-0.5 text-[10px] font-semibold sm:text-[13px] 2xl:text-sm"
                      style={{
                        top: (start / 60 - firstHour) * 100 / hours + "%",
                        height: "calc(" + (end - start) * 100 / (hours * 60) + "% - 1px)",
                        left: "calc(" + width * overlaps.indexOf(course) + "% + clamp(1px, 0.3vw, 5px))",
                        width: "calc(" + width + "% - clamp(2px, 0.6vw, 10px))",
                        borderColor: course.color,
                        backgroundColor: "color-mix(in srgb, " + course.color + " 20%, var(--card))",
                      }}>
                      <span className="truncate"><span className="sm:hidden">{course.code.split(/\s/)[0]}</span><span className="hidden sm:inline">{course.code}</span></span>
                    </span>
                  );
                })}
              </button>
            ))}
          </div>
          {emptyCalendar && (
            <div className="absolute inset-x-5 top-1/2 mx-auto max-w-sm -translate-y-1/2 rounded-3xl bg-card p-5 text-center sm:p-7">
              <h2 className="text-xl font-semibold tracking-tight">Your weekly schedule</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {courses.length ? "Set meeting times to see your classes here." : "Your classes will appear here as you add them."}
              </p>
              <Link href={setupUrl} className="soft-button mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                <Plus className="size-4" aria-hidden="true" />
                {!activeSchedule ? "Create schedule" : courses.length ? "Set meeting times" : "Add courses"}
              </Link>
            </div>
          )}
          {!emptyCalendar && missing.length > 0 && <Link href={scheduleUrl} className="text-sm font-medium text-primary">Set meeting times for {missing.length} {missing.length === 1 ? "course" : "courses"}</Link>}
        </section>
        {onboarding ? (
          <GettingStarted
            imported={hasTranscript}
            skipped={skipped}
            onSkip={skipTranscript}
            semester={!!activeSchedule}
            hasCourses={courses.length > 0}
            scheduled={!emptyCalendar}
            scheduleUrl={scheduleUrl}
          />
        ) : (
        <section aria-live="polite" className="rounded-3xl bg-card p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{weekdays[day] ?? "Agenda"}{current && !followingWeek && day === today && day >= 0 && <span className="ml-2 text-sm font-medium text-primary">Today</span>}</h2>
          <div key={day} className="motion-enter mt-4 divide-y divide-border/70">
            {agenda.map(course => (
              <Link key={course.id} href={scheduleUrl} className="group relative block py-6 pl-5">
                <span className="absolute bottom-6 left-0 top-6 w-1 rounded-full" style={{ backgroundColor: course.color }} />
                <div className="flex items-center justify-between gap-2 text-sm tabular-nums text-muted-foreground">
                  {course.startTime}&ndash;{course.endTime}
                  {next === course && <span className="font-semibold text-primary">{!followingWeek && day === today && parseTime(course.startTime) <= minutes ? "In progress" : "Up next"}</span>}
                </div>
                <p className="mt-2 text-lg font-semibold tracking-tight transition-colors group-hover:text-primary">{course.code}</p>
                {course.title !== course.code && <p className="mt-0.5 text-[15px] leading-6 text-muted-foreground">{course.title}</p>}
                {course.location && <p className="mt-1 text-sm text-muted-foreground">{course.location}</p>}
              </Link>
            ))}
            {!agenda.length && <p className="py-4 text-muted-foreground">{meetings.length ? "No classes on this day." : "Add meeting times in Schedule to see your week."}</p>}
          </div>
        </section>
        )}
      </div>

      <section className="mt-10">
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Academic overview</h2>
        <div className="flex flex-wrap items-center gap-x-9 gap-y-6 rounded-3xl bg-card p-5 sm:p-7">
          {activeSchedule ? (
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-sky-500/10 text-sky-700 dark:text-sky-300">
                <PageIcon page="/calendar" className="size-6" />
              </span>
              <div>
                <p className="text-sm font-medium text-muted-foreground">{formatSemester(activeSchedule)}</p>
                <p className="font-semibold tabular-nums leading-8">
                  {courses.length} {courses.length === 1 ? "course" : "courses"} &middot; {formatCredits(activeCredits)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-sky-500/10 text-sky-700 dark:text-sky-300"><PageIcon page="/calendar" className="size-6" /></span>
              <div><p className="text-sm font-medium text-muted-foreground">Semester courses</p><p className="text-2xl">&mdash;</p></div>
            </div>
          )}
          {cumulativeGpa !== undefined ? (
            <button type="button" className="soft-button group flex items-center gap-3 rounded-xl text-left"
              onClick={() => setShowGpa(!showGpa)} aria-expanded={showGpa} title={showGpa ? "Hide GPA" : "Show GPA"}>
              <span className="grid size-12 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                <ChartNoAxesColumn className="size-6" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span>
                <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground group-hover:text-foreground">
                  Cumulative GPA <GpaEye revealed={showGpa} />
                </span>
                <span className="block text-2xl font-semibold tabular-nums">{showGpa ? cumulativeGpa.toFixed(2) : <span aria-label="Hidden">&bull;&bull;&bull;</span>}</span>
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"><ChartNoAxesColumn className="size-6" strokeWidth={1.75} aria-hidden="true" /></span>
              <div><p className="text-sm font-medium text-muted-foreground">Cumulative GPA</p><p className="text-2xl">&mdash;</p></div>
            </div>
          )}
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Award className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Credits completed</p>
              <p className="text-2xl font-semibold tabular-nums">{hasTranscript || completedCredits ? completedCredits : <>&mdash;</>}</p>
            </div>
          </div>
          {alerts.length > 0 && (
            <Link href={scheduleUrl} className="soft-button group flex min-w-0 items-center gap-3 rounded-xl hover:text-primary">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-status-missing-bg text-status-missing">
                <CircleAlert className="size-6" aria-hidden="true" />
              </span>
              <span className="font-semibold">{alerts.length} prerequisite {alerts.length === 1 ? "check" : "checks"}
                <span className="mt-1 block text-sm font-normal text-muted-foreground">Review {Array.from(new Set(alerts.map(a => a.course))).join(", ")}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>
          )}
          <div className="ml-auto flex w-full flex-wrap gap-3 sm:w-auto">
            <Link href="/degree-plan" className="soft-button inline-flex min-h-11 flex-auto items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold hover:bg-border">
              <PageIcon page="/degree-plan" /> Degree Plan
            </Link>
            <Link href={hasTranscript || onboarding ? "/gpa" : TRANSCRIPT_IMPORT_HREF} className="soft-button inline-flex min-h-11 flex-auto items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              {hasTranscript || onboarding ? <PageIcon page="/gpa" /> : <Upload className="size-4" aria-hidden="true" />}
              {hasTranscript || onboarding ? "My Career" : "Import transcript"}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
