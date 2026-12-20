import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  RESEARCH_TRACKS,
  RIVAL_ACTION_TILES,
  RIVAL_BASE_TILES,
  RIVAL_OBJECTIVES,
  TEMPLE_REACH_VP,
  getSiteSlotMeta,
  summarizeTempleSupply,
} from '../data/arnakTiles';
import type { ArnakGameState, RivalTileDef } from '../types/arnak';

const RIVAL_COLOR = '#94a3b8';

function appendRivalLog(
  state: ArnakGameState,
  message: string,
  tone: 'info' | 'rival' | 'vp' = 'rival',
): void {
  state.logs = [
    {
      id: `log-r${state.round}-${state.logs.length + 1}`,
      round: state.round,
      actorName: '라이벌 (AI)',
      actorColor: RIVAL_COLOR,
      message,
      tone,
    },
    ...state.logs,
  ].slice(0, 120);
}

/** 난이도(0..5 빨강 타일 수, 6=마스터 보라)에 따른 라이벌 10장 덱 구성 */
export function buildRivalDeck(
  difficulty: number,
  rng: () => number,
): {
  deck: RivalTileDef[];
  objectives: Array<{ id: string; imagePath: string; titleKo: string; vp: number }>;
} {
  const actIds: Array<1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5];
  // 난이도 0..5: 셔플 후 앞에서 difficulty장만큼 빨강 타일 사용
  const shuffledActs = [...actIds];
  for (let i = shuffledActs.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledActs[i], shuffledActs[j]] = [shuffledActs[j], shuffledActs[i]];
  }

  const redCount = Math.max(0, Math.min(5, difficulty));
  const usePurple = difficulty >= 6;

  const actions: RivalTileDef[] = shuffledActs.map((id, idx) => {
    if (usePurple) return RIVAL_ACTION_TILES[id].purple;
    if (idx < redCount) return RIVAL_ACTION_TILES[id].red;
    return RIVAL_ACTION_TILES[id].green;
  });

  const deck = [...RIVAL_BASE_TILES, ...actions];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const objShuffled = [...RIVAL_OBJECTIVES];
  for (let i = objShuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [objShuffled[i], objShuffled[j]] = [objShuffled[j], objShuffled[i]];
  }

  return {
    deck,
    objectives: objShuffled.slice(0, 2),
  };
}

/** 라이벌의 단일 턴 실행 (타일 1장 공개 -> 보드 반영) */
export function runRivalSingleTurn(prevState: ArnakGameState): ArnakGameState {
  if (!prevState.rival.active || prevState.phase !== 'playing') return prevState;
  const state = structuredClone(prevState) as ArnakGameState;

  if (state.rival.deck.length === 0) {
    return state;
  }

  const tile = state.rival.deck.shift()!;
  state.rival.revealed.push(tile);
  state.rival.lastPlacedSiteId = null;

  switch (tile.kind) {
    case 'base': {
      // 기본 캠프 중 자원 일치하고 빈 곳 점유 (없으면 첫 빈 기본 캠프)
      const campIdMap: Record<string, string> = {
        coin: 'basic-1',
        compass: 'basic-2',
        tablet: 'basic-3',
        arrowhead: 'basic-4',
        jewel: 'basic-5',
      };
      const preferred = tile.resource ? campIdMap[tile.resource] : 'basic-1';
      const targetSlot =
        state.boardSites[preferred]?.occupants.length === 0
          ? preferred
          : Object.keys(state.boardSites).find(
              (k) => state.boardSites[k].tier === 'basic' && state.boardSites[k].occupants.length === 0,
            );

      if (targetSlot && state.rival.workersAvailable > 0) {
        state.boardSites[targetSlot].occupants.push(-1);
        state.rival.workersAvailable -= 1;
        state.rival.lastPlacedSiteId = targetSlot;
        const siteKo = ALL_SITE_DEFS[state.boardSites[targetSlot].siteDefId ?? targetSlot]?.nameKo ?? targetSlot;
        appendRivalLog(state, `${tile.titleKo}: [${siteKo}]에 AI 미플 배치`);
      } else {
        appendRivalLog(state, `${tile.titleKo}: 배치 가능한 기본 캠프가 없어 패스`);
      }
      break;
    }

    case 'dig': {
      // 라운드별 발굴지 점유 (I~III: l1, IV: l2, V: green이면 스킵 / red·purple이면 l2)
      if (state.round === 5 && tile.difficulty === 'green') {
        appendRivalLog(state, `${tile.titleKo}: 5라운드에는 발굴을 쉬어 갑니다.`);
        break;
      }
      if (state.rival.workersAvailable <= 0) {
        appendRivalLog(state, `${tile.titleKo}: 남은 일꾼이 없습니다.`);
        break;
      }

      const wantTier = state.round >= 4 ? 'level2' : 'level1';
      const candidate =
        Object.values(state.boardSites).find(
          (s) => s.tier === wantTier && s.occupants.length === 0 && s.siteDefId === null,
        ) ??
        Object.values(state.boardSites).find(
          (s) => s.tier === wantTier && s.occupants.length === 0,
        ) ??
        Object.values(state.boardSites).find(
          (s) => s.tier !== 'basic' && s.occupants.length === 0,
        );

      if (candidate) {
        const isUnexplored = candidate.siteDefId === null;
        if (isUnexplored) {
          const deck =
            getSiteSlotMeta(state.boardId, candidate.slotId)?.tier === 'level2'
              ? state.siteL2Deck
              : state.siteL1Deck;
          candidate.siteDefId = deck.shift() ?? null;
          if (candidate.idolIds.length > 0) {
            state.rival.idolsCount += candidate.idolIds.length;
            candidate.idolIds = [];
          }
          if (state.guardianDeck.length > 0 && !candidate.guardianId) {
            candidate.guardianId = state.guardianDeck.shift() ?? null;
          }
        }
        candidate.occupants.push(-1);
        state.rival.workersAvailable -= 1;
        state.rival.sitesCount += 1;
        state.rival.lastPlacedSiteId = candidate.slotId;
        const siteKo = candidate.siteDefId ? (ALL_SITE_DEFS[candidate.siteDefId]?.nameKo ?? candidate.slotId) : candidate.slotId;
        appendRivalLog(
          state,
          `${tile.titleKo}: [${siteKo}]에 AI 미플 배치${isUnexplored ? ' (우상 획득!)' : ''}`,
        );
      } else {
        appendRivalLog(state, `${tile.titleKo}: 비어 있는 미개척지가 없습니다.`);
      }
      break;
    }

    case 'research': {
      if (state.round === 5 && tile.difficulty === 'green') {
        appendRivalLog(state, `${tile.titleKo}: 5라운드에는 연구를 쉬어 갑니다.`);
        break;
      }
      if (state.rival.glassTier < 8) {
        state.rival.glassTier += 1;
        // 해당 칸 연구 보너스 토큰 제거 (선점 견제)
        const tokenSlot = state.researchBonusSlots.find(
          (s) => s.tier === state.rival.glassTier && s.tokenId !== null,
        );
        if (tokenSlot) {
          tokenSlot.tokenId = null;
        }
        if (state.rival.glassTier === 8 && state.rival.templeReachOrder === null) {
          const takenCount =
            state.players.filter((p) => p.templeReachOrder !== null).length;
          state.rival.templeReachOrder = Math.min(3, takenCount);
          const vp = TEMPLE_REACH_VP[state.rival.templeReachOrder];
          appendRivalLog(state, `라이벌이 잃어버린 사원 정상에 도달했습니다! (${vp} VP)`, 'vp');
        }
      } else if (state.templeStacks.vp6_ab > 0) {
        state.templeStacks.vp6_ab -= 1;
        state.templeSupply = summarizeTempleSupply(state.templeStacks);
        state.rival.templeTilesCount += 1;
      } else if (state.templeStacks.vp6_bc > 0) {
        state.templeStacks.vp6_bc -= 1;
        state.templeSupply = summarizeTempleSupply(state.templeStacks);
        state.rival.templeTilesCount += 1;
      }

      if (tile.difficulty === 'purple' && state.rival.bookTier < state.rival.glassTier && state.rival.bookTier < 7) {
        state.rival.bookTier += 1;
      }

      // 공급처 조수 1명 제거 (뱀 사원 4단계 도달 시 연구 트랙 조수 우선 견제)
      if (state.boardId === 'snake' && state.rival.glassTier === 4 && (state.snakeTrackAssistants?.length ?? 0) > 0) {
        state.snakeTrackAssistants!.shift();
        state.rival.assistantsCount += 1;
      } else {
        const nonEmptyStack = state.assistantStacks.find((st) => st.length > 0);
        if (nonEmptyStack) {
          nonEmptyStack.shift();
          state.rival.assistantsCount += 1;
        }
      }
      appendRivalLog(
        state,
        `${tile.titleKo}: 연구 트랙 ${state.rival.glassTier}단계 전진 & 조수 견제`,
      );
      break;
    }

    case 'guardian': {
      if (state.round === 5 && tile.difficulty === 'green') {
        appendRivalLog(state, `${tile.titleKo}: 5라운드에는 수호자 도전을 쉬어 갑니다.`);
        break;
      }
      // 공식 솔로 규칙: 라이벌 일꾼이 현재 점유 중인 유적지의 수호자만 극복 가능 (II단계 우선)
      const rivalGuardedSites = Object.values(state.boardSites).filter(
        (s) => s.guardianId !== null && s.occupants.includes(-1),
      );
      const guardedSite =
        rivalGuardedSites.find((s) => s.tier === 'level2') ??
        rivalGuardedSites[0];
      if (guardedSite) {
        guardedSite.guardianId = null;
        state.rival.guardiansCount += 1;
        const siteKo = guardedSite.siteDefId ? (ALL_SITE_DEFS[guardedSite.siteDefId]?.nameKo ?? guardedSite.slotId) : guardedSite.slotId;
        appendRivalLog(state, `${tile.titleKo}: [${siteKo}]의 수호자를 극복했습니다 (+5 VP).`, 'vp');
      } else if (state.rival.glassTier < 8) {
        state.rival.glassTier += 1;
        // 해당 칸 연구 보너스 토큰 제거 (선점 견제)
        const tokenSlot = state.researchBonusSlots.find(
          (s) => s.tier === state.rival.glassTier && s.tokenId !== null,
        );
        if (tokenSlot) {
          tokenSlot.tokenId = null;
        }
        if (state.rival.glassTier === 8 && state.rival.templeReachOrder === null) {
          const takenCount =
            state.players.filter((p) => p.templeReachOrder !== null).length;
          state.rival.templeReachOrder = Math.min(3, takenCount);
          const vp = TEMPLE_REACH_VP[state.rival.templeReachOrder];
          appendRivalLog(state, `라이벌이 잃어버린 사원 정상에 도달했습니다! (${vp} VP)`, 'vp');
        }
        appendRivalLog(state, `${tile.titleKo}: 라이벌이 점유한 수호자가 없어 연구 트랙을 ${state.rival.glassTier}단계로 전진했습니다.`);
      }
      break;
    }

    case 'exile_item': {
      // 도구 시장 카드(2..5 중 오른쪽부터) 추방
      let removed = false;
      for (let i = state.market.length - 1; i >= 0; i -= 1) {
        const card = state.market[i];
        if (card && ALL_CARD_DEFS[card.defId]?.kind === 'item') {
          state.exilePile.push(card);
          state.market[i] = state.itemDeck.shift() ?? null;
          state.rival.exiledItemsCount += 1;
          removed = true;
          appendRivalLog(
            state,
            `${tile.titleKo}: 시장의 [${ALL_CARD_DEFS[card.defId].nameKo}] 추방 (+2 VP)`,
          );
          break;
        }
      }
      if (!removed) {
        appendRivalLog(state, `${tile.titleKo}: 추방할 도구 카드가 없습니다.`);
      }
      break;
    }

    case 'exile_artifact': {
      let removed = false;
      for (let i = 0; i < state.market.length; i += 1) {
        const card = state.market[i];
        if (card && ALL_CARD_DEFS[card.defId]?.kind === 'artifact') {
          state.exilePile.push(card);
          state.market[i] = state.artifactDeck.shift() ?? null;
          state.rival.exiledArtifactsCount += 1;
          removed = true;
          appendRivalLog(
            state,
            `${tile.titleKo}: 시장의 [${ALL_CARD_DEFS[card.defId].nameKo}] 추방 (+2 VP)`,
          );
          break;
        }
      }
      if (!removed) {
        appendRivalLog(state, `${tile.titleKo}: 추방할 유물 카드가 없습니다.`);
      }
      break;
    }
  }

  return state;
}

/** 라이벌 예상 점수 계산 */
export function calculateRivalScore(state: ArnakGameState): {
  researchVp: number;
  templeVp: number;
  idolVp: number;
  guardianVp: number;
  cardsVp: number;
  total: number;
} {
  if (!state.rival.active) {
    return { researchVp: 0, templeVp: 0, idolVp: 0, guardianVp: 0, cardsVp: 0, total: 0 };
  }
  const track = RESEARCH_TRACKS[state.boardId];
  const glassVp =
    state.rival.glassTier === 8 && state.rival.templeReachOrder !== null
      ? TEMPLE_REACH_VP[state.rival.templeReachOrder]
      : track[state.rival.glassTier].glassVp;
  const bookVp = track[state.rival.bookTier].bookVp;
  const researchVp = glassVp + bookVp;
  const templeVp = state.rival.templeTilesCount * 6 + (state.rival.bonusVp ?? 0);
  const idolVp = state.rival.idolsCount * 3;
  const guardianVp = state.rival.guardiansCount * 5;
  const cardsVp =
    (state.rival.exiledItemsCount + state.rival.exiledArtifactsCount) * 2 +
    state.rival.sitesCount * 2;
  return {
    researchVp,
    templeVp,
    idolVp,
    guardianVp,
    cardsVp,
    total: researchVp + templeVp + idolVp + guardianVp + cardsVp,
  };
}
