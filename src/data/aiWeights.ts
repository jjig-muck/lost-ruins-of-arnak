import type { SmartAiDifficulty, SmartAiPersona } from '../types/arnak';

/**
 * 풀-룰 수읽기 스마트 AI 평가 함수 가중치 벡터 (31개 파라미터)
 * - 로컬 멀티스레드 자가대전 진화 전략(scripts/tuneAiWeights.mjs)으로 학습·최적화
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

  // 고도화 전략 파라미터 (카드 회전·비행기·패스 효율·사원 레이스·상대 견제)
  freeActionCardBonus: number;
  travelPlaneCardBonus: number;
  unusedWorkerPassPenalty: number;
  templeRaceBonus: number;
  opponentDenialBonus: number;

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
  'freeActionCardBonus',
  'travelPlaneCardBonus',
  'unusedWorkerPassPenalty',
  'templeRaceBonus',
  'opponentDenialBonus',
  'earlyEconScale',
  'lateVpScale',
];

export const SMART_AI_DIFFICULTY_LIST: SmartAiDifficulty[] = [
  'novice',
  'easy',
  'normal',
  'expert',
  'master',
];

export const SMART_AI_DIFFICULTY_META: Record<
  SmartAiDifficulty,
  { level: number; shortKo: string; labelKo: string; descKo: string }
> = {
  novice: {
    level: 1,
    shortKo: '입문',
    labelKo: 'Lv.1 입문',
    descKo: '1수 탐색 · 잦은 실수 (규칙 적응용)',
  },
  easy: {
    level: 2,
    shortKo: '쉬움',
    labelKo: 'Lv.2 쉬움',
    descKo: '1수 탐색 · 가벼운 실수 (편안한 대전)',
  },
  normal: {
    level: 3,
    shortKo: '보통',
    labelKo: 'Lv.3 보통',
    descKo: '무료 콤보 탐색 · 자가대전 학습 AI',
  },
  expert: {
    level: 4,
    shortKo: '전문가',
    labelKo: 'Lv.4 전문가',
    descKo: '2턴 수읽기 · 상대 견제 · 심층 학습 AI',
  },
  master: {
    level: 5,
    shortKo: '마스터',
    labelKo: 'Lv.5 그랜드마스터',
    descKo: '강화 수읽기 · 콤보 연계 · 최강 학습 AI',
  },
};

/** 튜닝 전 기준 가중치 */
export const DEFAULT_AI_WEIGHTS: AiWeightVector = {
  vp: 1.0,
  glassTier: 2.45,
  bookTier: 1.473,
  templeReach: 4.5,
  guardianOvercome: 2.5,

  coin: 1.0,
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

  freeActionCardBonus: 0.85,
  travelPlaneCardBonus: 0.75,
  unusedWorkerPassPenalty: -1.8,
  templeRaceBonus: 2.2,
  opponentDenialBonus: 1.4,

  earlyEconScale: 1.449,
  lateVpScale: 1.666,
};

/**
 * 로컬 6워커 병렬 자가대전 진화 전략 학습 가중치 (540판 완료)
 * - 1차 튜닝(178판): 평균 VP 39.00 vs 37.56 (+1.44 VP)
 * - 2차 대규모 튜닝(10세대 · 총 540판 · 871.6s):
 *   · 미학습 시드 최종 검증(Lv.4 전문가): 승률 77.1% | 평균 VP 46.92 vs 39.25 (+7.67 VP)
 *   · 5단계 계단식 벤치마크(4인 혼합 20판):
 *     novice 34.81 / easy 34.56 / normal 41.56 / expert 46.19 / master 48.25 VP
 */
export const TUNED_AI_WEIGHTS: AiWeightVector = {
  vp: 1,
  glassTier: 2.709,
  bookTier: 1.82,
  templeReach: 4.728,
  guardianOvercome: 2.281,

  coin: 1.026,
  compass: 2.403,
  tablet: 1.15,
  arrowhead: 2.341,
  jewel: 3.245,

  idolCrate: 2.049,
  idolUsedSlot: -1.157,
  snakeIdolReserve: 3.38,

  assistantSilver: 3.41,
  assistantGold: 7.121,
  assistantReady: 0.686,

  itemCard: 0.875,
  artifactCard: 1.75,
  fearPenalty: -1.645,
  handCard: 1.086,
  exileBonus: 1.305,
  workerAvailable: 0.999,
  guardianRiskPenalty: -1.571,
  unguardedSiteBonus: 0.487,

  freeActionCardBonus: 0.794,
  travelPlaneCardBonus: 0.795,
  unusedWorkerPassPenalty: -1.613,
  templeRaceBonus: 2.301,
  opponentDenialBonus: 1.261,

  earlyEconScale: 1.47,
  lateVpScale: 1.535,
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
      templeRaceBonus: base.templeRaceBonus * 1.18,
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
      travelPlaneCardBonus: base.travelPlaneCardBonus * 1.15,
    };
  }
  return {
    ...base,
    coin: base.coin * 1.15,
    itemCard: base.itemCard * 1.18,
    artifactCard: base.artifactCard * 1.2,
    freeActionCardBonus: base.freeActionCardBonus * 1.18,
    exileBonus: base.exileBonus * 1.18,
    templeReach: base.templeReach * 1.08,
  };
}
