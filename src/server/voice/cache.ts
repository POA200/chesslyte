import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/server/db/client";

export interface VoiceCacheKeyInput {
  model: string;
  voice: string;
  format: string;
  instructions: string;
  text: string;
}

/**
 * Content-addressed cache key. Changing the model, voice, format, delivery
 * instructions, or spoken text produces a different key, so cached audio is
 * never reused with the wrong voice or pronunciation.
 */
export function buildVoiceCacheKey(input: VoiceCacheKeyInput): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.model,
        input.voice,
        input.format,
        input.instructions,
        input.text,
      ]),
    )
    .digest("hex");
}

export interface CachedVoiceClip {
  id: string;
  audio: Uint8Array;
  mimeType: string;
  format: string;
  voice: string;
}

export async function findCachedVoiceClip(
  cacheKey: string,
): Promise<CachedVoiceClip | null> {
  try {
    const row = await prisma.voiceAudioClip.findUnique({
      where: { cacheKey },
      select: {
        id: true,
        audio: true,
        mimeType: true,
        format: true,
        voice: true,
      },
    });
    if (!row) return null;
    void prisma.voiceAudioClip
      .update({
        where: { id: row.id },
        data: { lastUsedAt: new Date(), useCount: { increment: 1 } },
      })
      .catch(() => undefined);
    return {
      id: row.id,
      audio: new Uint8Array(row.audio),
      mimeType: row.mimeType,
      format: row.format,
      voice: row.voice,
    };
  } catch (error) {
    console.error("Failed to read voice audio cache:", error);
    return null;
  }
}

export interface StoreVoiceClipInput {
  cacheKey: string;
  provider: string;
  model: string;
  voice: string;
  format: string;
  mimeType: string;
  characterCount: number;
  audio: Uint8Array;
}

export async function storeVoiceClip(input: StoreVoiceClipInput): Promise<void> {
  try {
    await prisma.voiceAudioClip.upsert({
      where: { cacheKey: input.cacheKey },
      create: {
        cacheKey: input.cacheKey,
        provider: input.provider,
        model: input.model,
        voice: input.voice,
        format: input.format,
        mimeType: input.mimeType,
        characterCount: input.characterCount,
        audio: Buffer.from(input.audio),
      },
      update: {
        provider: input.provider,
        model: input.model,
        voice: input.voice,
        format: input.format,
        mimeType: input.mimeType,
        characterCount: input.characterCount,
        audio: Buffer.from(input.audio),
        lastUsedAt: new Date(),
      },
    });
  } catch (error) {
    // A cache failure must never prevent narration from being returned.
    console.error("Failed to store voice audio cache:", error);
  }
}

export async function pruneVoiceAudioCache(maxClips: number): Promise<void> {
  try {
    const count = await prisma.voiceAudioClip.count();
    const overflow = count - Math.max(1, maxClips);
    if (overflow <= 0) return;
    const oldest = await prisma.voiceAudioClip.findMany({
      orderBy: { lastUsedAt: "asc" },
      take: overflow,
      select: { id: true },
    });
    if (oldest.length === 0) return;
    await prisma.voiceAudioClip.deleteMany({
      where: { id: { in: oldest.map((item) => item.id) } },
    });
  } catch (error) {
    console.error("Failed to prune voice audio cache:", error);
  }
}

export async function countCachedVoiceClips(): Promise<number> {
  try {
    return await prisma.voiceAudioClip.count();
  } catch {
    return 0;
  }
}
