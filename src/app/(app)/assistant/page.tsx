import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { AssistantChat } from "@/components/ai/assistant-chat";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { listAiConversations } from "@/server/ai/conversations";
import {
  getAiSettingsForUser,
  getAiStatusForUser,
  getAiUsageSummary,
} from "@/server/ai/settings";

export const metadata: Metadata = {
  title: "AI Assistant",
};

export default async function AssistantPage() {
  const user = await requireUser();
  const [status, conversations, usage] = await Promise.all([
    getAiStatusForUser(user.id),
    listAiConversations(user.id),
    getAiUsageSummary(user.id),
  ]);
  const settings = await getAiSettingsForUser(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="A contextual chess tutor. It receives only the verified context relevant to your request and never makes moves in live games."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/assistant/review">Review a game</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/coach">Coach plan</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/settings/ai">AI settings</Link>
            </Button>
          </>
        }
      />

      {!settings.enabled ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>AI assistance is turned off</CardTitle>
            <CardDescription>
              AI features are off by default, so the floating assistant is hidden
              and AI requests are disabled for your account. Turn AI on in
              settings whenever you want to use the assistant. Every chess
              feature continues to work normally.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/settings/ai">Open AI settings</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <AssistantChat
          configured={status.configured}
          model={status.model}
          initialStyle={settings.explanationStyle}
          initialConversations={conversations}
        />
      )}

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Usage this session</CardTitle>
          <CardDescription>
            Requests and tokens recorded on your account. Server-side rate limits
            protect against accidental overuse.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Requests today</p>
            <p className="text-xl font-semibold tabular-nums">{usage.requestsToday}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Failed today</p>
            <p className="text-xl font-semibold tabular-nums">{usage.failedToday}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Tokens today</p>
            <p className="text-xl font-semibold tabular-nums">
              {usage.inputTokensToday + usage.outputTokensToday}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">All-time requests</p>
            <p className="text-xl font-semibold tabular-nums">{usage.requestsTotal}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
