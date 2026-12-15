import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Link } from "react-router-dom";

function formatVideoTime(seconds: number) {
  const safeSeconds = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export default function CardSection() {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState(false);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      void video.play().catch((error: unknown) => {
        console.error("Unable to play the MASAR campaign video.", error);
        setPlaybackError(true);
      });
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  return (
    <section className="site-container py-16 md:py-20">
      <div className="grid min-w-0 items-center gap-10 lg:min-h-[540px] lg:grid-cols-[minmax(0,1.13fr)_minmax(0,0.87fr)] lg:gap-10">
        <div className="min-w-0 lg:-translate-y-0.5">
          <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">
            {t("card.eyebrow")}
          </p>
          <h2 className="mt-5 text-balance font-serif text-[clamp(2.4rem,5.1vw,4.25rem)] leading-[1.08] tracking-[-.03em]">
            <span className="block text-ink">{t("card.l1")}</span>
            <span className="block text-plum dark:text-heading">{t("card.l2")}</span>
            <span className="block text-ink">{t("card.l3")}</span>
          </h2>
          <p className="mt-5 max-w-[22rem] text-[15px] leading-8 text-muted">{t("card.body")}</p>
          <Link
            to="/card"
            className="mt-8 inline-flex items-center gap-2 rounded-md bg-plum px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
          >
            {t("card.cta")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>

        <div className="relative flex min-w-0 justify-center px-4 py-8 sm:px-6">
          <span
            className="pointer-events-none absolute inset-x-8 top-1/2 h-3/4 -translate-y-1/2 rounded-full bg-gold/15 blur-3xl"
            aria-hidden="true"
          />
          <span
            className="absolute -start-0.5 top-36 z-10 h-12 w-1 rounded-s-full bg-gradient-to-b from-[#d8d9dc] to-[#797b80] shadow-sm"
            aria-hidden="true"
          />
          <span
            className="absolute -end-0.5 top-44 z-10 h-16 w-1 rounded-e-full bg-gradient-to-b from-[#d8d9dc] to-[#797b80] shadow-sm"
            aria-hidden="true"
          />
          <div className="relative w-[min(100%,292px)] aspect-[9/19.5] rounded-[3.25rem] bg-gradient-to-br from-[#f7f5f0] via-[#b9bbc0] to-[#696b71] p-[3px] shadow-[0_36px_70px_-28px_rgba(44,35,41,0.55),0_12px_28px_-16px_rgba(44,35,41,0.35)] transition-transform duration-300 hover:-translate-y-1">
            <div className="h-full rounded-[calc(3.25rem-3px)] bg-[#16171a] p-[7px]">
              <div className="relative flex h-full flex-col overflow-hidden rounded-[2.7rem] bg-gradient-to-b from-[#fffdf8] to-[#f4eadc] px-4 pb-4 text-[#2c2329]">
                <span
                  className="pointer-events-none absolute left-1/2 top-2 z-10 h-5 w-[4.5rem] -translate-x-1/2 rounded-full bg-black shadow-inner"
                  aria-hidden="true"
                >
                  <span className="absolute right-1.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#20232a] ring-1 ring-[#30333a]" />
                </span>
                <div className="flex h-7 shrink-0 items-center justify-between pt-1 text-[9px] font-bold">
                  <span>9:41</span>
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="flex h-2 items-end gap-px">
                      <span className="h-1 w-0.5 rounded-sm bg-current" />
                      <span className="h-1.5 w-0.5 rounded-sm bg-current" />
                      <span className="h-2 w-0.5 rounded-sm bg-current" />
                    </span>
                    <span className="h-2.5 w-4 rounded-[3px] border border-current p-px">
                      <span className="block h-full w-2/3 rounded-[1px] bg-current" />
                    </span>
                  </span>
                </div>
                <div className="mt-2 flex min-w-0 items-center gap-2">
                  <img
                    src="/brand/masar-mark.png"
                    alt=""
                    className="h-8 w-8 shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-[0.16em]">{t("brand.name")}</p>
                    <p className="truncate text-[8px] text-[#6d5939]">{t("brand.city")}</p>
                  </div>
                </div>
                <p className="mt-5 text-[11px] font-medium text-[#6d5939]">
                  {t("cardPage.cardTagline")}
                </p>
                <div className="mt-2 overflow-hidden rounded-2xl border border-[#e2d4c1] bg-[#eee4d5] shadow-sm">
                  <video
                    ref={videoRef}
                    className="block aspect-[3/2] w-full object-contain"
                    autoPlay
                    loop
                    playsInline
                    muted
                    preload="metadata"
                    aria-label={t("cardPage.videoDescription")}
                    onPlay={() => {
                      setIsPlaying(true);
                      setPlaybackError(false);
                    }}
                    onPause={() => setIsPlaying(false)}
                    onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                    onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                    onDurationChange={(event) => setDuration(event.currentTarget.duration)}
                    onError={() => setPlaybackError(true)}
                  >
                    <source src="/campaign-v2.mp4" type="video/mp4" />
                  </video>
                  <div className="flex items-center gap-2 border-t border-[#e2d4c1] bg-[#fffdf8] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={togglePlayback}
                      aria-label={t(isPlaying ? "cardPage.videoPause" : "cardPage.videoPlay")}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-plum text-white transition-colors hover:bg-plum-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5" fill="currentColor" />
                      ) : (
                        <Play className="h-3.5 w-3.5" fill="currentColor" />
                      )}
                    </button>
                    <span className="w-7 shrink-0 text-center font-mono text-[8px] text-[#6d5939]">
                      {formatVideoTime(currentTime)}
                    </span>
                    <input
                      type="range"
                      min="0"
                      max={duration || 0}
                      step="0.1"
                      value={Math.min(currentTime, duration || 0)}
                      onChange={(event) => {
                        const nextTime = Number(event.currentTarget.value);
                        const video = videoRef.current;
                        if (!video || !Number.isFinite(nextTime)) return;
                        video.currentTime = nextTime;
                        setCurrentTime(nextTime);
                      }}
                      aria-label={t("cardPage.videoSeek")}
                      disabled={!duration}
                      className="h-1 min-w-0 flex-1 cursor-pointer accent-plum disabled:cursor-not-allowed"
                    />
                    <span className="w-7 shrink-0 text-center font-mono text-[8px] text-[#6d5939]">
                      {formatVideoTime(duration)}
                    </span>
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={t(isMuted ? "cardPage.videoUnmute" : "cardPage.videoMute")}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-plum transition-colors hover:bg-[#f4eadc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                    >
                      {isMuted ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                {playbackError && (
                  <p className="mt-1 text-[9px] text-plum" role="alert">
                    {t("cardPage.videoPlaybackError")}
                  </p>
                )}
                <div className="mt-3 flex min-h-0 flex-1 flex-col rounded-2xl border border-[#e9dece] bg-white/75 p-3 shadow-sm">
                  <svg
                    className="min-h-0 w-full flex-1"
                    viewBox="0 0 240 130"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 92C48 92 50 38 88 38s42 50 75 50 42-39 65-39"
                      stroke="#AB864B"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M18 46c29 0 38 34 68 34s39-30 70-30 38 34 72 34"
                      stroke="#4D1C30"
                      strokeWidth="4"
                      strokeLinecap="round"
                      opacity=".78"
                    />
                    <path
                      d="M35 113c25-26 39-48 61-48s32 21 54 21 34-17 58-43"
                      stroke="#64758A"
                      strokeWidth="3"
                      strokeLinecap="round"
                      opacity=".8"
                    />
                    <circle cx="12" cy="92" r="6" fill="#FFFDF8" stroke="#AB864B" strokeWidth="3" />
                    <circle cx="88" cy="38" r="6" fill="#FFFDF8" stroke="#4D1C30" strokeWidth="3" />
                    <circle cx="163" cy="88" r="6" fill="#FFFDF8" stroke="#64758A" strokeWidth="3" />
                    <circle cx="228" cy="49" r="6" fill="#FFFDF8" stroke="#AB864B" strokeWidth="3" />
                  </svg>
                  <div className="mt-2 border-t border-[#e9dece] pt-2">
                    <p className="text-[8px] font-semibold tracking-[0.14em] text-[#6d5939]">
                      {t("cardPage.cardLabel")}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold">{t("cardPage.cardTagline")}</p>
                  </div>
                </div>
                <span
                  className="mx-auto mt-3 h-1 w-20 shrink-0 rounded-full bg-[#2c2329]"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
