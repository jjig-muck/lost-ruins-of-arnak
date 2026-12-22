import { createInitialMeRecords } from '../data/missingExpeditionCampaign';
import type {
  ArnakGameState,
  CampaignProgress,
  CampaignSeries,
  ExpansionConfig,
  GameMode,
  KutilChapterId,
  LeaderId,
  MeChapterId,
  SmartAiDifficulty,
  TempleBoardId,
} from '../types/arnak';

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
  campaignSeries?: CampaignSeries;
  meChapter?: MeChapterId;
  playerCount?: number;
  smartAiDifficulty?: SmartAiDifficulty;
  leaderId?: LeaderId;
  expansions?: ExpansionConfig;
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
    meUnlockedChapter: 1,
    meRecords: createInitialMeRecords(),
  };
}

export function loadCampaignProgress(): CampaignProgress {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createDefaultCampaignProgress();
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    const base = createDefaultCampaignProgress();
    const meRecs = createInitialMeRecords();
    if (parsed.meRecords) {
      ([1, 2, 3, 4, 5, 6] as MeChapterId[]).forEach((ch) => {
        if (parsed.meRecords?.[ch]) meRecs[ch] = parsed.meRecords[ch];
      });
    }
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
      meUnlockedChapter: parsed.meUnlockedChapter ?? 1,
      meRecords: meRecs,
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
      campaignSeries: state.campaign?.series,
      meChapter: state.campaign?.meChapterId,
      playerCount: state.players.length,
      smartAiDifficulty: state.smartAiDifficulty,
      leaderId: state.players[0]?.leaderId,
      expansions: state.expansions,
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
    if (!migratedState.templeStacks) {
      const vp11 = Math.min(2, migratedState.templeSupply?.vp11 ?? 2);
      const vp6Total = Math.min(4, migratedState.templeSupply?.vp6 ?? 4);
      const vp2Total = Math.min(6, migratedState.templeSupply?.vp2 ?? 6);
      const vp6_ab = Math.ceil(vp6Total / 2);
      const vp6_bc = vp6Total - vp6_ab;
      const vp2_a = Math.min(2, vp2Total);
      const vp2_b = Math.min(2, Math.max(0, vp2Total - 2));
      const vp2_c = Math.min(2, Math.max(0, vp2Total - 4));
      migratedState.templeStacks = {
        vp11_abc: vp11,
        vp6_ab,
        vp6_bc,
        vp2_a,
        vp2_b,
        vp2_c,
      };
      migratedState.templeSupply = {
        vp11,
        vp6: vp6_ab + vp6_bc,
        vp2: vp2_a + vp2_b + vp2_c,
      };
    }
    for (const p of migratedState.players) {
      if (p.glassSpace === undefined) p.glassSpace = 0;
      if (p.bookSpace === undefined) p.bookSpace = 0;
    }
    if (migratedState.boardId === 'snake' && !Array.isArray(migratedState.snakeTrackAssistants)) {
      migratedState.snakeTrackAssistants = [];
    }
    if (migratedState.boardId === 'owl' && !migratedState.owlNestClaims) {
      migratedState.owlNestClaims = {};
    }
    if (migratedState.boardId === 'tree' && !migratedState.treePedestalsUsed) {
      migratedState.treePedestalsUsed = {
        tier3: [false, false, false, false],
        tier5: [false, false, false, false],
      };
    }
    if (migratedState.boardId === 'spider' && !Array.isArray(migratedState.spiderAltars)) {
      migratedState.spiderAltars = [];
    }
    // 구 세이브 자동 보정: 쿠틸 캠페인 제2장(생존자) 시작 상자 우상 1개 미지급 상태 복구
    if (
      migratedState.mode === 'campaign' &&
      (migratedState.campaign?.series ?? 'kutil') === 'kutil' &&
      migratedState.campaign?.chapterId === 2 &&
      !migratedState.campaign.startingIdolGranted
    ) {
      const p0 = migratedState.players[0];
      if (p0 && p0.glassTier < 4 && p0.idolsOnBoard === 0 && !p0.idolSlotsUsed.some(Boolean)) {
        p0.idolsOnBoard = 1;
      }
      migratedState.campaign.startingIdolGranted = true;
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
