import { useState } from 'react';
import { BookOpen, Bot, Home, Lightbulb, RotateCcw, Sparkles, Tent, Volume2, VolumeX, X } from 'lucide-react';
import { PERSONA_LABELS_KO, SMART_AI_DIFFICULTY_META } from '../data/aiWeights';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  ASSISTANT_MAP,
  GUARDIAN_MAP,
  getAssistantDualChoiceLabels,
  getEffectiveBasicCampDef,
  getTempleTopTier,
} from '../data/arnakTiles';
import { ALL_LEADER_MAP, getLeaderBlueIdolBonuses, getLeaderIdolSlotSpecs } from '../data/expansionMeData';
import { LEADER_GUIDES } from '../data/leaderGuides';
import { FALCONER_EAGLE_REWARDS, MYSTIC_RITUALS } from '../engine/expansionElEngine';
import { JOURNALIST_NEWSPAPER_SLOTS, MECHANIC_COG_BONUSES, MECHANIC_WHEEL_REWARDS } from '../engine/expansionMeEngine';
import { calculateFinalScores, canUseAssistant, getActivePlayer, getMaxAssistants } from '../engine/arnakEngine';
import { evaluateRivalObjective } from '../engine/rivalEngine';
import type { ArnakGameState, IdolBonusKind, PlayerColor } from '../types/arnak';
import { assetUrl, getLeaderBoardImage, getPlayerBoardImage } from '../utils/assets';

const COLOR_HEX: Record<PlayerColor, string> = {
  blue: '#38bdf8',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#facc15',
};

export type DrawerTab = 'camp' | 'rival' | 'menu';

interface CampDrawerProps {
  openTab: DrawerTab | null;
  state: ArnakGameState;
  soundOn: boolean;
  fxOn: boolean;
  onClose: () => void;
  onChangeTab: (t: DrawerTab) => void;
  onUseIdolBonus: (bonus: IdolBonusKind) => void;
  onUseAssistant: (idx: number, choice: 'resource' | 'travel') => void;
  onUseGuardianBoon: (idx: number) => void;
  onCallSpecialist?: (stackIdx: number) => void;
  onRecallEagle?: () => void;
  onPerformRitual?: (cost: 2 | 3 | 4) => void;
  onUseExplorerSnack?: (fromSlotId: string, toSlotId: string, payCardUids?: string[], coinsForPlanes?: number) => void;
  onBuyArchiveArtifact?: (archiveIdx: number) => void;
  onRotateMechanicWheel?: () => void;
  onInstallMechanicCog?: (slotIdx: 0 | 1 | 2 | 3) => void;
  onWriteJournalistArticle?: (slotIdx?: number) => void;
  onTakeDarkTablet?: () => void;
  onBuyExiledArtifact?: (cardUid: string) => void;
  onToggleSound: () => void;
  onToggleFx: () => void;
  onRestart: () => void;
  onBackToLobby: () => void;
}

const IDOL_BONUSES: Array<{
  id: 'coin_jewel' | 'arrowhead' | 'tablets' | 'coin_compass' | 'draw';
  label: string;
  iconPath: string;
}> = [
  { id: 'coin_jewel', label: '코인1 → 보석1', iconPath: 'tokens/jewel.png' },
  { id: 'arrowhead', label: '화살촉 +1', iconPath: 'tokens/arrowhead.png' },
  { id: 'tablets', label: '석판 +2', iconPath: 'tokens/tablet.png' },
  { id: 'coin_compass', label: '코인1+나침반1', iconPath: 'tokens/compass.png' },
  { id: 'draw', label: '카드 1드로우', iconPath: 'cards/back.jpg' },
];

export function CampDrawer({
  openTab,
  state,
  soundOn,
  fxOn,
  onClose,
  onChangeTab,
  onUseIdolBonus,
  onUseAssistant,
  onUseGuardianBoon,
  onCallSpecialist,
  onRecallEagle,
  onPerformRitual,
  onUseExplorerSnack,
  onBuyArchiveArtifact,
  onRotateMechanicWheel,
  onInstallMechanicCog,
  onWriteJournalistArticle,
  onTakeDarkTablet,
  onBuyExiledArtifact,
  onToggleSound,
  onToggleFx,
  onRestart,
  onBackToLobby,
}: CampDrawerProps) {
  const [snackFrom, setSnackFrom] = useState<string>('');
  const [snackTo, setSnackTo] = useState<string>('');
  const [leaderGuideOpen, setLeaderGuideOpen] = useState(false);

  const handleCloseDrawer = () => {
    setLeaderGuideOpen(false);
    onClose();
  };

  const handleSwitchTab = (t: DrawerTab) => {
    setLeaderGuideOpen(false);
    onChangeTab(t);
  };

  if (!openTab) return null;
  const activePlayer = getActivePlayer(state);
  const isAiTurn = state.mode === 'smart_ai' && state.phase === 'playing' && Boolean(activePlayer.isAi);
  const player = state.mode === 'smart_ai' ? state.players[0] : activePlayer;
  const leaderDef = player.leaderId && player.leaderId !== 'none' ? ALL_LEADER_MAP[player.leaderId] : undefined;
  const leaderGuide = player.leaderId && player.leaderId !== 'none' ? LEADER_GUIDES[player.leaderId] : undefined;
  const usedIdols = player.idolSlotsUsed.filter(Boolean).length;
  const availIdols = Math.max(0, player.idolsOnBoard - usedIdols);
  const hasEmptyIdolSlot = player.idolSlotsUsed.some((x) => !x);
  const scores = calculateFinalScores(state);

  return (
    <div className="ak-sheet-backdrop" onClick={handleCloseDrawer}>
      <div className="ak-sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="ak-sheet-head">
          <div className="ak-sheet-tabs">
            <button
              type="button"
              className={`ak-stab ${openTab === 'camp' ? 'is-active' : ''}`}
              onClick={() => handleSwitchTab('camp')}
            >
              <Tent size={14} />
              <span>내 캠프</span>
            </button>
            <button
              type="button"
              className={`ak-stab ${openTab === 'rival' ? 'is-active' : ''}`}
              onClick={() => handleSwitchTab('rival')}
            >
              <Bot size={14} />
              <span>{state.rival.active ? '라이벌·공급' : '참가자·공급'}</span>
            </button>
            <button
              type="button"
              className={`ak-stab ${openTab === 'menu' ? 'is-active' : ''}`}
              onClick={() => handleSwitchTab('menu')}
            >
              <BookOpen size={14} />
              <span>기록·설정</span>
            </button>
          </div>
          <button type="button" className="ak-icon-btn" onClick={handleCloseDrawer} aria-label="닫기">
            <X size={17} />
          </button>
        </div>

        <div className="ak-sheet-body">
          {openTab === 'camp' && (
            <div className="ak-camp-wrap">
              {player.leaderId && player.leaderId !== 'none' ? (
                <div className="ak-leader-board-card">
                  <img
                    src={getLeaderBoardImage(player.leaderId) ?? getPlayerBoardImage(player.color)}
                    alt={`${ALL_LEADER_MAP[player.leaderId]?.nameKo} 보드`}
                    className="ak-leader-board-img"
                  />
                  <div className="ak-leader-badge-strip">
                    <div className="ak-leader-badge-meta">
                      <strong>{leaderDef?.nameKo}</strong>
                      <span>{leaderDef?.taglineKo}</span>
                    </div>
                    <button
                      type="button"
                      className="ak-leader-guide-btn"
                      onClick={() => setLeaderGuideOpen(true)}
                      aria-label="탐험대장 기믹 및 꿀팁 보기"
                    >
                      <BookOpen size={12} />
                      <span>기믹·꿀팁</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ak-camp-board-card">
                  <img
                    src={getPlayerBoardImage(player.color)}
                    alt="내 개인 보드"
                    className="ak-camp-board-img"
                  />
                  <div className="ak-idol-slots-row">
                    {player.idolSlotsUsed.map((used, idx) => (
                      <div key={idx} className={`ak-idol-slot-pip ${used ? 'is-used' : ''}`}>
                        {used ? (
                          <img src={assetUrl('tokens/idol-back.png')} alt="사용됨" />
                        ) : (
                          <span>+{idx + 1}VP</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 탐험대장 전용 능력 대시보드 */}
              {player.leaderId && player.leaderId !== 'none' && (
                <section className="ak-camp-sec ak-leader-panel">
                  <div className="ak-sec-head">
                    <strong>🧭 {leaderDef?.nameKo} 전용 능력</strong>
                    <button
                      type="button"
                      className="ak-leader-guide-btn is-subtle"
                      onClick={() => setLeaderGuideOpen(true)}
                    >
                      <span>난이도 {'★'.repeat(leaderDef?.difficultyStars ?? 1)}{'☆'.repeat(3 - (leaderDef?.difficultyStars ?? 1))} · 상세 설명</span>
                    </button>
                  </div>

                  {player.leaderId === 'captain' && (
                    <div className="ak-leader-action-group">
                      <small className="ak-empty-note">
                        전문가 호출(주요 행동 · 라운드 1회): 일꾼 1명을 써서 공급처 앞면 조수의 실버 효과를 사용합니다.
                      </small>
                      <div className="ak-idol-bonus-grid">
                        {state.assistantStacks.map((st, sIdx) => {
                          const topId = st[0];
                          const def = topId ? ASSISTANT_MAP[topId] : null;
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              className="ak-bonus-btn"
                              disabled={
                                isAiTurn ||
                                !def ||
                                Boolean(player.leaderState?.specialistWorkerUsed) ||
                                player.workersAvailable < 1 ||
                                state.mainActionUsedThisTurn
                              }
                              onClick={() => onCallSpecialist?.(sIdx)}
                            >
                              {def ? (
                                <>
                                  <img src={assetUrl(def.silverImagePath)} alt="" className="ak-mini-ic" />
                                  <span>{def.nameKo}</span>
                                </>
                              ) : (
                                <span>비어 있음</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {player.leaderId === 'falconer' && (() => {
                    const lv = player.leaderState?.eagleLevel ?? 0;
                    const rew = lv >= 1 && lv <= 4 ? FALCONER_EAGLE_REWARDS[lv as 1 | 2 | 3 | 4] : null;
                    return (
                      <div className="ak-leader-action-group">
                        <div className="ak-eagle-track">
                          {[1, 2, 3, 4].map((step) => (
                            <div key={step} className={`ak-eagle-pip ${lv >= step ? 'is-on' : ''}`}>
                              <strong>Lv.{step}</strong>
                              <small>{FALCONER_EAGLE_REWARDS[step as 1 | 2 | 3 | 4].labelKo}</small>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="ak-btn ak-btn-gold ak-full-btn"
                          disabled={isAiTurn || lv <= 0}
                          onClick={() => onRecallEagle?.()}
                        >
                          {rew ? `🦅 매 호출 (Lv.${lv}: ${rew.labelKo})` : '매 대기 중 (다음 라운드 +1)'}
                        </button>
                      </div>
                    );
                  })()}

                  {player.leaderId === 'baroness' && (
                    <div className="ak-leader-action-group">
                      <div className="ak-reward-line">
                        특급 배달:{' '}
                        <strong>
                          {player.leaderState?.specialDeliveryAvailable ? '✅ 활성 (다음 도구 구매 시 즉시 손으로!)' : '사용 완료 (다음 라운드 충전)'}
                        </strong>
                      </div>
                      <small className="ak-empty-note">2~5라운드 시작마다 투자 배당 코인 +1 자동 획득</small>
                    </div>
                  )}

                  {player.leaderId === 'mystic' && (() => {
                    const pile = player.leaderState?.ritualFearPile ?? 0;
                    return (
                      <div className="ak-leader-action-group">
                        <div className="ak-reward-line">
                          의식 공포 더미: <strong>{pile}장</strong> (게임 종료 시 감점 없음)
                        </div>
                        <div className="ak-idol-bonus-grid">
                          {MYSTIC_RITUALS.map((rt) => (
                            <button
                              key={rt.id}
                              type="button"
                              className="ak-bonus-btn"
                              disabled={isAiTurn || pile < rt.cost}
                              onClick={() => onPerformRitual?.(rt.cost)}
                            >
                              <span>🔥 {rt.labelKo}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {player.leaderId === 'explorer' && (() => {
                    const rem = player.leaderState?.snacksRemaining ?? 0;
                    const tot = player.leaderState?.snacksTotal ?? 2;
                    const mySites = Object.values(state.boardSites).filter((s) =>
                      s.occupants.includes(player.index),
                    );
                    const visited = new Set(player.leaderState?.visitedWithSnackSlotIds ?? []);
                    const destSites = Object.values(state.boardSites).filter(
                      (s) =>
                        s.occupants.length < (s.maxOccupants ?? 1) &&
                        !visited.has(s.slotId) &&
                        s.slotId !== snackFrom,
                    );
                    const chosenFrom = mySites.some((s) => s.slotId === snackFrom)
                      ? snackFrom
                      : (mySites[0]?.slotId || '');
                    const chosenTo = destSites.some((s) => s.slotId === snackTo)
                      ? snackTo
                      : (destSites[0]?.slotId || '');
                    const labelForSite = (s: (typeof mySites)[number]) =>
                      s.tier === 'basic'
                        ? (getEffectiveBasicCampDef(state.boardId, s.slotId)?.nameKo ?? s.slotId)
                        : s.siteDefId
                          ? (ALL_SITE_DEFS[s.siteDefId]?.nameKo ?? s.slotId)
                          : `${s.slotId} (미개척)`;
                    return (
                      <div className="ak-leader-action-group">
                        <div className="ak-reward-line">
                          남은 간식 토큰: <strong>{rem}/{tot}개</strong> (3라운드+ 최대 3개)
                        </div>
                        {mySites.length === 0 ? (
                          <small className="ak-empty-note">보드에 일꾼을 배치한 뒤 간식으로 재이동할 수 있습니다.</small>
                        ) : (
                          <>
                            <div className="ak-snack-selects">
                              <select value={chosenFrom} onChange={(e) => setSnackFrom(e.target.value)}>
                                {mySites.map((s) => (
                                  <option key={s.slotId} value={s.slotId}>
                                    출발: {labelForSite(s)}
                                  </option>
                                ))}
                              </select>
                              <select value={chosenTo} onChange={(e) => setSnackTo(e.target.value)}>
                                {destSites.map((s) => (
                                  <option key={s.slotId} value={s.slotId}>
                                    도착: {labelForSite(s)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              className="ak-btn ak-btn-primary ak-full-btn"
                              disabled={
                                isAiTurn ||
                                Boolean(state.pendingChoice) ||
                                rem <= 0 ||
                                state.mainActionUsedThisTurn ||
                                !chosenFrom ||
                                !chosenTo
                              }
                              onClick={() => onUseExplorerSnack?.(chosenFrom, chosenTo)}
                            >
                              🥪 간식 1개 소모해 재이동·발굴
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })()}

                  {player.leaderId === 'journalist' && (() => {
                    const written = player.leaderState?.articlesWritten ?? 0;
                    const slots = player.leaderState?.newspaperSlotsFilled ?? [false, false, false, false];
                    const canPay = player.floatingTravel.includes('plane') || player.resources.coin >= 2;
                    const allFilled = slots.every(Boolean);
                    return (
                      <div className="ak-leader-action-group">
                        <div className="ak-reward-line">
                          특종 기사: <strong>{written}건</strong> (종료 시 기사당 +1VP · 비행기1 또는 코인2로 원하는 칸 게재)
                        </div>
                        <div className="ak-idol-bonus-grid">
                          {JOURNALIST_NEWSPAPER_SLOTS.map((ns) => {
                            const filled = Boolean(slots[ns.index]);
                            return (
                              <button
                                key={ns.index}
                                type="button"
                                className={`ak-btn ${filled ? 'ak-btn-ghost' : 'ak-btn-gold'}`}
                                style={{ fontSize: 11, padding: '6px 8px' }}
                                disabled={isAiTurn || filled || !canPay}
                                onClick={() => onWriteJournalistArticle?.(ns.index)}
                              >
                                {filled ? `✓ ${ns.titleKo}` : `📰 ${ns.titleKo} (${ns.labelKo})`}
                              </button>
                            );
                          })}
                        </div>
                        {allFilled && (
                          <button
                            type="button"
                            className="ak-btn ak-btn-gold ak-full-btn"
                            disabled={isAiTurn || !canPay}
                            onClick={() => onWriteJournalistArticle?.()}
                          >
                            📰 추가 특종 작성 (✈️1 / 🪙2) → 코인 +1 · 나침반 +1
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {player.leaderId === 'mechanic' && (() => {
                    const angle = (player.leaderState?.wheelAngle ?? 0) as 0 | 1 | 2 | 3;
                    const rew = MECHANIC_WHEEL_REWARDS[angle];
                    const cogs = player.leaderState?.cogTokens ?? 1;
                    const unplaced = player.leaderState?.unplacedCogs ?? 0;
                    const cogSlots = player.leaderState?.wheelCogSlots ?? [false, false, false, false];
                    const used = Boolean(player.leaderState?.wheelBonusUsedThisRound);
                    return (
                      <div className="ak-leader-action-group">
                        <div className="ak-reward-line">
                          황금 톱니: <strong>{cogs}개</strong> (미장착 {unplaced}) · 현재 각도: <strong>{rew.labelKo}</strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <img
                            src={assetUrl('expansions/me/leaders/mechanic-wheel.png')}
                            alt="정비공 톱니바퀴 원판"
                            style={{
                              width: 72,
                              height: 72,
                              objectFit: 'contain',
                              transform: `rotate(${angle * 90}deg)`,
                              transition: 'transform 0.3s ease',
                            }}
                          />
                          <button
                            type="button"
                            className="ak-btn ak-btn-gold"
                            style={{ flex: 1 }}
                            disabled={isAiTurn || used}
                            onClick={() => onRotateMechanicWheel?.()}
                          >
                            {used ? '이번 라운드 회전 완료' : `⚙️ 무료 회전 (${rew.labelKo}${cogSlots[angle] ? ` ${MECHANIC_COG_BONUSES[angle].labelKo}` : ''})`}
                          </button>
                        </div>
                        <div className="ak-idol-bonus-grid">
                          {([0, 1, 2, 3] as const).map((si) => {
                            const installed = Boolean(cogSlots[si]);
                            return (
                              <button
                                key={si}
                                type="button"
                                className={`ak-btn ${installed ? 'ak-btn-primary' : 'ak-btn-ghost'}`}
                                style={{ fontSize: 10.5, padding: '5px 7px' }}
                                disabled={isAiTurn || installed || unplaced <= 0}
                                onClick={() => onInstallMechanicCog?.(si)}
                              >
                                {installed ? `✓ ${MECHANIC_WHEEL_REWARDS[si].labelKo} (${MECHANIC_COG_BONUSES[si].labelKo})` : `⚙️ ${MECHANIC_WHEEL_REWARDS[si].labelKo} 장착`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {player.leaderId === 'professor' && (() => {
                    const archive = player.leaderState?.archiveArtifacts ?? [];
                    return (
                      <div className="ak-leader-action-group">
                        <small className="ak-empty-note">
                          개인 서고 유물 ({archive.length}장) · 2~5R 시작 시 여행가방 보너스 자동 수령
                        </small>
                        <div className="ak-archive-grid">
                          {archive.map((art, aIdx) => {
                            const def = ALL_CARD_DEFS[art.defId];
                            if (!def) return null;
                            return (
                              <button
                                key={art.uid}
                                type="button"
                                className="ak-archive-card"
                                disabled={isAiTurn || state.mainActionUsedThisTurn || player.resources.compass < def.cost}
                                onClick={() => onBuyArchiveArtifact?.(aIdx)}
                              >
                                <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                                <strong>{def.nameKo}</strong>
                                <small>🧭 {def.cost} 구매</small>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </section>
              )}

              {/* 우상 보너스 발동 */}
              {(() => {
                const slotSpecs = getLeaderIdolSlotSpecs(player.leaderId);
                const nextSlotIdx = player.idolSlotsUsed.findIndex((x) => !x);
                const nextSlotSpec = nextSlotIdx !== -1 ? slotSpecs[nextSlotIdx] : undefined;
                const blueBonuses = getLeaderBlueIdolBonuses(player.leaderId);
                const isBlueUnlocked = Boolean(nextSlotSpec?.isBlue);
                return (
                  <section className="ak-camp-sec">
                    <div className="ak-sec-head">
                      <strong>우상 슬롯 보너스 (보유 우상 {availIdols}개 배치 가능)</strong>
                      <span>
                        {nextSlotSpec?.isBlue
                          ? '🔵 파란 슬롯 차례 — 전용 보너스 선택 가능'
                          : '빈 슬롯 점수 대신 ⚡보너스 획득'}
                      </span>
                    </div>
                    <div className="ak-idol-progress-strip" aria-label="우상 슬롯 진행 상태">
                      {slotSpecs.map((spec, idx) => {
                        const used = Boolean(player.idolSlotsUsed[idx]);
                        const isNext = idx === nextSlotIdx;
                        return (
                          <div
                            key={idx}
                            className={[
                              'ak-idol-slot-chip',
                              spec.isBlue ? 'is-blue' : 'is-beige',
                              used ? 'is-used' : '',
                              isNext ? 'is-next' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            title={
                              used
                                ? `${idx + 1}번 칸 배치 완료`
                                : `${idx + 1}번 칸 (${spec.isBlue ? '파란색 전용 가능' : '베이지 기본'}) · +${spec.vp}VP${spec.grantFear ? ' · 공포 1장' : ''}`
                            }
                          >
                            {used ? (
                              <>
                                <img src={assetUrl('tokens/idol-back.png')} alt="" className="ak-mini-ic" />
                                <span>완료</span>
                              </>
                            ) : (
                              <>
                                <span>{spec.isBlue ? '🔵' : '▫'} +{spec.vp}VP</span>
                                {spec.grantFear && <small className="ak-slot-fear">💀</small>}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {state.boardId === 'snake' && player.glassTier < 4 && availIdols === 1 && (
                      <small className="ak-warn-inline">
                        ⚠ 뱀 사원 4단계 돋보기 연구에 미배치 상자 우상 1개가 필요합니다.
                      </small>
                    )}
                    <div className="ak-idol-bonus-grid">
                      {IDOL_BONUSES.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="ak-bonus-btn"
                          disabled={
                            isAiTurn ||
                            availIdols <= 0 ||
                            !hasEmptyIdolSlot ||
                            (b.id === 'coin_jewel' && player.resources.coin < 1)
                          }
                          onClick={() => onUseIdolBonus(b.id)}
                        >
                          <img src={assetUrl(b.iconPath)} alt="" className="ak-mini-ic" />
                          <span>{b.label}</span>
                        </button>
                      ))}
                    </div>
                    {blueBonuses.length > 0 && (
                      <div className="ak-blue-bonus-wrap">
                        <small className="ak-blue-bonus-label">
                          {isBlueUnlocked && player.leaderId && player.leaderId !== 'none'
                            ? `🔵 ${ALL_LEADER_MAP[player.leaderId]?.nameKo ?? '탐험대장'} 파란색 슬롯 전용 보너스 해금!`
                            : `🔒 파란색 슬롯(${slotSpecs.findIndex((s) => s.isBlue) + 1}번 칸~) 도달 시 해금`}
                        </small>
                        <div className="ak-idol-bonus-grid">
                          {blueBonuses.map((bb) => {
                            const disabled =
                              isAiTurn ||
                              availIdols <= 0 ||
                              !hasEmptyIdolSlot ||
                              !isBlueUnlocked ||
                              Boolean(bb.isMainAction && state.mainActionUsedThisTurn);
                            return (
                              <button
                                key={bb.id}
                                type="button"
                                className="ak-bonus-btn is-blue-slot"
                                disabled={disabled}
                                title={bb.detailKo}
                                onClick={() => onUseIdolBonus(bb.id)}
                              >
                                <img src={assetUrl(bb.iconPath)} alt="" className="ak-mini-ic" />
                                <span>{bb.labelKo}</span>
                                {!isBlueUnlocked && <small>🔒</small>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* 거미 사원 전용: 어둠의 석판 무료 행동 */}
              {state.boardId === 'spider' && (
                <section className="ak-camp-sec">
                  <div className="ak-sec-head">
                    <strong>🕷️ 거미 사원 어둠의 석판 (보유 {player.darkTablets ?? 0}개)</strong>
                    <span>종료 시 개당 -1VP</span>
                  </div>
                  <button
                    type="button"
                    className="ak-btn ak-btn-ghost ak-full-btn"
                    disabled={isAiTurn || Boolean(state.pendingChoice)}
                    onClick={() => onTakeDarkTablet?.()}
                  >
                    ⚡ 어둠의 석판 1개 받기 (-1 VP) → 석판 +1
                  </button>
                </section>
              )}

              {/* 내 조수 목록 */}
              <section className="ak-camp-sec">
                <div className="ak-sec-head">
                  <strong>고용한 조수 ({player.assistants.length}/{getMaxAssistants(state)})</strong>
                  <span>라운드당 1회 사용</span>
                </div>
                {player.assistants.length === 0 ? (
                  <p className="ak-empty-note">아직 고용한 조수가 없습니다. 연구 트랙(노트북 1~2단계)에서 고용하세요.</p>
                ) : (
                  <div className="ak-asst-list">
                    {player.assistants.map((inst, idx) => {
                      const def = ASSISTANT_MAP[inst.defId];
                      const img = inst.gold ? def.goldImagePath : def.silverImagePath;
                      const txt = inst.gold ? def.goldTextKo : def.silverTextKo;
                      const dualLabels = getAssistantDualChoiceLabels(def.id, inst.gold);
                      const isDual = Boolean(dualLabels);
                      const asstCheck = canUseAssistant(state, player, idx);
                      const disabled = isAiTurn || !asstCheck.ok;
                      const primaryLabel = dualLabels ? dualLabels.resourceLabel : '발동';
                      const secondaryLabel = dualLabels ? dualLabels.travelLabel : '이동';

                      return (
                        <div key={`${inst.defId}-${idx}`} className={`ak-asst-card ${inst.exhausted ? 'is-used' : ''}`}>
                          <img src={assetUrl(img)} alt={def.nameKo} />
                          <div className="ak-asst-info">
                            <strong>
                              {def.nameKo} ({inst.gold ? '골드' : '실버'})
                            </strong>
                            <span>{txt}</span>
                            <div className="ak-asst-btns">
                              <button
                                type="button"
                                className="ak-btn ak-btn-gold ak-xs-btn"
                                disabled={disabled}
                                onClick={() => onUseAssistant(idx, 'resource')}
                              >
                                {inst.exhausted ? '사용 완료' : primaryLabel}
                              </button>
                              {isDual && !inst.exhausted && (
                                <button
                                  type="button"
                                  className="ak-btn ak-btn-ghost ak-xs-btn"
                                  disabled={disabled}
                                  onClick={() => onUseAssistant(idx, 'travel')}
                                >
                                  {secondaryLabel}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 극복한 수호자 ⚡축복 */}
              <section className="ak-camp-sec">
                <div className="ak-sec-head">
                  <strong>극복한 수호자 ({player.overcomeGuardians.length}마리 · 각 +5 VP)</strong>
                  <span>게임당 1회 ⚡축복</span>
                </div>
                {player.overcomeGuardians.length === 0 ? (
                  <p className="ak-empty-note">극복한 수호자가 없습니다.</p>
                ) : (
                  <div className="ak-guard-list">
                    {player.overcomeGuardians.map((g, idx) => {
                      const def = GUARDIAN_MAP[g.defId];
                      return (
                        <div key={`${g.defId}-${idx}`} className={`ak-guard-chip ${g.boonUsed ? 'is-used' : ''}`}>
                          <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                          <div>
                            <strong>{def.nameKo}</strong>
                            <small>{def.boonTextKo}</small>
                          </div>
                          <button
                            type="button"
                            className="ak-btn ak-btn-gold ak-xs-btn"
                            disabled={isAiTurn || g.boonUsed}
                            onClick={() => onUseGuardianBoon(idx)}
                          >
                            {g.boonUsed ? '소모됨' : '⚡축복'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 안경(me-2117) 활성 시 추방 더미 유물 구매 */}
              {player.buyExiledArtifactsThisRound && (() => {
                const exiledArts = state.exilePile.filter(
                  (c) => ALL_CARD_DEFS[c.defId]?.kind === 'artifact',
                );
                return (
                  <section className="ak-camp-sec">
                    <div className="ak-sec-head">
                      <strong>🕶️ 안경 효과: 추방 더미 유물 구매 ({exiledArts.length}장)</strong>
                      <span>나침반 지불 · 즉시 무료 발동</span>
                    </div>
                    {exiledArts.length === 0 ? (
                      <p className="ak-empty-note">추방 더미에 구매할 수 있는 유물이 없습니다.</p>
                    ) : (
                      <div className="ak-archive-grid">
                        {exiledArts.map((art) => {
                          const def = ALL_CARD_DEFS[art.defId];
                          if (!def) return null;
                          return (
                            <button
                              key={art.uid}
                              type="button"
                              className="ak-archive-card"
                              disabled={
                                isAiTurn ||
                                state.mainActionUsedThisTurn ||
                                player.resources.compass < def.cost
                              }
                              onClick={() => onBuyExiledArtifact?.(art.uid)}
                            >
                              <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                              <strong>{def.nameKo}</strong>
                              <small>🧭 {def.cost} 구매</small>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              <div className="ak-deck-stats">
                <span>덱 남은 카드: {player.deck.length}장</span>
                <span>플레이 영역: {player.playArea.length}장</span>
                <span>버림 더미: {player.discard.length}장</span>
                <span>추방됨: {player.exiledCount}장</span>
              </div>
            </div>
          )}

          {openTab === 'rival' && (
            <div className="ak-rival-wrap">
              {state.rival.active ? (
                <>
                  <div className="ak-camp-sec">
                    <div className="ak-sec-head">
                      <strong>라이벌 AI 현황 (난이도 {state.rival.difficulty})</strong>
                      <span>남은 타일 {state.rival.deck.length}/10</span>
                    </div>
                    <div className="ak-rival-stats">
                      <span>남은 일꾼 {state.rival.workersAvailable}/6</span>
                      <span>연구 {state.rival.glassTier}단계</span>
                      <span>우상 {state.rival.idolsCount}개</span>
                      <span>수호자 {state.rival.guardiansCount}마리</span>
                      <span>발굴지 {state.rival.sitesCount}곳</span>
                      <span>견제 카드 {state.rival.exiledItemsCount + state.rival.exiledArtifactsCount}장</span>
                    </div>
                    {(() => {
                      const placed = Object.values(state.boardSites)
                        .filter((s) => s.occupants.includes(-1))
                        .map((s) => (s.siteDefId ? ALL_SITE_DEFS[s.siteDefId]?.nameKo : null) ?? s.slotId);
                      return placed.length > 0 ? (
                        <div className="ak-rival-placed">
                          배치된 AI 미플: <strong>{placed.join(', ')}</strong>
                        </div>
                      ) : null;
                    })()}
                  </div>

                  {state.rival.objectives.length > 0 && (
                    <div className="ak-camp-sec">
                      <div className="ak-sec-head">
                        <strong>라이벌 목표 타일</strong>
                        <span>달성 시 추가 VP</span>
                      </div>
                      <div className="ak-rival-stats">
                        {state.rival.objectives.map((obj) => {
                          const done = evaluateRivalObjective(state, obj.id);
                          return (
                            <span key={obj.id} style={{ color: done ? '#fde047' : undefined }}>
                              {done ? '✅ ' : '⬜ '}
                              {obj.titleKo} (+{obj.vp} VP)
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="ak-camp-sec">
                    <div className="ak-sec-head">
                      <strong>이번 라운드 공개된 라이벌 타일</strong>
                    </div>
                    {state.rival.revealed.length === 0 ? (
                      <p className="ak-empty-note">아직 공개된 라이벌 타일이 없습니다.</p>
                    ) : (
                      <div className="ak-rival-tiles">
                        {state.rival.revealed.map((rt, i) => (
                          <div key={`${rt.id}-${i}`} className="ak-rtile">
                            <img src={assetUrl(rt.imagePath)} alt={rt.titleKo} />
                            <span>{rt.titleKo}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="ak-camp-sec">
                  <div className="ak-sec-head">
                    <strong>
                      {state.mode === 'smart_ai'
                        ? `참가자 & 스마트 AI 현황 (${SMART_AI_DIFFICULTY_META[state.smartAiDifficulty ?? 'expert'].labelKo})`
                        : '로컬 핫시트 참가자 현황'}
                    </strong>
                    <span>{state.players.length}인전</span>
                  </div>
                  <div className="ak-multi-cards">
                    {state.players.map((p) => {
                      const sc = scores.find((s) => s.name === p.name)?.total ?? 0;
                      const isCur = state.currentTurnIndex === p.index && state.phase === 'playing';
                      return (
                        <div
                          key={p.index}
                          className={`ak-mp-card ${isCur ? 'is-current' : ''}`}
                          style={{ borderColor: isCur ? COLOR_HEX[p.color] : undefined }}
                        >
                          <div className="ak-mp-top">
                            <span className="ak-mp-name">
                              <em style={{ background: COLOR_HEX[p.color] }} />
                              <strong>{p.name}</strong>
                              {p.aiPersona && (
                                <small className="ak-mp-tag">{PERSONA_LABELS_KO[p.aiPersona]}</small>
                              )}
                              {p.passed && <small className="ak-mp-pass">패스</small>}
                            </span>
                            <strong className="ak-mp-vp">{sc} VP</strong>
                          </div>
                          <div className="ak-rival-stats">
                            <span>일꾼 {p.workersAvailable}/{p.workersTotal}</span>
                            <span>🔍 {p.glassTier}/{getTempleTopTier(state.boardId)} · 📓 {p.bookTier}/{getTempleTopTier(state.boardId) - 1}</span>
                            <span>우상 {p.idolsOnBoard}</span>
                            <span>조수 {p.assistants.length}</span>
                            <span>수호자 {p.overcomeGuardians.length}</span>
                            <span>사원 {p.templeTiles.length}</span>
                            <span>💰{p.resources.coin} 🧭{p.resources.compass} 📜{p.resources.tablet} 💠{p.resources.arrowhead} 💎{p.resources.jewel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="ak-camp-sec">
                <div className="ak-sec-head">
                  <strong>
                    조수 공급처 (
                    {state.assistantStacks.reduce((sum, st) => sum + st.length, 0) +
                      (state.snakeTrackAssistants?.length ?? 0)}
                    명 남음)
                  </strong>
                  <span>
                    {state.boardId === 'snake'
                      ? `하단 3더미 + 4단계 구출 ${state.snakeTrackAssistants?.length ?? 0}명`
                      : '활성 확장 포함 공급처 3더미'}
                  </span>
                </div>
                <div className="ak-supply-asst-grid">
                  {state.assistantStacks.map((stack, sIdx) => {
                    const topId = stack[0];
                    if (!topId) {
                      return (
                        <div key={sIdx} className="ak-supply-asst-empty">
                          <strong>더미 {sIdx + 1}</strong>
                          <span>모두 소진됨</span>
                        </div>
                      );
                    }
                    const def = ASSISTANT_MAP[topId];
                    return (
                      <div key={sIdx} className="ak-supply-asst-card">
                        <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} />
                        <strong>{def.nameKo}</strong>
                        <small>더미 {sIdx + 1} · {stack.length}명 남음</small>
                        <small className="ak-sa-eff">실버: {def.silverTextKo}</small>
                        <small className="ak-sa-eff is-gold">골드: {def.goldTextKo}</small>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="ak-camp-sec">
                <div className="ak-sec-head">
                  <strong>시장 덱 · 사원 타일 잔여</strong>
                </div>
                <div className="ak-rival-stats">
                  <span>도구 덱: {state.itemDeck.length}장</span>
                  <span>유물 덱: {state.artifactDeck.length}장</span>
                  <span>사원 11/6/2점: {state.templeSupply.vp11}/{state.templeSupply.vp6}/{state.templeSupply.vp2}</span>
                </div>
              </div>
            </div>
          )}

          {openTab === 'menu' && (
            <div className="ak-menu-wrap">
              <div className="ak-menu-btns">
                <button type="button" className="ak-btn ak-btn-ghost" onClick={onToggleSound}>
                  {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  <span>효과음 {soundOn ? '켜짐' : '꺼짐'}</span>
                </button>
                <button type="button" className="ak-btn ak-btn-ghost" onClick={onToggleFx}>
                  <Sparkles size={15} />
                  <span>이펙트 {fxOn ? '켜짐' : '꺼짐'}</span>
                </button>
                <button type="button" className="ak-btn ak-btn-ghost" onClick={onRestart}>
                  <RotateCcw size={15} />
                  <span>새로 시작</span>
                </button>
                <button type="button" className="ak-btn ak-btn-ghost" onClick={onBackToLobby}>
                  <Home size={15} />
                  <span>로비</span>
                </button>
              </div>

              <div className="ak-camp-sec">
                <strong>모바일 조작 & 핵심 규칙</strong>
                <ul className="ak-rule-list">
                  <li>상단 카메라 버튼(전체/시장·달/발굴지/연구·사원)으로 원하는 구역을 즉시 확대합니다.</li>
                  <li>카드나 발굴지를 길게 누르면(160ms) 한국어 상세 설명이 뜨고 손을 떼면 사라집니다.</li>
                  <li>이동 아이콘: 비행기(✈️)는 모든 이동을, 자동차(🚙)·배(⛵)는 신발(🥾)을 대신할 수 있으며 코인 2개는 비행기 1개로 씁니다.</li>
                  <li>도구 구매 → 덱 맨 아래, 유물 구매 → 즉시 무료 1회 발동, 손패 유물 사용 → 석판 1개 지불.</li>
                </ul>
              </div>

              <div className="ak-log-list">
                {state.logs.map((l) => (
                  <div key={l.id} className={`ak-log-item is-${l.tone}`}>
                    <span className="ak-log-r">{l.round}R</span>
                    <strong>{l.actorName}</strong>
                    <span>{l.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {leaderGuideOpen && leaderDef && leaderGuide && (() => {
        const slotSpecs = getLeaderIdolSlotSpecs(player.leaderId);
        const blueBonuses = getLeaderBlueIdolBonuses(player.leaderId);
        const starterCards = leaderDef.starterDeckIds
          .filter((id) => id !== 'fear')
          .map((id) => ALL_CARD_DEFS[id])
          .filter((d): d is NonNullable<typeof d> => Boolean(d));
        const startResParts: string[] = [];
        if (leaderDef.startResources.coin) startResParts.push(`코인 ${leaderDef.startResources.coin}`);
        if (leaderDef.startResources.compass) startResParts.push(`나침반 ${leaderDef.startResources.compass}`);
        if (leaderDef.startResources.tablet) startResParts.push(`석판 ${leaderDef.startResources.tablet}`);
        if (leaderDef.startResources.arrowhead) startResParts.push(`화살촉 ${leaderDef.startResources.arrowhead}`);
        if (leaderDef.startResources.jewel) startResParts.push(`보석 ${leaderDef.startResources.jewel}`);

        return (
          <div
            className="ak-leader-guide-backdrop"
            onClick={(e) => {
              e.stopPropagation();
              setLeaderGuideOpen(false);
            }}
          >
            <div
              className="ak-leader-guide-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`${leaderDef.nameKo} 기믹 및 꿀팁`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ak-lg-head">
                <div>
                  <strong>🧭 {leaderDef.nameKo} <small>({leaderDef.nameEn})</small></strong>
                  <span className="ak-lg-stars">
                    운영 난이도 {'★'.repeat(leaderDef.difficultyStars)}{'☆'.repeat(3 - leaderDef.difficultyStars)}
                  </span>
                </div>
                <button
                  type="button"
                  className="ak-icon-btn"
                  onClick={() => setLeaderGuideOpen(false)}
                  aria-label="가이드 닫기"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="ak-lg-body">
                <div className="ak-lg-hero">
                  <img
                    src={getLeaderBoardImage(leaderDef.id) ?? getPlayerBoardImage(player.color)}
                    alt={`${leaderDef.nameKo} 보드`}
                    className="ak-lg-hero-img"
                  />
                  <div className="ak-lg-spec-row">
                    <span className="ak-lg-spec-chip">탐험가 {leaderDef.workersTotal}명</span>
                    <span className="ak-lg-spec-chip">시작: {startResParts.join(' · ') || '없음'}</span>
                    <span className="ak-lg-spec-chip">우상 {slotSpecs.length}슬롯</span>
                  </div>
                  <p className="ak-lg-overview">{leaderGuide.overviewKo}</p>
                </div>

                <div className="ak-lg-sec">
                  <h4>⚙️ 핵심 기믹</h4>
                  <div className="ak-lg-mechanic-list">
                    {leaderGuide.mechanics.map((m, idx) => (
                      <div key={idx} className="ak-lg-mechanic-card">
                        <strong>{m.titleKo}</strong>
                        <p>{m.bodyKo}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ak-lg-sec">
                  <h4>🔵 우상 슬롯 & 파란색 전용 보너스</h4>
                  <div className="ak-lg-slot-row">
                    {slotSpecs.map((spec, idx) => (
                      <span
                        key={idx}
                        className={`ak-lg-slot-chip ${spec.isBlue ? 'is-blue' : ''}`}
                      >
                        {spec.isBlue ? '🔵' : '▫'} +{spec.vp}VP{spec.grantFear ? ' 💀' : ''}
                      </span>
                    ))}
                  </div>
                  {blueBonuses.map((bb) => (
                    <div key={bb.id} className="ak-lg-blue-item">
                      <strong>{bb.labelKo}</strong>
                      <span>{bb.detailKo}</span>
                    </div>
                  ))}
                </div>

                <div className="ak-lg-sec">
                  <h4>🃏 전용 시작 카드 (4장)</h4>
                  <div className="ak-lg-starter-grid">
                    {starterCards.map((card) => (
                      <div key={card.id} className="ak-lg-starter-card">
                        <img src={assetUrl(card.imagePath)} alt={card.nameKo} />
                        <div>
                          <strong>{card.nameKo}</strong>
                          <p>{card.effectTextKo}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ak-lg-sec">
                  <h4><Lightbulb size={13} /> 실전 운영 꿀팁</h4>
                  <ul className="ak-lg-tips-list">
                    {leaderGuide.tipsKo.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="ak-lg-foot">
                <button
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  onClick={() => setLeaderGuideOpen(false)}
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
