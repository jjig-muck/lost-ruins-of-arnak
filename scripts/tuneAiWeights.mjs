import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

const require = createRequire(import.meta.url);

if (!isMainThread) {
  const { simulateFullAiGame } = require('../node_modules/.tmp_tests/src/engine/smartAiEngine.js');
  parentPort.on('message', (msg) => {
    const { taskId, jobs } = msg;
    const out = [];
    for (const job of jobs) {
      const res = simulateFullAiGame({
        boardId: job.boardId,
        playerCount: job.playerCount,
        difficulty: job.difficulty,
        seed: job.seed,
        playerWeights: job.playerWeights,
        playerDifficulties: job.playerDifficulties,
      });
      out.push({
        tag: job.tag,
        candIdx: job.candIdx,
        baseIdx: job.baseIdx,
        candVp: res.scores.find((s) => s.name === res.state.players[job.candIdx].name)?.total ?? 0,
        baseVp: res.scores.find((s) => s.name === res.state.players[job.baseIdx].name)?.total ?? 0,
        playerVps: res.state.players.map(
          (p) => res.scores.find((s) => s.name === p.name)?.total ?? 0,
        ),
        difficulties: res.state.players.map((p) => p.aiDifficulty ?? job.difficulty),
      });
    }
    parentPort.postMessage({ taskId, out });
  });
} else {
  const tmpPkg = 'node_modules/.tmp_tests/package.json';
  fs.writeFileSync(tmpPkg, JSON.stringify({ type: 'commonjs' }));
  const { DEFAULT_AI_WEIGHTS, AI_WEIGHT_KEYS } = require('../node_modules/.tmp_tests/src/data/aiWeights.js');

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
    const pickCount = 6 + Math.floor(rng() * 6);
    const keys = [...AI_WEIGHT_KEYS].sort(() => rng() - 0.5).slice(0, pickCount);
    for (const k of keys) {
      if (k === 'vp') continue;
      const noise = (rng() + rng() + rng() - 1.5) * 2 * sigma;
      const val = base[k];
      const scaled = val * (1 + noise * 0.34);
      if (k === 'fearPenalty' || k === 'guardianRiskPenalty' || k === 'idolUsedSlot' || k === 'unusedWorkerPassPenalty') {
        next[k] = Number(Math.max(-6.5, Math.min(-0.2, scaled)).toFixed(3));
      } else if (k === 'earlyEconScale' || k === 'lateVpScale') {
        next[k] = Number(Math.max(0.6, Math.min(2.6, scaled)).toFixed(3));
      } else {
        next[k] = Number(Math.max(0.1, Math.min(8.5, scaled)).toFixed(3));
      }
    }
    return next;
  }

  const WORKER_COUNT = Math.min(6, Math.max(1, os.cpus().length - 2));
  const workers = Array.from({ length: WORKER_COUNT }, () => new Worker(new URL(import.meta.url)));
  let nextTaskId = 1;

  function runJobsParallel(jobs) {
    if (jobs.length === 0) return Promise.resolve([]);
    const chunks = Array.from({ length: WORKER_COUNT }, () => []);
    jobs.forEach((job, i) => chunks[i % WORKER_COUNT].push(job));
    return Promise.all(
      chunks.map(
        (chunk, wIdx) =>
          new Promise((resolve, reject) => {
            if (chunk.length === 0) return resolve([]);
            const taskId = nextTaskId++;
            const onErr = (err) => {
              workers[wIdx].off('message', onMsg);
              reject(err);
            };
            const onMsg = (msg) => {
              if (msg.taskId !== taskId) return;
              workers[wIdx].off('message', onMsg);
              workers[wIdx].off('error', onErr);
              resolve(msg.out);
            };
            workers[wIdx].on('message', onMsg);
            workers[wIdx].once('error', onErr);
            workers[wIdx].postMessage({ taskId, jobs: chunk });
          }),
      ),
    ).then((arr) => arr.flat());
  }

  function buildMatchJobs(tag, cand, base, seeds2p, seeds4p, difficulty = 'normal') {
    const jobs = [];
    seeds2p.forEach((seed, i) => {
      const boardId = i % 2 === 0 ? 'bird' : 'snake';
      jobs.push({ tag, boardId, playerCount: 2, difficulty, seed, playerWeights: [cand, base], candIdx: 0, baseIdx: 1 });
      jobs.push({ tag, boardId, playerCount: 2, difficulty, seed, playerWeights: [base, cand], candIdx: 1, baseIdx: 0 });
    });
    seeds4p.forEach((seed, i) => {
      const boardId = i % 2 === 0 ? 'bird' : 'snake';
      // 4인전: 후보 2자리 vs 기준 2자리
      jobs.push({
        tag,
        boardId,
        playerCount: 4,
        difficulty,
        seed,
        playerWeights: i % 2 === 0 ? [cand, base, cand, base] : [base, cand, base, cand],
        candIdx: i % 2 === 0 ? 0 : 1,
        baseIdx: i % 2 === 0 ? 1 : 0,
      });
    });
    return jobs;
  }

  function summarizeResults(rows) {
    let wins = 0;
    let candSum = 0;
    let baseSum = 0;
    for (const r of rows) {
      candSum += r.candVp;
      baseSum += r.baseVp;
      if (r.candVp > r.baseVp) wins += 1;
      else if (r.candVp === r.baseVp) wins += 0.5;
    }
    const n = rows.length || 1;
    const winRate = wins / n;
    const avgCand = candSum / n;
    const avgBase = baseSum / n;
    const fitness = winRate * 12 + (avgCand - avgBase) * 0.55;
    return { winRate, avgCand, avgBase, fitness, matches: rows.length };
  }

  async function main() {
    const startedAt = Date.now();
    const rng = mulberry32(202612219);
    const GENERATIONS = 10;
    const CANDIDATES_PER_GEN = 6;

    let champion = { ...DEFAULT_AI_WEIGHTS };
    let totalGames = 0;

    console.log(`=== 아르낙 스마트 AI 6워커 병렬 진화 전략 학습 시작 (워커 ${WORKER_COUNT}개) ===`);

    // 초기 기준 벤치마크 (16판)
    const initJobs = buildMatchJobs('init', DEFAULT_AI_WEIGHTS, DEFAULT_AI_WEIGHTS, [101, 202, 303, 404, 505, 606], [707, 808, 909, 1010], 'normal');
    const initOut = await runJobsParallel(initJobs);
    totalGames += initOut.length;
    const initStats = summarizeResults(initOut);
    console.log(
      `[초기 기준] 평균 VP: ${initStats.avgCand.toFixed(2)} (${initOut.length}판, ${((Date.now() - startedAt) / 1000).toFixed(1)}s)`,
    );

    // 10세대 × 6후보 × 8판 = 480판 병렬 학습
    for (let gen = 1; gen <= GENERATIONS; gen += 1) {
      const sigma = Math.max(0.28, 1.0 - (gen - 1) * 0.08);
      const seeds2p = Array.from({ length: 3 }, () => Math.floor(rng() * 100000) + 2000);
      const seeds4p = Array.from({ length: 2 }, () => Math.floor(rng() * 100000) + 2000);
      const cands = Array.from({ length: CANDIDATES_PER_GEN }, () => mutateWeights(champion, rng, sigma));
      const allJobs = cands.flatMap((cand, cIdx) =>
        buildMatchJobs(cIdx, cand, champion, seeds2p, seeds4p, 'normal'),
      );
      const out = await runJobsParallel(allJobs);
      totalGames += out.length;

      const scored = cands.map((cand, cIdx) => ({
        cand,
        stats: summarizeResults(out.filter((r) => r.tag === cIdx)),
      }));
      scored.sort((a, b) => b.stats.fitness - a.stats.fitness);
      const top1 = scored[0];
      const top2 = scored[1];
      const promoted = top1.stats.winRate >= 0.56 && top1.stats.avgCand > top1.stats.avgBase;

      if (promoted) {
        // 상위 2개 엘리트 평균 + 기존 가중치 혼합 (분산 억제)
        const useTop2 = top2 && top2.stats.winRate >= 0.5;
        for (const k of AI_WEIGHT_KEYS) {
          if (k === 'vp') continue;
          const eliteVal = useTop2 ? top1.cand[k] * 0.65 + top2.cand[k] * 0.35 : top1.cand[k];
          champion[k] = Number((champion[k] * 0.32 + eliteVal * 0.68).toFixed(3));
        }
      }
      console.log(
        `[세대 ${gen}/${GENERATIONS}] sigma=${sigma.toFixed(2)} 최고승률=${(top1.stats.winRate * 100).toFixed(1)}% · 후보 ${top1.stats.avgCand.toFixed(2)} vs 기준 ${top1.stats.avgBase.toFixed(2)} · ${promoted ? '채택!' : '유지'} (누적 ${totalGames}판, ${((Date.now() - startedAt) / 1000).toFixed(1)}s)`,
      );
    }

    // 최종 미학습 시드 검증 (24판: 2인 8시드×스왑 + 4인 8시드)
    const verifySeeds2p = [7101, 7102, 7103, 7104, 8101, 8102, 8103, 8104];
    const verifySeeds4p = [9101, 9102, 9103, 9104, 9201, 9202, 9203, 9204];
    const verifyJobs = buildMatchJobs('verify', champion, DEFAULT_AI_WEIGHTS, verifySeeds2p, verifySeeds4p, 'expert');
    const verifyOut = await runJobsParallel(verifyJobs);
    totalGames += verifyOut.length;
    const verifyStats = summarizeResults(verifyOut);

    // 5단계 난이도 계단식 벤치마크 (4인 혼합 테이블 20판)
    const diffNames = ['novice', 'easy', 'normal', 'expert', 'master'];
    const benchJobs = [];
    for (let i = 0; i < 20; i += 1) {
      const boardId = i % 2 === 0 ? 'bird' : 'snake';
      // 각 게임에 5단계 중 4개를 순환 배치하여 모든 난이도가 균등하게 16회씩 출전
      const picked = [0, 1, 2, 3].map((k) => diffNames[(i + k) % 5]);
      const ws = picked.map((d) => (d === 'novice' || d === 'easy' ? DEFAULT_AI_WEIGHTS : champion));
      benchJobs.push({
        tag: 'ladder',
        boardId,
        playerCount: 4,
        difficulty: 'normal',
        seed: 50000 + i * 37,
        playerWeights: ws,
        playerDifficulties: picked,
        candIdx: 0,
        baseIdx: 1,
      });
    }
    const benchOut = await runJobsParallel(benchJobs);
    totalGames += benchOut.length;

    const ladderMap = Object.fromEntries(diffNames.map((d) => [d, { sum: 0, cnt: 0 }]));
    for (const row of benchOut) {
      row.difficulties.forEach((d, idx) => {
        if (ladderMap[d]) {
          ladderMap[d].sum += row.playerVps[idx];
          ladderMap[d].cnt += 1;
        }
      });
    }

    console.log('=== 최종 검증 (미학습 시드 · Lv.4 전문가 엔진) ===');
    console.log(
      `학습 AI vs 기준 AI: 승률 ${(verifyStats.winRate * 100).toFixed(1)}% | 평균 VP ${verifyStats.avgCand.toFixed(2)} vs ${verifyStats.avgBase.toFixed(2)} | 총 ${totalGames}판 | 소요 ${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
    );
    console.log('=== 5단계 난이도 계단식 벤치마크 ===');
    for (const d of diffNames) {
      const st = ladderMap[d];
      console.log(`  ${d}: 평균 ${(st.sum / Math.max(1, st.cnt)).toFixed(2)} VP (${st.cnt}회 출전)`);
    }
    console.log('=== TUNED_AI_WEIGHTS JSON ===');
    console.log(JSON.stringify(champion, null, 2));

    await Promise.all(workers.map((w) => w.terminate()));
  }

  main().catch(async (err) => {
    console.error(err);
    await Promise.all(workers.map((w) => w.terminate()));
    process.exit(1);
  });
}
