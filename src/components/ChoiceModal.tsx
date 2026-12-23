import { useEffect, useState } from 'react';
import { Map, Sparkles, Undo2, X } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ASSISTANT_MAP,
  GUARDIAN_MAP,
  RESEARCH_BONUS_MAP,
  RESEARCH_TRACKS,
  TREE_PEDESTAL_REWARDS,
  getAssistantDualChoiceLabels,
  getNextResearchTier,
  getResearchCostOptionMeta,
  getResearchSpacePositionLabel,
} from '../data/arnakTiles';
import { getEffectiveResearchCost } from '../data/kutilCampaign';
import { MYSTIC_RITUALS } from '../engine/expansionElEngine';
import {
  canAffordResearchCost,
  getActivePlayer,
  getResolvedSiteDef,
  hasOpenWorkerSlot,
  isToolboxBlockedCard,
} from '../engine/arnakEngine';
import type { ArnakGameState, ResearchCostOption, ResourceBundle, ResourceKey, TravelIcon } from '../types/arnak';
import { RESOURCE_ICON_MAP, assetUrl } from '../utils/assets';

const TRAVEL_EMOJI_MAP: Record<TravelIcon, string> = {
  boot: '🥾신발',
  ship: '⛵배',
  car: '🚙차',
  plane: '✈️비행기',
};

export function formatSiteRewardKo(reward: ResourceBundle): string {
  const parts: string[] = [];
  if (reward.discardForReward) {
    parts.push(`1버림 → ${formatSiteRewardKo(reward.discardForReward)}`);
  }
  if (reward.coinForReward) {
    parts.push(`코인 ${reward.coinForReward.coin} → ${formatSiteRewardKo(reward.coinForReward.reward)}`);
  }
  if (reward.choiceCompass2OrFreeItem) {
    parts.push('나침반 2 또는 무료 도구 1');
  }
  if (reward.coin) parts.push(`코인 ${reward.coin}`);
  if (reward.compass) parts.push(`나침반 ${reward.compass}`);
  if (reward.tablet) parts.push(`석판 ${reward.tablet}`);
  if (reward.arrowhead) parts.push(`화살촉 ${reward.arrowhead}`);
  if (reward.jewel) parts.push(`보석 ${reward.jewel}`);
  if (reward.draw) parts.push(`드로우 ${reward.draw}`);
  if (reward.exile) parts.push(`추방 ${reward.exile}`);
  if (reward.upgrade) parts.push(`업그레이드 ${reward.upgrade}`);
  if (reward.fear) parts.push(`공포 ${reward.fear}`);
  if (reward.refreshAssistant) parts.push(`조수 재준비 ${reward.refreshAssistant}`);
  if (reward.refreshAssistants) parts.push(`조수 재준비 ${reward.refreshAssistants}`);
  if (reward.refreshGuardianBoon) parts.push(`수호자 축복 재준비 ${reward.refreshGuardianBoon}`);
  if (reward.choiceCoinOrCompass) parts.push('코인 1 또는 나침반 1');
  if (reward.freeIdolBonus) parts.push('우상 보너스 무료 발동');
  if (reward.gainTrackIdol) parts.push('트랙 우상 1개 획득');
  if (reward.useSupplyAssistantSilver) parts.push('공급처 조수 실버 발동');
  if (reward.useSupplyAssistantGold) parts.push('공급처 조수 골드 발동');
  if (reward.freeBasicSite) parts.push('기본 캠프 무료 발동');
  if (reward.encounterTier) parts.push(`조우 카드(${reward.encounterTier})`);
  if (reward.darkTablet) parts.push(`어둠의 석판 ${reward.darkTablet}`);
  if (reward.hireAssistant) parts.push('조수 고용');
  if (reward.upgradeAssistant) parts.push('조수 업그레이드');
  return parts.length > 0 ? parts.join(' + ') : '보상 확인';
}

interface ChoiceModalProps {
  state: ArnakGameState;
  canUndo: boolean;
  onUndo: () => void;
  onResolve: (payload: {
    cardUid?: string;
    cardUids?: string[];
    upgradeDir?: 'tablet_to_arrow' | 'arrow_to_jewel';
    stackIndex?: number;
    archiveIndex?: number;
    assistantIdx?: number;
    assistantChoice?: 'resource' | 'travel';
    slotId?: string;
    fromSlotId?: string;
    marketIndex?: number | null;
    fromDeckTopKind?: 'item' | 'artifact';
    researchTrack?: 'glass' | 'book';
    costIndex?: number;
    discountIndex?: number;
    optionId?: string;
    useCoins?: boolean;
    skip?: boolean;
  }) => void;
}

export function ChoiceModal({ state, canUndo, onUndo, onResolve }: ChoiceModalProps) {
  const [selectedDiscountIdx, setSelectedDiscountIdx] = useState(0);
  const [selectedExchangeAsstIdx, setSelectedExchangeAsstIdx] = useState(0);
  const [selectedArchiveIdx, setSelectedArchiveIdx] = useState(0);
  const [selectedFromSlotId, setSelectedFromSlotId] = useState<string>('');
  const [keepCardUids, setKeepCardUids] = useState<string[]>([]);
  const [minimized, setMinimized] = useState(false);

  const pc = state.pendingChoice;
  const pcSignature = pc
    ? `${pc.kind}|${'sourceLabel' in pc ? pc.sourceLabel : ''}|${state.pendingChoiceQueue?.length ?? 0}|${state.logs.length}`
    : '';
  useEffect(() => {
    setMinimized(false);
    setSelectedDiscountIdx(0);
    setSelectedExchangeAsstIdx(0);
    setSelectedArchiveIdx(0);
    setSelectedFromSlotId('');
    setKeepCardUids([]);
  }, [pcSignature]);

  // 캠페인 스토리 이벤트 팝업이 떠 있을 때는 선택 모달이 겹치지 않도록 대기
  if (!pc || state.campaign?.pendingStoryEvent) return null;

  const sourceTitle = 'sourceLabel' in pc ? pc.sourceLabel : '우상 선택';
  const isPlainRoundPass = pc.kind === 'keep_cards_on_pass' && !pc.forcedPass;

  // 맵 보기(최소화) 상태: 보드와 하단 손패·캠프 드로어를 자유롭게 조작할 수 있는 상단 컴팩트 바만 표시
  if (minimized) {
    return (
      <div className="ak-choice-minimized-bar" role="status" aria-live="polite">
        <span className="ak-cmb-title">
          <Sparkles size={14} />
          <strong>{sourceTitle}</strong>
          <small>선택 대기 중</small>
        </span>
        <div className="ak-cmb-actions">
          <button
            type="button"
            className="ak-btn ak-btn-gold ak-choice-mini-btn"
            onClick={() => setMinimized(false)}
          >
            선택창 열기
          </button>
          {canUndo && !isPlainRoundPass && (
            <button
              type="button"
              className="ak-btn ak-btn-ghost ak-choice-mini-btn"
              onClick={() => {
                setKeepCardUids([]);
                onUndo();
              }}
            >
              <Undo2 size={12} />
              <span>취소</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const player = getActivePlayer(state);
  const activateTargetsCount =
    pc.kind === 'activate_site_free'
      ? Object.values(state.boardSites).filter(
          (s) =>
            s.siteDefId !== null &&
            pc.allowedTiers.includes(s.tier) &&
            (!pc.allowedSlotIds || pc.allowedSlotIds.includes(s.slotId)) &&
            (!pc.mustBeEmpty || (pc.placeWorkerFree ? hasOpenWorkerSlot(s) : s.occupants.length === 0)) &&
            (!pc.mustBeOccupied || s.occupants.length > 0) &&
            (!pc.onlyMyOccupied || s.occupants.includes(player.index)) &&
            (!pc.excludedSlotIds || !pc.excludedSlotIds.includes(s.slotId)),
        ).length
      : 0;
  const guardianTargetsCount =
    pc.kind === 'overcome_guardian_free'
      ? Object.values(state.boardSites).filter(
          (s) =>
            s.guardianId !== null &&
            (!pc.requireMyOccupied || s.occupants.includes(player.index)) &&
            (!pc.requireUnoccupiedByOthers || !s.occupants.some((o) => o !== player.index)),
        ).length
      : 0;
  const researchFreeBookTargetsCount =
    pc.kind === 'research_with_discount' && pc.freeBookOnly
      ? (() => {
          const nextBookTier = getNextResearchTier(state.boardId, 'book', player.bookTier);
          if (nextBookTier === null || nextBookTier > player.glassTier) return 0;
          if (state.boardId === 'lizard' && state.lizardTrackGuardianId && player.bookTier === 4) return 0;
          const nextBookDef = RESEARCH_TRACKS[state.boardId][nextBookTier];
          return nextBookDef.costs.filter((_, idx) => {
            const meta = getResearchCostOptionMeta(state.boardId, 'book', player.bookTier, player.bookSpace, idx);
            return meta.valid && meta.allowedForTrack && meta.connected;
          }).length;
        })()
      : 0;
  const exileMarketTargetsCount =
    pc.kind === 'el_exile_market_card'
      ? state.market.filter(
          (c) => c && (!pc.kindFilter || ALL_CARD_DEFS[c.defId]?.kind === pc.kindFilter),
        ).length
      : 0;
  const hideSkipButton =
    (pc.kind === 'discard_from_hand' && pc.optional === false && player.hand.length > 0) ||
    pc.kind === 'pay_boot_for_arrowhead' ||
    pc.kind === 'el_pick_first_aid' ||
    pc.kind === 'army_knife_pick' ||
    pc.kind === 'spider_altar_choice' ||
    (pc.kind === 'el_exile_market_card' && pc.optional === false && exileMarketTargetsCount > 0) ||
    (pc.kind === 'research_with_discount' && Boolean(pc.freeBookOnly) && researchFreeBookTargetsCount > 0) ||
    (pc.kind === 'pick_card_from_list' && pc.step !== 'top_deck') ||
    (pc.kind === 'keep_cards_on_pass' && Boolean(pc.forcedPass)) ||
    (pc.kind === 'activate_site_free' && Boolean(pc.mandatory) && activateTargetsCount > 0) ||
    (pc.kind === 'overcome_guardian_free' && Boolean(pc.mandatory) && guardianTargetsCount > 0);
  const formatBundleLabel = (cost: Partial<Record<ResourceKey, number>>) => {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(cost)) {
      if (!v) continue;
      parts.push(`${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`);
    }
    return parts.join(' + ');
  };

  return (
    <div className="ak-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ak-modal-card ak-choice-card">
        <div className="ak-choice-head">
          <div className="ak-modal-title-ic">
            <Sparkles size={16} />
            <strong>{sourceTitle} · 선택 효과</strong>
          </div>
          <div className="ak-choice-head-actions">
            <button
              type="button"
              className="ak-btn ak-btn-ghost ak-choice-mini-btn"
              onClick={() => setMinimized(true)}
              aria-label="맵 보기"
            >
              <Map size={12} />
              <span>맵 보기</span>
            </button>
            {isPlainRoundPass ? (
              <button
                type="button"
                className="ak-icon-btn"
                onClick={() => {
                  setKeepCardUids([]);
                  onResolve({ skip: true });
                }}
                aria-label="패스 취소"
              >
                <X size={16} />
              </button>
            ) : (
              canUndo && (
                <button
                  type="button"
                  className="ak-btn ak-btn-ghost ak-choice-mini-btn"
                  onClick={() => {
                    setKeepCardUids([]);
                    onUndo();
                  }}
                  aria-label="이전 행동 취소"
                >
                  <Undo2 size={12} />
                  <span>취소</span>
                </button>
              )
            )}
          </div>
        </div>

        {pc.kind === 'exile_from_hand_or_play' && (
          <div className="ak-choice-body">
            <p>덱에서 영구히 추방할 카드를 1장 선택하세요. (공포 카드 정리 추천)</p>
            <div className="ak-choice-grid">
              {[...player.hand, ...player.playArea]
                .filter((c) => !pc.excludeCardUid || c.uid !== pc.excludeCardUid)
                .map((c) => {
                  const def = ALL_CARD_DEFS[c.defId];
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      className="ak-choice-card-btn"
                      onClick={() => onResolve({ cardUid: c.uid })}
                    >
                      <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                      <span>{def.nameKo}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {pc.kind === 'discard_from_hand' && (
          <div className="ak-choice-body">
            <p>
              버릴 카드를 손패에서 1장 선택하세요.
              {pc.thenReward?.draw ? (
                <span className="ak-deck-rem-pill">내 덱 잔여: {player.deck.length}장</span>
              ) : null}
            </p>
            {pc.thenReward?.draw && player.deck.length < pc.thenReward.draw && (
              <div className="ak-warn-box">
                <span>
                  ⚠ 현재 덱에 <strong>{player.deck.length}장</strong>만 남아 최대{' '}
                  <strong>{player.deck.length}장</strong>만 드로우됩니다. 아르낙 원작 규칙상
                  라운드 중에는 버린/사용한 카드를 다시 섞지 않습니다.
                </span>
              </div>
            )}
            <div className="ak-choice-grid">
              {player.hand.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <span>{def.nameKo}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'upgrade_resource' && (
          <div className="ak-choice-body">
            <p>업그레이드할 자원을 선택하세요.</p>
            <div className="ak-choice-actions">
              <button
                type="button"
                className="ak-btn ak-btn-gold"
                disabled={player.resources.tablet < 1}
                onClick={() => onResolve({ upgradeDir: 'tablet_to_arrow' })}
              >
                📜 석판 1 → 💠 화살촉 1
              </button>
              <button
                type="button"
                className="ak-btn ak-btn-gold"
                disabled={player.resources.arrowhead < 1}
                onClick={() => onResolve({ upgradeDir: 'arrow_to_jewel' })}
              >
                💠 화살촉 1 → 💎 보석 1
              </button>
            </div>
          </div>
        )}

        {pc.kind === 'hire_assistant' && (
          <div className="ak-choice-body">
            <p>
              {pc.fromSnakeTrack
                ? state.mode !== 'campaign' || state.campaign?.chapterId !== 2
                  ? '뱀 사원 연구 트랙에서 구출할 조수 1명을 선택하세요. (피로/소진 상태로 합류)'
                  : '뱀 사원 연구 트랙에서 구출할 조수 1명을 선택하세요.'
                : '고용할 실버 조수 1명을 선택하세요.'}
            </p>
            <div className="ak-choice-grid">
              {pc.fromSnakeTrack
                ? (state.snakeTrackAssistants ?? []).map((asstId, idx) => {
                    const def = ASSISTANT_MAP[asstId];
                    if (!def) return null;
                    return (
                      <button
                        key={`${asstId}-${idx}`}
                        type="button"
                        className="ak-choice-card-btn"
                        onClick={() => onResolve({ stackIndex: idx })}
                      >
                        <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} />
                        <strong>{def.nameKo}</strong>
                        <small>{def.silverTextKo}</small>
                        <small className="ak-stack-rem">구출 더미 #{idx + 1}</small>
                      </button>
                    );
                  })
                : state.assistantStacks.map((stack, sIdx) => {
                    const top = stack[0];
                    if (!top) return null;
                    const def = ASSISTANT_MAP[top];
                    return (
                      <button
                        key={sIdx}
                        type="button"
                        className="ak-choice-card-btn"
                        onClick={() => onResolve({ stackIndex: sIdx })}
                      >
                        <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} />
                        <strong>{def.nameKo}</strong>
                        <small>{def.silverTextKo}</small>
                        <small className="ak-stack-rem">더미 {sIdx + 1} · {stack.length}명 남음</small>
                      </button>
                    );
                  })}
            </div>
          </div>
        )}

        {pc.kind === 'upgrade_assistant' && (
          <div className="ak-choice-body">
            <p>골드 등급으로 승급할 조수를 선택하세요.</p>
            <div className="ak-choice-grid">
              {player.assistants.map((a, idx) => {
                if (a.gold || (pc.excludeAssistantDefId && a.defId === pc.excludeAssistantDefId)) return null;
                const def = ASSISTANT_MAP[a.defId];
                return (
                  <button
                    key={idx}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ assistantIdx: idx })}
                  >
                    <img src={assetUrl(def.goldImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{def.goldTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'activate_site_free' && (() => {
          const targets = Object.values(state.boardSites).filter(
            (s) =>
              s.siteDefId !== null &&
              pc.allowedTiers.includes(s.tier) &&
              (!pc.allowedSlotIds || pc.allowedSlotIds.includes(s.slotId)) &&
              (!pc.mustBeEmpty || (pc.placeWorkerFree ? hasOpenWorkerSlot(s) : s.occupants.length === 0)) &&
              (!pc.mustBeOccupied || s.occupants.length > 0) &&
              (!pc.onlyMyOccupied || s.occupants.includes(player.index)) &&
              (!pc.excludedSlotIds || !pc.excludedSlotIds.includes(s.slotId)),
          );
          return (
            <div className="ak-choice-body">
              <p>
                {pc.placeWorkerFree
                  ? (pc.times ?? 1) > 1
                    ? `탐험가를 무료로 배치해 ${pc.times}회 발동할 기본 캠프를 선택하세요.`
                    : '탐험가를 무료로 배치해 발동할 기본 캠프를 선택하세요.'
                  : pc.onlyMyOccupied
                    ? '재발동할 내 점유 발굴지를 선택하세요. (II단계는 나침반 2 지불)'
                    : pc.excludedSlotIds && pc.excludedSlotIds.length > 0
                      ? '앞서 선택한 곳과 다른 기본 캠프를 선택하세요.'
                      : `무료로 발동할 유적지를 선택하세요.${(pc.times ?? 1) > 1 ? ` (남은 ${pc.times}회)` : ''}`}
              </p>
              {targets.length === 0 ? (
                <p className="ak-empty-note">현재 조건에 맞는 대상이 없습니다. 하단의 [이 선택 효과 건너뛰기]를 눌러 닫으세요.</p>
              ) : (
                <div className="ak-choice-list">
                  {targets.map((s) => {
                    const sDef = getResolvedSiteDef(state.boardId, s)!;
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        className="ak-choice-site-btn"
                        onClick={() => onResolve({ slotId: s.slotId })}
                      >
                        {sDef.imagePath && (
                          <img src={assetUrl(sDef.imagePath)} alt={sDef.nameKo} className="ak-csb-img" />
                        )}
                        <div className="ak-csb-meta">
                          <strong>{sDef.nameKo}</strong>
                          <small>{formatSiteRewardKo(sDef.reward)}</small>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {pc.kind === 'relocate_worker' && (() => {
          const myWorkerSites = Object.values(state.boardSites).filter(
            (s) =>
              s.occupants.includes(player.index) &&
              (!pc.fromAllowedTiers || pc.fromAllowedTiers.includes(s.tier)),
          );
          const activeFromSlotId = myWorkerSites.some((s) => s.slotId === selectedFromSlotId)
            ? selectedFromSlotId
            : myWorkerSites[0]?.slotId ?? '';
          const targets = Object.values(state.boardSites).filter(
            (s) =>
              s.siteDefId !== null &&
              s.slotId !== activeFromSlotId &&
              pc.allowedTiers.includes(s.tier) &&
              (!pc.mustBeEmpty || hasOpenWorkerSlot(s)) &&
              (!pc.noGuardian || s.guardianId === null),
          );
          return (
            <div className="ak-choice-body">
              <p>탐험가를 옮겨 발동할 빈 유적지를 선택하세요.</p>
              {myWorkerSites.length > 1 && (
                <div className="ak-disc-tabs">
                  {myWorkerSites.map((ws) => {
                    const wDef = getResolvedSiteDef(state.boardId, ws);
                    return (
                      <button
                        key={ws.slotId}
                        type="button"
                        className={`ak-btn ${activeFromSlotId === ws.slotId ? 'ak-btn-gold' : 'ak-btn-ghost'} ak-xs-btn`}
                        onClick={() => setSelectedFromSlotId(ws.slotId)}
                      >
                        출발: {wDef?.nameKo ?? ws.slotId}
                      </button>
                    );
                  })}
                </div>
              )}
              {targets.length === 0 ? (
                <p className="ak-empty-note">현재 조건에 맞는 대상이 없습니다. 하단의 [이 선택 효과 건너뛰기]를 눌러 닫으세요.</p>
              ) : (
                <div className="ak-choice-list">
                  {targets.map((s) => {
                    const sDef = getResolvedSiteDef(state.boardId, s)!;
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        className="ak-choice-site-btn"
                        onClick={() =>
                          onResolve({
                            fromSlotId: activeFromSlotId || undefined,
                            slotId: s.slotId,
                          })
                        }
                      >
                        {sDef.imagePath && (
                          <img src={assetUrl(sDef.imagePath)} alt={sDef.nameKo} className="ak-csb-img" />
                        )}
                        <div className="ak-csb-meta">
                          <strong>{sDef.nameKo}</strong>
                          <small>{formatSiteRewardKo(sDef.reward)}</small>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {pc.kind === 'move_guardian_and_activate' && (() => {
          const myGuardedSites = Object.values(state.boardSites).filter(
            (s) => s.occupants.includes(player.index) && s.guardianId !== null,
          );
          const activeFromSlotId = myGuardedSites.some((s) => s.slotId === selectedFromSlotId)
            ? selectedFromSlotId
            : myGuardedSites[0]?.slotId ?? '';
          const targets = Object.values(state.boardSites).filter(
            (s) =>
              s.siteDefId !== null &&
              (s.tier === 'basic' || s.tier === 'level1') &&
              s.occupants.length === 0 &&
              s.guardianId === null,
          );
          return (
            <div className="ak-choice-body">
              <p>내 점유지의 수호자를 빈 기본/I단계 발굴지로 옮기고 해당 발굴지를 발동합니다.</p>
              {myGuardedSites.length > 1 && (
                <div className="ak-disc-tabs">
                  {myGuardedSites.map((gs) => {
                    const gDef = GUARDIAN_MAP[gs.guardianId!];
                    return (
                      <button
                        key={gs.slotId}
                        type="button"
                        className={`ak-btn ${activeFromSlotId === gs.slotId ? 'ak-btn-gold' : 'ak-btn-ghost'} ak-xs-btn`}
                        onClick={() => setSelectedFromSlotId(gs.slotId)}
                      >
                        수호자: {gDef.nameKo}
                      </button>
                    );
                  })}
                </div>
              )}
              {myGuardedSites.length === 0 || targets.length === 0 ? (
                <p className="ak-empty-note">현재 조건에 맞는 대상이 없습니다. 하단의 [이 선택 효과 건너뛰기]를 눌러 닫으세요.</p>
              ) : (
                <div className="ak-choice-list">
                  {targets.map((s) => {
                    const sDef = getResolvedSiteDef(state.boardId, s)!;
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        className="ak-choice-site-btn"
                        onClick={() =>
                          onResolve({
                            fromSlotId: activeFromSlotId || undefined,
                            slotId: s.slotId,
                          })
                        }
                      >
                        {sDef.imagePath && (
                          <img src={assetUrl(sDef.imagePath)} alt={sDef.nameKo} className="ak-csb-img" />
                        )}
                        <div className="ak-csb-meta">
                          <strong>{sDef.nameKo}</strong>
                          <small>{formatSiteRewardKo(pc.rewardOverride ?? sDef.reward)}</small>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {pc.kind === 'recall_worker' && (() => {
          const myWorkerSites = Object.values(state.boardSites).filter(
            (s) =>
              s.occupants.includes(player.index) &&
              (!pc.allowedTiers || pc.allowedTiers.includes(s.tier)),
          );
          return (
            <div className="ak-choice-body">
              <p>
                {pc.allowedTiers?.includes('basic') && pc.allowedTiers.length === 1
                  ? '기본 캠프에서 회수할 내 탐험가를 선택하세요.'
                  : '회수할 내 탐험가가 있는 유적지를 선택하세요.'}
              </p>
              <div className="ak-choice-list">
                {myWorkerSites.map((s) => {
                  const sDef = getResolvedSiteDef(state.boardId, s);
                  return (
                    <button
                      key={s.slotId}
                      type="button"
                      className="ak-choice-site-btn"
                      onClick={() => onResolve({ slotId: s.slotId })}
                    >
                      {sDef?.imagePath && (
                        <img src={assetUrl(sDef.imagePath)} alt={sDef.nameKo} className="ak-csb-img" />
                      )}
                      <div className="ak-csb-meta">
                        <strong>{sDef?.nameKo ?? s.slotId}</strong>
                        <small>{s.guardianId ? '⚠ 수호자 있음 (회수 추천)' : '내 탐험가 배치됨'}</small>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {pc.kind === 'overcome_guardian_free' && (() => {
          const targets = Object.values(state.boardSites).filter(
            (s) =>
              s.guardianId !== null &&
              (!pc.requireMyOccupied || s.occupants.includes(player.index)) &&
              (!pc.requireUnoccupiedByOthers || !s.occupants.some((o) => o !== player.index)),
          );
          return (
            <div className="ak-choice-body">
              <p>극복할 수호자를 선택하세요.</p>
              {targets.length === 0 ? (
                <p className="ak-empty-note">현재 조건에 맞는 대상이 없습니다. 하단의 [이 선택 효과 건너뛰기]를 눌러 닫으세요.</p>
              ) : (
                <div className="ak-choice-grid">
                  {targets.map((s) => {
                    const g = GUARDIAN_MAP[s.guardianId!];
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        className="ak-choice-card-btn"
                        onClick={() => onResolve({ slotId: s.slotId })}
                      >
                        <img src={assetUrl(g.imagePath)} alt={g.nameKo} />
                        <strong>{g.nameKo}</strong>
                        <small>{g.boonTextKo}</small>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {pc.kind === 'buy_with_discount' && (() => {
          const marketTargets = state.market
            .map((c, mIdx) => ({ c, mIdx }))
            .filter(({ c }) => c && ALL_CARD_DEFS[c.defId]?.kind === pc.cardKind);
          const deckLen = pc.cardKind === 'item' ? state.itemDeck.length : state.artifactDeck.length;
          const destHint = pc.toHand
            ? ' · 손패로 획득'
            : pc.toDeckTop
              ? ' · 덱 맨 위로 획득'
              : '';
          return (
            <div className="ak-choice-body">
              <p>
                할인 구매할 카드를 선택하세요 (할인 {pc.discount >= 90 ? '무료' : pc.discount}
                {destHint}).
              </p>
              {marketTargets.length === 0 && (!pc.includeDeckTop || deckLen === 0) ? (
                <p className="ak-empty-note">현재 조건에 맞는 대상이 없습니다. 하단의 [이 선택 효과 건너뛰기]를 눌러 닫으세요.</p>
              ) : (
                <div className="ak-choice-grid">
                  {marketTargets.map(({ c, mIdx }) => {
                    const def = ALL_CARD_DEFS[c!.defId];
                    const finalCost = Math.max(0, def.cost - pc.discount);
                    const canAfford =
                      def.kind === 'item'
                        ? player.resources.coin >= finalCost
                        : player.resources.compass >= finalCost;
                    return (
                      <button
                        key={c!.uid}
                        type="button"
                        className="ak-choice-card-btn"
                        disabled={!canAfford}
                        onClick={() => onResolve({ marketIndex: mIdx })}
                      >
                        <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                        <strong>{def.nameKo}</strong>
                        <small>비용 {finalCost}</small>
                      </button>
                    );
                  })}
                  {pc.includeDeckTop && (
                    <button
                      type="button"
                      className="ak-choice-card-btn"
                      disabled={deckLen === 0}
                      onClick={() => onResolve({ marketIndex: null, fromDeckTopKind: pc.cardKind })}
                    >
                      <img src={assetUrl('cards/back.jpg')} alt="덱 맨 위" />
                      <strong>{pc.cardKind === 'item' ? '도구 덱 맨 위' : '유물 덱 맨 위'}</strong>
                      <small>{deckLen === 0 ? '덱 소진' : '할인 구매'}</small>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {pc.kind === 'pick_card_from_list' && (
          <div className="ak-choice-body">
            <p>
              {pc.step === 'top_deck'
                ? '덱 맨 위에 올려둘 카드 1장을 선택하세요. (나머지는 버림 더미로 이동)'
                : '손에 남길 카드 1장을 선택하세요.'}
            </p>
            <div className="ak-choice-grid">
              {pc.cards.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                  </button>
                );
              })}
            </div>
            {pc.step === 'top_deck' && (
              <button
                type="button"
                className="ak-btn ak-btn-ghost ak-full-btn"
                onClick={() => onResolve({ skip: true })}
              >
                덱 위에 올리지 않고 버리기
              </button>
            )}
          </div>
        )}

        {pc.kind === 'research_with_discount' && (() => {
          const safeDiscIdx = Math.min(selectedDiscountIdx, pc.discountOptions.length - 1);
          const activeDiscount = pc.discountOptions[safeDiscIdx] ?? {};
          const trackDefs = RESEARCH_TRACKS[state.boardId];
          const nextGlassTier = getNextResearchTier(state.boardId, 'glass', player.glassTier);
          const nextGlass = nextGlassTier !== null ? trackDefs[nextGlassTier] : null;
          const rawNextBookTier = getNextResearchTier(state.boardId, 'book', player.bookTier);
          const nextBook =
            rawNextBookTier !== null && rawNextBookTier <= player.glassTier
              ? trackDefs[rawNextBookTier]
              : null;
          const glassPosLabel = getResearchSpacePositionLabel(state.boardId, player.glassTier, player.glassSpace);
          const bookPosLabel = getResearchSpacePositionLabel(state.boardId, player.bookTier, player.bookSpace);
          const availCrateIdols = Math.max(0, player.idolsOnBoard - player.idolSlotsUsed.filter(Boolean).length);

          const isGlassLizardBlocked =
            state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.glassTier === 4;
          const isBookLizardBlocked =
            state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.bookTier === 4;

          const renderDiscountedCost = (cost: ResearchCostOption) => {
            if (pc.freeBookOnly) return '무료!';
            const chips: string[] = [];
            if (cost.idol) chips.push(`🗿 상자 우상 ${cost.idol}`);
            for (const [k, raw] of Object.entries(cost)) {
              if (k === 'idol' || k === 'travel' || k === 'discard' || k === 'exile' || k === 'fear' || !raw) continue;
              const req = Math.max(0, (raw as number) - (activeDiscount[k as ResourceKey] ?? 0));
              if (req > 0 && RESOURCE_ICON_MAP[k as ResourceKey]) {
                chips.push(`${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${req}`);
              }
            }
            if (cost.travel && cost.travel.length > 0) {
              chips.push(cost.travel.map((t) => TRAVEL_EMOJI_MAP[t] ?? t).join(' '));
            }
            if (cost.discard) chips.push(`🃏손패 버림 ${cost.discard}`);
            if (cost.exile) chips.push(`🔥추방 ${cost.exile}`);
            if (cost.fear) chips.push(`😱공포 ${cost.fear}`);
            if (cost.spendGuardianBoon) chips.push(`🐉수호자 축복 뒤집기 ${cost.spendGuardianBoon}`);
            return chips.length > 0 ? chips.join(' + ') : '무료!';
          };

          const canAffordDiscounted = (cost: ResearchCostOption) => {
            if (pc.freeBookOnly) return true;
            return canAffordResearchCost(player, cost, activeDiscount);
          };

          const getDiscountSpaceBonusHint = (tier: number, targetSpaceIdx: number, isGlass: boolean) => {
            const slot = state.researchBonusSlots.find(
              (b) =>
                b.tier === tier &&
                b.slotIndex === targetSpaceIdx &&
                b.tokenId !== null &&
                (!b.faceDown || isGlass),
            );
            if (!slot || !slot.tokenId) return null;
            return slot.faceDown ? ' · 🎁정상토큰' : ` · 🎁${RESEARCH_BONUS_MAP[slot.tokenId]?.textKo ?? '보너스'}`;
          };

          return (
            <div className="ak-choice-body">
              <p>
                {pc.freeBookOnly
                  ? '전진할 노트북 연구 칸을 선택하세요. (무료 전진)'
                  : '할인을 적용해 즉시 연구 트랙을 전진할 수 있습니다. (원하지 않으면 닫기 X)'}
              </p>
              {!pc.freeBookOnly && pc.discountOptions.length > 1 && (
                <div className="ak-disc-tabs">
                  {pc.discountOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`ak-btn ${safeDiscIdx === idx ? 'ak-btn-gold' : 'ak-btn-ghost'} ak-xs-btn`}
                      onClick={() => setSelectedDiscountIdx(idx)}
                    >
                      {formatBundleLabel(opt)} 할인
                    </button>
                  ))}
                </div>
              )}

              {!pc.freeBookOnly && (
                <div className="ak-res-section">
                  <strong>🔍 돋보기 전진 ({glassPosLabel} → {nextGlass ? `${nextGlass.tier}단계` : '정상'})</strong>
                  {nextGlass ? (
                    <>
                      <small className="ak-reward-line">보상: {nextGlass.glassTextKo}</small>
                      {state.boardId === 'snake' && nextGlass.tier === 4 && (
                        <>
                          <small className="ak-warn-inline">
                            ※ 슬롯에 끼우지 않은 상자 우상만 지불 가능 (보유 {availCrateIdols}개)
                          </small>
                          {state.mode === 'campaign' &&
                            (state.campaign?.series ?? 'kutil') === 'kutil' &&
                            state.campaign?.chapterId === 2 &&
                            availCrateIdols < 1 && (
                            <small className="ak-warn-inline">
                              ※ 제2장 I단계에는 우상이 없습니다. 시작 상자 우상 1개 또는 II단계(🧭6) 개척으로 우상 2개를 확보하세요.
                            </small>
                          )}
                        </>
                      )}
                      <div className="ak-cost-options">
                        {nextGlass.costs.map((raw, idx) => {
                          const meta = getResearchCostOptionMeta(state.boardId, 'glass', player.glassTier, player.glassSpace, idx);
                          if (!meta.valid || !meta.allowedForTrack) return null;
                          const c = getEffectiveResearchCost(state, nextGlass.tier, raw);
                          const connected = meta.connected && !isGlassLizardBlocked;
                          const affordable = canAffordDiscounted(c);
                          const posLabel = meta.labelKo ?? '';
                          const bonusHint = connected ? getDiscountSpaceBonusHint(nextGlass.tier, meta.targetSpaceIdx, true) : null;
                          const reasonHint = isGlassLizardBlocked
                            ? ' (도마뱀 수호자 차단)'
                            : !connected
                              ? ' (경로 미연결)'
                              : !affordable
                                ? c.idol && availCrateIdols < c.idol
                                  ? ' (상자 우상 부족)'
                                  : c.spendGuardianBoon &&
                                      player.overcomeGuardians.filter((g) => !g.boonUsed && !g.noBoon).length <
                                        c.spendGuardianBoon
                                    ? ' (미사용 수호자 축복 부족)'
                                    : ' (자원 부족)'
                                : '';
                          return (
                            <button
                              key={idx}
                              type="button"
                              className="ak-btn ak-btn-gold"
                              disabled={!connected || !affordable}
                              onClick={() =>
                                onResolve({
                                  researchTrack: 'glass',
                                  costIndex: idx,
                                  discountIndex: safeDiscIdx,
                                })
                              }
                            >
                              {posLabel}
                              {renderDiscountedCost(c)}
                              {bonusHint ?? ''}
                              {reasonHint}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <small>최대 단계 도달</small>
                  )}
                </div>
              )}

              <div className="ak-res-section">
                <strong>📓 노트북 전진 ({bookPosLabel} → {nextBook ? `${nextBook.tier}단계` : '대기'})</strong>
                {nextBook ? (
                  <>
                    <small className="ak-reward-line">보상: {nextBook.bookTextKo}</small>
                    {state.boardId === 'snake' && nextBook.tier === 4 && (
                      <small className="ak-warn-inline">
                        ※ 슬롯에 끼우지 않은 상자 우상만 지불 가능 (보유 {availCrateIdols}개)
                      </small>
                    )}
                    <div className="ak-cost-options">
                      {nextBook.costs.map((raw, idx) => {
                        const meta = getResearchCostOptionMeta(state.boardId, 'book', player.bookTier, player.bookSpace, idx);
                        if (!meta.valid || !meta.allowedForTrack) return null;
                        const c = getEffectiveResearchCost(state, nextBook.tier, raw);
                        const connected = meta.connected && !isBookLizardBlocked;
                        const affordable = canAffordDiscounted(c);
                        const posLabel = meta.labelKo ?? '';
                        const bonusHint = connected ? getDiscountSpaceBonusHint(nextBook.tier, meta.targetSpaceIdx, false) : null;
                        const reasonHint = isBookLizardBlocked
                          ? ' (도마뱀 수호자 차단)'
                          : !connected
                            ? ' (경로 미연결)'
                            : !affordable
                              ? c.idol && availCrateIdols < c.idol
                                ? ' (상자 우상 부족)'
                                : c.spendGuardianBoon &&
                                    player.overcomeGuardians.filter((g) => !g.boonUsed && !g.noBoon).length <
                                      c.spendGuardianBoon
                                  ? ' (미사용 수호자 축복 부족)'
                                  : ' (자원 부족)'
                              : '';
                        return (
                          <button
                            key={idx}
                            type="button"
                            className="ak-btn ak-btn-gold"
                            disabled={!connected || !affordable}
                            onClick={() =>
                              onResolve({
                                researchTrack: 'book',
                                costIndex: idx,
                                discountIndex: safeDiscIdx,
                              })
                            }
                          >
                            {posLabel}
                            {renderDiscountedCost(c)}
                            {bonusHint ?? ''}
                            {reasonHint}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <small>
                    {(state.boardId === 'monkey' || state.boardId === 'waterfall') && player.bookTier === 3 && player.glassTier < 5
                      ? '먼저 돋보기로 좌측 칸(5단계)에 진입해야 노트북이 우측 경로로 전진할 수 있습니다.'
                      : '돋보기보다 앞설 수 없거나 최대 단계입니다.'}
                  </small>
                )}
              </div>
            </div>
          );
        })()}

        {pc.kind === 'use_supply_assistant' && (
          <div className="ak-choice-body">
            <p>
              공급처 조수 1명의 <strong>{pc.gold ? '골드' : '실버'}</strong> 효과를 발동합니다.{' '}
              {pc.moveToBottom ? '(사용 후 더미 맨 아래로 이동합니다)' : '(조수는 그대로 남습니다)'}
            </p>
            <div className="ak-choice-grid">
              {state.assistantStacks.map((stack, sIdx) => {
                const top = stack[0];
                if (!top) return null;
                const def = ASSISTANT_MAP[top];
                const dualLabels = getAssistantDualChoiceLabels(def.id, pc.gold);
                const isDual = Boolean(dualLabels);
                const needCoinForAsst4 = def.id === 'assistant-4' && player.resources.coin < 1;
                return (
                  <div key={sIdx} className="ak-choice-card-wrap">
                    <img src={assetUrl(pc.gold ? def.goldImagePath : def.silverImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{pc.gold ? def.goldTextKo : def.silverTextKo}</small>
                    <div className="ak-asst-btns">
                      <button
                        type="button"
                        className="ak-btn ak-btn-gold ak-xs-btn"
                        disabled={needCoinForAsst4}
                        onClick={() => onResolve({ stackIndex: sIdx, assistantChoice: 'resource' })}
                      >
                        {needCoinForAsst4
                          ? '코인 1 필요'
                          : dualLabels
                            ? dualLabels.resourceLabel
                            : '효과 발동'}
                      </button>
                      {isDual && dualLabels && (
                        <button
                          type="button"
                          className="ak-btn ak-btn-ghost ak-xs-btn"
                          disabled={needCoinForAsst4}
                          onClick={() => onResolve({ stackIndex: sIdx, assistantChoice: 'travel' })}
                        >
                          {dualLabels.travelLabel}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'exchange_assistant' && (
          <div className="ak-choice-body">
            <p>교체할 내 조수를 선택한 뒤, 가져올 공급처 조수를 누르세요. (등급 유지 + 준비 상태)</p>
            <div className="ak-disc-tabs">
              {player.assistants.map((a, idx) => {
                const def = ASSISTANT_MAP[a.defId];
                return (
                  <button
                    key={`${a.defId}-${idx}`}
                    type="button"
                    className={`ak-btn ${selectedExchangeAsstIdx === idx ? 'ak-btn-gold' : 'ak-btn-ghost'} ak-xs-btn`}
                    onClick={() => setSelectedExchangeAsstIdx(idx)}
                  >
                    내 조수: {def.nameKo} ({a.gold ? '골드' : '실버'})
                  </button>
                );
              })}
            </div>
            <div className="ak-choice-grid">
              {state.assistantStacks.map((stack, sIdx) => {
                const top = stack[0];
                if (!top) return null;
                const def = ASSISTANT_MAP[top];
                return (
                  <button
                    key={sIdx}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() =>
                      onResolve({
                        assistantIdx: Math.min(selectedExchangeAsstIdx, player.assistants.length - 1),
                        stackIndex: sIdx,
                      })
                    }
                  >
                    <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{def.silverTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'pick_exiled_item' && (
          <div className="ak-choice-body">
            <p>추방 더미에서 덱 맨 아래로 가져올 도구 카드 1장을 선택하세요.</p>
            <div className="ak-choice-grid">
              {state.exilePile
                .filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'item')
                .map((c) => {
                  const def = ALL_CARD_DEFS[c.defId];
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      className="ak-choice-card-btn"
                      onClick={() => onResolve({ cardUid: c.uid })}
                    >
                      <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                      <strong>{def.nameKo}</strong>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {pc.kind === 'choose_binary_option' && (
          <div className="ak-choice-body">
            <p>{pc.titleKo}</p>
            <div className="ak-choice-actions">
              {pc.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="ak-btn ak-btn-gold"
                  onClick={() => onResolve({ optionId: opt.id })}
                >
                  {opt.labelKo}
                </button>
              ))}
            </div>
          </div>
        )}

        {pc.kind === 'army_knife_pick' && (() => {
          const canExileOther = [...player.hand, ...player.playArea].some(
            (c) => !pc.excludeCardUid || c.uid !== pc.excludeCardUid,
          );
          return (
            <div className="ak-choice-body">
              <p>서로 다른 보상 2가지를 선택하세요. (남은 선택 {pc.remaining}회)</p>
              <div className="ak-choice-actions">
                <button
                  type="button"
                  className="ak-btn ak-btn-gold"
                  disabled={pc.chosen.includes('exile') || !canExileOther}
                  onClick={() => onResolve({ optionId: 'exile' })}
                >
                  {canExileOther ? '카드 1장 추방' : '추방할 카드 없음'}
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-gold"
                  disabled={pc.chosen.includes('coin')}
                  onClick={() => onResolve({ optionId: 'coin' })}
                >
                  코인 +1
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-gold"
                  disabled={pc.chosen.includes('compass')}
                  onClick={() => onResolve({ optionId: 'compass' })}
                >
                  나침반 +1
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-gold"
                  disabled={pc.chosen.includes('tablet')}
                  onClick={() => onResolve({ optionId: 'tablet' })}
                >
                  석판 +1
                </button>
              </div>
            </div>
          );
        })()}

        {pc.kind === 'refresh_assistant' && (
          <div className="ak-choice-body">
            <p>재준비할 조수를 선택하세요. (남은 {pc.count}명)</p>
            <div className="ak-choice-grid">
              {player.assistants.map((a, idx) => {
                if (!a.exhausted) return null;
                const def = ASSISTANT_MAP[a.defId];
                return (
                  <button
                    key={`${a.defId}-${idx}`}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ assistantIdx: idx })}
                  >
                    <img src={assetUrl(a.gold ? def.goldImagePath : def.silverImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{a.gold ? def.goldTextKo : def.silverTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'pay_boot_for_arrowhead' && (
          <div className="ak-choice-body">
            <p>
              신발 이동 아이콘 1개를 지불해 {pc.rewardLabelKo ?? '화살촉 1개'}를 획득합니다. (카드 1장 버리기 또는 코인 2개)
            </p>
            <div className="ak-choice-grid">
              {player.hand.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="ak-btn ak-btn-ghost ak-full-btn"
              disabled={player.resources.coin < 2}
              onClick={() => onResolve({ useCoins: true })}
            >
              코인 2개 지불 (비행기 대체) → {pc.rewardLabelKo ?? '화살촉 +1'}
            </button>
          </div>
        )}

        {pc.kind === 'keep_cards_on_pass' && (
          <div className="ak-choice-body">
            <p>
              다음 라운드까지 손에 <strong>유지할 카드</strong>를 고르세요. (선택하지 않은 카드는 버리고, 총 5장이 될 때까지 새로 뽑습니다.)
            </p>
            <div className="ak-choice-grid">
              {player.hand.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                const selected = keepCardUids.includes(c.uid);
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className={`ak-choice-card-btn ${selected ? 'is-active' : ''}`}
                    style={
                      selected
                        ? { outline: '2px solid #facc15', background: 'rgba(250, 204, 21, 0.16)' }
                        : undefined
                    }
                    onClick={() =>
                      setKeepCardUids((prev) =>
                        prev.includes(c.uid) ? prev.filter((u) => u !== c.uid) : [...prev, c.uid],
                      )
                    }
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{selected ? '✅ 유지' : '버림'}</small>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="ak-btn ak-btn-primary ak-full-btn"
              onClick={() => {
                const picked = keepCardUids.filter((u) => player.hand.some((c) => c.uid === u));
                setKeepCardUids([]);
                onResolve({ cardUids: picked });
              }}
            >
              {keepCardUids.filter((u) => player.hand.some((c) => c.uid === u)).length > 0
                ? `선택한 ${keepCardUids.filter((u) => player.hand.some((c) => c.uid === u)).length}장 유지하고 라운드 패스`
                : '전부 버리고 5장 새로 드로우 (라운드 패스)'}
            </button>
          </div>
        )}

        {pc.kind === 'monkey_artifact_free' && state.monkeyTrackArtifact && (() => {
          const mDef = ALL_CARD_DEFS[state.monkeyTrackArtifact.defId];
          return (
            <div className="ak-choice-body">
              <p>원숭이 사원 유물 칸 도달! 아래 유물을 <strong>무료 발동</strong>하거나 <strong>코인 3개로 구매+발동</strong>할 수 있습니다.</p>
              {mDef && (
                <div className="ak-buy-preview">
                  <img src={assetUrl(mDef.imagePath)} alt={mDef.nameKo} />
                  <div>
                    <h3>{mDef.nameKo}</h3>
                    <p>{mDef.effectTextKo}</p>
                  </div>
                </div>
              )}
              <div className="ak-choice-opt-col">
                <button
                  type="button"
                  className="ak-btn ak-btn-gold ak-full-btn"
                  onClick={() => onResolve({ optionId: 'activate' })}
                >
                  무료 발동하기 (유물은 보드에 유지)
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  disabled={player.resources.coin < 3}
                  onClick={() => onResolve({ optionId: 'buy_3_coins' })}
                >
                  🪙 코인 3개로 내 덱에 구매 + 무료 발동
                </button>
              </div>
            </div>
          );
        })()}

        {pc.kind === 'spider_altar_choice' && (() => {
          const altar = state.spiderAltars?.find((a) => a.id === pc.altarId);
          const aDef = altar?.artifact ? ALL_CARD_DEFS[altar.artifact.defId] : null;
          if (!altar || !aDef) return null;
          return (
            <div className="ak-choice-body">
              <p>
                거미 사원 <strong>{altar.triggerTier}단계 제단 유물</strong> (+{altar.vp} VP)! 석판 1개를 지불하거나 <strong>어둠의 석판(-1 VP)</strong>을 받아 발동할 수 있습니다.
              </p>
              <div className="ak-buy-preview">
                <img src={assetUrl(aDef.imagePath)} alt={aDef.nameKo} />
                <div>
                  <h3>{aDef.nameKo}</h3>
                  <p>{aDef.effectTextKo}</p>
                </div>
              </div>
              <div className="ak-choice-opt-col">
                <button
                  type="button"
                  className="ak-btn ak-btn-gold ak-full-btn"
                  disabled={player.resources.tablet < 1}
                  onClick={() => onResolve({ optionId: 'pay_tablet' })}
                >
                  석판 1개 지불 → 유물 발동 (+{altar.vp} VP)
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  onClick={() => onResolve({ optionId: 'take_dark_tablet' })}
                >
                  어둠의 석판(-1 VP) 감수 → 유물 발동 (+{altar.vp} VP)
                </button>
                <button
                  type="button"
                  className="ak-btn ak-btn-ghost ak-full-btn"
                  onClick={() => onResolve({ skip: true })}
                >
                  건너뛰기
                </button>
              </div>
            </div>
          );
        })()}

        {pc.kind === 'tree_pedestal_pick' && (() => {
          const pedUsed = pc.tier === 3 ? state.treePedestalsUsed?.tier3 : state.treePedestalsUsed?.tier5;
          return (
            <div className="ak-choice-body">
              <p>나무 사원 <strong>{pc.tier}단계 우상 제단</strong> 4곳 중 하나를 선택해 추가 보상을 받으세요!</p>
              <div className="ak-choice-opt-col">
                {TREE_PEDESTAL_REWARDS[pc.tier].map((ped) => {
                  const used = Boolean(pedUsed?.[ped.index]);
                  return (
                    <button
                      key={ped.index}
                      type="button"
                      className="ak-btn ak-btn-gold ak-full-btn"
                      disabled={used}
                      onClick={() => onResolve({ optionId: String(ped.index) })}
                    >
                      {ped.labelKo}{used ? ' (사용됨)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {pc.kind === 'el_exile_market_card' && (
          <div className="ak-choice-body">
            <p>시장에서 추방할 {pc.kindFilter === 'item' ? '도구' : pc.kindFilter === 'artifact' ? '유물' : ''} 카드를 선택하세요.</p>
            <div className="ak-choice-grid">
              {state.market.map((mc, idx) => {
                if (!mc) return null;
                const mDef = ALL_CARD_DEFS[mc.defId];
                if (pc.kindFilter && mDef?.kind !== pc.kindFilter) return null;
                return (
                  <button
                    key={mc.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ marketIndex: idx })}
                  >
                    <img src={assetUrl(mDef.imagePath)} alt={mDef.nameKo} />
                    <strong>{mDef.nameKo}</strong>
                    <small>추방 후 리필</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'el_use_market_item_effect' && (
          <div className="ak-choice-body">
            <p>[공구함] 효과를 복사해 발동할 시장의 도구를 선택하세요.</p>
            <div className="ak-choice-grid">
              {state.market.map((mc, idx) => {
                if (!mc) return null;
                const mDef = ALL_CARD_DEFS[mc.defId];
                if (mDef?.kind !== 'item') return null;
                const blocked = isToolboxBlockedCard(mDef);
                return (
                  <button
                    key={mc.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    disabled={blocked}
                    onClick={() => onResolve({ marketIndex: idx })}
                  >
                    <img src={assetUrl(mDef.imagePath)} alt={mDef.nameKo} />
                    <strong>{mDef.nameKo}</strong>
                    <small>{blocked ? '복사 불가 (자체 추방/공구함)' : mDef.effectTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'el_use_idol_effect_card' && (
          <div className="ak-choice-body">
            <p>발동할 개인 보드 우상 슬롯 보너스를 선택하세요.</p>
            <div className="ak-choice-opt-col">
              {[
                { id: 'tablets', label: '석판 +2' },
                { id: 'arrowhead', label: '화살촉 +1' },
                { id: 'coin_compass', label: '코인 +1 · 나침반 +1' },
                { id: 'draw', label: '카드 1장 드로우' },
                ...(player.resources.coin >= 1 ? [{ id: 'coin_jewel', label: '코인 1 → 보석 +1' }] : []),
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  onClick={() => onResolve({ optionId: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {pc.kind === 'el_pick_first_aid' && (() => {
          const validCardUids = new Set(pc.cards.map((c) => c.uid));
          const safeSelectedUids = keepCardUids.filter((u) => validCardUids.has(u));
          return (
          <div className="ak-choice-body">
            <p>덱 위에서 확인한 카드입니다. 1장을 손으로 가져오거나, 최대 2장을 선택해 추방하세요.</p>
            <div className="ak-choice-grid">
              {pc.cards.map((c) => {
                const cDef = ALL_CARD_DEFS[c.defId];
                const selected = safeSelectedUids.includes(c.uid);
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className={`ak-choice-card-btn ${selected ? 'is-active' : ''}`}
                    style={selected ? { outline: '2px solid #f87171' } : undefined}
                    onClick={() =>
                      setKeepCardUids((prev) => {
                        const clean = prev.filter((u) => validCardUids.has(u));
                        return clean.includes(c.uid)
                          ? clean.filter((u) => u !== c.uid)
                          : clean.length < 2
                            ? [...clean, c.uid]
                            : clean;
                      })
                    }
                  >
                    <img src={assetUrl(cDef.imagePath)} alt={cDef.nameKo} />
                    <strong>{cDef.nameKo}</strong>
                    <small>{selected ? '추방 대상' : '클릭 선택'}</small>
                  </button>
                );
              })}
            </div>
            <div className="ak-choice-opt-row">
              <button
                type="button"
                className="ak-btn ak-btn-gold"
                disabled={safeSelectedUids.length !== 1}
                onClick={() => {
                  const pick = safeSelectedUids[0];
                  setKeepCardUids([]);
                  onResolve({ optionId: 'keep', cardUid: pick });
                }}
              >
                선택 1장 손으로 가져오기
              </button>
              <button
                type="button"
                className="ak-btn ak-btn-primary"
                disabled={safeSelectedUids.length === 0}
                onClick={() => {
                  const picks = [...safeSelectedUids];
                  setKeepCardUids([]);
                  onResolve({ optionId: 'exile', cardUids: picks });
                }}
              >
                선택 {safeSelectedUids.length}장 추방
              </button>
            </div>
          </div>
          );
        })()}

        {pc.kind === 'el_army_belt_pick' && (
          <div className="ak-choice-body">
            <p>서로 다른 옵션을 선택하세요 (남은 선택: {pc.remaining}회).</p>
            <div className="ak-choice-opt-col">
              {[
                { id: 'exile_coin', label: '카드 1장 추방 + 코인 +1' },
                { id: 'draw', label: '카드 1장 드로우' },
                { id: 'refresh', label: '조수 1명 재준비' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  disabled={pc.chosen.includes(opt.id as 'exile_coin' | 'draw' | 'refresh')}
                  onClick={() => onResolve({ optionId: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {pc.kind === 'el_hand_lens_pick' && (
          <div className="ak-choice-body">
            <p>돋보기 단계 보너스 — 서로 다른 옵션을 선택하세요 (남은 선택: {pc.remaining}회).</p>
            <div className="ak-choice-opt-col">
              {[
                { id: 'draw', label: '카드 1장 드로우' },
                { id: 'coin', label: '코인 +1' },
                { id: 'tablet', label: '석판 +1' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="ak-btn ak-btn-primary ak-full-btn"
                  disabled={pc.chosen.includes(opt.id as 'draw' | 'coin' | 'tablet')}
                  onClick={() => onResolve({ optionId: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {pc.kind === 'el_swap_archive_artifact' && (() => {
          const archive = player.leaderState?.archiveArtifacts ?? [];
          const safeArchiveIdx = Math.min(selectedArchiveIdx, Math.max(0, archive.length - 1));
          return (
            <div className="ak-choice-body">
              <p>교체할 개인 서고 유물과 시장 유물을 선택하세요.</p>
              {archive.length > 1 && (
                <div className="ak-disc-tabs">
                  {archive.map((ac, aIdx) => (
                    <button
                      key={ac.uid}
                      type="button"
                      className={`ak-btn ${safeArchiveIdx === aIdx ? 'ak-btn-gold' : 'ak-btn-ghost'} ak-xs-btn`}
                      onClick={() => setSelectedArchiveIdx(aIdx)}
                    >
                      서고: {ALL_CARD_DEFS[ac.defId]?.nameKo ?? `유물 ${aIdx + 1}`}
                    </button>
                  ))}
                </div>
              )}
              <div className="ak-choice-grid">
                {state.market.map((mc, idx) => {
                  if (!mc || ALL_CARD_DEFS[mc.defId]?.kind !== 'artifact') return null;
                  const mDef = ALL_CARD_DEFS[mc.defId];
                  return (
                    <button
                      key={mc.uid}
                      type="button"
                      className="ak-choice-card-btn"
                      onClick={() => onResolve({ marketIndex: idx, archiveIndex: safeArchiveIdx })}
                    >
                      <img src={assetUrl(mDef.imagePath)} alt={mDef.nameKo} />
                      <strong>{mDef.nameKo}</strong>
                      <small>서고 유물과 교체</small>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {pc.kind === 'promo_copy_deck_card' && (
          <div className="ak-choice-body">
            <p>[{pc.sourceLabel}] 효과를 복사하고 덱 맨 위에 놓을 카드를 선택하세요.</p>
            <div className="ak-choice-grid">
              {player.deck.map((dc) => {
                const cDef = ALL_CARD_DEFS[dc.defId];
                if (!cDef || cDef.kind === 'fear' || cDef.effectCode === 'promo_soothsayers_runes') return null;
                return (
                  <button
                    key={dc.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: dc.uid })}
                  >
                    <img src={assetUrl(cDef.imagePath)} alt={cDef.nameKo} />
                    <strong>{cDef.nameKo}</strong>
                    <small>{cDef.effectTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'el_sieve_step' && (
          <div className="ak-choice-body">
            <p>
              [사금 체] 카드 1장을 뽑고 1장을 반드시 버리시겠습니까? (남은 횟수: {pc.remainingSteps}회)
              <span className="ak-deck-rem-pill">내 덱 잔여: {player.deck.length}장</span>
            </p>
            {player.deck.length === 0 && (
              <div className="ak-warn-box">
                <span>
                  ⚠ 덱에 남은 카드가 0장입니다. 지금 실행하면 뽑지 못하고 손패 1장만 버리게 됩니다. (라운드 중 리셔플 없음)
                </span>
              </div>
            )}
            <div className="ak-choice-opt-col">
              <button
                type="button"
                className="ak-btn ak-btn-primary ak-full-btn"
                onClick={() => onResolve({ optionId: 'do_sieve' })}
              >
                1장 드로우 후 1장 버리기
              </button>
            </div>
          </div>
        )}

        {pc.kind === 'el_leader_choice' && pc.mode === 'mystic_ritual' && (
          <div className="ak-choice-body">
            <p>의식 공포 더미({player.leaderState?.ritualFearPile ?? 0}장)를 소모해 의식을 발동하세요.</p>
            <div className="ak-choice-opt-col">
              {MYSTIC_RITUALS.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  className="ak-btn ak-btn-gold ak-full-btn"
                  disabled={(player.leaderState?.ritualFearPile ?? 0) < rt.cost}
                  onClick={() => onResolve({ optionId: String(rt.cost) })}
                >
                  🔥 {rt.labelKo}
                </button>
              ))}
            </div>
          </div>
        )}

        {!hideSkipButton &&
          !isPlainRoundPass &&
          !(pc.kind === 'pick_card_from_list' && pc.step === 'top_deck') && (
            <div className="ak-choice-footer">
              <button
                type="button"
                className="ak-btn ak-btn-ghost ak-full-btn"
                onClick={() => {
                  setKeepCardUids([]);
                  onResolve({ skip: true });
                }}
              >
                이 선택 효과 건너뛰기 (포기)
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
