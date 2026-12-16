import { BookOpen, CalendarDays, GraduationCap, House, Map, MessageCircle } from "lucide-react";

const icons = {
  "/": House,
  "/calendar": CalendarDays,
  "/catalog": BookOpen,
  "/gpa": GraduationCap,
  "/degree-plan": Map,
  "/advisor": MessageCircle,
};

export type PagePath = keyof typeof icons;

export function PageIcon({ page, className = "size-5", active = false }: {
  page: PagePath;
  className?: string;
  active?: boolean;
}) {
  const Icon = icons[page];
  return <Icon aria-hidden="true" className={className} strokeWidth={active ? 2.15 : 1.75} />;
}
