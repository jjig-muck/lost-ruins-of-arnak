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
  OWL_NEST_BONUSES,
  RESEARCH_BONUS_DEFS,
  RESEARCH_BONUS_MAP,
  RESEARCH_TRACKS,
  SITE_L1_DEFS,
  SITE_L2_DEFS,
  SITE_SLOT_COSTS,
  SPIDER_ALTAR_DEFS,
  TEMPLE_REACH_VP_BY_BOARD,
  TEMPLE_TILE_VARIANTS,
  TREE_PEDESTAL_REWARDS,
  createInitialTempleStacks,
  getEffectiveBasicCampDef,
  getNextResearchTier,
  getResearchCostOptionMeta,
  getSiteSlotMeta,
  getTempleTopTier,
  summarizeTempleSupply,
} from '../data/arnakTiles';
import {
  EL_ARTIFACT_CARDS,
  EL_ASSISTANTS,
  EL_GUARDIANS,
  EL_IDOLS,
  EL_ITEM_CARDS,
  EL_SITES_L1,
  EL_SITES_L2,
} from '../data/expansionElData';
import {
  ALL_LEADER_MAP,
  ME_ARTIFACT_CARDS,
  ME_ASSISTANTS,
  ME_ENCOUNTER_DECKS,
  ME_GUARDIANS,
  ME_IDOLS,
  ME_ITEM_CARDS,
  ME_SITES_L1,
  ME_SITES_L2,
  PROMO_CARDS,
  getLeaderBlueIdolBonuses,
  getLeaderIdolSlotSpecs,
} from '../data/expansionMeData';
import {
  TP_ASSISTANTS,
  TP_GUARDIANS,
  TP_IDOLS,
  TP_SITES_L1,
  TP_SITES_L2,
} from '../data/expansionTpData';
import {
  applyMeCardEffect,
  applyMeOrTpAssistantEffect,
  executeRotateMechanicWheel,
  executeWriteJournalistArticle,
  validateMePlayCard,
} from './expansionMeEngine';
import {
  applyElAssistantEffect,
  applyElCardEffect,
  applyLeaderGameStartSetup,
  applyLeaderRoundStartTriggers,
  applyLizardGuardianRoundEndPenalty,
  handleExpansionTempleResearchStep,
  initLeaderState,
  isBlockedByLizardGuardian,
  maybeRecordMysticFearExile,
  pickAiLeaders,
  setupLizardTrack,
  setupMonkeyTrackArtifact,
} from './expansionElEngine';
import { getTempleNameKo } from '../utils/assets';
import {
  KUTIL_CHAPTERS,
  getEffectiveResearchCost,
  getFloodedBasicSlots,
} from '../data/kutilCampaign';
import { ME_CHAPTERS } from '../data/missingExpeditionCampaign';
import type {
  ActionLog,
  ArnakCardDef,
  ArnakGameState,
  BoardSlotSiteState,
  CampaignCarryOver,
  CampaignSeries,
  CampaignState,
  CardInstance,
  ExpansionConfig,
  GameMode,
  IdolDef,
  KutilChapterId,
  LeaderId,
  MeChapterId,
  PendingChoice,
  PlayerColor,
  PlayerState,
  ResearchCostOption,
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

/** 덱에서 n장 드로우 (부족 시 덱 소진까지 드로우 — 원작 규칙: 라운드 중 리셔플 없음) */
export function drawCards(player: PlayerState, count: number, state?: ArnakGameState): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < count; i += 1) {
    const c = player.deck.shift();
    if (!c) break;
    player.hand.push(c);
    drawn.push(c);
  }
  if (state && drawn.length < count) {
    addLog(
      state,
      player.index,
      `덱에 남은 카드가 부족해 ${drawn.length}/${count}장만 뽑았습니다. (아르낙 규칙: 라운드 중 리셔플 없음)`,
      'warn',
    );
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
  campaignSeries?: CampaignSeries;
  meChapter?: MeChapterId;
  carryOver?: CampaignCarryOver;
  expansions?: ExpansionConfig;
  playerLeaders?: LeaderId[];
}

/** 현재 게임이 〈쿠틸 교수 수색〉 캠페인인지 여부 (실종된 탐험대 캠페인과 엄격히 분리) */
export function isKutilCampaign(state: ArnakGameState): boolean {
  return state.mode === 'campaign' && (state.campaign?.series ?? 'kutil') === 'kutil';
}

/** 현재 게임에서 플레이어가 고용 가능한 최대 조수 수 (쿠틸 캠페인 2장 구출 후 3명) */
export function getMaxAssistants(state: ArnakGameState): number {
  if (
    isKutilCampaign(state) &&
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
  const campaignSeries: CampaignSeries = opts.campaignSeries ?? 'kutil';
  const isMeCampaign = mode === 'campaign' && campaignSeries === 'missing_expedition';
  const campaignChapter = mode === 'campaign' && !isMeCampaign ? (opts.campaignChapter ?? 1) : null;
  const meChapterId = isMeCampaign ? (opts.meChapter ?? 1) : null;
  const chapterDef = campaignChapter ? KUTIL_CHAPTERS[campaignChapter] : null;
  const meChapterDef = meChapterId ? ME_CHAPTERS[meChapterId] : null;
  const boardId = meChapterDef ? meChapterDef.boardId : chapterDef ? chapterDef.boardId : (opts.boardId ?? 'bird');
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

  const expansions: ExpansionConfig | undefined = opts.expansions
    ? { ...opts.expansions }
    : undefined;
  const elEnabled = Boolean(expansions?.expeditionLeaders) && mode !== 'campaign';
  const meEnabled = isMeCampaign || (Boolean(expansions?.missingExpedition) && mode !== 'campaign');
  const tpEnabled = Boolean(expansions?.twistedPaths) && mode !== 'campaign';
  const anyLeadersEnabled = elEnabled || meEnabled;
  const assignedLeaders: LeaderId[] = anyLeadersEnabled
    ? opts.playerLeaders && opts.playerLeaders.length > 0
      ? opts.playerLeaders.length < playerCount && mode === 'smart_ai'
        ? [
            ...opts.playerLeaders,
            ...pickAiLeaders(
              playerCount - opts.playerLeaders.length + 1,
              opts.playerLeaders[0] ?? 'none',
              rng,
              meEnabled,
            ).slice(1),
          ]
        : Array.from({ length: playerCount }, (_, i) => opts.playerLeaders?.[i] ?? 'none')
      : mode === 'smart_ai'
        ? pickAiLeaders(playerCount, 'none', rng, meEnabled)
        : Array.from({ length: playerCount }, () => 'none' as LeaderId)
    : Array.from({ length: playerCount }, () => 'none' as LeaderId);

  const players: PlayerState[] = Array.from({ length: playerCount }, (_, idx) => {
    const rawLeader = assignedLeaders[idx] ?? 'none';
    const leaderId: LeaderId | undefined = rawLeader !== 'none' ? rawLeader : undefined;
    const leaderDef = leaderId ? ALL_LEADER_MAP[leaderId] : undefined;
    const starterIds = leaderDef
      ? [...leaderDef.starterDeckIds]
      : [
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
    const leaderStartCoin = leaderDef
      ? (leaderDef.startResources.coin ?? 2) + (idx === 1 || idx === 3 ? -1 : 0)
      : startRes.coin;
    const leaderStartCompass = leaderDef
      ? (leaderDef.startResources.compass ?? 0) + (idx === 3 ? 2 : idx >= 1 ? 1 : 0)
      : startRes.compass;
    const isAi = mode === 'smart_ai' && idx > 0;
    const aiMeta = isAi ? smartAiRoster[idx - 1] : undefined;
    const workersTotal = leaderDef ? leaderDef.workersTotal : 2;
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
      leaderId,
      leaderState: leaderId ? initLeaderState(leaderId) : undefined,
      isAi: isAi ? true : undefined,
      aiPersona: aiMeta?.persona,
      aiDifficulty: isAi ? smartAiDifficulty : undefined,
      resources: {
        coin: Math.max(0, leaderDef ? leaderStartCoin : startRes.coin),
        compass: Math.max(0, leaderDef ? leaderStartCompass : startRes.compass),
        tablet: 0,
        arrowhead: 0,
        jewel: 0,
      },
      workersTotal,
      workersAvailable: workersTotal,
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
      idolSlotsUsed:
        leaderId === 'mystic' || leaderId === 'journalist'
          ? [false, false, false, false, false]
          : [false, false, false, false],
      overcomeGuardians: [],
      allTravelPlaneThisRound: false,
      noFearThisRound: false,
      floatingTravel: [],
      passed: false,
    };
    // 남작부인은 원작 규격(4장 + 특급 배달 1장 = 총 5장 시작)
    if (leaderId === 'baroness') {
      const sdIdx = player.deck.findIndex((c) => c.defId === 'el-1019');
      if (sdIdx !== -1) {
        const [sd] = player.deck.splice(sdIdx, 1);
        player.hand.push(sd);
        drawCards(player, 4);
      } else {
        drawCards(player, 5);
      }
    } else {
      drawCards(player, 5);
    }
    return player;
  });

  // 카드 시장 & 덱 셋업 (캠페인 계승 도구는 중복 제거 후 덱 맨 아래에 배치)
  const itemPool = [
    ...ITEM_CARD_DEFS,
    ...(elEnabled ? EL_ITEM_CARDS : []),
    ...(meEnabled ? [...ME_ITEM_CARDS, ...PROMO_CARDS.filter((c) => c.kind === 'item')] : []),
  ];
  const artifactPool = [
    ...ARTIFACT_CARD_DEFS,
    ...(elEnabled ? EL_ARTIFACT_CARDS : []),
    ...(meEnabled ? [...ME_ARTIFACT_CARDS, ...PROMO_CARDS.filter((c) => c.kind === 'artifact')] : []),
  ];
  let itemCards: CardInstance[] = shuffle(
    itemPool.map((d, i) => ({ uid: `it-${i + 1}`, defId: d.id })),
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
    artifactPool.map((d, i) => ({ uid: `ar-${i + 1}`, defId: d.id })),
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
  const siteL1Pool = [
    ...SITE_L1_DEFS,
    ...(elEnabled ? EL_SITES_L1 : []),
    ...(meEnabled ? ME_SITES_L1 : []),
    ...(tpEnabled ? TP_SITES_L1 : []),
  ];
  const siteL2Pool = [
    ...SITE_L2_DEFS,
    ...(elEnabled ? EL_SITES_L2 : []),
    ...(meEnabled ? ME_SITES_L2 : []),
    ...(tpEnabled ? TP_SITES_L2 : []),
  ];
  const guardianPool = [
    ...GUARDIAN_DEFS,
    ...(elEnabled ? EL_GUARDIANS : []),
    ...(meEnabled ? ME_GUARDIANS : []),
    ...(tpEnabled ? TP_GUARDIANS : []),
  ];
  const needExtraIdols =
    boardId === 'tree' || boardId === 'spider' || boardId === 'lizard' || boardId === 'owl';
  const idolPool = [
    ...IDOL_DEFS,
    ...(elEnabled ? EL_IDOLS : []),
    ...(meEnabled || (needExtraIdols && !elEnabled && !tpEnabled) ? ME_IDOLS : []),
    ...(tpEnabled ? TP_IDOLS : []),
  ];
  const assistantPool = [
    ...ASSISTANT_DEFS,
    ...(elEnabled ? EL_ASSISTANTS : []),
    ...(meEnabled ? ME_ASSISTANTS : []),
    ...(tpEnabled ? TP_ASSISTANTS : []),
  ];

  const siteL1Deck = shuffle(siteL1Pool.map((s) => s.id), rng);
  const siteL2Deck = shuffle(siteL2Pool.map((s) => s.id), rng);
  const guardianDeck = shuffle(guardianPool.map((g) => g.id), rng);
  const idolDeck = shuffle(idolPool.map((x) => x.id), rng);
  // 캠페인 2챕터(생존자): I단계에 우상 대신 보급 도구가 배치되므로 시작 시 상자 우상 1개 지급
  if (campaignChapter === 2) {
    idolDeck.shift();
    players[0].idolsOnBoard = 1;
  }
  const resTokens = shuffle(RESEARCH_BONUS_DEFS.map((r) => r.id), rng);
  // 조수 배치 (뱀 사원은 4단계 구출 조수 더미 분리, 나머지를 하단 3더미로 분배)
  const asstIds = shuffle(assistantPool.map((a) => a.id), rng);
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

  // 연구 트랙 보너스 토큰 배치 (4챕터 조수의 사원은 보너스 토큰 없음 · 인원 수 및 사원별 최고 단계 반영)
  const researchBonusSlots: ArnakGameState['researchBonusSlots'] = [];
  const topTierInit = getTempleTopTier(boardId);
  if (campaignChapter !== 4) {
    const trackDef = RESEARCH_TRACKS[boardId];
    for (let tier = 1; tier <= topTierInit; tier += 1) {
      const spaces = trackDef[tier]?.spaces ?? [];
      spaces.forEach((sp, sIdx) => {
        const tokenCount =
          tier === topTierInit && sp.faceDown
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
      // 부엉이 사원(owl) 상단 I단계 4곳(l1-1..4)은 우상 2개 배치 (실물 owl-temple.jpg 1:1)
      const isOwlDoubleIdol =
        boardId === 'owl' && ['l1-1', 'l1-2', 'l1-3', 'l1-4'].includes(slotId);
      const idolCount = meta.tier === 'level2' || isOwlDoubleIdol ? 2 : 1;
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
    : meChapterDef
      ? {
          series: 'missing_expedition',
          chapterId: Math.min(4, meChapterDef.id) as KutilChapterId,
          meChapterId: meChapterDef.id,
          triggeredStoryTiers: [],
          pendingStoryEvent: {
            id: `intro-me-${meChapterDef.id}`,
            titleKo: meChapterDef.introTitleKo,
            bodyKo: meChapterDef.introBodyKo,
          },
          rescuedAssistantDefId: null,
          supplyItemsCollected: 0,
          tunnelGuardians: [],
          floodLevel: 0,
          campaignBonusVp: 0,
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
    expansions,
    phase: 'playing',
    logs: [],
    seed,
  };

  if (anyLeadersEnabled) {
    applyLeaderGameStartSetup(state);
  }
  setupMonkeyTrackArtifact(state);
  setupLizardTrack(state);
  // 신규 확장 사원(나무·폭포·거미·부엉이) 전용 셋업
  if (boardId === 'tree') {
    state.treeTrackIdols = [idolDeck.shift() ?? null, idolDeck.shift() ?? null];
    state.treePedestalsUsed = {
      tier3: [false, false, false, false],
      tier5: [false, false, false, false],
    };
  } else if (boardId === 'waterfall') {
    state.waterfallSiteDefId = siteL1Deck.shift() ?? null;
  } else if (boardId === 'owl') {
    state.owlNestClaims = {};
  } else if (boardId === 'spider') {
    state.spiderTrackIdolId = idolDeck.shift() ?? null;
    state.spiderAltarClaims = {};
    state.spiderAltars = SPIDER_ALTAR_DEFS.map((def) => ({
      id: def.id,
      vp: def.vp,
      triggerTier: def.triggerTier,
      artifact: state.artifactDeck.shift() ?? null,
      claimedBy: [],
    }));
  }

  const boardLabelKo = getTempleNameKo(boardId);
  addLog(
    state,
    0,
    meChapterDef
      ? `〈실종된 탐험대〉 ${meChapterDef.titleKo} 시작! (${boardLabelKo} · 난이도 ${difficulty})`
      : chapterDef
      ? `〈쿠틸 교수 수색〉 ${chapterDef.titleKo} 시작! (${boardLabelKo} · 난이도 ${difficulty}${campaignChapter === 2 ? ' · 시작 상자 우상 +1' : ''})`
      : mode === 'smart_ai'
        ? `스마트 AI 대전 시작! (${boardLabelKo} · ${playerCount}인전 · ${SMART_AI_DIFFICULTY_META[smartAiDifficulty ?? 'expert'].labelKo}${elEnabled ? ' · 탐험대장 확장' : ''})`
        : `1라운드가 시작되었습니다. (${boardLabelKo}${mode === 'solo' ? ` · 솔로 난이도 ${difficulty}` : ` · ${playerCount}인`}${elEnabled ? ' · 탐험대장 확장' : ''})`,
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
  // 할인 아이콘을 required에서 선차감 (비행기 할인은 가장 비싼 요구 아이콘부터 우선 제거)
  const remReq = [...required];
  const iconValueRank: Record<TravelIcon, number> = { plane: 3, car: 2, ship: 2, boot: 1 };
  for (const disc of discountTravel) {
    const exactIdx = remReq.indexOf(disc);
    if (exactIdx !== -1) {
      remReq.splice(exactIdx, 1);
    } else if (disc === 'plane' && remReq.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < remReq.length; i += 1) {
        if (iconValueRank[remReq[i]] > iconValueRank[remReq[bestIdx]]) bestIdx = i;
      }
      remReq.splice(bestIdx, 1);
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

const RESOURCE_KEYS: readonly ResourceKey[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];

function canPayResources(
  player: PlayerState,
  cost: Partial<Record<ResourceKey, number>>,
  discount: Partial<Record<ResourceKey, number>> = {},
): boolean {
  for (const key of RESOURCE_KEYS) {
    const rawVal = cost[key];
    if (!rawVal) continue;
    const req = Math.max(0, rawVal - (discount[key] ?? 0));
    if (player.resources[key] < req) return false;
  }
  return true;
}

function spendResources(
  player: PlayerState,
  cost: Partial<Record<ResourceKey, number>>,
  discount: Partial<Record<ResourceKey, number>> = {},
): void {
  for (const key of RESOURCE_KEYS) {
    const rawVal = cost[key];
    if (!rawVal) continue;
    const req = Math.max(0, rawVal - (discount[key] ?? 0));
    player.resources[key] -= req;
  }
}

/** floatingTravel에서 가장 저렴한 이동 아이콘(신발 -> 차/배 -> 비행기) 1개를 소비 */
export function consumeLowestTravelForBoot(player: PlayerState): TravelIcon | null {
  if (player.floatingTravel.length === 0) return null;
  const rank: Record<TravelIcon, number> = { boot: 0, car: 1, ship: 1, plane: 2 };
  let bestIdx = 0;
  for (let i = 1; i < player.floatingTravel.length; i += 1) {
    if (rank[player.floatingTravel[i]] < rank[player.floatingTravel[bestIdx]]) bestIdx = i;
  }
  return player.floatingTravel.splice(bestIdx, 1)[0] ?? null;
}

/** 우상 즉시 보너스 통합 적용 (발굴지·트랙·도마뱀 6단계·탐험가 간식 공통) */
export function applyIdolInstantBonus(
  state: ArnakGameState,
  playerIndex: number,
  idolId: string,
): IdolDef | undefined {
  const player = state.players[playerIndex];
  const idol = IDOL_MAP[idolId];
  if (!player || !idol) return undefined;
  switch (idol.bonus) {
    case 'coin':
      player.resources.coin += 1;
      break;
    case 'compass':
      player.resources.compass += 1;
      break;
    case 'tablet':
      player.resources.tablet += 1;
      break;
    case 'upgrade':
      grantResourceBundle(state, playerIndex, { upgrade: 1 }, idol.nameKo);
      break;
    case 'exile':
      grantResourceBundle(state, playerIndex, { exile: 1 }, idol.nameKo);
      break;
    case 'refresh_assistant':
      grantResourceBundle(state, playerIndex, { refreshAssistant: 1 }, idol.nameKo);
      break;
    case 'draw':
      drawCards(player, 1, state);
      break;
    case 'fear_2_tablets':
      grantResourceBundle(state, playerIndex, { fear: 1, tablet: 2 }, idol.nameKo);
      break;
    case 'fear_arrowhead':
      grantResourceBundle(state, playerIndex, { fear: 1, arrowhead: 1 }, idol.nameKo);
      break;
    case 'coin_or_compass':
      player.resources.coin += 1;
      player.resources.compass += 1;
      break;
    case 'overcome_guardian': {
      const hasMyGuard = Object.values(state.boardSites).some(
        (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
      );
      if (hasMyGuard) {
        enqueuePendingChoice(state, {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          sourceLabel: idol.nameKo,
        });
      } else {
        player.resources.arrowhead += 1;
      }
      break;
    }
    case 'tablet_2vp':
      player.resources.tablet += 1;
      player.idolBonusVp = (player.idolBonusVp ?? 0) + 2;
      break;
  }
  return idol;
}

function enqueuePendingChoice(state: ArnakGameState, choice: PendingChoice): void {
  if (!state.pendingChoice) {
    state.pendingChoice = choice;
    return;
  }
  state.pendingChoiceQueue = [...(state.pendingChoiceQueue ?? []), choice];
}

export function hasOpenWorkerSlot(site: BoardSlotSiteState): boolean {
  const maxOcc = site.tier === 'basic' ? (site.maxOccupants ?? 1) : 1;
  return site.occupants.length < maxOcc;
}

function removeOneOccupant(site: BoardSlotSiteState, playerIndex: number): boolean {
  const idx = site.occupants.indexOf(playerIndex);
  if (idx === -1) return false;
  site.occupants.splice(idx, 1);
  return true;
}

export function getResolvedSiteDef(boardId: TempleBoardId, site: BoardSlotSiteState) {
  if (!site.siteDefId) return null;
  return site.tier === 'basic'
    ? (getEffectiveBasicCampDef(boardId, site.slotId) ?? ALL_SITE_DEFS[site.siteDefId])
    : ALL_SITE_DEFS[site.siteDefId];
}

function popNextPendingChoice(state: ArnakGameState): void {
  if (state.pendingChoice) return;
  while (state.pendingChoiceQueue && state.pendingChoiceQueue.length > 0) {
    const next = state.pendingChoiceQueue.shift() ?? null;
    if (!next) continue;
    // 통로의 소라 × 부엉이 사원 basic-1 등: 이미 업그레이드할 자원이 없으면 빈 upgrade_resource 모달 건너뜀
    if (next.kind === 'upgrade_resource') {
      const p = getActivePlayer(state);
      if (p.resources.tablet <= 0 && p.resources.arrowhead <= 0) continue;
    }
    state.pendingChoice = next;
    return;
  }
}

function grantResourceBundle(
  state: ArnakGameState,
  playerIndex: number,
  bundle: ResourceBundle,
  sourceLabel: string,
  isSiteReward = false,
): void {
  const player = state.players[playerIndex];
  if (bundle.coin) player.resources.coin += bundle.coin;
  if (bundle.compass) player.resources.compass += bundle.compass;
  if (bundle.tablet) player.resources.tablet += bundle.tablet;
  if (bundle.arrowhead) player.resources.arrowhead += bundle.arrowhead;
  if (bundle.jewel) player.resources.jewel += bundle.jewel;
  if (bundle.draw) drawCards(player, bundle.draw, state);

  // 전쟁 가면(noFearThisRound)은 수호자 공포만, 광부의 안전모(ignoreFearSiteEffectsThisRound)는 발굴지 공포만 면제
  if (bundle.fear) {
    if (isSiteReward && player.ignoreFearSiteEffectsThisRound) {
      addLog(state, playerIndex, '[광부의 안전모] 발굴지 공포 효과를 무시했습니다!', 'good');
    } else {
      for (let i = 0; i < bundle.fear; i += 1) {
        player.playArea.push({
          uid: `fear-${state.round}-${playerIndex}-${state.logs.length}-${i}`,
          defId: 'fear',
        });
      }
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

  // 코인 지불 → 보상 효과 (거미 사원 basic-5: 코인 1 → 보석 1)
  if (bundle.coinForReward) {
    const { coin, reward } = bundle.coinForReward;
    if (player.resources.coin >= coin) {
      player.resources.coin -= coin;
      addLog(state, playerIndex, `[${sourceLabel}] 코인 ${coin}개를 지불해 보상을 획득합니다.`, 'good');
      grantResourceBundle(state, playerIndex, reward, sourceLabel, false);
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 코인이 부족해(${coin}개 필요) 보상을 얻지 못했습니다.`, 'warn');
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

  // 조수 재준비 (refreshAssistant / refreshAssistants)
  const refreshCount = (bundle.refreshAssistant ?? 0) + (bundle.refreshAssistants ?? 0);
  if (refreshCount > 0) {
    const exhaustedIdxs = player.assistants
      .map((a, idx) => (a.exhausted ? idx : -1))
      .filter((idx) => idx !== -1);
    if (exhaustedIdxs.length > 0) {
      if (exhaustedIdxs.length <= refreshCount) {
        for (const idx of exhaustedIdxs) {
          player.assistants[idx].exhausted = false;
        }
        addLog(state, playerIndex, `[${sourceLabel}] 조수 ${exhaustedIdxs.length}명 재준비 완료!`, 'good');
      } else {
        enqueuePendingChoice(state, {
          kind: 'refresh_assistant',
          count: refreshCount,
          sourceLabel,
        });
      }
    }
  }

  if (bundle.useSupplyAssistantSilver) {
    if (state.assistantStacks.some((st) => st.length > 0)) {
      enqueuePendingChoice(state, {
        kind: 'use_supply_assistant',
        gold: false,
        sourceLabel,
      });
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 공급처에 사용 가능한 조수가 없습니다.`, 'warn');
    }
  }
  if (bundle.useSupplyAssistantGold) {
    if (state.assistantStacks.some((st) => st.length > 0)) {
      enqueuePendingChoice(state, {
        kind: 'use_supply_assistant',
        gold: true,
        sourceLabel,
      });
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 공급처에 사용 가능한 조수가 없습니다.`, 'warn');
    }
  }
  if (bundle.encounterTier) {
    const deck = ME_ENCOUNTER_DECKS[bundle.encounterTier];
    const card = deck[(state.logs.length + state.round * 7 + playerIndex * 3) % deck.length];
    enqueuePendingChoice(state, {
      kind: 'choose_binary_option',
      titleKo: `조우 카드 (${bundle.encounterTier}) · ${card.titleKo}`,
      options: [
        { id: `me_enc:${bundle.encounterTier}:${card.id}:left`, labelKo: card.leftLabelKo },
        { id: `me_enc:${bundle.encounterTier}:${card.id}:right`, labelKo: card.rightLabelKo },
      ],
      sourceLabel,
    });
  }
  if (bundle.refreshGuardianBoon && bundle.refreshGuardianBoon > 0) {
    let refreshed = 0;
    for (const g of player.overcomeGuardians) {
      if (g.boonUsed && !g.noBoon && refreshed < bundle.refreshGuardianBoon) {
        g.boonUsed = false;
        refreshed += 1;
      }
    }
    if (refreshed > 0) {
      addLog(state, playerIndex, `[${sourceLabel}] 수호자 축복 ${refreshed}개를 앞면으로 재준비했습니다!`, 'good');
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 재준비할 사용한 수호자 축복이 없습니다.`, 'info');
    }
  }
  if (bundle.choiceCoinOrCompass) {
    enqueuePendingChoice(state, {
      kind: 'choose_binary_option',
      titleKo: `${sourceLabel} 선택`,
      options: [
        { id: 'res_choice_coin', labelKo: '코인 +1' },
        { id: 'res_choice_compass', labelKo: '나침반 +1' },
      ],
      sourceLabel,
    });
  }
  if (bundle.freeIdolBonus) {
    enqueuePendingChoice(state, {
      kind: 'el_use_idol_effect_card',
      sourceLabel,
    });
  }
  if (bundle.gainTrackIdol) {
    const nextIdol = state.idolDeck.shift() ?? IDOL_DEFS[state.logs.length % IDOL_DEFS.length]?.id;
    if (nextIdol) {
      player.idolsOnBoard += 1;
      const idol = applyIdolInstantBonus(state, playerIndex, nextIdol);
      addLog(
        state,
        playerIndex,
        `[${sourceLabel}] 트랙 우상 획득: ${idol?.nameKo ?? nextIdol} (${idol?.textKo ?? '+3VP'})`,
        'vp',
      );
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 획득할 우상이 남아 있지 않습니다.`, 'warn');
    }
  }
  if (bundle.darkTablet && bundle.darkTablet > 0) {
    player.darkTablets = (player.darkTablets ?? 0) + bundle.darkTablet;
    player.resources.tablet += bundle.darkTablet;
    addLog(
      state,
      playerIndex,
      `[${sourceLabel}] 어둠의 석판 +${bundle.darkTablet} 획득! (석판 사용 가능 · 종료 시 각 -1VP)`,
      'warn',
    );
  }
  if (bundle.freeBasicSite) {
    enqueuePendingChoice(state, {
      kind: 'activate_site_free',
      allowedTiers: ['basic'],
      mustBeEmpty: false,
      times: 1,
      sourceLabel,
    });
  }
  if (bundle.freeL1Site) {
    enqueuePendingChoice(state, {
      kind: 'activate_site_free',
      allowedTiers: ['level1'],
      mustBeEmpty: false,
      times: 1,
      sourceLabel,
    });
  }
  if (bundle.discountItem && bundle.discountItem > 0) {
    enqueuePendingChoice(state, {
      kind: 'buy_with_discount',
      cardKind: 'item',
      discount: bundle.discountItem,
      includeDeckTop: true,
      sourceLabel: `${sourceLabel} (도구 -${bundle.discountItem} 코인 할인)`,
    });
  }
  if (bundle.discountArtifact && bundle.discountArtifact > 0) {
    enqueuePendingChoice(state, {
      kind: 'buy_with_discount',
      cardKind: 'artifact',
      discount: bundle.discountArtifact,
      includeDeckTop: true,
      sourceLabel: `${sourceLabel} (유물 -${bundle.discountArtifact} 나침반 할인)`,
    });
  }
  if (bundle.freeArtifact) {
    const hasMarketArtifact = state.market.some(
      (c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact',
    );
    if (hasMarketArtifact || state.artifactDeck.length > 0) {
      enqueuePendingChoice(state, {
        kind: 'buy_with_discount',
        cardKind: 'artifact',
        discount: 99,
        includeDeckTop: !hasMarketArtifact,
        sourceLabel: `${sourceLabel} (유물 무료 획득)`,
      });
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 획득할 유물 카드가 시장과 덱에 없습니다.`, 'warn');
    }
  }
  if (bundle.freeGuardian) {
    const hasMyGuarded = Object.values(state.boardSites).some(
      (s) => s.guardianId !== null && s.occupants.includes(playerIndex),
    );
    if (hasMyGuarded) {
      enqueuePendingChoice(state, {
        kind: 'overcome_guardian_free',
        requireUnoccupiedByOthers: false,
        requireMyOccupied: true,
        sourceLabel,
      });
    } else {
      addLog(state, playerIndex, `[${sourceLabel}] 내 점유지에 극복할 수호자가 없습니다.`, 'warn');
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

  // 할인 아이콘을 required에서 선차감 (비행기 할인은 가장 비싼 요구 아이콘부터 우선 제거)
  const remReq = [...required];
  const iconValueRank: Record<TravelIcon, number> = { plane: 3, car: 2, ship: 2, boot: 1 };
  for (const disc of discountTravel) {
    const exactIdx = remReq.indexOf(disc);
    if (exactIdx !== -1) {
      remReq.splice(exactIdx, 1);
    } else if (disc === 'plane' && remReq.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < remReq.length; i += 1) {
        if (iconValueRank[remReq[i]] > iconValueRank[remReq[bestIdx]]) bestIdx = i;
      }
      remReq.splice(bestIdx, 1);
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

function ensureCanMainAction(state: ArnakGameState, allowPendingDig = false): string | null {
  if (state.phase !== 'playing') return '게임 진행 중이 아닙니다.';
  if (state.pendingChoice) return '진행 중인 선택 효과부터 완료하세요.';
  if (!allowPendingDig && state.pendingDigDiscount) {
    return '보류 중인 할인 발굴을 먼저 완료하거나 [할인 발굴 취소]를 누르세요.';
  }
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
  const err = ensureCanMainAction(prevState, true);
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

  const def =
    site.tier === 'basic'
      ? (getEffectiveBasicCampDef(state.boardId, slotId) ?? ALL_SITE_DEFS[site.siteDefId])
      : ALL_SITE_DEFS[site.siteDefId];
  if (state.pendingDigDiscount?.basicOnly && site.tier !== 'basic') {
    return { ok: false, state: prevState, error: `[${state.pendingDigDiscount.sourceLabel}] 기본 캠프만 선택할 수 있습니다.` };
  }
  const isFloodedBasic =
    isKutilCampaign(state) &&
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
  const adjacentBasicAfter = Boolean(state.pendingDigDiscount?.adjacentBasicAfter && site.tier === 'basic');
  const stickSourceLabel = state.pendingDigDiscount?.sourceLabel ?? def.nameKo;
  const payRes = payTravelCost(state, player, requiredTravel, discardCardUids, coinsSpent, activeDiscount);
  if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };

  site.occupants.push(player.index);
  player.workersAvailable -= 1;
  state.pendingDigDiscount = null;
  state.mainActionUsedThisTurn = true;
  grantResourceBundle(state, player.index, def.reward, def.nameKo, true);
  if (adjacentBasicAfter) {
    const num = Number(slotId.replace('basic-', ''));
    const adjIds = [`basic-${num - 1}`, `basic-${num + 1}`].filter((id) => Boolean(state.boardSites[id]));
    if (adjIds.length > 0) {
      enqueuePendingChoice(state, {
        kind: 'activate_site_free',
        allowedTiers: ['basic'],
        allowedSlotIds: adjIds,
        mustBeEmpty: false,
        times: 1,
        sourceLabel: `${stickSourceLabel} (인접 캠프)`,
      });
    }
  }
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
  const err = ensureCanMainAction(prevState, true);
  if (err) return { ok: false, state: prevState, error: err };

  if (prevState.pendingDigDiscount?.basicOnly) {
    return {
      ok: false,
      state: prevState,
      error: `[${prevState.pendingDigDiscount.sourceLabel}] 기본 캠프만 선택할 수 있습니다.`,
    };
  }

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

  // 수호자 먼저 배치 (overcome_guardian 우상 획득 시 방금 나온 수호자도 즉시 극복 가능)
  let guardMsg = '';
  if (state.guardianDeck.length > 0) {
    site.guardianId = state.guardianDeck.shift() ?? null;
    if (site.guardianId) {
      guardMsg = ` · 수호자 [${GUARDIAN_MAP[site.guardianId].nameKo}] 출현!`;
    }
  }

  // 우상 획득 및 즉시 보너스 발동 (I단계 1개, II단계 2개)
  let idolMsg = '';
  if (site.idolIds.length > 0) {
    const acquiredIdols = [...site.idolIds];
    site.idolIds = [];
    player.idolsOnBoard += acquiredIdols.length;
    const bonusTexts: string[] = [];
    for (const idolId of acquiredIdols) {
      const idol = applyIdolInstantBonus(state, player.index, idolId);
      if (idol) bonusTexts.push(`${idol.nameKo}(${idol.textKo})`);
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

  const def = ALL_SITE_DEFS[newSiteId];
  grantResourceBundle(state, player.index, def.reward, def.nameKo, true);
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
    if (player.resources.coin < (cost.resources?.coin ?? 0) + coinsSpent) {
      return { ok: false, state: prevState, error: '자원 코인과 비행기 대체용 코인의 합계가 부족합니다.' };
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
    } else if (
      player.leaderId === 'baroness' &&
      player.leaderState?.specialDeliveryAvailable
    ) {
      // 남작부인 특급 배달: 구매한 도구를 덱 맨 아래 대신 즉시 손패로 획득
      player.leaderState.specialDeliveryAvailable = false;
      player.leaderState.specialDeliveryUsedThisRound = true;
      player.hand.push(boughtCard);
      addLog(state, player.index, `[남작부인 특급 배달] [${def.nameKo}]이(가) 즉시 손으로 배달되었습니다!`, 'good');
    } else if (player.putBoughtItemOnTopThisRound) {
      // 뜰채 효과: 구매한 도구를 덱 맨 위에 배치
      player.deck.unshift(boughtCard);
      addLog(state, player.index, `[뜰채] [${def.nameKo}]을(를) 덱 맨 위에 올렸습니다.`, 'good');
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

  if (!def.isFreeAction && prevState.pendingDigDiscount) {
    return { ok: false, state: prevState, error: '보류 중인 할인 발굴을 먼저 완료하거나 [할인 발굴 취소]를 누르세요.' };
  }
  if (!def.isFreeAction && prevState.mainActionUsedThisTurn) {
    return { ok: false, state: prevState, error: '이번 턴의 주요 행동을 이미 사용했습니다.' };
  }
  if (def.kind === 'artifact' && playerOrig.resources.tablet < 1) {
    return { ok: false, state: prevState, error: '유물을 손에서 사용하려면 석판 1개가 필요합니다.' };
  }

  const preCheckErr =
    validatePlayCard(prevState, playerOrig, cardOrig, def) ??
    validateMePlayCard(prevState, playerOrig.index, def, true);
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

  const selfExileCodes = SELF_EXILE_CODES;

  if (selfExileCodes.has(def.effectCode)) {
    state.exilePile.push(played);
    player.exiledCount += 1;
    maybeRecordMysticFearExile(player, played.defId);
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

export const SELF_EXILE_CODES = new Set<string>([
  'exile_self_plane_dig',
  'exile_self_free_research',
  'exile_self_3_compass',
  'exile_self_artifact_4_discount',
  'exile_self_gain_item',
  'exile_self_overcome_guardian',
  'exile_self_draw_3',
]);

/** 공구함(el-1113)으로 시장 도구를 복사할 수 없는 카드 판정 */
export function isToolboxBlockedCard(def: ArnakCardDef): boolean {
  if (def.kind !== 'item') return true;
  if (SELF_EXILE_CODES.has(def.effectCode)) return true;
  return new Set([
    'el_parachute',
    'me_improvised_weapon',
    'me_calming_extract',
    'me_thoughtful_gift',
    'me_soda_pop',
    'me_map_to_temple',
    'me_flare_gun',
    'el_tool_box',
  ]).has(def.effectCode);
}

/** 할인 적용 후 돋보기/노트북 중 실제로 전진 가능한 칸이 1개 이상인지 확인 */
export function canAdvanceResearchWithDiscount(
  state: ArnakGameState,
  player: PlayerState,
  discountOptions: Array<Partial<Record<ResourceKey, number>>>,
  freeBookOnly = false,
): boolean {
  const trackDefs = RESEARCH_TRACKS[state.boardId];
  const tracks: Array<'glass' | 'book'> = freeBookOnly ? ['book'] : ['glass', 'book'];
  const discounts = discountOptions.length > 0 ? discountOptions : [{}];

  for (const track of tracks) {
    if (state.boardId === 'lizard' && state.lizardTrackGuardianId) {
      const curTier = track === 'glass' ? player.glassTier : player.bookTier;
      if (curTier === 4) continue;
    }
    const curTier = track === 'glass' ? player.glassTier : player.bookTier;
    const curSpace = track === 'glass' ? (player.glassSpace ?? 0) : (player.bookSpace ?? 0);
    const nextTier = getNextResearchTier(state.boardId, track, curTier);
    if (nextTier === null) continue;
    if (track === 'book' && nextTier > player.glassTier) continue;
    const nextDef = trackDefs[nextTier];
    for (let cIdx = 0; cIdx < nextDef.costs.length; cIdx += 1) {
      const meta = getResearchCostOptionMeta(state.boardId, track, curTier, curSpace, cIdx);
      if (!meta.valid || !meta.allowedForTrack || !meta.connected) continue;
      if (freeBookOnly) return true;
      const costOpt = nextDef.costs[cIdx];
      const effCost = getEffectiveResearchCost(state, nextTier, costOpt) as ResearchCostOption;
      for (const disc of discounts) {
        if (canAffordResearchCost(player, effCost, disc)) {
          return true;
        }
      }
    }
  }
  return false;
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
      if (def.effectCode === 'art_discard_refresh_2_asst' && !player.assistants.some((a) => a.exhausted)) {
        return '재준비할 소진된 조수가 없습니다.';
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
    case 'buy_item_3_discount': {
      const canMarket = state.market.some((c) => {
        if (!c) return false;
        const mDef = ALL_CARD_DEFS[c.defId];
        return mDef?.kind === 'item' && Math.max(0, mDef.cost - 3) <= player.resources.coin;
      });
      const topItem = state.itemDeck[0] ? ALL_CARD_DEFS[state.itemDeck[0].defId] : null;
      const canDeck = Boolean(topItem && Math.max(0, topItem.cost - 3) <= player.resources.coin);
      if (!canMarket && !canDeck) {
        return '할인(-3 코인)으로 구매할 수 있는 도구 카드가 없습니다.';
      }
      return null;
    }
    case 'buy_artifact_3_discount': {
      const canMarket = state.market.some((c) => {
        if (!c) return false;
        const mDef = ALL_CARD_DEFS[c.defId];
        return mDef?.kind === 'artifact' && Math.max(0, mDef.cost - 3) <= player.resources.compass;
      });
      const topArt = state.artifactDeck[0] ? ALL_CARD_DEFS[state.artifactDeck[0].defId] : null;
      const canDeck = Boolean(topArt && Math.max(0, topArt.cost - 3) <= player.resources.compass);
      if (!canMarket && !canDeck) {
        return '할인(-3 나침반)으로 구매할 수 있는 유물 카드가 없습니다.';
      }
      return null;
    }
    case 'art_gain_item_top': {
      const hasMarketItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
      if (!hasMarketItem && state.itemDeck.length === 0) {
        return '획득할 수 있는 도구 카드가 시장과 덱에 없습니다.';
      }
      return null;
    }
    case 'art_draw_2_bottom_keep_1':
    case 'art_draw_3_keep_1_top_1':
      if (player.deck.length === 0) {
        return '덱에 남은 카드가 없어 사용할 수 없습니다.';
      }
      return null;
    case 'art_research_discount':
      if (!canAdvanceResearchWithDiscount(state, player, [{ arrowhead: 1 }, { tablet: 2 }])) {
        return '할인을 적용해도 전진 가능한 연구 칸이 없습니다.';
      }
      return null;
    case 'art_research_jewel_discount':
      if (!canAdvanceResearchWithDiscount(state, player, [{ jewel: 1 }])) {
        return '할인을 적용해도 전진 가능한 연구 칸이 없습니다.';
      }
      return null;
    case 'art_l1_stack_top':
      if (state.siteL1Deck.length === 0) {
        return 'I단계 발굴지 더미가 비어 있습니다.';
      }
      return null;
    case 'art_exile_activate_basic': {
      const hasOtherCard = [...player.hand, ...player.playArea].some((c) => c.uid !== _card.uid);
      const hasEmptyBasic = sites.some((s) => s.tier === 'basic' && s.occupants.length === 0);
      if (!hasOtherCard && !hasEmptyBasic) {
        return '추방할 다른 카드와 비어 있는 기본 캠프가 모두 없습니다.';
      }
      return null;
    }
    case 'art_pay_compass_l2_stack':
      if (player.resources.compass < 1) {
        return '나침반이 1개 이상 필요합니다.';
      }
      if (state.siteL2Deck.length === 0) {
        return 'II단계 발굴지 더미가 비어 있습니다.';
      }
      return null;
    case 'compass_to_jewel':
    case 'compass_to_tablet_arrowhead':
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
      const nextBookTier = getNextResearchTier(state.boardId, 'book', player.bookTier);
      if (nextBookTier === null || nextBookTier > player.glassTier) {
        return '노트북을 전진할 수 없습니다. 먼저 돋보기를 전진하세요.';
      }
      const nextTierDef = RESEARCH_TRACKS[state.boardId][nextBookTier];
      const hasConnected = nextTierDef.costs.some((_, cIdx) => {
        const meta = getResearchCostOptionMeta(state.boardId, 'book', player.bookTier, player.bookSpace, cIdx);
        return meta.valid && meta.allowedForTrack && meta.connected;
      });
      if (!hasConnected) {
        return '현재 노트북 위치에서 연결된 다음 연구 칸이 없습니다.';
      }
      return null;
    }
    case 'el_goat':
      if (player.workersAvailable < 1) {
        return '배치할 수 있는 탐험가 말이 없습니다.';
      }
      return null;
    case 'el_hammock':
      if (!sites.some((s) => s.tier === 'level1' && s.occupants.includes(player.index))) {
        return 'I단계 발굴지에 배치된 내 탐험가가 없습니다.';
      }
      if (!sites.some((s) => s.tier === 'basic' && hasOpenWorkerSlot(s))) {
        return '이동할 비어 있는 기본 발굴지 슬롯이 없습니다.';
      }
      return null;
    case 'el_pathfinders_hat': {
      const myBasics = sites.filter((s) => s.tier === 'basic' && s.occupants.includes(player.index));
      if (myBasics.length === 0) {
        return '기본 발굴지에 배치된 내 탐험가가 없습니다.';
      }
      if (
        !sites.some(
          (s) =>
            s.tier === 'basic' &&
            s.siteDefId !== null &&
            hasOpenWorkerSlot(s) &&
            (myBasics.length > 1 || s.slotId !== myBasics[0].slotId),
        )
      ) {
        return '이동할 다른 빈 기본 발굴지 슬롯이 없습니다.';
      }
      return null;
    }
    case 'el_shovel': {
      const canBuy = state.market.some((c) => {
        if (!c) return false;
        const mDef = ALL_CARD_DEFS[c.defId];
        return mDef?.kind === 'artifact' && Math.max(0, mDef.cost - 2) <= player.resources.compass;
      });
      if (!canBuy) {
        return '시장에 할인(나침반 -2) 구매할 수 있는 유물이 없습니다.';
      }
      return null;
    }
    case 'el_hand_lens':
      if (player.glassTier < 2) {
        return '돋보기가 2단계 이상일 때 사용할 수 있습니다.';
      }
      return null;
    case 'el_first_aid_kit':
      if (player.deck.length === 0) {
        return '덱에 남은 카드가 없어 사용할 수 없습니다.';
      }
      return null;
    case 'el_tool_box':
      if (
        !state.market.some((c) => {
          if (!c) return false;
          const mDef = ALL_CARD_DEFS[c.defId];
          return Boolean(mDef && !isToolboxBlockedCard(mDef));
        })
      ) {
        return '시장에 공구함으로 복사할 수 있는 일반 도구가 없습니다.';
      }
      return null;
    case 'el_friendship_medallion': {
      const hasSilver = player.assistants.some((a) => !a.gold);
      const canHire =
        player.assistants.length < getMaxAssistants(state) &&
        state.assistantStacks.some((st) => st.length > 0);
      if (!hasSilver && !canHire) {
        return '고용하거나 업그레이드할 조수가 없습니다.';
      }
      return null;
    }
    case 'el_start_transmission':
      if (player.workersTotal - player.workersAvailable < 1) {
        return '보드에 배치된 일꾼이 없습니다.';
      }
      return null;
    case 'el_camera': {
      const topRow = ['l1-1', 'l1-2', 'l1-3', 'l1-4'];
      const botRow = ['l1-5', 'l1-6', 'l1-7', 'l1-8'];
      const inTop = topRow.some((id) => state.boardSites[id]?.occupants.includes(player.index));
      const inBot = botRow.some((id) => state.boardSites[id]?.occupants.includes(player.index));
      const hasTarget =
        (inTop && topRow.some((id) => state.boardSites[id]?.siteDefId !== null)) ||
        (inBot && botRow.some((id) => state.boardSites[id]?.siteDefId !== null));
      if (!hasTarget) {
        return '내 탐험가가 있는 줄에 공개된 I단계 발굴지가 없습니다.';
      }
      return null;
    }
    case 'el_one_eyed_statue':
      if (player.resources.jewel < 1) {
        return '보석 1개가 필요합니다.';
      }
      return null;
    case 'el_pedestal':
      if (!player.idolSlotsUsed.some(Boolean) || player.idolsOnBoard <= 0) {
        return '개인 보드 슬롯에 배치된 우상이 없습니다.';
      }
      return null;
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
      if (!sites.some((s) => (s.tier === 'basic' || s.tier === 'level1') && s.siteDefId !== null && hasOpenWorkerSlot(s))) {
        return '이동할 수 있는 빈 기본/I단계 발굴지가 없습니다.';
      }
      return null;
    case 'art_relocate_basic':
      if (!sites.some((s) => s.occupants.includes(player.index))) {
        return '보드에 배치된 내 탐험가가 없습니다.';
      }
      if (!sites.some((s) => s.tier === 'basic' && s.siteDefId !== null && hasOpenWorkerSlot(s))) {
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
      if (player.workersAvailable < 1 || !sites.some((s) => s.tier === 'basic' && hasOpenWorkerSlot(s))) {
        return '남은 탐험가와 비어 있는 기본 캠프 슬롯이 필요합니다.';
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

  if (
    applyElAssistantEffect(state, playerIndex, def.id, gold, choice, (s, pIdx, bundle, label) => {
      grantResourceBundle(s, pIdx, bundle as ResourceBundle, label);
    })
  ) {
    return;
  }
  if (
    applyMeOrTpAssistantEffect(
      state,
      playerIndex,
      def.id,
      gold,
      choice,
      (s, pIdx, bundle, label) => {
        grantResourceBundle(s, pIdx, bundle as ResourceBundle, label);
      },
      enqueuePendingChoice,
    )
  ) {
    return;
  }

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
        enqueuePendingChoice(state, {
          kind: 'pay_boot_for_arrowhead',
          sourceLabel: def.nameKo,
        });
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
        enqueuePendingChoice(state, { kind: 'discard_from_hand', count: 1, optional: false, sourceLabel: def.nameKo });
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
      enqueuePendingChoice(state, {
        kind: 'buy_with_discount',
        cardKind: choice === 'travel' ? 'artifact' : 'item',
        discount: gold ? 2 : 1,
        includeDeckTop: false,
        sourceLabel: def.nameKo,
      });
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
  enqueuePendingChoice(state, {
    kind: 'exile_from_hand_or_play',
    count: 1,
    excludeCardUid,
    sourceLabel,
    thenReward,
    thenPendingChoice,
  });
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
      drawCards(player, 2, state);
      break;
    case 'art_draw_1':
      drawCards(player, 1, state);
      break;
    case 'draw_1_coin_compass':
      drawCards(player, 1, state);
      player.resources.coin += 1;
      player.resources.compass += 1;
      break;
    case 'art_draw_1_coin':
      drawCards(player, 1, state);
      player.resources.coin += 1;
      break;
    case 'art_draw_1_exile':
      drawCards(player, 1, state);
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
      drawCards(player, 3, state);
      break;
    case 'exile_self_free_research': {
      const nextBookTier = getNextResearchTier(state.boardId, 'book', player.bookTier);
      if (nextBookTier !== null && nextBookTier <= player.glassTier) {
        const nextBookDef = RESEARCH_TRACKS[state.boardId][nextBookTier];
        const connectedIdxs = nextBookDef.costs
          .map((_, idx) => {
            const meta = getResearchCostOptionMeta(state.boardId, 'book', player.bookTier, player.bookSpace, idx);
            return meta.valid && meta.allowedForTrack && meta.connected ? idx : -1;
          })
          .filter((idx) => idx !== -1);
        if (connectedIdxs.length > 1) {
          state.pendingChoice = {
            kind: 'research_with_discount',
            discountOptions: [{}],
            freeBookOnly: true,
            sourceLabel: def.nameKo,
          };
        } else if (connectedIdxs.length === 1) {
          advanceResearchInternal(state, playerIndex, 'book', connectedIdxs[0], true);
        } else {
          player.resources.compass += 1;
        }
      } else {
        player.resources.compass += 1;
      }
      break;
    }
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
      if (!player.assistants.some((a) => a.exhausted)) {
        addLog(state, playerIndex, `[${def.nameKo}] 재준비할 소진된 조수가 없습니다.`, 'info');
      } else if (player.hand.length > 0) {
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
        const sDef = getResolvedSiteDef(state.boardId, occupied)!;
        if (occupied.tier === 'level2') {
          if (player.resources.compass < 2) {
            addLog(state, playerIndex, `[${def.nameKo}] II단계 발굴지 재발동에는 나침반 2개가 필요합니다.`, 'warn');
            break;
          }
          player.resources.compass -= 2;
        }
        grantResourceBundle(state, playerIndex, sDef.reward, def.nameKo, true);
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
        removeOneOccupant(occSites[0], playerIndex);
        player.workersAvailable += 1;
      }
      player.allTravelPlaneThisRound = true;
      break;
    }
    case 'art_relocate_l1_basic': {
      const hasMyWorker = Object.values(state.boardSites).some((s) => s.occupants.includes(playerIndex));
      const hasDest = Object.values(state.boardSites).some(
        (s) => (s.tier === 'basic' || s.tier === 'level1') && s.siteDefId !== null && hasOpenWorkerSlot(s),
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
        (s) => s.tier === 'basic' && s.siteDefId !== null && hasOpenWorkerSlot(s),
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
        (s) => s.tier === 'basic' && hasOpenWorkerSlot(s),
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
        grantResourceBundle(state, playerIndex, ALL_SITE_DEFS[topL1].reward, def.nameKo, true);
        state.siteL1Deck.push(topL1);
      }
      break;
    }
    case 'art_pay_compass_l2_stack':
      if (state.siteL2Deck.length === 0) {
        addLog(state, playerIndex, `[${def.nameKo}] II단계 발굴지 더미가 비어 있습니다.`, 'warn');
      } else if (player.resources.compass >= 1) {
        player.resources.compass -= 1;
        const topL2 = state.siteL2Deck.shift();
        if (topL2) {
          grantResourceBundle(state, playerIndex, ALL_SITE_DEFS[topL2].reward, def.nameKo, true);
          state.siteL2Deck.push(topL2);
        }
      }
      break;
    case 'art_pay_coin_2_basic':
      if (player.resources.coin >= 1) {
        if (fromMarketBuy) {
          enqueuePendingChoice(state, {
            kind: 'choose_binary_option',
            titleKo: `${def.nameKo} 발동 선택`,
            options: [
              { id: 'astrolabe_pay_coin', labelKo: '코인 1개 지불 → 다른 기본 캠프 2곳 발동' },
              { id: 'astrolabe_skip', labelKo: '코인 아끼고 건너뛰기' },
            ],
            sourceLabel: def.nameKo,
          });
        } else {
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
      if (canAdvanceResearchWithDiscount(state, player, [{ arrowhead: 1 }, { tablet: 2 }])) {
        state.pendingChoice = {
          kind: 'research_with_discount',
          discountOptions: [{ arrowhead: 1 }, { tablet: 2 }],
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 할인 적용 후에도 전진 가능한 연구 칸이 없습니다.`, 'info');
      }
      break;
    case 'art_research_jewel_discount':
      if (canAdvanceResearchWithDiscount(state, player, [{ jewel: 1 }])) {
        state.pendingChoice = {
          kind: 'research_with_discount',
          discountOptions: [{ jewel: 1 }],
          sourceLabel: def.nameKo,
        };
      } else {
        addLog(state, playerIndex, `[${def.nameKo}] 할인 적용 후에도 전진 가능한 연구 칸이 없습니다.`, 'info');
      }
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
    default: {
      const handledByMe = applyMeCardEffect(
        state,
        playerIndex,
        card.uid,
        def,
        (s, pIdx, bundle, label) => {
          grantResourceBundle(s, pIdx, bundle, label);
        },
        drawCards,
        fromMarketBuy,
        applyAssistantEffect,
      );
      if (!handledByMe) {
        applyElCardEffect(
          state,
          playerIndex,
          card,
          def,
          {
            drawCards,
            openExileExcluding: openExileChoiceExcluding,
            grantBundle: (s, pIdx, bundle, label) => {
              grantResourceBundle(s, pIdx, bundle as ResourceBundle, label);
            },
            enqueue: enqueuePendingChoice,
            getMaxAssistants,
            hasOpenWorkerSlot,
          },
          fromMarketBuy,
        );
      }
      break;
    }
  }
}

/** 연구 트랙 비자원 이동 아이콘 비용 자동 결제 탐색 (floatingTravel → 손패 카드 0~2장 → 코인 2=비행기) */
function findAutoResearchTravelPayment(
  player: PlayerState,
  required: TravelIcon[],
): { cardUids: string[]; coins: number } | null {
  if (required.length === 0) return { cardUids: [], coins: 0 };
  const maxCoins = Math.floor(player.resources.coin / 2) * 2;
  // 1) 무료/임시 이동 + 코인
  for (let c = 0; c <= maxCoins; c += 2) {
    if (solveTravelPayment(required, [], player.floatingTravel, c, player.allTravelPlaneThisRound).ok) {
      return { cardUids: [], coins: c };
    }
  }
  // 2) 손패 카드 1장 (+ 코인)
  for (const card of player.hand) {
    for (let c = 0; c <= maxCoins; c += 2) {
      if (solveTravelPayment(required, [card], player.floatingTravel, c, player.allTravelPlaneThisRound).ok) {
        return { cardUids: [card.uid], coins: c };
      }
    }
  }
  // 3) 손패 카드 2장 (+ 코인)
  for (let i = 0; i < player.hand.length; i += 1) {
    for (let j = i + 1; j < player.hand.length; j += 1) {
      const pair = [player.hand[i], player.hand[j]];
      for (let c = 0; c <= maxCoins; c += 2) {
        if (solveTravelPayment(required, pair, player.floatingTravel, c, player.allTravelPlaneThisRound).ok) {
          return { cardUids: pair.map((p) => p.uid), coins: c };
        }
      }
    }
  }
  return null;
}

/** 연구 트랙 비용(자원 + 우상 + 이동/버림/추방) 지불 가능 여부 공용 검증 */
export function canAffordResearchCost(
  player: PlayerState,
  costOpt: ResearchCostOption,
  discount: Partial<Record<ResourceKey, number>> = {},
): boolean {
  if (costOpt.idol) {
    const usedIdols = player.idolSlotsUsed.filter(Boolean).length;
    const availCrateIdols = Math.max(0, player.idolsOnBoard - usedIdols);
    if (availCrateIdols < costOpt.idol) return false;
  }
  const extraCoinsForRes = (k: ResourceKey) =>
    Math.max(0, (costOpt[k] ?? 0) - (discount[k] ?? 0));
  for (const k of ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'] as ResourceKey[]) {
    if (player.resources[k] < extraCoinsForRes(k)) return false;
  }
  const remCoinAfterRes = Math.max(0, player.resources.coin - extraCoinsForRes('coin'));
  if (costOpt.discard && player.hand.length < costOpt.discard) return false;
  if (costOpt.exile) {
    const availExile = player.hand.length + player.playArea.length;
    if (availExile < costOpt.exile) return false;
  }
  if (costOpt.spendGuardianBoon && costOpt.spendGuardianBoon > 0) {
    const availBoons = player.overcomeGuardians.filter((g) => !g.boonUsed && !g.noBoon).length;
    if (availBoons < costOpt.spendGuardianBoon) return false;
  }
  if (costOpt.travel && costOpt.travel.length > 0) {
    const tmpPlayer: PlayerState = {
      ...player,
      resources: { ...player.resources, coin: remCoinAfterRes },
    };
    if (!findAutoResearchTravelPayment(tmpPlayer, costOpt.travel)) return false;
  }
  return true;
}

function advanceResearchInternal(
  state: ArnakGameState,
  playerIndex: number,
  track: 'glass' | 'book',
  costIndex: number,
  free = false,
  discount: Partial<Record<ResourceKey, number>> = {},
  extraPay?: { cardUids?: string[]; coinsForTravel?: number },
): { ok: boolean; error?: string } {
  const player = state.players[playerIndex];
  const curTier = track === 'glass' ? player.glassTier : player.bookTier;
  const topTier = getTempleTopTier(state.boardId);
  const nextTier = getNextResearchTier(state.boardId, track, curTier);
  if (nextTier === null) return { ok: false, error: '이미 최대 연구 단계입니다.' };

  if (isBlockedByLizardGuardian(state, curTier, nextTier)) {
    return { ok: false, error: '도마뱀 사원 4단계 수호자를 먼저 극복해야 5단계 이상으로 전진할 수 있습니다.' };
  }
  if (track === 'book' && nextTier > player.glassTier) {
    return { ok: false, error: '노트북은 돋보기보다 앞설 수 없습니다.' };
  }

  const tierDef = RESEARCH_TRACKS[state.boardId][nextTier];
  const curSpaceRaw = track === 'glass' ? (player.glassSpace ?? 0) : (player.bookSpace ?? 0);
  const optionMeta = getResearchCostOptionMeta(state.boardId, track, curTier, curSpaceRaw, costIndex);
  if (!optionMeta.valid) {
    return { ok: false, error: '유효하지 않은 연구 칸입니다.' };
  }
  if (!optionMeta.allowedForTrack) {
    return {
      ok: false,
      error: track === 'glass' ? '돋보기 전용 경로만 선택할 수 있습니다.' : '노트북 전용 경로만 선택할 수 있습니다.',
    };
  }
  if (!optionMeta.connected) {
    return { ok: false, error: '현재 연구 위치에서 걸쳐진(연결된) 칸으로만 올라갈 수 있습니다.' };
  }
  const targetSpaceIdx = optionMeta.targetSpaceIdx;

  if (!free) {
    const rawCost = tierDef.costs[costIndex] ?? tierDef.costs[0];
    const costOpt: ResearchCostOption = getEffectiveResearchCost(state, nextTier, rawCost);
    if (costOpt.idol) {
      // 뱀 사원 4단계 / 도마뱀 6단계 / 나무·부엉이 5단계 / 거미 4단계: 미배치 상자 우상 검증
      const usedIdols = player.idolSlotsUsed.filter(Boolean).length;
      const availableCrateIdols = Math.max(0, player.idolsOnBoard - usedIdols);
      if (availableCrateIdols < costOpt.idol) {
        return {
          ok: false,
          error: '보너스 슬롯에 배치하지 않은 여분의 우상 1개가 필요합니다.',
        };
      }
    }
    if (!canPayResources(player, costOpt, discount)) {
      return { ok: false, error: '연구 비용 자원이 부족합니다.' };
    }
    if (costOpt.idol) player.idolsOnBoard -= costOpt.idol;
    spendResources(player, costOpt, discount);

    // 비자원 비용 1: 이동 아이콘 (지정 카드/코인 우선, 미지정 시 자동 결제)
    if (costOpt.travel && costOpt.travel.length > 0) {
      if (extraPay?.cardUids || extraPay?.coinsForTravel) {
        const payRes = payTravelCost(
          state,
          player,
          costOpt.travel,
          extraPay.cardUids ?? [],
          extraPay.coinsForTravel ?? 0,
        );
        if (!payRes.ok) return { ok: false, error: payRes.error ?? '이동 아이콘 비용이 부족합니다.' };
      } else {
        const autoOpt = findAutoResearchTravelPayment(player, costOpt.travel);
        if (!autoOpt) {
          return { ok: false, error: '연구 이동 아이콘 비용을 지불할 수단이 부족합니다.' };
        }
        const payRes = payTravelCost(state, player, costOpt.travel, autoOpt.cardUids, autoOpt.coins);
        if (!payRes.ok) return { ok: false, error: payRes.error };
      }
    }

    // 비자원 비용 2: 카드 버림
    if (costOpt.discard && costOpt.discard > 0) {
      const want = costOpt.discard;
      const explicit = (extraPay?.cardUids ?? []).filter((u) => player.hand.some((c) => c.uid === u));
      const pool = explicit.length >= want ? explicit : player.hand.map((c) => c.uid);
      if (pool.length < want) {
        return { ok: false, error: `연구 비용으로 버릴 손패 카드 ${want}장이 필요합니다.` };
      }
      for (const uid of pool.slice(0, want)) {
        discardCardToPlayOrDiscard(player, uid, true);
      }
    }

    // 비자원 비용 3: 카드 추방
    if (costOpt.exile && costOpt.exile > 0) {
      const want = costOpt.exile;
      let exiled = 0;
      for (const uid of extraPay?.cardUids ?? []) {
        if (exiled >= want) break;
        const hIdx = player.hand.findIndex((c) => c.uid === uid);
        if (hIdx !== -1) {
          const [rem] = player.hand.splice(hIdx, 1);
          state.exilePile.push(rem);
          player.exiledCount += 1;
          maybeRecordMysticFearExile(player, rem.defId);
          if (rem.defId === 'el-1024') {
            player.playArea.push({ uid: `fear-hidden-${state.logs.length}`, defId: 'fear' });
            player.resources.compass += 1;
            addLog(state, playerIndex, '[숨겨진 공포] 추방 효과로 공포 1장 + 나침반 1개를 얻었습니다.', 'warn');
          }
          exiled += 1;
          continue;
        }
        const pIdx = player.playArea.findIndex((c) => c.uid === uid);
        if (pIdx !== -1) {
          const [rem] = player.playArea.splice(pIdx, 1);
          state.exilePile.push(rem);
          player.exiledCount += 1;
          maybeRecordMysticFearExile(player, rem.defId);
          if (rem.defId === 'el-1024') {
            player.playArea.push({ uid: `fear-hidden-${state.logs.length}`, defId: 'fear' });
            player.resources.compass += 1;
            addLog(state, playerIndex, '[숨겨진 공포] 추방 효과로 공포 1장 + 나침반 1개를 얻었습니다.', 'warn');
          }
          exiled += 1;
        }
      }
      while (exiled < want && (player.hand.length > 0 || player.playArea.length > 0)) {
        const src = player.hand.length > 0 ? player.hand : player.playArea;
        const rem = src.pop()!;
        state.exilePile.push(rem);
        player.exiledCount += 1;
        maybeRecordMysticFearExile(player, rem.defId);
        if (rem.defId === 'el-1024') {
          player.playArea.push({ uid: `fear-hidden-${state.logs.length}`, defId: 'fear' });
          player.resources.compass += 1;
          addLog(state, playerIndex, '[숨겨진 공포] 추방 효과로 공포 1장 + 나침반 1개를 얻었습니다.', 'warn');
        }
        exiled += 1;
      }
      if (exiled < want) {
        return { ok: false, error: `연구 비용으로 추방할 카드 ${want}장이 필요합니다.` };
      }
    }

    // 비자원 비용 4: 공포 카드 받기 (플레이 영역으로 통일)
    if (costOpt.fear && costOpt.fear > 0) {
      for (let i = 0; i < costOpt.fear; i += 1) {
        player.playArea.push({ uid: `fear-res-${state.round}-${playerIndex}-${state.logs.length + i}`, defId: 'fear' });
      }
    }

    // 비자원 비용 5: 미사용 수호자 축복 뒤집어 소모 (공식 룰북: 수호자 머리 + 빨간 아래 화살표 ↓, 5VP 유지)
    if (costOpt.spendGuardianBoon && costOpt.spendGuardianBoon > 0) {
      const want = costOpt.spendGuardianBoon;
      const available = player.overcomeGuardians.filter((g) => !g.boonUsed && !g.noBoon);
      if (available.length < want) {
        return {
          ok: false,
          error: `미사용 수호자 축복 ${want}개를 뒤집어야 합니다 (보유 ${available.length}개).`,
        };
      }
      for (let i = 0; i < want; i += 1) {
        available[i].boonUsed = true;
      }
      addLog(
        state,
        playerIndex,
        `[연구 비용] 수호자 축복 ${want}개를 발동하지 않고 뒤집어 소모했습니다. (5VP 유지)`,
        'info',
      );
    }
  }

  const isCampaign2Rescue =
    isKutilCampaign(state) && state.campaign?.chapterId === 2 && nextTier === 4;

  if (track === 'glass') {
    player.glassTier = nextTier;
    player.glassSpace = targetSpaceIdx;
    if (nextTier === topTier && player.templeReachOrder === null) {
      const taken =
        state.players.filter((p) => p.templeReachOrder !== null).length +
        (state.rival.active && state.rival.templeReachOrder !== null ? 1 : 0);
      player.templeReachOrder = Math.min(3, taken);
      const vp = TEMPLE_REACH_VP_BY_BOARD[state.boardId][player.templeReachOrder];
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
    player.bookSpace = targetSpaceIdx;
    const br = tierDef.bookReward;
    grantResourceBundle(state, playerIndex, br, '연구 보상');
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

  // 연구 보너스 토큰 선점 처리 (정확히 진입한 칸 targetSpaceIdx 일치, 정상 뒷면 토큰은 돋보기 전용)
  const bonusSlot = state.researchBonusSlots.find(
    (s) =>
      s.tier === nextTier &&
      s.slotIndex === targetSpaceIdx &&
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

  // 확장 사원(원숭이 유물 칸 / 도마뱀 수호자·우상 칸) 특수 처리
  handleExpansionTempleResearchStep(state, playerIndex, track, nextTier, costIndex, enqueuePendingChoice);

  // 보석 감정 확대경(돋보기 저장 보석) / 돌 깃털(노트북 저장 보상) 회수
  if (track === 'glass' && (player.jewelersLoupeStored ?? 0) > 0) {
    const gAmt = player.jewelersLoupeStored!;
    player.jewelersLoupeStored = 0;
    player.resources.jewel += gAmt;
    addLog(state, playerIndex, `[보석 감정 확대경] 저장해 둔 보석 +${gAmt} 획득!`, 'good');
  }
  if (track === 'book' && (player.stoneFeatherStored ?? 0) > 0) {
    const fAmt = player.stoneFeatherStored!;
    player.stoneFeatherStored = 0;
    grantResourceBundle(state, playerIndex, { tablet: fAmt, draw: fAmt }, '돌 깃털');
    addLog(state, playerIndex, `[돌 깃털] 저장해 둔 석판 +${fAmt} · 드로우 ${fAmt} 획득!`, 'good');
  }

  // 나무 사원 우상 2개 (3단계 / 5단계), 폭포 사원 I단계 유적지 (5단계), 거미 사원 우상 1개 (4단계)
  const grantTrackIdol = (idolId: string, label: string) => {
    const idol = IDOL_MAP[idolId];
    if (!idol) return;
    player.idolsOnBoard += 1;
    applyIdolInstantBonus(state, playerIndex, idolId);
    addLog(state, playerIndex, `[${label}] 트랙 우상 획득: ${idol.nameKo} (${idol.textKo})`, 'vp');
  };
  if (state.boardId === 'tree' && track === 'glass') {
    if (nextTier === 3) {
      if (state.treeTrackIdols?.[0]) {
        const id = state.treeTrackIdols[0];
        state.treeTrackIdols[0] = null;
        grantTrackIdol(id, '나무 사원 3단계');
      }
      if (state.treePedestalsUsed?.tier3.some((u) => !u)) {
        enqueuePendingChoice(state, { kind: 'tree_pedestal_pick', tier: 3, sourceLabel: '나무 사원 3단계 제단' });
      }
    } else if (nextTier === 5) {
      if (state.treeTrackIdols?.[1]) {
        const id = state.treeTrackIdols[1];
        state.treeTrackIdols[1] = null;
        grantTrackIdol(id, '나무 사원 5단계');
      }
      if (state.treePedestalsUsed?.tier5.some((u) => !u)) {
        enqueuePendingChoice(state, { kind: 'tree_pedestal_pick', tier: 5, sourceLabel: '나무 사원 5단계 제단' });
      }
    }
  } else if (state.boardId === 'waterfall' && track === 'glass' && nextTier === 5 && state.waterfallSiteDefId) {
    const wfSite = ALL_SITE_DEFS[state.waterfallSiteDefId];
    if (wfSite) {
      grantResourceBundle(state, playerIndex, wfSite.reward, `폭포 사원 유적지 (${wfSite.nameKo})`, true);
      addLog(state, playerIndex, `[폭포 사원 5단계] ${wfSite.nameKo} 보상 획득!`, 'good');
    }
  } else if (state.boardId === 'owl') {
    const nestKey = `${nextTier}-${targetSpaceIdx}`;
    const nestBonus = OWL_NEST_BONUSES[nestKey];
    if (nestBonus && state.owlNestClaims && state.owlNestClaims[nestKey] === undefined) {
      state.owlNestClaims[nestKey] = playerIndex;
      player.owlNestVp = (player.owlNestVp ?? 0) + nestBonus.vp;
      if (nestBonus.caveReward) {
        grantResourceBundle(state, playerIndex, nestBonus.caveReward, `부엉이 사원 ${nestBonus.labelKo}`);
      }
      addLog(state, playerIndex, `[부엉이 사원] ${nestBonus.labelKo} 선점!`, 'vp');
    }
  } else if (state.boardId === 'spider') {
    if (track === 'glass' && nextTier === 4 && state.spiderTrackIdolId) {
      const id = state.spiderTrackIdolId;
      state.spiderTrackIdolId = null;
      grantTrackIdol(id, '거미 사원 4단계');
    }
    const altar = state.spiderAltars?.find(
      (a) => a.triggerTier === nextTier && a.artifact && !a.claimedBy.includes(playerIndex),
    );
    if (altar) {
      enqueuePendingChoice(state, {
        kind: 'spider_altar_choice',
        altarId: altar.id,
        sourceLabel: `거미 사원 ${nextTier}단계 제단 유물`,
      });
    }
  }

  // 캠페인 스토리 마커 발동 (돋보기 전진 기준 — 쿠틸 교수 수색 4장 / 실종된 탐험대 6장)
  if (track === 'glass' && state.mode === 'campaign' && state.campaign) {
    if (state.campaign.series === 'missing_expedition') {
      const meChId = state.campaign.meChapterId ?? 1;
      const meCh = ME_CHAPTERS[meChId];
      const marker = meCh.storyMarkers.find(
        (m) => m.tier === nextTier && !state.campaign!.triggeredStoryTiers.includes(m.tier),
      );
      if (marker) {
        state.campaign.triggeredStoryTiers.push(marker.tier);
        grantResourceBundle(state, playerIndex, marker.reward, marker.titleKo);
        if (meChId === 6 && nextTier === 9) {
          state.campaign.campaignBonusVp += 10;
        }
        state.campaign.pendingStoryEvent = {
          id: `story-me-${meChId}-t${marker.tier}`,
          titleKo: marker.titleKo,
          bodyKo: marker.bodyKo,
          rewardSummaryKo: marker.rewardSummaryKo,
        };
        addLog(state, playerIndex, `[실종된 탐험대] ${marker.titleKo} — ${marker.rewardSummaryKo}`, 'vp');
      }
    } else {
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
  if (player.resources.coin < (cost.resources?.coin ?? 0) + coinsSpent) {
    return { ok: false, state: prevState, error: '자원 코인과 비행기 대체용 코인의 합계가 부족합니다.' };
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
  extraPay?: { cardUids?: string[]; coinsForTravel?: number },
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const res = advanceResearchInternal(state, player.index, track, costIndex, false, {}, extraPay);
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

/** ⚡ 무료 행동: 거미 사원 어둠의 석판 1개 받기 (-1 VP, 즉시 석판 +1) */
export function executeTakeDarkTablet(prevState: ArnakGameState): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 어둠의 석판을 받을 수 없습니다.' };
  }
  if (prevState.boardId !== 'spider') {
    return { ok: false, state: prevState, error: '거미 사원 전용 기믹입니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.darkTablets = (player.darkTablets ?? 0) + 1;
  player.resources.tablet += 1;
  addLog(state, player.index, '🕷️ 어둠의 석판 획득 (-1 VP) → 석판 +1!', 'warn');
  return { ok: true, state };
}

/** 7. 사원 승점 타일 구매 (정상 도달자 전용 · 피라미드 누적 비용 · 비자원 이동 비용 지원) */
export function executeBuyTempleTile(
  prevState: ArnakGameState,
  vp: 11 | 6 | 2,
  variantId?: TempleVariantId,
  payCardUids?: string[],
  coinsForPlanes = 0,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const topTier = getTempleTopTier(state.boardId);
  if (player.glassTier < topTier) {
    return {
      ok: false,
      state: prevState,
      error: `돋보기가 사원 정상(${topTier}단계)에 도달해야 사원 타일을 구매할 수 있습니다.`,
    };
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
  if (chosen.travelCost && chosen.travelCost.length > 0) {
    const remCoinAfterRes = Math.max(0, player.resources.coin - (chosen.cost.coin ?? 0));
    if (payCardUids !== undefined) {
      if (coinsForPlanes > remCoinAfterRes) {
        return { ok: false, state: prevState, error: '자원 코인과 비행기 대체용 코인의 합계가 부족합니다.' };
      }
      const payRes = payTravelCost(state, player, chosen.travelCost, payCardUids, coinsForPlanes);
      if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };
    } else {
      const tmpPlayer: PlayerState = {
        ...player,
        resources: { ...player.resources, coin: remCoinAfterRes },
      };
      const autoOpt = findAutoResearchTravelPayment(tmpPlayer, chosen.travelCost);
      if (!autoOpt) {
        return { ok: false, state: prevState, error: `사원 타일(${chosen.labelKo}) 구매에 필요한 이동 아이콘이 부족합니다.` };
      }
      const payRes = payTravelCost(state, player, chosen.travelCost, autoOpt.cardUids, autoOpt.coins);
      if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error };
    }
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

/** 조수 사용 가능 여부 사전 검증 (UI 버튼 비활성 & 엔진 공통) */
export function canUseAssistant(
  state: ArnakGameState,
  player: PlayerState,
  assistantIdx: number,
): { ok: boolean; reason?: string } {
  if (state.phase !== 'playing' || state.pendingChoice || state.pendingDigDiscount) {
    return { ok: false, reason: '진행 중인 선택을 먼저 완료하세요.' };
  }
  const inst = player.assistants[assistantIdx];
  if (!inst || inst.exhausted) return { ok: false, reason: '이미 사용한 조수입니다.' };
  const def = ASSISTANT_MAP[inst.defId];
  if (!def) return { ok: false, reason: '조수 정보를 찾을 수 없습니다.' };
  if (!def.isFreeAction && state.mainActionUsedThisTurn) {
    return { ok: false, reason: '주요 행동 조수입니다.' };
  }
  if (def.id === 'assistant-4' && player.resources.coin < 1) {
    return { ok: false, reason: '코인 1개가 필요합니다.' };
  }
  const needsBoot =
    (def.id === 'assistant-3' && !inst.gold) ||
    (def.id === 'el-asst-3' && !inst.gold) ||
    (def.id === 'tp-asst-4' && inst.gold);
  if (needsBoot && player.floatingTravel.length === 0 && player.hand.length === 0 && player.resources.coin < 2) {
    return { ok: false, reason: '신발 1 지불 수단이 부족합니다.' };
  }
  return { ok: true };
}

/** ⚡ 무료 행동: 조수 사용 */
export function executeUseAssistant(
  prevState: ArnakGameState,
  assistantIdx: number,
  choice: 'resource' | 'travel' = 'resource',
): ActionResult {
  const playerOrig = getActivePlayer(prevState);
  const check = canUseAssistant(prevState, playerOrig, assistantIdx);
  if (!check.ok) {
    return { ok: false, state: prevState, error: check.reason ?? '지금은 조수를 사용할 수 없습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const inst = player.assistants[assistantIdx];
  const def = ASSISTANT_MAP[inst.defId];

  inst.exhausted = true;
  if (!def.isFreeAction) {
    state.mainActionUsedThisTurn = true;
  }

  applyAssistantEffect(state, player.index, def.id, inst.gold, choice);
  addLog(state, player.index, `조수 [${def.nameKo}] 사용 (${inst.gold ? '골드' : '실버'})`, 'good');
  return { ok: true, state };
}

/** ⚡ 무료 행동: 우상 보너스 슬롯 발동 (파란색 슬롯 도달 시 탐험대장 전용 보너스 해금) */
export function executePlaceIdolBonus(
  prevState: ArnakGameState,
  bonusKind: import('../types/arnak').IdolBonusKind,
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
    return { ok: false, state: prevState, error: '우상 슬롯을 모두 사용했습니다.' };
  }

  const slotSpecs = getLeaderIdolSlotSpecs(player.leaderId);
  const currentSlot = slotSpecs[emptyIdx];
  const isLeaderBlueBonus = bonusKind === 'leader_blue' || bonusKind === 'leader_blue_alt';

  if (isLeaderBlueBonus) {
    if (!player.leaderId || player.leaderId === 'none') {
      return { ok: false, state: prevState, error: '탐험대장 전용 파란색 우상 보너스가 없습니다.' };
    }
    if (!currentSlot?.isBlue) {
      return {
        ok: false,
        state: prevState,
        error: '파란색 우상 슬롯에 도달해야 탐험대장 전용 보너스를 선택할 수 있습니다.',
      };
    }
    if (bonusKind === 'leader_blue_alt') {
      if (player.leaderId !== 'mystic') {
        return { ok: false, state: prevState, error: '현재 탐험대장은 사용할 수 없는 우상 보너스입니다.' };
      }
      if (state.mainActionUsedThisTurn) {
        return { ok: false, state: prevState, error: '이번 턴 주요 행동을 이미 사용했습니다.' };
      }
    }
  } else if (bonusKind === 'coin_jewel' && player.resources.coin < 1) {
    return { ok: false, state: prevState, error: '보석 교환에는 코인 1개가 필요합니다.' };
  }

  player.idolSlotsUsed[emptyIdx] = true;

  // 신비주의자 1번·3번 슬롯 하단 공포 아이콘 반영
  if (currentSlot?.grantFear) {
    grantResourceBundle(state, player.index, { fear: 1 }, '신비주의자 우상 슬롯');
  }

  let detailLabel = '';
  if (bonusKind === 'coin_jewel') {
    player.resources.coin -= 1;
    player.resources.jewel += 1;
    detailLabel = '코인1 → 보석1';
  } else if (bonusKind === 'arrowhead') {
    player.resources.arrowhead += 1;
    detailLabel = '화살촉 +1';
  } else if (bonusKind === 'tablets') {
    player.resources.tablet += 2;
    detailLabel = '석판 +2';
  } else if (bonusKind === 'coin_compass') {
    player.resources.coin += 1;
    player.resources.compass += 1;
    detailLabel = '코인1+나침반1';
  } else if (bonusKind === 'draw') {
    drawCards(player, 1, state);
    detailLabel = '카드 1드로우';
  } else if (isLeaderBlueBonus) {
    const blueDef = getLeaderBlueIdolBonuses(player.leaderId).find((d) => d.id === bonusKind);
    detailLabel = blueDef?.labelKo ?? '파란 슬롯 보너스';
    switch (player.leaderId) {
      case 'captain':
        player.resources.compass += 1;
        player.floatingTravel.push('plane');
        break;
      case 'falconer':
        player.resources.compass += 1;
        player.leaderState ??= initLeaderState('falconer');
        if (player.leaderState) {
          player.leaderState.eagleLevel = Math.min(4, (player.leaderState.eagleLevel ?? 0) + 1);
        }
        break;
      case 'baroness':
        player.resources.coin += 1;
        drawCards(player, 1, state);
        break;
      case 'mystic':
        if (bonusKind === 'leader_blue_alt') {
          state.mainActionUsedThisTurn = true;
          grantResourceBundle(state, player.index, { exile: 1 }, '신비주의자 의식 우상 슬롯');
          enqueuePendingChoice(state, {
            kind: 'el_leader_choice',
            leaderId: 'mystic',
            mode: 'mystic_ritual',
            sourceLabel: '신비주의자 파란 우상 슬롯 (의식)',
          });
        } else {
          player.resources.arrowhead += 1;
          grantResourceBundle(state, player.index, { exile: 1 }, '신비주의자 파란 우상 슬롯');
        }
        break;
      case 'explorer':
        player.resources.compass += 1;
        player.resources.coin += 1;
        player.floatingTravel.push('boot');
        break;
      case 'professor':
        player.resources.coin += 1;
        player.resources.compass += 1;
        grantResourceBundle(state, player.index, { upgrade: 1 }, '교수 파란 우상 슬롯');
        break;
      case 'journalist':
        player.resources.tablet += 2;
        player.floatingTravel.push('plane');
        break;
      case 'mechanic':
        player.resources.coin += 1;
        player.resources.compass += 1;
        executeRotateMechanicWheel(state, player.index, false, '정비공 파란 우상 슬롯');
        break;
      default:
        break;
    }
  }

  addLog(
    state,
    player.index,
    `${bonusKind === 'leader_blue_alt' ? '주요 행동' : '⚡'} ${currentSlot?.isBlue ? '파란 ' : ''}우상 슬롯 #${emptyIdx + 1} 발동 (${detailLabel})`,
    'good',
  );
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
  if (!gInst || gInst.noBoon || gInst.boonUsed) {
    return {
      ok: false,
      state: prevState,
      error: gInst?.noBoon ? '축복이 없는 수호자입니다.' : '이미 사용한 수호자 축복입니다.',
    };
  }
  const gDef = GUARDIAN_MAP[gInst.defId];

  // 기원의 이야기(me-2202) 또는 신성한 기수(el-1207): 원래 축복 / 대체 축복 중 선택 가능
  if (player.guardianBoonAsTabletThisRound || player.divineRidersThisRound) {
    const canRunOrig =
      !(
        (gDef.boonType === 'discard_for_arrowhead' || gDef.boonType === 'discard_for_2_tablets') &&
        player.hand.length === 0
      ) &&
      !(
        (gDef.boonType === 'boot_to_2_planes' || gDef.boonType === 'boot_to_arrowhead') &&
        player.floatingTravel.length === 0 &&
        player.hand.length === 0 &&
        player.resources.coin < 2
      );
    const opts: Array<{ id: string; labelKo: string }> = [];
    if (canRunOrig) {
      opts.push({ id: `guardian_boon_orig:${guardianIdx}`, labelKo: `원래 축복 (${gDef.boonTextKo})` });
    }
    if (player.divineRidersThisRound) {
      opts.push({ id: `guardian_boon_divine:${guardianIdx}`, labelKo: '⚡ 업그레이드 +1 · 화살촉 +1 (신성한 기수)' });
    }
    if (player.guardianBoonAsTabletThisRound) {
      opts.push({ id: `guardian_boon_tablet:${guardianIdx}`, labelKo: '⚡ 석판 +1 획득 (기원의 이야기)' });
    }
    if (opts.length === 1) {
      const only = opts[0].id;
      gInst.boonUsed = true;
      if (only.startsWith('guardian_boon_divine:')) {
        grantResourceBundle(state, player.index, { upgrade: 1, arrowhead: 1 }, `${gDef.nameKo} (신성한 기수)`);
        addLog(state, player.index, '수호자 축복 발동 (신성한 기수): 업그레이드 +1 · 화살촉 +1', 'good');
      } else {
        player.resources.tablet += 1;
        addLog(state, player.index, `[기원의 이야기] ${gDef.nameKo} 축복 → 석판 +1`, 'good');
      }
      return { ok: true, state };
    }
    state.pendingChoice = {
      kind: 'choose_binary_option',
      titleKo: `${gDef.nameKo} 축복 사용 선택`,
      options: opts,
      sourceLabel: gDef.nameKo,
    };
    return { ok: true, state };
  }

  // 사전 조건 검증 (사용 불가능할 때 boonUsed를 소모하지 않도록 보호)
  if (!player.divineRidersThisRound) {
    if (
      (gDef.boonType === 'discard_for_arrowhead' || gDef.boonType === 'discard_for_2_tablets') &&
      player.hand.length === 0
    ) {
      return {
        ok: false,
        state: prevState,
        error: '손패에 버릴 카드가 없어 이 수호자 축복을 사용할 수 없습니다.',
      };
    }
    if (gDef.boonType === 'free_exile' && player.hand.length + player.playArea.length === 0) {
      return { ok: false, state: prevState, error: '추방할 카드가 손패나 플레이 영역에 없습니다.' };
    }
    if (
      gDef.boonType === 'free_upgrade' &&
      player.resources.tablet === 0 &&
      player.resources.arrowhead === 0
    ) {
      return { ok: false, state: prevState, error: '업그레이드할 석판이나 화살촉이 없습니다.' };
    }
    if (
      (gDef.boonType === 'boot_to_2_planes' || gDef.boonType === 'boot_to_arrowhead') &&
      player.floatingTravel.length === 0 &&
      player.hand.length === 0 &&
      player.resources.coin < 2
    ) {
      return {
        ok: false,
        state: prevState,
        error: '신발 1을 지불할 이동 아이콘·카드·코인이 부족합니다.',
      };
    }
  }

  gInst.boonUsed = true;

  if (player.divineRidersThisRound) {
    grantResourceBundle(state, player.index, { upgrade: 1, arrowhead: 1 }, `${gDef.nameKo} (신성한 기수)`);
    addLog(state, player.index, `수호자 축복 발동 (신성한 기수): 업그레이드 +1 · 화살촉 +1`, 'good');
    return { ok: true, state };
  }

  if (gDef.boonType === 'free_exile_draw' || gDef.boonType === 'free_draw') drawCards(player, 1, state);
  else if (gDef.boonType === 'free_upgrade') grantResourceBundle(state, player.index, { upgrade: 1 }, gDef.nameKo);
  else if (gDef.boonType === 'free_exile') grantResourceBundle(state, player.index, { exile: 1 }, gDef.nameKo);
  else if (gDef.boonType === 'free_compass') player.resources.compass += 1;
  else if (gDef.boonType === 'free_coin') player.resources.coin += 1;
  else if (gDef.boonType === 'travel_plane') player.floatingTravel.push('plane');
  else if (gDef.boonType === 'travel_ship') player.floatingTravel.push('ship');
  else if (gDef.boonType === 'travel_car') player.floatingTravel.push('car');
  else if (gDef.boonType === 'travel_boot') player.floatingTravel.push('boot');
  else if (gDef.boonType === 'boot_to_arrowhead') {
    if (player.floatingTravel.length > 0) {
      consumeLowestTravelForBoot(player);
      player.resources.arrowhead += 1;
    } else {
      enqueuePendingChoice(state, {
        kind: 'pay_boot_for_arrowhead',
        sourceLabel: gDef.nameKo,
        rewardLabelKo: '화살촉 1개',
      });
    }
  }
  else if (gDef.boonType === 'coin_and_boot') {
    player.resources.coin += 1;
    player.floatingTravel.push('boot');
  } else if (gDef.boonType === 'discard_for_arrowhead') {
    enqueuePendingChoice(state, {
      kind: 'discard_from_hand',
      count: 1,
      optional: false,
      sourceLabel: gDef.nameKo,
      thenReward: { arrowhead: 1 },
    });
  } else if (gDef.boonType === 'discard_for_2_tablets') {
    enqueuePendingChoice(state, {
      kind: 'discard_from_hand',
      count: 1,
      optional: false,
      sourceLabel: gDef.nameKo,
      thenReward: { tablet: 2 },
    });
  } else if (gDef.boonType === 'boot_to_2_planes') {
    if (player.floatingTravel.length > 0) {
      consumeLowestTravelForBoot(player);
      player.floatingTravel.push('plane', 'plane');
    } else {
      enqueuePendingChoice(state, {
        kind: 'pay_boot_for_arrowhead',
        sourceLabel: gDef.nameKo,
        thenTravel: ['plane', 'plane'],
        rewardLabelKo: '비행기 이동 아이콘 2',
      });
    }
  }

  addLog(state, player.index, `수호자 축복 발동: ${gDef.nameKo} (${gDef.boonTextKo})`, 'good');
  return { ok: true, state };
}

/** 안경(me-2117) 활성 시 추방 더미에서 유물 구매 (즉시 무료 발동) */
export function executeBuyExiledArtifact(prevState: ArnakGameState, cardUid: string): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  const origPlayer = getActivePlayer(prevState);
  if (!origPlayer.buyExiledArtifactsThisRound) {
    return { ok: false, state: prevState, error: '이번 라운드에 안경(me-2117) 효과를 활성화해야 합니다.' };
  }
  const exIdx = prevState.exilePile.findIndex((c) => c.uid === cardUid);
  if (exIdx === -1) return { ok: false, state: prevState, error: '추방 더미에서 유물을 찾을 수 없습니다.' };
  const def = ALL_CARD_DEFS[prevState.exilePile[exIdx].defId];
  if (!def || def.kind !== 'artifact') {
    return { ok: false, state: prevState, error: '유물 카드만 구매할 수 있습니다.' };
  }
  if (origPlayer.resources.compass < def.cost) {
    return { ok: false, state: prevState, error: `나침반이 부족합니다 (필요 ${def.cost}개).` };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const [bought] = state.exilePile.splice(exIdx, 1);
  player.resources.compass -= def.cost;
  player.playArea.push(bought);
  state.mainActionUsedThisTurn = true;
  addLog(state, player.index, `[안경] 추방 더미 유물 [${def.nameKo}] 구매 (${def.cost}나침반) · 즉시 무료 발동!`, 'vp');
  applyCardEffect(state, player.index, bought, def, true);
  return { ok: true, state };
}

/** ⚡ 무료 행동: 정비공 회전 톱니바퀴 원판 회전 (라운드당 1회) */
export function executeMechanicWheelAction(prevState: ArnakGameState): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 톱니바퀴를 돌릴 수 없습니다.' };
  }
  const origPlayer = getActivePlayer(prevState);
  if (origPlayer.leaderId !== 'mechanic') {
    return { ok: false, state: prevState, error: '정비공 전용 능력입니다.' };
  }
  if (origPlayer.leaderState?.wheelBonusUsedThisRound) {
    return { ok: false, state: prevState, error: '이번 라운드의 무료 톱니바퀴 보너스를 이미 사용했습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  executeRotateMechanicWheel(state, player.index, false, '정비공 무료 회전');
  if (player.leaderState) player.leaderState.wheelBonusUsedThisRound = true;
  return { ok: true, state };
}

/** ⚡ 무료 행동: 정비공 미배치 황금 톱니를 원판 특정 각도 칸(0..3)에 장착 */
export function executeInstallMechanicCog(
  prevState: ArnakGameState,
  slotIdx: 0 | 1 | 2 | 3,
): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 황금 톱니를 장착할 수 없습니다.' };
  }
  const origPlayer = getActivePlayer(prevState);
  if (origPlayer.leaderId !== 'mechanic') {
    return { ok: false, state: prevState, error: '정비공 전용 능력입니다.' };
  }
  const unplaced = origPlayer.leaderState?.unplacedCogs ?? 0;
  if (unplaced <= 0) {
    return { ok: false, state: prevState, error: '장착할 미배치 황금 톱니가 없습니다.' };
  }
  if (origPlayer.leaderState?.wheelCogSlots?.[slotIdx]) {
    return { ok: false, state: prevState, error: '이미 황금 톱니가 장착된 칸입니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.leaderState!.wheelCogSlots ??= [false, false, false, false];
  player.leaderState!.wheelCogSlots[slotIdx] = true;
  player.leaderState!.unplacedCogs = Math.max(0, (player.leaderState!.unplacedCogs ?? 1) - 1);
  addLog(state, player.index, `[정비공] 원판 ${slotIdx + 1}번 칸에 황금 톱니를 장착했습니다!`, 'good');
  return { ok: true, state };
}

/** ⚡ 무료 행동: 기자 특종 기사 작성 (비행기 1 또는 코인 2 지불, 신문판 칸 선택 가능) */
export function executeJournalistArticleAction(prevState: ArnakGameState, slotIdx?: number): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 특종 기사를 작성할 수 없습니다.' };
  }
  const origPlayer = getActivePlayer(prevState);
  if (origPlayer.leaderId !== 'journalist') {
    return { ok: false, state: prevState, error: '기자 전용 능력입니다.' };
  }
  const planeIdx = origPlayer.floatingTravel.indexOf('plane');
  if (planeIdx === -1 && origPlayer.resources.coin < 2) {
    return { ok: false, state: prevState, error: '비행기 이동 아이콘 1개 또는 코인 2개가 필요합니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const pIdx = player.floatingTravel.indexOf('plane');
  if (pIdx !== -1) player.floatingTravel.splice(pIdx, 1);
  else player.resources.coin -= 2;
  executeWriteJournalistArticle(
    state,
    player.index,
    (s, pi, bundle, label) => grantResourceBundle(s, pi, bundle, label),
    '기자 특종 기사',
    slotIdx,
  );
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
    if (pc.kind === 'el_exile_market_card' && pc.optional === false) {
      const hasTarget = state.market.some(
        (c) => c && (!pc.kindFilter || ALL_CARD_DEFS[c.defId]?.kind === pc.kindFilter),
      );
      if (hasTarget) {
        return { ok: false, state: prevState, error: '추방할 시장 카드를 반드시 선택해야 합니다.' };
      }
    }
    if (pc.kind === 'el_pick_first_aid') {
      player.deck.unshift(...pc.cards);
      addLog(state, player.index, `[${pc.sourceLabel}] 선택을 건너뛰어 카드 ${pc.cards.length}장을 덱 맨 위로 되돌렸습니다.`, 'info');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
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
      (pc.kind === 'exile_from_hand_or_play' ||
        (pc.kind === 'discard_from_hand' && pc.thenPendingChoice?.kind === 'activate_site_free')) &&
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
      const recordedFear = maybeRecordMysticFearExile(player, exiled.defId);
      addLog(
        state,
        player.index,
        `[${ALL_CARD_DEFS[exiled.defId].nameKo}] 추방${recordedFear ? ' → 신비주의자 의식 더미 적재!' : ''}`,
        'info',
      );
      // 선장 전용 숨겨진 공포(el-1024): 추방 시 일반 공포 1장 + 나침반 1개 지급
      if (exiled.defId === 'el-1024') {
        player.playArea.push({ uid: `fear-hidden-${state.logs.length}`, defId: 'fear' });
        player.resources.compass += 1;
        addLog(state, player.index, '[숨겨진 공포] 추방 효과로 공포 1장 + 나침반 1개를 얻었습니다.', 'warn');
      }
      state.pendingChoice = null;
      if (pc.count > 1) {
        const hasMoreExile = [...player.hand, ...player.playArea].some(
          (c) => !pc.excludeCardUid || c.uid !== pc.excludeCardUid,
        );
        if (hasMoreExile) {
          state.pendingChoice = { ...pc, count: pc.count - 1 };
          return { ok: true, state };
        }
      }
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
      if (pc.count > 1 && (player.resources.tablet >= 1 || player.resources.arrowhead >= 1)) {
        state.pendingChoice = { ...pc, count: pc.count - 1 };
        return { ok: true, state };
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
        // 일반 뱀 사원 4단계 구출 조수는 피로(소진) 상태로 합류 (쿠틸 2장은 활성 합류)
        const isExhausted = !isKutilCampaign(state) || state.campaign?.chapterId !== 2;
        player.assistants.push({ defId: asstId, gold: false, exhausted: isExhausted });
        if (
          isKutilCampaign(state) &&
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
      const eligible = player.assistants.findIndex(
        (a) => !a.gold && a.defId !== pc.excludeAssistantDefId,
      );
      const aIdx =
        payload.assistantIdx !== undefined &&
        player.assistants[payload.assistantIdx] &&
        !player.assistants[payload.assistantIdx].gold &&
        player.assistants[payload.assistantIdx].defId !== pc.excludeAssistantDefId
          ? payload.assistantIdx
          : eligible;
      const asst = aIdx >= 0 ? player.assistants[aIdx] : undefined;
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
      if (pc.allowedSlotIds && !pc.allowedSlotIds.includes(site.slotId)) {
        return { ok: false, state: prevState, error: '허용된 줄의 발굴지만 선택할 수 있습니다.' };
      }
      if (pc.mustBeEmpty && !(pc.placeWorkerFree ? hasOpenWorkerSlot(site) : site.occupants.length === 0)) {
        return { ok: false, state: prevState, error: '비어 있는 발굴지를 선택해야 합니다.' };
      }
      if (pc.mustBeOccupied && site.occupants.length === 0) {
        return { ok: false, state: prevState, error: '탐험가가 배치되어 점유 중인 발굴지를 선택하세요.' };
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

      if (pc.placeWorkerFree && player.workersAvailable > 0 && hasOpenWorkerSlot(site)) {
        site.occupants.push(player.index);
        player.workersAvailable -= 1;
      }

      const def =
        site.tier === 'basic'
          ? (getEffectiveBasicCampDef(state.boardId, site.slotId) ?? ALL_SITE_DEFS[site.siteDefId])
          : ALL_SITE_DEFS[site.siteDefId];
      const times = pc.times ?? 1;
      state.pendingChoice = null;

      // 고장 난 나침반(me-2103): 기본 캠프에 일꾼만 배치하고 I단계 더미 맨 아래 유적지를 대신 발동
      if (pc.insteadActivateL1Bottom) {
        const bottomId = state.siteL1Deck.pop();
        if (bottomId) {
          const l1Def = ALL_SITE_DEFS[bottomId];
          state.siteL1Deck.unshift(bottomId);
          grantResourceBundle(state, player.index, l1Def.reward, `${pc.sourceLabel} (${l1Def.nameKo})`, true);
          addLog(state, player.index, `[${pc.sourceLabel}] 대신 I단계 맨 아래 [${l1Def.nameKo}] 발동!`, 'good');
        }
        popNextPendingChoice(state);
        return { ok: true, state };
      }

      if (pc.excludedSlotIds !== undefined && times > 1) {
        // 별자리판: 서로 다른 기본 캠프 2곳 순차 선택 (붉은 동굴 버림 후에도 2번째 선택 연쇄)
        grantResourceBundle(state, player.index, def.reward, pc.sourceLabel, true);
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
            grantResourceBundle(state, player.index, def.reward, pc.sourceLabel, true);
          }
        }
        addLog(state, player.index, `${def.nameKo} 무료 발동 (${times}회)!`, 'good');
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'buy_with_discount': {
      const targetCard =
        payload.marketIndex !== undefined && payload.marketIndex !== null
          ? state.market[payload.marketIndex]
          : null;
      if (payload.marketIndex !== undefined && payload.marketIndex !== null) {
        const mDef = targetCard ? ALL_CARD_DEFS[targetCard.defId] : null;
        if (!mDef || mDef.kind !== pc.cardKind) {
          return {
            ok: false,
            state: prevState,
            error: `${pc.cardKind === 'item' ? '도구' : '유물'} 카드만 선택할 수 있습니다.`,
          };
        }
      } else if (payload.fromDeckTopKind && payload.fromDeckTopKind !== pc.cardKind) {
        return {
          ok: false,
          state: prevState,
          error: `${pc.cardKind === 'item' ? '도구' : '유물'} 카드만 선택할 수 있습니다.`,
        };
      }
      const playLenBefore = player.playArea.length;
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
      if (!buyRes.ok) {
        return { ok: false, state: prevState, error: buyRes.error };
      }
      if (pc.exileAfterResolve) {
        const bp = getActivePlayer(buyRes.state);
        const exileUid =
          targetCard?.uid ??
          (bp.playArea.length > playLenBefore ? bp.playArea[bp.playArea.length - 1]?.uid : undefined);
        const pIdx = exileUid ? bp.playArea.findIndex((c) => c.uid === exileUid) : -1;
        if (pIdx !== -1) {
          const [ex] = bp.playArea.splice(pIdx, 1);
          buyRes.state.exilePile.push(ex);
          bp.exiledCount += 1;
          addLog(
            buyRes.state,
            bp.index,
            `[${pc.sourceLabel}] 효과 발동 후 [${ALL_CARD_DEFS[ex.defId]?.nameKo}] 추방`,
            'info',
          );
        }
      }
      popNextPendingChoice(buyRes.state);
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
      const prevGuardLen = player.overcomeGuardians.length;
      const ovRes = executeOvercomeGuardian(state, payload.slotId, [], 0, true);
      if (ovRes.ok) {
        if (pc.noBoon) {
          const ovPlayer = getActivePlayer(ovRes.state);
          const added = ovPlayer.overcomeGuardians[prevGuardLen];
          if (added) {
            added.boonUsed = true;
            added.noBoon = true;
          }
        }
        popNextPendingChoice(ovRes.state);
      }
      return ovRes;
    }

    case 'recall_worker': {
      const fromSite = payload.slotId
        ? state.boardSites[payload.slotId]
        : Object.values(state.boardSites).find(
            (s) =>
              s.occupants.includes(player.index) &&
              (!pc.allowedTiers || pc.allowedTiers.includes(s.tier)),
          );
      if (!fromSite || !fromSite.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '회수할 내 탐험가 위치를 선택하세요.' };
      }
      if (pc.allowedTiers && !pc.allowedTiers.includes(fromSite.tier)) {
        return { ok: false, state: prevState, error: '허용된 등급의 발굴지에서만 탐험가를 회수할 수 있습니다.' };
      }
      removeOneOccupant(fromSite, player.index);
      player.workersAvailable += 1;
      const siteKo = fromSite.siteDefId ? (getResolvedSiteDef(state.boardId, fromSite)?.nameKo ?? fromSite.slotId) : fromSite.slotId;
      const ocarinaNote = pc.sourceLabel.includes('오카리나') ? ' (이번 라운드 모든 이동 비행기 취급)' : '';
      addLog(state, player.index, `[${pc.sourceLabel}] [${siteKo}]의 탐험가를 회수했습니다.${ocarinaNote}`, 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'relocate_worker': {
      const targetSite = payload.slotId ? state.boardSites[payload.slotId] : null;
      if (!targetSite || !targetSite.siteDefId || (pc.mustBeEmpty && !hasOpenWorkerSlot(targetSite))) {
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
        : Object.values(state.boardSites).find(
            (s) =>
              s.occupants.includes(player.index) &&
              (!pc.fromAllowedTiers || pc.fromAllowedTiers.includes(s.tier)) &&
              s.slotId !== targetSite.slotId,
          );
      if (!fromSite || !fromSite.occupants.includes(player.index)) {
        return { ok: false, state: prevState, error: '이동시킬 내 탐험가가 배치된 위치를 찾을 수 없습니다.' };
      }
      if (pc.fromAllowedTiers && !pc.fromAllowedTiers.includes(fromSite.tier)) {
        return { ok: false, state: prevState, error: '출발할 수 없는 등급의 발굴지입니다.' };
      }
      if (fromSite.slotId === targetSite.slotId) {
        return { ok: false, state: prevState, error: '다른 발굴지를 선택하세요.' };
      }
      removeOneOccupant(fromSite, player.index);
      targetSite.occupants.push(player.index);
      const def = getResolvedSiteDef(state.boardId, targetSite)!;
      state.pendingChoice = null;
      grantResourceBundle(state, player.index, def.reward, pc.sourceLabel, true);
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
      const def = getResolvedSiteDef(state.boardId, targetSite)!;
      state.pendingChoice = null;
      const rewardToGrant = pc.rewardOverride ?? def.reward;
      grantResourceBundle(state, player.index, rewardToGrant, pc.sourceLabel, !pc.rewardOverride);
      addLog(
        state,
        player.index,
        `[${pc.sourceLabel}] 수호자 [${GUARDIAN_MAP[movedGuardId].nameKo}]를 [${def.nameKo}]로 이동${pc.rewardOverride ? ' → 보상 획득!' : '하고 발동!'}`,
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
        for (const rest of remaining) player.playArea.push(rest);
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
      if (pc.moveToBottom && state.assistantStacks[sIdx]?.length >= 2) {
        const st = state.assistantStacks[sIdx];
        st.push(st.shift()!);
      }
      addLog(
        state,
        player.index,
        `[${pc.sourceLabel}] 공급처 조수 [${ASSISTANT_MAP[topId].nameKo}] (${pc.gold ? '골드' : '실버'}) 효과 발동!${pc.moveToBottom ? ' → 더미 맨 아래로 이동' : ''}`,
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
      if (optId?.startsWith('me_enc:')) {
        const [, tierStr, cardId, side] = optId.split(':');
        const tier = Number(tierStr) as 1 | 2 | 3 | 4 | 5;
        const card = ME_ENCOUNTER_DECKS[tier]?.find((c) => c.id === cardId);
        if (card) {
          const chosenReward = side === 'left' ? card.leftReward : card.rightReward;
          const chosenLabel = side === 'left' ? card.leftLabelKo : card.rightLabelKo;
          addLog(
            state,
            player.index,
            `[${pc.sourceLabel}] 조우 카드(${tier}) [${card.titleKo}] → ${chosenLabel}`,
            'good',
          );
          grantResourceBundle(state, player.index, chosenReward, `${pc.sourceLabel} · ${card.titleKo}`, false);
        }
      } else if (optId === 'site_l10_4_compass') {
        player.resources.compass += 2;
        addLog(state, player.index, `[${pc.sourceLabel}] 나침반 +2 선택`, 'good');
      } else if (optId === 'res_choice_coin') {
        player.resources.coin += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 코인 +1 선택`, 'good');
      } else if (optId === 'res_choice_compass') {
        player.resources.compass += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 나침반 +1 선택`, 'good');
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
      } else if (optId === 'para_compass') {
        player.resources.compass += 1;
      } else if (optId === 'para_exile_dig') {
        const lastIdx = player.playArea.findIndex((c) => c.defId === 'el-1105');
        if (lastIdx !== -1) {
          const [ex] = player.playArea.splice(lastIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
        }
        state.pendingDigDiscount = {
          travelDiscount: ['car', 'car'],
          compassDiscount: 0,
          sourceLabel: pc.sourceLabel,
        };
        state.mainActionUsedThisTurn = false;
      } else if (optId === 'astrolabe_pay_coin') {
        if (player.resources.coin >= 1) {
          player.resources.coin -= 1;
          enqueuePendingChoice(state, {
            kind: 'activate_site_free',
            allowedTiers: ['basic'],
            mustBeEmpty: false,
            times: 2,
            excludedSlotIds: [],
            mandatory: true,
            sourceLabel: pc.sourceLabel,
          });
        }
      } else if (optId === 'astrolabe_skip') {
        addLog(state, player.index, `[${pc.sourceLabel}] 코인을 아끼고 발동을 건너뛰었습니다.`, 'info');
      } else if (optId === 'rations_refresh') {
        grantResourceBundle(state, player.index, { refreshAssistant: 1 }, pc.sourceLabel);
      } else if (optId === 'rations_guardian') {
        player.resources.coin += 1;
        if (Object.values(state.boardSites).some((s) => s.guardianId && s.occupants.includes(player.index))) {
          enqueuePendingChoice(state, {
            kind: 'overcome_guardian_free',
            requireUnoccupiedByOthers: false,
            requireMyOccupied: true,
            sourceLabel: pc.sourceLabel,
          });
        }
      } else if (optId === 'ruby_exile_coin') {
        player.resources.coin += 1;
        openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.sourceCardUid);
      } else if (optId === 'ruby_self_jewel') {
        const lastIdx = pc.sourceCardUid
          ? player.playArea.findIndex((c) => c.uid === pc.sourceCardUid)
          : player.playArea.findIndex((c) => c.defId === 'el-1212');
        if (lastIdx !== -1) {
          const [ex] = player.playArea.splice(lastIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
          player.resources.jewel += 1;
        } else {
          addLog(state, player.index, `[${pc.sourceLabel}] 추방할 카드가 플레이 영역에 없어 보석을 얻지 못했습니다.`, 'warn');
        }
      } else if (optId === 'fal_compass') {
        player.resources.compass += 1;
      } else if (optId === 'fal_eagle') {
        player.leaderState ??= initLeaderState('falconer');
        player.leaderState!.eagleLevel = Math.min(4, (player.leaderState!.eagleLevel ?? 0) + 1);
        addLog(state, player.index, `[매사냥꾼] 매가 ${player.leaderState!.eagleLevel}단계로 전진했습니다!`, 'good');
      } else if (optId === 'hike_compass') {
        player.resources.compass += 1;
      } else if (optId === 'hike_snack_basic') {
        if ((player.leaderState?.snacksRemaining ?? 0) > 0) {
          player.leaderState!.snacksRemaining! -= 1;
          enqueuePendingChoice(state, {
            kind: 'activate_site_free',
            allowedTiers: ['basic'],
            mustBeEmpty: false,
            times: 1,
            sourceLabel: pc.sourceLabel,
          });
        }
      } else if (optId === 'cart_coin') {
        player.resources.coin += 1;
      } else if (optId === 'cart_snack_res') {
        if ((player.leaderState?.snacksRemaining ?? 0) > 0) {
          player.leaderState!.snacksRemaining! -= 1;
          player.resources.tablet += 1;
          player.resources.compass += 1;
        }
      } else if (optId === 'pres_compass') {
        player.resources.compass += 1;
      } else if (optId === 'pres_upgrade') {
        grantResourceBundle(state, player.index, { upgrade: 1 }, pc.sourceLabel);
      } else if (optId === 'mys_base') {
        if (pc.sourceLabel === '명상') player.resources.coin += 1;
        else player.resources.compass += 1;
      } else if (optId === 'mys_compass') {
        player.resources.compass += 1;
      } else if (optId === 'mys_coin') {
        player.resources.coin += 1;
      } else if (optId === 'mys_draw') {
        drawCards(player, 1);
      } else if (optId === 'mys_exile') {
        openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.sourceCardUid);
      } else if (optId === 'mys_ritual') {
        const pIdx = pc.sourceCardUid
          ? player.playArea.findIndex((c) => c.uid === pc.sourceCardUid)
          : player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.nameKo === pc.sourceLabel);
        if (pIdx !== -1 && (player.leaderState?.ritualFearPile ?? 0) >= 2) {
          const [ex] = player.playArea.splice(pIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
          enqueuePendingChoice(state, {
            kind: 'el_leader_choice',
            leaderId: 'mystic',
            mode: 'mystic_ritual',
            sourceLabel: '신비주의자 의식 발동',
          });
        } else {
          addLog(state, player.index, `[${pc.sourceLabel}] 의식 공포가 부족해 자체 추방하지 않았습니다.`, 'warn');
        }
      } else if (optId === 'rn_compass') {
        player.resources.compass += 1;
      } else if (optId === 'rn_jewel') {
        if (player.resources.coin >= 2) {
          player.resources.coin -= 2;
          player.resources.jewel += 1;
        }
      } else if (optId === 'pilot_compass') {
        player.resources.compass += 1;
      } else if (optId === 'pilot_plane') {
        if (player.resources.coin >= 1) {
          player.resources.coin -= 1;
          player.floatingTravel.push('plane', 'plane');
        }
      } else if (optId === 'crowbar_buy_item') {
        enqueuePendingChoice(state, {
          kind: 'buy_with_discount',
          cardKind: 'item',
          discount: 1,
          includeDeckTop: false,
          sourceLabel: '쇠지렛대 (도구 -1 코인)',
        });
      } else if (optId === 'crowbar_buy_artifact') {
        enqueuePendingChoice(state, {
          kind: 'buy_with_discount',
          cardKind: 'artifact',
          discount: 1,
          includeDeckTop: false,
          sourceLabel: '쇠지렛대 (유물 -1 나침반)',
        });
      } else if (optId === 'me_improv_exile2') {
        const hasCards = [...player.hand, ...player.playArea].some(
          (c) => !pc.sourceCardUid || c.uid !== pc.sourceCardUid,
        );
        if (hasCards) {
          enqueuePendingChoice(state, {
            kind: 'exile_from_hand_or_play',
            count: 2,
            excludeCardUid: pc.sourceCardUid,
            sourceLabel: pc.sourceLabel,
          });
        }
      } else if (optId === 'me_improv_arrow') {
        const pIdx = pc.sourceCardUid
          ? player.playArea.findIndex((c) => c.uid === pc.sourceCardUid)
          : player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.effectCode === 'me_improvised_weapon');
        if (pIdx !== -1) {
          const [ex] = player.playArea.splice(pIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
        }
        player.resources.arrowhead += 1;
      } else if (optId === 'me_calming_discard_exile') {
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'discard_from_hand',
            count: 1,
            optional: false,
            sourceLabel: pc.sourceLabel,
            thenPendingChoice: {
              kind: 'exile_from_hand_or_play',
              count: 1,
              excludeCardUid: pc.sourceCardUid,
              sourceLabel: pc.sourceLabel,
            },
          });
        } else {
          openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.sourceCardUid);
        }
      } else if (optId === 'me_calming_overcome') {
        const pIdx = pc.sourceCardUid
          ? player.playArea.findIndex((c) => c.uid === pc.sourceCardUid)
          : player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.effectCode === 'me_calming_extract');
        if (pIdx !== -1) {
          const [ex] = player.playArea.splice(pIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
        }
        enqueuePendingChoice(state, {
          kind: 'overcome_guardian_free',
          requireUnoccupiedByOthers: false,
          requireMyOccupied: true,
          mandatory: true,
          sourceLabel: pc.sourceLabel,
        });
      } else if (optId === 'me_saddle_discard_exile') {
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'discard_from_hand',
            count: 1,
            optional: false,
            sourceLabel: pc.sourceLabel,
            thenPendingChoice: {
              kind: 'exile_from_hand_or_play',
              count: 1,
              excludeCardUid: pc.sourceCardUid,
              sourceLabel: pc.sourceLabel,
            },
          });
        } else {
          openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.sourceCardUid);
        }
      } else if (optId === 'me_saddle_guardian_compass') {
        const hasMyGuarded = Object.values(state.boardSites).some(
          (s) => s.occupants.includes(player.index) && s.guardianId !== null,
        );
        const hasDest = Object.values(state.boardSites).some(
          (s) =>
            (s.tier === 'basic' || s.tier === 'level1') &&
            s.siteDefId !== null &&
            s.occupants.length === 0 &&
            s.guardianId === null,
        );
        if (hasMyGuarded && hasDest) {
          enqueuePendingChoice(state, {
            kind: 'move_guardian_and_activate',
            rewardOverride: { compass: 3 },
            sourceLabel: pc.sourceLabel,
          });
        } else {
          player.resources.compass += 3;
          addLog(state, player.index, `[${pc.sourceLabel}] 이동할 빈 발굴지가 없어 나침반 +3만 획득`, 'good');
        }
      } else if (optId === 'me_owl_tablets') {
        player.resources.tablet += 3;
      } else if (optId === 'me_owl_upgrades') {
        const filledSlots = player.idolSlotsUsed.filter(Boolean).length;
        grantResourceBundle(state, player.index, { upgrade: Math.max(1, filledSlots) }, pc.sourceLabel);
      } else if (optId === 'me_karkal_arrow') {
        player.resources.arrowhead += 1;
      } else if (optId === 'me_karkal_exile_art') {
        const pIdx = player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.effectCode === 'me_scepter_of_karkal');
        if (pIdx !== -1) {
          const [ex] = player.playArea.splice(pIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
        }
        enqueuePendingChoice(state, {
          kind: 'buy_with_discount',
          cardKind: 'artifact',
          discount: 99,
          includeDeckTop: true,
          sourceLabel: pc.sourceLabel,
        });
      } else if (optId === 'me_hatchling_compass') {
        player.resources.compass += 2;
      } else if (optId === 'me_hatchling_site') {
        const guardedIds = Object.values(state.boardSites)
          .filter((s) => s.tier === 'level1' && s.guardianId !== null && s.siteDefId !== null)
          .map((s) => s.slotId);
        if (guardedIds.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'activate_site_free',
            allowedTiers: ['level1'],
            allowedSlotIds: guardedIds,
            mustBeEmpty: false,
            times: 1,
            sourceLabel: pc.sourceLabel,
          });
        } else {
          player.resources.compass += 2;
        }
      } else if (optId === 'me_gong_coins') {
        player.resources.coin += 2;
      } else if (optId === 'me_gong_refresh') {
        let refreshed = 0;
        for (const g of player.overcomeGuardians) {
          if (!g.noBoon && g.boonUsed && refreshed < 3) {
            g.boonUsed = false;
            refreshed += 1;
          }
        }
        addLog(state, player.index, `[${pc.sourceLabel}] 수호자 축복 ${refreshed}개 재준비`, 'good');
      } else if (optId === 'me_stone_calendar_pass') {
        player.extraPassDrawNextRound = true;
        addLog(state, player.index, `[${pc.sourceLabel}] 즉시 패스 선택! 다음 라운드 +1장 드로우`, 'good');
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
      } else if (optId === 'me_stone_calendar_stay') {
        addLog(state, player.index, `[${pc.sourceLabel}] 라운드를 계속 진행합니다.`, 'info');
      } else if (optId === 'me_teamwork_exile') {
        const twIdx = player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.effectCode === 'me_start_teamwork');
        if (twIdx !== -1) {
          const [ex] = player.playArea.splice(twIdx, 1);
          state.exilePile.push(ex);
          player.exiledCount += 1;
        }
        player.leaderState ??= initLeaderState('mechanic');
        player.leaderState!.cogTokens = (player.leaderState!.cogTokens ?? 1) + 1;
        player.leaderState!.unplacedCogs = (player.leaderState!.unplacedCogs ?? 0) + 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 자체 추방 → 황금 톱니 +1 획득!`, 'good');
      } else if (optId === 'me_teamwork_keep') {
        addLog(state, player.index, `[${pc.sourceLabel}] 카드 보존 선택`, 'info');
      } else if (optId === 'me_invest_write') {
        const pIdx = player.floatingTravel.indexOf('plane');
        if (pIdx !== -1) {
          player.floatingTravel.splice(pIdx, 1);
          executeWriteJournalistArticle(
            state,
            player.index,
            (s, pi, bundle, label) => grantResourceBundle(s, pi, bundle, label),
            pc.sourceLabel,
          );
        } else if (player.resources.coin >= 2) {
          player.resources.coin -= 2;
          executeWriteJournalistArticle(
            state,
            player.index,
            (s, pi, bundle, label) => grantResourceBundle(s, pi, bundle, label),
            pc.sourceLabel,
          );
        }
      } else if (optId === 'me_invest_compass_only') {
        addLog(state, player.index, `[${pc.sourceLabel}] 나침반 +1만 유지`, 'info');
      } else if (optId === 'me_cursed_coin_take_fear') {
        const fearIdx = player.playArea.findIndex((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear');
        if (fearIdx !== -1) {
          player.hand.push(...player.playArea.splice(fearIdx, 1));
          addLog(state, player.index, `[${pc.sourceLabel}] 플레이 영역 공포 1장 손으로 회수`, 'info');
        }
      } else if (optId === 'me_cursed_coin_skip') {
        addLog(state, player.index, `[${pc.sourceLabel}] 공포 회수 건너뜀`, 'info');
      } else if (optId?.startsWith('guardian_boon_divine:')) {
        const gIdx = Number(optId.split(':')[1]);
        const gInst = player.overcomeGuardians[gIdx];
        if (gInst && !gInst.noBoon && !gInst.boonUsed) {
          gInst.boonUsed = true;
          grantResourceBundle(state, player.index, { upgrade: 1, arrowhead: 1 }, '신성한 기수');
          addLog(state, player.index, '[신성한 기수] 수호자 축복 → 업그레이드 +1 · 화살촉 +1', 'good');
        }
      } else if (optId?.startsWith('guardian_boon_tablet:')) {
        const gIdx = Number(optId.split(':')[1]);
        const gInst = player.overcomeGuardians[gIdx];
        if (gInst && !gInst.noBoon && !gInst.boonUsed) {
          gInst.boonUsed = true;
          player.resources.tablet += 1;
          addLog(state, player.index, '[기원의 이야기] 수호자 축복 → 석판 +1', 'good');
        }
      } else if (optId?.startsWith('guardian_boon_orig:')) {
        const gIdx = Number(optId.split(':')[1]);
        const origTabletFlag = player.guardianBoonAsTabletThisRound;
        const origDivineFlag = player.divineRidersThisRound;
        player.guardianBoonAsTabletThisRound = false;
        player.divineRidersThisRound = false;
        const r = executeUseGuardianBoon(state, gIdx);
        if (r.ok) {
          r.state.players[player.index].guardianBoonAsTabletThisRound = origTabletFlag;
          r.state.players[player.index].divineRidersThisRound = origDivineFlag;
          popNextPendingChoice(r.state);
          return r;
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
      if (pc.thenTravel && pc.thenTravel.length > 0) {
        player.floatingTravel.push(...pc.thenTravel);
        addLog(
          state,
          player.index,
          `[${pc.sourceLabel}] 이동 아이콘 지불 → ${pc.rewardLabelKo ?? '이동 아이콘 획득'}`,
          'good',
        );
      } else if (pc.rewardLabelKo?.includes('코인 1개 + 석판 1개')) {
        player.resources.coin += 1;
        player.resources.tablet += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 이동 아이콘 지불 → 코인 +1 · 석판 +1`, 'good');
      } else if (pc.rewardLabelKo?.includes('보석 1개')) {
        player.resources.jewel += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 이동 아이콘 지불 → 보석 +1`, 'good');
      } else {
        player.resources.arrowhead += 1;
        addLog(state, player.index, `[${pc.sourceLabel}] 이동 아이콘 지불 → 화살촉 +1`, 'good');
      }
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

    case 'monkey_artifact_free': {
      const mArt = state.monkeyTrackArtifact;
      const opt = payload.optionId ?? 'activate';
      if (opt === 'buy_3_coins') {
        if (!mArt) return { ok: false, state: prevState, error: '구매할 유물이 없습니다.' };
        if (player.resources.coin < 3) {
          return { ok: false, state: prevState, error: '유물 구매에는 코인 3개가 필요합니다.' };
        }
        const mDef = ALL_CARD_DEFS[mArt.defId];
        state.pendingChoice = null;
        player.resources.coin -= 3;
        player.playArea.push(mArt);
        state.monkeyTrackArtifact = null;
        if (mDef) {
          addLog(state, player.index, `[원숭이 사원] 코인 3개로 [${mDef.nameKo}] 구매 + 무료 발동!`, 'vp');
          applyCardEffect(state, player.index, mArt, mDef, true);
        }
        popNextPendingChoice(state);
        return { ok: true, state };
      }
      state.pendingChoice = null;
      if (mArt) {
        const mDef = ALL_CARD_DEFS[mArt.defId];
        if (mDef) {
          addLog(state, player.index, `[원숭이 사원] [${mDef.nameKo}] 무료 발동!`, 'vp');
          applyCardEffect(state, player.index, mArt, mDef, true);
        }
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_exile_market_card': {
      const mIdx = payload.marketIndex;
      if (mIdx === undefined || mIdx === null || !state.market[mIdx]) {
        return { ok: false, state: prevState, error: '추방할 시장 카드를 선택하세요.' };
      }
      const mCard = state.market[mIdx]!;
      const mDef = ALL_CARD_DEFS[mCard.defId];
      if (pc.kindFilter && mDef?.kind !== pc.kindFilter) {
        return { ok: false, state: prevState, error: '조건에 맞는 카드만 추방할 수 있습니다.' };
      }
      state.exilePile.push(mCard);
      refillMarketSlotWithSlide(state, mIdx);
      addLog(state, player.index, `[${pc.sourceLabel}] 시장의 [${mDef?.nameKo}] 추방`, 'info');
      state.pendingChoice = null;
      // 쇠지렛대(Crowbar): 추방·리필 후 도구(-1코인) 또는 유물(-1나침반) 중 원하는 쪽 할인 구매
      if (pc.sourceLabel.startsWith('쇠지렛대')) {
        const hasItem = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
        const hasArt = state.market.some((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'artifact');
        const opts: Array<{ id: string; labelKo: string }> = [];
        if (hasItem) opts.push({ id: 'crowbar_buy_item', labelKo: '도구 -1 코인 할인 구매' });
        if (hasArt) opts.push({ id: 'crowbar_buy_artifact', labelKo: '유물 -1 나침반 할인 구매' });
        if (opts.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'choose_binary_option',
            titleKo: '쇠지렛대 할인 구매 종류 선택',
            options: opts,
            sourceLabel: '쇠지렛대 할인 구매',
          });
        }
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_use_market_item_effect': {
      const mIdx = payload.marketIndex;
      if (mIdx === undefined || mIdx === null || !state.market[mIdx]) {
        return { ok: false, state: prevState, error: '효과를 사용할 시장 도구를 선택하세요.' };
      }
      const mCard = state.market[mIdx]!;
      const mDef = ALL_CARD_DEFS[mCard.defId];
      if (!mDef || mDef.kind !== 'item') {
        return { ok: false, state: prevState, error: '도구 카드만 선택할 수 있습니다.' };
      }
      if (isToolboxBlockedCard(mDef)) {
        return { ok: false, state: prevState, error: '자체 추방형 또는 공구함 카드는 복사할 수 없습니다.' };
      }
      const copyErr =
        validatePlayCard(state, player, mCard, mDef) ??
        validateMePlayCard(state, player.index, mDef, false);
      if (copyErr) {
        return { ok: false, state: prevState, error: copyErr };
      }
      state.pendingChoice = null;
      addLog(state, player.index, `[공구함] 시장의 [${mDef.nameKo}] 효과 복사 발동!`, 'good');
      applyCardEffect(state, player.index, mCard, mDef, false);
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_use_idol_effect_card': {
      const opt = payload.optionId ?? 'tablets';
      state.pendingChoice = null;
      if (opt === 'coin_jewel' && player.resources.coin >= 1) {
        player.resources.coin -= 1;
        player.resources.jewel += 1;
      } else if (opt === 'arrowhead') {
        player.resources.arrowhead += 1;
      } else if (opt === 'coin_compass') {
        player.resources.coin += 1;
        player.resources.compass += 1;
      } else if (opt === 'draw') {
        drawCards(player, 1);
      } else {
        player.resources.tablet += 2;
      }
      addLog(state, player.index, `[${pc.sourceLabel}] 우상 슬롯 보너스 발동!`, 'good');
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_pick_first_aid': {
      const selected = new Set(payload.cardUids ?? []);
      const modeOpt = payload.optionId ?? 'keep';
      if (modeOpt === 'exile') {
        let exiledCnt = 0;
        const kept: CardInstance[] = [];
        for (const c of pc.cards) {
          if (selected.has(c.uid) && exiledCnt < 2) {
            state.exilePile.push(c);
            player.exiledCount += 1;
            maybeRecordMysticFearExile(player, c.defId);
            if (c.defId === 'el-1024') {
              player.playArea.push({ uid: `fear-hidden-${state.logs.length}`, defId: 'fear' });
              player.resources.compass += 1;
              addLog(state, player.index, '[숨겨진 공포] 추방 효과로 공포 1장 + 나침반 1개를 얻었습니다.', 'warn');
            }
            exiledCnt += 1;
          } else {
            kept.push(c);
          }
        }
        player.deck.unshift(...kept);
        addLog(state, player.index, `[구급상자] 카드 ${exiledCnt}장 추방`, 'info');
      } else {
        const picked = payload.cardUid ?? payload.cardUids?.[0];
        const rest: CardInstance[] = [];
        let got = false;
        for (const c of pc.cards) {
          if (!got && c.uid === picked) {
            player.hand.push(c);
            got = true;
          } else {
            rest.push(c);
          }
        }
        player.deck.unshift(...rest);
        addLog(state, player.index, '[구급상자] 카드 1장을 손으로 가져왔습니다.', 'good');
      }
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_army_belt_pick': {
      const opt = payload.optionId as 'exile_coin' | 'draw' | 'refresh' | undefined;
      if (!opt || !['exile_coin', 'draw', 'refresh'].includes(opt) || pc.chosen.includes(opt)) {
        return { ok: false, state: prevState, error: '서로 다른 옵션을 선택하세요.' };
      }
      const nextChosen = [...pc.chosen, opt];
      if (opt === 'draw') drawCards(player, 1, state);
      if (opt === 'refresh') grantResourceBundle(state, player.index, { refreshAssistant: 1 }, pc.sourceLabel);
      if (opt === 'exile_coin') player.resources.coin += 1;

      if (pc.remaining > 1) {
        state.pendingChoice = {
          kind: 'el_army_belt_pick',
          remaining: pc.remaining - 1,
          chosen: nextChosen,
          excludeCardUid: pc.excludeCardUid,
          sourceLabel: pc.sourceLabel,
        };
      } else {
        state.pendingChoice = null;
        if (nextChosen.includes('exile_coin')) {
          openExileChoiceExcluding(state, player.index, pc.sourceLabel, pc.excludeCardUid);
        }
        popNextPendingChoice(state);
      }
      return { ok: true, state };
    }

    case 'el_hand_lens_pick': {
      const opt = payload.optionId as 'draw' | 'coin' | 'tablet' | undefined;
      if (!opt || !['draw', 'coin', 'tablet'].includes(opt) || pc.chosen.includes(opt)) {
        return { ok: false, state: prevState, error: '서로 다른 옵션을 선택하세요.' };
      }
      const nextChosen = [...pc.chosen, opt];
      if (opt === 'draw') drawCards(player, 1, state);
      if (opt === 'coin') player.resources.coin += 1;
      if (opt === 'tablet') player.resources.tablet += 1;

      if (pc.remaining > 1 && nextChosen.length < 3) {
        state.pendingChoice = {
          kind: 'el_hand_lens_pick',
          remaining: pc.remaining - 1,
          chosen: nextChosen,
          sourceLabel: pc.sourceLabel,
        };
      } else {
        state.pendingChoice = null;
        popNextPendingChoice(state);
      }
      return { ok: true, state };
    }

    case 'el_swap_archive_artifact': {
      const mIdx = payload.marketIndex;
      const aIdx = payload.archiveIndex ?? payload.stackIndex ?? 0;
      const archive = player.leaderState?.archiveArtifacts;
      if (!archive || !archive[aIdx] || mIdx === undefined || mIdx === null || !state.market[mIdx]) {
        return { ok: false, state: prevState, error: '교체할 서고 유물과 시장 유물을 선택하세요.' };
      }
      const mCard = state.market[mIdx]!;
      if (ALL_CARD_DEFS[mCard.defId]?.kind !== 'artifact') {
        return { ok: false, state: prevState, error: '시장의 유물 카드만 교체할 수 있습니다.' };
      }
      const tmp = archive[aIdx];
      archive[aIdx] = mCard;
      state.market[mIdx] = tmp;
      addLog(state, player.index, '[아르낙학] 개인 서고 유물과 시장 유물을 교체했습니다.', 'good');
      state.pendingChoice = null;
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_sieve_step': {
      state.pendingChoice = null;
      if (payload.optionId === 'do_sieve') {
        drawCards(player, 1, state);
        if (player.hand.length > 0) {
          enqueuePendingChoice(state, {
            kind: 'discard_from_hand',
            count: 1,
            optional: false,
            sourceLabel: pc.sourceLabel,
            thenPendingChoice:
              pc.remainingSteps > 1
                ? {
                    kind: 'el_sieve_step',
                    remainingSteps: pc.remainingSteps - 1,
                    sourceLabel: pc.sourceLabel,
                  }
                : undefined,
          });
        }
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'spider_altar_choice': {
      const altar = state.spiderAltars?.find((a) => a.id === pc.altarId);
      if (payload.skip || !altar || !altar.artifact) {
        state.pendingChoice = null;
        popNextPendingChoice(state);
        return { ok: true, state };
      }
      const modeOpt = payload.optionId ?? 'pay_tablet';
      if (modeOpt === 'pay_tablet') {
        if (player.resources.tablet < 1) {
          return { ok: false, state: prevState, error: '석판 1개가 필요합니다.' };
        }
        player.resources.tablet -= 1;
      } else if (modeOpt === 'take_dark_tablet') {
        player.darkTablets = (player.darkTablets ?? 0) + 1;
      } else {
        return { ok: false, state: prevState, error: '올바른 제단 선택이 아닙니다.' };
      }
      const art = altar.artifact;
      const artDef = ALL_CARD_DEFS[art.defId];
      altar.claimedBy.push(player.index);
      player.spiderAltarVp = (player.spiderAltarVp ?? 0) + altar.vp;
      state.pendingChoice = null;
      if (artDef) {
        addLog(
          state,
          player.index,
          `[거미 제단] ${modeOpt === 'take_dark_tablet' ? '어둠의 석판(-1VP) 감수' : '석판 1 지불'} → [${artDef.nameKo}] 발동 (+${altar.vp} VP)!`,
          'vp',
        );
        applyCardEffect(state, player.index, art, artDef, true);
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'tree_pedestal_pick': {
      const pedList = pc.tier === 3 ? state.treePedestalsUsed?.tier3 : state.treePedestalsUsed?.tier5;
      const pIdx = Number(payload.optionId ?? '0');
      if (payload.skip || !pedList || Number.isNaN(pIdx) || pIdx < 0 || pIdx >= 4) {
        state.pendingChoice = null;
        popNextPendingChoice(state);
        return { ok: true, state };
      }
      if (pedList[pIdx]) {
        return { ok: false, state: prevState, error: '이미 사용된 제단입니다.' };
      }
      pedList[pIdx] = true;
      const def = TREE_PEDESTAL_REWARDS[pc.tier][pIdx];
      state.pendingChoice = null;
      if (def) {
        grantResourceBundle(state, player.index, def.reward, `나무 사원 ${pc.tier}단계 ${def.labelKo}`);
        addLog(state, player.index, `[나무 사원] ${def.labelKo} 획득!`, 'vp');
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'el_leader_choice': {
      state.pendingChoice = null;
      if (pc.mode === 'mystic_ritual') {
        const cost = Number(payload.optionId ?? '2') as 2 | 3 | 4;
        if (cost === 2 || cost === 3 || cost === 4) {
          const r = executePerformMysticRitual(state, cost);
          if (r.ok) {
            popNextPendingChoice(r.state);
            return r;
          }
          return { ok: false, state: prevState, error: r.error };
        }
      }
      popNextPendingChoice(state);
      return { ok: true, state };
    }

    case 'promo_copy_deck_card': {
      const uid = payload.cardUid;
      const dIdx = player.deck.findIndex((c) => c.uid === uid);
      if (dIdx === -1) {
        return { ok: false, state: prevState, error: '복사할 덱 카드를 선택하세요.' };
      }
      const [chosen] = player.deck.splice(dIdx, 1);
      const cDef = ALL_CARD_DEFS[chosen.defId];
      if (!cDef || cDef.kind === 'fear' || cDef.effectCode === 'promo_soothsayers_runes') {
        player.deck.splice(dIdx, 0, chosen);
        return { ok: false, state: prevState, error: '복사할 수 없는 카드입니다.' };
      }
      player.deck.unshift(chosen);
      state.pendingChoice = null;
      addLog(state, player.index, `[${pc.sourceLabel}] 덱의 [${cDef.nameKo}] 효과를 복사하고 덱 맨 위에 놓았습니다!`, 'good');
      applyCardEffect(state, player.index, chosen, cDef, false);
      popNextPendingChoice(state);
      return { ok: true, state };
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
        }
      }
      site.occupants = [];
    }
  }
  // 선장 전문가 호출 등 보드 외 배치 일꾼 포함 모든 탐험가 말 전량 복구
  for (const p of state.players) {
    p.workersAvailable = p.workersTotal;
  }

  // 1-B. 도마뱀 사원 4단계 미처치 수호자 공포 페널티
  applyLizardGuardianRoundEndPenalty(state);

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
    p.putBoughtItemOnTopThisRound = false;
    p.divineRidersThisRound = false;
    p.ignoreFearSiteEffectsThisRound = false;
    p.buyExiledArtifactsThisRound = false;
    p.guardianBoonAsTabletThisRound = false;
    p.floatingTravel = [];
    for (const a of p.assistants) a.exhausted = false;
    // 남작부인: 특급 배달(el-1019)이 손에 없으면 복귀시킨 뒤 목표 손패 장수(기본 5장)까지만 드로우
    if (p.leaderId === 'baroness' && !p.hand.some((c) => c.defId === 'el-1019')) {
      const sdIdx = p.deck.findIndex((c) => c.defId === 'el-1019');
      if (sdIdx !== -1) p.hand.push(...p.deck.splice(sdIdx, 1));
    }
    const targetHandSize = p.extraPassDrawNextRound ? 6 : 5;
    p.extraPassDrawNextRound = false;
    const needDraw = Math.max(0, targetHandSize - p.hand.length);
    if (needDraw > 0) drawCards(p, needDraw);
  }

  // 3. 달 지팡이 전진 & 양옆 추방 (기본 1장씩 / 빨간 달 지팡이 확장 2장씩) 후 슬라이드 리필
  const moonIdx = state.round; // 현재 round=R이면 staff는 slot R-1(유물 끝)과 R(도구 시작) 사이
  const removeCount = state.expansions?.redMoonStaff ? 2 : 1;
  for (let off = 1; off <= removeCount; off += 1) {
    const lIdx = moonIdx - off;
    if (lIdx >= 0 && state.market[lIdx]) {
      state.exilePile.push(state.market[lIdx]!);
      state.market[lIdx] = null;
    }
    const rIdx = moonIdx - 1 + off;
    if (rIdx < 6 && state.market[rIdx]) {
      state.exilePile.push(state.market[rIdx]!);
      state.market[rIdx] = null;
    }
  }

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

  // 캠페인 4챕터: 라운드 진행 시 밀물 수위 상승 (쿠틸 캠페인 전용)
  if (isKutilCampaign(state) && state.campaign?.chapterId === 4) {
    state.campaign.floodLevel = Math.min(4, state.round - 1);
    const floodedSites = getFloodedBasicSlots(state.campaign.floodLevel);
    addLog(
      state,
      0,
      `🌊 [조수의 사원] 밀물 수위 Lv.${state.campaign.floodLevel} 상승! (연구 ${state.campaign.floodLevel * 2}단계 이하 나침반 +1${floodedSites.length > 0 ? ` · 침수 캠프 배 이동 필요` : ''})`,
      'warn',
    );
  }

  addLog(state, state.currentTurnIndex, `${state.round}라운드가 시작되었습니다!${state.expansions?.redMoonStaff ? ' (빨간 달: 시장 2장씩 갱신)' : ''}`, 'info');
  // 탐험대장 / 실종된 탐험대 리더 라운드 시작 자동 트리거 (2~5R — 캠페인 포함 리더 존재 시 실행)
  if (
    state.expansions?.expeditionLeaders ||
    state.expansions?.missingExpedition ||
    state.players.some((p) => p.leaderId && p.leaderId !== 'none')
  ) {
    applyLeaderRoundStartTriggers(state);
  }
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
  owlNestVp?: number;
  spiderAltarVp?: number;
  journalistVp?: number;
  darkTabletVp?: number;
  campaignBonusVp?: number;
  templeReachOrder?: number | null;
  glassTier?: number;
  bookTier?: number;
  tiebreakerNoteKo?: string;
  total: number;
}

/** 최종 점수 집계 (세부 항목 합계 === total 100% 보장 · 동점 시 사원 정상 선두 → 돋보기 단계 → 노트북 단계 순) */
export function calculateFinalScores(state: ArnakGameState): PlayerFinalScore[] {
  const track = RESEARCH_TRACKS[state.boardId];
  const topTier = getTempleTopTier(state.boardId);
  const reachVps = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
  const scores: PlayerFinalScore[] = state.players.map((p) => {
    const glassVp =
      p.glassTier === topTier && p.templeReachOrder !== null
        ? reachVps[p.templeReachOrder]
        : track[p.glassTier].glassVp;
    const bookVp = track[p.bookTier].bookVp;
    const owlNestVp = p.owlNestVp ?? 0;
    const spiderAltarVp = p.spiderAltarVp ?? 0;
    const researchVp = glassVp + bookVp;
    const templeVp = p.templeTiles.reduce((s, t) => s + t.vp, 0);
    const slotSpecs = getLeaderIdolSlotSpecs(p.leaderId);
    const emptySlotBonus = p.idolSlotsUsed.reduce(
      (s, used, idx) => s + (used ? 0 : (slotSpecs[idx]?.vp ?? 0)),
      0,
    );
    const journalistVp =
      p.leaderId === 'journalist' ? Math.min(4, p.leaderState?.articlesWritten ?? 0) : 0;
    const darkTabletVp = p.darkTablets ? -p.darkTablets : 0;
    const idolVp = p.idolsOnBoard * 3 + emptySlotBonus + (p.idolBonusVp ?? 0);
    const guardianVp = p.overcomeGuardians.length * 5;
    const campaignBonusVp = p.index === 0 ? (state.campaign?.campaignBonusVp ?? 0) : 0;
    const campaignVp = campaignBonusVp;

    const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
    let cardsVp = 0;
    let fearPenalty = 0;
    for (const c of allCards) {
      const def = ALL_CARD_DEFS[c.defId];
      if (!def) continue;
      if (def.vp >= 0) cardsVp += def.vp;
      else fearPenalty += def.vp;
    }

    const total =
      researchVp +
      owlNestVp +
      templeVp +
      idolVp +
      spiderAltarVp +
      guardianVp +
      cardsVp +
      campaignBonusVp +
      journalistVp +
      darkTabletVp +
      fearPenalty;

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
      owlNestVp,
      spiderAltarVp,
      journalistVp,
      darkTabletVp,
      campaignBonusVp,
      templeReachOrder: p.templeReachOrder,
      glassTier: p.glassTier,
      bookTier: p.bookTier,
      total,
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
      owlNestVp: 0,
      spiderAltarVp: 0,
      journalistVp: 0,
      darkTabletVp: 0,
      campaignBonusVp: 0,
      templeReachOrder: state.rival.templeReachOrder,
      glassTier: state.rival.glassTier,
      bookTier: state.rival.bookTier,
      total: rv.total,
    });
  }

  scores.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    const reachA = a.templeReachOrder ?? 99;
    const reachB = b.templeReachOrder ?? 99;
    if (reachA !== reachB) return reachA - reachB;
    const gDiff = (b.glassTier ?? 0) - (a.glassTier ?? 0);
    if (gDiff !== 0) return gDiff;
    return (b.bookTier ?? 0) - (a.bookTier ?? 0);
  });

  if (scores.length >= 2 && scores[0].total === scores[1].total) {
    const r0 = scores[0].templeReachOrder ?? 99;
    const r1 = scores[1].templeReachOrder ?? 99;
    const isExactTie =
      r0 === r1 &&
      (scores[0].glassTier ?? 0) === (scores[1].glassTier ?? 0) &&
      (scores[0].bookTier ?? 0) === (scores[1].bookTier ?? 0);
    if (isExactTie) {
      scores[0].tiebreakerNoteKo = '공동 우승';
      scores[1].tiebreakerNoteKo = '공동 우승';
    } else {
      scores[0].tiebreakerNoteKo = '동점 우세 (사원 정상/연구 선두)';
    }
  }
  return scores;
}

// =====================================================================
// 〈탐험대장 (Expedition Leaders)〉 확장 전용 액션 함수 6종
// =====================================================================

/** 1. 도마뱀 사원 4단계 수호자 극복 (주 행동 · +5VP + 축복 획득 + 5단계 이상 개통) */
export function executeOvercomeLizardGuardian(
  prevState: ArnakGameState,
  payCardUids: string[] = [],
  coinsForPlanes = 0,
  discardCardUids?: string[],
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  if (prevState.boardId !== 'lizard' || !prevState.lizardTrackGuardianId) {
    return { ok: false, state: prevState, error: '현재 극복할 도마뱀 사원 수호자가 없습니다.' };
  }
  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const gId = state.lizardTrackGuardianId!;
  const gDef = GUARDIAN_MAP[gId];
  if (!gDef) return { ok: false, state: prevState, error: '수호자 데이터를 찾을 수 없습니다.' };

  if (gDef.overcomeCost.resources && !canPayResources(player, gDef.overcomeCost.resources)) {
    return { ok: false, state: prevState, error: '수호자 극복 자원이 부족합니다.' };
  }
  if (player.resources.coin < (gDef.overcomeCost.resources?.coin ?? 0) + coinsForPlanes) {
    return { ok: false, state: prevState, error: '자원 코인과 비행기 대체용 코인의 합계가 부족합니다.' };
  }
  if (gDef.overcomeCost.travel && gDef.overcomeCost.travel.length > 0) {
    const payRes = payTravelCost(state, player, gDef.overcomeCost.travel, payCardUids, coinsForPlanes);
    if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error ?? '이동 비용이 부족합니다.' };
  }
  if (gDef.overcomeCost.discard && gDef.overcomeCost.discard > 0) {
    const discardPool = (discardCardUids ?? payCardUids).filter((u) =>
      player.hand.some((h) => h.uid === u),
    );
    if (discardPool.length < gDef.overcomeCost.discard) {
      return {
        ok: false,
        state: prevState,
        error: `버릴 카드 ${gDef.overcomeCost.discard}장을 선택해야 합니다.`,
      };
    }
    for (const uid of discardPool.slice(0, gDef.overcomeCost.discard)) {
      discardCardToPlayOrDiscard(player, uid, true);
    }
  }
  if (gDef.overcomeCost.resources) spendResources(player, gDef.overcomeCost.resources);

  state.lizardTrackGuardianId = null;
  player.overcomeGuardians.push({ defId: gId, boonUsed: false });
  state.mainActionUsedThisTurn = true;
  addLog(state, player.index, `[도마뱀 사원] 4단계 수호자 [${gDef.nameKo}] 극복! (+5 VP · 트랙 개통)`, 'vp');
  return { ok: true, state };
}

/** 2. 선장(Captain) 전문가 호출: 일꾼 1명 배치 → 공급처 앞면 조수 1명 실버 효과 즉시 실행 */
export function executeCallSpecialist(
  prevState: ArnakGameState,
  stackIndex: number,
  choice: 'resource' | 'travel' = 'resource',
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  const playerOrig = getActivePlayer(prevState);
  if (playerOrig.leaderId !== 'captain') {
    return { ok: false, state: prevState, error: '선장 전용 능력입니다.' };
  }
  if (playerOrig.leaderState?.specialistWorkerUsed) {
    return { ok: false, state: prevState, error: '이번 라운드에 이미 전문가를 호출했습니다.' };
  }
  if (playerOrig.workersAvailable < 1) {
    return { ok: false, state: prevState, error: '배치할 일꾼이 없습니다.' };
  }
  const topAsst = prevState.assistantStacks[stackIndex]?.[0];
  if (!topAsst) {
    return { ok: false, state: prevState, error: '선택한 공급처 조수 더미가 비어 있습니다.' };
  }
  if (topAsst === 'assistant-4' && playerOrig.resources.coin < 1) {
    return { ok: false, state: prevState, error: '보석 거래상(실버) 효과 실행에는 코인 1개가 필요합니다.' };
  }
  if (
    (topAsst === 'assistant-3' || topAsst === 'el-asst-3') &&
    playerOrig.floatingTravel.length === 0 &&
    playerOrig.hand.length === 0 &&
    playerOrig.resources.coin < 2
  ) {
    return { ok: false, state: prevState, error: '신발 1 지불 수단이 부족합니다.' };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.leaderState ??= initLeaderState('captain');
  player.leaderState!.specialistWorkerUsed = true;
  player.workersAvailable -= 1;
  state.mainActionUsedThisTurn = true;

  applyAssistantEffect(state, player.index, topAsst, false, choice);
  addLog(
    state,
    player.index,
    `[선장 전문가 호출] 공급처 [${ASSISTANT_MAP[topAsst]?.nameKo ?? topAsst}] 실버 효과 실행!`,
    'good',
  );
  return { ok: true, state };
}

/** 3. 매사냥꾼(Falconer) 매 호출: 현재 eagleLevel 보상 획득 후 0으로 리셋 */
export function executeRecallEagle(prevState: ArnakGameState): ActionResult {
  if (prevState.phase !== 'playing' || prevState.pendingChoice) {
    return { ok: false, state: prevState, error: '지금은 매를 호출할 수 없습니다.' };
  }
  const playerOrig = getActivePlayer(prevState);
  if (playerOrig.leaderId !== 'falconer') {
    return { ok: false, state: prevState, error: '매사냥꾼 전용 능력입니다.' };
  }
  const level = playerOrig.leaderState?.eagleLevel ?? 0;
  if (level <= 0) {
    return { ok: false, state: prevState, error: '매가 아직 0단계입니다. 매 라운드 시작 시 전진합니다.' };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.leaderState ??= initLeaderState('falconer');
  const curLv = Math.min(4, player.leaderState!.eagleLevel ?? 0);
  player.leaderState!.eagleLevel = 0;
  player.leaderState!.eagleCalledThisRound = true;

  if (curLv === 1) {
    player.resources.coin += 1;
    addLog(state, player.index, '[매사냥꾼] 매 Lv.1 호출 → ⚡ 코인 +1', 'good');
  } else if (curLv === 2) {
    player.resources.tablet += 1;
    player.floatingTravel.push('plane');
    addLog(state, player.index, '[매사냥꾼] 매 Lv.2 호출 → ⚡ 석판 +1 · 비행기 +1', 'good');
  } else if (curLv === 3) {
    addLog(state, player.index, '[매사냥꾼] 매 Lv.3 호출 → 내 탐험가 발굴지 재활성화', 'good');
    enqueuePendingChoice(state, {
      kind: 'activate_site_free',
      allowedTiers: ['basic', 'level1', 'level2'],
      mustBeEmpty: false,
      onlyMyOccupied: true,
      times: 1,
      sourceLabel: '매 호출 (Lv.3)',
    });
  } else {
    addLog(state, player.index, '[매사냥꾼] 매 Lv.4 호출 → 빈 발굴지 무료 발굴!', 'vp');
    enqueuePendingChoice(state, {
      kind: 'activate_site_free',
      allowedTiers: ['basic', 'level1'],
      mustBeEmpty: true,
      times: 1,
      sourceLabel: '매 호출 (Lv.4)',
    });
  }
  return { ok: true, state };
}

/** 4. 신비주의자(Mystic) 의식 발동: 의식 공포 더미 2/3/4장 소모 */
export function executePerformMysticRitual(
  prevState: ArnakGameState,
  cost: 2 | 3 | 4,
): ActionResult {
  if (prevState.phase !== 'playing') {
    return { ok: false, state: prevState, error: '게임 진행 중이 아닙니다.' };
  }
  const playerOrig = getActivePlayer(prevState);
  if (playerOrig.leaderId !== 'mystic') {
    return { ok: false, state: prevState, error: '신비주의자 전용 능력입니다.' };
  }
  const pile = playerOrig.leaderState?.ritualFearPile ?? 0;
  if (pile < cost) {
    return { ok: false, state: prevState, error: `의식 공포 더미가 부족합니다 (보유 ${pile}장 / 필요 ${cost}장).` };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  player.leaderState ??= initLeaderState('mystic');
  player.leaderState!.ritualFearPile = (player.leaderState!.ritualFearPile ?? 0) - cost;

  if (cost === 2) {
    player.resources.coin += 1;
    player.resources.compass += 1;
    addLog(state, player.index, '[신비주의자] 의식(2장) 발동 → 코인 +1 · 나침반 +1', 'good');
  } else if (cost === 3) {
    addLog(state, player.index, '[신비주의자] 의식(3장) 발동 → 유물 -3 나침반 할인 구매', 'vp');
    enqueuePendingChoice(state, {
      kind: 'buy_with_discount',
      cardKind: 'artifact',
      discount: 3,
      includeDeckTop: true,
      sourceLabel: '신비주의자 의식 (3장)',
    });
  } else {
    addLog(state, player.index, '[신비주의자] 의식(4장) 발동 → 수호자 1마리 무료 극복!', 'vp');
    enqueuePendingChoice(state, {
      kind: 'overcome_guardian_free',
      requireUnoccupiedByOthers: false,
      sourceLabel: '신비주의자 의식 (4장)',
    });
  }
  return { ok: true, state };
}

/** 5. 탐험가(Explorer) 간식 재이동: 보드에 배치된 일꾼을 다른 빈 발굴지로 재이동 */
export function executeUseExplorerSnack(
  prevState: ArnakGameState,
  fromSlotId: string,
  toSlotId: string,
  payCardUids: string[] = [],
  coinsForPlanes = 0,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  const playerOrig = getActivePlayer(prevState);
  if (playerOrig.leaderId !== 'explorer') {
    return { ok: false, state: prevState, error: '탐험가 전용 능력입니다.' };
  }
  const snacks = playerOrig.leaderState?.snacksRemaining ?? 0;
  if (snacks <= 0) {
    return { ok: false, state: prevState, error: '이번 라운드 간식 토큰을 모두 사용했습니다.' };
  }
  const fromSite = prevState.boardSites[fromSlotId];
  const toSite = prevState.boardSites[toSlotId];
  if (!fromSite || !fromSite.occupants.includes(playerOrig.index)) {
    return { ok: false, state: prevState, error: '출발 발굴지에 내 탐험가가 없습니다.' };
  }
  if (!toSite || toSite.occupants.length >= (toSite.maxOccupants ?? 1)) {
    return { ok: false, state: prevState, error: '목적 발굴지가 비어 있지 않습니다.' };
  }
  if (playerOrig.leaderState?.visitedWithSnackSlotIds?.includes(toSlotId)) {
    return { ok: false, state: prevState, error: '이번 라운드 간식으로 이미 떠난 발굴지는 재방문할 수 없습니다.' };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const sFrom = state.boardSites[fromSlotId];
  const sTo = state.boardSites[toSlotId];

  // 미개척지 이동이면 탐험 비용 체크, 공개 발굴지면 보드별 이동 비용(3~4인 2슬롯/침수 포함) 체크
  const siteDef = sTo.siteDefId ? getResolvedSiteDef(state.boardId, sTo) : undefined;
  const meta = getSiteSlotMeta(state.boardId, toSlotId);
  const isFloodedBasic =
    isKutilCampaign(state) &&
    state.campaign?.chapterId === 4 &&
    getFloodedBasicSlots(state.campaign.floodLevel).includes(toSlotId);
  const maxOcc = sTo.tier === 'basic' ? (sTo.maxOccupants ?? 1) : 1;
  const isSecondBasicSlot = sTo.tier === 'basic' && sTo.occupants.length === 1 && maxOcc === 2;
  const travelCost: TravelIcon[] = isFloodedBasic
    ? ['ship']
    : isSecondBasicSlot
      ? ['boot', 'boot']
      : (meta?.travelCost ?? siteDef?.travelCost ?? ['boot']);
  const payRes = payTravelCost(state, player, travelCost, payCardUids, coinsForPlanes);
  if (!payRes.ok) return { ok: false, state: prevState, error: payRes.error ?? '이동 비용이 부족합니다.' };

  if (!sTo.siteDefId && meta) {
    if (player.resources.compass < meta.compassCost) {
      return { ok: false, state: prevState, error: `미개척지 발견에는 나침반 ${meta.compassCost}개가 필요합니다.` };
    }
    player.resources.compass -= meta.compassCost;
    const deck = meta.tier === 'level2' ? state.siteL2Deck : state.siteL1Deck;
    sTo.siteDefId = deck.shift() ?? null;
    if (state.guardianDeck.length > 0 && !sTo.guardianId) {
      sTo.guardianId = state.guardianDeck.shift() ?? null;
    }
    if (sTo.idolIds.length > 0) {
      const acquired = [...sTo.idolIds];
      sTo.idolIds = [];
      player.idolsOnBoard += acquired.length;
      for (const idolId of acquired) {
        applyIdolInstantBonus(state, player.index, idolId);
      }
    }
  }

  removeOneOccupant(sFrom, player.index);
  sTo.occupants.push(player.index);

  player.leaderState ??= initLeaderState('explorer');
  player.leaderState!.snacksRemaining = (player.leaderState!.snacksRemaining ?? 1) - 1;
  player.leaderState!.visitedWithSnackSlotIds ??= [];
  player.leaderState!.visitedWithSnackSlotIds.push(fromSlotId);
  state.mainActionUsedThisTurn = true;

  const rewardDef = sTo.siteDefId ? getResolvedSiteDef(state.boardId, sTo) : null;
  if (rewardDef) {
    grantResourceBundle(state, player.index, rewardDef.reward, `간식 재이동 (${rewardDef.nameKo})`, true);
  }
  addLog(
    state,
    player.index,
    `[탐험가 간식 재이동] [${rewardDef?.nameKo ?? toSlotId}] 발동! (남은 간식 ${player.leaderState!.snacksRemaining}개)`,
    'good',
  );
  return { ok: true, state };
}

/** 6. 교수(Professor) 개인 서고 유물 구매 + 즉시 무료 발동 */
export function executeBuyArchiveArtifact(
  prevState: ArnakGameState,
  archiveIdx: number,
): ActionResult {
  const err = ensureCanMainAction(prevState);
  if (err) return { ok: false, state: prevState, error: err };
  const playerOrig = getActivePlayer(prevState);
  if (playerOrig.leaderId !== 'professor') {
    return { ok: false, state: prevState, error: '교수 전용 능력입니다.' };
  }
  const target = playerOrig.leaderState?.archiveArtifacts?.[archiveIdx];
  if (!target) {
    return { ok: false, state: prevState, error: '서고에 해당 유물이 없습니다.' };
  }
  const def = ALL_CARD_DEFS[target.defId];
  if (!def || playerOrig.resources.compass < def.cost) {
    return { ok: false, state: prevState, error: `나침반이 부족합니다 (필요 ${def?.cost ?? 0}개).` };
  }

  const state = cloneArnakState(prevState);
  const player = getActivePlayer(state);
  const [bought] = player.leaderState!.archiveArtifacts!.splice(archiveIdx, 1);
  player.resources.compass -= def.cost;
  player.playArea.push(bought);
  state.mainActionUsedThisTurn = true;

  addLog(state, player.index, `[교수 서고] 유물 [${def.nameKo}] 구매 (${def.cost}나침반) · 무료 발동!`, 'vp');
  applyCardEffect(state, player.index, bought, def, true);
  return { ok: true, state };
}
