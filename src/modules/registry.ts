import { aiAssistantModule } from "./ai-assistant";
import { analysisModule } from "./analysis";
import { authModule } from "./auth";
import { checkmatePatternsModule } from "./checkmate-patterns";
import { chessCoreModule } from "./chess";
import { chessStylesModule } from "./chess-styles";
import { dashboardModule } from "./dashboard";
import { endgameModule } from "./endgame";
import { engineModule } from "./engine";
import { leaderboardsModule } from "./leaderboards";
import { middlegameModule } from "./middlegame";
import { multiplayerModule } from "./multiplayer";
import { openingsModule } from "./openings";
import { practiceModule } from "./practice";
import { progressModule } from "./progress";
import { puzzlesModule } from "./puzzles";
import { settingsModule } from "./settings";
import { trapsModule } from "./traps";
import { voiceCoachModule } from "./voice-coach/module";

/**
 * Single source of truth for the Chesslyte product modules and their honest
 * implementation status. Navigation, hubs, and placeholder pages all read
 * from this registry so nothing claims functionality that is not built yet.
 */
export const moduleRegistry = {
  auth: authModule,
  dashboard: dashboardModule,
  chessCore: chessCoreModule,
  engine: engineModule,
  openings: openingsModule,
  traps: trapsModule,
  middlegame: middlegameModule,
  endgame: endgameModule,
  checkmatePatterns: checkmatePatternsModule,
  chessStyles: chessStylesModule,
  practice: practiceModule,
  puzzles: puzzlesModule,
  multiplayer: multiplayerModule,
  analysis: analysisModule,
  aiAssistant: aiAssistantModule,
  progress: progressModule,
  leaderboards: leaderboardsModule,
  settings: settingsModule,
  voiceCoach: voiceCoachModule,
} as const;

export type ModuleKey = keyof typeof moduleRegistry;

export const moduleList = Object.values(moduleRegistry);

export type { ModuleDefinition, ModuleStatus } from "./types";
export { MODULE_STATUS_LABELS } from "./types";
