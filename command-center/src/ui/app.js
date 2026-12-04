import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Leonardo Command Center for Antigravity", version: "2.1.0" }, {});
const root = document.getElementById("app");

const state = {
  data: null,
  loading: false,
  savingPrefs: false,
  error: null,
  toast: null,
  toastTimer: null,
  hideEmails: true,
  activePoolFilter: "all",
  zedProjectPath: "",
  selectedAccountId: null,
  profileEditor: null,
  profileSaving: false,
  selectedModelByAccount: {},
  selectedEffortByAccount: {},
  editingZedCredits: false,
  zedCreditsDraft: "",
  taskDraft: "",
  openMenu: null,
  capabilities: {},
  launchingId: null,
  handoffBusy: false,
};

const ICONS = {
  refresh: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  eyeOff: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  edit: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  copy: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  attach: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  chev: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
  spark: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  sliders: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
  login: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>`,
  external: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
};

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  state.toast = msg;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = null;
    render();
  }, 3200);
  render();
}

function displayLabel(acc) {
  return acc.defaultLabel || acc.id;
}

function formatUpdatedAt(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatReset(resetsAt, isSevenDay) {
  if (!resetsAt) return "—";
  const ms = Number(resetsAt) * 1000;
  if (!Number.isFinite(ms)) return "—";
  const diffMin = Math.max(0, Math.round((ms - Date.now()) / 60000));
  if (!isSevenDay) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
  }
  const d = Math.floor(diffMin / 1440);
  const h = Math.floor((diffMin % 1440) / 60);
  return d > 0 ? `in ${d}d ${h}h` : `in ${h}h`;
}

function barTierClass(used) {
  if (used >= 85) return "danger";
  if (used >= 65) return "warn";
  return "ok";
}

function syncSelections(data) {
  const accounts = data?.accounts ?? [];
  if (!accounts.length) return;
  if (!accounts.some((a) => a.id === state.selectedAccountId)) {
    const firstSigned = accounts.find((a) => a.signedIn) || accounts[0];
    state.selectedAccountId = firstSigned.id;
  }
  for (const acc of accounts) {
    const models = acc.models || [];
    if (!models.length) continue;
    const curModelId = state.selectedModelByAccount[acc.id];
    const picked =
      models.find((m) => m.id === curModelId) || models.find((m) => m.isDefault) || models[0];
    state.selectedModelByAccount[acc.id] = picked.id;
    const efforts = picked.supportedReasoningEfforts || [];
    const curEff = state.selectedEffortByAccount[acc.id];
    if (!efforts.some((e) => e.reasoningEffort === curEff)) {
      state.selectedEffortByAccount[acc.id] =
        picked.defaultReasoningEffort || efforts[0]?.reasoningEffort || "medium";
    }
  }
}

function activeSelection() {
  const accounts = state.data?.accounts ?? [];
  const account = accounts.find((a) => a.id === state.selectedAccountId) || accounts[0] || null;
  if (!account) return { account: null, model: null, effort: null };
  const models = account.models || [];
  const modelId = state.selectedModelByAccount[account.id];
  const model =
    models.find((m) => m.id === modelId) || models.find((m) => m.isDefault) || models[0] || null;
  const effort =
    state.selectedEffortByAccount[account.id] || model?.defaultReasoningEffort || "medium";
  return { account, model, effort };
}

function buildDispatchText(account, model, effort, draft = "") {
  if (!account) return "";
  const body = draft.trim();
  if (account.provider === "colab" && account.mcpServer) {
    const lead = `Use the configured Colab MCP server ${account.mcpServer} for this task.`;
    return body ? `${lead}\n\n${body}` : lead;
  }
  if (["codex", "claude", "copilot", "gemini"].includes(account.provider)) {
    const target = { accountId: account.id, ...(model ? { model: model.id } : {}),
      ...(model?.supportedReasoningEfforts?.length && effort ? { effort } : {}) };
    const lead = `Use the \`command_center_run_task\` tool with ${JSON.stringify(target)} for this task.`;
    return body ? `${lead}\n\n${body}` : lead;
  }
  return body;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function autoSizeTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(200, Math.max(58, el.scrollHeight))}px`;
}

function applyResult(res) {
  state.loading = false;
  if (res?.isError) {
    state.error =
      res?.content?.map((c) => c.text).filter(Boolean).join("\n") ||
      "Failed to load Command Center data.";
    render();
    return;
  }
  const sc = res?.structuredContent;
  if (sc && Array.isArray(sc.accounts)) {
    state.data = sc;
    state.error = null;
    if (sc.prefs && typeof sc.prefs === "object") {
      if (typeof sc.prefs.hideEmails === "boolean") state.hideEmails = sc.prefs.hideEmails;
      if (["all", "company", "personal"].includes(sc.prefs.activePoolFilter)) {
        state.activePoolFilter = sc.prefs.activePoolFilter;
      }
      if (typeof sc.prefs.zedProjectPath === "string") {
        state.zedProjectPath = sc.prefs.zedProjectPath;
      }
    }
    syncSelections(sc);
  } else {
    state.error = "Missing structuredContent in response.";
  }
  render();
}

async function savePrefs(partial, toastMsg, rollback) {
  state.savingPrefs = true;
  try {
    const res = await app.callServerTool({ name: "command_center_save_prefs", arguments: partial });
    if (res?.isError) {
      rollback?.();
      render();
      showToast("Failed to save preferences.");
      return false;
    }
    const p = res?.structuredContent?.prefs;
    if (p) {
      state.hideEmails = p.hideEmails;
      state.activePoolFilter = p.activePoolFilter || "all";
      state.zedProjectPath = p.zedProjectPath || state.zedProjectPath;
    }
    render();
    if (toastMsg) showToast(toastMsg);
    return true;
  } catch (err) {
    rollback?.();
    render();
    showToast(`Failed to save preferences: ${err?.message || err}`);
    return false;
  } finally {
    state.savingPrefs = false;
  }
}

async function refreshAll(announce = true) {
  if (state.loading) return;
  state.loading = true;
  state.error = null;
  state.openMenu = null;
  render();
  try {
    const res = await app.callServerTool({ name: "command_center_refresh", arguments: {} });
    applyResult(res);
    if (announce && !res?.isError) showToast("Quotas and status refreshed.");
  } catch (err) {
    state.loading = false;
    state.error = err instanceof Error ? err.message : String(err);
    render();
  }
}

async function launchSignIn(accountId) {
  state.launchingId = accountId;
  render();
  try {
    const res = await app.callServerTool({
      name: "command_center_launch_signin",
      arguments: { accountId },
    });
    const msg =
      res?.structuredContent?.message ||
      res?.content?.[0]?.text ||
      "Sign-in window opened.";
    showToast(msg);
  } catch (err) {
    showToast(`Unable to launch sign-in: ${err?.message || err}`);
  } finally {
    state.launchingId = null;
    render();
  }
}

async function openZedOnly() {
  try {
    const res = await app.callServerTool({
      name: "command_center_open_zed",
      arguments: { projectPath: state.zedProjectPath || undefined },
    });
    const msg =
      res?.structuredContent?.message || res?.content?.[0]?.text || "Opened Zed.";
    showToast(msg);
  } catch (err) {
    showToast(`Unable to open Zed: ${err?.message || err}`);
  }
}

async function directZedHandoff() {
  const draft = state.taskDraft.trim();
  if (!draft) {
    showToast("Enter a task before launching Zed handoff.");
    return;
  }
  state.handoffBusy = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "command_center_zed_handoff",
      arguments: {
        projectPath: state.zedProjectPath || undefined,
        title: "Command Center Task",
        instructions: draft,
        openZed: true,
      },
    });
    const msg =
      res?.structuredContent?.message || res?.content?.[0]?.text || "Zed handoff ready.";
    showToast(msg);
  } catch (err) {
    showToast(`Zed handoff failed: ${err?.message || err}`);
  } finally {
    state.handoffBusy = false;
    render();
  }
}

async function sendAgyToZed() {
  const draft = state.taskDraft.trim();
  if (!draft) {
    showToast("Enter a task before sending.");
    return;
  }
  const proj = state.zedProjectPath || "";
  const msg = [
    `Write a concise implementation spec for this task and invoke \`command_center_zed_handoff\` with \`projectPath: "${proj}"\`:`,
    "",
    draft,
  ].join("\n");
  try {
    await app.sendMessage({ role: "user", content: [{ type: "text", text: msg }] });
    state.taskDraft = "";
    render();
    showToast("Dispatched to Antigravity for Zed handoff.");
  } catch (err) {
    showToast(`Unable to send message: ${err?.message || err}`);
  }
}

async function sendReviewZedDiff() {
  const proj = state.zedProjectPath || "";
  const msg = `I completed the task in Zed at \`${proj}\`. Review the workspace changes against the most recent Zed handoff file, run relevant checks, and report the summary.`;
  try {
    await app.sendMessage({ role: "user", content: [{ type: "text", text: msg }] });
    showToast("Requested Zed diff review.");
  } catch (err) {
    showToast(`Unable to send message: ${err?.message || err}`);
  }
}

function renderQuotaRow(label, win, isSevenDay) {
  if (!win) {
    return `
      <div class="quota-row">
        <div class="quota-head"><span class="quota-label">${esc(label)}</span><span class="muted">—</span></div>
      </div>
    `;
  }
  const used = Math.max(0, Math.min(100, Number(win.usedPercent ?? 0)));
  const left = Math.max(0, 100 - used);
  return `
    <div class="quota-row">
      <div class="quota-head">
        <span class="quota-label">${esc(label)}</span>
        <span class="num"><strong class="quota-rem">${left}% left</strong> <span class="muted">(${used}% used)</span></span>
      </div>
      <div class="bar-track"><div class="bar-fill ${barTierClass(used)}" style="width:${used}%"></div></div>
      <div class="quota-foot muted num">Resets ${esc(formatReset(win.resetsAt, isSevenDay))}</div>
    </div>
  `;
}

function renderNativeQuotaBar(bar) {
  const used = Math.max(0, Math.min(100, Number(bar.usedPercent ?? 0)));
  const foot = bar.resetsAt
    ? `Resets ${formatReset(bar.resetsAt, Boolean(bar.isLongWindow))}`
    : bar.footText || "";

  if (bar.editableZedCredits && state.editingZedCredits) {
    return `
      <div class="quota-row">
        <div class="quota-head">
          <span class="quota-label">${esc(bar.label)} (USD used)</span>
        </div>
        <div class="rename-editor">
          <input
            id="zed-credits-input"
            class="rename-input"
            type="number"
            step="0.01"
            min="0"
            max="1000"
            placeholder="0.00"
            value="${esc(state.zedCreditsDraft)}"
          />
          <button type="button" class="rename-btn rename-btn-save" data-save-zed-credits="1" title="Save">${ICONS.check}</button>
          <button type="button" class="rename-btn" data-cancel-zed-credits="1" title="Cancel">${ICONS.close}</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="quota-row">
      <div class="quota-head">
        <span class="quota-label">${esc(bar.label)}</span>
        <span class="num" style="display:inline-flex;align-items:center;gap:4px;">
          <strong class="quota-rem">${esc(bar.primaryText)}</strong>
          ${bar.secondaryText ? `<span class="muted">${esc(bar.secondaryText)}</span>` : ""}
          ${
            bar.editableZedCredits
              ? `<button type="button" class="icon-btn" data-edit-zed-credits="1" title="Update USD spent">${ICONS.edit}</button>`
              : ""
          }
        </span>
      </div>
      <div class="bar-track"><div class="bar-fill ${barTierClass(used)}" style="width:${used}%"></div></div>
      ${foot ? `<div class="quota-foot muted num">${esc(foot)}</div>` : ""}
    </div>
  `;
}

function badgeMeta(acc) {
  if (acc.provider === "zed") return { text: "ZED", cls: "badge-plus" };
  if (acc.provider === "colab") {
    return acc.signedIn
      ? { text: "COLAB", cls: "badge-plus" }
      : { text: "OFFLINE", cls: "badge-err" };
  }
  if (acc.provider === "gemini") {
    return acc.signedIn
      ? { text: "GEMINI", cls: "badge-plus" }
      : { text: "OFFLINE", cls: "badge-err" };
  }
  if (acc.provider === "copilot") {
    return acc.signedIn
      ? { text: "COPILOT", cls: "badge-plus" }
      : { text: "OFFLINE", cls: "badge-err" };
  }
  if (acc.provider === "claude") {
    return acc.signedIn
      ? { text: "CLAUDE", cls: "badge-biz" }
      : { text: "OFFLINE", cls: "badge-err" };
  }
  if (!acc.signedIn) return { text: "OFFLINE", cls: "badge-err" };
  if (acc.planType === "team" || acc.planType === "enterprise") {
    return { text: "BUSINESS", cls: "badge-biz" };
  }
  if (acc.planType === "plus") {
    return {
      text: "PLUS",
      cls: acc.pool === "company" ? "badge-biz" : "badge-plus",
    };
  }
  return { text: String(acc.planType || "CODEX").toUpperCase(), cls: "badge-plus" };
}

function renderCard(acc) {
  const selected = acc.id === state.selectedAccountId;
  const label = displayLabel(acc);
  const badge = badgeMeta(acc);
  const canLinks = Boolean(state.capabilities?.openLinks);

  let bodyHtml = "";
  if (acc.provider === "zed") {
    const info = acc.zedInfo || {};
    const agents = info.agentServers || [];
    bodyHtml = `
      <div class="quotas">
        ${(acc.quotaBars || []).map(renderNativeQuotaBar).join("")}
      </div>
      ${
        agents.length
          ? `<div class="acp-row">${agents.map((ag) => `<span class="acp-chip">${esc(ag)}</span>`).join("")}</div>`
          : ""
      }
      <div class="card-actions">
        <button type="button" class="btn btn-secondary btn-compact" data-open-zed="1">Open Zed</button>
        ${
          canLinks
            ? `<button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.billingUrl || "https://zed.dev/account")}">
                <span>Credits</span>${ICONS.external}
              </button>`
            : ""
        }
      </div>
    `;
  } else if (acc.provider === "colab") {
    const info = acc.colabInfo || {};
    bodyHtml = acc.error
      ? `<div class="acc-error">${esc(acc.error)}</div>`
      : `
      <div class="quotas">
        ${(acc.quotaBars || []).map(renderNativeQuotaBar).join("")}
      </div>
      ${
        canLinks
          ? `<div class="card-actions">
              <button type="button" class="btn btn-secondary btn-compact" data-open-link="${esc(info.colabUrl || "https://colab.research.google.com")}">
                <span>Open Colab</span>${ICONS.external}
              </button>
            </div>`
          : ""
      }
    `;
  } else if (acc.provider === "gemini") {
    const info = acc.geminiInfo || {};
    if (!acc.signedIn) {
      bodyHtml = `
        <div class="acc-error">${esc(acc.error || "Not signed in.")}</div>
        <div class="card-actions">
          <button
            type="button"
            class="btn btn-primary btn-compact"
            data-signin-account="${esc(acc.id)}"
            ${state.launchingId === acc.id ? "disabled" : ""}
          >
            ${ICONS.login}<span>${state.launchingId === acc.id ? "Opening..." : "Sign in"}</span>
          </button>
          ${
            canLinks
              ? `<button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.aiStudioUrl || "https://aistudio.google.com/apikey")}">
                  <span>AI Studio</span>${ICONS.external}
                </button>`
              : ""
          }
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="quotas">
          ${(acc.quotaBars || []).map(renderNativeQuotaBar).join("")}
        </div>
        ${
          canLinks
            ? `<div class="card-actions">
                <button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.aiStudioUrl || "https://aistudio.google.com/apikey")}">
                  <span>AI Studio</span>${ICONS.external}
                </button>
              </div>`
            : ""
        }
      `;
    }
  } else if (acc.provider === "copilot") {
    const info = acc.copilotInfo || {};
    if (!acc.hasLogin) {
      bodyHtml = `
        <div class="acc-error">Not signed in.</div>
        <div class="card-actions">
          <button
            type="button"
            class="btn btn-primary btn-compact"
            data-signin-account="${esc(acc.id)}"
            ${state.launchingId === acc.id ? "disabled" : ""}
          >
            ${ICONS.login}<span>${state.launchingId === acc.id ? "Opening..." : "Sign in"}</span>
          </button>
          ${
            canLinks
              ? `<button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.settingsUrl)}">
                  <span>GitHub Copilot</span>${ICONS.external}
                </button>`
              : ""
          }
        </div>
      `;
    } else if (!acc.activated) {
      bodyHtml = `
        <div class="acc-error">${esc(acc.error || "Copilot not enabled.")}</div>
        <div class="card-actions">
          ${
            canLinks
              ? `<button type="button" class="btn btn-primary btn-compact" data-open-link="${esc(info.settingsUrl)}">
                  <span>Enable Copilot</span>${ICONS.external}
                </button>
                <button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.settingsUrl)}">
                  <span>GitHub Copilot</span>${ICONS.external}
                </button>`
              : ""
          }
          <button
            type="button"
            class="btn btn-secondary btn-compact"
            data-signin-account="${esc(acc.id)}"
            ${state.launchingId === acc.id ? "disabled" : ""}
          >
            <span>Switch user</span>
          </button>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="quotas">
          ${(acc.quotaBars || []).map(renderNativeQuotaBar).join("")}
        </div>
        ${
          canLinks
            ? `<div class="card-actions">
                <button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(info.settingsUrl)}">
                  <span>Settings</span>${ICONS.external}
                </button>
              </div>`
            : ""
        }
      `;
    }
  } else if (!acc.signedIn) {
    bodyHtml = `
      <div class="acc-error">${esc(acc.error || "Not signed in.")}</div>
      <div class="card-actions">
        <button
          type="button"
          class="btn btn-primary btn-compact"
          data-signin-account="${esc(acc.id)}"
          ${state.launchingId === acc.id ? "disabled" : ""}
        >
          ${ICONS.login}<span>${state.launchingId === acc.id ? "Opening..." : "Sign in"}</span>
        </button>
      </div>
    `;
  } else {
    const sub = acc.subLimits;
    const subHtml =
      sub && (sub.sonnet || sub.opus)
        ? `<div class="sublimit-row">
            ${sub.sonnet ? `<span class="sublimit-pill num">Sonnet ${100 - sub.sonnet.usedPercent}% left</span>` : ""}
            ${sub.opus ? `<span class="sublimit-pill num">Opus ${100 - sub.opus.usedPercent}% left</span>` : ""}
          </div>`
        : "";
    bodyHtml = `
      <div class="quotas">
        ${renderQuotaRow("5h window", acc.primary, false)}
        ${renderQuotaRow("7d window", acc.secondary, true)}
      </div>
      ${subHtml}
      ${acc.resetCreditsCount > 0 ? `<div class="credit-pill">${acc.resetCreditsCount} free reset ${acc.resetCreditsCount === 1 ? "credit" : "credits"}</div>` : ""}
      ${acc.warning ? `<div class="acc-error">${esc(acc.warning)}</div>` : ""}
    `;
  }

  return `
    <div
      role="button"
      tabindex="0"
      class="card ${selected ? "selected" : ""}"
      data-select-account="${esc(acc.id)}"
    >
      <div class="card-top">
        <div class="acc-head-info">
          <div class="acc-title-row">
            <div class="acc-title" title="${esc(label)}">${esc(label)}</div>
            <button type="button" class="btn btn-ghost btn-compact" data-edit-profile="${esc(acc.id)}">Edit</button>
          </div>
          ${!state.hideEmails && acc.email ? `<div class="acc-email" title="${esc(acc.email)}">${esc(acc.email)}</div>` : ""}
          ${!state.hideEmails && acc.username ? `<div class="acc-email">@${esc(acc.username)}</div>` : ""}
        </div>
        <span class="badge ${badge.cls}">${esc(badge.text)}</span>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function canDispatch(account, model) {
  if (!account) return false;
  return Boolean(account.signedIn && (account.provider === "colab" ? account.mcpServer : model));
}

function renderComposer() {
  const { account, model, effort } = activeSelection();
  if (!account) return "";

  const label = displayLabel(account);
  const poolText = account.pool === "company" ? "Company" : "Personal";
  const canMsg = Boolean(state.capabilities?.message);
  const canCtx = Boolean(state.capabilities?.updateModelContext);
  const canLinks = Boolean(state.capabilities?.openLinks);

  if (account.provider === "zed") {
    return `
      <section class="composer">
        <div class="composer-header">
          <div class="composer-target-wrap">
            <span class="status-dot"></span>
            <span class="composer-target">${esc(label)}</span>
            <span class="composer-plan">${poolText} · Zed</span>
          </div>
          <span class="composer-meta">Open the handoff in Zed</span>
        </div>

        <div class="zed-path-bar">
          <span class="zed-path-label">Workspace</span>
          <input id="zed-path-input" class="zed-path-input" type="text" value="${esc(state.zedProjectPath)}" placeholder="C:\\path\\to\\project" />
        </div>

        <div class="composer-body">
          <textarea
            id="task-input"
            class="composer-textarea"
            rows="2"
            placeholder="Describe the task to hand off to Zed..."
          >${esc(state.taskDraft)}</textarea>
        </div>

        <div class="composer-toolbar">
          <div class="composer-pickers">
            ${
              canMsg
                ? `<button type="button" class="btn btn-ghost btn-compact" id="btn-zed-review">Review Zed Diff</button>`
                : ""
            }
            ${
              canLinks
                ? `<button type="button" class="btn btn-ghost btn-compact" data-open-link="https://zed.dev/account"><span>Credits</span>${ICONS.external}</button>`
                : ""
            }
          </div>
          <div class="composer-actions">
            <button type="button" class="btn btn-secondary btn-compact" id="btn-zed-direct" ${state.handoffBusy ? "disabled" : ""}>
              ${state.handoffBusy ? "Opening..." : "Direct Handoff"}
            </button>
            ${
              canMsg
                ? `<button type="button" class="btn btn-primary btn-compact" id="btn-zed-agy">Agy → Zed</button>`
                : ""
            }
          </div>
        </div>
      </section>
    `;
  }

  const models = account.models || [];
  const efforts = model?.supportedReasoningEfforts || [];
  const quotaParts = [];
  if (account.primary) quotaParts.push(`5h ${Math.max(0, 100 - account.primary.usedPercent)}%`);
  if (account.secondary) quotaParts.push(`7d ${Math.max(0, 100 - account.secondary.usedPercent)}%`);

  const planTag =
    account.provider === "claude"
      ? `${poolText} · Claude Code`
      : account.provider === "copilot"
      ? `${poolText} · Copilot`
      : account.provider === "gemini"
      ? `${poolText} · Gemini`
      : account.provider === "colab"
      ? `${poolText} · Colab`
      : `${poolText} · ${account.planType === "team" || account.planType === "enterprise" ? "Business" : "Plus"}`;

  const isFast = model ? (model.additionalSpeedTiers || []).includes("fast") : false;
  const placeholder =
    account.provider === "colab"
      ? "Run Python or GPU workload on Google Colab..."
      : canMsg
      ? `Assign a task to ${label}...`
      : `Draft a dispatch command for ${label}...`;

  const metaRight =
    account.provider === "colab"
      ? "Free CPU / T4 GPU"
      : account.signedIn
      ? `${models.length} models`
      : "Offline";

  return `
    <section class="composer">
      <div class="composer-header">
        <div class="composer-target-wrap">
          <span class="status-dot"></span>
          <span class="composer-target">${esc(label)}</span>
          <span class="composer-plan">${esc(planTag)}</span>
          ${quotaParts.length ? `<span class="composer-quota num">${esc(quotaParts.join(" · "))}</span>` : ""}
        </div>
        <span class="composer-meta">${esc(metaRight)}</span>
      </div>

      <div class="composer-body">
        <textarea
          id="task-input"
          class="composer-textarea"
          rows="2"
          placeholder="${esc(placeholder)}"
        >${esc(state.taskDraft)}</textarea>
      </div>

      <div class="composer-toolbar">
        ${
          model
            ? `<div class="composer-pickers">
                <div class="picker-wrap">
                  <button type="button" class="picker-trigger ${state.openMenu === "model" ? "open" : ""}" data-toggle-menu="model">
                    <span class="picker-icon">${ICONS.spark}</span>
                    <span class="picker-label">${esc(model.displayName || model.id)}</span>
                    ${isFast ? `<span class="picker-badge">FAST</span>` : ""}
                    <span class="picker-chevron">${ICONS.chev}</span>
                  </button>
                  ${
                    state.openMenu === "model"
                      ? `<div class="picker-menu">
                          <div class="picker-menu-head">Model</div>
                          <div class="picker-menu-list">
                            ${models
                              .map((m) => {
                                const mFast = (m.additionalSpeedTiers || []).includes("fast");
                                return `
                                  <button type="button" class="picker-option ${m.id === model.id ? "selected" : ""}" data-select-model="${esc(m.id)}">
                                    <span class="picker-option-main">
                                      <span class="picker-option-top">
                                        <span class="picker-option-title">${esc(m.displayName || m.id)}</span>
                                        <span class="picker-option-tags">
                                          ${m.isDefault ? `<span class="mini-tag">DEFAULT</span>` : ""}
                                          ${mFast ? `<span class="mini-tag tag-fast">FAST</span>` : ""}
                                        </span>
                                      </span>
                                      <span class="picker-option-slug">${esc(m.id)}</span>
                                      ${m.description ? `<span class="picker-option-desc">${esc(m.description)}</span>` : ""}
                                    </span>
                                    <span class="picker-check">${m.id === model.id ? ICONS.check : ""}</span>
                                  </button>
                                `;
                              })
                              .join("")}
                          </div>
                        </div>`
                      : ""
                  }
                </div>

                ${
                  efforts.length
                    ? `<div class="picker-wrap">
                        <button type="button" class="picker-trigger ${state.openMenu === "effort" ? "open" : ""}" data-toggle-menu="effort">
                          <span class="picker-icon">${ICONS.sliders}</span>
                          <span class="picker-label">Effort: ${esc(effort)}</span>
                          <span class="picker-chevron">${ICONS.chev}</span>
                        </button>
                        ${
                          state.openMenu === "effort"
                            ? `<div class="picker-menu picker-menu-compact">
                                <div class="picker-menu-head">Reasoning Effort</div>
                                <div class="picker-menu-list">
                                  ${efforts
                                    .map(
                                      (e) => `
                                        <button type="button" class="picker-option ${e.reasoningEffort === effort ? "selected" : ""}" data-select-effort="${esc(e.reasoningEffort)}">
                                          <span class="picker-option-main">
                                            <span class="picker-option-title">${esc(e.reasoningEffort)}</span>
                                            ${e.description ? `<span class="picker-option-desc">${esc(e.description)}</span>` : ""}
                                          </span>
                                          <span class="picker-check">${e.reasoningEffort === effort ? ICONS.check : ""}</span>
                                        </button>
                                      `
                                    )
                                    .join("")}
                                </div>
                              </div>`
                            : ""
                        }
                      </div>`
                    : ""
                }
              </div>`
            : account.provider === "colab" && canLinks
            ? `<div class="composer-pickers">
                <button type="button" class="btn btn-ghost btn-compact" data-open-link="${esc(account.colabInfo?.colabUrl || "https://colab.research.google.com")}">
                  <span>Open Colab</span>${ICONS.external}
                </button>
              </div>`
            : `<div class="composer-pickers"></div>`
        }

        ${
          canDispatch(account, model)
            ? `<div class="composer-actions">
                <button type="button" class="btn ${canMsg ? "btn-ghost" : "btn-primary"} btn-compact" id="btn-copy" title="Copy command">
                  ${ICONS.copy}<span>Copy</span>
                </button>
                ${
                  canCtx
                    ? `<button type="button" class="btn btn-secondary btn-compact" id="btn-attach" title="Attach target to next message">
                        ${ICONS.attach}<span>Attach</span>
                      </button>`
                    : ""
                }
                ${
                  canMsg
                    ? `<button type="button" class="btn-send" id="btn-send" title="Send task" aria-label="Send task" ${state.taskDraft.trim() ? "" : "disabled"}>
                        ${ICONS.send}
                      </button>`
                    : ""
                }
              </div>`
            : ""
        }
      </div>
    </section>
  `;
}

const providers = [
  ["codex", "Codex"], ["claude", "Claude Code"], ["copilot", "GitHub Copilot"],
  ["gemini", "Gemini CLI"], ["colab", "Google Colab"], ["zed", "Zed"],
];

function renderProfileEditor() {
  const profile = state.profileEditor;
  if (!profile) return "";
  return `
    <form id="profile-form" class="profile-editor">
      <h2>${profile.id ? "Edit profile" : "Add profile"}</h2>
      <label>Provider
        <select name="provider" ${profile.id ? "disabled" : ""}>
          ${providers.map(([id, name]) =>
            `<option value="${id}" ${profile.provider === id ? "selected" : ""}>${name}</option>`).join("")}
        </select>
      </label>
      <label>Display name
        <input name="label" value="${esc(profile.label)}" required maxlength="48">
      </label>
      <label>Group
        <select name="pool">
          <option value="personal" ${profile.pool === "personal" ? "selected" : ""}>Personal</option>
          <option value="company" ${profile.pool === "company" ? "selected" : ""}>Company</option>
        </select>
      </label>
      <label>Absolute CLI or app path
        <input name="executable" value="${esc(profile.executable)}" required maxlength="1024">
        <span class="muted">${profile.provider === "gemini" ? "Use the installed Gemini CLI .js entry point." : "Use the installed .exe file."}</span>
      </label>
      ${profile.provider === "colab" ? `
        <label>Registered Colab MCP server (optional)
          <input name="mcpServer" value="${esc(profile.mcpServer || "")}" maxlength="100">
        </label>` : ""}
      <div class="profile-actions">
        <button type="submit" class="btn btn-primary">${state.profileSaving ? "Saving…" : "Save profile"}</button>
        <button type="button" id="btn-profile-cancel" class="btn btn-secondary" ${state.profileSaving ? "disabled" : ""}>Cancel</button>
        ${profile.id ? `<button type="button" id="btn-profile-remove" class="btn btn-secondary" ${state.profileSaving ? "disabled" : ""}>${profile.confirmRemove ? "Confirm remove" : "Remove profile"}</button>` : ""}
      </div>
    </form>
  `;
}

function captureProfileForm(form) {
  const profile = state.profileEditor;
  if (!profile) return;
  const data = new FormData(form);
  for (const key of ["provider", "label", "pool", "executable", "mcpServer"]) {
    if (data.has(key)) profile[key] = String(data.get(key));
  }
}

async function editProfile(id) {
  try {
    const result = await app.callServerTool({ name: "command_center_profile_get", arguments: { id } });
    const profile = result.structuredContent?.profile;
    if (result.isError || !profile) throw new Error(result.content?.[0]?.text || "Could not read profile.");
    state.profileEditor = { ...profile, label: profile.defaultLabel };
    render();
    root.querySelector("#profile-form input[name=label]")?.focus();
  } catch (error) {
    showToast(error.message);
  }
}

async function submitProfile(remove = false) {
  const profile = state.profileEditor;
  if (state.profileSaving || !profile) return;
  if (remove && !profile.confirmRemove) {
    profile.confirmRemove = true;
    render();
    return;
  }
  const { id, provider, label, pool, executable, mcpServer } = profile;
  const name = remove ? "command_center_profile_remove" : "command_center_profile_save";
  const args = remove ? { id } : {
    ...(id ? { id } : {}), provider, label, pool, executable,
    ...(provider === "colab" && mcpServer ? { mcpServer } : {}),
  };
  state.profileSaving = true;
  render();
  let message;
  try {
    const result = await app.callServerTool({ name, arguments: args });
    message = result.content?.[0]?.text || (result.isError ? "Could not save profile." : "Profile updated.");
    if (!result.isError) {
      state.profileEditor = null;
      if (!remove) state.activePoolFilter = "all";
      await refreshAll();
    }
  } catch (error) {
    message = error.message;
  } finally {
    state.profileSaving = false;
    showToast(message);
  }
}

function render() {
  const accounts = state.data?.accounts ?? [];
  const activeCount = accounts.filter((a) => a.signedIn).length;
  const companyAccounts = accounts.filter((a) => a.pool === "company");
  const personalAccounts = accounts.filter((a) => a.pool === "personal");
  const updatedText = formatUpdatedAt(state.data?.updatedAt);

  const showCompany = state.activePoolFilter === "all" || state.activePoolFilter === "company";
  const showPersonal = state.activePoolFilter === "all" || state.activePoolFilter === "personal";

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div>
          <h1 class="title">Leonardo Command Center for Antigravity</h1>
          <div class="subtitle muted num">
            ${accounts.length ? `${activeCount} of ${accounts.length} active` : state.loading ? "Syncing…" : "No profiles"}
            ${updatedText ? ` · ${esc(updatedText)}` : ""}
          </div>
        </div>
        <div class="topbar-actions">
          <button type="button" class="btn btn-primary" id="btn-add-profile">Add profile</button>
          <button
            type="button"
            class="btn btn-secondary btn-toggle-email ${state.hideEmails ? "is-hidden-on" : ""}"
            id="btn-toggle-email"
          >
            ${state.hideEmails ? ICONS.eyeOff : ICONS.eye}
            <span>${state.hideEmails ? "Show email" : "Hide email"}</span>
          </button>
          <button type="button" class="btn btn-secondary btn-refresh" id="btn-refresh" ${state.loading ? "disabled" : ""}>
            <span class="btn-refresh-icon ${state.loading ? "is-spinning" : ""}">${ICONS.refresh}</span>
            <span>${state.loading ? "Syncing…" : "Refresh"}</span>
          </button>
        </div>
      </header>

      ${state.error ? `<div class="banner-error">${esc(state.error)}</div>` : ""}

      ${renderProfileEditor()}
      ${!state.loading && !accounts.length && !state.profileEditor ? `<div class="empty-state">Add a profile to connect a provider installed on this computer.</div>` : ""}
      <div class="pool-bar" ${accounts.length ? "" : "hidden"}>
        <div class="pool-tabs" role="tablist">
          <button type="button" class="pool-tab ${state.activePoolFilter === "all" ? "active" : ""}" data-pool-filter="all">All (${accounts.length})</button>
          <button type="button" class="pool-tab ${state.activePoolFilter === "company" ? "active" : ""}" data-pool-filter="company">Company (${companyAccounts.length})</button>
          <button type="button" class="pool-tab ${state.activePoolFilter === "personal" ? "active" : ""}" data-pool-filter="personal">Personal (${personalAccounts.length})</button>
        </div>
      </div>

      ${
        showCompany && companyAccounts.length
          ? `<section class="pool-section">
              <div class="pool-label">
                <span>Company Pool</span>
                <span class="num">${companyAccounts.filter((a) => a.signedIn).length}/${companyAccounts.length}</span>
              </div>
              <div class="accounts-grid">
                ${companyAccounts.map(renderCard).join("")}
              </div>
            </section>`
          : ""
      }

      ${
        showPersonal && personalAccounts.length
          ? `<section class="pool-section">
              <div class="pool-label">
                <span>Personal Pool</span>
                <span class="num">${personalAccounts.filter((a) => a.signedIn).length}/${personalAccounts.length}</span>
              </div>
              <div class="accounts-grid">
                ${personalAccounts.map(renderCard).join("")}
              </div>
            </section>`
          : ""
      }

      ${renderComposer()}

      ${state.toast ? `<div class="toast">${esc(state.toast)}</div>` : ""}
    </div>
  `;

  bindEvents();
}

function bindEvents() {
  document.getElementById("btn-add-profile")?.addEventListener("click", () => {
    if (state.profileSaving) return;
    state.profileEditor = { provider: "codex", label: "", pool: "personal", executable: "" };
    render();
    root.querySelector("#profile-form input[name=label]")?.focus();
  });
  root.querySelectorAll("[data-edit-profile]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!state.profileSaving) editProfile(button.dataset.editProfile);
    });
  });
  const profileForm = document.getElementById("profile-form");
  profileForm?.addEventListener("input", () => captureProfileForm(profileForm));
  profileForm?.elements.provider?.addEventListener("change", () => {
    captureProfileForm(profileForm);
    render();
    document.querySelector("#profile-form select[name=provider]")?.focus();
  });
  profileForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    captureProfileForm(profileForm);
    submitProfile();
  });
  document.getElementById("btn-profile-cancel")?.addEventListener("click", () => {
    state.profileEditor = null;
    render();
  });
  document.getElementById("btn-profile-remove")?.addEventListener("click", () => submitProfile(true));
  document.getElementById("btn-refresh")?.addEventListener("click", () => refreshAll(true));
  document.getElementById("btn-toggle-email")?.addEventListener("click", async () => {
    const prev = state.hideEmails;
    state.hideEmails = !prev;
    render();
    await savePrefs(
      { hideEmails: state.hideEmails },
      state.hideEmails ? "Email addresses hidden." : "Email addresses shown.",
      () => {
        state.hideEmails = prev;
      }
    );
  });

  root.querySelectorAll("[data-pool-filter]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const next = btn.getAttribute("data-pool-filter");
      if (!next || next === state.activePoolFilter) return;
      const prev = state.activePoolFilter;
      state.activePoolFilter = next;
      state.openMenu = null;
      render();
      await savePrefs({ activePoolFilter: next }, null, () => {
        state.activePoolFilter = prev;
      });
    });
  });

  root.querySelectorAll("[data-select-account]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("button, input")) return;
      state.selectedAccountId = card.getAttribute("data-select-account");
      state.openMenu = null;
      syncSelections(state.data);
      render();
    });
    card.addEventListener("keydown", (e) => {
      if (e.target === card && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        state.selectedAccountId = card.getAttribute("data-select-account");
        state.openMenu = null;
        syncSelections(state.data);
        render();
      }
    });
  });

  root.querySelectorAll("[data-edit-zed-credits]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const zedAcc = (state.data?.accounts || []).find((a) => a.provider === "zed");
      state.editingZedCredits = true;
      state.zedCreditsDraft = String(zedAcc?.zedCredits?.spentUsd ?? 0);
      render();
      document.getElementById("zed-credits-input")?.focus();
    });
  });

  const zedCreditsInput = document.getElementById("zed-credits-input");
  if (zedCreditsInput) {
    zedCreditsInput.addEventListener("click", (e) => e.stopPropagation());
    zedCreditsInput.addEventListener("input", (e) => {
      state.zedCreditsDraft = e.target.value;
    });
    zedCreditsInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        commitZedCredits();
      } else if (e.key === "Escape") {
        e.preventDefault();
        state.editingZedCredits = false;
        render();
      }
    });
  }

  root.querySelectorAll("[data-save-zed-credits]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      commitZedCredits();
    });
  });

  root.querySelectorAll("[data-cancel-zed-credits]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.editingZedCredits = false;
      render();
    });
  });

  root.querySelectorAll("[data-signin-account]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-signin-account");
      if (id) launchSignIn(id);
    });
  });

  root.querySelectorAll("[data-open-zed]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openZedOnly();
    });
  });

  root.querySelectorAll("[data-open-link]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const url = btn.getAttribute("data-open-link");
      if (url) {
        try {
          await app.openLink({ url });
        } catch (err) {
          showToast(`Unable to open link: ${err?.message || err}`);
        }
      }
    });
  });

  root.querySelectorAll("[data-toggle-menu]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = btn.getAttribute("data-toggle-menu");
      state.openMenu = state.openMenu === m ? null : m;
      render();
    });
  });

  root.querySelectorAll("[data-select-model]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = btn.getAttribute("data-select-model");
      if (m) {
        state.selectedModelByAccount[state.selectedAccountId] = m;
        state.openMenu = null;
        syncSelections(state.data);
        render();
      }
    });
  });

  root.querySelectorAll("[data-select-effort]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const ef = btn.getAttribute("data-select-effort");
      if (ef) {
        state.selectedEffortByAccount[state.selectedAccountId] = ef;
        state.openMenu = null;
        render();
      }
    });
  });

  document.getElementById("zed-path-input")?.addEventListener("input", (e) => {
    state.zedProjectPath = e.target.value;
  });

  const taskInput = document.getElementById("task-input");
  if (taskInput) {
    autoSizeTextarea(taskInput);
    taskInput.addEventListener("input", (e) => {
      state.taskDraft = e.target.value;
      autoSizeTextarea(taskInput);
      const sendBtn = document.getElementById("btn-send");
      if (sendBtn) sendBtn.disabled = !state.taskDraft.trim();
    });
    taskInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && state.capabilities?.message) {
        const { account } = activeSelection();
        if (account?.provider === "zed") return;
        e.preventDefault();
        sendTask();
      }
    });
  }

  document.getElementById("btn-copy")?.addEventListener("click", async () => {
    const { account, model, effort } = activeSelection();
    const txt = buildDispatchText(account, model, effort, state.taskDraft);
    const ok = await copyText(txt);
    showToast(ok ? "Command copied to clipboard." : "Unable to copy automatically.");
  });

  document.getElementById("btn-attach")?.addEventListener("click", async () => {
    const { account, model, effort } = activeSelection();
    if (!canDispatch(account, model)) return;
    try {
      await app.updateModelContext({
        content: [{ type: "text", text: buildDispatchText(account, model, effort) }],
      });
      const detail = model ? ` · ${model.id}` : "";
      showToast(`Attached ${displayLabel(account)}${detail}.`);
    } catch (err) {
      showToast(`Failed to attach context: ${err?.message || err}`);
    }
  });

  document.getElementById("btn-send")?.addEventListener("click", sendTask);
  document.getElementById("btn-zed-direct")?.addEventListener("click", directZedHandoff);
  document.getElementById("btn-zed-agy")?.addEventListener("click", sendAgyToZed);
  document.getElementById("btn-zed-review")?.addEventListener("click", sendReviewZedDiff);
}

async function commitZedCredits() {
  const num = Number(state.zedCreditsDraft);
  if (!Number.isFinite(num) || num < 0 || num > 1000) {
    showToast("Enter a valid USD amount (0 - 1000).");
    return;
  }
  state.editingZedCredits = false;
  const ok = await savePrefs({ zedCreditsSpent: Math.round(num * 100) / 100 });
  if (ok) await refreshAll(false);
}

async function sendTask() {
  const { account, model, effort } = activeSelection();
  if (!canDispatch(account, model)) return;
  const draft = state.taskDraft.trim();
  if (!draft) {
    showToast("Enter a task before sending.");
    return;
  }
  try {
    const text = buildDispatchText(account, model, effort, draft);
    await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    state.taskDraft = "";
    state.openMenu = null;
    render();
    showToast("Task sent to conversation.");
  } catch (err) {
    showToast(`Unable to send message: ${err?.message || err}`);
  }
}

document.addEventListener("click", () => {
  if (state.openMenu) {
    state.openMenu = null;
    render();
  }
});

app.ontoolinput = () => {
  state.loading = true;
  render();
};
app.ontoolresult = (res) => applyResult(res);
app.ontoolcancelled = () => {
  state.loading = false;
  render();
};
app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

applyDocumentTheme("dark");
render();
await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
state.capabilities = app.getHostCapabilities() || {};
render();
if (!state.data) await refreshAll();
