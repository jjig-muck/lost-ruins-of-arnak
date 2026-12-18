import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateFinalScores,
  cloneArnakState,
  createInitialGame,
  executeBuyCard,
  executeBuyTempleTile,
  executeDig,
  executeDiscover,
  executeEndTurn,
  executeOvercomeGuardian,
  executePass,
  executePlaceIdolBonus,
  executePlayCard,
  executeResearch,
  executeUseGuardianBoon,
  getActivePlayer,
  resolvePendingChoice,
  solveTravelPayment,
} from '../src/engine/arnakEngine';
import { runRivalSingleTurn } from '../src/engine/rivalEngine';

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
    assert.equal(solo.rival.deck.length, 10);
    assert.equal(solo.rival.deck.filter((t) => t.difficulty === 'red').length, 3);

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
    assert.equal(site.idolId, null);
    assert.equal(disc.state.players[0].idolsOnBoard, 1);
    assert.equal(disc.state.players[0].workersAvailable, 1);
  });

  it('6. 수호자를 극복하면 +5 VP 대상 목록에 오르고 1회 ⚡축복을 발동할 수 있다', () => {
    let s = createInitialGame({ seed: 606 });
    s.boardSites['l1-1'].siteDefId = 'site-l6-1';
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
    assert.equal(next.rival.deck.length, 10);
    assert.equal(next.rival.revealed.length, 0);
    assert.notEqual(next.market[0]?.uid, oldSlot0);
    assert.notEqual(next.market[1]?.uid, oldSlot1);
    assert.equal(next.exilePile.some((c) => c.uid === oldSlot0), true);
  });

  it('12. 라이벌 단일 턴 및 5라운드 종료 시 최종 점수가 정상 산출된다', () => {
    let s = createInitialGame({ mode: 'solo', difficulty: 4, seed: 1212 });
    s = runRivalSingleTurn(s);
    assert.equal(s.rival.revealed.length, 1);

    for (let r = 1; r <= 5; r += 1) {
      if (s.phase !== 'playing') break;
      s = executePass(s).state;
    }
    assert.equal(s.phase, 'game_over');
    const finalScores = calculateFinalScores(s);
    assert.equal(finalScores.length, 2);
    assert.ok(finalScores.every((x) => typeof x.total === 'number'));
  });
});
