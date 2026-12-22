import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  IDOL_MAP,
  OWL_NEST_BONUSES,
  RESEARCH_TRACKS,
  RIVAL_ACTION_TILES,
  RIVAL_BASE_TILES,
  RIVAL_OBJECTIVES,
  TEMPLE_REACH_VP_BY_BOARD,
  getNextResearchTier,
  getSiteSlotMeta,
  getTempleTopTier,
  summarizeTempleSupply,
} from '../data/arnakTiles';
import type { ArnakGameState, RivalTileDef } from '../types/arnak';

/**
 * 카드 시장 슬라이드(밀림) 리필 규칙
 * - 유물 구역(0..round-1): 빈 자리에서 달 지팡이 반대쪽(왼쪽) 카드들을 오른쪽으로 밀고 왼쪽 끝(0)에 새 유물 보충
 * - 도구 구역(round..5): 빈 자리에서 오른쪽 카드들을 왼쪽으로 밀고 오른쪽 끝(5)에 새 도구 보충
 */
export function refillMarketSlotWithSlide(state: ArnakGameState, slotIdx: number): void {
  if (slotIdx < state.round) {
    for (let i = slotIdx; i > 0; i -= 1) {
      state.market[i] = state.market[i - 1];
    }
    state.market[0] = state.artifactDeck.shift() ?? null;
  } else {
    for (let i = slotIdx; i < 5; i += 1) {
      state.market[i] = state.market[i + 1];
    }
    state.market[5] = state.itemDeck.shift() ?? null;
  }
}

/** 라이벌 목표 타일 달성 여부 판정 */
export function evaluateRivalObjective(state: ArnakGameState, objId: string): boolean {
  switch (objId) {
    case 'obj-1':
      return state.rival.assistantsCount >= 2;
    case 'obj-2':
      return state.rival.exiledItemsCount >= 4;
    case 'obj-3':
      return state.rival.exiledArtifactsCount >= 4;
    case 'obj-4':
      return state.rival.idolsCount > (state.players[0]?.idolsOnBoard ?? 0);
    case 'obj-5':
      return state.rival.glassTier > (state.players[0]?.glassTier ?? 0);
    default:
      return false;
  }
}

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

  const exileMarketItem = (): boolean => {
    for (let i = state.market.length - 1; i >= state.round; i -= 1) {
      const card = state.market[i];
      if (card && ALL_CARD_DEFS[card.defId]?.kind === 'item') {
        const vp = Math.max(0, ALL_CARD_DEFS[card.defId]?.vp ?? 0);
        state.exilePile.push(card);
        refillMarketSlotWithSlide(state, i);
        state.rival.exiledItemsCount += 1;
        state.rival.exiledCardsVp = (state.rival.exiledCardsVp ?? 0) + vp;
        appendRivalLog(
          state,
          `${tile.titleKo}: 시장의 [${ALL_CARD_DEFS[card.defId].nameKo}] 추방 (+${vp} VP)`,
        );
        return true;
      }
    }
    return false;
  };

  const exileMarketArtifact = (): boolean => {
    for (let i = 0; i < state.round && i < state.market.length; i += 1) {
      const card = state.market[i];
      if (card && ALL_CARD_DEFS[card.defId]?.kind === 'artifact') {
        const vp = Math.max(0, ALL_CARD_DEFS[card.defId]?.vp ?? 0);
        state.exilePile.push(card);
        refillMarketSlotWithSlide(state, i);
        state.rival.exiledArtifactsCount += 1;
        state.rival.exiledCardsVp = (state.rival.exiledCardsVp ?? 0) + vp;
        appendRivalLog(
          state,
          `${tile.titleKo}: 시장의 [${ALL_CARD_DEFS[card.defId].nameKo}] 추방 (+${vp} VP)`,
        );
        return true;
      }
    }
    return false;
  };

  switch (tile.kind) {
    case 'base': {
      // 기본 캠프 화살표 순환 대체 규칙: 지정 캠프부터 우측으로 순환 탐색, 5곳 모두 차 있으면 I→II단계 빈 유적지
      const campOrder = ['basic-1', 'basic-2', 'basic-3', 'basic-4', 'basic-5'];
      const campIdMap: Record<string, string> = {
        coin: 'basic-1',
        compass: 'basic-2',
        tablet: 'basic-3',
        arrowhead: 'basic-4',
        jewel: 'basic-5',
      };
      const preferred = tile.resource ? campIdMap[tile.resource] : 'basic-1';
      const startIdx = Math.max(0, campOrder.indexOf(preferred));
      let targetSlot: string | undefined;
      for (let off = 0; off < campOrder.length; off += 1) {
        const key = campOrder[(startIdx + off) % campOrder.length];
        if (state.boardSites[key]?.occupants.length === 0) {
          targetSlot = key;
          break;
        }
      }
      if (!targetSlot) {
        targetSlot =
          Object.values(state.boardSites).find((s) => s.tier === 'level1' && s.siteDefId !== null && s.occupants.length === 0)?.slotId ??
          Object.values(state.boardSites).find((s) => s.tier === 'level2' && s.siteDefId !== null && s.occupants.length === 0)?.slotId;
      }

      if (targetSlot && state.rival.workersAvailable > 0) {
        state.boardSites[targetSlot].occupants.push(-1);
        state.rival.workersAvailable -= 1;
        state.rival.lastPlacedSiteId = targetSlot;
        const siteKo = ALL_SITE_DEFS[state.boardSites[targetSlot].siteDefId ?? targetSlot]?.nameKo ?? targetSlot;
        appendRivalLog(state, `${tile.titleKo}: [${siteKo}]에 AI 미플 배치`);
      } else {
        appendRivalLog(state, `${tile.titleKo}: 배치 가능한 캠프가 없어 패스`);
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
          // 캠페인 2장 I단계 미개척지에 놓인 보급 도구를 라이벌이 개척 시 보드에서 제거
          if (candidate.bonusItemCard) {
            state.exilePile.push(candidate.bonusItemCard);
            candidate.bonusItemCard = null;
          }
          if (candidate.idolIds.length > 0) {
            state.rival.idolTypes ??= [];
            for (const iId of candidate.idolIds) {
              state.rival.idolTypes.push(IDOL_MAP[iId]?.bonus ?? iId);
            }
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
      const topTier = getTempleTopTier(state.boardId);
      const reachVps = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
      const nextRivalGlass = getNextResearchTier(state.boardId, 'glass', state.rival.glassTier);
      if (state.boardId === 'lizard' && state.rival.glassTier === 4 && state.lizardTrackGuardianId) {
        state.lizardTrackGuardianId = null;
        state.rival.guardiansCount += 1;
        appendRivalLog(state, `${tile.titleKo}: 도마뱀 사원 4단계 수호자를 처치했습니다 (+5 VP).`, 'vp');
      } else if (nextRivalGlass !== null) {
        state.rival.glassTier = nextRivalGlass;
        // 해당 칸 연구 보너스 토큰 제거 (선점 견제 — 돋보기 허용 칸만)
        const tierSpaces = RESEARCH_TRACKS[state.boardId][state.rival.glassTier]?.spaces ?? [];
        const tokenSlot = state.researchBonusSlots.find((s) => {
          if (s.tier !== state.rival.glassTier || s.tokenId === null) return false;
          const sp = tierSpaces[s.slotIndex];
          return !sp?.allowedTracks || sp.allowedTracks.includes('glass');
        });
        if (tokenSlot) {
          state.rival.glassSpace = tokenSlot.slotIndex;
          tokenSlot.tokenId = null;
        } else {
          state.rival.glassSpace = 0;
        }
        if (state.rival.glassTier === topTier && state.rival.templeReachOrder === null) {
          const takenCount =
            state.players.filter((p) => p.templeReachOrder !== null).length;
          state.rival.templeReachOrder = Math.min(3, takenCount);
          const vp = reachVps[state.rival.templeReachOrder];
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

      if (tile.difficulty === 'purple' && state.rival.bookTier < state.rival.glassTier && state.rival.bookTier < topTier - 1) {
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
      // 확장 사원별 라이벌 선점 견제 (도마뱀 수호자 공개 / 나무·거미 우상 선점 / 부엉이 둥지 선점)
      if (state.boardId === 'lizard' && state.rival.glassTier === 4 && !state.lizardTrackGuardianRevealed) {
        state.lizardTrackGuardianRevealed = true;
        state.lizardTrackGuardianId = state.guardianDeck.shift() ?? null;
        appendRivalLog(state, '라이벌이 도마뱀 사원 4단계 수호자를 깨웠습니다!');
      } else if (state.boardId === 'tree' && state.treeTrackIdols) {
        if (state.rival.glassTier === 3 && state.treeTrackIdols[0]) {
          const id = state.treeTrackIdols[0];
          state.treeTrackIdols[0] = null;
          state.rival.idolTypes ??= [];
          state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
          state.rival.idolsCount += 1;
          appendRivalLog(state, '라이벌이 나무 사원 3단계 우상을 선점했습니다.');
        } else if (state.rival.glassTier === 5 && state.treeTrackIdols[1]) {
          const id = state.treeTrackIdols[1];
          state.treeTrackIdols[1] = null;
          state.rival.idolTypes ??= [];
          state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
          state.rival.idolsCount += 1;
          appendRivalLog(state, '라이벌이 나무 사원 5단계 우상을 선점했습니다.');
        }
      } else if (state.boardId === 'spider' && state.rival.glassTier === 4 && state.spiderTrackIdolId) {
        const id = state.spiderTrackIdolId;
        state.spiderTrackIdolId = null;
        state.rival.idolTypes ??= [];
        state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
        state.rival.idolsCount += 1;
        appendRivalLog(state, '라이벌이 거미 사원 4단계 우상을 선점했습니다.');
      } else if (state.boardId === 'owl' && state.owlNestClaims) {
        const nestKey = `${state.rival.glassTier}-${state.rival.glassSpace ?? 0}`;
        if (OWL_NEST_BONUSES[nestKey] && state.owlNestClaims[nestKey] === undefined) {
          state.owlNestClaims[nestKey] = -1;
          state.rival.bonusVp = (state.rival.bonusVp ?? 0) + OWL_NEST_BONUSES[nestKey].vp;
          appendRivalLog(state, `라이벌이 부엉이 사원 ${OWL_NEST_BONUSES[nestKey].labelKo}을 선점했습니다.`);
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
      const topTierG = getTempleTopTier(state.boardId);
      const reachVpsG = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
      const nextRivalGlassG = getNextResearchTier(state.boardId, 'glass', state.rival.glassTier);
      if (guardedSite) {
        guardedSite.guardianId = null;
        state.rival.guardiansCount += 1;
        const siteKo = guardedSite.siteDefId ? (ALL_SITE_DEFS[guardedSite.siteDefId]?.nameKo ?? guardedSite.slotId) : guardedSite.slotId;
        appendRivalLog(state, `${tile.titleKo}: [${siteKo}]의 수호자를 극복했습니다 (+5 VP).`, 'vp');
      } else if (state.boardId === 'lizard' && state.rival.glassTier === 4 && state.lizardTrackGuardianId) {
        state.lizardTrackGuardianId = null;
        state.rival.guardiansCount += 1;
        appendRivalLog(state, `${tile.titleKo}: 도마뱀 사원 4단계 수호자를 극복했습니다 (+5 VP).`, 'vp');
      } else if (nextRivalGlassG !== null) {
        state.rival.glassTier = nextRivalGlassG;
        // 해당 칸 연구 보너스 토큰 제거 (선점 견제 — 돋보기 허용 칸만)
        const tierSpacesG = RESEARCH_TRACKS[state.boardId][state.rival.glassTier]?.spaces ?? [];
        const tokenSlot = state.researchBonusSlots.find((s) => {
          if (s.tier !== state.rival.glassTier || s.tokenId === null) return false;
          const sp = tierSpacesG[s.slotIndex];
          return !sp?.allowedTracks || sp.allowedTracks.includes('glass');
        });
        if (tokenSlot) {
          state.rival.glassSpace = tokenSlot.slotIndex;
          tokenSlot.tokenId = null;
        } else {
          state.rival.glassSpace = 0;
        }
        if (state.boardId === 'lizard' && state.rival.glassTier === 4 && !state.lizardTrackGuardianRevealed) {
          state.lizardTrackGuardianRevealed = true;
          state.lizardTrackGuardianId = state.guardianDeck.shift() ?? null;
          appendRivalLog(state, '라이벌이 도마뱀 사원 4단계 수호자를 깨웠습니다!');
        } else if (state.boardId === 'tree' && state.treeTrackIdols) {
          if (state.rival.glassTier === 3 && state.treeTrackIdols[0]) {
            const id = state.treeTrackIdols[0];
            state.treeTrackIdols[0] = null;
            state.rival.idolTypes ??= [];
            state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
            state.rival.idolsCount += 1;
            appendRivalLog(state, '라이벌이 나무 사원 3단계 우상을 선점했습니다.');
          } else if (state.rival.glassTier === 5 && state.treeTrackIdols[1]) {
            const id = state.treeTrackIdols[1];
            state.treeTrackIdols[1] = null;
            state.rival.idolTypes ??= [];
            state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
            state.rival.idolsCount += 1;
            appendRivalLog(state, '라이벌이 나무 사원 5단계 우상을 선점했습니다.');
          }
        } else if (state.boardId === 'spider' && state.rival.glassTier === 4 && state.spiderTrackIdolId) {
          const id = state.spiderTrackIdolId;
          state.spiderTrackIdolId = null;
          state.rival.idolTypes ??= [];
          state.rival.idolTypes.push(IDOL_MAP[id]?.bonus ?? 'track');
          state.rival.idolsCount += 1;
          appendRivalLog(state, '라이벌이 거미 사원 4단계 우상을 선점했습니다.');
        } else if (state.boardId === 'owl' && state.owlNestClaims) {
          const nestKey = `${state.rival.glassTier}-${state.rival.glassSpace ?? 0}`;
          if (OWL_NEST_BONUSES[nestKey] && state.owlNestClaims[nestKey] === undefined) {
            state.owlNestClaims[nestKey] = -1;
            state.rival.bonusVp = (state.rival.bonusVp ?? 0) + OWL_NEST_BONUSES[nestKey].vp;
            appendRivalLog(state, `라이벌이 부엉이 사원 ${OWL_NEST_BONUSES[nestKey].labelKo}을 선점했습니다.`);
          }
        }
        if (state.rival.glassTier === topTierG && state.rival.templeReachOrder === null) {
          const takenCount =
            state.players.filter((p) => p.templeReachOrder !== null).length;
          state.rival.templeReachOrder = Math.min(3, takenCount);
          const vp = reachVpsG[state.rival.templeReachOrder];
          appendRivalLog(state, `라이벌이 잃어버린 사원 정상에 도달했습니다! (${vp} VP)`, 'vp');
        }
        appendRivalLog(state, `${tile.titleKo}: 라이벌이 점유한 수호자가 없어 연구 트랙을 ${state.rival.glassTier}단계로 전진했습니다.`);
      }
      // 보라 마스터 타일: 추가로 노트북 1칸 전진
      if (tile.difficulty === 'purple' && state.rival.bookTier < state.rival.glassTier && state.rival.bookTier < topTierG - 1) {
        state.rival.bookTier += 1;
        appendRivalLog(state, `${tile.titleKo} (마스터): 노트북을 ${state.rival.bookTier}단계로 추가 전진했습니다.`);
      }
      break;
    }

    case 'exile_item': {
      const removed = exileMarketItem();
      if (!removed) {
        appendRivalLog(state, `${tile.titleKo}: 추방할 도구 카드가 없습니다.`);
      }
      // 보라 마스터 타일: 유물 1장 추가 견제
      if (tile.difficulty === 'purple') {
        exileMarketArtifact();
      }
      break;
    }

    case 'exile_artifact': {
      const removed = exileMarketArtifact();
      if (!removed) {
        appendRivalLog(state, `${tile.titleKo}: 추방할 유물 카드가 없습니다.`);
      }
      // 보라 마스터 타일: 도구 1장 추가 견제
      if (tile.difficulty === 'purple') {
        exileMarketItem();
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
  const topTier = getTempleTopTier(state.boardId);
  const reachVps = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
  const glassVp =
    state.rival.glassTier === topTier && state.rival.templeReachOrder !== null
      ? reachVps[state.rival.templeReachOrder]
      : track[state.rival.glassTier].glassVp;
  const bookVp = track[state.rival.bookTier].bookVp;
  const researchVp = glassVp + bookVp;
  const templeVp = state.rival.templeTilesCount * 6 + (state.rival.bonusVp ?? 0);
  // 원작 솔로 우상 점수: 고유 유형 각 3VP, 중복 각 2VP (기존 세이브 호환)
  let idolVp = 0;
  if (state.rival.idolTypes && state.rival.idolTypes.length > 0) {
    const seen = new Set<string>();
    for (const t of state.rival.idolTypes) {
      if (seen.has(t)) idolVp += 2;
      else {
        seen.add(t);
        idolVp += 3;
      }
    }
  } else {
    idolVp = state.rival.idolsCount * 3;
  }

  const guardianVp = state.rival.guardiansCount * 5;
  // 원작 솔로 카드 점수: 시장에서 견제(추방)한 카드의 실제 인쇄 VP 합 + 달성한 목표 타일 VP (유적지 점유 자체 +2점은 제거)
  const exiledVp =
    state.rival.exiledCardsVp !== undefined
      ? state.rival.exiledCardsVp
      : (state.rival.exiledItemsCount + state.rival.exiledArtifactsCount) * 2;
  const objectiveVp = state.rival.objectives.reduce(
    (sum, obj) => sum + (evaluateRivalObjective(state, obj.id) ? obj.vp : 0),
    0,
  );
  const cardsVp = exiledVp + objectiveVp;
  return {
    researchVp,
    templeVp,
    idolVp,
    guardianVp,
    cardsVp,
    total: researchVp + templeVp + idolVp + guardianVp + cardsVp,
  };
}
