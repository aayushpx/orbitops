import { ApprovalStatus, MissionControlCore, Risk } from "./mission-core.js";

const core = new MissionControlCore();
const app = document.querySelector("#app");

let commandBuffer = "";
let commandMessage = "READY";
let latestSnapshot = core.snapshot();

const eventButtons = [
  ["orbital_drift", "ORBIT DRIFT"],
  ["solar_flare", "SOLAR FLARE"],
  ["thermal_spike", "THERMAL"],
  ["communications_dropout", "COMMS DROP"],
  ["reaction_wheel", "RWHEEL"],
  ["power_bus_overload", "PWR BUS"],
];

function statusClass(value) {
  const normalized = String(value).toLowerCase();
  if (["nominal", "online", "standard", "executed", "approved", "auto_executed", "explained_and_recorded"].includes(normalized)) return "ok";
  if (["pending", "high", "unstable", "degraded", "jitter", "hot", "overload", "drifting", "warn", "warning"].includes(normalized)) return "warn";
  if (["rejected", "failed", "shutdown", "secondary bus offline", "danger", "critical", "fail"].includes(normalized)) return "critical";
  return "info";
}

function statusCode(value) {
  const cls = statusClass(value);
  if (cls === "ok") return "OK";
  if (cls === "warn") return "WARN";
  if (cls === "critical") return "FAIL";
  return "INFO";
}

function utcClock() {
  return new Date().toISOString().slice(11, 19) + " UTC";
}

function fmtNumber(value, digits = 1) {
  return Number(value).toFixed(digits);
}

function toolCode(label) {
  return String(label || "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 34) || "ACTION";
}

function approvalStatusText(status) {
  return String(status || "N/A").replaceAll("_", " ");
}

function splitEventText(text) {
  const value = String(text || "").trim();
  const separators = [". ", ": ", " — ", " - "];
  for (const separator of separators) {
    const index = value.indexOf(separator);
    if (index > 0) {
      return {
        label: value.slice(0, index),
        description: value.slice(index + separator.length),
      };
    }
  }
  const sentenceEnd = value.indexOf(".");
  if (sentenceEnd > 0) {
    return {
      label: value.slice(0, sentenceEnd),
      description: value.slice(sentenceEnd + 1).trim(),
    };
  }
  return { label: value, description: "" };
}

function renderStatusLine(label, value) {
  return `<tr><td>${label}</td><td><span class="status ${statusClass(value)}">[${statusCode(value)}]</span></td><td>${value}</td></tr>`;
}

function renderTelemetryLine(label, value, unit = "") {
  return `<tr><td>${label}</td><td>${value}</td><td>${unit}</td></tr>`;
}

function renderApprovalPanel(approval, state) {
  const args = approval?.action?.args || {};
  const latestStatus = approval ? approvalStatusText(approval.status) : null;
  if (!approval) {
    return `
      <section class="panel approval-panel idle">
        <div class="panel-title">COMMAND AUTHORIZATION</div>
        <div class="idle-note">NO PENDING HIGH-RISK ACTION</div>
        <table class="auth-table">
          <tbody>
            <tr><td>STATUS</td><td>STANDBY</td><td>APPROVAL GATE CLEAR</td></tr>
            ${latestStatus ? `<tr><td>LATEST AUTH</td><td><span class="status ${statusClass(latestStatus)}">[${latestStatus}]</span></td><td>${toolCode(approval?.action?.title || approval?.action?.tool || "NONE")}</td></tr>` : ""}
          </tbody>
        </table>
      </section>`;
  }

  const action = approval.action;
  const deviation = fmtNumber(state.altitude - state.targetAltitude, 1);
  return `
    <section class="panel approval-panel pending" aria-live="assertive">
      <div class="panel-title">COMMAND AUTHORIZATION REQUIRED</div>
      <div class="authorization-grid">
        <div class="auth-label">COMMAND</div>
        <div class="auth-value strong">${toolCode(action.title || action.tool)}</div>

        <div class="auth-label">PARAMETERS</div>
        <table class="auth-table">
          <tbody>
            ${args.deltaV != null ? `<tr><td>DELTA-V</td><td>${args.deltaV}</td><td>m/s</td></tr>` : ""}
            ${args.fuelCost != null ? `<tr><td>FUEL COST</td><td>${args.fuelCost}</td><td>%</td></tr>` : ""}
            ${args.altitudeCorrection != null ? `<tr><td>EXPECTED RESULT</td><td>+${args.altitudeCorrection}</td><td>km</td></tr>` : ""}
            ${args.downtimeMinutes != null ? `<tr><td>DOWNTIME</td><td>${args.downtimeMinutes}</td><td>min</td></tr>` : ""}
            ${args.expectedThermalReduction != null ? `<tr><td>THERMAL REDUCTION</td><td>${args.expectedThermalReduction}</td><td>%</td></tr>` : ""}
            ${args.system ? `<tr><td>SYSTEM</td><td colspan="2">${args.system}</td></tr>` : ""}
            ${args.payload ? `<tr><td>PAYLOAD</td><td colspan="2">${args.payload}</td></tr>` : ""}
          </tbody>
        </table>

        <div class="auth-label">RISK</div>
        <div class="auth-value"><span class="status critical">[HIGH]</span></div>

        <div class="auth-label">REASON</div>
        <div class="auth-value">${action.reason || `Orbital altitude is ${Math.abs(deviation)} km outside target corridor.`}</div>

        <div class="auth-label">STATE</div>
        <div class="auth-value blocked">EXECUTION BLOCKED UNTIL APPROVED</div>
      </div>

      <div class="authorization-actions">
        <button class="approve" data-approve="${approval.id}">[A] AUTHORIZE</button>
        <button class="reject" data-reject="${approval.id}">[D] DENY</button>
      </div>
    </section>`;
}

function renderOperationsConsole(timeline) {
  const rows = timeline.slice(0, 18).reverse();
  return rows.map((item) => {
    const cls = item.severity === "danger" ? "critical" : item.severity === "warning" ? "warn" : item.severity === "success" ? "ok" : "info";
    const { label, description } = splitEventText(item.event);
    return `<div class="console-entry ${cls}"><span class="console-time">${item.time}</span><span class="console-label">${label}</span><p class="console-desc">${description}</p></div>`;
  }).join("") || `<div class="console-entry info"><span class="console-time">--:--:--</span><span class="console-label">NO_EVENT</span><p class="console-desc">No mission events recorded.</p></div>`;
}

function renderAudit(auditLog) {
  return auditLog.slice(0, 10).map((entry) => `
    <tr title="${entry.reasoning} | ${entry.result}">
      <td>${entry.timestamp}</td>
      <td>${toolCode(entry.proposedAction)}</td>
      <td><span class="status ${entry.risk === Risk.HIGH ? "critical" : entry.risk === Risk.MEDIUM ? "warn" : "ok"}">[${entry.risk}]</span></td>
      <td>${approvalStatusText(entry.approvalStatus).replace("EXPLAINED AND RECORDED", "REC").replace("AUTO EXECUTED", "AUTO")}</td>
      <td>${toolCode(entry.result).slice(0, 24)}</td>
    </tr>`).join("");
}

function render(snapshot) {
  latestSnapshot = snapshot;
  const { state, timeline, auditLog, approvals } = snapshot;
  const pending = approvals.find((approval) => approval.status === ApprovalStatus.PENDING);
  const latestApproval = approvals[0];
  const deviation = state.altitude - state.targetAltitude;
  const mode = pending ? "AUTH HOLD" : "AUTO";

  app.innerHTML = `
    <main class="station">
      <header class="header-panel panel">
        <div class="header-brand">ORBITOPS</div>
        <div class="header-field">MISSION: ${state.mission}</div>
        <div class="header-field">DAY: ${state.missionDay}</div>
        <div class="header-field">UTC CLOCK: ${utcClock()}</div>
        <div class="header-field">COMMS: <span class="status ${statusClass(state.communications)}">[${statusCode(state.communications)}]</span> ${state.communications}</div>
        <div class="header-field">MODE: <span class="status ${pending ? "warn" : "ok"}">[${mode}]</span></div>
      </header>

      <section class="panel control-panel">
        <div class="panel-title">CONTROL</div>
        <div class="control-strip">
          <button data-demo>DEMO</button>
          <button data-cycle>CYCLE</button>
          <button data-reset>RESET</button>
          <div class="inject-label">EVENT INJECTION</div>
          ${eventButtons.map(([type, label]) => `<button class="ghost" data-event="${type}">${label}</button>`).join("")}
        </div>
      </section>

      <section class="workstation-grid">
        <aside class="side-stack">
          <section class="panel">
            <div class="panel-title">SYSTEM STATUS</div>
            <table class="status-table"><tbody>
              ${renderStatusLine("POWER", state.powerSystem)}
              ${renderStatusLine("PROPULSION", state.propulsion)}
              ${renderStatusLine("COMMUNICATIONS", state.communications)}
              ${renderStatusLine("ATTITUDE", state.attitude)}
              ${renderStatusLine("THERMAL", state.temperature > 42 ? "CRITICAL" : state.temperature > 34 ? "WARN" : "NOMINAL")}
              ${renderStatusLine("PAYLOAD", state.payload)}
              ${renderStatusLine("NAVIGATION", Math.abs(deviation) > 8 ? "WARN" : "NOMINAL")}
            </tbody></table>
          </section>

          <section class="panel">
            <div class="panel-title">TELEMETRY</div>
            <table class="telemetry-table"><tbody>
              ${renderTelemetryLine("ALTITUDE", fmtNumber(state.altitude), "km")}
              ${renderTelemetryLine("TARGET ALTITUDE", fmtNumber(state.targetAltitude), "km")}
              ${renderTelemetryLine("DEVIATION", `${deviation >= 0 ? "+" : ""}${fmtNumber(deviation)}`, "km")}
              ${renderTelemetryLine("BATTERY", fmtNumber(state.battery), "%")}
              ${renderTelemetryLine("FUEL", fmtNumber(state.fuel), "%")}
              ${renderTelemetryLine("TEMPERATURE", fmtNumber(state.temperature), "C")}
              ${renderTelemetryLine("SOLAR OUTPUT", fmtNumber(state.solarOutput), "kW")}
              ${renderTelemetryLine("MONITOR", state.monitoringFrequency)}
            </tbody></table>
          </section>
        </aside>

        <section class="main-stack">
          <section class="panel operations-panel">
            <div class="panel-title">MISSION OPERATIONS</div>
            <div class="console-output">${renderOperationsConsole(timeline)}</div>
          </section>
          ${renderApprovalPanel(pending, state)}
          ${latestApproval ? `<section class="panel compact-status"><div class="panel-title">LATEST AUTH</div><div><span class="status ${statusClass(latestApproval.status)}">[${approvalStatusText(latestApproval.status)}]</span> ${toolCode(latestApproval.action.title || latestApproval.action.tool)}</div></section>` : ""}
        </section>
      </section>

      <section class="panel audit-panel">
        <div class="panel-title">AUDIT LOG</div>
        <table class="audit-table"><thead><tr><th>TIME</th><th>ACTION</th><th>RISK</th><th>AUTH</th><th>RESULT</th></tr></thead><tbody>${renderAudit(auditLog)}</tbody></table>
      </section>

      <footer class="command-line panel">
        <div class="command-row">
          <span class="command-prompt">COMMAND &gt;</span>
          <form id="command-form"><input id="command-input" autocomplete="off" spellcheck="false" value="${commandBuffer}" autofocus /></form>
        </div>
        <div class="command-message">${commandMessage}</div>
      </footer>
    </main>`;

  const input = document.querySelector("#command-input");
  input?.focus({ preventScroll: true });
  input?.setSelectionRange(commandBuffer.length, commandBuffer.length);
}

function getPendingApproval() {
  return latestSnapshot.approvals.find((approval) => approval.status === ApprovalStatus.PENDING);
}

function authorizePending() {
  const approval = getPendingApproval();
  if (!approval) {
    commandMessage = "NO PENDING AUTHORIZATION";
    render(latestSnapshot);
    return;
  }
  core.approve(approval.id);
  commandMessage = "ACTION AUTHORIZED";
}

function denyPending() {
  const approval = getPendingApproval();
  if (!approval) {
    commandMessage = "NO PENDING AUTHORIZATION";
    render(latestSnapshot);
    return;
  }
  core.reject(approval.id);
  commandMessage = "ACTION DENIED";
}

function executeCommand(rawCommand) {
  const command = rawCommand.trim().toLowerCase();
  commandBuffer = "";
  if (!command) {
    commandMessage = "READY";
    render(latestSnapshot);
    return;
  }
  if (["a", "approve", "authorize"].includes(command)) return authorizePending();
  if (["d", "deny", "reject"].includes(command)) return denyPending();
  if (command === "status") commandMessage = "SYSTEM STATUS DISPLAYED";
  else if (command === "telemetry") commandMessage = `ALT ${fmtNumber(latestSnapshot.state.altitude)} KM / FUEL ${fmtNumber(latestSnapshot.state.fuel)} %`;
  else if (command === "events") commandMessage = `${latestSnapshot.timeline.length} EVENTS RECORDED`;
  else if (command === "help") commandMessage = "COMMANDS: status telemetry events approve deny demo reset cycle help";
  else if (command === "demo") { commandMessage = "DEMO SCENARIO STARTED"; core.startDemoScenario(); return; }
  else if (command === "reset") { commandMessage = "MISSION RESET"; core.reset(); return; }
  else if (command === "cycle") { commandMessage = "AUTONOMOUS CYCLE REQUESTED"; core.autonomousCycle(); return; }
  else commandMessage = `UNKNOWN COMMAND: ${command.toUpperCase()}`;
  render(latestSnapshot);
}

app.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  if (target.matches("[data-demo]")) { commandMessage = "DEMO SCENARIO STARTED"; core.startDemoScenario(); }
  if (target.matches("[data-cycle]")) { commandMessage = "AUTONOMOUS CYCLE REQUESTED"; core.autonomousCycle(); }
  if (target.matches("[data-reset]")) { commandMessage = "MISSION RESET"; core.reset(); }
  if (target.dataset.event) { commandMessage = `EVENT INJECTED: ${target.textContent}`; core.generateEvent(target.dataset.event); core.autonomousCycle(); }
  if (target.dataset.approve) { commandMessage = "ACTION AUTHORIZED"; core.approve(target.dataset.approve); }
  if (target.dataset.reject) { commandMessage = "ACTION DENIED"; core.reject(target.dataset.reject); }
});

app.addEventListener("input", (event) => {
  if (event.target.matches("#command-input")) commandBuffer = event.target.value;
});

app.addEventListener("submit", (event) => {
  if (!event.target.matches("#command-form")) return;
  event.preventDefault();
  executeCommand(commandBuffer);
});

document.addEventListener("keydown", (event) => {
  const isCommandInput = event.target?.matches?.("#command-input");
  if (isCommandInput) return;
  if (getPendingApproval() && event.key.toLowerCase() === "a") authorizePending();
  if (getPendingApproval() && event.key.toLowerCase() === "d") denyPending();
  if (event.key === "/") {
    event.preventDefault();
    document.querySelector("#command-input")?.focus();
  }
});

core.addEventListener("change", (event) => render(event.detail));
setInterval(() => render(latestSnapshot), 1000);
render(latestSnapshot);
