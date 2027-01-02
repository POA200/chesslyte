-- Milestone 11: Voice Coach preferences, TTS audio cache, and usage tracking.
ALTER TABLE "UserSettings" ADD COLUMN "voiceEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "voiceId" VARCHAR(80) NOT NULL DEFAULT '',
ADD COLUMN "voiceSpeed" DOUBLE PRECISION NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "VoiceAudioClip" (
    "id" UUID NOT NULL,
    "cacheKey" VARCHAR(64) NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "voice" VARCHAR(80) NOT NULL,
    "format" VARCHAR(16) NOT NULL,
    "mimeType" VARCHAR(64) NOT NULL,
    "characterCount" INTEGER NOT NULL,
    "audio" BYTEA NOT NULL,
    "useCount" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceAudioClip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceUsageEvent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "characterCount" INTEGER NOT NULL DEFAULT 0,
    "success" BOOLEAN NOT NULL,
    "cached" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" VARCHAR(60),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceUsageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VoiceAudioClip_cacheKey_key" ON "VoiceAudioClip"("cacheKey");

-- CreateIndex
CREATE INDEX "VoiceAudioClip_lastUsedAt_idx" ON "VoiceAudioClip"("lastUsedAt");

-- CreateIndex
CREATE INDEX "VoiceUsageEvent_userId_createdAt_idx" ON "VoiceUsageEvent"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "VoiceUsageEvent" ADD CONSTRAINT "VoiceUsageEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
