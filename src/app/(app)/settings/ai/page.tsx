import type { Metadata } from "next";
import { AiSettingsForm } from "@/components/ai/ai-settings-form";
import { requireUser } from "@/server/auth/session";
import { getAiStatusForUser, getAiUsageSummary } from "@/server/ai/settings";

export const metadata: Metadata = {
  title: "AI Settings",
};

export default async function AiSettingsPage() {
  const user = await requireUser();
  const [status, usage] = await Promise.all([
    getAiStatusForUser(user.id),
    getAiUsageSummary(user.id),
  ]);
  return <AiSettingsForm status={status} usage={usage} />;
}
