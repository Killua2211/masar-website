import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./locales/en";
import { ar } from "./locales/ar";

// English is the default for first-time visitors, whatever the browser language is.
// Arabic is used only after the visitor has explicitly chosen it.
function readSavedLang(): string | null {
  try {
    return localStorage.getItem("masar-lang");
  } catch {
    return null;
  }
}
const lng = readSavedLang() === "ar" ? "ar" : "en";

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

function applyLang(code: string) {
  document.documentElement.lang = code;
  document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
}

function saveLang(code: string) {
  try {
    localStorage.setItem("masar-lang", code);
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
}

applyLang(lng);
i18n.on("languageChanged", (code) => {
  applyLang(code);
  saveLang(code);
});

export default i18n;
