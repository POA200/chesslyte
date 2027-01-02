import { z } from "zod";
import { VOICE_SPEEDS } from "@/modules/voice-coach/types";

const voiceIdSchema = z
  .string()
  .trim()
  .max(80, "Voice identifier is too long.")
  .regex(
    /^[A-Za-z0-9 _.()\-]*$/,
    "Choose a valid voice identifier.",
  );

const speedSchema = z
  .number()
  .refine(
    (value): value is (typeof VOICE_SPEEDS)[number] =>
      (VOICE_SPEEDS as readonly number[]).includes(value),
    "Choose a supported playback speed.",
  );

export const voiceSettingsUpdateSchema = z
  .object({
    enabled: z.boolean().optional(),
    voiceId: voiceIdSchema.optional(),
    speed: speedSchema.optional(),
  })
  .refine(
    (value) =>
      value.enabled !== undefined ||
      value.voiceId !== undefined ||
      value.speed !== undefined,
    "No voice settings were supplied.",
  );

export type VoiceSettingsUpdateInput = z.infer<typeof voiceSettingsUpdateSchema>;

export const voiceSpeechRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Narration text is required.")
    .max(4_000, "Narration text is too long."),
  voiceId: voiceIdSchema.optional(),
});

export type VoiceSpeechRequestInput = z.infer<typeof voiceSpeechRequestSchema>;
