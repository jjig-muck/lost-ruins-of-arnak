import { useEffect, useState } from 'react';
import { Check, Coins, FlaskConical, Minus, Plus, ShieldAlert, X } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  GUARDIAN_MAP,
  OWL_NEST_BONUSES,
  RESEARCH_BONUS_MAP,
  RESEARCH_TRACKS,
  TEMPLE_TILE_VARIANTS,
  getEffectiveBasicCampDef,
  getNextResearchTier,
  getResearchCostOptionMeta,
  getResearchSpacePositionLabel,
  getSiteSlotMeta,
  getTempleTopTier,
} from '../data/arnakTiles';
import { formatSiteRewardKo } from './ChoiceModal';
import { getEffectiveResearchCost, getFloodedBasicSlots, isResearchTierFlooded } from '../data/kutilCampaign';
import { canAffordResearchCost, getActivePlayer, solveTravelPayment } from '../engine/arnakEngine';
import type {
  ArnakGameState,
  BoardSlotSiteState,
  ResearchCostOption,
  ResourceKey,
  TempleVariantId,
  TravelIcon,
} from '../types/arnak';
import { RESOURCE_ICON_MAP, TRAVEL_EMOJI, TRAVEL_LABEL_KO, assetUrl, getTempleNameKo } from '../utils/assets';

export type BoardActionDialog =
  | { kind: 'site'; site: BoardSlotSiteState }
  | { kind: 'market'; marketIndex: number }
  | { kind: 'research' }
  | { kind: 'lizard_guardian' }
  | { kind: 'temple'; initialVp?: 11 | 6 | 2 };

interface CardTravelModalProps {
  dialog: BoardActionDialog | null;
  state: ArnakGameState;
  onClose: () => void;
  onConfirmDig: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmDiscover: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmOvercomeGuardian: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmOvercomeLizardGuardian?: (cardUids: string[], coins: number) => void;
  onConfirmBuyMarket: (marketIndex: number) => void;
  onConfirmResearch: (track: 'glass' | 'book', optionIndex: number) => void;
  onConfirmBuyTemple: (vp: 11 | 6 | 2, variantId: TempleVariantId) => void;
}

export function CardTravelModal({
  dialog,
  state,
  onClose,
  onConfirmDig,
  onConfirmDiscover,
  onConfirmOvercomeGuardian,
  onConfirmOvercomeLizardGuardian,
  onConfirmBuyMarket,
  onConfirmResearch,
  onConfirmBuyTemple,
}: CardTravelModalProps) {
  const [pickedCardUids, setPickedCardUids] = useState<string[]>([]);
  const [coinsForPlanes, setCoinsForPlanes] = useState(0);

  const dialogKey = dialog
    ? `${dialog.kind}|${dialog.kind === 'site' ? dialog.site.slotId : dialog.kind === 'market' ? dialog.marketIndex : ''}`
    : '';
  useEffect(() => {
    setPickedCardUids([]);
    setCoinsForPlanes(0);
  }, [dialogKey]);

  if (!dialog) return null;
  const player = getActivePlayer(state);

  const resetAndClose = () => {
    setPickedCardUids([]);
    setCoinsForPlanes(0);
    onClose();
  };

  if (dialog.kind === 'market') {
    const card = state.market[dialog.marketIndex];
    if (!card) return null;
    const def = ALL_CARD_DEFS[card.defId];
    const hasEnough =
      def.kind === 'item'
        ? player.resources.coin >= def.cost
        : player.resources.compass >= def.cost;

    return (
      <div className="ak-sheet-backdrop" onClick={resetAndClose}>
        <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
          <div className="ak-sheet-head">
            <strong>{def.kind === 'item' ? '도구 구매' : '유물 구매'}</strong>
            <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
              <X size={16} />
            </button>
          </div>
          <div className="ak-sheet-body">
            <div className="ak-buy-preview">
              <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
              <div>
                <span className="ak-hover-tag">
                  비용: {def.kind === 'item' ? `코인 ${def.cost}` : `나침반 ${def.cost}`} · +{def.vp} VP
                </span>
                <h3>{def.nameKo}</h3>
                <p>{def.effectTextKo}</p>
                <small>
                  {def.kind === 'item'
                    ? '구매 시 덱 맨 아래로 들어갑니다.'
                    : '구매 시 석판 지불 없이 즉시 무료 1회 발동됩니다!'}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="ak-btn ak-btn-primary ak-full-btn"
              disabled={!hasEnough || state.mainActionUsedThisTurn}
              onClick={() => {
                onConfirmBuyMarket(dialog.marketIndex);
                resetAndClose();
              }}
            >
              <Check size={16} />
              <span>
                {state.mainActionUsedThisTurn
                  ? '주요 행동 이미 사용됨'
                  : hasEnough
                    ? `${def.nameKo} 구매 확정`
                    : '자원이 부족합니다'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (dialog.kind === 'lizard_guardian') {
    const gId = state.lizardTrackGuardianId;
    const gDef = gId ? GUARDIAN_MAP[gId] : null;
    if (!gDef) return null;
    const reqTravel = gDef.overcomeCost.travel ?? [];
    const reqDiscard = gDef.overcomeCost.discard ?? 0;
    const resCoin = gDef.overcomeCost.resources?.coin ?? 0;
    const maxPlaneCoins = Math.max(0, player.resources.coin - resCoin);
    const pickedCards = pickedCardUids
      .map((u) => player.hand.find((c) => c.uid === u))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const travelCheck =
      reqTravel.length > 0
        ? solveTravelPayment(reqTravel, pickedCards, player.floatingTravel, coinsForPlanes, player.allTravelPlaneThisRound, [])
        : { ok: pickedCards.length >= reqDiscard };
    const discardOk = reqDiscard > 0 ? pickedCards.length >= reqDiscard : true;
    const resOk = Object.entries(gDef.overcomeCost.resources ?? {}).every(
      ([k, v]) => player.resources[k as ResourceKey] >= (v ?? 0),
    );
    const coinSumOk = player.resources.coin >= resCoin + coinsForPlanes;
    const canSubmit = !state.mainActionUsedThisTurn && resOk && coinSumOk && discardOk && travelCheck.ok;
    return (
      <div className="ak-sheet-backdrop" onClick={resetAndClose}>
        <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
          <div className="ak-sheet-head">
            <strong>도마뱀 사원 4단계 수호자 극복 · {gDef.nameKo}</strong>
            <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
              <X size={16} />
            </button>
          </div>
          <div className="ak-sheet-body">
            <div className="ak-site-dialog-top">
              <img src={assetUrl(gDef.imagePath)} alt={gDef.nameKo} className="ak-sd-img" />
              <div className="ak-sd-meta">
                <div className="ak-warn-box">
                  <ShieldAlert size={13} />
                  <span>처치 전까지 5단계 이상 연구가 차단되며, 라운드 종료 시 4단계 마커마다 공포 1장을 받습니다.</span>
                </div>
                <div className="ak-reward-line">축복: {gDef.boonTextKo} (+5 VP)</div>
                {gDef.overcomeCost.resources && (
                  <small>
                    필요 자원:{' '}
                    {Object.entries(gDef.overcomeCost.resources)
                      .map(([k, v]) => `${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`)
                      .join(' + ')}
                  </small>
                )}
              </div>
            </div>
            {(reqTravel.length > 0 || reqDiscard > 0) && (
              <div className="ak-pick-hand">
                <small>
                  {reqTravel.length > 0 && `필요 이동: ${reqTravel.map((t) => `${TRAVEL_EMOJI[t]}${TRAVEL_LABEL_KO[t]}`).join(' + ')}`}
                  {reqTravel.length > 0 && reqDiscard > 0 && ' · '}
                  {reqDiscard > 0 && `버릴 카드 ${reqDiscard}장 선택 (${pickedCards.length}/${reqDiscard})`}
                </small>
                <div className="ak-pick-row">
                  {player.hand.map((c) => {
                    const cDef = ALL_CARD_DEFS[c.defId];
                    const on = pickedCardUids.includes(c.uid);
                    return (
                      <button
                        key={c.uid}
                        type="button"
                        className={`ak-pick-card ${on ? 'is-active' : ''}`}
                        onClick={() =>
                          setPickedCardUids((prev) =>
                            prev.includes(c.uid) ? prev.filter((u) => u !== c.uid) : [...prev, c.uid],
                          )
                        }
                      >
                        <img src={assetUrl(cDef.imagePath)} alt={cDef.nameKo} />
                        <span>{cDef.travel.map((t) => TRAVEL_EMOJI[t]).join('') || cDef.nameKo}</span>
                      </button>
                    );
                  })}
                </div>
                {reqTravel.length > 0 && (
                  <div className="ak-coin-plane-row">
                    <span>
                      <Coins size={13} /> 코인 2개 = ✈️ 1개 (가용 {maxPlaneCoins}개)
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
              </div>
            )}
            <button
              type="button"
              className="ak-btn ak-btn-primary ak-full-btn"
              disabled={!canSubmit}
              onClick={() => {
                onConfirmOvercomeLizardGuardian?.(pickedCardUids, coinsForPlanes);
                resetAndClose();
              }}
            >
              <Check size={16} />
              <span>
                {canSubmit
                  ? `${gDef.nameKo} 극복 확정 (+5 VP · 트랙 개통)`
                  : !resOk
                    ? '극복 자원이 부족합니다'
                    : !discardOk
                      ? `버릴 카드 ${reqDiscard}장을 선택하세요`
                      : '이동 비용이 부족합니다'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (dialog.kind === 'temple') {
    const variants = TEMPLE_TILE_VARIANTS[state.boardId];
    const topTier = getTempleTopTier(state.boardId);
    const reached = player.glassTier >= topTier;
    const renderCost = (cost: Partial<Record<ResourceKey, number>>, travel?: TravelIcon[]) => {
      const parts = Object.entries(cost)
        .filter(([, v]) => Boolean(v))
        .map(([k, v]) => `${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`);
      if (travel && travel.length > 0) {
        parts.push(...travel.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`));
      }
      return parts.join(' + ');
    };
    const canAfford = (cost: Partial<Record<ResourceKey, number>>, travel?: TravelIcon[]) =>
      canAffordResearchCost(player, { ...cost, travel });

    return (
      <div className="ak-sheet-backdrop" onClick={resetAndClose}>
        <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
          <div className="ak-sheet-head">
            <strong>사원 승점 타일 ({getTempleNameKo(state.boardId)})</strong>
            <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
              <X size={16} />
            </button>
          </div>
          <div className="ak-sheet-body">
            {!reached && (
              <div className="ak-warn-box">
                <ShieldAlert size={14} />
                <span>돋보기가 사원 정상({topTier}단계)에 도달해야 사원 타일을 구매할 수 있습니다.</span>
              </div>
            )}
            <small className="ak-reward-line">
              피라미드 누적 비용: 청동(2점)=A/B/C · 은(6점)=A+B/B+C · 금(11점)=A+B+C
            </small>
            <div className="ak-temple-grid">
              {variants.map((v) => {
                const rem = state.templeStacks[v.id] ?? 0;
                const affordable = canAfford(v.cost, v.travelCost);
                const disabled = !reached || rem <= 0 || !affordable || state.mainActionUsedThisTurn;
                const isFocus = dialog.initialVp === v.vp;
                return (
                  <button
                    key={v.id}
                    type="button"
                    className={`ak-temple-opt ${isFocus ? 'is-focus' : ''}`}
                    disabled={disabled}
                    onClick={() => {
                      onConfirmBuyTemple(v.vp, v.id);
                      resetAndClose();
                    }}
                  >
                    <div className="ak-temple-opt-top">
                      <img src={assetUrl(`tokens/temple-${v.vp}-1.png`)} alt={`${v.vp}점`} />
                      <div>
                        <strong>+{v.vp} VP · {v.labelKo}</strong>
                        <small>{renderCost(v.cost, v.travelCost)}</small>
                      </div>
                      <span className="ak-temple-rem">×{rem}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (dialog.kind === 'research') {
    const trackDefs = RESEARCH_TRACKS[state.boardId];
    const topTier = getTempleTopTier(state.boardId);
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

    const availGuardianBoons = player.overcomeGuardians.filter((g) => !g.boonUsed && !g.noBoon).length;
    const renderCostChips = (cost: ResearchCostOption) => {
      const chips: string[] = [];
      if (cost.idol) chips.push(`🗿 상자 우상 ${cost.idol}`);
      for (const k of ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'] as ResourceKey[]) {
        const v = cost[k];
        if (!v) continue;
        chips.push(`${RESOURCE_ICON_MAP[k].labelKo} ${v}`);
      }
      if (cost.travel?.length) {
        chips.push(cost.travel.map((t) => `${TRAVEL_EMOJI[t]}${TRAVEL_LABEL_KO[t]}`).join(''));
      }
      if (cost.discard) chips.push(`🃏손패 버림 ${cost.discard}`);
      if (cost.exile) chips.push(`🔥추방 ${cost.exile}`);
      if (cost.fear) chips.push(`💀공포 ${cost.fear}`);
      if (cost.spendGuardianBoon) chips.push(`🐉수호자 축복 뒤집기 ${cost.spendGuardianBoon}`);
      return chips.join(' + ');
    };

    const floodLevel =
      state.mode === 'campaign' &&
      (state.campaign?.series ?? 'kutil') === 'kutil' &&
      state.campaign?.chapterId === 4
        ? state.campaign.floodLevel
        : 0;
    const glassFlooded = nextGlass ? isResearchTierFlooded(nextGlass.tier, floodLevel) : false;
    const bookFlooded = nextBook ? isResearchTierFlooded(nextBook.tier, floodLevel) : false;

    const canAffordCost = (cost: ResearchCostOption) => canAffordResearchCost(player, cost);

    const getSpaceBonusHint = (tier: number, targetSpaceIdx: number, isGlass: boolean) => {
      const hints: string[] = [];
      const slot = state.researchBonusSlots.find(
        (b) =>
          b.tier === tier &&
          b.slotIndex === targetSpaceIdx &&
          b.tokenId !== null &&
          (!b.faceDown || isGlass),
      );
      if (slot && slot.tokenId) {
        hints.push(slot.faceDown ? '🎁정상토큰' : `🎁${RESEARCH_BONUS_MAP[slot.tokenId]?.textKo ?? '보너스'}`);
      }
      if (state.boardId === 'owl') {
        const nestKey = `${tier}-${targetSpaceIdx}`;
        const nb = OWL_NEST_BONUSES[nestKey];
        if (nb && state.owlNestClaims?.[nestKey] === undefined) {
          hints.push(`🪺${nb.labelKo}`);
        }
      }
      if (state.boardId === 'spider') {
        const altar = state.spiderAltars?.find(
          (a) => a.triggerTier === tier && a.artifact && !a.claimedBy.includes(player.index),
        );
        if (altar) hints.push(`🕷️제단+${altar.vp}VP`);
      }
      return hints.length > 0 ? hints.join(' · ') : null;
    };

    return (
      <div className="ak-sheet-backdrop" onClick={resetAndClose}>
        <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
          <div className="ak-sheet-head">
            <div className="ak-modal-title-ic">
              <FlaskConical size={16} />
              <strong>연구 트랙 전진 ({getTempleNameKo(state.boardId)})</strong>
            </div>
            <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
              <X size={16} />
            </button>
          </div>
          <div className="ak-sheet-body">
            {state.pendingChoice && (
              <div className="ak-warn-box">
                <ShieldAlert size={14} />
                <span>진행 중인 선택 효과부터 완료해야 연구를 진행할 수 있습니다.</span>
              </div>
            )}
            {state.mainActionUsedThisTurn && !state.pendingChoice && (
              <div className="ak-warn-box">
                <ShieldAlert size={14} />
                <span>이번 턴의 주요 행동을 이미 사용했습니다. [턴 종료] 후 다음 턴에 진행하세요.</span>
              </div>
            )}
            <div className="ak-res-section">
              <strong>
                🔍 돋보기 전진 ({glassPosLabel} → {nextGlass ? `${nextGlass.tier}단계` : '정상'})
                {glassFlooded && <em className="ak-flood-inline"> 🌊침수(나침반+1)</em>}
              </strong>
              {nextGlass ? (
                <>
                  <small className="ak-reward-line">보상: {nextGlass.glassTextKo}</small>
                  {state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.glassTier === 4 && (
                    <small className="ak-warn-inline">
                      ⚠ 4단계 수호자를 먼저 극복해야 5단계 이상으로 전진할 수 있습니다.
                    </small>
                  )}
                  {state.boardId === 'snake' && nextGlass.tier === 4 && (
                    <>
                      <small className="ak-warn-inline">
                        ※ 슬롯에 끼우지 않은 상자 우상만 지불 가능 (보유 {availCrateIdols}개) · 구출 조수 남은 수: {state.snakeTrackAssistants?.length ?? 0}명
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
                      const connected = meta.connected;
                      const affordable = canAffordCost(c);
                      const isLizardGlassBlocked =
                        state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.glassTier === 4;
                      const bonusHint = getSpaceBonusHint(nextGlass.tier, meta.targetSpaceIdx, true);
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="ak-btn ak-btn-gold ak-res-opt-btn"
                          disabled={!connected || !affordable || isLizardGlassBlocked || state.mainActionUsedThisTurn || Boolean(state.pendingChoice)}
                          onClick={() => {
                            onConfirmResearch('glass', idx);
                            resetAndClose();
                          }}
                        >
                          <span>
                            {meta.labelKo ?? ''}
                            {renderCostChips(c)}
                          </span>
                          {!connected && <small>(경로 미연결)</small>}
                          {connected && !affordable && (
                            <small>
                              {c.idol && availCrateIdols < c.idol
                                ? '(상자 우상 부족)'
                                : c.spendGuardianBoon && availGuardianBoons < c.spendGuardianBoon
                                  ? '(미사용 수호자 축복 부족)'
                                  : '(자원 부족)'}
                            </small>
                          )}
                          {connected && affordable && bonusHint && <small>{bonusHint}</small>}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <small>최대 단계에 도달했습니다!</small>
              )}
            </div>

            <div className="ak-res-section">
              <strong>
                📓 노트북 전진 ({bookPosLabel} → {nextBook ? `${nextBook.tier}단계` : '대기'} · 최대 {topTier - 1}단계)
                {bookFlooded && <em className="ak-flood-inline"> 🌊침수(나침반+1)</em>}
              </strong>
              {nextBook ? (
                <>
                  <small className="ak-reward-line">보상: {nextBook.bookTextKo}</small>
                  {state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.bookTier === 4 && (
                    <small className="ak-warn-inline">
                      ⚠ 4단계 수호자를 먼저 극복해야 5단계 이상으로 전진할 수 있습니다.
                    </small>
                  )}
                  {state.boardId === 'snake' && nextBook.tier === 4 && (
                    <small className="ak-warn-inline">
                      ※ 상자에 남은 우상 {availCrateIdols}개 지불 가능
                    </small>
                  )}
                  <div className="ak-cost-options">
                    {nextBook.costs.map((raw, idx) => {
                      const meta = getResearchCostOptionMeta(state.boardId, 'book', player.bookTier, player.bookSpace, idx);
                      if (!meta.valid || !meta.allowedForTrack) return null;
                      const c = getEffectiveResearchCost(state, nextBook.tier, raw);
                      const connected = meta.connected;
                      const affordable = canAffordCost(c);
                      const isLizardBookBlocked =
                        state.boardId === 'lizard' && Boolean(state.lizardTrackGuardianId) && player.bookTier === 4;
                      const bonusHint = getSpaceBonusHint(nextBook.tier, meta.targetSpaceIdx, false);
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="ak-btn ak-btn-gold ak-res-opt-btn"
                          disabled={!connected || !affordable || isLizardBookBlocked || state.mainActionUsedThisTurn || Boolean(state.pendingChoice)}
                          onClick={() => {
                            onConfirmResearch('book', idx);
                            resetAndClose();
                          }}
                        >
                          <span>
                            {meta.labelKo ?? ''}
                            {renderCostChips(c)}
                          </span>
                          {!connected && <small>(경로 미연결)</small>}
                          {connected && !affordable && (
                            <small>
                              {c.idol && availCrateIdols < c.idol
                                ? '(상자 우상 부족)'
                                : c.spendGuardianBoon && availGuardianBoons < c.spendGuardianBoon
                                  ? '(미사용 수호자 축복 부족)'
                                  : '(자원 부족)'}
                            </small>
                          )}
                          {connected && affordable && bonusHint && <small>{bonusHint}</small>}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <small>
                  {player.bookTier >= topTier - 1
                    ? '노트북 최대 단계에 도달했습니다.'
                    : (state.boardId === 'monkey' || state.boardId === 'waterfall') && player.bookTier === 3 && player.glassTier < 5
                      ? '먼저 돋보기로 좌측 칸(5단계)에 진입해야 노트북이 우측 경로로 전진할 수 있습니다.'
                      : '먼저 돋보기를 다음 단계로 전진해야 합니다.'}
                </small>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // site 액션 (발굴 / 미개척 탐험 / 수호자 극복)
  const { site } = dialog;
  const isUnexplored = site.siteDefId === null;
  const def = site.siteDefId
    ? site.tier === 'basic'
      ? (getEffectiveBasicCampDef(state.boardId, site.slotId) ?? ALL_SITE_DEFS[site.siteDefId])
      : ALL_SITE_DEFS[site.siteDefId]
    : null;
  const slotMeta = getSiteSlotMeta(state.boardId, site.slotId);
  const guard = site.guardianId ? GUARDIAN_MAP[site.guardianId] : null;
  const isMyOccupied = site.occupants.includes(player.index);
  const digDiscount = state.pendingDigDiscount;

  // 내 탐험가가 있고 수호자가 있으면 -> 수호자 극복 모드 우선 표시!
  const mode: 'discover' | 'dig' | 'overcome' =
    isMyOccupied && guard ? 'overcome' : isUnexplored ? 'discover' : 'dig';

  const isFloodedBasic =
    mode === 'dig' &&
    state.mode === 'campaign' &&
    (state.campaign?.series ?? 'kutil') === 'kutil' &&
    state.campaign?.chapterId === 4 &&
    getFloodedBasicSlots(state.campaign.floodLevel).includes(site.slotId);
  const maxOccupants = site.tier === 'basic' ? (site.maxOccupants ?? 1) : 1;
  const isSecondBasicSlot =
    mode === 'dig' && site.tier === 'basic' && site.occupants.length === 1 && maxOccupants === 2;

  const requiredTravel: TravelIcon[] =
    mode === 'overcome' && guard
      ? guard.overcomeCost.travel ?? []
      : isFloodedBasic
        ? ['ship']
        : isSecondBasicSlot
          ? ['boot', 'boot']
          : mode === 'discover' && slotMeta
            ? slotMeta.travelCost
            : slotMeta
              ? slotMeta.travelCost
              : def
                ? def.travelCost
                : [];

  const requiredDiscardCount =
    mode === 'overcome' && guard ? guard.overcomeCost.discard ?? 0 : 0;

  const pickedCards = pickedCardUids
    .map((u) => player.hand.find((c) => c.uid === u))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const isBasicOnlyBlocked =
    mode !== 'overcome' && Boolean(digDiscount?.basicOnly) && site.tier !== 'basic';
  const discountTravel =
    mode !== 'overcome' && !isBasicOnlyBlocked ? (digDiscount?.travelDiscount ?? []) : [];
  const compassDiscount =
    mode === 'discover' && !isBasicOnlyBlocked ? (digDiscount?.compassDiscount ?? 0) : 0;
  const needCompass =
    mode === 'discover' && slotMeta ? Math.max(0, slotMeta.compassCost - compassDiscount) : 0;

  const travelCheck =
    requiredTravel.length > 0
      ? solveTravelPayment(
          requiredTravel,
          pickedCards,
          player.floatingTravel,
          coinsForPlanes,
          player.allTravelPlaneThisRound,
          discountTravel,
        )
      : { ok: pickedCards.length >= requiredDiscardCount };

  const hasEnoughCompass = mode === 'discover' ? player.resources.compass >= needCompass : true;
  const isRedCave = mode === 'dig' && site.slotId === 'basic-5';
  const redCaveMissingDiscard = isRedCave && player.hand.length - pickedCardUids.length < 1;
  const hasWorker = mode === 'overcome' ? true : player.workersAvailable > 0;
  const isOccupiedByOther = mode !== 'overcome' && site.occupants.length >= maxOccupants;
  const guardResCoin =
    mode === 'overcome' ? (guard?.overcomeCost.resources?.coin ?? 0) : 0;
  const maxPlaneCoins = Math.max(0, player.resources.coin - guardResCoin);
  const guardResourceOk =
    mode === 'overcome' && guard?.overcomeCost.resources
      ? Object.entries(guard.overcomeCost.resources).every(
          ([k, v]) => player.resources[k as ResourceKey] >= (v ?? 0),
        ) && player.resources.coin >= guardResCoin + coinsForPlanes
      : true;

  const canSubmit =
    !state.mainActionUsedThisTurn &&
    !isBasicOnlyBlocked &&
    !isOccupiedByOther &&
    hasWorker &&
    hasEnoughCompass &&
    guardResourceOk &&
    travelCheck.ok;

  const toggleCard = (uid: string) => {
    setPickedCardUids((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  return (
    <div className="ak-sheet-backdrop" onClick={resetAndClose}>
      <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
        <div className="ak-sheet-head">
          <strong>
            {mode === 'overcome' && guard
              ? `수호자 극복 · ${guard.nameKo}`
              : mode === 'discover'
                ? '미개척 유적지 탐험'
                : `발굴 · ${def?.nameKo ?? site.slotId}`}
          </strong>
          <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
            <X size={16} />
          </button>
        </div>

        <div className="ak-sheet-body">
          <div className="ak-site-dialog-top">
            {mode === 'overcome' && guard ? (
              <img src={assetUrl(guard.imagePath)} alt={guard.nameKo} className="ak-sd-img" />
            ) : def?.imagePath ? (
              <img src={assetUrl(def.imagePath)} alt={def.nameKo} className="ak-sd-img" />
            ) : (
              <div className="ak-sd-placeholder">🧭 {slotMeta?.compassCost ?? 3}</div>
            )}

            <div className="ak-sd-meta">
              {mode !== 'overcome' && digDiscount && (
                <div className="ak-float-travel-note">
                  할인 적용 중 ({digDiscount.sourceLabel}): 이동{' '}
                  {digDiscount.travelDiscount.map((t) => TRAVEL_EMOJI[t]).join('')}
                  {digDiscount.compassDiscount > 0 ? ` · 신규 나침반 -${digDiscount.compassDiscount}` : ''}
                </div>
              )}
              {mode === 'discover' && slotMeta && (
                <div>
                  필요 나침반: {needCompass}개
                  {compassDiscount > 0 ? ` (기본 ${slotMeta.compassCost} - ${compassDiscount})` : ''} (보유{' '}
                  {player.resources.compass}개)
                </div>
              )}
              {mode === 'dig' && site.tier !== 'basic' && (
                <div className="ak-reward-line">
                  이미 발견된 유적지 · 나침반 소모 없음 (이동 비용만 지불)
                </div>
              )}
              {mode === 'dig' && guard && (
                <div className="ak-warn-box">
                  <ShieldAlert size={13} />
                  <span>
                    수호자 [{guard.nameKo}] 상주 중 — 이번 라운드에 극복하지 못하면 라운드 종료 시 공포 카드 1장을 받습니다.
                  </span>
                </div>
              )}
              {isFloodedBasic && (
                <div className="ak-warn-box">
                  <span>🌊 밀물로 침수되어 이동 비용이 ⛵ 배로 변경되었습니다.</span>
                </div>
              )}
              {isSecondBasicSlot && (
                <div className="ak-reward-line">
                  3~4인 기본 캠프 2번째 칸 · 신발 2개(🥾🥾)로 입장 가능
                </div>
              )}
              {site.bonusItemCard && (
                <div className="ak-reward-line">
                  보급 도구: <strong>{ALL_CARD_DEFS[site.bonusItemCard.defId]?.nameKo}</strong> (개척 시 무료 획득)
                </div>
              )}
              {mode === 'discover' && site.bonusItemCard && site.idolIds.length === 0 && (
                <div className="ak-warn-box">
                  <ShieldAlert size={13} />
                  <span>
                    ※ 제2장 특수 규칙: I단계는 우상 대신 보급 도구를 얻습니다 (추가 우상은 II단계 🧭6 개척 시 2개씩 획득).
                  </span>
                </div>
              )}
              {isRedCave && (
                <div className="ak-reward-line">보상: 손패 1장 버리기 → 보석 1개 획득</div>
              )}
              {mode === 'dig' && def && !isRedCave && (
                <div className="ak-reward-line">보상: {formatSiteRewardKo(def.reward)}</div>
              )}
              {redCaveMissingDiscard && (
                <div className="ak-warn-box">
                  <ShieldAlert size={13} />
                  <span>이동 지불 후 버릴 손패가 없으면 보석을 얻지 못합니다.</span>
                </div>
              )}
              {requiredTravel.length > 0 && (
                <div>
                  필요 이동:{' '}
                  {requiredTravel.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')}
                </div>
              )}
              {mode === 'overcome' && guard?.overcomeCost.resources && (
                <div>
                  필요 자원:{' '}
                  {Object.entries(guard.overcomeCost.resources)
                    .map(([k, v]) => `${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`)
                    .join(' + ')}
                </div>
              )}
              {requiredDiscardCount > 0 && (
                <div>필요 버리기: 손패 카드 {requiredDiscardCount}장</div>
              )}
              {player.floatingTravel.length > 0 && (
                <div className="ak-float-travel-note">
                  보너스 이동 보유: {player.floatingTravel.map((t) => TRAVEL_EMOJI[t]).join(' ')}
                </div>
              )}
            </div>
          </div>

          {(requiredTravel.length > 0 || requiredDiscardCount > 0) && (
            <>
              <div className="ak-travel-cards-pick">
                <small>버릴 손패 카드 선택 (이동 아이콘 제공)</small>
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
              </div>

              {requiredTravel.length > 0 && (
                <div className="ak-coin-plane-row">
                  <span>
                    <Coins size={13} /> 코인 2개 = ✈️ 비행기 1개 대체 (보유 {player.resources.coin}개)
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

          {isOccupiedByOther && (
            <div className="ak-warn-box">
              <ShieldAlert size={14} />
              <span>이미 다른 탐험가가 점유한 유적지입니다.</span>
            </div>
          )}

          <button
            type="button"
            className="ak-btn ak-btn-primary ak-full-btn"
            disabled={!canSubmit}
            onClick={() => {
              if (mode === 'overcome') {
                onConfirmOvercomeGuardian(site.slotId, pickedCardUids, coinsForPlanes);
              } else if (mode === 'discover') {
                onConfirmDiscover(site.slotId, pickedCardUids, coinsForPlanes);
              } else {
                onConfirmDig(site.slotId, pickedCardUids, coinsForPlanes);
              }
              resetAndClose();
            }}
          >
            <Check size={16} />
            <span>
              {state.mainActionUsedThisTurn
                ? '이미 주요 행동을 사용했습니다'
                : !hasWorker
                  ? '남은 탐험가가 없습니다'
                  : !hasEnoughCompass
                    ? '나침반이 부족합니다'
                    : !guardResourceOk
                      ? '극복 자원이 부족합니다'
                      : !travelCheck.ok
                        ? travelCheck.error ?? '이동 아이콘이 부족합니다'
                        : mode === 'overcome'
                          ? '수호자 극복 (+5 VP)'
                          : mode === 'discover'
                            ? '유적지 탐험 개척'
                            : '발굴 확정'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
