// Tracks in-flight AI generations so the user can cancel them (the "stop" button).
// In-memory only: fine for a single server process, cleared on restart.
const active = new Map<string, AbortController>();

// Keyed by user + project so one user can never stop another user's generation
const keyOf = (userId: string, projectId: string) => `${userId}:${projectId}`;

export const isGenerationActive = (userId: string, projectId: string) =>
  active.has(keyOf(userId, projectId));

export const startGeneration =(userId: string, projectId: string) => {
  const controller = new AbortController();
  active.set(keyOf(userId, projectId), controller);
  return controller;
};

// Only removes the entry if it still belongs to this controller (a newer run may have replaced it)
export const endGeneration = (
  userId: string,
  projectId: string,
  controller: AbortController,
) => {
  const key = keyOf(userId, projectId);
  if (active.get(key) === controller) active.delete(key);
};

export const stopGeneration = (userId: string, projectId: string) => {
  const controller = active.get(keyOf(userId, projectId));
  if (!controller) return false;
  controller.abort();
  return true;
};
