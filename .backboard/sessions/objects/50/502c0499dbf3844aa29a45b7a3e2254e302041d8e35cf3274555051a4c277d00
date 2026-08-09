import { classifyTool, Risk } from "./mission-core.js";

export const orbitOpsAssistantProfile = {
  name: "OrbitOps",
  instructions: [
    "You are OrbitOps, an autonomous spacecraft mission operations officer.",
    "Maintain spacecraft health and mission objectives while minimizing unnecessary risk and resource consumption.",
    "Inspect structured telemetry, diagnose anomalies, and propose or call the safest appropriate mission operations tools.",
    "Use concise operational explanations. Do not expose private chain-of-thought.",
    "The application enforces execution authority: high-risk tools are blocked until Mission Control explicitly approves them.",
  ].join("\n"),
};

export const orbitOpsToolDefinitions = [
  tool("get_telemetry", "Read current structured spacecraft telemetry.", {}),
  tool("run_diagnostics", "Run diagnostics for a spacecraft subsystem.", { system: "string" }),
  tool("analyze_anomaly", "Analyze an event against telemetry and mission constraints.", { event: "string" }),
  tool("adjust_power", "Adjust non-critical power allocation.", { system: "string", amount: "number" }),
  tool("restart_subsystem", "Restart a non-critical software subsystem.", { system: "string" }),
  tool("change_monitoring_frequency", "Change telemetry monitoring cadence.", { frequency: "string" }),
  tool("generate_mission_report", "Generate an operational mission report.", { focus: "string" }),
  tool("simulate_response", "Simulate expected results of a possible response.", { scenario: "string" }),
  tool("switch_attitude_control_mode", "Switch to a redundant safe attitude-control mode.", { mode: "string" }),
  tool("execute_orbital_burn", "Execute a propulsion burn. Requires human approval.", { deltaV: "number", fuelCost: "number", altitudeCorrection: "number" }),
  tool("shutdown_system", "Shutdown a spacecraft power system. Requires human approval.", { system: "string" }),
  tool("reset_communications", "Reset communications subsystem. Requires human approval.", { downtimeMinutes: "number" }),
  tool("shutdown_payload", "Shutdown scientific payload. Requires human approval.", { payload: "string" }),
];

function tool(name, description, properties) {
  const required = Object.keys(properties);
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(properties).map(([key, type]) => [key, { type }]),
        ),
        required,
      },
    },
  };
}

export function routeBackboardToolCall(core, toolCall) {
  const action = normalizeToolCall(toolCall);
  const risk = classifyTool(action.tool);
  const toolCallId = toolCall.id || toolCall.tool_call_id || action.toolCallId || null;

  if (risk === Risk.HIGH) {
    return {
      status: "approval_required",
      toolCallId,
      approval: core.proposeAction({
        ...action,
        toolCallId,
        title: action.title || humanize(action.tool),
        reason: action.reason || action.args.reason || "Backboard proposed a high-consequence spacecraft operation.",
        risk: action.risk || action.args.risk || "Mission-critical operation cannot be reversed without consequence.",
        expected: action.expected || action.args.expected || "Restore spacecraft safety or mission objective margin.",
        impact: action.impact || action.args.impact || "Requires Mission Control authorization before execution.",
      }),
    };
  }

  return {
    status: "executed",
    toolCallId,
    result: core.runAgentTool({
      ...action,
      summary: action.summary || action.args.summary || `${humanize(action.tool)} completed by OrbitOps.`,
    }),
  };
}

export function normalizeToolCall(toolCall) {
  const name = toolCall.name || toolCall.function?.name || toolCall.tool;
  const rawArgs = toolCall.arguments ?? toolCall.function?.arguments ?? toolCall.function?.parsedArguments ?? toolCall.args ?? {};
  const args = typeof rawArgs === "string" ? JSON.parse(rawArgs || "{}") : rawArgs;
  return { ...toolCall, tool: name, args };
}

function humanize(name) {
  return name.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase());
}
