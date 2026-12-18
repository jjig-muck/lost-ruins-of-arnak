import { Sparkles, X } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ALL_SITE_DEFS, ASSISTANT_MAP, GUARDIAN_MAP } from '../data/arnakTiles';
import { getActivePlayer } from '../engine/arnakEngine';
import type { ArnakGameState } from '../types/arnak';
import { assetUrl } from '../utils/assets';

interface ChoiceModalProps {
  state: ArnakGameState;
  onResolve: (payload: {
    cardUid?: string;
    upgradeDir?: 'tablet_to_arrow' | 'arrow_to_jewel';
    stackIndex?: number;
    assistantIdx?: number;
    slotId?: string;
    marketIndex?: number | null;
    fromDeckTopKind?: 'item' | 'artifact';
    skip?: boolean;
  }) => void;
}

export function ChoiceModal({ state, onResolve }: ChoiceModalProps) {
  const pc = state.pendingChoice;
  if (!pc) return null;

  const player = getActivePlayer(state);

  return (
    <div className="ak-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ak-modal-card ak-choice-card">
        <div className="ak-choice-head">
          <div className="ak-modal-title-ic">
            <Sparkles size={16} />
            <strong>{'sourceLabel' in pc ? pc.sourceLabel : '우상 선택'} · 선택 효과</strong>
          </div>
          <button
            type="button"
            className="ak-icon-btn"
            onClick={() => onResolve({ skip: true })}
            aria-label="건너뛰기"
          >
            <X size={16} />
          </button>
        </div>

        {pc.kind === 'exile_from_hand_or_play' && (
          <div className="ak-choice-body">
            <p>덱에서 영구히 추방할 카드를 1장 선택하세요. (공포 카드 정리 추천)</p>
            <div className="ak-choice-grid">
              {[...player.hand, ...player.playArea].map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <span>{def.nameKo}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'discard_from_hand' && (
          <div className="ak-choice-body">
            <p>버릴 카드를 손패에서 1장 선택하세요.</p>
            <div className="ak-choice-grid">
              {player.hand.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <span>{def.nameKo}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'upgrade_resource' && (
          <div className="ak-choice-body">
            <p>업그레이드할 자원을 선택하세요.</p>
            <div className="ak-choice-actions">
              <button
                type="button"
                className="ak-btn ak-btn-gold"
                disabled={player.resources.tablet < 1}
                onClick={() => onResolve({ upgradeDir: 'tablet_to_arrow' })}
              >
                📜 석판 1 → 💠 화살촉 1
              </button>
              <button
                type="button"
                className="ak-btn ak-btn-gold"
                disabled={player.resources.arrowhead < 1}
                onClick={() => onResolve({ upgradeDir: 'arrow_to_jewel' })}
              >
                💠 화살촉 1 → 💎 보석 1
              </button>
            </div>
          </div>
        )}

        {pc.kind === 'hire_assistant' && (
          <div className="ak-choice-body">
            <p>고용할 실버 조수 1명을 선택하세요.</p>
            <div className="ak-choice-grid">
              {state.assistantStacks.map((stack, sIdx) => {
                const top = stack[0];
                if (!top) return null;
                const def = ASSISTANT_MAP[top];
                return (
                  <button
                    key={sIdx}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ stackIndex: sIdx })}
                  >
                    <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{def.silverTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pc.kind === 'upgrade_assistant' && (
          <div className="ak-choice-body">
            <p>골드 등급으로 승급할 조수를 선택하세요.</p>
            <div className="ak-choice-grid">
              {player.assistants.map((a, idx) => {
                if (a.gold) return null;
                const def = ASSISTANT_MAP[a.defId];
                return (
                  <button
                    key={idx}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ assistantIdx: idx })}
                  >
                    <img src={assetUrl(def.goldImagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>{def.goldTextKo}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(pc.kind === 'activate_site_free' || pc.kind === 'relocate_worker') && (
          <div className="ak-choice-body">
            <p>발동할 유적지를 선택하세요.</p>
            <div className="ak-choice-list">
              {Object.values(state.boardSites)
                .filter(
                  (s) =>
                    s.siteDefId !== null &&
                    pc.allowedTiers.includes(s.tier) &&
                    (!pc.mustBeEmpty || s.occupants.length === 0),
                )
                .map((s) => {
                  const sDef = ALL_SITE_DEFS[s.siteDefId!];
                  return (
                    <button
                      key={s.slotId}
                      type="button"
                      className="ak-btn ak-btn-gold"
                      onClick={() => onResolve({ slotId: s.slotId })}
                    >
                      {sDef.nameKo}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {pc.kind === 'overcome_guardian_free' && (
          <div className="ak-choice-body">
            <p>극복할 수호자를 선택하세요.</p>
            <div className="ak-choice-grid">
              {Object.values(state.boardSites)
                .filter((s) => s.guardianId !== null)
                .map((s) => {
                  const g = GUARDIAN_MAP[s.guardianId!];
                  return (
                    <button
                      key={s.slotId}
                      type="button"
                      className="ak-choice-card-btn"
                      onClick={() => onResolve({ slotId: s.slotId })}
                    >
                      <img src={assetUrl(g.imagePath)} alt={g.nameKo} />
                      <strong>{g.nameKo}</strong>
                      <small>{g.boonTextKo}</small>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {pc.kind === 'buy_with_discount' && (
          <div className="ak-choice-body">
            <p>할인 구매할 카드를 선택하세요 (할인 {pc.discount >= 90 ? '무료' : pc.discount}).</p>
            <div className="ak-choice-grid">
              {state.market.map((c, mIdx) => {
                if (!c) return null;
                const def = ALL_CARD_DEFS[c.defId];
                if (def.kind !== pc.cardKind) return null;
                const finalCost = Math.max(0, def.cost - pc.discount);
                const canAfford =
                  def.kind === 'item'
                    ? player.resources.coin >= finalCost
                    : player.resources.compass >= finalCost;
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    disabled={!canAfford}
                    onClick={() => onResolve({ marketIndex: mIdx })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                    <small>비용 {finalCost}</small>
                  </button>
                );
              })}
              {pc.includeDeckTop && (
                <button
                  type="button"
                  className="ak-choice-card-btn"
                  onClick={() => onResolve({ marketIndex: null, fromDeckTopKind: pc.cardKind })}
                >
                  <img src={assetUrl('cards/back.jpg')} alt="덱 맨 위" />
                  <strong>{pc.cardKind === 'item' ? '도구 덱 맨 위' : '유물 덱 맨 위'}</strong>
                  <small>할인 구매</small>
                </button>
              )}
            </div>
          </div>
        )}

        {pc.kind === 'pick_card_from_list' && (
          <div className="ak-choice-body">
            <p>손에 남길 카드 1장을 선택하세요.</p>
            <div className="ak-choice-grid">
              {pc.cards.map((c) => {
                const def = ALL_CARD_DEFS[c.defId];
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className="ak-choice-card-btn"
                    onClick={() => onResolve({ cardUid: c.uid })}
                  >
                    <img src={assetUrl(def.imagePath)} alt={def.nameKo} />
                    <strong>{def.nameKo}</strong>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
