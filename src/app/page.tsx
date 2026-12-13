"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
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
} from "lucide-react";
import { ConcealedGpa, GpaEye } from "@/components/gpa-visibility";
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
    workspace.profile !== null ||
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
  const cumulativeGpa = workspace.profile?.officialCumulativeGpa ?? calculateCumulativeGpa(gradedHistory);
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
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <FloatingShortcutDock />
      <main className="home-canvas motion-page flex min-h-screen flex-1 flex-col p-0">
        {!hydrated ? (
          <LoadingState />
        ) : hasData ? (
          <CommandCenter
            firstName={firstName}
            activeSchedule={activeSchedule}
            activeCredits={activeCredits}
            cumulativeGpa={cumulativeGpa}
            completedCredits={completedCredits}
            officialCumulativeGpa={workspace.profile?.officialCumulativeGpa}
            nextClass={nextClass}
            alerts={alerts}
            hasTranscript={gradedHistory.length > 0}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Welcome />
          </div>
        )}
      </main>

      <footer className="px-6 py-5 text-center text-xs text-muted-foreground">
        Al Akhawayn University, P.O. Box 104, Hassan II Avenue, 53000 Ifrane, Morocco
      </footer>
    </div>
  );
}

function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const updateHeader = () => setScrolled(window.scrollY > 40);
    updateHeader();
    window.addEventListener("scroll", updateHeader, { passive: true });
    return () => window.removeEventListener("scroll", updateHeader);
  }, []);

  return (
    <header data-scrolled={scrolled} className="home-site-header fixed inset-x-3 top-3 z-50 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:inset-x-5 sm:px-6">
      <Link href="/" className="flex items-center gap-3">
        <Image
          src="/assets/brand/favicon.png"
          alt="Jenzabar+"
          width={32}
          height={32}
          className="h-8 w-8"
        />
        <span className="text-sm font-semibold tracking-[-0.01em]">Jenzabar+</span>
      </Link>
      <nav aria-label="Main navigation" className="home-top-nav order-3 flex w-full items-center justify-center gap-5 overflow-x-auto py-1 text-xs font-medium sm:text-sm lg:order-none lg:w-auto lg:gap-7">
        {[
          ["Schedule", "/calendar"],
          ["Catalog", "/catalog"],
          ["My Career", "/gpa"],
          ["Degree Plan", "/degree-plan"],
          ["Advisor", "/advisor"],
        ].map(([label, href]) => <Link key={href} href={href} className="home-nav-link shrink-0">{label}</Link>)}
      </nav>
      <ThemeToggle />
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

function Welcome() {
  const [actionFilter, setActionFilter] = useState<"all" | "planning" | "progress">("all");
  const steps = [
    { label: "Create a semester", href: "/calendar", done: false },
    { label: "Import your transcript", href: "/gpa", done: false },
    { label: "Explore the course catalog", href: "/catalog", done: false },
  ];

  return (
    <div className="home-content w-full">
      <section className="home-hero relative isolate grid min-h-svh w-full grid-cols-1 items-center gap-10 overflow-hidden px-6 pb-12 pt-32 text-white sm:px-10 md:grid-cols-[minmax(0,1fr)_20rem] md:px-[8vw] md:pt-28">
        <CampusVideoBackground />
        <div className="relative z-10 max-w-5xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-white/80 sm:text-sm">AUI · Your academic journey</p>
          <h1 className="max-w-5xl text-5xl font-bold leading-[0.98] tracking-[-0.045em] text-white drop-shadow-[0_3px_16px_rgba(0,0,0,0.48)] sm:text-6xl lg:text-7xl xl:text-8xl">Plan your semester.</h1>
          <p className="mt-6 max-w-2xl text-lg leading-7 text-white/90 drop-shadow sm:text-xl">Choose a semester, explore courses, and shape what comes next.</p>
        </div>
        <HeroActions />
      </section>

      <div className="home-dashboard-content mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-12">
      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryItem icon={<CalendarDays className="size-4" />} label="Current semester" value="Not planned" detail="Create a semester to begin" href="/calendar" />
        <SummaryItem icon={<GraduationCap className="size-4" />} label="Cumulative GPA" value="—" detail="Import a transcript to begin" href="/gpa" />
        <SummaryItem icon={<BookOpen className="size-4" />} label="Semester credits" value="—" detail="Add courses in Schedule" href="/calendar" />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Small steps, steady progress</p><h2 className="mt-1 text-lg font-semibold">Workspace checklist</h2></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">0 of 3 complete</span></div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={3} aria-valuenow={0}><div className="h-full w-0 rounded-full bg-primary" /></div>
          <div className="mt-2 divide-y divide-border/60">{steps.map((step) => <SetupRow key={step.label} {...step} />)}</div>
        </div>
        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock3 className="size-5" /></span><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Your week</p><h2 className="mt-1 text-lg font-semibold">Next class</h2></div></div>
          <div className="mt-5 flex min-h-24 items-center justify-between gap-4 rounded-xl bg-accent/50 p-4"><div><p className="font-medium">Nothing planned yet</p><p className="mt-1 text-sm text-muted-foreground">Add a course to see what’s coming up this week.</p></div><Link href="/calendar" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">Plan week <ArrowRight className="size-4" /></Link></div>
        </div>
      </section>

      <QuickActions filter={actionFilter} onFilterChange={setActionFilter} />
      </div>
    </div>
  );
}

function CommandCenter({
  firstName,
  activeSchedule,
  activeCredits,
  cumulativeGpa,
  completedCredits,
  officialCumulativeGpa,
  nextClass,
  alerts,
  hasTranscript,
}: {
  firstName: string;
  activeSchedule: SemesterSchedule | null;
  activeCredits: number;
  cumulativeGpa: number;
  completedCredits: number;
  officialCumulativeGpa?: number;
  nextClass: NextClass | null;
  alerts: Array<{ course: string; prerequisite: string }>;
  hasTranscript: boolean;
}) {
  const [showGpa, setShowGpa] = useState(false);
  const [actionFilter, setActionFilter] = useState<"all" | "planning" | "progress">("all");
  const hasCourses = Boolean(activeSchedule?.courses.length);
  const setupSteps = [
    { label: "Create a semester", href: "/calendar", done: Boolean(activeSchedule) },
    { label: "Add courses to your plan", href: "/calendar", done: hasCourses },
    { label: "Import transcript and track GPA", href: "/gpa", done: hasTranscript },
  ];
  const setupComplete = setupSteps.filter((step) => step.done).length;
  return (
    <div className="home-content w-full">
      <section className="home-hero relative isolate grid min-h-svh w-full grid-cols-1 items-center gap-10 overflow-hidden px-6 pb-12 pt-32 text-white sm:px-10 md:grid-cols-[minmax(0,1fr)_20rem] md:px-[8vw] md:pt-28">
        <CampusVideoBackground />
        <div className="relative z-10 max-w-5xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-white/80 sm:text-sm">AUI · Your academic journey</p>
          <h1 className="max-w-5xl text-5xl font-bold leading-[0.98] tracking-[-0.045em] text-white drop-shadow-[0_3px_16px_rgba(0,0,0,0.48)] sm:text-6xl lg:text-7xl xl:text-8xl">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-7 text-white/90 drop-shadow sm:text-xl">
            {activeSchedule ? formatSemester(activeSchedule) : "Choose a semester to start planning."}
          </p>
        </div>
        <HeroActions />
      </section>

      <div className="home-dashboard-content mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-12">
      <section className="grid gap-3 sm:grid-cols-3">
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
          value={<ConcealedGpa revealed={showGpa} value={completedCredits > 0 || officialCumulativeGpa !== undefined ? cumulativeGpa.toFixed(2) : "—"} />}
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

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock3 className="size-5" /></span>
              <div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Your week</p><h2 className="mt-1 text-lg font-semibold">Next class</h2></div>
            </div>
            <Link href="/calendar" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Schedule <ArrowRight className="size-4" /></Link>
          </div>
          {nextClass ? (
            <div className="mt-5 flex items-center gap-4 rounded-xl bg-accent/60 p-4 sm:p-5">
              <div className="min-w-0 flex-1"><p className="truncate text-lg font-semibold">{nextClass.event.code}</p><p className="mt-1 text-sm text-muted-foreground">{nextClass.dayLabel} · {nextClass.event.startTime}–{nextClass.event.endTime}</p></div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Up next</span>
            </div>
          ) : (
            <div className="mt-5 flex min-h-28 items-center justify-between gap-4 rounded-xl bg-accent/50 p-4 sm:p-5">
              <div><p className="font-medium">{hasCourses ? "No upcoming class found" : "Your schedule is ready when you are"}</p><p className="mt-1 text-sm leading-5 text-muted-foreground">{hasCourses ? "Add meeting days and times to see your next class here." : "Add a course to see what’s coming up this week."}</p></div>
              <Link href="/calendar" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">{hasCourses ? "Edit times" : "Start planning"}<ArrowRight className="size-4" /></Link>
            </div>
          )}
          {alerts.length > 0 && <Link href="/calendar" className="mt-4 flex items-start gap-3 rounded-xl border border-status-missing/25 bg-status-missing-bg/50 p-4 text-sm"><CircleAlert className="mt-0.5 size-4 shrink-0 text-status-missing" /><span><strong>{alerts.length} prerequisite {alerts.length === 1 ? "check" : "checks"} to review</strong><span className="mt-1 block text-muted-foreground">Review your planned courses before registration.</span></span><ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground" /></Link>}
        </div>

        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Small steps, steady progress</p><h2 className="mt-1 text-lg font-semibold">Workspace checklist</h2></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{setupComplete} of 3 complete</span></div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={3} aria-valuenow={setupComplete}><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(setupComplete / 3) * 100}%` }} /></div>
          <div className="mt-2 divide-y divide-border/60">
            {setupSteps.map((step) => <SetupRow key={step.label} {...step} />)}
          </div>
        </div>
      </section>

      <QuickActions filter={actionFilter} onFilterChange={setActionFilter} />
      </div>
    </div>
  );
}

function HeroActions() {
  const actions = [
    { href: "/calendar", icon: <CalendarDays className="size-5" />, label: "Open Schedule", detail: "Plan courses and your week", tone: "blue" },
    { href: "/catalog", icon: <BookOpen className="size-5" />, label: "Explore Catalog", detail: "Find your next course", tone: "indigo" },
    { href: "/degree-plan", icon: <GraduationCap className="size-5" />, label: "Degree Plan", detail: "Map your academic path", tone: "sky" },
    { href: "/advisor", icon: <Bot className="size-5" />, label: "Student Advisor", detail: "Get planning guidance", tone: "violet" },
  ];

  return (
    <nav aria-label="Student shortcuts" className="home-hero-actions relative z-10 grid grid-cols-2 gap-2 md:grid-cols-1 md:gap-3">
        {actions.map((action) => <Link key={action.href} href={action.href} className="hero-rail-action group flex min-h-[76px] items-center gap-3 px-4 py-3 text-white sm:px-5">
        <span className="hero-action-icon flex size-10 shrink-0 items-center justify-center rounded-full">{action.icon}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold sm:text-base">{action.label}</span><span className="mt-0.5 block text-[11px] text-white/80 sm:text-xs">{action.detail}</span></span>
        <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1" />
      </Link>)}
    </nav>
  );
}

function FloatingShortcutDock() {
  const [showDock, setShowDock] = useState(false);
  const actions = [
    { href: "/calendar", icon: <CalendarDays className="size-5" />, label: "Open Schedule", tone: "blue" },
    { href: "/catalog", icon: <BookOpen className="size-5" />, label: "Explore Catalog", tone: "indigo" },
    { href: "/degree-plan", icon: <GraduationCap className="size-5" />, label: "Degree Plan", tone: "sky" },
    { href: "/advisor", icon: <Bot className="size-5" />, label: "Student Advisor", tone: "violet" },
  ];

  useEffect(() => {
    const updateDock = () => setShowDock(window.scrollY > window.innerHeight * 0.6);
    updateDock();
    window.addEventListener("scroll", updateDock, { passive: true });
    window.addEventListener("resize", updateDock);
    return () => {
      window.removeEventListener("scroll", updateDock);
      window.removeEventListener("resize", updateDock);
    };
  }, []);

  return (
    <nav aria-label="Quick navigation" aria-hidden={!showDock} className="home-shortcut-dock" data-visible={showDock}>
        {actions.map((action) => <Link key={action.href} href={action.href} aria-label={action.label} title={action.label} tabIndex={showDock ? 0 : -1} className="shortcut-dock-link">
        {action.icon}
      </Link>)}
    </nav>
  );
}

function CampusVideoBackground() {
  return (
    <div
      aria-hidden="true"
      className="home-hero-video absolute inset-0 -z-10 overflow-hidden"
    >
      <div
        className="home-hero-video-poster absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url("/assets/aui-campus-poster.jpg")' }}
      />
      <video
        className="home-hero-video-frame absolute inset-0 h-full w-full object-cover"
        src="/assets/aui-campus-background.mp4"
        poster="/assets/aui-campus-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      />
      <div className="home-hero-video-shade absolute inset-0" />
    </div>
  );
}

type ActionFilter = "all" | "planning" | "progress";

const quickActions = [
  { href: "/catalog", icon: <BookOpen className="size-4" />, title: "Browse courses", detail: "Explore the AUI catalog", category: "planning" as const },
  { href: "/gpa", icon: <GraduationCap className="size-4" />, title: "My Career", detail: "Review courses and GPA", category: "progress" as const },
  { href: "/degree-plan", icon: <CalendarDays className="size-4" />, title: "Degree Plan", detail: "Map future semesters", category: "planning" as const },
  { href: "/advisor", icon: <Bot className="size-4" />, title: "Ask Advisor", detail: "Get course planning help", category: "planning" as const },
];

function QuickActions({ filter, onFilterChange }: { filter: ActionFilter; onFilterChange: (filter: ActionFilter) => void }) {
  const counts = { all: quickActions.length, planning: quickActions.filter((item) => item.category === "planning").length, progress: quickActions.filter((item) => item.category === "progress").length };
  const options: { id: ActionFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "planning", label: "Planning" },
    { id: "progress", label: "Progress" },
  ];
  const visibleActions = filter === "all" ? quickActions : quickActions.filter((item) => item.category === filter);

  return (
    <section aria-label="Quick actions" className="home-surface mt-5 rounded-2xl p-4 backdrop-blur-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">A good place to continue</p><h2 className="mt-1 text-lg font-semibold">Your workspace</h2></div>
        <div role="tablist" aria-label="Filter workspace shortcuts" className="inline-flex rounded-full border border-border/70 bg-muted/75 p-1 shadow-inner">
          {options.map((option) => <button key={option.id} type="button" role="tab" aria-selected={filter === option.id} onClick={() => onFilterChange(option.id)} className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-medium transition-all duration-200 ${filter === option.id ? "bg-card text-foreground shadow-[0_2px_10px_-4px_rgba(20,35,25,0.45)] ring-1 ring-border/50" : "text-muted-foreground hover:text-foreground"}`}>
            {option.label}<span className={`inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] ${filter === option.id ? "bg-primary/10 text-primary" : "bg-background/70 text-muted-foreground"}`}>{counts[option.id]}</span>
          </button>)}
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="tabpanel">
        {visibleActions.map((action) => <QuickAction key={action.href} {...action} />)}
      </div>
    </section>
  );
}

function SetupRow({ href, label, done }: { href: string; label: string; done: boolean }) {
  return (
    <Link href={href} className="group flex items-center gap-3 py-3 text-sm">
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${done ? "border-primary bg-primary text-primary-foreground" : "border-border text-transparent"}`}>
        {done ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-border" />}
      </span>
      <span className={done ? "text-muted-foreground line-through decoration-border" : "font-medium"}>{label}</span>
      {!done && <ArrowRight className="ml-auto size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />}
    </Link>
  );
}

function QuickAction({ href, icon, title, detail }: { href: string; icon: ReactNode; title: string; detail: string }) {
  return (
    <Link href={href} className="home-action group flex items-center gap-3 rounded-xl p-4 transition duration-200 hover:-translate-y-0.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span></span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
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
  const className = "home-metric group rounded-2xl px-4 py-5 text-left transition-all duration-200 hover:-translate-y-0.5 sm:px-5";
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
