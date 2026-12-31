import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { FloatingAiAssistant } from "@/components/ai/floating-ai-assistant";
import type { AiSettingsData } from "@/modules/ai-assistant/types";
import { getAiConfig } from "@/server/ai/config";
import { getAiSettingsForUser } from "@/server/ai/settings";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  let aiConfig = getAiConfig();
  let aiSettings: AiSettingsData = {
    enabled: true,
    explanationStyle: "BEGINNER",
    showFloatingAssistant: true,
  };
  try {
    aiSettings = await getAiSettingsForUser(user.id);
  } catch {
    // AI settings are optional; chess features must never depend on them.
  }
  if (!aiConfig.globallyEnabled) {
    aiConfig = { ...aiConfig, configured: false, config: null };
  }

  return (
    <div className="min-h-dvh bg-background">
      <AppSidebar />
      <div className="flex min-h-dvh flex-col lg:pl-[17rem]">
        <AppHeader user={user} />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 focus:outline-none"
        >
          <div className="app-main-inner mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {children}
          </div>
        </main>
      </div>
      <FloatingAiAssistant
        configured={aiConfig.configured}
        model={aiConfig.configured ? aiConfig.model : null}
        settings={aiSettings}
      />
    </div>
  );
}
