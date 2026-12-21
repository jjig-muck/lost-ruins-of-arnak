import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tmpPkg = 'node_modules/.tmp_tests/package.json';
fs.writeFileSync(tmpPkg, JSON.stringify({ type: 'commonjs' }));

const { DEFAULT_AI_WEIGHTS, AI_WEIGHT_KEYS } = require('../node_modules/.tmp_tests/src/data/aiWeights.js');
const { simulateFullAiGame } = require('../node_modules/.tmp_tests/src/engine/smartAiEngine.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mutateWeights(base, rng, sigma) {
  const next = { ...base };
  // 매 후보마다 일부 파라미터(6~10개)에 가우시안형 변이를 가해 과적합 억제
  const pickCount = 6 + Math.floor(rng() * 5);
  const keys = [...AI_WEIGHT_KEYS].sort(() => rng() - 0.5).slice(0, pickCount);
  for (const k of keys) {
    if (k === 'vp') continue; // 확정 VP 기준선 고정
    const noise = (rng() + rng() + rng() - 1.5) * 2 * sigma;
    const val = base[k];
    const scaled = val * (1 + noise * 0.32);
    // 부호 보존 및 합리적 범위 클램프
    if (k === 'fearPenalty' || k === 'guardianRiskPenalty' || k === 'idolUsedSlot') {
      next[k] = Number(Math.max(-6, Math.min(-0.2, scaled)).toFixed(3));
    } else if (k === 'earlyEconScale' || k === 'lateVpScale') {
      next[k] = Number(Math.max(0.6, Math.min(2.4, scaled)).toFixed(3));
    } else {
      next[k] = Number(Math.max(0.1, Math.min(8.0, scaled)).toFixed(3));
    }
  }
  return next;
}

/** 대칭 시트 스왑 공정 평가 (cand vs base, bird/snake 혼합) */
function evaluateCandidate(cand, base, seeds, difficulty = 'normal') {
  let wins = 0;
  let totalMatches = 0;
  let candVpSum = 0;
  let baseVpSum = 0;

  for (let i = 0; i < seeds.length; i += 1) {
    const seed = seeds[i];
    const boardId = i % 2 === 0 ? 'bird' : 'snake';
    // 시트 0 vs 시트 1 스왑 2경기
    for (const swap of [false, true]) {
      const weights = swap ? [base, cand] : [cand, base];
      const res = simulateFullAiGame({
        boardId,
        playerCount: 2,
        difficulty,
        seed,
        playerWeights: weights,
      });
      const candIdx = swap ? 1 : 0;
      const baseIdx = swap ? 0 : 1;
      const candName = res.state.players[candIdx].name;
      const baseName = res.state.players[baseIdx].name;
      const candVp = res.scores.find((s) => s.name === candName)?.total ?? 0;
      const baseVp = res.scores.find((s) => s.name === baseName)?.total ?? 0;

      candVpSum += candVp;
      baseVpSum += baseVp;
      if (candVp > baseVp) wins += 1;
      else if (candVp === baseVp) wins += 0.5;
      totalMatches += 1;
    }
  }

  const winRate = wins / totalMatches;
  const avgCandVp = candVpSum / totalMatches;
  const avgBaseVp = baseVpSum / totalMatches;
  // 복합 목적 함수: 승률 + 점수 차
  const fitness = winRate * 10 + (avgCandVp - avgBaseVp) * 0.45;
  return { winRate, avgCandVp, avgBaseVp, fitness, matches: totalMatches };
}

const startedAt = Date.now();
const rng = mulberry32(20261221);
const GENERATIONS = 5;
const CANDIDATES_PER_GEN = 5;
const SEEDS_PER_EVAL = 3; // 스왑 포함 후보당 6판

let champion = { ...DEFAULT_AI_WEIGHTS };
let totalGames = 0;

console.log('=== 아르낙 스마트 AI 자가대전 진화 전략 튜닝 시작 ===');
const baseBenchSeeds = [101, 202, 303, 404, 505, 606];
const initBench = evaluateCandidate(DEFAULT_AI_WEIGHTS, DEFAULT_AI_WEIGHTS, baseBenchSeeds, 'normal');
totalGames += initBench.matches;
console.log(
  `[초기 기준] 평균 VP: ${initBench.avgCandVp.toFixed(2)} (${initBench.matches}판, ${((Date.now() - startedAt) / 1000).toFixed(1)}s)`,
);

for (let gen = 1; gen <= GENERATIONS; gen += 1) {
  const sigma = Math.max(0.35, 1.0 - (gen - 1) * 0.16);
  const evalSeeds = Array.from({ length: SEEDS_PER_EVAL }, () => Math.floor(rng() * 100000) + 1000);
  let bestCand = null;
  let bestStats = null;

  for (let c = 0; c < CANDIDATES_PER_GEN; c += 1) {
    const cand = mutateWeights(champion, rng, sigma);
    const stats = evaluateCandidate(cand, champion, evalSeeds, 'normal');
    totalGames += stats.matches;
    if (!bestStats || stats.fitness > bestStats.fitness) {
      bestStats = stats;
      bestCand = cand;
    }
  }

  const promoted = bestCand && bestStats && bestStats.winRate >= 0.58 && bestStats.avgCandVp > bestStats.avgBaseVp;
  if (promoted) {
    // 부드러운 업데이트 (기존 35% + 신규 65%)로 분산 억제
    for (const k of AI_WEIGHT_KEYS) {
      if (k === 'vp') continue;
      champion[k] = Number((champion[k] * 0.35 + bestCand[k] * 0.65).toFixed(3));
    }
  }
  console.log(
    `[세대 ${gen}/${GENERATIONS}] sigma=${sigma.toFixed(2)} 최고 후보 승률=${((bestStats?.winRate ?? 0) * 100).toFixed(1)}% · 후보 ${bestStats?.avgCandVp.toFixed(2)} vs 기준 ${bestStats?.avgBaseVp.toFixed(2)} · ${promoted ? '채택!' : '유지'}`,
  );
}

// 최종 검증: 학습된 champion vs 초기 DEFAULT_AI_WEIGHTS (새 시드 8개 × 스왑 = 16판)
const verifySeeds = [7001, 7002, 7003, 7004, 8001, 8002, 8003, 8004];
const verify = evaluateCandidate(champion, DEFAULT_AI_WEIGHTS, verifySeeds, 'normal');
totalGames += verify.matches;

console.log('=== 최종 검증 (미학습 시드 대칭 대전) ===');
console.log(
  `학습 AI vs 기준 AI: 승률 ${(verify.winRate * 100).toFixed(1)}% | 평균 VP ${verify.avgCandVp.toFixed(2)} vs ${verify.avgBaseVp.toFixed(2)} | 총 ${totalGames}판 | 소요 ${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
);
console.log('=== TUNED_AI_WEIGHTS JSON ===');
console.log(JSON.stringify(champion, null, 2));
