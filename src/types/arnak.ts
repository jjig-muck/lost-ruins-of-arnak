// 〈아르낙의 잊혀진 유적〉 핵심 게임 타입 정의

export type TempleBoardId =
  | 'bird'
  | 'snake'
  | 'monkey'
  | 'lizard'
  | 'tree'
  | 'waterfall'
  | 'owl'
  | 'spider';
export type LeaderId =
  | 'none'
  | 'captain'
  | 'falconer'
  | 'baroness'
  | 'mystic'
  | 'explorer'
  | 'professor'
  | 'journalist'
  | 'mechanic';

export type IdolBonusKind =
  | 'coin_jewel'
  | 'arrowhead'
  | 'tablets'
  | 'coin_compass'
  | 'draw'
  | 'leader_blue'
  | 'leader_blue_alt';

export interface ExpansionConfig {
  expeditionLeaders: boolean; // 탐험대장 확장 (리더 6명·카드 53장·조수 3·수호자 5·유적지 8·우상 4)
  redMoonStaff: boolean; // 빨간 달 지팡이 (라운드 종료 시 양쪽 2장씩 추방)
  missingExpedition?: boolean; // 2단계 예정 (실종된 탐험대)
  twistedPaths?: boolean; // 3단계 예정 (모험의 궤 / 뒤틀린 길)
}

export interface LeaderState {
  // 선장
  specialistWorkerUsed?: boolean;
  // 매사냥꾼 (매 트랙 0..4, 매 라운드 시작 +1, 호출 시 보상 후 0으로 리셋)
  eagleLevel?: number;
  eagleCalledThisRound?: boolean;
  // 남작부인
  specialDeliveryAvailable?: boolean;
  specialDeliveryUsedThisRound?: boolean;
  incomeCollectedRounds?: number[];
  // 신비주의자
  ritualFearPile?: number;
  whispersAppliedRound?: number;
  // 탐험가
  snacksTotal?: number;
  snacksRemaining?: number;
  visitedWithSnackSlotIds?: string[];
  // 교수
  archiveArtifacts?: CardInstance[];
  suitcaseBonusCollectedRounds?: number[];
  // 기자 (Journalist — 실종된 탐험대)
  articlesWritten?: number;
  articlesRemaining?: number;
  newspaperTierUnlocked?: number;
  newspaperSlotsFilled?: boolean[]; // 신문판 4칸 선택 배치 여부
  // 정비공 (Mechanic — 실종된 탐험대)
  wheelAngle?: 0 | 1 | 2 | 3; // 0=배, 1=나침반, 2=차, 3=코인
  wheelRotatedThisRound?: boolean;
  wheelBonusUsedThisRound?: boolean;
  cogTokens?: number; // 획득한 황금 톱니 토큰 수
  unplacedCogs?: number; // 원판에 아직 꽂지 않은 미배치 황금 톱니 수
  wheelCogSlots?: boolean[]; // 4개 각도 칸별 황금 톱니 장착 여부
  cogBonusCollectedRounds?: number[];
}

export type GameMode = 'solo' | 'smart_ai' | 'hotseat' | 'campaign';
export type SmartAiDifficulty = 'novice' | 'easy' | 'normal' | 'expert' | 'master';
export type SmartAiPersona = 'researcher' | 'explorer' | 'collector';
export type CampaignSeries = 'kutil' | 'missing_expedition';
export type KutilChapterId = 1 | 2 | 3 | 4;
export type MeChapterId = 1 | 2 | 3 | 4 | 5 | 6;
export type CampaignChapterId = KutilChapterId | MeChapterId;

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
  meUnlockedChapter?: MeChapterId;
  meRecords?: Record<MeChapterId, CampaignChapterRecord>;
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
  series?: CampaignSeries; // 생략 시 'kutil' (기존 세이브 호환)
  chapterId: KutilChapterId;
  meChapterId?: MeChapterId; // series === 'missing_expedition'일 때 1..6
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
  | 'art_draw_3_keep_1_top_1' // 3장 보고 1장 손에, 1장 덱 맨위, 나머지 버림
  // === 탐험대장 확장 (Expedition Leaders) 도구 18장 ===
  | 'el_little_monkey' // ⚡ 코인2 + 시장 도구 1장 추방(선택)
  | 'el_goat' // 드로우1 + 신발1 할인 발굴
  | 'el_sieve' // 코인1 + 최대 2회 (1드로우 후 1버림)
  | 'el_shovel' // 나침반-2 할인으로 유물 구매 후 즉시 추방(효과 해결 후)
  | 'el_parachute' // 나침반1 OR 자체 추방 후 차2 할인 발굴
  | 'el_iron_rations' // 조수 재준비 OR (코인1 + 수호자 극복1 — 내 점유지)
  | 'el_landing_net' // ⚡ 코인2 + 이번 라운드 도구 구매 시 덱 맨위 선택 가능
  | 'el_hand_lens' // 돋보기 2/4/7단계 도달에 따라 1/2/3개 선택 (드로우1/코인1/석판1)
  | 'el_crowbar' // 시장 카드 1장 추방 & 리필 + 할인(도구 코인1 / 유물 나침반1)
  | 'el_first_aid_kit' // 덱 위 최대 4장 확인: 최대 2장 추방 또는 1장 손에
  | 'el_fountain_pen' // ⚡ 코인1 + 석판1
  | 'el_coffee' // 나침반1 + 조수 재준비1
  | 'el_tool_box' // 시장 도구 카드 1장의 효과 복사
  | 'el_cat' // 코인1 + 내/점유 기본 발굴지 발동
  | 'el_airship' // ⚡ 나침반2
  | 'el_hammock' // I단계 내 탐험가를 기본 발굴지로 옮겨 발동
  | 'el_army_belt' // (1추방코인1/1드로우/조수재준비) 중 서로 다른 2개
  | 'el_camera' // 내 탐험가가 있는 줄의 I단계 발굴지 1곳 발동
  // === 탐험대장 확장 유물 11장 ===
  | 'el_cape_of_dawn' // 플레이 영역에 다른 카드 없으면 2드로우, 아니면 코인3
  | 'el_friendship_medallion' // 서로 다른 조수 고용+업그레이드(또는 업그레이드+고용)
  | 'el_guardians_lute' // 1드로우 + 조수 재준비(내 수호자 있으면 추가?)
  | 'el_cursed_idol' // 공포1 + 개인 보드 우상 슬롯 보너스 1개 실행
  | 'el_guardians_fang' // 내 점유지 수호자 1 극복 + 코인1 + 보석1
  | 'el_rod_of_division' // 2드로우 + 뽑은 카드 1장 버려 1추방+코인1 가능
  | 'el_divine_riders' // 이번 라운드 수호자 축복을 업그레이드+화살촉으로 취급 (즉시 사용 가능)
  | 'el_pedestal' // 우상 슬롯의 우상 1개 제거 → 코인3
  | 'el_one_eyed_statue' // 보석1 → 석판2 + 화살촉2
  | 'el_pathfinders_hat' // 기본 발굴지 내 탐험가를 다른 기본 발굴지로 이동 + 발동
  | 'el_ruby_candleholder' // (1추방 + 코인1) OR 손에서 자체 추방 시 보석1
  // === 탐험대장 6명 시작 카드 24장 ===
  | 'el_start_falconry' // ⚡ 나침반1 OR ⚡ 매 전진1
  | 'el_start_tracking' // ⚡ 나침반1 (이번 턴 신규 발굴 시 수호자 선택)
  | 'el_start_animal_bond' // 극복 수호자 수: 0+ 코인1 / 1+ 추방 / 3+ 코인1+매 전진
  | 'el_start_scouting' // ⚡ 나침반1 (신규 발굴 시 2장 중 1장 선택)
  | 'el_start_hike' // ⚡ 나침반1 OR 간식으로 기본 캠프 무료 발동
  | 'el_start_cartography' // ⚡ 코인1 OR 간식으로 석판1+연구/보너스 선택
  | 'el_start_arnakology' // ⚡ 나침반1 + 서고 유물과 시장 유물 교체 가능
  | 'el_start_preservation' // ⚡ 나침반1 OR ⚡ 자원 업그레이드1
  | 'el_start_linguistics' // 서고 유물 수: 0+ 코인1 / 1+ 나침반1 / 2+ 나침반1+석판1
  | 'el_start_divine_guidance' // ⚡ 나침반1 OR ⚡ 1추방 OR 자체 추방 의식
  | 'el_start_blindsight' // ⚡ 나침반1 OR 자체 추방 의식
  | 'el_start_wordly_goods' // ⚡ 코인1 OR ⚡ 1드로우 OR 자체 추방 의식
  | 'el_start_meditation' // ⚡ 코인1 OR ⚡ 1추방 OR 자체 추방 의식
  | 'el_start_research_notes' // ⚡ 나침반1 OR 코인2 → 보석1
  | 'el_start_resourcefulness' // 보유 도구 수: 0+ 코인1 / 1+ 나침반1 / 3+ 조수 재준비
  | 'el_start_special_delivery' // ⚡ 특급 배달 (도구 구매 시 손으로)
  | 'el_start_connections' // ⚡ 코인1 + 시장 가장 왼쪽 도구 추방 가능
  | 'el_start_piloting' // ⚡ 나침반1 OR 코인1 → 비행기2
  | 'el_start_transmission' // 배치된 일꾼 수: 1+ 코인1 / 2+ 나침반1 / 3 석판1
  | 'el_start_hidden_fear' // 추방 시 공포1 + 나침반1 (-2VP)
  // === 실종된 탐험대 (Missing Expedition) 시작 카드 8장 ===
  | 'me_start_auto_mechanics' // ⚡ 톱니바퀴 회전 (황금)
  | 'me_start_marine_mechanics' // ⚡ 톱니바퀴 회전 (황금)
  | 'me_start_tinkering' // 황금 톱니 수: 1+ ⚡코인1 / 2+ ⚡실버 회전 / 3+ ⚡황금 회전
  | 'me_start_teamwork' // ⚡ 실버 회전 OR (조수 3명 이상 시 자체 추방 → 황금 톱니+1)
  | 'me_start_investigation' // ⚡ 나침반1 (+ 비행기 1 지불 시 특종 기사 작성)
  | 'me_start_reporting' // 기사 수: 0+ ⚡코인1 / 2+ ⚡석판1 / 5+ ⚡코인1+석판1
  | 'me_start_interview' // ⚡ 코인1 (+ 공급처 조수 1명 더미 맨 아래로)
  // === 실종된 탐험대 도구 21장 ===
  | 'me_cursed_coin' // 코인2 + 플레이 영역 공포 1장 손으로 회수 가능
  | 'me_well_bucket' // 1드로우 후 덱 맨 위
  | 'me_confused_compass' // 기본 캠프 무료 배치 후 I단계 더미 맨 아래 발동
  | 'me_improvised_weapon' // 2추방 OR 자체 추방 → 화살촉1
  | 'me_thoughtful_gift' // 자체 추방 + 1버림 → 도구 1장 손에
  | 'me_soda_pop' // 자체 추방 → 나침반1 + 시장/덱 카드 1장 드로우
  | 'me_dinghy' // ⚡ 나침반1 (+ 배 발굴지에 일꾼 있으면 나침반+1)
  | 'me_map_to_temple' // 자체 추방 → 1드로우(덱 맨 위) + 나침반2
  | 'me_calming_extract' // 1버림 + 1추방 OR 자체 추방 → 수호자 1 극복
  | 'me_notes_on_guardians' // 점유 수호자 + 극복 수호자당 석판1 (최대 3)
  | 'me_flare_gun' // ⚡ 자체 추방 → 1추방 + 나침반1 + 비행기1
  | 'me_radio_transceiver' // 공급처 조수 1명 실버 발동 후 더미 맨 아래로
  | 'me_kutils_diary' // 노트북 1/3/5단계에 따라 1/2/3개 (드로우1/추방1/나침반1)
  | 'me_motorcycle' // ⚡ 나침반1 (+ 차 발굴지에 일꾼 있으면 나침반+1)
  | 'me_saddle' // (1버림+1추방) OR (내 수호자 이동 → 나침반3)
  | 'me_wicker_cart' // 극복 수호자 1/2/3+에 따라 1/2/3/4개 (수호자 이동/추방/코인/나침반)
  | 'me_spectacles' // 나침반1 + 석판1 (+ 이번 라운드 추방 더미 유물 구매 가능)
  | 'me_repaired_plane' // 배치된 일꾼 1명 회수
  | 'me_miners_helmet' // ⚡ 코인1 + 나침반1 (+ 이번 라운드 발굴지 공포 효과 무시)
  | 'me_jewelers_loupe' // 돋보기 위에 보석 1 놓기 (다음 돋보기 연구 시 획득)
  | 'me_walking_stick' // 신발 할인 기본 캠프 배치 + 옆 기본 캠프 발동
  // === 실종된 탐험대 유물 13장 ===
  | 'me_owl_idol' // 석판3 OR 우상 슬롯 수만큼 자원 업그레이드
  | 'me_tale_of_origin' // 보석1 (+ 이번 라운드 수호자 축복을 ⚡석판1로 취급 가능)
  | 'me_mantle_of_dusk' // 손패 0장이면 2드로우, 아니면 보석1
  | 'me_dark_statuette' // 덱 전체 확인: 공포 모두 회수, 최대 2장 손에, 나머지 버림
  | 'me_sacred_branch' // 수호자 비용 중 이동당 나침반1, 버림당 드로우1 획득
  | 'me_magnetic_ore' // 화살촉1 + 최대 3회 (코인1 → 나침반1)
  | 'me_guardians_blessing' // 미사용 축복 있으면 보석1, 없으면 화살촉1+축복1 재준비
  | 'me_stone_calendar' // 기본 캠프 발동 + 패스 시 다음 라운드 +1장 드로우
  | 'me_stone_feather' // 노트북 위에 드로우1+석판1 보관 (다음 노트북 연구 시 획득)
  | 'me_scepter_of_karkal' // 화살촉1 OR 손에서 자체 추방 시 유물 무료 획득
  | 'me_guardian_hatchling' // 나침반2 OR 수호자 있는 I단계 발굴지 발동
  | 'me_gong_of_awakening' // 코인2 OR 손에서 사용 시 수호자 축복 최대 3개 재준비
  | 'me_peculiar_egg' // 효과 없음 OR 손에서 자체 추방 시 코인1 + 수호자 극복
  // === 프로모 1·2 카드 4장 ===
  | 'promo_saxophone' // 공급처 조수 최대 3명의 실버 효과 사용
  | 'promo_rat' // 기본 캠프에 배치된 내 일꾼 1명 회수
  | 'promo_soothsayers_runes' // 덱에서 카드 1장 선택해 효과 복사 후 덱 맨 위
  | 'promo_alicorn'; // 코인1 지불 → 수호자 극복 (축복 없음)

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
  coinForReward?: { coin: number; reward: ResourceBundle };
  choiceCompass2OrFreeItem?: boolean;
  refreshAssistant?: number;
  hireAssistant?: boolean;
  upgradeAssistant?: boolean;
  freeBasicSite?: boolean; // 기본 캠프 무료 발동
  freeL1Site?: boolean; // I단계 발굴지 무료 발동
  freeGuardian?: boolean; // 수호자 1마리 무료 극복
  freeArtifact?: boolean; // 시장 유물 무료 획득
  discountItem?: number; // 도구 할인 구매 (코인 할인액)
  discountArtifact?: number; // 유물 할인 구매 (나침반 할인액)
  refreshAssistants?: number; // 조수 N명 재준비
  refreshGuardianBoon?: number; // 이미 사용한 수호자 축복 N개 재준비
  choiceCoinOrCompass?: boolean; // 코인 +1 또는 나침반 +1 택1
  freeIdolBonus?: boolean; // 우상 슬롯 보너스 1회 무료 발동
  gainTrackIdol?: boolean; // 트랙 우상 1개 획득 (2/3/4 우상 더미)
  useSupplyAssistantSilver?: boolean; // 공급처 조수 1명 실버 효과 무료 발동
  useSupplyAssistantGold?: boolean; // 공급처 조수 1명 골드 효과 무료 발동
  encounterTier?: 1 | 2 | 3 | 4 | 5; // 〈실종된 탐험대〉 조우 카드 1~5구슬 덱 발동
  darkTablet?: number; // 거미 사원 어둠의 석판 획득 (+1 석판 취급, 종료 시 -1VP)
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
  boonType:
    | 'free_exile_draw'
    | 'free_upgrade'
    | 'free_exile'
    | 'travel_plane'
    | 'travel_ship'
    | 'travel_car'
    | 'travel_boot'
    | 'coin_and_boot'
    | 'discard_for_2_tablets'
    | 'discard_for_arrowhead'
    | 'boot_to_2_planes'
    | 'free_draw'
    | 'boot_to_arrowhead'
    | 'free_compass'
    | 'free_coin';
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
  bonus:
    | 'coin'
    | 'compass'
    | 'tablet'
    | 'exile'
    | 'upgrade'
    | 'refresh_assistant'
    | 'draw'
    | 'fear_2_tablets'
    | 'fear_arrowhead'
    | 'coin_or_compass'
    | 'overcome_guardian'
    | 'tablet_2vp';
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
  /** 특정 마커 전용 칸인 경우 허용 트랙 지정 (예: 원숭이·폭포 사원 좌측 유물/유적지=glass, 우측 2칸=book) */
  allowedTracks?: Array<'glass' | 'book'>;
}

export interface ResearchCostOption {
  coin?: number;
  compass?: number;
  tablet?: number;
  arrowhead?: number;
  jewel?: number;
  idol?: number;
  travel?: TravelIcon[];
  discard?: number;
  exile?: number;
  fear?: number;
  spendGuardianBoon?: number; // 미사용 수호자 축복을 발동하지 않고 뒤집어 소모 (5VP 유지)
}

export interface ResearchTierDef {
  tier: number;
  costs: ResearchCostOption[];
  spaces?: ResearchSpaceDef[];
  /** 단일 합류 칸에 복수 비용 띠가 있을 때 비용 인덱스별 진입 가능한 이전 층 spaceIdx 목록 */
  costFromSpaces?: number[][];
  /** 비용 인덱스별 도착하는 현재 층 spaceIdx (생략 시 spaces.length === 1 ? 0 : costIndex) */
  costTargetSpaces?: number[];
  /** 비용 인덱스별 허용 트랙 (생략 시 targetSpace.allowedTracks 또는 양쪽 허용) */
  costAllowedTracks?: Array<Array<'glass' | 'book'>>;
  glassVp: number;
  glassReward: ResourceBundle;
  glassTextKo: string;
  bookVp: number;
  bookReward: ResourceBundle & {
    hireAssistant?: boolean;
    upgradeAssistant?: boolean;
    refreshAssistant?: number;
    refreshAssistants?: number;
    freeArtifact?: boolean;
    freeGuardian?: boolean;
    freeBasicSite?: boolean;
    freeL1Site?: boolean;
    discountItem?: number;
    discountArtifact?: number;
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
      excludeAssistantDefId?: string;
      sourceLabel: string;
    }
  | {
      kind: 'activate_site_free';
      allowedTiers: Array<'basic' | 'level1' | 'level2'>;
      mustBeEmpty: boolean;
      mustBeOccupied?: boolean;
      allowedSlotIds?: string[];
      times?: number;
      excludedSlotIds?: string[];
      onlyMyOccupied?: boolean;
      placeWorkerFree?: boolean;
      insteadActivateL1Bottom?: boolean;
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
      exileAfterResolve?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'overcome_guardian_free';
      requireUnoccupiedByOthers: boolean;
      requireMyOccupied?: boolean;
      mandatory?: boolean;
      noBoon?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'relocate_worker';
      fromAllowedTiers?: Array<'basic' | 'level1' | 'level2'>;
      allowedTiers: Array<'basic' | 'level1' | 'level2'>;
      mustBeEmpty: boolean;
      noGuardian?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'recall_worker';
      allowedTiers?: Array<'basic' | 'level1' | 'level2'>;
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
      moveToBottom?: boolean;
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
      sourceCardUid?: string;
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
      thenTravel?: TravelIcon[];
      rewardLabelKo?: string;
    }
  | {
      kind: 'move_guardian_and_activate';
      rewardOverride?: ResourceBundle;
      sourceLabel: string;
    }
  | {
      kind: 'keep_cards_on_pass';
      forcedPass?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'monkey_artifact_free';
      sourceLabel: string;
    }
  | {
      kind: 'el_leader_choice';
      leaderId: LeaderId;
      mode:
        | 'falconer_eagle'
        | 'mystic_ritual'
        | 'explorer_snack'
        | 'captain_specialist'
        | 'professor_archive';
      sourceLabel: string;
    }
  | {
      kind: 'el_exile_market_card';
      kindFilter?: 'item' | 'artifact';
      optional?: boolean;
      sourceLabel: string;
    }
  | {
      kind: 'el_use_market_item_effect';
      sourceLabel: string;
    }
  | {
      kind: 'el_use_idol_effect_card';
      sourceLabel: string;
    }
  | {
      kind: 'el_pick_first_aid';
      cards: CardInstance[];
      sourceLabel: string;
    }
  | {
      kind: 'el_army_belt_pick';
      remaining: number;
      chosen: Array<'exile_coin' | 'draw' | 'refresh'>;
      excludeCardUid?: string;
      sourceLabel: string;
    }
  | {
      kind: 'el_hand_lens_pick';
      remaining: number;
      chosen: Array<'draw' | 'coin' | 'tablet'>;
      sourceLabel: string;
    }
  | {
      kind: 'el_swap_archive_artifact';
      sourceLabel: string;
    }
  | {
      kind: 'el_sieve_step';
      remainingSteps: number;
      sourceLabel: string;
    }
  | {
      kind: 'spider_altar_choice';
      altarId: number;
      sourceLabel: string;
    }
  | {
      kind: 'tree_pedestal_pick';
      tier: 3 | 5;
      sourceLabel: string;
    }
  | {
      kind: 'promo_copy_deck_card';
      sourceLabel: string;
    };

export interface PlayerState {
  index: number;
  name: string;
  color: PlayerColor;
  leaderId?: LeaderId;
  leaderState?: LeaderState;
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
  idolBonusVp?: number; // 우상 자체 인쇄 추가 점수 (ME 2VP 석판 우상 등)
  idolSlotsUsed: boolean[]; // 4칸 보너스 사용 여부
  overcomeGuardians: Array<{ defId: string; boonUsed: boolean; noBoon?: boolean }>;
  allTravelPlaneThisRound: boolean;
  noFearThisRound: boolean;
  putBoughtItemOnTopThisRound?: boolean;
  divineRidersThisRound?: boolean;
  ignoreFearSiteEffectsThisRound?: boolean;
  buyExiledArtifactsThisRound?: boolean;
  guardianBoonAsTabletThisRound?: boolean;
  extraPassDrawNextRound?: boolean;
  jewelersLoupeStored?: number;
  stoneFeatherStored?: number;
  darkTablets?: number; // 거미 사원 어둠의 석판 보유 수
  owlNestVp?: number; // 부엉이 사원 둥지 퍼즐 획득 점수
  spiderAltarVp?: number; // 거미 사원 제단 보너스 점수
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
    basicOnly?: boolean;
    adjacentBasicAfter?: boolean;
    sourceLabel: string;
  } | null;
  campaign: CampaignState | null;
  smartAiDifficulty?: SmartAiDifficulty;
  expansions?: ExpansionConfig;
  monkeyTrackArtifact?: CardInstance | null;
  monkeyTrackArtifactClaimedBy?: number[];
  lizardTrackGuardianId?: string | null;
  lizardTrackGuardianRevealed?: boolean;
  lizardTrackIdolId?: string | null;
  treeTrackIdols?: Array<string | null>;
  waterfallSiteDefId?: string | null;
  spiderTrackIdolId?: string | null;
  spiderAltarClaims?: Record<number, number[]>;
  spiderAltars?: Array<{
    id: number;
    vp: number;
    triggerTier: number;
    artifact: CardInstance | null;
    claimedBy: number[];
  }>;
  owlNestClaims?: Record<string, number>;
  treePedestalsUsed?: { tier3: boolean[]; tier5: boolean[] };
  phase: 'playing' | 'round_end' | 'game_over';
  logs: ActionLog[];
  seed: number;
}
