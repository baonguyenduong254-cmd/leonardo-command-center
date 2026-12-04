const priorities = {
  plan: ["claude", "codex", "gemini", "copilot"],
  implement: ["codex"],
  review: ["claude", "codex", "copilot", "gemini"],
  test: ["copilot", "codex", "gemini", "claude"],
  research: ["gemini", "claude", "codex", "copilot"],
};

export function quotaWindows(payload) {
  const base = payload?.rateLimitsByLimitId?.codex ?? payload?.rateLimits;
  return [base?.primary, base?.secondary].filter((item) =>
    Number.isFinite(item?.usedPercent) && item.usedPercent >= 0 && item.usedPercent <= 100)
    .map((item) => ({
      remainingPercent: 100 - item.usedPercent,
      windowMinutes: Number.isFinite(item.windowDurationMins) ? item.windowDurationMins : null,
      resetsAt: Number.isFinite(item.resetsAt) ? item.resetsAt : null,
    }));
}

export function rankWorkers(workers, project, request, quotas) {
  return workers.filter((worker) => {
    if (worker.pool !== project.pool || worker.id === request.avoidWorker) return false;
    if (worker.provider !== "codex" &&
      (request.mode !== "advisory" || !project.advisory.includes(worker.provider))) return false;
    const state = quotas.get(worker.id);
    return workerAvailability(state, worker.policy).reason === "ready";
  }).map((worker) => {
    const state = quotas.get(worker.id);
    const { remaining } = workerAvailability(state, worker.policy);
    const rank = priorities[request.stage].indexOf(worker.provider);
    // Prefer the role match, then use the tightest known Codex window to compare profiles.
    const score = (rank < 0 ? 5 : rank) * 110 + (remaining === null ? 105 : 100 - remaining);
    return { ...worker, score, remaining };
  }).sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
}

export function workerAvailability(state, policy) {
  const windows = state?.stale ? [] : state?.windows ?? [];
  const remaining = windows.length ? Math.min(...windows.map((window) => window.remainingPercent)) : null;
  const reserve = policy?.reservePercent ?? 0;
  let reason = "ready";
  if (policy?.enabled === false) reason = "paused";
  else if (state?.signedIn !== true) reason = state?.signedIn === false ? "sign-in" : "unverified";
  else if (state.limitReached || remaining === 0) reason = "exhausted";
  else if (reserve && remaining === null) reason = "quota-unknown";
  else if (remaining !== null && remaining <= reserve) reason = "reserve";
  return { reason, remaining };
}
