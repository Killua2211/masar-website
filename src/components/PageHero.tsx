type Props = { eyebrow: string; title: string; intro?: string; line?: boolean };

export default function PageHero({ eyebrow, title, intro }: Props) {
  return (
    <section className="site-container hero-stage pt-12 md:pt-16">
      <div className="dot-grid pointer-events-none absolute -top-4 end-4 -z-10 hidden h-56 w-80 opacity-50 md:block" aria-hidden />
      <div className="rise eyebrow">{eyebrow}</div>
      <h1
        className="rise mt-5 max-w-4xl text-balance font-serif text-[clamp(2.3rem,5.4vw,4.1rem)] leading-[1.06] tracking-[-.03em] text-heading"
        style={{ "--d": "100ms" } as React.CSSProperties}
      >
        {title}
      </h1>
      <div className="rise mt-6 flex items-center gap-2" style={{ "--d": "200ms" } as React.CSSProperties} aria-hidden>
        <span className="h-2 w-2 rounded-full border-2 border-gold" />
        <span className="h-px w-16 bg-gradient-to-r from-gold to-transparent rtl:bg-gradient-to-l" />
        <span className="h-2 w-2 rounded-full border-2 border-plum dark:border-gold/60" />
      </div>
      {intro ? (
        <p
          className="rise mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-muted"
          style={{ "--d": "280ms" } as React.CSSProperties}
        >
          {intro}
        </p>
      ) : null}
    </section>
  );
}
