import { useRef } from 'react';
import {
  CheckCircle2,
  Compass,
  FlaskConical,
  SkipForward,
  Sparkles,
  Tent,
  Zap,
} from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { getActivePlayer } from '../engine/arnakEngine';
import type { ArnakGameState, CardInstance } from '../types/arnak';
import { TRAVEL_EMOJI, assetUrl } from '../utils/assets';
import type { ArnakHoverTarget } from './HoverPreviewOverlay';

interface MobileHandDockProps {
  state: ArnakGameState;
  selectedCardUid: string | null;
  onSelectCard: (uid: string, el: HTMLElement | null) => void;
  onPlaySelectedCard: (uid: string, el: HTMLElement | null) => void;
  onOpenCamp: () => void;
  onOpenResearch: () => void;
  onEndTurn: () => void;
  onPass: () => void;
  onHoverTarget: (target: ArnakHoverTarget | null) => void;
}

export function MobileHandDock({
  state,
  selectedCardUid,
  onSelectCard,
  onPlaySelectedCard,
  onOpenCamp,
  onOpenResearch,
  onEndTurn,
  onPass,
  onHoverTarget,
}: MobileHandDockProps) {
  const activePlayer = getActivePlayer(state);
  const isAiTurn = state.mode === 'smart_ai' && state.phase === 'playing' && Boolean(activePlayer.isAi);
  const player = state.mode === 'smart_ai' ? state.players[0] : activePlayer;
  const holdRef = useRef<number | null>(null);
  const selectedCard = player.hand.find((c) => c.uid === selectedCardUid) ?? null;
  const selectedDef = selectedCard ? ALL_CARD_DEFS[selectedCard.defId] : null;

  const clearHold = () => {
    if (holdRef.current !== null) {
      window.clearTimeout(holdRef.current);
      holdRef.current = null;
    }
    onHoverTarget(null);
  };

  const startHold = (defId: string) => {
    clearHold();
    holdRef.current = window.setTimeout(() => {
      onHoverTarget({ kind: 'card', defId });
    }, 160);
  };

  const unusedIdols = player.idolsOnBoard - player.idolSlotsUsed.filter(Boolean).length;
  const readyAssts = player.assistants.filter((a) => !a.exhausted).length;
  const readyBoons = player.overcomeGuardians.filter((g) => !g.boonUsed).length;
  const campAlertCount = unusedIdols + readyAssts + readyBoons;

  const canPlaySelected =
    !isAiTurn &&
    selectedDef &&
    selectedDef.kind !== 'fear' &&
    (selectedDef.isFreeAction || !state.mainActionUsedThisTurn) &&
    (selectedDef.kind !== 'artifact' || player.resources.tablet >= 1);

  const renderCardButton = (card: CardInstance, idx: number, total: number) => {
    const def = ALL_CARD_DEFS[card.defId];
    if (!def) return null;
    const isSel = selectedCardUid === card.uid;
    const mid = (total - 1) / 2;
    const offset = idx - mid;
    const angle = total <= 5 ? offset * 3.2 : offset * 2.1;
    const archY = Math.abs(offset) * 3.2;

    return (
      <button
        key={card.uid}
        type="button"
        data-hand-uid={card.uid}
        className={[
          'ak-hand-card',
          `is-${def.kind}`,
          def.isFreeAction ? 'is-free' : '',
          isSel ? 'is-selected' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={
          !isSel
            ? { transform: `translateY(${archY}px) rotate(${angle}deg)` }
            : undefined
        }
        onClick={(e) => {
          clearHold();
          onSelectCard(card.uid, e.currentTarget);
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') onHoverTarget({ kind: 'card', defId: def.id });
        }}
        onPointerLeave={() => onHoverTarget(null)}
        onTouchStart={() => startHold(def.id)}
        onTouchEnd={clearHold}
        onTouchCancel={clearHold}
        aria-label={def.nameKo}
      >
        <img src={assetUrl(def.imagePath)} alt={def.nameKo} draggable={false} />
        <span className="ak-hc-travel">
          {def.travel.map((t) => TRAVEL_EMOJI[t]).join('')}
        </span>
        {def.isFreeAction && (
          <span className="ak-hc-bolt" title="무료 행동">
            ⚡
          </span>
        )}
        <span className="ak-hc-title">{def.nameKo}</span>
      </button>
    );
  };

  return (
    <footer className="ak-hand-dock">
      {/* 선택된 카드 즉시 실행 플로팅 바 */}
      {selectedCard && selectedDef && (
        <div className="ak-card-action-bar">
          <div className="ak-cab-info">
            <strong>{selectedDef.nameKo}</strong>
            <span>{selectedDef.effectTextKo}</span>
          </div>
          <div className="ak-cab-btns">
            {selectedDef.kind !== 'fear' ? (
              <button
                type="button"
                className="ak-btn ak-btn-gold ak-cab-play"
                disabled={!canPlaySelected}
                onClick={(e) => onPlaySelectedCard(selectedCard.uid, e.currentTarget)}
              >
                {selectedDef.isFreeAction ? <Zap size={13} /> : <Sparkles size={13} />}
                <span>
                  {selectedDef.isFreeAction
                    ? '⚡ 무료 발동'
                    : selectedDef.kind === 'artifact'
                      ? '사용 (석판 1)'
                      : '효과 사용'}
                </span>
              </button>
            ) : (
              <span className="ak-cab-fear">발굴/탐험 이동용 (신발)</span>
            )}
          </div>
        </div>
      )}

      {/* 퀵 액션 스트립 */}
      <div className="ak-quick-bar">
        <button type="button" className="ak-qbtn" onClick={onOpenCamp}>
          <Tent size={14} />
          <span>캠프·조수</span>
          {campAlertCount > 0 && <em className="ak-qbadge">{campAlertCount}</em>}
        </button>

        <span
          className={`ak-deck-chip ${player.deck.length === 0 ? 'is-empty' : ''}`}
          title="내 덱에 남은 카드 수 (아르낙 규칙: 라운드 중 리셔플 없음)"
        >
          덱 {player.deck.length}장
        </span>

        <button
          type="button"
          className="ak-qbtn"
          onClick={onOpenResearch}
          disabled={isAiTurn || state.mainActionUsedThisTurn}
        >
          <FlaskConical size={14} />
          <span>연구 전진</span>
        </button>

        {isAiTurn ? (
          <button type="button" className="ak-qbtn" disabled>
            <span>🧠 AI 턴 진행 중...</span>
          </button>
        ) : state.mainActionUsedThisTurn ? (
          <button type="button" className="ak-qbtn is-finish" onClick={onEndTurn}>
            <CheckCircle2 size={14} />
            <span>{state.rival.active ? '턴 종료 · 라이벌' : '턴 종료'}</span>
          </button>
        ) : (
          <button type="button" className="ak-qbtn is-pass" onClick={onPass}>
            <SkipForward size={14} />
            <span>라운드 패스</span>
          </button>
        )}
      </div>

      {/* 하단 부채꼴 실물 손패 */}
      <div className="ak-hand-fan" role="list" aria-label="보유 손패">
        {player.hand.map((c, idx) => renderCardButton(c, idx, player.hand.length))}
        {player.hand.length === 0 && (
          <div className="ak-hand-empty">
            <Compass size={14} />
            <span>손패가 모두 소진되었습니다. 라운드 패스를 진행하세요.</span>
          </div>
        )}
      </div>
    </footer>
  );
}
