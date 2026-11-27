interface PageIntroProps {
  label: string;
  description: string;
}

export function PageIntro({ label, description }: PageIntroProps) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
      <p className="text-foreground/70">{description}</p>
    </header>
  );
}
