"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { PageIcon, type PagePath } from "@/components/page-icon";
import { ThemeToggle } from "@/components/theme-toggle";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/calendar", label: "Schedule" },
  { href: "/catalog", label: "Catalog" },
  { href: "/gpa", label: "My Career" },
  { href: "/degree-plan", label: "Degree Plan" },
  { href: "/advisor", label: "Advisor" },
] as const satisfies readonly { href: PagePath; label: string }[];

const SIDEBAR_STORAGE_KEY = "jenzabar_plus_sidebar_expanded";

export function NavBar({ active }: { active: string }) {
  const [expanded, setExpanded] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      // Keep the expanded default when browser storage is unavailable.
      return true;
    }
  });

  const setAndPersistExpanded = (next: boolean) => {
    setExpanded(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Sidebar state still works for this session when storage is unavailable.
    }
  };

  return (
    <>
    <nav aria-label="Mobile navigation" className="motion-nav mobile-app-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-border bg-card px-1 lg:hidden">
      {navItems.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-medium ${active === href ? "text-primary" : "text-muted-foreground"}`}>
          <PageIcon page={href} active={active === href} />
          {href === "/degree-plan" ? "Plan" : label}
        </Link>
      ))}
    </nav>
    <nav
      className={`motion-nav sticky top-0 hidden h-screen shrink-0 flex-col py-3 transition-[width,background-color] duration-200 ease-out overflow-x-hidden border-r border-border lg:flex ${
        expanded ? "bg-card" : "bg-background"
      } ${
        expanded ? "w-[216px]" : "w-16"
      }`}
    >
      <div className="mb-6 flex items-center justify-between px-2">
        {expanded && <Link href="/" className="flex items-center gap-2 pl-2 font-semibold tracking-tight">
          <Image src="/assets/brand/favicon.png" alt="" width={28} height={28} /> Jenzabar+
        </Link>}
        <button type="button" aria-expanded={expanded} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
          className="soft-button grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          onClick={() => setAndPersistExpanded(!expanded)}>
          {expanded ? <PanelLeftClose className="size-5" /> : <PanelLeftOpen className="size-5" />}
        </button>
      </div>

      <div className="mb-5 flex flex-col gap-1 px-2">
        {navItems.map((item) => {
          const isActive = active === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-11 items-center gap-3 rounded-xl py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              } ${expanded ? "px-2.5" : "justify-center px-0"}`}
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
            >
              <PageIcon page={item.href} active={isActive} className={isActive ? "size-5 shrink-0 text-primary" : "size-5 shrink-0"} />
              {expanded && <span className="whitespace-nowrap">{item.label}</span>}
            </Link>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col items-center gap-2 px-2">
        <ThemeToggle />
      </div>
    </nav>
    </>
  );
}
