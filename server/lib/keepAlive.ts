import { waitUntil } from "@vercel/functions";

// On Vercel a function is frozen as soon as its response is sent, which would kill work that
// carries on afterwards (the AI generation in createUserProject). Registering a pending promise
// with waitUntil keeps the function alive until release() is called (or maxDuration is hit).
// Everywhere else (local dev, a normal Node host) this is a no-op.
export function keepAlive(): () => void {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  if (process.env.VERCEL) {
    waitUntil(pending);
  }
  return release;
}
