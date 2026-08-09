import assert from "node:assert/strict";
import { OrbitOpsBackboardAgent } from "../src/backboard-workflow.js";
import { ApprovalStatus, MissionControlCore, Risk, classifyTool } from "../src/mission-core.js";
import { routeBackboardToolCall } from "../src/tool-routing.js";

const core = new MissionControlCore();

assert.equal(classifyTool("get_telemetry"), Risk.LOW);
assert.equal(classifyTool("adjust_power"), Risk.MEDIUM);
assert.equal(classifyTool("execute_orbital_burn"), Risk.HIGH);

const fakeClient = {
  submitCount: 0,
  async sendMessage(options) {
    assert.ok(options.tools.some((item) => item.function.name === "execute_orbital_burn"));
    return {
      status: "REQUIRES_ACTION",
      content: "Requesting tool execution.",
      threadId: "thread-real-backboard-shape",
      assistantId: "assistant-real-backboard-shape",
      toolCalls: [
        {
          id: "call_1",
          type: "function",
          function: {
            name: "get_telemetry",
            parsedArguments: {},
          },
        },
      ],
    };
  },
  async submitToolOutputsSimple(options) {
    this.submitCount += 1;
    assert.equal(options.threadId, "thread-real-backboard-shape");
    assert.equal(options.toolOutputs.length, 1);
    return {
      status: "COMPLETED",
      content: "Telemetry inspected.",
      threadId: "thread-real-backboard-shape",
      assistantId: "assistant-real-backboard-shape",
      toolCalls: [],
    };
  },
};

const backboardAgent = new OrbitOpsBackboardAgent({ client: fakeClient });
const backboardResponse = await backboardAgent.inspectMission({ telemetry: core.state, currentEvent: null });
assert.equal(backboardResponse.status, "REQUIRES_ACTION");
assert.equal(backboardResponse.threadId, "thread-real-backboard-shape");
assert.equal(backboardResponse.toolCalls[0].function.name, "get_telemetry");
const completedBackboardCycle = await backboardAgent.runMissionCycle(core);
assert.equal(completedBackboardCycle.status, "COMPLETED");
assert.equal(fakeClient.submitCount, 1);

assert.throws(
  () => core.runAgentTool({ tool: "execute_orbital_burn", args: { deltaV: 2.8 }, summary: "illegal direct burn" }),
  /direct high-risk execution/,
);

core.generateEvent("orbital_drift");
core.autonomousCycle();
const pending = core.approvals[0];
assert.equal(pending.status, ApprovalStatus.PENDING);
assert.equal(core.state.altitude, 409, "burn must not execute while approval is pending");

assert.throws(() => core.executeApproved(pending.id), /not APPROVED/);
assert.equal(core.state.altitude, 409, "burn must remain blocked without approval");

core.reject(pending.id);
assert.equal(pending.status, ApprovalStatus.REJECTED);
assert.equal(core.state.altitude, 409, "rejected burn must not execute");
assert.equal(core.state.monitoringFrequency, "HIGH", "agent should propose safe fallback after rejection");

core.reset();
const routed = routeBackboardToolCall(core, {
  id: "call_high_risk_1",
  name: "execute_orbital_burn",
  arguments: { deltaV: 2.8, fuelCost: 4.2, altitudeCorrection: 12 },
  reason: "Backboard tool-call proposal must stop at the approval gate.",
});
assert.equal(routed.status, "approval_required");
assert.equal(routed.approval.status, ApprovalStatus.PENDING);
assert.equal(core.state.altitude, 421, "Backboard-routed high-risk tool must not execute while pending");
backboardAgent.threadId = "thread-real-backboard-shape";
const approvalSubmission = await backboardAgent.submitApprovalDecision(core, routed.approval.id, "approve");
assert.equal(approvalSubmission.backboardResponse.status, "COMPLETED");
assert.equal(routed.approval.status, ApprovalStatus.EXECUTED);

core.reset();
core.generateEvent("orbital_drift");
core.autonomousCycle();
const approved = core.approvals[0];
core.approve(approved.id);
assert.equal(approved.status, ApprovalStatus.EXECUTED);
assert.equal(core.state.altitude, 421, "approved exact burn should restore altitude");
assert.equal(core.state.fuel.toFixed(1), "57.8", "approved exact burn should consume proposed fuel");

console.log("approval-gate tests passed");
