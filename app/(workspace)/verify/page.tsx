import { redirect } from "next/navigation";

/**
 * Verify moved into Settings → Verify.
 * Keep this route so old links still land in the right place.
 */
export default function VerifyPage() {
  redirect("/settings?tab=verify");
}
