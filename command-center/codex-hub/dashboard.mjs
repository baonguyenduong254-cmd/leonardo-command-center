import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Leonardo Command Center", version: "1.0.0" }, {});
const refreshButton = document.getElementById("refresh");
const poolFilter = document.getElementById("pool");
const status = document.getElementById("status");
const profiles = document.getElementById("profiles");
const hint = document.getElementById("hint");

const providerNames = { codex: "Codex", claude: "Claude", copilot: "Copilot", gemini: "Gemini" };
const poolNames = { company: "Công việc", personal: "Cá nhân" };
let snapshot;

function render() {
  const workers = snapshot.workers.filter((worker) => poolFilter.value === "all" || worker.pool === poolFilter.value);
  const rows = workers.map((worker) => {
    const row = document.createElement("li");
    const id = document.createElement("strong");
    const details = document.createElement("small");
    id.textContent = worker.id;
    details.textContent = [providerNames[worker.provider], poolNames[worker.pool]].filter(Boolean).join(" · ");
    row.append(id, details);
    return row;
  });
  profiles.replaceChildren(...rows);
  profiles.hidden = rows.length === 0;
  hint.hidden = !snapshot.registrationRequired;
  status.textContent = snapshot.error || (rows.length ? `${rows.length} hồ sơ` : "Chưa có hồ sơ trong nhóm này.");
}

function receive(result) {
  try {
    if (result.isError) throw new Error(result.content?.[0]?.text);
    snapshot = result.structuredContent ?? JSON.parse(result.content?.[0]?.text);
    if (!Array.isArray(snapshot.workers)) throw new Error("Dữ liệu hồ sơ không hợp lệ.");
  } catch (error) {
    snapshot = { workers: [], error: error.message || "Không đọc được hồ sơ Antigravity." };
  }
  render();
}

async function refresh() {
  refreshButton.disabled = true;
  try {
    receive(await app.callServerTool({ name: "list_workers", arguments: {} }));
  } catch {
    status.textContent = "Không cập nhật được hồ sơ. Hãy thử lại.";
  } finally {
    refreshButton.disabled = false;
  }
}

function applyTheme(context) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

app.ontoolresult = receive;
app.onhostcontextchanged = applyTheme;
refreshButton.addEventListener("click", refresh);
poolFilter.addEventListener("change", () => { if (snapshot) render(); });

try {
  await app.connect();
  applyTheme(app.getHostContext());
  if (!snapshot) await refresh();
  refreshButton.disabled = false;
} catch {
  status.textContent = "Không kết nối được bảng điều khiển với Codex.";
}
