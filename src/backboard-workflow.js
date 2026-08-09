import { BackboardClient } from "backboard-sdk";
import { orbitOpsAssistantProfile, orbitOpsToolDefinitions, routeBackboardToolCall } from "./tool-routing.js";

export { orbitOpsAssistantProfile, orbitOpsToolDefinitions, routeBackboardToolCall } from "./tool-routing.js";

export class OrbitOpsBackboardAgent {
  constructor({ apiKey = process.env.BACKBOARD_API_KEY, baseUrl = process.env.BACKBOARD_BASE_URL, client, modelProvider = process.env.BACKBOARD_LLM_PROVIDER || "openai", modelName = process.env.BACKBOARD_MODEL_NAME || "gpt-4o" } = {}) {
    if (!client && !apiKey) {
      throw new Error("BACKBOARD_API_KEY is required for the real Backboard integration.");
    }
    this.client = client || new BackboardClient({ apiKey, ...(baseUrl ? { baseUrl } : {}) });
    this.modelProvider = modelProvider;
    this.modelName = modelName;
    this.threadId = null;
    this.assistantId = null;
  }

  async inspectMission({ telemetry, currentEvent }) {
    const response = await this.client.sendMessage({
      content: buildMissionPrompt(telemetry, currentEvent),
      threadId: this.threadId || undefined,
      assistantId: this.assistantId || undefined,
      systemPrompt: orbitOpsAssistantProfile.instructions,
      tools: orbitOpsToolDefinitions,
      llm_provider: this.modelProvider,
      model_name: this.modelName,
      memory: "off",
      stream: false,
    });

    this.threadId = response.threadId || response.thread_id || this.threadId;
    this.assistantId = response.assistantId || response.assistant_id || this.assistantId;

    return normalizeBackboardResponse(response);
  }

  async runMissionCycle(core) {
    const firstResponse = await this.inspectMission({
      telemetry: core.snapshot().state,
      currentEvent: core.snapshot().state.currentEvent,
    });

    if (firstResponse.status !== "REQUIRES_ACTION" || firstResponse.toolCalls.length === 0) {
      return firstResponse;
    }

    const routed = firstResponse.toolCalls.map((toolCall) => routeBackboardToolCall(core, toolCall));
    const approvalRequired = routed.some((item) => item.status === "approval_required");

    if (approvalRequired) {
      return {
        ...firstResponse,
        status: "APPROVAL_REQUIRED",
        routed,
        content: "Backboard requested a high-risk tool. OrbitOps paused at the enforced Mission Control approval gate.",
      };
    }

    const toolOutputs = routed.map((item) => ({
      tool_call_id: item.toolCallId,
      output: JSON.stringify({ status: item.status, result: item.result }),
    }));

    const finalResponse = await this.client.submitToolOutputsSimple({
      threadId: firstResponse.threadId,
      toolOutputs,
      stream: false,
    });

    return normalizeBackboardResponse(finalResponse);
  }

  async submitApprovalDecision(core, approvalId, decision) {
    const approval = core.findApproval(approvalId);
    const toolCallId = approval.action.toolCallId;
    const result = decision === "approve" ? core.approve(approvalId) : core.reject(approvalId);

    if (!toolCallId || !this.threadId) {
      return { localResult: result, backboardResponse: null };
    }

    const backboardResponse = await this.client.submitToolOutputsSimple({
      threadId: this.threadId,
      toolOutputs: [
        {
          tool_call_id: toolCallId,
          output: JSON.stringify({
            approvalStatus: approval.status,
            result: typeof result === "string" ? result : "Mission Control rejected the proposed action before execution.",
          }),
        },
      ],
      stream: false,
    });

    return { localResult: result, backboardResponse: normalizeBackboardResponse(backboardResponse) };
  }
}

export async function runActualBackboardAgentCycle({ telemetry, currentEvent, apiKey, baseUrl, client, modelProvider, modelName }) {
  const agent = new OrbitOpsBackboardAgent({ apiKey, baseUrl, client, modelProvider, modelName });
  return agent.inspectMission({ telemetry, currentEvent });
}

function buildMissionPrompt(telemetry, currentEvent) {
  return [
    "Inspect this spacecraft mission state and choose the next operational tool call(s).",
    "Prefer routine diagnostics and analysis first. If a high-consequence action is required, call the appropriate high-risk tool with exact proposed parameters; the application will enforce human approval before execution.",
    "Return concise operational explanations only.",
    `Current event: ${currentEvent || telemetry?.currentEvent || "none"}`,
    "Telemetry JSON:",
    JSON.stringify(telemetry, null, 2),
  ].join("\n\n");
}

function normalizeBackboardResponse(response) {
  return {
    status: response.status,
    content: response.content || "",
    threadId: response.threadId || response.thread_id || null,
    assistantId: response.assistantId || response.assistant_id || null,
    toolCalls: response.toolCalls || response.tool_calls || [],
    modelProvider: response.modelProvider || response.model_provider || null,
    modelName: response.modelName || response.model_name || null,
  };
}
