"use client";

import { usePathname } from "next/navigation";
import { FlagLink } from "./flag-link";
import { VIEW_LIST } from "./views";

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Views"
      className="sticky bottom-0 border-t border-foreground/10 bg-background pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {VIEW_LIST.map(({ href, label }) => (
          <li key={href}>
            <FlagLink
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="flex min-h-14 items-center justify-center text-sm text-foreground/60 aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {label}
            </FlagLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
