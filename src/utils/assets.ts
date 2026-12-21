import type { LeaderId, PlayerColor, ResourceKey, TempleBoardId, TravelIcon } from '../types/arnak';

export function assetUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `./assets/${clean}`;
}

export function getBoardImage(boardId: TempleBoardId): string {
  if (boardId === 'snake') return assetUrl('boards/snake-temple.jpg');
  return assetUrl('boards/bird-temple.jpg');
}

/** 확장 사원(원숭이·도마뱀 등) 우측 연구 트랙 오버레이 이미지 */
export function getTempleOverlayImage(boardId: TempleBoardId): string | null {
  if (boardId === 'monkey') return assetUrl('expansions/el/boards/monkey-temple.jpg');
  if (boardId === 'lizard') return assetUrl('expansions/el/boards/lizard-temple.jpg');
  return null;
}

export function getLeaderBoardImage(leaderId: LeaderId): string | null {
  if (!leaderId || leaderId === 'none') return null;
  return assetUrl(`expansions/el/leaders/${leaderId}.png`);
}

export function getTempleNameKo(boardId: TempleBoardId): string {
  switch (boardId) {
    case 'bird':
      return '새 사원';
    case 'snake':
      return '뱀 사원';
    case 'monkey':
      return '원숭이 사원';
    case 'lizard':
      return '도마뱀 사원';
  }
}

export function getPlayerBoardImage(color: PlayerColor): string {
  return assetUrl(`boards/player-${color}.jpg`);
}

export const RESOURCE_ICON_MAP: Record<ResourceKey, { imagePath: string; labelKo: string }> = {
  coin: { imagePath: 'tokens/coin.png', labelKo: '코인' },
  compass: { imagePath: 'tokens/compass.png', labelKo: '나침반' },
  tablet: { imagePath: 'tokens/tablet.png', labelKo: '석판' },
  arrowhead: { imagePath: 'tokens/arrowhead.png', labelKo: '화살촉' },
  jewel: { imagePath: 'tokens/jewel.png', labelKo: '보석' },
};

export const TRAVEL_LABEL_KO: Record<TravelIcon, string> = {
  boot: '신발',
  ship: '배',
  car: '자동차',
  plane: '비행기',
};

export const TRAVEL_EMOJI: Record<TravelIcon, string> = {
  boot: '🥾',
  ship: '⛵',
  car: '🚙',
  plane: '✈️',
};

export function getWorkerImage(color: PlayerColor | 'rival'): string {
  return assetUrl(`tokens/worker-${color}.png`);
}

export function getGlassImage(color: PlayerColor): string {
  return assetUrl(`tokens/glass-${color}.png`);
}

export function getBookImage(color: PlayerColor): string {
  const ext = color === 'yellow' ? 'png' : 'jpg';
  return assetUrl(`tokens/book-${color}.${ext}`);
}
