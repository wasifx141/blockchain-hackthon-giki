"use client";

/**
 * Pre-deploy review: plain-English summary + immutability acknowledgment.
 */
import type { DeployReviewSnapshot } from "@/lib/deploy/types";
import type { ConstructorInput } from "@/lib/pipeline/types";

type DeployReviewCardProps = {
  review: DeployReviewSnapshot;
  constructorInputs: readonly ConstructorInput[];
  constructorValues: readonly string[];
  behaviorNotes: string[];
  immutableAck: boolean;
  onImmutableAckChange: (value: boolean) => void;
  disabled?: boolean;
};

export function DeployReviewCard({
  review,
  constructorInputs,
  constructorValues,
  behaviorNotes,
  immutableAck,
  onImmutableAckChange,
  disabled,
}: DeployReviewCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/40 px-4 py-4 dark:border-border bg-background">
      <h3 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
        Review before deploy
      </h3>

      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Contract
          </dt>
          <dd className="mt-0.5 font-mono text-foreground">
            {review.contractName}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Network
          </dt>
          <dd className="mt-0.5 text-foreground">
            {review.networkName}{" "}
            <span className="font-mono text-xs text-muted-foreground">
              (chain ID {review.chainId})
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Owner after deploy
          </dt>
          <dd className="mt-0.5 break-all font-mono text-xs text-foreground">
            {review.ownerAddress}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            What it does
          </dt>
          <dd className="mt-0.5 leading-6 text-foreground">
            {review.summary}
          </dd>
        </div>
        {behaviorNotes.length > 0 ? (
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Key behavior
            </dt>
            <dd className="mt-1">
              <ul className="list-disc space-y-1 pl-5 text-foreground">
                {behaviorNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
        {constructorInputs.length > 0 ? (
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Constructor parameters
            </dt>
            <dd className="mt-1 space-y-1 font-mono text-xs text-foreground">
              {constructorInputs.map((input, index) => (
                <p key={`${input.name}-${index}`}>
                  {input.name || `arg${index}`} ({input.type}) ={" "}
                  {constructorValues[index]?.trim() || "—"}
                </p>
              ))}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Estimated gas fee
          </dt>
          <dd className="mt-0.5 font-mono text-foreground">
            {review.estimatedGasFeeLabel ?? "Pending simulation…"}
          </dd>
        </div>
      </dl>

      <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-foreground">
        <input
          type="checkbox"
          checked={immutableAck}
          disabled={disabled}
          onChange={(event) => onImmutableAckChange(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 rounded border-border"
        />
        <span>
          I understand this contract will be immutable once deployed. I cannot
          upgrade or undo the bytecode on-chain.
        </span>
      </label>
    </div>
  );
}

/** Default behavior bullets aligned with ChainPilot contract rules. */
export function defaultBehaviorNotes(
  requiresConstructorArgs: boolean,
): string[] {
  const notes = [
    "Deployer wallet becomes Ownable owner (msg.sender).",
    "Includes Pausable + ReentrancyGuard; pause blocks new deposits only.",
    "No selfdestruct / delegatecall patterns allowed by the compile pipeline.",
  ];
  if (requiresConstructorArgs) {
    notes.push("Constructor arguments are encoded into the creation transaction.");
  } else {
    notes.push("Zero constructor arguments — deploy data is bytecode only.");
  }
  return notes;
}
