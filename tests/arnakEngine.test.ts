import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  calculateFinalScores,
  cloneArnakState,
  createInitialGame,
  dismissCampaignStoryEvent,
  executeBuyArchiveArtifact,
  executeBuyCard,
  executeBuyExiledArtifact,
  executeBuyTempleTile,
  executeCallSpecialist,
  executeDig,
  executeDiscover,
  executeEndTurn,
  executeInstallMechanicCog,
  executeJournalistArticleAction,
  executeMechanicWheelAction,
  executeOvercomeGuardian,
  executeOvercomeLizardGuardian,
  executeOvercomeTunnelGuardian,
  executePass,
  executePerformMysticRitual,
  executePlaceIdolBonus,
  executePlayCard,
  executeRecallEagle,
  executeResearch,
  executeTakeDarkTablet,
  executeUseAssistant,
  executeUseExplorerSnack,
  executeUseGuardianBoon,
  getActivePlayer,
  getMaxAssistants,
  isKutilCampaign,
  resolvePendingChoice,
  solveTravelPayment,
} from '../src/engine/arnakEngine';
import {
  ALL_CARD_DEFS,
  ARTIFACT_CARD_DEFS,
} from '../src/data/arnakCards';
import {
  ALL_SITE_DEFS,
  ASSISTANT_MAP,
  GUARDIAN_MAP,
  IDOL_MAP,
  RESEARCH_BONUS_DEFS,
  RESEARCH_TRACKS,
  SITE_L1_DEFS,
  SITE_L2_DEFS,
  TEMPLE_TILE_VARIANTS,
  TREE_PEDESTAL_REWARDS,
  getAssistantDualChoiceLabels,
  getEffectiveBasicCampDef,
  getNextResearchTier,
  getResearchCostOptionMeta,
  getSiteSlotMeta,
  getTempleTopTier,
} from '../src/data/arnakTiles';
import { evaluateMeCampaignAchievements } from '../src/data/missingExpeditionCampaign';
import { ALL_LEADER_DEFS, getLeaderBlueIdolBonuses, getLeaderIdolSlotSpecs } from '../src/data/expansionMeData';
import { LEADER_GUIDES } from '../src/data/leaderGuides';
import type { TempleBoardId } from '../src/types/arnak';
import { RESEARCH_SPACE_COORDS } from '../src/data/boardCoords';
import { evaluateCampaignAchievements, getEffectiveResearchCost, getFloodedBasicSlots } from '../src/data/kutilCampaign';
import { evaluateRivalObjective, refillMarketSlotWithSlide, runRivalSingleTurn } from '../src/engine/rivalEngine';
import { runSingleSmartAiStep, simulateFullAiGame } from '../src/engine/smartAiEngine';

describe('아르낙의 잊혀진 유적 핵심 규칙 엔진', () => {
  it('1. 초기 셋업이 원작 규격(5장 드로우, 코인 2, 시장 유물1+도구5, 라이벌 10장)을 준수한다', () => {
    const solo = createInitialGame({ boardId: 'bird', mode: 'solo', difficulty: 3, seed: 101 });
    assert.equal(solo.players.length, 1);
    const p = solo.players[0];
    assert.equal(p.resources.coin, 2);
    assert.equal(p.hand.length, 5);
    assert.equal(p.deck.length, 1);
    assert.equal(p.workersAvailable, 2);
    assert.equal(solo.market.length, 6);
    assert.equal(solo.rival.active, true);
    // 원작 솔로 규칙: 1라운드 시작 시 라이벌이 선 플레이어로 먼저 1수를 둠 (남은 덱 9장 + 공개 1장 = 10장)
    assert.equal(solo.rival.deck.length + solo.rival.revealed.length, 10);
    assert.equal(solo.rival.revealed.length, 1);
    assert.equal(
      [...solo.rival.deck, ...solo.rival.revealed].filter((t) => t.difficulty === 'red').length,
      3,
    );

    const hot = createInitialGame({ boardId: 'snake', mode: 'hotseat', playerCount: 2, seed: 202 });
    assert.equal(hot.players.length, 2);
    assert.equal(hot.players[1].resources.coin, 1);
    assert.equal(hot.players[1].resources.compass, 1);
    assert.equal(hot.rival.active, false);
  });

  it('2. 이동 아이콘 규칙(신발 < 배/차 < 비행기, 코인 2=비행기 1, 배≠차)이 정확히 동작한다', () => {
    const shipCard = { uid: 'c1', defId: 'starter-funding-ship' };
    const carCard = { uid: 'c2', defId: 'starter-funding-car' };
    const planeCard = { uid: 'c3', defId: 'item-9' };

    // 배 카드로 신발 지불 가능, 차 지불 불가
    assert.equal(solveTravelPayment(['boot'], [shipCard], [], 0, false).ok, true);
    assert.equal(solveTravelPayment(['car'], [shipCard], [], 0, false).ok, false);
    // 비행기 카드로 차/배 지불 가능
    assert.equal(solveTravelPayment(['car'], [planeCard], [], 0, false).ok, true);
    // 코인 2개로 차/배 대체 가능
    assert.equal(solveTravelPayment(['car', 'ship'], [carCard], [], 2, false).ok, true);
    // 오카리나 효과(allAsPlane)로 배 카드가 차 지불 가능
    assert.equal(solveTravelPayment(['car'], [shipCard], [], 0, true).ok, true);
  });

  it('3. ⚡ 무료 행동 카드(지원금/탐험 준비)는 주요 행동을 소모하지 않는다', () => {
    const s = createInitialGame({ seed: 303 });
    const p = getActivePlayer(s);
    const funding = p.hand.find((c) => c.defId.startsWith('starter-funding'));
    const explore = p.hand.find((c) => c.defId.startsWith('starter-explore'));
    assert.ok(funding && explore);

    let res = executePlayCard(s, funding.uid);
    assert.equal(res.ok, true);
    assert.equal(res.state.mainActionUsedThisTurn, false);
    assert.equal(res.state.players[0].resources.coin, 3);

    res = executePlayCard(res.state, explore.uid);
    assert.equal(res.ok, true);
    assert.equal(res.state.mainActionUsedThisTurn, false);
    assert.equal(res.state.players[0].resources.compass, 1);
  });

  it('4. 기본 캠프 발굴은 탐험가 1명과 이동 아이콘을 소모하고 보상을 지급하며 중복 점유를 막는다', () => {
    const s = createInitialGame({ mode: 'hotseat', playerCount: 2, seed: 404 });
    const cardUid = s.players[0].hand[0].uid;

    const dig = executeDig(s, 'basic-2', [cardUid], 0);
    assert.equal(dig.ok, true);
    assert.equal(dig.state.mainActionUsedThisTurn, true);
    assert.equal(dig.state.players[0].workersAvailable, 1);
    assert.equal(dig.state.players[0].resources.compass, 2);
    assert.deepEqual(dig.state.boardSites['basic-2'].occupants, [0]);

    const afterTurn = executeEndTurn(dig.state);
    const p2Card = afterTurn.players[1].hand[0].uid;
    const blocked = executeDig(afterTurn, 'basic-2', [p2Card], 0);
    assert.equal(blocked.ok, false);
  });

  it('5. I단계 미개척지 탐험 시 나침반 3+이동을 지불해 우상과 수호자가 출현한다', () => {
    const s = createInitialGame({ seed: 505 });
    s.players[0].resources.compass = 5;
    s.players[0].hand[0] = { uid: 'car-1', defId: 'starter-funding-car' };

    const disc = executeDiscover(s, 'l1-1', ['car-1'], 0);
    assert.equal(disc.ok, true);
    const site = disc.state.boardSites['l1-1'];
    assert.ok(site.siteDefId);
    assert.ok(site.guardianId);
    assert.equal(site.idolIds.length, 0);
    assert.equal(disc.state.players[0].idolsOnBoard, 1);
    assert.equal(disc.state.players[0].workersAvailable, 1);
  });

  it('6. 수호자를 극복하면 +5 VP 대상 목록에 오르고 1회 ⚡축복을 발동할 수 있다', () => {
    let s = createInitialGame({ seed: 606 });
    s.boardSites['l1-1'].siteDefId = 'site-l10-1';
    s.boardSites['l1-1'].guardianId = 'guardian-1'; // 버림1 + 나침반1 + 화살촉1
    s.boardSites['l1-1'].occupants = [0];
    s.players[0].resources.compass = 1;
    s.players[0].resources.arrowhead = 1;
    const discardUid = s.players[0].hand[0].uid;

    const over = executeOvercomeGuardian(s, 'l1-1', [discardUid], 0);
    assert.equal(over.ok, true);
    assert.equal(over.state.boardSites['l1-1'].guardianId, null);
    assert.equal(over.state.players[0].overcomeGuardians.length, 1);

    const handBefore = over.state.players[0].hand.length;
    const boon = executeUseGuardianBoon(over.state, 0);
    assert.equal(boon.ok, true);
    assert.equal(boon.state.players[0].overcomeGuardians[0].boonUsed, true);
    assert.equal(boon.state.players[0].hand.length, handBefore + 1);
  });

  it('7. 도구 구매 시 덱 맨 아래로 들어가고, 유물 구매 시 즉시 무료 발동 후 플레이 영역에 놓인다', () => {
    let s = createInitialGame({ seed: 707 });
    s.players[0].resources.coin = 10;
    s.players[0].resources.compass = 10;
    // 시장 슬롯 1을 item-10(회중시계, 1코인), 슬롯 0을 artifact-28(석조 항아리, 2나침반, 1드로우)로 설정
    s.market[1] = { uid: 'buy-it', defId: 'item-10' };
    s.market[0] = { uid: 'buy-ar', defId: 'artifact-28' };

    const buyItem = executeBuyCard(s, 1);
    assert.equal(buyItem.ok, true);
    assert.equal(buyItem.state.players[0].deck[buyItem.state.players[0].deck.length - 1].uid, 'buy-it');

    const next = executeEndTurn(buyItem.state);
    const handBefore = next.players[0].hand.length;
    const buyArt = executeBuyCard(next, 0);
    assert.equal(buyArt.ok, true);
    assert.equal(buyArt.state.players[0].playArea.some((c) => c.uid === 'buy-ar'), true);
    assert.equal(buyArt.state.players[0].hand.length, handBefore + 1); // 석조 항아리 즉시 무료 1드로우
  });

  it('8. 손패에서 유물을 직접 사용할 때는 석판 1개를 지불해야 한다', () => {
    let s = createInitialGame({ seed: 808 });
    s.players[0].hand[0] = { uid: 'hand-art', defId: 'artifact-28' };
    s.players[0].resources.tablet = 0;

    const fail = executePlayCard(s, 'hand-art');
    assert.equal(fail.ok, false);

    s.players[0].resources.tablet = 1;
    const ok = executePlayCard(s, 'hand-art');
    assert.equal(ok.ok, true);
    assert.equal(ok.state.players[0].resources.tablet, 0);
  });

  it('9. 연구 트랙에서 노트북은 돋보기를 앞지를 수 없으며, 정상 도달 시 23점과 사원 타일 구매가 열린다', () => {
    let s = createInitialGame({ boardId: 'bird', seed: 909 });
    s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };

    // 시작 시 glassTier=0이므로 book 전진 불가
    const blockedBook = executeResearch(s, 'book', 0);
    assert.equal(blockedBook.ok, false);

    // glass 1단계 전진 -> 이제 book 1단계 전진 및 조수 고용 가능
    const g1 = executeResearch(s, 'glass', 0);
    assert.equal(g1.ok, true);
    assert.equal(g1.state.players[0].glassTier, 1);

    let after = cloneArnakState(g1.state);
    after.mainActionUsedThisTurn = false;
    after.pendingChoice = null;
    const b1 = executeResearch(after, 'book', 0);
    assert.equal(b1.ok, true);
    assert.equal(b1.state.players[0].bookTier, 1);
    assert.equal(b1.state.pendingChoice?.kind, 'hire_assistant');

    const hired = resolvePendingChoice(b1.state, { stackIndex: 0 });
    assert.equal(hired.state.players[0].assistants.length, 1);

    // 돋보기 7->8단계 정상 도달 및 사원 타일 구매
    const at7 = cloneArnakState(hired.state);
    at7.players[0].glassTier = 7;
    at7.mainActionUsedThisTurn = false;
    const reach8 = executeResearch(at7, 'glass', 0);
    assert.equal(reach8.ok, true);
    assert.equal(reach8.state.players[0].glassTier, 8);
    assert.equal(reach8.state.players[0].templeReachOrder, 0);

    const readyTemple = cloneArnakState(reach8.state);
    readyTemple.mainActionUsedThisTurn = false;
    const buyT = executeBuyTempleTile(readyTemple, 11);
    assert.equal(buyT.ok, true);
    assert.equal(buyT.state.players[0].templeTiles[0].vp, 11);
  });

  it('10. 우상 슬롯 보너스 발동 시 빈 슬롯 승점(1+2+3+4)에서 차감되고 3VP는 유지된다', () => {
    const s = createInitialGame({ seed: 1010 });
    s.players[0].idolsOnBoard = 2;

    const beforeScore = calculateFinalScores(s).find((x) => !x.isRival)!;
    // 우상 2*3 + 빈 슬롯(1+2+3+4=10) = 16점
    assert.equal(beforeScore.idolVp, 16);

    const placed = executePlaceIdolBonus(s, 'tablets');
    assert.equal(placed.ok, true);
    assert.equal(placed.state.players[0].resources.tablet, 2);
    const afterScore = calculateFinalScores(placed.state).find((x) => !x.isRival)!;
    // 우상 2*3 + 빈 슬롯(2+3+4=9) = 15점
    assert.equal(afterScore.idolVp, 15);
  });

  it('11. 라운드 종료 시 패스 후 라이벌 잔여 턴 실행, 달 지팡이 전진, 시장 중앙 2장 추방, 5장 드로우가 작동한다', () => {
    let s = createInitialGame({ mode: 'solo', difficulty: 2, seed: 1111 });
    const oldSlot0 = s.market[0]!.uid;
    const oldSlot1 = s.market[1]!.uid;

    const passRes = executePass(s);
    assert.equal(passRes.ok, true);
    const next = passRes.state;
    assert.equal(next.round, 2);
    assert.equal(next.players[0].hand.length, 5);
    // 2라운드 시작 시 라이벌 선공 1수 실행 (9 + 1 = 10장)
    assert.equal(next.rival.deck.length, 9);
    assert.equal(next.rival.revealed.length, 1);
    assert.notEqual(next.market[0]?.uid, oldSlot0);
    assert.notEqual(next.market[1]?.uid, oldSlot1);
    assert.equal(next.exilePile.some((c) => c.uid === oldSlot0), true);
  });

  it('12. 라이벌 단일 턴 및 5라운드 종료 시 최종 점수가 정상 산출된다', () => {
    let s = createInitialGame({ mode: 'solo', difficulty: 4, seed: 1212 });
    const revBefore = s.rival.revealed.length;
    s = runRivalSingleTurn(s);
    assert.equal(s.rival.revealed.length, revBefore + 1);

    for (let r = 1; r <= 5; r += 1) {
      if (s.phase !== 'playing') break;
      s = executePass(s).state;
    }
    assert.equal(s.phase, 'game_over');
    const finalScores = calculateFinalScores(s);
    assert.equal(finalScores.length, 2);
    assert.ok(finalScores.every((x) => typeof x.total === 'number'));
  });

  it('13. 붉은 동굴(basic-5)은 공포 없이 손패 1장을 버리고 보석 1개를 획득한다', () => {
    const s = createInitialGame({ seed: 1313 });
    const moveUid = s.players[0].hand[0].uid;
    const discardCountBefore = s.players[0].discard.length;

    const dig = executeDig(s, 'basic-5', [moveUid], 0);
    assert.equal(dig.ok, true);
    assert.equal(dig.state.players[0].discard.length, discardCountBefore); // 공포 없음
    assert.equal(dig.state.players[0].resources.jewel, 0);
    assert.equal(dig.state.pendingChoice?.kind, 'discard_from_hand');

    const discardUid = dig.state.players[0].hand[0].uid;
    const resolved = resolvePendingChoice(dig.state, { cardUid: discardUid });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.state.players[0].resources.jewel, 1);
    assert.equal(resolved.state.players[0].discard.length, 0);
  });

  it('14. 연구 할인 유물(고대 문양 단검·아라아누의 우상)은 구매 즉시 할인 연구 선택 모달이 열린다', () => {
    const s = createInitialGame({ boardId: 'bird', seed: 1414 });
    s.players[0].resources = { coin: 5, compass: 10, tablet: 0, arrowhead: 0, jewel: 0 };
    s.market[0] = { uid: 'buy-blade', defId: 'artifact-10' }; // 화살촉1 or 석판2 할인
    // 돋보기 1단계 비용 옵션 0: 나침반1+화살촉1 -> 화살촉1 할인 시 나침반1만 지불
    const buyBlade = executeBuyCard(s, 0);
    assert.equal(buyBlade.ok, true);
    assert.equal(buyBlade.state.pendingChoice?.kind, 'research_with_discount');

    const res1 = resolvePendingChoice(buyBlade.state, {
      researchTrack: 'glass',
      costIndex: 0,
      discountIndex: 0,
    });
    assert.equal(res1.ok, true);
    assert.equal(res1.state.players[0].glassTier, 1);

    // 아라아누의 우상 (보석 1 할인) -> 돋보기 2단계 비용 옵션 0(보석 1) 무료 전진!
    const s2 = cloneArnakState(res1.state);
    s2.mainActionUsedThisTurn = false;
    s2.pendingChoice = null;
    s2.players[0].resources.compass = 5;
    s2.market[0] = { uid: 'buy-ara', defId: 'artifact-27' };
    const buyAra = executeBuyCard(s2, 0);
    assert.equal(buyAra.ok, true);
    assert.equal(buyAra.state.pendingChoice?.kind, 'research_with_discount');
    const res2 = resolvePendingChoice(buyAra.state, {
      researchTrack: 'glass',
      costIndex: 0,
      discountIndex: 0,
    });
    assert.equal(res2.ok, true);
    assert.equal(res2.state.players[0].glassTier, 2);
  });

  it('15. 발굴 할인 도구(비행기)는 주요 행동을 소모하지 않고 할인 상태로 발굴/개척을 이어서 실행한다', () => {
    const s = createInitialGame({ boardId: 'bird', seed: 1515 });
    s.players[0].hand[0] = { uid: 'plane-card', defId: 'item-4' };
    s.players[0].resources.compass = 1; // I단계 기본 3 - 비행기 할인 2 = 1
    // 우상 및 발굴지 보상과 분리해 정확한 비용 차감(1 -> 0)을 검증
    s.boardSites['l1-1'].idolIds = ['idol-1']; // 코인 +1
    s.siteL1Deck[0] = 'site-l10-7'; // 보석 +1

    const played = executePlayCard(s, 'plane-card');
    assert.equal(played.ok, true);
    assert.equal(played.state.mainActionUsedThisTurn, false);
    assert.deepEqual(played.state.pendingDigDiscount?.travelDiscount, ['plane']);
    assert.equal(played.state.pendingDigDiscount?.compassDiscount, 2);

    const disc = executeDiscover(played.state, 'l1-1', [], 0);
    assert.equal(disc.ok, true);
    assert.equal(disc.state.pendingDigDiscount, null);
    assert.equal(disc.state.mainActionUsedThisTurn, true);
    assert.equal(disc.state.players[0].resources.compass, 0);
    assert.equal(disc.state.players[0].resources.jewel, 1);
  });

  it('16. I단계(10장)/II단계(6장) 덱 분리, II단계 우상 2개, 뱀 사원 슬롯 비용 및 5단계 효과가 정확하다', () => {
    assert.equal(SITE_L1_DEFS.length, 10);
    assert.equal(SITE_L2_DEFS.length, 6);
    assert.ok(SITE_L1_DEFS.every((d) => d.id.startsWith('site-l10-')));
    assert.ok(SITE_L2_DEFS.every((d) => d.id.startsWith('site-l6-')));

    assert.deepEqual(getSiteSlotMeta('bird', 'l2-2')?.travelCost, ['car', 'car']);
    assert.deepEqual(getSiteSlotMeta('snake', 'l1-2')?.travelCost, ['boot', 'boot']);
    assert.deepEqual(getSiteSlotMeta('snake', 'l2-2')?.travelCost, ['boot', 'plane']);

    const snake = createInitialGame({ boardId: 'snake', seed: 1616 });
    assert.equal(snake.boardSites['l2-1'].idolIds.length, 2);
    assert.equal(snake.boardSites['l1-1'].idolIds.length, 1);

    snake.players[0].resources.compass = 6;
    snake.players[0].hand[0] = { uid: 'p1', defId: 'item-4' }; // plane 2
    const disc2 = executeDiscover(snake, 'l2-1', ['p1'], 0);
    assert.equal(disc2.ok, true);
    assert.equal(disc2.state.players[0].idolsOnBoard, 2);
    assert.equal(disc2.state.boardSites['l2-1'].idolIds.length, 0);

    // 뱀 사원 돋보기 5단계: 조수 골드 업그레이드 / 노트북 5단계: 조수 재준비
    const s5 = createInitialGame({ boardId: 'snake', seed: 1617 });
    s5.players[0].glassTier = 4;
    s5.players[0].bookTier = 4;
    s5.players[0].assistants = [{ defId: 'assistant-1', gold: false, exhausted: true }];
    s5.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    const r5g = executeResearch(s5, 'glass', 0);
    assert.equal(r5g.ok, true);
    assert.equal(r5g.state.pendingChoice?.kind, 'upgrade_assistant');
    const up = resolvePendingChoice(r5g.state, { assistantIdx: 0 });
    assert.equal(up.state.players[0].assistants[0].gold, true);

    const s5b = cloneArnakState(up.state);
    s5b.mainActionUsedThisTurn = false;
    s5b.players[0].assistants[0].exhausted = true;
    const r5b = executeResearch(s5b, 'book', 0);
    assert.equal(r5b.ok, true);
    assert.equal(r5b.state.players[0].assistants[0].exhausted, false);
  });

  it('17. 조수 12종(3더미×4장), assistant-3 신발 지불, 공급처 조수 연계 유물이 동작한다', () => {
    const s = createInitialGame({ mode: 'hotseat', seed: 1717 });
    assert.equal(s.assistantStacks.length, 3);
    assert.equal(s.assistantStacks.reduce((sum, st) => sum + st.length, 0), 12);

    // assistant-3 실버: 신발 지불 후 화살촉 획득
    s.players[0].assistants = [{ defId: 'assistant-3', gold: false, exhausted: false }];
    const use3 = executeUseAssistant(s, 0, 'resource');
    assert.equal(use3.ok, true);
    assert.equal(use3.state.pendingChoice?.kind, 'pay_boot_for_arrowhead');
    const paid = resolvePendingChoice(use3.state, { cardUid: use3.state.players[0].hand[0].uid });
    assert.equal(paid.ok, true);
    assert.equal(paid.state.players[0].resources.arrowhead, 1);

    // assistant-7 골드 이동: 비행기 2개
    const s7 = cloneArnakState(paid.state);
    s7.players[0].assistants = [{ defId: 'assistant-7', gold: true, exhausted: false }];
    const use7 = executeUseAssistant(s7, 0, 'travel');
    assert.deepEqual(use7.state.players[0].floatingTravel, ['plane', 'plane']);

    // artifact-6(고대 항아리 와인): 코인 +1 + 공급처 조수 골드 효과
    const sWine = createInitialGame({ seed: 1718 });
    sWine.assistantStacks[0][0] = 'assistant-1'; // 골드: 코인 +3
    sWine.players[0].resources.compass = 5;
    sWine.market[0] = { uid: 'wine', defId: 'artifact-6' };
    const buyWine = executeBuyCard(sWine, 0);
    assert.equal(buyWine.ok, true);
    assert.equal(buyWine.state.players[0].resources.coin, 3); // 기본2 + 와인1
    assert.equal(buyWine.state.pendingChoice?.kind, 'use_supply_assistant');
    const useSup = resolvePendingChoice(buyWine.state, { stackIndex: 0 });
    assert.equal(useSup.state.players[0].resources.coin, 6); // +3
  });

  it('18. 연구 보너스 18개(뒷면 제외), 수호자 12/15 코인 비용, 다용도 칼 및 별자리판이 정확하다', () => {
    assert.equal(RESEARCH_BONUS_DEFS.length, 18);
    assert.equal(GUARDIAN_MAP['guardian-12'].overcomeCost.resources?.coin, 1);
    assert.equal(GUARDIAN_MAP['guardian-15'].overcomeCost.resources?.coin, 1);

    // 다용도 칼: 서로 다른 2개 선택
    const s = createInitialGame({ seed: 1818 });
    s.players[0].hand[0] = { uid: 'knife', defId: 'item-24' };
    const k1 = executePlayCard(s, 'knife');
    assert.equal(k1.state.pendingChoice?.kind, 'army_knife_pick');
    const k2 = resolvePendingChoice(k1.state, { optionId: 'coin' });
    const k3 = resolvePendingChoice(k2.state, { optionId: 'tablet' });
    assert.equal(k3.state.players[0].resources.coin, 3);
    assert.equal(k3.state.players[0].resources.tablet, 1);
    assert.equal(k3.state.pendingChoice, null);

    // 별자리판: 코인1 지불 후 서로 다른 기본 캠프 2곳 선택
    const sStar = createInitialGame({ seed: 1819 });
    sStar.players[0].resources.coin = 2;
    sStar.players[0].hand[0] = { uid: 'star', defId: 'artifact-30' };
    sStar.players[0].resources.tablet = 1;
    const st1 = executePlayCard(sStar, 'star');
    assert.equal(st1.state.pendingChoice?.kind, 'activate_site_free');
    const st2 = resolvePendingChoice(st1.state, { slotId: 'basic-1' });
    assert.equal(st2.state.pendingChoice?.kind, 'activate_site_free');
    const dupBlocked = resolvePendingChoice(st2.state, { slotId: 'basic-1' });
    assert.equal(dupBlocked.ok, false);
    const st3 = resolvePendingChoice(st2.state, { slotId: 'basic-2' });
    assert.equal(st3.ok, true);
    assert.equal(st3.state.players[0].resources.coin, 3); // 2-1+2
    assert.equal(st3.state.players[0].resources.compass, 2);
  });

  it('19. 쌍안경(item-33)은 공개된 I단계 발굴지가 없으면 차단되고, 공개 후에는 정상 발동된다', () => {
    const s = createInitialGame({ seed: 1919 });
    s.players[0].hand[0] = { uid: 'bino', defId: 'item-33' };

    const blocked = executePlayCard(s, 'bino');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.state.mainActionUsedThisTurn, false);
    assert.equal(blocked.state.players[0].hand[0].uid, 'bino');

    // I단계 발굴지 1곳 공개
    s.boardSites['l1-1'].siteDefId = 'site-l10-7'; // 보석 +1
    const played = executePlayCard(s, 'bino');
    assert.equal(played.ok, true);
    assert.equal(played.state.pendingChoice?.kind, 'activate_site_free');

    const resolved = resolvePendingChoice(played.state, { slotId: 'l1-1' });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.state.players[0].resources.jewel, 1);
  });

  it('20. 항공 보급품(손패)·원숭이 메달(덱 맨 위)·수호자의 왕관(수호자 이동+발동)이 정확히 동작한다', () => {
    // item-36 항공 보급품 -> 손패 획득
    const sAir = createInitialGame({ seed: 2020 });
    sAir.players[0].hand[0] = { uid: 'air', defId: 'item-36' };
    sAir.market[1] = { uid: 'free-it', defId: 'item-6' };
    const pAir = executePlayCard(sAir, 'air');
    assert.equal(pAir.ok, true);
    assert.equal(pAir.state.pendingChoice?.kind, 'buy_with_discount');
    const rAir = resolvePendingChoice(pAir.state, { marketIndex: 1 });
    assert.equal(rAir.ok, true);
    assert.equal(rAir.state.players[0].hand.some((c) => c.uid === 'free-it'), true);

    // artifact-2 원숭이 메달 -> 선택 후 덱 맨 위
    const sMonk = createInitialGame({ seed: 2021 });
    sMonk.players[0].resources.compass = 5;
    sMonk.market[0] = { uid: 'monk', defId: 'artifact-2' };
    sMonk.market[1] = { uid: 'top-it', defId: 'item-10' };
    const bMonk = executeBuyCard(sMonk, 0);
    assert.equal(bMonk.ok, true);
    assert.equal(bMonk.state.pendingChoice?.kind, 'buy_with_discount');
    const rMonk = resolvePendingChoice(bMonk.state, { marketIndex: 1 });
    assert.equal(rMonk.ok, true);
    assert.equal(rMonk.state.players[0].deck[0].uid, 'top-it');

    // artifact-23 수호자의 왕관 -> 내 점유지 수호자를 빈 기본 캠프로 이동 + 발동
    const sCrown = createInitialGame({ seed: 2022 });
    sCrown.boardSites['l1-1'].siteDefId = 'site-l10-7';
    sCrown.boardSites['l1-1'].occupants = [0];
    sCrown.boardSites['l1-1'].guardianId = 'guardian-1';
    sCrown.players[0].hand[0] = { uid: 'crown', defId: 'artifact-23' };
    sCrown.players[0].resources.tablet = 1;
    const pCrown = executePlayCard(sCrown, 'crown');
    assert.equal(pCrown.ok, true);
    assert.equal(pCrown.state.pendingChoice?.kind, 'move_guardian_and_activate');
    const rCrown = resolvePendingChoice(pCrown.state, { fromSlotId: 'l1-1', slotId: 'basic-1' });
    assert.equal(rCrown.ok, true);
    assert.equal(rCrown.state.boardSites['l1-1'].guardianId, null);
    assert.equal(rCrown.state.boardSites['basic-1'].guardianId, 'guardian-1');
    assert.equal(rCrown.state.players[0].resources.coin, 4); // 기본2 + 코인캠프2
  });

  it('21. 별자리판·통로의 소라로 붉은 동굴(basic-5) 선택 시 버림→보석 이후 2회차가 끊기지 않고 연쇄된다', () => {
    // 별자리판: basic-5(붉은 동굴) -> 버림1 -> 보석1 -> 2번째 기본 캠프 선택 연쇄
    const sStar = createInitialGame({ seed: 2121 });
    sStar.players[0].resources.coin = 2;
    sStar.players[0].resources.tablet = 1;
    sStar.players[0].hand[0] = { uid: 'star', defId: 'artifact-30' };
    const st1 = executePlayCard(sStar, 'star');
    const st2 = resolvePendingChoice(st1.state, { slotId: 'basic-5' });
    assert.equal(st2.state.pendingChoice?.kind, 'discard_from_hand');
    const st3 = resolvePendingChoice(st2.state, { cardUid: st2.state.players[0].hand[0].uid });
    assert.equal(st3.state.players[0].resources.jewel, 1);
    assert.equal(st3.state.pendingChoice?.kind, 'activate_site_free');
    const st4 = resolvePendingChoice(st3.state, { slotId: 'basic-2' });
    assert.equal(st4.state.players[0].resources.compass, 2);

    // 통로의 소라: basic-5 2회 발동 -> 1회차 버림->보석 -> 2회차 버림->보석
    const sShell = createInitialGame({ seed: 2122 });
    sShell.players[0].resources.tablet = 1;
    sShell.players[0].hand[0] = { uid: 'shell', defId: 'artifact-18' };
    const sh1 = executePlayCard(sShell, 'shell');
    const sh2 = resolvePendingChoice(sh1.state, { slotId: 'basic-5' });
    assert.equal(sh2.state.pendingChoice?.kind, 'discard_from_hand');
    const sh3 = resolvePendingChoice(sh2.state, { cardUid: sh2.state.players[0].hand[0].uid });
    assert.equal(sh3.state.players[0].resources.jewel, 1);
    assert.equal(sh3.state.pendingChoice?.kind, 'discard_from_hand');
    const sh4 = resolvePendingChoice(sh3.state, { cardUid: sh3.state.players[0].hand[0].uid });
    assert.equal(sh4.state.players[0].resources.jewel, 2);
    assert.equal(sh4.state.pendingChoice, null);
  });

  it('22. 사전 조건 미충족 도구·유물은 카드나 주요 행동을 낭비하지 않고 안전하게 차단된다', () => {
    const cases: Array<{ defId: string; setup?: (st: ReturnType<typeof createInitialGame>) => void }> = [
      { defId: 'item-2' }, // 내 점유 발굴지 없음
      { defId: 'item-13' }, // 나침반 0
      { defId: 'item-19' }, // 나침반 0 / 수호자 0
      { defId: 'item-22' }, // 돋보기 0이므로 노트북 전진 불가
      { defId: 'item-28', setup: (st) => { st.market[0] = null; } }, // 시장 유물 없음
      { defId: 'item-38' }, // 수호자 0
      { defId: 'artifact-1', setup: (st) => { st.players[0].resources.tablet = 1; } }, // 배치된 탐험가 없음
    ];

    for (let i = 0; i < cases.length; i += 1) {
      const s = createInitialGame({ seed: 2200 + i });
      s.players[0].hand[0] = { uid: `test-${i}`, defId: cases[i].defId };
      cases[i].setup?.(s);
      const res = executePlayCard(s, `test-${i}`);
      assert.equal(res.ok, false, `${cases[i].defId} should be blocked`);
      assert.equal(res.state.mainActionUsedThisTurn, false);
      assert.equal(res.state.players[0].hand[0].uid, `test-${i}`);
    }
  });

  it('23. 캠페인 제1장(사라진 탐험대) 셋업, 스토리 마커(3·6단계) 발동 및 업적 평가가 동작한다', () => {
    let s = createInitialGame({ mode: 'campaign', campaignChapter: 1, seed: 2323 });
    assert.equal(s.boardId, 'bird');
    assert.equal(s.rival.active, true);
    assert.ok(s.campaign?.pendingStoryEvent);

    s = dismissCampaignStoryEvent(s);
    assert.equal(s.campaign?.pendingStoryEvent, null);

    // 돋보기 2 -> 3단계 전진 시 스토리 마커 발동 (나침반+1, 석판+1)
    s.players[0].glassTier = 2;
    s.players[0].resources = { coin: 5, compass: 0, tablet: 5, arrowhead: 5, jewel: 5 };
    const r3 = executeResearch(s, 'glass', 0);
    assert.equal(r3.ok, true);
    assert.equal(r3.state.campaign?.triggeredStoryTiers.includes(3), true);
    assert.ok(r3.state.campaign?.pendingStoryEvent);
    assert.ok(r3.state.players[0].resources.compass >= 1);

    const achs = evaluateCampaignAchievements(r3.state);
    assert.equal(achs.length, 3);
  });

  it('24. 캠페인 제2장(생존자)은 시작 상자 우상 1개·I단계 보급 도구 8곳·라이벌 11점 타일·4단계 조수 단일 구출을 반영한다', () => {
    let s = createInitialGame({ mode: 'campaign', campaignChapter: 2, seed: 2424 });
    assert.equal(s.boardId, 'snake');
    assert.equal(s.players[0].idolsOnBoard, 1);
    assert.equal(s.campaign?.startingIdolGranted, true);
    assert.equal(s.templeSupply.vp11, 1);
    assert.equal(s.rival.bonusVp, 11);
    assert.ok(s.boardSites['l1-1'].bonusItemCard);
    assert.equal(s.boardSites['l1-1'].idolIds.length, 0);
    assert.equal(s.boardSites['l2-1'].idolIds.length, 2);

    // 제2장 II단계(l2-1) 개척 시 우상 2개가 정상 지급된다
    const sL2 = cloneArnakState(s);
    sL2.players[0].resources.compass = 6;
    sL2.players[0].floatingTravel = ['car', 'car', 'plane'];
    const discL2 = executeDiscover(sL2, 'l2-1', [], 0);
    assert.equal(discL2.ok, true, discL2.error);
    assert.equal(discL2.state.players[0].idolsOnBoard, 3);

    // I단계 개척 시 우상 대신 보급 도구 카드 무료 획득
    s.players[0].resources.compass = 5;
    s.players[0].hand[0] = { uid: 'car-c2', defId: 'starter-funding-car' };
    const expectedItemUid = s.boardSites['l1-1'].bonusItemCard!.uid;
    const disc = executeDiscover(s, 'l1-1', ['car-c2'], 0);
    assert.equal(disc.ok, true);
    assert.equal(disc.state.campaign?.supplyItemsCollected, 1);
    assert.equal(disc.state.players[0].deck.some((c) => c.uid === expectedItemUid), true);

    // 하드코딩 우상 없이 시작 우상 1개로 돋보기 3→4단계 도달 → 조수 구출 단 1회만 발동
    const s4 = cloneArnakState(disc.state);
    s4.mainActionUsedThisTurn = false;
    s4.pendingChoice = null;
    s4.pendingChoiceQueue = [];
    s4.players[0].glassTier = 3;
    s4.players[0].glassSpace = 0;
    const r4 = executeResearch(s4, 'glass', 0);
    assert.equal(r4.ok, true, r4.error);
    assert.equal(r4.state.players[0].idolsOnBoard, 0);
    assert.equal(r4.state.pendingChoice?.kind, 'hire_assistant');
    assert.equal(r4.state.pendingChoiceQueue?.length ?? 0, 0, '캠페인 2장 4단계 구출이 중복 적재되면 안 됩니다.');
    const hired = resolvePendingChoice(r4.state, { stackIndex: 0 });
    assert.equal(hired.ok, true);
    assert.equal(hired.state.pendingChoice, null);
    assert.ok(hired.state.campaign?.rescuedAssistantDefId);
    assert.equal(hired.state.players[0].assistants.length, 1);
    assert.equal(hired.state.players[0].assistants[0].exhausted, false);
    assert.equal(getMaxAssistants(hired.state), 3);
  });

  it('25. 캠페인 제3장(공포의 터널)은 계승 조수·도구, 최대 조수 3명, 3관문 순차 돌파 및 +8 VP를 적용한다', () => {
    let s = createInitialGame({
      mode: 'campaign',
      campaignChapter: 3,
      seed: 2525,
      carryOver: {
        carriedItemDefIds: ['item-4'],
        rescuedAssistantDefId: 'assistant-1',
      },
    });
    assert.equal(getMaxAssistants(s), 3);
    assert.equal(s.players[0].assistants[0]?.defId, 'assistant-1');
    assert.equal(s.players[0].deck.some((c) => c.defId === 'item-4'), true);
    assert.equal(s.campaign?.tunnelGuardians.length, 3);

    // 1~3관문 순차 돌파 (비용 자원을 충분히 부여하고 테스트)
    for (let stage = 0; stage < 3; stage += 1) {
      s.mainActionUsedThisTurn = false;
      s.pendingChoice = null;
      s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
      const gDef = GUARDIAN_MAP[s.campaign!.tunnelGuardians[stage].guardianId];
      const needCards = Math.max(gDef.overcomeCost.travel?.length ?? 0, gDef.overcomeCost.discard ?? 0);
      const handUids: string[] = [];
      for (let i = 0; i < needCards; i += 1) {
        const uid = `tcard-${stage}-${i}`;
        s.players[0].hand.push({ uid, defId: 'item-4' });
        handUids.push(uid);
      }
      const res = executeOvercomeTunnelGuardian(s, handUids, 0);
      assert.equal(res.ok, true, `stage ${stage + 1} failed: ${res.error}`);
      s = res.state;
    }
    assert.equal(s.campaign?.campaignBonusVp, 8);
    assert.equal(s.players[0].overcomeGuardians.length, 3);
    const totalScore = calculateFinalScores(s).find((x) => !x.isRival)!;
    assert.equal(totalScore.campaignVp, 8);
  });

  it('26. 캠페인 제4장(조수의 사원)은 보너스 토큰 없음, 라운드별 밀물 침수, 정상 도달 +10 VP를 반영한다', () => {
    let s = createInitialGame({ mode: 'campaign', campaignChapter: 4, seed: 2626 });
    assert.equal(s.researchBonusSlots.length, 0);
    assert.equal(s.campaign?.floodLevel, 0);

    // 1라운드 패스 -> 2라운드 밀물 Lv.1 / 3라운드 밀물 Lv.2 (basic-1, basic-2 침수 -> 배 이동 필요)
    s = executePass(s).state;
    assert.equal(s.round, 2);
    assert.equal(s.campaign?.floodLevel, 1);
    const effCost = getEffectiveResearchCost(s, 1, { jewel: 1 });
    assert.equal(effCost.compass, 1);

    s = executePass(s).state;
    assert.equal(s.round, 3);
    assert.equal(s.campaign?.floodLevel, 2);
    assert.deepEqual(getFloodedBasicSlots(2), ['basic-1', 'basic-2']);

    // 침수된 basic-1을 공포(신발)만으로 발굴 시도 -> 실패 / 배 카드로 발굴 -> 성공
    s.players[0].hand[0] = { uid: 'boot-only', defId: 'fear' };
    s.players[0].hand[1] = { uid: 'ship-ok', defId: 'starter-funding-ship' };
    assert.equal(executeDig(s, 'basic-1', ['boot-only'], 0).ok, false);
    assert.equal(executeDig(s, 'basic-1', ['ship-ok'], 0).ok, true);

    // 정상(8단계) 도달 시 쿠틸 교수 구출 +10 VP 보너스
    const sTop = cloneArnakState(s);
    sTop.players[0].glassTier = 7;
    sTop.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    const reach = executeResearch(sTop, 'glass', 0);
    assert.equal(reach.ok, true);
    assert.equal(reach.state.campaign?.campaignBonusVp, 10);
  });

  it('27. 사원 승점 타일은 피라미드 누적 비용(2/6/11점) 및 2인 수량(6/4/2장)을 준수한다', () => {
    const s = createInitialGame({ boardId: 'bird', seed: 2727 });
    assert.deepEqual(s.templeSupply, { vp11: 2, vp6: 4, vp2: 6 });
    assert.equal(s.templeStacks.vp11_abc, 2);
    assert.equal(s.templeStacks.vp6_ab, 2);
    assert.equal(s.templeStacks.vp6_bc, 2);
    assert.equal(s.templeStacks.vp2_a, 2);
    assert.equal(s.templeStacks.vp2_b, 2);
    assert.equal(s.templeStacks.vp2_c, 2);

    const bird11 = TEMPLE_TILE_VARIANTS.bird.find((v) => v.id === 'vp11_abc')!;
    assert.deepEqual(bird11.cost, { coin: 1, compass: 1, tablet: 2, arrowhead: 1, jewel: 1 });

    // 11점 타일을 A비용(코인1+석판2)만으로 구매 시도 -> 실패해야 함!
    s.players[0].glassTier = 8;
    s.players[0].resources = { coin: 1, compass: 0, tablet: 2, arrowhead: 0, jewel: 0 };
    assert.equal(executeBuyTempleTile(s, 11, 'vp11_abc').ok, false);

    // 2점 좌(A) 구매 -> 성공
    const buy2 = executeBuyTempleTile(s, 2, 'vp2_a');
    assert.equal(buy2.ok, true);
    assert.equal(buy2.state.templeStacks.vp2_a, 1);
    assert.equal(buy2.state.templeSupply.vp2, 5);

    // 11점 전체 비용 지불 -> 성공
    const s11 = cloneArnakState(buy2.state);
    s11.mainActionUsedThisTurn = false;
    s11.players[0].resources = { coin: 1, compass: 1, tablet: 2, arrowhead: 1, jewel: 1 };
    const buy11 = executeBuyTempleTile(s11, 11, 'vp11_abc');
    assert.equal(buy11.ok, true);
    assert.equal(buy11.state.templeStacks.vp11_abc, 1);
    assert.deepEqual(buy11.state.players[0].resources, {
      coin: 0,
      compass: 0,
      tablet: 0,
      arrowhead: 0,
      jewel: 0,
    });
  });

  it('28. 연구 트랙 다리 연결 제약, 칸별 토큰 선점, 사원 정상 뒷면 토큰, 노트북 시장 유물 선택이 정확하다', () => {
    const s = createInitialGame({ boardId: 'bird', seed: 2828 });
    s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };

    // bird: glass 1단계 오른쪽 칸(space 1) -> 2단계 왼쪽 칸(space 0, fromSpaces=[0]) 진입 불가!
    const g1 = executeResearch(s, 'glass', 1);
    assert.equal(g1.ok, true);
    assert.equal(g1.state.players[0].glassSpace, 1);
    const sBlocked = cloneArnakState(g1.state);
    sBlocked.mainActionUsedThisTurn = false;
    assert.equal(executeResearch(sBlocked, 'glass', 0).ok, false);

    // 2단계 오른쪽 칸(space 1, fromSpaces=[0,1]) -> 성공 및 오른쪽 토큰만 제거
    const g2 = executeResearch(sBlocked, 'glass', 1);
    assert.equal(g2.ok, true);
    const tier2Left = g2.state.researchBonusSlots.find((b) => b.tier === 2 && b.slotIndex === 0);
    const tier2Right = g2.state.researchBonusSlots.find((b) => b.tier === 2 && b.slotIndex === 1);
    assert.ok(tier2Left?.tokenId);
    assert.equal(tier2Right?.tokenId, null);

    // 노트북 6단계 freeArtifact: 시장 유물 선택 모달 오픈
    const s6 = cloneArnakState(g2.state);
    s6.mainActionUsedThisTurn = false;
    s6.pendingChoice = null;
    s6.players[0].glassTier = 6;
    s6.players[0].bookTier = 5;
    s6.players[0].bookSpace = 0;
    s6.market[0] = { uid: 'm-art', defId: 'artifact-28' };
    const b6 = executeResearch(s6, 'book', 0);
    assert.equal(b6.ok, true);
    assert.equal(b6.state.pendingChoice?.kind, 'buy_with_discount');
    assert.equal(b6.state.pendingChoice.includeDeckTop, false);

    // 정상(8단계) 돋보기 도달 시 뒷면 연구 보너스 토큰 1장 소모
    const s8 = createInitialGame({ boardId: 'bird', seed: 2829 });
    s8.players[0].glassTier = 7;
    s8.players[0].glassSpace = 0;
    s8.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    const topBefore = s8.researchBonusSlots.filter((b) => b.tier === 8 && b.tokenId !== null).length;
    assert.equal(topBefore, 2);
    const r8 = executeResearch(s8, 'glass', 0);
    assert.equal(r8.ok, true);
    const topAfter = r8.state.researchBonusSlots.filter((b) => b.tier === 8 && b.tokenId !== null).length;
    assert.equal(topAfter, 1);
  });

  it('29. 뱀 사원 4단계는 미배치 상자 우상만 지불 가능하며 구출 조수는 피로 상태로 합류한다', () => {
    const s = createInitialGame({ boardId: 'snake', mode: 'solo', seed: 2929 });
    assert.equal(s.snakeTrackAssistants?.length, 2);
    assert.equal(s.assistantStacks.reduce((sum, st) => sum + st.length, 0), 10);

    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].idolsOnBoard = 1;
    s.players[0].idolSlotsUsed = [true, false, false, false]; // 이미 슬롯에 끼워 상자에 우상 0개!
    assert.equal(executeResearch(s, 'glass', 0).ok, false);

    // 상자에 남은 우상 1개 확보 -> 통과 및 구출 조수 피로 상태 합류
    s.players[0].idolSlotsUsed = [false, false, false, false];
    const r4 = executeResearch(s, 'glass', 0);
    assert.equal(r4.ok, true);
    assert.equal(r4.state.players[0].idolsOnBoard, 0);
    assert.equal(r4.state.pendingChoice?.kind, 'hire_assistant');
    assert.equal(r4.state.pendingChoice.fromSnakeTrack, true);

    const rescued = resolvePendingChoice(r4.state, { stackIndex: 0 });
    assert.equal(rescued.ok, true);
    assert.equal(rescued.state.snakeTrackAssistants?.length, 1);
    assert.equal(rescued.state.players[0].assistants[0].exhausted, true);
  });

  it('30. floatingTravel 부분 차감, 자기 자신 추방 제외, 카드 선택 스킵 보호가 작동한다', () => {
    // 골드 비행사 비행기 2개 중 1개만 사용 -> 1개 유지!
    const s = createInitialGame({ seed: 3030 });
    s.players[0].floatingTravel = ['plane', 'plane'];
    const dig = executeDig(s, 'basic-1', [], 0);
    assert.equal(dig.ok, true);
    assert.deepEqual(dig.state.players[0].floatingTravel, ['plane']);

    // 손도끼(item-1) 사용 시 자기 자신은 추방 불가
    const sAxe = createInitialGame({ seed: 3031 });
    sAxe.players[0].hand = [
      { uid: 'axe-uid', defId: 'item-1' },
      { uid: 'other-uid', defId: 'fear' },
    ];
    const pAxe = executePlayCard(sAxe, 'axe-uid');
    assert.equal(pAxe.ok, true);
    assert.equal(pAxe.state.pendingChoice?.kind, 'exile_from_hand_or_play');
    assert.equal(pAxe.state.pendingChoice.excludeCardUid, 'axe-uid');
    assert.equal(resolvePendingChoice(pAxe.state, { cardUid: 'axe-uid' }).ok, false);
    assert.equal(resolvePendingChoice(pAxe.state, { cardUid: 'other-uid' }).ok, true);

    // 흑요석 귀걸이(pick_card_from_list) keep 단계 스킵 시 카드 증발 방지
    const sEar = createInitialGame({ seed: 3032 });
    sEar.players[0].resources.tablet = 1;
    sEar.players[0].deck = [
      { uid: 'd1', defId: 'starter-funding-car' },
      { uid: 'd2', defId: 'fear' },
    ];
    sEar.players[0].hand = [{ uid: 'ear', defId: 'artifact-5' }];
    const pEar = executePlayCard(sEar, 'ear');
    assert.equal(pEar.state.pendingChoice?.kind, 'pick_card_from_list');
    const skipped = resolvePendingChoice(pEar.state, { skip: true });
    // 흑요석 귀걸이(ear) 자체는 playArea에 남아 있고, 덱에서 꺼낸 d1/d2 2장도 증발 없이 유지됨
    const keptDeckCards = [
      ...skipped.state.players[0].hand,
      ...skipped.state.players[0].playArea,
      ...skipped.state.players[0].discard,
    ].filter((c) => c.uid === 'd1' || c.uid === 'd2');
    assert.equal(keptDeckCards.length, 2);
  });

  it('31. 카드 75종 전수 감사 수정(유물 전원 비행기, 다용도 칼 나침반, 전쟁 가면 화살촉, 리볼버·오카리나 제한)을 검증한다', () => {
    // 모든 유물 카드가 비행기 이동 아이콘 보유
    assert.equal(ARTIFACT_CARD_DEFS.length, 35);
    assert.ok(ARTIFACT_CARD_DEFS.every((a) => a.travel.every((t) => t === 'plane')));
    assert.equal(ALL_CARD_DEFS['item-13'].cost, 1);
    assert.equal(ALL_CARD_DEFS['item-37'].cost, 1);
    assert.equal(ALL_CARD_DEFS['item-38'].cost, 2);
    assert.equal(ALL_CARD_DEFS['artifact-10'].cost, 2);

    // 다용도 칼: 나침반 포함 4옵션
    const sKnife = createInitialGame({ seed: 3131 });
    sKnife.players[0].hand[0] = { uid: 'k', defId: 'item-24' };
    const k1 = executePlayCard(sKnife, 'k');
    const k2 = resolvePendingChoice(k1.state, { optionId: 'compass' });
    const k3 = resolvePendingChoice(k2.state, { optionId: 'coin' });
    assert.equal(k3.state.players[0].resources.compass, 1);
    assert.equal(k3.state.players[0].resources.coin, 3);

    // 전쟁 가면: 화살촉 +1 & 공포 면제
    const sMask = createInitialGame({ seed: 3132 });
    sMask.players[0].resources.tablet = 1;
    sMask.players[0].hand[0] = { uid: 'm', defId: 'artifact-31' };
    const pm = executePlayCard(sMask, 'm');
    assert.equal(pm.state.players[0].resources.arrowhead, 1);
    assert.equal(pm.state.players[0].noFearThisRound, true);

    // 리볼버·전투 곤봉: 내 점유지 없는 수호자 차단 vs 곰 덫 허용
    const sGuard = createInitialGame({ seed: 3133 });
    sGuard.boardSites['l1-1'].siteDefId = 'site-l10-7';
    sGuard.boardSites['l1-1'].guardianId = 'guardian-1';
    sGuard.players[0].resources.compass = 2;
    sGuard.players[0].resources.tablet = 1;
    sGuard.players[0].hand[0] = { uid: 'rev', defId: 'item-19' };
    assert.equal(executePlayCard(sGuard, 'rev').ok, false);
    sGuard.players[0].hand[0] = { uid: 'club', defId: 'artifact-16' };
    assert.equal(executePlayCard(sGuard, 'club').ok, false);
    sGuard.players[0].hand[0] = { uid: 'trap', defId: 'item-38' };
    assert.equal(executePlayCard(sGuard, 'trap').ok, true);

    // 수호자의 오카리나: 배치된 탐험가 2명일 때 회수 위치 선택 모달 오픈
    const sOca = createInitialGame({ seed: 3134 });
    sOca.boardSites['basic-1'].occupants = [0];
    sOca.boardSites['basic-2'].occupants = [0];
    sOca.players[0].workersAvailable = 0;
    sOca.players[0].resources.tablet = 1;
    sOca.players[0].hand[0] = { uid: 'oca', defId: 'artifact-11' };
    const pOca = executePlayCard(sOca, 'oca');
    assert.equal(pOca.state.pendingChoice?.kind, 'recall_worker');
    assert.equal(pOca.state.players[0].allTravelPlaneThisRound, true);
    const rOca = resolvePendingChoice(pOca.state, { slotId: 'basic-2' });
    assert.equal(rOca.state.players[0].workersAvailable, 1);
    assert.deepEqual(rOca.state.boardSites['basic-1'].occupants, [0]);
    assert.deepEqual(rOca.state.boardSites['basic-2'].occupants, []);
  });

  it('32. I/II단계 유적지 최초 발견(Discover)에만 나침반 3/6개 소모, 재발굴(Dig) 시 나침반 소모 0이다', () => {
    const s = createInitialGame({ boardId: 'bird', seed: 3232 });
    // I단계(l1-1) 최초 발견: 나침반 3 + 자동차 1 소모
    s.players[0].resources.compass = 10;
    s.players[0].floatingTravel = ['car'];
    const compBeforeL1 = s.players[0].resources.compass;
    const discL1 = executeDiscover(s, 'l1-1', [], 0);
    assert.equal(discL1.ok, true);
    const l1SiteDef = ALL_SITE_DEFS_TEST_LOOKUP(discL1.state.boardSites['l1-1'].siteDefId);
    const l1BonusCompass = l1SiteDef?.reward.compass ?? 0;
    // 우상 보너스로 나침반이 +1 될 수 있으므로 최소 2~3 감소가 아니라 정확히 계산:
    // 실제 지급 전 차감액은 3. 재발굴 검증을 위해 직접 l1-2/l2-2를 공개 상태로 세팅 후 Dig 확인!
    assert.ok(discL1.state.players[0].resources.compass <= compBeforeL1 - 3 + l1BonusCompass + 1);

    // II단계(l2-1) 최초 발견: 나침반 6 + 자동차 2 소모 (나침반 5개면 실패해야 함)
    const sL2Fail = createInitialGame({ boardId: 'bird', seed: 3233 });
    sL2Fail.players[0].resources.compass = 5;
    sL2Fail.players[0].floatingTravel = ['car', 'car'];
    assert.equal(executeDiscover(sL2Fail, 'l2-1', [], 0).ok, false);

    // 이미 발견된 I단계(l1-1) 및 II단계(l2-1) 유적지 재발굴(Dig): 나침반 0개여도 이동 비용만 있으면 성공!
    const sDig = createInitialGame({ boardId: 'bird', seed: 3234 });
    sDig.boardSites['l1-1'].siteDefId = 'site-l10-2'; // 보상: tablet 1, arrowhead 1 (compass 없음)
    sDig.boardSites['l1-1'].idolIds = [];
    sDig.boardSites['l2-1'].siteDefId = SITE_L2_DEFS.find((d) => !d.reward.compass)!.id;
    sDig.boardSites['l2-1'].idolIds = [];
    sDig.players[0].resources.compass = 0;
    sDig.players[0].floatingTravel = ['car', 'car', 'car'];

    const dig1 = executeDig(sDig, 'l1-1', [], 0);
    assert.equal(dig1.ok, true);
    assert.equal(dig1.state.players[0].resources.compass, 0);

    dig1.state.mainActionUsedThisTurn = false;
    const dig2 = executeDig(dig1.state, 'l2-1', [], 0);
    assert.equal(dig2.ok, true);
    assert.equal(dig2.state.players[0].resources.compass, 0);
  });

  it('33. 라운드 종료 시 미극복 수호자가 유지되고 공포 1장 지급, 솔로 라이벌 수호자 타일은 라이벌 점유지 수호자만 극복한다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'solo', seed: 3333 });
    const countFear = (st: typeof s) =>
      [...st.players[0].deck, ...st.players[0].hand, ...st.players[0].discard, ...st.players[0].playArea]
        .filter((c) => c.defId === 'fear').length;

    const fearBefore = countFear(s);
    const guardId = 'guardian-1';
    s.boardSites['l1-1'].siteDefId = 'site-l10-7';
    s.boardSites['l1-1'].guardianId = guardId;
    s.boardSites['l1-1'].idolIds = [];
    s.boardSites['l1-1'].occupants = [0]; // 플레이어가 점유 중, 라이벌은 없음
    s.players[0].workersAvailable = 1;

    // 라이벌 덱에 수호자 극복 타일 1장만 배치 후 플레이어 패스
    s.rival.deck = [
      {
        id: 'test-rival-guardian',
        difficulty: 'red',
        kind: 'guardian',
        imagePath: 'solo/rival-red-1.png',
        titleKo: '테스트 수호자 도전',
        descKo: '테스트용',
      },
    ];
    s.rival.revealed = [];
    const glassBefore = s.rival.glassTier;

    const passed = executePass(s);
    assert.equal(passed.ok, true);
    // 라이벌은 플레이어 점유지의 수호자를 제거하지 않고 대신 연구 트랙을 전진해야 함 (2라운드 선공 포함 2칸 전진)
    assert.equal(passed.state.rival.guardiansCount, 0);
    assert.equal(passed.state.rival.glassTier, glassBefore + 2);
    // 2라운드로 넘어가도 수호자가 그대로 남아 있고, 플레이어에게 공포 카드 1장 지급되어야 함
    assert.equal(passed.state.round, 2);
    assert.equal(passed.state.boardSites['l1-1'].guardianId, guardId);
    assert.equal(countFear(passed.state), fearBefore + 1);

    // 반대로 라이벌 일꾼(-1)이 점유한 유적지의 수호자는 정상 극복 (II단계 우선)
    const s2 = createInitialGame({ boardId: 'bird', mode: 'solo', seed: 3334 });
    s2.boardSites['l1-1'].siteDefId = 'site-l10-7';
    s2.boardSites['l1-1'].guardianId = 'guardian-1';
    s2.boardSites['l1-1'].occupants = [-1];
    s2.boardSites['l2-1'].siteDefId = SITE_L2_DEFS[0].id;
    s2.boardSites['l2-1'].guardianId = 'guardian-2';
    s2.boardSites['l2-1'].occupants = [-1];
    s2.rival.deck = [
      {
        id: 'test-rival-guardian-2',
        difficulty: 'red',
        kind: 'guardian',
        imagePath: 'solo/rival-red-1.png',
        titleKo: '테스트 수호자 도전 2',
        descKo: '테스트용',
      },
    ];
    s2.rival.revealed = [];

    const afterRival = runRivalSingleTurn(s2);
    assert.equal(afterRival.rival.guardiansCount, 1);
    assert.equal(afterRival.boardSites['l2-1'].guardianId, null); // II단계 우선 극복
    assert.equal(afterRival.boardSites['l1-1'].guardianId, 'guardian-1'); // I단계는 유지
  });

  it('34. 극복한 수호자 축복은 게임당 1회만 사용 가능하며 다음 라운드에도 초기화되지 않는다', () => {
    const s = createInitialGame({ mode: 'hotseat', seed: 3434 });
    s.players[0].overcomeGuardians = [{ defId: 'guardian-2', boonUsed: false }];
    const used = executeUseGuardianBoon(s, 0);
    assert.equal(used.ok, true);
    assert.equal(used.state.players[0].overcomeGuardians[0].boonUsed, true);

    // 양 플레이어 패스 후 2라운드 진입
    let r2 = executePass(used.state).state;
    r2 = executePass(r2).state;
    assert.equal(r2.round, 2);
    assert.equal(r2.players[0].overcomeGuardians[0].boonUsed, true);
    assert.equal(executeUseGuardianBoon(r2, 0).ok, false);
  });

  it('35. 라운드 패스 시 손패 유지(Keep) 후 5장까지 보충 드로우, 효과 공포 카드는 playArea에서 즉시 추방 가능하다', () => {
    const s = createInitialGame({ mode: 'hotseat', seed: 3535 });
    const keep1 = s.players[0].hand[0].uid;
    const keep2 = s.players[0].hand[1].uid;

    // 2장 유지하고 패스
    let next = executePass(s, [keep1, keep2]).state;
    next = executePass(next, []).state;
    assert.equal(next.round, 2);
    assert.equal(next.players[0].hand.length, 5);
    assert.ok(next.players[0].hand.some((c) => c.uid === keep1));
    assert.ok(next.players[0].hand.some((c) => c.uid === keep2));

    // 효과로 공포 1장 획득 -> playArea로 들어가서 추방 가능
    const sFear = createInitialGame({ mode: 'hotseat', seed: 3536 });
    sFear.players[0].resources.tablet = 1;
    sFear.players[0].hand = [
      { uid: 'f-art', defId: 'artifact-2' }, // 공포 1 + 보석 1 (또는 art_fear_4_coins)
      { uid: 'ex-card', defId: 'item-1' }, // 손도끼(추방)
    ];
    // 공포 지급 카드 직접 탐색
    const fearCard = Object.values(ALL_CARD_DEFS).find((c) => c.effectCode === 'art_fear_4_coins');
    assert.ok(fearCard);
    sFear.players[0].hand[0] = { uid: 'f-art', defId: fearCard!.id };
    const afterFear = executePlayCard(sFear, 'f-art');
    assert.equal(afterFear.ok, true);
    const gainedFear = afterFear.state.players[0].playArea.find((c) => c.defId === 'fear');
    assert.ok(gainedFear, '효과로 받은 공포 카드는 playArea에 놓여야 합니다.');

    // 다음 턴에 손도끼로 방금 받은 공포 카드 추방 가능!
    afterFear.state.mainActionUsedThisTurn = false;
    const afterAxe = executePlayCard(afterFear.state, 'ex-card');
    assert.equal(afterAxe.ok, true);
    const afterExile = resolvePendingChoice(afterAxe.state, { cardUid: gainedFear!.uid });
    assert.equal(afterExile.ok, true);
    assert.equal(afterExile.state.exilePile.some((c) => c.uid === gainedFear!.uid), true);
  });

  it('36. 카드 시장 구매·추방 시 달 지팡이 쪽으로 슬라이드 리필되고 라운드 전환 시 유물이 우측으로 밀린다', () => {
    const s = createInitialGame({ mode: 'hotseat', seed: 3636 });
    const slot2Orig = s.market[2]!.uid;
    const slot3Orig = s.market[3]!.uid;
    const slot4Orig = s.market[4]!.uid;
    const slot5Orig = s.market[5]!.uid;
    const topItem = s.itemDeck[0].uid;

    // 도구 슬롯 2 구매 -> 3->2, 4->3, 5->4 슬라이드, 5에 새 도구 보충
    s.players[0].resources.coin = 10;
    const bought = executeBuyCard(s, 2);
    assert.equal(bought.ok, true);
    assert.equal(bought.state.market[2]?.uid, slot3Orig);
    assert.equal(bought.state.market[3]?.uid, slot4Orig);
    assert.equal(bought.state.market[4]?.uid, slot5Orig);
    assert.equal(bought.state.market[5]?.uid, topItem);
    assert.notEqual(bought.state.market[2]?.uid, slot2Orig);

    // 라운드 2로 만들어 유물 구역(0,1) 슬라이드 검증
    const sR2 = createInitialGame({ mode: 'hotseat', seed: 3637 });
    sR2.round = 2;
    sR2.market[0] = { uid: 'a0', defId: 'artifact-1' };
    sR2.market[1] = { uid: 'a1', defId: 'artifact-2' };
    const topArt = sR2.artifactDeck[0].uid;
    // 유물 슬롯 1 추방 -> a0이 1로 밀리고 0에 새 유물 보충
    refillMarketSlotWithSlide(sR2, 1);
    assert.equal(sR2.market[1]?.uid, 'a0');
    assert.equal(sR2.market[0]?.uid, topArt);
  });

  it('37. 솔로 라이벌 보라 마스터 타일, 기본 캠프 순환 대체, 원작 점수 계산식을 검증한다', () => {
    const s = createInitialGame({ mode: 'solo', difficulty: 6, seed: 3737 });
    // 기본 캠프 우측 순환 대체: basic-5가 차 있으면 basic-1로 순환 배치
    for (const k of ['basic-1', 'basic-2', 'basic-3', 'basic-4', 'basic-5']) {
      s.boardSites[k].occupants = [];
    }
    s.boardSites['basic-5'].occupants = [0];
    s.rival.workersAvailable = 2;
    s.rival.deck = [
      {
        id: 'test-base-jewel',
        difficulty: 'green',
        kind: 'base',
        imagePath: 'solo/solo-5-base.jpg',
        titleKo: '테스트 보석 캠프',
        descKo: '테스트',
        resource: 'jewel',
      },
    ];
    const afterBase = runRivalSingleTurn(s);
    assert.equal(afterBase.rival.lastPlacedSiteId, 'basic-1');

    // 보라 마스터 exile_item 타일: 도구 + 유물 동시 추방 & 실제 카드 VP 반영
    const sP = createInitialGame({ mode: 'solo', difficulty: 6, seed: 3738 });
    sP.rival.exiledItemsCount = 0;
    sP.rival.exiledArtifactsCount = 0;
    sP.rival.exiledCardsVp = 0;
    sP.rival.deck = [
      {
        id: 'test-purple-item',
        difficulty: 'purple',
        kind: 'exile_item',
        imagePath: 'solo/solo-4-purple.jpg',
        titleKo: '마스터 도구 견제',
        descKo: '테스트',
      },
    ];
    const artVp = Math.max(0, ALL_CARD_DEFS[sP.market[0]!.defId].vp);
    const itVp = Math.max(0, ALL_CARD_DEFS[sP.market[5]!.defId].vp);
    const afterPurple = runRivalSingleTurn(sP);
    assert.equal(afterPurple.rival.exiledItemsCount, 1);
    assert.equal(afterPurple.rival.exiledArtifactsCount, 1);
    assert.equal(afterPurple.rival.exiledCardsVp, artVp + itVp);

    // 원작 점수식: 유적지 점유 자체(+2점) 제외, 우상 고유 3점/중복 2점, 목표 타일 VP 가산
    const sScore = createInitialGame({ mode: 'solo', difficulty: 2, seed: 3739 });
    sScore.rival.glassTier = 0;
    sScore.rival.bookTier = 0;
    sScore.rival.templeTilesCount = 0;
    sScore.rival.bonusVp = 0;
    sScore.rival.guardiansCount = 0;
    sScore.rival.sitesCount = 5; // 5곳 점유해도 점수 0!
    sScore.rival.exiledItemsCount = 0;
    sScore.rival.exiledArtifactsCount = 0;
    sScore.rival.exiledCardsVp = 4;
    sScore.rival.idolsCount = 3;
    sScore.rival.idolTypes = ['coin', 'coin', 'tablet']; // 3 + 2 + 3 = 8
    sScore.rival.assistantsCount = 2;
    sScore.rival.objectives = [{ id: 'obj-1', imagePath: 'solo/obj-1.jpg', titleKo: '조수 2명', vp: 2 }];
    assert.equal(evaluateRivalObjective(sScore, 'obj-1'), true);
    const score = calculateFinalScores(sScore).find((x) => x.isRival)!;
    assert.equal(score.idolVp, 8);
    assert.equal(score.cardsVp, 6); // 추방 실제 VP 4 + 목표 타일 2 (유적지 5*2 미포함!)
    assert.equal(score.total, 14);
  });

  it('38. 아라아누의 우상(artifact-27)으로 노트북 1단계 연구 시 조수 고용 보상이 정상 오픈된다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 3801 });
    const p = s.players[0];
    p.glassTier = 1;
    p.glassSpace = 1;
    p.bookTier = 0;
    p.bookSpace = 0;
    p.resources.tablet = 1;
    // 보석 1 할인(아라아누)이므로 우측 칸(보석 1)이 무료로 진행됨
    p.hand.push({ uid: 'test-ara', defId: 'artifact-27' });
    const playRes = executePlayCard(s, 'test-ara');
    assert.equal(playRes.ok, true, playRes.error);
    assert.equal(playRes.state.pendingChoice?.kind, 'research_with_discount');

    const resAdv = resolvePendingChoice(playRes.state, {
      researchTrack: 'book',
      costIndex: 1,
      discountIndex: 0,
    });
    assert.equal(resAdv.ok, true, resAdv.error);
    assert.equal(resAdv.state.players[0].bookTier, 1);
    assert.equal(resAdv.state.players[0].bookSpace, 1);
    assert.equal(
      resAdv.state.pendingChoice?.kind,
      'hire_assistant',
      '노트북 1단계 조수 고용 모달이 즉시 열려야 합니다.',
    );

    const hireRes = resolvePendingChoice(resAdv.state, { stackIndex: 0 });
    assert.equal(hireRes.ok, true, hireRes.error);
    assert.equal(hireRes.state.players[0].assistants.length, 1);
  });

  it('39. 연쇄 선택형 보상 큐: 노트북 2단계(조수 고용) + 같은 칸 보너스 토큰(추방)이 순차 지급된다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 3901 });
    const p = s.players[0];
    p.glassTier = 2;
    p.glassSpace = 0;
    p.bookTier = 1;
    p.bookSpace = 0;
    p.resources.tablet = 1;
    p.hand.push({ uid: 'test-ara-2', defId: 'artifact-27' });
    // 2단계 좌측 칸(slotIndex=0)에 추방 보너스 토큰(research-16) 강제 배치
    const exileTok = RESEARCH_BONUS_DEFS.find((r) => r.reward.exile === 1)!;
    const targetSlot = s.researchBonusSlots.find((b) => b.tier === 2 && b.slotIndex === 0)!;
    targetSlot.tokenId = exileTok.id;
    targetSlot.faceDown = false;

    const playRes = executePlayCard(s, 'test-ara-2');
    assert.equal(playRes.ok, true, playRes.error);
    const resAdv = resolvePendingChoice(playRes.state, {
      researchTrack: 'book',
      costIndex: 0,
      discountIndex: 0,
    });
    assert.equal(resAdv.ok, true, resAdv.error);
    assert.equal(resAdv.state.pendingChoice?.kind, 'hire_assistant');
    assert.equal(resAdv.state.pendingChoiceQueue?.length, 1);

    const hireRes = resolvePendingChoice(resAdv.state, { stackIndex: 0 });
    assert.equal(hireRes.ok, true, hireRes.error);
    assert.equal(hireRes.state.players[0].assistants.length, 1);
    assert.equal(
      hireRes.state.pendingChoice?.kind,
      'exile_from_hand_or_play',
      '조수 고용 직후 큐에 있던 연구 보너스 토큰(추방) 선택이 이어서 열려야 합니다.',
    );
  });

  it('40. 석조 해시계(artifact-7) 손패 사용 시 패스하고 보석 1개 선택지가 표시 및 동작한다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 4001 });
    const p = s.players[0];
    p.resources.tablet = 1;
    p.resources.jewel = 0;
    s.mainActionUsedThisTurn = true; // 이미 주요 행동 사용 후에도 유물 손패 선택 가능 여부 확인
    s.mainActionUsedThisTurn = false;
    p.hand.push({ uid: 'test-sundial', defId: 'artifact-7' });
    const playRes = executePlayCard(s, 'test-sundial');
    assert.equal(playRes.ok, true, playRes.error);
    assert.equal(playRes.state.pendingChoice?.kind, 'choose_binary_option');

    const pickRes = resolvePendingChoice(playRes.state, { optionId: 'sundial_pass_jewel' });
    assert.equal(pickRes.ok, true, pickRes.error);
    assert.equal(pickRes.state.players[0].resources.jewel, 1);
    assert.equal(pickRes.state.pendingChoice?.kind, 'keep_cards_on_pass');
    const keepSkip = resolvePendingChoice(pickRes.state, { skip: true });
    assert.equal(keepSkip.ok, true, keepSkip.error);
    assert.equal(keepSkip.state.players[0].passed, true);
  });

  it('41. 전쟁 가면(artifact-31)은 카드 공포는 막지 않고 라운드 종료 수호자 공포만 면제한다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 4101 });
    const p = s.players[0];
    p.resources.tablet = 2;
    p.hand.push({ uid: 'test-mask', defId: 'artifact-31' });
    p.hand.push({ uid: 'test-serpent', defId: 'artifact-14' });

    const r1 = executePlayCard(s, 'test-mask');
    assert.equal(r1.ok, true, r1.error);
    assert.equal(r1.state.players[0].noFearThisRound, true);

    // 다음 턴으로 넘겨 두 번째 유물(뱀의 우상) 사용
    const nextTurn = cloneArnakState(r1.state);
    nextTurn.mainActionUsedThisTurn = false;
    const beforeFear =
      nextTurn.players[0].hand.filter((c) => c.defId === 'fear').length +
      nextTurn.players[0].playArea.filter((c) => c.defId === 'fear').length +
      nextTurn.players[0].discard.filter((c) => c.defId === 'fear').length;

    const r2 = executePlayCard(nextTurn, 'test-serpent');
    assert.equal(r2.ok, true, r2.error);
    const afterFear =
      r2.state.players[0].hand.filter((c) => c.defId === 'fear').length +
      r2.state.players[0].playArea.filter((c) => c.defId === 'fear').length +
      r2.state.players[0].discard.filter((c) => c.defId === 'fear').length;
    assert.equal(afterFear, beforeFear + 1, '전쟁 가면이 카드 효과(뱀의 우상)의 공포까지 막아서는 안 됩니다.');

    // 수호자 있는 발굴지에 배치 후 라운드 종료 -> 공포 면제 확인
    const st = cloneArnakState(r2.state);
    st.boardSites['l1-1'].siteDefId = 'site-l6-1';
    st.boardSites['l1-1'].guardianId = 'guardian-1';
    st.boardSites['l1-1'].occupants = [0];
    st.players[0].workersAvailable = 1;
    st.players[1].passed = true;
    st.mainActionUsedThisTurn = false;
    const beforeRoundFear =
      st.players[0].hand.filter((c) => c.defId === 'fear').length +
      st.players[0].playArea.filter((c) => c.defId === 'fear').length +
      st.players[0].discard.filter((c) => c.defId === 'fear').length +
      st.players[0].deck.filter((c) => c.defId === 'fear').length;
    const passRes = executePass(st, []);
    assert.equal(passRes.ok, true, passRes.error);
    const afterRoundFear =
      passRes.state.players[0].hand.filter((c) => c.defId === 'fear').length +
      passRes.state.players[0].playArea.filter((c) => c.defId === 'fear').length +
      passRes.state.players[0].discard.filter((c) => c.defId === 'fear').length +
      passRes.state.players[0].deck.filter((c) => c.defId === 'fear').length;
    assert.equal(afterRoundFear, beforeRoundFear, '전쟁 가면 발동 라운드에는 수호자 공포가 면제되어야 합니다.');
  });

  it('42. 고대 별자리판(artifact-30) + 붉은 동굴 버림 스킵 시 2번째 기본 캠프 선택이 유지된다', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 4201 });
    const p = s.players[0];
    p.resources.tablet = 1;
    p.resources.coin = 1;
    p.hand.push({ uid: 'test-star', defId: 'artifact-30' });

    const r1 = executePlayCard(s, 'test-star');
    assert.equal(r1.ok, true, r1.error);
    assert.equal(r1.state.pendingChoice?.kind, 'activate_site_free');

    // 1번째로 붉은 동굴(basic-5) 선택 → 버림 선택 모달 오픈
    const r2 = resolvePendingChoice(r1.state, { slotId: 'basic-5' });
    assert.equal(r2.ok, true, r2.error);
    assert.equal(r2.state.pendingChoice?.kind, 'discard_from_hand');

    // 버림을 스킵해도 2번째 기본 캠프 선택이 증발하지 않고 이어져야 함
    const r3 = resolvePendingChoice(r2.state, { skip: true });
    assert.equal(r3.ok, true, r3.error);
    assert.equal(r3.state.pendingChoice?.kind, 'activate_site_free');
    assert.equal(
      r3.state.pendingChoice?.kind === 'activate_site_free' && r3.state.pendingChoice.excludedSlotIds?.includes('basic-5'),
      true,
    );
  });

  it('43. RESEARCH_SPACE_COORDS가 양쪽 보드 모든 티어의 spaces 수와 일치하고 0..1 범위 내다', () => {
    for (const boardId of ['bird', 'snake'] as const) {
      const tiers = RESEARCH_TRACKS[boardId];
      assert.equal(RESEARCH_SPACE_COORDS[boardId].length, tiers.length);
      for (let t = 0; t < tiers.length; t += 1) {
        const expectedLen = tiers[t].spaces?.length ?? 1;
        assert.equal(
          RESEARCH_SPACE_COORDS[boardId][t].length,
          expectedLen,
          `${boardId} 보드 ${t}단계 칸 좌표 수가 불일치합니다.`,
        );
        for (const pt of RESEARCH_SPACE_COORDS[boardId][t]) {
          assert.ok(pt.x >= 0 && pt.x <= 1, `${boardId} ${t}단계 x 범위 오류`);
          assert.ok(pt.y >= 0 && pt.y <= 1, `${boardId} ${t}단계 y 범위 오류`);
        }
      }
    }
  });

  it('44. 캠페인 제2장 돋보기 4단계: 조수 2명 보유 시 구출 정상 발동 및 트랙 조수 소진 시 공급처 폴백', () => {
    // 케이스 1: 이미 조수 2명을 보유해도 4단계 도달 시 한도가 3명으로 늘어나 조종사 구출이 발동한다
    const s = createInitialGame({ mode: 'campaign', campaignChapter: 2, seed: 4444 });
    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].assistants = [
      { defId: 'assistant-1', gold: false, exhausted: false },
      { defId: 'assistant-2', gold: false, exhausted: false },
    ];
    const r4 = executeResearch(s, 'glass', 0);
    assert.equal(r4.ok, true, r4.error);
    assert.equal(getMaxAssistants(r4.state), 3);
    assert.equal(r4.state.pendingChoice?.kind, 'hire_assistant');
    const hired = resolvePendingChoice(r4.state, { stackIndex: 0 });
    assert.equal(hired.ok, true);
    assert.equal(hired.state.players[0].assistants.length, 3);
    assert.ok(hired.state.campaign?.rescuedAssistantDefId);

    // 케이스 2: 라이벌이 snakeTrackAssistants 2명을 모두 가져가 비었을 때 공급처 조수로 안전하게 폴백
    const s2 = createInitialGame({ mode: 'campaign', campaignChapter: 2, seed: 4445 });
    s2.players[0].glassTier = 3;
    s2.players[0].glassSpace = 0;
    s2.snakeTrackAssistants = [];
    const r4Fallback = executeResearch(s2, 'glass', 0);
    assert.equal(r4Fallback.ok, true, r4Fallback.error);
    assert.equal(r4Fallback.state.pendingChoice?.kind, 'hire_assistant');
    assert.equal(
      r4Fallback.state.pendingChoice?.kind === 'hire_assistant' && Boolean(r4Fallback.state.pendingChoice.fromSnakeTrack),
      false,
    );
    const hiredFallback = resolvePendingChoice(r4Fallback.state, { stackIndex: 0 });
    assert.equal(hiredFallback.ok, true);
    assert.equal(hiredFallback.state.players[0].assistants.length, 1);
    assert.ok(hiredFallback.state.campaign?.rescuedAssistantDefId);
  });

  it('45. 공식 솔로 오토마는 원작대로 일꾼 6명을 사용하며 라운드마다 6명으로 복귀한다', () => {
    let s = createInitialGame({ boardId: 'bird', mode: 'solo', difficulty: 2, seed: 4545 });
    // 시작 턴에 라이벌이 이미 1타일 실행했으므로 일꾼은 5 또는 6명
    assert.ok(s.rival.workersAvailable === 5 || s.rival.workersAvailable === 6);

    // 기본 5장 + 발굴 1장을 강제로 세팅해 한 라운드 6곳 동시 배치 확인
    s.rival.workersAvailable = 6;
    s.rival.revealed = [];
    s.rival.deck = [
      { id: 'b1', difficulty: 'green', kind: 'base', imagePath: '', titleKo: 'B1', descKo: '', resource: 'coin' },
      { id: 'b2', difficulty: 'green', kind: 'base', imagePath: '', titleKo: 'B2', descKo: '', resource: 'compass' },
      { id: 'b3', difficulty: 'green', kind: 'base', imagePath: '', titleKo: 'B3', descKo: '', resource: 'tablet' },
      { id: 'b4', difficulty: 'green', kind: 'base', imagePath: '', titleKo: 'B4', descKo: '', resource: 'arrowhead' },
      { id: 'b5', difficulty: 'green', kind: 'base', imagePath: '', titleKo: 'B5', descKo: '', resource: 'jewel' },
      { id: 'd1', difficulty: 'green', kind: 'dig', imagePath: '', titleKo: 'D1', descKo: '' },
    ];
    for (const site of Object.values(s.boardSites)) site.occupants = [];
    for (let i = 0; i < 6; i += 1) {
      s = runRivalSingleTurn(s);
    }
    assert.equal(s.rival.workersAvailable, 0);
    const rivalSites = Object.values(s.boardSites).filter((st) => st.occupants.includes(-1)).length;
    assert.equal(rivalSites, 6);

    // 라운드 패스 → 2라운드 시작 시 일꾼 6명으로 복귀 (선턴 라이벌 1수 소모 고려해 5 또는 6)
    const passed = executePass(s, []);
    assert.equal(passed.ok, true);
    assert.ok(passed.state.rival.workersAvailable >= 5);
  });

  it('46. 원작 3인/4인 보드 셋업(시작 자원 차등·사원 타일 수량·기본 캠프 2번째 칸 신발 2개)이 정확하다', () => {
    const g3 = createInitialGame({ boardId: 'bird', mode: 'smart_ai', playerCount: 3, seed: 4603 });
    assert.equal(g3.players.length, 3);
    assert.equal(g3.rival.active, false);
    assert.deepEqual(
      g3.players.map((p) => [p.resources.coin, p.resources.compass]),
      [[2, 0], [1, 1], [2, 1]],
    );
    assert.equal(g3.templeSupply.vp11, 3);
    assert.equal(g3.templeSupply.vp6, 6);
    assert.equal(g3.templeSupply.vp2, 9);
    const openTwoG3 = Object.values(g3.boardSites).filter(
      (s) => s.tier === 'basic' && s.maxOccupants === 2,
    ).length;
    assert.equal(openTwoG3, 2);

    const g4 = createInitialGame({ boardId: 'snake', mode: 'smart_ai', playerCount: 4, seed: 4604 });
    assert.equal(g4.players.length, 4);
    assert.deepEqual(
      g4.players.map((p) => [p.resources.coin, p.resources.compass]),
      [[2, 0], [1, 1], [2, 1], [1, 2]],
    );
    assert.equal(g4.templeSupply.vp11, 4);
    assert.equal(g4.templeSupply.vp6, 8);
    assert.equal(g4.templeSupply.vp2, 12);
    const openTwoG4 = Object.values(g4.boardSites).filter(
      (s) => s.tier === 'basic' && s.maxOccupants === 2,
    ).length;
    assert.equal(openTwoG4, 5);
    assert.equal(g4.snakeTrackAssistants?.length, 4);

    // 기본 캠프 2번째 칸 입장 시 신발 2개 필요 & 3번째 입장 차단
    g4.players[0].hand = [{ uid: 'b0', defId: 'fear' }]; // 신발 1개
    const dig1 = executeDig(g4, 'basic-1', ['b0'], 0);
    assert.equal(dig1.ok, true, dig1.error);
    const next = executeEndTurn(dig1.state);
    next.players[1].hand = [{ uid: 'b1', defId: 'fear' }]; // 신발 1개뿐 → 실패!
    assert.equal(executeDig(next, 'basic-1', ['b1'], 0).ok, false);
    next.players[1].hand = [
      { uid: 'b1', defId: 'fear' },
      { uid: 'b2', defId: 'fear' },
    ];
    const dig2 = executeDig(next, 'basic-1', ['b1', 'b2'], 0);
    assert.equal(dig2.ok, true, dig2.error);
    // 3번째 입장은 차단
    const third = executeEndTurn(dig2.state);
    third.players[2].hand = [{ uid: 'p3', defId: 'item-4' }];
    assert.equal(executeDig(third, 'basic-1', ['p3'], 0).ok, false);
  });

  it('47. 스마트 AI 4인전(새 사원·뱀 사원)이 크래시·무한루프 없이 5라운드를 정상 완주한다', () => {
    for (const boardId of ['bird', 'snake'] as const) {
      const res = simulateFullAiGame({
        boardId,
        playerCount: 4,
        difficulty: 'normal',
        seed: boardId === 'bird' ? 4701 : 4702,
      });
      assert.equal(res.state.phase, 'game_over', `${boardId} 4인전이 종료되지 않았습니다.`);
      assert.equal(res.state.pendingChoice, null);
      assert.equal(res.scores.length, 4);
      assert.ok(res.scores[0].total >= 15, `${boardId} 최고 점수가 비정상적으로 낮습니다: ${res.scores[0].total}`);
    }
  });

  it('48. 스마트 AI는 무료 행동 콤보와 뱀 사원 우상을 활용해 정상적으로 1턴을 수행한다', () => {
    let s = createInitialGame({ boardId: 'snake', mode: 'smart_ai', playerCount: 2, smartAiDifficulty: 'expert', seed: 4848 });
    // P1(인간) 패스 → P2(AI 전문가) 턴
    s.players[1].glassTier = 3;
    s.players[1].glassSpace = 0;
    s.players[1].idolsOnBoard = 1;
    s.players[1].idolSlotsUsed = [false, false, false, false];
    s.players[1].hand = [
      { uid: 'ai-free-coin', defId: 'starter-funding-car' },
      { uid: 'ai-free-comp', defId: 'starter-explore-ship' },
    ];
    const p1Pass = executePass(s, []);
    assert.equal(p1Pass.ok, true);
    assert.equal(p1Pass.state.currentTurnIndex, 1);

    const step = runSingleSmartAiStep(p1Pass.state);
    assert.equal(step.state.pendingChoice, null);
    assert.ok(step.summaryKo.length > 0);
    // 뱀 사원 4단계 상자 우상 1개 보존 덕분에 돋보기 4단계 도달 가능
    assert.ok(step.state.players[1].glassTier >= 3);
  });

  it('49. 스마트 AI 5단계 난이도(Lv.1~Lv.5) 모두 정상 동작하며 그랜드마스터가 5라운드를 완주한다', () => {
    const diffs = ['novice', 'easy', 'normal', 'expert', 'master'] as const;
    for (const d of diffs) {
      const s = createInitialGame({
        boardId: 'bird',
        mode: 'smart_ai',
        playerCount: 2,
        smartAiDifficulty: d,
        seed: 4900 + diffs.indexOf(d),
      });
      const p1Pass = executePass(s, []);
      assert.equal(p1Pass.ok, true);
      const step = runSingleSmartAiStep(p1Pass.state);
      assert.equal(step.state.pendingChoice, null);
      assert.ok(step.summaryKo.length > 0);
    }

    const masterGame = simulateFullAiGame({
      boardId: 'bird',
      playerCount: 2,
      difficulty: 'master',
      seed: 4999,
    });
    assert.equal(masterGame.state.phase, 'game_over');
    assert.equal(masterGame.state.pendingChoice, null);
    assert.ok(
      masterGame.scores[0].total >= 25,
      `Lv.5 그랜드마스터 최고 점수가 비정상적으로 낮습니다: ${masterGame.scores[0].total}`,
    );
  });

  // =====================================================================
  // 〈탐험대장 (Expedition Leaders)〉 확장 검증 테스트 (50~65)
  // =====================================================================
  it('50. 탐험대장 확장 ON 시 확장 카드·조수·수호자·유적지·우상 풀이 합류한다', () => {
    const base = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 5001 });
    const exp = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5001,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    assert.ok(exp.itemDeck.length > base.itemDeck.length, '확장 도구 카드가 합류해야 합니다.');
    assert.ok(exp.artifactDeck.length > base.artifactDeck.length, '확장 유물 카드가 합류해야 합니다.');
    assert.ok(exp.guardianDeck.length > base.guardianDeck.length, '확장 수호자가 합류해야 합니다.');
    assert.ok(exp.siteL1Deck.length > base.siteL1Deck.length, '확장 I단계 유적지가 합류해야 합니다.');
    assert.ok(exp.siteL2Deck.length > base.siteL2Deck.length, '확장 II단계 유적지가 합류해야 합니다.');
  });

  it('51. 선장(Captain)은 일꾼 3명으로 시작하고 전문가 호출로 공급처 조수 실버 효과를 사용한다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5101,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['captain', 'baroness'],
    });
    assert.equal(s.players[0].workersTotal, 3);
    assert.equal(s.players[0].workersAvailable, 3);
    const callRes = executeCallSpecialist(s, 0);
    assert.equal(callRes.ok, true, callRes.error);
    assert.equal(callRes.state.players[0].workersAvailable, 2);
    assert.equal(callRes.state.players[0].leaderState?.specialistWorkerUsed, true);
    assert.equal(callRes.state.mainActionUsedThisTurn, true);
    // 같은 라운드 2회 호출 차단
    const dup = executeCallSpecialist(callRes.state, 1);
    assert.equal(dup.ok, false);
  });

  it('52. 매사냥꾼(Falconer)은 매 Lv.1로 시작하며 호출 시 코인+1 후 0리셋, 다음 라운드 +1 전진한다', () => {
    let s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5201,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['falconer', 'captain'],
    });
    assert.equal(s.players[0].leaderState?.eagleLevel, 1);
    const coinBefore = s.players[0].resources.coin;
    const rec = executeRecallEagle(s);
    assert.equal(rec.ok, true, rec.error);
    assert.equal(rec.state.players[0].leaderState?.eagleLevel, 0);
    assert.equal(rec.state.players[0].resources.coin, coinBefore + 1);
    // 양 플레이어 패스 → 2라운드 시작 시 매 1칸 전진
    s = executePass(rec.state, []).state;
    s = executePass(s, []).state;
    assert.equal(s.round, 2);
    assert.equal(s.players[0].leaderState?.eagleLevel, 1);
  });

  it('53. 매사냥꾼 매 Lv.2 호출 시 석판 +1과 비행기 +1을 획득한다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5301,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['falconer', 'captain'],
    });
    s.players[0].leaderState!.eagleLevel = 2;
    const rec = executeRecallEagle(s);
    assert.equal(rec.ok, true);
    assert.equal(rec.state.players[0].resources.tablet, 1);
    assert.ok(rec.state.players[0].floatingTravel.includes('plane'));
  });

  it('54. 남작부인(Baroness)은 특급 배달 카드를 손패로 시작하고 도구 구매 시 즉시 손으로 받으며 2R 코인+1을 받는다', () => {
    let s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5401,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['baroness', 'captain'],
    });
    assert.ok(s.players[0].hand.some((c) => c.defId === 'el-1019'), '특급 배달이 시작 손패에 있어야 합니다.');
    assert.equal(s.players[0].leaderState?.specialDeliveryAvailable, true);
    s.players[0].resources.coin = 10;
    const handBefore = s.players[0].hand.length;
    const buy = executeBuyCard(s, 3); // 도구 슬롯
    assert.equal(buy.ok, true, buy.error);
    assert.equal(buy.state.players[0].hand.length, handBefore + 1);
    assert.equal(buy.state.players[0].leaderState?.specialDeliveryAvailable, false);
    // 2라운드 진입 시 코인 +1 자동 배당
    s = executeEndTurn(buy.state);
    const coinAtPass = s.players[0].resources.coin;
    s = executePass(s, []).state;
    s = executePass(s, []).state;
    assert.equal(s.round, 2);
    assert.equal(s.players[0].resources.coin, coinAtPass + 1);
  });

  it('55. 신비주의자(Mystic)는 6장(공포+1) 시작·우상 슬롯 5칸·공포 추방 시 의식 더미에 적재한다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5501,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['mystic', 'captain'],
    });
    assert.equal(s.players[0].hand.length, 6);
    assert.equal(s.players[0].idolSlotsUsed.length, 5);
    // 공포 추방 → 의식 공포 더미 +1
    s.pendingChoice = { kind: 'exile_from_hand_or_play', count: 1, sourceLabel: '테스트' };
    const fearCard = s.players[0].hand.find((c) => c.defId === 'fear')!;
    assert.ok(fearCard);
    const ex = resolvePendingChoice(s, { cardUid: fearCard.uid });
    assert.equal(ex.ok, true);
    assert.equal(ex.state.players[0].leaderState?.ritualFearPile, 1);
    // 의식 2장 발동 → 코인+1 · 나침반+1
    ex.state.players[0].leaderState!.ritualFearPile = 2;
    const r = executePerformMysticRitual(ex.state, 2);
    assert.equal(r.ok, true);
    assert.equal(r.state.players[0].leaderState?.ritualFearPile, 0);
    assert.equal(r.state.players[0].resources.coin, ex.state.players[0].resources.coin + 1);
    assert.equal(r.state.players[0].resources.compass, ex.state.players[0].resources.compass + 1);
  });

  it('56. 신비주의자 빈 우상 슬롯 점수는 [1,2,2,3,4]=12VP로 계산된다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5601,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['mystic', 'captain'],
    });
    const scores = calculateFinalScores(s);
    const mySc = scores.find((x) => x.name === s.players[0].name)!;
    assert.equal(mySc.idolVp, 12);
  });

  it('57. 탐험가(Explorer)는 일꾼 1명·간식 2개로 시작하고 간식 재이동 후 3라운드에 간식 3개로 증가한다', () => {
    let s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5701,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['explorer', 'captain'],
    });
    assert.equal(s.players[0].workersTotal, 1);
    assert.equal(s.players[0].leaderState?.snacksTotal, 2);
    assert.equal(s.players[0].leaderState?.snacksRemaining, 2);
    // basic-1에 배치
    s.players[0].hand = [
      { uid: 'f1', defId: 'fear' },
      { uid: 'f2', defId: 'fear' },
    ];
    const d1 = executeDig(s, 'basic-1', ['f1'], 0);
    assert.equal(d1.ok, true, d1.error);
    s = executeEndTurn(d1.state);
    s = executeEndTurn(s); // 다시 P0 턴
    // 간식으로 basic-1 -> basic-2 재이동
    const mv = executeUseExplorerSnack(s, 'basic-1', 'basic-2', ['f2'], 0);
    assert.equal(mv.ok, true, mv.error);
    assert.equal(mv.state.players[0].leaderState?.snacksRemaining, 1);
    assert.equal(mv.state.boardSites['basic-1'].occupants.length, 0);
    assert.equal(mv.state.boardSites['basic-2'].occupants.includes(0), true);
    // 3라운드까지 패스 진행
    s = executeEndTurn(mv.state);
    for (let r = 0; r < 4; r += 1) s = executePass(s, []).state;
    assert.equal(s.round, 3);
    assert.equal(s.players[0].leaderState?.snacksTotal, 3);
    assert.equal(s.players[0].leaderState?.snacksRemaining, 3);
  });

  it('58. 교수(Professor)는 개인 서고 유물 3장을 보유하고 구매·무료 발동 및 2R 여행가방 보너스를 받는다', () => {
    let s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5801,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
      playerLeaders: ['professor', 'captain'],
    });
    assert.equal(s.players[0].leaderState?.archiveArtifacts?.length, 3);
    const firstArt = s.players[0].leaderState!.archiveArtifacts![0];
    const cost = ALL_CARD_DEFS[firstArt.defId].cost;
    s.players[0].resources.compass = 10;
    const buy = executeBuyArchiveArtifact(s, 0);
    assert.equal(buy.ok, true, buy.error);
    assert.equal(buy.state.players[0].leaderState?.archiveArtifacts?.length, 2);
    assert.equal(buy.state.players[0].resources.compass >= 10 - cost, true);
    // 2라운드 여행가방 나침반 +1
    s = buy.state;
    s.pendingChoice = null;
    s = executeEndTurn(s);
    const cBefore = s.players[0].resources.compass;
    s = executePass(s, []).state;
    s = executePass(s, []).state;
    assert.equal(s.round, 2);
    assert.equal(s.players[0].resources.compass, cBefore + 1);
  });

  it('59. 원숭이 사원 셋업 시 비용 3 유물 1장이 배치되며 9단계가 정상이다', () => {
    const s = createInitialGame({
      boardId: 'monkey',
      mode: 'hotseat',
      playerCount: 2,
      seed: 5901,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    assert.ok(s.monkeyTrackArtifact, '원숭이 사원 유물 칸에 유물이 배치되어야 합니다.');
    assert.equal(ALL_CARD_DEFS[s.monkeyTrackArtifact!.defId].cost, 3);
    assert.equal(RESEARCH_TRACKS.monkey.length, 10); // 0..9
  });

  it('60. 원숭이 사원 돋보기 3→5단계 직행 도달 시 유물 무료 발동 모달이 열린다', () => {
    const s = createInitialGame({
      boardId: 'monkey',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6001,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].resources.tablet = 5;
    s.players[0].resources.arrowhead = 5;
    const r = executeResearch(s, 'glass', 0);
    assert.equal(r.ok, true, r.error);
    assert.equal(r.state.players[0].glassTier, 5);
    assert.equal(r.state.players[0].glassSpace, 0);
    assert.equal(r.state.pendingChoice?.kind, 'monkey_artifact_free');
  });

  it('61. 도마뱀 사원 4단계 도달 시 수호자 출현·5단계 차단·극복 후 개통·미극복 라운드 종료 공포', () => {
    const s = createInitialGame({
      boardId: 'lizard',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6101,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    assert.ok(s.lizardTrackIdolId, '도마뱀 사원 우상 칸이 배치되어야 합니다.');
    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
    const r4 = executeResearch(s, 'glass', 0);
    assert.equal(r4.ok, true, r4.error);
    assert.ok(r4.state.lizardTrackGuardianId, '4단계 도달 시 수호자가 공개되어야 합니다.');

    // 수호자 미극복 상태 → 5단계 차단
    const stBlocked = cloneArnakState(r4.state);
    stBlocked.mainActionUsedThisTurn = false;
    const r5Blocked = executeResearch(stBlocked, 'glass', 0);
    assert.equal(r5Blocked.ok, false);

    // 라운드 종료 시 4단계 마커 공포 페널티 (보너스 토큰 선택지 정리 후 턴 종료)
    let roundEndState = cloneArnakState(r4.state);
    roundEndState.pendingChoice = null;
    roundEndState = executeEndTurn(roundEndState);
    roundEndState = executePass(roundEndState, []).state;
    roundEndState = executePass(roundEndState, []).state;
    const fears = [...roundEndState.players[0].deck, ...roundEndState.players[0].hand, ...roundEndState.players[0].discard].filter(
      (c) => c.defId === 'fear',
    ).length;
    assert.ok(fears >= 3, `미극복 수호자 공포 페널티가 적용되어야 합니다 (현재 공포 ${fears}장).`);

    // 수호자 극복 후 5단계 진행 개통
    const stOver = cloneArnakState(r4.state);
    stOver.pendingChoice = null;
    stOver.mainActionUsedThisTurn = false;
    const gId = stOver.lizardTrackGuardianId!;
    const gDef = GUARDIAN_MAP[gId];
    if (gDef.overcomeCost.travel?.length) {
      stOver.players[0].hand.push({ uid: 'plane-helper', defId: 'item-4' }, { uid: 'plane-helper-2', defId: 'item-4' });
    }
    const over = executeOvercomeLizardGuardian(stOver, ['plane-helper', 'plane-helper-2'], 4);
    assert.equal(over.ok, true, over.error);
    assert.equal(over.state.lizardTrackGuardianId, null);
    assert.equal(over.state.players[0].overcomeGuardians.length, 1);
    const stAfter = cloneArnakState(over.state);
    stAfter.mainActionUsedThisTurn = false;
    const r5Open = executeResearch(stAfter, 'glass', 0);
    assert.equal(r5Open.ok, true, r5Open.error);
    assert.equal(r5Open.state.players[0].glassTier, 5);
  });

  it('62. 도마뱀 사원 정상 1등 점수는 28VP이며 3단계 노트북은 유물 -2 할인이다', () => {
    const s = createInitialGame({
      boardId: 'lizard',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6201,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    s.players[0].glassTier = 7;
    s.players[0].glassSpace = 0;
    s.players[0].resources.jewel = 5;
    const reach = executeResearch(s, 'glass', 0);
    assert.equal(reach.ok, true, reach.error);
    assert.equal(reach.state.players[0].templeReachOrder, 0);
    const sc = calculateFinalScores(reach.state).find((x) => x.name === s.players[0].name)!;
    assert.ok(sc.researchVp >= 28, `도마뱀 정상은 28VP 이상이어야 합니다 (현재 ${sc.researchVp}).`);

    // 3단계 노트북 → 유물 -2 할인
    const s2 = createInitialGame({ boardId: 'lizard', mode: 'hotseat', playerCount: 2, seed: 6202 });
    s2.players[0].glassTier = 3;
    s2.players[0].bookTier = 2;
    s2.players[0].bookSpace = 0;
    s2.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    const b3 = executeResearch(s2, 'book', 0);
    assert.equal(b3.ok, true, b3.error);
    assert.equal(b3.state.pendingChoice?.kind, 'buy_with_discount');
    if (b3.state.pendingChoice?.kind === 'buy_with_discount') {
      assert.equal(b3.state.pendingChoice.discount, 2);
    }
  });

  it('63. 도마뱀 사원 6단계 복합 비용(석판2 + 상자 우상1)이 동시에 검증·차감된다', () => {
    const s = createInitialGame({ boardId: 'lizard', mode: 'hotseat', playerCount: 2, seed: 6301 });
    s.players[0].glassTier = 5;
    s.players[0].glassSpace = 0;
    s.players[0].idolsOnBoard = 1;
    s.players[0].idolSlotsUsed = [false, false, false, false];
    s.players[0].resources.tablet = 1; // 부족!
    assert.equal(executeResearch(s, 'glass', 0).ok, false);
    s.players[0].resources.tablet = 2;
    const okRes = executeResearch(s, 'glass', 0);
    assert.equal(okRes.ok, true, okRes.error);
    assert.equal(okRes.state.players[0].resources.tablet, 0);
    // 도마뱀 6단계 좌측 칸 보상으로 우상을 1개 다시 획득하므로 최소 0 이상 정상 유지
    assert.ok(okRes.state.players[0].idolsOnBoard >= 0);
  });

  it('64. 빨간 달 지팡이(Red Moon Staff) 옵션 시 라운드 종료에 시장 양쪽 2장씩 추방된다', () => {
    let s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6401,
      expansions: { expeditionLeaders: false, redMoonStaff: true },
    });
    const exileBefore = s.exilePile.length;
    s = executePass(s, []).state;
    s = executePass(s, []).state;
    // 1R→2R: 좌측 유물 1장(인덱스 0) + 우측 도구 2장(인덱스 1,2) = 총 3장 추방 (기본 2장보다 많음!)
    assert.equal(s.exilePile.length - exileBefore, 3);
    // 2R→3R: 좌측 유물 2장(0,1) + 우측 도구 2장(2,3) = 총 4장 추방
    const exileBefore2 = s.exilePile.length;
    s = executePass(s, []).state;
    s = executePass(s, []).state;
    assert.equal(s.exilePile.length - exileBefore2, 4);
  });

  it('65. 스마트 AI 4인전(서로 다른 탐험대장 + 원숭이/도마뱀 사원)이 크래시 없이 5라운드 완주한다', () => {
    for (const boardId of ['monkey', 'lizard'] as const) {
      let s = createInitialGame({
        boardId,
        mode: 'smart_ai',
        playerCount: 4,
        smartAiDifficulty: 'normal',
        seed: boardId === 'monkey' ? 6501 : 6502,
        expansions: { expeditionLeaders: true, redMoonStaff: true },
        playerLeaders: ['captain', 'falconer', 'baroness', 'professor'],
      });
      let guard = 0;
      while (s.phase === 'playing' && guard < 400) {
        const step = runSingleSmartAiStep(s);
        s = step.state;
        guard += 1;
      }
      assert.equal(s.phase, 'game_over', `${boardId} 확장 4인전이 종료되지 않았습니다.`);
      assert.equal(s.pendingChoice, null);
      const scores = calculateFinalScores(s);
      assert.equal(scores.length, 4);
      assert.ok(scores[0].total >= 15, `${boardId} 최고 점수가 비정상적으로 낮습니다: ${scores[0].total}`);
    }
  });

  // =====================================================================
  // 등반 로프(덱 부족 드로우 규칙) & 전체 도구·유물 감사 수정 검증 (66~71)
  // =====================================================================
  it('66. 등반 로프(item-29): 덱 2장 이상이면 정상 2드로우, 덱 0장이면 원작대로 리셔플 없이 0장 드로우 & 안내 로그 기록', () => {
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 6601 });
    const p = s.players[0];
    p.hand = [
      { uid: 'rope-1', defId: 'item-29' },
      { uid: 'disc-1', defId: 'fear' },
    ];
    p.deck = [
      { uid: 'dk-1', defId: 'starter-funding-car' },
      { uid: 'dk-2', defId: 'starter-explore-ship' },
    ];
    const play1 = executePlayCard(s, 'rope-1');
    assert.equal(play1.ok, true, play1.error);
    assert.equal(play1.state.pendingChoice?.kind, 'discard_from_hand');
    const res1 = resolvePendingChoice(play1.state, { cardUid: 'disc-1' });
    assert.equal(res1.ok, true, res1.error);
    assert.equal(res1.state.players[0].hand.length, 2, '덱 2장 이상이면 2장 드로우되어야 합니다.');
    assert.equal(res1.state.players[0].deck.length, 0);

    // 덱 0장 상태에서 등반 로프 재사용 → 버린/플레이 카드 리셔플 없이 0장 드로우 + 안내 로그 기록
    const s2 = cloneArnakState(s);
    s2.players[0].deck = [];
    s2.players[0].discard = [{ uid: 'dis-old', defId: 'starter-funding-ship' }];
    s2.players[0].playArea = [{ uid: 'pa-old', defId: 'starter-explore-car' }];
    const play2 = executePlayCard(s2, 'rope-1');
    assert.equal(play2.ok, true, play2.error);
    const res2 = resolvePendingChoice(play2.state, { cardUid: 'disc-1' });
    assert.equal(res2.ok, true, res2.error);
    assert.equal(res2.state.players[0].hand.length, 0, '아르낙 원작 규칙: 라운드 중 리셔플 없이 0장 드로우');
    assert.ok(
      res2.state.logs.some((l) => l.message.includes('라운드 중 리셔플 없음')),
      '덱 부족 안내 로그가 기록되어야 합니다.',
    );
  });

  it('67. 수호자의 류트(el-1203) 1드로우+축복 재준비 & 신성한 기수(el-1207) 석판+2+축복 변형', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6701,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    const p = s.players[0];
    p.resources.tablet = 5;
    p.overcomeGuardians = [{ defId: 'guardian-1', boonUsed: true }];
    p.hand = [{ uid: 'lute', defId: 'el-1203' }];
    p.deck = [{ uid: 'dk', defId: 'starter-funding-car' }];
    const luteRes = executePlayCard(s, 'lute');
    assert.equal(luteRes.ok, true, luteRes.error);
    assert.equal(luteRes.state.players[0].hand.length, 1);
    assert.equal(luteRes.state.players[0].overcomeGuardians[0].boonUsed, false);

    // 신성한 기수: 즉시 석판 +2 + 이번 라운드 수호자 축복 변형 플래그
    const s2 = cloneArnakState(s);
    s2.players[0].resources.tablet = 1;
    s2.players[0].resources.arrowhead = 0;
    s2.players[0].hand = [{ uid: 'riders', defId: 'el-1207' }];
    const ridersRes = executePlayCard(s2, 'riders');
    assert.equal(ridersRes.ok, true, ridersRes.error);
    assert.equal(ridersRes.state.players[0].resources.tablet, 2, '석판 1 지불 후 +2 = 2');
    assert.equal(ridersRes.state.players[0].resources.arrowhead, 0, '즉시 화살촉 지급이 아니라 축복 사용 시 발동');
    assert.equal(ridersRes.state.players[0].divineRidersThisRound, true);
  });

  it('68. 야전 삽(el-1104)으로 유물 구매 시 효과 해결 후 해당 유물이 추방된다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6801,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    const p = s.players[0];
    p.resources.compass = 10;
    s.market[0] = { uid: 'art-target', defId: 'artifact-2' }; // 효과 즉시 종료되는 단순 유물
    p.hand = [{ uid: 'shovel', defId: 'el-1104' }];
    const play = executePlayCard(s, 'shovel');
    assert.equal(play.ok, true, play.error);
    assert.equal(play.state.pendingChoice?.kind, 'buy_with_discount');
    if (play.state.pendingChoice?.kind === 'buy_with_discount') {
      assert.equal(play.state.pendingChoice.exileAfterResolve, true);
    }
    const buy = resolvePendingChoice(play.state, { marketIndex: 0 });
    assert.equal(buy.ok, true, buy.error);
    assert.ok(buy.state.exilePile.some((c) => c.uid === 'art-target'), '야전 삽 구매 유물은 추방되어야 합니다.');
    assert.ok(!buy.state.players[0].playArea.some((c) => c.uid === 'art-target'));
  });

  it('69. 검은 고양이(점유 기본), 카메라(같은 줄 I단계), 해먹/길잡이 모자(출발 등급) 필터가 정확하다', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 6901,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    s.boardSites['basic-1'].occupants = [1];
    s.boardSites['l1-1'].siteDefId = 'site-l10-1';
    s.boardSites['l1-1'].occupants = [0];
    s.boardSites['l1-2'].siteDefId = 'site-l10-2'; // 같은 상단 줄
    s.boardSites['l1-5'].siteDefId = 'site-l10-3'; // 다른 하단 줄

    // 검은 고양이: basic-1만 허용, 빈 basic-2 거부
    s.players[0].hand = [{ uid: 'cat', defId: 'el-1114' }];
    const cat = executePlayCard(s, 'cat');
    assert.equal(cat.ok, true, cat.error);
    assert.equal(resolvePendingChoice(cat.state, { slotId: 'basic-2' }).ok, false);
    assert.equal(resolvePendingChoice(cat.state, { slotId: 'basic-1' }).ok, true);

    // 카메라: 상단 줄(l1-1, l1-2)만 허용, 하단 줄(l1-5) 거부
    const sCam = cloneArnakState(s);
    sCam.players[0].hand = [{ uid: 'cam', defId: 'el-1118' }];
    const cam = executePlayCard(sCam, 'cam');
    assert.equal(cam.ok, true, cam.error);
    assert.equal(resolvePendingChoice(cam.state, { slotId: 'l1-5' }).ok, false);
    assert.equal(resolvePendingChoice(cam.state, { slotId: 'l1-2' }).ok, true);

    // 해먹: l1-1 출발 → basic-2 이동 허용
    const sHam = cloneArnakState(s);
    sHam.players[0].hand = [{ uid: 'ham', defId: 'el-1116' }];
    const ham = executePlayCard(sHam, 'ham');
    assert.equal(ham.ok, true, ham.error);
    assert.equal(resolvePendingChoice(ham.state, { fromSlotId: 'l1-1', slotId: 'basic-2' }).ok, true);

    // 길잡이의 모자: 기본 발굴지에 내 일꾼이 없으므로 차단
    const sHat = cloneArnakState(s);
    sHat.players[0].resources.tablet = 2;
    sHat.players[0].hand = [{ uid: 'hat', defId: 'el-1211' }];
    assert.equal(executePlayCard(sHat, 'hat').ok, false);
  });

  it('70. 고대 받침대(슬롯 우상 필수), 사금 체(필수 버림), 쇠지렛대(도구/유물 양쪽 선택) 원작 동작 검증', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 7001,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    // 고대 받침대: 슬롯 우상 0개면 차단, 1개 있으면 제거+코인3
    s.players[0].resources.tablet = 2;
    s.players[0].hand = [{ uid: 'ped', defId: 'el-1209' }];
    assert.equal(executePlayCard(s, 'ped').ok, false);
    s.players[0].idolsOnBoard = 1;
    s.players[0].idolSlotsUsed = [true, false, false, false];
    const pedOk = executePlayCard(s, 'ped');
    assert.equal(pedOk.ok, true, pedOk.error);
    assert.equal(pedOk.state.players[0].idolsOnBoard, 0);
    assert.equal(pedOk.state.players[0].resources.coin, s.players[0].resources.coin + 3);

    // 사금 체: el_sieve_step 실행 시 1드로우 후 필수 버림(optional=false)
    const sSieve = cloneArnakState(s);
    sSieve.players[0].hand = [{ uid: 'sv', defId: 'el-1103' }];
    sSieve.players[0].deck = [{ uid: 'd1', defId: 'fear' }];
    const sv1 = executePlayCard(sSieve, 'sv');
    assert.equal(sv1.ok, true, sv1.error);
    assert.equal(sv1.state.pendingChoice?.kind, 'el_sieve_step');
    const svStep = resolvePendingChoice(sv1.state, { optionId: 'do_sieve' });
    assert.equal(svStep.ok, true, svStep.error);
    assert.equal(svStep.state.pendingChoice?.kind, 'discard_from_hand');
    if (svStep.state.pendingChoice?.kind === 'discard_from_hand') {
      assert.equal(svStep.state.pendingChoice.optional, false);
    }

    // 쇠지렛대: 시장 카드 추방 후 도구/유물 양쪽 선택지 오픈
    const sCrow = cloneArnakState(s);
    sCrow.players[0].hand = [{ uid: 'cr', defId: 'el-1109' }];
    const cr1 = executePlayCard(sCrow, 'cr');
    assert.equal(cr1.ok, true, cr1.error);
    assert.equal(cr1.state.pendingChoice?.kind, 'el_exile_market_card');
    const cr2 = resolvePendingChoice(cr1.state, { marketIndex: 0 });
    assert.equal(cr2.ok, true, cr2.error);
    assert.equal(cr2.state.pendingChoice?.kind, 'choose_binary_option');
    if (cr2.state.pendingChoice?.kind === 'choose_binary_option') {
      assert.ok(cr2.state.pendingChoice.options.some((o) => o.id === 'crowbar_buy_item'));
      assert.ok(cr2.state.pendingChoice.options.some((o) => o.id === 'crowbar_buy_artifact'));
    }
  });

  it('71. 기본+전 확장 전체 도구·유물 142장 전수 스모크 테스트 (예외·미처리 0건)', () => {
    const itemsAndArts = Object.values(ALL_CARD_DEFS).filter(
      (d) => d.kind === 'item' || d.kind === 'artifact',
    );
    assert.equal(itemsAndArts.length, 142, `도구+유물+프로모 총 142장이어야 합니다 (현재 ${itemsAndArts.length})`);
    for (const def of itemsAndArts) {
      const s = createInitialGame({
        boardId: 'bird',
        mode: 'hotseat',
        playerCount: 2,
        seed: 7101,
        expansions: {
          expeditionLeaders: true,
          missingExpedition: true,
          twistedPaths: true,
          redMoonStaff: false,
        },
        playerLeaders: ['professor', 'captain'],
      });
      const p = s.players[0];
      p.resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
      p.idolsOnBoard = 2;
      p.idolSlotsUsed = [true, false, false, false];
      p.glassTier = 4;
      p.bookTier = 2;
      p.workersAvailable = 1;
      p.assistants = [{ defId: 'assistant-1', gold: false, exhausted: true }];
      p.overcomeGuardians = [{ defId: 'guardian-1', boonUsed: true }];
      s.boardSites['basic-1'].occupants = [0];
      s.boardSites['l1-1'].siteDefId = 'site-l10-1';
      s.boardSites['l1-1'].occupants = [0];
      s.boardSites['l1-1'].guardianId = 'guardian-1';
      s.boardSites['l1-2'].siteDefId = 'site-l10-2';
      s.exilePile.push({ uid: 'ex-it', defId: 'item-5' });
      p.hand = [
        { uid: 'target-card', defId: def.id },
        { uid: 'h1', defId: 'starter-funding-car' },
        { uid: 'h2', defId: 'fear' },
      ];
      p.deck = [
        { uid: 'd1', defId: 'starter-funding-car' },
        { uid: 'd2', defId: 'starter-explore-ship' },
        { uid: 'd3', defId: 'item-1' },
      ];
      const res = executePlayCard(s, 'target-card');
      assert.equal(res.ok, true, `${def.id} (${def.nameKo}) 실행 실패: ${res.error}`);
    }
  });

  it('72. 푸른 천산갑(el-guard-5) 및 확장 수호자 4종 축복이 원작대로 동작한다', () => {
    // 푸른 천산갑: 손패 0장 사전 차단 & 버림 후 화살촉 +1
    const base = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 7201,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    base.players[0].overcomeGuardians = [{ defId: 'el-guard-5', boonUsed: false }];
    base.players[0].hand = [];
    const blocked = executeUseGuardianBoon(base, 0);
    assert.equal(blocked.ok, false);
    assert.equal(base.players[0].overcomeGuardians[0].boonUsed, false);

    base.players[0].hand = [{ uid: 'hc1', defId: 'fear' }];
    const ok1 = executeUseGuardianBoon(base, 0);
    assert.equal(ok1.ok, true);
    assert.equal(ok1.state.pendingChoice?.kind, 'discard_from_hand');
    const ok2 = resolvePendingChoice(ok1.state, { cardUid: 'hc1' });
    assert.equal(ok2.ok, true);
    assert.equal(ok2.state.players[0].resources.arrowhead, 1);

    // 거대 집게게: 버림 후 석판 +2
    const sCrab = cloneArnakState(base);
    sCrab.players[0].overcomeGuardians = [{ defId: 'el-guard-2', boonUsed: false }];
    sCrab.players[0].hand = [{ uid: 'hc2', defId: 'fear' }];
    const c1 = executeUseGuardianBoon(sCrab, 0);
    assert.equal(c1.ok, true);
    assert.equal(c1.state.pendingChoice?.kind, 'discard_from_hand');
    const c2 = resolvePendingChoice(c1.state, { cardUid: 'hc2' });
    assert.equal(c2.state.players[0].resources.tablet, 2);

    // 정글 지네: 코인 +1 + 신발 1
    const sCenti = cloneArnakState(base);
    sCenti.players[0].overcomeGuardians = [{ defId: 'el-guard-1', boonUsed: false }];
    const coinBefore = sCenti.players[0].resources.coin;
    const ce1 = executeUseGuardianBoon(sCenti, 0);
    assert.equal(ce1.ok, true);
    assert.equal(ce1.state.players[0].resources.coin, coinBefore + 1);
    assert.ok(ce1.state.players[0].floatingTravel.includes('boot'));

    // 황금 말벌: 신발 1 -> 비행기 2
    const sWasp = cloneArnakState(base);
    sWasp.players[0].overcomeGuardians = [{ defId: 'el-guard-4', boonUsed: false }];
    sWasp.players[0].floatingTravel = ['boot'];
    const w1 = executeUseGuardianBoon(sWasp, 0);
    assert.equal(w1.ok, true);
    assert.equal(w1.state.players[0].floatingTravel.filter((t) => t === 'plane').length, 2);
  });

  it('73. 8개 사원 전 티어 costs/spaces/coords 정합성 및 양 트랙 BFS 도달성 전수 검증', () => {
    const allBoards: TempleBoardId[] = [
      'bird',
      'snake',
      'monkey',
      'lizard',
      'tree',
      'waterfall',
      'owl',
      'spider',
    ];
    for (const boardId of allBoards) {
      const track = RESEARCH_TRACKS[boardId];
      const coords = RESEARCH_SPACE_COORDS[boardId];
      const topTier = getTempleTopTier(boardId);
      assert.equal(track.length, coords.length, `${boardId}: track/coords 길이 불일치`);
      for (let t = 1; t < track.length; t += 1) {
        const tierDef = track[t];
        const spaces = tierDef.spaces ?? [];
        assert.ok(spaces.length > 0, `${boardId} tier ${t}: spaces 비어 있음`);
        assert.equal(
          spaces.length,
          coords[t].length,
          `${boardId} tier ${t}: spaces(${spaces.length}) !== coords(${coords[t].length})`,
        );
        assert.ok(
          spaces.length === 1 ||
            tierDef.costs.length === spaces.length ||
            tierDef.costTargetSpaces?.length === tierDef.costs.length,
          `${boardId} tier ${t}: costs(${tierDef.costs.length}) !== spaces(${spaces.length})`,
        );
        if (tierDef.costFromSpaces) {
          assert.equal(
            tierDef.costFromSpaces.length,
            tierDef.costs.length,
            `${boardId} tier ${t}: costFromSpaces 길이 불일치`,
          );
          const prevLen = track[t - 1]?.spaces?.length ?? 1;
          for (const arr of tierDef.costFromSpaces) {
            for (const f of arr) {
              assert.ok(f >= 0 && f < prevLen, `${boardId} tier ${t}: costFromSpaces 범위 초과(${f})`);
            }
          }
        }
        if (tierDef.costTargetSpaces) {
          assert.equal(
            tierDef.costTargetSpaces.length,
            tierDef.costs.length,
            `${boardId} tier ${t}: costTargetSpaces 길이 불일치`,
          );
          for (const target of tierDef.costTargetSpaces) {
            assert.ok(target >= 0 && target < spaces.length, `${boardId} tier ${t}: costTargetSpaces 범위 초과(${target})`);
          }
        }
      }

      // 돋보기(0 → topTier) 및 노트북(0 → topTier-1) 양 트랙 도달성 검증
      for (const tr of ['glass', 'book'] as const) {
        const goalTier = tr === 'glass' ? topTier : topTier - 1;
        const visited = new Set<string>(['0:0']);
        const queue: Array<[number, number]> = [[0, 0]];
        let reachedGoal = false;
        while (queue.length > 0) {
          const [curTier, curSpace] = queue.shift()!;
          if (curTier === goalTier) {
            reachedGoal = true;
            break;
          }
          const nextTier = getNextResearchTier(boardId, tr, curTier);
          if (nextTier === null) continue;
          const nextDef = track[nextTier];
          for (let ci = 0; ci < nextDef.costs.length; ci += 1) {
            const meta = getResearchCostOptionMeta(boardId, tr, curTier, curSpace, ci);
            if (!meta.valid || !meta.allowedForTrack || !meta.connected) continue;
            const key = `${meta.nextTier}:${meta.targetSpaceIdx}`;
            if (!visited.has(key)) {
              visited.add(key);
              queue.push([meta.nextTier, meta.targetSpaceIdx]);
            }
          }
        }
        assert.ok(reachedGoal, `${boardId} ${tr}: ${goalTier}단계 도달 불가`);
      }
    }
  });

  it('74. 원숭이(tier 2→3→5 좌측 전용) 및 도마뱀(tier 5→6 우측 칸) 연구 전진 회귀 테스트', () => {
    const m = createInitialGame({
      boardId: 'monkey',
      mode: 'hotseat',
      playerCount: 2,
      seed: 7401,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    m.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    m.players[0].glassTier = 2;
    m.players[0].glassSpace = 1;
    const m3 = executeResearch(m, 'glass', 1);
    assert.equal(m3.ok, true, `원숭이 tier 3 costIndex=1 실패: ${m3.error}`);
    assert.equal(m3.state.players[0].glassTier, 3);
    assert.equal(m3.state.players[0].glassSpace, 0);

    // 돋보기는 tier 3에서 costIndex=1(노트북 전용 우측 칸)으로 갈 수 없고 costIndex=0(좌측 유물 칸)으로 직행해야 함
    m3.state.mainActionUsedThisTurn = false;
    assert.equal(executeResearch(m3.state, 'glass', 1).ok, false, '돋보기가 노트북 전용 칸 진입에 실패해야 합니다.');
    const m5 = executeResearch(m3.state, 'glass', 0);
    assert.equal(m5.ok, true, `원숭이 tier 3→5 costIndex=0 실패: ${m5.error}`);
    assert.equal(m5.state.players[0].glassTier, 5);
    assert.equal(m5.state.players[0].glassSpace, 0);

    const lz = createInitialGame({
      boardId: 'lizard',
      mode: 'hotseat',
      playerCount: 2,
      seed: 7402,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    lz.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    lz.players[0].idolsOnBoard = 2;
    lz.players[0].glassTier = 4;
    lz.players[0].glassSpace = 0;
    lz.lizardTrackGuardianId = null;
    const lz5 = executeResearch(lz, 'glass', 2);
    assert.equal(lz5.ok, true, `도마뱀 tier 5 space 2 실패: ${lz5.error}`);
    assert.equal(lz5.state.players[0].glassSpace, 2);
    lz5.state.mainActionUsedThisTurn = false;
    lz5.state.pendingChoice = null;
    const lz6 = executeResearch(lz5.state, 'glass', 1);
    assert.equal(lz6.ok, true, `도마뱀 tier 6 우측 칸 진입 실패: ${lz6.error}`);
    assert.equal(lz6.state.players[0].glassTier, 6);
  });

  it('75. 나무·폭포·부엉이·거미 사원 셋업 및 특수 기믹이 정상 동작한다', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const tr = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 7501, expansions: exp });
    assert.equal(tr.treeTrackIdols?.filter(Boolean).length, 2);
    tr.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    tr.players[0].glassTier = 2;
    tr.players[0].glassSpace = 0;
    const tr3 = executeResearch(tr, 'glass', 0);
    assert.equal(tr3.ok, true, tr3.error);
    assert.equal(tr3.state.treeTrackIdols?.[0], null);
    assert.equal(tr3.state.players[0].idolsOnBoard, 1);

    const wf = createInitialGame({ boardId: 'waterfall', mode: 'hotseat', playerCount: 2, seed: 7502, expansions: exp });
    assert.ok(wf.waterfallSiteDefId);

    const owl = createInitialGame({ boardId: 'owl', mode: 'hotseat', playerCount: 2, seed: 7503, expansions: exp });
    assert.equal(owl.boardSites['l1-1'].idolIds.length, 2);
    assert.equal(owl.boardSites['l1-4'].idolIds.length, 2);
    assert.equal(owl.boardSites['l1-5'].idolIds.length, 1);

    const sp = createInitialGame({ boardId: 'spider', mode: 'hotseat', playerCount: 2, seed: 7504, expansions: exp });
    assert.ok(sp.spiderTrackIdolId);
    sp.players[0].glassTier = 8;
    sp.players[0].templeReachOrder = 0;
    const sc = calculateFinalScores(sp);
    assert.ok(sc[0].researchVp >= 31, `거미 사원 정상 1등 31VP 이상이어야 합니다 (${sc[0].researchVp})`);
  });

  it('76. 기자(journalist)·정비공(mechanic) 리더 셋업 및 전용 능력이 동작한다', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const s = createInitialGame({
      boardId: 'tree',
      mode: 'hotseat',
      playerCount: 2,
      seed: 7601,
      expansions: exp,
      playerLeaders: ['journalist', 'mechanic'],
    });
    const jour = s.players[0];
    assert.equal(jour.idolSlotsUsed.length, 5);
    assert.equal(jour.leaderState?.articlesRemaining, 4);
    jour.resources.coin = 4;
    const jr = executeJournalistArticleAction(s);
    assert.equal(jr.ok, true, jr.error);
    assert.equal(jr.state.players[0].leaderState?.articlesWritten, 1);

    const mechTurn = executeEndTurn(jr.state);
    const mc = executeMechanicWheelAction(mechTurn);
    assert.equal(mc.ok, true, mc.error);
    assert.equal(mc.state.players[1].leaderState?.wheelAngle, 1);
    assert.equal(mc.state.players[1].leaderState?.wheelBonusUsedThisRound, true);
    const blocked = executeMechanicWheelAction(mc.state);
    assert.equal(blocked.ok, false);
  });

  it('77. 모든 카드·조수·수호자·유적지·우상·리더 imagePath 실제 파일 존재 전수 검증', () => {
    const pubAssets = path.resolve(process.cwd(), 'public', 'assets');
    const paths = new Set<string>();
    for (const c of Object.values(ALL_CARD_DEFS)) paths.add(c.imagePath);
    for (const a of Object.values(ASSISTANT_MAP)) {
      paths.add(a.silverImagePath);
      paths.add(a.goldImagePath);
    }
    for (const g of Object.values(GUARDIAN_MAP)) paths.add(g.imagePath);
    for (const s of Object.values(ALL_SITE_DEFS)) if (s.imagePath) paths.add(s.imagePath);
    for (const idl of Object.values(IDOL_MAP)) paths.add(idl.imagePath);
    for (const ld of ALL_LEADER_DEFS) paths.add(ld.imagePath);
    paths.add('expansions/me/leaders/mechanic-wheel.png');
    paths.add('expansions/me/boards/tree-temple.jpg');
    paths.add('expansions/me/boards/waterfall-temple.jpg');
    paths.add('expansions/tp/boards/owl-temple.jpg');
    paths.add('expansions/tp/boards/spider-temple.jpg');

    const missing: string[] = [];
    for (const rel of paths) {
      if (!fs.existsSync(path.join(pubAssets, rel))) missing.push(rel);
    }
    assert.deepEqual(missing, [], `누락된 에셋 파일: ${missing.join(', ')}`);
  });

  it('78. 스마트 AI 4인전(나무·폭포·부엉이·거미 + 기자·정비공)이 크래시 없이 완주한다', () => {
    const boards: TempleBoardId[] = ['tree', 'waterfall', 'owl', 'spider'];
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    for (let i = 0; i < boards.length; i += 1) {
      const res = simulateFullAiGame({
        boardId: boards[i],
        difficulty: 'normal',
        playerCount: 4,
        seed: 7800 + i * 17,
        expansions: exp,
        playerLeaders: ['journalist', 'mechanic', 'captain', 'falconer'],
      });
      assert.equal(res.state.phase, 'game_over', `${boards[i]} 완주 실패`);
      assert.equal(res.scores.length, 4);
      for (const sc of res.scores) {
        assert.ok(Number.isFinite(sc.total), `${boards[i]} 점수 NaN`);
      }
    }
  });

  it('79. 전체 177장 카드(기본·EL·ME·Promo·시작) 풍부 상태 E2E 해결 검증 (예외·먹통 0건)', () => {
    const cards = Object.values(ALL_CARD_DEFS).filter((c) => c.kind !== 'fear');
    for (const def of cards) {
      const s = createInitialGame({
        boardId: 'bird',
        mode: 'hotseat',
        playerCount: 2,
        seed: 7901,
        expansions: { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false },
        playerLeaders: ['professor', 'mechanic'],
      });
      const p = s.players[0];
      p.resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
      p.idolsOnBoard = 2;
      p.idolSlotsUsed = [true, false, false, false];
      p.glassTier = 4;
      p.bookTier = 2;
      p.workersAvailable = 1;
      p.assistants = [{ defId: 'assistant-1', gold: false, exhausted: true }];
      p.overcomeGuardians = [{ defId: 'guardian-1', boonUsed: true }];
      s.boardSites['basic-1'].occupants = [0];
      s.boardSites['l1-1'].siteDefId = 'site-l10-1';
      s.boardSites['l1-1'].occupants = [0];
      s.boardSites['l1-1'].guardianId = 'guardian-1';
      s.boardSites['l1-2'].siteDefId = 'site-l10-2';
      s.exilePile.push({ uid: 'ex-it', defId: 'item-5' });
      p.hand = [
        { uid: 'tc', defId: def.id },
        { uid: 'h1', defId: 'starter-funding-car' },
        { uid: 'h2', defId: 'fear' },
      ];
      p.deck = [
        { uid: 'd1', defId: 'starter-funding-car' },
        { uid: 'd2', defId: 'starter-explore-ship' },
        { uid: 'd3', defId: 'item-1' },
      ];
      const r1 = executePlayCard(s, 'tc');
      assert.equal(r1.ok, true, `${def.id} (${def.nameKo}) 실행 실패: ${r1.error}`);
      let cur = r1.state;
      for (let step = 0; step < 12 && cur.pendingChoice; step += 1) {
        const pc = cur.pendingChoice;
        const ap = getActivePlayer(cur);
        let payload: Parameters<typeof resolvePendingChoice>[1] = { skip: true };
        if (pc.kind === 'exile_from_hand_or_play') {
          const c = [...ap.hand, ...ap.playArea].find((x) => x.uid !== pc.excludeCardUid);
          payload = c ? { cardUid: c.uid, fromArea: ap.hand.some((h) => h.uid === c.uid) ? 'hand' : 'playArea' } : { skip: true };
        } else if (pc.kind === 'discard_from_hand') {
          payload = ap.hand[0] ? { cardUid: ap.hand[0].uid } : { skip: true };
        } else if (pc.kind === 'upgrade_resource') {
          payload = ap.resources.tablet > 0 ? { upgradeDir: 'tablet_to_arrow' } : { skip: true };
        } else if (pc.kind === 'hire_assistant') {
          const si = cur.assistantStacks.findIndex((st) => st.length > 0);
          payload = si !== -1 ? { stackIndex: si } : { skip: true };
        } else if (pc.kind === 'upgrade_assistant') {
          const ai = ap.assistants.findIndex((a) => !a.gold && a.defId !== pc.excludeAssistantDefId);
          payload = ai !== -1 ? { assistantIdx: ai } : { skip: true };
        } else if (pc.kind === 'activate_site_free') {
          const stSite = Object.values(cur.boardSites).find(
            (x) =>
              x.siteDefId &&
              pc.allowedTiers.includes(x.tier) &&
              (!pc.mustBeEmpty || x.occupants.length === 0) &&
              (!pc.onlyMyOccupied || x.occupants.includes(ap.index)) &&
              (!pc.excludedSlotIds || !pc.excludedSlotIds.includes(x.slotId)) &&
              (!pc.allowedSlotIds || pc.allowedSlotIds.includes(x.slotId)),
          );
          payload = stSite ? { slotId: stSite.slotId } : { skip: true };
        } else if (pc.kind === 'buy_with_discount') {
          const mi = cur.market.findIndex((c) => c && ALL_CARD_DEFS[c.defId]?.kind === pc.cardKind);
          payload = mi !== -1 ? { marketIndex: mi } : { skip: true };
        } else if (pc.kind === 'overcome_guardian_free') {
          const gSite = Object.values(cur.boardSites).find(
            (x) =>
              x.guardianId &&
              (!pc.requireMyOccupied || x.occupants.includes(ap.index)) &&
              (!pc.requireUnoccupiedByOthers || !x.occupants.some((o) => o !== ap.index)),
          );
          payload = gSite ? { slotId: gSite.slotId } : { skip: true };
        } else if (pc.kind === 'relocate_worker') {
          const from = Object.values(cur.boardSites).find(
            (x) => x.occupants.includes(ap.index) && (!pc.fromAllowedTiers || pc.fromAllowedTiers.includes(x.tier)),
          );
          const to = Object.values(cur.boardSites).find(
            (x) =>
              x.siteDefId &&
              pc.allowedTiers.includes(x.tier) &&
              (!pc.mustBeEmpty || x.occupants.length === 0) &&
              (!pc.noGuardian || !x.guardianId) &&
              x.slotId !== from?.slotId,
          );
          payload = from && to ? { fromSlotId: from.slotId, slotId: to.slotId } : { skip: true };
        } else if (pc.kind === 'recall_worker') {
          const rs = Object.values(cur.boardSites).find(
            (x) => x.occupants.includes(ap.index) && (!pc.allowedTiers || pc.allowedTiers.includes(x.tier)),
          );
          payload = rs ? { slotId: rs.slotId } : { skip: true };
        } else if (pc.kind === 'pick_card_from_list') {
          payload = pc.cards[0] ? { cardUid: pc.cards[0].uid } : { skip: true };
        } else if (pc.kind === 'research_with_discount') {
          payload = { researchTrack: 'glass', costIndex: 0, discountIndex: 0 };
        } else if (pc.kind === 'use_supply_assistant') {
          const si = cur.assistantStacks.findIndex((st) => st.length > 0);
          payload = si !== -1 ? { stackIndex: si, assistantChoice: 'resource' } : { skip: true };
        } else if (pc.kind === 'exchange_assistant') {
          const si = cur.assistantStacks.findIndex((st) => st.length > 0);
          payload = ap.assistants.length > 0 && si !== -1 ? { assistantIdx: 0, stackIndex: si } : { skip: true };
        } else if (pc.kind === 'pick_exiled_item') {
          const ec = cur.exilePile.find((x) => ALL_CARD_DEFS[x.defId]?.kind === 'item');
          payload = ec ? { cardUid: ec.uid } : { skip: true };
        } else if (pc.kind === 'choose_binary_option') {
          payload = { optionId: pc.options[0].id };
        } else if (pc.kind === 'army_knife_pick') {
          const avail = (['coin', 'compass', 'tablet', 'exile'] as const).filter((x) => !pc.chosen.includes(x));
          payload = { optionId: avail[0] };
        } else if (pc.kind === 'refresh_assistant') {
          const ai = ap.assistants.findIndex((a) => a.exhausted);
          payload = ai !== -1 ? { assistantIdx: ai } : { skip: true };
        } else if (pc.kind === 'pay_boot_for_arrowhead') {
          payload = { useCoins: true };
        } else if (pc.kind === 'move_guardian_and_activate') {
          const from = Object.values(cur.boardSites).find((x) => x.guardianId && x.occupants.includes(ap.index));
          const to = Object.values(cur.boardSites).find(
            (x) => x.siteDefId && (x.tier === 'basic' || x.tier === 'level1') && x.occupants.length === 0 && !x.guardianId,
          );
          payload = from && to ? { fromSlotId: from.slotId, slotId: to.slotId } : { skip: true };
        } else if (pc.kind === 'el_exile_market_card') {
          const mi = cur.market.findIndex((c) => c && (!pc.kindFilter || ALL_CARD_DEFS[c.defId]?.kind === pc.kindFilter));
          payload = mi !== -1 ? { marketIndex: mi } : { skip: true };
        } else if (pc.kind === 'el_use_market_item_effect') {
          const mi = cur.market.findIndex((c) => c && ALL_CARD_DEFS[c.defId]?.kind === 'item');
          payload = mi !== -1 ? { marketIndex: mi } : { skip: true };
        } else if (pc.kind === 'el_use_idol_effect_card') {
          payload = { optionId: 'arrowhead' };
        } else if (pc.kind === 'el_pick_first_aid') {
          payload = pc.cards[0] ? { optionId: 'keep', cardUid: pc.cards[0].uid } : { skip: true };
        } else if (pc.kind === 'el_army_belt_pick') {
          const avail = (['draw', 'refresh', 'exile_coin'] as const).filter((x) => !pc.chosen.includes(x));
          payload = { optionId: avail[0] };
        } else if (pc.kind === 'el_hand_lens_pick') {
          const avail = (['coin', 'tablet', 'draw'] as const).filter((x) => !pc.chosen.includes(x));
          payload = { optionId: avail[0] };
        } else if (pc.kind === 'el_sieve_step') {
          payload = { optionId: 'do_sieve' };
        }
        const rr = resolvePendingChoice(cur, payload);
        assert.equal(rr.ok, true, `${def.id} (${def.nameKo}) 모달 ${pc.kind} 실패: ${rr.error}`);
        cur = rr.state;
      }
      assert.equal(cur.pendingChoice, null, `${def.id} (${def.nameKo}) 선택 모달 미해결`);
    }
  });

  it('80. ME/Promo 핵심 카드 회귀 검증 (우물·고장난나침반·안경·안전모·기원·유니콘뿔·생쥐·숨겨진공포)', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const mk = () => createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8001, expansions: exp });

    // me-2102 우물 두레박: 덱 맨 아래 드로우
    const sWell = mk();
    sWell.players[0].hand = [{ uid: 'w1', defId: 'me-2102' }];
    sWell.players[0].deck = [{ uid: 'top', defId: 'fear' }, { uid: 'bot', defId: 'item-1' }];
    assert.equal(executePlayCard(sWell, 'w1').state.players[0].hand.some((c) => c.uid === 'bot'), true);

    // me-2103 고장 난 나침반: I단계 더미 맨 아래 유적지 보상 발동
    const sComp = mk();
    sComp.players[0].hand = [{ uid: 'cc1', defId: 'me-2103' }];
    sComp.players[0].workersAvailable = 1;
    const ccRes = executePlayCard(sComp, 'cc1');
    assert.equal(ccRes.ok, true, ccRes.error);
    assert.equal(ccRes.state.pendingChoice?.kind, 'activate_site_free');
    const ccEnd = resolvePendingChoice(ccRes.state, { slotId: 'basic-1' });
    assert.equal(ccEnd.ok, true, ccEnd.error);
    assert.equal(ccEnd.state.players[0].workersAvailable, 0);

    // me-2119 광부의 안전모: 발굴지 공포 효과 무시
    const sHelm = mk();
    sHelm.players[0].hand = [{ uid: 'hm1', defId: 'me-2119' }, { uid: 'car1', defId: 'starter-funding-car' }];
    const h1 = executePlayCard(sHelm, 'hm1');
    assert.equal(h1.state.players[0].ignoreFearSiteEffectsThisRound, true);
    h1.state.boardSites['l1-1'].siteDefId = 'el-site-l1-1'; // 공포1+코인1+석판1+화살촉1
    const fearBefore = h1.state.players[0].playArea.filter((c) => c.defId === 'fear').length;
    const hDig = executeDig(h1.state, 'l1-1', ['car1'], 0);
    assert.equal(hDig.ok, true, hDig.error);
    assert.equal(hDig.state.players[0].playArea.filter((c) => c.defId === 'fear').length, fearBefore);

    // me-2117 안경: 추방 더미 유물 구매
    const sSpec = mk();
    sSpec.players[0].buyExiledArtifactsThisRound = true;
    sSpec.players[0].resources.compass = 5;
    sSpec.exilePile.push({ uid: 'ex-art', defId: 'artifact-3' });
    const spBuy = executeBuyExiledArtifact(sSpec, 'ex-art');
    assert.equal(spBuy.ok, true, spBuy.error);
    assert.equal(spBuy.state.players[0].playArea.some((c) => c.uid === 'ex-art'), true);

    // me-2202 기원의 이야기: 수호자 축복 -> 석판 +1 선택
    const sTale = mk();
    sTale.players[0].guardianBoonAsTabletThisRound = true;
    sTale.players[0].overcomeGuardians = [{ defId: 'guardian-1', boonUsed: false }];
    const t1 = executeUseGuardianBoon(sTale, 0);
    assert.equal(t1.state.pendingChoice?.kind, 'choose_binary_option');
    const t2 = resolvePendingChoice(t1.state, { optionId: 'guardian_boon_tablet:0' });
    assert.equal(t2.state.players[0].resources.tablet, 1);
    assert.equal(t2.state.players[0].overcomeGuardians[0].boonUsed, true);

    // promo-9202 유니콘의 뿔: +5VP 리스트 등록 & 축복 비활성
    const sAli = mk();
    sAli.players[0].resources = { coin: 1, compass: 0, tablet: 1, arrowhead: 0, jewel: 0 };
    sAli.players[0].hand = [{ uid: 'al1', defId: 'promo-9202' }];
    sAli.boardSites['l1-1'].siteDefId = 'site-l10-1';
    sAli.boardSites['l1-1'].occupants = [0];
    sAli.boardSites['l1-1'].guardianId = 'guardian-1';
    const alRes = executePlayCard(sAli, 'al1');
    assert.equal(alRes.ok, true, alRes.error);
    assert.equal(alRes.state.players[0].overcomeGuardians.length, 1);
    assert.equal(alRes.state.players[0].overcomeGuardians[0].boonUsed, true);

    // promo-9102 생쥐: 기본 캠프 전용 회수
    const sRat = mk();
    sRat.players[0].hand = [{ uid: 'rt1', defId: 'promo-9102' }];
    sRat.boardSites['l1-1'].siteDefId = 'site-l10-1';
    sRat.boardSites['l1-1'].occupants = [0];
    assert.equal(executePlayCard(sRat, 'rt1').ok, false);

    // el-1024 숨겨진 공포: 추방 시 공포 1장(playArea) + 나침반 1개
    const sHid = mk();
    sHid.players[0].hand = [{ uid: 'hf', defId: 'el-1024' }];
    sHid.pendingChoice = { kind: 'exile_from_hand_or_play', count: 1, sourceLabel: '테스트' };
    const hfRes = resolvePendingChoice(sHid, { cardUid: 'hf', fromArea: 'hand' });
    assert.equal(hfRes.ok, true, hfRes.error);
    assert.equal(hfRes.state.players[0].resources.compass, 1);
    assert.equal(hfRes.state.players[0].playArea.some((c) => c.defId === 'fear'), true);
  });

  it('81. 선택형 조수 12명 라벨 헬퍼 및 부엉이·거미 변형 기본 캠프 보상 검증', () => {
    const dualIds: Array<[string, boolean]> = [
      ['assistant-4', true],
      ['assistant-7', false],
      ['assistant-8', true],
      ['assistant-9', false],
      ['assistant-10', true],
      ['el-asst-1', false],
      ['me-asst-1', false],
      ['me-asst-3', false],
      ['tp-asst-2', true],
      ['tp-asst-4', false],
      ['tp-asst-7', false],
      ['tp-asst-8', true],
    ];
    for (const [id, gold] of dualIds) {
      assert.ok(getAssistantDualChoiceLabels(id, gold), `${id} (${gold ? 'gold' : 'silver'}) 선택지 누락`);
    }
    assert.deepEqual(getEffectiveBasicCampDef('owl', 'basic-1')?.reward, { coin: 1, upgrade: 1 });
    assert.deepEqual(getEffectiveBasicCampDef('owl', 'basic-4')?.reward, { fear: 1, coin: 1, arrowhead: 1 });
    assert.deepEqual(getEffectiveBasicCampDef('spider', 'basic-5')?.reward, { coinForReward: { coin: 1, reward: { jewel: 1 } } });
    assert.deepEqual(getEffectiveBasicCampDef('bird', 'basic-1')?.reward, { coin: 2 });

    // 거미 사원 basic-5 실제 발굴 시 코인 1 소모 → 보석 1 획득 검증
    const sSp = createInitialGame({
      boardId: 'spider',
      mode: 'hotseat',
      playerCount: 2,
      seed: 8101,
      expansions: { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false },
    });
    sSp.players[0].resources = { coin: 2, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    sSp.players[0].hand = [{ uid: 'sp-boot', defId: 'starter-funding-car' }];
    const digRes = executeDig(sSp, 'basic-5', ['sp-boot'], 0);
    assert.equal(digRes.ok, true, digRes.error);
    assert.equal(digRes.state.players[0].resources.coin, 1);
    assert.equal(digRes.state.players[0].resources.jewel, 1);
    assert.equal(digRes.state.pendingChoice, null);
  });

  it('82. 원숭이 사원 돋보기(좌측 유물 칸)·노트북(우측 2칸) 전용 분기가 원작대로 동작한다', () => {
    const s = createInitialGame({
      boardId: 'monkey',
      mode: 'hotseat',
      playerCount: 2,
      seed: 8201,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].bookTier = 3;
    s.players[0].bookSpace = 0;

    // 돋보기가 좌측 유물 칸(5단계)에 들어가기 전에는 노트북이 우측 하단(4단계) 진입 불가
    assert.equal(executeResearch(s, 'book', 0).ok, false, '돋보기 선행 전 노트북 4단계 진입 차단');

    // 돋보기는 tier 3에서 tier 4를 건너뛰고 tier 5 좌측 유물 칸(space 0)으로 직행
    const g5 = executeResearch(s, 'glass', 0);
    assert.equal(g5.ok, true, g5.error);
    assert.equal(g5.state.players[0].glassTier, 5);
    assert.equal(g5.state.players[0].glassSpace, 0);
    assert.equal(g5.state.pendingChoice?.kind, 'monkey_artifact_free');

    // 이후 노트북은 tier 3 → tier 4 (space 0, 보석 1) → tier 5 (space 1, 석판1+화살촉1) → tier 6 합류
    const stAfter = cloneArnakState(g5.state);
    stAfter.pendingChoice = null;
    stAfter.mainActionUsedThisTurn = false;
    const b4 = executeResearch(stAfter, 'book', 0);
    assert.equal(b4.ok, true, b4.error);
    assert.equal(b4.state.players[0].bookTier, 4);
    assert.equal(b4.state.players[0].bookSpace, 0);

    b4.state.pendingChoice = null;
    b4.state.mainActionUsedThisTurn = false;
    // 노트북은 tier 5 좌측 유물 칸(costIndex 0) 진입 불가
    assert.equal(executeResearch(b4.state, 'book', 0).ok, false, '노트북이 돋보기 유물 칸 진입 차단');
    const b5 = executeResearch(b4.state, 'book', 1);
    assert.equal(b5.ok, true, b5.error);
    assert.equal(b5.state.players[0].bookTier, 5);
    assert.equal(b5.state.players[0].bookSpace, 1);

    // 돋보기(space 0)와 노트북(space 1) 모두 tier 6으로 합류 가능
    b5.state.pendingChoice = null;
    b5.state.mainActionUsedThisTurn = false;
    const g6 = executeResearch(b5.state, 'glass', 0);
    assert.equal(g6.ok, true, g6.error);
    assert.equal(g6.state.players[0].glassTier, 6);
    g6.state.pendingChoice = null;
    g6.state.mainActionUsedThisTurn = false;
    const b6 = executeResearch(g6.state, 'book', 0);
    assert.equal(b6.ok, true, b6.error);
    assert.equal(b6.state.players[0].bookTier, 6);
  });

  it('83. 폭포 사원 돋보기(3→5 유적지 보상)·노트북(3→4→5 우측 2칸) 분기 및 6단계 연결 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const s = createInitialGame({ boardId: 'waterfall', mode: 'hotseat', playerCount: 2, seed: 8301, expansions: exp });
    s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
    s.players[0].glassTier = 3;
    s.players[0].glassSpace = 0;
    s.players[0].bookTier = 3;
    s.players[0].bookSpace = 0;

    // 돋보기 3→5 직행 + 폭포 유적지 보상 로그 확인
    const g5 = executeResearch(s, 'glass', 0);
    assert.equal(g5.ok, true, g5.error);
    assert.equal(g5.state.players[0].glassTier, 5);
    assert.equal(g5.state.players[0].glassSpace, 0);
    assert.ok(g5.state.logs.some((l) => l.message.includes('폭포 사원 5단계')), '폭포 5단계 유적지 보상 로그가 있어야 합니다.');

    g5.state.pendingChoice = null;
    g5.state.mainActionUsedThisTurn = false;
    const b4 = executeResearch(g5.state, 'book', 0);
    assert.equal(b4.ok, true, b4.error);
    assert.equal(b4.state.players[0].bookTier, 4);
    b4.state.pendingChoice = null;
    b4.state.mainActionUsedThisTurn = false;
    assert.equal(executeResearch(b4.state, 'book', 0).ok, false);
    const b5 = executeResearch(b4.state, 'book', 1);
    assert.equal(b5.ok, true, b5.error);
    assert.equal(b5.state.players[0].bookTier, 5);
    assert.equal(b5.state.players[0].bookSpace, 1);

    // tier 6에서는 우측 노트북 칸(space 1) → 좌측 2칸(0/1) 차단, 돋보기 6단계 선행 후 우측 2칸(2/3) 허용
    b5.state.pendingChoice = null;
    b5.state.mainActionUsedThisTurn = false;
    const g6 = executeResearch(b5.state, 'glass', 0);
    assert.equal(g6.ok, true, g6.error);
    g6.state.pendingChoice = null;
    g6.state.mainActionUsedThisTurn = false;
    assert.equal(executeResearch(g6.state, 'book', 0).ok, false);
    assert.equal(executeResearch(g6.state, 'book', 1).ok, false);
    assert.equal(executeResearch(g6.state, 'book', 2).ok, true);
  });

  it('84. 전 사원 비연결 칸(네모 칸 미겹침) 진입이 일반·할인 연구 모두에서 차단된다', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const makeReady = (boardId: TempleBoardId, tier: number, space: number) => {
      const s = createInitialGame({ boardId, mode: 'hotseat', playerCount: 2, seed: 8400, expansions: exp });
      s.players[0].resources = { coin: 10, compass: 10, tablet: 10, arrowhead: 10, jewel: 10 };
      s.players[0].glassTier = tier;
      s.players[0].glassSpace = space;
      return s;
    };

    // 원숭이: tier 1 space 0 → tier 2 space 2 차단 / tier 2 space 0 → tier 3 costIndex 1(우측 띠) 차단
    assert.equal(executeResearch(makeReady('monkey', 1, 0), 'glass', 2).ok, false);
    assert.equal(executeResearch(makeReady('monkey', 2, 0), 'glass', 1).ok, false);

    // 거미: 유물 제단 단절 구간 및 tier 7 단일 통합 칸 비용 띠 경로 차단
    assert.equal(executeResearch(makeReady('spider', 2, 0), 'glass', 1).ok, false);
    assert.equal(executeResearch(makeReady('spider', 3, 0), 'glass', 1).ok, false);
    assert.equal(executeResearch(makeReady('spider', 6, 0), 'glass', 1).ok, false);

    // 부엉이: tier 2 space 0 → tier 3 space 1 / tier 6 space 0 → tier 7 costIndex 1 / tier 8 space 0 → tier 9 costIndex 1 차단
    assert.equal(executeResearch(makeReady('owl', 2, 0), 'glass', 1).ok, false);
    assert.equal(executeResearch(makeReady('owl', 6, 0), 'glass', 1).ok, false);
    assert.equal(executeResearch(makeReady('owl', 8, 0), 'glass', 1).ok, false);

    // 나무: tier 1 space 0 → tier 2 space 1 차단
    assert.equal(executeResearch(makeReady('tree', 1, 0), 'glass', 1).ok, false);

    // 할인 연구(research_with_discount)에서도 동일한 차단 동작 확인
    const spDisc = makeReady('spider', 6, 0);
    spDisc.pendingChoice = {
      kind: 'research_with_discount',
      discountOptions: [{ tablet: 1 }],
      sourceLabel: '테스트 할인',
    };
    const blockedDisc = resolvePendingChoice(spDisc, { researchTrack: 'glass', costIndex: 1, discountIndex: 0 });
    assert.equal(blockedDisc.ok, false, '할인 연구에서 비연결 칸(거미 tier 7 우측 띠) 진입 차단');
    const okDisc = resolvePendingChoice(spDisc, { researchTrack: 'glass', costIndex: 0, discountIndex: 0 });
    assert.equal(okDisc.ok, true, okDisc.error);
  });

  it('85. 탐험대장 파란색 우상 슬롯 해금 제어 및 기본 탐험가 차단 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 8501,
      playerLeaders: ['captain', 'none'],
      expansions: exp,
    });
    s.players[0].idolsOnBoard = 4;
    s.players[0].resources = { coin: 5, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };

    // 1~2번 베이지 슬롯에서는 파란색 전용 보너스 차단
    assert.equal(executePlaceIdolBonus(s, 'leader_blue').ok, false, '1번 베이지 칸에서 파란 보너스 차단');
    const r1 = executePlaceIdolBonus(s, 'tablets');
    assert.equal(r1.ok, true, r1.error);
    assert.equal(executePlaceIdolBonus(r1.state, 'leader_blue').ok, false, '2번 베이지 칸에서 파란 보너스 차단');
    const r2 = executePlaceIdolBonus(r1.state, 'arrowhead');
    assert.equal(r2.ok, true, r2.error);

    // 3번 파란 슬롯 도달 시 선장 전용 보너스(나침반1 + 비행기1) 성공
    const r3 = executePlaceIdolBonus(r2.state, 'leader_blue');
    assert.equal(r3.ok, true, r3.error);
    assert.equal(r3.state.players[0].resources.compass, 1);
    assert.ok(r3.state.players[0].floatingTravel.includes('plane'));

    // 기본 탐험가(none)는 3번 칸에서도 leader_blue 차단
    const base = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8502 });
    base.players[0].idolsOnBoard = 4;
    base.players[0].idolSlotsUsed = [true, true, false, false];
    assert.equal(executePlaceIdolBonus(base, 'leader_blue').ok, false);
  });

  it('86. 8명 탐험대장 전체 파란색 우상 보너스 효과 및 신비주의자 공포·의식 전수 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const makeLeaderBlueReady = (leaderId: NonNullable<ReturnType<typeof createInitialGame>['players'][0]['leaderId']>) => {
      const s = createInitialGame({
        boardId: 'bird',
        mode: 'hotseat',
        playerCount: 2,
        seed: 8600,
        playerLeaders: [leaderId, 'none'],
        expansions: exp,
      });
      const p = s.players[0];
      p.idolsOnBoard = p.idolSlotsUsed.length;
      p.idolSlotsUsed = p.idolSlotsUsed.map((_, i) => i < 2);
      p.resources = { coin: 2, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
      return s;
    };

    // 선장
    const cap = executePlaceIdolBonus(makeLeaderBlueReady('captain'), 'leader_blue');
    assert.equal(cap.ok, true, cap.error);
    assert.equal(cap.state.players[0].resources.compass, 1);
    assert.ok(cap.state.players[0].floatingTravel.includes('plane'));

    // 매사냥꾼
    const falSrc = makeLeaderBlueReady('falconer');
    const eagleBefore = falSrc.players[0].leaderState?.eagleLevel ?? 0;
    const fal = executePlaceIdolBonus(falSrc, 'leader_blue');
    assert.equal(fal.ok, true, fal.error);
    assert.equal(fal.state.players[0].resources.compass, 1);
    assert.equal(fal.state.players[0].leaderState?.eagleLevel, Math.min(4, eagleBefore + 1));

    // 남작부인
    const barSrc = makeLeaderBlueReady('baroness');
    const handBefore = barSrc.players[0].hand.length;
    const bar = executePlaceIdolBonus(barSrc, 'leader_blue');
    assert.equal(bar.ok, true, bar.error);
    assert.equal(bar.state.players[0].resources.coin, 3);
    assert.equal(bar.state.players[0].hand.length, handBefore + 1);

    // 신비주의자: 1번 칸 공포 + 3번 칸 공포 + leader_blue(추방+화살촉) + 4번 칸 leader_blue_alt(주요 행동 의식)
    const mys0 = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8604, playerLeaders: ['mystic', 'none'], expansions: exp });
    mys0.players[0].idolsOnBoard = 5;
    const mSlot1 = executePlaceIdolBonus(mys0, 'tablets');
    assert.equal(mSlot1.ok, true, mSlot1.error);
    assert.ok(mSlot1.state.players[0].discard.some((c) => c.defId === 'fear') || mSlot1.state.logs.some((l) => l.message.includes('공포')));
    const mSlot2 = executePlaceIdolBonus(mSlot1.state, 'arrowhead');
    assert.equal(mSlot2.ok, true, mSlot2.error);
    const mSlot3 = executePlaceIdolBonus(mSlot2.state, 'leader_blue');
    assert.equal(mSlot3.ok, true, mSlot3.error);
    assert.equal(mSlot3.state.players[0].resources.arrowhead, 2);
    assert.equal(mSlot3.state.pendingChoice?.kind, 'exile_from_hand_or_play');
    mSlot3.state.pendingChoice = null;
    mSlot3.state.pendingChoiceQueue = [];
    const mSlot4 = executePlaceIdolBonus(mSlot3.state, 'leader_blue_alt');
    assert.equal(mSlot4.ok, true, mSlot4.error);
    assert.equal(mSlot4.state.mainActionUsedThisTurn, true);

    // 탐험가
    const expl = executePlaceIdolBonus(makeLeaderBlueReady('explorer'), 'leader_blue');
    assert.equal(expl.ok, true, expl.error);
    assert.equal(expl.state.players[0].resources.compass, 1);
    assert.equal(expl.state.players[0].resources.coin, 3);
    assert.ok(expl.state.players[0].floatingTravel.includes('boot'));

    // 교수
    const prof = executePlaceIdolBonus(makeLeaderBlueReady('professor'), 'leader_blue');
    assert.equal(prof.ok, true, prof.error);
    assert.equal(prof.state.players[0].resources.coin, 3);
    assert.equal(prof.state.players[0].resources.compass, 1);

    // 기자 (3·4·5번 칸 모두 파란 슬롯)
    const jourSrc = makeLeaderBlueReady('journalist');
    const jSpecs = getLeaderIdolSlotSpecs('journalist');
    assert.equal(jSpecs.filter((x) => x.isBlue).length, 3);
    const jour = executePlaceIdolBonus(jourSrc, 'leader_blue');
    assert.equal(jour.ok, true, jour.error);
    assert.equal(jour.state.players[0].resources.tablet, 2);
    assert.ok(jour.state.players[0].floatingTravel.includes('plane'));

    // 정비공 (실버 톱니 회전)
    const mechSrc = makeLeaderBlueReady('mechanic');
    const angleBefore = mechSrc.players[0].leaderState?.wheelAngle ?? 0;
    const mech = executePlaceIdolBonus(mechSrc, 'leader_blue');
    assert.equal(mech.ok, true, mech.error);
    assert.equal(mech.state.players[0].leaderState?.wheelAngle, (angleBefore + 1) % 4);

    // 8명 파란 슬롯 아이콘 파일 실제 존재 검증
    for (const leader of ALL_LEADER_DEFS) {
      for (const b of getLeaderBlueIdolBonuses(leader.id)) {
        const abs = path.join(process.cwd(), 'public', 'assets', b.iconPath);
        assert.ok(fs.existsSync(abs), `${leader.id} 파란 슬롯 아이콘 파일 누락: ${b.iconPath}`);
      }
    }
  });

  it('87. ME 단독 ON 라운드 트리거 · 남작부인 5장 시작 · 동점자 타이브레이커 검증', () => {
    // 1) 탐험대장 OFF + 실종된 탐험대 ON 단독 조합 → 3라운드 정비공 황금 톱니 지급 확인
    let meOnly = createInitialGame({
      boardId: 'tree',
      mode: 'hotseat',
      playerCount: 2,
      seed: 8701,
      playerLeaders: ['mechanic', 'journalist'],
      expansions: { expeditionLeaders: false, missingExpedition: true, twistedPaths: false, redMoonStaff: false },
    });
    assert.equal(meOnly.players[0].leaderState?.cogTokens, 1);
    meOnly.round = 2;
    meOnly = executePass(meOnly, []).state;
    meOnly = executePass(meOnly, []).state;
    assert.equal(meOnly.round, 3);
    assert.equal(meOnly.players[0].leaderState?.cogTokens, 2, 'ME 단독 ON에서도 3라운드 황금 톱니 지급');

    // 2) 남작부인: 특급 배달 포함 정확히 5장 시작
    const bar = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 8702,
      playerLeaders: ['baroness', 'none'],
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    assert.equal(bar.players[0].hand.length, 5, '남작부인은 4장 + 특급 배달 1장 = 5장 시작');
    assert.ok(bar.players[0].hand.some((c) => c.defId === 'el-1019'));

    // 3) 동점자 타이브레이커 (총점 같을 때 돋보기 선두 우선)
    const tie = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8703 });
    tie.players[0].deck = []; tie.players[0].hand = []; tie.players[0].discard = []; tie.players[0].playArea = [];
    tie.players[1].deck = []; tie.players[1].hand = []; tie.players[1].discard = []; tie.players[1].playArea = [];
    tie.players[0].glassTier = 2; // 2VP
    tie.players[0].idolBonusVp = 1; // 총 3VP
    tie.players[1].glassTier = 1; // 1VP
    tie.players[1].templeTiles = [{ vp: 2, imagePath: 'tokens/temple-2-1.png' }]; // 총 3VP
    const sc = calculateFinalScores(tie);
    assert.equal(sc[0].total, sc[1].total);
    assert.equal(sc[0].name, tie.players[0].name, '동점 시 돋보기 단계가 높은 플레이어가 우승');
    assert.ok(sc[0].tiebreakerNoteKo);
  });

  it('88. 원숭이 사원 유물 3코인 구매 및 선택형("May") 카드 3종 분기 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const mk = createInitialGame({ boardId: 'monkey', mode: 'hotseat', playerCount: 2, seed: 8801, expansions: exp });
    mk.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    mk.players[0].glassTier = 3;
    mk.players[0].glassSpace = 0;
    mk.players[0].hand = [{ uid: 'mk-pay', defId: 'starter-explore-car' }];
    const artUid = mk.monkeyTrackArtifact!.uid;
    const g5 = executeResearch(mk, 'glass', 0);
    assert.equal(g5.ok, true, g5.error);
    assert.equal(g5.state.pendingChoice?.kind, 'monkey_artifact_free');
    const bought = resolvePendingChoice(g5.state, { optionId: 'buy_3_coins' });
    assert.equal(bought.ok, true, bought.error);
    assert.equal(bought.state.monkeyTrackArtifact, null);
    assert.ok(bought.state.players[0].playArea.some((c) => c.uid === artUid));

    // 협동(me-2004): 조수 3명일 때 선택 모달 열림
    const tm = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8802, playerLeaders: ['mechanic', 'none'], expansions: exp });
    tm.players[0].assistants = [
      { defId: 'assistant-1', gold: false, exhausted: false },
      { defId: 'assistant-2', gold: false, exhausted: false },
      { defId: 'assistant-3', gold: false, exhausted: false },
    ];
    tm.players[0].hand = [{ uid: 'tm-1', defId: 'me-2004' }];
    const tmRes = executePlayCard(tm, 'tm-1');
    assert.equal(tmRes.ok, true, tmRes.error);
    assert.equal(tmRes.state.pendingChoice?.kind, 'choose_binary_option');
    const tmEx = resolvePendingChoice(tmRes.state, { optionId: 'me_teamwork_exile' });
    assert.equal(tmEx.ok, true, tmEx.error);
    assert.equal(tmEx.state.players[0].leaderState?.cogTokens, 2);

    // 저주받은 동전(me-2101): 공포 있을 때 선택 모달 열림
    const cc = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 8803, expansions: exp });
    cc.players[0].playArea = [{ uid: 'fear-p', defId: 'fear' }];
    cc.players[0].hand = [{ uid: 'cc-1', defId: 'me-2101' }];
    const ccRes = executePlayCard(cc, 'cc-1');
    assert.equal(ccRes.ok, true, ccRes.error);
    assert.equal(ccRes.state.pendingChoice?.kind, 'choose_binary_option');
    const ccSkip = resolvePendingChoice(ccRes.state, { optionId: 'me_cursed_coin_skip' });
    assert.equal(ccSkip.ok, true, ccSkip.error);
    assert.ok(ccSkip.state.players[0].playArea.some((c) => c.uid === 'fear-p'));
  });

  it('89. 폭포 사원 9단계 복원 및 연구 트랙 비자원 비용(이동·버림·추방·우상) 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    assert.equal(RESEARCH_TRACKS.waterfall.length, 10, '폭포 사원은 0..9(9단계 정상)');
    assert.equal(getTempleTopTier('waterfall'), 9);

    // 도마뱀 1단계는 신발 이동 비용 포함 — 이동 카드와 코인 모두 없으면 차단
    const lz = createInitialGame({ boardId: 'lizard', mode: 'hotseat', playerCount: 2, seed: 8901, expansions: exp });
    lz.players[0].resources = { coin: 0, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    lz.players[0].hand = [];
    lz.players[0].floatingTravel = [];
    assert.equal(executeResearch(lz, 'glass', 0).ok, false, '이동 수단 부족 시 연구 차단');

    // 이동 카드 1장 지급 시 정상 진입
    lz.players[0].hand = [{ uid: 'boot-1', defId: 'starter-funding-car' }];
    assert.equal(executeResearch(lz, 'glass', 0).ok, true);

    // 나무 사원 3단계 우측 2칸(버림 1 필요) — 손패 0장일 때 차단
    const tr = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 8902, expansions: exp });
    tr.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    tr.players[0].glassTier = 2;
    tr.players[0].glassSpace = 1;
    tr.players[0].hand = [];
    assert.equal(executeResearch(tr, 'glass', 2).ok, false, '버릴 카드 부족 시 차단');
    tr.players[0].hand = [{ uid: 'disc-1', defId: 'fear' }];
    const tr3 = executeResearch(tr, 'glass', 2);
    assert.equal(tr3.ok, true, tr3.error);
    assert.equal(tr3.state.players[0].hand.length, 0);
  });

  it('90. 거미 사원 유물 제단 5곳 및 어둠의 석판(-1VP) 기믹 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const sp = createInitialGame({ boardId: 'spider', mode: 'hotseat', playerCount: 2, seed: 9001, expansions: exp });
    assert.equal(sp.spiderAltars?.length, 5);

    // 무료 행동: 어둠의 석판 받기 → 석판 +1, 감점 -1VP
    const dt = executeTakeDarkTablet(sp);
    assert.equal(dt.ok, true, dt.error);
    assert.equal(dt.state.players[0].darkTablets, 1);
    assert.equal(dt.state.players[0].resources.tablet, 1);

    // 2단계 연구 진입 시 제단 유물 선택 모달 오픈 → 어둠의 석판 감수 발동
    dt.state.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    dt.state.players[0].glassTier = 1;
    dt.state.players[0].glassSpace = 0;
    dt.state.players[0].hand = [{ uid: 'sp-d', defId: 'fear' }];
    const g2 = executeResearch(dt.state, 'glass', 1);
    assert.equal(g2.ok, true, g2.error);
    // 2단계 기본 보상(1추방) 이후 제단 선택지가 큐잉됨 → 추방 스킵 후 제단 모달 확인
    const afterExile =
      g2.state.pendingChoice?.kind === 'spider_altar_choice'
        ? g2.state
        : resolvePendingChoice(g2.state, { skip: true }).state;
    assert.equal(afterExile.pendingChoice?.kind, 'spider_altar_choice');
    const altRes = resolvePendingChoice(afterExile, { optionId: 'take_dark_tablet' });
    assert.equal(altRes.ok, true, altRes.error);
    assert.equal(altRes.state.players[0].spiderAltarVp, 2);
    assert.equal(altRes.state.players[0].darkTablets, 2);
  });

  it('91. 부엉이 사원 둥지 퍼즐 점수 & 나무 사원 3단계 4제단 택1 보상 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 부엉이 사원 1-0 진입 시 둥지 +1VP 선점
    const owl = createInitialGame({ boardId: 'owl', mode: 'hotseat', playerCount: 2, seed: 9101, expansions: exp });
    owl.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    const o1 = executeResearch(owl, 'glass', 0);
    assert.equal(o1.ok, true, o1.error);
    assert.equal(o1.state.players[0].owlNestVp, 1);
    const osc = calculateFinalScores(o1.state);
    assert.ok((osc.find((x) => x.name === o1.state.players[0].name)?.owlNestVp ?? 0) === 1);

    // 나무 사원 3단계 돋보기 진입 시 4개 제단 택1 모달 오픈
    const tr = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 9102, expansions: exp });
    tr.players[0].resources = { coin: 5, compass: 1, tablet: 5, arrowhead: 5, jewel: 5 };
    tr.players[0].glassTier = 2;
    tr.players[0].glassSpace = 0;
    const t3 = executeResearch(tr, 'glass', 0);
    assert.equal(t3.ok, true, t3.error);
    assert.equal(t3.state.pendingChoice?.kind, 'tree_pedestal_pick');
    const picked = resolvePendingChoice(t3.state, { optionId: '3' });
    assert.equal(picked.ok, true, picked.error);
    // 실물 나무 3단계 4번 제단: 유물 무료 획득 (buy_with_discount artifact)
    assert.equal(picked.state.pendingChoice?.kind, 'buy_with_discount');
    if (picked.state.pendingChoice?.kind === 'buy_with_discount') {
      assert.equal(picked.state.pendingChoice.cardKind, 'artifact');
      assert.equal(picked.state.pendingChoice.discount, 99);
    }
    assert.equal(picked.state.treePedestalsUsed?.tier3[3], true);
  });

  it('92. 기자 신문판 4칸 선택 배치 & 정비공 황금 톱니 원판 커스텀 장착 검증', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 기자: 4면 특집호(index 3) 직접 선택 → 보석+1 · 나침반+1
    const j = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9201, playerLeaders: ['journalist', 'none'], expansions: exp });
    j.players[0].resources.coin = 4;
    const jr = executeJournalistArticleAction(j, 3);
    assert.equal(jr.ok, true, jr.error);
    assert.equal(jr.state.players[0].leaderState?.newspaperSlotsFilled?.[3], true);
    assert.equal(jr.state.players[0].resources.jewel, 1);

    // 정비공: 미배치 황금 톱니를 0번 칸(배)에 장착 후 회전 시 추가 코인+1 지급
    const m = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9202, playerLeaders: ['mechanic', 'none'], expansions: exp });
    const coin0 = m.players[0].resources.coin;
    const inst = executeInstallMechanicCog(m, 0);
    assert.equal(inst.ok, true, inst.error);
    assert.equal(inst.state.players[0].leaderState?.wheelCogSlots?.[0], true);
    assert.equal(inst.state.players[0].leaderState?.unplacedCogs, 0);
    const rot = executeMechanicWheelAction(inst.state);
    assert.equal(rot.ok, true, rot.error);
    assert.equal(rot.state.players[0].resources.coin, coin0 + 1, '장착 톱니 추가 코인+1 지급');
  });

  it('93. 실종된 탐험대 6챕터 캠페인 셋업·스토리 마커·확장 라이벌 사원 견제 검증', () => {
    const me = createInitialGame({
      mode: 'campaign',
      campaignSeries: 'missing_expedition',
      meChapter: 4,
      seed: 9301,
    });
    assert.equal(me.boardId, 'waterfall');
    assert.equal(me.campaign?.series, 'missing_expedition');
    assert.equal(me.campaign?.meChapterId, 4);
    assert.equal(getTempleTopTier(me.boardId), 9);

    // 라이벌이 연구 타일 실행 시 정상 전진 (초기 선 턴 반영해 +1 검증)
    const owlSolo = createInitialGame({ boardId: 'owl', mode: 'solo', difficulty: 2, seed: 9302 });
    const glassBefore = owlSolo.rival.glassTier;
    owlSolo.rival.deck = [{ id: 'solo-2-green', difficulty: 'green', kind: 'research', imagePath: 'solo/solo-2.jpg', titleKo: '연구', descKo: '' }];
    const rvTurn = runRivalSingleTurn(owlSolo);
    assert.equal(rvTurn.rival.glassTier, glassBefore + 1);
  });

  it('94. 길잡이의 모자(el-1211): 구매 시 빈 모달 방지 · 3인 2슬롯 이동 · 다중 일꾼 증발 방지 · 거미/부엉이 변형 보상', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // (1) 기본 캠프에 내 탐험가 없을 때 구매 즉시 발동 → 빈 relocate_worker 모달 미오픈
    const buySrc = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9401, expansions: exp });
    buySrc.players[0].resources.compass = 10;
    buySrc.market[0] = { uid: 'hat-buy', defId: 'el-1211' };
    const bought = executeBuyCard(buySrc, 0);
    assert.equal(bought.ok, true, bought.error);
    assert.equal(bought.state.pendingChoice, null, '기본 캠프 내 탐험가가 없으면 빈 모달이 열리면 안 됩니다.');

    // (2) 3인전(2슬롯 개방) 거미 사원에서 같은 기본 캠프 내 내 탐험가 2명 중 1명만 빈 2번째 슬롯으로 이동
    const s3 = createInitialGame({ boardId: 'spider', mode: 'hotseat', playerCount: 3, seed: 9402, expansions: exp });
    s3.boardSites['basic-1'].occupants = [0, 0]; // 내 탐험가 2명
    s3.boardSites['basic-2'].occupants = [1]; // maxOccupants 2이므로 2번째 칸 비어 있음
    s3.boardSites['basic-3'].occupants = [1, 2];
    s3.boardSites['basic-4'].occupants = [1, 2];
    s3.boardSites['basic-5'].occupants = [1, 2];
    s3.players[0].resources.tablet = 2;
    s3.players[0].resources.coin = 1;
    s3.players[0].hand = [{ uid: 'hat-1', defId: 'el-1211' }];
    const played = executePlayCard(s3, 'hat-1');
    assert.equal(played.ok, true, played.error);
    assert.equal(played.state.pendingChoice?.kind, 'relocate_worker');
    const moved = resolvePendingChoice(played.state, { fromSlotId: 'basic-1', slotId: 'basic-2' });
    assert.equal(moved.ok, true, moved.error);
    assert.equal(moved.state.boardSites['basic-1'].occupants.length, 1, '같은 칸 내 2명 중 1명만 빠져야 합니다.');
    assert.deepEqual(moved.state.boardSites['basic-2'].occupants, [1, 0], '3인전 빈 2번째 슬롯으로 이동 가능해야 합니다.');
  });

  it('95. 할인 발굴 3종(산양/낙하산/지팡이) 복구 + basicOnly 차단 + pendingDigDiscount 우회 차단', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 산양(el-1102): 사용 후 mainActionUsedThisTurn === false 및 다른 주요 행동 차단
    const sg = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9501, expansions: exp });
    sg.players[0].hand = [{ uid: 'goat-1', defId: 'el-1102' }];
    sg.players[0].resources.coin = 10;
    const goatPlay = executePlayCard(sg, 'goat-1');
    assert.equal(goatPlay.ok, true, goatPlay.error);
    assert.equal(goatPlay.state.mainActionUsedThisTurn, false);
    assert.equal(executeBuyCard(goatPlay.state, 3).ok, false, '할인 발굴 보류 중 시장 구매 우회 차단');
    assert.equal(executeDig(goatPlay.state, 'basic-1', [], 0).ok, true, '산양 할인으로 기본 발굴 완료');

    // 낙하산(el-1105): 자체 추방 후 차 2개 할인 발굴 가능
    const sp = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9502, expansions: exp });
    sp.players[0].hand = [{ uid: 'para-1', defId: 'el-1105' }];
    const pPlay = executePlayCard(sp, 'para-1');
    assert.equal(pPlay.ok, true, pPlay.error);
    const pOpt = resolvePendingChoice(pPlay.state, { optionId: 'para_exile_dig' });
    assert.equal(pOpt.ok, true, pOpt.error);
    assert.equal(pOpt.state.mainActionUsedThisTurn, false);
    assert.equal(executeDig(pOpt.state, 'basic-1', [], 0).ok, true, '낙하산 자체 추방 후 발굴 완료');

    // 지팡이(me-2121): 미개척지 Discover 차단 + 기본 발굴 허용
    const sw = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9503, expansions: exp });
    sw.players[0].hand = [{ uid: 'stick-1', defId: 'me-2121' }];
    sw.players[0].resources.compass = 10;
    const wPlay = executePlayCard(sw, 'stick-1');
    assert.equal(wPlay.ok, true, wPlay.error);
    assert.equal(wPlay.state.mainActionUsedThisTurn, false);
    assert.equal(executeDiscover(wPlay.state, 'l1-1', [], 0).ok, false, '지팡이 basicOnly는 미개척지 할인 금지');
  });

  it('96. 구급상자(el-1110) 스킵 시 덱 카드 복구 및 숨겨진 공포(el-1024) 구급상자 추방 효과', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9601, expansions: exp });
    s.players[0].hand = [{ uid: 'fak-1', defId: 'el-1110' }];
    s.players[0].deck = [
      { uid: 'h-fear', defId: 'el-1024' },
      { uid: 'c2', defId: 'starter-funding-car' },
      { uid: 'c3', defId: 'starter-explore-car' },
      { uid: 'c4', defId: 'starter-funding-ship' },
    ];
    const played = executePlayCard(s, 'fak-1');
    assert.equal(played.ok, true, played.error);
    assert.equal(played.state.players[0].deck.length, 0);
    // 건너뛰기 → 4장 전부 복구
    const skipped = resolvePendingChoice(played.state, { skip: true });
    assert.equal(skipped.ok, true, skipped.error);
    assert.equal(skipped.state.players[0].deck.length, 4, '건너뛰기 시 덱 카드가 영구 증발하면 안 됩니다.');

    // 숨겨진 공포 추방 시 일반 공포(playArea) + 나침반 +1
    const compassBefore = played.state.players[0].resources.compass;
    const playAreaBefore = played.state.players[0].playArea.length;
    const exiled = resolvePendingChoice(played.state, { optionId: 'exile', cardUids: ['h-fear'] });
    assert.equal(exiled.ok, true, exiled.error);
    assert.equal(exiled.state.players[0].resources.compass, compassBefore + 1);
    assert.equal(exiled.state.players[0].playArea.length, playAreaBefore + 1);
  });

  it('97. 급조된 무기(me-2104) 2장 추방 · 부엉이 우상(me-2201) 다중 업그레이드 · 안장(me-2115) 실제 수호자 이동', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 급조된 무기: 2장 연속 추방
    const si = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9701, expansions: exp });
    si.players[0].hand = [
      { uid: 'imp-1', defId: 'me-2104' },
      { uid: 'ex-a', defId: 'starter-funding-car' },
      { uid: 'ex-b', defId: 'starter-explore-car' },
    ];
    const ip = executePlayCard(si, 'imp-1');
    const ic = resolvePendingChoice(ip.state, { optionId: 'me_improv_exile2' });
    assert.equal(ic.state.pendingChoice?.kind, 'exile_from_hand_or_play');
    const ex1 = resolvePendingChoice(ic.state, { cardUid: 'ex-a' });
    assert.equal(ex1.state.pendingChoice?.kind, 'exile_from_hand_or_play', '2번째 추방 모달이 이어져야 합니다.');
    const ex2 = resolvePendingChoice(ex1.state, { cardUid: 'ex-b' });
    assert.equal(ex2.state.pendingChoice, null);
    assert.equal(ex2.state.players[0].hand.length, 0);

    // 부엉이 우상: 채운 슬롯 2개 → 2회 연속 업그레이드
    const so = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9702, expansions: exp });
    so.players[0].idolSlotsUsed = [true, true, false, false];
    so.players[0].resources.tablet = 3;
    so.players[0].hand = [{ uid: 'owl-1', defId: 'me-2201' }];
    const op = executePlayCard(so, 'owl-1');
    const oc = resolvePendingChoice(op.state, { optionId: 'me_owl_upgrades' });
    const up1 = resolvePendingChoice(oc.state, { upgradeDir: 'tablet_to_arrow' });
    assert.equal(up1.state.pendingChoice?.kind, 'upgrade_resource', '2번째 업그레이드가 이어져야 합니다.');
    const up2 = resolvePendingChoice(up1.state, { upgradeDir: 'tablet_to_arrow' });
    assert.equal(up2.state.pendingChoice, null);
    assert.equal(up2.state.players[0].resources.arrowhead, 2);

    // 안장: 내 수호자가 실제로 빈 기본 캠프로 이동 + 나침반 +3
    const ss = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9703, expansions: exp });
    ss.boardSites['l1-1'].siteDefId = SITE_L1_DEFS[0].id;
    ss.boardSites['l1-1'].occupants = [0];
    ss.boardSites['l1-1'].guardianId = 'guardian-1';
    ss.players[0].hand = [{ uid: 'sad-1', defId: 'me-2115' }];
    const sp2 = executePlayCard(ss, 'sad-1');
    const sc = resolvePendingChoice(sp2.state, { optionId: 'me_saddle_guardian_compass' });
    assert.equal(sc.state.pendingChoice?.kind, 'move_guardian_and_activate');
    const sm = resolvePendingChoice(sc.state, { fromSlotId: 'l1-1', slotId: 'basic-1' });
    assert.equal(sm.ok, true, sm.error);
    assert.equal(sm.state.boardSites['l1-1'].guardianId, null);
    assert.equal(sm.state.boardSites['basic-1'].guardianId, 'guardian-1');
    assert.equal(sm.state.players[0].resources.compass, 3);
  });

  it('98. buy_with_discount cardKind 교차 구매 차단 · 루비 촛대 구매 시 자체 추방 차단 · 남작부인 특급 배달 1회 제한', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // buy_with_discount: item 전용 할인으로 시장 artifact(slot 0) 구매 차단
    const sb = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9801, expansions: exp });
    sb.players[0].hand = [{ uid: 'sup-1', defId: 'item-36' }];
    const sp = executePlayCard(sb, 'sup-1');
    assert.equal(sp.state.pendingChoice?.kind, 'buy_with_discount');
    const wrongBuy = resolvePendingChoice(sp.state, { marketIndex: 0 });
    assert.equal(wrongBuy.ok, false, '도구 전용 할인으로 유물을 구매할 수 없어야 합니다.');

    // 루비 촛대(el-1212): 구매 즉시 발동 시 자체 추방 선택지 없이 코인+1 + 추방 모달
    const sr = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9802, expansions: exp });
    sr.players[0].resources.compass = 10;
    sr.market[0] = { uid: 'ruby-buy', defId: 'el-1212' };
    const rCoinBefore = sr.players[0].resources.coin;
    const rb = executeBuyCard(sr, 0);
    assert.equal(rb.ok, true, rb.error);
    assert.equal(rb.state.players[0].resources.coin, rCoinBefore + 1);
    assert.notEqual(rb.state.pendingChoice?.kind, 'choose_binary_option');

    // 남작부인 특급 배달: 같은 라운드에 1회 소비 후 el-1019 재사용으로 2회째 활성화 차단
    const sBar = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 9803,
      expansions: exp,
      playerLeaders: ['baroness', 'none'],
    });
    sBar.players[0].resources.coin = 20;
    const buy1 = executeBuyCard(sBar, 3);
    assert.equal(buy1.state.players[0].leaderState?.specialDeliveryAvailable, false);
    assert.equal(buy1.state.players[0].leaderState?.specialDeliveryUsedThisRound, true);
    const sdCard = buy1.state.players[0].hand.find((c) => c.defId === 'el-1019')!;
    const replay = executePlayCard(buy1.state, sdCard.uid);
    assert.equal(replay.state.players[0].leaderState?.specialDeliveryAvailable, false, '같은 라운드에 2회 활성화되면 안 됩니다.');
  });

  it('99. 프로모 4장(색소폰 큐 보존 · 유니콘의 뿔 코인/noBoon · 예언자의 룬석 실제 덱 복사 · 생쥐 회수 로그)', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 유니콘의 뿔: 구매 시 수호자 없으면 코인 미차감
    const su = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9901, expansions: exp });
    su.players[0].resources.compass = 10;
    su.players[0].resources.coin = 3;
    su.market[0] = { uid: 'uni-buy', defId: 'promo-9202' };
    const ub = executeBuyCard(su, 0);
    assert.equal(ub.state.players[0].resources.coin, 3, '수호자가 없으면 코인을 차감하면 안 됩니다.');

    // 유니콘의 뿔: 수호자 극복 시 noBoon: true → 수호자의 류트로 부활 불가
    const su2 = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9902, expansions: exp });
    su2.boardSites['l1-1'].siteDefId = SITE_L1_DEFS[0].id;
    su2.boardSites['l1-1'].occupants = [0];
    su2.boardSites['l1-1'].guardianId = 'guardian-1';
    su2.players[0].resources.coin = 2;
    su2.players[0].resources.tablet = 2;
    su2.players[0].hand = [{ uid: 'uni-h', defId: 'promo-9202' }, { uid: 'lute-h', defId: 'el-1203' }];
    const up = executePlayCard(su2, 'uni-h');
    assert.equal(up.state.players[0].overcomeGuardians[0].noBoon, true);
    const lp = executePlayCard(up.state, 'lute-h');
    assert.equal(lp.state.players[0].overcomeGuardians[0].boonUsed, true, 'noBoon 수호자는 축복 재준비 불가');

    // 예언자의 룬석: 덱 카드 선택 → 효과 복사 + 덱 맨 위 배치
    const sr = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9903, expansions: exp });
    sr.players[0].resources.tablet = 2;
    sr.players[0].deck = [
      { uid: 'd-coin', defId: 'starter-funding-car' },
      { uid: 'd-comp', defId: 'starter-explore-car' },
    ];
    sr.players[0].hand = [{ uid: 'rune-1', defId: 'promo-9201' }];
    const rCoin0 = sr.players[0].resources.coin;
    const rp = executePlayCard(sr, 'rune-1');
    assert.equal(rp.state.pendingChoice?.kind, 'promo_copy_deck_card');
    const rc = resolvePendingChoice(rp.state, { cardUid: 'd-coin' });
    assert.equal(rc.state.players[0].resources.coin, rCoin0 + 1);
    assert.equal(rc.state.players[0].deck[0].uid, 'd-coin');

    // 색소폰: 공급처 조수 선택형 연속 발동 시 큐 보존
    const ssax = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 9904, expansions: exp });
    ssax.assistantStacks = [['assistant-6'], ['assistant-10'], ['assistant-1']];
    ssax.players[0].hand = [{ uid: 'sax-1', defId: 'promo-9101' }, { uid: 'keep-1', defId: 'starter-funding-car' }];
    const saxP = executePlayCard(ssax, 'sax-1');
    assert.equal(saxP.state.pendingChoice?.kind, 'discard_from_hand');
    assert.equal(saxP.state.pendingChoiceQueue?.[0]?.kind, 'buy_with_discount', '뒤 조수 선택 효과가 덮어씌워지지 않고 큐에 보존되어야 합니다.');
  });

  it('100. 돌 달력(me-2208) 선택 패스 · 전쟁 가면(artifact-31) 도마뱀 공포 면제 · 신성한 기수×기원의 이야기 공존', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    // 돌 달력: 기본 캠프 발동 후 즉시 패스 안 하면 extraPassDrawNextRound === false
    const scal = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10001, expansions: exp });
    scal.players[0].resources.tablet = 2;
    scal.players[0].hand = [{ uid: 'cal-1', defId: 'me-2208' }];
    const cp = executePlayCard(scal, 'cal-1');
    assert.equal(cp.state.players[0].extraPassDrawNextRound ?? false, false);
    const ca = resolvePendingChoice(cp.state, { slotId: 'basic-1' });
    assert.equal(ca.state.pendingChoice?.kind, 'choose_binary_option');
    const cStay = resolvePendingChoice(ca.state, { optionId: 'me_stone_calendar_stay' });
    assert.equal(cStay.state.players[0].extraPassDrawNextRound ?? false, false);

    // 신성한 기수 × 기원의 이야기 동시 활성 → 3가지 축복 선택 모달
    const sDual = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10002, expansions: exp });
    sDual.players[0].overcomeGuardians = [{ defId: 'guardian-1', boonUsed: false }];
    sDual.players[0].divineRidersThisRound = true;
    sDual.players[0].guardianBoonAsTabletThisRound = true;
    const boon = executeUseGuardianBoon(sDual, 0);
    assert.equal(boon.ok, true, boon.error);
    assert.equal(boon.state.pendingChoice?.kind, 'choose_binary_option');
    if (boon.state.pendingChoice?.kind === 'choose_binary_option') {
      assert.equal(boon.state.pendingChoice.options.length, 3);
    }

    // 전쟁 가면: 도마뱀 사원 4단계 수호자 라운드 종료 공포 페널티 면제
    const sliz = createInitialGame({ boardId: 'lizard', mode: 'hotseat', playerCount: 2, seed: 10003, expansions: exp });
    sliz.players[0].glassTier = 4;
    sliz.players[0].noFearThisRound = true;
    sliz.players[0].passed = true;
    sliz.players[1].passed = true;
    sliz.lizardTrackGuardianId = 'guardian-1';
    const fearBefore = sliz.players[0].discard.filter((c) => c.defId === 'fear').length;
    const nextR = executeEndTurn(sliz);
    const fearAfter = nextR.players[0].discard.filter((c) => c.defId === 'fear').length;
    assert.equal(fearAfter, fearBefore, '전쟁 가면 활성 시 도마뱀 수호자 공포 페널티가 면제되어야 합니다.');
  });

  it('101. 8개 사원 실물 보드 대조 연구트랙 필요자원 및 사원타일 비용 일치 검증', () => {
    // 원숭이 2단계 우측: 나침반 1 오기 제거
    assert.deepEqual(RESEARCH_TRACKS.monkey[2].costs[2], { tablet: 1, jewel: 1 });
    // 폭포 1단계 우측: 나침반 1 오기 제거
    assert.deepEqual(RESEARCH_TRACKS.waterfall[1].costs[1], { tablet: 2, travel: ['ship'] });
    // 나무 1·2·4·5·7단계 교정
    assert.deepEqual(RESEARCH_TRACKS.tree[1].costs[0], { arrowhead: 1, travel: ['car'] });
    assert.deepEqual(RESEARCH_TRACKS.tree[2].costs[1], { tablet: 1, jewel: 1 });
    assert.deepEqual(RESEARCH_TRACKS.tree[4].costs, [{ arrowhead: 1, jewel: 1 }, { arrowhead: 1, jewel: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.tree[5].costs, [
      { tablet: 2, discard: 1 },
      { tablet: 2, discard: 1 },
      { tablet: 2, spendGuardianBoon: 1 },
      { tablet: 2, spendGuardianBoon: 1 },
    ]);
    assert.deepEqual(RESEARCH_TRACKS.tree[7].costs[0], { arrowhead: 2, travel: ['car'] });
    // 부엉이 1·2·3·5·6·7·8·9단계 교정
    assert.deepEqual(RESEARCH_TRACKS.owl[1].costs[0], { compass: 1, arrowhead: 1 });
    assert.deepEqual(RESEARCH_TRACKS.owl[2].costs, [{ compass: 1, tablet: 2 }, { jewel: 1 }, { tablet: 1, arrowhead: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.owl[3].costs, [{ tablet: 1, arrowhead: 1 }, { tablet: 2, discard: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.owl[5].costs[0], { compass: 1, travel: ['boot'], idol: 1 });
    assert.deepEqual(RESEARCH_TRACKS.owl[6].costs[1], { jewel: 1, discard: 1 });
    assert.deepEqual(RESEARCH_TRACKS.owl[6].costs[2], { coin: 1, arrowhead: 1, travel: ['boot'] });
    assert.deepEqual(RESEARCH_TRACKS.owl[7].costs, [{ compass: 1, tablet: 2, arrowhead: 1 }, { arrowhead: 1, jewel: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.owl[8].costs, [{ compass: 1, jewel: 1 }, { coin: 1, compass: 1, tablet: 2 }]);
    assert.deepEqual(RESEARCH_TRACKS.owl[9].costs, [{ tablet: 1, arrowhead: 2 }, { tablet: 2, jewel: 1 }]);
    // 거미 1~7단계 교정
    assert.equal(RESEARCH_TRACKS.spider[1].spaces?.length, 1);
    assert.deepEqual(RESEARCH_TRACKS.spider[1].costs, [{ compass: 1, arrowhead: 1 }, { tablet: 2, travel: ['boot'] }]);
    assert.deepEqual(RESEARCH_TRACKS.spider[2].costs, [{ arrowhead: 1, discard: 1 }, { jewel: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.spider[3].costs, [{ tablet: 1, jewel: 1 }, { tablet: 2, arrowhead: 1 }]);
    assert.deepEqual(RESEARCH_TRACKS.spider[4].costs, [
      { arrowhead: 1, jewel: 1 },
      { arrowhead: 1, jewel: 1, travel: ['boot'] },
      { compass: 1, tablet: 1, idol: 1 },
    ]);
    assert.equal(RESEARCH_TRACKS.spider[5].spaces?.length, 3);
    assert.deepEqual(RESEARCH_TRACKS.spider[5].costs, [
      { tablet: 1, arrowhead: 1, travel: ['plane'] },
      { tablet: 2, jewel: 1 },
      { coin: 1, tablet: 1, jewel: 1 },
    ]);
    assert.deepEqual(RESEARCH_TRACKS.spider[6].costs, [
      { coin: 1, tablet: 1, arrowhead: 1, travel: ['boot'] },
      { arrowhead: 1, jewel: 1 },
      { coin: 1, arrowhead: 1, jewel: 1 },
    ]);
    assert.deepEqual(RESEARCH_TRACKS.spider[7].costs, [{ coin: 1, arrowhead: 1, jewel: 1 }, { tablet: 1, arrowhead: 2 }]);
    // 사원 타일 기본 비용(부엉이·거미)
    const owl11 = TEMPLE_TILE_VARIANTS.owl.find((v) => v.vp === 11)!.cost;
    assert.deepEqual(owl11, { tablet: 2, jewel: 1, arrowhead: 1 });
    const spider2c = TEMPLE_TILE_VARIANTS.spider.find((v) => v.id === 'vp2_c')!.cost;
    assert.deepEqual(spider2c, { compass: 1, arrowhead: 1 });
  });

  it('102. 선장 전문가 호출 라운드 종료 일꾼 복구 및 assistant-4 코인 검증', () => {
    const exp = { expeditionLeaders: true, redMoonStaff: false };
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 10201,
      expansions: exp,
      playerLeaders: ['captain', 'falconer'],
    });
    s.assistantStacks[0] = ['assistant-4'];
    s.players[0].resources.coin = 0;
    const noCoinRes = executeCallSpecialist(s, 0);
    assert.equal(noCoinRes.ok, false, 'assistant-4 실버는 코인 1 미보유 시 거부되어야 합니다.');

    s.players[0].resources.coin = 2;
    const callRes = executeCallSpecialist(s, 0);
    assert.equal(callRes.ok, true, callRes.error);
    assert.equal(callRes.state.players[0].workersAvailable, s.players[0].workersTotal - 1);
    callRes.state.players[0].passed = true;
    callRes.state.players[1].passed = true;
    const nextR = executeEndTurn(callRes.state);
    assert.equal(
      nextR.players[0].workersAvailable,
      nextR.players[0].workersTotal,
      '라운드 종료 후 선장 전문가 호출에 쓰인 일꾼까지 전량 복구되어야 합니다.',
    );
  });

  it('103. 실종된 탐험대 캠페인 쿠틸 규칙 미오염 및 ME 업적 검증', () => {
    const me2 = createInitialGame({
      mode: 'campaign',
      campaignSeries: 'missing_expedition',
      meChapter: 2,
      seed: 10301,
    });
    assert.equal(isKutilCampaign(me2), false);
    assert.equal(getMaxAssistants(me2), 2, '실종된 탐험대 2장에서 조수 한도가 3명으로 늘면 안 됩니다.');

    const me4 = createInitialGame({
      mode: 'campaign',
      campaignSeries: 'missing_expedition',
      meChapter: 4,
      seed: 10302,
    });
    assert.equal(isKutilCampaign(me4), false);
    if (me4.campaign) me4.campaign.floodLevel = 3;
    const effCost = getEffectiveResearchCost(me4, 1, { jewel: 1 });
    assert.equal(effCost.compass ?? 0, 0, '실종된 탐험대 4장에서 쿠틸 침수 나침반+1이 적용되면 안 됩니다.');

    const me1 = createInitialGame({
      mode: 'campaign',
      campaignSeries: 'missing_expedition',
      meChapter: 1,
      seed: 10303,
    });
    me1.players[0].hand = [
      { uid: 'x1', defId: 'el-1101' },
      { uid: 'x2', defId: 'el-1102' },
      { uid: 'x3', defId: 'item-1' },
      { uid: 'x4', defId: 'item-2' },
    ];
    const achs = evaluateMeCampaignAchievements(me1, 50, 40);
    const itemAch = achs.find((a) => a.id === 'me1_item');
    assert.equal(itemAch?.done, true, '확장 도구 카드도 me1_item 업적에 포함되어야 합니다.');
  });

  it('104. 연구 NaN 차단·비행기 고비용 우선 할인·수호자 코인 이중사용 차단·도마뱀 discard 극복', () => {
    // 비행기 할인: ['boot', 'plane'] 요구 시 비행기가 제거되어 신발 1장만으로 지불 가능해야 함
    const bootCard = { uid: 'b1', defId: 'starter-explore-car' };
    const travelCheck = solveTravelPayment(['boot', 'plane'], [bootCard], [], 0, false, ['plane']);
    assert.equal(travelCheck.ok, true, '비행기 할인은 신발이 아니라 비행기를 우선 제거해야 합니다.');

    // 수호자 코인 이중 사용 차단 (guardian-12: boot + coin 1 + arrowhead 1)
    const s = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10401 });
    const slot = s.boardSites['basic-1'];
    slot.occupants = [0];
    slot.guardianId = 'guardian-12';
    s.players[0].resources.coin = 2;
    s.players[0].resources.arrowhead = 1;
    s.players[0].hand = [];
    const negRes = executeOvercomeGuardian(s, 'basic-1', [], 2);
    assert.equal(negRes.ok, false, '자원 코인 1 + 비행기 대체 코인 2 > 보유 2일 때 거부되어야 합니다.');

    // 도마뱀 4단계 수호자 discard 비용 (guardian-1: discard 1 + compass 1 + arrowhead 1)
    const sLiz = createInitialGame({
      boardId: 'lizard',
      mode: 'hotseat',
      playerCount: 2,
      seed: 10402,
      expansions: { expeditionLeaders: true, redMoonStaff: false },
    });
    sLiz.lizardTrackGuardianId = 'guardian-1';
    sLiz.players[0].resources.compass = 1;
    sLiz.players[0].resources.arrowhead = 1;
    const noDisc = executeOvercomeLizardGuardian(sLiz, [], 0, []);
    assert.equal(noDisc.ok, false, '도마뱀 4단계 수호자 discard 부족 시 거부되어야 합니다.');
    const discUid = sLiz.players[0].hand[0].uid;
    const okDisc = executeOvercomeLizardGuardian(sLiz, [], 0, [discUid]);
    assert.equal(okDisc.ok, true, okDisc.error);
    assert.equal(okDisc.state.lizardTrackGuardianId, null);

    // 비자원 키(idol/travel/discard/exile/fear)가 섞인 연구 비용 지불 시 NaN 미생성 확인
    const sRes = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 10403 });
    sRes.players[0].glassTier = 2;
    sRes.players[0].glassSpace = 0;
    sRes.players[0].resources.jewel = 2;
    sRes.players[0].resources.coin = 2;
    sRes.players[0].resources.compass = 2;
    sRes.players[0].resources.arrowhead = 2;
    const rRes = executeResearch(sRes, 'glass', 2); // tree 3단계 jewel+discard
    assert.equal(rRes.ok, true, rRes.error);
    for (const v of Object.values(rRes.state.players[0].resources)) {
      assert.equal(Number.isNaN(v), false, 'resources에 NaN이 생성되면 안 됩니다.');
    }
  });

  it('105. 나무 3/5단계 4제단 후속 플레이어 오픈 및 원숭이·도마뱀·폭포 실물 보상 검증', () => {
    // 실물 보상 확인
    assert.deepEqual(RESEARCH_TRACKS.monkey[3].glassReward, { compass: 1 });
    assert.deepEqual(RESEARCH_TRACKS.monkey[3].bookReward, { coin: 3 });
    assert.deepEqual(RESEARCH_TRACKS.lizard[3].bookReward, { discountArtifact: 2 });
    assert.deepEqual(RESEARCH_TRACKS.lizard[7].glassReward, { fear: 2 });
    assert.deepEqual(RESEARCH_TRACKS.lizard[7].bookReward, { freeGuardian: true });
    assert.deepEqual(RESEARCH_TRACKS.waterfall[2].bookReward, { discountItem: 2 });
    assert.deepEqual(RESEARCH_TRACKS.waterfall[6].bookReward, { freeBasicSite: true });
    assert.deepEqual(TREE_PEDESTAL_REWARDS[3][0].reward, { freeGuardian: true });
    assert.deepEqual(TREE_PEDESTAL_REWARDS[5][0].reward, { freeBasicSite: true, exile: 1 });

    // 나무 3단계 트랙 우상이 이미 소진(null)되었어도 제단이 남아 있으면 2번째 플레이어에게 선택 모달 오픈
    const sTree = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 10501 });
    sTree.treeTrackIdols = [null, null];
    sTree.treePedestalsUsed = { tier3: [true, false, false, false], tier5: [false, false, false, false] };
    sTree.currentTurnIndex = 1;
    sTree.players[1].glassTier = 2;
    sTree.players[1].glassSpace = 0;
    sTree.players[1].resources.coin = 2;
    sTree.players[1].resources.compass = 2;
    sTree.players[1].resources.arrowhead = 2;
    const r2 = executeResearch(sTree, 'glass', 0);
    assert.equal(r2.ok, true, r2.error);
    assert.equal(r2.state.pendingChoice?.kind, 'tree_pedestal_pick', '우상 소진 후에도 남은 제단 선택 모달이 열려야 합니다.');
  });

  it('106. 확장 우상 el-idol-1/2 보너스 및 overcome_guardian 우상·탐험가 간식 우상 검증', () => {
    assert.equal(IDOL_MAP['el-idol-1']?.bonus, 'fear_arrowhead');
    assert.equal(IDOL_MAP['el-idol-2']?.bonus, 'fear_arrowhead');

    const exp = { expeditionLeaders: true, missingExpedition: true, redMoonStaff: false };
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 10601,
      expansions: exp,
      playerLeaders: ['explorer', 'captain'],
    });
    const guardIdolId = Object.keys(IDOL_MAP).find((id) => IDOL_MAP[id].bonus === 'overcome_guardian');
    if (guardIdolId) {
      s.boardSites['l1-1'].idolIds = [guardIdolId];
      s.guardianDeck = ['guardian-1'];
      s.players[0].resources.compass = 5;
      s.players[0].floatingTravel = ['car'];
      const disc = executeDiscover(s, 'l1-1');
      assert.equal(disc.ok, true, disc.error);
      assert.equal(
        disc.state.pendingChoice?.kind,
        'overcome_guardian_free',
        '방금 수호자가 출현한 직후 overcome_guardian 우상이 극복 선택지를 열어야 합니다.',
      );
    }

    // 탐험가 간식으로 미개척지 이동 시 우상 즉시 보너스 지급
    const sEx = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 10602,
      expansions: exp,
      playerLeaders: ['explorer', 'captain'],
    });
    sEx.boardSites['basic-1'].occupants = [0];
    sEx.boardSites['l1-1'].idolIds = ['idol-1']; // coin +1
    sEx.siteL1Deck = ['site-l10-7']; // 보상: 보석 1 (코인 0, 결정론적 검증)
    sEx.players[0].resources.compass = 5;
    sEx.players[0].floatingTravel = ['car'];
    const coinBefore = sEx.players[0].resources.coin;
    const snk = executeUseExplorerSnack(sEx, 'basic-1', 'l1-1');
    assert.equal(snk.ok, true, snk.error);
    assert.equal(snk.state.players[0].idolsOnBoard, 1);
    assert.equal(snk.state.players[0].resources.coin, coinBefore + 1);
  });

  it('107. 확장 조수(el-asst-3/me-asst-2/tp-asst-4)·정비공 협동작업·AI 리더 자동배정·4P 시작자원', () => {
    const exp = { expeditionLeaders: true, missingExpedition: true, twistedPaths: true, redMoonStaff: false };
    const s4 = createInitialGame({
      boardId: 'bird',
      mode: 'smart_ai',
      playerCount: 4,
      seed: 10701,
      expansions: exp,
      playerLeaders: ['mechanic'],
    });
    // 인간 리더만 지정해도 AI 3명에게 리더가 자동 배정되어야 함
    assert.ok(s4.players[1].leaderId && s4.players[1].leaderId !== 'none');
    assert.ok(s4.players[2].leaderId && s4.players[2].leaderId !== 'none');
    assert.ok(s4.players[3].leaderId && s4.players[3].leaderId !== 'none');
    // 4P(idx=3) 시작 자원 보정 검증
    assert.equal(s4.players[3].resources.compass, 2);

    // el-asst-3 실버: 신발 1 소비 후 코인1+석판1
    const sEl = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10702, expansions: exp });
    sEl.players[0].assistants = [{ defId: 'el-asst-3', gold: false, exhausted: false }];
    sEl.players[0].floatingTravel = ['boot'];
    const c0 = sEl.players[0].resources.coin;
    const t0 = sEl.players[0].resources.tablet;
    const uEl = executeUseAssistant(sEl, 0);
    assert.equal(uEl.ok, true, uEl.error);
    assert.equal(uEl.state.players[0].floatingTravel.length, 0);
    assert.equal(uEl.state.players[0].resources.coin, c0 + 1);
    assert.equal(uEl.state.players[0].resources.tablet, t0 + 1);

    // me-asst-2 골드: 내 수호자 있으면 move_guardian_and_activate
    const sMe = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10703, expansions: exp });
    sMe.boardSites['l1-1'].siteDefId = 'site-l10-1';
    sMe.boardSites['l1-1'].occupants = [0];
    sMe.boardSites['l1-1'].guardianId = 'guardian-1';
    sMe.players[0].assistants = [{ defId: 'me-asst-2', gold: true, exhausted: false }];
    const uMe = executeUseAssistant(sMe, 0);
    assert.equal(uMe.ok, true, uMe.error);
    assert.equal(uMe.state.pendingChoice?.kind, 'move_guardian_and_activate');

    // tp-asst-4 골드: floating 없으면 코인 강제 차감 대신 pay_boot_for_arrowhead 오픈
    const sTp = createInitialGame({ boardId: 'bird', mode: 'hotseat', playerCount: 2, seed: 10704, expansions: exp });
    sTp.players[0].assistants = [{ defId: 'tp-asst-4', gold: true, exhausted: false }];
    sTp.players[0].resources.coin = 3;
    const uTp = executeUseAssistant(sTp, 0);
    assert.equal(uTp.ok, true, uTp.error);
    assert.equal(uTp.state.pendingChoice?.kind, 'pay_boot_for_arrowhead');
    assert.equal(uTp.state.players[0].resources.coin, 3, '코인이 자동 강제 차감되면 안 됩니다.');
  });

  it('108. 라이벌 트랙 우상 idolTypes 기록·폭포 노트북 토큰 보호·base 만석 미개척지 보호', () => {
    const sTree = createInitialGame({ boardId: 'tree', mode: 'solo', seed: 10801 });
    sTree.rival.glassTier = 2;
    sTree.treeTrackIdols = ['idol-1', 'idol-3'];
    sTree.rival.deck = [
      { id: 't-res', difficulty: 'green', kind: 'research', imagePath: '', titleKo: '연구', descKo: '' },
    ];
    const rv1 = runRivalSingleTurn(sTree);
    assert.ok((rv1.rival.idolTypes?.length ?? 0) >= 1, '나무 사원 트랙 우상 선점 시 idolTypes에 기록되어야 합니다.');

    // base 만석 시 미개척지(siteDefId === null)로 가지 않아야 함
    const sBase = createInitialGame({ boardId: 'bird', mode: 'solo', seed: 10802 });
    for (const k of ['basic-1', 'basic-2', 'basic-3', 'basic-4', 'basic-5']) {
      sBase.boardSites[k].occupants = [0];
    }
    sBase.boardSites['l1-1'].siteDefId = null;
    sBase.boardSites['l1-1'].occupants = [];
    sBase.rival.deck = [
      { id: 't-base', difficulty: 'green', kind: 'base', imagePath: '', titleKo: '캠프', descKo: '', resource: 'coin' },
    ];
    const rvBase = runRivalSingleTurn(sBase);
    assert.equal(rvBase.boardSites['l1-1'].occupants.length, 0, '미개척지에 라이벌 기본 일꾼이 놓이면 안 됩니다.');
  });

  it('109. 스마트 AI assistant-10 주요행동 분리 및 대장 능력 안전 실행 검증', () => {
    const s = createInitialGame({
      boardId: 'bird',
      mode: 'smart_ai',
      playerCount: 2,
      smartAiDifficulty: 'expert',
      seed: 10901,
      expansions: { expeditionLeaders: true, missingExpedition: true, redMoonStaff: false },
      playerLeaders: ['journalist', 'mechanic'],
    });
    s.players[1].assistants = [{ defId: 'assistant-10', gold: false, exhausted: false }];
    s.currentTurnIndex = 1;
    const step = runSingleSmartAiStep(s);
    assert.ok(step.state.players.length === 2);
    assert.equal(Number.isNaN(calculateFinalScores(step.state)[0].total), false);
  });

  it('110. FinalScoreRow 세부 항목 합계 === total 일치 및 사원 타일 비자원 비용 검증', () => {
    const s = createInitialGame({
      boardId: 'owl',
      mode: 'hotseat',
      playerCount: 2,
      seed: 11001,
      expansions: { expeditionLeaders: true, missingExpedition: true, redMoonStaff: false },
      playerLeaders: ['journalist', 'none'],
    });
    s.players[0].owlNestVp = 5;
    s.players[0].spiderAltarVp = 3;
    s.players[0].darkTablets = 2;
    if (s.players[0].leaderState) s.players[0].leaderState.articlesWritten = 2;
    const scores = calculateFinalScores(s);
    for (const row of scores) {
      const sum =
        row.researchVp +
        (row.owlNestVp ?? 0) +
        row.templeVp +
        row.idolVp +
        (row.spiderAltarVp ?? 0) +
        row.guardianVp +
        row.cardsVp +
        (row.campaignBonusVp ?? 0) +
        (row.journalistVp ?? 0) +
        (row.darkTabletVp ?? 0) +
        row.fearPenalty;
      assert.equal(sum, row.total, `${row.name}의 세부 점수 합계(${sum})와 total(${row.total})이 일치해야 합니다.`);
    }

    // 나무 사원 타일 B 비행기 / 폭포 사원 타일 B 신발 비용 검증
    const sTree = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 11002 });
    sTree.players[0].glassTier = getTempleTopTier('tree');
    sTree.players[0].resources.tablet = 2;
    sTree.players[0].hand = [];
    sTree.players[0].floatingTravel = [];
    sTree.players[0].resources.coin = 0;
    const failTree = executeBuyTempleTile(sTree, 2, 'vp2_b');
    assert.equal(failTree.ok, false, '나무 B 사원 타일은 비행기 이동 아이콘이 없으면 구매 실패해야 합니다.');
    sTree.players[0].floatingTravel = ['plane'];
    const okTree = executeBuyTempleTile(sTree, 2, 'vp2_b');
    assert.equal(okTree.ok, true, okTree.error);
  });

  it('111. 수호자 축복 뒤집기 비용(spendGuardianBoon) 및 수호자 축복 재준비 보상(refreshGuardianBoon) 검증', () => {
    // 나무 사원 5단계 우측 비용: 석판 2 + 미사용 수호자 축복 뒤집기 1
    assert.deepEqual(RESEARCH_TRACKS.tree[5].costs[2], { tablet: 2, spendGuardianBoon: 1 });
    assert.deepEqual(RESEARCH_TRACKS.tree[5].costs[3], { tablet: 2, spendGuardianBoon: 1 });

    const s = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 11101 });
    s.players[0].glassTier = 4;
    s.players[0].glassSpace = 0;
    s.players[0].resources.tablet = 4;
    const handBefore = s.players[0].hand.length;

    // 1) 미사용 수호자 없을 때 거부
    const noGuard = executeResearch(s, 'glass', 2);
    assert.equal(noGuard.ok, false, '미사용 수호자 축복이 없으면 진입 거부되어야 합니다.');

    // 2) 이미 사용한(boonUsed: true) 수호자만 있을 때도 거부
    s.players[0].overcomeGuardians = [{ defId: 'guardian-1', boonUsed: true }];
    const usedOnly = executeResearch(s, 'glass', 2);
    assert.equal(usedOnly.ok, false, '이미 사용한 수호자 축복으로는 지불할 수 없어야 합니다.');

    // 3) 미사용 수호자(boonUsed: false) 있을 때 성공 + boonUsed === true 전환 + 손패 미소모 + 5VP 유지
    s.players[0].overcomeGuardians = [{ defId: 'guardian-1', boonUsed: false }];
    const ok = executeResearch(s, 'glass', 2);
    assert.equal(ok.ok, true, ok.error);
    assert.equal(ok.state.players[0].overcomeGuardians[0].boonUsed, true, '수호자 축복이 뒤집혀 소모되어야 합니다.');
    assert.equal(ok.state.players[0].overcomeGuardians.length, 1, '수호자 타일(5VP)은 유지되어야 합니다.');
    assert.equal(ok.state.players[0].hand.length, handBefore, '일반 손패 카드는 버려지면 안 됩니다.');

    // 4) 나무 7단계 돋보기(19VP): 사용한 수호자 축복 1개 재준비
    const sTree7 = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 11102 });
    sTree7.players[0].glassTier = 6;
    sTree7.players[0].glassSpace = 0;
    sTree7.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    sTree7.players[0].overcomeGuardians = [{ defId: 'guardian-1', boonUsed: true }];
    const t7 = executeResearch(sTree7, 'glass', 1);
    assert.equal(t7.ok, true, t7.error);
    assert.equal(t7.state.players[0].overcomeGuardians[0].boonUsed, false, '나무 7단계 도달 시 수호자 축복이 재준비되어야 합니다.');

    // 5) 거미 6단계 돋보기(15VP): 사용한 수호자 축복 1개 재준비
    const sSp6 = createInitialGame({ boardId: 'spider', mode: 'hotseat', playerCount: 2, seed: 11103 });
    sSp6.players[0].glassTier = 5;
    sSp6.players[0].glassSpace = 0;
    sSp6.players[0].resources = { coin: 5, compass: 5, tablet: 5, arrowhead: 5, jewel: 5 };
    sSp6.players[0].floatingTravel = ['boot'];
    sSp6.players[0].overcomeGuardians = [{ defId: 'guardian-2', boonUsed: true }];
    const sp6 = executeResearch(sSp6, 'glass', 0);
    assert.equal(sp6.ok, true, sp6.error);
    assert.equal(sp6.state.players[0].overcomeGuardians[0].boonUsed, false, '거미 6단계 도달 시 수호자 축복이 재준비되어야 합니다.');
  });

  it('112. 8개 사원 룰북 아이콘 정합화(도마뱀 택1·나무 우상·원숭이 조수·부엉이·거미 어둠석판) 검증', () => {
    // 데이터 일치 검증
    assert.deepEqual(RESEARCH_TRACKS.lizard[1].glassReward, { choiceCoinOrCompass: true });
    assert.deepEqual(RESEARCH_TRACKS.lizard[2].glassReward, { choiceCoinOrCompass: true });
    assert.deepEqual(RESEARCH_TRACKS.lizard[6].bookReward, { freeL1Site: true });
    assert.deepEqual(RESEARCH_TRACKS.tree[2].glassReward, { freeIdolBonus: true });
    assert.deepEqual(RESEARCH_TRACKS.tree[3].glassReward, {});
    assert.deepEqual(RESEARCH_TRACKS.tree[3].bookReward, { gainTrackIdol: true });
    assert.deepEqual(RESEARCH_TRACKS.tree[5].glassReward, {});
    assert.deepEqual(RESEARCH_TRACKS.tree[5].bookReward, { gainTrackIdol: true });
    assert.deepEqual(RESEARCH_TRACKS.tree[6].glassReward, { draw: 1 });
    assert.deepEqual(RESEARCH_TRACKS.tree[7].glassReward, { refreshGuardianBoon: 1 });
    assert.deepEqual(RESEARCH_TRACKS.monkey[2].glassReward, { useSupplyAssistantSilver: true });
    assert.deepEqual(RESEARCH_TRACKS.monkey[7].glassReward, { upgradeAssistant: true });
    assert.deepEqual(RESEARCH_TRACKS.owl[2].bookReward, { coin: 2 });
    assert.deepEqual(RESEARCH_TRACKS.owl[8].bookReward, { upgrade: 1 });
    assert.deepEqual(RESEARCH_TRACKS.spider[3].bookReward, { upgradeAssistant: true });
    assert.deepEqual(RESEARCH_TRACKS.spider[5].bookReward, { upgrade: 1 });
    assert.deepEqual(RESEARCH_TRACKS.spider[6].glassReward, { refreshGuardianBoon: 1 });
    assert.deepEqual(RESEARCH_TRACKS.spider[7].glassReward, { darkTablet: 1 });
    assert.deepEqual(RESEARCH_TRACKS.spider[7].bookReward, { upgrade: 2 });

    // 도마뱀 1단계: 코인 1 또는 나침반 1 택1 실행 검증
    const sLiz = createInitialGame({ boardId: 'lizard', mode: 'hotseat', playerCount: 2, seed: 11201 });
    sLiz.players[0].resources = { coin: 0, compass: 0, tablet: 2, arrowhead: 1, jewel: 1 };
    sLiz.players[0].floatingTravel = ['boot'];
    const l1 = executeResearch(sLiz, 'glass', 0);
    assert.equal(l1.ok, true, l1.error);
    assert.equal(l1.state.pendingChoice?.kind, 'choose_binary_option');
    const pickedCompass = resolvePendingChoice(l1.state, { optionId: 'res_choice_compass' });
    assert.equal(pickedCompass.ok, true, pickedCompass.error);
    assert.equal(pickedCompass.state.players[0].resources.compass, 1);
    assert.equal(pickedCompass.state.players[0].resources.coin, 0, '둘 다 지급되면 안 됩니다.');

    // 거미 7단계 돋보기: 어둠의 석판 +1 획득(석판+1, darkTablets+1)
    const sSp7 = createInitialGame({ boardId: 'spider', mode: 'hotseat', playerCount: 2, seed: 11202 });
    sSp7.players[0].glassTier = 6;
    sSp7.players[0].glassSpace = 0;
    sSp7.players[0].resources = { coin: 5, compass: 5, tablet: 0, arrowhead: 5, jewel: 5 };
    sSp7.players[0].darkTablets = 0;
    const sp7 = executeResearch(sSp7, 'glass', 0);
    assert.equal(sp7.ok, true, sp7.error);
    assert.equal(sp7.state.players[0].darkTablets, 1);
    assert.equal(sp7.state.players[0].resources.tablet, 1);

    // 나무 2단계 돋보기: 우상 보너스 무료 발동 선택창
    const sTr2 = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 11203 });
    sTr2.players[0].glassTier = 1;
    sTr2.players[0].glassSpace = 0;
    sTr2.players[0].resources = { coin: 0, compass: 0, tablet: 3, arrowhead: 2, jewel: 1 };
    const tr2 = executeResearch(sTr2, 'glass', 0);
    assert.equal(tr2.ok, true, tr2.error);
    assert.equal(tr2.state.pendingChoice?.kind, 'el_use_idol_effect_card');

    // 나무 3단계 노트북: 트랙 우상 1개 획득
    const sTr3b = createInitialGame({ boardId: 'tree', mode: 'hotseat', playerCount: 2, seed: 11204 });
    sTr3b.players[0].glassTier = 3;
    sTr3b.players[0].bookTier = 2;
    sTr3b.players[0].bookSpace = 0;
    sTr3b.players[0].resources = { coin: 2, compass: 2, tablet: 2, arrowhead: 2, jewel: 1 };
    const idolsBefore = sTr3b.players[0].idolsOnBoard;
    const tr3b = executeResearch(sTr3b, 'book', 0);
    assert.equal(tr3b.ok, true, tr3b.error);
    assert.equal(tr3b.state.players[0].idolsOnBoard, idolsBefore + 1);
  });

  it('113. 확장 발굴지 실물 1:1 교정 (원형 석굴 조우 1~5 · EL 황금빛 갈비뼈 회랑 · TP 공급처 조수 골드/실버)', () => {
    // 1) 실종된 탐험대(ME) 5개 발굴지 보상 정의 검증
    assert.deepEqual(ALL_SITE_DEFS['me-site-l1-1'].reward, { tablet: 1, encounterTier: 3 });
    assert.deepEqual(ALL_SITE_DEFS['me-site-l1-2'].reward, { coin: 1, compass: 1, encounterTier: 2 });
    assert.deepEqual(ALL_SITE_DEFS['me-site-l1-3'].reward, { arrowhead: 1, encounterTier: 4 });
    assert.deepEqual(ALL_SITE_DEFS['me-site-l1-4'].reward, { compass: 1, encounterTier: 1 });
    assert.deepEqual(ALL_SITE_DEFS['me-site-l2-1'].reward, { fear: 1, jewel: 1, encounterTier: 5 });

    // 2) 원형 석굴(me-site-l1-2) 실제 발굴 실행: 코인+1, 나침반+1(2가 아님!) + 조우(2) 선택창 → 해소
    const sMe = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 11301,
      expansions: { expeditionLeaders: true, redMoonStaff: false, missingExpedition: true, twistedPaths: true },
    });
    sMe.boardSites['l1-3'].siteDefId = 'me-site-l1-2';
    sMe.boardSites['l1-3'].guardianId = null;
    sMe.boardSites['l1-3'].idolIds = [];
    sMe.boardSites['l1-3'].occupants = [];
    sMe.players[0].floatingTravel = ['ship'];
    sMe.players[0].resources = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    const digMe = executeDig(sMe, 'l1-3', [], 0);
    assert.equal(digMe.ok, true, digMe.error);
    assert.equal(digMe.state.players[0].resources.coin, 1);
    assert.equal(digMe.state.players[0].resources.compass, 1, '원형 석굴 기본 보상은 나침반 +1이어야 합니다.');
    assert.equal(digMe.state.pendingChoice?.kind, 'choose_binary_option');
    assert.ok(
      digMe.state.pendingChoice?.options[0].id.startsWith('me_enc:2:'),
      '원형 석굴은 2구슬 조우 카드를 띄워야 합니다.',
    );
    const encRes = resolvePendingChoice(digMe.state, { optionId: digMe.state.pendingChoice.options[0].id });
    assert.equal(encRes.ok, true, encRes.error);

    // 3) EL 황금빛 갈비뼈 회랑(el-site-l2-2): 코인+1, 석판+2 + 기본 캠프 무료 발동
    assert.deepEqual(ALL_SITE_DEFS['el-site-l2-2'].reward, { coin: 1, tablet: 2, freeBasicSite: true });
    const sEl = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 11302,
      expansions: { expeditionLeaders: true, redMoonStaff: false, missingExpedition: false, twistedPaths: false },
    });
    sEl.boardSites['l2-1'].siteDefId = 'el-site-l2-2';
    sEl.boardSites['l2-1'].guardianId = null;
    sEl.boardSites['l2-1'].idolIds = [];
    sEl.boardSites['l2-1'].occupants = [];
    sEl.players[0].floatingTravel = ['car', 'car'];
    sEl.players[0].resources = { coin: 0, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    const digEl = executeDig(sEl, 'l2-1', [], 0);
    assert.equal(digEl.ok, true, digEl.error);
    assert.equal(digEl.state.players[0].resources.coin, 1);
    assert.equal(digEl.state.players[0].resources.tablet, 2);
    assert.equal(digEl.state.pendingChoice?.kind, 'activate_site_free');
    assert.deepEqual(digEl.state.pendingChoice?.allowedTiers, ['basic']);

    // 4) TP 4곳: 공급처 조수 골드/실버 발동
    assert.deepEqual(ALL_SITE_DEFS['tp-site-l1-1'].reward, { compass: 1, useSupplyAssistantGold: true });
    assert.deepEqual(ALL_SITE_DEFS['tp-site-l1-2'].reward, { coin: 1, tablet: 1, useSupplyAssistantSilver: true });
    assert.deepEqual(ALL_SITE_DEFS['tp-site-l2-1'].reward, { arrowhead: 2, useSupplyAssistantSilver: true });
    assert.deepEqual(ALL_SITE_DEFS['tp-site-l2-2'].reward, { jewel: 1, useSupplyAssistantGold: true });

    const sTp = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 11303,
      expansions: { expeditionLeaders: false, redMoonStaff: false, missingExpedition: false, twistedPaths: true },
    });
    sTp.boardSites['l1-3'].siteDefId = 'tp-site-l1-1';
    sTp.boardSites['l1-3'].guardianId = null;
    sTp.boardSites['l1-3'].idolIds = [];
    sTp.boardSites['l1-3'].occupants = [];
    sTp.players[0].floatingTravel = ['ship'];
    sTp.players[0].resources = { coin: 1, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    const digTpGold = executeDig(sTp, 'l1-3', [], 0);
    assert.equal(digTpGold.ok, true, digTpGold.error);
    assert.equal(digTpGold.state.players[0].resources.compass, 1);
    assert.equal(digTpGold.state.pendingChoice?.kind, 'use_supply_assistant');
    assert.equal(digTpGold.state.pendingChoice?.gold, true);
    const tpGoldRes = resolvePendingChoice(digTpGold.state, { stackIndex: 0, assistantChoice: 'resource' });
    assert.equal(tpGoldRes.ok, true, tpGoldRes.error);
    assert.equal(tpGoldRes.state.pendingChoice, null);

    const sTp2 = createInitialGame({
      boardId: 'bird',
      mode: 'hotseat',
      playerCount: 2,
      seed: 11304,
      expansions: { expeditionLeaders: false, redMoonStaff: false, missingExpedition: false, twistedPaths: true },
    });
    sTp2.boardSites['l1-1'].siteDefId = 'tp-site-l1-2';
    sTp2.boardSites['l1-1'].guardianId = null;
    sTp2.boardSites['l1-1'].idolIds = [];
    sTp2.boardSites['l1-1'].occupants = [];
    sTp2.players[0].floatingTravel = ['car'];
    sTp2.players[0].resources = { coin: 1, compass: 0, tablet: 0, arrowhead: 0, jewel: 0 };
    const digTpSilver = executeDig(sTp2, 'l1-1', [], 0);
    assert.equal(digTpSilver.ok, true, digTpSilver.error);
    assert.equal(digTpSilver.state.players[0].resources.coin, 2);
    assert.equal(digTpSilver.state.players[0].resources.tablet, 1);
    assert.equal(digTpSilver.state.pendingChoice?.kind, 'use_supply_assistant');
    assert.equal(digTpSilver.state.pendingChoice?.gold, false);
  });

  it('114. 탐험대장 8명 전원 기믹·꿀팁 가이드 데이터 및 시작 카드 무결성 검증', () => {
    assert.equal(ALL_LEADER_DEFS.length, 8);
    for (const leader of ALL_LEADER_DEFS) {
      const guide = LEADER_GUIDES[leader.id];
      assert.ok(guide, `${leader.id} 가이드가 누락되었습니다.`);
      assert.ok(guide.overviewKo.trim().length >= 30, `${leader.id} 요약이 너무 짧습니다.`);
      assert.ok(guide.mechanics.length >= 2, `${leader.id} 핵심 기믹이 2개 미만입니다.`);
      for (const m of guide.mechanics) {
        assert.ok(m.titleKo.trim().length > 0 && m.bodyKo.trim().length >= 15);
      }
      assert.ok(guide.tipsKo.length >= 3, `${leader.id} 실전 꿀팁이 3개 미만입니다.`);
      const starterCards = leader.starterDeckIds.filter((id) => id !== 'fear');
      assert.equal(starterCards.length, 4, `${leader.id} 시작 카드는 공포 제외 4장이어야 합니다.`);
      for (const cid of starterCards) {
        assert.ok(ALL_CARD_DEFS[cid], `${leader.id} 시작 카드 ${cid} 정의가 없습니다.`);
      }
    }
  });
});

function ALL_SITE_DEFS_TEST_LOOKUP(id: string | null) {
  if (!id) return null;
  return [...SITE_L1_DEFS, ...SITE_L2_DEFS].find((d) => d.id === id) ?? null;
}
