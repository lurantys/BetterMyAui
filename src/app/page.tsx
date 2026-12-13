"use client";

import Link from "next/link";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  GraduationCap,
  ImageIcon,
  ImageOff,
  Upload,
} from "lucide-react";
import { ConcealedGpa, GpaEye } from "@/components/gpa-visibility";
import { NavBar } from "@/components/nav-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  calculateGpaTotals,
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
  const { qualityPoints, gradedCredits } = calculateGpaTotals(gradedHistory);
  const cumulativeGpa = workspace.profile?.officialCumulativeGpa ?? (gradedCredits > 0 ? qualityPoints / gradedCredits : undefined);
  const hasTranscript = Boolean(workspace.profile?.transcriptImported || cumulativeGpa !== undefined ||
    historySchedules.some((semester) => semester.courses.some((course) => course.transcriptTitle)));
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
    <div className="mobile-app-shell relative flex min-h-screen bg-background text-foreground">
      <NavBar active="/" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="absolute right-4 top-4 z-30 rounded-md bg-card lg:hidden">
          <ThemeToggle />
        </div>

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
              nextClass={nextClass}
              alerts={alerts}
              hasTranscript={hasTranscript}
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

function Welcome() {
  const steps = [
    { label: "Create a semester", href: "/calendar", done: false },
    { label: "Import your transcript", href: TRANSCRIPT_IMPORT_HREF, done: false },
    { label: "Explore the course catalog", href: "/catalog", done: false },
  ];

  return (
    <div className="home-content w-full">
      <HomeHero
        title="Plan your semester."
        description="Choose a semester, explore courses, and shape what comes next."
      />

      <div className="home-dashboard-content mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-12">
      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryItem icon={<CalendarDays className="size-4" />} label="Current semester" value="Not planned" detail="Create a semester to begin" href="/calendar" />
        <SummaryItem icon={<GraduationCap className="size-4" />} label="Cumulative GPA" value="—" detail="Import a transcript to begin" href="/gpa" />
        <SummaryItem icon={<BookOpen className="size-4" />} label="Semester credits" value="—" detail="Add courses in Schedule" href="/calendar" />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3"><h2 className="text-lg font-semibold">Workspace checklist</h2><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">0 of 3 complete</span></div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={3} aria-valuenow={0}><div className="h-full w-0 rounded-full bg-primary" /></div>
          <div className="mt-2 divide-y divide-border/60">{steps.map((step) => <SetupRow key={step.label} {...step} />)}</div>
        </div>
        <div className="home-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Clock3 className="size-5" /></span><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Your week</p><h2 className="mt-1 text-lg font-semibold">Next class</h2></div></div>
          <div className="mt-5 flex min-h-24 items-center justify-between gap-4 rounded-xl bg-accent/50 p-4"><div><p className="font-medium">Nothing planned yet</p><p className="mt-1 text-sm text-muted-foreground">Add a course to see what’s coming up this week.</p></div><Link href="/calendar" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">Plan week <ArrowRight className="size-4" /></Link></div>
        </div>
      </section>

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
  nextClass,
  alerts,
  hasTranscript,
}: {
  firstName: string;
  activeSchedule: SemesterSchedule | null;
  activeCredits: number;
  cumulativeGpa?: number;
  completedCredits: number;
  nextClass: NextClass | null;
  alerts: Array<{ course: string; prerequisite: string }>;
  hasTranscript: boolean;
}) {
  const [showGpa, setShowGpa] = useState(false);
  const hasCourses = Boolean(activeSchedule?.courses.length);
  const setupSteps = [
    { label: "Create a semester", href: "/calendar", done: Boolean(activeSchedule) },
    { label: "Add courses to your plan", href: "/calendar", done: hasCourses },
    { label: "Import transcript and track GPA", href: hasTranscript ? "/gpa" : TRANSCRIPT_IMPORT_HREF, done: hasTranscript },
  ];
  const setupComplete = setupSteps.filter((step) => step.done).length;
  const showChecklist = setupComplete < setupSteps.length;
  return (
    <div className="home-content w-full">
      <HomeHero
        title={`Welcome back, ${firstName}.`}
        description={activeSchedule ? formatSemester(activeSchedule) : "Choose a semester to start planning."}
        gpaCard={hasTranscript ? (
          <SummaryItem
            icon={<GraduationCap className="h-4 w-4" />}
            label="Cumulative GPA"
            value={cumulativeGpa === undefined ? "—" : <ConcealedGpa revealed={showGpa} value={cumulativeGpa.toFixed(2)} />}
            detail={completedCredits > 0 ? `${formatCredits(completedCredits)} completed` : "Add grades in My Career"}
            href={cumulativeGpa === undefined ? "/gpa" : undefined}
            action={() => setShowGpa((visible) => !visible)}
            actionLabel={showGpa ? "Hide GPA" : "Show GPA"}
            expanded={cumulativeGpa === undefined ? undefined : showGpa}
          />
        ) : undefined}
      />

      <div className="home-dashboard-content mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-12">
      <section className="grid gap-3 sm:grid-cols-2">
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
          icon={<BookOpen className="size-4" />}
          label="Semester credits"
          value={activeSchedule ? formatCredits(activeCredits) : "—"}
          detail={activeSchedule ? activeSchedule.courses.length + " courses" : "Add courses in Schedule"}
          href="/calendar"
        />
      </section>

      <section className={`mt-6 grid gap-4 ${showChecklist ? "lg:grid-cols-2" : ""}`}>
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

        {showChecklist && (
          <div className="home-surface rounded-2xl p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold">Workspace checklist</h2>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{setupComplete} of {setupSteps.length} complete</span>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Workspace setup" aria-valuemin={0} aria-valuemax={setupSteps.length} aria-valuenow={setupComplete}>
              <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(setupComplete / setupSteps.length) * 100}%` }} />
            </div>
            <div className="mt-2 divide-y divide-border/60">
              {setupSteps.map((step) => <SetupRow key={step.label} {...step} />)}
            </div>
          </div>
        )}
      </section>

      </div>
    </div>
  );
}

const HOME_PHOTO_KEY = "jenzabar_plus_home_photo";

function HomeHero({ title, description, gpaCard }: { title: string; description: string; gpaCard?: ReactNode }) {
  const [showPhoto, setShowPhoto] = useState(() => {
    try {
      return localStorage.getItem(HOME_PHOTO_KEY) !== "hidden";
    } catch {
      return true;
    }
  });

  function togglePhoto() {
    const next = !showPhoto;
    setShowPhoto(next);
    try {
      localStorage.setItem(HOME_PHOTO_KEY, next ? "shown" : "hidden");
    } catch {
      // The toggle remains usable when browser storage is unavailable.
    }
  }

  const photoAction = showPhoto ? "Hide background photo" : "Show background photo";

  return (
    <section data-photo={showPhoto} className="home-hero relative isolate grid min-h-svh w-full grid-cols-1 items-center gap-10 overflow-hidden px-6 pb-12 pt-20 sm:px-10 md:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] lg:px-[5vw] lg:pb-12 lg:pt-16">
      {showPhoto && <CampusPhotoBackground />}
      <button
        type="button"
        aria-label={photoAction}
        title={photoAction}
        onClick={togglePhoto}
        className="home-photo-toggle absolute left-6 top-4 z-10 grid size-9 place-items-center rounded-lg sm:left-10 lg:left-auto lg:right-6"
      >
        {showPhoto ? <ImageOff className="size-4" aria-hidden="true" /> : <ImageIcon className="size-4" aria-hidden="true" />}
      </button>
      <div className="max-w-5xl">
        <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--hero-muted)] sm:text-sm">Plan your academic journey</p>
        <h1 className="home-hero-title max-w-5xl text-5xl font-bold leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-7xl xl:text-8xl">{title}</h1>
        <p className="mt-6 max-w-2xl text-lg leading-7 text-[var(--hero-muted)] sm:text-xl">{description}</p>
      </div>
      {gpaCard ? <div className="text-foreground">{gpaCard}</div> : (
        <div className="pr-4 md:pr-6 lg:pr-8">
          <TranscriptImportCard />
        </div>
      )}
    </section>
  );
}

function TranscriptImportCard() {
  return (
    <Link href={TRANSCRIPT_IMPORT_HREF} className="hero-rail-action group flex min-h-[76px] w-full items-center gap-3 px-4 py-3 text-left sm:px-5">
      <span className="hero-action-icon flex size-10 shrink-0 items-center justify-center rounded-full"><Upload className="size-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold sm:text-base">Import your transcript</span>
        <span className="mt-0.5 block text-xs text-[var(--hero-muted)]">Upload your unofficial transcript PDF</span>
      </span>
      <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}

function randomCampusPhoto(orientation: "portrait" | "landscape", count: number) {
  const number = String(1 + Math.floor(Math.random() * count)).padStart(2, "0");
  return `url("/assets/auipics/${orientation}-${number}.jpeg")`;
}

let campusPhotoStyle: CSSProperties | undefined;

function getCampusPhotoStyle(): CSSProperties {
  campusPhotoStyle ??= {
    // Use the photos whose original long edge was 1280 pixels.
    "--campus-portrait": randomCampusPhoto("portrait", 7),
    "--campus-landscape": randomCampusPhoto("landscape", 4),
  } as CSSProperties;
  return campusPhotoStyle;
}

function CampusPhotoBackground() {
  const style = useSyncExternalStore(subscribeToNothing, getCampusPhotoStyle, () => undefined);

  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <div
        className="home-hero-photo absolute inset-0 bg-cover bg-center opacity-70"
        style={style}
      />
      <div className="home-hero-shade absolute inset-0" />
    </div>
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
  const className = "home-metric group block w-full rounded-2xl px-4 py-5 text-left transition-all duration-200 hover:-translate-y-0.5 sm:px-5";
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
