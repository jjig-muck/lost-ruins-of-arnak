import { Menu, Undo2, Volume2, VolumeX } from 'lucide-react';
import { calculateFinalScores, getActivePlayer } from '../engine/arnakEngine';
import type { ArnakGameState, ResourceKey } from '../types/arnak';
import { RESOURCE_ICON_MAP, assetUrl, getWorkerImage } from '../utils/assets';

interface MobileHudProps {
  state: ArnakGameState;
  canUndo: boolean;
  soundOn: boolean;
  onUndo: () => void;
  onToggleSound: () => void;
  onOpenMenu: () => void;
}

const RESOURCE_KEYS: ResourceKey[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];

export function MobileHud({
  state,
  canUndo,
  soundOn,
  onUndo,
  onToggleSound,
  onOpenMenu,
}: MobileHudProps) {
  const player = getActivePlayer(state);
  const scores = calculateFinalScores(state);
  const myScore = scores.find((s) => s.name === player.name)?.total ?? 0;
  const rivalScore = scores.find((s) => s.isRival)?.total ?? null;

  return (
    <header className="ak-hud">
      <div className="ak-hud-row1">
        <div className="ak-hud-left">
          <span className="ak-round-pill">
            <img src={assetUrl('tokens/moon-staff.png')} alt="달" />
            <strong>{state.round}/5R</strong>
          </span>
          <span className="ak-vp-pill">
            <strong>{myScore}점</strong>
            {rivalScore !== null && <small>vs AI {rivalScore}</small>}
          </span>
          <span className="ak-worker-pill" title="남은 탐험가">
            <img src={getWorkerImage(player.color)} alt="탐험가" />
            <strong>{player.workersAvailable}/{player.workersTotal}</strong>
          </span>
        </div>

        <div className="ak-hud-right">
          <button
            type="button"
            className="ak-hud-icon"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="실행 취소"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="ak-hud-icon"
            onClick={onToggleSound}
            aria-label="효과음 토글"
          >
            {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button
            type="button"
            className="ak-hud-icon"
            onClick={onOpenMenu}
            aria-label="메뉴 및 기록"
          >
            <Menu size={14} />
          </button>
        </div>
      </div>

      {/* 5종 실물 자원 바 */}
      <div className="ak-res-strip">
        {RESOURCE_KEYS.map((key) => (
          <div key={key} className="ak-res-chip" title={RESOURCE_ICON_MAP[key].labelKo}>
            <img src={assetUrl(RESOURCE_ICON_MAP[key].imagePath)} alt={RESOURCE_ICON_MAP[key].labelKo} />
            <span>{player.resources[key]}</span>
          </div>
        ))}
        <div className="ak-res-chip is-idol" title="보유 우상">
          <img src={assetUrl('tokens/idol-back.png')} alt="우상" />
          <span>{player.idolsOnBoard}</span>
        </div>
        <div className="ak-turn-badge">
          {player.passed
            ? '패스 완료'
            : state.mainActionUsedThisTurn
              ? '주요 행동 완료'
              : '주요 행동 1회 가능'}
        </div>
      </div>
    </header>
  );
}
