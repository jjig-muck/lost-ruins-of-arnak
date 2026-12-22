import { useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Home, RotateCcw, Trophy } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { KUTIL_CHAPTERS, evaluateCampaignAchievements } from '../data/kutilCampaign';
import { calculateFinalScores } from '../engine/arnakEngine';
import type { ArnakGameState, KutilChapterId } from '../types/arnak';
import { assetUrl } from '../utils/assets';

interface FinalScoreModalProps {
  state: ArnakGameState;
  onRestart: () => void;
  onBackToLobby: () => void;
  onProceedNextChapter?: (nextChapter: KutilChapterId, pickedItemDefId: string | null) => void;
}

export function FinalScoreModal({
  state,
  onRestart,
  onBackToLobby,
  onProceedNextChapter,
}: FinalScoreModalProps) {
  const [pickedCarryItemId, setPickedCarryItemId] = useState<string>('');

  if (state.phase !== 'game_over') return null;

  const standings = calculateFinalScores(state);
  const winner = standings[0];
  const isCampaign = state.mode === 'campaign' && Boolean(state.campaign);
  const chapterDef = isCampaign && state.campaign ? KUTIL_CHAPTERS[state.campaign.chapterId] : null;
  const achievements = isCampaign ? evaluateCampaignAchievements(state) : [];

  // 1~3챕터 계승 도구 후보 (내 덱의 도구 우선, 없으면 도구 덱 상위 3장)
  const player = state.players[0];
  const deckItemDefIds = isCampaign
    ? Array.from(
        new Set(
          [...player.deck, ...player.hand, ...player.playArea, ...player.discard]
            .filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'item')
            .map((c) => c.defId),
        ),
      ).slice(0, 6)
    : [];
  const carryCandidates =
    deckItemDefIds.length > 0
      ? deckItemDefIds
      : state.itemDeck.slice(0, 3).map((c) => c.defId);
  const effectiveCarryItem =
    carryCandidates.includes(pickedCarryItemId)
      ? pickedCarryItemId
      : (carryCandidates[0] ?? '');

  return (
    <div className="ak-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ak-modal-card ak-final-card">
        <div className="ak-final-head">
          <div className="ak-final-icon">
            <Award size={26} />
          </div>
          <div>
            <h2>{chapterDef ? chapterDef.outroTitleKo : '탐험 완료 · 최종 점수표'}</h2>
            <p>
              우승: <strong>{winner.name}</strong> ({winner.total} VP)
              {winner.tiebreakerNoteKo && (
                <small style={{ display: 'block', color: '#facc15' }}>※ {winner.tiebreakerNoteKo}</small>
              )}
            </p>
          </div>
        </div>

        {chapterDef && (
          <p className="ak-campaign-outro">{chapterDef.outroBodyKo}</p>
        )}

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
                {Boolean(row.owlNestVp && row.owlNestVp > 0) && <span className="is-pos">둥지 +{row.owlNestVp}</span>}
                {Boolean(row.spiderAltarVp && row.spiderAltarVp > 0) && <span className="is-pos">제단 +{row.spiderAltarVp}</span>}
                {row.campaignVp > 0 && <span className="is-pos">캠페인 +{row.campaignVp}</span>}
                {row.campaignVp < 0 && <span className="is-neg">어둠석판 {row.campaignVp}</span>}
                {row.fearPenalty < 0 && <span className="is-neg">공포 {row.fearPenalty}</span>}
              </div>
            </div>
          ))}
        </div>

        {isCampaign && achievements.length > 0 && (
          <div className="ak-final-ach">
            <strong>
              <Trophy size={13} /> 달성 업적 ({achievements.filter((a) => a.done).length}/{achievements.length})
            </strong>
            <div className="ak-ach-list">
              {achievements.map((a) => (
                <div key={a.id} className={`ak-ach-item ${a.done ? 'is-done' : ''}`}>
                  <CheckCircle2 size={14} />
                  <div>
                    <strong>{a.titleKo}</strong>
                    <small>{a.descKo}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {isCampaign && state.campaign && state.campaign.chapterId < 4 && carryCandidates.length > 0 && (
          <div className="ak-final-carry">
            <strong>다음 챕터로 계승할 도구 1장을 선택하세요</strong>
            <div className="ak-carry-grid">
              {carryCandidates.map((defId) => {
                const def = ALL_CARD_DEFS[defId];
                if (!def) return null;
                return (
                  <button
                    key={defId}
                    type="button"
                    className={`ak-carry-card ${effectiveCarryItem === defId ? 'is-active' : ''}`}
                    onClick={() => setPickedCarryItemId(defId)}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <span>{def.nameKo}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="ak-modal-actions">
          {isCampaign && state.campaign && state.campaign.chapterId < 4 && onProceedNextChapter && (
            <button
              type="button"
              className="ak-btn ak-btn-primary"
              onClick={() =>
                onProceedNextChapter(
                  (state.campaign!.chapterId + 1) as KutilChapterId,
                  effectiveCarryItem || null,
                )
              }
            >
              <span>제{state.campaign.chapterId + 1}장 시작</span>
              <ChevronRight size={15} />
            </button>
          )}
          <button type="button" className="ak-btn ak-btn-gold" onClick={onRestart}>
            <RotateCcw size={15} />
            <span>다시 도전</span>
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
