import type { Metadata } from "next";

import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "ChainPilot — Deploy real smart contracts by describing them",
  description:
    "Describe what you want, review audited Solidity, and deploy to Ethereum, Base, Arbitrum and more in minutes — no blockchain expertise needed.",
};

/**
 * Marketing landing. Previous verify/home UI moved to /verify (not deleted).
 */
export default function Home() {
  return <LandingPage />;
}
