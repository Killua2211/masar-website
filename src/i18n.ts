import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./locales/en";
import { ar } from "./locales/ar";

const saved = typeof localStorage !== "undefined" ? localStorage.getItem("masar-lang") : null;
const lng = saved === "ar" ? "ar" : "en";

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

function applyLang(code: string) {
  document.documentElement.lang = code;
  document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
  localStorage.setItem("masar-lang", code);
}

applyLang(lng);
i18n.on("languageChanged", applyLang);

export default i18n;
