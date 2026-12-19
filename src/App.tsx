import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Header from "./components/Header";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import Stations from "./pages/Stations";
import Card from "./pages/Card";
import Tickets from "./pages/Tickets";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import PasswordReset from "./pages/PasswordReset";
import RequireAuth from "./components/RequireAuth";
import RedirectIfSignedIn from "./components/RedirectIfSignedIn";
import About from "./pages/About";
import Contact from "./pages/Contact";

// The journey page carries the map library, so it loads only when someone opens it.
const Journey = lazy(() => import("./pages/Journey"));

export default function App() {
  const { t } = useTranslation();
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("main section, main h1, main h2"));
    els.forEach((el, i) => {
      if (el.closest(".reveal, .hero-stage") || el.classList.contains("reveal")) return;
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", `${Math.min(i % 3, 2) * 60}ms`);
    });
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
    );
    document.querySelectorAll(".reveal:not(.is-visible)").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  return (
    <div className="site-shell flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/journey" element={<Suspense fallback={null}><Journey /></Suspense>} />
          <Route path="/stations" element={<Stations />} />
          <Route path="/card" element={<RequireAuth><Card /></RequireAuth>} />
          <Route path="/tickets" element={<RequireAuth><Tickets /></RequireAuth>} />
          <Route path="/signin" element={<RedirectIfSignedIn><SignIn /></RedirectIfSignedIn>} />
          <Route path="/signup" element={<RedirectIfSignedIn><SignUp /></RedirectIfSignedIn>} />
          <Route path="/forgot-password" element={<PasswordReset mode="request" />} />
          <Route path="/reset-password" element={<PasswordReset mode="reset" />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route
            path="*"
            element={
              <div className="mx-auto max-w-[1240px] px-5 py-24 md:px-8">
                <p className="text-sm text-muted">
                  {t("common.notFound")}{" "}
                  <Link className="underline" to="/">
                    {t("common.goHome")}
                  </Link>
                </p>
              </div>
            }
          />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
