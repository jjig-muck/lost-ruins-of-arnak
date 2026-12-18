import type { PlayerColor, ResourceKey, TempleBoardId, TravelIcon } from '../types/arnak';

export function assetUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `./assets/${clean}`;
}

export function getBoardImage(boardId: TempleBoardId): string {
  return assetUrl(boardId === 'bird' ? 'boards/bird-temple.jpg' : 'boards/snake-temple.jpg');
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
