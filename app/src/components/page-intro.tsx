interface PageIntroProps {
  title: string;
  description: string;
}

export function PageIntro({ title, description }: PageIntroProps) {
  return (
    <header className="flex flex-col gap-1.5">
      <h1 className="text-2xl font-semibold tracking-tight text-white">
        {title}
      </h1>
      <p className="text-sm leading-relaxed text-white/60">{description}</p>
    </header>
  );
}
