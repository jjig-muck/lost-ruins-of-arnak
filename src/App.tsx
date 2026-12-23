import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArnakBoardStage } from './components/ArnakBoardStage';
import { CampDrawer, type DrawerTab } from './components/CampDrawer';
import { CampaignModal } from './components/CampaignModal';
import { type BoardActionDialog, CardTravelModal } from './components/CardTravelModal';
import { ChoiceModal } from './components/ChoiceModal';
import { FinalScoreModal } from './components/FinalScoreModal';
import { type ArnakHoverTarget, HoverPreviewOverlay } from './components/HoverPreviewOverlay';
import { LobbyScreen } from './components/LobbyScreen';
import { MobileHandDock } from './components/MobileHandDock';
import { MobileHud } from './components/MobileHud';
import { ALL_CARD_DEFS } from './data/arnakCards';
import { ALL_SITE_DEFS } from './data/arnakTiles';
import { KUTIL_CHAPTERS, evaluateCampaignAchievements } from './data/kutilCampaign';
import { createInitialMeRecords, evaluateMeCampaignAchievements } from './data/missingExpeditionCampaign';
import {
  calculateFinalScores,
  clearPendingDigDiscount,
  createInitialGame,
  dismissCampaignStoryEvent,
  executeBuyArchiveArtifact,
  executeBuyCard,
  executeBuyExiledArtifact,
  executeBuyTempleTile,
  executeCallSpecialist,
  executeDig,
  executeDiscover,
  executeEndTurn,
  executeInstallMechanicCog,
  executeJournalistArticleAction,
  executeMechanicWheelAction,
  executeOvercomeGuardian,
  executeOvercomeLizardGuardian,
  executeOvercomeTunnelGuardian,
  executePerformMysticRitual,
  executePlaceIdolBonus,
  executePlayCard,
  executeRecallEagle,
  executeResearch,
  executeTakeDarkTablet,
  executeUseAssistant,
  executeUseExplorerSnack,
  executeUseGuardianBoon,
  getActivePlayer,
  requestPassWithKeepChoice,
  resolvePendingChoice,
} from './engine/arnakEngine';
import { runSingleSmartAiStep } from './engine/smartAiEngine';
import type {
  ArnakGameState,
  BoardSlotSiteState,
  CampaignProgress,
  CampaignSeries,
  ExpansionConfig,
  GameMode,
  KutilChapterId,
  LeaderId,
  MeChapterId,
  SmartAiDifficulty,
  TempleBoardId,
} from './types/arnak';
import { flyCardEffect, isFxOn, setFxOn, spawnBurstEffect } from './utils/arnakFx';
import { assetUrl } from './utils/assets';
import { isSoundEnabled, playSound, setSoundEnabled } from './utils/soundFx';
import {
  type SavedArnakSummary,
  clearArnakSave,
  loadArnakGame,
  loadCampaignProgress,
  resetCampaignProgress,
  saveArnakGame,
  saveCampaignProgress,
} from './utils/storage';

export function App() {
  const initialSave = useMemo(() => loadArnakGame(), []);
  const [savedSummary, setSavedSummary] = useState<SavedArnakSummary | null>(
    initialSave?.summary ?? null,
  );
  const [lobbyBoard, setLobbyBoard] = useState<TempleBoardId>('bird');
  const [lobbyMode, setLobbyMode] = useState<GameMode>('smart_ai');
  const [lobbyDiff, setLobbyDiff] = useState<number>(2);
  const [lobbyPlayerCount, setLobbyPlayerCount] = useState<2 | 3 | 4>(4);
  const [lobbyAiDiff, setLobbyAiDiff] = useState<SmartAiDifficulty>('expert');
  const [lobbyChapter, setLobbyChapter] = useState<KutilChapterId>(1);
  const [lobbyCampaignSeries, setLobbyCampaignSeries] = useState<CampaignSeries>('kutil');
  const [lobbyMeChapter, setLobbyMeChapter] = useState<MeChapterId>(1);
  const [lobbyExpansions, setLobbyExpansions] = useState<ExpansionConfig>({
    expeditionLeaders: true,
    redMoonStaff: false,
    missingExpedition: true,
    twistedPaths: true,
  });
  const [lobbyLeader, setLobbyLeader] = useState<LeaderId>('none');
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress>(() =>
    loadCampaignProgress(),
  );
  const [campaignInfoOpen, setCampaignInfoOpen] = useState(false);

  const [gameState, setGameState] = useState<ArnakGameState | null>(null);
  const gameStateRef = useRef<ArnakGameState | null>(null);
  gameStateRef.current = gameState;
  const [history, setHistory] = useState<ArnakGameState[]>([]);

  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [boardDialog, setBoardDialog] = useState<BoardActionDialog | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(null);
  const [hoverTarget, setHoverTarget] = useState<ArnakHoverTarget | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [fxOn, setFxOnState] = useState(() => isFxOn());
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const buildSaveSummary = useCallback((next: ArnakGameState) => ({
    savedAt: Date.now(),
    boardId: next.boardId,
    mode: next.mode,
    round: next.round,
    difficulty: next.rival.difficulty,
    idols: next.players[0]?.idolsOnBoard ?? 0,
    campaignChapter: next.campaign?.chapterId,
    campaignSeries: next.campaign?.series,
    meChapter: next.campaign?.meChapterId,
    playerCount: next.players.length,
    smartAiDifficulty: next.smartAiDifficulty,
    leaderId: next.players[0]?.leaderId,
    expansions: next.expansions,
  }), []);

  const commitState = useCallback((next: ArnakGameState, pushUndo = true) => {
    const prev = gameStateRef.current;
    if (prev && pushUndo) {
      setHistory((h) => [...h.slice(-24), prev]);
    }
    gameStateRef.current = next;
    setGameState(next);
    saveArnakGame(next);
    setSavedSummary(buildSaveSummary(next));
    // 캠페인 챕터 종료 시 진행도·업적·해금·구출 조수 영구 저장
    if (next.phase === 'game_over' && next.mode === 'campaign' && next.campaign) {
      const scores = calculateFinalScores(next);
      const myScore = scores.find((s) => !s.isRival)?.total ?? 0;
      const rvScore = scores.find((s) => s.isRival)?.total ?? 0;
      if (next.campaign.series === 'missing_expedition') {
        const meChId = next.campaign.meChapterId ?? 1;
        const doneAchIds = evaluateMeCampaignAchievements(next, myScore, rvScore)
          .filter((a) => a.done)
          .map((a) => a.id);
        setCampaignProgress((prev) => {
          const prevMeRecs = prev.meRecords ?? createInitialMeRecords();
          const prevRec = prevMeRecs[meChId];
          const mergedAch = Array.from(new Set([...prevRec.achievementsDone, ...doneAchIds]));
          const nextUnlocked = Math.min(6, Math.max(prev.meUnlockedChapter ?? 1, meChId + 1)) as MeChapterId;
          const updated: CampaignProgress = {
            ...prev,
            meUnlockedChapter: nextUnlocked,
            meRecords: {
              ...prevMeRecs,
              [meChId]: {
                cleared: true,
                bestScore: Math.max(prevRec.bestScore, myScore),
                achievementsDone: mergedAch,
              },
            },
          };
          saveCampaignProgress(updated);
          return updated;
        });
      } else {
        const chId = next.campaign.chapterId;
        const doneAchIds = evaluateCampaignAchievements(next)
          .filter((a) => a.done)
          .map((a) => a.id);
        setCampaignProgress((prev) => {
          const prevRec = prev.records[chId];
          const mergedAch = Array.from(new Set([...prevRec.achievementsDone, ...doneAchIds]));
          const nextUnlocked = Math.min(4, Math.max(prev.unlockedChapter, chId + 1)) as KutilChapterId;
          const updated: CampaignProgress = {
            ...prev,
            unlockedChapter: nextUnlocked,
            records: {
              ...prev.records,
              [chId]: {
                cleared: true,
                bestScore: Math.max(prevRec.bestScore, myScore),
                achievementsDone: mergedAch,
              },
            },
            carryOver: {
              carriedItemDefIds: prev.carryOver.carriedItemDefIds,
              rescuedAssistantDefId:
                next.campaign?.rescuedAssistantDefId ?? prev.carryOver.rescuedAssistantDefId,
            },
          };
          saveCampaignProgress(updated);
          return updated;
        });
      }
    }
  }, [buildSaveSummary]);

  // 사운드 & 선택 카드 정리
  useEffect(() => {
    if (!gameState) return;
    const p = gameState.mode === 'smart_ai' ? gameState.players[0] : getActivePlayer(gameState);
    if (selectedCardUid && !p.hand.some((c) => c.uid === selectedCardUid)) {
      setSelectedCardUid(null);
    }
  }, [gameState, selectedCardUid]);

  // 스마트 AI 자동 턴 진행 (2~4인전 · 플레이어와 100% 동일 규칙)
  const isAiTurn = Boolean(
    gameState &&
      gameState.mode === 'smart_ai' &&
      gameState.phase === 'playing' &&
      getActivePlayer(gameState).isAi,
  );
  useEffect(() => {
    if (!gameState || !isAiTurn) return;
    const delay = gameState.players[0]?.passed ? 140 : 420;
    const timer = window.setTimeout(() => {
      const step = runSingleSmartAiStep(gameState);
      if (step.highlightSiteId) {
        const el = document.querySelector<HTMLElement>(`[data-site-id="${step.highlightSiteId}"]`);
        spawnBurstEffect(el, `${step.actorName}: ${step.didPass ? '패스' : '행동!'}`, '#38bdf8', true);
      }
      playSound(step.didPass ? 'tap' : 'discover');
      showToast(`${step.actorName}: ${step.summaryKo}`);
      commitState(step.state, false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [gameState, isAiTurn, commitState, showToast]);

  const handleStartNew = () => {
    playSound('round');
    const fresh = createInitialGame({
      boardId: lobbyBoard,
      mode: lobbyMode,
      difficulty: lobbyDiff,
      playerCount: lobbyMode === 'smart_ai' || lobbyMode === 'hotseat' ? lobbyPlayerCount : 1,
      smartAiDifficulty: lobbyMode === 'smart_ai' ? lobbyAiDiff : undefined,
      campaignSeries: lobbyMode === 'campaign' ? lobbyCampaignSeries : undefined,
      campaignChapter: lobbyMode === 'campaign' && lobbyCampaignSeries === 'kutil' ? lobbyChapter : undefined,
      meChapter: lobbyMode === 'campaign' && lobbyCampaignSeries === 'missing_expedition' ? lobbyMeChapter : undefined,
      carryOver: lobbyMode === 'campaign' ? campaignProgress.carryOver : undefined,
      expansions: lobbyMode !== 'campaign' ? lobbyExpansions : undefined,
      playerLeaders:
        lobbyMode !== 'campaign' &&
        (lobbyExpansions.expeditionLeaders || lobbyExpansions.missingExpedition) &&
        lobbyLeader !== 'none'
          ? [lobbyLeader]
          : undefined,
    });
    setHistory([]);
    setSelectedCardUid(null);
    setBoardDialog(null);
    setDrawerTab(null);
    setCampaignInfoOpen(false);
    gameStateRef.current = fresh;
    setGameState(fresh);
    saveArnakGame(fresh);
    setSavedSummary(buildSaveSummary(fresh));
  };

  const handleProceedNextChapter = (
    nextChapter: KutilChapterId | MeChapterId,
    pickedItemDefId: string | null,
  ) => {
    const isMeSeries = gameState?.campaign?.series === 'missing_expedition';
    const nextCarryItems = pickedItemDefId
      ? Array.from(new Set([...campaignProgress.carryOver.carriedItemDefIds, pickedItemDefId]))
      : campaignProgress.carryOver.carriedItemDefIds;
    const rescuedAsst =
      gameState?.campaign?.rescuedAssistantDefId ?? campaignProgress.carryOver.rescuedAssistantDefId;
    const updatedProgress: CampaignProgress = isMeSeries
      ? {
          ...campaignProgress,
          meUnlockedChapter: Math.max(campaignProgress.meUnlockedChapter ?? 1, nextChapter) as MeChapterId,
          carryOver: {
            carriedItemDefIds: nextCarryItems,
            rescuedAssistantDefId: rescuedAsst,
          },
        }
      : {
          ...campaignProgress,
          unlockedChapter: Math.max(campaignProgress.unlockedChapter, nextChapter) as KutilChapterId,
          carryOver: {
            carriedItemDefIds: nextCarryItems,
            rescuedAssistantDefId: rescuedAsst,
          },
        };
    setCampaignProgress(updatedProgress);
    saveCampaignProgress(updatedProgress);
    setLobbyMode('campaign');
    if (isMeSeries) {
      setLobbyCampaignSeries('missing_expedition');
      setLobbyMeChapter(nextChapter as MeChapterId);
    } else {
      setLobbyCampaignSeries('kutil');
      setLobbyChapter(nextChapter as KutilChapterId);
      setLobbyDiff(KUTIL_CHAPTERS[nextChapter as KutilChapterId].defaultDifficulty);
    }

    const fresh = isMeSeries
      ? createInitialGame({
          mode: 'campaign',
          campaignSeries: 'missing_expedition',
          meChapter: nextChapter as MeChapterId,
          carryOver: updatedProgress.carryOver,
        })
      : createInitialGame({
          mode: 'campaign',
          campaignSeries: 'kutil',
          campaignChapter: nextChapter as KutilChapterId,
          difficulty: KUTIL_CHAPTERS[nextChapter as KutilChapterId].defaultDifficulty,
          carryOver: updatedProgress.carryOver,
        });
    setHistory([]);
    setSelectedCardUid(null);
    setBoardDialog(null);
    setDrawerTab(null);
    setCampaignInfoOpen(false);
    gameStateRef.current = fresh;
    setGameState(fresh);
    saveArnakGame(fresh);
    setSavedSummary(buildSaveSummary(fresh));
    playSound('round');
  };

  const handleResume = () => {
    const loaded = loadArnakGame();
    if (!loaded) {
      showToast('저장된 게임을 찾을 수 없습니다.');
      return;
    }
    playSound('tap');
    setHistory([]);
    setSelectedCardUid(null);
    setBoardDialog(null);
    setDrawerTab(null);
    gameStateRef.current = loaded.state;
    setGameState(loaded.state);
  };

  const handleTapSite = (site: BoardSlotSiteState) => {
    if (!gameState || isAiTurn) return;
    playSound('tap');
    if (
      gameState.pendingChoice?.kind === 'activate_site_free' ||
      gameState.pendingChoice?.kind === 'relocate_worker' ||
      gameState.pendingChoice?.kind === 'recall_worker' ||
      gameState.pendingChoice?.kind === 'move_guardian_and_activate' ||
      gameState.pendingChoice?.kind === 'overcome_guardian_free'
    ) {
      if (gameState.pendingChoice.kind === 'relocate_worker') {
        const pc = gameState.pendingChoice;
        const activePlayer = getActivePlayer(gameState);
        const fromSites = Object.values(gameState.boardSites).filter(
          (s) =>
            s.occupants.includes(activePlayer.index) &&
            (!pc.fromAllowedTiers || pc.fromAllowedTiers.includes(s.tier)),
        );
        if (fromSites.length > 1) {
          showToast('출발할 탐험가가 여러 명입니다. 선택 창에서 출발 위치를 먼저 고르세요.');
          return;
        }
      }
      if (gameState.pendingChoice.kind === 'move_guardian_and_activate') {
        const activePlayer = getActivePlayer(gameState);
        const myGuards = Object.values(gameState.boardSites).filter(
          (s) => s.guardianId !== null && s.occupants.includes(activePlayer.index),
        );
        if (myGuards.length > 1) {
          showToast('이동할 수호자가 여러 마리입니다. 선택 창에서 출발 수호자를 먼저 고르세요.');
          return;
        }
      }
      const res = resolvePendingChoice(gameState, { slotId: site.slotId });
      if (!res.ok) showToast(res.error ?? '해당 위치를 선택할 수 없습니다.');
      else {
        playSound('discover');
        commitState(res.state);
      }
      return;
    }
    setBoardDialog({ kind: 'site', site });
  };

  const handleTapMarketCard = (marketIndex: number) => {
    if (!gameState || isAiTurn) return;
    playSound('tap');
    if (
      gameState.pendingChoice?.kind === 'buy_with_discount' ||
      gameState.pendingChoice?.kind === 'el_exile_market_card' ||
      gameState.pendingChoice?.kind === 'el_use_market_item_effect' ||
      gameState.pendingChoice?.kind === 'el_swap_archive_artifact'
    ) {
      const res = resolvePendingChoice(gameState, { marketIndex });
      if (!res.ok) showToast(res.error ?? '선택할 수 없는 시장 카드입니다.');
      else {
        playSound('card');
        commitState(res.state);
      }
      return;
    }
    setBoardDialog({ kind: 'market', marketIndex });
  };

  const handlePlaySelectedCard = (uid: string, el: HTMLElement | null) => {
    if (!gameState || isAiTurn) return;
    const p = getActivePlayer(gameState);
    const c = p.hand.find((h) => h.uid === uid);
    const def = c ? ALL_CARD_DEFS[c.defId] : null;
    const res = executePlayCard(gameState, uid);
    if (!res.ok) {
      showToast(res.error ?? '카드를 사용할 수 없습니다.');
      return;
    }
    playSound(def?.isFreeAction ? 'resource' : 'card');
    if (el && def) {
      const stage = document.querySelector<HTMLElement>('.ak-board-stage');
      flyCardEffect(el, stage, assetUrl(def.imagePath));
      spawnBurstEffect(stage, def.nameKo, '#facc15', !def.isFreeAction);
    }
    setSelectedCardUid(null);
    commitState(res.state);
  };

  const handleEndTurn = () => {
    if (!gameState) return;
    const prevRivalCount = gameState.rival.revealed.length;
    const prevRound = gameState.round;
    const next = executeEndTurn(gameState);
    if (next.round !== prevRound) {
      playSound('round');
      showToast(`${next.round}라운드가 시작되었습니다!`);
    } else if (next.rival.lastPlacedSiteId) {
      const site = next.boardSites[next.rival.lastPlacedSiteId];
      const siteKo = site?.siteDefId
        ? (ALL_SITE_DEFS[site.siteDefId]?.nameKo ?? next.rival.lastPlacedSiteId)
        : next.rival.lastPlacedSiteId;
      playSound('discover');
      const el = document.querySelector<HTMLElement>(`[data-site-id="${next.rival.lastPlacedSiteId}"]`);
      spawnBurstEffect(el, 'AI 미플 배치!', '#e879f9', true);
      showToast(`AI 미플 배치: ${siteKo}`);
    } else if (next.rival.revealed.length > prevRivalCount) {
      const latestRival = next.rival.revealed[next.rival.revealed.length - 1];
      playSound('tap');
      showToast(`라이벌: ${latestRival.titleKo}`);
    } else {
      playSound('tap');
    }
    commitState(next);
  };

  const handlePass = () => {
    if (!gameState) return;
    const prevRound = gameState.round;
    const res = requestPassWithKeepChoice(gameState);
    if (!res.ok) {
      showToast(res.error ?? '패스할 수 없습니다.');
      return;
    }
    if (res.state.pendingChoice?.kind === 'keep_cards_on_pass') {
      playSound('tap');
      commitState(res.state, false);
      return;
    }
    playSound('round');
    if (res.state.round !== prevRound) {
      showToast(`라운드 종료 → ${res.state.round}라운드 시작!`);
    } else if (res.state.phase === 'game_over') {
      showToast('모든 탐험이 완료되었습니다!');
    }
    commitState(res.state);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    gameStateRef.current = prev;
    setGameState(prev);
    saveArnakGame(prev);
    setSavedSummary(buildSaveSummary(prev));
    setSelectedCardUid(null);
    setBoardDialog(null);
    playSound('tap');
    showToast('이전 상태로 되돌렸습니다.');
  };

  if (!gameState) {
    return (
      <div className="ak-device-shell">
        <div className="ak-mobile-frame">
          <LobbyScreen
            boardId={lobbyBoard}
            mode={lobbyMode}
            difficulty={lobbyDiff}
            playerCount={lobbyPlayerCount}
            smartAiDifficulty={lobbyAiDiff}
            selectedChapter={lobbyChapter}
            campaignProgress={campaignProgress}
            savedSummary={savedSummary}
            expansions={lobbyExpansions}
            selectedLeader={lobbyLeader}
            onChangeBoard={setLobbyBoard}
            onChangeMode={setLobbyMode}
            onChangeDifficulty={setLobbyDiff}
            onChangePlayerCount={setLobbyPlayerCount}
            onChangeSmartAiDifficulty={setLobbyAiDiff}
            selectedCampaignSeries={lobbyCampaignSeries}
            selectedMeChapter={lobbyMeChapter}
            onChangeChapter={setLobbyChapter}
            onChangeCampaignSeries={setLobbyCampaignSeries}
            onChangeMeChapter={setLobbyMeChapter}
            onChangeExpansions={setLobbyExpansions}
            onChangeLeader={setLobbyLeader}
            onResetCampaign={() => {
              const fresh = resetCampaignProgress();
              setCampaignProgress(fresh);
              setLobbyChapter(1);
              setLobbyMeChapter(1);
              showToast('캠페인 진행도가 초기화되었습니다.');
            }}
            onStartNew={handleStartNew}
            onResume={handleResume}
            onDiscardSave={() => {
              clearArnakSave();
              setSavedSummary(null);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="ak-device-shell">
      <div className="ak-mobile-frame">
        <MobileHud
          state={gameState}
          canUndo={history.length > 0 && !isAiTurn}
          soundOn={soundOn}
          onUndo={handleUndo}
          onToggleSound={() => {
            const next = !soundOn;
            setSoundEnabled(next);
            setSoundOn(next);
          }}
          onOpenMenu={() => setDrawerTab('menu')}
        />

        <main className="ak-main-stage">
          <ArnakBoardStage
            state={gameState}
            onTapMarketCard={handleTapMarketCard}
            onTapSite={handleTapSite}
            onTapResearch={() => {
              if (isAiTurn) return;
              playSound('tap');
              setBoardDialog({ kind: 'research' });
            }}
            onTapLizardGuardian={() => {
              if (isAiTurn) return;
              playSound('tap');
              setBoardDialog({ kind: 'lizard_guardian' });
            }}
            onTapTempleTile={(vp) => {
              if (isAiTurn) return;
              playSound('tap');
              setBoardDialog({ kind: 'temple', initialVp: vp });
            }}
            onTapAssistantSupply={() => {
              playSound('tap');
              setDrawerTab('rival');
            }}
            onTapCampaignBar={() => {
              playSound('tap');
              setCampaignInfoOpen(true);
            }}
            onCancelDigDiscount={() => {
              playSound('tap');
              commitState(clearPendingDigDiscount(gameState));
            }}
            onHoverTarget={setHoverTarget}
          />

          {toastMsg && (
            <div className="ak-toast" role="alert">
              {toastMsg}
            </div>
          )}
        </main>

        <MobileHandDock
          state={gameState}
          selectedCardUid={selectedCardUid}
          onSelectCard={(uid) => {
            playSound('tap');
            setSelectedCardUid((cur) => (cur === uid ? null : uid));
          }}
          onPlaySelectedCard={handlePlaySelectedCard}
          onOpenCamp={() => {
            playSound('tap');
            setDrawerTab('camp');
          }}
          onOpenResearch={() => {
            playSound('tap');
            setBoardDialog({ kind: 'research' });
          }}
          onEndTurn={handleEndTurn}
          onPass={handlePass}
          onHoverTarget={setHoverTarget}
        />

        <CardTravelModal
          dialog={boardDialog}
          state={gameState}
          onClose={() => setBoardDialog(null)}
          onConfirmDig={(slotId, cardUids, coins) => {
            const res = executeDig(gameState, slotId, cardUids, coins);
            if (!res.ok) showToast(res.error ?? '발굴 실패');
            else {
              playSound('resource');
              const el = document.querySelector<HTMLElement>(`[data-site-id="${slotId}"]`);
              spawnBurstEffect(el, '발굴 완료!', '#4ade80', true);
              commitState(res.state);
            }
          }}
          onConfirmDiscover={(slotId, cardUids, coins) => {
            const prevSite = gameState.boardSites[slotId];
            const res = executeDiscover(gameState, slotId, cardUids, coins);
            if (!res.ok) showToast(res.error ?? '탐험 실패');
            else {
              playSound('discover');
              const el = document.querySelector<HTMLElement>(`[data-site-id="${slotId}"]`);
              const idolCnt = prevSite?.idolIds.length ?? 0;
              const discoverLabel =
                idolCnt > 1
                  ? `유적 발견! +우상 ×${idolCnt}`
                  : idolCnt === 1
                    ? '유적 발견! +우상'
                    : prevSite?.bonusItemCard
                      ? '유적 발견! +보급 도구'
                      : '유적 발견!';
              spawnBurstEffect(el, discoverLabel, '#facc15', true);
              commitState(res.state);
            }
          }}
          onConfirmOvercomeGuardian={(slotId, cardUids, coins) => {
            const res = executeOvercomeGuardian(gameState, slotId, cardUids, coins);
            if (!res.ok) showToast(res.error ?? '수호자 극복 실패');
            else {
              playSound('guardian');
              const el = document.querySelector<HTMLElement>(`[data-site-id="${slotId}"]`);
              spawnBurstEffect(el, '수호자 극복! +5VP', '#fb923c', true);
              commitState(res.state);
            }
          }}
          onConfirmOvercomeLizardGuardian={(cardUids, coins) => {
            const res = executeOvercomeLizardGuardian(gameState, cardUids, coins);
            if (!res.ok) showToast(res.error ?? '도마뱀 수호자 극복 실패');
            else {
              playSound('guardian');
              const stage = document.querySelector<HTMLElement>('.ak-board-stage');
              spawnBurstEffect(stage, '도마뱀 수호자 극복! +5VP', '#fb923c', true);
              commitState(res.state);
            }
          }}
          onConfirmBuyMarket={(marketIndex) => {
            const res = executeBuyCard(gameState, marketIndex);
            if (!res.ok) showToast(res.error ?? '구매 실패');
            else {
              playSound('card');
              const el = document.querySelector<HTMLElement>(`[data-market-idx="${marketIndex}"]`);
              spawnBurstEffect(el, '구매 완료!', '#38bdf8', true);
              commitState(res.state);
            }
          }}
          onConfirmResearch={(track, optIdx) => {
            const res = executeResearch(gameState, track, optIdx);
            if (!res.ok) showToast(res.error ?? '연구 실패');
            else {
              playSound('research');
              const stage = document.querySelector<HTMLElement>('.ak-board-stage');
              spawnBurstEffect(stage, '연구 전진!', '#a78bfa', true);
              commitState(res.state);
            }
          }}
          onConfirmBuyTemple={(vp, variantId) => {
            const res = executeBuyTempleTile(gameState, vp, variantId);
            if (!res.ok) showToast(res.error ?? '사원 타일을 구매할 수 없습니다.');
            else {
              playSound('guardian');
              const stage = document.querySelector<HTMLElement>('.ak-board-stage');
              spawnBurstEffect(stage, `사원 타일 +${vp} VP!`, '#facc15', true);
              commitState(res.state);
            }
          }}
        />

        <CampDrawer
          openTab={drawerTab}
          state={gameState}
          soundOn={soundOn}
          fxOn={fxOn}
          onClose={() => setDrawerTab(null)}
          onChangeTab={setDrawerTab}
          onUseIdolBonus={(bonus) => {
            const res = executePlaceIdolBonus(gameState, bonus);
            if (!res.ok) showToast(res.error ?? '보너스 사용 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onUseAssistant={(idx, choice) => {
            const res = executeUseAssistant(gameState, idx, choice);
            if (!res.ok) showToast(res.error ?? '조수 사용 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onUseGuardianBoon={(idx) => {
            const res = executeUseGuardianBoon(gameState, idx);
            if (!res.ok) showToast(res.error ?? '축복 사용 불가');
            else {
              playSound('guardian');
              commitState(res.state);
            }
          }}
          onCallSpecialist={(stackIdx) => {
            const res = executeCallSpecialist(gameState, stackIdx);
            if (!res.ok) showToast(res.error ?? '전문가 호출 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onRecallEagle={() => {
            const res = executeRecallEagle(gameState);
            if (!res.ok) showToast(res.error ?? '매 호출 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onPerformRitual={(cost) => {
            const res = executePerformMysticRitual(gameState, cost);
            if (!res.ok) showToast(res.error ?? '의식 발동 불가');
            else {
              playSound('guardian');
              commitState(res.state);
            }
          }}
          onUseExplorerSnack={(fromSlotId, toSlotId, payCardUids, coinsForPlanes) => {
            const res = executeUseExplorerSnack(gameState, fromSlotId, toSlotId, payCardUids, coinsForPlanes);
            if (!res.ok) showToast(res.error ?? '간식 재이동 불가 (이동 카드 필요할 수 있음)');
            else {
              playSound('discover');
              commitState(res.state);
            }
          }}
          onBuyArchiveArtifact={(aIdx) => {
            const res = executeBuyArchiveArtifact(gameState, aIdx);
            if (!res.ok) showToast(res.error ?? '서고 유물 구매 불가');
            else {
              playSound('card');
              commitState(res.state);
            }
          }}
          onRotateMechanicWheel={() => {
            const res = executeMechanicWheelAction(gameState);
            if (!res.ok) showToast(res.error ?? '톱니바퀴 회전 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onInstallMechanicCog={(slotIdx) => {
            const res = executeInstallMechanicCog(gameState, slotIdx);
            if (!res.ok) showToast(res.error ?? '황금 톱니 장착 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onWriteJournalistArticle={(slotIdx) => {
            const res = executeJournalistArticleAction(gameState, slotIdx);
            if (!res.ok) showToast(res.error ?? '특종 기사 작성 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onTakeDarkTablet={() => {
            const res = executeTakeDarkTablet(gameState);
            if (!res.ok) showToast(res.error ?? '어둠의 석판 획득 불가');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
          onBuyExiledArtifact={(cardUid) => {
            const res = executeBuyExiledArtifact(gameState, cardUid);
            if (!res.ok) showToast(res.error ?? '추방 더미 유물 구매 불가');
            else {
              playSound('card');
              commitState(res.state);
            }
          }}
          onToggleSound={() => {
            const next = !soundOn;
            setSoundEnabled(next);
            setSoundOn(next);
          }}
          onToggleFx={() => {
            const next = !fxOn;
            setFxOn(next);
            setFxOnState(next);
          }}
          onRestart={handleStartNew}
          onBackToLobby={() => {
            setDrawerTab(null);
            gameStateRef.current = null;
            setGameState(null);
          }}
        />

        <ChoiceModal
          state={gameState}
          canUndo={history.length > 0 && !isAiTurn}
          onUndo={handleUndo}
          onResolve={(payload) => {
            const res = resolvePendingChoice(gameState, payload);
            if (!res.ok) showToast(res.error ?? '선택을 적용할 수 없습니다.');
            else {
              playSound('resource');
              commitState(res.state);
            }
          }}
        />

        <CampaignModal
          state={gameState}
          infoOpen={campaignInfoOpen}
          onDismissStory={() => {
            playSound('tap');
            commitState(dismissCampaignStoryEvent(gameState), false);
          }}
          onCloseInfo={() => setCampaignInfoOpen(false)}
          onOvercomeTunnel={(cardUids, coins) => {
            const res = executeOvercomeTunnelGuardian(gameState, cardUids, coins);
            if (!res.ok) showToast(res.error ?? '터널 관문 돌파 실패');
            else {
              playSound('guardian');
              const stage = document.querySelector<HTMLElement>('.ak-board-stage');
              spawnBurstEffect(stage, '관문 돌파! +5VP', '#fb923c', true);
              commitState(res.state);
            }
          }}
        />

        <FinalScoreModal
          state={gameState}
          onRestart={handleStartNew}
          onBackToLobby={() => {
            gameStateRef.current = null;
            setGameState(null);
          }}
          onProceedNextChapter={handleProceedNextChapter}
        />

        <HoverPreviewOverlay target={hoverTarget} boardId={gameState.boardId} />
      </div>
    </div>
  );
}

export default App;
