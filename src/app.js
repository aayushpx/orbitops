import { ApprovalStatus, MissionControlCore, Risk, backboardWorkflowNotes } from "./mission-core.js";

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

function renderStatusLine(label, value) {
  return `<tr><td>${label}</td><td><span class="status ${statusClass(value)}">[${statusCode(value)}]</span></td><td>${value}</td></tr>`;
}

function renderTelemetryLine(label, value, unit = "") {
  return `<tr><td>${label}</td><td>${value}</td><td>${unit}</td></tr>`;
}

function renderApprovalPanel(approval, state) {
  if (!approval) {
    return `
      <section class="terminal-panel approval-panel idle">
        <div class="panel-title">AUTHORIZATION</div>
        <pre>MISSION CONTROL AUTHORIZATION
STATUS: NO PENDING HIGH-RISK ACTION

High-risk tools remain blocked unless an approval record
is explicitly authorized by Mission Control.</pre>
      </section>`;
  }

  const action = approval.action;
  const deviation = fmtNumber(state.altitude - state.targetAltitude, 1);
  return `
    <section class="terminal-panel approval-panel pending" aria-live="assertive">
      <div class="rule">============================================================</div>
      <div class="authorization-title">MISSION CONTROL AUTHORIZATION</div>
      <div class="rule">============================================================</div>

      <div class="auth-block"><div class="auth-label">ACTION:</div><div class="auth-value strong">${toolCode(action.title || action.tool)}</div></div>

      <div class="auth-block">
        <div class="auth-label">PARAMETERS:</div>
        <table class="auth-table">
          ${action.args.deltaV ? `<tr><td>DELTA-V</td><td>${action.args.deltaV}</td><td>m/s</td></tr>` : ""}
          ${action.args.fuelCost ? `<tr><td>FUEL COST</td><td>${action.args.fuelCost}</td><td>%</td></tr>` : ""}
          ${action.args.altitudeCorrection ? `<tr><td>ALTITUDE</td><td>+${action.args.altitudeCorrection}</td><td>km</td></tr>` : ""}
          ${action.args.downtimeMinutes ? `<tr><td>DOWNTIME</td><td>${action.args.downtimeMinutes}</td><td>min</td></tr>` : ""}
          ${action.args.expectedThermalReduction ? `<tr><td>THERMAL REDUCTION</td><td>${action.args.expectedThermalReduction}</td><td>%</td></tr>` : ""}
          ${action.args.system ? `<tr><td>SYSTEM</td><td colspan="2">${action.args.system}</td></tr>` : ""}
          ${action.args.payload ? `<tr><td>PAYLOAD</td><td colspan="2">${action.args.payload}</td></tr>` : ""}
        </table>
      </div>

      <div class="auth-block"><div class="auth-label">CONSEQUENCE:</div><div>${action.risk}</div></div>
      <div class="auth-block"><div class="auth-label">REASON:</div><div>${action.reason || `Orbital altitude is ${Math.abs(deviation)} km outside target corridor.`}</div></div>
      <div class="auth-block"><div class="auth-label">STATUS:</div><div class="blocked">*** EXECUTION BLOCKED ***</div></div>

      <div class="rule">------------------------------------------------------------</div>
      <div class="authorization-actions">
        <button data-approve="${approval.id}">[A] AUTHORIZE ACTION</button>
        <button data-reject="${approval.id}">[D] DENY ACTION</button>
      </div>
      <div class="rule">------------------------------------------------------------</div>
    </section>`;
}

function renderOperationsConsole(timeline) {
  const rows = timeline.slice(0, 16).reverse();
  return rows.map((item) => {
    const cls = item.severity === "danger" ? "critical" : item.severity === "warning" ? "warn" : item.severity === "success" ? "ok" : "info";
    return `<div class="console-entry ${cls}"><span>${item.time}:00</span><b>${toolCode(item.event).slice(0, 24)}</b><p>${item.event}</p></div>`;
  }).join("") || `<div class="console-entry info"><span>--:--:--</span><b>NO_EVENT</b><p>No mission events recorded.</p></div>`;
}

function renderEventLog(timeline) {
  return timeline.slice(0, 9).map((item) => `<div class="event-line ${item.severity}"><span>${item.time}</span>${toolCode(item.event).slice(0, 30)}</div>`).join("");
}

function renderAudit(auditLog) {
  return auditLog.slice(0, 10).map((entry) => `
    <tr title="${entry.reasoning} | ${entry.result}">
      <td>${entry.timestamp}</td>
      <td>${toolCode(entry.proposedAction)}</td>
      <td><span class="status ${entry.risk === Risk.HIGH ? "critical" : entry.risk === Risk.MEDIUM ? "warn" : "ok"}">[${entry.risk}]</span></td>
      <td>${String(entry.approvalStatus).replace("EXPLAINED_AND_RECORDED", "REC").replace("AUTO_EXECUTED", "AUTO")}</td>
      <td>${toolCode(entry.result).slice(0, 24)}</td>
    </tr>`).join("");
}

function render(snapshot) {
  latestSnapshot = snapshot;
  const { state, timeline, auditLog, approvals } = snapshot;
  const pending = approvals.find((approval) => approval.status === ApprovalStatus.PENDING);
  const latestApproval = approvals[0];
  const deviation = state.altitude - state.targetAltitude;
  const mode = pending ? "AUTH-HOLD" : "AUTONOMOUS";

  app.innerHTML = `
    <main class="workstation">
      <header class="topbar">
        <span>ORBITOPS 2.1</span><span>MISSION: ${state.mission}</span><span>DAY: ${state.missionDay}</span><span>TIME: ${utcClock()}</span><span>LINK: <b class="${statusClass(state.communications)}">${state.communications}</b></span><span>MODE: <b class="${pending ? "critical" : "ok"}">${mode}</b></span>
      </header>

      <section class="toolbar">
        <button data-demo>F1 DEMO</button><button data-cycle>F2 CYCLE</button><button data-reset>F3 RESET</button>
        ${eventButtons.map(([type, label]) => `<button data-event="${type}">${label}</button>`).join("")}
      </section>

      <section class="workspace">
        <aside class="left-column">
          <section class="terminal-panel"><div class="panel-title">SYSTEM STATUS</div><table class="status-table"><tbody>
            ${renderStatusLine("POWER", state.powerSystem)}${renderStatusLine("PROPULSION", state.propulsion)}${renderStatusLine("COMMUNICATION", state.communications)}${renderStatusLine("ATTITUDE", state.attitude)}${renderStatusLine("THERMAL", state.temperature > 42 ? "CRITICAL" : state.temperature > 34 ? "WARN" : "NOMINAL")}${renderStatusLine("PAYLOAD", state.payload)}${renderStatusLine("NAVIGATION", Math.abs(deviation) > 8 ? "WARN" : "NOMINAL")}
          </tbody></table></section>

          <section class="terminal-panel"><div class="panel-title">TELEMETRY</div><table class="telemetry-table"><tbody>
            ${renderTelemetryLine("ALTITUDE", fmtNumber(state.altitude), "km")}${renderTelemetryLine("TARGET", fmtNumber(state.targetAltitude), "km")}${renderTelemetryLine("DEVIATION", `${deviation >= 0 ? "+" : ""}${fmtNumber(deviation)}`, "km")}${renderTelemetryLine("BATTERY", fmtNumber(state.battery), "%")}${renderTelemetryLine("FUEL", fmtNumber(state.fuel), "%")}${renderTelemetryLine("TEMPERATURE", fmtNumber(state.temperature), "C")}${renderTelemetryLine("SOLAR", fmtNumber(state.solarOutput), "kW")}${renderTelemetryLine("ATTITUDE", state.attitude)}${renderTelemetryLine("MONITOR", state.monitoringFrequency)}
          </tbody></table></section>

          <section class="terminal-panel event-log"><div class="panel-title">EVENT LOG</div>${renderEventLog(timeline)}</section>
        </aside>

        <section class="main-column">
          <section class="terminal-panel operations"><div class="panel-title">MISSION OPERATIONS</div><div class="console-output">${renderOperationsConsole(timeline)}</div></section>
          ${renderApprovalPanel(pending, state)}
          <section class="terminal-panel workflow"><div class="panel-title">TOOL AUTHORITY</div><div>BACKBOARD SDK: sendMessage() / submitToolOutputsSimple()</div><div>ROUTE: BACKBOARD -> TOOL PROPOSAL -> RISK CLASSIFIER -> ${pending ? "PENDING AUTHORIZATION" : "EXECUTION POLICY"}</div><div>HIGH RISK: BLOCKED UNTIL APPROVAL RECORD IS APPROVED</div><div class="secondary">${backboardWorkflowNotes.integration}</div>${latestApproval ? `<div>LATEST AUTH STATE: <span class="status ${statusClass(latestApproval.status)}">[${latestApproval.status}]</span></div>` : ""}</section>
        </section>
      </section>

      <section class="terminal-panel audit-panel"><div class="panel-title">AUDIT LOG</div><table class="audit-table"><thead><tr><th>TIME</th><th>ACTION</th><th>RISK</th><th>AUTH</th><th>RESULT</th></tr></thead><tbody>${renderAudit(auditLog)}</tbody></table></section>

      <footer class="command-line"><span>COMMAND:</span><form id="command-form"><input id="command-input" autocomplete="off" spellcheck="false" value="${commandBuffer}" autofocus /></form><span class="command-message">${commandMessage}</span></footer>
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
