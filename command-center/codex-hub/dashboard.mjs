import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Leonardo Command Center", version: "2.0.0" }, {});
const byId = (id) => document.getElementById(id);
const refreshButton = byId("refresh");
const poolFilter = byId("pool");
const availabilityFilter = byId("availability");
const status = byId("status");
const stats = byId("stats");
const profiles = byId("profiles");
const cardTemplate = byId("card-template");
const dispatchForm = byId("dispatch-form");
const dispatchStatus = byId("dispatch-status");
const dispatchButton = dispatchForm.querySelector('button[type="submit"]');
const fields = dispatchForm.elements;

const providerNames = { codex: "Codex", claude: "Claude", copilot: "Copilot", gemini: "Gemini" };
const poolNames = { company: "Công việc", personal: "Cá nhân" };
const availabilityNames = {
  ready: "Sẵn sàng", paused: "Tạm dừng", "sign-in": "Chưa đăng nhập", unverified: "Chưa xác minh",
  exhausted: "Hết hạn mức", reserve: "Chạm mức giữ lại", "quota-unknown": "Thiếu dữ liệu quota",
};
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const percent = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
let snapshot;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

function dataFrom(result) {
  const text = result.content?.find((item) => item.type === "text")?.text;
  if (result.isError) throw new Error(text || "Leonardo không thực hiện được yêu cầu.");
  return result.structuredContent ?? JSON.parse(text);
}

function sendTool(name, args) {
  return app.callServerTool({ name, arguments: args }).then(dataFrom);
}

function drawQuota(container, worker) {
  container.toggleAttribute("data-stale", worker.quotaStale);
  if (worker.quota.length === 0) {
    const text = worker.signedIn === false ? "Đăng nhập để kiểm tra hạn mức."
      : worker.signedIn === null ? "Hãy làm mới để kiểm tra phiên đăng nhập."
        : "Chưa có số liệu hạn mức từ nhà cung cấp.";
    container.append(node("p", text, "secondary"));
    return;
  }

  for (const window of worker.quota) {
    const minutes = window.windowMinutes;
    const name = minutes ? `Chu kỳ ${minutes % 1440 === 0 ? `${minutes / 1440} ngày`
      : minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`}` : "Hạn mức sử dụng";
    const row = node("div", "", "quota-unit");
    const line = node("div", "", "quota-line");
    line.append(node("span", name), node("strong", `Còn ${percent.format(window.remainingPercent)}%`));
    const bar = document.createElement("progress");
    bar.max = 100;
    bar.value = window.remainingPercent;
    bar.setAttribute("aria-label", name + " còn lại");
    row.append(line, bar);
    if (window.resetsAt) row.append(node("small", `Làm mới chu kỳ ${time.format(window.resetsAt * 1_000)}`));
    container.append(row);
  }
}

function drawCard(worker) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  card.querySelector("h3").textContent = worker.id;
  const signInLabel = worker.signedIn === true
    ? (["copilot", "gemini"].includes(worker.provider) ? "Có phiên cục bộ" : "Đã đăng nhập")
    : worker.signedIn === false ? "Chưa đăng nhập" : "Chưa kiểm tra đăng nhập";
  card.querySelector(".identity").textContent = [providerNames[worker.provider], poolNames[worker.pool], signInLabel].join(" · ");
  const badge = card.querySelector(".status");
  badge.textContent = availabilityNames[worker.availability] ?? availabilityNames.unverified;
  badge.dataset.reason = worker.availability;
  drawQuota(card.querySelector(".quota"), worker);
  if (worker.quotaCheckedAt) {
    const label = worker.quotaStale ? "Số liệu cũ" : worker.quotaSource === "agy-cache" ? "Antigravity" : "Codex";
    card.querySelector(".quota-source").textContent = `${label} · ${time.format(worker.quotaCheckedAt)}`;
  }

  const signIn = card.querySelector(".sign-in");
  signIn.textContent = worker.signedIn === true ? "Mở đăng nhập" : "Đăng nhập";
  signIn.setAttribute("aria-label", `Đăng nhập ${worker.id}`);
  signIn.addEventListener("click", async () => {
    signIn.disabled = true;
    try {
      const response = await sendTool("open_worker_sign_in", { worker: worker.id });
      status.textContent = response.message;
    } catch (error) { status.textContent = error.message; }
    finally { signIn.disabled = false; }
  });

  const form = card.querySelector(".policy");
  const controls = form.elements;
  controls.enabled.checked = worker.policy.enabled;
  controls.reserve.value = worker.policy.reservePercent;
  const save = form.querySelector('button[type="submit"]');
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    save.disabled = true;
    try {
      receive(await sendTool("configure_worker", {
        worker: worker.id, enabled: controls.enabled.checked, reservePercent: controls.reserve.valueAsNumber,
      }));
      status.textContent = `Đã lưu điều kiện giao việc cho ${worker.id}.`;
    } catch (error) { status.textContent = error.message; }
    finally { save.disabled = false; }
  });
  return card;
}

function render() {
  const scoped = snapshot.workers.filter((worker) => poolFilter.value === "all" || worker.pool === poolFilter.value);
  const ready = scoped.filter(({ availability }) => availability === "ready").length;
  const paused = scoped.filter(({ availability }) => availability === "paused").length;
  stats.replaceChildren(...[["Hồ sơ", scoped.length], ["Sẵn sàng", ready], ["Cần kiểm tra", scoped.length - ready - paused],
    ["Tạm dừng", paused]].map(([label, count]) => {
    const stat = node("div", "", "stat");
    stat.append(node("strong", count), node("small", label));
    return stat;
  }));
  stats.hidden = Boolean(snapshot.error);
  const visible = scoped.filter(({ availability }) => availabilityFilter.value === "all"
    || availabilityFilter.value === availability || (availabilityFilter.value === "attention" && !["ready", "paused"].includes(availability)));
  profiles.replaceChildren(...visible.map(drawCard));
  profiles.hidden = visible.length === 0;
  status.textContent = snapshot.error || (visible.length ? `Đang hiển thị ${visible.length} hồ sơ.` : "Không có hồ sơ phù hợp.");
}

function receive(data) {
  if (!Array.isArray(data.workers)) throw new Error("Dữ liệu hồ sơ không hợp lệ.");
  snapshot = data;
  render();
}

async function refresh() {
  refreshButton.disabled = true;
  status.textContent = "Đang kiểm tra đăng nhập và hạn mức…";
  try { receive(await sendTool("list_workers", { refreshQuota: true })); }
  catch (error) { status.textContent = error.message; }
  finally { refreshButton.disabled = false; }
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
  if (!brief) { dispatchStatus.textContent = "Nhập việc cần giao."; return; }
  dispatchButton.disabled = true;
  try {
    const mode = fields.mode.selectedOptions[0].textContent;
    const project = fields.workspace.disabled ? "" : `\nDự án đã đăng ký: ${fields.workspace.value.trim()}`;
    const text = `Dùng Leonardo Command Center để chia, giao và kiểm tra các phần việc sau.\nNhóm: ${poolNames[fields.pool.value]}\nQuyền: ${mode}${project}\n\n${brief}`;
    const result = await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    if (result.isError) throw new Error("Chat từ chối yêu cầu.");
    dispatchStatus.textContent = "Đã gửi yêu cầu vào chat.";
  } catch {
    dispatchStatus.textContent = "Hãy mở Leonardo bên cạnh một chat cục bộ hoặc nhắc @Leonardo Command Center trong chat đó.";
  } finally { dispatchButton.disabled = false; }
});

function applyTheme(context) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

app.ontoolresult = (result) => {
  try { receive(dataFrom(result)); }
  catch (error) { status.textContent = error.message; }
};
app.onhostcontextchanged = applyTheme;
refreshButton.addEventListener("click", refresh);
fields.mode.addEventListener("change", updateWorkspace);
for (const filter of [poolFilter, availabilityFilter]) filter.addEventListener("change", () => { if (snapshot) render(); });

try {
  await app.connect();
  applyTheme(app.getHostContext());
  fields.brief.disabled = false;
  dispatchButton.disabled = false;
  refreshButton.disabled = false;
  if (!snapshot) await refresh();
} catch {
  status.textContent = "Không kết nối được bảng điều khiển với ứng dụng ChatGPT hoặc Codex.";
}
