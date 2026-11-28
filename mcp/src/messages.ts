/**
 * Turn an envelope into the text Cursor's model should read,
 * plus the same object as structured content.
 */

import type { McpEnvelope } from "./types.js";

export type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: McpEnvelope;
};

export function toolResult(envelope: McpEnvelope): ToolResult {
  const text = `${envelope.userMessage}\n\nAssistant next step: ${envelope.nextStep}`;
  return {
    content: [{ type: "text", text }],
    structuredContent: envelope,
  };
}
