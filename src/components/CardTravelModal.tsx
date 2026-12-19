import { useState } from 'react';
import { Check, Coins, FlaskConical, Minus, Plus, ShieldAlert, X } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  GUARDIAN_MAP,
  RESEARCH_TRACKS,
  getSiteSlotMeta,
} from '../data/arnakTiles';
import { getEffectiveResearchCost, getFloodedBasicSlots, isResearchTierFlooded } from '../data/kutilCampaign';
import { getActivePlayer, solveTravelPayment } from '../engine/arnakEngine';
import type { ArnakGameState, BoardSlotSiteState, ResourceKey, TravelIcon } from '../types/arnak';
import { RESOURCE_ICON_MAP, TRAVEL_EMOJI, TRAVEL_LABEL_KO, assetUrl } from '../utils/assets';

export type BoardActionDialog =
  | { kind: 'site'; site: BoardSlotSiteState }
  | { kind: 'market'; marketIndex: number }
  | { kind: 'research' };

interface CardTravelModalProps {
  dialog: BoardActionDialog | null;
  state: ArnakGameState;
  onClose: () => void;
  onConfirmDig: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmDiscover: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmOvercomeGuardian: (slotId: string, cardUids: string[], coins: number) => void;
  onConfirmBuyMarket: (marketIndex: number) => void;
  onConfirmResearch: (track: 'glass' | 'book', optionIndex: number) => void;
}

export function CardTravelModal({
  dialog,
  state,
  onClose,
  onConfirmDig,
  onConfirmDiscover,
  onConfirmOvercomeGuardian,
  onConfirmBuyMarket,
  onConfirmResearch,
}: CardTravelModalProps) {
  const [pickedCardUids, setPickedCardUids] = useState<string[]>([]);
  const [coinsForPlanes, setCoinsForPlanes] = useState(0);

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

  if (dialog.kind === 'research') {
    const trackDefs = RESEARCH_TRACKS[state.boardId];
    const nextGlass = player.glassTier < 8 ? trackDefs[player.glassTier + 1] : null;
    const nextBook =
      player.bookTier < 7 && player.bookTier < player.glassTier
        ? trackDefs[player.bookTier + 1]
        : null;

    const renderCostChips = (cost: Partial<Record<ResourceKey, number>> & { idol?: number }) => {
      const chips: string[] = [];
      if (cost.idol) chips.push(`🗿 우상 ${cost.idol}`);
      for (const [k, v] of Object.entries(cost)) {
        if (k === 'idol' || !v) continue;
        chips.push(`${RESOURCE_ICON_MAP[k as ResourceKey].labelKo} ${v}`);
      }
      return chips.join(' + ');
    };

    const floodLevel =
      state.mode === 'campaign' && state.campaign?.chapterId === 4
        ? state.campaign.floodLevel
        : 0;
    const glassFlooded = nextGlass ? isResearchTierFlooded(nextGlass.tier, floodLevel) : false;
    const bookFlooded = nextBook ? isResearchTierFlooded(nextBook.tier, floodLevel) : false;

    const canAffordCost = (cost: Partial<Record<ResourceKey, number>> & { idol?: number }) => {
      if (cost.idol && player.idolsOnBoard < cost.idol) return false;
      for (const [k, v] of Object.entries(cost)) {
        if (k === 'idol' || !v) continue;
        if (player.resources[k as ResourceKey] < v) return false;
      }
      return true;
    };

    return (
      <div className="ak-sheet-backdrop" onClick={resetAndClose}>
        <div className="ak-sheet-panel is-compact" onClick={(e) => e.stopPropagation()}>
          <div className="ak-sheet-head">
            <div className="ak-modal-title-ic">
              <FlaskConical size={16} />
              <strong>연구 트랙 전진 ({state.boardId === 'bird' ? '새 사원' : '뱀 사원'})</strong>
            </div>
            <button type="button" className="ak-icon-btn" onClick={resetAndClose}>
              <X size={16} />
            </button>
          </div>
          <div className="ak-sheet-body">
            <div className="ak-res-section">
              <strong>
                🔍 돋보기 전진 (현재 {player.glassTier}/8단계)
                {glassFlooded && <em className="ak-flood-inline"> 🌊침수(나침반+1)</em>}
              </strong>
              {nextGlass ? (
                <>
                  <small className="ak-reward-line">보상: {nextGlass.glassTextKo}</small>
                  <div className="ak-cost-options">
                    {nextGlass.costs.map((raw, idx) => {
                      const c = getEffectiveResearchCost(state, nextGlass.tier, raw);
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="ak-btn ak-btn-gold"
                          disabled={!canAffordCost(c) || state.mainActionUsedThisTurn}
                          onClick={() => {
                            onConfirmResearch('glass', idx);
                            resetAndClose();
                          }}
                        >
                          {renderCostChips(c)}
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
                📓 노트북 전진 (현재 {player.bookTier}/7단계 · 돋보기 이하)
                {bookFlooded && <em className="ak-flood-inline"> 🌊침수(나침반+1)</em>}
              </strong>
              {nextBook ? (
                <>
                  <small className="ak-reward-line">보상: {nextBook.bookTextKo}</small>
                  <div className="ak-cost-options">
                    {nextBook.costs.map((raw, idx) => {
                      const c = getEffectiveResearchCost(state, nextBook.tier, raw);
                      return (
                        <button
                          key={idx}
                          type="button"
                          className="ak-btn ak-btn-gold"
                          disabled={!canAffordCost(c) || state.mainActionUsedThisTurn}
                          onClick={() => {
                            onConfirmResearch('book', idx);
                            resetAndClose();
                          }}
                        >
                          {renderCostChips(c)}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <small>
                  {player.bookTier >= 7
                    ? '노트북 최대 단계에 도달했습니다.'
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
  const def = site.siteDefId ? ALL_SITE_DEFS[site.siteDefId] : null;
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
    state.campaign?.chapterId === 4 &&
    getFloodedBasicSlots(state.campaign.floodLevel).includes(site.slotId);

  const requiredTravel: TravelIcon[] =
    mode === 'overcome' && guard
      ? guard.overcomeCost.travel ?? []
      : isFloodedBasic
        ? ['ship']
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

  const discountTravel = mode !== 'overcome' ? (digDiscount?.travelDiscount ?? []) : [];
  const compassDiscount = mode === 'discover' ? (digDiscount?.compassDiscount ?? 0) : 0;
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
  const isOccupiedByOther = mode !== 'overcome' && site.occupants.length > 0;
  const guardResourceOk =
    mode === 'overcome' && guard?.overcomeCost.resources
      ? Object.entries(guard.overcomeCost.resources).every(
          ([k, v]) => player.resources[k as ResourceKey] >= (v ?? 0),
        )
      : true;

  const canSubmit =
    !state.mainActionUsedThisTurn &&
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
              {isFloodedBasic && (
                <div className="ak-warn-box">
                  <span>🌊 밀물로 침수되어 이동 비용이 ⛵ 배로 변경되었습니다.</span>
                </div>
              )}
              {site.bonusItemCard && (
                <div className="ak-reward-line">
                  보급 도구: <strong>{ALL_CARD_DEFS[site.bonusItemCard.defId]?.nameKo}</strong> (개척 시 무료 획득)
                </div>
              )}
              {isRedCave && (
                <div className="ak-reward-line">보상: 손패 1장 버리기 → 보석 1개 획득</div>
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
                      disabled={player.resources.coin - coinsForPlanes < 2}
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
