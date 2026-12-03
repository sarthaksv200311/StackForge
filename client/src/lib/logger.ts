/**
 * Tiny browser logger.
 *
 * - Dev (`npm run dev`): all levels print.
 * - Production: only warn/error print, unless you run
 *     localStorage.setItem("debug", "1")   // then reload
 *   in the browser console. Remove with localStorage.removeItem("debug").
 *
 * Usage:
 *   const log = createLogger("Projects");
 *   log.info("fetching project", { projectId });
 *   log.error("fetch failed", error);
 */

type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

const STYLES: Record<Level, string> = {
  debug: "color:#9ca3af",
  info: "color:#22d3ee",
  warn: "color:#fbbf24",
  error: "color:#f87171;font-weight:bold",
};

const debugFlag = (): boolean => {
  try {
    return localStorage.getItem("debug") === "1";
  } catch {
    return false;
  }
};

const minLevel = (): Level =>
  import.meta.env.DEV || debugFlag() ? "debug" : "warn";

const write = (level: Level, scope: string, message: string, meta?: unknown) => {
  if (LEVELS[level] < LEVELS[minLevel()]) return;

  const time = new Date().toISOString().slice(11, 23); // HH:mm:ss.SSS
  const prefix = `%c${time} ${level.toUpperCase().padEnd(5)} [${scope}]`;
  const fn =
    level === "error" ? console.error : level === "warn" ? console.warn : console.log;

  if (meta === undefined) fn(`${prefix} ${message}`, STYLES[level]);
  else fn(`${prefix} ${message}`, STYLES[level], meta);
};

export const createLogger = (scope: string) => ({
  debug: (message: string, meta?: unknown) => write("debug", scope, message, meta),
  info: (message: string, meta?: unknown) => write("info", scope, message, meta),
  warn: (message: string, meta?: unknown) => write("warn", scope, message, meta),
  error: (message: string, meta?: unknown) => write("error", scope, message, meta),
});

/** Pulls the most useful message out of an axios/unknown error. */
export const describeError = (error: any) => ({
  message: error?.response?.data?.message || error?.message,
  status: error?.response?.status,
  code: error?.code,
  url: error?.config?.url,
  method: error?.config?.method?.toUpperCase(),
});
