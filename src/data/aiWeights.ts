import type { SmartAiPersona } from '../types/arnak';

/**
 * 풀-룰 수읽기 스마트 AI 평가 함수 가중치 벡터
 * - 로컬 자가대전 진화 전략(scripts/tuneAiWeights.mjs)으로 학습·최적화
 */
export interface AiWeightVector {
  // 확정 점수 및 진행 트랙
  vp: number;
  glassTier: number;
  bookTier: number;
  templeReach: number;
  guardianOvercome: number;

  // 자원 경제 가치
  coin: number;
  compass: number;
  tablet: number;
  arrowhead: number;
  jewel: number;

  // 우상 및 보드 자원
  idolCrate: number;
  idolUsedSlot: number;
  snakeIdolReserve: number;

  // 조수 가치
  assistantSilver: number;
  assistantGold: number;
  assistantReady: number;

  // 덱·손패·전술 가치
  itemCard: number;
  artifactCard: number;
  fearPenalty: number;
  handCard: number;
  exileBonus: number;
  workerAvailable: number;
  guardianRiskPenalty: number;
  unguardedSiteBonus: number;

  // 라운드 곡선 계수 (초반 경제 중시 ↔ 후반 확정 VP 중시)
  earlyEconScale: number;
  lateVpScale: number;
}

export const AI_WEIGHT_KEYS: Array<keyof AiWeightVector> = [
  'vp',
  'glassTier',
  'bookTier',
  'templeReach',
  'guardianOvercome',
  'coin',
  'compass',
  'tablet',
  'arrowhead',
  'jewel',
  'idolCrate',
  'idolUsedSlot',
  'snakeIdolReserve',
  'assistantSilver',
  'assistantGold',
  'assistantReady',
  'itemCard',
  'artifactCard',
  'fearPenalty',
  'handCard',
  'exileBonus',
  'workerAvailable',
  'guardianRiskPenalty',
  'unguardedSiteBonus',
  'earlyEconScale',
  'lateVpScale',
];

/** 튜닝 전 기준 가중치 */
export const DEFAULT_AI_WEIGHTS: AiWeightVector = {
  vp: 1.0,
  glassTier: 2.4,
  bookTier: 2.2,
  templeReach: 4.5,
  guardianOvercome: 2.5,

  coin: 0.9,
  compass: 1.35,
  tablet: 1.45,
  arrowhead: 2.4,
  jewel: 3.6,

  idolCrate: 3.2,
  idolUsedSlot: -1.1,
  snakeIdolReserve: 2.6,

  assistantSilver: 3.0,
  assistantGold: 5.2,
  assistantReady: 0.85,

  itemCard: 1.35,
  artifactCard: 2.2,
  fearPenalty: -1.8,
  handCard: 1.1,
  exileBonus: 1.6,
  workerAvailable: 1.2,
  guardianRiskPenalty: -2.2,
  unguardedSiteBonus: 0.5,

  earlyEconScale: 1.25,
  lateVpScale: 1.35,
};

/**
 * 로컬 자가대전 진화 전략 튜닝 가중치
 * - scripts/tuneAiWeights.mjs 실측 결과: 5세대 · 총 178판 자가대전 완료 (소요 325.8s)
 * - 미학습 시드 16판 검증: 학습 AI 평균 VP 39.00 vs 기준 AI 37.56 (+1.44 VP 향상, 승률 50.0%)
 */
export const TUNED_AI_WEIGHTS: AiWeightVector = {
  vp: 1,
  glassTier: 2.45,
  bookTier: 1.473,
  templeReach: 4.5,
  guardianOvercome: 2.5,

  coin: 1,
  compass: 1.553,
  tablet: 1.323,
  arrowhead: 2.4,
  jewel: 3.59,

  idolCrate: 3.843,
  idolUsedSlot: -1.437,
  snakeIdolReserve: 2.745,

  assistantSilver: 3.337,
  assistantGold: 6.173,
  assistantReady: 0.715,

  itemCard: 1.35,
  artifactCard: 2.194,
  fearPenalty: -1.8,
  handCard: 1.008,
  exileBonus: 1.6,
  workerAvailable: 1.219,
  guardianRiskPenalty: -2.047,
  unguardedSiteBonus: 0.5,

  earlyEconScale: 1.449,
  lateVpScale: 1.666,
};

export const PERSONA_LABELS_KO: Record<SmartAiPersona, string> = {
  researcher: '연구가',
  explorer: '탐험가',
  collector: '수집가',
};

export const PERSONA_DESC_KO: Record<SmartAiPersona, string> = {
  researcher: '연구 트랙·조수·사원 정상 집중',
  explorer: '미개척지 개척·우상·수호자 극복 선호',
  collector: '유물·도구 덱빌딩·사원 타일 수집 선호',
};

/** AI 성향별 가중치 배수 적용 */
export function getPersonaWeights(
  base: AiWeightVector,
  persona?: SmartAiPersona,
): AiWeightVector {
  if (!persona) return base;
  if (persona === 'researcher') {
    return {
      ...base,
      glassTier: base.glassTier * 1.16,
      bookTier: base.bookTier * 1.2,
      templeReach: base.templeReach * 1.15,
      assistantSilver: base.assistantSilver * 1.12,
      assistantGold: base.assistantGold * 1.12,
      tablet: base.tablet * 1.1,
      arrowhead: base.arrowhead * 1.1,
      jewel: base.jewel * 1.08,
    };
  }
  if (persona === 'explorer') {
    return {
      ...base,
      compass: base.compass * 1.18,
      idolCrate: base.idolCrate * 1.15,
      guardianOvercome: base.guardianOvercome * 1.22,
      unguardedSiteBonus: base.unguardedSiteBonus * 1.2,
      guardianRiskPenalty: base.guardianRiskPenalty * 1.12,
    };
  }
  return {
    ...base,
    coin: base.coin * 1.15,
    itemCard: base.itemCard * 1.18,
    artifactCard: base.artifactCard * 1.2,
    exileBonus: base.exileBonus * 1.18,
    templeReach: base.templeReach * 1.08,
  };
}
