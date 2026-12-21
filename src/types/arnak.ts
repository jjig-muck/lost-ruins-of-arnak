// 〈아르낙의 잊혀진 유적〉 핵심 게임 타입 정의

export type TempleBoardId = 'bird' | 'snake';
export type GameMode = 'solo' | 'smart_ai' | 'hotseat' | 'campaign';
export type SmartAiDifficulty = 'novice' | 'easy' | 'normal' | 'expert' | 'master';
export type SmartAiPersona = 'researcher' | 'explorer' | 'collector';
export type KutilChapterId = 1 | 2 | 3 | 4;

export interface CampaignCarryOver {
  carriedItemDefIds: string[];
  rescuedAssistantDefId: string | null;
}

export interface CampaignChapterRecord {
  cleared: boolean;
  bestScore: number;
  achievementsDone: string[];
}

export interface CampaignProgress {
  unlockedChapter: KutilChapterId;
  records: Record<KutilChapterId, CampaignChapterRecord>;
  carryOver: CampaignCarryOver;
}

export interface CampaignStoryEvent {
  id: string;
  titleKo: string;
  bodyKo: string;
  rewardSummaryKo?: string;
}

export interface TunnelGuardianSlot {
  stage: 1 | 2 | 3;
  guardianId: string;
  cleared: boolean;
  rewardSummaryKo: string;
}

export interface CampaignState {
  chapterId: KutilChapterId;
  triggeredStoryTiers: number[]; // 이미 발동한 연구 트랙 스토리 마커 단계
  pendingStoryEvent: CampaignStoryEvent | null; // 화면에 띄울 스토리 팝업
  rescuedAssistantDefId: string | null; // 2챕터에서 구출한 조수 (계승용)
  supplyItemsCollected: number; // 2챕터 I단계 보급 도구 획득 수 (업적용)
  tunnelGuardians: TunnelGuardianSlot[]; // 3챕터 공포의 터널 3관문
  floodLevel: number; // 4챕터 밀물 수위 (0..4)
  campaignBonusVp: number; // 3챕터 터널 완주(+8), 4챕터 정상 구출(+10)
  /** 제2장 시작 상자 우상 1개 지급 여부 (구 세이브 자동 보정용) */
  startingIdolGranted?: boolean;
}
export type PlayerColor = 'blue' | 'red' | 'green' | 'yellow';

export type ResourceKey = 'coin' | 'compass' | 'tablet' | 'arrowhead' | 'jewel';
export type TravelIcon = 'boot' | 'ship' | 'car' | 'plane';

export type CardKind = 'starter' | 'fear' | 'item' | 'artifact';

export type CardEffectCode =
  | 'funding' // +1 코인
  | 'explore' // +1 나침반
  | 'fear' // 효과 없음 (이동 아이콘만 사용)
  | 'exile_compass' // 카드 1장 추방 + 1 나침반
  | 'activate_occupied_site' // 내 일꾼 있는 발굴지 재활성화 (II단계는 2나침반 지불)
  | 'discard_draw_exile' // 1장 버리고 1장 드로우 후 1장 추방
  | 'plane_dig_discount' // 비행기 할인(-1)으로 발굴(신규 시 나침반 -2)
  | 'compass_per_idol' // 보유 우상 1개당 나침반 1 (최대 3)
  | 'free_2_compass' // ⚡ 2나침반
  | 'activate_unoccupied_basic' // 비어 있는 기본 발굴지 발동
  | 'buy_artifact_3_discount' // 나침반 -3 할인으로 유물 구매 (덱 위 포함)
  | 'exile_self_plane_dig' // 자체 추방 후 비행기 할인 발굴(신규 시 나침반 -3)
  | 'free_2_coins_or_pass_3' // ⚡ 2코인 (또는 패스 시 3코인)
  | 'free_2_coins' // ⚡ 2코인 (사금 접시)
  | 'draw_1_ship_discount_dig' // 1드로우 후 배 할인(-1) 발굴
  | 'compass_to_jewel' // 나침반 1 -> 보석 1
  | 'draw_2' // 카드 2장 드로우
  | 'buy_item_3_discount' // 코인 -3 할인으로 도구 구매 (덱 위 포함)
  | 'compass_1_boot_dig' // 나침반 1 + 신발2 할인 발굴
  | 'discard_to_jewel' // 1장 버리고 보석 1
  | 'exile_2_compass' // 1장 추방 + 2나침반
  | 'compass_to_guardian' // 나침반 1 -> 수호자 1 극복
  | 'coin_and_compass_per_worker' // 코인 1 + 배치된 탐험가 수만큼 나침반
  | 'draw_1_coin_compass' // 1드로우 + 코인 1 + 나침반 1
  | 'exile_self_free_research' // 자체 추방 후 무료 연구 전진
  | 'activate_any_basic' // 임의의 기본 발굴지 1곳 발동
  | 'army_knife' // 3개(추방/코인/석판) 중 서로 다른 2개
  | 'free_coin_compass_or_pass_3' // ⚡ 코인1+나침반1 (또는 패스 시 3나침반)
  | 'exile_self_3_compass' // 자체 추방 후 3나침반
  | 'free_2_tablets' // ⚡ 석판 2개
  | 'exile_self_artifact_4_discount' // 자체 추방 후 나침반 -4 할인으로 유물 구매
  | 'discard_draw_2' // 1장 버리고 2장 드로우
  | 'compass_per_guardian' // 점유지 수호자+극복 수호자당 나침반 1 (최대 3)
  | 'exile_tablet' // 1장 추방 + 석판 1
  | 'free_coin_compass' // ⚡ 코인 1 + 나침반 1
  | 'activate_any_l1' // 임의의 I단계 발굴지 1곳 발동
  | 'draw_1_car_discount_dig' // 1드로우 후 차 할인(-1) 발굴
  | 'exile_self_gain_item' // 자체 추방 후 도구 1장 손으로 얻기
  | 'compass_to_tablet_arrowhead' // 나침반 1 -> 석판 1 + 화살촉 1
  | 'exile_self_overcome_guardian' // 자체 추방 후 비어있지 않은 상대 없는 수호자 극복
  | 'exile_self_draw_3' // 자체 추방 후 3드로우
  | 'coin_1_draw_bottom' // 코인 1 + 덱 맨 아래 카드 1장 드로우
  // 유물
  | 'art_relocate_l1_basic' // 내 일꾼 1명을 기본/I단계로 옮겨 발동
  | 'art_gain_item_top' // 무료 도구 1장 얻어 덱 맨 위에
  | 'art_draw_1_coin' // 1드로우 + 코인 1
  | 'art_draw_1_exile' // 1드로우 + 1추방
  | 'art_draw_2_bottom_keep_1' // 덱 아래 2장 보고 1장 유지, 1장 버림
  | 'art_use_gold_supply_assistant' // 공급처 조수 1명의 골드 효과 실행
  | 'art_2_tablets_or_pass_jewel' // 석판 2 (또는 패스 시 보석 1)
  | 'art_fear_4_coins' // 공포 1 + 코인 4
  | 'art_return_idol_placeholder' // 개인 보드 우상 1개 복귀 (연구/점수용)
  | 'art_research_discount' // 화살촉 1 또는 석판 2 할인으로 연구
  | 'art_recall_worker_plane' // 일꾼 1명 회수 + 이번 라운드 모든 이동 비행기 취급
  | 'art_exile_2_coins' // 1장 추방 + 코인 2
  | 'art_upgrade_3_coins' // 자원 업그레이드(석판->화살->보석) + 코인 3
  | 'art_fear_jewel' // 공포 1 + 보석 1
  | 'art_exile_activate_basic' // 1장 추방 + 빈 기본 발굴지 발동
  | 'art_overcome_guardian' // 수호자 1 극복
  | 'art_exile_arrowhead' // 1장 추방 + 화살촉 1
  | 'art_free_basic_twice' // 기본 발굴지 무료 배치 후 2회 발동
  | 'art_pay_compass_l2_stack' // 나침반 1 지불 후 II단계 더미 맨 위 발동
  | 'art_discard_refresh_2_asst' // 1버림 + 조수 최대 2명 재준비 (신성한 북)
  | 'art_2_coins_silver_supply_assistant' // 코인 2 + 공급처 조수 실버 효과
  | 'art_fear_coin_3_tablets' // 공포 1 + 코인 1 + 석판 3
  | 'art_move_guardian_activate' // 수호자 없는 비어있는 곳으로 내 탐험가 이동 + 발동
  | 'art_relocate_basic' // 내 일꾼을 기본 발굴지로 옮겨 발동
  | 'art_exchange_assistant' // 내 조수를 공급처 같은 레벨 조수와 교체 및 준비
  | 'art_exile_market_item_gain_exiled' // 시장 맨 우측 도구 추방 + 추방 더미 도구 얻기
  | 'art_research_jewel_discount' // 보석 1 할인으로 연구
  | 'art_draw_1' // 카드 1장 드로우
  | 'art_l1_stack_top' // I단계 발굴지 더미 맨 위 발동
  | 'art_pay_coin_2_basic' // 코인 1 지불 후 서로 다른 기본 발굴지 2곳 발동
  | 'art_no_fear_round' // 이번 라운드 수호자 공포 면제
  | 'art_upgrade_2_coins' // 자원 업그레이드 + 코인 2
  | 'art_fear_2_arrowheads' // 공포 1 + 화살촉 2
  | 'art_refresh_assistant' // 소진된 조수 1명 재준비 (의식용 딸랑이)
  | 'art_draw_3_keep_1_top_1'; // 3장 보고 1장 손에, 1장 덱 맨위, 나머지 버림

export interface ArnakCardDef {
  id: string; // 예: item-1, artifact-1, starter-funding, fear
  kind: CardKind;
  nameEn: string;
  nameKo: string;
  imagePath: string;
  cost: number; // 도구는 코인, 유물은 나침반
  vp: number;
  travel: TravelIcon[];
  isFreeAction: boolean; // ⚡ 표시 여부
  effectCode: CardEffectCode;
  effectTextKo: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
}

export interface ResourceBundle {
  coin?: number;
  compass?: number;
  tablet?: number;
  arrowhead?: number;
  jewel?: number;
  fear?: number;
  draw?: number;
  exile?: number;
  upgrade?: number;
  discardForReward?: ResourceBundle;
  choiceCompass2OrFreeItem?: boolean;
  refreshAssistant?: number;
  hireAssistant?: boolean;
  upgradeAssistant?: boolean;
}

export interface SiteDef {
  id: string;
  tier: 'basic' | 'level1' | 'level2';
  nameKo: string;
  imagePath?: string; // basic은 보드 인쇄, L6/L10은 실물 PNG
  travelCost: TravelIcon[];
  reward: ResourceBundle;
}

export interface GuardianDef {
  id: string;
  nameKo: string;
  imagePath: string;
  overcomeCost: {
    travel?: TravelIcon[];
    resources?: Partial<Record<ResourceKey, number>>;
    discard?: number;
    exile?: number;
  };
  boonTextKo: string;
  boonType: 'free_exile_draw' | 'free_upgrade' | 'free_exile' | 'travel_plane' | 'travel_ship' | 'travel_car' | 'travel_boot';
}

export interface AssistantDef {
  id: string;
  nameKo: string;
  silverImagePath: string;
  goldImagePath: string;
  isFreeAction: boolean;
  silverTextKo: string;
  goldTextKo: string;
}

export interface IdolDef {
  id: string;
  imagePath: string;
  nameKo: string;
  bonus: 'coin' | 'compass' | 'tablet' | 'exile' | 'upgrade' | 'refresh_assistant';
  textKo: string;
}

export interface ResearchBonusDef {
  id: string;
  imagePath: string;
  reward: ResourceBundle;
  textKo: string;
}

export type TempleVariantId =
  | 'vp11_abc'
  | 'vp6_ab'
  | 'vp6_bc'
  | 'vp2_a'
  | 'vp2_b'
  | 'vp2_c';

export interface ResearchSpaceDef {
  fromSpaces: number[];
  twoPlayerTokens: number;
  threePlayerTokens?: number;
  fourPlayerTokens?: number;
  faceDown?: boolean;
}

export interface ResearchTierDef {
  tier: number;
  costs: Array<Partial<Record<ResourceKey, number>> & { idol?: number }>;
  spaces?: ResearchSpaceDef[];
  glassVp: number;
  glassReward: ResourceBundle;
  glassTextKo: string;
  bookVp: number;
  bookReward: ResourceBundle & {
    hireAssistant?: boolean;
    upgradeAssistant?: boolean;
    refreshAssistant?: number;
    freeArtifact?: boolean;
    freeGuardian?: boolean;
    activateLevel1?: boolean;
  };
  bookTextKo: string;
}

export interface BoardSlotSiteState {
  slotId: string; // 예: basic-1..5, l1-1..8, l2-1..4
  tier: 'basic' | 'level1' | 'level2';
  siteDefId: string | null; // basic은 고정, 미개척지는 null -> 탐험 시 공개
  guardianId: string | null; // 현재 놓인 수호자
  idolIds: string[]; // 미발견 시 우상 보유 목록 (I단계 1개, II단계 2개)
  bonusItemCard?: CardInstance | null; // 캠페인 2장 I단계 보급 도구 카드
  occupants: number[]; // 플레이어 인덱스 목록 (기본 캠프는 3~4인 개방 시 최대 2명)
  /** 기본 캠프 최대 동시 점유 인원 (2인/차단=1, 3~4인 개방=2 · 2번째 입장은 신발 2개) */
  maxOccupants?: number;
}

export interface RivalTileDef {
  id: string;
  difficulty: 'green' | 'red' | 'purple';
  kind: 'base' | 'dig' | 'research' | 'guardian' | 'exile_item' | 'exile_artifact';
  imagePath: string;
  titleKo: string;
  descKo: string;
  resource?: ResourceKey;
}

export type PendingChoice =
  | {
      kind: 'exile_from_hand_or_play';
      count: number;
      sourceLabel: string;
      excludeCardUid?: string;
      thenReward?: ResourceBundle;
      thenPendingChoice?: PendingChoice;
    }
  | {
      kind: 'discard_from_hand';
      count: number;
      sourceLabel: string;
      optional?: boolean;
      thenReward?: ResourceBundle;
      thenPendingChoice?: PendingChoice;
    }
  | {
      kind: 'upgrade_resource';
      count: number;
      sourceLabel: string;
    }
  | {
      kind: 'hire_assistant';
      isFree?: boolean;
      fromSnakeTrack?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'upgrade_assistant';
      sourceLabel: string;
    }
  | {
      kind: 'choose_idol_slot';
      idolDefId: string;
    }
  | {
      kind: 'activate_site_free';
      allowedTiers: Array<'basic' | 'level1' | 'level2'>;
      mustBeEmpty: boolean;
      times?: number;
      excludedSlotIds?: string[];
      onlyMyOccupied?: boolean;
      placeWorkerFree?: boolean;
      mandatory?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'buy_with_discount';
      cardKind: 'item' | 'artifact';
      discount: number;
      includeDeckTop: boolean;
      toHand?: boolean;
      toDeckTop?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'overcome_guardian_free';
      requireUnoccupiedByOthers: boolean;
      requireMyOccupied?: boolean;
      mandatory?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'relocate_worker';
      allowedTiers: Array<'basic' | 'level1' | 'level2'>;
      mustBeEmpty: boolean;
      noGuardian?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'recall_worker';
      sourceLabel: string;
    }
  | {
      kind: 'pick_card_from_list';
      cards: CardInstance[];
      keepCount: number;
      topDeckCount: number;
      discardRest: boolean;
      step?: 'keep' | 'top_deck';
      sourceLabel: string;
    }
  | {
      kind: 'research_with_discount';
      discountOptions: Array<Partial<Record<ResourceKey, number>>>;
      freeBookOnly?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'use_supply_assistant';
      gold: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'exchange_assistant';
      sourceLabel: string;
    }
  | {
      kind: 'pick_exiled_item';
      sourceLabel: string;
    }
  | {
      kind: 'choose_binary_option';
      titleKo: string;
      options: Array<{ id: string; labelKo: string }>;
      sourceLabel: string;
    }
  | {
      kind: 'army_knife_pick';
      remaining: number;
      chosen: Array<'exile' | 'coin' | 'compass' | 'tablet'>;
      excludeCardUid?: string;
      sourceLabel: string;
    }
  | {
      kind: 'refresh_assistant';
      count: number;
      sourceLabel: string;
    }
  | {
      kind: 'pay_boot_for_arrowhead';
      sourceLabel: string;
    }
  | {
      kind: 'move_guardian_and_activate';
      sourceLabel: string;
    }
  | {
      kind: 'keep_cards_on_pass';
      forcedPass?: boolean;
      sourceLabel: string;
    };

export interface PlayerState {
  index: number;
  name: string;
  color: PlayerColor;
  isAi?: boolean;
  aiPersona?: SmartAiPersona;
  aiDifficulty?: SmartAiDifficulty;
  resources: Record<ResourceKey, number>;
  workersTotal: number;
  workersAvailable: number;
  glassTier: number; // 0..8
  glassSpace?: number; // 현재 단계에서 위치한 칸 인덱스
  bookTier: number; // 0..7
  bookSpace?: number; // 현재 단계에서 위치한 칸 인덱스
  templeReachOrder: number | null; // 23/21/20/19점 인덱스 (0..3)
  templeTiles: Array<{ vp: 2 | 6 | 11; imagePath: string }>;
  deck: CardInstance[];
  hand: CardInstance[];
  playArea: CardInstance[];
  discard: CardInstance[];
  exiledCount: number;
  assistants: Array<{ defId: string; gold: boolean; exhausted: boolean }>;
  idolsOnBoard: number; // 개인 보드에 남아 있는 우상 (각 +3VP)
  idolSlotsUsed: boolean[]; // 4칸 보너스 사용 여부
  overcomeGuardians: Array<{ defId: string; boonUsed: boolean }>;
  allTravelPlaneThisRound: boolean;
  noFearThisRound: boolean;
  floatingTravel: TravelIcon[];
  passed: boolean;
}

export interface RivalState {
  active: boolean;
  difficulty: number; // 0..5 (빨강 타일 수)
  deck: RivalTileDef[];
  revealed: RivalTileDef[];
  workersAvailable: number;
  lastPlacedSiteId: string | null;
  glassTier: number;
  glassSpace?: number;
  bookTier: number;
  templeReachOrder: number | null;
  templeTilesCount: number;
  bonusVp?: number; // 캠페인 2장 11점 사원 타일 선점 등 고정 가산점
  sitesCount: number;
  guardiansCount: number;
  idolsCount: number;
  exiledItemsCount: number;
  exiledArtifactsCount: number;
  exiledCardsVp?: number; // 시장에서 견제(추방)한 도구·유물 카드의 실제 인쇄 VP 합
  idolTypes?: string[]; // 획득한 우상 보너스 유형 목록 (고유 3점 / 중복 2점 계산용)
  assistantsCount: number;
  objectives: Array<{ id: string; imagePath: string; titleKo: string; vp: number }>;
}

export interface ActionLog {
  id: string;
  round: number;
  actorName: string;
  actorColor: string;
  message: string;
  tone: 'info' | 'good' | 'warn' | 'vp' | 'rival';
}

export interface ArnakGameState {
  id: string;
  boardId: TempleBoardId;
  mode: GameMode;
  round: number; // 1..5
  startPlayerIndex: number;
  currentTurnIndex: number;
  turnOrder: number[];
  mainActionUsedThisTurn: boolean;
  players: PlayerState[];
  rival: RivalState;
  market: Array<CardInstance | null>; // 0..1=유물, 2..5=도구 (달 지팡이 위치에 따라 변동, 기본 0..1 유물, 2..5 도구)
  itemDeck: CardInstance[];
  artifactDeck: CardInstance[];
  exilePile: CardInstance[];
  siteL1Deck: string[];
  siteL2Deck: string[];
  guardianDeck: string[];
  idolDeck: string[];
  assistantStacks: Array<string[]>; // 3더미
  snakeTrackAssistants?: string[]; // 뱀 사원 4단계 구출 조수 더미 (2인 기준 2명)
  researchBonusSlots: Array<{
    tier: number;
    slotIndex: number;
    tokenId: string | null;
    faceDown?: boolean;
  }>;
  templeStacks: Record<TempleVariantId, number>;
  templeSupply: { vp11: number; vp6: number; vp2: number };
  boardSites: Record<string, BoardSlotSiteState>;
  pendingChoice: PendingChoice | null;
  pendingChoiceQueue?: PendingChoice[];
  pendingDigDiscount: {
    travelDiscount: TravelIcon[];
    compassDiscount: number;
    sourceLabel: string;
  } | null;
  campaign: CampaignState | null;
  smartAiDifficulty?: SmartAiDifficulty;
  phase: 'playing' | 'round_end' | 'game_over';
  logs: ActionLog[];
  seed: number;
}
