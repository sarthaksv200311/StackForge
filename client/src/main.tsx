import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import { Providers } from "./providers.tsx";
import { createLogger } from "./lib/logger";

const log = createLogger("global");

// Catch anything that would otherwise silently blank the screen
window.addEventListener("error", (event) => {
  log.error("Uncaught error", {
    message: event.message,
    source: `${event.filename}:${event.lineno}:${event.colno}`,
    error: event.error,
  });
});
window.addEventListener("unhandledrejection", (event) => {
  log.error("Unhandled promise rejection", event.reason);
});

log.info("App starting", {
  mode: import.meta.env.MODE,
  apiBase: import.meta.env.VITE_BASEURL || "http://localhost:3000",
});

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Providers>
      <App />
    </Providers>
  </BrowserRouter>,
);
