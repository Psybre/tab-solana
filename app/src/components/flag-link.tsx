"use client";

import Link from "next/link";
import { Suspense, type ComponentProps } from "react";
import { NO_FLAGS, withRuntimeFlags } from "@/lib/runtime-flags";
import { useRuntimeFlags } from "@/lib/use-runtime-flags";

type FlagLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
};

function LinkWithActiveFlags({ href, ...props }: FlagLinkProps) {
  const flags = useRuntimeFlags();
  return <Link {...props} href={withRuntimeFlags(href, flags)} />;
}

/** In-app link that keeps `?debug=1` and `?offline=1` across navigation. */
export function FlagLink({ href, ...props }: FlagLinkProps) {
  return (
    <Suspense
      fallback={<Link {...props} href={withRuntimeFlags(href, NO_FLAGS)} />}
    >
      <LinkWithActiveFlags {...props} href={href} />
    </Suspense>
  );
}
