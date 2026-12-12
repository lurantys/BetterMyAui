"use client";

import Link from "next/link";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  GraduationCap,
  Upload,
  Sparkles,
} from "lucide-react";
import { ConcealedGpa, GpaEye } from "@/components/gpa-visibility";
import { NavBar } from "@/components/nav-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  calculateCumulativeGpa,
  calculateTotalCredits,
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

interface NextClass {
  event: CalendarEvent;
  dayLabel: string;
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

function getFirstName(profile: StudentProfile | null): string {
  return profile?.fullName.trim().split(/\s+/)[0] || "there";
}

function parseTime(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function getNextClass(courses: CalendarEvent[]): NextClass | null {
  if (courses.length === 0) return null;

  const now = new Date();
  const currentDay = now.getDay() === 0 ? 7 : now.getDay();
  const currentTime = now.getHours() * 60 + now.getMinutes();
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

  const candidates = courses.flatMap((event) =>
    event.daysOfWeek
      .filter((day) => day >= 1 && day <= 5)
      .map((day) => {
        let dayOffset = (day - currentDay + 7) % 7;
        if (dayOffset === 0 && parseTime(event.startTime) < currentTime) {
          dayOffset = 7;
        }

        return {
          event,
          day,
          dayOffset,
          startTime: parseTime(event.startTime),
        };
      })
  );

  candidates.sort(
    (a, b) => a.dayOffset - b.dayOffset || a.startTime - b.startTime
  );

  const next = candidates[0];
  if (!next) return null;

  return {
    event: next.event,
    dayLabel:
      next.dayOffset === 0
        ? "Today"
        : next.dayOffset === 1
          ? "Tomorrow"
          : dayNames[next.day - 1],
  };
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
    workspace.schedules.length > 0 ||
    workspace.pastSchedules.length > 0 ||
    workspace.gpaSemesters.length > 0;
  const firstName = getFirstName(workspace.profile);
  const activeSchedule = workspace.schedules[0] ?? null;
  const historySchedules = useMemo(
    () =>
      sortSemestersChronologically([
        ...workspace.pastSchedules,
        ...workspace.schedules,
      ]),
    [workspace.pastSchedules, workspace.schedules]
  );
  const gradedHistory = useMemo(
    () => [...workspace.pastSchedules, ...workspace.gpaSemesters],
    [workspace.pastSchedules, workspace.gpaSemesters]
  );
  const cumulativeGpa = calculateCumulativeGpa(gradedHistory);
  const completedCredits = calculateTotalCredits(gradedHistory);
  const activeCredits =
    activeSchedule?.courses.reduce((sum, course) => sum + course.credits, 0) ?? 0;
  const nextClass = useMemo(
    () => getNextClass(activeSchedule?.courses ?? []),
    [activeSchedule]
  );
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
    <div className="flex min-h-screen bg-background text-foreground">
      <NavBar active="/" />
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
      <SiteHeader />
      <main className="motion-page flex min-h-0 flex-1 flex-col px-5 py-5 sm:px-8 sm:py-7 xl:px-12">
        {!hydrated ? (
          <LoadingState />
        ) : hasData ? (
          <CommandCenter
            firstName={firstName}
            activeSchedule={activeSchedule}
            activeCredits={activeCredits}
            cumulativeGpa={cumulativeGpa}
            completedCredits={completedCredits}
            nextClass={nextClass}
            alerts={alerts}
            hasTranscript={gradedHistory.length > 0}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Welcome firstName={firstName} />
          </div>
        )}
      </main>

      <footer className="px-6 py-5 text-center text-xs text-muted-foreground">
        Al Akhawayn University, P.O. Box 104, Hassan II Avenue, 53000 Ifrane, Morocco
      </footer>
      </div>
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-8 sm:pt-6 xl:px-12">
      <Link href="/catalog" className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3.5 py-2 text-xs font-medium text-muted-foreground transition hover:border-primary/30 hover:text-foreground sm:text-sm">
        <BookOpen className="size-4 text-primary" /> Explore AUI courses <span className="hidden text-[10px] text-muted-foreground/70 sm:inline">↗</span>
      </Link>
      <span className="lg:hidden"><ThemeToggle /></span>
    </header>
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

function Welcome({ firstName }: { firstName: string }) {
  const steps = [
    { label: "Create a semester", href: "/calendar", done: false, icon: CalendarDays },
    { label: "Import your transcript", href: "/gpa", done: false, icon: Upload },
    { label: "Explore the course catalog", href: "/catalog", done: false, icon: BookOpen },
  ];

  return (
    <div className="home-content w-full max-w-6xl py-8 sm:py-10">
      <section className="home-hero relative overflow-hidden rounded-[2rem] border border-border/70 px-6 py-8 sm:px-10 sm:py-11 lg:px-14 lg:py-14">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-background/75 px-3 py-1.5 text-xs font-semibold tracking-wide text-primary shadow-sm">
            <Sparkles className="size-3.5" /> YOUR ACADEMIC WORKSPACE
          </span>
          <h1 className="mt-6 max-w-xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl lg:text-6xl">
            A good semester starts with a plan, {firstName}.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
            Bring your courses, progress, and next steps together in one place.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/calendar" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              Build your semester <ArrowRight className="size-4" />
            </Link>
            <Link href="/advisor" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-border/80 bg-background/70 px-5 text-sm font-medium transition hover:bg-background">
              <Bot className="size-4" /> Ask the advisor
            </Link>
          </div>
        </div>
        <div aria-hidden="true" className="home-hero-art absolute -right-16 -top-24 h-[28rem] w-[28rem] rounded-full" />
        <div aria-hidden="true" className="home-hero-orbit absolute right-[8%] top-[17%] hidden size-48 rounded-full border border-primary/10 lg:block" />
        <div aria-hidden="true" className="home-hero-orbit absolute right-[15%] top-[27%] hidden size-32 rounded-full border border-primary/10 lg:block" />
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Your first steps</p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight">Set up your workspace</h2>
            </div>
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-muted-foreground">0 of 3 complete</span>
          </div>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={3} aria-valuenow={0}>
            <div className="h-full w-0 rounded-full bg-primary" />
          </div>
          <div className="mt-4 divide-y divide-border/60">
            {steps.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href} className="group flex items-center gap-4 py-4 first:pt-2 last:pb-1">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="size-[18px]" /></span>
                <span className="flex-1 text-sm font-medium">{label}</span>
                <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Made for your AUI journey</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">Plan with confidence.</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Check course prerequisites, map out your week, and keep an eye on your academic progress as your plan takes shape.</p>
          <Link href="/catalog" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">Browse the course catalog <ArrowRight className="size-4" /></Link>
          <div className="mt-7 flex items-center gap-3 rounded-2xl bg-accent/70 p-4 text-sm text-muted-foreground">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background text-primary"><GraduationCap className="size-5" /></span>
            Your plan stays in sync across Schedule, My Career, and Degree Plan.
          </div>
        </div>
      </section>
    </div>
  );
}

function CommandCenter({
  firstName,
  activeSchedule,
  activeCredits,
  cumulativeGpa,
  completedCredits,
  nextClass,
  alerts,
  hasTranscript,
}: {
  firstName: string;
  activeSchedule: SemesterSchedule | null;
  activeCredits: number;
  cumulativeGpa: number;
  completedCredits: number;
  nextClass: NextClass | null;
  alerts: Array<{ course: string; prerequisite: string }>;
  hasTranscript: boolean;
}) {
  const [showGpa, setShowGpa] = useState(false);
  const hasCourses = Boolean(activeSchedule?.courses.length);
  const setupComplete = Number(Boolean(activeSchedule)) + Number(hasCourses) + Number(hasTranscript);
  return (
    <div className="mx-auto w-full max-w-6xl py-4 sm:py-8">
      <section className="home-dashboard-hero relative overflow-hidden rounded-3xl border border-border/70 px-6 py-7 sm:px-9 sm:py-9">
        <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{formatSemester(activeSchedule)}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Welcome back, {firstName}.</h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">Your courses and academic progress, at a glance.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/calendar" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">Open schedule <ArrowRight className="size-4" /></Link>
            <Link href="/advisor" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border/80 bg-background/70 px-4 text-sm font-medium transition hover:bg-background"><Bot className="size-4" /> Ask advisor</Link>
          </div>
        </div>
        <div aria-hidden="true" className="home-dashboard-orb absolute -right-12 -top-28 size-72 rounded-full" />
      </section>

      <section className="mt-5 grid gap-4 md:grid-cols-3">
        <SummaryItem
          icon={<CalendarDays className="h-4 w-4" />}
          label="Current semester"
          value={formatSemester(activeSchedule)}
          detail={
            activeSchedule
              ? `${activeSchedule.courses.length} courses · ${formatCredits(activeCredits)}`
              : "Create a semester to begin"
          }
          href="/calendar"
        />
        <SummaryItem
          icon={<GraduationCap className="h-4 w-4" />}
          label="Cumulative GPA"
          value={<ConcealedGpa revealed={showGpa} value={completedCredits > 0 ? cumulativeGpa.toFixed(2) : "—"} />}
          detail={
            completedCredits > 0
              ? `${formatCredits(completedCredits)} completed`
              : "Add grades in My Career"
          }
          action={() => setShowGpa((visible) => !visible)}
          actionLabel={showGpa ? "Hide GPA" : "Show GPA"}
          expanded={showGpa}
        />
        <SummaryItem
          icon={<BookOpen className="size-4" />}
          label="Semester credits"
          value={activeSchedule ? formatCredits(activeCredits) : "—"}
          detail={activeSchedule ? activeSchedule.courses.length + " courses" : "Add courses in Schedule"}
          href="/calendar"
        />
      </section>

      <section className="mt-5 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">Your week</p><h2 className="mt-2 text-lg font-semibold">Next class</h2></div>
            <Link href="/calendar" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">View schedule <ArrowRight className="size-4" /></Link>
          </div>
          {nextClass ? (
            <div className="mt-5 flex items-center gap-4 rounded-2xl bg-accent/70 p-4 sm:p-5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-background text-primary"><Clock3 className="size-5" /></span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{nextClass.event.code}</p><p className="mt-1 text-sm text-muted-foreground">{nextClass.dayLabel} · {nextClass.event.startTime}–{nextClass.event.endTime}</p></div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Next</span>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl bg-accent/50 p-5"><p className="font-medium">{hasCourses ? "No upcoming class found" : "Your schedule is ready when you are"}</p><p className="mt-1 text-sm text-muted-foreground">{hasCourses ? "Add meeting days and times to see your next class here." : "Add courses and meeting times to get a quick view of what’s next."}</p></div>
          )}
          {alerts.length > 0 && <Link href="/calendar" className="mt-4 flex items-start gap-3 rounded-2xl border border-status-missing/25 bg-status-missing-bg/50 p-4 text-sm"><CircleAlert className="mt-0.5 size-4 shrink-0 text-status-missing" /><span><strong>{alerts.length} prerequisite {alerts.length === 1 ? "check" : "checks"} to review</strong><span className="mt-1 block text-muted-foreground">Review your planned courses before registration.</span></span><ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground" /></Link>}
        </div>

        <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-7">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Keep moving</p><h2 className="mt-2 text-lg font-semibold">Workspace setup</h2></div><span className="text-xs font-medium text-muted-foreground">{setupComplete} of 3</span></div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={3} aria-valuenow={setupComplete}><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(setupComplete / 3) * 100}%` }} /></div>
          <div className="mt-3 divide-y divide-border/60">
            <SetupRow href="/calendar" label="Create a semester" done={Boolean(activeSchedule)} />
            <SetupRow href="/calendar" label="Add courses to your plan" done={hasCourses} />
            <SetupRow href="/gpa" label="Import transcript and track GPA" done={hasTranscript} />
          </div>
        </div>
      </section>
    </div>
  );
}

function SetupRow({ href, label, done }: { href: string; label: string; done: boolean }) {
  return <Link href={href} className="group flex items-center gap-3 py-3.5 text-sm"><span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${done ? "border-primary bg-primary text-primary-foreground" : "border-border text-transparent"}`}>{done ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-border" />}</span><span className={done ? "text-muted-foreground line-through decoration-border" : "font-medium"}>{label}</span>{!done && <ArrowRight className="ml-auto size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />}</Link>;
}

function SummaryItem({
  icon,
  label,
  value,
  detail,
  href,
  action,
  actionLabel,
  expanded,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  detail: string;
  href?: string;
  action?: () => void;
  actionLabel?: string;
  expanded?: boolean;
}) {
  const className = "group rounded-3xl border border-border/70 bg-card p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-md sm:p-6";
  const content = <>
      <div className="flex items-center gap-2 text-muted-foreground">
        <span className="text-primary">{icon}</span>
        <span className="text-xs font-medium uppercase tracking-[0.12em]">
          {label}
        </span>
        {expanded !== undefined && <span className="ml-auto group-hover:text-foreground"><GpaEye revealed={expanded} /></span>}
      </div>
      <p className="mt-4 truncate text-lg font-semibold tracking-[-0.02em]">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
        {detail}
      </p>
    </>;
  return href ? <Link href={href} className={className}>{content}</Link> : (
    <button type="button" className={`${className} text-left`} onClick={action} aria-label={actionLabel} aria-expanded={expanded}>
      {content}
    </button>
  );
}
