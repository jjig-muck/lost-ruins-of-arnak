import type { AssistantDef, GuardianDef, IdolDef, SiteDef } from '../types/arnak';

/** 〈모험의 궤 / 뒤틀린 길 (Twisted Paths)〉 조수 8종 (실물 tp_assistants.jpg 1:1 판독) */
export const TP_ASSISTANTS: AssistantDef[] = [
  {
    id: 'tp-asst-1',
    nameKo: '귀족 감정사',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass1-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass1-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 자원 1단계 업그레이드',
    goldTextKo: '⚡ 석판 2개',
  },
  {
    id: 'tp-asst-2',
    nameKo: '여성 드라이버',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass2-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass2-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 1개 또는 자동차 이동 아이콘 1',
    goldTextKo: '⚡ 나침반 2개 또는 자동차 이동 아이콘 2',
  },
  {
    id: 'tp-asst-3',
    nameKo: '노장 정찰대장',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass3-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass3-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1개',
    goldTextKo: '⚡ 카드 1장 드로우 (덱 맨 위)',
  },
  {
    id: 'tp-asst-4',
    nameKo: '암벽 등반가',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass4-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass4-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 나침반 1개 또는 신발 이동 아이콘 1',
    goldTextKo: '⚡ 신발 1 → 보석 1개',
  },
  {
    id: 'tp-asst-5',
    nameKo: '현장 사진작가',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass5-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass5-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 석판 1개',
    goldTextKo: '⚡ 화살촉 1개',
  },
  {
    id: 'tp-asst-6',
    nameKo: '뱀 조련사',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass6-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass6-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 공포 1장 + 화살촉 1개',
    goldTextKo: '⚡ 카드 1장 추방 + 석판 1개',
  },
  {
    id: 'tp-asst-7',
    nameKo: '낙하산 대원',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass7-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass7-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 1개 또는 신발 이동 아이콘 1',
    goldTextKo: '⚡ 나침반 1개 + 비행기 이동 아이콘 1',
  },
  {
    id: 'tp-asst-8',
    nameKo: '급류 뱃사공',
    silverImagePath: 'expansions/tp/assistants/CardCustom-tpass8-silver.jpg',
    goldImagePath: 'expansions/tp/assistants/CardCustom-tpass8-gold.jpg',
    isFreeAction: true,
    silverTextKo: '⚡ 코인 1개 또는 배 이동 아이콘 1',
    goldTextKo: '⚡ 나침반 2개 또는 배 이동 아이콘 2',
  },
];

/** 〈모험의 궤 / 뒤틀린 길〉 수호자 4종 (실물 tp_guardians.jpg 1:1 판독) */
export const TP_GUARDIANS: GuardianDef[] = [
  {
    id: 'tp-guard-1',
    nameKo: '붉은 매',
    imagePath: 'expansions/tp/guardians/CardCustom-28dfe8.png',
    overcomeCost: { discard: 1, resources: { jewel: 1 } },
    boonType: 'free_draw',
    boonTextKo: '⚡ 카드 1장 드로우',
  },
  {
    id: 'tp-guard-2',
    nameKo: '화염 거미',
    imagePath: 'expansions/tp/guardians/CardCustom-28dfe9.png',
    overcomeCost: { travel: ['boot', 'boot'], resources: { tablet: 1 } },
    boonType: 'free_coin',
    boonTextKo: '⚡ 코인 1개',
  },
  {
    id: 'tp-guard-3',
    nameKo: '심해 사룡',
    imagePath: 'expansions/tp/guardians/CardCustom-28dfea.png',
    overcomeCost: { travel: ['ship'], resources: { compass: 1, arrowhead: 1 } },
    boonType: 'travel_ship',
    boonTextKo: '⚡ 배 이동 아이콘 1',
  },
  {
    id: 'tp-guard-4',
    nameKo: '초록 사마귀',
    imagePath: 'expansions/tp/guardians/CardCustom-8fd9db.png',
    overcomeCost: { travel: ['car'], resources: { compass: 1, arrowhead: 1 } },
    boonType: 'travel_car',
    boonTextKo: '⚡ 자동차 이동 아이콘 1',
  },
];

/** 〈모험의 궤 / 뒤틀린 길〉 I단계 2곳 + II단계 2곳 (실물 PNG 1:1 판독 · 공급처 조수 실버/골드 발동) */
export const TP_SITES_L1: SiteDef[] = [
  {
    id: 'tp-site-l1-1',
    tier: 'level1',
    nameKo: '아치 수로',
    imagePath: 'expansions/tp/sites/l1-CardCustom-1eee42.png',
    travelCost: ['ship'],
    reward: { compass: 1, useSupplyAssistantGold: true },
  },
  {
    id: 'tp-site-l1-2',
    tier: 'level1',
    nameKo: '황금 열주',
    imagePath: 'expansions/tp/sites/l1-CardCustom-9b43e6.png',
    travelCost: ['car'],
    reward: { coin: 1, tablet: 1, useSupplyAssistantSilver: true },
  },
];

export const TP_SITES_L2: SiteDef[] = [
  {
    id: 'tp-site-l2-1',
    tier: 'level2',
    nameKo: '청옥 비조 신전',
    imagePath: 'expansions/tp/sites/l2-Card-196176.png',
    travelCost: ['ship', 'ship'],
    reward: { arrowhead: 2, useSupplyAssistantSilver: true },
  },
  {
    id: 'tp-site-l2-2',
    tier: 'level2',
    nameKo: '진홍 거석 동굴',
    imagePath: 'expansions/tp/sites/l2-Card-4bae7c.png',
    travelCost: ['car', 'car'],
    reward: { jewel: 1, useSupplyAssistantGold: true },
  },
];

export const ALL_TP_SITES: SiteDef[] = [...TP_SITES_L1, ...TP_SITES_L2];

/** 〈모험의 궤 / 뒤틀린 길〉 우상 10개 (실물 tp_idols.jpg 1:1 판독) */
export const TP_IDOLS: IdolDef[] = [
  { id: 'tp-idol-1', imagePath: 'expansions/tp/idols/Card-tpidol1.png', nameKo: '나침반 우상', bonus: 'compass', textKo: '즉시 나침반 +1' },
  { id: 'tp-idol-2', imagePath: 'expansions/tp/idols/Card-tpidol2.png', nameKo: '황금 코인 우상', bonus: 'coin', textKo: '즉시 코인 +1' },
  { id: 'tp-idol-3', imagePath: 'expansions/tp/idols/Card-tpidol3.png', nameKo: '연금 승급 우상', bonus: 'upgrade', textKo: '즉시 자원 1단계 업그레이드' },
  { id: 'tp-idol-4', imagePath: 'expansions/tp/idols/Card-tpidol4.png', nameKo: '고대 석판 우상', bonus: 'tablet', textKo: '즉시 석판 +1' },
  { id: 'tp-idol-5', imagePath: 'expansions/tp/idols/Card-tpidol5.png', nameKo: '정화 추방 우상', bonus: 'exile', textKo: '즉시 카드 1장 추방' },
  { id: 'tp-idol-6', imagePath: 'expansions/tp/idols/Card-tpidol6.png', nameKo: '수호자 추적 우상', bonus: 'overcome_guardian', textKo: '즉시 수호자 1마리 무료 극복' },
  { id: 'tp-idol-7', imagePath: 'expansions/tp/idols/Card-tpidol7.png', nameKo: '공포 화살촉 우상', bonus: 'fear_arrowhead', textKo: '즉시 공포 1장 + 화살촉 1개' },
  { id: 'tp-idol-8', imagePath: 'expansions/tp/idols/Card-tpidol8.png', nameKo: '코인/나침반 우상', bonus: 'coin_or_compass', textKo: '즉시 코인 +1 + 나침반 +1' },
  { id: 'tp-idol-9', imagePath: 'expansions/tp/idols/Card-tpidol9.png', nameKo: '코인/나침반 우상', bonus: 'coin_or_compass', textKo: '즉시 코인 +1 + 나침반 +1' },
  { id: 'tp-idol-10', imagePath: 'expansions/tp/idols/Card-tpidol10.png', nameKo: '코인/나침반 우상', bonus: 'coin_or_compass', textKo: '즉시 코인 +1 + 나침반 +1' },
];
