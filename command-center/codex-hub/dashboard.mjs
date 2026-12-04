import { App, applyDocumentTheme } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Leonardo Command Center", version: "3.0.0" }, {});
const byId = (id) => document.getElementById(id);
const refreshButton = byId("refresh");
const search = byId("search");
const poolFilter = byId("pool");
const status = byId("status");
const stats = byId("stats");
const statButtons = [...stats.querySelectorAll("button")];
const tabs = [...document.querySelectorAll('[role="tab"]')];
const profiles = byId("profiles");
const template = byId("profile-template");
const dispatchForm = byId("dispatch-form");
const dispatchStatus = byId("dispatch-status");
const dispatchButton = dispatchForm.querySelector('button[type="submit"]');
const fields = dispatchForm.elements;

const providerNames = { codex: "Codex", claude: "Claude", copilot: "Copilot", gemini: "Gemini" };
const poolNames = { company: "Work", personal: "Personal" };
const availabilityNames = {
  ready: "Ready", paused: "Paused", "sign-in": "Signed out", unverified: "Unverified",
  exhausted: "Quota exhausted", reserve: "At reserve limit", "quota-unknown": "Quota unavailable",
};
const time = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
let snapshot;
let statusFilter = "all";
let openProfile;
let activeTab = tabs[0];
let refreshPending = false;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

function report(message, error = false) {
  status.textContent = message;
  status.dataset.kind = error ? "error" : "info";
}

function dataFrom(result) {
  const text = result.content?.find((item) => item.type === "text")?.text;
  if (result.isError) throw new Error(text || "Leonardo could not complete the request.");
  return result.structuredContent ?? JSON.parse(text);
}

function sendTool(name, args) {
  return app.callServerTool({ name, arguments: args }).then(dataFrom);
}

function quotaLabel(minutes) {
  if (!minutes) return "Usage limit";
  if (minutes % 1440 === 0) return `${minutes / 1440}-day window`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour window`;
  return `${minutes}-min window`;
}

function drawQuota(container, worker) {
  container.toggleAttribute("data-stale", Boolean(worker.quotaStale));
  if (!worker.quota.length) {
    const message = worker.signedIn === false ? "Sign in to check quota."
      : worker.signedIn === null ? "Refresh to check quota." : "No quota data from the provider.";
    container.append(node("p", message, "muted quota-message"));
    return;
  }

  for (const { windowMinutes, remainingPercent, resetsAt } of worker.quota) {
    const name = quotaLabel(windowMinutes);
    const row = node("div", "", "quota-unit");
    const line = node("div", "", "quota-label");
    line.append(node("span", name), node("strong", `${percent.format(remainingPercent)}%`));
    const bar = document.createElement("progress");
    bar.max = 100;
    bar.value = remainingPercent;
    bar.setAttribute("aria-label", `${name} quota remaining`);
    row.append(line, bar);
    if (resetsAt) row.append(node("small", `Resets ${time.format(resetsAt * 1_000)}`));
    container.append(row);
  }
  container.classList.toggle("single-window", worker.quota.length === 1);
  if (worker.quotaCheckedAt) {
    const label = worker.quotaStale ? "Stale data" : worker.quotaSource === "agy-cache" ? "Antigravity cache" : "Codex";
    container.append(node("small", `${label} · ${time.format(worker.quotaCheckedAt)}`, "quota-source"));
  }
}

function profileName(worker) {
  const label = providerNames[worker.provider] ?? worker.provider;
  const suffix = worker.id.replace(`${worker.provider}-`, "").split("-")
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1)).join(" ");
  return `${label} ${suffix}`;
}

function wireSignIn(button, worker, name) {
  button.setAttribute("aria-label", `Sign in to ${name}`);
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const { message } = await sendTool("open_worker_sign_in", { worker: worker.id });
      report(message);
    } catch (error) { report(error.message, true); }
    finally { button.disabled = false; }
  });
}

function drawProfile(worker) {
  const entry = template.content.firstElementChild.cloneNode(true);
  const name = profileName(worker);
  entry.dataset.profile = worker.id;
  const heading = entry.querySelector("h3");
  heading.textContent = name;
  heading.title = worker.id;
  entry.querySelector(".identity").textContent = `${poolNames[worker.pool]} pool`;
  const badge = entry.querySelector(".status");
  badge.textContent = availabilityNames[worker.availability] ?? availabilityNames.unverified;
  badge.dataset.reason = worker.availability;
  if (worker.signedIn === true) {
    entry.querySelector(".auth").textContent = ["copilot", "gemini"].includes(worker.provider) ? "Local session found" : "Signed in";
  } else if (worker.signedIn === false && worker.availability !== "sign-in") {
    entry.querySelector(".auth").textContent = "Signed out";
  }
  drawQuota(entry.querySelector(".quota"), worker);

  const signIn = entry.querySelector(".sign-in");
  const reconnect = entry.querySelector(".reconnect");
  signIn.hidden = worker.signedIn === true;
  reconnect.hidden = worker.signedIn !== true;
  wireSignIn(signIn, worker, name);
  wireSignIn(reconnect, worker, name);

  const manage = entry.querySelector(".manage");
  const details = entry.querySelector(".profile-details");
  details.id = `settings-${worker.id}`;
  manage.setAttribute("aria-label", `Manage ${name}`);
  manage.setAttribute("aria-controls", details.id);
  details.hidden = openProfile !== worker.id;
  manage.setAttribute("aria-expanded", String(!details.hidden));
  manage.addEventListener("click", () => {
    const previous = profiles.querySelector('[aria-expanded="true"]');
    if (previous && previous !== manage) {
      previous.setAttribute("aria-expanded", "false");
      byId(previous.getAttribute("aria-controls")).hidden = true;
    }
    details.hidden = !details.hidden;
    manage.setAttribute("aria-expanded", String(!details.hidden));
    openProfile = details.hidden ? undefined : worker.id;
  });

  const form = entry.querySelector(".policy");
  const controls = form.elements;
  controls.enabled.checked = worker.policy.enabled;
  controls.reserve.value = worker.policy.reservePercent;
  const save = form.querySelector('button[type="submit"]');
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    save.disabled = true;
    try {
      const data = await sendTool("configure_worker", {
        worker: worker.id, enabled: controls.enabled.checked, reservePercent: controls.reserve.valueAsNumber,
      });
      const saved = data.workers.find(({ id }) => id === worker.id);
      if (!saved) throw new Error("The updated profile could not be found. Refresh to check the saved settings.");
      snapshot.workers = snapshot.workers.map((current) => current.id === saved.id ? saved : current);
      render();
      const updated = [...profiles.children].find(({ dataset }) => dataset.profile === worker.id);
      if (updated) updated.querySelector(".manage").focus({ preventScroll: true });
      else stats.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      report(`Saved settings for ${name}.`);
    } catch (error) { report(error.message, true); }
    finally { save.disabled = false; }
  });
  return entry;
}

function render() {
  const term = search.value.trim().toLowerCase();
  const scoped = snapshot.workers.filter((worker) => (poolFilter.value === "all" || worker.pool === poolFilter.value)
    && (!term || [worker.id, profileName(worker), poolNames[worker.pool]].some((value) => value?.toLowerCase().includes(term))));
  const ready = scoped.filter(({ availability }) => availability === "ready").length;
  const paused = scoped.filter(({ availability }) => availability === "paused").length;
  const counts = { all: scoped.length, ready, attention: scoped.length - ready - paused, paused };
  for (const button of statButtons) {
    button.querySelector(".count").textContent = counts[button.dataset.status];
    button.setAttribute("aria-pressed", String(button.dataset.status === statusFilter));
  }
  stats.hidden = Boolean(snapshot.error) || snapshot.workers.length === 0;
  const visible = scoped.filter(({ availability }) => statusFilter === "all" || statusFilter === availability
    || (statusFilter === "attention" && !["ready", "paused"].includes(availability)));
  profiles.replaceChildren(...visible.map(drawProfile));
  byId("ledger").hidden = visible.length === 0;
  const count = snapshot.workers.length;
  report(snapshot.error || (visible.length === count && count ? `${count} ${count === 1 ? "profile" : "profiles"}`
    : visible.length ? `Showing ${visible.length} of ${count} profiles.`
      : count ? "No profiles match. Try another search, pool, or status." : "No provider profiles were found on this device."), Boolean(snapshot.error));
}

function receive(data) {
  if (!Array.isArray(data.workers)) throw new Error("Leonardo returned an invalid profile list. Refresh to try again.");
  snapshot = data;
  render();
}

async function refresh() {
  if (refreshPending) return;
  refreshPending = refreshButton.disabled = true;
  refreshButton.textContent = "Refreshing…";
  report("Checking sign-ins and quotas…");
  try { receive(await sendTool("list_workers", { refreshQuota: true })); }
  catch (error) { report(error.message, true); }
  finally {
    refreshPending = refreshButton.disabled = false;
    refreshButton.textContent = "Refresh quotas";
  }
}

function selectTab(tab, moveFocus) {
  activeTab = tab;
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    byId(item.getAttribute("aria-controls")).hidden = !selected;
  }
  refreshButton.hidden = tab.id !== "profiles-tab";
  if (moveFocus) tab.focus();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab, false));
  tab.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(activeTab);
    const next = { Home: 0, End: tabs.length - 1, ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next], true);
  });
}

function updateWorkspace() {
  const useProject = fields.mode.value !== "advisory";
  byId("workspace-field").hidden = !useProject;
  fields.workspace.disabled = !useProject;
  fields.workspace.required = useProject;
}

dispatchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const brief = fields.brief.value.trim();
  const workspace = fields.workspace.value.trim();
  if (!brief || (!fields.workspace.disabled && !workspace)) {
    dispatchStatus.textContent = brief ? "Enter the registered project path." : "Enter a task brief.";
    return;
  }
  dispatchButton.disabled = true;
  try {
    const mode = fields.mode.selectedOptions[0].textContent;
    const project = fields.workspace.disabled ? "" : `\nRegistered project: ${workspace}`;
    const text = `Use Leonardo Command Center to plan, delegate, and verify this task.\nAccount pool: ${poolNames[fields.pool.value]}\nAccess: ${mode}${project}\n\n${brief}`;
    const result = await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    if (result?.isError) throw new Error("The chat could not accept the request.");
    dispatchStatus.textContent = "Request sent to chat.";
  } catch {
    dispatchStatus.textContent = "Open Leonardo beside a local chat or mention @Leonardo Command Center in that chat.";
  } finally { dispatchButton.disabled = false; }
});

function applyTheme(context) {
  if (context?.theme) applyDocumentTheme(context.theme);
}

app.ontoolresult = (result) => {
  try { receive(dataFrom(result)); }
  catch (error) { report(error.message, true); }
};
app.onhostcontextchanged = applyTheme;
refreshButton.addEventListener("click", refresh);
fields.mode.addEventListener("change", updateWorkspace);
search.addEventListener("input", () => { if (snapshot) render(); });
poolFilter.addEventListener("change", () => { if (snapshot) render(); });
for (const button of statButtons) button.addEventListener("click", () => {
  statusFilter = button.dataset.status;
  if (snapshot) render();
});

try {
  await app.connect();
  applyTheme(app.getHostContext());
  fields.brief.disabled = dispatchButton.disabled = refreshButton.disabled = false;
  if (!snapshot) await refresh();
} catch {
  report("Could not connect to ChatGPT or Codex. Close and reopen Leonardo to try again.", true);
}
