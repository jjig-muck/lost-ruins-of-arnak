import {
  type AiWeightVector,
  DEFAULT_AI_WEIGHTS,
  TUNED_AI_WEIGHTS,
  getPersonaWeights,
} from '../data/aiWeights';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { getLeaderIdolSlotSpecs } from '../data/expansionMeData';
import {
  ALL_SITE_DEFS,
  GUARDIAN_MAP,
  RESEARCH_TRACKS,
  TEMPLE_REACH_VP_BY_BOARD,
  TEMPLE_TILE_VARIANTS,
  getAssistantDualChoiceLabels,
  getNextResearchTier,
  getResearchCostOptionMeta,
  getSiteSlotMeta,
  getTempleTopTier,
} from '../data/arnakTiles';
import { getEffectiveResearchCost } from '../data/kutilCampaign';
import type {
  ArnakGameState,
  CardInstance,
  ExpansionConfig,
  LeaderId,
  PlayerState,
  ResourceBundle,
  ResourceKey,
  SmartAiDifficulty,
  TempleBoardId,
  TravelIcon,
} from '../types/arnak';
import {
  type PlayerFinalScore,
  calculateFinalScores,
  canAffordResearchCost,
  clearPendingDigDiscount,
  cloneArnakState,
  createInitialGame,
  createRng,
  executeBuyArchiveArtifact,
  executeBuyCard,
  executeBuyTempleTile,
  executeCallSpecialist,
  executeJournalistArticleAction,
  executeMechanicWheelAction,
  executeOvercomeLizardGuardian,
  executePerformMysticRitual,
  executeRecallEagle,
  executeDig,
  executeDiscover,
  executeEndTurn,
  executeInstallMechanicCog,
  executeOvercomeGuardian,
  executePass,
  executePlaceIdolBonus,
  executePlayCard,
  executeResearch,
  executeUseAssistant,
  executeUseGuardianBoon,
  getActivePlayer,
  resolvePendingChoice,
  solveTravelPayment,
} from './arnakEngine';

export interface SmartAiStepResult {
  state: ArnakGameState;
  actorName: string;
  summaryKo: string;
  highlightSiteId: string | null;
  didPass: boolean;
}

interface CandidateAction {
  summaryKo: string;
  highlightSiteId: string | null;
  isPass?: boolean;
  run: (state: ArnakGameState) => { ok: boolean; state: ArnakGameState };
}

interface SearchBudget {
  maxFreeDepth: number;
  beamWidth: number;
  lookaheadK: number;
  deepLookahead: boolean;
  noise: number;
  useTuned: boolean;
  denialScale: number;
}

const SEARCH_BUDGETS: Record<SmartAiDifficulty, SearchBudget> = {
  novice: { maxFreeDepth: 1, beamWidth: 2, lookaheadK: 0, deepLookahead: false, noise: 3.4, useTuned: false, denialScale: 0 },
  easy: { maxFreeDepth: 1, beamWidth: 2, lookaheadK: 0, deepLookahead: false, noise: 1.5, useTuned: false, denialScale: 0 },
  normal: { maxFreeDepth: 2, beamWidth: 4, lookaheadK: 0, deepLookahead: false, noise: 0.35, useTuned: true, denialScale: 0.25 },
  expert: { maxFreeDepth: 3, beamWidth: 5, lookaheadK: 3, deepLookahead: false, noise: 0, useTuned: true, denialScale: 0.65 },
  master: { maxFreeDepth: 4, beamWidth: 6, lookaheadK: 5, deepLookahead: true, noise: 0, useTuned: true, denialScale: 1.0 },
};

const IDOL_BONUS_OPTIONS: Array<'coin_jewel' | 'arrowhead' | 'tablets' | 'coin_compass' | 'draw'> = [
  'coin_jewel',
  'arrowhead',
  'tablets',
  'coin_compass',
  'draw',
];

/** 카드 1장을 버릴 때의 손실 추정치 (이동 비용 결제용 최소 손실 조합 선정) */
function cardDiscardLoss(card: CardInstance): number {
  const def = ALL_CARD_DEFS[card.defId];
  if (!def) return 1.0;
  if (def.kind === 'fear') return 0.15;
  if (def.kind === 'starter') return def.effectCode === 'funding' ? 0.9 : 1.05;
  if (def.kind === 'item') return 1.3 + def.cost * 0.28 + def.vp * 0.12;
  return 2.0 + def.cost * 0.22 + def.vp * 0.15;
}

/** 카드 1장을 추방할 때의 가치 (공포 추방 최우선) */
function cardExileGain(card: CardInstance): number {
  const def = ALL_CARD_DEFS[card.defId];
  if (!def) return 0;
  if (def.kind === 'fear') return 5.0;
  if (def.kind === 'starter') return 2.2;
  return -Math.max(0.5, def.vp * 0.8 + 1.0);
}

/** 자원 번들의 대략적 가치 (선택지 빠른 비교용) */
function estimateBundleValue(b: ResourceBundle, w: AiWeightVector): number {
  return (
    (b.coin ?? 0) * w.coin +
    (b.compass ?? 0) * w.compass +
    (b.tablet ?? 0) * w.tablet +
    (b.arrowhead ?? 0) * w.arrowhead +
    (b.jewel ?? 0) * w.jewel +
    (b.draw ?? 0) * w.handCard +
    (b.fear ?? 0) * w.fearPenalty +
    (b.exile ?? 0) * w.exileBonus +
    (b.upgrade ?? 0) * 1.1 +
    (b.refreshAssistant ?? 0) * w.assistantReady
  );
}

/** 특정 플레이어의 현재 상태 평가 점수 (고속 휴리스틱 + 확정 VP + 레이스·견제 인식) */
export function evaluatePlayerState(
  state: ArnakGameState,
  playerIndex: number,
  w: AiWeightVector,
  denialScale = 0,
): number {
  const p = state.players[playerIndex];
  if (!p) return -9999;

  const track = RESEARCH_TRACKS[state.boardId];
  const topTier = getTempleTopTier(state.boardId);
  const reachVps = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
  const glassVp =
    p.glassTier === topTier && p.templeReachOrder !== null
      ? reachVps[p.templeReachOrder]
      : track[p.glassTier].glassVp;
  const bookVp = track[p.bookTier].bookVp;
  const templeVp = p.templeTiles.reduce((s, t) => s + t.vp, 0);
  const slotSpecs = getLeaderIdolSlotSpecs(p.leaderId);
  const emptySlotBonus = p.idolSlotsUsed.reduce(
    (s, used, idx) => s + (used ? 0 : (slotSpecs[idx]?.vp ?? 0)),
    0,
  );
  const owlNestVp = p.owlNestVp ?? 0;
  const spiderAltarVp = p.spiderAltarVp ?? 0;
  const journalistVp =
    p.leaderId === 'journalist' ? Math.min(4, p.leaderState?.articlesWritten ?? 0) : 0;
  const darkTabletVp = p.darkTablets ? -p.darkTablets : 0;
  const idolVp = p.idolsOnBoard * 3 + emptySlotBonus + (p.idolBonusVp ?? 0);
  const guardianVp = p.overcomeGuardians.length * 5;
  const campaignVp = playerIndex === 0 ? (state.campaign?.campaignBonusVp ?? 0) : 0;

  const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
  let cardsVp = 0;
  let fearPenaltyVp = 0;
  let itemCount = 0;
  let artifactCount = 0;
  let fearCount = 0;
  let freeCardCount = 0;
  let planeValue = 0;
  for (const c of allCards) {
    const def = ALL_CARD_DEFS[c.defId];
    if (!def) continue;
    if (def.vp >= 0) cardsVp += def.vp;
    else fearPenaltyVp += def.vp;
    if (def.kind === 'item') itemCount += 1;
    else if (def.kind === 'artifact') artifactCount += 1;
    else if (def.kind === 'fear') fearCount += 1;
    if (def.isFreeAction && def.kind !== 'starter' && def.kind !== 'fear') {
      freeCardCount += 1;
    }
    for (const tr of def.travel) {
      if (tr === 'plane') planeValue += 1;
      else if (tr === 'car' || tr === 'ship') planeValue += 0.25;
    }
  }

  const confirmedVp =
    glassVp +
    bookVp +
    owlNestVp +
    templeVp +
    idolVp +
    spiderAltarVp +
    guardianVp +
    cardsVp +
    campaignVp +
    journalistVp +
    darkTabletVp +
    fearPenaltyVp;

  // 라운드 잔여 계수 (1R=1.0 초반 경제 중시, 5R=0.0 확정 VP 집중)
  const progress = Math.max(0, Math.min(1, (state.round - 1) / 4));
  const econScale = w.earlyEconScale * (1 - progress) + 0.12;
  const vpScale = w.vp * (1 + (w.lateVpScale - 1) * progress);

  const usedIdols = p.idolSlotsUsed.filter(Boolean).length;
  const crateIdols = Math.max(0, p.idolsOnBoard - usedIdols);
  let score = confirmedVp * vpScale;

  // 자원 (5라운드 후반에는 남는 자원의 가치가 크게 감소)
  score +=
    (p.resources.coin * w.coin +
      p.resources.compass * w.compass +
      p.resources.tablet * w.tablet +
      p.resources.arrowhead * w.arrowhead +
      p.resources.jewel * w.jewel) *
    econScale;

  // 연구 진행 잠재력 및 정상 도달·레이스 보너스
  score += p.glassTier * w.glassTier * (0.45 + 0.55 * (1 - progress * 0.4));
  score += p.bookTier * w.bookTier * (0.45 + 0.55 * (1 - progress * 0.4));
  if (p.glassTier === topTier) score += w.templeReach;
  if (p.glassTier >= topTier - 2) {
    score += (p.glassTier - (topTier - 3)) * w.templeRaceBonus * 0.45;
  }

  // 상대 견제 및 사원 정상 선점 레이스 (고난이도 AI 활성화)
  if (denialScale > 0 && state.players.length > 1) {
    let maxOppGlass = 0;
    for (const opp of state.players) {
      if (opp.index !== playerIndex && opp.glassTier > maxOppGlass) {
        maxOppGlass = opp.glassTier;
      }
    }
    if (p.glassTier > maxOppGlass) {
      score += w.opponentDenialBonus * denialScale * (0.5 + 0.5 * (p.glassTier >= topTier - 2 ? 1.3 : 0.7));
    }
    if (p.glassTier === topTier && p.templeReachOrder === 0) {
      score += w.templeRaceBonus * denialScale * 0.85;
    }
    // 고득점 사원 타일 잔여량이 적을 때 선점 가산
    const scarceline = state.templeSupply.vp11 <= 1 ? 1 : 0;
    if (scarceline > 0 && p.templeTiles.some((t) => t.vp === 11)) {
      score += w.opponentDenialBonus * denialScale * 0.65;
    }
  }

  // 우상 및 뱀 사원 4단계 미배치 우상 보존
  score += crateIdols * w.idolCrate * (0.4 + 0.6 * (1 - progress * 0.5));
  score += usedIdols * w.idolUsedSlot * 0.25;
  if (state.boardId === 'snake' && p.glassTier < 4 && crateIdols >= 1) {
    score += w.snakeIdolReserve;
  }

  // 조수 가치
  for (const a of p.assistants) {
    score += (a.gold ? w.assistantGold : w.assistantSilver) * (0.5 + 0.5 * (1 - progress * 0.4));
    if (!a.exhausted && !p.passed) score += w.assistantReady * econScale;
  }

  // 덱 퀄리티 · 무료 행동 회전력 · 비행기 이동력 · 손패 · 추방 · 수호자
  score += itemCount * w.itemCard * (0.4 + 0.6 * (1 - progress * 0.5));
  score += artifactCount * w.artifactCard * (0.4 + 0.6 * (1 - progress * 0.5));
  score += freeCardCount * w.freeActionCardBonus * (0.35 + 0.65 * (1 - progress * 0.4));
  score += planeValue * w.travelPlaneCardBonus * (0.35 + 0.65 * (1 - progress * 0.45));
  score += fearCount * w.fearPenalty * 0.35;
  score += p.exiledCount * w.exileBonus * 0.22;
  score += p.overcomeGuardians.length * w.guardianOvercome * 0.3;

  if (!p.passed) {
    score += p.hand.length * w.handCard * (0.35 + 0.65 * econScale);
    score += p.workersAvailable * w.workerAvailable * (0.35 + 0.65 * econScale);
  }

  // 미사용 수호자 축복 보너스
  const unusedBoons = p.overcomeGuardians.filter((g) => !g.boonUsed).length;
  score += unusedBoons * 0.85 * econScale;

  // 내 탐험가가 수호자 있는 곳에 남아있으면 공포 위험 패널티
  if (!p.noFearThisRound) {
    for (const site of Object.values(state.boardSites)) {
      if (site.guardianId && site.occupants.includes(playerIndex)) {
        score += w.guardianRiskPenalty * (p.passed ? 1.3 : 0.75);
      }
    }
  }

  // 보류 중인 발굴 할인
  if (state.pendingDigDiscount) {
    score += 1.4 * econScale;
  }

  return score;
}

/** 이동 비용 결제용 최소 손실 카드 조합 탐색 (상위 1~2개 반환) */
function findTravelPaymentOptions(
  player: PlayerState,
  required: TravelIcon[],
  discountTravel: TravelIcon[] = [],
): Array<{ cardUids: string[]; coins: number; loss: number }> {
  if (required.length === 0) {
    return [{ cardUids: [], coins: 0, loss: 0 }];
  }

  // 0장(보너스 이동만으로 해결)
  if (solveTravelPayment(required, [], player.floatingTravel, 0, player.allTravelPlaneThisRound, discountTravel).ok) {
    return [{ cardUids: [], coins: 0, loss: 0 }];
  }

  const results: Array<{ cardUids: string[]; coins: number; loss: number }> = [];
  const maxCoinPlanes = Math.min(2, Math.floor(player.resources.coin / 2));
  const sortedHand = [...player.hand].sort((a, b) => cardDiscardLoss(a) - cardDiscardLoss(b));

  // 코인만으로 해결
  for (let cp = 1; cp <= maxCoinPlanes; cp += 1) {
    const coins = cp * 2;
    if (solveTravelPayment(required, [], player.floatingTravel, coins, player.allTravelPlaneThisRound, discountTravel).ok) {
      results.push({ cardUids: [], coins, loss: coins * 0.55 });
      break;
    }
  }

  // 카드 1장 (또는 +코인)
  for (let i = 0; i < sortedHand.length; i += 1) {
    const c1 = sortedHand[i];
    const l1 = cardDiscardLoss(c1);
    for (let cp = 0; cp <= maxCoinPlanes; cp += 1) {
      const coins = cp * 2;
      if (solveTravelPayment(required, [c1], player.floatingTravel, coins, player.allTravelPlaneThisRound, discountTravel).ok) {
        results.push({ cardUids: [c1.uid], coins, loss: l1 + coins * 0.55 });
        break;
      }
    }
  }

  // 카드 2장 (상위 손실 적은 5장 내에서 탐색)
  if (results.length < 2) {
    const cap = Math.min(sortedHand.length, 6);
    for (let i = 0; i < cap; i += 1) {
      for (let j = i + 1; j < cap; j += 1) {
        const c1 = sortedHand[i];
        const c2 = sortedHand[j];
        if (solveTravelPayment(required, [c1, c2], player.floatingTravel, 0, player.allTravelPlaneThisRound, discountTravel).ok) {
          results.push({
            cardUids: [c1.uid, c2.uid],
            coins: 0,
            loss: cardDiscardLoss(c1) + cardDiscardLoss(c2),
          });
        }
      }
    }
  }

  results.sort((a, b) => a.loss - b.loss);
  return results.slice(0, 2);
}

/** 라운드 패스 시 손패에서 다음 라운드용으로 유지할 카드(최대 2장) 선택 */
function pickKeepCardsOnPass(player: PlayerState): string[] {
  return [...player.hand]
    .filter((c) => ALL_CARD_DEFS[c.defId]?.kind !== 'fear')
    .sort((a, b) => cardDiscardLoss(b) - cardDiscardLoss(a))
    .slice(0, 2)
    .map((c) => c.uid);
}

/** 현재 pendingChoice 및 큐에 쌓인 모든 선택지를 AI 최적 선택으로 해결 */
function resolveAllPendingChoicesForAi(
  initialState: ArnakGameState,
  playerIndex: number,
  w: AiWeightVector,
): ArnakGameState {
  let state = initialState;
  for (let iter = 0; iter < 16 && state.pendingChoice; iter += 1) {
    const pc = state.pendingChoice;
    const player = state.players[playerIndex];
    if (!player) break;

    type ChoicePayload = Parameters<typeof resolvePendingChoice>[1];
    const payloads: ChoicePayload[] = [];

    switch (pc.kind) {
      case 'exile_from_hand_or_play': {
        const pool = [...player.hand, ...player.playArea].filter(
          (c) => !pc.excludeCardUid || c.uid !== pc.excludeCardUid,
        );
        const sorted = pool.sort((a, b) => cardExileGain(b) - cardExileGain(a));
        for (const c of sorted.slice(0, 4)) payloads.push({ cardUid: c.uid });
        payloads.push({ skip: true });
        break;
      }

      case 'discard_from_hand': {
        const sorted = [...player.hand].sort((a, b) => cardDiscardLoss(a) - cardDiscardLoss(b));
        for (const c of sorted.slice(0, 4)) payloads.push({ cardUid: c.uid });
        if (pc.optional !== false) payloads.push({ skip: true });
        break;
      }

      case 'upgrade_resource':
        if (player.resources.tablet >= 1) payloads.push({ upgradeDir: 'tablet_to_arrow' });
        if (player.resources.arrowhead >= 1) payloads.push({ upgradeDir: 'arrow_to_jewel' });
        payloads.push({ skip: true });
        break;

      case 'hire_assistant': {
        if (pc.fromSnakeTrack) {
          const list = state.snakeTrackAssistants ?? [];
          for (let i = 0; i < list.length; i += 1) payloads.push({ stackIndex: i });
        } else {
          state.assistantStacks.forEach((st, idx) => {
            if (st.length > 0) payloads.push({ stackIndex: idx });
          });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'upgrade_assistant':
        player.assistants.forEach((a, idx) => {
          if (!a.gold) payloads.push({ assistantIdx: idx });
        });
        payloads.push({ skip: true });
        break;

      case 'activate_site_free': {
        const targets = Object.values(state.boardSites).filter(
          (s) =>
            s.siteDefId !== null &&
            pc.allowedTiers.includes(s.tier) &&
            (!pc.allowedSlotIds || pc.allowedSlotIds.includes(s.slotId)) &&
            (!pc.mustBeEmpty || s.occupants.length === 0) &&
            (!pc.mustBeOccupied || s.occupants.length > 0) &&
            (!pc.onlyMyOccupied || s.occupants.includes(playerIndex)) &&
            (!pc.excludedSlotIds || !pc.excludedSlotIds.includes(s.slotId)),
        );
        for (const s of targets) payloads.push({ slotId: s.slotId });
        if (!pc.mandatory || targets.length === 0) payloads.push({ skip: true });
        break;
      }

      case 'buy_with_discount': {
        state.market.forEach((c, mIdx) => {
          if (!c) return;
          const def = ALL_CARD_DEFS[c.defId];
          if (def?.kind !== pc.cardKind) return;
          const req = Math.max(0, def.cost - pc.discount);
          const can = def.kind === 'item' ? player.resources.coin >= req : player.resources.compass >= req;
          if (can) payloads.push({ marketIndex: mIdx });
        });
        if (pc.includeDeckTop) {
          const deckLen = pc.cardKind === 'item' ? state.itemDeck.length : state.artifactDeck.length;
          if (deckLen > 0) payloads.push({ marketIndex: null, fromDeckTopKind: pc.cardKind });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'overcome_guardian_free': {
        const targets = Object.values(state.boardSites).filter(
          (s) =>
            s.guardianId !== null &&
            (!pc.requireMyOccupied || s.occupants.includes(playerIndex)) &&
            (!pc.requireUnoccupiedByOthers || !s.occupants.some((o) => o !== playerIndex)),
        );
        for (const s of targets) payloads.push({ slotId: s.slotId });
        if (!pc.mandatory || targets.length === 0) payloads.push({ skip: true });
        break;
      }

      case 'relocate_worker': {
        const mySites = Object.values(state.boardSites).filter(
          (s) =>
            s.occupants.includes(playerIndex) &&
            (!pc.fromAllowedTiers || pc.fromAllowedTiers.includes(s.tier)),
        );
        const targets = Object.values(state.boardSites).filter(
          (s) =>
            s.siteDefId !== null &&
            pc.allowedTiers.includes(s.tier) &&
            (!pc.mustBeEmpty || s.occupants.length === 0) &&
            (!pc.noGuardian || s.guardianId === null),
        );
        for (const from of mySites) {
          for (const to of targets.slice(0, 8)) {
            if (from.slotId === to.slotId) continue;
            payloads.push({ fromSlotId: from.slotId, slotId: to.slotId });
          }
        }
        payloads.push({ skip: true });
        break;
      }

      case 'recall_worker': {
        const mySites = Object.values(state.boardSites).filter((s) => s.occupants.includes(playerIndex));
        for (const s of mySites) payloads.push({ slotId: s.slotId });
        payloads.push({ skip: true });
        break;
      }

      case 'pick_card_from_list':
        for (const c of pc.cards) payloads.push({ cardUid: c.uid });
        if (pc.step === 'top_deck') payloads.push({ skip: true });
        break;

      case 'research_with_discount': {
        const trackDefs = RESEARCH_TRACKS[state.boardId];
        const tracks: Array<'glass' | 'book'> = pc.freeBookOnly ? ['book'] : ['glass', 'book'];
        for (const tr of tracks) {
          const curTier = tr === 'glass' ? player.glassTier : player.bookTier;
          const nextTier = getNextResearchTier(state.boardId, tr, curTier);
          if (nextTier === null) continue;
          if (tr === 'book' && nextTier > player.glassTier) continue;
          const nextDef = trackDefs[nextTier];
          const curRaw = tr === 'glass' ? (player.glassSpace ?? 0) : (player.bookSpace ?? 0);
          nextDef.costs.forEach((_, cIdx) => {
            const meta = getResearchCostOptionMeta(state.boardId, tr, curTier, curRaw, cIdx);
            if (!meta.valid || !meta.allowedForTrack || !meta.connected) return;
            pc.discountOptions.forEach((_, dIdx) => {
              payloads.push({ researchTrack: tr, costIndex: cIdx, discountIndex: dIdx });
            });
          });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'use_supply_assistant': {
        state.assistantStacks.forEach((st, sIdx) => {
          const top = st[0];
          if (!top) return;
          if (top === 'assistant-4' && player.resources.coin < 1) return;
          payloads.push({ stackIndex: sIdx, assistantChoice: 'resource' });
          if (getAssistantDualChoiceLabels(top, pc.gold)) {
            payloads.push({ stackIndex: sIdx, assistantChoice: 'travel' });
          }
        });
        payloads.push({ skip: true });
        break;
      }

      case 'exchange_assistant': {
        player.assistants.forEach((_, aIdx) => {
          state.assistantStacks.forEach((st, sIdx) => {
            if (st.length > 0) payloads.push({ assistantIdx: aIdx, stackIndex: sIdx });
          });
        });
        payloads.push({ skip: true });
        break;
      }

      case 'pick_exiled_item': {
        state.exilePile.forEach((c) => {
          if (ALL_CARD_DEFS[c.defId]?.kind === 'item') payloads.push({ cardUid: c.uid });
        });
        payloads.push({ skip: true });
        break;
      }

      case 'choose_binary_option':
        for (const opt of pc.options) payloads.push({ optionId: opt.id });
        payloads.push({ skip: true });
        break;

      case 'army_knife_pick': {
        const allOpts: Array<'exile' | 'coin' | 'compass' | 'tablet'> = ['exile', 'coin', 'compass', 'tablet'];
        for (const opt of allOpts) {
          if (pc.chosen.includes(opt)) continue;
          if (opt === 'exile' && [...player.hand, ...player.playArea].filter((c) => c.uid !== pc.excludeCardUid).length === 0) {
            continue;
          }
          payloads.push({ optionId: opt });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'refresh_assistant':
        player.assistants.forEach((a, idx) => {
          if (a.exhausted) payloads.push({ assistantIdx: idx });
        });
        payloads.push({ skip: true });
        break;

      case 'pay_boot_for_arrowhead': {
        const opts = findTravelPaymentOptions(player, ['boot']);
        for (const o of opts) {
          if (o.cardUids.length > 0) payloads.push({ cardUid: o.cardUids[0], useCoins: false });
          else if (o.coins >= 2) payloads.push({ useCoins: true });
        }
        if (player.resources.coin >= 2) payloads.push({ useCoins: true });
        break;
      }

      case 'move_guardian_and_activate': {
        const myGuarded = Object.values(state.boardSites).filter(
          (s) => s.occupants.includes(playerIndex) && s.guardianId !== null,
        );
        const empties = Object.values(state.boardSites).filter(
          (s) =>
            s.siteDefId !== null &&
            (s.tier === 'basic' || s.tier === 'level1') &&
            s.occupants.length === 0 &&
            s.guardianId === null,
        );
        for (const f of myGuarded) {
          for (const t of empties.slice(0, 6)) {
            payloads.push({ fromSlotId: f.slotId, slotId: t.slotId });
          }
        }
        payloads.push({ skip: true });
        break;
      }

      case 'keep_cards_on_pass':
        payloads.push({ cardUids: pickKeepCardsOnPass(player) });
        break;

      case 'monkey_artifact_free':
        payloads.push({ optionId: 'activate' });
        if (player.resources.coin >= 3 && state.monkeyTrackArtifact) {
          payloads.push({ optionId: 'buy_3_coins' });
        }
        break;

      case 'spider_altar_choice':
        if (player.resources.tablet >= 1) payloads.push({ optionId: 'pay_tablet' });
        payloads.push({ optionId: 'take_dark_tablet' }, { skip: true });
        break;

      case 'tree_pedestal_pick': {
        const pList = pc.tier === 3 ? state.treePedestalsUsed?.tier3 : state.treePedestalsUsed?.tier5;
        (pList ?? [false, false, false, false]).forEach((used, idx) => {
          if (!used) payloads.push({ optionId: String(idx) });
        });
        payloads.push({ skip: true });
        break;
      }

      case 'el_exile_market_card': {
        for (let i = 0; i < state.market.length; i += 1) {
          const mc = state.market[i];
          if (!mc) continue;
          const mDef = ALL_CARD_DEFS[mc.defId];
          if (pc.kindFilter && mDef?.kind !== pc.kindFilter) continue;
          payloads.push({ marketIndex: i });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'el_use_market_item_effect': {
        for (let i = 0; i < state.market.length; i += 1) {
          const mc = state.market[i];
          if (mc && ALL_CARD_DEFS[mc.defId]?.kind === 'item') {
            payloads.push({ marketIndex: i });
          }
        }
        payloads.push({ skip: true });
        break;
      }

      case 'el_use_idol_effect_card':
        payloads.push({ optionId: 'tablets' }, { optionId: 'coin_compass' }, { optionId: 'draw' });
        break;

      case 'el_pick_first_aid': {
        const fearCard = pc.cards.find((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear');
        if (fearCard) {
          payloads.push({ optionId: 'exile', cardUids: [fearCard.uid] });
        }
        const fearCards = pc.cards.filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear').slice(0, 2);
        if (fearCards.length >= 2) {
          payloads.push({ optionId: 'exile', cardUids: fearCards.map((c) => c.uid) });
        }
        if (pc.cards[0]) payloads.push({ optionId: 'keep', cardUid: pc.cards[0].uid });
        payloads.push({ skip: true });
        break;
      }

      case 'promo_copy_deck_card': {
        const bestDeckCard = [...player.deck]
          .filter((c) => {
            const d = ALL_CARD_DEFS[c.defId];
            return d && d.kind !== 'fear' && d.effectCode !== 'promo_soothsayers_runes';
          })
          .sort((a, b) => (ALL_CARD_DEFS[b.defId]?.cost ?? 0) - (ALL_CARD_DEFS[a.defId]?.cost ?? 0))[0];
        if (bestDeckCard) payloads.push({ cardUid: bestDeckCard.uid });
        payloads.push({ skip: true });
        break;
      }

      case 'el_army_belt_pick':
        for (const opt of ['draw', 'refresh', 'exile_coin'] as const) {
          if (!pc.chosen.includes(opt)) payloads.push({ optionId: opt });
        }
        break;

      case 'el_hand_lens_pick':
        for (const opt of ['draw', 'tablet', 'coin'] as const) {
          if (!pc.chosen.includes(opt)) payloads.push({ optionId: opt });
        }
        break;

      case 'el_swap_archive_artifact': {
        const mIdx = state.market.findIndex((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact');
        if (mIdx !== -1 && (player.leaderState?.archiveArtifacts?.length ?? 0) > 0) {
          payloads.push({ marketIndex: mIdx, stackIndex: 0 });
        }
        payloads.push({ skip: true });
        break;
      }

      case 'el_leader_choice':
        if (pc.mode === 'mystic_ritual') {
          const pile = player.leaderState?.ritualFearPile ?? 0;
          if (pile >= 4) payloads.push({ optionId: '4' });
          if (pile >= 3) payloads.push({ optionId: '3' });
          if (pile >= 2) payloads.push({ optionId: '2' });
        }
        payloads.push({ skip: true });
        break;

      case 'el_sieve_step':
        if (player.deck.length > 0) payloads.push({ optionId: 'do_sieve' });
        payloads.push({ skip: true });
        break;

      default:
        payloads.push({ skip: true });
        break;
    }

    // 후보 중 가장 평가 점수가 높은 선택지 적용 (재귀 중첩 방지를 위해 1단계 평가)
    let bestScore = -Infinity;
    let bestState: ArnakGameState | null = null;
    for (const pl of payloads) {
      const res = resolvePendingChoice(state, pl);
      if (!res.ok) continue;
      let sc = evaluatePlayerState(res.state, playerIndex, w);
      // 추가 연쇄 선택지가 열리면 약간의 기대 보너스 부여
      if (res.state.pendingChoice && !pl.skip) {
        sc += 0.65;
      }
      if (pl.skip) {
        sc -= 0.05;
      }
      if (sc > bestScore) {
        bestScore = sc;
        bestState = res.state;
      }
    }

    if (bestState) {
      state = bestState;
      continue;
    }

    // 안전 폴백: skip 시도, 실패 시 강제 해제해 무한루프 원천 차단
    const skipped = resolvePendingChoice(state, { skip: true });
    if (skipped.ok) {
      state = skipped.state;
    } else {
      const safe = cloneArnakState(state);
      safe.pendingChoice = null;
      state = safe;
    }
  }

  return state;
}

/** 무료 행동 후보 생성 */
function generateFreeActions(state: ArnakGameState, playerIndex: number): CandidateAction[] {
  const player = state.players[playerIndex];
  if (!player || state.currentTurnIndex !== playerIndex || state.pendingChoice || player.passed) return [];
  const actions: CandidateAction[] = [];

  // 1) 손패 무료 행동 카드 (동일 defId 중복 탐색 방지)
  const seenCardDefs = new Set<string>();
  for (const card of player.hand) {
    const def = ALL_CARD_DEFS[card.defId];
    if (!def || !def.isFreeAction || def.kind === 'fear') continue;
    if (def.kind === 'artifact' && player.resources.tablet < 1) continue;
    if (seenCardDefs.has(def.id)) continue;
    seenCardDefs.add(def.id);
    actions.push({
      summaryKo: `⚡ ${def.nameKo}`,
      highlightSiteId: null,
      run: (st) => executePlayCard(st, card.uid),
    });
  }

  // 2) 준비된 무료 조수 (assistant-10 암시장 중개인은 주요 행동!)
  player.assistants.forEach((inst, idx) => {
    if (inst.exhausted) return;
    if (inst.defId === 'assistant-10') return; // 암시장 중개인은 주요 행동
    if (inst.defId === 'assistant-4' && player.resources.coin < 1) return;
    const label = inst.gold ? '골드 조수' : '조수';
    actions.push({
      summaryKo: `⚡ ${label} 사용`,
      highlightSiteId: null,
      run: (st) => executeUseAssistant(st, idx, 'resource'),
    });
    if (getAssistantDualChoiceLabels(inst.defId, inst.gold)) {
      actions.push({
        summaryKo: `⚡ ${label} (이동)`,
        highlightSiteId: null,
        run: (st) => executeUseAssistant(st, idx, 'travel'),
      });
    }
  });

  // 3) 미사용 수호자 축복
  player.overcomeGuardians.forEach((g, idx) => {
    if (g.boonUsed) return;
    const gDef = GUARDIAN_MAP[g.defId];
    actions.push({
      summaryKo: `⚡ ${gDef?.nameKo ?? '수호자'} 축복`,
      highlightSiteId: null,
      run: (st) => executeUseGuardianBoon(st, idx),
    });
  });

  // 4) 우상 보너스 슬롯 (5칸 대장 포함 전체 슬롯 확인, 파란색 슬롯 해금 시 탐험대장 전용 보너스 추가)
  const usedIdols = player.idolSlotsUsed.filter(Boolean).length;
  const crateIdols = player.idolsOnBoard - usedIdols;
  const nextSlotIdx = player.idolSlotsUsed.findIndex((x) => !x);
  if (crateIdols > 0 && nextSlotIdx !== -1) {
    for (const bonus of IDOL_BONUS_OPTIONS) {
      if (bonus === 'coin_jewel' && player.resources.coin < 1) continue;
      actions.push({
        summaryKo: `⚡ 우상 슬롯 보너스`,
        highlightSiteId: null,
        run: (st) => executePlaceIdolBonus(st, bonus),
      });
    }
    if (
      player.leaderId &&
      player.leaderId !== 'none' &&
      getLeaderIdolSlotSpecs(player.leaderId)[nextSlotIdx]?.isBlue
    ) {
      actions.push({
        summaryKo: `⚡ 파란 우상 슬롯 전용 보너스`,
        highlightSiteId: null,
        run: (st) => executePlaceIdolBonus(st, 'leader_blue'),
      });
    }
  }

  // 5) 탐험대장 무료 능력 (매 호출·정비공 톱니·기자 기사·신비주의자 의식)
  if (player.leaderId === 'falconer' && (player.leaderState?.eagleLevel ?? 0) >= 2) {
    actions.push({
      summaryKo: `⚡ 매 호출 (Lv.${player.leaderState?.eagleLevel})`,
      highlightSiteId: null,
      run: (st) => executeRecallEagle(st),
    });
  }
  if (player.leaderId === 'mechanic' && !player.leaderState?.wheelBonusUsedThisRound) {
    actions.push({
      summaryKo: '⚡ 정비공 톱니바퀴 무료 회전',
      highlightSiteId: null,
      run: (st) => executeMechanicWheelAction(st),
    });
  }
  if (
    player.leaderId === 'mechanic' &&
    (player.leaderState?.unplacedCogs ?? 0) > 0
  ) {
    const emptySlot = (player.leaderState?.wheelCogSlots ?? [false, false, false, false]).findIndex(
      (x) => !x,
    );
    if (emptySlot !== -1) {
      actions.push({
        summaryKo: '⚡ 정비공 황금 톱니 장착',
        highlightSiteId: null,
        run: (st) => executeInstallMechanicCog(st, emptySlot as 0 | 1 | 2 | 3),
      });
    }
  }
  if (
    player.leaderId === 'journalist' &&
    (player.floatingTravel.includes('plane') || player.resources.coin >= 4) &&
    (player.leaderState?.articlesRemaining ?? 0) > 0
  ) {
    actions.push({
      summaryKo: '⚡ 기자 특종 기사 작성',
      highlightSiteId: null,
      run: (st) => executeJournalistArticleAction(st),
    });
  }
  if (player.leaderId === 'mystic' && (player.leaderState?.ritualFearPile ?? 0) >= 2) {
    const pile = player.leaderState!.ritualFearPile!;
    const cost = (pile >= 4 ? 4 : pile >= 3 ? 3 : 2) as 2 | 3 | 4;
    actions.push({
      summaryKo: `⚡ 신비주의자 의식 (${cost}장)`,
      highlightSiteId: null,
      run: (st) => executePerformMysticRitual(st, cost),
    });
  }

  return actions;
}

/** 주요 행동 후보 생성 (사원 타일 / 연구 / 수호자 / 개척 / 발굴 / 구매 / 카드 / 조수 / 패스) */
function generateMainActions(
  state: ArnakGameState,
  playerIndex: number,
  w: AiWeightVector,
): CandidateAction[] {
  const player = state.players[playerIndex];
  if (!player || state.currentTurnIndex !== playerIndex || state.pendingChoice || state.mainActionUsedThisTurn || player.passed) return [];
  const actions: CandidateAction[] = [];

  const topTier = getTempleTopTier(state.boardId);
  // 1) 사원 승점 타일 구매 (정상 도달 시)
  if (player.glassTier >= topTier) {
    const variants = TEMPLE_TILE_VARIANTS[state.boardId];
    for (const v of variants) {
      if ((state.templeStacks[v.id] ?? 0) <= 0) continue;
      const can = Object.entries(v.cost).every(
        ([k, val]) => player.resources[k as ResourceKey] >= (val ?? 0),
      );
      if (!can) continue;
      actions.push({
        summaryKo: `사원 타일 +${v.vp} VP 획득`,
        highlightSiteId: null,
        run: (st) => executeBuyTempleTile(st, v.vp, v.id),
      });
    }
  }

  // 1-B) 도마뱀 사원 4단계 수호자 극복
  if (state.boardId === 'lizard' && state.lizardTrackGuardianId) {
    const gDef = GUARDIAN_MAP[state.lizardTrackGuardianId];
    if (gDef) {
      const canRes = Object.entries(gDef.overcomeCost.resources ?? {}).every(
        ([k, val]) => player.resources[k as ResourceKey] >= (val ?? 0),
      );
      if (canRes) {
        const needDisc = gDef.overcomeCost.discard ?? 0;
        const discUids = needDisc > 0 ? player.hand.slice(0, needDisc).map((c) => c.uid) : undefined;
        if (needDisc > 0 && (discUids?.length ?? 0) < needDisc) {
          // 버릴 손패 부족 시 후보 생략
        } else if (!gDef.overcomeCost.travel?.length) {
          actions.push({
            summaryKo: `도마뱀 수호자 [${gDef.nameKo}] 극복 (+5 VP)`,
            highlightSiteId: null,
            run: (st) => executeOvercomeLizardGuardian(st, [], 0, discUids),
          });
        } else {
          const payOpt = findTravelPaymentOptions(player, gDef.overcomeCost.travel)[0];
          if (payOpt) {
            actions.push({
              summaryKo: `도마뱀 수호자 [${gDef.nameKo}] 극복 (+5 VP)`,
              highlightSiteId: null,
              run: (st) => executeOvercomeLizardGuardian(st, payOpt.cardUids, payOpt.coins, discUids),
            });
          }
        }
      }
    }
  }

  // 1-C) 탐험대장 주요 행동 능력 AI 후보 (선장 전문가 호출 / 교수 서고 유물 구매)
  if (player.leaderId === 'captain' && player.workersAvailable >= 1 && !player.leaderState?.specialistWorkerUsed) {
    for (let sIdx = 0; sIdx < state.assistantStacks.length; sIdx += 1) {
      if (state.assistantStacks[sIdx]?.length > 0) {
        actions.push({
          summaryKo: '선장 전문가 호출',
          highlightSiteId: null,
          run: (st) => executeCallSpecialist(st, sIdx),
        });
      }
    }
  }
  if (player.leaderId === 'professor' && player.leaderState?.archiveArtifacts?.length) {
    player.leaderState.archiveArtifacts.forEach((art, aIdx) => {
      const def = ALL_CARD_DEFS[art.defId];
      if (def && player.resources.compass >= def.cost) {
        actions.push({
          summaryKo: `교수 서고 유물 [${def.nameKo}] 구매`,
          highlightSiteId: null,
          run: (st) => executeBuyArchiveArtifact(st, aIdx),
        });
      }
    });
  }

  // 2) 연구 트랙 전진 (돋보기 / 노트북 — 비자원 비용 포함)
  const trackDefs = RESEARCH_TRACKS[state.boardId];
  for (const track of ['glass', 'book'] as const) {
    const curTier = track === 'glass' ? player.glassTier : player.bookTier;
    const nextTier = getNextResearchTier(state.boardId, track, curTier);
    if (nextTier === null) continue;
    if (track === 'book' && nextTier > player.glassTier) continue;
    const nextDef = trackDefs[nextTier];
    const curRaw = track === 'glass' ? (player.glassSpace ?? 0) : (player.bookSpace ?? 0);

    nextDef.costs.forEach((rawCost, idx) => {
      const meta = getResearchCostOptionMeta(state.boardId, track, curTier, curRaw, idx);
      if (!meta.valid || !meta.allowedForTrack || !meta.connected) return;
      const eff = getEffectiveResearchCost(state, nextDef.tier, rawCost);
      if (!canAffordResearchCost(player, eff)) return;
      actions.push({
        summaryKo: `${track === 'glass' ? '돋보기' : '노트북'} ${nextDef.tier}단계 연구`,
        highlightSiteId: null,
        run: (st) => executeResearch(st, track, idx),
      });
    });
  }

  // 3) 수호자 극복 (내 점유지)
  for (const site of Object.values(state.boardSites)) {
    if (!site.guardianId || !site.occupants.includes(playerIndex)) continue;
    const guard = GUARDIAN_MAP[site.guardianId];
    if (!guard) continue;
    const resOk = guard.overcomeCost.resources
      ? Object.entries(guard.overcomeCost.resources).every(
          ([k, val]) => player.resources[k as ResourceKey] >= (val ?? 0),
        )
      : true;
    if (!resOk) continue;

    const reqTravel = guard.overcomeCost.travel ?? [];
    const reqDiscard = guard.overcomeCost.discard ?? 0;
    if (reqTravel.length > 0) {
      const opts = findTravelPaymentOptions(player, reqTravel);
      for (const o of opts) {
        actions.push({
          summaryKo: `수호자 [${guard.nameKo}] 극복 (+5 VP)`,
          highlightSiteId: site.slotId,
          run: (st) => executeOvercomeGuardian(st, site.slotId, o.cardUids, o.coins),
        });
      }
    } else if (reqDiscard > 0) {
      const sorted = [...player.hand].sort((a, b) => cardDiscardLoss(a) - cardDiscardLoss(b));
      if (sorted.length >= reqDiscard) {
        const pick = sorted.slice(0, reqDiscard).map((c) => c.uid);
        actions.push({
          summaryKo: `수호자 [${guard.nameKo}] 극복 (+5 VP)`,
          highlightSiteId: site.slotId,
          run: (st) => executeOvercomeGuardian(st, site.slotId, pick, 0),
        });
      }
    } else {
      actions.push({
        summaryKo: `수호자 [${guard.nameKo}] 극복 (+5 VP)`,
        highlightSiteId: site.slotId,
        run: (st) => executeOvercomeGuardian(st, site.slotId, [], 0),
      });
    }
  }

  // 4) 발굴 & 미개척지 개척
  if (player.workersAvailable > 0) {
    const digDiscount = state.pendingDigDiscount?.travelDiscount ?? [];
    const compassDisc = state.pendingDigDiscount?.compassDiscount ?? 0;

    // 이미 공개된 발굴지 (기본 캠프 + 공개 I/II단계)
    const digCandidates = Object.values(state.boardSites)
      .filter((s) => {
        if (!s.siteDefId) return false;
        const maxOcc = s.tier === 'basic' ? (s.maxOccupants ?? 1) : 1;
        return s.occupants.length < maxOcc;
      })
      .sort((a, b) => {
        const aDef = ALL_SITE_DEFS[a.siteDefId!];
        const bDef = ALL_SITE_DEFS[b.siteDefId!];
        const aScore = (a.guardianId ? -1.5 : 0) + estimateBundleValue(aDef.reward, w);
        const bScore = (b.guardianId ? -1.5 : 0) + estimateBundleValue(bDef.reward, w);
        return bScore - aScore;
      });

    for (const site of digCandidates.slice(0, 8)) {
      const maxOcc = site.tier === 'basic' ? (site.maxOccupants ?? 1) : 1;
      const isSecond = site.tier === 'basic' && site.occupants.length === 1 && maxOcc === 2;
      const siteDef = ALL_SITE_DEFS[site.siteDefId!];
      const reqTravel: TravelIcon[] = isSecond
        ? ['boot', 'boot']
        : (getSiteSlotMeta(state.boardId, site.slotId)?.travelCost ?? siteDef.travelCost);
      const opts = findTravelPaymentOptions(player, reqTravel, digDiscount);
      for (const o of opts.slice(0, 1)) {
        actions.push({
          summaryKo: `[${siteDef.nameKo}] 발굴`,
          highlightSiteId: site.slotId,
          run: (st) => executeDig(st, site.slotId, o.cardUids, o.coins),
        });
      }
    }

    // 미개척 유적지 (티어별 대표 후보 최대 2~3곳씩 — 분기 최적화)
    const l1Unexplored = Object.values(state.boardSites).filter(
      (s) => s.tier === 'level1' && s.siteDefId === null && s.occupants.length === 0,
    );
    const l2Unexplored = Object.values(state.boardSites).filter(
      (s) => s.tier === 'level2' && s.siteDefId === null && s.occupants.length === 0,
    );
    const repDiscoverSites: typeof l1Unexplored = [];
    const seenCostSig = new Set<string>();
    for (const s of [...l2Unexplored, ...l1Unexplored]) {
      const meta = getSiteSlotMeta(state.boardId, s.slotId);
      if (!meta) continue;
      const sig = `${meta.tier}:${meta.compassCost}:${meta.travelCost.join(',')}:${s.idolIds.length}`;
      if (seenCostSig.has(sig)) continue;
      seenCostSig.add(sig);
      repDiscoverSites.push(s);
      if (repDiscoverSites.length >= 5) break;
    }

    for (const site of repDiscoverSites) {
      const meta = getSiteSlotMeta(state.boardId, site.slotId);
      if (!meta) continue;
      const needCompass = Math.max(0, meta.compassCost - compassDisc);
      if (player.resources.compass < needCompass) continue;
      const opts = findTravelPaymentOptions(player, meta.travelCost, digDiscount);
      for (const o of opts.slice(0, 1)) {
        actions.push({
          summaryKo: `${meta.tier === 'level2' ? 'II단계' : 'I단계'} 미개척지 개척`,
          highlightSiteId: site.slotId,
          run: (st) => executeDiscover(st, site.slotId, o.cardUids, o.coins),
        });
      }
    }
  }

  // 5) 시장 카드 구매 (0..5)
  state.market.forEach((card, mIdx) => {
    if (!card) return;
    const def = ALL_CARD_DEFS[card.defId];
    if (!def) return;
    const can =
      def.kind === 'item'
        ? player.resources.coin >= def.cost
        : player.resources.compass >= def.cost;
    if (!can) return;
    actions.push({
      summaryKo: `${def.kind === 'item' ? '도구' : '유물'} [${def.nameKo}] 구매`,
      highlightSiteId: null,
      run: (st) => executeBuyCard(st, mIdx),
    });
  });

  // 6) 손패 주요 행동 카드
  const seenCardDefs = new Set<string>();
  for (const card of player.hand) {
    const def = ALL_CARD_DEFS[card.defId];
    if (!def || def.isFreeAction || def.kind === 'fear') continue;
    if (def.kind === 'artifact' && player.resources.tablet < 1) continue;
    if (seenCardDefs.has(def.id)) continue;
    seenCardDefs.add(def.id);
    actions.push({
      summaryKo: `카드 [${def.nameKo}] 사용`,
      highlightSiteId: null,
      run: (st) => executePlayCard(st, card.uid),
    });
  }

  // 7) 주요 행동 조수 (암시장 중개인 assistant-10)
  player.assistants.forEach((inst, idx) => {
    if (inst.exhausted || inst.defId !== 'assistant-10') return;
    actions.push({
      summaryKo: '조수 [암시장 중개인] 사용',
      highlightSiteId: null,
      run: (st) => executeUseAssistant(st, idx, 'resource'),
    });
  });

  // 8) 할인 발굴 보류 취소
  if (state.pendingDigDiscount) {
    actions.push({
      summaryKo: '할인 발굴 종료',
      highlightSiteId: null,
      run: (st) => ({ ok: true, state: clearPendingDigDiscount(st) }),
    });
  }

  // 9) 라운드 패스
  const keepUids = pickKeepCardsOnPass(player);
  actions.push({
    summaryKo: `${state.round}라운드 패스`,
    highlightSiteId: null,
    isPass: true,
    run: (st) => executePass(st, keepUids),
  });

  return actions;
}

/** 2-ply 수읽기 보조: 다음 내 턴에 주요 행동(마스터는 무료+주요 연계) 1수를 실행했을 때 기대 추가 이득 추정 */
function estimateNextTurnPotential(
  stateAfterMain: ArnakGameState,
  playerIndex: number,
  w: AiWeightVector,
  denialScale: number,
  deepLookahead: boolean,
): number {
  const probe = cloneArnakState(stateAfterMain);
  probe.currentTurnIndex = playerIndex;
  probe.mainActionUsedThisTurn = false;
  const p = probe.players[playerIndex];
  if (!p || p.passed) return 0;

  const base = evaluatePlayerState(probe, playerIndex, w, denialScale);
  const probeStates: ArnakGameState[] = [probe];

  // 마스터(Lv.5): 다음 턴 무료 행동 1회 연계까지 탐색 (속도 유지 위해 상위 2개만 프로브)
  if (deepLookahead) {
    const frees = generateFreeActions(probe, playerIndex).slice(0, 4);
    const freeScored: Array<{ st: ArnakGameState; sc: number }> = [];
    for (const f of frees) {
      const fres = f.run(probe);
      if (!fres.ok) continue;
      const fst = fres.state.pendingChoice
        ? resolveAllPendingChoicesForAi(fres.state, playerIndex, w)
        : fres.state;
      if (fst.currentTurnIndex !== playerIndex || fst.players[playerIndex]?.passed) continue;
      freeScored.push({ st: fst, sc: evaluatePlayerState(fst, playerIndex, w, denialScale) });
    }
    freeScored.sort((a, b) => b.sc - a.sc);
    for (const fs of freeScored.slice(0, 2)) probeStates.push(fs.st);
  }

  let bestGain = 0;
  for (const ps of probeStates) {
    const mains = generateMainActions(ps, playerIndex, w).filter((a) => !a.isPass);
    const limit = deepLookahead ? 12 : 10;
    for (const act of mains.slice(0, limit)) {
      const res = act.run(ps);
      if (!res.ok) continue;
      const resolved = res.state.pendingChoice
        ? resolveAllPendingChoicesForAi(res.state, playerIndex, w)
        : res.state;
      const gain = evaluatePlayerState(resolved, playerIndex, w, denialScale) - base;
      if (gain > bestGain) bestGain = gain;
    }
  }
  return bestGain;
}

/**
 * 현재 활성 AI 플레이어의 최선 1턴 수읽기 및 실행
 * (5단계: 입문 / 쉬움 / 보통 / 전문가 / 그랜드마스터)
 */
export function runSingleSmartAiStep(
  prevState: ArnakGameState,
  weightOverride?: AiWeightVector,
): SmartAiStepResult {
  const activePlayer = getActivePlayer(prevState);
  const playerIndex = activePlayer.index;
  const diff: SmartAiDifficulty =
    activePlayer.aiDifficulty ?? prevState.smartAiDifficulty ?? 'expert';
  const budget = SEARCH_BUDGETS[diff];
  const baseWeights =
    weightOverride ?? (budget.useTuned ? TUNED_AI_WEIGHTS : DEFAULT_AI_WEIGHTS);
  const w = getPersonaWeights(baseWeights, activePlayer.aiPersona);
  const denialScale = budget.denialScale;
  const rng = createRng(
    prevState.seed + prevState.round * 3571 + prevState.logs.length * 97 + playerIndex * 131,
  );

  if (prevState.phase !== 'playing' || activePlayer.passed) {
    return {
      state: executeEndTurn(prevState),
      actorName: activePlayer.name,
      summaryKo: '턴 스킵',
      highlightSiteId: null,
      didPass: activePlayer.passed,
    };
  }

  // 혹시 남아있는 pendingChoice가 있다면 우선 해결
  let rootState = prevState.pendingChoice
    ? resolveAllPendingChoicesForAi(prevState, playerIndex, w)
    : prevState;

  // pendingChoice(예: 석조 해시계/회중시계 강제 패스) 해결 중 턴이 넘어갔으면 그대로 반환
  if (
    rootState.phase !== 'playing' ||
    rootState.currentTurnIndex !== playerIndex ||
    rootState.players[playerIndex]?.passed
  ) {
    return {
      state: rootState,
      actorName: activePlayer.name,
      summaryKo: `${prevState.round}라운드 패스`,
      highlightSiteId: null,
      didPass: true,
    };
  }

  // Phase A: 무료 행동(⚡) 콤보 빔 서치
  interface BeamNode {
    state: ArnakGameState;
    labels: string[];
    score: number;
  }
  const rootScore = evaluatePlayerState(rootState, playerIndex, w, denialScale);
  let beam: BeamNode[] = [{ state: rootState, labels: [], score: rootScore }];
  const allBeams: BeamNode[] = [...beam];

  for (let depth = 0; depth < budget.maxFreeDepth; depth += 1) {
    const nextLayer: BeamNode[] = [];
    for (const node of beam) {
      const freeActs = generateFreeActions(node.state, playerIndex);
      for (const act of freeActs) {
        const res = act.run(node.state);
        if (!res.ok) continue;
        const resolved = res.state.pendingChoice
          ? resolveAllPendingChoicesForAi(res.state, playerIndex, w)
          : res.state;
        // 회중시계·크로노미터·석조 해시계·돌 달력 패스 보너스로 턴/라운드가 넘어간 경우 빔 확장 제외
        if (
          resolved.round !== node.state.round ||
          resolved.currentTurnIndex !== playerIndex ||
          resolved.players[playerIndex]?.passed
        ) {
          continue;
        }
        const sc = evaluatePlayerState(resolved, playerIndex, w, denialScale);
        // 유의미한 손해만 나는 무료 행동은 가지치기 (단 우상 슬롯 등은 콤보 가능성 고려해 관대하게 유지)
        if (sc >= node.score - 2.4) {
          nextLayer.push({
            state: resolved,
            labels: [...node.labels, act.summaryKo],
            score: sc,
          });
        }
      }
    }
    if (nextLayer.length === 0) break;
    nextLayer.sort((a, b) => b.score - a.score);
    beam = nextLayer.slice(0, budget.beamWidth);
    allBeams.push(...beam);
  }

  // 중복 상태 경량 제거 후 상위 beamWidth개 선택
  allBeams.sort((a, b) => b.score - a.score);
  const uniqueBeams = allBeams.slice(0, budget.beamWidth);

  // Phase B: 각 빔 상태에서 주요 행동 탐색
  interface EvaluatedCandidate {
    state: ArnakGameState;
    summaryKo: string;
    highlightSiteId: string | null;
    isPass: boolean;
    score: number;
  }
  const candidates: EvaluatedCandidate[] = [];

  for (const bNode of uniqueBeams) {
    // 이미 할인 발굴 중이면 할인 유지한 채 바로 발굴/개척 가능
    const mainActs = generateMainActions(bNode.state, playerIndex, w);
    for (const act of mainActs) {
      const res = act.run(bNode.state);
      if (!res.ok) continue;
      let resolved = res.state;
      if (resolved.pendingChoice) {
        resolved = resolveAllPendingChoicesForAi(resolved, playerIndex, w);
      }

      // 할인 발굴 도구를 쓴 경우 이어서 즉시 발굴/개척까지 1회 시뮬레이션
      let finalSummary = act.summaryKo;
      let finalHighlight = act.highlightSiteId;
      if (!act.isPass && resolved.pendingDigDiscount && !resolved.mainActionUsedThisTurn) {
        const followUps = generateMainActions(resolved, playerIndex, w).filter((f) => !f.isPass);
        let bestFollow: { state: ArnakGameState; score: number; sum: string; hl: string | null } | null = null;
        for (const f of followUps) {
          const fres = f.run(resolved);
          if (!fres.ok) continue;
          const fstate = fres.state.pendingChoice
            ? resolveAllPendingChoicesForAi(fres.state, playerIndex, w)
            : fres.state;
          const fsc = evaluatePlayerState(fstate, playerIndex, w, denialScale);
          if (!bestFollow || fsc > bestFollow.score) {
            bestFollow = { state: fstate, score: fsc, sum: f.summaryKo, hl: f.highlightSiteId };
          }
        }
        if (bestFollow) {
          resolved = bestFollow.state;
          finalSummary = `${act.summaryKo} → ${bestFollow.sum}`;
          finalHighlight = bestFollow.hl ?? finalHighlight;
        }
      }

      let sc = evaluatePlayerState(resolved, playerIndex, w, denialScale);
      // 일꾼을 남긴 채 패스하면 학습된 패널티 부과
      if (act.isPass) {
        const pBefore = bNode.state.players[playerIndex];
        if (pBefore.workersAvailable > 0 && pBefore.hand.length >= 1) {
          sc += w.unusedWorkerPassPenalty * pBefore.workersAvailable;
        }
      }
      if (budget.noise > 0) {
        sc += (rng() - 0.5) * budget.noise * 2;
      }

      const prefix = bNode.labels.length > 0 ? `${bNode.labels.join(' · ')} → ` : '';
      candidates.push({
        state: resolved,
        summaryKo: `${prefix}${finalSummary}`,
        highlightSiteId: finalHighlight,
        isPass: Boolean(act.isPass),
        score: sc,
      });
    }
  }

  // 혹시 합법 행동이 하나도 없으면 안전 패스
  if (candidates.length === 0) {
    const safePass = executePass(rootState, pickKeepCardsOnPass(rootState.players[playerIndex]), true);
    return {
      state: safePass.ok ? safePass.state : executeEndTurn(rootState),
      actorName: activePlayer.name,
      summaryKo: `${rootState.round}라운드 패스`,
      highlightSiteId: null,
      didPass: true,
    };
  }

  candidates.sort((a, b) => b.score - a.score);

  // 전문가/그랜드마스터: 상위 lookaheadK개 비패스 후보에 대해 2-ply 수읽기 보정
  if (budget.lookaheadK > 0) {
    const topK = candidates.slice(0, budget.lookaheadK);
    for (const c of topK) {
      if (c.isPass || c.state.phase !== 'playing') continue;
      const bonus = estimateNextTurnPotential(
        c.state,
        playerIndex,
        w,
        denialScale,
        budget.deepLookahead,
      );
      c.score += bonus * (budget.deepLookahead ? 0.42 : 0.35);
    }
    topK.sort((a, b) => b.score - a.score);
    const chosen = topK[0];
    const turnChanged =
      chosen.isPass ||
      chosen.state.round !== rootState.round ||
      chosen.state.currentTurnIndex !== playerIndex ||
      Boolean(chosen.state.players[playerIndex]?.passed);
    const nextState = turnChanged ? chosen.state : executeEndTurn(chosen.state);
    return {
      state: nextState,
      actorName: activePlayer.name,
      summaryKo: chosen.summaryKo,
      highlightSiteId: chosen.highlightSiteId,
      didPass: turnChanged,
    };
  }

  const chosen = candidates[0];
  const turnChanged =
    chosen.isPass ||
    chosen.state.round !== rootState.round ||
    chosen.state.currentTurnIndex !== playerIndex ||
    Boolean(chosen.state.players[playerIndex]?.passed);
  const nextState = turnChanged ? chosen.state : executeEndTurn(chosen.state);
  return {
    state: nextState,
    actorName: activePlayer.name,
    summaryKo: chosen.summaryKo,
    highlightSiteId: chosen.highlightSiteId,
    didPass: turnChanged,
  };
}

/** 자가대전 및 회귀 테스트용 AI 풀게임 시뮬레이터 */
export function simulateFullAiGame(opts: {
  boardId?: TempleBoardId;
  playerCount?: 2 | 3 | 4;
  difficulty?: SmartAiDifficulty;
  seed?: number;
  playerWeights?: Array<AiWeightVector | undefined>;
  playerDifficulties?: Array<SmartAiDifficulty | undefined>;
  expansions?: ExpansionConfig;
  playerLeaders?: LeaderId[];
} = {}): {
  state: ArnakGameState;
  scores: PlayerFinalScore[];
  turns: number;
} {
  const playerCount = opts.playerCount ?? 4;
  const difficulty = opts.difficulty ?? 'normal';
  let state = createInitialGame({
    boardId: opts.boardId ?? 'bird',
    mode: 'smart_ai',
    playerCount,
    smartAiDifficulty: difficulty,
    seed: opts.seed ?? 12345,
    expansions: opts.expansions,
    playerLeaders: opts.playerLeaders,
  });

  // 모든 좌석을 AI로 전환 (자가대전)
  for (const p of state.players) {
    p.isAi = true;
    p.aiDifficulty = opts.playerDifficulties?.[p.index] ?? difficulty;
  }

  let turns = 0;
  const maxTurns = 240;
  while (state.phase === 'playing' && turns < maxTurns) {
    const activeIdx = state.currentTurnIndex;
    const customW = opts.playerWeights?.[activeIdx];
    const step = runSingleSmartAiStep(state, customW);
    state = step.state;
    turns += 1;
  }

  return {
    state,
    scores: calculateFinalScores(state),
    turns,
  };
}
