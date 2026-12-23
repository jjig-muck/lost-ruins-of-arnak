import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ALL_SITE_DEFS, ASSISTANT_MAP, GUARDIAN_MAP, IDOL_MAP, getSiteSlotMeta } from '../data/arnakTiles';
import type { BoardSlotSiteState, TempleBoardId } from '../types/arnak';
import { formatSiteRewardKo } from './ChoiceModal';
import { TRAVEL_EMOJI, TRAVEL_LABEL_KO, assetUrl } from '../utils/assets';

export type ArnakHoverTarget =
  | { kind: 'card'; defId: string }
  | { kind: 'site'; site: BoardSlotSiteState }
  | { kind: 'guardian'; guardianId: string }
  | { kind: 'assistant'; defId: string; remaining: number };

interface HoverPreviewOverlayProps {
  target: ArnakHoverTarget | null;
  boardId?: TempleBoardId;
}

export function HoverPreviewOverlay({ target, boardId = 'bird' }: HoverPreviewOverlayProps) {
  if (!target) return null;

  if (target.kind === 'card') {
    const def = ALL_CARD_DEFS[target.defId];
    if (!def) return null;
    const kindLabel =
      def.kind === 'item'
        ? `도구 · 비용 코인 ${def.cost}`
        : def.kind === 'artifact'
          ? `유물 · 비용 나침반 ${def.cost}`
          : def.kind === 'fear'
            ? '공포 (-1 VP)'
            : '기본 카드';

    return (
      <div className="ak-hover-overlay" role="status">
        <div className="ak-hover-box">
          <img src={assetUrl(def.imagePath)} alt={def.nameKo} className="ak-hover-card-img" />
          <div className="ak-hover-meta">
            <span className="ak-hover-tag">{kindLabel} · {def.vp >= 0 ? `+${def.vp}` : def.vp}VP</span>
            <strong>{def.nameKo}</strong>
            <div className="ak-hover-travel">
              이동: {def.travel.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')}
              {def.isFreeAction && <span className="ak-free-pill">⚡ 무료 행동</span>}
            </div>
            <p>{def.effectTextKo}</p>
          </div>
        </div>
      </div>
    );
  }

  if (target.kind === 'guardian') {
    const g = GUARDIAN_MAP[target.guardianId];
    if (!g) return null;
    return (
      <div className="ak-hover-overlay">
        <div className="ak-hover-box">
          <img src={assetUrl(g.imagePath)} alt={g.nameKo} className="ak-hover-sq-img" />
          <div className="ak-hover-meta">
            <span className="ak-hover-tag">수호자 · +5 VP</span>
            <strong>{g.nameKo}</strong>
            <p>극복 축복: {g.boonTextKo}</p>
          </div>
        </div>
      </div>
    );
  }

  if (target.kind === 'assistant') {
    const asst = ASSISTANT_MAP[target.defId];
    if (!asst) return null;
    return (
      <div className="ak-hover-overlay">
        <div className="ak-hover-box">
          <img src={assetUrl(asst.silverImagePath)} alt={asst.nameKo} className="ak-hover-sq-img" />
          <div className="ak-hover-meta">
            <span className="ak-hover-tag">조수 · 더미 {target.remaining}명 남음</span>
            <strong>{asst.nameKo}</strong>
            <p>실버: {asst.silverTextKo}</p>
            <p>골드: {asst.goldTextKo}</p>
          </div>
        </div>
      </div>
    );
  }

  const { site } = target;
  const def = site.siteDefId ? ALL_SITE_DEFS[site.siteDefId] : null;
  const slotMeta = getSiteSlotMeta(boardId, site.slotId);
  const guard = site.guardianId ? GUARDIAN_MAP[site.guardianId] : null;
  const idols = site.idolIds.map((id) => IDOL_MAP[id]).filter(Boolean);

  return (
    <div className="ak-hover-overlay">
      <div className="ak-hover-box">
        {def?.imagePath && (
          <img src={assetUrl(def.imagePath)} alt={def.nameKo} className="ak-hover-sq-img" />
        )}
        <div className="ak-hover-meta">
          <span className="ak-hover-tag">
            {site.tier === 'basic'
              ? '기본 캠프'
              : site.tier === 'level1'
                ? 'I단계 발굴지'
                : 'II단계 발굴지'}
          </span>
          <strong>{def ? def.nameKo : '미개척 유적지'}</strong>
          <div className="ak-hover-travel">
            비용:{' '}
            {slotMeta
              ? `${def ? '' : `나침반 ${slotMeta.compassCost} + `}${slotMeta.travelCost.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')}`
              : def
                ? def.travelCost.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')
                : ''}
          </div>
          {def?.reward && (
            <p>보상: {formatSiteRewardKo(def.reward)}</p>
          )}
          {idols.length > 0 && (
            <p>발견 보너스: 우상 {idols.length}개 ({idols.map((i) => i.textKo).join(', ')})</p>
          )}
          {guard && <p className="is-warn">출현 수호자: {guard.nameKo} ({guard.boonTextKo})</p>}
        </div>
      </div>
    </div>
  );
}
