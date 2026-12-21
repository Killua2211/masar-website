import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import MapPanel from "./MapPanel";
import StationPicker from "./StationPicker";
import CoverageNote from "./CoverageNote";
import { apiConfigured, isMine, type Point } from "../lib/api";
import { toNavState } from "../lib/locate";

export default function TripPlanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [from, setFrom] = useState<Point | null>(null);
  const [to, setTo] = useState<Point | null>(null);
  const [message, setMessage] = useState("");

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  // Send the chosen stations to the journey page, which plans the trip with the MASAR API.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!from || !to) {
      setMessage(t("planner.pickBoth"));
      return;
    }
    // "Your location" is passed in memory, not in the history state (see lib/locate.ts).
    navigate("/journey", { state: { from: toNavState(from, "from"), to: toNavState(to, "to") } });
  };

  return (
    <section id="plan" className="site-container scroll-mt-24">
      <div className="lift card-edge grid overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_20px_70px_rgba(44,35,41,0.08)] dark:shadow-[0_20px_70px_rgba(0,0,0,0.28)] lg:min-h-[551px] lg:grid-cols-[40%_60%]">
        <div className="min-w-0 p-5 sm:p-6 md:p-9">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-5">
            <h2 className="text-lg font-semibold text-heading">{t("planner.title")}</h2>
            <span dir="ltr" className="shrink-0 text-[11px] tracking-[.12em] text-muted">
              {t("planner.step")}
            </span>
          </div>

          <form onSubmit={submit} className="mt-6">
            <div className="space-y-4">
              <StationPicker label={t("planner.from")} value={from} onChange={setFrom} showPrivacy otherIsMine={isMine(to)} />
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={swap}
                  aria-label={t("planner.swap")}
                  className="grid h-8 w-8 place-items-center rounded-full border border-line bg-bg text-muted transition-all hover:border-gold hover:bg-surface2 hover:text-heading"
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
                    <path
                      d="M4 3v9m0 0L1.5 9.5M4 12l2.5-2.5M12 13V4m0 0L9.5 6.5M12 4l2.5 2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
              <StationPicker label={t("planner.to")} value={to} onChange={setTo} otherIsMine={isMine(from)} />
            </div>

            <button
              type="submit"
              disabled={!apiConfigured}
              className="btn-shine relative mt-5 flex w-full items-center justify-center rounded-md bg-plum px-5 py-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0 disabled:opacity-60"
            >
              {t("planner.submit")}
              <ArrowRight className="absolute end-5 h-4 w-4 rtl:rotate-180" />
            </button>
            {message && (!from || !to) ? (
              <p role="alert" className="mt-3 text-[12px] leading-relaxed text-plum dark:text-gold">
                {message}
              </p>
            ) : null}
            <p className="mt-3 text-[11px] leading-relaxed text-muted">{t("planner.note")}</p>
            <CoverageNote className="mt-2" />
            <Link to="/journey" className="mt-2 inline-block text-[12px] text-heading underline underline-offset-4">
              {t("planner.openPlanner")}
            </Link>
          </form>
        </div>

        <div className="min-w-0 border-t border-line lg:border-t-0 lg:p-4">
          <MapPanel />
        </div>
      </div>
    </section>
  );
}
