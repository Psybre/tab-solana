import { FlagLink } from "@/components/flag-link";
import { PageIntro } from "@/components/page-intro";
import { VIEW_LIST } from "@/components/views";

export default function HomePage() {
  return (
    <>
      <PageIntro
        label="Custody-free payments for events"
        description="Nobody holds anyone else's money. We start with festivals."
      />
      <ul className="flex flex-col gap-3">
        {VIEW_LIST.map(({ href, label, description }) => (
          <li key={href}>
            <FlagLink
              href={href}
              className="flex flex-col gap-1 rounded-xl border border-foreground/15 p-4 active:bg-foreground/5"
            >
              <span className="text-lg font-semibold">{label}</span>
              <span className="text-sm text-foreground/70">{description}</span>
            </FlagLink>
          </li>
        ))}
      </ul>
    </>
  );
}
