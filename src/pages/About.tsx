import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, TrainFront } from "lucide-react";
import { btnPrimary } from "../lib/ui";

const members = [
  { initials: "MA", en: "Mohamed Anwar", ar: "محمد أنور", roleEn: "Project Lead & Business Analysis", roleAr: "قائد المشروع وتحليل الأعمال" },
  { initials: "AS", en: "Aly Mahmoud Mohamed Sanad", ar: "علي محمود محمد سند", roleEn: "Frontend Development", roleAr: "تطوير الواجهة" },
  { initials: "HA", en: "Hossam Essam Eldin Agiza", ar: "حسام عصام الدين عجيزة", roleEn: "Backend Development", roleAr: "تطوير الخادم" },
  { initials: "HA", en: "Hiba Altahir Abdallah", ar: "هبة الطاهر عبدالله", roleEn: "UI/UX Design", roleAr: "تصميم واجهة وتجربة المستخدم" },
  { initials: "MR", en: "Mohamed Ahmed Ramadan", ar: "محمد أحمد رمضان", roleEn: "Transit Data & Route Planning", roleAr: "بيانات النقل وتخطيط المسارات" },
  { initials: "MS", en: "Mariam Mohamed Safwat", ar: "مريم محمد صفوت", roleEn: "Quality Assurance & Testing", roleAr: "ضمان الجودة والاختبار" },
  { initials: "YE", en: "Yousef Elsayed", ar: "يوسف السيد", roleEn: "Systems Integration & Documentation", roleAr: "تكامل الأنظمة والتوثيق" },
];

export default function About() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";

  const values = [
    { Icon: MapPin, title: t("aboutPage.v1t"), body: t("aboutPage.v1b") },
    { Icon: ArrowRight, title: t("aboutPage.v2t"), body: t("aboutPage.v2b") },
    { Icon: TrainFront, title: t("aboutPage.v3t"), body: t("aboutPage.v3b") },
  ];

  return (
    <>
      <section className="mx-auto w-full max-w-[1240px] px-5 pt-12 md:px-8 md:pt-14">
        <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[.16em] text-muted">
          <span className="h-px w-6 bg-gold" aria-hidden />
          {t("aboutPage.eyebrow")}
        </div>
        <div className="mt-5 grid gap-8 md:grid-cols-2 md:gap-14">
          <h1 className="text-balance font-serif text-[clamp(2.2rem,5vw,3.5rem)] leading-[1.06] tracking-[-.03em] text-heading">
            {t("aboutPage.title")}
          </h1>
          <div className="space-y-4 md:pt-1">
            <p className="text-[14px] leading-relaxed text-ink">{t("aboutPage.p1")}</p>
            <p className="text-[14px] leading-relaxed text-muted">{t("aboutPage.p2")}</p>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-10 w-full max-w-[1240px] px-5 md:px-8">
        <div className="relative overflow-hidden rounded-xl bg-plum px-7 py-8 shadow-lg md:px-10 md:py-10">
          <span className="pointer-events-none absolute -end-10 -top-20 h-56 w-56 rounded-full border border-white/10" />
          <p className="text-[11px] font-medium uppercase tracking-[.18em] text-[#D9B66F]">
            {t("aboutPage.missionLabel")}
          </p>
          <p className="mt-4 max-w-3xl font-serif text-[clamp(1.5rem,3vw,2.3rem)] leading-[1.2] text-white">
            {t("aboutPage.mission")}
          </p>
        </div>
      </section>

      <section className="mx-auto mt-12 w-full max-w-[1240px] px-5 md:px-8">
        <h2 className="text-2xl font-semibold text-heading">{t("aboutPage.teamTitle")}</h2>
        <p className="mt-1.5 text-[13px] text-muted">{t("aboutPage.teamSub")}</p>
        <p className="mt-6 text-[12px] text-muted">{t("aboutPage.teamLabel")}</p>

        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {members.map((m, i) => (
            <div key={m.en}>
              <div className="mb-3 flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    i % 2 === 0 ? "bg-[#752C48]" : "border-2 border-gold bg-transparent"
                  }`}
                  aria-hidden
                />
                <span className="h-px flex-1 bg-line" aria-hidden />
              </div>
              <div className="rounded-xl border border-line bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-gold/60 hover:shadow-md">
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full text-[11px] font-semibold text-white ${
                    i % 2 === 0 ? "bg-[#752C48]" : "bg-[#AB864B]"
                  }`}
                >
                  {m.initials}
                </span>
                <p className="mt-4 text-sm font-semibold text-heading">
                  {lang === "ar" ? m.ar : m.en}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {lang === "ar" ? m.roleAr : m.roleEn}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 grid gap-4 border-t border-line pt-10 md:grid-cols-3">
          {values.map(({ Icon, title, body }) => (
            <div
              key={title}
              className="rounded-xl border border-line bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-gold/60 hover:shadow-md"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-plum text-white">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-heading">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-6 border-t border-line pt-8">
          <Link to="/" className={btnPrimary}>
            {t("aboutPage.cta")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
          <p className="max-w-xl text-[12px] leading-relaxed text-muted">
            {t("aboutPage.disclaimer")}
          </p>
        </div>
      </section>
    </>
  );
}
