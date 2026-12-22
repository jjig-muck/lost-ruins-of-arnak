import { useState } from 'react';
import { BookOpen, CheckCircle2, Coins, Lock, Minus, Plus, ShieldAlert, Trophy, Waves, X } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { GUARDIAN_MAP } from '../data/arnakTiles';
import {
  KUTIL_CHAPTERS,
  evaluateCampaignAchievements,
  getFloodedBasicSlots,
} from '../data/kutilCampaign';
import { ME_CHAPTERS, evaluateMeCampaignAchievements } from '../data/missingExpeditionCampaign';
import { calculateFinalScores, getActivePlayer, solveTravelPayment } from '../engine/arnakEngine';
import type { ArnakGameState, ResourceKey } from '../types/arnak';
import { RESOURCE_ICON_MAP, TRAVEL_EMOJI, TRAVEL_LABEL_KO, assetUrl } from '../utils/assets';

interface CampaignModalProps {
  state: ArnakGameState;
  infoOpen: boolean;
  onDismissStory: () => void;
  onCloseInfo: () => void;
  onOvercomeTunnel: (cardUids: string[], coinsSpent: number) => void;
}

export function CampaignModal({
  state,
  infoOpen,
  onDismissStory,
  onCloseInfo,
  onOvercomeTunnel,
}: CampaignModalProps) {
  const [pickedCardUids, setPickedCardUids] = useState<string[]>([]);
  const [coinsForPlanes, setCoinsForPlanes] = useState(0);

  if (state.mode !== 'campaign' || !state.campaign) return null;

  const isMeSeries = state.campaign.series === 'missing_expedition';
  const meCh = isMeSeries ? ME_CHAPTERS[state.campaign.meChapterId ?? 1] : null;
  const ch = KUTIL_CHAPTERS[state.campaign.chapterId];
  const player = getActivePlayer(state);
  const story = state.campaign.pendingStoryEvent;

  // 1) 자동 스토리 이벤트 팝업 우선 표시
  if (story) {
    return (
      <div className="ak-modal-backdrop" role="dialog" aria-modal="true">
        <div className="ak-modal-card ak-story-card">
          <div className="ak-story-head">
            <BookOpen size={18} />
            <span>{meCh ? meCh.titleKo : ch.titleKo}</span>
          </div>
          <h3 className="ak-story-title">{story.titleKo}</h3>
          <p className="ak-story-body">{story.bodyKo}</p>
          {story.rewardSummaryKo && (
            <div className="ak-story-reward">획득/적용: {story.rewardSummaryKo}</div>
          )}
          <button
            type="button"
            className="ak-btn ak-btn-primary ak-full-btn"
            onClick={onDismissStory}
          >
            확인 · 탐험 계속
          </button>
        </div>
      </div>
    );
  }

  // 2) 상단 캠페인 바 클릭 시 열리는 브리핑 · 업적 · 터널 · 밀물 모달
  if (!infoOpen) return null;

  const finalScores = calculateFinalScores(state);
  const myTotal = finalScores.find((s) => !s.isRival)?.total ?? 0;
  const rvTotal = finalScores.find((s) => s.isRival)?.total ?? 0;
  const achievements = isMeSeries
    ? evaluateMeCampaignAchievements(state, myTotal, rvTotal)
    : evaluateCampaignAchievements(state);
  const nextTunnelIdx = state.campaign.tunnelGuardians.findIndex((t) => !t.cleared);
  const activeTunnelSlot = nextTunnelIdx !== -1 ? state.campaign.tunnelGuardians[nextTunnelIdx] : null;
  const activeGuard = activeTunnelSlot ? GUARDIAN_MAP[activeTunnelSlot.guardianId] : null;

  const reqTravel = activeGuard?.overcomeCost.travel ?? [];
  const reqDiscard = activeGuard?.overcomeCost.discard ?? 0;
  const pickedCards = pickedCardUids
    .map((u) => player.hand.find((c) => c.uid === u))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const resCoin = activeGuard?.overcomeCost.resources?.coin ?? 0;
  const maxPlaneCoins = Math.max(0, player.resources.coin - resCoin);
  const resOk = activeGuard?.overcomeCost.resources
    ? Object.entries(activeGuard.overcomeCost.resources).every(
        ([k, v]) => player.resources[k as ResourceKey] >= (v ?? 0),
      ) && player.resources.coin >= resCoin + coinsForPlanes
    : true;
  const travelCheck =
    reqTravel.length > 0
      ? solveTravelPayment(reqTravel, pickedCards, player.floatingTravel, coinsForPlanes, player.allTravelPlaneThisRound)
      : { ok: pickedCards.length >= reqDiscard };
  const canFightTunnel =
    Boolean(activeGuard) && !state.mainActionUsedThisTurn && resOk && travelCheck.ok;

  const toggleCard = (uid: string) => {
    setPickedCardUids((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  const floodedBasics = getFloodedBasicSlots(state.campaign.floodLevel);

  return (
    <div className="ak-sheet-backdrop" onClick={onCloseInfo}>
      <div className="ak-sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="ak-sheet-head">
          <div className="ak-modal-title-ic">
            <BookOpen size={16} />
            <strong>{meCh ? meCh.titleKo : ch.titleKo} · 현황</strong>
          </div>
          <button type="button" className="ak-icon-btn" onClick={onCloseInfo} aria-label="닫기">
            <X size={16} />
          </button>
        </div>

        <div className="ak-sheet-body">
          {/* 3챕터 전용: 공포의 터널 3연속 관문 (쿠틸 교수 수색) */}
          {!isMeSeries && ch.id === 3 && (
            <section className="ak-camp-sec ak-tunnel-sec">
              <div className="ak-sec-head">
                <strong>
                  <ShieldAlert size={13} /> 공포의 터널 관문 (
                  {state.campaign.tunnelGuardians.filter((t) => t.cleared).length}/3 돌파)
                </strong>
                <span>주요 행동 1회 소비</span>
              </div>

              <div className="ak-tunnel-row">
                {state.campaign.tunnelGuardians.map((slot, idx) => {
                  const g = GUARDIAN_MAP[slot.guardianId];
                  const isLocked = idx > 0 && !state.campaign!.tunnelGuardians[idx - 1].cleared;
                  return (
                    <div
                      key={slot.stage}
                      className={`ak-tunnel-slot ${slot.cleared ? 'is-cleared' : isLocked ? 'is-locked' : 'is-active'}`}
                    >
                      <span className="ak-ts-stage">{slot.stage}관문</span>
                      <img src={assetUrl(g.imagePath)} alt={g.nameKo} />
                      <strong>{g.nameKo}</strong>
                      <small>{slot.rewardSummaryKo}</small>
                      {slot.cleared && <em className="ak-ts-badge">돌파 완료</em>}
                      {isLocked && (
                        <em className="ak-ts-badge is-lock">
                          <Lock size={10} /> 잠김
                        </em>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeGuard && activeTunnelSlot && (
                <div className="ak-tunnel-fight">
                  <div className="ak-tf-cost">
                    <strong>
                      도전 대상: {activeTunnelSlot.stage}관문 [{activeGuard.nameKo}]
                    </strong>
                    {activeGuard.overcomeCost.resources && (
                      <span>
                        자원:{' '}
                        {Object.entries(activeGuard.overcomeCost.resources)
                          .map(([k, v]) => `${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`)
                          .join(' + ')}
                      </span>
                    )}
                    {reqTravel.length > 0 && (
                      <span>
                        이동: {reqTravel.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')}
                      </span>
                    )}
                    {reqDiscard > 0 && <span>버리기: 손패 {reqDiscard}장</span>}
                  </div>

                  {(reqTravel.length > 0 || reqDiscard > 0) && (
                    <>
                      <div className="ak-pick-row">
                        {player.hand.map((c) => {
                          const cd = ALL_CARD_DEFS[c.defId];
                          const active = pickedCardUids.includes(c.uid);
                          return (
                            <button
                              key={c.uid}
                              type="button"
                              className={`ak-pick-card ${active ? 'is-active' : ''}`}
                              onClick={() => toggleCard(c.uid)}
                            >
                              <span>{cd.nameKo}</span>
                              <small>{cd.travel.map((t) => TRAVEL_EMOJI[t]).join('')}</small>
                            </button>
                          );
                        })}
                      </div>
                      {reqTravel.length > 0 && (
                        <div className="ak-coin-plane-row">
                          <span>
                            <Coins size={13} /> 코인 2개 = ✈️ 1개 (보유 {player.resources.coin})
                          </span>
                          <div className="ak-stepper">
                            <button
                              type="button"
                              className="ak-icon-btn"
                              disabled={coinsForPlanes < 2}
                              onClick={() => setCoinsForPlanes((v) => Math.max(0, v - 2))}
                            >
                              <Minus size={13} />
                            </button>
                            <strong>{coinsForPlanes}</strong>
                            <button
                              type="button"
                              className="ak-icon-btn"
                              disabled={maxPlaneCoins - coinsForPlanes < 2}
                              onClick={() => setCoinsForPlanes((v) => v + 2)}
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    className="ak-btn ak-btn-primary ak-full-btn"
                    disabled={!canFightTunnel}
                    onClick={() => {
                      onOvercomeTunnel(pickedCardUids, coinsForPlanes);
                      setPickedCardUids([]);
                      setCoinsForPlanes(0);
                    }}
                  >
                    {state.mainActionUsedThisTurn
                      ? '주요 행동 이미 사용됨'
                      : !resOk
                        ? '극복 자원이 부족합니다'
                        : !travelCheck.ok
                          ? '이동/버릴 카드가 부족합니다'
                          : `${activeTunnelSlot.stage}관문 수호자 돌파!`}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 4챕터 전용: 밀물 침수 현황 (쿠틸 교수 수색) */}
          {!isMeSeries && ch.id === 4 && (
            <section className="ak-camp-sec ak-flood-sec">
              <div className="ak-sec-head">
                <strong>
                  <Waves size={13} /> 조수의 사원 밀물 현황 (Lv.{state.campaign.floodLevel}/4)
                </strong>
                <span>{state.round}라운드</span>
              </div>
              <ul className="ak-rule-list">
                <li>
                  현재 침수 연구 단계:{' '}
                  <strong>
                    {state.campaign.floodLevel > 0
                      ? `1 ~ ${state.campaign.floodLevel * 2}단계 (진입 시 나침반 +1)`
                      : '아직 없음'}
                  </strong>
                </li>
                <li>
                  침수된 기본 캠프:{' '}
                  <strong>
                    {floodedBasics.length > 0
                      ? `${floodedBasics.join(', ')} (이동 비용 신발→배)`
                      : '아직 없음'}
                  </strong>
                </li>
                <li>돋보기 8단계 정상 도달 시 쿠틸 교수 구출 보너스 <strong>+10 VP</strong>!</li>
              </ul>
            </section>
          )}

          {/* 챕터 업적 체크리스트 */}
          <section className="ak-camp-sec">
            <div className="ak-sec-head">
              <strong>
                <Trophy size={13} /> 챕터 업적 ({achievements.filter((a) => a.done).length}/
                {achievements.length})
              </strong>
            </div>
            <div className="ak-ach-list">
              {achievements.map((a) => (
                <div key={a.id} className={`ak-ach-item ${a.done ? 'is-done' : ''}`}>
                  <CheckCircle2 size={15} />
                  <div>
                    <strong>{a.titleKo}</strong>
                    <small>{a.descKo}</small>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 특수 규칙 요약 */}
          <section className="ak-camp-sec">
            <strong>챕터 특수 규칙</strong>
            <ul className="ak-rule-list">
              {meCh ? (
                <>
                  <li>{meCh.introBodyKo}</li>
                  {meCh.storyMarkers.map((m, i) => (
                    <li key={i}>
                      돋보기 {m.tier}단계: <strong>{m.titleKo}</strong> ({m.rewardSummaryKo})
                    </li>
                  ))}
                </>
              ) : (
                ch.specialRulesKo.map((r, i) => (
                  <li key={i}>{r}</li>
                ))
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
