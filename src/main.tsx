import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import "./index.css";
import "./i18n";
import App from "./App";
import ErrorBoundary, { AppErrorMessage } from "./components/ErrorBoundary";

localStorage.removeItem("masar-user");
localStorage.removeItem("masar-card-v1");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary fallback={<AppErrorMessage />}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
