import type {
  ArnakGameState,
  CampaignProgress,
  MeChapterId,
  ResourceBundle,
  TempleBoardId,
} from '../types/arnak';

export interface MeStoryMarkerDef {
  tier: number;
  titleKo: string;
  bodyKo: string;
  rewardSummaryKo: string;
  reward: ResourceBundle;
}

export interface MeAchievementDef {
  id: string;
  titleKo: string;
  descKo: string;
}

export interface MeChapterDef {
  id: MeChapterId;
  titleKo: string;
  subtitleKo: string;
  boardId: TempleBoardId;
  introTitleKo: string;
  introBodyKo: string;
  outroTitleKo: string;
  outroBodyKo: string;
  storyMarkers: MeStoryMarkerDef[];
  achievements: MeAchievementDef[];
}

export const ME_CHAPTER_LIST: MeChapterId[] = [1, 2, 3, 4, 5, 6];

/** 〈실종된 탐험대〉 본편 6챕터 스토리 캠페인 정의 */
export const ME_CHAPTERS: Record<MeChapterId, MeChapterDef> = {
  1: {
    id: 1,
    titleKo: '제1장: 출발의 항구',
    subtitleKo: '새 사원 · 단서 수집',
    boardId: 'bird',
    introTitleKo: '제1장 — 실종된 쿠틸 교수의 편지',
    introBodyKo: '항구에서 발견된 오래된 수첩은 새 사원 너머 미지의 섬을 가리킵니다. 첫 탐사대를 꾸려 흔적을 추적하세요.',
    outroTitleKo: '제1장 완료 — 강 상류로의 출발',
    outroBodyKo: '항구의 기록관에게서 정글 지도를 확보했습니다. 다음은 뱀 사원 깊은 곳으로 향합니다.',
    storyMarkers: [
      {
        tier: 3,
        titleKo: '부두의 비밀 창고',
        bodyKo: '배에 실렸던 미개봉 보급 상자를 발견했습니다.',
        rewardSummaryKo: '코인 +2 · 나침반 +1',
        reward: { coin: 2, compass: 1 },
      },
      {
        tier: 6,
        titleKo: '낡은 항해 일지',
        bodyKo: '교수의 항로 기록을 해독했습니다.',
        rewardSummaryKo: '석판 +2 · 카드 1드로우',
        reward: { tablet: 2, draw: 1 },
      },
    ],
    achievements: [
      { id: 'me1_win', titleKo: '항구 선두', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me1_tier4', titleKo: '단서 추적', descKo: '연구 돋보기 4단계 이상 도달' },
      { id: 'me1_item', titleKo: '철저한 보급', descKo: '도구 또는 유물 4장 이상 보유' },
    ],
  },
  2: {
    id: 2,
    titleKo: '제2장: 정글의 야영지',
    subtitleKo: '뱀 사원 · 생존자 합류',
    boardId: 'snake',
    introTitleKo: '제2장 — 무너진 야영지',
    introBodyKo: '정글 깊숙이 버려진 텐트 주변에 수호자들이 어슬렁거립니다. 야영지 흔적을 수습해 뱀 사원을 돌파하세요.',
    outroTitleKo: '제2장 완료 — 거대한 고목의 그림자',
    outroBodyKo: '정글 너머로 하늘을 찌르는 거대한 나무 사원의 실루엣이 드러납니다.',
    storyMarkers: [
      {
        tier: 3,
        titleKo: '버려진 사진 필름',
        bodyKo: '교수가 남긴 현상 필름에서 나무 사원 입구를 찾았습니다.',
        rewardSummaryKo: '나침반 +2 · 카드 1추방',
        reward: { compass: 2, exile: 1 },
      },
      {
        tier: 6,
        titleKo: '부족의 길잡이',
        bodyKo: '원주민 안내인이 지름길을 알려주었습니다.',
        rewardSummaryKo: '화살촉 +1 · 보석 +1',
        reward: { arrowhead: 1, jewel: 1 },
      },
    ],
    achievements: [
      { id: 'me2_win', titleKo: '야영지 돌파', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me2_guard', titleKo: '수호자 제압', descKo: '수호자 1마리 이상 극복' },
      { id: 'me2_idol', titleKo: '성물 수집가', descKo: '우상 2개 이상 확보' },
    ],
  },
  3: {
    id: 3,
    titleKo: '제3장: 거대한 나무 사원',
    subtitleKo: '나무 사원 · 우상 제단',
    boardId: 'tree',
    introTitleKo: '제3장 — 뿌리 아래의 동굴',
    introBodyKo: '나무 사원 내부의 4개 우상 제단을 조사해 쿠틸 교수의 행방을 밝혀내세요.',
    outroTitleKo: '제3장 완료 — 폭포 소리를 따라',
    outroBodyKo: '제단 뒤편 비밀 통로에서 거센 물소리가 울려 퍼집니다.',
    storyMarkers: [
      {
        tier: 3,
        titleKo: '붉은 동굴의 비문',
        bodyKo: '제단에 새겨진 문양이 폭포 사원의 좌표를 알려줍니다.',
        rewardSummaryKo: '석판 +2 · 코인 +1',
        reward: { tablet: 2, coin: 1 },
      },
      {
        tier: 6,
        titleKo: '고대 수목의 축복',
        bodyKo: '거목의 수액을 모아 탐사 장비를 정비했습니다.',
        rewardSummaryKo: '카드 1드로우 · 보석 +1',
        reward: { draw: 1, jewel: 1 },
      },
    ],
    achievements: [
      { id: 'me3_win', titleKo: '수목 정복', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me3_top', titleKo: '거목 등정', descKo: '나무 사원 정상 도달' },
      { id: 'me3_temple', titleKo: '사원의 인정', descKo: '사원 승점 타일 1개 이상 확보' },
    ],
  },
  4: {
    id: 4,
    titleKo: '제4장: 안개 낀 폭포',
    subtitleKo: '폭포 사원 · 9단계 탐사',
    boardId: 'waterfall',
    introTitleKo: '제4장 — 물보라 속 숨겨진 유적',
    introBodyKo: '9단계에 달하는 험준한 폭포 절벽을 오르며 물줄기 뒤에 숨은 I단계 유적지를 확인하세요.',
    outroTitleKo: '제4장 완료 — 고대의 관문',
    outroBodyKo: '폭포 정상에서 마지막 단서를 찾았습니다. 이제 최후의 시련이 기다립니다.',
    storyMarkers: [
      {
        tier: 5,
        titleKo: '폭포 뒤 비밀 방',
        bodyKo: '교수의 캠프 장비를 회수했습니다.',
        rewardSummaryKo: '나침반 +2 · 화살촉 +1',
        reward: { compass: 2, arrowhead: 1 },
      },
      {
        tier: 8,
        titleKo: '절벽 위의 신호탄',
        bodyKo: '멀리서 구조 요청 신호탄이 솟아오릅니다!',
        rewardSummaryKo: '석판 +1 · 보석 +1',
        reward: { tablet: 1, jewel: 1 },
      },
    ],
    achievements: [
      { id: 'me4_win', titleKo: '폭포 돌파', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me4_tier5', titleKo: '유적지 도달', descKo: '폭포 사원 돋보기 5단계 이상 도달' },
      { id: 'me4_book4', titleKo: '절벽 기록관', descKo: '노트북 4단계 이상 도달' },
    ],
  },
  5: {
    id: 5,
    titleKo: '제5장: 고대의 시련',
    subtitleKo: '나무 사원 · 심화 탐사',
    boardId: 'tree',
    introTitleKo: '제5장 — 깊은 어둠의 시험',
    introBodyKo: '실종된 탐험대의 행적이 점점 뚜렷해집니다. 제한된 자원 속에서 수호자와 경쟁자를 따돌리세요.',
    outroTitleKo: '제5장 완료 — 마지막 여정',
    outroBodyKo: '모든 준비가 끝났습니다. 쿠틸 교수를 구출하기 위한 최종 작전을 개시합니다.',
    storyMarkers: [
      {
        tier: 4,
        titleKo: '수수께끼의 석판',
        bodyKo: '최후의 구출 경로를 여는 문장을 해독했습니다.',
        rewardSummaryKo: '카드 1드로우 · 코인 +2',
        reward: { draw: 1, coin: 2 },
      },
      {
        tier: 7,
        titleKo: '탐험대의 맹세',
        bodyKo: '결속을 다진 탐사대가 마지막 성문 앞에 섭니다.',
        rewardSummaryKo: '화살촉 +2 · 나침반 +1',
        reward: { arrowhead: 2, compass: 1 },
      },
    ],
    achievements: [
      { id: 'me5_win', titleKo: '시련 통과', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me5_guard2', titleKo: '백전노장', descKo: '수호자 2마리 이상 극복' },
      { id: 'me5_clean', titleKo: '불굴의 의지', descKo: '공포 카드 2장 이하 유지' },
    ],
  },
  6: {
    id: 6,
    titleKo: '제6장: 실종된 탐험대 구출',
    subtitleKo: '폭포 사원 · 최종 결전',
    boardId: 'waterfall',
    introTitleKo: '제6장 — 최후의 구출 작전',
    introBodyKo: '폭포 사원 최정상에 고립된 쿠틸 교수와 대원들을 구출하세요! 정상 도달 시 캠페인 완주 보너스 +10 VP를 획득합니다.',
    outroTitleKo: '캠페인 대완주 — 실종된 탐험대 귀환!',
    outroBodyKo: '마침내 쿠틸 교수와 모든 대원들을 무사히 구출했습니다. 아르낙의 전설이 여러분의 이름으로 기록됩니다!',
    storyMarkers: [
      {
        tier: 5,
        titleKo: '대원들과의 조우',
        bodyKo: '지쳐 쓰러진 대원들을 발견해 응급 처치를 마쳤습니다.',
        rewardSummaryKo: '나침반 +2 · 카드 1드로우',
        reward: { compass: 2, draw: 1 },
      },
      {
        tier: 9,
        titleKo: '쿠틸 교수 구출 성공!',
        bodyKo: '정상에서 쿠틸 교수를 무사히 만났습니다! (+10 VP)',
        rewardSummaryKo: '보너스 +10 VP',
        reward: { jewel: 1 },
      },
    ],
    achievements: [
      { id: 'me6_win', titleKo: '최종 승리', descKo: '라이벌보다 높은 최종 점수 달성' },
      { id: 'me6_rescue', titleKo: '전설의 구출', descKo: '폭포 사원 9단계 정상 도달' },
      { id: 'me6_temple', titleKo: '사원의 영웅', descKo: '사원 승점 타일 2개 이상 획득' },
    ],
  },
};

export function createInitialMeRecords(): Record<MeChapterId, { cleared: boolean; bestScore: number; achievementsDone: string[] }> {
  return {
    1: { cleared: false, bestScore: 0, achievementsDone: [] },
    2: { cleared: false, bestScore: 0, achievementsDone: [] },
    3: { cleared: false, bestScore: 0, achievementsDone: [] },
    4: { cleared: false, bestScore: 0, achievementsDone: [] },
    5: { cleared: false, bestScore: 0, achievementsDone: [] },
    6: { cleared: false, bestScore: 0, achievementsDone: [] },
  };
}

export function getMeUnlockedChapter(progress: CampaignProgress): MeChapterId {
  return progress.meUnlockedChapter ?? 1;
}

/** 〈실종된 탐험대〉 6챕터 업적 판정 */
export function evaluateMeCampaignAchievements(
  state: ArnakGameState,
  playerTotal: number,
  rivalTotal: number,
): Array<{ id: string; titleKo: string; descKo: string; done: boolean }> {
  const meChId = state.campaign?.meChapterId ?? 1;
  const ch = ME_CHAPTERS[meChId];
  const p = state.players[0];
  if (!p) return [];
  const allCards = [...p.deck, ...p.hand, ...p.playArea, ...p.discard];
  const fearCount = allCards.filter((c) => c.defId === 'fear').length;
  const itemOrArtCount = allCards.filter((c) => c.defId.includes('item') || c.defId.includes('artifact') || c.defId.startsWith('el-11') || c.defId.startsWith('el-12') || c.defId.startsWith('me-21') || c.defId.startsWith('me-22')).length;
  const win = playerTotal >= rivalTotal;

  const doneMap: Record<string, boolean> = {
    me1_win: win,
    me1_tier4: p.glassTier >= 4,
    me1_item: itemOrArtCount >= 4,
    me2_win: win,
    me2_guard: p.overcomeGuardians.length >= 1,
    me2_idol: p.idolsOnBoard >= 2,
    me3_win: win,
    me3_top: p.glassTier >= 8,
    me3_temple: p.templeTiles.length >= 1,
    me4_win: win,
    me4_tier5: p.glassTier >= 5,
    me4_book4: p.bookTier >= 4,
    me5_win: win,
    me5_guard2: p.overcomeGuardians.length >= 2,
    me5_clean: fearCount <= 2,
    me6_win: win,
    me6_rescue: p.glassTier >= 9,
    me6_temple: p.templeTiles.length >= 2,
  };

  return ch.achievements.map((a) => ({
    ...a,
    done: Boolean(doneMap[a.id]),
  }));
}
