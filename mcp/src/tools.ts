/**
 * Tool handlers. They call the ChainPilot app and return the envelope.
 * A thrown error becomes the generic message — never a stack trace.
 */

import type { ChainpilotClient } from "./client.js";
import { emptyRequest, unexpected } from "./copy.js";
import type { McpEnvelope } from "./types.js";

export type GenerateArgs = {
  message?: string;
  sessionId?: string;
  retryCompile?: boolean;
};

function cleanId(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function guard(run: () => Promise<McpEnvelope>): Promise<McpEnvelope> {
  return run().catch((error: unknown) => {
    const name = error instanceof Error ? error.name : "Error";
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        scope: "chainpilot-mcp",
        code: name,
      }),
    );
    return unexpected();
  });
}

export function listSupportedChains(client: ChainpilotClient): Promise<McpEnvelope> {
  return guard(() => client.listChains());
}

export function generateContract(
  client: ChainpilotClient,
  args: GenerateArgs,
): Promise<McpEnvelope> {
  return guard(async () => {
    const message = args.message?.trim() ?? "";
    if (!message) return emptyRequest();
    return client.generate({
      message,
      sessionId: cleanId(args.sessionId),
      retryCompile: args.retryCompile === true,
    });
  });
}

export function compileContract(
  client: ChainpilotClient,
  sessionId: string | undefined,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(sessionId);
    if (!id) {
      return {
        ok: false,
        status: "needs_input",
        userMessage: "I need the draft session before I can compile.",
        nextStep: "Call generate_contract first, then compile_contract with the returned sessionId.",
      };
    }
    return client.compile(id);
  });
}

export function prepareDeployment(
  client: ChainpilotClient,
  sessionId: string | undefined,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(sessionId);
    if (!id) {
      return {
        ok: false,
        status: "needs_input",
        userMessage: "I need the draft session before I can prepare an approval link.",
        nextStep:
          "Call generate_contract, then compile_contract, then prefer confirm_and_deploy after the user agrees (or prepare_deployment for a browser link).",
      };
    }
    return client.prepare(id);
  });
}

export type ConfirmDeployArgs = {
  sessionId?: string;
  confirmed?: boolean;
  confirmMainnet?: boolean;
  constructorArgs?: string[];
};

export function confirmAndDeploy(
  client: ChainpilotClient,
  args: ConfirmDeployArgs,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(args.sessionId);
    if (!id) {
      return {
        ok: false,
        status: "needs_input",
        userMessage: "I need the draft session before I can deploy.",
        nextStep:
          "Call generate_contract, then compile_contract, ask the user to agree, then confirm_and_deploy with confirmed=true.",
      };
    }
    return client.confirmDeploy({
      sessionId: id,
      confirmed: args.confirmed === true,
      ...(args.confirmMainnet === true ? { confirmMainnet: true } : {}),
      ...(args.constructorArgs ? { constructorArgs: args.constructorArgs } : {}),
    });
  });
}

export function getDeploymentStatus(
  client: ChainpilotClient,
  sessionId: string | undefined,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(sessionId);
    if (!id) {
      return {
        ok: false,
        status: "needs_input",
        userMessage: "I need the draft session to check deployment status.",
        nextStep: "Call generate_contract first and reuse the sessionId it returns.",
      };
    }
    return client.status(id);
  });
}

export function getIntegrationPack(
  client: ChainpilotClient,
  sessionId: string | undefined,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(sessionId);
    if (!id) {
      return {
        ok: false,
        status: "needs_input",
        userMessage: "I need the draft session before I can build an integration pack.",
        nextStep:
          "Wait until confirm_and_deploy succeeds, then call get_integration_pack with the sessionId.",
      };
    }
    return client.pack(id);
  });
}

type WalkthroughStep = { title: string; body: string };

function walkthroughSteps(value: unknown): WalkthroughStep[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const steps = (value as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return [];
  const parsed: WalkthroughStep[] = [];
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const row = step as { title?: unknown; body?: unknown };
    if (typeof row.title !== "string" || typeof row.body !== "string") continue;
    parsed.push({ title: row.title.trim(), body: row.body.trim() });
  }
  return parsed;
}

export function explainContract(
  client: ChainpilotClient,
  sessionId: string | undefined,
): Promise<McpEnvelope> {
  return guard(async () => {
    const id = cleanId(sessionId);
    if (!id) return emptyRequest();
    const status = await client.status(id);
    if (status.status === "failed") return status;

    const data = status.data ?? {};
    const name = typeof data.contractName === "string" ? data.contractName.trim() : "";
    const summary = typeof data.summary === "string" ? data.summary.trim() : "";
    const chainName = typeof data.chainName === "string" ? data.chainName.trim() : "";
    if (!name && !summary) return status;

    const steps = walkthroughSteps(data.simulation);
    const lines: string[] = [];
    const title = name || "This contract";
    lines.push(chainName ? `${title} on ${chainName}.` : `${title}.`);
    if (summary) lines.push(summary);
    if (steps.length === 0) {
      lines.push("A step-by-step walkthrough was not generated for this draft.");
    } else {
      lines.push("Walkthrough:");
      steps.forEach((step, index) => {
        lines.push(`${index + 1}. ${step.title}. ${step.body}`);
      });
    }

    const sessionStatus = data.sessionStatus;
    let nextStep = "If this matches what they want, call compile_contract with this sessionId.";
    if (sessionStatus === "compiled") {
      nextStep =
        "Ask the user to reply yes to deploy, then call confirm_and_deploy with confirmed=true.";
    } else if (sessionStatus === "deployed") {
      nextStep = "Call get_integration_pack with this sessionId.";
    } else if (sessionStatus === "awaiting_approval" || sessionStatus === "opened") {
      nextStep = status.nextStep;
    } else if (status.status === "expired") {
      nextStep = status.nextStep;
    }

    const userMessage =
      status.status === "expired"
        ? `${status.userMessage}\n\n${lines.join("\n")}`
        : lines.join("\n");

    return {
      ok: status.status !== "expired",
      status: status.status === "expired" ? "expired" : "ok",
      sessionId: status.sessionId ?? id,
      userMessage,
      nextStep,
      data: {
        contractName: name || null,
        summary: summary || null,
        chainName: chainName || null,
        simulation: data.simulation ?? null,
      },
    };
  });
}
