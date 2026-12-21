import { SMART_AI_DIFFICULTY_META } from '../data/aiWeights';
import {
  ALL_CARD_DEFS,
  ARTIFACT_CARD_DEFS,
  ITEM_CARD_DEFS,
} from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  ASSISTANT_DEFS,
  ASSISTANT_MAP,
  BASIC_CAMPS,
  GUARDIAN_DEFS,
  GUARDIAN_MAP,
  IDOL_DEFS,
  IDOL_MAP,
  RESEARCH_BONUS_DEFS,
  RESEARCH_BONUS_MAP,
  RESEARCH_TRACKS,
  SITE_L1_DEFS,
  SITE_L2_DEFS,
  SITE_SLOT_COSTS,
  TEMPLE_REACH_VP,
  TEMPLE_TILE_VARIANTS,
  createInitialTempleStacks,
  getSiteSlotMeta,
  summarizeTempleSupply,
} from '../data/arnakTiles';
import {
  KUTIL_CHAPTERS,
  getEffectiveResearchCost,
  getFloodedBasicSlots,
} from '../data/kutilCampaign';
import type {
  ActionLog,
  ArnakCardDef,
  ArnakGameState,
  BoardSlotSiteState,
  CampaignCarryOver,
  CampaignState,
  CardInstance,
  GameMode,
  KutilChapterId,
  PendingChoice,
  PlayerColor,
  PlayerState,
  ResourceBundle,
  ResourceKey,
  SmartAiDifficulty,
  SmartAiPersona,
  TempleBoardId,
  TempleVariantId,
  TravelIcon,
  TunnelGuardianSlot,
} from '../types/arnak';
import { buildRivalDeck, calculateRivalScore, refillMarketSlotWithSlide, runRivalSingleTurn } from './rivalEngine';

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function cloneArnakState(state: ArnakGameState): ArnakGameState {
  return structuredClone(state);
}

function addLog(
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

/** 덱에서 n장 드로우 (부족 시 덱 소진까지 드로우) */
export function drawCards(player: PlayerState, count: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < count; i += 1) {
    const c = player.deck.shift();
    if (!c) break;
    player.hand.push(c);
    drawn.push(c);
  }
  return drawn;
}

export interface NewArnakGameOptions {
  boardId?: TempleBoardId;
  mode?: GameMode;
  difficulty?: number; // 0..5 (6 = 보라 마스터)
  playerCount?: 1 | 2 | 3 | 4;
  smartAiDifficulty?: SmartAiDifficulty;
  seed?: number;
  campaignChapter?: KutilChapterId;
  carryOver?: CampaignCarryOver;
}

/** 현재 게임에서 플레이어가 고용 가능한 최대 조수 수 (캠페인 2장 구출 후 3명) */
export function getMaxAssistants(state: ArnakGameState): number {
  if (
    state.mode === 'campaign' &&
    state.campaign &&
    (state.campaign.chapterId >= 3 ||
      state.campaign.rescuedAssistantDefId !== null ||
      (state.campaign.chapterId === 2 && state.campaign.triggeredStoryTiers.includes(4)))
  ) {
    return 3;
  }
  return 2;
}

/** 신규 아르낙 게임 생성 */
export function createInitialGame(opts: NewArnakGameOptions = {}): ArnakGameState {
  const mode = opts.mode ?? 'solo';
  const campaignChapter = mode === 'campaign' ? (opts.campaignChapter ?? 1) : null;
  const chapterDef = campaignChapter ? KUTIL_CHAPTERS[campaignChapter] : null;
  const boardId = chapterDef ? chapterDef.boardId : (opts.boardId ?? 'bird');
  const difficulty = opts.difficulty ?? (chapterDef ? chapterDef.defaultDifficulty : 2);
  const seed = opts.seed ?? (Date.now() % 2147483647 || 2026);
  const rng = createRng(seed);
  const isRivalMode = mode === 'solo' || mode === 'campaign';
  const smartAiDifficulty: SmartAiDifficulty | undefined =
    mode === 'smart_ai' ? (opts.smartAiDifficulty ?? 'expert') : undefined;

  const playerCount = isRivalMode
    ? 1
    : Math.max(2, Math.min(4, opts.playerCount ?? 2));
  const effectivePlayerCount = isRivalMode ? 2 : playerCount;
  const colors: PlayerColor[] = ['blue', 'red', 'green', 'yellow'];
  const namesKo = ['푸른 탐험가', '붉은 탐험가', '초록 탐험가', '황금 탐험가'];
  const smartAiRoster: Array<{ name: string; persona: SmartAiPersona }> = [
    { name: 'AI 알레나', persona: 'researcher' },
    { name: 'AI 브루노', persona: 'explorer' },
    { name: 'AI 클라라', persona: 'collector' },
  ];
  const startingResByIdx: Array<{ coin: number; compass: number }> = [
    { coin: 2, compass: 0 },
    { coin: 1, compass: 1 },
    { coin: 2, compass: 1 },
    { coin: 1, compass: 2 },
  ];

  const players: PlayerState[] = Array.from({ length: playerCount }, (_, idx) => {
    const starterIds = [
      'starter-funding-car',
      'starter-funding-ship',
      'starter-explore-car',
      'starter-explore-ship',
      'fear',
      'fear',
    ];
    const deck: CardInstance[] = shuffle(
      starterIds.map((defId, cIdx) => ({
        uid: `p${idx}-start-${cIdx + 1}`,
        defId,
      })),
      rng,
    );
    const startRes = startingResByIdx[idx] ?? { coin: 1, compass: 1 };
    const isAi = mode === 'smart_ai' && idx > 0;
    const aiMeta = isAi ? smartAiRoster[idx - 1] : undefined;
    const player: PlayerState = {
      index: idx,
      name: mode === 'smart_ai'
        ? idx === 0
          ? '내 탐험대'
          : (aiMeta?.name ?? `AI ${idx}`)
        : !isRivalMode
          ? namesKo[idx]
          : '내 탐험대',
      color: colors[idx],
      isAi: isAi ? true : undefined,
      aiPersona: aiMeta?.persona,
      aiDifficulty: isAi ? smartAiDifficulty : undefined,
      resources: {
        coin: startRes.coin,
        compass: startRes.compass,
        tablet: 0,
        arrowhead: 0,
        jewel: 0,
      },
      workersTotal: 2,
      workersAvailable: 2,
      glassTier: 0,
      glassSpace: 0,
      bookTier: 0,
      bookSpace: 0,
      templeReachOrder: null,
      templeTiles: [],
      deck,
      hand: [],
      playArea: [],
      discard: [],
      exiledCount: 0,
      assistants: [],
      idolsOnBoard: 0,
      idolSlotsUsed: [false, false, false, false],
      overcomeGuardians: [],
      allTravelPlaneThisRound: false,
      noFearThisRound: false,
      floatingTravel: [],
      passed: false,
    };
    drawCards(player, 5);
    return player;
  });

  // 카드 시장 & 덱 셋업 (캠페인 계승 도구는 중복 제거 후 덱 맨 아래에 배치)
  let itemCards: CardInstance[] = shuffle(
    ITEM_CARD_DEFS.map((d, i) => ({ uid: `it-${i + 1}`, defId: d.id })),
    rng,
  );
  if (campaignChapter && campaignChapter >= 2 && opts.carryOver?.carriedItemDefIds?.length) {
    const uniqueCarry = Array.from(new Set(opts.carryOver.carriedItemDefIds));
    for (const defId of uniqueCarry) {
      const fIdx = itemCards.findIndex((c) => c.defId === defId);
      if (fIdx !== -1) {
        const [carried] = itemCards.splice(fIdx, 1);
        players[0].deck.push(carried);
      }
    }
  }
  const artifactCards: CardInstance[] = shuffle(
    ARTIFACT_CARD_DEFS.map((d, i) => ({ uid: `ar-${i + 1}`, defId: d.id })),
    rng,
  );

  // 1라운드 시장: 슬롯 0 = 유물 1장, 슬롯 1..5 = 도구 5장
  const market: Array<CardInstance | null> = [
    artifactCards.shift() ?? null,
    itemCards.shift() ?? null,
    itemCards.shift() ?? null,
    itemCards.shift() ?? null,
    itemCards.shift() ?? null,
    itemCards.shift() ?? null,
  ];

  // 발굴지, 수호자, 우상, 연구 토큰, 조수 셋업
  const siteL1Deck = shuffle(SITE_L1_DEFS.map((s) => s.id), rng);
  const siteL2Deck = shuffle(SITE_L2_DEFS.map((s) => s.id), rng);
  const guardianDeck = shuffle(GUARDIAN_DEFS.map((g) => g.id), rng);
  const idolDeck = shuffle(IDOL_DEFS.map((x) => x.id), rng);
  // 캠페인 2챕터(생존자): I단계에 우상 대신 보급 도구가 배치되므로 시작 시 상자 우상 1개 지급
  if (campaignChapter === 2) {
    idolDeck.shift();
    players[0].idolsOnBoard = 1;
  }
  const resTokens = shuffle(RESEARCH_BONUS_DEFS.map((r) => r.id), rng);
  // 조수 12종 배치 (뱀 사원은 4단계 구출 조수 더미 2명 분리, 나머지를 하단 3더미로 분배)
  const asstIds = shuffle(ASSISTANT_DEFS.map((a) => a.id), rng);
  let startingRescuedAsst: string | null = null;
  if (campaignChapter && campaignChapter >= 3 && opts.carryOver?.rescuedAssistantDefId) {
    const rescuedId = opts.carryOver.rescuedAssistantDefId;
    const rIdx = asstIds.indexOf(rescuedId);
    if (rIdx !== -1) asstIds.splice(rIdx, 1);
    players[0].assistants.push({ defId: rescuedId, gold: false, exhausted: false });
    startingRescuedAsst = rescuedId;
  }

  let snakeTrackAssistants: string[] | undefined;
  const assistantStacks: Array<string[]> = [[], [], []];
  if (boardId === 'snake') {
    snakeTrackAssistants = asstIds.splice(0, Math.min(effectivePlayerCount, asstIds.length));
  }
  for (let i = 0; i < asstIds.length; i += 1) {
    assistantStacks[i % 3].push(asstIds[i]);
  }

  // 연구 트랙 보너스 토큰 배치 (4챕터 조수의 사원은 보너스 토큰 없음 · 인원 수 반영)
  const researchBonusSlots: ArnakGameState['researchBonusSlots'] = [];
  if (campaignChapter !== 4) {
    const trackDef = RESEARCH_TRACKS[boardId];
    for (let tier = 1; tier <= 8; tier += 1) {
      const spaces = trackDef[tier]?.spaces ?? [];
      spaces.forEach((sp, sIdx) => {
        const tokenCount =
          tier === 8 && sp.faceDown
            ? effectivePlayerCount
            : effectivePlayerCount >= 4
              ? (sp.fourPlayerTokens ?? sp.threePlayerTokens ?? sp.twoPlayerTokens)
              : effectivePlayerCount === 3
                ? (sp.threePlayerTokens ?? sp.twoPlayerTokens)
                : sp.twoPlayerTokens;
        for (let k = 0; k < tokenCount; k += 1) {
          const tok = resTokens.shift() ?? null;
          if (tok) {
            researchBonusSlots.push({
              tier,
              slotIndex: sIdx,
              tokenId: tok,
              faceDown: sp.faceDown ? true : undefined,
            });
          }
        }
      });
    }
  }

  // 보드 발굴지 17곳 초기화 (기본 5 + I단계 8 + II단계 4)
  // 원작 기본 캠프 2번째 칸(신발 2개) 차단/개방: 2인=전부 차단(1), 3인=3곳 차단·2곳 개방, 4인=전부 개방(2)
  const openTwoSlotSet = new Set<number>(
    effectivePlayerCount >= 4
      ? [0, 1, 2, 3, 4]
      : effectivePlayerCount === 3
        ? shuffle([0, 1, 2, 3, 4], rng).slice(3)
        : [],
  );
  const boardSites: Record<string, BoardSlotSiteState> = {};
  BASIC_CAMPS.forEach((camp, cIdx) => {
    boardSites[camp.id] = {
      slotId: camp.id,
      tier: 'basic',
      siteDefId: camp.id,
      guardianId: null,
      idolIds: [],
      occupants: [],
      maxOccupants: openTwoSlotSet.has(cIdx) ? 2 : 1,
    };
  });
  for (const [slotId, meta] of Object.entries(SITE_SLOT_COSTS)) {
    if (campaignChapter === 2 && meta.tier === 'level1') {
      // 2챕터: I단계 8곳에 우상 대신 앞면 보급 도구 배치
      boardSites[slotId] = {
        slotId,
        tier: meta.tier,
        siteDefId: null,
        guardianId: null,
        idolIds: [],
        bonusItemCard: itemCards.shift() ?? null,
        occupants: [],
      };
    } else {
      const idolIds: string[] = [];
      const idolCount = meta.tier === 'level2' ? 2 : 1;
      for (let i = 0; i < idolCount; i += 1) {
        const nextIdol = idolDeck.shift();
        if (nextIdol) idolIds.push(nextIdol);
      }
      boardSites[slotId] = {
        slotId,
        tier: meta.tier,
        siteDefId: null,
        guardianId: null,
        idolIds,
        occupants: [],
      };
    }
  }

  // 캠페인 3챕터: 공포의 터널 3연속 수호자 관문
  const tunnelGuardians: TunnelGuardianSlot[] = [];
  if (campaignChapter === 3) {
    const rewardTexts: Record<1 | 2 | 3, string> = {
      1: '나침반 +2',
      2: '보석 +1',
      3: '카드 1추방 · +8 VP 보너스',
    };
    for (const stage of [1, 2, 3] as const) {
      const gId = guardianDeck.shift();
      if (gId) {
        tunnelGuardians.push({
          stage,
          guardianId: gId,
          cleared: false,
          rewardSummaryKo: rewardTexts[stage],
        });
      }
    }
  }

  const campaignState: CampaignState | null = chapterDef
    ? {
        chapterId: chapterDef.id,
        triggeredStoryTiers: [],
        pendingStoryEvent: {
          id: `intro-c${chapterDef.id}`,
          titleKo: chapterDef.introTitleKo,
          bodyKo: chapterDef.introBodyKo,
        },
        rescuedAssistantDefId: startingRescuedAsst,
        supplyItemsCollected: 0,
        tunnelGuardians,
        floodLevel: 0,
        campaignBonusVp: 0,
        startingIdolGranted: chapterDef.id === 2 ? true : undefined,
      }
    : null;

  // 라이벌 셋업 & 인원 수별 사원 승점 타일 6더미 (각 더미 n장: 2인 2/4/6, 3인 3/6/9, 4인 4/8/12)
  const rivalPack = buildRivalDeck(difficulty, rng);
  const templeStacks = createInitialTempleStacks(effectivePlayerCount);
  let rivalBonusVp = 0;
  if (campaignChapter === 2) {
    // 2챕터: 라이벌이 11점 사원 타일 1개 선점
    templeStacks.vp11_abc -= 1;
    rivalBonusVp = 11;
  }
  const templeSupply = summarizeTempleSupply(templeStacks);

  const rival: ArnakGameState['rival'] = {
    active: isRivalMode,
    difficulty,
    deck: isRivalMode ? rivalPack.deck : [],
    revealed: [],
    // 원작 솔로 규칙: 플레이어 색 외 나머지 3색의 탐험가 6명 전부를 라이벌이 사용
    workersAvailable: 6,
    lastPlacedSiteId: null,
    glassTier: 0,
    bookTier: 0,
    templeReachOrder: null,
    templeTilesCount: 0,
    bonusVp: rivalBonusVp,
    sitesCount: 0,
    guardiansCount: 0,
    idolsCount: 0,
    exiledItemsCount: 0,
    exiledArtifactsCount: 0,
    exiledCardsVp: 0,
    idolTypes: [],
    assistantsCount: 0,
    objectives: isRivalMode ? rivalPack.objectives : [],
  };

  const state: ArnakGameState = {
    id: `arnak-${seed}`,
    boardId,
    mode,
    round: 1,
    startPlayerIndex: 0,
    currentTurnIndex: 0,
    turnOrder: players.map((p) => p.index),
    mainActionUsedThisTurn: false,
    players,
    rival,
    market,
    itemDeck: itemCards,
    artifactDeck: artifactCards,
    exilePile: [],
    siteL1Deck,
    siteL2Deck,
    guardianDeck,
    idolDeck,
    assistantStacks,
    snakeTrackAssistants,
    researchBonusSlots,
    templeStacks,
    templeSupply,
    boardSites,
    pendingChoice: null,
    pendingChoiceQueue: [],
    pendingDigDiscount: null,
    campaign: campaignState,
    smartAiDifficulty,
    phase: 'playing',
    logs: [],
    seed,
  };

  addLog(
    state,
    0,
    chapterDef
      ? `〈쿠틸 교수 수색〉 ${chapterDef.titleKo} 시작! (${boardId === 'bird' ? '새 사원' : '뱀 사원'} · 난이도 ${difficulty}${campaignChapter === 2 ? ' · 시작 상자 우상 +1' : ''})`
      : mode === 'smart_ai'
        ? `스마트 AI 대전 시작! (${boardId === 'bird' ? '새 사원' : '뱀 사원'} · ${playerCount}인전 · ${SMART_AI_DIFFICULTY_META[smartAiDifficulty ?? 'expert'].labelKo})`
        : `1라운드가 시작되었습니다. (${boardId === 'bird' ? '새 사원' : '뱀 사원'}${mode === 'solo' ? ` · 솔로 난이도 ${difficulty}` : ` · ${playerCount}인`})`,
    'info',
  );
  // 원작 솔로 규칙: 매 라운드 라이벌(AI)이 선 플레이어로 먼저 1수를 진행
  if (isRivalMode && state.rival.active) {
    return runRivalSingleTurn(state);
  }
  return state;
}

export function getActivePlayer(state: ArnakGameState): PlayerState {
  return state.players[state.currentTurnIndex] ?? state.players[0];
}

/** 이동 아이콘 지불 가능 여부 계산 (신발 < 배/차 < 비행기, 코인2=비행기1) */
export function solveTravelPayment(
  required: TravelIcon[],
  providedCards: CardInstance[],
  floatingTravel: TravelIcon[],
  coinsSpent: number,
  allAsPlane: boolean,
  discountTravel: TravelIcon[] = [],
): { ok: boolean; error?: string } {
  // 할인 아이콘을 required에서 선차감
  const remReq = [...required];
  for (const disc of discountTravel) {
    const exactIdx = remReq.indexOf(disc);
    if (exactIdx !== -1) {
      remReq.splice(exactIdx, 1);
    } else if (disc === 'plane' && remReq.length > 0) {
      remReq.shift();
    } else if ((disc === 'car' || disc === 'ship') && remReq.includes('boot')) {
      remReq.splice(remReq.indexOf('boot'), 1);
    }
  }

  if (remReq.length === 0) return { ok: true };

  const pool: Record<TravelIcon, number> = { boot: 0, ship: 0, car: 0, plane: 0 };
  const addIcon = (ic: TravelIcon) => {
    if (allAsPlane) pool.plane += 1;
    else pool[ic] += 1;
  };
  for (const card of providedCards) {
    const def = ALL_CARD_DEFS[card.defId];
    if (def) {
      for (const ic of def.travel) addIcon(ic);
    }
  }
  for (const ic of floatingTravel) addIcon(ic);
  pool.plane += Math.floor(coinsSpent / 2);

  // 우선순위: plane -> car -> ship -> boot
  const reqPlanes = remReq.filter((x) => x === 'plane').length;
  if (pool.plane < reqPlanes) return { ok: false, error: '비행기 이동 아이콘이 부족합니다.' };
  pool.plane -= reqPlanes;

  const reqCars = remReq.filter((x) => x === 'car').length;
  const useCars = Math.min(pool.car, reqCars);
  pool.car -= useCars;
  const needCarPlanes = reqCars - useCars;
  if (pool.plane < needCarPlanes) return { ok: false, error: '자동차 이동 아이콘(또는 비행기)이 부족합니다.' };
  pool.plane -= needCarPlanes;

  const reqShips = remReq.filter((x) => x === 'ship').length;
  const useShips = Math.min(pool.ship, reqShips);
  pool.ship -= useShips;
  const needShipPlanes = reqShips - useShips;
  if (pool.plane < needShipPlanes) return { ok: false, error: '배 이동 아이콘(또는 비행기)이 부족합니다.' };
  pool.plane -= needShipPlanes;

  const reqBoots = remReq.filter((x) => x === 'boot').length;
  const totalLeft = pool.boot + pool.car + pool.ship + pool.plane;
  if (totalLeft < reqBoots) return { ok: false, error: '신발 이동 아이콘이 부족합니다.' };

  return { ok: true };
}

function canPayResources(
  player: PlayerState,
  cost: Partial<Record<ResourceKey, number>>,
  discount: Partial<Record<ResourceKey, number>> = {},
): boolean {
  for (const [k, rawVal] of Object.entries(cost)) {
    const key = k as ResourceKey;
    const req = Math.max(0, (rawVal ?? 0) - (discount[key] ?? 0));
    if (player.resources[key] < req) return false;
  }
  return true;
}

function spendResources(
  player: PlayerState,
  cost: Partial<Record<ResourceKey, number>>,
  discount: Partial<Record<ResourceKey, number>> = {},
): void {
  for (const [k, rawVal] of Object.entries(cost)) {
    const key = k as ResourceKey;
    const req = Math.max(0, (rawVal ?? 0) - (discount[key] ?? 0));
    player.resources[key] -= req;
  }
}

function enqueuePendingChoice(state: ArnakGameState, choice: PendingChoice): void {
  if (!state.pendingChoice) {
    state.pendingChoice = choice;
    return;
  }
  state.pendingChoiceQueue = [...(state.pendingChoiceQueue ?? []), choice];
}

function popNextPendingChoice(state: ArnakGameState): void {
  if (state.pendingChoice) return;
  if (!state.pendingChoiceQueue || state.pendingChoiceQueue.length === 0) return;
  const next = state.pendingChoiceQueue.shift() ?? null;
  state.pendingChoice = next;
}

function grantResourceBundle(
  state: ArnakGameState,
  playerIndex: number,
  bundle: ResourceBundle,
  sourceLabel: string,
): void {
  const player = state.players[playerIndex];
  if (bundle.coin) player.resources.coin += bundle.coin;
  if (bundle.compass) player.resources.compass += bundle.compass;
  if (bundle.tablet) player.resources.tablet += bundle.tablet;
  if (bundle.arrowhead) player.resources.arrowhead += bundle.arrowhead;
  if (bundle.jewel) player.resources.jewel += bundle.jewel;
  if (bundle.draw) drawCards(player, bundle.draw);

  // 전쟁 가면(noFearThisRound)은 수호자로 인한 공포 페널티만 면제하며, 카드 자체의 공포는 정상 지급
  if (bundle.fear) {
    for (let i = 0; i < bundle.fear; i += 1) {
      player.playArea.push({
        uid: `fear-${state.round}-${playerIndex}-${state.logs.length}-${i}`,
        defId: 'fear',
      });
    }
  }

  // 버림 → 보상 효과 (붉은 동굴 등: 선택적 포기 가능)
  if (bundle.discardForReward) {
    if (player.hand.length > 0) {
      enqueuePendingChoice(state, {
        kind: 'discard_from_hand',
        count: 1,
        optional: true,
        sourceLabel,
        thenReward: bundle.discardForReward,
      });
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 손패가 없어 카드를 버릴 수 없으므로 보상을 얻지 못했습니다.`, 'warn');
    }
    return;
  }

  // 선택 보상 (site-l10-4: 나침반 2 또는 무료 도구 1장)
  if (bundle.choiceCompass2OrFreeItem) {
    enqueuePendingChoice(state, {
      kind: 'choose_binary_option',
      titleKo: '발굴지 보상 선택',
      options: [
        { id: 'site_l10_4_compass', labelKo: '나침반 +2 획득' },
        { id: 'site_l10_4_item', labelKo: '도구 1장 무료 획득 (시장/덱 위)' },
      ],
      sourceLabel,
    });
    return;
  }

  // 조수 재준비
  if (bundle.refreshAssistant && bundle.refreshAssistant > 0) {
    const exhaustedIdxs = player.assistants
      .map((a, idx) => (a.exhausted ? idx : -1))
      .filter((idx) => idx !== -1);
    if (exhaustedIdxs.length > 0) {
      if (exhaustedIdxs.length <= bundle.refreshAssistant) {
        for (const idx of exhaustedIdxs) {
          player.assistants[idx].exhausted = false;
        }
        addLog(state, playerIndex, `[${sourceLabel}] 조수 ${exhaustedIdxs.length}명 재준비 완료!`, 'good');
      } else {
        enqueuePendingChoice(state, {
          kind: 'refresh_assistant',
          count: bundle.refreshAssistant,
          sourceLabel,
        });
      }
    }
  }

  if (bundle.hireAssistant && player.assistants.length < getMaxAssistants(state)) {
    enqueuePendingChoice(state, { kind: 'hire_assistant', sourceLabel });
  }

  if (bundle.upgradeAssistant && player.assistants.some((a) => !a.gold)) {
    enqueuePendingChoice(state, { kind: 'upgrade_assistant', sourceLabel });
  }

  if (bundle.exile && bundle.exile > 0) {
    if (player.hand.length + player.playArea.length > 0) {
      enqueuePendingChoice(state, {
        kind: 'exile_from_hand_or_play',
        count: bundle.exile,
        sourceLabel,
      });
    }
  }
  if (bundle.upgrade && bundle.upgrade > 0) {
    if (player.resources.tablet > 0 || player.resources.arrowhead > 0) {
      enqueuePendingChoice(state, {
        kind: 'upgrade_resource',
        count: bundle.upgrade,
        sourceLabel,
      });
    }
  }
}

function discardCardToPlayOrDiscard(player: PlayerState, cardUid: string, toPlayArea = false): CardInstance {
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) throw new Error('손패에서 카드를 찾을 수 없습니다.');
  const [card] = player.hand.splice(idx, 1);
  if (toPlayArea) player.playArea.push(card);
  else player.discard.push(card);
  return card;
}

function consumeFloatingTravel(
  required: TravelIcon[],
  providedCards: CardInstance[],
  floatingTravel: TravelIcon[],
  coinsSpent: number,
  allAsPlane: boolean,
  discountTravel: TravelIcon[] = [],
): TravelIcon[] {
  if (floatingTravel.length === 0) return [];

  // 할인 아이콘을 required에서 선차감
  const remReq = [...required];
  for (const disc of discountTravel) {
    const exactIdx = remReq.indexOf(disc);
    if (exactIdx !== -1) {
      remReq.splice(exactIdx, 1);
    } else if (disc === 'plane' && remReq.length > 0) {
      remReq.shift();
    } else if ((disc === 'car' || disc === 'ship') && remReq.includes('boot')) {
      remReq.splice(remReq.indexOf('boot'), 1);
    }
  }
  if (remReq.length === 0) return [...floatingTravel];

  // 카드·코인으로 제공된 풀 먼저 구성
  const basePool: Record<TravelIcon, number> = { boot: 0, ship: 0, car: 0, plane: 0 };
  for (const card of providedCards) {
    const def = ALL_CARD_DEFS[card.defId];
    if (def) {
      for (const ic of def.travel) {
        if (allAsPlane) basePool.plane += 1;
        else basePool[ic] += 1;
      }
    }
  }
  basePool.plane += Math.floor(coinsSpent / 2);

  // 남은 요구 아이콘을 카드·코인 풀로 우선 충당
  const leftReq: TravelIcon[] = [];
  const takeFromPool = (pool: Record<TravelIcon, number>, ic: TravelIcon): boolean => {
    if (ic === 'plane') {
      if (pool.plane > 0) { pool.plane -= 1; return true; }
      return false;
    }
    if (ic === 'car') {
      if (pool.car > 0) { pool.car -= 1; return true; }
      if (pool.plane > 0) { pool.plane -= 1; return true; }
      return false;
    }
    if (ic === 'ship') {
      if (pool.ship > 0) { pool.ship -= 1; return true; }
      if (pool.plane > 0) { pool.plane -= 1; return true; }
      return false;
    }
    if (pool.boot > 0) { pool.boot -= 1; return true; }
    if (pool.car > 0) { pool.car -= 1; return true; }
    if (pool.ship > 0) { pool.ship -= 1; return true; }
    if (pool.plane > 0) { pool.plane -= 1; return true; }
    return false;
  };

  // plane -> car -> ship -> boot 순으로 basePool 소비
  const sortedReq = [...remReq].sort((a, b) => {
    const order: Record<TravelIcon, number> = { plane: 0, car: 1, ship: 2, boot: 3 };
    return order[a] - order[b];
  });
  for (const r of sortedReq) {
    if (!takeFromPool(basePool, r)) {
      leftReq.push(r);
    }
  }
  if (leftReq.length === 0) return [...floatingTravel];

  // 부족분만 floatingTravel에서 가장 낮은 등급부터 정확히 소비
  const remaining = [...floatingTravel];
  const consumeMatching = (pred: (ic: TravelIcon) => boolean): boolean => {
    const idx = remaining.findIndex(pred);
    if (idx === -1) return false;
    remaining.splice(idx, 1);
    return true;
  };

  for (const r of leftReq) {
    const eff = (ic: TravelIcon): TravelIcon => (allAsPlane ? 'plane' : ic);
    if (r === 'plane') {
      consumeMatching((ic) => eff(ic) === 'plane');
    } else if (r === 'car') {
      if (!consumeMatching((ic) => eff(ic) === 'car')) {
        consumeMatching((ic) => eff(ic) === 'plane');
      }
    } else if (r === 'ship') {
      if (!consumeMatching((ic) => eff(ic) === 'ship')) {
        consumeMatching((ic) => eff(ic) === 'plane');
      }
    } else {
      if (
        !consumeMatching((ic) => eff(ic) === 'boot') &&
        !consumeMatching((ic) => eff(ic) === 'car' || eff(ic) === 'ship')
      ) {
        consumeMatching((ic) => eff(ic) === 'plane');
      }
    }
  }
  return remaining;
}

function payTravelCost(
  state: ArnakGameState,
  player: PlayerState,
  required: TravelIcon[],
  discardCardUids: string[],
  coinsSpent: number,
  discountTravel: TravelIcon[] = [],
): { ok: boolean; error?: string } {
  const cards: CardInstance[] = [];
  for (const uid of discardCardUids) {
    const c = player.hand.find((h) => h.uid === uid);
    if (!c) return { ok: false, error: '선택한 이동 카드가 손패에 없습니다.' };
    cards.push(c);
  }
  if (coinsSpent < 0 || coinsSpent > player.resources.coin) {
    return { ok: false, error: '비행기 대체용 코인이 부족합니다.' };
  }
  const check = solveTravelPayment(
    required,
    cards,
    player.floatingTravel,
    coinsSpent,
    player.allTravelPlaneThisRound,
    discountTravel,
  );
  if (!check.ok) return check;

  for (const uid of discardCardUids) {
    discardCardToPlayOrDiscard(player, uid, true);
  }
  player.resources.coin -= coinsSpent;
  // 실제 지불에 사용된 floatingTravel 아이콘만 소비하고 나머지는 유지
  player.floatingTravel = consumeFloatingTravel(
    required,
    cards,
    player.floatingTravel,
    coinsSpent,
    player.allTravelPlaneThisRound,
    discountTravel,
  );
  void state;
  return { ok: true };
}

export interface ActionResult {
  ok: boolean;
  state: ArnakGameState;
  error?: string;
}

function ensureCanMainAction(state: ArnakGameState): string | null {
  if (state.phase !== 'playing') return '게임 진행 중이 아닙니다.';
  if (state.pendingChoice) return '진행 중인 선택 효과부터 완료하세요.';
  if (state.mainActionUsedThisTurn) return '이번 턴의 주요 행동을 이미 사용했습니다. [턴 종료] 또는 ⚡ 무료 행동을 실행하세요.';
  const p = getActivePlayer(state);
  if (p.passed) return '이미 이번 라운드를 패스했습니다.';
  return null;
}

/** 보류 중인 발굴 할인 취소(주요 행동 종료 처리) */
export function clearPendingDigDiscount(prevState: ArnakGameState): ArnakGameState {
  if (!prevState.pendingDigDiscount) return prevState;
  const state = cloneArnakState(prevState);
  const label = state.pendingDigDiscount?.sourceLabel ?? '발굴 할인';
  state.pendingDigDiscount = null;
  state.mainActionUsedThisTurn = true;
  addLog(state, state.currentTurnIndex, `[${label}] 할인 발굴을 종료했습니다.`, 'info');
  return state;
}

/** 1. 이미 공개된 발굴지 탐험 (Dig) */
export function executeDig(
  prevState: ArnakGameState,
  slotId: string,
  discardCardUids: string[] = [],
  coinsSpent = 0,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const site = state.boardSites[slotId];
  if (!site || !site.siteDefId) {
    return { ok: false, state: prevState, error: '아직 개척되지 않은 발굴지입니다.' };
  }
  const maxOcc = site.tier === 'basic' ? (site.maxOccupants ?? 1) : 1;
  if (site.occupants.length >= maxOcc) {
    return { ok: false, state: prevState, error: '이미 탐험가 칸이 가득 찬 발굴지입니다.' };
  }
  if (player.workersAvailable <= 0) {
    return { ok: false, state: prevState, error: '배치할 수 있는 탐험가 말이 없습니다.' };
  }

  const def = ALL_SITE_DEFS[site.siteDefId];
  const isFloodedBasic =
    state.mode === 'campaign' &&
    state.campaign?.chapterId === 4 &&
    getFloodedBasicSlots(state.campaign.floodLevel).includes(slotId);
  const isSecondBasicSlot =
    site.tier === 'basic' && site.occupants.length === 1 && maxOcc === 2;
  const requiredTravel: TravelIcon[] = isFloodedBasic
    ? ['ship']
    : isSecondBasicSlot
      ? ['boot', 'boot']
      : (getSiteSlotMeta(state.boardId, slotId)?.travelCost ?? def.travelCost);
  const activeDiscount = state.pendingDigDiscount?.travelDiscount ?? [];
  const payRes = payTravelCost(state, player, requiredTravel, discardCardUids, coinsSpent, activeDiscount);
  if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };

  site.occupants.push(player.index);
  player.workersAvailable -= 1;
  state.pendingDigDiscount = null;
  state.mainActionUsedThisTurn = true;
  grantResourceBundle(state, player.index, def.reward, def.nameKo);
  addLog(state, player.index, `${def.nameKo} 발굴 완료!`, 'good');
  return { ok: true, state };
}

/** 2. 미개척 유적지 발견 (Discover) */
export function executeDiscover(
  prevState: ArnakGameState,
  slotId: string,
  discardCardUids: string[] = [],
  coinsSpent = 0,
  compassDiscount = 0,
  travelDiscount: TravelIcon[] = [],
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const site = state.boardSites[slotId];
  if (!site || site.siteDefId !== null) {
    return { ok: false, state: prevState, error: '이미 공개된 발굴지입니다.' };
  }
  if (player.workersAvailable <= 0) {
    return { ok: false, state: prevState, error: '배치할 수 있는 탐험가 말이 없습니다.' };
  }
  const slotMeta = getSiteSlotMeta(state.boardId, slotId);
  if (!slotMeta) return { ok: false, state: prevState, error: '유효하지 않은 발굴지 슬롯입니다.' };

  const totalCompassDiscount = compassDiscount + (state.pendingDigDiscount?.compassDiscount ?? 0);
  const totalTravelDiscount = [...travelDiscount, ...(state.pendingDigDiscount?.travelDiscount ?? [])];

  const needCompass = Math.max(0, slotMeta.compassCost - totalCompassDiscount);
  if (player.resources.compass < needCompass) {
    return { ok: false, state: prevState, error: `나침반이 부족합니다 (필요 ${needCompass}개).` };
  }

  const payRes = payTravelCost(
    state,
    player,
    slotMeta.travelCost,
    discardCardUids,
    coinsSpent,
    totalTravelDiscount,
  );
  if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };

  player.resources.compass -= needCompass;
  const newSiteId =
    slotMeta.tier === 'level2' ? state.siteL2Deck.shift() : state.siteL1Deck.shift();
  if (!newSiteId) {
    return { ok: false, state: prevState, error: '해당 단계 발굴지 타일이 모두 소진되었습니다.' };
  }

  site.siteDefId = newSiteId;
  site.occupants.push(player.index);
  player.workersAvailable -= 1;
  state.pendingDigDiscount = null;
  state.mainActionUsedThisTurn = true;

  // 우상 획득 및 즉시 보너스 발동 (I단계 1개, II단계 2개)
  let idolMsg = '';
  if (site.idolIds.length > 0) {
    const acquiredIdols = [...site.idolIds];
    site.idolIds = [];
    player.idolsOnBoard += acquiredIdols.length;
    const bonusTexts: string[] = [];
    for (const idolId of acquiredIdols) {
      const idol = IDOL_MAP[idolId];
      if (!idol) continue;
      bonusTexts.push(`${idol.nameKo}(${idol.textKo})`);
      if (idol.bonus === 'coin') player.resources.coin += 1;
      if (idol.bonus === 'compass') player.resources.compass += 1;
      if (idol.bonus === 'tablet') player.resources.tablet += 1;
      if (idol.bonus === 'upgrade') {
        grantResourceBundle(state, player.index, { upgrade: 1 }, idol.nameKo);
      }
      if (idol.bonus === 'exile') {
        grantResourceBundle(state, player.index, { exile: 1 }, idol.nameKo);
      }
      if (idol.bonus === 'refresh_assistant') {
        grantResourceBundle(state, player.index, { refreshAssistant: 1 }, idol.nameKo);
      }
    }
    idolMsg = ` + 우상 ${acquiredIdols.length}개 [${bonusTexts.join(', ')}]`;
  }

  // 캠페인 2챕터: I단계 보급 도구 카드 무료 획득
  let supplyItemMsg = '';
  if (site.bonusItemCard) {
    const bonusCard = site.bonusItemCard;
    site.bonusItemCard = null;
    player.deck.push(bonusCard);
    if (state.campaign) {
      state.campaign.supplyItemsCollected += 1;
    }
    const itemName = ALL_CARD_DEFS[bonusCard.defId]?.nameKo ?? bonusCard.defId;
    supplyItemMsg = ` + 보급 도구 [${itemName}] (덱 아래)`;
  }

  // 수호자 등장
  let guardMsg = '';
  if (state.guardianDeck.length > 0) {
    site.guardianId = state.guardianDeck.shift() ?? null;
    if (site.guardianId) {
      guardMsg = ` · 수호자 [${GUARDIAN_MAP[site.guardianId].nameKo}] 출현!`;
    }
  }

  const def = ALL_SITE_DEFS[newSiteId];
  grantResourceBundle(state, player.index, def.reward, def.nameKo);
  addLog(state, player.index, `미개척지 [${def.nameKo}] 발견!${idolMsg}${supplyItemMsg}${guardMsg}`, 'good');
  return { ok: true, state };
}

/** 3. 수호자 극복 (Overcome Guardian) */
export function executeOvercomeGuardian(
  prevState: ArnakGameState,
  slotId: string,
  discardCardUids: string[] = [],
  coinsSpent = 0,
  free = false,
): ActionResult {
  if (!free) {
    const err = ensureCanMainAction(prevState);
    if (err) return { ok: false, state: prevState, error: err };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const site = state.boardSites[slotId];
  if (!site || !site.guardianId) {
    return { ok: false, state: prevState, error: '해당 위치에 극복할 수호자가 없습니다.' };
  }
  if (!free && !site.occupants.includes(player.index)) {
    return { ok: false, state: prevState, error: '내 탐험가가 배치된 유적지의 수호자만 극복할 수 있습니다.' };
  }

  const guard = GUARDIAN_MAP[site.guardianId];
  if (!free) {
    const cost = guard.overcomeCost;
    if (cost.resources && !canPayResources(player, cost.resources)) {
      return { ok: false, state: prevState, error: '수호자 극복에 필요한 자원이 부족합니다.' };
    }
    if (cost.travel && cost.travel.length > 0) {
      const payRes = payTravelCost(state, player, cost.travel, discardCardUids, coinsSpent);
      if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };
    } else if (cost.discard && cost.discard > 0) {
      const availableDiscard = discardCardUids.filter((u) => player.hand.some((h) => h.uid === u));
      if (availableDiscard.length < cost.discard) {
        return { ok: false, state: prevState, error: `버릴 카드 ${cost.discard}장을 선택해야 합니다.` };
      }
      for (const uid of availableDiscard.slice(0, cost.discard)) {
        discardCardToPlayOrDiscard(player, uid, true);
      }
    }
    if (cost.resources) spendResources(player, cost.resources);
    state.mainActionUsedThisTurn = true;
  }

  site.guardianId = null;
  player.overcomeGuardians.push({ defId: guard.id, boonUsed: false });
  addLog(state, player.index, `수호자 [${guard.nameKo}] 극복! (+5 VP · ${guard.boonTextKo})`, 'vp');
  return { ok: true, state };
}

/** 4. 카드 구매 (도구 -> 기본 덱 맨 아래 / 유물 -> 즉시 무료 발동 후 플레이 영역) */
export function executeBuyCard(
  prevState: ArnakGameState,
  marketIndex: number | null,
  fromDeckTopKind?: 'item' | 'artifact',
  discount = 0,
  isFreeActionOverride = false,
  destination: 'default' | 'hand' | 'deck_top' = 'default',
): ActionResult {
  if (!isFreeActionOverride) {
    const err = ensureCanMainAction(prevState);
    if (err) return { ok: false, state: prevState, error: err };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);

  let boughtCard: CardInstance | null = null;
  let def: ArnakCardDef | null = null;

  if (marketIndex !== null) {
    const card = state.market[marketIndex];
    if (!card) return { ok: false, state: prevState, error: '해당 시장 슬롯이 비어 있습니다.' };
    boughtCard = card;
    def = ALL_CARD_DEFS[card.defId];
  } else if (fromDeckTopKind === 'item') {
    const card = state.itemDeck.shift();
    if (!card) return { ok: false, state: prevState, error: '도구 덱이 비어 있습니다.' };
    boughtCard = card;
    def = ALL_CARD_DEFS[card.defId];
  } else if (fromDeckTopKind === 'artifact') {
    const card = state.artifactDeck.shift();
    if (!card) return { ok: false, state: prevState, error: '유물 덱이 비어 있습니다.' };
    boughtCard = card;
    def = ALL_CARD_DEFS[card.defId];
  }

  if (!boughtCard || !def) {
    return { ok: false, state: prevState, error: '구매할 카드를 찾을 수 없습니다.' };
  }

  const actualCost = Math.max(0, def.cost - discount);
  if (def.kind === 'item') {
    if (player.resources.coin < actualCost) {
      return { ok: false, state: prevState, error: `코인이 부족합니다 (필요 ${actualCost}개).` };
    }
    player.resources.coin -= actualCost;
    if (destination === 'hand') {
      player.hand.push(boughtCard);
    } else if (destination === 'deck_top') {
      player.deck.unshift(boughtCard);
    } else {
      player.deck.push(boughtCard); // 도구는 기본 덱 맨 아래
    }
  } else if (def.kind === 'artifact') {
    if (player.resources.compass < actualCost) {
      return { ok: false, state: prevState, error: `나침반이 부족합니다 (필요 ${actualCost}개).` };
    }
    player.resources.compass -= actualCost;
    player.playArea.push(boughtCard); // 유물은 즉시 발동
  }

  if (marketIndex !== null) {
    refillMarketSlotWithSlide(state, marketIndex);
  }

  if (!isFreeActionOverride) {
    state.mainActionUsedThisTurn = true;
  }

  addLog(
    state,
    player.index,
    `${def.kind === 'item' ? '도구' : '유물'} [${def.nameKo}] 구매 (${actualCost}${def.kind === 'item' ? '코인' : '나침반'})`,
    'good',
  );

  // 유물 구매 시 즉시 무료 효과 발동
  if (def.kind === 'artifact') {
    applyCardEffect(state, player.index, boughtCard, def, true);
  }
  return { ok: true, state };
}

/** 5. 손패 카드 플레이 (⚡ 무료 또는 주요 행동 · 유물은 석판 1개 지불) */
export function executePlayCard(prevState: ArnakGameState, cardUid: string): ActionResult {
  if (prevState.phase !== 'playing') {
    return { ok: false, state: prevState, error: '게임 진행 중이 아닙니다.' };
  }
  if (prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '진행 중인 선택 효과부터 완료하세요.' };
  }

  const playerOrig = getActivePlayer(prevState);
  const cardOrig = playerOrig.hand.find((c) => c.uid === cardUid);
  if (!cardOrig) return { ok: false, state: prevState, error: '손패에서 카드를 찾을 수 없습니다.' };
  const def = ALL_CARD_DEFS[cardOrig.defId];
  if (!def || def.kind === 'fear') {
    return { ok: false, state: prevState, error: '공포 카드는 효과로 사용할 수 없고 이동 아이콘(신발)으로만 버릴 수 있습니다.' };
  }

  if (!def.isFreeAction && prevState.mainActionUsedThisTurn) {
    return { ok: false, state: prevState, error: '이번 턴의 주요 행동을 이미 사용했습니다.' };
  }
  if (def.kind === 'artifact' && playerOrig.resources.tablet < 1) {
    return { ok: false, state: prevState, error: '유물을 손에서 사용하려면 석판 1개가 필요합니다.' };
  }

  const preCheckErr = validatePlayCard(prevState, playerOrig, cardOrig, def);
  if (preCheckErr) {
    return { ok: false, state: prevState, error: preCheckErr };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const idx = player.hand.findIndex((c) => c.uid === cardUid);
  const [played] = player.hand.splice(idx, 1);

  if (def.kind === 'artifact') {
    player.resources.tablet -= 1;
  }

  const selfExileCodes = new Set([
    'exile_self_plane_dig',
    'exile_self_free_research',
    'exile_self_3_compass',
    'exile_self_artifact_4_discount',
    'exile_self_gain_item',
    'exile_self_overcome_guardian',
    'exile_self_draw_3',
  ]);

  if (selfExileCodes.has(def.effectCode)) {
    state.exilePile.push(played);
    player.exiledCount += 1;
  } else {
    player.playArea.push(played);
  }

  if (!def.isFreeAction) {
    state.mainActionUsedThisTurn = true;
  }

  addLog(state, player.index, `${def.isFreeAction ? '⚡ ' : ''}[${def.nameKo}] 사용`, 'info');
  applyCardEffect(state, player.index, played, def, false);
  return { ok: true, state };
}

function validatePlayCard(
  state: ArnakGameState,
  player: PlayerState,
  _card: CardInstance,
  def: ArnakCardDef,
): string | null {
  const sites = Object.values(state.boardSites);
  switch (def.effectCode) {
    case 'activate_any_l1':
      if (!sites.some((s) => s.tier === 'level1' && s.siteDefId !== null)) {
        return '아직 보드에 공개된 I단계 발굴지가 없습니다. 먼저 미개척지(나침반 3)를 개척하세요.';
      }
      return null;
    case 'activate_occupied_site': {
      const mySites = sites.filter((s) => s.occupants.includes(player.index) && s.siteDefId !== null);
      if (mySites.length === 0) {
        return '내 탐험가가 배치된 발굴지가 없습니다.';
      }
      if (mySites.every((s) => s.tier === 'level2') && player.resources.compass < 2) {
        return 'II단계 발굴지 재발동에는 나침반 2개가 필요합니다.';
      }
      return null;
    }
    case 'discard_draw_exile':
    case 'discard_to_jewel':
    case 'discard_draw_2':
    case 'art_discard_refresh_2_asst':
      if (player.hand.length < 2) {
        return '버릴 다른 손패 카드가 없습니다.';
      }
      return null;
    case 'plane_dig_discount':
    case 'exile_self_plane_dig':
    case 'draw_1_ship_discount_dig':
    case 'compass_1_boot_dig':
    case 'draw_1_car_discount_dig':
      if (player.workersAvailable < 1) {
        return '배치할 수 있는 탐험가 말이 없습니다.';
      }
      return null;
    case 'compass_to_jewel':
    case 'compass_to_tablet_arrowhead':
    case 'art_pay_compass_l2_stack':
      if (player.resources.compass < 1) {
        return '나침반이 1개 이상 필요합니다.';
      }
      return null;
    case 'compass_to_guardian':
      if (player.resources.compass < 1) {
        return '나침반이 1개 이상 필요합니다.';
      }
      if (!sites.some((s) => s.guardianId !== null && s.occupants.includes(player.index))) {
        return '내 탐험가가 점유 중인 유적지에 수호자가 없습니다.';
      }
      return null;
    case 'exile_self_gain_item': {
      const hasMarketItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
      if (!hasMarketItem && state.itemDeck.length === 0) {
        return '획득할 수 있는 도구 카드가 시장과 덱에 없습니다.';
      }
      return null;
    }
    case 'exile_self_free_research': {
      if (!(player.bookTier < player.glassTier && player.bookTier < 7)) {
        return '노트북을 전진할 수 없습니다. 먼저 돋보기를 전진하세요.';
      }
      const nextTierDef = RESEARCH_TRACKS[state.boardId][player.bookTier + 1];
      const curSpace = player.bookSpace ?? 0;
      const hasConnected =
        !nextTierDef.spaces ||
        nextTierDef.spaces.some((sp) => player.bookTier === 0 || sp.fromSpaces.includes(curSpace));
      if (!hasConnected) {
        return '현재 노트북 위치에서 연결된 다음 연구 칸이 없습니다.';
      }
      return null;
    }
    case 'exile_self_artifact_4_discount': {
      const canBuy = state.market.some((c) => {
        if (!c) return false;
        const mDef = ALL_CARD_DEFS[c.defId];
        return mDef?.kind === 'artifact' && Math.max(0, mDef.cost - 4) <= player.resources.compass;
      });
      if (!canBuy) {
        return '시장에 할인(나침반 -4) 구매할 수 있는 유물이 없습니다.';
      }
      return null;
    }
    case 'exile_self_overcome_guardian':
      if (!sites.some((s) => s.guardianId !== null && !s.occupants.some((o) => o !== player.index))) {
        return '다른 탐험가가 없는 유적지의 수호자가 없습니다.';
      }
      return null;
    case 'art_relocate_l1_basic':
      if (!sites.some((s) => s.occupants.includes(player.index))) {
        return '보드에 배치된 내 탐험가가 없습니다.';
      }
      if (!sites.some((s) => (s.tier === 'basic' || s.tier === 'level1') && s.siteDefId !== null && s.occupants.length === 0)) {
        return '이동할 수 있는 빈 기본/I단계 발굴지가 없습니다.';
      }
      return null;
    case 'art_relocate_basic':
      if (!sites.some((s) => s.occupants.includes(player.index))) {
        return '보드에 배치된 내 탐험가가 없습니다.';
      }
      if (!sites.some((s) => s.tier === 'basic' && s.siteDefId !== null && s.occupants.length === 0)) {
        return '이동할 수 있는 빈 기본 캠프가 없습니다.';
      }
      return null;
    case 'art_move_guardian_activate':
      if (!sites.some((s) => s.occupants.includes(player.index) && s.guardianId !== null)) {
        return '내 탐험가가 점유 중인 발굴지에 수호자가 없습니다.';
      }
      if (
        !sites.some(
          (s) =>
            (s.tier === 'basic' || s.tier === 'level1') &&
            s.siteDefId !== null &&
            s.occupants.length === 0 &&
            s.guardianId === null,
        )
      ) {
        return '수호자를 옮길 수 있는 빈 기본/I단계 발굴지가 없습니다.';
      }
      return null;
    case 'art_overcome_guardian':
      if (!sites.some((s) => s.guardianId !== null && s.occupants.includes(player.index))) {
        return '내 탐험가가 점유 중인 유적지에 수호자가 없습니다.';
      }
      return null;
    case 'art_free_basic_twice':
      if (player.workersAvailable < 1 || !sites.some((s) => s.tier === 'basic' && s.occupants.length === 0)) {
        return '남은 탐험가와 비어 있는 기본 캠프가 필요합니다.';
      }
      return null;
    case 'art_pay_coin_2_basic':
      if (player.resources.coin < 1) {
        return '코인이 1개 이상 필요합니다.';
      }
      return null;
    case 'art_return_idol_placeholder':
      if (!player.idolSlotsUsed.some(Boolean)) {
        return '되돌릴 수 있는 배치된 우상이 없습니다.';
      }
      return null;
    case 'art_exchange_assistant':
      if (player.assistants.length === 0 || !state.assistantStacks.some((st) => st.length > 0)) {
        return '교체할 내 조수와 공급처 조수가 모두 필요합니다.';
      }
      return null;
    case 'art_refresh_assistant':
      if (!player.assistants.some((a) => a.exhausted)) {
        return '재준비할 소진된 조수가 없습니다.';
      }
      return null;
    default:
      return null;
  }
}

function applyAssistantEffect(
  state: ArnakGameState,
  playerIndex: number,
  defId: string,
  gold: boolean,
  choice: 'resource' | 'travel' = 'resource',
): void {
  const player = state.players[playerIndex];
  const def = ASSISTANT_MAP[defId];
  if (!def) return;

  switch (def.id) {
    case 'assistant-1':
      player.resources.coin += gold ? 3 : 2;
      break;
    case 'assistant-2':
      player.resources.tablet += 1;
      if (gold) player.resources.coin += 1;
      break;
    case 'assistant-3':
      if (gold) {
        player.resources.arrowhead += 1;
      } else if (player.floatingTravel.length > 0) {
        player.floatingTravel.shift();
        player.resources.arrowhead += 1;
      } else if (player.hand.length > 0 || player.resources.coin >= 2) {
        state.pendingChoice = {
          kind: 'pay_boot_for_arrowhead',
          sourceLabel: def.nameKo,
        };
      }
      break;
    case 'assistant-4':
      if (player.resources.coin >= 1) {
        player.resources.coin -= 1;
        if (gold && choice === 'travel') player.resources.jewel += 1;
        else player.resources.arrowhead += 1;
      }
      break;
    case 'assistant-5':
      if (gold) player.resources.compass += 1;
      grantResourceBundle(state, playerIndex, { exile: 1 }, def.nameKo);
      break;
    case 'assistant-6':
      drawCards(player, 1);
      if (!gold && player.hand.length > 0) {
        state.pendingChoice = { kind: 'discard_from_hand', count: 1, optional: false, sourceLabel: def.nameKo };
      }
      break;
    case 'assistant-7':
      if (choice === 'travel') {
        if (gold) player.floatingTravel.push('plane', 'plane');
        else player.floatingTravel.push('plane');
      } else {
        player.resources.coin += gold ? 2 : 1;
      }
      break;
    case 'assistant-8':
      if (choice === 'travel') {
        if (gold) player.floatingTravel.push('car', 'car');
        else player.floatingTravel.push('car');
      } else {
        player.resources.compass += 1;
        if (gold) player.resources.coin += 1;
      }
      break;
    case 'assistant-9':
      if (choice === 'travel') {
        if (gold) player.floatingTravel.push('ship', 'ship');
        else player.floatingTravel.push('ship');
      } else {
        player.resources.compass += 1;
        if (gold) player.resources.coin += 1;
      }
      break;
    case 'assistant-10':
      state.pendingChoice = {
        kind: 'buy_with_discount',
        cardKind: choice === 'travel' ? 'artifact' : 'item',
        discount: gold ? 2 : 1,
        includeDeckTop: false,
        sourceLabel: def.nameKo,
      };
      break;
    case 'assistant-11':
      if (gold) player.resources.compass += 1;
      grantResourceBundle(state, playerIndex, { upgrade: 1 }, def.nameKo);
      break;
    case 'assistant-12':
      player.resources.compass += gold ? 2 : 1;
      break;
  }
}

function openExileChoiceExcluding(
  state: ArnakGameState,
  playerIndex: number,
  sourceLabel: string,
  excludeCardUid: string | undefined,
  thenReward?: ResourceBundle,
  thenPendingChoice?: PendingChoice,
): boolean {
  const player = state.players[playerIndex];
  const hasCandidate = [...player.hand, ...player.playArea].some((c) => c.uid !== excludeCardUid);
  if (!hasCandidate) {
    if (thenReward) grantResourceBundle(state, playerIndex, thenReward, sourceLabel);
    if (thenPendingChoice && !state.pendingChoice) {
      state.pendingChoice = thenPendingChoice;
    }
    addLog(state, playerIndex, `[${sourceLabel}] 추방할 다른 카드가 없습니다.`, 'warn');
    return false;
  }
  state.pendingChoice = {
    kind: 'exile_from_hand_or_play',
    count: 1,
    excludeCardUid,
    sourceLabel,
    thenReward,
    thenPendingChoice,
  };
  return true;
}

function applyCardEffect(
  state: ArnakGameState,
  playerIndex: number,
  card: CardInstance,
  def: ArnakCardDef,
  fromMarketBuy: boolean,
): void {
  const player = state.players[playerIndex];

  switch (def.effectCode) {
    case 'funding':
      player.resources.coin += 1;
      break;
    case 'art_no_fear_round':
      player.resources.arrowhead += 1;
      player.noFearThisRound = true;
      break;
    case 'explore':
      player.resources.compass += 1;
      break;
    case 'free_2_compass':
      player.resources.compass += 2;
      break;
    case 'free_2_coins':
      player.resources.coin += 2;
      break;
    case 'free_2_coins_or_pass_3':
      if (!state.mainActionUsedThisTurn && !fromMarketBuy) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'watch_2_coins', labelKo: '⚡ 코인 2개 획득 (계속 진행)' },
            { id: 'watch_pass_3_coins', labelKo: '패스하고 코인 3개 획득' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.coin += 2;
      }
      break;
    case 'free_coin_compass':
      player.resources.coin += 1;
      player.resources.compass += 1;
      break;
    case 'free_coin_compass_or_pass_3':
      if (!state.mainActionUsedThisTurn && !fromMarketBuy) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'chrono_now', labelKo: '⚡ 코인 1 + 나침반 1 (계속 진행)' },
            { id: 'chrono_pass_3', labelKo: '패스하고 나침반 3개 획득' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.coin += 1;
        player.resources.compass += 1;
      }
      break;
    case 'free_2_tablets':
      player.resources.tablet += 2;
      break;
    case 'art_2_tablets_or_pass_jewel':
      if (!fromMarketBuy) {
        state.pendingChoice = {
          kind: 'choose_binary_option',
          titleKo: `${def.nameKo} 효과 선택`,
          options: [
            { id: 'sundial_tablets', labelKo: '석판 2개 획득 (계속 진행)' },
            { id: 'sundial_pass_jewel', labelKo: '패스하고 보석 1개 획득' },
          ],
          sourceLabel: def.nameKo,
        };
      } else {
        player.resources.tablet += 2;
      }
      break;
    case 'draw_2':
      drawCards(player, 2);
      break;
    case 'art_draw_1':
      drawCards(player, 1);
      break;
    case 'draw_1_coin_compass':
      drawCards(player, 1);
      player.resources.coin += 1;
      player.resources.compass += 1;
      break;
    case 'art_draw_1_coin':
      drawCards(player, 1);
      player.resources.coin += 1;
      break;
    case 'art_draw_1_exile':
      drawCards(player, 1);
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'exile_compass':
      player.resources.compass += 1;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'exile_2_compass':
      player.resources.compass += 2;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'exile_tablet':
      player.resources.tablet += 1;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'exile_self_3_compass':
      player.resources.compass += 3;
      break;
    case 'exile_self_draw_3':
      drawCards(player, 3);
      break;
    case 'exile_self_free_research':
      if (player.bookTier < player.glassTier && player.bookTier < 7) {
        const nextBookDef = RESEARCH_TRACKS[state.boardId][player.bookTier + 1];
        const curBookSpace = player.bookSpace ?? 0;
        const connectedIdxs = nextBookDef.spaces
          ? nextBookDef.spaces
              .map((sp, idx) =>
                player.bookTier === 0 || sp.fromSpaces.includes(curBookSpace) ? idx : -1,
              )
              .filter((idx) => idx !== -1)
          : nextBookDef.costs.map((_, idx) => idx);
        if (connectedIdxs.length > 1) {
          state.pendingChoice = {
            kind: 'research_with_discount',
            discountOptions: [{}],
            freeBookOnly: true,
            sourceLabel: def.nameKo,
          };
        } else {
          advanceResearchInternal(state, playerIndex, 'book', connectedIdxs[0] ?? 0, true);
        }
      } else {
        player.resources.compass += 1;
      }
      break;
    case 'compass_per_idol':
      player.resources.compass += Math.min(3, player.idolsOnBoard);
      break;
    case 'compass_per_guardian': {
      const guardedMySites = Object.values(state.boardSites).filter(
        (s) => s.occupants.includes(playerIndex) && s.guardianId !== null,
      ).length;
      player.resources.compass += Math.min(3, guardedMySites + player.overcomeGuardians.length);
      break;
    }
    case 'coin_and_compass_per_worker': {
      const placed = player.workersTotal - player.workersAvailable;
      player.resources.coin += 1;
      player.resources.compass += placed;
      break;
    }
    case 'compass_to_jewel':
      if (player.resources.compass >= 1) {
        player.resources.compass -= 1;
        player.resources.jewel += 1;
      }
      break;
    case 'compass_to_tablet_arrowhead':
      if (player.resources.compass >= 1) {
        player.resources.compass -= 1;
        player.resources.tablet += 1;
        player.resources.arrowhead += 1;
      }
      break;
    case 'compass_to_guardian':
      if (player.resources.compass >= 1) {
        if (Object.values(state.boardSites).some((s) => s.guardianId !== null && s.occupants.includes(playerIndex))) {
          player.resources.compass -= 1;
          state.pendingChoice = {
            kind: 'overcome_guardian_free',
            requireUnoccupiedByOthers: false,
            requireMyOccupied: true,
            mandatory: true,
            sourceLabel: def.nameKo,
          };
        } else {
          addLog(state, playerIndex, `[${def.nameKo}] 내 점유지에 극복할 수호자가 없습니다.`, 'warn');
        }
      }
      break;
    case 'exile_self_overcome_guardian':
      state.pendingChoice = {
        kind: 'overcome_guardian_free',
        requireUnoccupiedByOthers: true,
        mandatory: true,
        sourceLabel: def.nameKo,
      };
      break;
    case 'art_overcome_guardian':
      if (Object.values(state.boardSites).some((s) => s.guardianId !== null && s.occupants.includes(playerIndex))) {
        state.pendingChoice = {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          mandatory: true,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 내 점유지에 극복할 수호자가 없습니다.`, 'warn');
      }
      break;
    case 'discard_draw_exile':
      state.pendingChoice = {
        kind: 'discard_from_hand',
        count: 1,
        optional: false,
        sourceLabel: def.nameKo,
        thenReward: { draw: 1 },
        thenPendingChoice: {
          kind: 'exile_from_hand_or_play',
          count: 1,
          excludeCardUid: card.uid,
          sourceLabel: def.nameKo,
        },
      };
      break;
    case 'discard_to_jewel':
      state.pendingChoice = {
        kind: 'discard_from_hand',
        count: 1,
        optional: false,
        sourceLabel: def.nameKo,
        thenReward: { jewel: 1 },
      };
      break;
    case 'discard_draw_2':
      state.pendingChoice = {
        kind: 'discard_from_hand',
        count: 1,
        optional: false,
        sourceLabel: def.nameKo,
        thenReward: { draw: 2 },
      };
      break;
    case 'art_discard_refresh_2_asst':
      if (player.hand.length > 0) {
        state.pendingChoice = {
          kind: 'discard_from_hand',
          count: 1,
          optional: false,
          sourceLabel: def.nameKo,
          thenReward: { refreshAssistant: 2 },
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 버릴 손패가 없습니다.`, 'warn');
      }
      break;
    case 'art_refresh_assistant':
      grantResourceBundle(state, playerIndex, { refreshAssistant: 1 }, def.nameKo);
      break;
    case 'army_knife':
      state.pendingChoice = {
        kind: 'army_knife_pick',
        remaining: 2,
        chosen: [],
        excludeCardUid: card.uid,
        sourceLabel: def.nameKo,
      };
      break;
    case 'activate_unoccupied_basic':
      player.resources.compass += 1;
      if (Object.values(state.boardSites).some((s) => s.tier === 'basic' && s.occupants.length === 0)) {
        state.pendingChoice = {
          kind: 'activate_site_free',
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          times: 1,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 비어 있는 기본 캠프가 없어 나침반 +1만 획득했습니다.`, 'warn');
      }
      break;
    case 'activate_any_basic':
      state.pendingChoice = {
        kind: 'activate_site_free',
        allowedTiers: ['basic'],
        mustBeEmpty: false,
        times: 1,
        sourceLabel: def.nameKo,
      };
      break;
    case 'activate_any_l1':
      state.pendingChoice = {
        kind: 'activate_site_free',
        allowedTiers: ['level1'],
        mustBeEmpty: false,
        times: 1,
        sourceLabel: def.nameKo,
      };
      break;
    case 'activate_occupied_site': {
      const occupiedList = Object.values(state.boardSites).filter(
        (s) => s.occupants.includes(playerIndex) && s.siteDefId !== null,
      );
      if (occupiedList.length > 1) {
        state.pendingChoice = {
          kind: 'activate_site_free',
          allowedTiers: ['basic', 'level1', 'level2'],
          mustBeEmpty: false,
          onlyMyOccupied: true,
          times: 1,
          sourceLabel: def.nameKo,
        };
      } else if (occupiedList.length === 1) {
        const occupied = occupiedList[0];
        const sDef = ALL_SITE_DEFS[occupied.siteDefId!];
        if (occupied.tier === 'level2') {
          if (player.resources.compass < 2) {
            addLog(state, playerIndex, `[${def.nameKo}] II단계 발굴지 재발동에는 나침반 2개가 필요합니다.`, 'warn');
            break;
          }
          player.resources.compass -= 2;
        }
        grantResourceBundle(state, playerIndex, sDef.reward, def.nameKo);
      }
      break;
    }
    case 'plane_dig_discount':
      state.pendingDigDiscount = {
        travelDiscount: ['plane'],
        compassDiscount: 2,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      addLog(state, playerIndex, `[${def.nameKo}] 비행기 1개 + (신규 개척 시) 나침반 2개 할인으로 발굴지를 선택하세요!`, 'good');
      break;
    case 'exile_self_plane_dig':
      state.pendingDigDiscount = {
        travelDiscount: ['plane'],
        compassDiscount: 3,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      addLog(state, playerIndex, `[${def.nameKo}] 비행기 1개 + (신규 개척 시) 나침반 3개 할인으로 발굴지를 선택하세요!`, 'good');
      break;
    case 'draw_1_ship_discount_dig':
      drawCards(player, 1);
      state.pendingDigDiscount = {
        travelDiscount: ['ship'],
        compassDiscount: 0,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      addLog(state, playerIndex, `[${def.nameKo}] 1장 드로우 완료! 배 1개 할인으로 발굴지를 선택하세요!`, 'good');
      break;
    case 'draw_1_car_discount_dig':
      drawCards(player, 1);
      state.pendingDigDiscount = {
        travelDiscount: ['car'],
        compassDiscount: 0,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      addLog(state, playerIndex, `[${def.nameKo}] 1장 드로우 완료! 자동차 1개 할인으로 발굴지를 선택하세요!`, 'good');
      break;
    case 'compass_1_boot_dig':
      player.resources.compass += 1;
      state.pendingDigDiscount = {
        travelDiscount: ['boot', 'boot'],
        compassDiscount: 0,
        sourceLabel: def.nameKo,
      };
      state.mainActionUsedThisTurn = false;
      addLog(state, playerIndex, `[${def.nameKo}] 나침반 +1! 신발 2개 할인으로 발굴지를 선택하세요!`, 'good');
      break;
    case 'buy_item_3_discount':
      state.pendingChoice = {
        kind: 'buy_with_discount',
        cardKind: 'item',
        discount: 3,
        includeDeckTop: true,
        sourceLabel: def.nameKo,
      };
      break;
    case 'buy_artifact_3_discount':
      state.pendingChoice = {
        kind: 'buy_with_discount',
        cardKind: 'artifact',
        discount: 3,
        includeDeckTop: true,
        sourceLabel: def.nameKo,
      };
      break;
    case 'exile_self_artifact_4_discount':
      state.pendingChoice = {
        kind: 'buy_with_discount',
        cardKind: 'artifact',
        discount: 4,
        includeDeckTop: false,
        sourceLabel: def.nameKo,
      };
      break;
    case 'exile_self_gain_item': {
      const hasMarketItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
      if (hasMarketItem || state.itemDeck.length > 0) {
        state.pendingChoice = {
          kind: 'buy_with_discount',
          cardKind: 'item',
          discount: 99,
          includeDeckTop: !hasMarketItem,
          toHand: true,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 획득할 도구 카드가 없습니다.`, 'warn');
      }
      break;
    }
    case 'coin_1_draw_bottom':
      player.resources.coin += 1;
      if (player.deck.length > 0) {
        const bottom = player.deck.pop()!;
        player.hand.push(bottom);
      }
      break;
    case 'art_gain_item_top': {
      const hasMarketItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
      if (hasMarketItem || state.itemDeck.length > 0) {
        state.pendingChoice = {
          kind: 'buy_with_discount',
          cardKind: 'item',
          discount: 99,
          includeDeckTop: !hasMarketItem,
          toDeckTop: true,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 획득할 도구 카드가 없습니다.`, 'warn');
      }
      break;
    }
    case 'art_exile_2_coins':
      player.resources.coin += 2;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'art_exile_arrowhead':
      player.resources.arrowhead += 1;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid);
      break;
    case 'art_exile_activate_basic': {
      const hasEmptyBasic = Object.values(state.boardSites).some(
        (s) => s.tier === 'basic' && s.occupants.length === 0,
      );
      const freeBasicChoice: PendingChoice | undefined = hasEmptyBasic
        ? {
            kind: 'activate_site_free',
            allowedTiers: ['basic'],
            mustBeEmpty: true,
            times: 1,
            sourceLabel: def.nameKo,
          }
        : undefined;
      openExileChoiceExcluding(state, playerIndex, def.nameKo, card.uid, undefined, freeBasicChoice);
      break;
    }
    case 'art_fear_4_coins':
      grantResourceBundle(state, playerIndex, { fear: 1, coin: 4 }, def.nameKo);
      break;
    case 'art_fear_jewel':
      grantResourceBundle(state, playerIndex, { fear: 1, jewel: 1 }, def.nameKo);
      break;
    case 'art_fear_coin_3_tablets':
      grantResourceBundle(state, playerIndex, { fear: 1, coin: 1, tablet: 3 }, def.nameKo);
      break;
    case 'art_fear_2_arrowheads':
      grantResourceBundle(state, playerIndex, { fear: 1, arrowhead: 2 }, def.nameKo);
      break;
    case 'art_upgrade_3_coins':
      player.resources.coin += 3;
      grantResourceBundle(state, playerIndex, { upgrade: 1 }, def.nameKo);
      break;
    case 'art_upgrade_2_coins':
      player.resources.coin += 2;
      grantResourceBundle(state, playerIndex, { upgrade: 1 }, def.nameKo);
      break;
    case 'art_return_idol_placeholder': {
      const lastUsed = player.idolSlotsUsed.lastIndexOf(true);
      if (lastUsed !== -1) player.idolSlotsUsed[lastUsed] = false;
      break;
    }
    case 'art_recall_worker_plane': {
      const occSites = Object.values(state.boardSites).filter((s) => s.occupants.includes(playerIndex));
      if (occSites.length > 1) {
        state.pendingChoice = {
          kind: 'recall_worker',
          sourceLabel: def.nameKo,
        };
      } else if (occSites.length === 1) {
        occSites[0].occupants = occSites[0].occupants.filter((x) => x !== playerIndex);
        player.workersAvailable += 1;
      }
      player.allTravelPlaneThisRound = true;
      break;
    }
    case 'art_relocate_l1_basic': {
      const hasMyWorker = Object.values(state.boardSites).some((s) => s.occupants.includes(playerIndex));
      const hasDest = Object.values(state.boardSites).some(
        (s) => (s.tier === 'basic' || s.tier === 'level1') && s.siteDefId !== null && s.occupants.length === 0,
      );
      if (hasMyWorker && hasDest) {
        state.pendingChoice = {
          kind: 'relocate_worker',
          allowedTiers: ['basic', 'level1'],
          mustBeEmpty: true,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 이동할 탐험가 또는 빈 기본/I단계 발굴지가 없습니다.`, 'warn');
      }
      break;
    }
    case 'art_relocate_basic': {
      const hasMyWorker = Object.values(state.boardSites).some((s) => s.occupants.includes(playerIndex));
      const hasDest = Object.values(state.boardSites).some(
        (s) => s.tier === 'basic' && s.siteDefId !== null && s.occupants.length === 0,
      );
      if (hasMyWorker && hasDest) {
        state.pendingChoice = {
          kind: 'relocate_worker',
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 이동할 탐험가 또는 빈 기본 캠프가 없습니다.`, 'warn');
      }
      break;
    }
    case 'art_move_guardian_activate': {
      const hasMyGuarded = Object.values(state.boardSites).some(
        (s) => s.occupants.includes(playerIndex) && s.guardianId !== null,
      );
      const hasDest = Object.values(state.boardSites).some(
        (s) =>
          (s.tier === 'basic' || s.tier === 'level1') &&
          s.siteDefId !== null &&
          s.occupants.length === 0 &&
          s.guardianId === null,
      );
      if (hasMyGuarded && hasDest) {
        state.pendingChoice = {
          kind: 'move_guardian_and_activate',
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 내 점유지 수호자 또는 이동할 빈 발굴지가 없습니다.`, 'warn');
      }
      break;
    }
    case 'art_free_basic_twice': {
      const hasEmptyBasic = Object.values(state.boardSites).some(
        (s) => s.tier === 'basic' && s.occupants.length === 0,
      );
      if (hasEmptyBasic && player.workersAvailable > 0) {
        state.pendingChoice = {
          kind: 'activate_site_free',
          allowedTiers: ['basic'],
          mustBeEmpty: true,
          times: 2,
          placeWorkerFree: true,
          sourceLabel: def.nameKo,
        };
      }
      break;
    }
    case 'art_l1_stack_top': {
      const topL1 = state.siteL1Deck.shift();
      if (topL1) {
        grantResourceBundle(state, playerIndex, ALL_SITE_DEFS[topL1].reward, def.nameKo);
        state.siteL1Deck.push(topL1);
      }
      break;
    }
    case 'art_pay_compass_l2_stack':
      if (player.resources.compass >= 1) {
        player.resources.compass -= 1;
        const topL2 = state.siteL2Deck.shift();
        if (topL2) {
          grantResourceBundle(state, playerIndex, ALL_SITE_DEFS[topL2].reward, def.nameKo);
          state.siteL2Deck.push(topL2);
        }
      }
      break;
    case 'art_pay_coin_2_basic':
      if (player.resources.coin >= 1) {
        player.resources.coin -= 1;
        state.pendingChoice = {
          kind: 'activate_site_free',
          allowedTiers: ['basic'],
          mustBeEmpty: false,
          times: 2,
          excludedSlotIds: [],
          mandatory: true,
          sourceLabel: def.nameKo,
        };
      }
      break;
    case 'art_draw_2_bottom_keep_1':
      if (player.deck.length > 0) {
        const picked: CardInstance[] = [];
        for (let i = 0; i < 2 && player.deck.length > 0; i += 1) {
          picked.push(player.deck.pop()!);
        }
        state.pendingChoice = {
          kind: 'pick_card_from_list',
          cards: picked,
          keepCount: 1,
          topDeckCount: 0,
          discardRest: true,
          step: 'keep',
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 덱이 비어 있어 카드를 볼 수 없습니다.`, 'warn');
      }
      break;
    case 'art_draw_3_keep_1_top_1':
      if (player.deck.length > 0) {
        const picked = player.deck.splice(0, 3);
        state.pendingChoice = {
          kind: 'pick_card_from_list',
          cards: picked,
          keepCount: 1,
          topDeckCount: 1,
          discardRest: true,
          step: 'keep',
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 덱이 비어 있어 카드를 볼 수 없습니다.`, 'warn');
      }
      break;
    case 'art_research_discount':
      state.pendingChoice = {
        kind: 'research_with_discount',
        discountOptions: [{ arrowhead: 1 }, { tablet: 2 }],
        sourceLabel: def.nameKo,
      };
      break;
    case 'art_research_jewel_discount':
      state.pendingChoice = {
        kind: 'research_with_discount',
        discountOptions: [{ jewel: 1 }],
        sourceLabel: def.nameKo,
      };
      break;
    case 'art_use_gold_supply_assistant':
      player.resources.coin += 1;
      if (state.assistantStacks.some((st) => st.length > 0)) {
        state.pendingChoice = {
          kind: 'use_supply_assistant',
          gold: true,
          sourceLabel: def.nameKo,
        };
      }
      break;
    case 'art_2_coins_silver_supply_assistant':
      player.resources.coin += 2;
      if (state.assistantStacks.some((st) => st.length > 0)) {
        state.pendingChoice = {
          kind: 'use_supply_assistant',
          gold: false,
          sourceLabel: def.nameKo,
        };
      }
      break;
    case 'art_exchange_assistant':
      if (player.assistants.length > 0 && state.assistantStacks.some((st) => st.length > 0)) {
        state.pendingChoice = {
          kind: 'exchange_assistant',
          sourceLabel: def.nameKo,
        };
      }
      break;
    case 'art_exile_market_item_gain_exiled': {
      let exiledIdx = -1;
      for (let i = state.market.length - 1; i >= 0; i -= 1) {
        const mc = state.market[i];
        if (mc && ALL_CARD_DEFS[mc.defId]?.kind === 'item') {
          exiledIdx = i;
          break;
        }
      }
      if (exiledIdx !== -1) {
        const mCard = state.market[exiledIdx]!;
        state.exilePile.push(mCard);
        refillMarketSlotWithSlide(state, exiledIdx);
        addLog(state, playerIndex, `[${def.nameKo}] 시장의 [${ALL_CARD_DEFS[mCard.defId].nameKo}] 추방`, 'info');
      }
      if (state.exilePile.some((c) => ALL_CARD_DEFS[c.defId]?.kind === 'item')) {
        state.pendingChoice = {
          kind: 'pick_exiled_item',
          sourceLabel: def.nameKo,
        };
      }
      break;
    }
    default:
      break;
  }
}

function advanceResearchInternal(
  state: ArnakGameState,
  playerIndex: number,
  track: 'glass' | 'book',
  costIndex: number,
  free = false,
  discount: Partial<Record<ResourceKey, number>> = {},
): { ok: boolean; error?: string } {
  const player = state.players[playerIndex];
  const curTier = track === 'glass' ? player.glassTier : player.bookTier;
  const maxTier = track === 'glass' ? 8 : 7;
  if (curTier >= maxTier) return { ok: false, error: '이미 최대 연구 단계입니다.' };

  const nextTier = curTier + 1;
  if (track === 'book' && nextTier > player.glassTier) {
    return { ok: false, error: '노트북은 돋보기보다 앞설 수 없습니다.' };
  }

  const tierDef = RESEARCH_TRACKS[state.boardId][nextTier];
  const spaces = tierDef.spaces;
  const curSpaceRaw = track === 'glass' ? (player.glassSpace ?? 0) : (player.bookSpace ?? 0);
  const prevSpacesLen = RESEARCH_TRACKS[state.boardId][curTier]?.spaces?.length ?? 1;
  const curSpace = curTier === 0 ? 0 : Math.min(curSpaceRaw, Math.max(0, prevSpacesLen - 1));

  // 다리(경로) 연결 제약 검증
  if (spaces && spaces.length > 0) {
    const targetSpace = spaces[costIndex];
    if (!targetSpace) {
      return { ok: false, error: '유효하지 않은 연구 칸입니다.' };
    }
    if (curTier > 0 && !targetSpace.fromSpaces.includes(curSpace)) {
      return { ok: false, error: '현재 연구 위치에서 다리로 연결되지 않은 칸입니다.' };
    }
  }

  if (!free) {
    const rawCost = tierDef.costs[costIndex] ?? tierDef.costs[0];
    const costOpt = getEffectiveResearchCost(state, nextTier, rawCost);
    if (costOpt.idol) {
      // 뱀 사원 4단계: 슬롯 보너스에 배치하지 않은 상자(supply crate) 우상만 지불 가능
      const usedIdols = player.idolSlotsUsed.filter(Boolean).length;
      const availableCrateIdols = Math.max(0, player.idolsOnBoard - usedIdols);
      if (availableCrateIdols < costOpt.idol) {
        return {
          ok: false,
          error: '보너스 슬롯에 배치하지 않은 여분의 우상 1개가 필요합니다.',
        };
      }
      player.idolsOnBoard -= costOpt.idol;
    } else if (!canPayResources(player, costOpt, discount)) {
      return { ok: false, error: '연구 비용 자원이 부족합니다.' };
    }
    if (!costOpt.idol) spendResources(player, costOpt, discount);
  }

  const isCampaign2Rescue =
    state.mode === 'campaign' && state.campaign?.chapterId === 2 && nextTier === 4;

  if (track === 'glass') {
    player.glassTier = nextTier;
    player.glassSpace = costIndex;
    if (nextTier === 8 && player.templeReachOrder === null) {
      const taken =
        state.players.filter((p) => p.templeReachOrder !== null).length +
        (state.rival.active && state.rival.templeReachOrder !== null ? 1 : 0);
      player.templeReachOrder = Math.min(3, taken);
      const vp = TEMPLE_REACH_VP[player.templeReachOrder];
      addLog(state, playerIndex, `잃어버린 사원 정상 도달! (${vp} VP)`, 'vp');
    }
    // 뱀 사원 돋보기 4단계: 연구 트랙 구출 조수 더미에서 고용 (캠페인 2장은 스토리 마커에서 통합 1회 처리)
    if (state.boardId === 'snake' && nextTier === 4 && !isCampaign2Rescue) {
      if (
        (state.snakeTrackAssistants?.length ?? 0) > 0 &&
        player.assistants.length < getMaxAssistants(state)
      ) {
        enqueuePendingChoice(state, {
          kind: 'hire_assistant',
          fromSnakeTrack: true,
          sourceLabel: '뱀 사원 구출 조수',
        });
      } else {
        addLog(state, playerIndex, '구출할 조수가 남아 있지 않거나 조수 한도에 도달했습니다.', 'info');
      }
    } else if (!isCampaign2Rescue) {
      grantResourceBundle(state, playerIndex, tierDef.glassReward, '연구 보상');
    }
  } else {
    player.bookTier = nextTier;
    player.bookSpace = costIndex;
    const br = tierDef.bookReward;
    grantResourceBundle(state, playerIndex, br, '연구 보상');
    if (br.freeArtifact) {
      const hasMarketArtifact = state.market.some(
        (c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact',
      );
      if (hasMarketArtifact || state.artifactDeck.length > 0) {
        enqueuePendingChoice(state, {
          kind: 'buy_with_discount',
          cardKind: 'artifact',
          discount: 99,
          includeDeckTop: !hasMarketArtifact,
          sourceLabel: '노트북 연구 (유물 무료 획득)',
        });
      } else {
        addLog(state, playerIndex, '획득할 유물 카드가 시장과 덱에 없습니다.', 'warn');
      }
    }
    if (br.freeGuardian) {
      const hasMyGuarded = Object.values(state.boardSites).some(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (hasMyGuarded) {
        enqueuePendingChoice(state, {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          sourceLabel: '노트북 연구',
        });
      } else {
        addLog(state, playerIndex, '[노트북 연구] 내 점유지에 극복할 수호자가 없습니다.', 'warn');
      }
    }
    if (br.activateLevel1) {
      enqueuePendingChoice(state, {
        kind: 'activate_site_free',
        allowedTiers: ['level1'],
        mustBeEmpty: false,
        times: 1,
        sourceLabel: '노트북 연구',
      });
    }
  }

  // 연구 보너스 토큰 선점 처리 (정확히 진입한 칸 costIndex 일치, 정상 뒷면 토큰은 돋보기 전용)
  const bonusSlot = state.researchBonusSlots.find(
    (s) =>
      s.tier === nextTier &&
      s.slotIndex === costIndex &&
      s.tokenId !== null &&
      (!s.faceDown || track === 'glass'),
  );
  if (bonusSlot && bonusSlot.tokenId) {
    const token = RESEARCH_BONUS_MAP[bonusSlot.tokenId];
    const isFaceDown = Boolean(bonusSlot.faceDown);
    bonusSlot.tokenId = null;
    if (token) {
      grantResourceBundle(
        state,
        playerIndex,
        token.reward,
        `${isFaceDown ? '사원 정상 ' : ''}연구 토큰 (${token.textKo})`,
      );
      addLog(
        state,
        playerIndex,
        `${isFaceDown ? '사원 정상 보너스 토큰' : '연구 보너스 토큰'} 획득: ${token.textKo}`,
        'good',
      );
    }
  }

  // 캠페인 스토리 마커 발동 (돋보기 전진 기준)
  if (track === 'glass' && state.mode === 'campaign' && state.campaign) {
    const chDef = KUTIL_CHAPTERS[state.campaign.chapterId];
    const marker = chDef.storyMarkers.find(
      (m) => m.tier === nextTier && !state.campaign!.triggeredStoryTiers.includes(m.tier),
    );
    if (marker) {
      state.campaign.triggeredStoryTiers.push(marker.tier);
      grantResourceBundle(state, playerIndex, marker.reward, marker.titleKo);
      if (state.campaign.chapterId === 4 && nextTier === 8) {
        state.campaign.campaignBonusVp += 10;
      }
      if (marker.rescueAssistant && player.assistants.length < getMaxAssistants(state)) {
        const hasSnakeTrackAsst = (state.snakeTrackAssistants?.length ?? 0) > 0;
        // 2챕터 생존자 구출: 뱀 사원 트랙 구출 조수가 남아있으면 거기서, 비었으면 공급처에서 1명만 구출
        enqueuePendingChoice(state, {
          kind: 'hire_assistant',
          fromSnakeTrack: hasSnakeTrackAsst ? true : undefined,
          isFree: true,
          sourceLabel: '생존 조종사 구출',
        });
      }
      state.campaign.pendingStoryEvent = {
        id: `story-c${chDef.id}-t${marker.tier}`,
        titleKo: marker.titleKo,
        bodyKo: marker.bodyKo,
        rewardSummaryKo: marker.rewardSummaryKo,
      };
      addLog(state, playerIndex, `[스토리] ${marker.titleKo} — ${marker.rewardSummaryKo}`, 'vp');
    }
  }

  return { ok: true };
}

/** 캠페인 스토리 이벤트 팝업 닫기 */
export function dismissCampaignStoryEvent(prevState: ArnakGameState): ArnakGameState {
  if (!prevState.campaign?.pendingStoryEvent) return prevState;
  const state = cloneArnakState(prevState);
  if (state.campaign) state.campaign.pendingStoryEvent = null;
  return state;
}

/** 캠페인 3챕터: 공포의 터널 다음 관문 수호자 돌파 */
export function executeOvercomeTunnelGuardian(
  prevState: ArnakGameState,
  discardCardUids: string[] = [],
  coinsSpent = 0,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  if (prevState.mode !== 'campaign' || !prevState.campaign || prevState.campaign.chapterId !== 3) {
    return { ok: false, state: prevState, error: '현재 챕터에는 공포의 터널이 없습니다.' };
  }

  const nextIdx = prevState.campaign.tunnelGuardians.findIndex((t) => !t.cleared);
  if (nextIdx === -1) {
    return { ok: false, state: prevState, error: '이미 공포의 터널 3관문을 모두 돌파했습니다.' };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const slot = state.campaign!.tunnelGuardians[nextIdx];
  const guard = GUARDIAN_MAP[slot.guardianId];
  const cost = guard.overcomeCost;

  if (cost.resources && !canPayResources(player, cost.resources)) {
    return { ok: false, state: prevState, error: '관문 수호자 극복에 필요한 자원이 부족합니다.' };
  }
  if (cost.travel && cost.travel.length > 0) {
    const payRes = payTravelCost(state, player, cost.travel, discardCardUids, coinsSpent);
    if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };
  } else if (cost.discard && cost.discard > 0) {
    const availableDiscard = discardCardUids.filter((u) => player.hand.some((h) => h.uid === u));
    if (availableDiscard.length < cost.discard) {
      return { ok: false, state: prevState, error: `버릴 카드 ${cost.discard}장을 선택해야 합니다.` };
    }
    for (const uid of availableDiscard.slice(0, cost.discard)) {
      discardCardToPlayOrDiscard(player, uid, true);
    }
  }
  if (cost.resources) spendResources(player, cost.resources);

  slot.cleared = true;
  player.overcomeGuardians.push({ defId: guard.id, boonUsed: false });
  state.mainActionUsedThisTurn = true;

  if (slot.stage === 1) {
    player.resources.compass += 2;
  } else if (slot.stage === 2) {
    player.resources.jewel += 1;
  } else if (slot.stage === 3) {
    state.campaign!.campaignBonusVp += 8;
    grantResourceBundle(state, player.index, { exile: 1 }, '공포의 터널 완주');
    state.campaign!.pendingStoryEvent = {
      id: 'tunnel-cleared',
      titleKo: '공포의 터널 돌파 완료!',
      bodyKo: '3마리의 관문 수호자를 모두 제압하고 지하 터널을 벗어났습니다! 최종 점수 +8 VP 보너스를 획득합니다.',
      rewardSummaryKo: '카드 1장 추방 · +8 VP 보너스',
    };
  }
  addLog(
    state,
    player.index,
    `공포의 터널 ${slot.stage}관문 [${guard.nameKo}] 돌파! (${slot.rewardSummaryKo})`,
    'vp',
  );
  return { ok: true, state };
}

/** 6. 연구 트랙 전진 (Research) */
export function executeResearch(
  prevState: ArnakGameState,
  track: 'glass' | 'book',
  costIndex = 0,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const res = advanceResearchInternal(state, player.index, track, costIndex, false);
  if (!res.ok) return { ok: false, state: prevState, error: res.error ?? '연구를 진행할 수 없습니다.' };

  state.mainActionUsedThisTurn = true;
  addLog(
    state,
    player.index,
    `${track === 'glass' ? '돋보기' : '노트북'} ${track === 'glass' ? player.glassTier : player.bookTier}단계로 연구 전진!`,
    'vp',
  );
  return { ok: true, state };
}

/** 7. 사원 승점 타일 구매 (정상 도달자 전용 · 피라미드 누적 비용) */
export function executeBuyTempleTile(
  prevState: ArnakGameState,
  vp: 11 | 6 | 2,
  variantId?: TempleVariantId,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  if (player.glassTier < 8) {
    return { ok: false, state: prevState, error: '돋보기가 사원 정상(8단계)에 도달해야 사원 타일을 구매할 수 있습니다.' };
  }

  const variants = TEMPLE_TILE_VARIANTS[state.boardId];
  const chosen = variantId
    ? variants.find((v) => v.id === variantId)
    : variants.find((v) => v.vp === vp && (state.templeStacks[v.id] ?? 0) > 0 && canPayResources(player, v.cost)) ??
      variants.find((v) => v.vp === vp && (state.templeStacks[v.id] ?? 0) > 0);

  if (!chosen || (state.templeStacks[chosen.id] ?? 0) <= 0) {
    return { ok: false, state: prevState, error: `${vp}점 사원 타일이 모두 소진되었습니다.` };
  }
  if (!canPayResources(player, chosen.cost)) {
    return { ok: false, state: prevState, error: `사원 타일(${chosen.labelKo}) 구매 자원이 부족합니다.` };
  }

  spendResources(player, chosen.cost);
  state.templeStacks[chosen.id] -= 1;
  state.templeSupply = summarizeTempleSupply(state.templeStacks);
  player.templeTiles.push({
    vp: chosen.vp,
    imagePath: `tokens/temple-${chosen.vp}-1.png`,
  });
  state.mainActionUsedThisTurn = true;
  addLog(state, player.index, `${chosen.labelKo} (+${chosen.vp} VP) 획득!`, 'vp');
  return { ok: true, state };
}

/** ⚡ 무료 행동: 조수 사용 */
export function executeUseAssistant(
  prevState: ArnakGameState,
  assistantIdx: number,
  choice: 'resource' | 'travel' = 'resource',
): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 조수를 사용할 수 없습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const inst = player.assistants[assistantIdx];
  if (!inst || inst.exhausted) {
    return { ok: false, state: prevState, error: '이미 이번 라운드에 사용한 조수입니다.' };
  }
  const def = ASSISTANT_MAP[inst.defId];
  if (!def.isFreeAction && state.mainActionUsedThisTurn) {
    return { ok: false, state: prevState, error: '암시장 중개인은 주요 행동으로만 사용할 수 있습니다.' };
  }
  if (def.id === 'assistant-4' && player.resources.coin < 1) {
    return { ok: false, state: prevState, error: '이 조수를 사용하려면 코인 1개가 필요합니다.' };
  }

  inst.exhausted = true;
  if (!def.isFreeAction) {
    state.mainActionUsedThisTurn = true;
  }

  applyAssistantEffect(state, player.index, def.id, inst.gold, choice);
  addLog(state, player.index, `조수 [${def.nameKo}] 사용 (${inst.gold ? '골드' : '실버'})`, 'good');
  return { ok: true, state };
}

/** ⚡ 무료 행동: 우상 보너스 슬롯 발동 */
export function executePlaceIdolBonus(
  prevState: ArnakGameState,
  bonusKind: 'coin_jewel' | 'arrowhead' | 'tablets' | 'coin_compass' | 'draw',
): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '현재 우상 보너스를 사용할 수 없습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const usedCount = player.idolSlotsUsed.filter(Boolean).length;
  if (player.idolsOnBoard - usedCount <= 0) {
    return { ok: false, state: prevState, error: '개인 보드에 배치할 여분의 우상이 없습니다.' };
  }
  const emptyIdx = player.idolSlotsUsed.findIndex((x) => !x);
  if (emptyIdx === -1) {
    return { ok: false, state: prevState, error: '우상 슬롯 4칸을 모두 사용했습니다.' };
  }
  if (bonusKind === 'coin_jewel' && player.resources.coin < 1) {
    return { ok: false, state: prevState, error: '보석 교환에는 코인 1개가 필요합니다.' };
  }

  player.idolSlotsUsed[emptyIdx] = true;
  if (bonusKind === 'coin_jewel') {
    player.resources.coin -= 1;
    player.resources.jewel += 1;
  } else if (bonusKind === 'arrowhead') {
    player.resources.arrowhead += 1;
  } else if (bonusKind === 'tablets') {
    player.resources.tablet += 2;
  } else if (bonusKind === 'coin_compass') {
    player.resources.coin += 1;
    player.resources.compass += 1;
  } else if (bonusKind === 'draw') {
    drawCards(player, 1);
  }

  addLog(state, player.index, `⚡ 우상 슬롯 #${emptyIdx + 1} 발동`, 'good');
  return { ok: true, state };
}

/** ⚡ 무료 행동: 극복한 수호자 축복 사용 */
export function executeUseGuardianBoon(prevState: ArnakGameState, guardianIdx: number): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 수호자 축복을 사용할 수 없습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const gInst = player.overcomeGuardians[guardianIdx];
  if (!gInst || gInst.boonUsed) {
    return { ok: false, state: prevState, error: '이미 사용한 수호자 축복입니다.' };
  }
  const gDef = GUARDIAN_MAP[gInst.defId];
  gInst.boonUsed = true;

  if (gDef.boonType === 'free_exile_draw') drawCards(player, 1);
  else if (gDef.boonType === 'free_upgrade') grantResourceBundle(state, player.index, { upgrade: 1 }, gDef.nameKo);
  else if (gDef.boonType === 'free_exile') grantResourceBundle(state, player.index, { exile: 1 }, gDef.nameKo);
  else if (gDef.boonType === 'travel_plane') player.floatingTravel.push('plane');
  else if (gDef.boonType === 'travel_ship') player.floatingTravel.push('ship');
  else if (gDef.boonType === 'travel_car') player.floatingTravel.push('car');
  else if (gDef.boonType === 'travel_boot') player.floatingTravel.push('boot');

  addLog(state, player.index, `수호자 축복 발동: ${gDef.nameKo} (${gDef.boonTextKo})`, 'good');
  return { ok: true, state };
}

/** 선택형 모달(PendingChoice) 해결 */
export function resolvePendingChoice(
  prevState: ArnakGameState,
  payload: {
    cardUid?: string;
    cardUids?: string[];
    fromArea?: 'hand' | 'playArea';
    upgradeDir?: 'tablet_to_arrow' | 'arrow_to_jewel';
    stackIndex?: number;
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
  },
): ActionResult {
  const pc = prevState.pendingChoice;
  if (!pc) return { ok: true, state: prevState };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);

  if (payload.skip) {
    if (pc.kind === 'discard_from_hand' && pc.optional === false) {
      return { ok: false, state: prevState, error: '이 효과는 카드를 반드시 버려야 진행됩니다.' };
    }
    if (pc.kind === 'pay_boot_for_arrowhead') {
      return { ok: false, state: prevState, error: '이동 아이콘 또는 코인 2개를 지불해야 합니다.' };
    }
    if (pc.kind === 'activate_site_free' && pc.mandatory) {
      const hasTargets = Object.values(state.boardSites).some(
        (s) =>
          s.siteDefId !== null &&
          pc.allowedTiers.includes(s.tier) &&
          (!pc.mustBeEmpty || s.occupants.length === 0) &&
          (!pc.onlyMyOccupied || s.occupants.includes(player.index)) &&
          (!pc.excludedSlotIds || !pc.excludedSlotIds.includes(s.slotId)),
      );
      if (hasTargets) {
        return { ok: false, state: prevState, error: '비용을 이미 지불했으므로 발동할 발굴지를 선택해야 합니다.' };
      }
    }
    if (pc.kind === 'overcome_guardian_free' && pc.mandatory) {
      const hasTargets = Object.values(state.boardSites).some(
        (s) =>
          s.guardianId !== null &&
          (!pc.requireMyOccupied || s.occupants.includes(player.index)) &&
          (!pc.requireUnoccupiedByOthers || !s.occupants.some((o) => o !== player.index)),
      );
      if (hasTargets) {
        return { ok: false, state: prevState, error: '비용을 이미 지불했으므로 극복할 수호자를 선택해야 합니다.' };
      }
    }
    if (pc.kind === 'pick_card_from_list') {
      if (pc.step === 'top_deck') {
        for (const rest of pc.cards) player.playArea.push(rest);
        addLog(state, player.index, `[${pc.sourceLabel}] 남은 카드를 플레이 영역으로 보냈습니다.`, 'info');
      } else {
        const [first, ...rest] = pc.cards;
        if (first) player.hand.push(first);
        for (const r of rest) player.playArea.push(r);
        addLog(state, player.index, `[${pc.sourceLabel}] 첫 카드를 유지하고 나머지를 플레이 영역으로 보냈습니다.`, 'info');
      }
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }
    if (pc.kind === 'keep_cards_on_pass') {
      if (pc.forcedPass) {
        state.pendingChoice = null;
        const passRes = executePass(state, [], true);
        if (passRes.ok) popNextPendingChoice(passRes.state);
        return passRes;
      }
      // 패스 취소 후 게임 계속 진행
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }
    if (
      (pc.kind === 'exile_from_hand_or_play' || pc.kind === 'discard_from_hand') &&
      pc.thenPendingChoice
    ) {
      state.pendingChoice = null;
      enqueuePendingChoice(state, pc.thenPendingChoice);
      return { ok: true, state };
    }
    state.pendingChoice = null;
    popNextPendingChoice(state);
    return { ok: true, state };
  }

  switch (pc.kind) {
    case 'exile_from_hand_or_play': {
      const uid = payload.cardUid;
      if (!uid) return { ok: false, state: prevState, error: '추방할 카드를 선택하세요.' };
      if (pc.excludeCardUid && uid === pc.excludeCardUid) {
        return { ok: false, state: prevState, error: '방금 사용한 카드 자기 자신은 추방할 수 없습니다.' };
      }
      const hIdx = player.hand.findIndex((c) => c.uid === uid);
      const pIdx = player.playArea.findIndex((c) => c.uid === uid);
      let exiled: CardInstance | undefined;
      if (hIdx !== -1) [exiled] = player.hand.splice(hIdx, 1);
      else if (pIdx !== -1) [exiled] = player.playArea.splice(pIdx, 1);
      if (!exiled) return { ok: false, state: prevState, error: '카드를 찾을 수 없습니다.' };
      state.exilePile.push(exiled);
      player.exiledCount += 1;
      addLog(state, player.index, `[${ALL_CARD_DEFS[exiled.defId].nameKo}] 추방`, 'info');
      state.pendingChoice = null;
      if (pc.thenReward) grantResourceBundle(state, player.index, pc.thenReward, pc.sourceLabel);
      if (pc.thenPendingChoice) enqueuePendingChoice(state, pc.thenPendingChoice);
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'discard_from_hand': {
      const uid = payload.cardUid;
      if (!uid) return { ok: false, state: prevState, error: '버릴 카드를 선택하세요.' };
      discardCardToPlayOrDiscard(player, uid, true);
      state.pendingChoice = null;
      if (pc.thenReward) grantResourceBundle(state, player.index, pc.thenReward, pc.sourceLabel);
      if (pc.thenPendingChoice) enqueuePendingChoice(state, pc.thenPendingChoice);
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'upgrade_resource': {
      if (payload.upgradeDir === 'arrow_to_jewel' && player.resources.arrowhead >= 1) {
        player.resources.arrowhead -= 1;
        player.resources.jewel += 1;
      } else if (player.resources.tablet >= 1) {
        player.resources.tablet -= 1;
        player.resources.arrowhead += 1;
      } else if (player.resources.arrowhead >= 1) {
        player.resources.arrowhead -= 1;
        player.resources.jewel += 1;
      } else {
        return { ok: false, state: prevState, error: '업그레이드할 석판이나 화살촉이 없습니다.' };
      }
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'hire_assistant': {
      if (pc.fromSnakeTrack) {
        const list = state.snakeTrackAssistants ?? [];
        const pickIdx = Math.max(0, Math.min(list.length - 1, payload.stackIndex ?? 0));
        const asstId = list.splice(pickIdx, 1)[0];
        if (!asstId) {
          state.pendingChoice = null;
          popNextPendingChoice(state);
          return { ok: true, state };
        }
        // 일반 뱀 사원 4단계 구출 조수는 피로(소진) 상태로 합류
        const isExhausted = state.mode !== 'campaign' || state.campaign?.chapterId !== 2;
        player.assistants.push({ defId: asstId, gold: false, exhausted: isExhausted });
        if (
          state.mode === 'campaign' &&
          state.campaign?.chapterId === 2 &&
          state.campaign.rescuedAssistantDefId === null
        ) {
          state.campaign.rescuedAssistantDefId = asstId;
        }
        addLog(
          state,
          player.index,
          `뱀 사원 조수 [${ASSISTANT_MAP[asstId].nameKo}] 구출!${isExhausted ? ' (피로 상태)' : ''}`,
          'good',
        );
        state.pendingChoice = null;
        popNextPendingChoice(state);
        return { ok: true, state };
      }

      const sIdx = payload.stackIndex ?? state.assistantStacks.findIndex((s) => s.length > 0);
      const stack = state.assistantStacks[sIdx];
      if (!stack || stack.length === 0) {
        state.pendingChoice = null;
        popNextPendingChoice(state);
        return { ok: true, state };
      }
      const asstId = stack.shift()!;
      player.assistants.push({ defId: asstId, gold: false, exhausted: false });
      if (
        state.mode === 'campaign' &&
        state.campaign?.chapterId === 2 &&
        state.campaign.rescuedAssistantDefId === null &&
        pc.sourceLabel === '생존 조종사 구출'
      ) {
        state.campaign.rescuedAssistantDefId = asstId;
      }
      addLog(state, player.index, `조수 [${ASSISTANT_MAP[asstId].nameKo}] 고용!`, 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'upgrade_assistant': {
      const aIdx = payload.assistantIdx ?? player.assistants.findIndex((a) => !a.gold);
      const asst = player.assistants[aIdx];
      if (asst && !asst.gold) {
        asst.gold = true;
        asst.exhausted = false;
        addLog(state, player.index, `조수 [${ASSISTANT_MAP[asst.defId].nameKo}] 골드 등급 승급!`, 'good');
      }
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'activate_site_free': {
      const site = payload.slotId ? state.boardSites[payload.slotId] : null;
      if (!site || !site.siteDefId) {
        return { ok: false, state: prevState, error: '활성화할 유적지를 선택하세요.' };
      }
      if (!pc.allowedTiers.includes(site.tier)) {
        return { ok: false, state: prevState, error: '선택할 수 없는 등급의 발굴지입니다.' };
      }
      if (pc.mustBeEmpty && site.occupants.length > 0) {
        return { ok: false, state: prevState, error: '비어 있는 발굴지를 선택해야 합니다.' };
      }
      if (pc.onlyMyOccupied && !site.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '내 탐험가가 배치된 발굴지를 선택하세요.' };
      }
      if (pc.excludedSlotIds?.includes(site.slotId)) {
        return { ok: false, state: prevState, error: '이미 선택한 곳과 다른 발굴지를 고르세요.' };
      }
      if (pc.onlyMyOccupied && site.tier === 'level2') {
        if (player.resources.compass < 2) {
          return { ok: false, state: prevState, error: 'II단계 발굴지 재발동에는 나침반 2개가 필요합니다.' };
        }
        player.resources.compass -= 2;
      }

      if (pc.placeWorkerFree && player.workersAvailable > 0 && site.occupants.length === 0) {
        site.occupants.push(player.index);
        player.workersAvailable -= 1;
      }

      const def = ALL_SITE_DEFS[site.siteDefId];
      const times = pc.times ?? 1;
      state.pendingChoice = null;

      if (pc.excludedSlotIds !== undefined && times > 1) {
        // 별자리판: 서로 다른 기본 캠프 2곳 순차 선택 (붉은 동굴 버림 후에도 2번째 선택 연쇄)
        grantResourceBundle(state, player.index, def.reward, pc.sourceLabel);
        addLog(state, player.index, `${def.nameKo} 무료 발동! (1/${times})`, 'good');
        const nextChoice: PendingChoice = {
          ...pc,
          times: times - 1,
          excludedSlotIds: [...pc.excludedSlotIds, site.slotId],
        };
        const curPending = state.pendingChoice as PendingChoice | null;
        if (!curPending) {
          state.pendingChoice = nextChoice;
        } else if (curPending.kind === 'discard_from_hand') {
          state.pendingChoice = {
            ...curPending,
            thenPendingChoice: nextChoice,
          };
        } else {
          enqueuePendingChoice(state, nextChoice);
        }
      } else {
        // 통로의 소라: 같은 기본 캠프 2회 발동 등
        for (let t = 0; t < times; t += 1) {
          const curPending = state.pendingChoice as PendingChoice | null;
          if (t > 0 && curPending?.kind === 'discard_from_hand' && def.reward.discardForReward) {
            if (player.hand.length >= 2) {
              state.pendingChoice = {
                ...curPending,
                thenPendingChoice: {
                  kind: 'discard_from_hand',
                  count: 1,
                  optional: true,
                  sourceLabel: pc.sourceLabel,
                  thenReward: def.reward.discardForReward,
                },
              };
            } else {
              addLog(state, player.index, `[${def.nameKo}] 2회차 버릴 손패가 부족합니다.`, 'warn');
            }
          } else {
            grantResourceBundle(state, player.index, def.reward, pc.sourceLabel);
          }
        }
        addLog(state, player.index, `${def.nameKo} 무료 발동 (${times}회)!`, 'good');
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'buy_with_discount': {
      state.pendingChoice = null;
      const dest: 'default' | 'hand' | 'deck_top' = pc.toHand
        ? 'hand'
        : pc.toDeckTop
          ? 'deck_top'
          : 'default';
      const buyRes = executeBuyCard(
        state,
        payload.marketIndex ?? null,
        payload.fromDeckTopKind,
        pc.discount,
        true,
        dest,
      );
      if (buyRes.ok) popNextPendingChoice(buyRes.state);
      return buyRes;
    }

    case 'overcome_guardian_free': {
      if (!payload.slotId) return { ok: false, state: prevState, error: '수호자가 있는 유적지를 선택하세요.' };
      const gSite = state.boardSites[payload.slotId];
      if (!gSite || !gSite.guardianId) {
        return { ok: false, state: prevState, error: '해당 위치에 극복할 수호자가 없습니다.' };
      }
      if (pc.requireMyOccupied && !gSite.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '내 탐험가가 점유 중인 유적지의 수호자만 선택할 수 있습니다.' };
      }
      if (pc.requireUnoccupiedByOthers) {
        if (gSite.occupants.some((occ) => occ !== player.index)) {
          return { ok: false, state: prevState, error: '다른 탐험가가 없는 유적지의 수호자만 선택할 수 있습니다.' };
        }
      }
      state.pendingChoice = null;
      const ovRes = executeOvercomeGuardian(state, payload.slotId, [], 0, true);
      if (ovRes.ok) popNextPendingChoice(ovRes.state);
      return ovRes;
    }

    case 'recall_worker': {
      const fromSite = payload.slotId
        ? state.boardSites[payload.slotId]
        : Object.values(state.boardSites).find((s) => s.occupants.includes(player.index));
      if (!fromSite || !fromSite.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '회수할 내 탐험가 위치를 선택하세요.' };
      }
      fromSite.occupants = fromSite.occupants.filter((x) => x !== player.index);
      player.workersAvailable += 1;
      const siteKo = fromSite.siteDefId ? (ALL_SITE_DEFS[fromSite.siteDefId]?.nameKo ?? fromSite.slotId) : fromSite.slotId;
      addLog(state, player.index, `[${pc.sourceLabel}] [${siteKo}]의 탐험가를 회수했습니다. (이번 라운드 모든 이동 비행기 취급)`, 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'relocate_worker': {
      const targetSite = payload.slotId ? state.boardSites[payload.slotId] : null;
      if (!targetSite || !targetSite.siteDefId || targetSite.occupants.length > 0) {
        return { ok: false, state: prevState, error: '이동할 빈 발굴지를 선택하세요.' };
      }
      if (!pc.allowedTiers.includes(targetSite.tier)) {
        return { ok: false, state: prevState, error: '허용되지 않는 등급의 발굴지입니다.' };
      }
      if (pc.noGuardian && targetSite.guardianId !== null) {
        return { ok: false, state: prevState, error: '수호자가 없는 발굴지를 선택하세요.' };
      }
      const fromSite = payload.fromSlotId
        ? state.boardSites[payload.fromSlotId]
        : Object.values(state.boardSites).find((s) => s.occupants.includes(player.index));
      if (!fromSite || !fromSite.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '이동시킬 내 탐험가가 배치된 위치를 찾을 수 없습니다.' };
      }
      fromSite.occupants = fromSite.occupants.filter((x) => x !== player.index);
      targetSite.occupants.push(player.index);
      const def = ALL_SITE_DEFS[targetSite.siteDefId];
      state.pendingChoice = null;
      grantResourceBundle(state, player.index, def.reward, pc.sourceLabel);
      addLog(state, player.index, `탐험가를 [${def.nameKo}]로 이동하여 발동!`, 'good');
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'move_guardian_and_activate': {
      const fromSite = payload.fromSlotId
        ? state.boardSites[payload.fromSlotId]
        : Object.values(state.boardSites).find(
            (s) => s.occupants.includes(player.index) && s.guardianId !== null,
          );
      if (!fromSite || !fromSite.occupants.includes(player.index) || !fromSite.guardianId) {
        return { ok: false, state: prevState, error: '내 점유지에서 옮길 수호자를 선택하세요.' };
      }
      const targetSite = payload.slotId ? state.boardSites[payload.slotId] : null;
      if (
        !targetSite ||
        !targetSite.siteDefId ||
        (targetSite.tier !== 'basic' && targetSite.tier !== 'level1') ||
        targetSite.occupants.length > 0 ||
        targetSite.guardianId !== null
      ) {
        return { ok: false, state: prevState, error: '수호자가 없는 빈 기본/I단계 발굴지를 선택하세요.' };
      }
      const movedGuardId = fromSite.guardianId;
      fromSite.guardianId = null;
      targetSite.guardianId = movedGuardId;
      const def = ALL_SITE_DEFS[targetSite.siteDefId];
      state.pendingChoice = null;
      grantResourceBundle(state, player.index, def.reward, pc.sourceLabel);
      addLog(
        state,
        player.index,
        `[${pc.sourceLabel}] 수호자 [${GUARDIAN_MAP[movedGuardId].nameKo}]를 [${def.nameKo}]로 이동하고 발동!`,
        'good',
      );
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'pick_card_from_list': {
      const chosenUid = payload.cardUid ?? pc.cards[0]?.uid;
      const picked = pc.cards.find((c) => c.uid === chosenUid) ?? pc.cards[0];
      const remaining = pc.cards.filter((c) => !picked || c.uid !== picked.uid);

      if (pc.step === 'top_deck') {
        if (picked) {
          player.deck.unshift(picked);
          addLog(state, player.index, `[${ALL_CARD_DEFS[picked.defId].nameKo}] 덱 맨 위에 배치`, 'info');
        }
        for (const rest of remaining) player.discard.push(rest);
        state.pendingChoice = null;
        popNextPendingChoice(state);
        return { ok: true, state };
      }

      if (picked) player.hand.push(picked);
      if (pc.topDeckCount > 0 && remaining.length > 0) {
        state.pendingChoice = {
          ...pc,
          cards: remaining,
          keepCount: 0,
          step: 'top_deck',
        };
      } else {
        for (const rest of remaining) player.playArea.push(rest);
        state.pendingChoice = null;
        popNextPendingChoice(state);
      }
      return { ok: true, state };
    }

    case 'research_with_discount': {
      const track = pc.freeBookOnly ? 'book' : (payload.researchTrack ?? 'glass');
      const costIndex = payload.costIndex ?? 0;
      const discIdx = payload.discountIndex ?? 0;
      const discount = pc.discountOptions[discIdx] ?? pc.discountOptions[0] ?? {};
      // 핵심 버그 수정: advanceResearchInternal 내부의 선택형 보상(조수 고용/추방/유물 획득 등)이
      // 기존 research_with_discount에 가려지지 않도록 먼저 pendingChoice를 비운다.
      state.pendingChoice = null;
      const res = advanceResearchInternal(
        state,
        player.index,
        track,
        costIndex,
        Boolean(pc.freeBookOnly),
        discount,
      );
      if (!res.ok) return { ok: false, state: prevState, error: res.error ?? '할인 연구를 진행할 수 없습니다.' };
      addLog(
        state,
        player.index,
        `[${pc.sourceLabel}] ${pc.freeBookOnly ? '무료' : '할인'} 적용으로 ${track === 'glass' ? '돋보기' : '노트북'} ${track === 'glass' ? player.glassTier : player.bookTier}단계 연구 전진!`,
        'vp',
      );
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'use_supply_assistant': {
      const sIdx = payload.stackIndex ?? state.assistantStacks.findIndex((s) => s.length > 0);
      const topId = state.assistantStacks[sIdx]?.[0];
      if (!topId) return { ok: false, state: prevState, error: '사용할 공급처 조수를 선택하세요.' };
      if (topId === 'assistant-4' && player.resources.coin < 1) {
        return { ok: false, state: prevState, error: '이 조수를 사용하려면 코인 1개가 필요합니다.' };
      }
      state.pendingChoice = null;
      applyAssistantEffect(state, player.index, topId, pc.gold, payload.assistantChoice ?? 'resource');
      addLog(
        state,
        player.index,
        `[${pc.sourceLabel}] 공급처 조수 [${ASSISTANT_MAP[topId].nameKo}] (${pc.gold ? '골드' : '실버'}) 효과 발동!`,
        'good',
      );
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'exchange_assistant': {
      const aIdx = payload.assistantIdx;
      const sIdx = payload.stackIndex;
      if (aIdx === undefined || sIdx === undefined) {
        return { ok: false, state: prevState, error: '교체할 내 조수와 공급처 조수를 모두 선택하세요.' };
      }
      const myAsst = player.assistants[aIdx];
      const stack = state.assistantStacks[sIdx];
      if (!myAsst || !stack || stack.length === 0) {
        return { ok: false, state: prevState, error: '교체할 조수를 찾을 수 없습니다.' };
      }
      const oldDefId = myAsst.defId;
      const newDefId = stack.shift()!;
      stack.push(oldDefId);
      myAsst.defId = newDefId;
      myAsst.exhausted = false;
      addLog(
        state,
        player.index,
        `조수 교체: [${ASSISTANT_MAP[oldDefId].nameKo}] ↔ [${ASSISTANT_MAP[newDefId].nameKo}] (${myAsst.gold ? '골드' : '실버'} 준비 완료)`,
        'good',
      );
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'pick_exiled_item': {
      const uid = payload.cardUid;
      const eIdx = state.exilePile.findIndex((c) => c.uid === uid && ALL_CARD_DEFS[c.defId]?.kind === 'item');
      if (eIdx === -1) return { ok: false, state: prevState, error: '추방 더미에서 도구를 선택하세요.' };
      const [itemCard] = state.exilePile.splice(eIdx, 1);
      player.deck.push(itemCard);
      addLog(state, player.index, `[${pc.sourceLabel}] 추방 더미에서 [${ALL_CARD_DEFS[itemCard.defId].nameKo}] 획득 (덱 아래)`, 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'choose_binary_option': {
      const optId = payload.optionId;
      state.pendingChoice = null;
      if (optId === 'site_l10_4_compass') {
        player.resources.compass += 2;
        addLog(state, player.index, `[${pc.sourceLabel}] 나침반 +2 선택`, 'good');
      } else if (optId === 'site_l10_4_item') {
        const hasMarketItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
        enqueuePendingChoice(state, {
          kind: 'buy_with_discount',
          cardKind: 'item',
          discount: 99,
          includeDeckTop: !hasMarketItem,
          sourceLabel: pc.sourceLabel,
        });
      } else if (optId === 'watch_2_coins') {
        player.resources.coin += 2;
      } else if (optId === 'watch_pass_3_coins') {
        player.resources.coin += 3;
        addLog(state, player.index, `[${pc.sourceLabel}] 패스 효과로 코인 3개 획득!`, 'good');
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'keep_cards_on_pass',
            forcedPass: true,
            sourceLabel: pc.sourceLabel,
          });
        } else {
          const passRes = executePass(state, [], true);
          if (passRes.ok) popNextPendingChoice(passRes.state);
          return passRes;
        }
      } else if (optId === 'chrono_now') {
        player.resources.coin += 1;
        player.resources.compass += 1;
      } else if (optId === 'chrono_pass_3') {
        player.resources.compass += 3;
        addLog(state, player.index, `[${pc.sourceLabel}] 패스 효과로 나침반 3개 획득!`, 'good');
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'keep_cards_on_pass',
            forcedPass: true,
            sourceLabel: pc.sourceLabel,
          });
        } else {
          const passRes = executePass(state, [], true);
          if (passRes.ok) popNextPendingChoice(passRes.state);
          return passRes;
        }
      } else if (optId === 'sundial_tablets') {
        player.resources.tablet += 2;
      } else if (optId === 'sundial_pass_jewel') {
        player.resources.jewel += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 패스 효과로 보석 1개 획득!`, 'good');
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'keep_cards_on_pass',
            forcedPass: true,
            sourceLabel: pc.sourceLabel,
          });
        } else {
          const passRes = executePass(state, [], true);
          if (passRes.ok) popNextPendingChoice(passRes.state);
          return passRes;
        }
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'army_knife_pick': {
      const opt = payload.optionId as 'exile' | 'coin' | 'compass' | 'tablet' | undefined;
      if (!opt || !['exile', 'coin', 'compass', 'tablet'].includes(opt) || pc.chosen.includes(opt)) {
        return { ok: false, state: prevState, error: '서로 다른 옵션을 선택하세요.' };
      }
      const nextChosen = [...pc.chosen, opt];
      const nextRemaining = pc.remaining - 1;
      if (opt === 'coin') player.resources.coin += 1;
      if (opt === 'compass') player.resources.compass += 1;
      if (opt === 'tablet') player.resources.tablet += 1;

      if (nextRemaining > 0) {
        state.pendingChoice = {
          kind: 'army_knife_pick',
          remaining: nextRemaining,
          chosen: nextChosen,
          excludeCardUid: pc.excludeCardUid,
          sourceLabel: pc.sourceLabel,
        };
      } else {
        state.pendingChoice = null;
        if (nextChosen.includes('exile')) {
          openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.excludeCardUid);
        }
        popNextPendingChoice(state);
      }
      return { ok: true, state };
    }

    case 'refresh_assistant': {
      const aIdx = payload.assistantIdx;
      if (aIdx === undefined || !player.assistants[aIdx]) {
        return { ok: false, state: prevState, error: '재준비할 조수를 선택하세요.' };
      }
      player.assistants[aIdx].exhausted = false;
      addLog(state, player.index, `조수 [${ASSISTANT_MAP[player.assistants[aIdx].defId].nameKo}] 재준비!`, 'good');
      const hasMoreExhausted = player.assistants.some((a) => a.exhausted);
      if (pc.count > 1 && hasMoreExhausted) {
        state.pendingChoice = {
          ...pc,
          count: pc.count - 1,
        };
      } else {
        state.pendingChoice = null;
        popNextPendingChoice(state);
      }
      return { ok: true, state };
    }

    case 'pay_boot_for_arrowhead': {
      if (payload.useCoins) {
        if (player.resources.coin < 2) {
          return { ok: false, state: prevState, error: '코인이 부족합니다 (필요 2개).' };
        }
        player.resources.coin -= 2;
      } else if (payload.cardUid) {
        discardCardToPlayOrDiscard(player, payload.cardUid, true);
      } else {
        return { ok: false, state: prevState, error: '지불할 카드나 코인 2개를 선택하세요.' };
      }
      player.resources.arrowhead += 1;
      addLog(state, player.index, `[${pc.sourceLabel}] 이동 아이콘 지불 → 화살촉 +1`, 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'keep_cards_on_pass': {
      state.pendingChoice = null;
      const passRes = executePass(state, payload.cardUids ?? [], Boolean(pc.forcedPass));
      if (passRes.ok) popNextPendingChoice(passRes.state);
      return passRes;
    }

    default:
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
  }
}

/** 턴 종료 (다음 플레이어 또는 라이벌 1수, 모두 패스 시 라운드 정산) */
export function executeEndTurn(prevState: ArnakGameState): ArnakGameState {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) return prevState;
  let state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.floatingTravel = [];
  state.pendingDigDiscount = null;
  state.mainActionUsedThisTurn = false;

  // 솔로 및 캠페인: 라이벌 1수 진행
  if ((state.mode === 'solo' || state.mode === 'campaign') && state.rival.active) {
    if (!player.passed) {
      if (state.rival.deck.length > 0) {
        state = runRivalSingleTurn(state);
      }
      return state;
    }
    // 플레이어가 패스했으면 남은 라이벌 턴 전부 진행 후 라운드 종료
    while (state.rival.deck.length > 0) {
      state = runRivalSingleTurn(state);
    }
    return finishRound(state);
  }

  // 2인 핫시트: 다음 미패스 플레이어 탐색
  if (state.players.every((p) => p.passed)) {
    return finishRound(state);
  }
  const n = state.players.length;
  for (let step = 1; step <= n; step += 1) {
    const nextIdx = (state.currentTurnIndex + step) % n;
    if (!state.players[nextIdx].passed) {
      state.currentTurnIndex = nextIdx;
      return state;
    }
  }
  return finishRound(state);
}

/** 라운드 패스 요청 (손패가 남아 있으면 유지할 카드 선택 모달 오픈) */
export function requestPassWithKeepChoice(prevState: ArnakGameState): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const player = getActivePlayer(prevState);
  if (player.hand.length === 0) {
    return executePass(prevState, []);
  }
  const state = cloneArnakState(prevState);
  state.pendingChoice = {
    kind: 'keep_cards_on_pass',
    sourceLabel: '라운드 패스',
  };
  return { ok: true, state };
}

/** 라운드 패스 (해당 라운드 종료 시까지 추가 턴 없음 · keepCardUids는 다음 라운드까지 손에 유지) */
export function executePass(
  prevState: ArnakGameState,
  keepCardUids: string[] = [],
  skipMainActionCheck = false,
): ActionResult {
  if (!skipMainActionCheck) {
    const err = ensureCanMainAction(prevState);
    if (err) return { ok: false, state: prevState, error: err };
  } else if (prevState.phase !== 'playing') {
    return { ok: false, state: prevState, error: '게임 진행 중이 아닙니다.' };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const keepSet = new Set(keepCardUids);
  const kept: CardInstance[] = [];
  for (const c of player.hand) {
    if (keepSet.has(c.uid)) kept.push(c);
    else player.playArea.push(c);
  }
  player.hand = kept;
  player.passed = true;
  state.mainActionUsedThisTurn = false;
  addLog(
    state,
    player.index,
    `${player.name}이(가) ${state.round}라운드를 패스했습니다.${kept.length > 0 ? ` (손패 ${kept.length}장 유지)` : ''}`,
    'info',
  );
  return { ok: true, state: executeEndTurn(state) };
}

function finishRound(state: ArnakGameState): ArnakGameState {
  const rng = createRng(state.seed + state.round * 1009);

  // 1. 탐험가 말 회수 & 미극복 수호자 공포 페널티
  for (const site of Object.values(state.boardSites)) {
    if (site.occupants.length > 0) {
      for (const pIdx of site.occupants) {
        if (pIdx >= 0 && state.players[pIdx]) {
          if (site.guardianId && !state.players[pIdx].noFearThisRound) {
            state.players[pIdx].discard.push({
              uid: `fear-g-${state.round}-${pIdx}-${site.slotId}`,
              defId: 'fear',
            });
            addLog(
              state,
              pIdx,
              `${GUARDIAN_MAP[site.guardianId].nameKo}를 극복하지 못해 공포 카드를 받았습니다.`,
              'warn',
            );
          }
          state.players[pIdx].workersAvailable += 1;
        }
      }
      site.occupants = [];
    }
  }

  // 5라운드 완료 시 게임 종료
  if (state.round >= 5) {
    state.phase = 'game_over';
    addLog(state, 0, '5라운드가 종료되었습니다! 최종 탐험 점수를 확인하세요.', 'vp');
    return state;
  }

  // 캠페인 3챕터: 3라운드 종료 시 1관문 미돌파면 공포 카드 1장 페널티
  if (
    state.mode === 'campaign' &&
    state.campaign?.chapterId === 3 &&
    state.round === 3 &&
    state.campaign.tunnelGuardians[0] &&
    !state.campaign.tunnelGuardians[0].cleared
  ) {
    state.players[0].discard.push({
      uid: `fear-tunnel-r3-${state.logs.length}`,
      defId: 'fear',
    });
    addLog(state, 0, '[공포의 터널] 3라운드 종료까지 1관문을 열지 못해 공포 카드 1장을 받았습니다.', 'warn');
  }

  // 2. 플레이 영역 + 버림 더미만 셔플 후 덱 맨 아래에 넣고 손패가 5장이 될 때까지 드로우 (유지한 손패 보존, 수호자 축복은 게임당 1회이므로 초기화하지 않음)
  for (const p of state.players) {
    const pile = shuffle([...p.playArea, ...p.discard], rng);
    p.playArea = [];
    p.discard = [];
    p.deck.push(...pile);
    p.passed = false;
    p.allTravelPlaneThisRound = false;
    p.noFearThisRound = false;
    p.floatingTravel = [];
    for (const a of p.assistants) a.exhausted = false;
    const needDraw = Math.max(0, 5 - p.hand.length);
    if (needDraw > 0) drawCards(p, needDraw);
  }

  // 3. 달 지팡이 전진 & 양옆 2장 추방 후 슬라이드 리필
  const moonIdx = state.round; // 현재 round=R이면 staff는 slot R-1(유물 끝)과 R(도구 시작) 사이
  const leftCard = state.market[moonIdx - 1];
  const rightCard = state.market[moonIdx];
  if (leftCard) state.exilePile.push(leftCard);
  if (rightCard) state.exilePile.push(rightCard);
  state.market[moonIdx - 1] = null;
  state.market[moonIdx] = null;

  state.round += 1;
  // 새 라운드 newR 기준: 0..newR-1 = 유물(오른쪽 달 지팡이 쪽으로 슬라이드 후 왼쪽부터 채움)
  const keptArtifacts: CardInstance[] = [];
  for (let i = 0; i < state.round; i += 1) {
    const cur = state.market[i];
    if (cur && ALL_CARD_DEFS[cur.defId]?.kind === 'artifact') {
      keptArtifacts.push(cur);
    }
  }
  const newArtifactSlots: Array<CardInstance | null> = Array.from({ length: state.round }, () => null);
  let writeIdx = state.round - 1;
  for (let i = keptArtifacts.length - 1; i >= 0; i -= 1) {
    newArtifactSlots[writeIdx] = keptArtifacts[i];
    writeIdx -= 1;
  }
  for (let i = writeIdx; i >= 0; i -= 1) {
    newArtifactSlots[i] = state.artifactDeck.shift() ?? null;
  }
  for (let i = 0; i < state.round; i += 1) {
    state.market[i] = newArtifactSlots[i];
  }

  // newR..5 = 도구(왼쪽 달 지팡이 쪽으로 슬라이드 후 오른쪽 끝부터 채움)
  const keptItems: CardInstance[] = [];
  for (let i = state.round; i < 6; i += 1) {
    const cur = state.market[i];
    if (cur && ALL_CARD_DEFS[cur.defId]?.kind === 'item') {
      keptItems.push(cur);
    }
  }
  for (let i = state.round; i < 6; i += 1) {
    const kIdx = i - state.round;
    state.market[i] = kIdx < keptItems.length ? keptItems[kIdx] : (state.itemDeck.shift() ?? null);
  }

  // 4. 라이벌 덱 재셔플 (원작 솔로 규칙: 라운드마다 일꾼 6명 전량 복귀)
  if (state.rival.active) {
    state.rival.deck = shuffle([...state.rival.deck, ...state.rival.revealed], rng);
    state.rival.revealed = [];
    state.rival.workersAvailable = 6;
    state.rival.lastPlacedSiteId = null;
  }

  // 5. 선 플레이어 교대
  state.startPlayerIndex = (state.startPlayerIndex + 1) % state.players.length;
  state.currentTurnIndex = state.startPlayerIndex;
  state.mainActionUsedThisTurn = false;

  // 캠페인 4챕터: 라운드 진행 시 밀물 수위 상승
  if (state.mode === 'campaign' && state.campaign?.chapterId === 4) {
    state.campaign.floodLevel = Math.min(4, state.round - 1);
    const floodedSites = getFloodedBasicSlots(state.campaign.floodLevel);
    addLog(
      state,
      0,
      `🌊 [조수의 사원] 밀물 수위 Lv.${state.campaign.floodLevel} 상승! (연구 ${state.campaign.floodLevel * 2}단계 이하 나침반 +1${floodedSites.length > 0 ? ` · 침수 캠프 배 이동 필요` : ''})`,
      'warn',
    );
  }

  addLog(state, state.currentTurnIndex, `${state.round}라운드가 시작되었습니다!`, 'info');
  // 원작 솔로 규칙: 매 라운드 라이벌(AI)이 선 플레이어로 먼저 1수를 진행
  if (state.rival.active) {
    return runRivalSingleTurn(state);
  }
  return state;
}

export interface PlayerFinalScore {
  name: string;
  isRival: boolean;
  researchVp: number;
  templeVp: number;
  idolVp: number;
  guardianVp: number;
  cardsVp: number;
  campaignVp: number;
  fearPenalty: number;
  total: number;
}

/** 최종 점수 집계 */
export function calculateFinalScores(state: ArnakGameState): PlayerFinalScore[] {
  const track = RESEARCH_TRACKS[state.boardId];
  const scores: PlayerFinalScore[] = state.players.map((p) => {
    const glassVp =
      p.glassTier === 8 && p.templeReachOrder !== null
        ? TEMPLE_REACH_VP[p.templeReachOrder]
        : track[p.glassTier].glassVp;
    const bookVp = track[p.bookTier].bookVp;
    const researchVp = glassVp + bookVp;
    const templeVp = p.templeTiles.reduce((s, t) => s + t.vp, 0);
    const emptySlotBonus = p.idolSlotsUsed.reduce((s, used, idx) => s + (used ? 0 : idx + 1), 0);
    const idolVp = p.idolsOnBoard * 3 + emptySlotBonus;
    const guardianVp = p.overcomeGuardians.length * 5;
    const campaignVp = p.index === 0 ? (state.campaign?.campaignBonusVp ?? 0) : 0;

    const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
    let cardsVp = 0;
    let fearPenalty = 0;
    for (const c of allCards) {
      const def = ALL_CARD_DEFS[c.defId];
      if (!def) continue;
      if (def.vp >= 0) cardsVp += def.vp;
      else fearPenalty += def.vp;
    }

    return {
      name: p.name,
      isRival: false,
      researchVp,
      templeVp,
      idolVp,
      guardianVp,
      cardsVp,
      campaignVp,
      fearPenalty,
      total: researchVp + templeVp + idolVp + guardianVp + cardsVp + campaignVp + fearPenalty,
    };
  });

  if (state.rival.active) {
    const rv = calculateRivalScore(state);
    scores.push({
      name: `라이벌 (난이도 ${state.rival.difficulty})`,
      isRival: true,
      researchVp: rv.researchVp,
      templeVp: rv.templeVp,
      idolVp: rv.idolVp,
      guardianVp: rv.guardianVp,
      cardsVp: rv.cardsVp,
      campaignVp: 0,
      fearPenalty: 0,
      total: rv.total,
    });
  }

  return scores.sort((a, b) => b.total - a.total);
}
