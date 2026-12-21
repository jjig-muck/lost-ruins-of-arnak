import type { TempleBoardId } from '../types/arnak';

/** 보드 실물 크기 (2786 x 4996) 기준 정규화 좌표 (0..1) */
export const BOARD_WIDTH = 2786;
export const BOARD_HEIGHT = 4996;

export interface NormalizedPoint {
  x: number;
  y: number;
}

/** 상단 6개 카드 시장 슬롯 (Zone 11..16 기준) */
export const MARKET_SLOT_COORDS: NormalizedPoint[] = [
  { x: 202 / BOARD_WIDTH, y: 939 / BOARD_HEIGHT },
  { x: 684 / BOARD_WIDTH, y: 942 / BOARD_HEIGHT },
  { x: 1155 / BOARD_WIDTH, y: 938 / BOARD_HEIGHT },
  { x: 1626 / BOARD_WIDTH, y: 939 / BOARD_HEIGHT },
  { x: 2103 / BOARD_WIDTH, y: 938 / BOARD_HEIGHT },
  { x: 2581 / BOARD_WIDTH, y: 937 / BOARD_HEIGHT },
];

/** 달 지팡이 라운드 마커 좌표 (I ~ V — 각 달 마커 바로 아래 앵커) */
export const MOON_STAFF_COORDS: NormalizedPoint[] = [
  { x: 439 / BOARD_WIDTH, y: 636 / BOARD_HEIGHT },
  { x: 916 / BOARD_WIDTH, y: 636 / BOARD_HEIGHT },
  { x: 1393 / BOARD_WIDTH, y: 636 / BOARD_HEIGHT },
  { x: 1869 / BOARD_WIDTH, y: 636 / BOARD_HEIGHT },
  { x: 2346 / BOARD_WIDTH, y: 636 / BOARD_HEIGHT },
];

/** 보드 위 발굴지 슬롯 좌표 (II단계 4곳, I단계 상단 4곳 + 중단 4곳, 기본 캠프 5곳) */
export const BOARD_SITE_COORDS: Record<string, NormalizedPoint> = {
  // II단계 발굴지 (4곳)
  'l2-1': { x: 248 / BOARD_WIDTH, y: 1547 / BOARD_HEIGHT },
  'l2-2': { x: 704 / BOARD_WIDTH, y: 1552 / BOARD_HEIGHT },
  'l2-3': { x: 1175 / BOARD_WIDTH, y: 1485 / BOARD_HEIGHT },
  'l2-4': { x: 1618 / BOARD_WIDTH, y: 1555 / BOARD_HEIGHT },

  // I단계 발굴지 상단 (4곳)
  'l1-1': { x: 239 / BOARD_WIDTH, y: 2305 / BOARD_HEIGHT },
  'l1-2': { x: 691 / BOARD_WIDTH, y: 2276 / BOARD_HEIGHT },
  'l1-3': { x: 1142 / BOARD_WIDTH, y: 2356 / BOARD_HEIGHT },
  'l1-4': { x: 1644 / BOARD_WIDTH, y: 2369 / BOARD_HEIGHT },

  // I단계 발굴지 하단 (4곳)
  'l1-5': { x: 257 / BOARD_WIDTH, y: 2932 / BOARD_HEIGHT },
  'l1-6': { x: 713 / BOARD_WIDTH, y: 2793 / BOARD_HEIGHT },
  'l1-7': { x: 1185 / BOARD_WIDTH, y: 2918 / BOARD_HEIGHT },
  'l1-8': { x: 1618 / BOARD_WIDTH, y: 2936 / BOARD_HEIGHT },

  // 기본 캠프 (5곳 — 실물 보드 2786x4996 픽셀 정밀 측정)
  'basic-1': { x: 210 / BOARD_WIDTH, y: 3665 / BOARD_HEIGHT },
  'basic-2': { x: 574 / BOARD_WIDTH, y: 3595 / BOARD_HEIGHT },
  'basic-3': { x: 938 / BOARD_WIDTH, y: 3545 / BOARD_HEIGHT },
  'basic-4': { x: 1302 / BOARD_WIDTH, y: 3598 / BOARD_HEIGHT },
  'basic-5': { x: 1665 / BOARD_WIDTH, y: 3667 / BOARD_HEIGHT },
};

/** 조수 3개 더미 좌표 */
export const ASSISTANT_STACK_COORDS: NormalizedPoint[] = [
  { x: 2020 / BOARD_WIDTH, y: 4235 / BOARD_HEIGHT },
  { x: 2305 / BOARD_WIDTH, y: 4235 / BOARD_HEIGHT },
  { x: 2595 / BOARD_WIDTH, y: 4235 / BOARD_HEIGHT },
];

/** 사원 승점 타일 3칸 좌표 (11점, 6점, 2점) */
export const TEMPLE_TILE_COORDS = {
  vp11: { x: 2045 / BOARD_WIDTH, y: 1550 / BOARD_HEIGHT },
  vp6: { x: 2310 / BOARD_WIDTH, y: 1550 / BOARD_HEIGHT },
  vp2: { x: 2575 / BOARD_WIDTH, y: 1550 / BOARD_HEIGHT },
};

/** 확장 사원(원숭이·도마뱀 등) 우측 연구 트랙 오버레이 사각형 (bird-temple.jpg 2786x4996 기준) */
export const TEMPLE_OVERLAY_RECT = {
  left: 1838 / BOARD_WIDTH,
  top: 1206 / BOARD_HEIGHT,
  width: 948 / BOARD_WIDTH,
  height: 2692 / BOARD_HEIGHT,
};

/** 원숭이 사원 유물 칸 좌표 */
export const MONKEY_ARTIFACT_COORD: NormalizedPoint = {
  x: (1838 + 0.24 * 948) / BOARD_WIDTH,
  y: (1206 + 0.615 * 2692) / BOARD_HEIGHT,
};

/** 도마뱀 사원 수호자 칸 및 우상 칸 좌표 */
export const LIZARD_GUARDIAN_COORD: NormalizedPoint = {
  x: (1838 + 0.56 * 948) / BOARD_WIDTH,
  y: (1206 + 0.625 * 2692) / BOARD_HEIGHT,
};
export const LIZARD_IDOL_COORD: NormalizedPoint = {
  x: (1838 + 0.305 * 948) / BOARD_WIDTH,
  y: (1206 + 0.435 * 2692) / BOARD_HEIGHT,
};

function ovPt(u: number, v: number): NormalizedPoint {
  return {
    x: (1838 + u * 948) / BOARD_WIDTH,
    y: (1206 + v * 2692) / BOARD_HEIGHT,
  };
}

/** 연구 트랙 각 단계(0=시작 ~ 정상) 마커 배치 좌표 */
export const RESEARCH_TRACK_COORDS: Record<TempleBoardId, NormalizedPoint[]> = {
  bird: [
    { x: 2235 / BOARD_WIDTH, y: 3960 / BOARD_HEIGHT }, // 0 시작
    { x: 2150 / BOARD_WIDTH, y: 3695 / BOARD_HEIGHT }, // 1
    { x: 2150 / BOARD_WIDTH, y: 3448 / BOARD_HEIGHT }, // 2
    { x: 2246 / BOARD_WIDTH, y: 3152 / BOARD_HEIGHT }, // 3
    { x: 2256 / BOARD_WIDTH, y: 2866 / BOARD_HEIGHT }, // 4
    { x: 2143 / BOARD_WIDTH, y: 2595 / BOARD_HEIGHT }, // 5
    { x: 2155 / BOARD_WIDTH, y: 2332 / BOARD_HEIGHT }, // 6
    { x: 2240 / BOARD_WIDTH, y: 2066 / BOARD_HEIGHT }, // 7
    { x: 2235 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT }, // 8 사원 정상
  ],
  snake: [
    { x: 2235 / BOARD_WIDTH, y: 3960 / BOARD_HEIGHT }, // 0 시작
    { x: 2150 / BOARD_WIDTH, y: 3715 / BOARD_HEIGHT }, // 1
    { x: 2248 / BOARD_WIDTH, y: 3480 / BOARD_HEIGHT }, // 2
    { x: 2185 / BOARD_WIDTH, y: 3205 / BOARD_HEIGHT }, // 3
    { x: 2250 / BOARD_WIDTH, y: 2930 / BOARD_HEIGHT }, // 4
    { x: 2240 / BOARD_WIDTH, y: 2616 / BOARD_HEIGHT }, // 5
    { x: 2190 / BOARD_WIDTH, y: 2349 / BOARD_HEIGHT }, // 6
    { x: 2248 / BOARD_WIDTH, y: 2066 / BOARD_HEIGHT }, // 7
    { x: 2235 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT }, // 8 사원 정상
  ],
  monkey: [
    { x: 2235 / BOARD_WIDTH, y: 3960 / BOARD_HEIGHT }, // 0 시작
    ovPt(0.39, 0.94), // 1
    ovPt(0.49, 0.865), // 2
    ovPt(0.46, 0.775), // 3
    ovPt(0.72, 0.675), // 4 (유물 하단/노트북)
    ovPt(0.72, 0.565), // 5 (유물 상단)
    ovPt(0.41, 0.465), // 6
    ovPt(0.41, 0.38), // 7
    ovPt(0.46, 0.3), // 8
    ovPt(0.42, 0.225), // 9 사원 정상
  ],
  lizard: [
    { x: 2235 / BOARD_WIDTH, y: 3960 / BOARD_HEIGHT }, // 0 시작
    ovPt(0.44, 0.94), // 1
    ovPt(0.43, 0.85), // 2
    ovPt(0.43, 0.76), // 3
    ovPt(0.18, 0.63), // 4 (수호자 단계)
    ovPt(0.42, 0.475), // 5
    ovPt(0.45, 0.39), // 6
    ovPt(0.42, 0.3), // 7
    ovPt(0.42, 0.225), // 8 사원 정상
  ],
};

/** 사원 정상(8단계) 23/21/20/19 VP 4개 돋보기 홈 좌표 */
export const TEMPLE_REACH_SLOT_COORDS: NormalizedPoint[] = [
  { x: 2025 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT },
  { x: 2165 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT },
  { x: 2305 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT },
  { x: 2450 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT },
];

/** 사원 정상(8단계) 우측 2/3/4 뒷면 보너스 토큰 슬롯 좌표 */
export const TEMPLE_BONUS_TOKEN_COORD: NormalizedPoint = {
  x: 2675 / BOARD_WIDTH,
  y: 1815 / BOARD_HEIGHT,
};

/** 연구 트랙 각 단계(0..8)별 세부 칸(spaceIdx) 정밀 좌표 (실물 보드 2786x4996 픽셀 측정) */
export const RESEARCH_SPACE_COORDS: Record<TempleBoardId, NormalizedPoint[][]> = {
  bird: [
    [{ x: 2235 / BOARD_WIDTH, y: 3965 / BOARD_HEIGHT }], // 0 시작
    [
      { x: 2075 / BOARD_WIDTH, y: 3735 / BOARD_HEIGHT }, // 1-0 좌
      { x: 2460 / BOARD_WIDTH, y: 3735 / BOARD_HEIGHT }, // 1-1 우
    ],
    [
      { x: 2000 / BOARD_WIDTH, y: 3445 / BOARD_HEIGHT }, // 2-0 좌
      { x: 2395 / BOARD_WIDTH, y: 3445 / BOARD_HEIGHT }, // 2-1 우
    ],
    [{ x: 2245 / BOARD_WIDTH, y: 3155 / BOARD_HEIGHT }], // 3-0
    [
      { x: 1990 / BOARD_WIDTH, y: 2875 / BOARD_HEIGHT }, // 4-0 좌
      { x: 2250 / BOARD_WIDTH, y: 2875 / BOARD_HEIGHT }, // 4-1 중
      { x: 2515 / BOARD_WIDTH, y: 2875 / BOARD_HEIGHT }, // 4-2 우
    ],
    [{ x: 2245 / BOARD_WIDTH, y: 2590 / BOARD_HEIGHT }], // 5-0
    [
      { x: 2020 / BOARD_WIDTH, y: 2325 / BOARD_HEIGHT }, // 6-0 좌
      { x: 2420 / BOARD_WIDTH, y: 2325 / BOARD_HEIGHT }, // 6-1 우
    ],
    [
      { x: 2095 / BOARD_WIDTH, y: 2065 / BOARD_HEIGHT }, // 7-0 좌
      { x: 2485 / BOARD_WIDTH, y: 2065 / BOARD_HEIGHT }, // 7-1 우
    ],
    [{ x: 2235 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT }], // 8 정상
  ],
  snake: [
    [{ x: 2235 / BOARD_WIDTH, y: 3965 / BOARD_HEIGHT }], // 0 시작
    [
      { x: 2050 / BOARD_WIDTH, y: 3720 / BOARD_HEIGHT }, // 1-0 좌
      { x: 2455 / BOARD_WIDTH, y: 3720 / BOARD_HEIGHT }, // 1-1 우
    ],
    [
      { x: 1985 / BOARD_WIDTH, y: 3460 / BOARD_HEIGHT }, // 2-0 좌
      { x: 2245 / BOARD_WIDTH, y: 3460 / BOARD_HEIGHT }, // 2-1 중
      { x: 2510 / BOARD_WIDTH, y: 3460 / BOARD_HEIGHT }, // 2-2 우
    ],
    [
      { x: 2045 / BOARD_WIDTH, y: 3185 / BOARD_HEIGHT }, // 3-0 좌
      { x: 2430 / BOARD_WIDTH, y: 3185 / BOARD_HEIGHT }, // 3-1 우
    ],
    [{ x: 2245 / BOARD_WIDTH, y: 2925 / BOARD_HEIGHT }], // 4-0
    [
      { x: 2060 / BOARD_WIDTH, y: 2620 / BOARD_HEIGHT }, // 5-0 좌
      { x: 2435 / BOARD_WIDTH, y: 2620 / BOARD_HEIGHT }, // 5-1 우
    ],
    [
      { x: 2005 / BOARD_WIDTH, y: 2345 / BOARD_HEIGHT }, // 6-0 좌
      { x: 2405 / BOARD_WIDTH, y: 2345 / BOARD_HEIGHT }, // 6-1 우
    ],
    [{ x: 2245 / BOARD_WIDTH, y: 2070 / BOARD_HEIGHT }], // 7-0
    [{ x: 2235 / BOARD_WIDTH, y: 1815 / BOARD_HEIGHT }], // 8 정상
  ],
  monkey: [
    [{ x: 2235 / BOARD_WIDTH, y: 3965 / BOARD_HEIGHT }], // 0 시작
    [ovPt(0.16, 0.94), ovPt(0.39, 0.94), ovPt(0.65, 0.94)], // 1
    [ovPt(0.17, 0.865), ovPt(0.49, 0.865), ovPt(0.72, 0.865)], // 2
    [ovPt(0.46, 0.775)], // 3
    [ovPt(0.72, 0.675)], // 4 (우측 하단 유물 구간)
    [ovPt(0.72, 0.565)], // 5 (우측 상단 유물 구간)
    [ovPt(0.41, 0.465)], // 6
    [ovPt(0.18, 0.38), ovPt(0.63, 0.38)], // 7
    [ovPt(0.22, 0.3), ovPt(0.7, 0.3)], // 8
    [ovPt(0.42, 0.225)], // 9 정상
  ],
  lizard: [
    [{ x: 2235 / BOARD_WIDTH, y: 3965 / BOARD_HEIGHT }], // 0 시작
    [ovPt(0.16, 0.94), ovPt(0.44, 0.94), ovPt(0.72, 0.94)], // 1
    [ovPt(0.16, 0.85), ovPt(0.7, 0.85)], // 2
    [ovPt(0.16, 0.76), ovPt(0.43, 0.76), ovPt(0.71, 0.76)], // 3
    [ovPt(0.16, 0.63)], // 4 (수호자 단계)
    [ovPt(0.15, 0.475), ovPt(0.33, 0.475), ovPt(0.51, 0.475), ovPt(0.69, 0.475)], // 5
    [ovPt(0.22, 0.39), ovPt(0.68, 0.39)], // 6
    [ovPt(0.15, 0.3), ovPt(0.31, 0.3), ovPt(0.53, 0.3), ovPt(0.71, 0.3)], // 7
    [ovPt(0.42, 0.225)], // 8 정상
  ],
};

/** 모바일 카메라 원탭 줌 프리셋 (CSS viewBox 변환용 중심점과 배율) */
export type CameraPresetId = 'fit' | 'all' | 'market' | 'sites' | 'research';

export interface CameraPreset {
  id: CameraPresetId;
  labelKo: string;
  /** 보드 높이 대비 가로/세로 크롭 팬 오프셋 (0..1 중심) & scale */
  focusX: number;
  focusY: number;
  scale: number;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'fit', labelKo: '가로', focusX: 0.5, focusY: 0.5, scale: 1 },
  { id: 'all', labelKo: '전체', focusX: 0.5, focusY: 0.5, scale: 1 },
  { id: 'market', labelKo: '시장·달', focusX: 0.5, focusY: 0.12, scale: 1.52 },
  { id: 'sites', labelKo: '발굴지', focusX: 0.12, focusY: 0.54, scale: 1.48 },
  { id: 'research', labelKo: '연구·사원', focusX: 0.94, focusY: 0.56, scale: 1.6 },
];
