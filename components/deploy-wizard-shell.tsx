"use client";

/**
 * Horizontal stage carousel for the deploy wizard.
 * Page scrolls smoothly; pipeline sticks below the app topbar without clipping.
 */
import { useRef, type ReactNode } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";

import {
  slideDirection,
  type DeployUiStage,
} from "@/lib/deploy/ui-stages";
import { cn } from "@/lib/utils";

const slideVariants: Variants = {
  enter: (direction: 1 | -1) => ({
    x: direction > 0 ? 40 : -40,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: 1 | -1) => ({
    x: direction > 0 ? -40 : 40,
    opacity: 0,
  }),
};

type DeployWizardShellProps = {
  stage: DeployUiStage;
  /** Sticky pipeline / stepper above the sliding stage. */
  header?: ReactNode;
  children: ReactNode;
  className?: string;
  viewportClassName?: string;
};

export function DeployWizardShell({
  stage,
  header,
  children,
  className,
  viewportClassName,
}: DeployWizardShellProps) {
  const prevStageRef = useRef(stage);
  const directionRef = useRef<1 | -1>(1);

  if (prevStageRef.current !== stage) {
    directionRef.current = slideDirection(prevStageRef.current, stage);
    prevStageRef.current = stage;
  }

  const direction = directionRef.current;

  return (
    <div className={cn("flex flex-col gap-5 md:gap-6", className)}>
      {header ? (
        // top-14 = app topbar height; avoid overflow-hidden ancestors (they crop sticky).
        <div className="sticky top-14 z-10 -mx-1 px-1 pb-2 pt-1">
          <div className="rounded-[inherit] bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
            {header}
          </div>
        </div>
      ) : null}

      {/* overflow-x-clip only — vertical page scroll stays smooth, sticky works */}
      <div className={cn("relative overflow-x-clip", viewportClassName)}>
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={stage}
            role="group"
            aria-label={`Deploy stage: ${stage}`}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            className="w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
