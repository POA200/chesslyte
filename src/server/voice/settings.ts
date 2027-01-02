import "server-only";
import {
  DEFAULT_VOICE_SETTINGS,
  normalizeVoiceSpeed,
  type VoiceSettings,
  type VoiceStatusData,
} from "@/modules/voice-coach/types";
import { prisma } from "@/server/db/client";
import { getPublicVoiceConfig } from "./config";
import { getVoiceUsageSummary } from "./rate-limit";

export async function getVoiceSettingsForUser(
  userId: string,
): Promise<VoiceSettings> {
  const row = await prisma.userSettings.findUnique({
    where: { userId },
    select: { voiceEnabled: true, voiceId: true, voiceSpeed: true },
  });
  if (!row) return { ...DEFAULT_VOICE_SETTINGS };
  return {
    enabled: row.voiceEnabled,
    voiceId: row.voiceId ?? "",
    speed: normalizeVoiceSpeed(row.voiceSpeed),
  };
}

export interface UpdateVoiceSettingsInput {
  enabled?: boolean;
  voiceId?: string;
  speed?: number;
}

export async function updateVoiceSettingsForUser(
  userId: string,
  input: UpdateVoiceSettingsInput,
): Promise<VoiceSettings> {
  const current = await prisma.userSettings.findUnique({
    where: { userId },
    select: { voiceEnabled: true, voiceId: true, voiceSpeed: true },
  });
  const nextEnabled = input.enabled ?? current?.voiceEnabled ?? false;
  const nextVoiceId = input.voiceId ?? current?.voiceId ?? "";
  const nextSpeed = normalizeVoiceSpeed(
    input.speed ?? current?.voiceSpeed ?? 1,
  );
  const row = await prisma.userSettings.upsert({
    where: { userId },
    create: {
      userId,
      voiceEnabled: nextEnabled,
      voiceId: nextVoiceId.slice(0, 80),
      voiceSpeed: nextSpeed,
    },
    update: {
      voiceEnabled: nextEnabled,
      voiceId: nextVoiceId.slice(0, 80),
      voiceSpeed: nextSpeed,
    },
    select: { voiceEnabled: true, voiceId: true, voiceSpeed: true },
  });
  return {
    enabled: row.voiceEnabled,
    voiceId: row.voiceId ?? "",
    speed: normalizeVoiceSpeed(row.voiceSpeed),
  };
}

export async function getVoiceStatusForUser(
  userId: string,
): Promise<VoiceStatusData> {
  const config = getPublicVoiceConfig();
  const [settings, usage] = await Promise.all([
    getVoiceSettingsForUser(userId).catch(() => ({ ...DEFAULT_VOICE_SETTINGS })),
    getVoiceUsageSummary(userId),
  ]);
  return {
    ...config,
    settings,
    usage,
  };
}
