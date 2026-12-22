import { useEffect, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import {
  ALL_SITE_DEFS,
  ASSISTANT_MAP,
  GUARDIAN_MAP,
  IDOL_MAP,
  RESEARCH_BONUS_MAP,
  TEMPLE_REACH_VP_BY_BOARD,
  getSiteSlotMeta,
  getTempleTopTier,
} from '../data/arnakTiles';
import { KUTIL_CHAPTERS, getFloodedBasicSlots } from '../data/kutilCampaign';
import { ME_CHAPTERS } from '../data/missingExpeditionCampaign';
import {
  CAMERA_PRESETS,
  type CameraPresetId,
  LIZARD_GUARDIAN_COORD,
  LIZARD_IDOL_COORD,
  MONKEY_ARTIFACT_COORD,
  RESEARCH_SPACE_COORDS,
  SPIDER_IDOL_COORD,
  TEMPLE_OVERLAY_RECT,
  TREE_IDOL_COORDS,
  WATERFALL_SITE_COORD,
  getAssistantStackCoords,
  getBoardDimensions,
  getBoardSiteCoords,
  getMarketSlotCoords,
  getMoonStaffCoords,
  getTempleBonusTokenCoord,
  getTempleReachSlotCoords,
  getTempleTileCoords,
} from '../data/boardCoords';
import type { ArnakGameState, BoardSlotSiteState, TempleBoardId } from '../types/arnak';

function clampSpace(boardId: TempleBoardId, tier: number, rawSpace: number | undefined): number {
  const maxIdx = Math.max(0, (RESEARCH_SPACE_COORDS[boardId][tier]?.length ?? 1) - 1);
  return Math.max(0, Math.min(maxIdx, rawSpace ?? 0));
}
import {
  assetUrl,
  getBoardImage,
  getBookImage,
  getGlassImage,
  getTempleNameKo,
  getTempleOverlayImage,
  getWorkerImage,
} from '../utils/assets';
import type { ArnakHoverTarget } from './HoverPreviewOverlay';

interface ArnakBoardStageProps {
  state: ArnakGameState;
  onTapMarketCard: (marketIndex: number) => void;
  onTapSite: (site: BoardSlotSiteState) => void;
  onTapResearch: () => void;
  onTapLizardGuardian?: () => void;
  onTapTempleTile: (vp: 11 | 6 | 2) => void;
  onTapAssistantSupply: () => void;
  onTapCampaignBar: () => void;
  onCancelDigDiscount: () => void;
  onHoverTarget: (target: ArnakHoverTarget | null) => void;
}

export function ArnakBoardStage({
  state,
  onTapMarketCard,
  onTapSite,
  onTapResearch,
  onTapLizardGuardian,
  onTapTempleTile,
  onTapAssistantSupply,
  onTapCampaignBar,
  onCancelDigDiscount,
  onHoverTarget,
}: ArnakBoardStageProps) {
  const [preset, setPreset] = useState<CameraPresetId>('fit');
  const [extraScale, setExtraScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const didDragRef = useRef(false);
  const holdRef = useRef<number | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clearHold = () => {
    if (holdRef.current !== null) {
      window.clearTimeout(holdRef.current);
      holdRef.current = null;
    }
    onHoverTarget(null);
  };

  const startHold = (target: ArnakHoverTarget) => {
    clearHold();
    holdRef.current = window.setTimeout(() => {
      onHoverTarget(target);
    }, 160);
  };

  const isSquareBoard = state.boardId === 'owl' || state.boardId === 'spider';
  const activePreset = CAMERA_PRESETS.find((p) => p.id === preset) ?? CAMERA_PRESETS[0];
  const boardDims = getBoardDimensions(state.boardId);
  const boardAspect = boardDims.width / boardDims.height;
  const vw = viewportSize.w;
  const vh = viewportSize.h;
  const baseW = vw > 0 && vh > 0 ? Math.min(vw, vh * boardAspect) : 0;
  const baseH = baseW / boardAspect;
  const fitWidthScale = baseW > 0 ? Math.max(1, vw / baseW) : 1;
  const baseScale =
    preset === 'fit'
      ? fitWidthScale
      : preset === 'all'
        ? 1
        : Math.max(fitWidthScale, activePreset.scale);
  const finalScale = Math.min(2.8, Math.max(1, baseScale * extraScale));
  const maxPanX = vw > 0 && baseW > 0 ? Math.max(0, (baseW * finalScale - vw) / 2 + 8) : 260;
  const maxPanY = vh > 0 && baseH > 0 ? Math.max(0, (baseH * finalScale - vh) / 2 + 24) : 380;

  const applyPreset = (id: CameraPresetId) => {
    setPreset(id);
    setExtraScale(1);
    setPan({ x: 0, y: 0 });
  };

  const researchSpaceCoords = RESEARCH_SPACE_COORDS[state.boardId];
  const topTier = getTempleTopTier(state.boardId);
  const reachVps = TEMPLE_REACH_VP_BY_BOARD[state.boardId];
  const templeOverlayImg = getTempleOverlayImage(state.boardId);
  const moonCoords = getMoonStaffCoords(state.boardId);
  const marketCoords = getMarketSlotCoords(state.boardId);
  const siteCoords = getBoardSiteCoords(state.boardId);
  const assistantCoords = getAssistantStackCoords(state.boardId);
  const templeTileCoords = getTempleTileCoords(state.boardId);
  const reachSlotCoords = getTempleReachSlotCoords(state.boardId);
  const bonusTokenCoord = getTempleBonusTokenCoord(state.boardId);
  const moonCoord = moonCoords[Math.max(0, Math.min(4, state.round - 1))];

  return (
    <div className="ak-board-stage">
      {/* 원탭 카메라 프리셋 + 줌 컨트롤 바 */}
      <div className="ak-cam-bar">
        <div className="ak-cam-presets" role="tablist" aria-label="보드 카메라 구역">
          {CAMERA_PRESETS.map((cp) => (
            <button
              key={cp.id}
              type="button"
              role="tab"
              aria-selected={preset === cp.id}
              className={`ak-cam-btn ${preset === cp.id ? 'is-active' : ''}`}
              onClick={() => applyPreset(cp.id)}
            >
              {cp.labelKo}
            </button>
          ))}
        </div>

        <div className="ak-zoom-btns">
          <button
            type="button"
            className="ak-zoom-ic"
            onClick={() => setExtraScale((s) => Math.max(0.65, Number((s - 0.25).toFixed(2))))}
            aria-label="축소"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="ak-zoom-ic"
            onClick={() => applyPreset('fit')}
            aria-label="가로 맞춤"
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            className="ak-zoom-ic"
            onClick={() => setExtraScale((s) => Math.min(1.6, Number((s + 0.25).toFixed(2))))}
            aria-label="확대"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* 캠페인 현황 바 (쿠틸 교수 수색 / 실종된 탐험대 6챕터) */}
      {state.mode === 'campaign' && state.campaign && (
        <button type="button" className="ak-campaign-bar" onClick={onTapCampaignBar}>
          <span className="ak-cb-title">
            {state.campaign.series === 'missing_expedition'
              ? `🧭 ${ME_CHAPTERS[state.campaign.meChapterId ?? 1].titleKo}`
              : `📖 ${KUTIL_CHAPTERS[state.campaign.chapterId].titleKo}`}
          </span>
          <span className="ak-cb-meta">
            {state.campaign.series === 'missing_expedition'
              ? '브리핑·업적'
              : state.campaign.chapterId === 3
                ? `터널 ${state.campaign.tunnelGuardians.filter((t) => t.cleared).length}/3`
                : state.campaign.chapterId === 4
                  ? `🌊 밀물 Lv.${state.campaign.floodLevel}`
                  : state.campaign.chapterId === 2
                    ? `보급 ${state.campaign.supplyItemsCollected}개`
                    : '브리핑·업적'}
          </span>
        </button>
      )}

      {/* 할인 발굴 진행 중 안내 배너 */}
      {state.pendingDigDiscount && (
        <div className="ak-dig-discount-banner">
          <span>
            할인 발굴 중 ({state.pendingDigDiscount.sourceLabel}) · 보드에서 발굴지를 선택하세요
          </span>
          <button type="button" className="ak-btn ak-btn-ghost ak-xs-btn" onClick={onCancelDigDiscount}>
            취소/종료
          </button>
        </div>
      )}

      {/* 보드 뷰포트 (드래그 팬 지원) */}
      <div
        ref={viewportRef}
        className="ak-board-viewport"
        onClickCapture={(e) => {
          if (didDragRef.current) {
            e.stopPropagation();
            e.preventDefault();
            didDragRef.current = false;
          }
        }}
        onPointerDown={(e) => {
          didDragRef.current = false;
          if (finalScale <= 1.02) return;
          dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
          setIsDragging(true);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (Math.hypot(dx, dy) >= 8) {
            didDragRef.current = true;
            clearHold();
          }
          setPan({
            x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.origX + dx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.origY + dy)),
          });
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
          setIsDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
          setIsDragging(false);
        }}
        onPointerLeave={() => {
          if (dragRef.current.active) {
            dragRef.current.active = false;
            setIsDragging(false);
          }
        }}
      >
        <div
          className={`ak-board-canvas ${isSquareBoard ? 'is-square' : ''} ${isDragging ? 'is-dragging' : ''}`}
          style={{
            transformOrigin: `${activePreset.focusX * 100}% ${activePreset.focusY * 100}%`,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${finalScale})`,
          }}
        >
          <img
            src={getBoardImage(state.boardId)}
            alt={`아르낙 ${getTempleNameKo(state.boardId)} 보드`}
            className="ak-board-img"
            draggable={false}
          />

          {/* 확장 사원(원숭이·도마뱀) 우측 연구 트랙 실물 오버레이 */}
          {templeOverlayImg && (
            <img
              src={templeOverlayImg}
              alt={`${getTempleNameKo(state.boardId)} 연구 트랙`}
              className="ak-temple-overlay-img"
              style={{
                left: `${TEMPLE_OVERLAY_RECT.left * 100}%`,
                top: `${TEMPLE_OVERLAY_RECT.top * 100}%`,
                width: `${TEMPLE_OVERLAY_RECT.width * 100}%`,
                height: `${TEMPLE_OVERLAY_RECT.height * 100}%`,
              }}
              draggable={false}
            />
          )}

          {/* 원숭이 사원: 유물 칸 카드 렌더링 */}
          {state.boardId === 'monkey' && state.monkeyTrackArtifact && (() => {
            const artDef = ALL_CARD_DEFS[state.monkeyTrackArtifact.defId];
            if (!artDef) return null;
            return (
              <button
                type="button"
                className="ak-monkey-artifact-pin"
                style={{
                  left: `${MONKEY_ARTIFACT_COORD.x * 100}%`,
                  top: `${MONKEY_ARTIFACT_COORD.y * 100}%`,
                }}
                onClick={onTapResearch}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') onHoverTarget({ kind: 'card', defId: artDef.id });
                }}
                onPointerLeave={() => onHoverTarget(null)}
                onTouchStart={() => startHold({ kind: 'card', defId: artDef.id })}
                onTouchEnd={clearHold}
                onTouchCancel={clearHold}
                aria-label={`원숭이 사원 유물: ${artDef.nameKo}`}
              >
                <img src={assetUrl(artDef.imagePath)} alt={artDef.nameKo} draggable={false} />
                <span>무료 발동</span>
              </button>
            );
          })()}

          {/* 도마뱀 사원: 4단계 수호자 및 6단계 우상 렌더링 */}
          {state.boardId === 'lizard' && state.lizardTrackGuardianId && (() => {
            const gDef = GUARDIAN_MAP[state.lizardTrackGuardianId];
            if (!gDef) return null;
            return (
              <button
                type="button"
                className="ak-lizard-guardian-pin"
                style={{
                  left: `${LIZARD_GUARDIAN_COORD.x * 100}%`,
                  top: `${LIZARD_GUARDIAN_COORD.y * 100}%`,
                }}
                onClick={() => {
                  clearHold();
                  if (onTapLizardGuardian) onTapLizardGuardian();
                  else onTapResearch();
                }}
                aria-label={`도마뱀 사원 수호자: ${gDef.nameKo} (극복 필요)`}
              >
                <img src={assetUrl(gDef.imagePath)} alt={gDef.nameKo} draggable={false} />
                <span>⚠ 극복 필요</span>
              </button>
            );
          })()}

          {state.boardId === 'lizard' && state.lizardTrackIdolId && (() => {
            const idol = IDOL_MAP[state.lizardTrackIdolId];
            return (
              <div
                className="ak-lizard-idol-pin"
                style={{
                  left: `${LIZARD_IDOL_COORD.x * 100}%`,
                  top: `${LIZARD_IDOL_COORD.y * 100}%`,
                }}
                title={idol?.nameKo ?? '우상'}
              >
                <img src={assetUrl(idol?.imagePath ?? 'tokens/idol-back.png')} alt="도마뱀 사원 우상" draggable={false} />
              </div>
            );
          })()}

          {/* 나무 사원: 연구 트랙 우상 2개 */}
          {state.boardId === 'tree' &&
            state.treeTrackIdols?.map((idolId, idx) => {
              if (!idolId) return null;
              const coord = TREE_IDOL_COORDS[idx];
              const idol = IDOL_MAP[idolId];
              if (!coord) return null;
              return (
                <div
                  key={`tree-idol-${idx}`}
                  className="ak-lizard-idol-pin"
                  style={{ left: `${coord.x * 100}%`, top: `${coord.y * 100}%` }}
                  title={idol?.nameKo ?? '나무 사원 우상'}
                >
                  <img src={assetUrl(idol?.imagePath ?? 'tokens/idol-back.png')} alt="나무 사원 우상" draggable={false} />
                </div>
              );
            })}

          {/* 폭포 사원: 중간 I단계 유적지 */}
          {state.boardId === 'waterfall' && state.waterfallSiteDefId && (() => {
            const wfSite = ALL_SITE_DEFS[state.waterfallSiteDefId];
            if (!wfSite?.imagePath) return null;
            return (
              <button
                type="button"
                className="ak-monkey-artifact-pin"
                style={{
                  left: `${WATERFALL_SITE_COORD.x * 100}%`,
                  top: `${WATERFALL_SITE_COORD.y * 100}%`,
                }}
                onClick={onTapResearch}
                aria-label={`폭포 사원 유적지: ${wfSite.nameKo}`}
              >
                <img src={assetUrl(wfSite.imagePath)} alt={wfSite.nameKo} draggable={false} />
                <span>5단계 보상</span>
              </button>
            );
          })()}

          {/* 거미 사원: 연구 트랙 우상 1개 + 유물 제단 현황 배지 */}
          {state.boardId === 'spider' && state.spiderTrackIdolId && (() => {
            const idol = IDOL_MAP[state.spiderTrackIdolId];
            return (
              <div
                className="ak-lizard-idol-pin"
                style={{ left: `${SPIDER_IDOL_COORD.x * 100}%`, top: `${SPIDER_IDOL_COORD.y * 100}%` }}
                title={idol?.nameKo ?? '거미 사원 우상'}
              >
                <img src={assetUrl(idol?.imagePath ?? 'tokens/idol-back.png')} alt="거미 사원 우상" draggable={false} />
              </div>
            );
          })()}
          {state.boardId === 'spider' && state.spiderAltars && state.spiderAltars.length > 0 && (
            <button
              type="button"
              className="ak-campaign-bar"
              style={{ position: 'absolute', right: '2%', top: '31%', width: 'auto', padding: '3px 7px', fontSize: 10, zIndex: 20 }}
              onClick={onTapResearch}
            >
              🕷️ 제단 {state.spiderAltars.filter((a) => a.claimedBy.length > 0).length}/{state.spiderAltars.length}
            </button>
          )}

          {/* 달 지팡이 라운드 마커 */}
          <img
            src={assetUrl('tokens/moon-staff.png')}
            alt={`${state.round}라운드`}
            className="ak-moon-staff"
            style={{ left: `${moonCoord.x * 100}%`, top: `${moonCoord.y * 100}%` }}
            draggable={false}
          />

          {/* 상단 카드 시장 6슬롯 */}
          {state.market.map((card, idx) => {
            const coord = marketCoords[idx];
            if (!coord || !card) return null;
            const def = ALL_CARD_DEFS[card.defId];
            if (!def) return null;

            return (
              <button
                key={`${card.uid}-${idx}`}
                type="button"
                data-market-idx={idx}
                className={`ak-market-slot ${def.kind === 'artifact' ? 'is-artifact' : 'is-item'}`}
                style={{ left: `${coord.x * 100}%`, top: `${coord.y * 100}%` }}
                onClick={() => {
                  clearHold();
                  onTapMarketCard(idx);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') onHoverTarget({ kind: 'card', defId: def.id });
                }}
                onPointerLeave={() => onHoverTarget(null)}
                onTouchStart={() => startHold({ kind: 'card', defId: def.id })}
                onTouchEnd={clearHold}
                onTouchCancel={clearHold}
                aria-label={`${def.nameKo} (비용 ${def.cost})`}
              >
                <img src={assetUrl(def.imagePath)} alt={def.nameKo} draggable={false} />
                <span className="ak-market-cost">
                  <img
                    src={assetUrl(def.kind === 'item' ? 'tokens/coin.png' : 'tokens/compass.png')}
                    alt=""
                    className="ak-mini-ic"
                  />
                  {def.cost}
                </span>
              </button>
            );
          })}

          {/* 17개 발굴지 슬롯 (기본 5 + I단계 8 + II단계 4) */}
          {Object.values(state.boardSites).map((site) => {
            const coord = siteCoords[site.slotId];
            if (!coord) return null;
            const def = site.siteDefId ? ALL_SITE_DEFS[site.siteDefId] : null;
            const slotMeta = getSiteSlotMeta(state.boardId, site.slotId);
            const isHighlighted =
              state.pendingDigDiscount !== null ||
              state.pendingChoice?.kind === 'activate_site_free' ||
              state.pendingChoice?.kind === 'relocate_worker' ||
              state.pendingChoice?.kind === 'recall_worker' ||
              state.pendingChoice?.kind === 'move_guardian_and_activate' ||
              (state.pendingChoice?.kind === 'overcome_guardian_free' && site.guardianId !== null);

            const hasRivalWorker = site.occupants.includes(-1);
            const isRivalRecent = state.rival.lastPlacedSiteId === site.slotId;
            const isFloodedBasic =
              state.mode === 'campaign' &&
              (state.campaign?.series ?? 'kutil') === 'kutil' &&
              state.campaign?.chapterId === 4 &&
              getFloodedBasicSlots(state.campaign.floodLevel).includes(site.slotId);

            return (
              <button
                key={site.slotId}
                type="button"
                data-site-id={site.slotId}
                className={[
                  'ak-site-slot',
                  `is-${site.tier}`,
                  def ? 'is-revealed' : 'is-hidden',
                  site.guardianId ? 'has-guardian' : '',
                  hasRivalWorker ? 'has-rival-worker' : '',
                  isRivalRecent ? 'is-rival-recent' : '',
                  isHighlighted ? 'is-choice-glow' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ left: `${coord.x * 100}%`, top: `${coord.y * 100}%` }}
                onClick={() => {
                  clearHold();
                  onTapSite(site);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') onHoverTarget({ kind: 'site', site });
                }}
                onPointerLeave={() => onHoverTarget(null)}
                onTouchStart={() => startHold({ kind: 'site', site })}
                onTouchEnd={clearHold}
                onTouchCancel={clearHold}
                aria-label={def ? def.nameKo : `${site.slotId} 미개척지`}
              >
                {def?.imagePath && (
                  <img
                    src={assetUrl(def.imagePath)}
                    alt={def.nameKo}
                    className="ak-site-tile-img"
                    draggable={false}
                  />
                )}

                {!def && slotMeta && (
                  <span className="ak-unexplored-badge">
                    <img src={assetUrl('tokens/compass.png')} alt="" className="ak-mini-ic" />
                    {slotMeta.compassCost}
                  </span>
                )}

                {site.idolIds.length > 0 && (
                  <div className="ak-site-idol-wrap">
                    <img
                      src={assetUrl('tokens/idol-back.png')}
                      alt={`우상 ${site.idolIds.length}개`}
                      className="ak-site-idol"
                      draggable={false}
                    />
                    {site.idolIds.length > 1 && (
                      <span className="ak-site-idol-cnt">×{site.idolIds.length}</span>
                    )}
                  </div>
                )}

                {site.bonusItemCard && (
                  <img
                    src={assetUrl(ALL_CARD_DEFS[site.bonusItemCard.defId].imagePath)}
                    alt={`보급 도구: ${ALL_CARD_DEFS[site.bonusItemCard.defId].nameKo}`}
                    className="ak-site-bonus-item"
                    draggable={false}
                  />
                )}

                {isFloodedBasic && (
                  <span className="ak-flood-chip" title="침수됨: 배 이동 필요">
                    🌊배
                  </span>
                )}

                {site.guardianId && (
                  <img
                    src={assetUrl(GUARDIAN_MAP[site.guardianId].imagePath)}
                    alt={GUARDIAN_MAP[site.guardianId].nameKo}
                    className="ak-site-guardian"
                    draggable={false}
                  />
                )}

                {site.tier === 'basic' && (site.maxOccupants ?? 1) === 2 && site.occupants.length === 1 && !isFloodedBasic && (
                  <span className="ak-second-slot-chip" title="2번째 칸 개방 (신발 2개 필요)">
                    +🥾🥾
                  </span>
                )}

                {site.occupants.length > 0 && (
                  <div className="ak-site-workers">
                    {site.occupants.map((occ, wIdx) => {
                      const isRival = occ === -1;
                      const occPlayer = !isRival ? state.players[occ] : null;
                      const badgeText = isRival
                        ? 'AI'
                        : state.mode === 'smart_ai'
                          ? occ === 0
                            ? '나'
                            : (occPlayer?.name.replace(/^AI\s*/, '').slice(0, 2) ?? 'AI')
                          : state.players.length > 1
                            ? `P${occ + 1}`
                            : '나';
                      return (
                        <div
                          key={wIdx}
                          className={`ak-worker-pin ${isRival ? 'is-rival' : 'is-player'}`}
                        >
                          <img
                            src={getWorkerImage(isRival ? 'rival' : state.players[occ].color)}
                            alt={isRival ? 'AI 미플' : occPlayer?.name ?? '탐험가'}
                            draggable={false}
                          />
                          <span>{badgeText}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </button>
            );
          })}

          {/* 연구 트랙 돋보기 · 노트북 마커 및 보너스 토큰 (칸별 정밀 위치) */}
          {researchSpaceCoords.slice(0, topTier).map((spaces, tier) =>
            spaces.map((pt, spaceIdx) => {
              const playersGlassHere = state.players.filter(
                (p) => p.glassTier === tier && clampSpace(state.boardId, tier, p.glassSpace) === spaceIdx,
              );
              const playersBookHere = state.players.filter(
                (p) => p.bookTier === tier && clampSpace(state.boardId, tier, p.bookSpace) === spaceIdx,
              );
              const rivalGlassHere =
                state.rival.active &&
                state.rival.glassTier === tier &&
                clampSpace(state.boardId, tier, state.rival.glassSpace) === spaceIdx;
              const bonusTokensHere = state.researchBonusSlots.filter(
                (b) => b.tier === tier && b.slotIndex === spaceIdx && b.tokenId !== null && !b.faceDown,
              );
              const firstBonus = bonusTokensHere[0];
              const snakeAsstCount =
                state.boardId === 'snake' && tier === 4 && spaceIdx === 0
                  ? (state.snakeTrackAssistants?.length ?? 0)
                  : 0;
              const colClass = spaces.length === 3 ? 'is-cols-3' : spaces.length === 2 ? 'is-cols-2' : '';

              return (
                <button
                  key={`${tier}-${spaceIdx}`}
                  type="button"
                  data-research-tier={tier}
                  data-research-space={spaceIdx}
                  className={`ak-research-node ${colClass}`}
                  style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                  onClick={onTapResearch}
                  aria-label={`연구 트랙 ${tier}단계 ${spaces.length > 1 ? `${spaceIdx + 1}번 칸` : ''}`}
                >
                  {firstBonus && firstBonus.tokenId && (
                    <div className="ak-res-token-wrap">
                      <img
                        src={assetUrl(RESEARCH_BONUS_MAP[firstBonus.tokenId].imagePath)}
                        alt="연구 보너스"
                        className="ak-res-token-badge"
                        draggable={false}
                      />
                      {bonusTokensHere.length > 1 && (
                        <span className="ak-res-token-cnt">×{bonusTokensHere.length}</span>
                      )}
                    </div>
                  )}
                  {snakeAsstCount > 0 && (
                    <span className="ak-snake-asst-pill" title="뱀 사원 4단계 구출 조수">
                      👤×{snakeAsstCount}
                    </span>
                  )}
                  <div className="ak-research-markers">
                    {playersGlassHere.map((p) => (
                      <img
                        key={`g-${p.index}`}
                        src={getGlassImage(p.color)}
                        alt={`${p.name} 돋보기`}
                        className="ak-marker-glass"
                        draggable={false}
                      />
                    ))}
                    {playersBookHere.map((p) => (
                      <img
                        key={`b-${p.index}`}
                        src={getBookImage(p.color)}
                        alt={`${p.name} 노트북`}
                        className="ak-marker-book"
                        draggable={false}
                      />
                    ))}
                    {rivalGlassHere && (
                      <img
                        src={assetUrl('solo/rival-icon.png')}
                        alt="라이벌 연구"
                        className="ak-marker-rival"
                        draggable={false}
                      />
                    )}
                  </div>
                </button>
              );
            }),
          )}

          {/* 사원 정상 돋보기 4홈 */}
          {reachSlotCoords.map((pt, reachIdx) => {
            const playersHere = state.players.filter(
              (p) => p.glassTier === topTier && (p.templeReachOrder ?? 0) === reachIdx,
            );
            const rivalHere =
              state.rival.active &&
              state.rival.glassTier === topTier &&
              (state.rival.templeReachOrder ?? 0) === reachIdx;

            return (
              <button
                key={`temple-reach-${reachIdx}`}
                type="button"
                data-research-tier={topTier}
                data-research-space={reachIdx}
                className="ak-research-node is-temple-slot"
                style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                onClick={onTapResearch}
                aria-label={`사원 정상 ${reachVps[reachIdx]}점 칸`}
              >
                <div className="ak-research-markers">
                  {playersHere.map((p) => (
                    <img
                      key={`g8-${p.index}`}
                      src={getGlassImage(p.color)}
                      alt={`${p.name} 돋보기`}
                      className="ak-marker-glass"
                      draggable={false}
                    />
                  ))}
                  {rivalHere && (
                    <img
                      src={assetUrl('solo/rival-icon.png')}
                      alt="라이벌 정상"
                      className="ak-marker-rival"
                      draggable={false}
                    />
                  )}
                </div>
              </button>
            );
          })}

          {/* 사원 정상 우측 뒷면 보너스 토큰 슬롯 */}
          {(() => {
            const faceDownTokens = state.researchBonusSlots.filter(
              (b) => b.tier === topTier && b.faceDown && b.tokenId !== null,
            );
            if (faceDownTokens.length === 0) return null;
            return (
              <button
                type="button"
                data-research-tier={topTier}
                data-research-token="facedown"
                className="ak-research-node is-temple-token"
                style={{
                  left: `${bonusTokenCoord.x * 100}%`,
                  top: `${bonusTokenCoord.y * 100}%`,
                }}
                onClick={onTapResearch}
                aria-label={`사원 정상 보너스 토큰 ${faceDownTokens.length}개`}
              >
                <div className="ak-res-token-wrap">
                  <img
                    src={assetUrl('tokens/research-19.jpg')}
                    alt="사원 정상 보너스"
                    className="ak-res-token-badge"
                    draggable={false}
                  />
                  {faceDownTokens.length > 1 && (
                    <span className="ak-res-token-cnt">×{faceDownTokens.length}</span>
                  )}
                </div>
              </button>
            );
          })()}

          {/* 사원 승점 타일 3종 (11 / 6 / 2 VP) */}
          {(['vp11', 'vp6', 'vp2'] as const).map((k) => {
            const vpNum = k === 'vp11' ? 11 : k === 'vp6' ? 6 : 2;
            const coord = templeTileCoords[k];
            const rem = state.templeSupply[k];
            return (
              <button
                key={k}
                type="button"
                className="ak-temple-tile-btn"
                style={{ left: `${coord.x * 100}%`, top: `${coord.y * 100}%` }}
                disabled={rem <= 0}
                onClick={() => onTapTempleTile(vpNum)}
                aria-label={`사원 타일 ${vpNum}점 (남은 ${rem}개)`}
              >
                <img
                  src={assetUrl(`tokens/temple-${vpNum}-1.png`)}
                  alt={`${vpNum}점 사원 타일`}
                  draggable={false}
                />
                <span>×{rem}</span>
              </button>
            );
          })}

          {/* 조수 공급처 3더미 (세로 보드 인쇄 칸에만 표시 · 부엉이/거미 정사각형 보드는 외부 공급 바로 분리) */}
          {!isSquareBoard &&
            state.assistantStacks.map((stack, sIdx) => {
              const topId = stack[0];
              const coord = assistantCoords[sIdx];
              if (!topId || !coord) return null;
              const def = ASSISTANT_MAP[topId];
              return (
                <button
                  key={sIdx}
                  type="button"
                  className="ak-board-assistant"
                  style={{ left: `${coord.x * 100}%`, top: `${coord.y * 100}%` }}
                  onClick={() => {
                    clearHold();
                    onTapAssistantSupply();
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'touch') {
                      onHoverTarget({ kind: 'assistant', defId: topId, remaining: stack.length });
                    }
                  }}
                  onPointerLeave={() => onHoverTarget(null)}
                  onTouchStart={() => startHold({ kind: 'assistant', defId: topId, remaining: stack.length })}
                  onTouchEnd={clearHold}
                  onTouchCancel={clearHold}
                  aria-label={`조수 공급처: ${def.nameKo} (${stack.length}명 남음)`}
                >
                  <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} draggable={false} />
                  <span>{stack.length}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* 부엉이·거미 정사각형 풀 보드 전용 외부 조수 공급 바 (연구 트랙 시작점 가림 방지) */}
      {isSquareBoard && (
        <div className="ak-external-assistants-bar" aria-label="조수 공급처">
          {state.assistantStacks.map((stack, sIdx) => {
            const topId = stack[0];
            if (!topId) {
              return (
                <button
                  key={sIdx}
                  type="button"
                  className="ak-ext-asst-chip"
                  onClick={onTapAssistantSupply}
                  aria-label={`조수 더미 ${sIdx + 1} 비어 있음`}
                >
                  <span className="ak-ext-asst-name">더미 {sIdx + 1} 비어있음</span>
                  <span className="ak-ext-asst-cnt">0</span>
                </button>
              );
            }
            const def = ASSISTANT_MAP[topId];
            return (
              <button
                key={sIdx}
                type="button"
                className="ak-ext-asst-chip"
                onClick={() => {
                  clearHold();
                  onTapAssistantSupply();
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') {
                    onHoverTarget({ kind: 'assistant', defId: topId, remaining: stack.length });
                  }
                }}
                onPointerLeave={() => onHoverTarget(null)}
                onTouchStart={() => startHold({ kind: 'assistant', defId: topId, remaining: stack.length })}
                onTouchEnd={clearHold}
                onTouchCancel={clearHold}
                aria-label={`조수 공급처: ${def.nameKo} (${stack.length}명 남음)`}
              >
                <img src={assetUrl(def.silverImagePath)} alt={def.nameKo} draggable={false} />
                <span className="ak-ext-asst-name">{def.nameKo}</span>
                <span className="ak-ext-asst-cnt">×{stack.length}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
