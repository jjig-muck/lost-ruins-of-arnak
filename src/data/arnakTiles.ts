import type {
  AssistantDef,
  GuardianDef,
  IdolDef,
  ResearchBonusDef,
  ResearchTierDef,
  ResourceBundle,
  ResourceKey,
  RivalTileDef,
  SiteDef,
  TempleBoardId,
  TempleVariantId,
  TravelIcon,
} from '../types/arnak';
import {
  ALL_EL_SITES,
  EL_ASSISTANTS,
  EL_GUARDIANS,
  EL_IDOLS,
} from './expansionElData';
import {
  ALL_ME_SITES,
  ME_ASSISTANTS,
  ME_GUARDIANS,
  ME_IDOLS,
} from './expansionMeData';
import {
  ALL_TP_SITES,
  TP_ASSISTANTS,
  TP_GUARDIANS,
  TP_IDOLS,
} from './expansionTpData';

/** 기본 캠프 5곳 (보드 하단 고정) */
export const BASIC_CAMPS: SiteDef[] = [
  {
    id: 'basic-1',
    tier: 'basic',
    nameKo: '유적 캠프 (코인)',
    travelCost: ['boot'],
    reward: { coin: 2 },
  },
  {
    id: 'basic-2',
    tier: 'basic',
    nameKo: '대나무 강가 (나침반)',
    travelCost: ['boot'],
    reward: { compass: 2 },
  },
  {
    id: 'basic-3',
    tier: 'basic',
    nameKo: '석주 해안 (석판)',
    travelCost: ['boot'],
    reward: { tablet: 2 },
  },
  {
    id: 'basic-4',
    tier: 'basic',
    nameKo: '뱀 유적지 (화살촉)',
    travelCost: ['boot'],
    reward: { arrowhead: 1 },
  },
  {
    id: 'basic-5',
    tier: 'basic',
    nameKo: '붉은 동굴 (1버림→보석)',
    travelCost: ['boot'],
    reward: { discardForReward: { jewel: 1 } },
  },
];

/** 보드별 변형 기본 캠프 정의 (부엉이·거미 사원 실물 인쇄 보상 1:1 반영) */
export function getEffectiveBasicCampDef(boardId: TempleBoardId, slotId: string): SiteDef | undefined {
  const base = BASIC_CAMPS.find((c) => c.id === slotId);
  if (!base) return undefined;
  if (boardId === 'owl') {
    if (slotId === 'basic-1') {
      return {
        ...base,
        nameKo: '부엉이 캠프 (코인1+업글)',
        reward: { coin: 1, upgrade: 1 },
      };
    }
    if (slotId === 'basic-4') {
      return {
        ...base,
        nameKo: '안개 유적 (공포1+코인1+화살촉1)',
        reward: { fear: 1, coin: 1, arrowhead: 1 },
      };
    }
  }
  if (boardId === 'spider') {
    if (slotId === 'basic-3') {
      return {
        ...base,
        nameKo: '거미 석주 (석판2)',
        reward: { tablet: 2 },
      };
    }
    if (slotId === 'basic-5') {
      return {
        ...base,
        nameKo: '거미 붉은 동굴 (코인1→보석1)',
        reward: { coinForReward: { coin: 1, reward: { jewel: 1 } } },
      };
    }
  }
  return base;
}

/** 선택형('또는') 조수 12명 전원 라벨 헬퍼 (UI · ChoiceModal · 스마트 AI 공통) */
export function getAssistantDualChoiceLabels(
  defId: string,
  gold: boolean,
): { resourceLabel: string; travelLabel: string } | null {
  switch (defId) {
    case 'assistant-4':
      return gold ? { resourceLabel: '화살촉 1', travelLabel: '보석 1' } : null;
    case 'assistant-7':
      return gold
        ? { resourceLabel: '코인 2', travelLabel: '비행기 2' }
        : { resourceLabel: '코인 1', travelLabel: '비행기 1' };
    case 'assistant-8':
      return gold
        ? { resourceLabel: '코인 1 + 나침반 1', travelLabel: '자동차 2' }
        : { resourceLabel: '나침반 1', travelLabel: '자동차 1' };
    case 'assistant-9':
      return gold
        ? { resourceLabel: '코인 1 + 나침반 1', travelLabel: '배 2' }
        : { resourceLabel: '나침반 1', travelLabel: '배 1' };
    case 'assistant-10':
      return gold
        ? { resourceLabel: '도구 -2 코인 구매', travelLabel: '유물 -2 나침반 구매' }
        : { resourceLabel: '도구 -1 코인 구매', travelLabel: '유물 -1 나침반 구매' };
    case 'el-asst-1':
      return !gold ? { resourceLabel: '코인 1', travelLabel: '신발 2' } : null;
    case 'me-asst-1':
      return !gold ? { resourceLabel: '석판 1', travelLabel: '자동차 1' } : null;
    case 'me-asst-3':
      return !gold ? { resourceLabel: '자원 업그레이드 1', travelLabel: '배 1' } : null;
    case 'tp-asst-2':
      return gold
        ? { resourceLabel: '나침반 2', travelLabel: '자동차 2' }
        : { resourceLabel: '코인 1', travelLabel: '자동차 1' };
    case 'tp-asst-4':
      return !gold ? { resourceLabel: '나침반 1', travelLabel: '신발 1' } : null;
    case 'tp-asst-7':
      return !gold ? { resourceLabel: '코인 1', travelLabel: '신발 1' } : null;
    case 'tp-asst-8':
      return gold
        ? { resourceLabel: '나침반 2', travelLabel: '배 2' }
        : { resourceLabel: '코인 1', travelLabel: '배 1' };
    default:
      return null;
  }
}

export type SiteSlotMeta = {
  tier: 'level1' | 'level2';
  compassCost: number;
  travelCost: ('boot' | 'ship' | 'car' | 'plane')[];
};

/** 보드별 미개척지 12곳의 이동 비용 규격 (새 사원 / 뱀 사원 실물 보드 대조) */
export const SITE_SLOT_COSTS_BY_BOARD: Record<TempleBoardId, Record<string, SiteSlotMeta>> = {
  bird: {
    // I단계 발굴지 상단 4곳
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    // I단계 발굴지 하단 4곳
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    // II단계 발굴지 상단 4곳
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  snake: {
    // I단계 발굴지 상단 4곳
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['boot', 'boot'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['plane'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    // I단계 발굴지 하단 4곳
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    // II단계 발굴지 상단 4곳
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['boot', 'plane'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['car', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  // 원숭이/도마뱀 사원은 좌측 발굴지 영역이 새 사원과 동일한 보드를 사용
  monkey: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  lizard: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  tree: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  waterfall: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  // 부엉이 사원 (모험의 궤 — 실물 owl_grid.jpg 대조)
  owl: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['boot', 'boot'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['plane'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['boot', 'plane'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['car', 'ship'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
  },
  // 거미 사원 (모험의 궤 — 실물 spider_grid.jpg 대조)
  spider: {
    'l1-1': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-2': { tier: 'level1', compassCost: 3, travelCost: ['ship'] },
    'l1-3': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-4': { tier: 'level1', compassCost: 3, travelCost: ['plane'] },
    'l1-5': { tier: 'level1', compassCost: 3, travelCost: ['boot', 'boot'] },
    'l1-6': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-7': { tier: 'level1', compassCost: 3, travelCost: ['car'] },
    'l1-8': { tier: 'level1', compassCost: 3, travelCost: ['boot', 'ship'] },
    'l2-1': { tier: 'level2', compassCost: 6, travelCost: ['ship', 'ship'] },
    'l2-2': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-3': { tier: 'level2', compassCost: 6, travelCost: ['car', 'car'] },
    'l2-4': { tier: 'level2', compassCost: 6, travelCost: ['boot', 'ship'] },
  },
};

export const SITE_SLOT_COSTS = SITE_SLOT_COSTS_BY_BOARD.bird;

export function getSiteSlotMeta(boardId: TempleBoardId, slotId: string): SiteSlotMeta | undefined {
  return SITE_SLOT_COSTS_BY_BOARD[boardId]?.[slotId];
}

/** I단계 발굴지 10종 (Site L10 1~10 실물 PNG 1:1 매핑 — 단일 석상 아이콘) */
export const SITE_L1_DEFS: SiteDef[] = [
  {
    id: 'site-l10-1',
    tier: 'level1',
    nameKo: '거목의 백색 첨탑',
    imagePath: 'sites/site-l10-1.png',
    travelCost: ['car'],
    reward: { draw: 1, coin: 1, tablet: 1 },
  },
  {
    id: 'site-l10-2',
    tier: 'level1',
    nameKo: '황금 문양 계단',
    imagePath: 'sites/site-l10-2.png',
    travelCost: ['car'],
    reward: { tablet: 1, arrowhead: 1 },
  },
  {
    id: 'site-l10-3',
    tier: 'level1',
    nameKo: '주홍 깃발의 동굴',
    imagePath: 'sites/site-l10-3.png',
    travelCost: ['car'],
    reward: { fear: 1, tablet: 1, jewel: 1 },
  },
  {
    id: 'site-l10-4',
    tier: 'level1',
    nameKo: '추락한 비행기 늪지',
    imagePath: 'sites/site-l10-4.png',
    travelCost: ['ship'],
    reward: { choiceCompass2OrFreeItem: true },
  },
  {
    id: 'site-l10-5',
    tier: 'level1',
    nameKo: '푸른 이끼 거석',
    imagePath: 'sites/site-l10-5.png',
    travelCost: ['car'],
    reward: { coin: 1, arrowhead: 1 },
  },
  {
    id: 'site-l10-6',
    tier: 'level1',
    nameKo: '심홍의 제사터',
    imagePath: 'sites/site-l10-6.png',
    travelCost: ['ship'],
    reward: { fear: 1, compass: 1, jewel: 1 },
  },
  {
    id: 'site-l10-7',
    tier: 'level1',
    nameKo: '붉은 수호상 유적',
    imagePath: 'sites/site-l10-7.png',
    travelCost: ['car'],
    reward: { jewel: 1 },
  },
  {
    id: 'site-l10-8',
    tier: 'level1',
    nameKo: '거대 뱀의 입구',
    imagePath: 'sites/site-l10-8.png',
    travelCost: ['ship'],
    reward: { draw: 1, arrowhead: 1 },
  },
  {
    id: 'site-l10-9',
    tier: 'level1',
    nameKo: '푸른 기둥의 성소',
    imagePath: 'sites/site-l10-9.png',
    travelCost: ['ship'],
    reward: { compass: 1, arrowhead: 1 },
  },
  {
    id: 'site-l10-10',
    tier: 'level1',
    nameKo: '고대수의 석문',
    imagePath: 'sites/site-l10-10.png',
    travelCost: ['ship'],
    reward: { coin: 1, tablet: 2 },
  },
];

/** II단계 발굴지 6종 (Site L6 1~6 실물 PNG 1:1 매핑 — 이중 석상 아이콘) */
export const SITE_L2_DEFS: SiteDef[] = [
  {
    id: 'site-l6-1',
    tier: 'level2',
    nameKo: '화살의 석탑',
    imagePath: 'sites/site-l6-1.png',
    travelCost: ['car', 'car'],
    reward: { arrowhead: 1, jewel: 1 },
  },
  {
    id: 'site-l6-2',
    tier: 'level2',
    nameKo: '붉은 부엉이 협곡',
    imagePath: 'sites/site-l6-2.png',
    travelCost: ['car', 'car'],
    reward: { tablet: 2, jewel: 1 },
  },
  {
    id: 'site-l6-3',
    tier: 'level2',
    nameKo: '석조 제단 유적',
    imagePath: 'sites/site-l6-3.png',
    travelCost: ['ship', 'ship'],
    reward: { coin: 1, compass: 1, tablet: 1, arrowhead: 1 },
  },
  {
    id: 'site-l6-4',
    tier: 'level2',
    nameKo: '쌍둥이 돌다리',
    imagePath: 'sites/site-l6-4.png',
    travelCost: ['ship', 'ship'],
    reward: { draw: 1, jewel: 1 },
  },
  {
    id: 'site-l6-5',
    tier: 'level2',
    nameKo: '신록의 침수 신전',
    imagePath: 'sites/site-l6-5.png',
    travelCost: ['car', 'car'],
    reward: { fear: 1, tablet: 2, arrowhead: 2 },
  },
  {
    id: 'site-l6-6',
    tier: 'level2',
    nameKo: '구름 위 석성',
    imagePath: 'sites/site-l6-6.png',
    travelCost: ['ship', 'ship'],
    reward: { compass: 2, jewel: 1 },
  },
];

export const ALL_SITE_DEFS: Record<string, SiteDef> = Object.fromEntries(
  [...BASIC_CAMPS, ...SITE_L1_DEFS, ...SITE_L2_DEFS, ...ALL_EL_SITES, ...ALL_ME_SITES, ...ALL_TP_SITES].map((s) => [s.id, s]),
);

/** 수호자 15종 (각 5VP + 극복 비용 + 1회 ⚡축복) */
export const GUARDIAN_DEFS: GuardianDef[] = [
  {
    id: 'guardian-1',
    nameKo: '사막 전갈',
    imagePath: 'guardians/guardian-1.png',
    overcomeCost: { discard: 1, resources: { compass: 1, arrowhead: 1 } },
    boonType: 'free_exile_draw',
    boonTextKo: '⚡ 카드 1장 드로우',
  },
  {
    id: 'guardian-2',
    nameKo: '석조 올빼미',
    imagePath: 'guardians/guardian-2.png',
    overcomeCost: { resources: { tablet: 3 } },
    boonType: 'travel_plane',
    boonTextKo: '⚡ 비행기 이동 아이콘 1',
  },
  {
    id: 'guardian-3',
    nameKo: '붉은 봉황수',
    imagePath: 'guardians/guardian-3.png',
    overcomeCost: { travel: ['boot'], resources: { jewel: 1 } },
    boonType: 'travel_plane',
    boonTextKo: '⚡ 비행기 이동 아이콘 1',
  },
  {
    id: 'guardian-4',
    nameKo: '정글 흑표범',
    imagePath: 'guardians/guardian-4.png',
    overcomeCost: { resources: { compass: 2, arrowhead: 1 } },
    boonType: 'travel_ship',
    boonTextKo: '⚡ 배 이동 아이콘 1',
  },
  {
    id: 'guardian-5',
    nameKo: '붉은 거대 개미',
    imagePath: 'guardians/guardian-5.png',
    overcomeCost: { travel: ['boot', 'boot'], resources: { compass: 1 } },
    boonType: 'free_exile',
    boonTextKo: '⚡ 카드 1장 추방',
  },
  {
    id: 'guardian-6',
    nameKo: '깃털 와이번',
    imagePath: 'guardians/guardian-6.png',
    overcomeCost: { travel: ['plane'], resources: { arrowhead: 1 } },
    boonType: 'free_exile',
    boonTextKo: '⚡ 카드 1장 추방',
  },
  {
    id: 'guardian-7',
    nameKo: '심연 거미',
    imagePath: 'guardians/guardian-7.png',
    overcomeCost: { discard: 1, resources: { coin: 1, arrowhead: 1 } },
    boonType: 'free_exile',
    boonTextKo: '⚡ 카드 1장 추방',
  },
  {
    id: 'guardian-8',
    nameKo: '황금 딱정벌레',
    imagePath: 'guardians/guardian-8.png',
    overcomeCost: { resources: { coin: 2, arrowhead: 1 } },
    boonType: 'travel_car',
    boonTextKo: '⚡ 자동차 이동 아이콘 1',
  },
  {
    id: 'guardian-9',
    nameKo: '가시 도마뱀',
    imagePath: 'guardians/guardian-9.png',
    overcomeCost: { travel: ['boot'], resources: { tablet: 1, arrowhead: 1 } },
    boonType: 'free_exile',
    boonTextKo: '⚡ 카드 1장 추방',
  },
  {
    id: 'guardian-10',
    nameKo: '늪지 두꺼비',
    imagePath: 'guardians/guardian-10.png',
    overcomeCost: { travel: ['car'], resources: { arrowhead: 1 } },
    boonType: 'travel_ship',
    boonTextKo: '⚡ 배 이동 아이콘 1',
  },
  {
    id: 'guardian-11',
    nameKo: '돌진 멧돼지',
    imagePath: 'guardians/guardian-11.png',
    overcomeCost: { travel: ['ship'], resources: { arrowhead: 1 } },
    boonType: 'travel_car',
    boonTextKo: '⚡ 자동차 이동 아이콘 1',
  },
  {
    id: 'guardian-12',
    nameKo: '쌍두 늑대수',
    imagePath: 'guardians/guardian-12.png',
    overcomeCost: { travel: ['boot'], resources: { coin: 1, arrowhead: 1 } },
    boonType: 'travel_car',
    boonTextKo: '⚡ 자동차 이동 아이콘 1',
  },
  {
    id: 'guardian-13',
    nameKo: '용암 비룡',
    imagePath: 'guardians/guardian-13.png',
    overcomeCost: { travel: ['plane'], resources: { arrowhead: 1 } },
    boonType: 'free_exile',
    boonTextKo: '⚡ 카드 1장 추방',
  },
  {
    id: 'guardian-14',
    nameKo: '사원 케르베로스',
    imagePath: 'guardians/guardian-14.png',
    overcomeCost: { resources: { coin: 4 } },
    boonType: 'free_upgrade',
    boonTextKo: '⚡ 자원 1단계 업그레이드',
  },
  {
    id: 'guardian-15',
    nameKo: '비취 거대 뱀',
    imagePath: 'guardians/guardian-15.png',
    overcomeCost: { resources: { compass: 1, coin: 1, arrowhead: 1 } },
    boonType: 'travel_ship',
    boonTextKo: '⚡ 배 이동 아이콘 1',
  },
];

export const GUARDIAN_MAP = Object.fromEntries(
  [...GUARDIAN_DEFS, ...EL_GUARDIANS, ...ME_GUARDIANS, ...TP_GUARDIANS].map((g) => [g.id, g]),
);

/** 조수 12종 (실버 / 골드 효과 실물 타일 매칭) */
export const ASSISTANT_DEFS: AssistantDef[] = [
  {
    id: 'assistant-1',
    nameKo: '곡괭이 광부',
    silverImagePath: 'assistants/assistant-1.jpg',
    goldImagePath: 'assistants/assistant-1-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 2개 획득',
    goldTextKo: '⚡ 코인 3개 획득',
  },
  {
    id: 'assistant-2',
    nameKo: '고대문자 학자',
    silverImagePath: 'assistants/assistant-2.jpg',
    goldImagePath: 'assistants/assistant-2-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 석판 1개 획득',
    goldTextKo: '⚡ 코인 1 + 석판 1 획득',
  },
  {
    id: 'assistant-3',
    nameKo: '석기 감정사',
    silverImagePath: 'assistants/assistant-3.jpg',
    goldImagePath: 'assistants/assistant-3-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 신발 1 소비 → 화살촉 1',
    goldTextKo: '⚡ 화살촉 1개 획득',
  },
  {
    id: 'assistant-4',
    nameKo: '보석 거래상',
    silverImagePath: 'assistants/assistant-4.jpg',
    goldImagePath: 'assistants/assistant-4-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 1 → 화살촉 1',
    goldTextKo: '⚡ 코인 1 → 화살촉 1 또는 보석 1',
  },
  {
    id: 'assistant-5',
    nameKo: '구조견 조련사',
    silverImagePath: 'assistants/assistant-5.jpg',
    goldImagePath: 'assistants/assistant-5-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 카드 1장 추방',
    goldTextKo: '⚡ 나침반 1 + 카드 1장 추방',
  },
  {
    id: 'assistant-6',
    nameKo: '보급 짐꾼',
    silverImagePath: 'assistants/assistant-6.jpg',
    goldImagePath: 'assistants/assistant-6-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 카드 1장 드로우 후 1장 버리기',
    goldTextKo: '⚡ 카드 1장 드로우',
  },
  {
    id: 'assistant-7',
    nameKo: '여성 비행사',
    silverImagePath: 'assistants/assistant-7.jpg',
    goldImagePath: 'assistants/assistant-7-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 1 또는 비행기 1',
    goldTextKo: '⚡ 코인 2 또는 비행기 2',
  },
  {
    id: 'assistant-8',
    nameKo: '사막 운전수',
    silverImagePath: 'assistants/assistant-8.jpg',
    goldImagePath: 'assistants/assistant-8-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1 또는 자동차 1',
    goldTextKo: '⚡ 코인 1+나침반 1 또는 자동차 2',
  },
  {
    id: 'assistant-9',
    nameKo: '노련한 선장',
    silverImagePath: 'assistants/assistant-9.jpg',
    goldImagePath: 'assistants/assistant-9-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1 또는 배 1',
    goldTextKo: '⚡ 코인 1+나침반 1 또는 배 2',
  },
  {
    id: 'assistant-10',
    nameKo: '암시장 중개인',
    silverImagePath: 'assistants/assistant-10.jpg',
    goldImagePath: 'assistants/assistant-10-gold.jpg',
    isFreeAction: false,
    silverTextKo: '행동: 도구 -1코인 또는 유물 -1나침반 구매',
    goldTextKo: '행동: 도구 -2코인 또는 유물 -2나침반 구매',
  },
  {
    id: 'assistant-11',
    nameKo: '앵무새 통역가',
    silverImagePath: 'assistants/assistant-11.jpg',
    goldImagePath: 'assistants/assistant-11-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 자원 1단계 업그레이드',
    goldTextKo: '⚡ 자원 1단계 업그레이드 + 나침반 1',
  },
  {
    id: 'assistant-12',
    nameKo: '정글 길잡이',
    silverImagePath: 'assistants/assistant-12.jpg',
    goldImagePath: 'assistants/assistant-12-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1개 획득',
    goldTextKo: '⚡ 나침반 2개 획득',
  },
];

export const ASSISTANT_MAP = Object.fromEntries(
  [...ASSISTANT_DEFS, ...EL_ASSISTANTS, ...ME_ASSISTANTS, ...TP_ASSISTANTS].map((a) => [a.id, a]),
);

/** 우상 16종 (모두 3VP) */
export const IDOL_DEFS: IdolDef[] = Array.from({ length: 16 }, (_, idx) => {
  const n = idx + 1;
  if (n === 1 || n === 2 || n === 11) {
    return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '황금 코인 우상', bonus: 'coin', textKo: '즉시 코인 +1' };
  }
  if (n === 3 || n === 4 || n === 13) {
    return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '숲의 나침반 우상', bonus: 'compass', textKo: '즉시 나침반 +1' };
  }
  if (n === 5 || n === 6 || n === 14) {
    return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '고대 석판 우상', bonus: 'tablet', textKo: '즉시 석판 +1' };
  }
  if (n === 7 || n === 8 || n === 9) {
    return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '정화 추방 우상', bonus: 'exile', textKo: '즉시 카드 1장 추방' };
  }
  if (n === 10 || n === 15) {
    return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '연금 승급 우상', bonus: 'upgrade', textKo: '즉시 자원 1단계 업그레이드' };
  }
  return { id: `idol-${n}`, imagePath: `tokens/idol-${n}.png`, nameKo: '조수 격려 우상', bonus: 'refresh_assistant', textKo: '즉시 조수 1명 재준비' };
});

export const IDOL_MAP = Object.fromEntries(
  [...IDOL_DEFS, ...EL_IDOLS, ...ME_IDOLS, ...TP_IDOLS].map((x) => [x.id, x]),
);

/** 연구 보너스 토큰 18종 (research-19는 뒷면 이미지이므로 제외) */
export const RESEARCH_BONUS_DEFS: ResearchBonusDef[] = Array.from({ length: 18 }, (_, idx) => {
  const n = idx + 1;
  if (n <= 3) return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { compass: 1 }, textKo: '나침반 +1' };
  if (n <= 6) return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { draw: 1 }, textKo: '카드 1장 드로우' };
  if (n <= 9) return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { upgrade: 1 }, textKo: '자원 1단계 업그레이드' };
  if (n <= 12) return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { coin: 1 }, textKo: '코인 +1' };
  if (n <= 15) return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { tablet: 1 }, textKo: '석판 +1' };
  return { id: `research-${n}`, imagePath: `tokens/research-${n}.jpg`, reward: { exile: 1 }, textKo: '카드 1장 추방' };
});

export const RESEARCH_BONUS_MAP = Object.fromEntries(RESEARCH_BONUS_DEFS.map((r) => [r.id, r]));

/** 새 사원 & 뱀 사원 연구 트랙 (0=시작 .. 8=잃어버린 사원) */
export const RESEARCH_TRACKS: Record<TempleBoardId, ResearchTierDef[]> = {
  bird: [
    {
      tier: 0,
      costs: [],
      glassVp: 0,
      glassReward: {},
      glassTextKo: '시작점',
      bookVp: 0,
      bookReward: {},
      bookTextKo: '시작점',
    },
    {
      tier: 1,
      costs: [{ compass: 1, arrowhead: 1 }, { jewel: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ jewel: 1 }, { tablet: 1, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 2 },
        { fromSpaces: [0, 1], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 2 },
      ],
      glassVp: 2,
      glassReward: { compass: 1 },
      glassTextKo: '2VP · 나침반 +1',
      bookVp: 1,
      bookReward: { hireAssistant: true },
      bookTextKo: '1VP · 실버 조수 고용',
    },
    {
      tier: 3,
      costs: [{ tablet: 2, arrowhead: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }],
      glassVp: 4,
      glassReward: { compass: 1 },
      glassTextKo: '4VP · 나침반 +1',
      bookVp: 2,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '2VP · 조수 골드 업그레이드',
    },
    {
      tier: 4,
      costs: [
        { coin: 1, tablet: 1, arrowhead: 1 },
        { tablet: 1, jewel: 1 },
        { arrowhead: 2 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 2, fourPlayerTokens: 2 },
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 1 },
      ],
      glassVp: 6,
      glassReward: { compass: 1 },
      glassTextKo: '6VP · 나침반 +1',
      bookVp: 4,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '4VP · 조수 골드 업그레이드',
    },
    {
      tier: 5,
      costs: [{ coin: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1, 2], twoPlayerTokens: 0 }],
      glassVp: 9,
      glassReward: { compass: 1 },
      glassTextKo: '9VP · 나침반 +1',
      bookVp: 6,
      bookReward: { compass: 3 },
      bookTextKo: '6VP · 나침반 +3',
    },
    {
      tier: 6,
      costs: [{ compass: 1, jewel: 1 }, { tablet: 2, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 2, fourPlayerTokens: 2 },
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 2, fourPlayerTokens: 2 },
      ],
      glassVp: 12,
      glassReward: { draw: 1 },
      glassTextKo: '12VP · 카드 1드로우',
      bookVp: 8,
      bookReward: { freeArtifact: true },
      bookTextKo: '8VP · 시장 유물 무료 획득',
    },
    {
      tier: 7,
      costs: [{ coin: 1, tablet: 1, arrowhead: 1 }, { tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 16,
      glassReward: { compass: 1 },
      glassTextKo: '16VP · 나침반 +1',
      bookVp: 10,
      bookReward: { freeGuardian: true },
      bookTextKo: '10VP · 내 점유지 수호자 무료 극복',
    },
    {
      tier: 8,
      costs: [{ coin: 1, compass: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 23,
      glassReward: {},
      glassTextKo: '사원 정상! (23/21/20/19 VP)',
      bookVp: 10,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  snake: [
    {
      tier: 0,
      costs: [],
      glassVp: 0,
      glassReward: {},
      glassTextKo: '시작점',
      bookVp: 0,
      bookReward: {},
      bookTextKo: '시작점',
    },
    {
      tier: 1,
      costs: [{ compass: 1, tablet: 2 }, { jewel: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [
        { coin: 1, compass: 1, arrowhead: 1 },
        { tablet: 1, jewel: 1 },
        { arrowhead: 2 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [1], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 1 },
      ],
      glassVp: 2,
      glassReward: { coin: 2 },
      glassTextKo: '2VP · 코인 +2',
      bookVp: 3,
      bookReward: { exile: 1 },
      bookTextKo: '3VP · 카드 1장 추방',
    },
    {
      tier: 3,
      costs: [{ tablet: 2, arrowhead: 1 }, { coin: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
        { fromSpaces: [1, 2], twoPlayerTokens: 1 },
      ],
      glassVp: 3,
      glassReward: { draw: 1 },
      glassTextKo: '3VP · 카드 1드로우',
      bookVp: 4,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '4VP · 조수 골드 업그레이드',
    },
    {
      tier: 4,
      costs: [{ idol: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }],
      glassVp: 4,
      glassReward: { hireAssistant: true },
      glassTextKo: '4VP · 구출 조수 고용 (피로 상태)',
      bookVp: 5,
      bookReward: { freeArtifact: true },
      bookTextKo: '5VP · 시장 유물 무료 획득',
    },
    {
      tier: 5,
      costs: [{ arrowhead: 2 }, { tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0, threePlayerTokens: 0, fourPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 0, threePlayerTokens: 0, fourPlayerTokens: 1 },
      ],
      glassVp: 5,
      glassReward: { upgradeAssistant: true },
      glassTextKo: '5VP · 조수 골드 업그레이드',
      bookVp: 8,
      bookReward: { refreshAssistant: 1 },
      bookTextKo: '8VP · 조수 1명 재준비',
    },
    {
      tier: 6,
      costs: [{ tablet: 1, jewel: 1 }, { compass: 1, tablet: 3 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
      ],
      glassVp: 10,
      glassReward: { fear: 1 },
      glassTextKo: '10VP · 공포 카드 +1',
      bookVp: 12,
      bookReward: { draw: 1 },
      bookTextKo: '12VP · 카드 1드로우',
    },
    {
      tier: 7,
      costs: [{ coin: 1, tablet: 1, arrowhead: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 2, threePlayerTokens: 3, fourPlayerTokens: 3 }],
      glassVp: 15,
      glassReward: { fear: 1 },
      glassTextKo: '15VP · 공포 카드 +1',
      bookVp: 15,
      bookReward: { jewel: 1 },
      bookTextKo: '15VP · 보석 +1',
    },
    {
      tier: 8,
      costs: [{ compass: 1, arrowhead: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 23,
      glassReward: {},
      glassTextKo: '사원 정상! (23/21/20/19 VP)',
      bookVp: 15,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // 원숭이 사원 (탐험대장 확장 — 0..9, 9단계가 사원 정상, 중간 유물 무료 발동 칸)
  monkey: [
    {
      tier: 0,
      costs: [],
      glassVp: 0,
      glassReward: {},
      glassTextKo: '시작 지점',
      bookVp: 0,
      bookReward: {},
      bookTextKo: '시작 지점',
    },
    {
      tier: 1,
      costs: [{ compass: 1, tablet: 2 }, { jewel: 1 }, { compass: 1, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '조수 고용 (실버)',
    },
    {
      tier: 2,
      costs: [{ coin: 1, jewel: 1 }, { compass: 1, tablet: 1, arrowhead: 1 }, { tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1, 2], twoPlayerTokens: 0 },
        { fromSpaces: [2], twoPlayerTokens: 0 },
      ],
      glassVp: 3,
      glassReward: { useSupplyAssistantSilver: true },
      glassTextKo: '3VP · 공급처 조수 실버 발동',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 3,
      costs: [{ arrowhead: 1, travel: ['car'] }, { tablet: 2, travel: ['ship'] }],
      spaces: [{ fromSpaces: [0, 1, 2], twoPlayerTokens: 0 }],
      costFromSpaces: [
        [0, 1],
        [1, 2],
      ],
      glassVp: 4,
      glassReward: { compass: 1 },
      glassTextKo: '4VP · 나침반 +1',
      bookVp: 1,
      bookReward: { coin: 3 },
      bookTextKo: '1VP · 코인 +3',
    },
    {
      tier: 4,
      costs: [{ jewel: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 1, allowedTracks: ['book'] }],
      costAllowedTracks: [['book']],
      glassVp: 4,
      glassReward: {},
      glassTextKo: '노트북 우측 전용 칸',
      bookVp: 2,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '2VP · 조수 골드 업그레이드 (📓 우측 전용)',
    },
    {
      tier: 5,
      costs: [{ tablet: 2, arrowhead: 1 }, { tablet: 1, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0, allowedTracks: ['glass'] },
        { fromSpaces: [0], twoPlayerTokens: 0, allowedTracks: ['book'] },
      ],
      costAllowedTracks: [['glass'], ['book']],
      costTargetSpaces: [0, 1],
      glassVp: 5,
      glassReward: {},
      glassTextKo: '5VP · 유물 칸 무료 발동 (🔍 좌측 전용)',
      bookVp: 4,
      bookReward: { compass: 1 },
      bookTextKo: '4VP · 나침반 +1 (📓 우측 전용)',
    },
    {
      tier: 6,
      costs: [{ coin: 1, tablet: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 1 }],
      glassVp: 8,
      glassReward: { compass: 1 },
      glassTextKo: '8VP · 나침반 +1',
      bookVp: 7,
      bookReward: { freeL1Site: true },
      bookTextKo: '7VP · I단계 발굴지 무료 발동',
    },
    {
      tier: 7,
      costs: [{ jewel: 1, discard: 1 }, { compass: 1, tablet: 1, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 9,
      glassReward: { upgradeAssistant: true },
      glassTextKo: '9VP · 조수 1명 골드 업그레이드',
      bookVp: 9,
      bookReward: { refreshAssistants: 2 },
      bookTextKo: '9VP · 조수 최대 2명 재준비',
    },
    {
      tier: 8,
      costs: [{ arrowhead: 2, travel: ['plane'] }, { tablet: 1, jewel: 1, travel: ['plane'] }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 15,
      glassReward: { compass: 1 },
      glassTextKo: '나침반 +1',
      bookVp: 16,
      bookReward: { draw: 1 },
      bookTextKo: '카드 1장 드로우',
    },
    {
      tier: 9,
      costs: [{ coin: 2, tablet: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 23,
      glassReward: {},
      glassTextKo: '원숭이 사원 정상! (23/21/20/19 VP)',
      bookVp: 16,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // 도마뱀 사원 (탐험대장 확장 — 0..8, 8단계 정상 28/26/25/24 VP, 4단계 수호자 차단)
  lizard: [
    {
      tier: 0,
      costs: [],
      glassVp: 0,
      glassReward: {},
      glassTextKo: '시작 지점',
      bookVp: 0,
      bookReward: {},
      bookTextKo: '시작 지점',
    },
    {
      tier: 1,
      costs: [{ tablet: 2, travel: ['boot'] }, { arrowhead: 1, travel: ['boot'] }, { compass: 2, travel: ['boot'] }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 1,
      glassReward: { choiceCoinOrCompass: true },
      glassTextKo: '1VP · 코인 1 또는 나침반 1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ compass: 1, jewel: 1 }, { tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1, 2], twoPlayerTokens: 0 },
      ],
      glassVp: 2,
      glassReward: { choiceCoinOrCompass: true },
      glassTextKo: '2VP · 코인 1 또는 나침반 1',
      bookVp: 1,
      bookReward: { hireAssistant: true },
      bookTextKo: '1VP · 실버 조수 고용',
    },
    {
      tier: 3,
      costs: [{ arrowhead: 2 }, { jewel: 1 }, { tablet: 2, arrowhead: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 3,
      glassReward: { coin: 2 },
      glassTextKo: '3VP · 코인 +2',
      bookVp: 3,
      bookReward: { discountArtifact: 2 },
      bookTextKo: '3VP · 유물 -2 나침반 할인 구매',
    },
    {
      tier: 4,
      costs: [{ coin: 1, compass: 1, tablet: 1 }],
      spaces: [{ fromSpaces: [0, 1, 2], twoPlayerTokens: 1 }],
      glassVp: 4,
      glassReward: { draw: 1 },
      glassTextKo: '카드 1드로우 · ⚠ 수호자 출현!',
      bookVp: 3,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '조수 1명 골드 업그레이드',
    },
    {
      tier: 5,
      costs: [
        { arrowhead: 1, jewel: 1 },
        { arrowhead: 1, jewel: 1 },
        { arrowhead: 1, jewel: 1 },
        { arrowhead: 1, jewel: 1 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 0, threePlayerTokens: 0, fourPlayerTokens: 1 },
      ],
      glassVp: 8,
      glassReward: { compass: 1 },
      glassTextKo: '나침반 +1',
      bookVp: 7,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '조수 1명 골드 업그레이드',
    },
    {
      tier: 6,
      costs: [{ tablet: 2, idol: 1 }, { coin: 1, jewel: 1, travel: ['boot'] }],
      spaces: [
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 0 },
      ],
      glassVp: 12,
      glassReward: { compass: 1 },
      glassTextKo: '12VP · 나침반 +1',
      bookVp: 10,
      bookReward: { freeL1Site: true },
      bookTextKo: '10VP · I단계 발굴지 무료 발동',
    },
    {
      tier: 7,
      costs: [
        { tablet: 1, arrowhead: 2 },
        { tablet: 1, arrowhead: 2 },
        { tablet: 1, arrowhead: 2 },
        { tablet: 1, arrowhead: 2 },
      ],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0, threePlayerTokens: 0, fourPlayerTokens: 1 },
      ],
      glassVp: 20,
      glassReward: { fear: 2 },
      glassTextKo: '20VP · 공포 카드 +2',
      bookVp: 13,
      bookReward: { freeGuardian: true },
      bookTextKo: '13VP · 수호자 1마리 무료 극복',
    },
    {
      tier: 8,
      costs: [{ jewel: 2 }],
      spaces: [{ fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 28,
      glassReward: {},
      glassTextKo: '도마뱀 사원 정상! (28/26/25/24 VP)',
      bookVp: 13,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // === 실종된 탐험대: 나무 사원 (0..8, 정상 27/25/24/23 VP, 우상 보너스 특화) ===
  tree: [
    { tier: 0, costs: [], glassVp: 0, glassReward: {}, glassTextKo: '시작 지점', bookVp: 0, bookReward: {}, bookTextKo: '시작 지점' },
    {
      tier: 1,
      costs: [{ arrowhead: 1, travel: ['car'] }, { jewel: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }, { fromSpaces: [0], twoPlayerTokens: 0 }],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ tablet: 2, arrowhead: 1 }, { tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0, threePlayerTokens: 1, fourPlayerTokens: 1 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 3,
      glassReward: { freeIdolBonus: true },
      glassTextKo: '3VP · 우상 보너스 무료 발동',
      bookVp: 1,
      bookReward: { hireAssistant: true },
      bookTextKo: '1VP · 실버 조수 고용',
    },
    {
      tier: 3,
      costs: [
        { coin: 1, compass: 1, arrowhead: 1 },
        { coin: 1, compass: 1, arrowhead: 1 },
        { jewel: 1, discard: 1 },
        { jewel: 1, discard: 1 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
      ],
      glassVp: 6,
      glassReward: {},
      glassTextKo: '6VP · 붉은 동굴 4제단 택1',
      bookVp: 3,
      bookReward: { gainTrackIdol: true },
      bookTextKo: '3VP · 트랙 우상 1개 획득',
    },
    {
      tier: 4,
      costs: [{ arrowhead: 1, jewel: 1 }, { arrowhead: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 1, threePlayerTokens: 2, fourPlayerTokens: 2 },
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 1, threePlayerTokens: 1, fourPlayerTokens: 2 },
      ],
      glassVp: 9,
      glassReward: { compass: 1 },
      glassTextKo: '9VP · 나침반 +1',
      bookVp: 5,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '5VP · 조수 골드 업그레이드',
    },
    {
      tier: 5,
      costs: [
        { tablet: 2, discard: 1 },
        { tablet: 2, discard: 1 },
        { tablet: 2, spendGuardianBoon: 1 },
        { tablet: 2, spendGuardianBoon: 1 },
      ],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
      ],
      glassVp: 12,
      glassReward: {},
      glassTextKo: '12VP · 파란 동굴 4제단 택1',
      bookVp: 6,
      bookReward: { gainTrackIdol: true },
      bookTextKo: '6VP · 트랙 우상 1개 획득',
    },
    {
      tier: 6,
      costs: [{ coin: 1, jewel: 1, exile: 1 }, { coin: 1, jewel: 1, exile: 1 }],
      spaces: [
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 1 },
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 1 },
      ],
      glassVp: 15,
      glassReward: { draw: 1 },
      glassTextKo: '15VP · 카드 1드로우',
      bookVp: 10,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '10VP · 조수 골드 업그레이드',
    },
    {
      tier: 7,
      costs: [{ arrowhead: 2, travel: ['car'] }, { compass: 1, tablet: 1, jewel: 1 }],
      spaces: [
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
        { fromSpaces: [0, 1], twoPlayerTokens: 1 },
      ],
      glassVp: 19,
      glassReward: { refreshGuardianBoon: 1 },
      glassTextKo: '19VP · 수호자 축복 1개 재준비',
      bookVp: 13,
      bookReward: { freeArtifact: true },
      bookTextKo: '13VP · 유물 무료 획득',
    },
    {
      tier: 8,
      costs: [{ tablet: 1, arrowhead: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 27,
      glassReward: {},
      glassTextKo: '나무 사원 정상! (27/25/24/23 VP)',
      bookVp: 13,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // === 실종된 탐험대: 폭포 사원 (0..8, 정상 20/18/17/16 VP, 노트북 18VP 고득점) ===
  waterfall: [
    { tier: 0, costs: [], glassVp: 0, glassReward: {}, glassTextKo: '시작 지점', bookVp: 0, bookReward: {}, bookTextKo: '시작 지점' },
    {
      tier: 1,
      costs: [{ jewel: 1 }, { tablet: 2, travel: ['ship'] }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }, { fromSpaces: [0], twoPlayerTokens: 0 }],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ compass: 1, tablet: 1, arrowhead: 1 }, { tablet: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }, { fromSpaces: [1], twoPlayerTokens: 0 }],
      glassVp: 3,
      glassReward: { compass: 1 },
      glassTextKo: '3VP · 나침반 +1',
      bookVp: 3,
      bookReward: { discountItem: 2 },
      bookTextKo: '3VP · 도구 -2 코인 할인 구매',
    },
    {
      tier: 3,
      costs: [
        { jewel: 1, travel: ['boot'] },
        { jewel: 1, travel: ['boot'] },
        { tablet: 1, arrowhead: 1, travel: ['boot'] },
        { tablet: 1, arrowhead: 1, travel: ['boot'] },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 3,
      glassReward: { hireAssistant: true },
      glassTextKo: '3VP · 실버 조수 고용',
      bookVp: 5,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '5VP · 조수 골드 업그레이드',
    },
    {
      tier: 4,
      costs: [{ compass: 1, arrowhead: 1 }],
      spaces: [{ fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 0, allowedTracks: ['book'] }],
      costAllowedTracks: [['book']],
      glassVp: 5,
      glassReward: {},
      glassTextKo: '노트북 우측 전용 칸',
      bookVp: 7,
      bookReward: { refreshAssistant: 1 },
      bookTextKo: '7VP · 조수 1명 재준비 (📓 우측 전용)',
    },
    {
      tier: 5,
      costs: [{ compass: 2, jewel: 1 }, { tablet: 2, discard: 1 }],
      spaces: [
        { fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 0, allowedTracks: ['glass'] },
        { fromSpaces: [0], twoPlayerTokens: 1, allowedTracks: ['book'] },
      ],
      costAllowedTracks: [['glass'], ['book']],
      costTargetSpaces: [0, 1],
      glassVp: 5,
      glassReward: {},
      glassTextKo: '5VP · 폭포 I단계 유적지 보상 (🔍 좌측 전용)',
      bookVp: 9,
      bookReward: { exile: 2 },
      bookTextKo: '9VP · 카드 2장 추방 (📓 우측 전용)',
    },
    {
      tier: 6,
      costs: [
        { coin: 1, tablet: 2, arrowhead: 1 },
        { coin: 1, tablet: 2, arrowhead: 1 },
        { coin: 1, jewel: 1 },
        { coin: 1, jewel: 1 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 8,
      glassReward: { compass: 1 },
      glassTextKo: '8VP · 나침반 +1',
      bookVp: 11,
      bookReward: { freeBasicSite: true },
      bookTextKo: '11VP · 기본 캠프 무료 발동',
    },
    {
      tier: 7,
      costs: [{ compass: 1, arrowhead: 1, travel: ['boot'] }, { jewel: 1, travel: ['boot'] }],
      spaces: [{ fromSpaces: [0, 1, 2, 3], twoPlayerTokens: 0 }],
      costFromSpaces: [
        [0, 1],
        [2, 3],
      ],
      glassVp: 10,
      glassReward: { upgradeAssistant: true },
      glassTextKo: '10VP · 조수 골드 업그레이드',
      bookVp: 14,
      bookReward: { compass: 2 },
      bookTextKo: '14VP · 나침반 +2',
    },
    {
      tier: 8,
      costs: [{ coin: 1, arrowhead: 1, discard: 1 }, { jewel: 1, travel: ['ship'] }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 1 },
      ],
      glassVp: 13,
      glassReward: { draw: 1 },
      glassTextKo: '13VP · 카드 1드로우',
      bookVp: 18,
      bookReward: { draw: 1 },
      bookTextKo: '18VP · 카드 1드로우',
    },
    {
      tier: 9,
      costs: [{ tablet: 2, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 20,
      glassReward: {},
      glassTextKo: '폭포 사원 정상! (20/18/17/16 VP)',
      bookVp: 18,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // === 모험의 궤 / 뒤틀린 길: 부엉이 사원 (0..9단계, 정상 돋보기 25VP / 노트북 18VP) ===
  owl: [
    { tier: 0, costs: [], glassVp: 0, glassReward: {}, glassTextKo: '시작 지점', bookVp: 0, bookReward: {}, bookTextKo: '시작 지점' },
    {
      tier: 1,
      costs: [{ compass: 1, arrowhead: 1 }, { jewel: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }, { fromSpaces: [0], twoPlayerTokens: 0 }],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ compass: 1, tablet: 2 }, { jewel: 1 }, { tablet: 1, arrowhead: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }, { fromSpaces: [0, 1], twoPlayerTokens: 0 }],
      costFromSpaces: [[0], [0], [1]],
      costTargetSpaces: [0, 1, 1],
      glassVp: 2,
      glassReward: { upgrade: 1 },
      glassTextKo: '2VP · 자원 1단계 업그레이드',
      bookVp: 1,
      bookReward: { coin: 2 },
      bookTextKo: '1VP · 코인 +2',
    },
    {
      tier: 3,
      costs: [{ tablet: 1, arrowhead: 1 }, { tablet: 2, discard: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }, { fromSpaces: [1], twoPlayerTokens: 0 }],
      glassVp: 3,
      glassReward: { compass: 1 },
      glassTextKo: '3VP · 나침반 +1',
      bookVp: 1,
      bookReward: { coin: 2 },
      bookTextKo: '1VP · 코인 +2',
    },
    {
      tier: 4,
      costs: [{ jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }],
      glassVp: 4,
      glassReward: { compass: 1, exile: 1 },
      glassTextKo: '4VP · 나침반+1 · 1추방',
      bookVp: 2,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '2VP · 조수 골드 업그레이드',
    },
    {
      tier: 5,
      costs: [{ compass: 1, travel: ['boot'], idol: 1 }, { tablet: 2, jewel: 1 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
      ],
      glassVp: 8,
      glassReward: { draw: 1 },
      glassTextKo: '8VP · 카드 1드로우',
      bookVp: 7,
      bookReward: { compass: 1 },
      bookTextKo: '7VP · 나침반 +1',
    },
    {
      tier: 6,
      costs: [{ coin: 1, compass: 1, arrowhead: 1 }, { jewel: 1, discard: 1 }, { coin: 1, arrowhead: 1, travel: ['boot'] }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0, 1], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 11,
      glassReward: { compass: 1 },
      glassTextKo: '11VP · 나침반 +1',
      bookVp: 9,
      bookReward: { coin: 1, draw: 1 },
      bookTextKo: '9VP · 코인+1 · 1드로우',
    },
    {
      tier: 7,
      costs: [{ compass: 1, tablet: 2, arrowhead: 1 }, { arrowhead: 1, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1, 2], twoPlayerTokens: 1 }],
      costFromSpaces: [
        [0, 1],
        [1, 2],
      ],
      glassVp: 16,
      glassReward: { compass: 2 },
      glassTextKo: '16VP · 나침반 +2',
      bookVp: 12,
      bookReward: { arrowhead: 1 },
      bookTextKo: '12VP · 화살촉 +1',
    },
    {
      tier: 8,
      costs: [{ compass: 1, jewel: 1 }, { coin: 1, compass: 1, tablet: 2 }],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 1 },
        { fromSpaces: [0], twoPlayerTokens: 1 },
      ],
      glassVp: 20,
      glassReward: { compass: 2 },
      glassTextKo: '20VP · 나침반 +2',
      bookVp: 16,
      bookReward: { upgrade: 1 },
      bookTextKo: '16VP · 자원 1단계 업그레이드',
    },
    {
      tier: 9,
      costs: [{ tablet: 1, arrowhead: 2 }, { tablet: 2, jewel: 1 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 1, faceDown: true }],
      costFromSpaces: [[0], [1]],
      glassVp: 25,
      glassReward: {},
      glassTextKo: '부엉이 사원 정상! (25 VP)',
      bookVp: 18,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
  // === 모험의 궤 / 뒤틀린 길: 거미 사원 (0..8단계, 정상 31/29/28/27 VP, 제단 & 어둠의 석판) ===
  spider: [
    { tier: 0, costs: [], glassVp: 0, glassReward: {}, glassTextKo: '시작 지점', bookVp: 0, bookReward: {}, bookTextKo: '시작 지점' },
    {
      tier: 1,
      costs: [{ compass: 1, arrowhead: 1 }, { tablet: 2, travel: ['boot'] }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }],
      costFromSpaces: [[0], [0]],
      costTargetSpaces: [0, 0],
      glassVp: 1,
      glassReward: { coin: 1 },
      glassTextKo: '1VP · 코인 +1',
      bookVp: 0,
      bookReward: { hireAssistant: true },
      bookTextKo: '0VP · 실버 조수 고용',
    },
    {
      tier: 2,
      costs: [{ arrowhead: 1, discard: 1 }, { jewel: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 0 }, { fromSpaces: [0], twoPlayerTokens: 0 }],
      glassVp: 3,
      glassReward: { exile: 1 },
      glassTextKo: '3VP · 카드 1장 추방',
      bookVp: 3,
      bookReward: { draw: 1 },
      bookTextKo: '3VP · 카드 1드로우',
    },
    {
      tier: 3,
      costs: [{ tablet: 1, jewel: 1 }, { tablet: 2, arrowhead: 1 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 1 }, { fromSpaces: [1], twoPlayerTokens: 1 }],
      glassVp: 5,
      glassReward: { tablet: 1 },
      glassTextKo: '5VP · 석판 +1',
      bookVp: 4,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '4VP · 조수 골드 업그레이드',
    },
    {
      tier: 4,
      costs: [
        { arrowhead: 1, jewel: 1 },
        { arrowhead: 1, jewel: 1, travel: ['boot'] },
        { compass: 1, tablet: 1, idol: 1 },
      ],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 0 }, { fromSpaces: [1], twoPlayerTokens: 0 }],
      costFromSpaces: [[0], [1], [1]],
      costTargetSpaces: [0, 0, 1],
      glassVp: 8,
      glassReward: { upgradeAssistant: true },
      glassTextKo: '8VP · 조수 골드 업그레이드',
      bookVp: 8,
      bookReward: { coin: 1 },
      bookTextKo: '8VP · 코인 +1',
    },
    {
      tier: 5,
      costs: [
        { tablet: 1, arrowhead: 1, travel: ['plane'] },
        { tablet: 2, jewel: 1 },
        { coin: 1, tablet: 1, jewel: 1 },
      ],
      spaces: [
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [0], twoPlayerTokens: 0 },
        { fromSpaces: [1], twoPlayerTokens: 0 },
      ],
      glassVp: 12,
      glassReward: { draw: 1 },
      glassTextKo: '12VP · 카드 1드로우',
      bookVp: 11,
      bookReward: { upgrade: 1 },
      bookTextKo: '11VP · 자원 1단계 업그레이드',
    },
    {
      tier: 6,
      costs: [
        { coin: 1, tablet: 1, arrowhead: 1, travel: ['boot'] },
        { arrowhead: 1, jewel: 1 },
        { coin: 1, arrowhead: 1, jewel: 1 },
      ],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 1 }, { fromSpaces: [1, 2], twoPlayerTokens: 1 }],
      costFromSpaces: [[0], [1], [2]],
      costTargetSpaces: [0, 1, 1],
      glassVp: 15,
      glassReward: { refreshGuardianBoon: 1 },
      glassTextKo: '15VP · 수호자 축복 1개 재준비',
      bookVp: 17,
      bookReward: { upgradeAssistant: true },
      bookTextKo: '17VP · 조수 골드 업그레이드',
    },
    {
      tier: 7,
      costs: [{ coin: 1, arrowhead: 1, jewel: 1 }, { tablet: 1, arrowhead: 2 }],
      spaces: [{ fromSpaces: [0, 1], twoPlayerTokens: 1 }],
      costFromSpaces: [[0], [1]],
      glassVp: 20,
      glassReward: { darkTablet: 1 },
      glassTextKo: '20VP · 어둠의 석판 +1',
      bookVp: 22,
      bookReward: { upgrade: 2 },
      bookTextKo: '22VP · 자원 2단계 업그레이드',
    },
    {
      tier: 8,
      costs: [{ jewel: 3 }],
      spaces: [{ fromSpaces: [0], twoPlayerTokens: 2, faceDown: true }],
      glassVp: 31,
      glassReward: {},
      glassTextKo: '거미 사원 정상! (31/29/28/27 VP)',
      bookVp: 22,
      bookReward: {},
      bookTextKo: '노트북 최대 단계 도달',
    },
  ],
};

export interface TempleTileVariantDef {
  id: TempleVariantId;
  vp: 11 | 6 | 2;
  labelKo: string;
  cost: Partial<Record<ResourceKey, number>>;
  travelCost?: TravelIcon[];
}

function mergeCosts(
  ...parts: Array<Partial<Record<ResourceKey, number>>>
): Partial<Record<ResourceKey, number>> {
  const out: Partial<Record<ResourceKey, number>> = {};
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      if (!v) continue;
      const key = k as ResourceKey;
      out[key] = (out[key] ?? 0) + v;
    }
  }
  return out;
}

const TEMPLE_BASE_COSTS: Record<
  TempleBoardId,
  {
    a: Partial<Record<ResourceKey, number>>;
    b: Partial<Record<ResourceKey, number>>;
    c: Partial<Record<ResourceKey, number>>;
  }
> = {
  bird: {
    a: { coin: 1, tablet: 2 },
    b: { jewel: 1 },
    c: { compass: 1, arrowhead: 1 },
  },
  snake: {
    a: { compass: 1, tablet: 2 },
    b: { jewel: 1 },
    c: { coin: 1, arrowhead: 1 },
  },
  monkey: {
    a: { coin: 1, tablet: 2 },
    b: { jewel: 1 },
    c: { coin: 1, arrowhead: 1 },
  },
  lizard: {
    a: { coin: 1, compass: 1, tablet: 1 },
    b: { jewel: 1 },
    c: { tablet: 1, arrowhead: 1 },
  },
  tree: {
    a: { compass: 1, arrowhead: 1 },
    b: { tablet: 1 },
    c: { jewel: 1 },
  },
  waterfall: {
    a: { coin: 1, tablet: 2 },
    b: { arrowhead: 1 },
    c: { jewel: 1 },
  },
  owl: {
    a: { tablet: 2 },
    b: { jewel: 1 },
    c: { arrowhead: 1 },
  },
  spider: {
    a: { coin: 1, tablet: 2 },
    b: { jewel: 1 },
    c: { compass: 1, arrowhead: 1 },
  },
};

/** 사원 정상(최종 단계) 도달자용 사원 승점 타일 6더미 (피라미드 누적 비용) */
export const TEMPLE_TILE_VARIANTS: Record<TempleBoardId, TempleTileVariantDef[]> = {
  bird: [
    {
      id: 'vp11_abc',
      vp: 11,
      labelKo: '금 사원 타일 (전체 A+B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.bird.a, TEMPLE_BASE_COSTS.bird.b, TEMPLE_BASE_COSTS.bird.c),
    },
    {
      id: 'vp6_ab',
      vp: 6,
      labelKo: '은 사원 타일 좌 (A+B)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.bird.a, TEMPLE_BASE_COSTS.bird.b),
    },
    {
      id: 'vp6_bc',
      vp: 6,
      labelKo: '은 사원 타일 우 (B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.bird.b, TEMPLE_BASE_COSTS.bird.c),
    },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.bird.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.bird.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.bird.c },
  ],
  snake: [
    {
      id: 'vp11_abc',
      vp: 11,
      labelKo: '금 사원 타일 (전체 A+B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.snake.a, TEMPLE_BASE_COSTS.snake.b, TEMPLE_BASE_COSTS.snake.c),
    },
    {
      id: 'vp6_ab',
      vp: 6,
      labelKo: '은 사원 타일 좌 (A+B)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.snake.a, TEMPLE_BASE_COSTS.snake.b),
    },
    {
      id: 'vp6_bc',
      vp: 6,
      labelKo: '은 사원 타일 우 (B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.snake.b, TEMPLE_BASE_COSTS.snake.c),
    },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.snake.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.snake.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.snake.c },
  ],
  monkey: [
    {
      id: 'vp11_abc',
      vp: 11,
      labelKo: '금 사원 타일 (전체 A+B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.monkey.a, TEMPLE_BASE_COSTS.monkey.b, TEMPLE_BASE_COSTS.monkey.c),
    },
    {
      id: 'vp6_ab',
      vp: 6,
      labelKo: '은 사원 타일 좌 (A+B)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.monkey.a, TEMPLE_BASE_COSTS.monkey.b),
    },
    {
      id: 'vp6_bc',
      vp: 6,
      labelKo: '은 사원 타일 우 (B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.monkey.b, TEMPLE_BASE_COSTS.monkey.c),
    },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.monkey.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.monkey.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.monkey.c },
  ],
  lizard: [
    {
      id: 'vp11_abc',
      vp: 11,
      labelKo: '금 사원 타일 (전체 A+B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.lizard.a, TEMPLE_BASE_COSTS.lizard.b, TEMPLE_BASE_COSTS.lizard.c),
    },
    {
      id: 'vp6_ab',
      vp: 6,
      labelKo: '은 사원 타일 좌 (A+B)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.lizard.a, TEMPLE_BASE_COSTS.lizard.b),
    },
    {
      id: 'vp6_bc',
      vp: 6,
      labelKo: '은 사원 타일 우 (B+C)',
      cost: mergeCosts(TEMPLE_BASE_COSTS.lizard.b, TEMPLE_BASE_COSTS.lizard.c),
    },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.lizard.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.lizard.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.lizard.c },
  ],
  tree: [
    { id: 'vp11_abc', vp: 11, labelKo: '금 사원 타일 (전체 A+B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.tree.a, TEMPLE_BASE_COSTS.tree.b, TEMPLE_BASE_COSTS.tree.c), travelCost: ['plane'] },
    { id: 'vp6_ab', vp: 6, labelKo: '은 사원 타일 좌 (A+B)', cost: mergeCosts(TEMPLE_BASE_COSTS.tree.a, TEMPLE_BASE_COSTS.tree.b), travelCost: ['plane'] },
    { id: 'vp6_bc', vp: 6, labelKo: '은 사원 타일 우 (B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.tree.b, TEMPLE_BASE_COSTS.tree.c), travelCost: ['plane'] },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.tree.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.tree.b, travelCost: ['plane'] },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.tree.c },
  ],
  waterfall: [
    { id: 'vp11_abc', vp: 11, labelKo: '금 사원 타일 (전체 A+B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.waterfall.a, TEMPLE_BASE_COSTS.waterfall.b, TEMPLE_BASE_COSTS.waterfall.c), travelCost: ['boot'] },
    { id: 'vp6_ab', vp: 6, labelKo: '은 사원 타일 좌 (A+B)', cost: mergeCosts(TEMPLE_BASE_COSTS.waterfall.a, TEMPLE_BASE_COSTS.waterfall.b), travelCost: ['boot'] },
    { id: 'vp6_bc', vp: 6, labelKo: '은 사원 타일 우 (B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.waterfall.b, TEMPLE_BASE_COSTS.waterfall.c), travelCost: ['boot'] },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.waterfall.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.waterfall.b, travelCost: ['boot'] },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.waterfall.c },
  ],
  owl: [
    { id: 'vp11_abc', vp: 11, labelKo: '금 사원 타일 (전체 A+B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.owl.a, TEMPLE_BASE_COSTS.owl.b, TEMPLE_BASE_COSTS.owl.c) },
    { id: 'vp6_ab', vp: 6, labelKo: '은 사원 타일 좌 (A+B)', cost: mergeCosts(TEMPLE_BASE_COSTS.owl.a, TEMPLE_BASE_COSTS.owl.b) },
    { id: 'vp6_bc', vp: 6, labelKo: '은 사원 타일 우 (B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.owl.b, TEMPLE_BASE_COSTS.owl.c) },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.owl.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.owl.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.owl.c },
  ],
  spider: [
    { id: 'vp11_abc', vp: 11, labelKo: '금 사원 타일 (전체 A+B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.spider.a, TEMPLE_BASE_COSTS.spider.b, TEMPLE_BASE_COSTS.spider.c) },
    { id: 'vp6_ab', vp: 6, labelKo: '은 사원 타일 좌 (A+B)', cost: mergeCosts(TEMPLE_BASE_COSTS.spider.a, TEMPLE_BASE_COSTS.spider.b) },
    { id: 'vp6_bc', vp: 6, labelKo: '은 사원 타일 우 (B+C)', cost: mergeCosts(TEMPLE_BASE_COSTS.spider.b, TEMPLE_BASE_COSTS.spider.c) },
    { id: 'vp2_a', vp: 2, labelKo: '청동 사원 타일 좌 (A)', cost: TEMPLE_BASE_COSTS.spider.a },
    { id: 'vp2_b', vp: 2, labelKo: '청동 사원 타일 중 (B)', cost: TEMPLE_BASE_COSTS.spider.b },
    { id: 'vp2_c', vp: 2, labelKo: '청동 사원 타일 우 (C)', cost: TEMPLE_BASE_COSTS.spider.c },
  ],
};

/** 인원 수(2..4인)별 사원 승점 타일 더미 수량 (각 더미 n장: 11점 n, 6점 2n, 2점 3n) */
export function createInitialTempleStacks(playerCount = 2): Record<TempleVariantId, number> {
  const n = Math.max(2, Math.min(4, playerCount));
  return {
    vp11_abc: n,
    vp6_ab: n,
    vp6_bc: n,
    vp2_a: n,
    vp2_b: n,
    vp2_c: n,
  };
}

export function summarizeTempleSupply(
  stacks: Record<TempleVariantId, number>,
): { vp11: number; vp6: number; vp2: number } {
  return {
    vp11: stacks.vp11_abc,
    vp6: stacks.vp6_ab + stacks.vp6_bc,
    vp2: stacks.vp2_a + stacks.vp2_b + stacks.vp2_c,
  };
}

/** 사원 타일 등급별 대표 최소 비용 (하위 호환용) */
export const TEMPLE_TILE_COSTS: Record<
  TempleBoardId,
  Record<11 | 6 | 2, Partial<Record<ResourceKey, number>>>
> = {
  bird: {
    11: mergeCosts(TEMPLE_BASE_COSTS.bird.a, TEMPLE_BASE_COSTS.bird.b, TEMPLE_BASE_COSTS.bird.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.bird.a, TEMPLE_BASE_COSTS.bird.b),
    2: TEMPLE_BASE_COSTS.bird.b,
  },
  snake: {
    11: mergeCosts(TEMPLE_BASE_COSTS.snake.a, TEMPLE_BASE_COSTS.snake.b, TEMPLE_BASE_COSTS.snake.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.snake.a, TEMPLE_BASE_COSTS.snake.b),
    2: TEMPLE_BASE_COSTS.snake.b,
  },
  monkey: {
    11: mergeCosts(TEMPLE_BASE_COSTS.monkey.a, TEMPLE_BASE_COSTS.monkey.b, TEMPLE_BASE_COSTS.monkey.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.monkey.a, TEMPLE_BASE_COSTS.monkey.b),
    2: TEMPLE_BASE_COSTS.monkey.b,
  },
  lizard: {
    11: mergeCosts(TEMPLE_BASE_COSTS.lizard.a, TEMPLE_BASE_COSTS.lizard.b, TEMPLE_BASE_COSTS.lizard.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.lizard.a, TEMPLE_BASE_COSTS.lizard.b),
    2: TEMPLE_BASE_COSTS.lizard.b,
  },
  tree: {
    11: mergeCosts(TEMPLE_BASE_COSTS.tree.a, TEMPLE_BASE_COSTS.tree.b, TEMPLE_BASE_COSTS.tree.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.tree.a, TEMPLE_BASE_COSTS.tree.b),
    2: TEMPLE_BASE_COSTS.tree.b,
  },
  waterfall: {
    11: mergeCosts(TEMPLE_BASE_COSTS.waterfall.a, TEMPLE_BASE_COSTS.waterfall.b, TEMPLE_BASE_COSTS.waterfall.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.waterfall.a, TEMPLE_BASE_COSTS.waterfall.b),
    2: TEMPLE_BASE_COSTS.waterfall.b,
  },
  owl: {
    11: mergeCosts(TEMPLE_BASE_COSTS.owl.a, TEMPLE_BASE_COSTS.owl.b, TEMPLE_BASE_COSTS.owl.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.owl.a, TEMPLE_BASE_COSTS.owl.b),
    2: TEMPLE_BASE_COSTS.owl.b,
  },
  spider: {
    11: mergeCosts(TEMPLE_BASE_COSTS.spider.a, TEMPLE_BASE_COSTS.spider.b, TEMPLE_BASE_COSTS.spider.c),
    6: mergeCosts(TEMPLE_BASE_COSTS.spider.a, TEMPLE_BASE_COSTS.spider.b),
    2: TEMPLE_BASE_COSTS.spider.b,
  },
};

export const TEMPLE_REACH_VP = [23, 21, 20, 19] as const;

export const TEMPLE_REACH_VP_BY_BOARD: Record<TempleBoardId, readonly [number, number, number, number]> = {
  bird: [23, 21, 20, 19],
  snake: [23, 21, 20, 19],
  monkey: [23, 21, 20, 19],
  lizard: [28, 26, 25, 24],
  tree: [27, 25, 24, 23],
  waterfall: [20, 18, 17, 16],
  owl: [25, 25, 25, 25],
  spider: [31, 29, 28, 27],
};

export function getTempleTopTier(boardId: TempleBoardId): number {
  return RESEARCH_TRACKS[boardId].length - 1;
}

/** 공식 솔로 라이벌 타일 세트 */
export const RIVAL_BASE_TILES: RivalTileDef[] = [
  {
    id: 'solo-1-base',
    difficulty: 'green',
    kind: 'base',
    imagePath: 'solo/solo-1-base.jpg',
    titleKo: '라이벌 캠프 탐사 (코인)',
    descKo: '코인 캠프에 탐험가 1명을 배치합니다.',
    resource: 'coin',
  },
  {
    id: 'solo-2-base',
    difficulty: 'green',
    kind: 'base',
    imagePath: 'solo/solo-2-base.jpg',
    titleKo: '라이벌 캠프 탐사 (나침반)',
    descKo: '나침반 캠프에 탐험가 1명을 배치합니다.',
    resource: 'compass',
  },
  {
    id: 'solo-3-base',
    difficulty: 'green',
    kind: 'base',
    imagePath: 'solo/solo-3-base.jpg',
    titleKo: '라이벌 캠프 탐사 (석판)',
    descKo: '석판 캠프에 탐험가 1명을 배치합니다.',
    resource: 'tablet',
  },
  {
    id: 'solo-4-base',
    difficulty: 'green',
    kind: 'base',
    imagePath: 'solo/solo-4-base.jpg',
    titleKo: '라이벌 캠프 탐사 (화살촉)',
    descKo: '화살촉 캠프에 탐험가 1명을 배치합니다.',
    resource: 'arrowhead',
  },
  {
    id: 'solo-5-base',
    difficulty: 'green',
    kind: 'base',
    imagePath: 'solo/solo-5-base.jpg',
    titleKo: '라이벌 캠프 탐사 (보석)',
    descKo: '보석 캠프에 탐험가 1명을 배치합니다.',
    resource: 'jewel',
  },
];

export const RIVAL_ACTION_TILES: Record<1 | 2 | 3 | 4 | 5, Record<'green' | 'red' | 'purple', RivalTileDef>> = {
  1: {
    green: {
      id: 'solo-1-green',
      difficulty: 'green',
      kind: 'dig',
      imagePath: 'solo/solo-1.jpg',
      titleKo: '라이벌 유적지 발굴',
      descKo: '라운드별 발굴지(I~III: I단계+우상, IV: II단계, V: 행동 없음)에 탐험가를 보냅니다.',
    },
    red: {
      id: 'solo-1-red',
      difficulty: 'red',
      kind: 'dig',
      imagePath: 'solo/solo-1-red.jpg',
      titleKo: '정예 라이벌 유적지 발굴',
      descKo: '전 라운드에 걸쳐 높은 단계 발굴지를 점유하고 우상을 가져갑니다.',
    },
    purple: {
      id: 'solo-1-purple',
      difficulty: 'purple',
      kind: 'dig',
      imagePath: 'solo/solo-1-purple.jpg',
      titleKo: '마스터 라이벌 유적지 발굴',
      descKo: '발굴지 점유 및 보너스 점수를 획득합니다.',
    },
  },
  2: {
    green: {
      id: 'solo-2-green',
      difficulty: 'green',
      kind: 'research',
      imagePath: 'solo/solo-2.jpg',
      titleKo: '라이벌 연구 & 조수 확보',
      descKo: '연구 트랙 돋보기 1칸 전진 + 공급처 조수 1명 제거 (5라운드 제외).',
    },
    red: {
      id: 'solo-2-red',
      difficulty: 'red',
      kind: 'research',
      imagePath: 'solo/solo-2-red.jpg',
      titleKo: '정예 라이벌 연구 & 조수 확보',
      descKo: '전 라운드 돋보기 전진 + 공급처 조수 제거.',
    },
    purple: {
      id: 'solo-2-purple',
      difficulty: 'purple',
      kind: 'research',
      imagePath: 'solo/solo-2-purple.jpg',
      titleKo: '마스터 라이벌 2칸 연구',
      descKo: '5라운드 포함 돋보기·노트북 전진 및 조수 제거.',
    },
  },
  3: {
    green: {
      id: 'solo-3-green',
      difficulty: 'green',
      kind: 'guardian',
      imagePath: 'solo/solo-3.jpg',
      titleKo: '라이벌 수호자 극복',
      descKo: '보드 위 수호자 1마리를 제거(또는 돋보기 전진)합니다.',
    },
    red: {
      id: 'solo-3-red',
      difficulty: 'red',
      kind: 'guardian',
      imagePath: 'solo/solo-3-red.jpg',
      titleKo: '정예 라이벌 수호자 극복',
      descKo: '전 라운드 수호자 1마리를 제거하거나 연구를 전진합니다.',
    },
    purple: {
      id: 'solo-3-purple',
      difficulty: 'purple',
      kind: 'guardian',
      imagePath: 'solo/solo-3-purple.jpg',
      titleKo: '마스터 라이벌 수호자 & 노트북',
      descKo: '수호자 극복과 노트북 전진을 동시에 시도합니다.',
    },
  },
  4: {
    green: {
      id: 'solo-4-green',
      difficulty: 'green',
      kind: 'exile_item',
      imagePath: 'solo/solo-4.jpg',
      titleKo: '라이벌 도구 시장 견제',
      descKo: '도구 시장에서 1장을 추방하고(2VP), 보라 타일 조건 시 추가 추방합니다.',
    },
    red: {
      id: 'solo-4-red',
      difficulty: 'red',
      kind: 'exile_item',
      imagePath: 'solo/solo-4-red.jpg',
      titleKo: '정예 라이벌 도구 견제',
      descKo: '도구 시장 최고가 카드를 추방합니다.',
    },
    purple: {
      id: 'solo-4-purple',
      difficulty: 'purple',
      kind: 'exile_item',
      imagePath: 'solo/solo-4-purple.jpg',
      titleKo: '마스터 라이벌 도구·유물 견제',
      descKo: '도구 1장 추방 + 유물 1장 추가 견제.',
    },
  },
  5: {
    green: {
      id: 'solo-5-green',
      difficulty: 'green',
      kind: 'exile_artifact',
      imagePath: 'solo/solo-5.jpg',
      titleKo: '라이벌 유물 시장 견제',
      descKo: '유물 시장에서 1장을 추방하고 2VP를 얻습니다.',
    },
    red: {
      id: 'solo-5-red',
      difficulty: 'red',
      kind: 'exile_artifact',
      imagePath: 'solo/solo-5-red.jpg',
      titleKo: '정예 라이벌 유물 견제',
      descKo: '유물 시장 카드를 추방하고 점수를 얻습니다.',
    },
    purple: {
      id: 'solo-5-purple',
      difficulty: 'purple',
      kind: 'exile_artifact',
      imagePath: 'solo/solo-5-purple.jpg',
      titleKo: '마스터 라이벌 유물·도구 견제',
      descKo: '유물 1장 추방 + 도구 1장 추가 견제.',
    },
  },
};

export const RIVAL_OBJECTIVES = [
  { id: 'obj-1', imagePath: 'solo/obj-1.jpg', titleKo: '목표: 조수 2명 이상 확보', vp: 2 },
  { id: 'obj-2', imagePath: 'solo/obj-2.jpg', titleKo: '목표: 도구 4장 이상 견제', vp: 2 },
  { id: 'obj-3', imagePath: 'solo/obj-3.jpg', titleKo: '목표: 유물 4장 이상 견제', vp: 2 },
  { id: 'obj-4', imagePath: 'solo/obj-4.jpg', titleKo: '목표: 우상 다수 확보', vp: 2 },
  { id: 'obj-5', imagePath: 'solo/obj-5.jpg', titleKo: '목표: 연구 트랙 선두', vp: 2 },
];

/** 연구 트랙 공통 헬퍼: 현재 단계에서 전진할 다음 단계 번호 반환 (원숭이·폭포 사원은 돋보기 3→5 좌측 전용 분기) */
export function getNextResearchTier(
  boardId: TempleBoardId,
  track: 'glass' | 'book',
  curTier: number,
): number | null {
  const topTier = getTempleTopTier(boardId);
  const maxTier = track === 'glass' ? topTier : topTier - 1;
  if (curTier >= maxTier) return null;
  if ((boardId === 'monkey' || boardId === 'waterfall') && track === 'glass' && curTier === 3) {
    return 5;
  }
  return curTier + 1;
}

export interface ResearchCostOptionMeta {
  valid: boolean;
  nextTier: number;
  targetSpaceIdx: number;
  allowedForTrack: boolean;
  connected: boolean;
  labelKo?: string;
}

/** 연구 트랙 비용 옵션의 도착 칸·트랙 허용 여부·이전 칸 연결 여부를 단일 진실 공급원으로 검증 */
export function getResearchCostOptionMeta(
  boardId: TempleBoardId,
  track: 'glass' | 'book',
  curTier: number,
  curSpaceRaw: number | undefined,
  costIndex: number,
): ResearchCostOptionMeta {
  const nextTier = getNextResearchTier(boardId, track, curTier);
  if (nextTier === null) {
    return { valid: false, nextTier: curTier, targetSpaceIdx: 0, allowedForTrack: false, connected: false };
  }
  const trackDefs = RESEARCH_TRACKS[boardId];
  const tierDef = trackDefs[nextTier];
  if (!tierDef || costIndex < 0 || costIndex >= tierDef.costs.length) {
    return { valid: false, nextTier, targetSpaceIdx: 0, allowedForTrack: false, connected: false };
  }
  const spaces = tierDef.spaces ?? [];
  const targetSpaceIdx = tierDef.costTargetSpaces?.[costIndex] ?? (spaces.length === 1 ? 0 : costIndex);
  const targetSpace = spaces[targetSpaceIdx];
  if (spaces.length > 0 && !targetSpace) {
    return { valid: false, nextTier, targetSpaceIdx, allowedForTrack: false, connected: false };
  }

  const costTracks = tierDef.costAllowedTracks?.[costIndex];
  const spaceTracks = targetSpace?.allowedTracks;
  const allowedForTrack =
    (!costTracks || costTracks.includes(track)) && (!spaceTracks || spaceTracks.includes(track));

  const prevSpacesLen = trackDefs[curTier]?.spaces?.length ?? 1;
  const curSpace = curTier === 0 ? 0 : Math.max(0, Math.min(curSpaceRaw ?? 0, Math.max(0, prevSpacesLen - 1)));
  const allowedFrom = tierDef.costFromSpaces?.[costIndex] ?? targetSpace?.fromSpaces ?? [];
  const connected = curTier === 0 ? true : allowedFrom.includes(curSpace);

  let labelKo: string | undefined;
  if (boardId === 'monkey') {
    if (nextTier === 4 && targetSpaceIdx === 0) labelKo = '[📓 우측 하단 칸] ';
    else if (nextTier === 5 && targetSpaceIdx === 0) labelKo = '[🔍 좌측 유물 칸] ';
    else if (nextTier === 5 && targetSpaceIdx === 1) labelKo = '[📓 우측 상단 칸] ';
  } else if (boardId === 'waterfall') {
    if (nextTier === 4 && targetSpaceIdx === 0) labelKo = '[📓 우측 하단 칸] ';
    else if (nextTier === 5 && targetSpaceIdx === 0) labelKo = '[🔍 좌측 유적지 칸] ';
    else if (nextTier === 5 && targetSpaceIdx === 1) labelKo = '[📓 우측 상단 칸] ';
  }
  if (!labelKo) {
    const count = tierDef.costs.length;
    if (count === 2) labelKo = costIndex === 0 ? '[좌] ' : '[우] ';
    else if (count === 3) labelKo = ['[좌] ', '[중] ', '[우] '][costIndex];
    else if (count === 4) labelKo = ['[1·좌] ', '[2] ', '[3] ', '[4·우] '][costIndex];
  }

  return { valid: true, nextTier, targetSpaceIdx, allowedForTrack, connected, labelKo };
}

/** 현재 연구 마커가 위치한 단계·세부 칸의 한국어 위치 라벨 */
export function getResearchSpacePositionLabel(
  boardId: TempleBoardId,
  tier: number,
  spaceIdxRaw: number | undefined,
): string {
  if (tier <= 0) return '0단계 시작점';
  const topTier = getTempleTopTier(boardId);
  if (tier >= topTier) return `${topTier}단계 사원 정상`;
  const spaces = RESEARCH_TRACKS[boardId][tier]?.spaces ?? [];
  const spaceIdx = Math.max(0, Math.min(spaceIdxRaw ?? 0, Math.max(0, spaces.length - 1)));
  if (boardId === 'monkey') {
    if (tier === 4) return '4단계 · 우측 하단 칸(📓 전용)';
    if (tier === 5 && spaceIdx === 0) return '5단계 · 좌측 유물 칸(🔍 전용)';
    if (tier === 5 && spaceIdx === 1) return '5단계 · 우측 상단 칸(📓 전용)';
  } else if (boardId === 'waterfall') {
    if (tier === 4) return '4단계 · 우측 하단 칸(📓 전용)';
    if (tier === 5 && spaceIdx === 0) return '5단계 · 좌측 유적지 칸(🔍 전용)';
    if (tier === 5 && spaceIdx === 1) return '5단계 · 우측 상단 칸(📓 전용)';
  }
  if (spaces.length <= 1) return `${tier}단계`;
  if (spaces.length === 2) return `${tier}단계 · ${spaceIdx === 0 ? '좌측' : '우측'} 칸`;
  if (spaces.length === 3) return `${tier}단계 · ${['좌측', '중앙', '우측'][spaceIdx] ?? ''} 칸`;
  return `${tier}단계 · ${spaceIdx + 1}번 칸`;
}

/** 거미 사원 유물 제단 5곳 정의 (연구 트랙 2~6단계 진입 시 발동) */
export const SPIDER_ALTAR_DEFS: Array<{ id: number; triggerTier: number; vp: number }> = [
  { id: 0, triggerTier: 2, vp: 2 },
  { id: 1, triggerTier: 3, vp: 2 },
  { id: 2, triggerTier: 4, vp: 3 },
  { id: 3, triggerTier: 5, vp: 3 },
  { id: 4, triggerTier: 6, vp: 4 },
];

/** 부엉이 사원 둥지 퍼즐 보너스 & 좌측 동굴 보너스 (칸 키: "tier-spaceIdx") */
export const OWL_NEST_BONUSES: Record<string, { vp: number; caveReward?: ResourceBundle; labelKo: string }> = {
  '1-0': { vp: 1, labelKo: '둥지 +1VP' },
  '1-1': { vp: 1, labelKo: '둥지 +1VP' },
  '2-1': { vp: 2, labelKo: '둥지 +2VP' },
  '3-0': { vp: 2, caveReward: { compass: 1 }, labelKo: '둥지 +2VP · 동굴 나침반+1' },
  '3-1': { vp: 3, labelKo: '둥지 +3VP' },
  '4-0': { vp: 3, labelKo: '둥지 +3VP' },
  '5-0': { vp: 1, caveReward: { tablet: 1 }, labelKo: '둥지 +1VP · 동굴 석판+1' },
  '5-1': { vp: 2, labelKo: '둥지 +2VP' },
  '6-1': { vp: 3, labelKo: '둥지 +3VP' },
  '8-0': { vp: 2, labelKo: '둥지 +2VP' },
  '8-1': { vp: 2, labelKo: '둥지 +2VP' },
};

/** 나무 사원 3단계(붉은 동굴)·5단계(파란 동굴) 4개 우상 제단 택1 보상 (실물 보드 1:1) */
export const TREE_PEDESTAL_REWARDS: Record<3 | 5, Array<{ index: number; labelKo: string; reward: ResourceBundle }>> = {
  3: [
    { index: 0, labelKo: '제단 1: 수호자 1마리 무료 극복', reward: { freeGuardian: true } },
    { index: 1, labelKo: '제단 2: I단계 발굴지 무료 발동', reward: { freeL1Site: true } },
    { index: 2, labelKo: '제단 3: 도구 -2코인 할인 구매', reward: { discountItem: 2 } },
    { index: 3, labelKo: '제단 4: 유물 무료 획득', reward: { freeArtifact: true } },
  ],
  5: [
    { index: 0, labelKo: '제단 1: 기본 캠프 무료 발동 · 카드 1장 추방', reward: { freeBasicSite: true, exile: 1 } },
    { index: 1, labelKo: '제단 2: 카드 2장 드로우', reward: { draw: 2 } },
    { index: 2, labelKo: '제단 3: 나침반 +1 · 화살촉 +1', reward: { compass: 1, arrowhead: 1 } },
    { index: 3, labelKo: '제단 4: 보석 +1', reward: { jewel: 1 } },
  ],
};
