import { Award, Home, RotateCcw } from 'lucide-react';
import { calculateFinalScores } from '../engine/arnakEngine';
import type { ArnakGameState } from '../types/arnak';

interface FinalScoreModalProps {
  state: ArnakGameState;
  onRestart: () => void;
  onBackToLobby: () => void;
}

export function FinalScoreModal({ state, onRestart, onBackToLobby }: FinalScoreModalProps) {
  if (state.phase !== 'game_over') return null;

  const standings = calculateFinalScores(state);
  const winner = standings[0];

  return (
    <div className="ak-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ak-modal-card">
        <div className="ak-final-head">
          <div className="ak-final-icon">
            <Award size={26} />
          </div>
          <div>
            <h2>탐험 완료 · 최종 점수표</h2>
            <p>
              우승: <strong>{winner.name}</strong> ({winner.total} VP)
            </p>
          </div>
        </div>

        <div className="ak-score-list">
          {standings.map((row, idx) => (
            <div key={row.name} className={`ak-score-card ${idx === 0 ? 'is-winner' : ''}`}>
              <div className="ak-score-top">
                <span className="ak-rank">{idx + 1}위</span>
                <strong>{row.name}</strong>
                <span className="ak-total-vp">{row.total} VP</span>
              </div>
              <div className="ak-score-breakdown">
                <span>연구 {row.researchVp}</span>
                <span>사원 {row.templeVp}</span>
                <span>우상 {row.idolVp}</span>
                <span>수호자 {row.guardianVp}</span>
                <span>카드 {row.cardsVp}</span>
                {row.fearPenalty < 0 && <span className="is-neg">공포 {row.fearPenalty}</span>}
              </div>
            </div>
          ))}
        </div>

        <div className="ak-modal-actions">
          <button type="button" className="ak-btn ak-btn-primary" onClick={onRestart}>
            <RotateCcw size={15} />
            <span>다시 탐험</span>
          </button>
          <button type="button" className="ak-btn ak-btn-ghost" onClick={onBackToLobby}>
            <Home size={15} />
            <span>로비로</span>
          </button>
        </div>
      </div>
    </div>
  );
}
