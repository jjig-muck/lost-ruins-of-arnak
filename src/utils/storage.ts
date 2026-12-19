import type { ArnakGameState, TempleBoardId } from '../types/arnak';

const STORAGE_KEY = 'arnak_mobile_save_v1';

export interface SavedArnakSummary {
  savedAt: number;
  boardId: TempleBoardId;
  mode: 'solo' | 'hotseat';
  round: number;
  difficulty: number;
  idols: number;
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
