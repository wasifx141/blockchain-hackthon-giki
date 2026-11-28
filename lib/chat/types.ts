/**
 * Client-safe chat history types (API + UI).
 */

import type { SimulationModel } from "@/lib/simulation/types";

export type ChatSessionSummary = {
  id: string;
  title: string;
  preview: string | null;
  updatedAt: number;
  createdAt: number;
};

export type ChatHistoryMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
};

export type ChatSessionDetail = ChatSessionSummary & {
  messages: ChatHistoryMessage[];
  lastContract: {
    contractSource: string;
    contractName: string;
    chainId: number;
    summary?: string;
    simulation?: SimulationModel;
  } | null;
};
