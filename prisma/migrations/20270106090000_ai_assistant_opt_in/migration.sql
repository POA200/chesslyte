-- AI assistant features are opt-in: new accounts start with AI assistance and
-- the floating assistant turned off.
ALTER TABLE "AiSettings" ALTER COLUMN "enabled" SET DEFAULT false;
ALTER TABLE "AiSettings" ALTER COLUMN "showFloatingAssistant" SET DEFAULT false;
