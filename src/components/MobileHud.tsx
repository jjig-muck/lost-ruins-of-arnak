import { Menu, Undo2, Volume2, VolumeX } from 'lucide-react';
import { ALL_LEADER_MAP } from '../data/expansionMeData';
import { calculateFinalScores, getActivePlayer } from '../engine/arnakEngine';
import type { ArnakGameState, PlayerColor, ResourceKey } from '../types/arnak';
import { RESOURCE_ICON_MAP, assetUrl, getWorkerImage } from '../utils/assets';

const COLOR_HEX: Record<PlayerColor, string> = {
  blue: '#38bdf8',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#facc15',
};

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
  const activePlayer = getActivePlayer(state);
  const isAiTurn = state.mode === 'smart_ai' && state.phase === 'playing' && Boolean(activePlayer.isAi);
  const displayPlayer = state.mode === 'smart_ai' ? state.players[0] : activePlayer;
  const scores = calculateFinalScores(state);
  const myScore = scores.find((s) => s.name === displayPlayer.name)?.total ?? 0;
  const rivalScore = scores.find((s) => s.isRival)?.total ?? null;
  const showMultiStrip = state.mode === 'smart_ai' || state.players.length >= 2;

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
            <img src={getWorkerImage(displayPlayer.color)} alt="탐험가" />
            <strong>{displayPlayer.workersAvailable}/{displayPlayer.workersTotal}</strong>
          </span>
          {displayPlayer.leaderId && displayPlayer.leaderId !== 'none' && (
            <span className="ak-leader-hud-pill" title="내 탐험대장 상태">
              <strong>{ALL_LEADER_MAP[displayPlayer.leaderId]?.nameKo}</strong>
              {displayPlayer.leaderId === 'falconer' && (
                <small>매 Lv.{displayPlayer.leaderState?.eagleLevel ?? 0}</small>
              )}
              {displayPlayer.leaderId === 'explorer' && (
                <small>간식 {displayPlayer.leaderState?.snacksRemaining ?? 0}</small>
              )}
              {displayPlayer.leaderId === 'mystic' && (
                <small>의식 {displayPlayer.leaderState?.ritualFearPile ?? 0}</small>
              )}
              {displayPlayer.leaderId === 'baroness' && displayPlayer.leaderState?.specialDeliveryAvailable && (
                <small>특급배달</small>
              )}
              {displayPlayer.leaderId === 'professor' && (
                <small>서고 {displayPlayer.leaderState?.archiveArtifacts?.length ?? 0}</small>
              )}
              {displayPlayer.leaderId === 'journalist' && (
                <small>기사 {displayPlayer.leaderState?.articlesWritten ?? 0}/4</small>
              )}
              {displayPlayer.leaderId === 'mechanic' && (
                <small>톱니 {displayPlayer.leaderState?.cogTokens ?? 1}</small>
              )}
            </span>
          )}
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
            <span>{displayPlayer.resources[key]}</span>
          </div>
        ))}
        <div className="ak-res-chip is-idol" title="보유 우상">
          <img src={assetUrl('tokens/idol-back.png')} alt="우상" />
          <span>{displayPlayer.idolsOnBoard}</span>
        </div>
        <div className={`ak-turn-badge ${isAiTurn ? 'is-ai' : ''}`}>
          {isAiTurn
            ? `🧠 ${activePlayer.name} 수읽기 중...`
            : displayPlayer.passed
              ? '패스 완료'
              : state.mainActionUsedThisTurn
                ? '주요 행동 완료'
                : '주요 행동 1회 가능'}
        </div>
      </div>

      {/* 다인전 점수 스트립 (스마트 AI / 핫시트) */}
      {showMultiStrip && (
        <div className="ak-multi-scores" aria-label="참가자 점수">
          {state.players.map((p) => {
            const sc = scores.find((s) => s.name === p.name)?.total ?? 0;
            const isCur = state.currentTurnIndex === p.index && state.phase === 'playing';
            return (
              <span
                key={p.index}
                className={`ak-ms-chip ${isCur ? 'is-current' : ''} ${p.passed ? 'is-passed' : ''}`}
              >
                <em style={{ background: COLOR_HEX[p.color] }} />
                <strong>{p.index === 0 && state.mode === 'smart_ai' ? '나' : p.name.replace(/^AI\s*/, '')}</strong>
                <span>{sc}</span>
              </span>
            );
          })}
        </div>
      )}
    </header>
  );
}
