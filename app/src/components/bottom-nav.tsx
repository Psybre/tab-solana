"use client";

import { usePathname } from "next/navigation";
import { FlagLink } from "./flag-link";
import { useT } from "./preferences-provider";
import { VIEW_LIST } from "./views";

function ViewIcon({ href, active }: { href: string; active: boolean }) {
  const stroke = active ? "var(--accent-3)" : "currentColor";
  if (href === "/attendee") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <rect
          x="3"
          y="5"
          width="18"
          height="14"
          rx="3"
          stroke={stroke}
          strokeWidth="1.75"
        />
        <path
          d="M7 10h6M7 14h3"
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <circle cx="16.5" cy="12" r="1.5" fill={stroke} />
      </svg>
    );
  }
  if (href === "/stall") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <path
          d="M4 9.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19V9.5"
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M3 9.5 4.8 4.5h14.4L21 9.5a2.5 2.5 0 0 1-4.5 1.5 2.5 2.5 0 0 1-4.5 0 2.5 2.5 0 0 1-4.5 0A2.5 2.5 0 0 1 3 9.5Z"
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.75" stroke={stroke} strokeWidth="1.75" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.75" stroke={stroke} strokeWidth="1.75" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.75" stroke={stroke} strokeWidth="1.75" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.75" stroke={stroke} strokeWidth="1.75" />
    </svg>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const t = useT();

  const labelFor = (href: string, fallback: string) => {
    if (href === "/attendee") return t.nav.attendee;
    if (href === "/stall") return t.nav.stall;
    if (href === "/dashboard") return t.nav.dashboard;
    return fallback;
  };

  return (
    <nav
      aria-label={t.nav.ariaViews}
      className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 pointer-events-none"
    >
      <ul className="glass-panel pointer-events-auto mx-auto grid max-w-md grid-cols-3 rounded-2xl p-1.5">
        {VIEW_LIST.map(({ href, title }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <FlagLink
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-all ${
                  active
                    ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                    : "text-white/55 hover:text-white/85"
                }`}
              >
                <ViewIcon href={href} active={active} />
                <span>{labelFor(href, title)}</span>
              </FlagLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
