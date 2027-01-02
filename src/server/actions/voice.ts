"use server";

import { revalidatePath } from "next/cache";
import type { VoiceSettings } from "@/modules/voice-coach/types";
import { getSessionUser } from "@/server/auth/session";
import { getVoiceConfig } from "@/server/voice/config";
import { updateVoiceSettingsForUser } from "@/server/voice/settings";
import { voiceSettingsUpdateSchema } from "@/server/validation/voice";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function updateVoiceSettingsAction(
  input: unknown,
): Promise<ActionResult<VoiceSettings>> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, error: "Please sign in to save voice settings." };
  }
  const parsed = voiceSettingsUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid voice settings.",
    };
  }
  if (parsed.data.voiceId !== undefined && parsed.data.voiceId !== "") {
    const config = getVoiceConfig();
    const allowed = new Set(config.voices.map((voice) => voice.id));
    if (allowed.size > 0 && !allowed.has(parsed.data.voiceId)) {
      return { ok: false, error: "Choose an available voice." };
    }
  }
  try {
    const settings = await updateVoiceSettingsForUser(user.id, parsed.data);
    revalidatePath("/settings/voice");
    return { ok: true, data: settings };
  } catch (error) {
    console.error("Failed to update voice settings:", error);
    return {
      ok: false,
      error: "We couldn't save your voice settings. Please try again.",
    };
  }
}
