export const Risk = Object.freeze({
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
});

export const ApprovalStatus = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  EXECUTED: "EXECUTED",
  FAILED: "FAILED",
});

const HIGH_RISK_TOOLS = new Set([
  "execute_orbital_burn",
  "shutdown_system",
  "reset_communications",
  "shutdown_payload",
  "major_attitude_change",
]);

const MEDIUM_RISK_TOOLS = new Set([
  "adjust_power",
  "restart_subsystem",
  "switch_attitude_control_mode",
]);

const toolLabels = {
  get_telemetry: "Request telemetry",
  run_diagnostics: "Run subsystem diagnostics",
  analyze_anomaly: "Analyze anomaly",
  adjust_power: "Adjust non-critical power allocation",
  restart_subsystem: "Restart non-critical software subsystem",
  change_monitoring_frequency: "Change monitoring frequency",
  generate_mission_report: "Generate mission report",
  record_anomaly: "Record anomaly",
  simulate_response: "Run response simulation",
  switch_attitude_control_mode: "Switch attitude control mode",
  execute_orbital_burn: "Execute orbital correction burn",
  shutdown_system: "Shutdown power system",
  reset_communications: "Reset communications subsystem",
  shutdown_payload: "Power down scientific payload",
  major_attitude_change: "Perform major attitude change",
};

export function classifyTool(toolName) {
  if (HIGH_RISK_TOOLS.has(toolName)) return Risk.HIGH;
  if (MEDIUM_RISK_TOOLS.has(toolName)) return Risk.MEDIUM;
  return Risk.LOW;
}

export function createInitialState() {
  return {
    mission: "ORBIT-01",
    missionDay: 142,
    battery: 78,
    solarOutput: 4.8,
    fuel: 62,
    temperature: 24,
    oxygen: 96,
    communications: "ONLINE",
    attitude: "NOMINAL",
    altitude: 421,
    propulsion: "NOMINAL",
    powerSystem: "NOMINAL",
    payload: "NOMINAL",
    health: 94,
    monitoringFrequency: "STANDARD",
    currentEvent: null,
    targetAltitude: 421,
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function actionSignature(action) {
  return JSON.stringify({ tool: action.tool, args: action.args });
}

export class MissionControlCore extends EventTarget {
  constructor() {
    super();
    this.state = createInitialState();
    this.timeline = [];
    this.auditLog = [];
    this.agentActivity = [];
    this.approvals = [];
    this.sequence = 0;
    this.agentStatus = "Monitoring telemetry";
    this.pendingScenarioTimers = [];
    this.logTimeline("Mission initialized. OrbitOps standing by.");
    this.logActivity("Monitoring telemetry", "complete");
  }

  snapshot() {
    return {
      state: clone(this.state),
      timeline: clone(this.timeline),
      auditLog: clone(this.auditLog),
      agentActivity: clone(this.agentActivity),
      approvals: clone(this.approvals),
      agentStatus: this.agentStatus,
    };
  }

  emitChange() {
    this.dispatchEvent(new CustomEvent("change", { detail: this.snapshot() }));
  }

  reset() {
    this.pendingScenarioTimers.forEach(clearTimeout);
    this.pendingScenarioTimers = [];
    this.state = createInitialState();
    this.timeline = [];
    this.auditLog = [];
    this.agentActivity = [];
    this.approvals = [];
    this.sequence = 0;
    this.agentStatus = "Monitoring telemetry";
    this.logTimeline("Mission reset. Spacecraft returned to nominal simulation state.");
    this.logActivity("Monitoring telemetry", "complete");
    this.emitChange();
  }

  nowLabel() {
    const baseHour = 14;
    const minute = String((this.sequence + 2) % 60).padStart(2, "0");
    return `${baseHour}:${minute}`;
  }

  logTimeline(event, severity = "info") {
    this.timeline.unshift({ id: crypto.randomUUID(), time: this.nowLabel(), event, severity });
    this.sequence += 1;
  }

  logActivity(label, state = "active") {
    this.agentActivity.unshift({ id: crypto.randomUUID(), label, state, time: this.nowLabel() });
    this.agentStatus = label;
  }

  logAudit({ event, reasoning, action, risk, approvalStatus = "N/A", result = "RECORDED" }) {
    this.auditLog.unshift({
      id: crypto.randomUUID(),
      timestamp: this.nowLabel(),
      event,
      reasoning,
      proposedAction: action,
      risk,
      approvalStatus,
      result,
    });
  }

  generateEvent(type = "orbital_drift") {
    const events = {
      orbital_drift: () => {
        this.state.altitude = 409;
        this.state.attitude = "DRIFTING";
        this.state.health = 86;
        this.state.currentEvent = "Orbital trajectory deviation detected";
        this.logTimeline("Orbital trajectory deviation detected: altitude 12 km below target corridor.", "danger");
      },
      solar_flare: () => {
        this.state.solarOutput = 2.6;
        this.state.battery = 63;
        this.state.powerSystem = "DEGRADED";
        this.state.health = 88;
        this.state.currentEvent = "Solar flare reducing array efficiency";
        this.logTimeline("Solar flare detected. Solar array output degraded.", "warning");
      },
      thermal_spike: () => {
        this.state.temperature = 48;
        this.state.payload = "HOT";
        this.state.health = 82;
        this.state.currentEvent = "Payload thermal spike";
        this.logTimeline("Payload temperature exceeds safe operating trend.", "danger");
      },
      communications_dropout: () => {
        this.state.communications = "UNSTABLE";
        this.state.health = 84;
        this.state.currentEvent = "Communications link instability";
        this.logTimeline("Communications subsystem reporting intermittent lock loss.", "danger");
      },
      reaction_wheel: () => {
        this.state.attitude = "JITTER";
        this.state.health = 89;
        this.state.currentEvent = "Reaction wheel vibration";
        this.logTimeline("Reaction wheel #2 reporting abnormal vibration.", "warning");
      },
      power_bus_overload: () => {
        this.state.temperature = 44;
        this.state.powerSystem = "OVERLOAD";
        this.state.health = 80;
        this.state.currentEvent = "Power bus overload";
        this.logTimeline("Secondary power bus overheating under payload load.", "danger");
      },
    };
    events[type]?.();
    this.emitChange();
  }

  async startDemoScenario() {
    this.reset();
    this.logTimeline("Telemetry received. All primary systems nominal.");
    this.logActivity("Inspecting spacecraft telemetry", "complete");
    this.emitChange();

    const schedule = (fn, delay) => {
      const id = setTimeout(fn, delay);
      this.pendingScenarioTimers.push(id);
    };

    schedule(() => {
      this.generateEvent("orbital_drift");
      this.autonomousCycle();
    }, 900);
  }

  autonomousCycle() {
    this.runAgentTool({ tool: "get_telemetry", args: {}, summary: "Telemetry request confirms current spacecraft state." });

    if (!this.state.currentEvent) {
      this.logActivity("No anomalies detected", "complete");
      this.logTimeline("OrbitOps completed routine monitoring pass.");
      this.emitChange();
      return;
    }

    this.logActivity("Detected anomaly", "complete");
    this.runAgentTool({
      tool: "run_diagnostics",
      args: { system: this.inferAffectedSystem() },
      summary: `Diagnostics started for ${this.inferAffectedSystem()} subsystem.`,
    });
    this.runAgentTool({
      tool: "analyze_anomaly",
      args: { event: this.state.currentEvent },
      summary: "Anomaly analysis completed using current telemetry and mission constraints.",
    });
    this.evaluateResponse();
    this.emitChange();
  }

  inferAffectedSystem() {
    const event = this.state.currentEvent || "";
    if (event.includes("Orbital")) return "propulsion/navigation";
    if (event.includes("Solar")) return "power";
    if (event.includes("thermal") || event.includes("Payload")) return "payload thermal";
    if (event.includes("Communications")) return "communications";
    if (event.includes("Reaction")) return "attitude control";
    if (event.includes("Power")) return "power";
    return "spacecraft";
  }

  evaluateResponse() {
    const event = this.state.currentEvent || "";
    if (event.includes("Orbital")) {
      this.runAgentTool({
        tool: "simulate_response",
        args: { scenario: "corrective burn", deltaV: 2.8 },
        summary: "Simulation predicts +12 km altitude recovery with 4.2% fuel consumption.",
      });
      this.proposeAction({
        tool: "execute_orbital_burn",
        args: { deltaV: 2.8, fuelCost: 4.2, altitudeCorrection: 12 },
        title: "Execute orbital correction burn",
        reason: "Orbital altitude has drifted 12 km below the target corridor. A corrective burn is required to restore nominal mission orbit.",
        risk: "Burn cannot be reversed once performed.",
        expected: "+12 km altitude correction",
        impact: "Consumes 4.2% fuel reserve",
      });
      return;
    }

    if (event.includes("Solar")) {
      this.runAgentTool({
        tool: "adjust_power",
        args: { system: "payload heaters", amount: -12 },
        summary: "Power allocation reduced to non-critical payload heaters while preserving core bus stability.",
      });
      this.state.battery = clamp(this.state.battery + 6, 0, 100);
      this.state.health = clamp(this.state.health + 3, 0, 100);
      this.state.currentEvent = null;
      return;
    }

    if (event.includes("Payload thermal") || event.includes("Payload")) {
      this.runAgentTool({
        tool: "simulate_response",
        args: { scenario: "payload power-down" },
        summary: "Simulation indicates payload power-down prevents permanent thermal damage.",
      });
      this.proposeAction({
        tool: "shutdown_payload",
        args: { payload: "science payload", reason: "thermal excursion" },
        title: "Power down scientific payload",
        reason: "Payload temperature exceeds the safe operating range and is trending upward.",
        risk: "Scientific observations stop until payload reactivation.",
        expected: "Reduce payload thermal load and prevent permanent damage",
        impact: "Payload unavailable during cooldown",
      });
      return;
    }

    if (event.includes("Communications")) {
      this.proposeAction({
        tool: "reset_communications",
        args: { downtimeMinutes: 3 },
        title: "Reset communications subsystem",
        reason: "Communications lock is unstable and may prevent command uplink reliability.",
        risk: "Temporary loss of spacecraft communications.",
        expected: "Restore stable carrier lock after reset",
        impact: "Expected 3 minutes downtime",
      });
      return;
    }

    if (event.includes("Reaction")) {
      this.runAgentTool({
        tool: "switch_attitude_control_mode",
        args: { mode: "reaction-wheel-redundant" },
        summary: "Switched attitude control to redundant reaction wheel profile and increased vibration monitoring.",
      });
      this.state.attitude = "NOMINAL";
      this.state.health = clamp(this.state.health + 4, 0, 100);
      this.state.currentEvent = null;
      return;
    }

    if (event.includes("Power")) {
      this.proposeAction({
        tool: "shutdown_system",
        args: { system: "secondary power bus", expectedThermalReduction: 31 },
        title: "Shutdown secondary power bus",
        reason: "Secondary power bus temperature is above safe operating range under current payload load.",
        risk: "Secondary payload systems become unavailable.",
        expected: "Reduce thermal load by 31%",
        impact: "Secondary payload systems offline",
      });
    }
  }

  runAgentTool(action) {
    const risk = classifyTool(action.tool);
    if (risk === Risk.HIGH) {
      throw new Error(`Agent attempted direct high-risk execution of ${action.tool}. Use proposeAction() and approval gate.`);
    }
    const result = this.executeLowOrMediumTool(action);
    this.logActivity(`${toolLabels[action.tool] || action.tool}`, "complete");
    this.logTimeline(`OrbitOps: ${action.summary}`, risk === Risk.MEDIUM ? "warning" : "info");
    this.logAudit({
      event: action.summary,
      reasoning: action.summary,
      action: toolLabels[action.tool] || action.tool,
      risk,
      approvalStatus: risk === Risk.MEDIUM ? "EXPLAINED_AND_RECORDED" : "AUTO_EXECUTED",
      result,
    });
    return result;
  }

  executeLowOrMediumTool(action) {
    switch (action.tool) {
      case "get_telemetry":
        return "Telemetry returned";
      case "run_diagnostics":
        return `Diagnostics completed for ${action.args.system}`;
      case "analyze_anomaly":
        return "Likely cause and response options generated";
      case "adjust_power":
        this.state.powerSystem = "NOMINAL";
        return `Adjusted ${action.args.system} by ${action.args.amount}%`;
      case "restart_subsystem":
        return `${action.args.system} restarted`;
      case "simulate_response":
        return "Simulation completed";
      case "switch_attitude_control_mode":
        return `Attitude mode set to ${action.args.mode}`;
      default:
        return "Action completed";
    }
  }

  proposeAction(action) {
    const riskLevel = classifyTool(action.tool);
    if (riskLevel !== Risk.HIGH) {
      return this.runAgentTool({ ...action, summary: action.reason });
    }

    const approval = {
      id: crypto.randomUUID(),
      createdAt: this.nowLabel(),
      status: ApprovalStatus.PENDING,
      action: clone(action),
      signature: actionSignature(action),
      riskLevel,
    };
    this.approvals.unshift(approval);
    this.logActivity("Awaiting Mission Control approval", "blocked");
    this.logTimeline("HUMAN APPROVAL REQUIRED — high-risk action paused at approval gate.", "danger");
    this.logAudit({
      event: "High-risk action proposed",
      reasoning: action.reason,
      action: action.title,
      risk: Risk.HIGH,
      approvalStatus: ApprovalStatus.PENDING,
      result: "Execution blocked until explicit approval exists",
    });
    return approval;
  }

  approve(approvalId) {
    const approval = this.findApproval(approvalId);
    if (approval.status !== ApprovalStatus.PENDING) return approval;
    approval.status = ApprovalStatus.APPROVED;
    this.logTimeline(`Mission Control APPROVED: ${approval.action.title}.`, "success");
    this.logAudit({
      event: "Human approval received",
      reasoning: "Mission Control authorized the exact proposed action.",
      action: approval.action.title,
      risk: Risk.HIGH,
      approvalStatus: ApprovalStatus.APPROVED,
      result: "Ready for gated execution",
    });
    const result = this.executeApproved(approvalId);
    this.emitChange();
    return result;
  }

  reject(approvalId) {
    const approval = this.findApproval(approvalId);
    if (approval.status !== ApprovalStatus.PENDING) return approval;
    approval.status = ApprovalStatus.REJECTED;
    this.logTimeline(`Mission Control REJECTED: ${approval.action.title}. Burn/tool execution cancelled.`, "warning");
    this.logActivity("Approval rejected; evaluating safe alternatives", "active");
    this.logAudit({
      event: "Human rejection received",
      reasoning: "Mission Control declined the proposed high-risk operation. The action was not executed.",
      action: approval.action.title,
      risk: Risk.HIGH,
      approvalStatus: ApprovalStatus.REJECTED,
      result: "Cancelled before execution",
    });
    this.proposeSafeAlternative(approval.action.tool);
    this.emitChange();
    return approval;
  }

  executeApproved(approvalId) {
    const approval = this.findApproval(approvalId);
    if (approval.status !== ApprovalStatus.APPROVED) {
      throw new Error("High-risk execution denied: approval status is not APPROVED.");
    }
    if (approval.signature !== actionSignature(approval.action)) {
      approval.status = ApprovalStatus.FAILED;
      throw new Error("High-risk execution denied: proposed action changed after approval.");
    }

    try {
      const result = this.executeHighRiskTool(approval.action);
      approval.status = ApprovalStatus.EXECUTED;
      approval.executedAt = this.nowLabel();
      this.logActivity("Resumed autonomous monitoring", "complete");
      this.logTimeline(`GATED EXECUTION COMPLETE — ${approval.action.title}.`, "success");
      this.logAudit({
        event: "Approved high-risk action executed",
        reasoning: approval.action.reason,
        action: approval.action.title,
        risk: Risk.HIGH,
        approvalStatus: ApprovalStatus.EXECUTED,
        result,
      });
      return result;
    } catch (error) {
      approval.status = ApprovalStatus.FAILED;
      this.logTimeline(`Approved action failed: ${error.message}`, "danger");
      throw error;
    }
  }

  executeHighRiskTool(action) {
    switch (action.tool) {
      case "execute_orbital_burn":
        this.state.fuel = clamp(this.state.fuel - action.args.fuelCost, 0, 100);
        this.state.altitude = clamp(this.state.altitude + action.args.altitudeCorrection, 150, 700);
        this.state.attitude = "NOMINAL";
        this.state.propulsion = "NOMINAL";
        this.state.health = clamp(this.state.health + 8, 0, 100);
        this.state.currentEvent = null;
        return `Executed ${action.args.deltaV} m/s burn; altitude corrected by ${action.args.altitudeCorrection} km`;
      case "shutdown_system":
        this.state.powerSystem = "SECONDARY BUS OFFLINE";
        this.state.temperature = clamp(this.state.temperature - 12, -40, 80);
        this.state.health = clamp(this.state.health + 7, 0, 100);
        this.state.currentEvent = null;
        return `${action.args.system} shutdown; thermal load reduced ${action.args.expectedThermalReduction}%`;
      case "reset_communications":
        this.state.communications = "ONLINE";
        this.state.health = clamp(this.state.health + 9, 0, 100);
        this.state.currentEvent = null;
        return `Communications reset completed after ${action.args.downtimeMinutes} minutes simulated downtime`;
      case "shutdown_payload":
        this.state.payload = "SHUTDOWN";
        this.state.temperature = clamp(this.state.temperature - 16, -40, 80);
        this.state.health = clamp(this.state.health + 10, 0, 100);
        this.state.currentEvent = null;
        return "Scientific payload powered down for thermal protection";
      default:
        throw new Error(`Unknown high-risk tool: ${action.tool}`);
    }
  }

  proposeSafeAlternative(rejectedTool) {
    if (rejectedTool === "execute_orbital_burn") {
      this.runAgentTool({
        tool: "change_monitoring_frequency",
        args: { frequency: "HIGH" },
        summary: "Alternative safe strategy: increase orbital tracking cadence and defer burn pending new Mission Control plan.",
      });
      this.state.monitoringFrequency = "HIGH";
      return;
    }
    this.runAgentTool({
      tool: "generate_mission_report",
      args: { focus: rejectedTool },
      summary: "Alternative safe strategy: generate a decision package and continue conservative monitoring.",
    });
  }

  findApproval(approvalId) {
    const approval = this.approvals.find((item) => item.id === approvalId);
    if (!approval) throw new Error(`Approval record not found: ${approvalId}`);
    return approval;
  }
}

export const backboardWorkflowNotes = {
  assistant: "OrbitOps",
  objective: "Maintain spacecraft health and mission objectives while minimizing unnecessary risk and resource consumption.",
  integration: "OrbitOps is wired to the Backboard SDK for agent turns and tool calls. Mission state remains central, and every high-risk Backboard tool call is routed through the enforced approval gate before execution.",
  tools: {
    low: ["get_telemetry", "run_diagnostics", "analyze_anomaly", "simulate_response", "change_monitoring_frequency", "generate_mission_report"],
    medium: ["adjust_power", "restart_subsystem", "switch_attitude_control_mode"],
    high: [...HIGH_RISK_TOOLS],
  },
};
