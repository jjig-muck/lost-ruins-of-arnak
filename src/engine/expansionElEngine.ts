import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ASSISTANT_MAP,
  GUARDIAN_MAP,
  IDOL_MAP,
  getTempleTopTier,
} from '../data/arnakTiles';
import { EL_LEADER_DEFS, EL_LEADER_MAP } from '../data/expansionElData';
import { ALL_LEADER_MAP, ME_LEADER_DEFS } from '../data/expansionMeData';
import { applyMeLeaderRoundStart, initMeLeaderState } from './expansionMeEngine';
import type {
  ActionLog,
  ArnakCardDef,
  ArnakGameState,
  CardInstance,
  LeaderId,
  LeaderState,
  PendingChoice,
  PlayerColor,
  PlayerState,
  ResourceKey,
} from '../types/arnak';

/** 매사냥꾼 매 트랙 1..4 보상 정의 (실물 보드 1:1) */
export const FALCONER_EAGLE_REWARDS: Record<
  1 | 2 | 3 | 4,
  { labelKo: string; coin?: number; tablet?: number; plane?: number; reActivate?: boolean; freeDig?: boolean }
> = {
  1: { labelKo: '⚡ 코인 +1', coin: 1 },
  2: { labelKo: '⚡ 석판 +1 · 비행기 +1', tablet: 1, plane: 1 },
  3: { labelKo: '내 탐험가 발굴지 재활성화', reActivate: true },
  4: { labelKo: '미개척/빈 발굴지 무료 발굴', freeDig: true },
};

/** 신비주의자 의식 3종 (실물 보드 확대 판독 1:1) */
export const MYSTIC_RITUALS = [
  { id: 'ritual_2', cost: 2, labelKo: '공포 2장 → 코인 +1 · 나침반 +1' },
  { id: 'ritual_3', cost: 3, labelKo: '공포 3장 → 유물 -3 나침반 할인 구매' },
  { id: 'ritual_4', cost: 4, labelKo: '공포 4장 → 수호자 1마리 무료 극복' },
] as const;

/** 교수 여행가방 라운드 시작 보너스 (2~5라운드) */
export const PROFESSOR_SUITCASE_BY_ROUND: Record<number, Partial<Record<ResourceKey, number>>> = {
  2: { compass: 1 },
  3: { tablet: 1 },
  4: { compass: 1 },
  5: { tablet: 1 },
};

export function initLeaderState(leaderId: LeaderId): LeaderState | undefined {
  switch (leaderId) {
    case 'captain':
      return { specialistWorkerUsed: false };
    case 'falconer':
      return { eagleLevel: 1, eagleCalledThisRound: false };
    case 'baroness':
      return { specialDeliveryAvailable: true, specialDeliveryUsedThisRound: false, incomeCollectedRounds: [] };
    case 'mystic':
      return { ritualFearPile: 0, whispersAppliedRound: 1 };
    case 'explorer':
      return { snacksTotal: 2, snacksRemaining: 2, visitedWithSnackSlotIds: [] };
    case 'professor':
      return { archiveArtifacts: [], suitcaseBonusCollectedRounds: [] };
    case 'journalist':
    case 'mechanic':
      return initMeLeaderState(leaderId);
    default:
      return undefined;
  }
}

export function pickAiLeaders(
  playerCount: number,
  humanLeader: LeaderId,
  rng: () => number,
  includeMeLeaders = false,
): LeaderId[] {
  const poolDefs = includeMeLeaders ? [...EL_LEADER_DEFS, ...ME_LEADER_DEFS] : EL_LEADER_DEFS;
  const pool = poolDefs.map((l) => l.id).filter((id) => id !== humanLeader);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const result: LeaderId[] = [humanLeader];
  for (let i = 1; i < playerCount; i += 1) {
    result.push(shuffled.shift() ?? 'none');
  }
  return result;
}

export function getLeaderDisplayName(leaderId?: LeaderId): string {
  if (!leaderId || leaderId === 'none') return '기본 탐험가';
  return ALL_LEADER_MAP[leaderId]?.nameKo ?? EL_LEADER_MAP[leaderId]?.nameKo ?? '기본 탐험가';
}

export function appendElLog(
  state: ArnakGameState,
  actorIndex: number,
  message: string,
  tone: ActionLog['tone'] = 'info',
): void {
  const actor = state.players[actorIndex];
  const colorMap: Record<PlayerColor, string> = {
    blue: '#38bdf8',
    red: '#f87171',
    green: '#4ade80',
    yellow: '#facc15',
  };
  state.logs = [
    {
      id: `log-r${state.round}-${state.logs.length + 1}`,
      round: state.round,
      actorName: actor?.name ?? '탐험가',
      actorColor: actor ? colorMap[actor.color] : '#e2e8f0',
      message,
      tone,
    },
    ...state.logs,
  ].slice(0, 120);
}

/** 게임 시작 시 리더 전용 셋업 (서고 유물 3장, 신비주의자 공포 1장 등) */
export function applyLeaderGameStartSetup(state: ArnakGameState): void {
  for (const p of state.players) {
    if (!p.leaderId || p.leaderId === 'none') continue;
    p.leaderState ??= initLeaderState(p.leaderId);

    if (p.leaderId === 'professor' && p.leaderState) {
      const archive: CardInstance[] = [];
      for (let i = 0; i < 3; i += 1) {
        const card = state.artifactDeck.shift();
        if (card) archive.push(card);
      }
      p.leaderState.archiveArtifacts = archive;
      appendElLog(state, p.index, `[교수] 개인 서고에 유물 ${archive.length}장을 보관했습니다.`, 'info');
    } else if (p.leaderId === 'mystic') {
      p.hand.push({ uid: `fear-mystic-r1-p${p.index}`, defId: 'fear' });
      appendElLog(state, p.index, '[신비주의자] 속삭임으로 공포 카드 1장을 손에 추가했습니다 (6장 시작).', 'warn');
    }
  }
}

/** 라운드 시작 시 리더 전용 자동 트리거 (2~5라운드) */
export function applyLeaderRoundStartTriggers(state: ArnakGameState): void {
  for (const p of state.players) {
    if (!p.leaderId || p.leaderId === 'none') continue;
    p.leaderState ??= initLeaderState(p.leaderId);
    const ls = p.leaderState!;

    if (applyMeLeaderRoundStart(state, p)) continue;
    if (p.leaderId === 'captain') {
      ls.specialistWorkerUsed = false;
    } else if (p.leaderId === 'falconer') {
      ls.eagleLevel = Math.min(4, (ls.eagleLevel ?? 0) + 1);
      ls.eagleCalledThisRound = false;
      appendElLog(state, p.index, `[매사냥꾼] 매가 ${ls.eagleLevel}단계로 정찰 전진했습니다!`, 'good');
    } else if (p.leaderId === 'baroness') {
      ls.specialDeliveryAvailable = true;
      ls.specialDeliveryUsedThisRound = false;
      // 특급 배달 카드가 손패에 없으면 덱/버림더미에서 손으로 복귀
      if (!p.hand.some((c) => c.defId === 'el-1019')) {
        const fromDiscard = p.discard.findIndex((c) => c.defId === 'el-1019');
        const fromDeck = p.deck.findIndex((c) => c.defId === 'el-1019');
        const fromPlay = p.playArea.findIndex((c) => c.defId === 'el-1019');
        if (fromDiscard !== -1) p.hand.push(...p.discard.splice(fromDiscard, 1));
        else if (fromDeck !== -1) p.hand.push(...p.deck.splice(fromDeck, 1));
        else if (fromPlay !== -1) p.hand.push(...p.playArea.splice(fromPlay, 1));
      }
      ls.incomeCollectedRounds ??= [];
      if (state.round >= 2 && !ls.incomeCollectedRounds.includes(state.round)) {
        ls.incomeCollectedRounds.push(state.round);
        p.resources.coin += 1;
        appendElLog(state, p.index, `[남작부인] ${state.round}라운드 투자 배당 코인 +1!`, 'good');
      }
    } else if (p.leaderId === 'mystic') {
      if (ls.whispersAppliedRound !== state.round) {
        ls.whispersAppliedRound = state.round;
        p.hand.push({ uid: `fear-mystic-r${state.round}-p${p.index}`, defId: 'fear' });
        appendElLog(state, p.index, `[신비주의자] ${state.round}라운드 공포 카드 1장을 손에 받았습니다.`, 'warn');
      }
    } else if (p.leaderId === 'explorer') {
      if (state.round >= 3 && (ls.snacksTotal ?? 2) < 3) {
        ls.snacksTotal = 3;
        appendElLog(state, p.index, '[탐험가] 3라운드 보급! 최대 간식이 3개로 늘어났습니다.', 'good');
      }
      ls.snacksRemaining = ls.snacksTotal ?? 2;
      ls.visitedWithSnackSlotIds = [];
    } else if (p.leaderId === 'professor') {
      ls.suitcaseBonusCollectedRounds ??= [];
      const bonus = PROFESSOR_SUITCASE_BY_ROUND[state.round];
      if (bonus && !ls.suitcaseBonusCollectedRounds.includes(state.round)) {
        ls.suitcaseBonusCollectedRounds.push(state.round);
        for (const [k, v] of Object.entries(bonus)) {
          if (v) p.resources[k as ResourceKey] += v;
        }
        appendElLog(
          state,
          p.index,
          `[교수] 여행가방 보너스 수령 (${bonus.compass ? `나침반 +${bonus.compass}` : ''}${bonus.tablet ? `석판 +${bonus.tablet}` : ''})`,
          'good',
        );
      }
    }
  }
}

/** 신비주의자: 공포 카드 추방 시 의식 더미에 적재 */
export function maybeRecordMysticFearExile(player: PlayerState, defId: string): boolean {
  if (player.leaderId === 'mystic' && (defId === 'fear' || defId === 'el-1024')) {
    player.leaderState ??= initLeaderState('mystic');
    player.leaderState!.ritualFearPile = (player.leaderState!.ritualFearPile ?? 0) + 1;
    return true;
  }
  return false;
}

/** 원숭이 사원 셋업: 유물 덱에서 비용 3짜리 유물 1장을 찾아 배치 */
export function setupMonkeyTrackArtifact(state: ArnakGameState): void {
  if (state.boardId !== 'monkey') return;
  const idx = state.artifactDeck.findIndex((c) => ALL_CARD_DEFS[c.defId]?.cost === 3);
  if (idx !== -1) {
    const [picked] = state.artifactDeck.splice(idx, 1);
    state.monkeyTrackArtifact = picked;
    state.monkeyTrackArtifactClaimedBy = [];
    appendElLog(
      state,
      0,
      `[원숭이 사원] 연구 트랙 유물 칸에 [${ALL_CARD_DEFS[picked.defId]?.nameKo}] 배치 완료!`,
      'info',
    );
  } else {
    state.monkeyTrackArtifact = state.artifactDeck.shift() ?? null;
    state.monkeyTrackArtifactClaimedBy = [];
  }
}

/** 도마뱀 사원 셋업: 우상 칸에 우상 1개 배치, 수호자는 4단계 최초 도달 시 공개 */
export function setupLizardTrack(state: ArnakGameState): void {
  if (state.boardId !== 'lizard') return;
  state.lizardTrackGuardianRevealed = false;
  state.lizardTrackGuardianId = null;
  state.lizardTrackIdolId = state.idolDeck.shift() ?? null;
  appendElLog(state, 0, '[도마뱀 사원] 수호자 칸과 우상 칸이 준비되었습니다. (정상 28/26/25/24 VP)', 'info');
}

/** 도마뱀 사원 4단계 초과 진행 차단 여부 */
export function isBlockedByLizardGuardian(
  state: ArnakGameState,
  curTier: number,
  nextTier: number,
): boolean {
  return (
    state.boardId === 'lizard' &&
    Boolean(state.lizardTrackGuardianId) &&
    curTier <= 4 &&
    nextTier > 4
  );
}

/** 연구 전진 시 원숭이/도마뱀 특수 이벤트 처리 */
export function handleExpansionTempleResearchStep(
  state: ArnakGameState,
  playerIndex: number,
  track: 'glass' | 'book',
  nextTier: number,
  costIndex: number,
  enqueue: (s: ArnakGameState, c: PendingChoice) => void,
): void {
  const player = state.players[playerIndex];

  // 원숭이 사원 5단계 도달: 돋보기가 유물 칸 무료 발동!
  if (state.boardId === 'monkey' && track === 'glass' && nextTier === 5 && state.monkeyTrackArtifact) {
    state.monkeyTrackArtifactClaimedBy ??= [];
    if (!state.monkeyTrackArtifactClaimedBy.includes(playerIndex)) {
      state.monkeyTrackArtifactClaimedBy.push(playerIndex);
      const artDef = ALL_CARD_DEFS[state.monkeyTrackArtifact.defId];
      appendElLog(
        state,
        playerIndex,
        `[원숭이 사원] 유물 칸 도달! [${artDef?.nameKo ?? '유물'}] 무료 발동 가능`,
        'vp',
      );
      enqueue(state, {
        kind: 'monkey_artifact_free',
        sourceLabel: `원숭이 사원 유물 (${artDef?.nameKo ?? ''})`,
      });
    }
  }

  // 도마뱀 사원 4단계 최초 도달: 수호자 공개!
  if (
    state.boardId === 'lizard' &&
    track === 'glass' &&
    nextTier === 4 &&
    !state.lizardTrackGuardianRevealed
  ) {
    state.lizardTrackGuardianRevealed = true;
    const gId = state.guardianDeck.shift() ?? null;
    state.lizardTrackGuardianId = gId;
    if (gId) {
      appendElLog(
        state,
        playerIndex,
        `⚠ [도마뱀 사원] 4단계 수호자 [${GUARDIAN_MAP[gId]?.nameKo}] 출현! 처치 전까지 5단계 이상 진행이 차단됩니다.`,
        'warn',
      );
    }
  }

  // 도마뱀 사원 6단계 좌측 칸(costIndex === 0): 우상 획득 (전 12종 우상 보너스 통합 적용)
  if (
    state.boardId === 'lizard' &&
    track === 'glass' &&
    nextTier === 6 &&
    costIndex === 0 &&
    state.lizardTrackIdolId
  ) {
    const iId = state.lizardTrackIdolId;
    state.lizardTrackIdolId = null;
    player.idolsOnBoard += 1;
    const idol = IDOL_MAP[iId];
    appendElLog(state, playerIndex, `[도마뱀 사원] 트랙 우상 [${idol?.nameKo ?? '우상'}] 획득! (${idol?.textKo ?? '+3 VP'})`, 'vp');
    if (idol?.bonus === 'coin') player.resources.coin += 1;
    else if (idol?.bonus === 'compass') player.resources.compass += 1;
    else if (idol?.bonus === 'tablet') player.resources.tablet += 1;
    else if (idol?.bonus === 'upgrade') {
      if (player.resources.tablet > 0 || player.resources.arrowhead > 0) {
        enqueue(state, { kind: 'upgrade_resource', count: 1, sourceLabel: idol.nameKo });
      }
    } else if (idol?.bonus === 'exile') {
      if (player.hand.length + player.playArea.length > 0) {
        enqueue(state, { kind: 'exile_from_hand_or_play', count: 1, sourceLabel: idol.nameKo });
      }
    } else if (idol?.bonus === 'refresh_assistant') {
      const exh = player.assistants.filter((a) => a.exhausted);
      if (exh.length === 1) exh[0].exhausted = false;
      else if (exh.length > 1) enqueue(state, { kind: 'refresh_assistant', count: 1, sourceLabel: idol.nameKo });
    } else if (idol?.bonus === 'draw') {
      const c = player.deck.shift();
      if (c) player.hand.push(c);
    } else if (idol?.bonus === 'fear_2_tablets') {
      player.playArea.push({ uid: `fear-liz-idol-${state.logs.length}`, defId: 'fear' });
      player.resources.tablet += 2;
    } else if (idol?.bonus === 'fear_arrowhead') {
      player.playArea.push({ uid: `fear-liz-idol-${state.logs.length}`, defId: 'fear' });
      player.resources.arrowhead += 1;
    } else if (idol?.bonus === 'coin_or_compass') {
      player.resources.coin += 1;
      player.resources.compass += 1;
    } else if (idol?.bonus === 'overcome_guardian') {
      const hasGuard = Object.values(state.boardSites).some(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (hasGuard) {
        enqueue(state, {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          sourceLabel: idol.nameKo,
        });
      } else {
        player.resources.arrowhead += 1;
      }
    } else if (idol?.bonus === 'tablet_2vp') {
      player.resources.tablet += 1;
      player.idolBonusVp = (player.idolBonusVp ?? 0) + 2;
    }
  }
}

/** 도마뱀 사원 라운드 종료 공포 페널티 */
export function applyLizardGuardianRoundEndPenalty(state: ArnakGameState): void {
  if (state.boardId !== 'lizard' || !state.lizardTrackGuardianId) return;
  const gName = GUARDIAN_MAP[state.lizardTrackGuardianId]?.nameKo ?? '도마뱀 사원 수호자';
  for (const p of state.players) {
    if (p.noFearThisRound) continue;
    let tokensAt4 = 0;
    if (p.glassTier === 4) tokensAt4 += 1;
    if (p.bookTier === 4) tokensAt4 += 1;
    for (let i = 0; i < tokensAt4; i += 1) {
      p.discard.push({
        uid: `fear-lizard-r${state.round}-p${p.index}-${i}`,
        defId: 'fear',
      });
    }
    if (tokensAt4 > 0) {
      appendElLog(
        state,
        p.index,
        `⚠ [${gName}] 미처치 페널티로 공포 카드 ${tokensAt4}장을 받았습니다.`,
        'warn',
      );
    }
  }
}

/** 〈탐험대장〉 확장 도구/유물/시작카드 효과 처리 (처리했으면 true 반환) */
export function applyElCardEffect(
  state: ArnakGameState,
  playerIndex: number,
  card: CardInstance,
  def: ArnakCardDef,
  helpers: {
    drawCards: (p: PlayerState, n: number, st?: ArnakGameState) => CardInstance[];
    openExileExcluding: (s: ArnakGameState, pIdx: number, label: string, exUid: string) => void;
    grantBundle: (s: ArnakGameState, pIdx: number, bundle: Record<string, unknown>, label: string) => void;
    enqueue: (s: ArnakGameState, choice: PendingChoice) => void;
    getMaxAssistants: (s: ArnakGameState) => number;
    hasOpenWorkerSlot?: (site: ArnakGameState['boardSites'][string]) => boolean;
  },
  fromMarketBuy = false,
): boolean {
  const player = state.players[playerIndex];
  const ls = player.leaderState;

  switch (def.effectCode) {
    case 'el_little_monkey':
      player.resources.coin += 2;
      if (state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item')) {
        helpers.enqueue(state, {
          kind: 'el_exile_market_card',
          kindFilter: 'item',
          optional: true,
          sourceLabel: def.nameKo,
        });
      }
      return true;
    case 'el_goat':
      helpers.drawCards(player, 1, state);
      state.pendingDigDiscount = {
        travelDiscount: ['boot'],
        compassDiscount: 0,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      return true;
    case 'el_sieve':
      player.resources.coin += 1;
      helpers.enqueue(state, {
        kind: 'el_sieve_step',
        remainingSteps: 2,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_shovel':
      helpers.enqueue(state, {
        kind: 'buy_with_discount',
        cardKind: 'artifact',
        discount: 2,
        includeDeckTop: false,
        exileAfterResolve: true,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_parachute':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'para_compass', labelKo: '나침반 +1 획득' },
          { id: 'para_exile_dig', labelKo: '자체 추방 후 차 2개 할인 발굴' },
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_iron_rations':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'rations_refresh', labelKo: '소진된 조수 1명 재준비' },
          { id: 'rations_guardian', labelKo: '코인 +1 + 내 점유지 수호자 1 극복' },
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_landing_net':
      player.resources.coin += 2;
      player.putBoughtItemOnTopThisRound = true;
      return true;
    case 'el_hand_lens': {
      const picks =
        (player.glassTier >= 7 ? 1 : 0) +
        (player.glassTier >= 4 ? 1 : 0) +
        (player.glassTier >= 2 ? 1 : 0);
      if (picks <= 0) {
        appendElLog(state, playerIndex, `[${def.nameKo}] 돋보기가 아직 2단계 미만입니다.`, 'warn');
      } else {
        helpers.enqueue(state, {
          kind: 'el_hand_lens_pick',
          remaining: picks,
          chosen: [],
          sourceLabel: def.nameKo,
        });
      }
      return true;
    }
    case 'el_crowbar':
      helpers.enqueue(state, {
        kind: 'el_exile_market_card',
        optional: false,
        sourceLabel: `${def.nameKo} (추방 → 할인 구매)`,
      });
      return true;
    case 'el_first_aid_kit': {
      const looked = player.deck.splice(0, 4);
      if (looked.length === 0) {
        appendElLog(state, playerIndex, `[${def.nameKo}] 덱에 남은 카드가 없습니다.`, 'warn');
      } else {
        helpers.enqueue(state, {
          kind: 'el_pick_first_aid',
          cards: looked,
          sourceLabel: def.nameKo,
        });
      }
      return true;
    }
    case 'el_fountain_pen':
      player.resources.coin += 1;
      player.resources.tablet += 1;
      return true;
    case 'el_coffee':
      player.resources.compass += 1;
      helpers.grantBundle(state, playerIndex, { refreshAssistant: 1 }, def.nameKo);
      return true;
    case 'el_tool_box':
      if (state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item')) {
        helpers.enqueue(state, {
          kind: 'el_use_market_item_effect',
          sourceLabel: def.nameKo,
        });
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 시장에 사용할 도구가 없습니다.`, 'warn');
      }
      return true;
    case 'el_cat': {
      player.resources.coin += 1;
      const hasOccupiedBasic = Object.values(state.boardSites).some(
        (s) => s.tier === 'basic' && s.siteDefId !== null && s.occupants.length > 0,
      );
      if (hasOccupiedBasic) {
        helpers.enqueue(state, {
          kind: 'activate_site_free',
          allowedTiers: ['basic'],
          mustBeEmpty: false,
          mustBeOccupied: true,
          times: 1,
          sourceLabel: def.nameKo,
        });
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 점유된 기본 발굴지가 없어 코인만 받았습니다.`, 'info');
      }
      return true;
    }
    case 'el_airship':
      player.resources.compass += 2;
      return true;
    case 'el_hammock': {
      const canOpen = (s: ArnakGameState['boardSites'][string]) =>
        helpers.hasOpenWorkerSlot ? helpers.hasOpenWorkerSlot(s) : s.occupants.length < (s.maxOccupants ?? 1);
      const hasL1Worker = Object.values(state.boardSites).some(
        (s) => s.tier === 'level1' && s.occupants.includes(playerIndex),
      );
      const hasBasicDest = Object.values(state.boardSites).some(
        (s) => s.tier === 'basic' && s.siteDefId !== null && canOpen(s),
      );
      if (hasL1Worker && hasBasicDest) {
        helpers.enqueue(state, {
          kind: 'relocate_worker',
          fromAllowedTiers: ['level1'],
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          sourceLabel: def.nameKo,
        });
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 이동할 탐험가 또는 빈 기본 캠프 슬롯이 없습니다.`, 'warn');
      }
      return true;
    }
    case 'el_army_belt':
      helpers.enqueue(state, {
        kind: 'el_army_belt_pick',
        remaining: 2,
        chosen: [],
        excludeCardUid: card.uid,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_camera': {
      const topRow = ['l1-1', 'l1-2', 'l1-3', 'l1-4'];
      const botRow = ['l1-5', 'l1-6', 'l1-7', 'l1-8'];
      const inTop = topRow.some((id) => state.boardSites[id]?.occupants.includes(playerIndex));
      const inBot = botRow.some((id) => state.boardSites[id]?.occupants.includes(playerIndex));
      const allowedSlotIds: string[] = [];
      if (inTop) allowedSlotIds.push(...topRow.filter((id) => state.boardSites[id]?.siteDefId !== null));
      if (inBot) allowedSlotIds.push(...botRow.filter((id) => state.boardSites[id]?.siteDefId !== null));
      if (allowedSlotIds.length > 0) {
        helpers.enqueue(state, {
          kind: 'activate_site_free',
          allowedTiers: ['level1'],
          mustBeEmpty: false,
          allowedSlotIds,
          times: 1,
          sourceLabel: def.nameKo,
        });
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 내 일꾼이 있는 줄에 공개된 I단계 발굴지가 없습니다.`, 'warn');
      }
      return true;
    }
    // 유물 11장
    case 'el_cape_of_dawn':
      if (player.playArea.filter((c) => c.uid !== card.uid).length === 0) {
        helpers.drawCards(player, 2, state);
      } else {
        player.resources.coin += 3;
      }
      return true;
    case 'el_friendship_medallion': {
      const hasSilver = player.assistants.some((a) => !a.gold);
      const canHire =
        player.assistants.length < helpers.getMaxAssistants(state) &&
        state.assistantStacks.some((st) => st.length > 0);
      // 원작: 서로 다른 조수 1명 고용 + 1명 업그레이드 (기존 실버 조수 먼저 업그레이드 후 신규 고용)
      if (hasSilver) {
        helpers.enqueue(state, { kind: 'upgrade_assistant', sourceLabel: def.nameKo });
      }
      if (canHire) {
        helpers.enqueue(state, { kind: 'hire_assistant', sourceLabel: def.nameKo });
      }
      if (!hasSilver && !canHire) {
        appendElLog(state, playerIndex, `[${def.nameKo}] 고용하거나 업그레이드할 조수가 없습니다.`, 'warn');
      }
      return true;
    }
    case 'el_guardians_lute': {
      helpers.drawCards(player, 1, state);
      const usedGuard = player.overcomeGuardians.find((g) => !g.noBoon && g.boonUsed);
      if (usedGuard) {
        usedGuard.boonUsed = false;
        appendElLog(
          state,
          playerIndex,
          `[${def.nameKo}] 수호자 [${GUARDIAN_MAP[usedGuard.defId]?.nameKo ?? usedGuard.defId}] 축복을 재준비했습니다!`,
          'good',
        );
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 재준비할 소진된 수호자 축복이 없습니다.`, 'info');
      }
      return true;
    }
    case 'el_cursed_idol':
      player.playArea.push({ uid: `fear-cursed-${state.logs.length}`, defId: 'fear' });
      helpers.enqueue(state, {
        kind: 'el_use_idol_effect_card',
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_guardians_fang':
      player.resources.coin += 1;
      player.resources.jewel += 1;
      if (Object.values(state.boardSites).some((s) => s.guardianId && s.occupants.includes(playerIndex))) {
        helpers.enqueue(state, {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          sourceLabel: def.nameKo,
        });
      }
      return true;
    case 'el_rod_of_division':
      helpers.drawCards(player, 2, state);
      if (player.hand.length > 0) {
        helpers.enqueue(state, {
          kind: 'discard_from_hand',
          count: 1,
          optional: true,
          sourceLabel: def.nameKo,
          thenReward: { coin: 1 },
          thenPendingChoice: {
            kind: 'exile_from_hand_or_play',
            count: 1,
            excludeCardUid: card.uid,
            sourceLabel: def.nameKo,
          },
        });
      }
      return true;
    case 'el_divine_riders':
      player.resources.tablet += 2;
      player.divineRidersThisRound = true;
      appendElLog(
        state,
        playerIndex,
        `[${def.nameKo}] 석판 +2! 이번 라운드 수호자 축복을 [업그레이드1+화살촉1]로 사용 가능합니다.`,
        'good',
      );
      return true;
    case 'el_pedestal': {
      const usedIdx = player.idolSlotsUsed.findIndex(Boolean);
      if (usedIdx !== -1 && player.idolsOnBoard > 0) {
        player.idolSlotsUsed[usedIdx] = false;
        player.idolsOnBoard -= 1;
        player.resources.coin += 3;
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 슬롯에 배치된 우상이 없습니다.`, 'warn');
      }
      return true;
    }
    case 'el_one_eyed_statue':
      if (player.resources.jewel >= 1) {
        player.resources.jewel -= 1;
        player.resources.tablet += 2;
        player.resources.arrowhead += 2;
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 보석 1개가 필요합니다.`, 'warn');
      }
      return true;
    case 'el_pathfinders_hat': {
      const canOpen = (s: ArnakGameState['boardSites'][string]) =>
        helpers.hasOpenWorkerSlot ? helpers.hasOpenWorkerSlot(s) : s.occupants.length < (s.maxOccupants ?? 1);
      const myBasics = Object.values(state.boardSites).filter(
        (s) => s.tier === 'basic' && s.occupants.includes(playerIndex),
      );
      const hasDest =
        myBasics.length > 0 &&
        Object.values(state.boardSites).some(
          (s) =>
            s.tier === 'basic' &&
            s.siteDefId !== null &&
            canOpen(s) &&
            (myBasics.length > 1 || s.slotId !== myBasics[0].slotId),
        );
      if (myBasics.length > 0 && hasDest) {
        helpers.enqueue(state, {
          kind: 'relocate_worker',
          fromAllowedTiers: ['basic'],
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          sourceLabel: def.nameKo,
        });
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 이동할 기본 캠프 탐험가 또는 빈 기본 캠프 슬롯이 없습니다.`, 'warn');
      }
      return true;
    }
    case 'el_ruby_candleholder':
      if (!fromMarketBuy && player.playArea.some((c) => c.uid === card.uid)) {
        helpers.enqueue(state, {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'ruby_exile_coin', labelKo: '카드 1장 추방 + 코인 1개' },
            { id: 'ruby_self_jewel', labelKo: '이 카드 자체 추방 → 보석 1개' },
          ],
          sourceCardUid: card.uid,
          sourceLabel: def.nameKo,
        });
      } else {
        player.resources.coin += 1;
        helpers.openExileExcluding(state, playerIndex, def.nameKo, card.uid);
      }
      return true;
    // 시작 카드들
    case 'el_start_falconry':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'fal_compass', labelKo: '⚡ 나침반 +1' },
          { id: 'fal_eagle', labelKo: '⚡ 매 1칸 전진' },
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_tracking':
    case 'el_start_scouting':
      player.resources.compass += 1;
      return true;
    case 'el_start_animal_bond': {
      const gCnt = player.overcomeGuardians.length;
      if (gCnt >= 3) {
        player.resources.coin += 1;
        if (player.leaderState) player.leaderState.eagleLevel = Math.min(4, (player.leaderState.eagleLevel ?? 0) + 1);
      } else if (gCnt >= 1) {
        helpers.openExileExcluding(state, playerIndex, def.nameKo, card.uid);
      } else {
        player.resources.coin += 1;
      }
      return true;
    }
    case 'el_start_hike':
      if ((ls?.snacksRemaining ?? 0) > 0) {
        helpers.enqueue(state, {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'hike_compass', labelKo: '⚡ 나침반 +1' },
            { id: 'hike_snack_basic', labelKo: '간식 1개 소모 → 기본 캠프 발동' },
          ],
          sourceLabel: def.nameKo,
        });
      } else {
        player.resources.compass += 1;
      }
      return true;
    case 'el_start_cartography':
      if ((ls?.snacksRemaining ?? 0) > 0) {
        helpers.enqueue(state, {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'cart_coin', labelKo: '⚡ 코인 +1' },
            { id: 'cart_snack_res', labelKo: '간식 1개 소모 → 석판 +1 · 나침반 +1' },
          ],
          sourceLabel: def.nameKo,
        });
      } else {
        player.resources.coin += 1;
      }
      return true;
    case 'el_start_arnakology':
      player.resources.compass += 1;
      if ((ls?.archiveArtifacts?.length ?? 0) > 0 && state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact')) {
        helpers.enqueue(state, {
          kind: 'el_swap_archive_artifact',
          sourceLabel: def.nameKo,
        });
      }
      return true;
    case 'el_start_preservation':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'pres_compass', labelKo: '⚡ 나침반 +1' },
          { id: 'pres_upgrade', labelKo: '⚡ 자원 1단계 업그레이드' },
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_linguistics': {
      const arc = ls?.archiveArtifacts?.length ?? 0;
      if (arc >= 2) {
        player.resources.compass += 1;
        player.resources.tablet += 1;
      } else if (arc >= 1) {
        player.resources.compass += 1;
      } else {
        player.resources.coin += 1;
      }
      return true;
    }
    case 'el_start_divine_guidance':
    case 'el_start_meditation':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'mys_base', labelKo: def.effectCode === 'el_start_meditation' ? '⚡ 코인 +1' : '⚡ 나침반 +1' },
          { id: 'mys_exile', labelKo: '⚡ 카드 1장 추방' },
          ...((player.leaderState?.ritualFearPile ?? 0) >= 2
            ? [{ id: 'mys_ritual', labelKo: '자체 추방 → 의식 발동' }]
            : []),
        ],
        sourceCardUid: card.uid,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_blindsight':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'mys_compass', labelKo: '⚡ 나침반 +1' },
          ...((player.leaderState?.ritualFearPile ?? 0) >= 2
            ? [{ id: 'mys_ritual', labelKo: '자체 추방 → 의식 발동' }]
            : []),
        ],
        sourceCardUid: card.uid,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_wordly_goods':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'mys_coin', labelKo: '⚡ 코인 +1' },
          { id: 'mys_draw', labelKo: '⚡ 카드 1장 드로우' },
          ...((player.leaderState?.ritualFearPile ?? 0) >= 2
            ? [{ id: 'mys_ritual', labelKo: '자체 추방 → 의식 발동' }]
            : []),
        ],
        sourceCardUid: card.uid,
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_research_notes':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'rn_compass', labelKo: '⚡ 나침반 +1' },
          ...(player.resources.coin >= 2 ? [{ id: 'rn_jewel', labelKo: '코인 2개 → 보석 1개' }] : []),
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_resourcefulness': {
      const allCards = [...player.deck, ...player.hand, ...player.playArea, ...player.discard];
      const itemCnt = allCards.filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'item').length;
      if (itemCnt >= 3 && player.assistants.some((a) => a.exhausted)) {
        helpers.grantBundle(state, playerIndex, { refreshAssistant: 1 }, def.nameKo);
      } else if (itemCnt >= 1) {
        player.resources.compass += 1;
      } else {
        player.resources.coin += 1;
      }
      return true;
    }
    case 'el_start_special_delivery':
      if (player.leaderState?.specialDeliveryUsedThisRound) {
        appendElLog(state, playerIndex, '[남작부인] 특급 배달은 이번 라운드에 이미 사용했습니다.', 'warn');
        return true;
      }
      if (player.leaderState) player.leaderState.specialDeliveryAvailable = true;
      appendElLog(state, playerIndex, '[남작부인] 특급 배달 활성화! 다음 구매 도구가 즉시 손으로 들어옵니다.', 'good');
      return true;
    case 'el_start_connections':
      player.resources.coin += 1;
      if (state.market.some((c, i) => i >= state.round && c && ALL_CARD_DEFS[c.defId]?.kind === 'item')) {
        helpers.enqueue(state, {
          kind: 'el_exile_market_card',
          kindFilter: 'item',
          optional: true,
          sourceLabel: def.nameKo,
        });
      }
      return true;
    case 'el_start_piloting':
      helpers.enqueue(state, {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 선택`,
        options: [
          { id: 'pilot_compass', labelKo: '⚡ 나침반 +1' },
          ...(player.resources.coin >= 1 ? [{ id: 'pilot_plane', labelKo: '코인 1개 → 비행기 아이콘 2개' }] : []),
        ],
        sourceLabel: def.nameKo,
      });
      return true;
    case 'el_start_transmission': {
      const placed = player.workersTotal - player.workersAvailable;
      if (placed >= 3) player.resources.tablet += 1;
      else if (placed >= 2) player.resources.compass += 1;
      else if (placed >= 1) player.resources.coin += 1;
      else appendElLog(state, playerIndex, '[무전 교신] 배치된 일꾼이 없어 효과가 없습니다.', 'warn');
      return true;
    }
    default:
      return false;
  }
}

/** 확장 조수 3종 효과 처리 (처리했으면 true 반환) */
export function applyElAssistantEffect(
  state: ArnakGameState,
  playerIndex: number,
  asstId: string,
  gold: boolean,
  choice: 'resource' | 'travel',
  grantBundle: (s: ArnakGameState, pIdx: number, bundle: Record<string, unknown>, label: string) => void,
): boolean {
  const player = state.players[playerIndex];
  if (asstId === 'el-asst-1') {
    if (gold) {
      player.playArea.push({ uid: `fear-elasst1-${state.logs.length}`, defId: 'fear' });
      player.resources.jewel += 1;
    } else if (choice === 'travel') {
      player.floatingTravel.push('boot', 'boot');
    } else {
      player.resources.coin += 1;
    }
    return true;
  }
  if (asstId === 'el-asst-2') {
    if (gold) player.resources.arrowhead += 1;
    else player.resources.compass += 1;
    return true;
  }
  if (asstId === 'el-asst-3') {
    if (gold) {
      player.resources.tablet += 1;
      grantBundle(state, playerIndex, { upgrade: 1 }, ASSISTANT_MAP[asstId]?.nameKo ?? '고문서학자');
    } else {
      const rank: Record<string, number> = { boot: 0, car: 1, ship: 1, plane: 2 };
      if (player.floatingTravel.length > 0) {
        let bestIdx = 0;
        for (let i = 1; i < player.floatingTravel.length; i += 1) {
          if ((rank[player.floatingTravel[i]] ?? 9) < (rank[player.floatingTravel[bestIdx]] ?? 9)) bestIdx = i;
        }
        player.floatingTravel.splice(bestIdx, 1);
        player.resources.coin += 1;
        player.resources.tablet += 1;
      } else if (player.hand.length > 0 || player.resources.coin >= 2) {
        const payChoice: PendingChoice = {
          kind: 'pay_boot_for_arrowhead',
          sourceLabel: ASSISTANT_MAP[asstId]?.nameKo ?? '고문서학자',
          rewardLabelKo: '코인 1개 + 석판 1개',
        };
        if (!state.pendingChoice) state.pendingChoice = payChoice;
        else state.pendingChoiceQueue = [...(state.pendingChoiceQueue ?? []), payChoice];
      }
    }
    return true;
  }
  return false;
}

/** 매사냥꾼/선장/신비주의자/탐험가/교수 등 공용 정상 단계 유틸 재수출 */
export { getTempleTopTier };
