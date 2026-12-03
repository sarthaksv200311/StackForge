import type { NextFunction, Request, Response } from "express";

/**
 * Tiny dependency-free logger.
 *
 *   LOG_LEVEL=debug|info|warn|error   (default: debug in dev, info in production)
 *
 * Usage:
 *   const log = createLogger("userController");
 *   log.info("project created", { projectId });
 *   log.error("generation failed", error);
 */

type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

const COLORS: Record<Level, string> = {
  debug: "\x1b[90m", // grey
  info: "\x1b[36m", // cyan
  warn: "\x1b[33m", // yellow
  error: "\x1b[31m", // red
};
const RESET = "\x1b[0m";

const defaultLevel: Level =
  process.env.NODE_ENV === "production" ? "info" : "debug";

const configured = (process.env.LOG_LEVEL || "").toLowerCase() as Level;
const activeLevel: Level = configured in LEVELS ? configured : defaultLevel;

/** Turn unknown thrown values into something printable (keeps Prisma/OpenAI codes). */
const serializeError = (error: any) => {
  if (!(error instanceof Error) && typeof error !== "object") {
    return { message: String(error) };
  }
  return {
    name: error?.name,
    message: error?.message,
    code: error?.code,
    status: error?.status,
    stack: error?.stack,
  };
};

const formatMeta = (meta: unknown): string => {
  if (meta === undefined) return "";
  if (meta instanceof Error) return " " + JSON.stringify(serializeError(meta), null, 2);
  try {
    return " " + JSON.stringify(meta);
  } catch {
    return " [unserializable meta]";
  }
};

const write = (level: Level, scope: string, message: string, meta?: unknown) => {
  if (LEVELS[level] < LEVELS[activeLevel]) return;
  const time = new Date().toISOString();
  const line = `${COLORS[level]}${time} ${level.toUpperCase().padEnd(5)} [${scope}]${RESET} ${message}${formatMeta(meta)}`;
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
};

export const createLogger = (scope: string) => ({
  debug: (message: string, meta?: unknown) => write("debug", scope, message, meta),
  info: (message: string, meta?: unknown) => write("info", scope, message, meta),
  warn: (message: string, meta?: unknown) => write("warn", scope, message, meta),
  error: (message: string, meta?: unknown) => write("error", scope, message, meta),
});

const httpLog = createLogger("http");
let requestCounter = 0;

/** Logs every request: method, url, status, duration, userId (when authenticated). */
export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const id = ++requestCounter;
  const start = Date.now();
  httpLog.debug(`--> #${id} ${req.method} ${req.originalUrl}`);

  res.on("finish", () => {
    const ms = Date.now() - start;
    const meta = { userId: req.userId, ms };
    const msg = `<-- #${id} ${req.method} ${req.originalUrl} ${res.statusCode}`;
    if (res.statusCode >= 500) httpLog.error(msg, meta);
    else if (res.statusCode >= 400) httpLog.warn(msg, meta);
    else httpLog.info(msg, meta);
  });

  next();
};
