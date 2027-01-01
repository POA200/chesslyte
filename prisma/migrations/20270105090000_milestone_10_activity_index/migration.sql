-- Supports global daily/weekly/monthly XP leaderboards over ActivityEvent.
CREATE INDEX "ActivityEvent_occurredAt_idx" ON "ActivityEvent"("occurredAt");
