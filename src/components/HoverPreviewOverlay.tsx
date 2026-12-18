import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ALL_SITE_DEFS, GUARDIAN_MAP, IDOL_MAP, SITE_SLOT_COSTS } from '../data/arnakTiles';
import type { BoardSlotSiteState } from '../types/arnak';
import { TRAVEL_EMOJI, TRAVEL_LABEL_KO, assetUrl } from '../utils/assets';

export type ArnakHoverTarget =
  | { kind: 'card'; defId: string }
  | { kind: 'site'; site: BoardSlotSiteState }
  | { kind: 'guardian'; guardianId: string };

interface HoverPreviewOverlayProps {
  target: ArnakHoverTarget | null;
}

export function HoverPreviewOverlay({ target }: HoverPreviewOverlayProps) {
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

  const { site } = target;
  const def = site.siteDefId ? ALL_SITE_DEFS[site.siteDefId] : null;
  const slotMeta = SITE_SLOT_COSTS[site.slotId];
  const guard = site.guardianId ? GUARDIAN_MAP[site.guardianId] : null;
  const idol = site.idolId ? IDOL_MAP[site.idolId] : null;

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
            {def
              ? def.travelCost.map((t) => `${TRAVEL_EMOJI[t]} ${TRAVEL_LABEL_KO[t]}`).join(' + ')
              : slotMeta
                ? `나침반 ${slotMeta.compassCost} + ${slotMeta.travelCost.map((t) => TRAVEL_EMOJI[t]).join('')}`
                : ''}
          </div>
          {idol && <p>발견 보너스: 우상 1개 ({idol.textKo})</p>}
          {guard && <p className="is-warn">출현 수호자: {guard.nameKo} ({guard.boonTextKo})</p>}
        </div>
      </div>
    </div>
  );
}
