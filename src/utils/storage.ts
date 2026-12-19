import type { ArnakGameState, CampaignProgress, GameMode, KutilChapterId, TempleBoardId } from '../types/arnak';

const STORAGE_KEY = 'arnak_mobile_save_v1';
const CAMPAIGN_STORAGE_KEY = 'arnak_kutil_campaign_v1';

export interface SavedArnakSummary {
  savedAt: number;
  boardId: TempleBoardId;
  mode: GameMode;
  round: number;
  difficulty: number;
  idols: number;
  campaignChapter?: KutilChapterId;
}

export function createDefaultCampaignProgress(): CampaignProgress {
  return {
    unlockedChapter: 1,
    records: {
      1: { cleared: false, bestScore: 0, achievementsDone: [] },
      2: { cleared: false, bestScore: 0, achievementsDone: [] },
      3: { cleared: false, bestScore: 0, achievementsDone: [] },
      4: { cleared: false, bestScore: 0, achievementsDone: [] },
    },
    carryOver: {
      carriedItemDefIds: [],
      rescuedAssistantDefId: null,
    },
  };
}

export function loadCampaignProgress(): CampaignProgress {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createDefaultCampaignProgress();
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    const base = createDefaultCampaignProgress();
    return {
      unlockedChapter: parsed.unlockedChapter ?? 1,
      records: {
        1: parsed.records?.[1] ?? base.records[1],
        2: parsed.records?.[2] ?? base.records[2],
        3: parsed.records?.[3] ?? base.records[3],
        4: parsed.records?.[4] ?? base.records[4],
      },
      carryOver: {
        carriedItemDefIds: Array.isArray(parsed.carryOver?.carriedItemDefIds)
          ? parsed.carryOver.carriedItemDefIds
          : [],
        rescuedAssistantDefId: parsed.carryOver?.rescuedAssistantDefId ?? null,
      },
    };
  } catch {
    return createDefaultCampaignProgress();
  }
}

export function saveCampaignProgress(progress: CampaignProgress): void {
  try {
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* 저장 실패 무시 */
  }
}

export function resetCampaignProgress(): CampaignProgress {
  const fresh = createDefaultCampaignProgress();
  try {
    localStorage.removeItem(CAMPAIGN_STORAGE_KEY);
  } catch {
    /* 무시 */
  }
  return fresh;
}

export function saveArnakGame(state: ArnakGameState): void {
  try {
    const summary: SavedArnakSummary = {
      savedAt: Date.now(),
      boardId: state.boardId,
      mode: state.mode,
      round: state.round,
      difficulty: state.rival.difficulty,
      idols: state.players[0]?.idolsOnBoard ?? 0,
      campaignChapter: state.campaign?.chapterId,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ summary, state }));
  } catch {
    /* 저장 실패 무시 */
  }
}

export function loadArnakGame(): { summary: SavedArnakSummary; state: ArnakGameState } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { summary?: SavedArnakSummary; state?: ArnakGameState };
    if (!parsed?.summary || !parsed?.state || !Array.isArray(parsed.state.players)) {
      return null;
    }
    const migratedState = parsed.state as ArnakGameState & {
      boardSites: Record<string, ArnakGameState['boardSites'][string] & { idolId?: string | null }>;
    };
    if (migratedState.pendingDigDiscount === undefined) {
      migratedState.pendingDigDiscount = null;
    }
    if (migratedState.campaign === undefined) {
      migratedState.campaign = null;
    }
    if (migratedState.boardSites) {
      for (const site of Object.values(migratedState.boardSites)) {
        if (!Array.isArray(site.idolIds)) {
          site.idolIds = site.idolId ? [site.idolId] : [];
          delete site.idolId;
        }
      }
    }
    return { summary: parsed.summary, state: migratedState };
  } catch {
    return null;
  }
}

export function clearArnakSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 무시 */
  }
}
