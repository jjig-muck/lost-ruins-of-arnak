import type {
  ArnakCardDef,
  AssistantDef,
  GuardianDef,
  IdolDef,
  LeaderId,
  ResourceBundle,
  SiteDef,
} from '../types/arnak';
import { EL_LEADER_DEFS, type LeaderDef } from './expansionElData';

/** 〈실종된 탐험대〉 신규 탐험대장 2명 메타 (LeaderDef 공통 규격) */
export const ME_LEADER_DEFS: LeaderDef[] = [
  {
    id: 'journalist',
    nameKo: '기자',
    nameEn: 'The Journalist',
    difficultyStars: 3,
    taglineKo: '특종 기사 작성 · 신문 보너스 · 우상 5슬롯',
    abilitySummaryKo:
      '비행기 이동 아이콘으로 특종 기사를 작성해 신문판 보너스를 열고, 공급처 조수를 순환시켜 유리한 타이밍에 고용합니다. (우상 슬롯 점수: 2+3+4+0+0 = 9VP)',
    imagePath: 'expansions/me/leaders/journalist.png',
    workersTotal: 2,
    startResources: { coin: 2, compass: 0 },
    starterDeckIds: ['me-2005', 'me-2006', 'me-2007', 'me-2008', 'fear', 'fear'],
    accentColor: '#38bdf8',
  },
  {
    id: 'mechanic',
    nameKo: '정비공',
    nameEn: 'The Mechanic',
    difficultyStars: 3,
    taglineKo: '회전 톱니바퀴 · 황금 톱니 3개 · 무료 자원/이동',
    abilitySummaryKo:
      '매 라운드 회전하는 톱니바퀴 원판으로 배·나침반·차·코인 무료 보상을 얻고, 1/3/5라운드 황금 톱니 보너스로 엔진을 가속합니다.',
    imagePath: 'expansions/me/leaders/mechanic.png',
    workersTotal: 2,
    startResources: { coin: 2, compass: 0 },
    starterDeckIds: ['me-2001', 'me-2002', 'me-2003', 'me-2004', 'fear', 'fear'],
    accentColor: '#f59e0b',
  },
];

/** 전체 탐험대장 8명 (탐험대장 6 + 실종된 탐험대 2) */
export const ALL_LEADER_DEFS: LeaderDef[] = [...EL_LEADER_DEFS, ...ME_LEADER_DEFS];

export const ALL_LEADER_MAP: Partial<Record<Exclude<LeaderId, 'none'>, LeaderDef>> =
  Object.fromEntries(ALL_LEADER_DEFS.map((l) => [l.id, l]));

/** 〈실종된 탐험대〉 도구 카드 21장 (실물 me_items_1/2.jpg 1:1 판독) */
export const ME_ITEM_CARDS: ArnakCardDef[] = [
  {
    id: 'me-2101',
    kind: 'item',
    nameEn: 'Cursed Coin',
    nameKo: '저주받은 동전',
    imagePath: 'expansions/me/cards/me-card-2101.jpg',
    cost: 1,
    vp: 1,
    travel: ['ship'],
    isFreeAction: false,
    effectCode: 'me_cursed_coin',
    effectTextKo: '코인 2개. 선택: 플레이 영역의 공포 카드 1장을 손으로 회수합니다.',
  },
  {
    id: 'me-2102',
    kind: 'item',
    nameEn: 'Well Bucket',
    nameKo: '우물 두레박',
    imagePath: 'expansions/me/cards/me-card-2102.jpg',
    cost: 1,
    vp: 1,
    travel: ['ship'],
    isFreeAction: false,
    effectCode: 'me_well_bucket',
    effectTextKo: '카드 1장을 드로우해 덱 맨 위로 올립니다.',
  },
  {
    id: 'me-2103',
    kind: 'item',
    nameEn: 'Confused Compass',
    nameKo: '고장 난 나침반',
    imagePath: 'expansions/me/cards/me-card-2103.jpg',
    cost: 1,
    vp: 1,
    travel: ['car', 'car'],
    isFreeAction: false,
    effectCode: 'me_confused_compass',
    effectTextKo: '기본 캠프에 무료 배치하고 대신 I단계 더미 맨 아래 유적지를 발동합니다.',
  },
  {
    id: 'me-2104',
    kind: 'item',
    nameEn: 'Improvised Weapon',
    nameKo: '급조된 무기',
    imagePath: 'expansions/me/cards/me-card-2104.jpg',
    cost: 1,
    vp: 1,
    travel: ['car'],
    isFreeAction: false,
    effectCode: 'me_improvised_weapon',
    effectTextKo: '카드 최대 2장 추방 OR 자체 추방하고 화살촉 1개를 얻습니다.',
  },
  {
    id: 'me-2105',
    kind: 'item',
    nameEn: 'Thoughtful Gift',
    nameKo: '사려 깊은 선물',
    imagePath: 'expansions/me/cards/me-card-2105.jpg',
    cost: 1,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_thoughtful_gift',
    effectTextKo: '자체 추방 및 손패 1장 버리기 → 도구 1장을 손으로 얻습니다.',
  },
  {
    id: 'me-2106',
    kind: 'item',
    nameEn: 'Soda Pop',
    nameKo: '탄산음료',
    imagePath: 'expansions/me/cards/me-card-2106.jpg',
    cost: 1,
    vp: 1,
    travel: ['ship', 'ship'],
    isFreeAction: false,
    effectCode: 'me_soda_pop',
    effectTextKo: '자체 추방 → 나침반 1개 + 덱 맨 아래 카드 1장을 드로우합니다.',
  },
  {
    id: 'me-2107',
    kind: 'item',
    nameEn: 'Dinghy',
    nameKo: '고무보트',
    imagePath: 'expansions/me/cards/me-card-2107.jpg',
    cost: 2,
    vp: 2,
    travel: ['ship', 'ship'],
    isFreeAction: true,
    effectCode: 'me_dinghy',
    effectTextKo: '⚡ 나침반 1개. 배(⛵) 비용 발굴지에 일꾼이 있으면 나침반 +1.',
  },
  {
    id: 'me-2108',
    kind: 'item',
    nameEn: 'Map to the Temple',
    nameKo: '사원 지도',
    imagePath: 'expansions/me/cards/me-card-2108.jpg',
    cost: 2,
    vp: 1,
    travel: ['ship'],
    isFreeAction: false,
    effectCode: 'me_map_to_temple',
    effectTextKo: '자체 추방 → 카드 1장 드로우 + 나침반 2개.',
  },
  {
    id: 'me-2109',
    kind: 'item',
    nameEn: 'Calming Extract',
    nameKo: '진정 추출물',
    imagePath: 'expansions/me/cards/me-card-2109.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_calming_extract',
    effectTextKo: '(손패 1장 버리기 + 1장 추방) OR 자체 추방 → 수호자 1마리 무료 극복.',
  },
  {
    id: 'me-2110',
    kind: 'item',
    nameEn: 'Notes on Guardians',
    nameKo: '수호자 연구 노트',
    imagePath: 'expansions/me/cards/me-card-2110.jpg',
    cost: 2,
    vp: 1,
    travel: ['car'],
    isFreeAction: false,
    effectCode: 'me_notes_on_guardians',
    effectTextKo: '점유지 수호자 + 극복 수호자 수만큼 석판 획득 (최대 3개).',
  },
  {
    id: 'me-2111',
    kind: 'item',
    nameEn: 'Flare Gun',
    nameKo: '신호탄 총',
    imagePath: 'expansions/me/cards/me-card-2111.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane', 'car'],
    isFreeAction: true,
    effectCode: 'me_flare_gun',
    effectTextKo: '⚡ 자체 추방 → 카드 1장 추방 + 나침반 1개 + 비행기 이동 아이콘 1.',
  },
  {
    id: 'me-2112',
    kind: 'item',
    nameEn: 'Radio Transceiver',
    nameKo: '무선 송수신기',
    imagePath: 'expansions/me/cards/me-card-2112.jpg',
    cost: 2,
    vp: 1,
    travel: ['ship'],
    isFreeAction: false,
    effectCode: 'me_radio_transceiver',
    effectTextKo: '공급처 조수 1명의 실버 효과를 발동한 뒤 더미 맨 아래로 보냅니다.',
  },
  {
    id: 'me-2113',
    kind: 'item',
    nameEn: "Prof. Kutil's Diary",
    nameKo: '쿠틸 교수의 일기',
    imagePath: 'expansions/me/cards/me-card-2113.jpg',
    cost: 2,
    vp: 1,
    travel: ['ship'],
    isFreeAction: false,
    effectCode: 'me_kutils_diary',
    effectTextKo: '노트북 1/3/5단계 도달에 따라 1/2/3개 획득 (드로우1 / 추방1 / 나침반1).',
  },
  {
    id: 'me-2114',
    kind: 'item',
    nameEn: 'Motorcycle',
    nameKo: '오토바이',
    imagePath: 'expansions/me/cards/me-card-2114.jpg',
    cost: 2,
    vp: 2,
    travel: ['car', 'car'],
    isFreeAction: true,
    effectCode: 'me_motorcycle',
    effectTextKo: '⚡ 나침반 1개. 차(🚙) 비용 발굴지에 일꾼이 있으면 나침반 +1.',
  },
  {
    id: 'me-2115',
    kind: 'item',
    nameEn: 'Saddle',
    nameKo: '안장',
    imagePath: 'expansions/me/cards/me-card-2115.jpg',
    cost: 3,
    vp: 2,
    travel: ['car'],
    isFreeAction: false,
    effectCode: 'me_saddle',
    effectTextKo: '(1버림 + 1추방) OR (내 수호자 이동 → 나침반 3개).',
  },
  {
    id: 'me-2116',
    kind: 'item',
    nameEn: 'Wicker Cart',
    nameKo: '버드나무 수레',
    imagePath: 'expansions/me/cards/me-card-2116.jpg',
    cost: 3,
    vp: 1,
    travel: ['car', 'car'],
    isFreeAction: false,
    effectCode: 'me_wicker_cart',
    effectTextKo: '극복 수호자 1/2/3+마리에 따라 1/2/3/4개 획득 (수호자 이동/추방/코인/나침반).',
  },
  {
    id: 'me-2117',
    kind: 'item',
    nameEn: 'Spectacles',
    nameKo: '안경',
    imagePath: 'expansions/me/cards/me-card-2117.jpg',
    cost: 3,
    vp: 2,
    travel: ['ship', 'ship'],
    isFreeAction: false,
    effectCode: 'me_spectacles',
    effectTextKo: '나침반 1개 + 석판 1개. 이번 라운드 추방 더미에서 유물을 구매할 수 있습니다.',
  },
  {
    id: 'me-2118',
    kind: 'item',
    nameEn: 'Repaired Plane',
    nameKo: '수리된 비행기',
    imagePath: 'expansions/me/cards/me-card-2118.jpg',
    cost: 3,
    vp: 2,
    travel: ['plane', 'plane'],
    isFreeAction: false,
    effectCode: 'me_repaired_plane',
    effectTextKo: '보드에 배치된 내 일꾼 1명을 회수합니다.',
  },
  {
    id: 'me-2119',
    kind: 'item',
    nameEn: "Miner's Helmet",
    nameKo: '광부의 안전모',
    imagePath: 'expansions/me/cards/me-card-2119.jpg',
    cost: 3,
    vp: 3,
    travel: ['car'],
    isFreeAction: true,
    effectCode: 'me_miners_helmet',
    effectTextKo: '⚡ 코인 1개 + 나침반 1개. 이번 라운드 발굴지 효과의 공포 카드를 무시합니다.',
  },
  {
    id: 'me-2120',
    kind: 'item',
    nameEn: "Jeweler's Loupe",
    nameKo: '보석 감정 확대경',
    imagePath: 'expansions/me/cards/me-card-2120.jpg',
    cost: 3,
    vp: 1,
    travel: ['car'],
    isFreeAction: false,
    effectCode: 'me_jewelers_loupe',
    effectTextKo: '돋보기 위에 보석 1개를 저장합니다. 다음 돋보기 연구 시 획득합니다.',
  },
  {
    id: 'me-2121',
    kind: 'item',
    nameEn: 'Walking Stick',
    nameKo: '지팡이',
    imagePath: 'expansions/me/cards/me-card-2121.jpg',
    cost: 3,
    vp: 1,
    travel: ['boot', 'boot'],
    isFreeAction: false,
    effectCode: 'me_walking_stick',
    effectTextKo: '신발 1 할인으로 기본 캠프에 배치하고 인접한 기본 캠프 1곳을 추가 발동합니다.',
  },
];

/** 〈실종된 탐험대〉 유물 카드 13장 (실물 me_artifacts.jpg 1:1 판독) */
export const ME_ARTIFACT_CARDS: ArnakCardDef[] = [
  {
    id: 'me-2201',
    kind: 'artifact',
    nameEn: 'Owl Idol',
    nameKo: '부엉이 우상',
    imagePath: 'expansions/me/cards/me-card-2201.jpg',
    cost: 3,
    vp: 2,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_owl_idol',
    effectTextKo: '석판 3개 OR 우상이 채워진 개인 슬롯 수만큼 자원 업그레이드.',
  },
  {
    id: 'me-2202',
    kind: 'artifact',
    nameEn: 'Tale of the Origin',
    nameKo: '기원의 이야기',
    imagePath: 'expansions/me/cards/me-card-2202.jpg',
    cost: 3,
    vp: 2,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_tale_of_origin',
    effectTextKo: '보석 1개. 이번 라운드 수호자 축복을 ⚡ 석판 1개로 사용할 수 있습니다.',
  },
  {
    id: 'me-2203',
    kind: 'artifact',
    nameEn: 'Mantle of Dusk',
    nameKo: '황혼의 망토',
    imagePath: 'expansions/me/cards/me-card-2203.jpg',
    cost: 3,
    vp: 2,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_mantle_of_dusk',
    effectTextKo: '손패가 0장이면 카드 2장 드로우, 아니면 보석 1개를 획득합니다.',
  },
  {
    id: 'me-2204',
    kind: 'artifact',
    nameEn: 'Dark Statuette',
    nameKo: '어둠의 소상',
    imagePath: 'expansions/me/cards/me-card-2204.jpg',
    cost: 3,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_dark_statuette',
    effectTextKo: '덱 전체 확인: 공포 카드는 모두 버리고, 최대 2장을 손으로 가져옵니다.',
  },
  {
    id: 'me-2205',
    kind: 'artifact',
    nameEn: 'Sacred Branch',
    nameKo: '신성한 나뭇가지',
    imagePath: 'expansions/me/cards/me-card-2205.jpg',
    cost: 3,
    vp: 2,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_sacred_branch',
    effectTextKo: '수호자 1마리의 비용 중 이동 아이콘당 나침반+1, 버림당 드로우+1을 얻습니다.',
  },
  {
    id: 'me-2206',
    kind: 'artifact',
    nameEn: 'Magnetic Ore',
    nameKo: '자철석 광석',
    imagePath: 'expansions/me/cards/me-card-2206.jpg',
    cost: 3,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_magnetic_ore',
    effectTextKo: '화살촉 1개 + 최대 3회까지 코인 1개를 나침반 1개로 교환합니다.',
  },
  {
    id: 'me-2207',
    kind: 'artifact',
    nameEn: "Guardian's Blessing",
    nameKo: '수호자의 가호',
    imagePath: 'expansions/me/cards/me-card-2207.jpg',
    cost: 3,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_guardians_blessing',
    effectTextKo: '미사용 축복이 있으면 보석 1개, 없으면 화살촉 1개 + 축복 1개 재준비.',
  },
  {
    id: 'me-2208',
    kind: 'artifact',
    nameEn: 'Stone Calendar',
    nameKo: '돌 달력',
    imagePath: 'expansions/me/cards/me-card-2208.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_stone_calendar',
    effectTextKo: '기본 캠프 1곳을 발동합니다. 선택: 즉시 패스하면 다음 라운드 +1장 드로우.',
  },
  {
    id: 'me-2209',
    kind: 'artifact',
    nameEn: 'Stone Feather',
    nameKo: '돌 깃털',
    imagePath: 'expansions/me/cards/me-card-2209.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_stone_feather',
    effectTextKo: '노트북 위에 드로우1+석판1 보상을 보관합니다. 다음 노트북 연구 시 획득합니다.',
  },
  {
    id: 'me-2210',
    kind: 'artifact',
    nameEn: 'Scepter of Kar-Kal',
    nameKo: '카르-칼의 홀',
    imagePath: 'expansions/me/cards/me-card-2210.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_scepter_of_karkal',
    effectTextKo: '화살촉 1개 OR 손에서 사용 시 자체 추방하고 무료 유물을 얻습니다.',
  },
  {
    id: 'me-2211',
    kind: 'artifact',
    nameEn: 'Guardian Hatchling',
    nameKo: '아기 수호자',
    imagePath: 'expansions/me/cards/me-card-2211.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_guardian_hatchling',
    effectTextKo: '나침반 2개 OR 수호자가 있는 I단계 발굴지 1곳을 발동합니다.',
  },
  {
    id: 'me-2212',
    kind: 'artifact',
    nameEn: 'Gong of Awakening',
    nameKo: '각성의 징',
    imagePath: 'expansions/me/cards/me-card-2212.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_gong_of_awakening',
    effectTextKo: '코인 2개 OR 손에서 사용 시 수호자 축복을 최대 3개 재준비합니다.',
  },
  {
    id: 'me-2213',
    kind: 'artifact',
    nameEn: 'Peculiar Egg',
    nameKo: '기묘한 알',
    imagePath: 'expansions/me/cards/me-card-2213.jpg',
    cost: 1,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'me_peculiar_egg',
    effectTextKo: '효과 없음 OR 손에서 사용 시 자체 추방하고 코인 1개 + 수호자 1마리 극복.',
  },
];

/** 〈실종된 탐험대〉 신규 리더 전용 시작 카드 8장 (실물 me_starters.jpg 1:1 판독) */
export const ME_STARTER_CARDS: ArnakCardDef[] = [
  // 정비공 (Mechanic)
  {
    id: 'me-2001',
    kind: 'starter',
    nameEn: 'Auto Mechanics',
    nameKo: '자동차 정비',
    imagePath: 'expansions/me/cards/me-card-2001.jpg',
    cost: 0,
    vp: 0,
    travel: ['car'],
    isFreeAction: true,
    effectCode: 'me_start_auto_mechanics',
    effectTextKo: '⚡ 황금 톱니바퀴 회전 (보상 획득 후 90° 회전).',
  },
  {
    id: 'me-2002',
    kind: 'starter',
    nameEn: 'Marine Mechanics',
    nameKo: '선박 정비',
    imagePath: 'expansions/me/cards/me-card-2002.jpg',
    cost: 0,
    vp: 0,
    travel: ['ship'],
    isFreeAction: true,
    effectCode: 'me_start_marine_mechanics',
    effectTextKo: '⚡ 황금 톱니바퀴 회전 (보상 획득 후 90° 회전).',
  },
  {
    id: 'me-2003',
    kind: 'starter',
    nameEn: 'Tinkering',
    nameKo: '수리 작업',
    imagePath: 'expansions/me/cards/me-card-2003.jpg',
    cost: 0,
    vp: 0,
    travel: ['boot'],
    isFreeAction: true,
    effectCode: 'me_start_tinkering',
    effectTextKo: '황금 톱니 수: 1+ ⚡코인1 / 2+ ⚡톱니 회전(실버) / 3+ ⚡황금 톱니 회전.',
  },
  {
    id: 'me-2004',
    kind: 'starter',
    nameEn: 'Teamwork',
    nameKo: '협동 작업',
    imagePath: 'expansions/me/cards/me-card-2004.jpg',
    cost: 0,
    vp: 0,
    travel: ['boot'],
    isFreeAction: true,
    effectCode: 'me_start_teamwork',
    effectTextKo: '⚡ 실버 톱니 회전 OR 조수 3명 보유 시 자체 추방 → 황금 톱니 +1.',
  },
  // 기자 (Journalist)
  {
    id: 'me-2005',
    kind: 'starter',
    nameEn: 'Exploration',
    nameKo: '탐험 준비 (기자)',
    imagePath: 'expansions/me/cards/me-card-2005.jpg',
    cost: 0,
    vp: 0,
    travel: ['car'],
    isFreeAction: true,
    effectCode: 'explore',
    effectTextKo: '⚡ 나침반 1개를 획득합니다.',
  },
  {
    id: 'me-2006',
    kind: 'starter',
    nameEn: 'Investigation',
    nameKo: '취재 조사',
    imagePath: 'expansions/me/cards/me-card-2006.jpg',
    cost: 0,
    vp: 0,
    travel: ['ship'],
    isFreeAction: true,
    effectCode: 'me_start_investigation',
    effectTextKo: '⚡ 나침반 1개. 선택: 비행기 1을 지불해 특종 기사를 작성합니다.',
  },
  {
    id: 'me-2007',
    kind: 'starter',
    nameEn: 'Reporting',
    nameKo: '기사 보도',
    imagePath: 'expansions/me/cards/me-card-2007.jpg',
    cost: 0,
    vp: 0,
    travel: ['car'],
    isFreeAction: true,
    effectCode: 'me_start_reporting',
    effectTextKo: '작성 기사 수: 0+ ⚡코인1 / 2+ ⚡석판1 / 5+ ⚡코인1 + 석판1.',
  },
  {
    id: 'me-2008',
    kind: 'starter',
    nameEn: 'Interview',
    nameKo: '현장 인터뷰',
    imagePath: 'expansions/me/cards/me-card-2008.jpg',
    cost: 0,
    vp: 0,
    travel: ['ship'],
    isFreeAction: true,
    effectCode: 'me_start_interview',
    effectTextKo: '⚡ 코인 1개. 선택: 공급처 조수 1명을 더미 맨 아래로 보냅니다.',
  },
];

/** 〈프로모 1·2〉 카드 4장 (실물 promo_cards.jpg 1:1 판독) */
export const PROMO_CARDS: ArnakCardDef[] = [
  {
    id: 'promo-9101',
    kind: 'item',
    nameEn: 'Saxophone',
    nameKo: '색소폰 (프로모)',
    imagePath: 'expansions/me/cards/promo-card-9101.jpg',
    cost: 4,
    vp: 2,
    travel: ['ship', 'car'],
    isFreeAction: false,
    effectCode: 'promo_saxophone',
    effectTextKo: '공급처에 있는 조수 최대 3명의 실버 효과를 사용합니다.',
  },
  {
    id: 'promo-9102',
    kind: 'item',
    nameEn: 'Rat',
    nameKo: '생쥐 (프로모)',
    imagePath: 'expansions/me/cards/promo-card-9102.jpg',
    cost: 1,
    vp: 1,
    travel: ['car', 'ship'],
    isFreeAction: false,
    effectCode: 'promo_rat',
    effectTextKo: '기본 캠프에 배치된 내 일꾼 1명을 회수합니다.',
  },
  {
    id: 'promo-9201',
    kind: 'artifact',
    nameEn: "Soothsayer's Runes",
    nameKo: '예언자의 룬석 (프로모)',
    imagePath: 'expansions/me/cards/promo-card-9201.jpg',
    cost: 3,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'promo_soothsayers_runes',
    effectTextKo: '내 덱에서 카드 1장을 골라 효과를 복사하고 덱 맨 위에 놓습니다.',
  },
  {
    id: 'promo-9202',
    kind: 'artifact',
    nameEn: 'Alicorn',
    nameKo: '유니콘의 뿔 (프로모)',
    imagePath: 'expansions/me/cards/promo-card-9202.jpg',
    cost: 2,
    vp: 1,
    travel: ['plane'],
    isFreeAction: false,
    effectCode: 'promo_alicorn',
    effectTextKo: '코인 1개를 지불해 수호자 1마리를 무료 극복합니다 (축복 없음).',
  },
];

export const ALL_ME_CARDS: ArnakCardDef[] = [
  ...ME_STARTER_CARDS,
  ...ME_ITEM_CARDS,
  ...ME_ARTIFACT_CARDS,
  ...PROMO_CARDS,
];

/** 〈실종된 탐험대〉 조수 4종 (실물 me_assistants.jpg 1:1 판독) */
export const ME_ASSISTANTS: AssistantDef[] = [
  {
    id: 'me-asst-1',
    nameKo: '측량 기사',
    silverImagePath: 'expansions/me/assistants/CardCustom-51ad0d-silver.jpg',
    goldImagePath: 'expansions/me/assistants/CardCustom-51ad0d-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 석판 1개 또는 자동차 이동 아이콘 1',
    goldTextKo: '⚡ 나침반 1개 + 자동차 이동 아이콘 1',
  },
  {
    id: 'me-asst-2',
    nameKo: '호랑이 조련사',
    silverImagePath: 'expansions/me/assistants/CardCustom-8e4638-silver.jpg',
    goldImagePath: 'expansions/me/assistants/CardCustom-8e4638-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1개',
    goldTextKo: '⚡ 코인 1개 + 수호자 이동 1',
  },
  {
    id: 'me-asst-3',
    nameKo: '노련한 항해사',
    silverImagePath: 'expansions/me/assistants/CardCustom-b22096-silver.jpg',
    goldImagePath: 'expansions/me/assistants/CardCustom-b22096-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 자원 업그레이드 1 또는 배 이동 아이콘 1',
    goldTextKo: '⚡ 나침반 1개 + 배 이동 아이콘 1',
  },
  {
    id: 'me-asst-4',
    nameKo: '강철 인부',
    silverImagePath: 'expansions/me/assistants/CardCustom-edfd74-silver.jpg',
    goldImagePath: 'expansions/me/assistants/CardCustom-edfd74-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 카드 1장 추방',
    goldTextKo: '⚡ 카드 1장 드로우',
  },
];

/** 〈실종된 탐험대〉 수호자 3종 (실물 me_guardians.jpg 1:1 판독) */
export const ME_GUARDIANS: GuardianDef[] = [
  {
    id: 'me-guard-1',
    nameKo: '흑요석 퓨마',
    imagePath: 'expansions/me/guardians/CardCustom-28dfe8.png',
    overcomeCost: { resources: { arrowhead: 2 } },
    boonType: 'free_draw',
    boonTextKo: '⚡ 카드 1장 드로우',
  },
  {
    id: 'me-guard-2',
    nameKo: '깃털 랩터',
    imagePath: 'expansions/me/guardians/CardCustom-736863.png',
    overcomeCost: { discard: 1, resources: { compass: 2 } },
    boonType: 'boot_to_arrowhead',
    boonTextKo: '⚡ 신발 1 → 화살촉 1개',
  },
  {
    id: 'me-guard-3',
    nameKo: '화염 익룡',
    imagePath: 'expansions/me/guardians/CardCustom-8fd9db.png',
    overcomeCost: { travel: ['plane'], resources: { tablet: 2 } },
    boonType: 'free_compass',
    boonTextKo: '⚡ 나침반 1개',
  },
];

/** 〈실종된 탐험대〉 조우 카드 정의 (1~5구슬 발굴지 실물 대응) */
export interface MeEncounterCardDef {
  id: string;
  titleKo: string;
  leftLabelKo: string;
  leftReward: ResourceBundle;
  rightLabelKo: string;
  rightReward: ResourceBundle;
}

/** 1~5구슬별 2지선다 조우 카드 덱 (일반전에서도 발굴지 조우 아이콘 발동) */
export const ME_ENCOUNTER_DECKS: Record<1 | 2 | 3 | 4 | 5, MeEncounterCardDef[]> = {
  1: [
    {
      id: 'enc-1-1',
      titleKo: '버려진 야영지',
      leftLabelKo: '코인 +1 획득',
      leftReward: { coin: 1 },
      rightLabelKo: '카드 1장 추방',
      rightReward: { exile: 1 },
    },
    {
      id: 'enc-1-2',
      titleKo: '부서진 비문',
      leftLabelKo: '석판 +1 획득',
      leftReward: { tablet: 1 },
      rightLabelKo: '코인 +1 획득',
      rightReward: { coin: 1 },
    },
    {
      id: 'enc-1-3',
      titleKo: '강가의 수첩',
      leftLabelKo: '카드 1장 드로우',
      leftReward: { draw: 1 },
      rightLabelKo: '자원 1단계 업그레이드',
      rightReward: { upgrade: 1 },
    },
  ],
  2: [
    {
      id: 'enc-2-1',
      titleKo: '이끼 낀 석실',
      leftLabelKo: '카드 1장 추방',
      leftReward: { exile: 1 },
      rightLabelKo: '석판 +1 획득',
      rightReward: { tablet: 1 },
    },
    {
      id: 'enc-2-2',
      titleKo: '숨겨진 제단 틈',
      leftLabelKo: '자원 1단계 업그레이드',
      leftReward: { upgrade: 1 },
      rightLabelKo: '코인 +1 획득',
      rightReward: { coin: 1 },
    },
    {
      id: 'enc-2-3',
      titleKo: '탐험대의 신호',
      leftLabelKo: '조수 1명 재준비',
      leftReward: { refreshAssistant: 1 },
      rightLabelKo: '나침반 +1 획득',
      rightReward: { compass: 1 },
    },
  ],
  3: [
    {
      id: 'enc-3-1',
      titleKo: '붉은 봉인의 제단',
      leftLabelKo: '화살촉 +1 획득',
      leftReward: { arrowhead: 1 },
      rightLabelKo: '나침반 +2 획득',
      rightReward: { compass: 2 },
    },
    {
      id: 'enc-3-2',
      titleKo: '저주받은 보석함',
      leftLabelKo: '공포 1장 + 보석 1개',
      leftReward: { fear: 1, jewel: 1 },
      rightLabelKo: '석판 +1 + 코인 +1',
      rightReward: { tablet: 1, coin: 1 },
    },
    {
      id: 'enc-3-3',
      titleKo: '고대 전사의 기록',
      leftLabelKo: '자원 1단계 업그레이드',
      leftReward: { upgrade: 1 },
      rightLabelKo: '카드 1장 드로우',
      rightReward: { draw: 1 },
    },
  ],
  4: [
    {
      id: 'enc-4-1',
      titleKo: '폭포 뒤 비밀 통로',
      leftLabelKo: '나침반 +1 + 코인 +1',
      leftReward: { compass: 1, coin: 1 },
      rightLabelKo: '석판 +2 획득',
      rightReward: { tablet: 2 },
    },
    {
      id: 'enc-4-2',
      titleKo: '물안개 속 유물',
      leftLabelKo: '카드 1장 드로우',
      leftReward: { draw: 1 },
      rightLabelKo: '카드 1장 추방',
      rightReward: { exile: 1 },
    },
    {
      id: 'enc-4-3',
      titleKo: '떠밀려 온 장비 상자',
      leftLabelKo: '도구 -2 코인 할인 구매',
      leftReward: { discountItem: 2 },
      rightLabelKo: '자원 1단계 업그레이드',
      rightReward: { upgrade: 1 },
    },
  ],
  5: [
    {
      id: 'enc-5-1',
      titleKo: '협곡의 고대 무기고',
      leftLabelKo: '화살촉 +2 획득',
      leftReward: { arrowhead: 2 },
      rightLabelKo: '유물 -3 나침반 할인 구매',
      rightReward: { discountArtifact: 3 },
    },
    {
      id: 'enc-5-2',
      titleKo: '실종된 동료의 캠프',
      leftLabelKo: '조수 1명 업그레이드',
      leftReward: { upgradeAssistant: true },
      rightLabelKo: '카드 2장 드로우',
      rightReward: { draw: 2 },
    },
    {
      id: 'enc-5-3',
      titleKo: '검은 협곡의 파수꾼',
      leftLabelKo: '수호자 1마리 무료 극복',
      leftReward: { freeGuardian: true },
      rightLabelKo: '나침반 +2 + 석판 +1',
      rightReward: { compass: 2, tablet: 1 },
    },
  ],
};

/** 〈실종된 탐험대〉 I단계 4곳 + II단계 1곳 (실물 PNG 1:1 판독 · 조우 카드 1~5구슬 대응) */
export const ME_SITES_L1: SiteDef[] = [
  {
    id: 'me-site-l1-1',
    tier: 'level1',
    nameKo: '석판의 제단',
    imagePath: 'expansions/me/sites/l1-CardCustom-1eee42.png',
    travelCost: ['car'],
    reward: { tablet: 1, encounterTier: 3 },
  },
  {
    id: 'me-site-l1-2',
    tier: 'level1',
    nameKo: '원형 석굴',
    imagePath: 'expansions/me/sites/l1-CardCustom-653368.png',
    travelCost: ['ship'],
    reward: { coin: 1, compass: 1, encounterTier: 2 },
  },
  {
    id: 'me-site-l1-3',
    tier: 'level1',
    nameKo: '폭포 석성',
    imagePath: 'expansions/me/sites/l1-CardCustom-95e021.png',
    travelCost: ['ship'],
    reward: { arrowhead: 1, encounterTier: 4 },
  },
  {
    id: 'me-site-l1-4',
    tier: 'level1',
    nameKo: '해안 기둥',
    imagePath: 'expansions/me/sites/l1-CardCustom-9b43e6.png',
    travelCost: ['car'],
    reward: { compass: 1, encounterTier: 1 },
  },
];

export const ME_SITES_L2: SiteDef[] = [
  {
    id: 'me-site-l2-1',
    tier: 'level2',
    nameKo: '검은 협곡 기지',
    imagePath: 'expansions/me/sites/l2-CardCustom-10d945.png',
    travelCost: ['car', 'car'],
    reward: { fear: 1, jewel: 1, encounterTier: 5 },
  },
];

export const ALL_ME_SITES: SiteDef[] = [...ME_SITES_L1, ...ME_SITES_L2];

/** 〈실종된 탐험대〉 우상 8개 (실물 me_idols.jpg 1:1 판독) */
export const ME_IDOLS: IdolDef[] = [
  { id: 'me-idol-1', imagePath: 'expansions/me/idols/CardCustom-43e0ae.png', nameKo: '고대 석판 우상 (2점)', bonus: 'tablet_2vp', textKo: '즉시 석판 +1 (+2VP)' },
  { id: 'me-idol-2', imagePath: 'expansions/me/idols/CardCustom-67a607.png', nameKo: '수호자 추적 우상', bonus: 'overcome_guardian', textKo: '즉시 수호자 1마리 무료 극복' },
  { id: 'me-idol-3', imagePath: 'expansions/me/idols/CardCustom-68c188.png', nameKo: '공포 석판 우상', bonus: 'fear_2_tablets', textKo: '즉시 공포 1장 + 석판 2개' },
  { id: 'me-idol-4', imagePath: 'expansions/me/idols/CardCustom-6baa10.png', nameKo: '통찰 드로우 우상', bonus: 'draw', textKo: '즉시 카드 1장 드로우' },
  { id: 'me-idol-5', imagePath: 'expansions/me/idols/CardCustom-73eb1d.png', nameKo: '고대 석판 우상 (2점)', bonus: 'tablet_2vp', textKo: '즉시 석판 +1 (+2VP)' },
  { id: 'me-idol-6', imagePath: 'expansions/me/idols/CardCustom-7c9a57.png', nameKo: '공포 석판 우상', bonus: 'fear_2_tablets', textKo: '즉시 공포 1장 + 석판 2개' },
  { id: 'me-idol-7', imagePath: 'expansions/me/idols/CardCustom-eb1fe2.png', nameKo: '수호자 추적 우상', bonus: 'overcome_guardian', textKo: '즉시 수호자 1마리 무료 극복' },
  { id: 'me-idol-8', imagePath: 'expansions/me/idols/CardCustom-eda66d.png', nameKo: '통찰 드로우 우상', bonus: 'draw', textKo: '즉시 카드 1장 드로우' },
];

export interface LeaderIdolSlotSpec {
  vp: number;
  isBlue: boolean;
  grantFear?: boolean;
}

export interface LeaderBlueIdolBonusDef {
  id: 'leader_blue' | 'leader_blue_alt';
  labelKo: string;
  detailKo: string;
  iconPath: string;
  isMainAction?: boolean;
}

/** 탐험대장별 개인 보드 우상 슬롯 규격 (점수·파란색 강화 칸 여부·공포 지급 여부) */
export function getLeaderIdolSlotSpecs(leaderId?: LeaderId): LeaderIdolSlotSpec[] {
  switch (leaderId) {
    case 'mystic':
      return [
        { vp: 1, isBlue: false, grantFear: true },
        { vp: 2, isBlue: false },
        { vp: 2, isBlue: true, grantFear: true },
        { vp: 3, isBlue: true },
        { vp: 4, isBlue: true },
      ];
    case 'journalist':
      return [
        { vp: 2, isBlue: false },
        { vp: 3, isBlue: false },
        { vp: 4, isBlue: true },
        { vp: 0, isBlue: true },
        { vp: 0, isBlue: true },
      ];
    case 'captain':
    case 'falconer':
    case 'baroness':
    case 'explorer':
    case 'professor':
    case 'mechanic':
      return [
        { vp: 1, isBlue: false },
        { vp: 2, isBlue: false },
        { vp: 3, isBlue: true },
        { vp: 4, isBlue: true },
      ];
    default:
      return [
        { vp: 1, isBlue: false },
        { vp: 2, isBlue: false },
        { vp: 3, isBlue: false },
        { vp: 4, isBlue: false },
      ];
  }
}

/** 탐험대장별 파란색 우상 슬롯 전용 보너스 정의 (실존 토큰 PNG만 참조) */
export function getLeaderBlueIdolBonuses(leaderId?: LeaderId): LeaderBlueIdolBonusDef[] {
  switch (leaderId) {
    case 'captain':
      return [
        {
          id: 'leader_blue',
          labelKo: '나침반1 + 비행기1',
          detailKo: '⚡ 나침반 +1 · 비행기 이동 +1',
          iconPath: 'tokens/compass.png',
        },
      ];
    case 'falconer':
      return [
        {
          id: 'leader_blue',
          labelKo: '나침반1 + 매 전진',
          detailKo: '⚡ 나침반 +1 · 매 +1단계 전진',
          iconPath: 'tokens/compass.png',
        },
      ];
    case 'baroness':
      return [
        {
          id: 'leader_blue',
          labelKo: '코인1 + 1드로우',
          detailKo: '⚡ 코인 +1 · 카드 1장 드로우',
          iconPath: 'tokens/coin.png',
        },
      ];
    case 'mystic':
      return [
        {
          id: 'leader_blue',
          labelKo: '1추방 + 화살촉1',
          detailKo: '⚡ 카드 1장 추방 · 화살촉 +1',
          iconPath: 'tokens/arrowhead.png',
        },
        {
          id: 'leader_blue_alt',
          labelKo: '주요행동: 1추방+의식',
          detailKo: '주요 행동 · 카드 1장 추방 후 공포 의식 발동',
          iconPath: 'tokens/fear-token.png',
          isMainAction: true,
        },
      ];
    case 'explorer':
      return [
        {
          id: 'leader_blue',
          labelKo: '나침반1+코인1+신발1',
          detailKo: '⚡ 나침반 +1 · 코인 +1 · 신발 이동 +1',
          iconPath: 'tokens/compass.png',
        },
      ];
    case 'professor':
      return [
        {
          id: 'leader_blue',
          labelKo: '코인1+업글+여행가방',
          detailKo: '⚡ 코인 +1 · 자원 1단계 업그레이드 · 나침반 +1',
          iconPath: 'tokens/compass.png',
        },
      ];
    case 'journalist':
      return [
        {
          id: 'leader_blue',
          labelKo: '석판2 + 비행기1',
          detailKo: '⚡ 석판 +2 · 비행기 이동 +1',
          iconPath: 'tokens/tablet.png',
        },
      ];
    case 'mechanic':
      return [
        {
          id: 'leader_blue',
          labelKo: '코인1+나침반1+실버회전',
          detailKo: '⚡ 코인 +1 · 나침반 +1 · 실버 톱니바퀴 회전',
          iconPath: 'tokens/compass.png',
        },
      ];
    default:
      return [];
  }
}
