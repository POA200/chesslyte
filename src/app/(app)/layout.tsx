import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { FloatingAiAssistant } from "@/components/ai/floating-ai-assistant";
import type { AiSettingsData } from "@/modules/ai-assistant/types";
import { getAiConfig } from "@/server/ai/config";
import { DEFAULT_AI_SETTINGS, getAiSettingsForUser } from "@/server/ai/settings";
import { requireUser } from "@/server/auth/session";
import { DEFAULT_PREFERENCES, getPreferences } from "@/server/db/queries/settings";
import { getNotificationCenter } from "@/server/notifications/queries";
import { UserPreferencesProvider } from "@/components/providers/user-preferences-provider";
import { ThemeAccountSync } from "@/components/providers/theme-account-sync";
import { VoiceCoachProvider } from "@/components/voice/voice-coach-provider";
import { DEFAULT_VOICE_SETTINGS } from "@/modules/voice-coach/types";
import { getPublicVoiceConfig, getVoiceConfig } from "@/server/voice/config";
import { getVoiceSettingsForUser } from "@/server/voice/settings";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  let aiConfig = getAiConfig();
  let aiSettings: AiSettingsData = DEFAULT_AI_SETTINGS;
  try {
    aiSettings = await getAiSettingsForUser(user.id);
  } catch {
    // AI settings are optional; chess features must never depend on them.
  }
  if (!aiConfig.globallyEnabled) {
    aiConfig = { ...aiConfig, configured: false, config: null };
  }
  const [preferencesResult, notificationResult, voiceSettingsResult] =
    await Promise.allSettled([
      getPreferences(user.id),
      getNotificationCenter(user.id),
      getVoiceSettingsForUser(user.id),
    ]);
  const preferences =
    preferencesResult.status === "fulfilled"
      ? preferencesResult.value
      : DEFAULT_PREFERENCES;
  const notificationCenter =
    notificationResult.status === "fulfilled"
      ? notificationResult.value
      : { unreadCount: 0, items: [] };
  const voiceSettings =
    voiceSettingsResult.status === "fulfilled"
      ? voiceSettingsResult.value
      : DEFAULT_VOICE_SETTINGS;
  const voiceConfig = getPublicVoiceConfig(getVoiceConfig());

  return (
    <UserPreferencesProvider
      preferences={{
        boardTheme: preferences.boardTheme,
        pieceSet: preferences.pieceSet,
        soundEnabled: preferences.soundEnabled,
        showCoordinates: preferences.showCoordinates,
        legalMoveIndicators: preferences.legalMoveIndicators,
        highlightLastMove: preferences.highlightLastMove,
        highlightCheck: preferences.highlightCheck,
        animationSpeed: preferences.animationSpeed,
        premoveMode: preferences.premoveMode,
        autoQueen: preferences.autoQueen,
        confirmResignation: preferences.confirmResignation,
        confirmDrawOffers: preferences.confirmDrawOffers,
        boardOrientation: preferences.boardOrientation,
        defaultTimeControl: preferences.defaultTimeControl,
        defaultEngineStrength: preferences.defaultEngineStrength,
      }}
    >
      <VoiceCoachProvider initialSettings={voiceSettings} config={voiceConfig}>
        <ThemeAccountSync theme={preferences.theme} />
        <div className="min-h-dvh bg-background">
          <AppSidebar />
          <div className="flex min-h-dvh flex-col lg:pl-[17rem]">
            <AppHeader user={user} notifications={notificationCenter} />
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
      </VoiceCoachProvider>
    </UserPreferencesProvider>
  );
}
