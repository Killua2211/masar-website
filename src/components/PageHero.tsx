type Props = { eyebrow: string; title: string; intro?: string; line?: boolean };

export default function PageHero({ eyebrow, title, intro, line }: Props) {
  const showLine = line ?? true;

  return (
    <section className="mx-auto w-full max-w-[1240px] px-5 pt-12 md:px-8 md:pt-14">
      <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[.16em] text-muted">
        {showLine ? <span className="h-px w-8 bg-gold" aria-hidden /> : null}
        {eyebrow}
      </div>
      <h1 className="mt-5 max-w-4xl text-balance font-serif text-[clamp(2.2rem,5.2vw,3.9rem)] leading-[1.05] tracking-[-.03em] text-heading">
        {title}
      </h1>
      {intro ? (
        <p className="mt-4 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted">{intro}</p>
      ) : null}
    </section>
  );
}
