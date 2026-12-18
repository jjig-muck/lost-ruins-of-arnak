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
    return { summary: parsed.summary, state: parsed.state };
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
