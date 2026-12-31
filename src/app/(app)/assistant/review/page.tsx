import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { GameReviewWorkspace } from "@/components/ai/game-review-workspace";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { getAiStatusForUser } from "@/server/ai/settings";
import { listGameHistory } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "AI Game Review",
};

export default async function GameReviewPage() {
  const user = await requireUser();
  const [status, games] = await Promise.all([
    getAiStatusForUser(user.id),
    listGameHistory(user.id, 50),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI game review"
        description="Stockfish analyzes critical moments on the server, then the AI tutor explains the verified engine results in plain language."
        actions={
          <Button variant="outline" asChild>
            <Link href="/assistant">Assistant</Link>
          </Button>
        }
      />
      {!status.settings.enabled ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>AI assistance is turned off</CardTitle>
            <CardDescription>
              Enable AI in settings to generate reviews. Your completed games and
              manual analysis remain available.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/settings/ai">AI settings</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/analysis">Open Analysis</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <GameReviewWorkspace
          games={games}
          initialStyle={status.settings.explanationStyle}
        />
      )}
    </div>
  );
}
