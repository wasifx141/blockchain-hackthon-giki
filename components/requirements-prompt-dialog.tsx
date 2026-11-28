"use client";

/**
 * Copy a ChainPilot-aware prompt for an external LLM, then paste the reply
 * into Chat (inline when already on /chat, or navigate from elsewhere).
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardCopy, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useCopiedState } from "@/lib/client/use-copied-state";
import { savePendingRequirements } from "@/lib/client/deploy-draft";
import { buildRequirementsPrompt } from "@/lib/chat/build-requirements-prompt";

type RequirementsPromptDialogProps = {
  /** When set, paste stays on this page instead of navigating to /chat. */
  onSubmitToChat?: (requirements: string) => void;
  triggerClassName?: string;
  triggerSize?: "default" | "sm" | "lg" | "icon";
};

export function RequirementsPromptDialog({
  onSubmitToChat,
  triggerClassName,
  triggerSize = "default",
}: RequirementsPromptDialogProps = {}) {
  const router = useRouter();
  const prompt = useMemo(() => buildRequirementsPrompt(), []);
  const { copy, isCopied, error, clearError } = useCopiedState();
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const inline = typeof onSubmitToChat === "function";

  async function handleCopy() {
    clearError();
    await copy("requirements-prompt", prompt);
  }

  function handleUseInChat() {
    const trimmed = response.trim();
    if (!trimmed) {
      return;
    }
    if (inline) {
      onSubmitToChat(trimmed);
      setOpen(false);
      setResponse("");
      return;
    }
    savePendingRequirements(trimmed);
    setOpen(false);
    setResponse("");
    router.push("/chat");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size={triggerSize}
          className={triggerClassName}
        >
          <Sparkles /> Requirements
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>External requirements</DialogTitle>
          <DialogDescription>
            Copy this prompt into Cursor or ChatGPT, then paste the checklist
            back here to generate in Chat.
          </DialogDescription>
        </DialogHeader>

        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>
            <span className="text-foreground">Copy prompt</span> to your LLM.
          </li>
          <li>Paste its checklist reply below.</li>
          <li>
            Choose{" "}
            <span className="text-foreground">
              {inline ? "Send to chat" : "Open in Chat"}
            </span>
            .
          </li>
        </ol>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button type="button" onClick={() => void handleCopy()}>
            {isCopied("requirements-prompt") ? (
              <>
                <Check /> Copied
              </>
            ) : (
              <>
                <ClipboardCopy /> Copy prompt
              </>
            )}
          </Button>
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "Hide preview" : "Preview prompt"}
          </button>
        </div>

        {error ? (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {showPreview ? (
          <pre className="max-h-40 overflow-auto rounded-md border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap">
            {prompt}
          </pre>
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="llm-requirements-response"
            className="text-sm font-medium text-foreground"
          >
            Paste LLM response
          </label>
          <Textarea
            id="llm-requirements-response"
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            placeholder="Paste the requirements checklist…"
            className="min-h-[120px]"
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!response.trim()}
            onClick={handleUseInChat}
          >
            {inline ? "Send to chat" : "Open in Chat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
