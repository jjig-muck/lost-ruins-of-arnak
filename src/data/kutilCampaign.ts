import type {
  ArnakGameState,
  KutilChapterId,
  ResourceBundle,
  ResourceKey,
  TempleBoardId,
} from '../types/arnak';
import { calculateRivalScore } from '../engine/rivalEngine';
import { ALL_CARD_DEFS } from './arnakCards';

export interface KutilStoryMarker {
  tier: number;
  titleKo: string;
  bodyKo: string;
  reward: ResourceBundle;
  rewardSummaryKo: string;
  rescueAssistant?: boolean;
}

export interface KutilAchievementDef {
  id: string;
  titleKo: string;
  descKo: string;
}

export interface KutilChapterDef {
  id: KutilChapterId;
  titleKo: string;
  subtitleKo: string;
  boardId: TempleBoardId;
  defaultDifficulty: number;
  introTitleKo: string;
  introBodyKo: string;
  outroTitleKo: string;
  outroBodyKo: string;
  specialRulesKo: string[];
  storyMarkers: KutilStoryMarker[];
  achievements: KutilAchievementDef[];
}

export const KUTIL_CHAPTER_LIST: KutilChapterId[] = [1, 2, 3, 4];

/** 공식 무료 솔로 캠페인 〈쿠틸 교수 수색〉 4챕터 정의 */
export const KUTIL_CHAPTERS: Record<KutilChapterId, KutilChapterDef> = {
  1: {
    id: 1,
    titleKo: '제1장: 사라진 탐험대',
    subtitleKo: '새 사원 · 야영지 추적',
    boardId: 'bird',
    defaultDifficulty: 2,
    introTitleKo: '제1장 — 버려진 캠프의 흔적',
    introBodyKo:
      '연락이 끊긴 쿠틸 교수를 찾아 아르낙 섬에 상륙했습니다. 하지만 야영지에는 거대한 발톱 자국과 흩어진 일지뿐입니다. 설상가상으로 옛 제자 앙투아네트 뒤프레의 라이벌 탐험대가 먼저 사원을 노리고 움직이기 시작했습니다.',
    outroTitleKo: '제1장 완료 — 숲 너머로 이어진 발자국',
    outroBodyKo:
      '새 사원 기록에서 생존자 한 명이 정글 깊숙한 뱀 사원 쪽으로 피신했다는 단서를 발견했습니다. 가장 유용한 도구 1장을 다음 탐험대로 챙겨가세요.',
    specialRulesKo: [
      '새 사원 보드와 공식 솔로 라이벌(권장 난이도 2)을 사용합니다.',
      '연구 트랙 돋보기 3단계·6단계에 스토리 마커가 배치되어 도달 시 보너스와 단서를 획득합니다.',
      '클리어 시 덱의 도구(또는 도구 덱 상위 3장) 중 1장을 다음 챕터로 계승합니다.',
    ],
    storyMarkers: [
      {
        tier: 3,
        titleKo: '찢어진 탐험 일지',
        bodyKo: '바위 틈에서 쿠틸 교수의 스케치 조각을 발견했습니다. 그의 일행은 단순한 유물 조사가 아니라 "생과 사의 샘"을 찾고 있었습니다.',
        reward: { compass: 1, tablet: 1 },
        rewardSummaryKo: '나침반 +1 · 석판 +1',
      },
      {
        tier: 6,
        titleKo: '옛 제자의 전보',
        bodyKo: '앙투아네트의 야영지 근처에서 암호 메모를 확보했습니다. 조종사가 아직 섬 어디선가 살아있다는 내용입니다.',
        reward: { draw: 1, coin: 2 },
        rewardSummaryKo: '카드 1드로우 · 코인 +2',
      },
    ],
    achievements: [
      { id: 'c1_win', titleKo: '라이벌 추월', descKo: '최종 점수에서 라이벌 AI보다 높은 점수 달성' },
      { id: 'c1_temple', titleKo: '새 사원 등정', descKo: '돋보기 토큰 8단계(사원 정상) 도달' },
      { id: 'c1_guardians', titleKo: '맹수 조련사', descKo: '수호자 2마리 이상 극복' },
    ],
  },
  2: {
    id: 2,
    titleKo: '제2장: 생존자',
    subtitleKo: '뱀 사원 · 보급품과 조종사 구출',
    boardId: 'snake',
    defaultDifficulty: 3,
    introTitleKo: '제2장 — 정글에 남겨진 조종사',
    introBodyKo:
      '추락한 비행기 주변을 수색하자, I단계 지역 곳곳에 흩어진 탐험대 보급품들이 눈에 띕니다. 하지만 라이벌이 이미 뱀 사원의 귀중한 11점 타일을 선점했습니다. 서둘러 연구를 진행해 생존 조종사를 구출하세요!',
    outroTitleKo: '제2장 완료 — 지하 터널의 위치',
    outroBodyKo:
      '무사히 구출한 조종사가 지하로 내려가는 비밀 통로를 가리켰습니다. "교수님은 공포의 터널 너머 조수의 사원으로 가셨습니다." 구출한 조수는 3~4챕터에서 함께 행동합니다.',
    specialRulesKo: [
      '시작 시 여분의 상자 우상 1개를 보유하고 시작합니다(뱀 사원 4단계 조종사 구출 비용으로 사용 가능).',
      'I단계 미개척지 8곳에 우상 대신 앞면 도구 카드가 배치됩니다. 개척 시 무료로 덱 맨 아래에 획득합니다.',
      '11점 사원 승점 타일 1개를 라이벌이 게임 시작부터 선점합니다(+11 VP 반영).',
      '돋보기 4단계 스토리 마커에서 조종사 1명(트랙 구출 조수 우선, 없으면 공급처)을 무료 구출하며 최대 조수 한도가 3명으로 늘어나고 3~4챕터에 영구 계승됩니다.',
    ],
    storyMarkers: [
      {
        tier: 2,
        titleKo: '비상 식량 상자',
        bodyKo: '넝쿨 아래 묻혀 있던 비상 자금을 회수했습니다.',
        reward: { coin: 2 },
        rewardSummaryKo: '코인 +2',
      },
      {
        tier: 4,
        titleKo: '생존자 구출!',
        bodyKo: '부상당한 탐험대 조종사를 구출했습니다! 이제 최대 3명의 조수를 함께 운용할 수 있으며, 이 조수는 다음 챕터에도 동행합니다.',
        reward: {},
        rewardSummaryKo: '조수 1명 무료 구출 (트랙 구출 조수 우선, 없으면 공급처 · 최대 조수 3명 · 영구 계승)',
        rescueAssistant: true,
      },
      {
        tier: 6,
        titleKo: '고대 나침반 기록',
        bodyKo: '조종사가 복원한 지도가 정글의 숨은 지름길을 밝혀줍니다.',
        reward: { compass: 2 },
        rewardSummaryKo: '나침반 +2',
      },
      {
        tier: 8,
        titleKo: '뱀 사원의 성물',
        bodyKo: '사원 정상에서 붉은 보석을 발견했습니다. 이제 지하 터널의 입구가 보입니다.',
        reward: { jewel: 1 },
        rewardSummaryKo: '보석 +1',
      },
    ],
    achievements: [
      { id: 'c2_win', titleKo: '라이벌 추월', descKo: '최종 점수에서 라이벌 AI보다 높은 점수 달성' },
      { id: 'c2_rescue', titleKo: '조종사 구출', descKo: '연구 돋보기 4단계 도달해 생존자 구출 완료' },
      { id: 'c2_items', titleKo: '보급품 회수', descKo: 'I단계 보급 발굴지 2곳 이상 개척' },
    ],
  },
  3: {
    id: 3,
    titleKo: '제3장: 공포의 터널',
    subtitleKo: '새 사원 · 3연속 수호자 관문',
    boardId: 'bird',
    defaultDifficulty: 4,
    introTitleKo: '제3장 — 어둠 속 3개의 관문',
    introBodyKo:
      '해안 절벽으로 이어지는 지하 터널에 발을 들였습니다. 칠흑 같은 어둠 속에서 세 마리의 수호자가 차례로 길을 가로막고 있습니다. 3라운드가 끝날 때까지 첫 관문을 열지 못하면 깊은 공포가 탐험대를 덮칩니다!',
    outroTitleKo: '제3장 완료 — 들려오는 파도 소리',
    outroBodyKo:
      '수호자들의 저항을 뚫고 터널을 지나자, 거대한 해안 동굴 너머로 조수의 사원이 모습을 드러냅니다. 마지막 결전이 다가왔습니다.',
    specialRulesKo: [
      '2장에서 구출한 조수를 시작부터 보유하며, 최대 조수 한도가 3명으로 늘어납니다.',
      '상단 [캠프·브리핑] 버튼에서 공포의 터널 3연속 수호자에 순서대로 도전할 수 있습니다(주요 행동 1회 소비).',
      '관문 돌파 보상: 1관문 나침반+2 · 2관문 보석+1 · 3관문 추방1 & 보너스 +8 VP.',
      '3라운드 종료 시 1관문을 아직 돌파하지 못했다면 공포 카드 1장을 받습니다.',
    ],
    storyMarkers: [
      {
        tier: 4,
        titleKo: '고대 석문 해석',
        bodyKo: '터널 벽면의 문자를 해독해 수호자를 약화시킬 단서를 얻었습니다.',
        reward: { tablet: 2 },
        rewardSummaryKo: '석판 +2',
      },
    ],
    achievements: [
      { id: 'c3_win', titleKo: '라이벌 추월', descKo: '최종 점수에서 라이벌 AI보다 높은 점수 달성' },
      { id: 'c3_tunnel', titleKo: '터널 정복자', descKo: '공포의 터널 3관문 수호자 모두 돌파' },
      { id: 'c3_clean', titleKo: '냉철한 탐험대', descKo: '게임 종료 시 덱 내 공포 카드 2장 이하 유지' },
    ],
  },
  4: {
    id: 4,
    titleKo: '제4장: 조수의 사원',
    subtitleKo: '뱀 사원 · 밀물 침수와 최종 구출',
    boardId: 'snake',
    defaultDifficulty: 5,
    introTitleKo: '제4장 — 차오르는 바닷물',
    introBodyKo:
      '쿠틸 교수의 발자국은 해안 사원 안으로 이어져 있지만, 나오는 흔적은 없습니다. 라운드가 지날수록 밀물이 차올라 해안 캠프와 연구 트랙 아래쪽이 잠겨버립니다! 파도가 덮치기 전에 정상에 도달해 교수님을 구출하세요.',
    outroTitleKo: '캠페인 완주 — 쿠틸 교수 구출 성공!',
    outroBodyKo:
      '사원 정상에서 무사히 살아있던 쿠틸 교수와 재회했습니다! 교수님은 아르낙의 비밀이 담긴 일지를 건네며 탐험대의 용기에 깊이 감사했습니다. 모든 챕터를 완주하셨습니다!',
    specialRulesKo: [
      '연구 트랙에 보너스 토큰이 배치되지 않습니다.',
      '매 라운드 시작 시 밀물 수위(Lv.0 → Lv.4)가 상승합니다.',
      '침수된 연구 단계(단계 ≤ 수위 × 2)에 진입할 때 나침반 +1을 추가로 지불해야 합니다.',
      '수위 Lv.2 이상: basic-1, basic-2 침수(이동 비용 신발→배) / Lv.3 이상: basic-3까지 침수(배).',
      '돋보기 8단계 사원 정상 도달 시 쿠틸 교수 구출 보너스 +10 VP를 획득합니다!',
    ],
    storyMarkers: [
      {
        tier: 8,
        titleKo: '쿠틸 교수와 극적 재회!',
        bodyKo: '차오르는 바닷물을 뚫고 사원 정상에 도달했습니다. 교수님은 무사합니다! 구출 보너스 +10 VP가 추가됩니다.',
        reward: {},
        rewardSummaryKo: '최종 점수 +10 VP 보너스',
      },
    ],
    achievements: [
      { id: 'c4_win', titleKo: '라이벌 추월', descKo: '최종 점수에서 라이벌 AI보다 높은 점수 달성' },
      { id: 'c4_rescue_kutil', titleKo: '교수 구출', descKo: '돋보기 8단계(사원 정상) 도달' },
      { id: 'c4_temple_tile', titleKo: '사원의 영광', descKo: '사원 승점 타일 1개 이상 획득' },
    ],
  },
};

/** 4챕터 밀물 수위에 따라 침수되는 기본 캠프 슬롯 목록 (이동 비용 신발 -> 배) */
export function getFloodedBasicSlots(floodLevel: number): string[] {
  if (floodLevel >= 3) return ['basic-1', 'basic-2', 'basic-3'];
  if (floodLevel >= 2) return ['basic-1', 'basic-2'];
  return [];
}

/** 4챕터 밀물 수위에 따라 침수되는 연구 트랙 단계 여부 (진입 시 나침반 +1 추가) */
export function isResearchTierFlooded(tier: number, floodLevel: number): boolean {
  if (floodLevel <= 0 || tier <= 0) return false;
  return tier <= floodLevel * 2;
}

/** 연구 단계의 실제 지불 비용 계산 (4챕터 침수 시 나침반 +1 반영) */
export function getEffectiveResearchCost(
  state: ArnakGameState,
  nextTier: number,
  baseCost: Partial<Record<ResourceKey, number>> & { idol?: number },
): Partial<Record<ResourceKey, number>> & { idol?: number } {
  const floodLevel =
    state.mode === 'campaign' &&
    (state.campaign?.series ?? 'kutil') === 'kutil' &&
    state.campaign?.chapterId === 4
      ? state.campaign.floodLevel
      : 0;
  if (!isResearchTierFlooded(nextTier, floodLevel) || baseCost.idol) {
    return baseCost;
  }
  return {
    ...baseCost,
    compass: (baseCost.compass ?? 0) + 1,
  };
}

/** 현재 게임 상태 기준 캠페인 업적 달성 현황 평가 */
export function evaluateCampaignAchievements(
  state: ArnakGameState,
): Array<{ id: string; titleKo: string; descKo: string; done: boolean }> {
  if (state.mode !== 'campaign' || !state.campaign) return [];
  const ch = KUTIL_CHAPTERS[state.campaign.chapterId];
  const p = state.players[0];
  if (!p) return [];

  const rivalScore = calculateRivalScore(state).total;
  const playerTotal = computePlayerPreviewTotal(state);
  const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
  const fearCount = allCards.filter((c) => ALL_CARD_DEFS[c.defId]?.kind === 'fear').length;

  return ch.achievements.map((a) => {
    let done = false;
    switch (a.id) {
      case 'c1_win':
      case 'c2_win':
      case 'c3_win':
      case 'c4_win':
        done = playerTotal > rivalScore;
        break;
      case 'c1_temple':
      case 'c4_rescue_kutil':
        done = p.glassTier >= 8;
        break;
      case 'c1_guardians':
        done = p.overcomeGuardians.length >= 2;
        break;
      case 'c2_rescue':
        done = Boolean(state.campaign?.rescuedAssistantDefId || state.campaign?.triggeredStoryTiers.includes(4));
        break;
      case 'c2_items':
        done = (state.campaign?.supplyItemsCollected ?? 0) >= 2;
        break;
      case 'c3_tunnel':
        done =
          (state.campaign?.tunnelGuardians.length ?? 0) === 3 &&
          state.campaign!.tunnelGuardians.every((t) => t.cleared);
        break;
      case 'c3_clean':
        done = fearCount <= 2;
        break;
      case 'c4_temple_tile':
        done = p.templeTiles.length >= 1;
        break;
    }
    return { ...a, done };
  });
}

function computePlayerPreviewTotal(state: ArnakGameState): number {
  const p = state.players[0];
  if (!p) return 0;
  const topTier =
    state.boardId === 'monkey' || state.boardId === 'waterfall' || state.boardId === 'owl' ? 9 : 8;
  const reachMap: Record<string, readonly number[]> = {
    bird: [23, 21, 20, 19],
    snake: [23, 21, 20, 19],
    monkey: [23, 21, 20, 19],
    lizard: [28, 26, 25, 24],
    tree: [27, 25, 24, 23],
    waterfall: [20, 18, 17, 16],
    owl: [25, 25, 25, 25],
    spider: [31, 29, 28, 27],
  };
  const reachVp =
    p.glassTier >= topTier && p.templeReachOrder !== null
      ? (reachMap[state.boardId] ?? [23, 21, 20, 19])[p.templeReachOrder] ?? 19
      : 0;
  const templeVp = p.templeTiles.reduce((s, t) => s + t.vp, 0);
  const idolVp =
    p.idolsOnBoard * 3 +
    (p.idolBonusVp ?? 0) +
    p.idolSlotsUsed.reduce((s, used, idx) => s + (used ? 0 : idx + 1), 0);
  const guardianVp = p.overcomeGuardians.length * 5;
  const owlNestVp = p.owlNestVp ?? 0;
  const spiderAltarVp = p.spiderAltarVp ?? 0;
  const journalistVp =
    p.leaderId === 'journalist'
      ? Math.min(4, p.leaderState?.articlesWritten ?? 0) * 2
      : 0;
  const darkTabletVp = -(p.darkTablets ?? 0);
  const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
  let cardsVp = 0;
  for (const c of allCards) {
    cardsVp += ALL_CARD_DEFS[c.defId]?.vp ?? 0;
  }
  const campaignVp = state.campaign?.campaignBonusVp ?? 0;
  const glassTable: Record<string, number[]> = {
    bird: [0, 1, 2, 4, 6, 9, 12, 16, 23],
    snake: [0, 1, 2, 3, 4, 5, 10, 15, 23],
    monkey: [0, 1, 3, 4, 4, 5, 8, 9, 15, 23],
    lizard: [0, 1, 2, 3, 4, 8, 12, 20, 28],
    tree: [0, 1, 3, 6, 9, 12, 15, 19, 27],
    waterfall: [0, 1, 3, 3, 5, 5, 8, 10, 13, 20],
    owl: [0, 1, 2, 3, 4, 8, 11, 16, 20, 25],
    spider: [0, 1, 3, 5, 8, 12, 15, 20, 31],
  };
  const bookTable: Record<string, number[]> = {
    bird: [0, 0, 1, 2, 4, 6, 8, 10],
    snake: [0, 0, 3, 4, 5, 8, 12, 15],
    monkey: [0, 0, 0, 1, 2, 4, 7, 9, 16],
    lizard: [0, 0, 1, 3, 3, 7, 10, 13],
    tree: [0, 0, 1, 3, 5, 6, 10, 13],
    waterfall: [0, 0, 3, 5, 7, 9, 11, 14, 18],
    owl: [0, 0, 1, 1, 2, 7, 9, 12, 16],
    spider: [0, 0, 3, 4, 8, 11, 17, 22],
  };
  const gArr = glassTable[state.boardId] ?? glassTable.bird;
  const bArr = bookTable[state.boardId] ?? bookTable.bird;
  const glassVp = p.glassTier >= topTier ? reachVp : gArr[p.glassTier] ?? 0;
  const bookVp = bArr[p.bookTier] ?? 0;
  return (
    glassVp +
    bookVp +
    templeVp +
    idolVp +
    guardianVp +
    owlNestVp +
    spiderAltarVp +
    journalistVp +
    darkTabletVp +
    cardsVp +
    campaignVp
  );
}
