import { redirect } from "next/navigation";

export default function NewDeploymentRedirect() {
  redirect("/deploy");
}
