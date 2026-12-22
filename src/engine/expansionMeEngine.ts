import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ALL_SITE_DEFS, ASSISTANT_MAP, GUARDIAN_MAP, getSiteSlotMeta } from '../data/arnakTiles';
import type {
  ArnakCardDef,
  ArnakGameState,
  LeaderState,
  PlayerState,
  ResourceBundle,
  TravelIcon,
} from '../types/arnak';
import { appendElLog } from './expansionElEngine';

/** 정비공 톱니바퀴 각도별 보상 (실물 mechanic-wheel.png 1:1 판독) */
export const MECHANIC_WHEEL_REWARDS: Record<
  0 | 1 | 2 | 3,
  { labelKo: string; coin?: number; compass?: number; travel?: TravelIcon }
> = {
  0: { labelKo: '배(⛵) 이동 아이콘 1', travel: 'ship' },
  1: { labelKo: '나침반 1개', compass: 1 },
  2: { labelKo: '자동차(🚙) 이동 아이콘 1', travel: 'car' },
  3: { labelKo: '코인 1개', coin: 1 },
};

/** 기자 신문 특종 기사 작성 시 단계별 보상 (실물 journalist.png 1:1 판독) */
export const JOURNALIST_ARTICLE_REWARDS: Array<{
  labelKo: string;
  bundle: ResourceBundle;
}> = [
  { labelKo: '코인 +1', bundle: { coin: 1 } },
  { labelKo: '나침반 +1', bundle: { compass: 1 } },
  { labelKo: '석판 +1', bundle: { tablet: 1 } },
  { labelKo: '카드 1드로우', bundle: { draw: 1 } },
  { labelKo: '화살촉 +1', bundle: { arrowhead: 1 } },
  { labelKo: '코인 +1 · 나침반 +1', bundle: { coin: 1, compass: 1 } },
];

/** 기자 신문판 4칸 선택 배치 보상 (원하는 칸에 특종 기사 작성 가능) */
export const JOURNALIST_NEWSPAPER_SLOTS: Array<{
  index: number;
  titleKo: string;
  labelKo: string;
  bundle: ResourceBundle;
}> = [
  { index: 0, titleKo: '1면 헤드라인', labelKo: '코인 +2 · 1드로우', bundle: { coin: 2, draw: 1 } },
  { index: 1, titleKo: '2면 탐사 보도', labelKo: '나침반 +2 · 석판 +1', bundle: { compass: 2, tablet: 1 } },
  { index: 2, titleKo: '3면 유물 칼럼', labelKo: '화살촉 +1 · 석판 +1', bundle: { arrowhead: 1, tablet: 1 } },
  { index: 3, titleKo: '4면 특집호', labelKo: '보석 +1 · 나침반 +1', bundle: { jewel: 1, compass: 1 } },
];

/** 정비공 황금 톱니 장착 각도별 추가 보너스 */
export const MECHANIC_COG_BONUSES: Record<0 | 1 | 2 | 3, { labelKo: string; bundle: ResourceBundle }> = {
  0: { labelKo: '+코인 1', bundle: { coin: 1 } },
  1: { labelKo: '+나침반 1', bundle: { compass: 1 } },
  2: { labelKo: '+석판 1', bundle: { tablet: 1 } },
  3: { labelKo: '+코인 1', bundle: { coin: 1 } },
};

export function initMeLeaderState(leaderId: string): LeaderState | undefined {
  if (leaderId === 'journalist') {
    return {
      articlesWritten: 0,
      articlesRemaining: 4,
      newspaperTierUnlocked: 0,
      newspaperSlotsFilled: [false, false, false, false],
    };
  }
  if (leaderId === 'mechanic') {
    return {
      wheelAngle: 0,
      wheelRotatedThisRound: false,
      wheelBonusUsedThisRound: false,
      cogTokens: 1,
      unplacedCogs: 1,
      wheelCogSlots: [false, false, false, false],
      cogBonusCollectedRounds: [1],
    };
  }
  return undefined;
}

export function applyMeLeaderRoundStart(state: ArnakGameState, p: PlayerState): boolean {
  if (p.leaderId === 'mechanic') {
    p.leaderState ??= initMeLeaderState('mechanic');
    const ls = p.leaderState!;
    ls.wheelRotatedThisRound = false;
    ls.wheelBonusUsedThisRound = false;
    ls.cogBonusCollectedRounds ??= [1];
    ls.wheelCogSlots ??= [false, false, false, false];
    ls.unplacedCogs ??= 0;
    // 실물 보드 하단 I / III / V 라운드에 황금 톱니 지급
    if (
      (state.round === 3 || state.round === 5) &&
      !ls.cogBonusCollectedRounds.includes(state.round)
    ) {
      ls.cogBonusCollectedRounds.push(state.round);
      ls.cogTokens = (ls.cogTokens ?? 1) + 1;
      ls.unplacedCogs = (ls.unplacedCogs ?? 0) + 1;
      appendElLog(
        state,
        p.index,
        `[정비공] ${state.round}라운드 황금 톱니 획득! (현재 ${ls.cogTokens}개 · 원판 미장착 ${ls.unplacedCogs}개)`,
        'good',
      );
    }
    return true;
  }
  if (p.leaderId === 'journalist') {
    p.leaderState ??= initMeLeaderState('journalist');
    p.leaderState!.newspaperSlotsFilled ??= [false, false, false, false];
    return true;
  }
  return false;
}

/** 정비공 톱니바퀴 원판 회전 + 보상 수령 (해당 각도 칸에 황금 톱니 장착 시 추가 보너스!) */
export function executeRotateMechanicWheel(
  state: ArnakGameState,
  playerIndex: number,
  isGold: boolean,
  sourceLabel = '정비공 톱니바퀴',
): void {
  const player = state.players[playerIndex];
  player.leaderState ??= initMeLeaderState('mechanic');
  const ls = player.leaderState!;
  ls.wheelCogSlots ??= [false, false, false, false];
  const angle = (ls.wheelAngle ?? 0) as 0 | 1 | 2 | 3;
  const reward = MECHANIC_WHEEL_REWARDS[angle];
  if (reward.coin) player.resources.coin += reward.coin;
  if (reward.compass) player.resources.compass += reward.compass;
  if (reward.travel) player.floatingTravel.push(reward.travel);
  let extraLog = '';
  if (ls.wheelCogSlots[angle]) {
    const cb = MECHANIC_COG_BONUSES[angle];
    if (cb.bundle.coin) player.resources.coin += cb.bundle.coin;
    if (cb.bundle.compass) player.resources.compass += cb.bundle.compass;
    if (cb.bundle.tablet) player.resources.tablet += cb.bundle.tablet;
    extraLog += ` · 장착 톱니(${cb.labelKo})`;
  }
  if (isGold) {
    player.resources.coin += 1;
    extraLog += ' · 황금(+코인1)';
  }
  ls.wheelAngle = (((angle + 1) % 4) as 0 | 1 | 2 | 3);
  ls.wheelRotatedThisRound = true;
  appendElLog(
    state,
    playerIndex,
    `[${sourceLabel}] ${isGold ? '황금 회전' : '실버 회전'}: ${reward.labelKo}${extraLog} (다음 각도: ${MECHANIC_WHEEL_REWARDS[ls.wheelAngle].labelKo})`,
    'good',
  );
}

/** 기자 특종 기사 작성 (신문판 4칸 중 선택 배치 · 미지정 시 첫 빈 칸 자동 선택) */
export function executeWriteJournalistArticle(
  state: ArnakGameState,
  playerIndex: number,
  grantFn: (s: ArnakGameState, pIdx: number, bundle: ResourceBundle, label: string) => void,
  sourceLabel = '기자 특종 기사',
  slotIdx?: number,
): void {
  const player = state.players[playerIndex];
  player.leaderState ??= initMeLeaderState('journalist');
  const ls = player.leaderState!;
  ls.newspaperSlotsFilled ??= [false, false, false, false];
  const idx = ls.articlesWritten ?? 0;
  ls.articlesWritten = idx + 1;
  if ((ls.articlesRemaining ?? 0) > 0) {
    ls.articlesRemaining = (ls.articlesRemaining ?? 1) - 1;
  }

  let targetSlot = -1;
  if (slotIdx !== undefined && slotIdx >= 0 && slotIdx < 4 && !ls.newspaperSlotsFilled[slotIdx]) {
    targetSlot = slotIdx;
  } else {
    targetSlot = ls.newspaperSlotsFilled.findIndex((f) => !f);
  }

  if (targetSlot !== -1) {
    ls.newspaperSlotsFilled[targetSlot] = true;
    ls.newspaperTierUnlocked = ls.newspaperSlotsFilled.filter(Boolean).length;
    const slotDef = JOURNALIST_NEWSPAPER_SLOTS[targetSlot];
    grantFn(state, playerIndex, slotDef.bundle, `${sourceLabel} (${slotDef.titleKo})`);
    appendElLog(
      state,
      playerIndex,
      `[${sourceLabel}] ${slotDef.titleKo} 게재! (${slotDef.labelKo} · 총 ${ls.articlesWritten}건)`,
      'vp',
    );
  } else {
    const tierDef =
      JOURNALIST_ARTICLE_REWARDS[Math.min(idx, JOURNALIST_ARTICLE_REWARDS.length - 1)];
    grantFn(state, playerIndex, tierDef.bundle, sourceLabel);
    appendElLog(
      state,
      playerIndex,
      `[${sourceLabel}] 특종 기사 #${ls.articlesWritten} 작성! (${tierDef.labelKo})`,
      'vp',
    );
  }
}

/** 실종된 탐험대(ME) + 뒤틀린 길(TP) 조수 12종 효과 처리 */
export function applyMeOrTpAssistantEffect(
  state: ArnakGameState,
  playerIndex: number,
  assistantDefId: string,
  gold: boolean,
  choice: 'resource' | 'travel' | undefined,
  grantFn: (s: ArnakGameState, pIdx: number, bundle: ResourceBundle, label: string) => void,
  enqueueFn?: (s: ArnakGameState, choice: NonNullable<ArnakGameState['pendingChoice']>) => void,
): boolean {
  const pushChoice = (c: NonNullable<ArnakGameState['pendingChoice']>) => {
    if (enqueueFn) enqueueFn(state, c);
    else if (!state.pendingChoice) state.pendingChoice = c;
    else state.pendingChoiceQueue = [...(state.pendingChoiceQueue ?? []), c];
  };
  const player = state.players[playerIndex];
  const def = ASSISTANT_MAP[assistantDefId];
  const label = def?.nameKo ?? assistantDefId;

  switch (assistantDefId) {
    // === ME 조수 4종 ===
    case 'me-asst-1': // 측량 기사: 실버(석판1 or 차1) / 골드(나침반1 + 차1)
      if (gold) {
        player.resources.compass += 1;
        player.floatingTravel.push('car');
      } else if (choice === 'travel') {
        player.floatingTravel.push('car');
      } else {
        player.resources.tablet += 1;
      }
      return true;
    case 'me-asst-2': // 호랑이 조련사: 실버(나침반1) / 골드(코인1 + 내 수호자 이동)
      if (gold) {
        player.resources.coin += 1;
        const hasMyGuard = Object.values(state.boardSites).some(
          (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
        );
        if (hasMyGuard) {
          pushChoice({
            kind: 'move_guardian_and_activate',
            rewardOverride: {},
            sourceLabel: label,
          });
        }
      } else {
        player.resources.compass += 1;
      }
      return true;
    case 'me-asst-3': // 노련한 항해사: 실버(업그레이드1 or 배1) / 골드(나침반1 + 배1)
      if (gold) {
        player.resources.compass += 1;
        player.floatingTravel.push('ship');
      } else if (choice === 'travel') {
        player.floatingTravel.push('ship');
      } else {
        grantFn(state, playerIndex, { upgrade: 1 }, label);
      }
      return true;
    case 'me-asst-4': // 강철 인부: 실버(추방1) / 골드(1드로우)
      if (gold) {
        grantFn(state, playerIndex, { draw: 1 }, label);
      } else {
        grantFn(state, playerIndex, { exile: 1 }, label);
      }
      return true;

    // === TP 조수 8종 ===
    case 'tp-asst-1': // 귀족 감정사: 실버(업그레이드1) / 골드(석판2)
      if (gold) player.resources.tablet += 2;
      else grantFn(state, playerIndex, { upgrade: 1 }, label);
      return true;
    case 'tp-asst-2': // 여성 드라이버: 실버(코인1 or 차1) / 골드(나침반2 or 차2)
      if (choice === 'travel') {
        if (gold) player.floatingTravel.push('car', 'car');
        else player.floatingTravel.push('car');
      } else {
        if (gold) player.resources.compass += 2;
        else player.resources.coin += 1;
      }
      return true;
    case 'tp-asst-3': // 노장 정찰대장: 실버(나침반1) / 골드(1드로우)
      if (gold) grantFn(state, playerIndex, { draw: 1 }, label);
      else player.resources.compass += 1;
      return true;
    case 'tp-asst-4': // 암벽 등반가: 실버(나침반1 or 신발1) / 골드(신발1 -> 보석1)
      if (gold) {
        if (player.floatingTravel.length > 0) {
          const rank: Record<string, number> = { boot: 0, car: 1, ship: 1, plane: 2 };
          let bestIdx = 0;
          for (let i = 1; i < player.floatingTravel.length; i += 1) {
            if ((rank[player.floatingTravel[i]] ?? 9) < (rank[player.floatingTravel[bestIdx]] ?? 9)) bestIdx = i;
          }
          player.floatingTravel.splice(bestIdx, 1);
          player.resources.jewel += 1;
        } else if (player.hand.length > 0 || player.resources.coin >= 2) {
          pushChoice({
            kind: 'pay_boot_for_arrowhead',
            sourceLabel: label,
            rewardLabelKo: '보석 1개',
          });
        } else {
          appendElLog(state, playerIndex, `[${label}] 신발 1을 지불할 수단이 없습니다.`, 'warn');
        }
      } else if (choice === 'travel') {
        player.floatingTravel.push('boot');
      } else {
        player.resources.compass += 1;
      }
      return true;
    case 'tp-asst-5': // 현장 사진작가: 실버(석판1) / 골드(화살촉1)
      if (gold) player.resources.arrowhead += 1;
      else player.resources.tablet += 1;
      return true;
    case 'tp-asst-6': // 뱀 조련사: 실버(공포1 + 화살촉1) / 골드(추방1 + 석판1)
      if (gold) {
        player.resources.tablet += 1;
        grantFn(state, playerIndex, { exile: 1 }, label);
      } else {
        grantFn(state, playerIndex, { fear: 1, arrowhead: 1 }, label);
      }
      return true;
    case 'tp-asst-7': // 낙하산 대원: 실버(코인1 or 신발1) / 골드(나침반1 + 비행기1)
      if (gold) {
        player.resources.compass += 1;
        player.floatingTravel.push('plane');
      } else if (choice === 'travel') {
        player.floatingTravel.push('boot');
      } else {
        player.resources.coin += 1;
      }
      return true;
    case 'tp-asst-8': // 급류 뱃사공: 실버(코인1 or 배1) / 골드(나침반2 or 배2)
      if (choice === 'travel') {
        if (gold) player.floatingTravel.push('ship', 'ship');
        else player.floatingTravel.push('ship');
      } else {
        if (gold) player.resources.compass += 2;
        else player.resources.coin += 1;
      }
      return true;
    default:
      return false;
  }
}

/** ME/Promo 카드 사전 검증 */
export function validateMePlayCard(
  state: ArnakGameState,
  playerIndex: number,
  def: ArnakCardDef,
  fromHand: boolean,
): string | null {
  const player = state.players[playerIndex];
  if (def.effectCode === 'me_repaired_plane' || def.effectCode === 'promo_rat') {
    const hasPlaced = Object.values(state.boardSites).some(
      (s) =>
        s.occupants.includes(playerIndex) &&
        (def.effectCode !== 'promo_rat' || s.tier === 'basic'),
    );
    if (!hasPlaced) {
      return `[${def.nameKo}] 회수할 ${def.effectCode === 'promo_rat' ? '기본 캠프 ' : ''}탐험가가 없습니다.`;
    }
  }
  if (def.effectCode === 'me_thoughtful_gift' && fromHand && player.hand.length < 2) {
    return `[${def.nameKo}] 버릴 다른 손패 카드가 없습니다.`;
  }
  if (def.effectCode === 'me_confused_compass') {
    const hasEmptyBasic = Object.values(state.boardSites).some(
      (s) => s.tier === 'basic' && s.occupants.length < (s.maxOccupants ?? 1),
    );
    if (player.workersAvailable < 1 || !hasEmptyBasic || state.siteL1Deck.length === 0) {
      return `[${def.nameKo}] 배치할 탐험가·빈 기본 캠프·I단계 더미가 필요합니다.`;
    }
  }
  if (def.effectCode === 'me_walking_stick') {
    const hasEmptyBasic = Object.values(state.boardSites).some(
      (s) => s.tier === 'basic' && s.occupants.length < (s.maxOccupants ?? 1),
    );
    if (player.workersAvailable < 1 || !hasEmptyBasic) {
      return `[${def.nameKo}] 배치할 탐험가와 빈 기본 캠프가 필요합니다.`;
    }
  }
  if (def.effectCode === 'me_well_bucket' && player.deck.length === 0) {
    return `[${def.nameKo}] 덱에 남은 카드가 없어 사용할 수 없습니다.`;
  }
  if (def.effectCode === 'me_radio_transceiver' && !state.assistantStacks.some((st) => st.length > 0)) {
    return `[${def.nameKo}] 공급처에 남은 조수가 없습니다.`;
  }
  if (def.effectCode === 'me_kutils_diary' && player.bookTier < 1) {
    return `[${def.nameKo}] 노트북이 1단계 이상일 때 사용할 수 있습니다.`;
  }
  if (def.effectCode === 'me_wicker_cart' && player.overcomeGuardians.length === 0) {
    return `[${def.nameKo}] 극복한 수호자가 없습니다.`;
  }
  if (def.effectCode === 'me_peculiar_egg' && fromHand) {
    const hasGuard = Object.values(state.boardSites).some(
      (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
    );
    if (!hasGuard) {
      return `[${def.nameKo}] 내 탐험가가 점유 중인 곳에 수호자가 없습니다.`;
    }
  }
  if (def.effectCode === 'promo_alicorn') {
    if (player.resources.coin < 1) {
      return `[${def.nameKo}] 코인 1개가 필요합니다.`;
    }
    const hasGuard = Object.values(state.boardSites).some(
      (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
    );
    if (!hasGuard) {
      return `[${def.nameKo}] 내 탐험가가 있는 곳에 수호자가 없습니다.`;
    }
  }
  return null;
}

/** 자체 추방 유틸 */
function exileCardFromPlay(state: ArnakGameState, playerIndex: number, cardUid: string): void {
  const player = state.players[playerIndex];
  const idx = player.playArea.findIndex((c) => c.uid === cardUid);
  if (idx !== -1) {
    const [removed] = player.playArea.splice(idx, 1);
    state.exilePile.push(removed);
    player.exiledCount += 1;
  }
}

/** ME + Promo 카드 46장 효과 실행 */
export function applyMeCardEffect(
  state: ArnakGameState,
  playerIndex: number,
  cardUid: string,
  def: ArnakCardDef,
  grantFn: (s: ArnakGameState, pIdx: number, bundle: ResourceBundle, label: string) => void,
  drawFn: (p: PlayerState, n: number, s?: ArnakGameState) => void,
  fromMarketBuy: boolean,
  applyAssistantFn?: (
    s: ArnakGameState,
    pIdx: number,
    assistantDefId: string,
    gold: boolean,
    choice?: 'resource' | 'travel',
  ) => void,
): boolean {
  const player = state.players[playerIndex];
  const pushChoice = (choice: import('../types/arnak').PendingChoice) => {
    if (!state.pendingChoice) state.pendingChoice = choice;
    else state.pendingChoiceQueue = [...(state.pendingChoiceQueue ?? []), choice];
  };

  switch (def.effectCode) {
    // === 시작 카드 (정비공 / 기자) ===
    case 'me_start_auto_mechanics':
    case 'me_start_marine_mechanics':
      executeRotateMechanicWheel(state, playerIndex, true, def.nameKo);
      return true;
    case 'me_start_tinkering': {
      const cogs = player.leaderState?.cogTokens ?? 1;
      if (cogs >= 1) player.resources.coin += 1;
      if (cogs >= 2) executeRotateMechanicWheel(state, playerIndex, false, def.nameKo);
      if (cogs >= 3) executeRotateMechanicWheel(state, playerIndex, true, def.nameKo);
      return true;
    }
    case 'me_start_teamwork':
      executeRotateMechanicWheel(state, playerIndex, false, def.nameKo);
      if (player.assistants.length >= 2 && !fromMarketBuy) {
        pushChoice({
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'me_teamwork_keep', labelKo: '실버 회전만 유지 (카드 보존)' },
            { id: 'me_teamwork_exile', labelKo: '자체 추방 → 황금 톱니 +1' },
          ],
          sourceLabel: def.nameKo,
        });
      }
      return true;
    case 'me_start_investigation':
      player.resources.compass += 1;
      if (
        !fromMarketBuy &&
        (player.floatingTravel.includes('plane') || player.resources.coin >= 2) &&
        (player.leaderState?.articlesRemaining ?? 0) > 0
      ) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'me_invest_compass_only', labelKo: '나침반 +1만 유지' },
            { id: 'me_invest_write', labelKo: '비행기 1 / 코인 2 지불 → 특종 기사 작성' },
          ],
          sourceLabel: def.nameKo,
        };
      }
      return true;
    case 'me_start_reporting': {
      const written = player.leaderState?.articlesWritten ?? 0;
      player.resources.coin += 1;
      if (written >= 2) player.resources.tablet += 1;
      if (written >= 5) player.resources.coin += 1;
      return true;
    }
    case 'me_start_interview':
      player.resources.coin += 1;
      // 가장 앞 비어있지 않은 조수 더미 맨 위를 맨 아래로 순환
      for (const st of state.assistantStacks) {
        if (st.length >= 2) {
          st.push(st.shift()!);
          appendElLog(state, playerIndex, `[${def.nameKo}] 공급처 조수 1명을 더미 맨 아래로 보냈습니다.`, 'info');
          break;
        }
      }
      return true;

    // === ME 도구 21장 ===
    case 'me_cursed_coin': {
      player.resources.coin += 2;
      const hasFear = player.playArea.some((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear');
      if (hasFear && !fromMarketBuy) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 선택`,
          options: [
            { id: 'me_cursed_coin_skip', labelKo: '코인 +2만 유지' },
            { id: 'me_cursed_coin_take_fear', labelKo: '플레이 영역 공포 1장 손으로 회수' },
          ],
          sourceLabel: def.nameKo,
        };
      }
      return true;
    }
    case 'me_well_bucket':
      if (player.deck.length > 0) {
        player.hand.push(player.deck.pop()!);
        appendElLog(state, playerIndex, `[${def.nameKo}] 덱 맨 아래 카드 1장을 드로우했습니다.`, 'good');
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 덱이 비어 있어 드로우할 수 없습니다.`, 'warn');
      }
      return true;
    case 'me_confused_compass':
      if (player.workersAvailable > 0 && state.siteL1Deck.length > 0) {
        state.pendingChoice = {
          kind: 'activate_site_free',
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          times: 1,
          placeWorkerFree: true,
          insteadActivateL1Bottom: true,
          sourceLabel: def.nameKo,
        };
      }
      return true;
    case 'me_improvised_weapon':
      state.pendingChoice = {
        kind: 'choose_binary_option',
        titleKo: `${def.nameKo} 효과 선택`,
        options: [
          { id: 'me_improv_exile2', labelKo: '카드 최대 2장 추방' },
          { id: 'me_improv_arrow', labelKo: '자체 추방 → 화살촉 +1' },
        ],
        sourceCardUid: cardUid,
        sourceLabel: def.nameKo,
      };
      return true;
    case 'me_thoughtful_gift':
      exileCardFromPlay(state, playerIndex, cardUid);
      if (player.hand.length > 0) {
        state.pendingChoice = {
          kind: 'discard_from_hand',
          count: 1,
          optional: false,
          sourceLabel: def.nameKo,
          thenPendingChoice: {
            kind: 'buy_with_discount',
            cardKind: 'item',
            discount: 99,
            includeDeckTop: true,
            toHand: true,
            sourceLabel: def.nameKo,
          },
        };
      }
      return true;
    case 'me_soda_pop':
      exileCardFromPlay(state, playerIndex, cardUid);
      player.resources.compass += 1;
      if (player.deck.length > 0) {
        player.hand.push(player.deck.pop()!);
      }
      return true;
    case 'me_dinghy': {
      player.resources.compass += 1;
      const hasShipSite = Object.values(state.boardSites).some((s) => {
        if (!s.occupants.includes(playerIndex) || s.tier === 'basic') return false;
        const cost = getSiteSlotMeta(state.boardId, s.slotId)?.travelCost ?? (s.siteDefId ? ALL_SITE_DEFS[s.siteDefId]?.travelCost : undefined) ?? [];
        return cost.includes('ship');
      });
      if (hasShipSite) player.resources.compass += 1;
      return true;
    }
    case 'me_map_to_temple':
      exileCardFromPlay(state, playerIndex, cardUid);
      player.resources.compass += 2;
      drawFn(player, 1, state);
      return true;
    case 'me_calming_extract': {
      const hasGuard = Object.values(state.boardSites).some(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (hasGuard) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_calming_discard_exile', labelKo: '손패 1장 버리기 + 카드 1장 추방' },
            { id: 'me_calming_overcome', labelKo: '자체 추방 → 내 점유지 수호자 1 극복' },
          ],
          sourceCardUid: cardUid,
          sourceLabel: def.nameKo,
        };
      } else if (player.hand.length > 0) {
        state.pendingChoice = {
          kind: 'discard_from_hand',
          count: 1,
          optional: true,
          sourceLabel: def.nameKo,
          thenPendingChoice: {
            kind: 'exile_from_hand_or_play',
            count: 1,
            excludeCardUid: cardUid,
            sourceLabel: def.nameKo,
          },
        };
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 버릴 손패가 없습니다.`, 'warn');
      }
      return true;
    }
    case 'me_notes_on_guardians': {
      const onBoard = Object.values(state.boardSites).filter(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      ).length;
      const gain = Math.min(3, onBoard + player.overcomeGuardians.length);
      player.resources.tablet += gain;
      appendElLog(state, playerIndex, `[${def.nameKo}] 수호자 ${gain}마리 확인 → 석판 +${gain}`, 'good');
      return true;
    }
    case 'me_flare_gun':
      exileCardFromPlay(state, playerIndex, cardUid);
      player.resources.compass += 1;
      player.floatingTravel.push('plane');
      grantFn(state, playerIndex, { exile: 1 }, def.nameKo);
      return true;
    case 'me_radio_transceiver':
      if (state.assistantStacks.some((st) => st.length > 0)) {
        state.pendingChoice = {
          kind: 'use_supply_assistant',
          gold: false,
          moveToBottom: true,
          sourceLabel: def.nameKo,
        };
      }
      return true;
    case 'me_kutils_diary': {
      const bTier = player.bookTier;
      if (bTier >= 1) drawFn(player, 1, state);
      if (bTier >= 3) grantFn(state, playerIndex, { exile: 1 }, def.nameKo);
      if (bTier >= 5) player.resources.compass += 1;
      return true;
    }
    case 'me_motorcycle': {
      player.resources.compass += 1;
      const hasCarSite = Object.values(state.boardSites).some((s) => {
        if (!s.occupants.includes(playerIndex) || s.tier === 'basic') return false;
        const cost = getSiteSlotMeta(state.boardId, s.slotId)?.travelCost ?? (s.siteDefId ? ALL_SITE_DEFS[s.siteDefId]?.travelCost : undefined) ?? [];
        return cost.includes('car');
      });
      if (hasCarSite) player.resources.compass += 1;
      return true;
    }
    case 'me_saddle': {
      const hasGuard = Object.values(state.boardSites).some(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (hasGuard) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_saddle_discard_exile', labelKo: '손패 1장 버리기 + 카드 1장 추방' },
            { id: 'me_saddle_guardian_compass', labelKo: '내 수호자 이동 → 나침반 +3' },
          ],
          sourceCardUid: cardUid,
          sourceLabel: def.nameKo,
        };
      } else if (player.hand.length > 0) {
        state.pendingChoice = {
          kind: 'discard_from_hand',
          count: 1,
          optional: true,
          sourceLabel: def.nameKo,
          thenPendingChoice: {
            kind: 'exile_from_hand_or_play',
            count: 1,
            excludeCardUid: cardUid,
            sourceLabel: def.nameKo,
          },
        };
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 버릴 손패가 없습니다.`, 'warn');
      }
      return true;
    }
    case 'me_wicker_cart': {
      const gCount = player.overcomeGuardians.length;
      if (gCount >= 1) player.resources.coin += 1;
      if (gCount >= 2) player.resources.compass += 1;
      if (gCount >= 3) grantFn(state, playerIndex, { exile: 1 }, def.nameKo);
      return true;
    }
    case 'me_spectacles':
      player.resources.compass += 1;
      player.resources.tablet += 1;
      player.buyExiledArtifactsThisRound = true;
      return true;
    case 'me_repaired_plane':
      state.pendingChoice = {
        kind: 'recall_worker',
        sourceLabel: def.nameKo,
      };
      return true;
    case 'me_miners_helmet':
      player.resources.coin += 1;
      player.resources.compass += 1;
      player.ignoreFearSiteEffectsThisRound = true;
      return true;
    case 'me_jewelers_loupe':
      player.jewelersLoupeStored = (player.jewelersLoupeStored ?? 0) + 1;
      appendElLog(state, playerIndex, `[${def.nameKo}] 돋보기 위에 보석 1개를 저장했습니다.`, 'good');
      return true;
    case 'me_walking_stick':
      state.pendingDigDiscount = {
        travelDiscount: ['boot'],
        compassDiscount: 0,
        basicOnly: true,
        adjacentBasicAfter: true,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      return true;

    // === ME 유물 13장 ===
    case 'me_owl_idol': {
      const filledSlots = player.idolSlotsUsed.filter(Boolean).length;
      const canUpgrade = player.resources.tablet >= 1 || player.resources.arrowhead >= 1;
      if (filledSlots >= 1 && canUpgrade) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_owl_tablets', labelKo: '석판 3개 획득' },
            { id: 'me_owl_upgrades', labelKo: `우상 슬롯(${filledSlots}개)만큼 자원 업그레이드` },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.tablet += 3;
      }
      return true;
    }
    case 'me_tale_of_origin':
      player.resources.jewel += 1;
      player.guardianBoonAsTabletThisRound = true;
      return true;
    case 'me_mantle_of_dusk':
      if (player.hand.length === 0) drawFn(player, 2, state);
      else player.resources.jewel += 1;
      return true;
    case 'me_dark_statuette': {
      const nonFears = player.deck.filter((c) => ALL_CARD_DEFS[c.defId]?.kind !== 'fear');
      const fears = player.deck.filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear');
      player.discard.push(...fears);
      const keep = nonFears.splice(0, 2);
      player.hand.push(...keep);
      player.deck = nonFears;
      appendElLog(
        state,
        playerIndex,
        `[${def.nameKo}] 덱에서 공포 ${fears.length}장 제거 · 카드 ${keep.length}장 손으로 확보`,
        'good',
      );
      return true;
    }
    case 'me_sacred_branch': {
      const guarded = Object.values(state.boardSites).find(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      const gDef = guarded?.guardianId ? GUARDIAN_MAP[guarded.guardianId] : null;
      if (gDef) {
        if (gDef.overcomeCost.resources) {
          grantFn(state, playerIndex, gDef.overcomeCost.resources, def.nameKo);
        }
        const travelCnt = gDef.overcomeCost.travel?.length ?? 0;
        const discardCnt = gDef.overcomeCost.discard ?? 0;
        if (travelCnt > 0) player.resources.compass += travelCnt;
        if (discardCnt > 0) drawFn(player, discardCnt, state);
      } else {
        player.resources.compass += 1;
      }
      return true;
    }
    case 'me_magnetic_ore': {
      player.resources.arrowhead += 1;
      const swaps = Math.min(3, player.resources.coin);
      if (swaps > 0) {
        player.resources.coin -= swaps;
        player.resources.compass += swaps;
        appendElLog(state, playerIndex, `[${def.nameKo}] 코인 ${swaps}개 → 나침반 ${swaps}개 교환`, 'good');
      }
      return true;
    }
    case 'me_guardians_blessing': {
      const hasUnspent = player.overcomeGuardians.some((g) => !g.noBoon && !g.boonUsed);
      if (hasUnspent) {
        player.resources.jewel += 1;
      } else {
        player.resources.arrowhead += 1;
        const spent = player.overcomeGuardians.find((g) => !g.noBoon && g.boonUsed);
        if (spent) spent.boonUsed = false;
      }
      return true;
    }
    case 'me_stone_calendar':
      state.pendingChoice = {
        kind: 'activate_site_free',
        allowedTiers: ['basic'],
        mustBeEmpty: false,
        times: 1,
        sourceLabel: def.nameKo,
      };
      state.pendingChoiceQueue = [
        ...(state.pendingChoiceQueue ?? []),
        {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} · 즉시 패스 여부`,
          options: [
            { id: 'me_stone_calendar_stay', labelKo: '계속 진행 (패스 안 함)' },
            { id: 'me_stone_calendar_pass', labelKo: '즉시 패스 → 다음 라운드 +1장 드로우' },
          ],
          sourceLabel: def.nameKo,
        },
      ];
      return true;
    case 'me_stone_feather':
      player.stoneFeatherStored = (player.stoneFeatherStored ?? 0) + 1;
      appendElLog(state, playerIndex, `[${def.nameKo}] 노트북 위에 드로우1+석판1 보상을 보관했습니다.`, 'good');
      return true;
    case 'me_scepter_of_karkal':
      if (
        !fromMarketBuy &&
        (state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact') ||
          state.artifactDeck.length > 0)
      ) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_karkal_arrow', labelKo: '화살촉 +1 획득' },
            { id: 'me_karkal_exile_art', labelKo: '자체 추방 → 무료 유물 1장 획득' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.arrowhead += 1;
      }
      return true;
    case 'me_guardian_hatchling': {
      const guardedL1 = Object.values(state.boardSites).filter(
        (s) => s.tier === 'level1' && s.guardianId !== null && s.siteDefId !== null,
      );
      if (guardedL1.length > 0) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_hatchling_compass', labelKo: '나침반 +2 획득' },
            { id: 'me_hatchling_site', labelKo: '수호자가 있는 I단계 발굴지 1곳 발동' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.compass += 2;
      }
      return true;
    }
    case 'me_gong_of_awakening': {
      if (!fromMarketBuy && player.overcomeGuardians.some((g) => g.boonUsed)) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'me_gong_coins', labelKo: '코인 +2 획득' },
            { id: 'me_gong_refresh', labelKo: '수호자 축복 최대 3개 재준비' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.coin += 2;
      }
      return true;
    }
    case 'me_peculiar_egg':
      if (!fromMarketBuy) {
        const hasGuard = Object.values(state.boardSites).some(
          (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
        );
        if (hasGuard) {
          exileCardFromPlay(state, playerIndex, cardUid);
          player.resources.coin += 1;
          state.pendingChoice = {
            kind: 'overcome_guardian_free',
            requireUnoccupiedByOthers: false,
            requireMyOccupied: true,
            mandatory: true,
            sourceLabel: def.nameKo,
          };
        }
      }
      return true;

    // === 프로모 1·2 카드 4장 ===
    case 'promo_saxophone': {
      let used = 0;
      for (const st of state.assistantStacks) {
        if (st.length > 0 && used < 3) {
          const topId = st[0];
          if (applyAssistantFn) {
            applyAssistantFn(state, playerIndex, topId, false, 'resource');
          } else if (!applyMeOrTpAssistantEffect(state, playerIndex, topId, false, 'resource', grantFn)) {
            player.resources.coin += 1;
          }
          used += 1;
        }
      }
      appendElLog(state, playerIndex, `[${def.nameKo}] 공급처 조수 ${used}명의 실버 효과를 사용했습니다.`, 'good');
      return true;
    }
    case 'promo_rat':
      state.pendingChoice = {
        kind: 'recall_worker',
        allowedTiers: ['basic'],
        sourceLabel: def.nameKo,
      };
      return true;
    case 'promo_soothsayers_runes': {
      const hasCopyable = player.deck.some((c) => {
        const d = ALL_CARD_DEFS[c.defId];
        return d && d.kind !== 'fear' && d.effectCode !== 'promo_soothsayers_runes';
      });
      if (hasCopyable) {
        state.pendingChoice = {
          kind: 'promo_copy_deck_card',
          sourceLabel: def.nameKo,
        };
      } else {
        appendElLog(state, playerIndex, `[${def.nameKo}] 덱에 복사할 수 있는 카드가 없습니다.`, 'warn');
      }
      return true;
    }
    case 'promo_alicorn': {
      const myGuarded = Object.values(state.boardSites).filter(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (myGuarded.length === 0) {
        appendElLog(state, playerIndex, `[${def.nameKo}] 내 점유지에 수호자가 없어 코인을 지불하지 않았습니다.`, 'warn');
        return true;
      }
      if (player.resources.coin >= 1) {
        player.resources.coin -= 1;
        if (myGuarded.length === 1) {
          const target = myGuarded[0];
          const gId = target.guardianId!;
          const gName = GUARDIAN_MAP[gId]?.nameKo ?? '수호자';
          target.guardianId = null;
          player.overcomeGuardians.push({ defId: gId, boonUsed: true, noBoon: true });
          appendElLog(state, playerIndex, `[${def.nameKo}] 코인 1 지불 → ${gName} 극복 (+5 VP · 축복 없음)`, 'vp');
        } else {
          state.pendingChoice = {
            kind: 'overcome_guardian_free',
            requireUnoccupiedByOthers: false,
            requireMyOccupied: true,
            mandatory: true,
            noBoon: true,
            sourceLabel: def.nameKo,
          };
        }
      }
      return true;
    }
    default:
      return false;
  }
}
