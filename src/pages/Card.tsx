import { useTranslation } from "react-i18next";
import SignedInAs from "../components/SignedInAs";

export default function Card() {
  const { t } = useTranslation();

  return (
    <section className="site-container py-12 md:py-14">
      <p className="text-xs tracking-widest text-muted">{t("cardPage.eyebrow")}</p>
      <h1 className="mt-3 text-balance font-serif text-[clamp(2.5rem,5vw,3.2rem)] leading-tight text-heading">
        {t("cardPage.title")}
      </h1>
      <SignedInAs />

      <div className="mt-10 grid gap-9 lg:grid-cols-2">
        <div className="relative flex aspect-[1.65] max-w-xl flex-col justify-between overflow-hidden rounded-2xl bg-[#4D1C30] p-6 text-[#FAF2E3] shadow-xl transition-shadow duration-300 hover:shadow-2xl md:p-8">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 550 330"
            fill="none"
            aria-hidden
          >
            <path
              d="M-40 230 160 100q30-20 60 10l150 140q25 20 50-10L600 80"
              fill="none"
              stroke="#AB864B"
              strokeWidth="3"
            />
            <path
              d="m-30 300 180-80q30-20 55 0l140 60q30 20 60-10L590 140"
              fill="none"
              stroke="#7496a0"
              strokeWidth="3"
            />
            <circle cx="395" cy="260" r="9" fill="#4D1C30" stroke="#FAF2E3" strokeWidth="3" />
          </svg>

          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-center justify-between">
              <svg
                width="51"
                height="36"
                viewBox="0 0 70 48"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d="M5 43V10Q5-1 14 7L35 29 56 7Q65-1 65 10v33"
                  stroke="#FAF2E3"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="m6 35 12-11q5-4 10 0l12 7q5 3 10-2l14-12"
                  stroke="#AB864B"
                  strokeWidth="4"
                />
                <path d="m35 29 9 9q5 5 10 0l11-13" stroke="#335561" strokeWidth="4" />
                <circle cx="35" cy="29" r="3" fill="#FAF2E3" stroke="#2C2329" strokeWidth="2" />
                <circle cx="64" cy="18" r="3" fill="#FAF2E3" stroke="#2C2329" strokeWidth="2" />
              </svg>
              <span className="text-xl tracking-widest">MASAR | مسار</span>
            </div>

            <div>
              <p className="text-xs tracking-widest">{t("cardPage.cardLabel")}</p>
              <p className="mt-2 text-sm text-white/80">{t("cardPage.cardTagline")}</p>
            </div>
          </div>
        </div>

        <div className="min-w-0 self-center border-s-2 border-gold ps-5">
          <h2 className="text-2xl font-semibold text-heading">
            {t("cardPage.servicesUnavailableTitle")}
          </h2>
          <p role="status" className="mt-3 max-w-lg text-sm leading-7 text-muted">
            {t("cardPage.servicesUnavailableBody")}
          </p>
        </div>
      </div>
    </section>
  );
}
