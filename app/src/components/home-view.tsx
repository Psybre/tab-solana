"use client";

import { FlagLink } from "@/components/flag-link";
import { useT } from "@/components/preferences-provider";
import { VIEW_LIST } from "@/components/views";

function RoleIcon({ href }: { href: string }) {
  if (href === "/attendee") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-[#14F195]" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.75" />
        <path d="M7 10h6M7 14h3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <circle cx="16.5" cy="12" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (href === "/stall") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-[#03E1FF]" aria-hidden="true">
        <path d="M4 9.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19V9.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M3 9.5 4.8 4.5h14.4L21 9.5a2.5 2.5 0 0 1-4.5 1.5 2.5 2.5 0 0 1-4.5 0 2.5 2.5 0 0 1-4.5 0A2.5 2.5 0 0 1 3 9.5Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-[#9945FF]" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="1.75" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="1.75" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="1.75" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

export function HomeView() {
  const t = useT();

  const viewCopy = (href: string, fallbackTitle: string, fallbackDesc: string) => {
    if (href === "/attendee") {
      return { title: t.nav.attendee, description: t.home.attendeeDesc };
    }
    if (href === "/stall") {
      return { title: t.nav.stall, description: t.home.stallDesc };
    }
    if (href === "/dashboard") {
      return { title: t.nav.dashboard, description: t.home.dashboardDesc };
    }
    return { title: fallbackTitle, description: fallbackDesc };
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <section className="glass-panel-aurora flex flex-col gap-4 rounded-3xl p-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2.5 py-1 font-mono text-[11px] font-medium text-[#14F195]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#14F195]" aria-hidden="true" />
            {t.home.badge}
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            {t.home.title}
          </h1>
          <p className="text-sm leading-relaxed text-white/70">
            {t.home.subtitle}
          </p>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="solana-gradient-bg h-full w-full rounded-full" />
        </div>
      </section>

      <ul className="flex flex-col gap-3">
        {VIEW_LIST.map(({ href, title, description }) => {
          const copy = viewCopy(href, title, description);
          return (
            <li key={href}>
              <FlagLink
                href={href}
                className="glass-panel group flex items-center justify-between gap-4 rounded-2xl p-4 transition-all hover:border-white/20 hover:bg-white/[0.06] active:scale-[0.99]"
              >
                <div className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                    <RoleIcon href={href} />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-base font-semibold text-white">
                      {copy.title}
                    </span>
                    <span className="text-xs leading-relaxed text-white/60">
                      {copy.description}
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-[#14F195]"
                >
                  →
                </span>
              </FlagLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
