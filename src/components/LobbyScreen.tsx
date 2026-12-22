import { BookOpen, Compass, Flame, Lock, Play, RotateCcw, Shield, Sparkles, Star, Users } from 'lucide-react';
import {
  PERSONA_DESC_KO,
  PERSONA_LABELS_KO,
  SMART_AI_DIFFICULTY_LIST,
  SMART_AI_DIFFICULTY_META,
} from '../data/aiWeights';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ASSISTANT_MAP } from '../data/arnakTiles';
import { ALL_LEADER_DEFS, ALL_LEADER_MAP, ME_LEADER_DEFS } from '../data/expansionMeData';
import { KUTIL_CHAPTER_LIST, KUTIL_CHAPTERS } from '../data/kutilCampaign';
import { ME_CHAPTER_LIST, ME_CHAPTERS, getMeUnlockedChapter } from '../data/missingExpeditionCampaign';
import type {
  CampaignProgress,
  CampaignSeries,
  ExpansionConfig,
  GameMode,
  KutilChapterId,
  LeaderId,
  MeChapterId,
  SmartAiDifficulty,
  SmartAiPersona,
  TempleBoardId,
} from '../types/arnak';
import { assetUrl, getTempleNameKo } from '../utils/assets';
import type { SavedArnakSummary } from '../utils/storage';

interface LobbyScreenProps {
  boardId: TempleBoardId;
  mode: GameMode;
  difficulty: number;
  playerCount: 2 | 3 | 4;
  smartAiDifficulty: SmartAiDifficulty;
  selectedChapter: KutilChapterId;
  selectedCampaignSeries: CampaignSeries;
  selectedMeChapter: MeChapterId;
  campaignProgress: CampaignProgress;
  savedSummary: SavedArnakSummary | null;
  expansions: ExpansionConfig;
  selectedLeader: LeaderId;
  onChangeBoard: (b: TempleBoardId) => void;
  onChangeMode: (m: GameMode) => void;
  onChangeDifficulty: (d: number) => void;
  onChangePlayerCount: (n: 2 | 3 | 4) => void;
  onChangeSmartAiDifficulty: (d: SmartAiDifficulty) => void;
  onChangeChapter: (ch: KutilChapterId) => void;
  onChangeCampaignSeries: (series: CampaignSeries) => void;
  onChangeMeChapter: (ch: MeChapterId) => void;
  onChangeExpansions: (exp: ExpansionConfig) => void;
  onChangeLeader: (lid: LeaderId) => void;
  onResetCampaign: () => void;
  onStartNew: () => void;
  onResume: () => void;
  onDiscardSave: () => void;
}

const SMART_AI_PREVIEW: Array<{ name: string; persona: SmartAiPersona; color: string }> = [
  { name: 'AI 알레나', persona: 'researcher', color: '#ef4444' },
  { name: 'AI 브루노', persona: 'explorer', color: '#22c55e' },
  { name: 'AI 클라라', persona: 'collector', color: '#eab308' },
];

const DIFF_LABELS: Record<number, string> = {
  0: '0 · 입문 (초록 5)',
  1: '1 · 쉬움 (빨강 1)',
  2: '2 · 보통 (빨강 2)',
  3: '3 · 숙련 (빨강 3)',
  4: '4 · 어려움 (빨강 4)',
  5: '5 · 정예 (빨강 5)',
  6: '6 · 마스터 (보라 5)',
};

export function LobbyScreen({
  boardId,
  mode,
  difficulty,
  playerCount,
  smartAiDifficulty,
  selectedChapter,
  selectedCampaignSeries,
  selectedMeChapter,
  campaignProgress,
  savedSummary,
  expansions,
  selectedLeader,
  onChangeBoard,
  onChangeMode,
  onChangeDifficulty,
  onChangePlayerCount,
  onChangeSmartAiDifficulty,
  onChangeChapter,
  onChangeCampaignSeries,
  onChangeMeChapter,
  onChangeExpansions,
  onChangeLeader,
  onResetCampaign,
  onStartNew,
  onResume,
  onDiscardSave,
}: LobbyScreenProps) {
  const activeChapterDef = KUTIL_CHAPTERS[selectedChapter];
  return (
    <div className="ak-lobby">
      <div className="ak-lobby-card">
        <div className="ak-lobby-top">
          <span className="ak-badge">
            <Sparkles size={13} />
            <span>LOST RUINS OF ARNAK · 모바일 실물 에디션</span>
          </span>
          <h1>아르낙의 잊혀진 유적</h1>
          <p>
            8종 실물 사원 보드 · 탐험대장 8명 · 도구 79 · 유물 59 · 프로모 4 · 수호자 27 · 조수 27 전 확장 완벽 탑재!
          </p>
        </div>

        <div className="ak-lobby-showcase">
          <img src={assetUrl('cards/item-4.jpg')} alt="비행기" />
          <img src={assetUrl('cards/artifact-1.jpg')} alt="개척자의 지팡이" />
          <img src={assetUrl('guardians/guardian-1.png')} alt="사막 전갈" className="is-guard" />
          <img src={assetUrl('sites/site-l6-1.png')} alt="발굴지" className="is-site" />
          <img src={assetUrl('assistants/assistant-7-gold.jpg')} alt="조수" />
        </div>

        {savedSummary && (
          <div className="ak-resume-banner">
            <div className="ak-resume-text">
              <strong>탐험 기록 이어하기</strong>
              <span>
                {getTempleNameKo(savedSummary.boardId)} · {savedSummary.round}/5라운드 ·{' '}
                {savedSummary.leaderId && savedSummary.leaderId !== 'none'
                  ? `${ALL_LEADER_MAP[savedSummary.leaderId]?.nameKo} · `
                  : ''}
                {savedSummary.mode === 'campaign'
                  ? savedSummary.campaignSeries === 'missing_expedition'
                    ? `실종된 탐험대 제${savedSummary.meChapter ?? 1}장`
                    : `캠페인 제${savedSummary.campaignChapter ?? 1}장`
                  : savedSummary.mode === 'smart_ai'
                    ? `스마트 AI ${savedSummary.playerCount ?? 2}인 · ${SMART_AI_DIFFICULTY_META[savedSummary.smartAiDifficulty ?? 'expert'].labelKo}`
                    : savedSummary.mode === 'solo'
                      ? `공식 오토마 Lv.${savedSummary.difficulty}`
                      : `${savedSummary.playerCount ?? 2}인 핫시트`}{' '}
                · 우상 {savedSummary.idols}개
              </span>
            </div>
            <div className="ak-resume-btns">
              <button type="button" className="ak-btn ak-btn-gold" onClick={onResume}>
                <Play size={14} />
                계속
              </button>
              <button
                type="button"
                className="ak-icon-btn"
                onClick={onDiscardSave}
                aria-label="저장 삭제"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        )}

        <div className="ak-lobby-block">
          <div className="ak-block-title">
            <Users size={14} />
            <span>플레이 모드</span>
          </div>
          <div className="ak-seg-grid is-two">
            <button
              type="button"
              className={`ak-seg ${mode === 'smart_ai' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('smart_ai')}
            >
              <strong>🧠 스마트 AI 대전</strong>
              <small>2~4인 풀-룰 수읽기 AI</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'solo' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('solo')}
            >
              <strong>🤖 공식 오토마</strong>
              <small>원작 라이벌 1:1 · 일꾼 6명</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'campaign' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('campaign')}
            >
              <strong>📖 쿠틸 교수 수색</strong>
              <small>쿠틸 4장 · 실종된 탐험대 6장</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'hotseat' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('hotseat')}
            >
              <strong>👥 2~4인 핫시트</strong>
              <small>한 화면 교대 플레이</small>
            </button>
          </div>
        </div>

        {(mode === 'smart_ai' || mode === 'hotseat') && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Users size={14} />
              <span>대전 인원 수 (원작 다인 보드 규격)</span>
            </div>
            <div className="ak-seg-grid is-three">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  className={`ak-seg ${playerCount === cnt ? 'is-active' : ''}`}
                  onClick={() => onChangePlayerCount(cnt)}
                >
                  <strong>{cnt}인전</strong>
                  <small>{mode === 'smart_ai' ? `AI ${cnt - 1}명` : `로컬 ${cnt}명`}</small>
                </button>
              ))}
            </div>
            {mode === 'smart_ai' && (
              <div className="ak-ai-roster">
                {SMART_AI_PREVIEW.slice(0, playerCount - 1).map((ai) => (
                  <span key={ai.name} className="ak-ai-chip" style={{ borderColor: ai.color }}>
                    <em style={{ background: ai.color }} />
                    <strong>{ai.name}</strong>
                    <small>{PERSONA_LABELS_KO[ai.persona]} · {PERSONA_DESC_KO[ai.persona]}</small>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'smart_ai' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Shield size={14} />
              <span>스마트 AI 두뇌 난이도 (5단계)</span>
            </div>
            <div className="ak-diff-row">
              {SMART_AI_DIFFICULTY_LIST.map((d) => {
                const meta = SMART_AI_DIFFICULTY_META[d];
                return (
                  <button
                    key={d}
                    type="button"
                    className={`ak-diff-btn ${smartAiDifficulty === d ? 'is-active' : ''}`}
                    onClick={() => onChangeSmartAiDifficulty(d)}
                  >
                    {meta.level}
                  </button>
                );
              })}
            </div>
            <div className="ak-diff-caption">
              <strong>{SMART_AI_DIFFICULTY_META[smartAiDifficulty].labelKo}</strong> ·{' '}
              {SMART_AI_DIFFICULTY_META[smartAiDifficulty].descKo}
            </div>
          </div>
        )}

        {mode !== 'campaign' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Sparkles size={14} />
              <span>확장팩 설정</span>
            </div>
            <div className="ak-seg-grid is-two">
              <button
                type="button"
                className={`ak-seg ${expansions.expeditionLeaders ? 'is-active' : ''}`}
                onClick={() => {
                  const next = !expansions.expeditionLeaders;
                  onChangeExpansions({ ...expansions, expeditionLeaders: next });
                  if (!next) {
                    if (
                      selectedLeader !== 'none' &&
                      selectedLeader !== 'journalist' &&
                      selectedLeader !== 'mechanic'
                    ) {
                      onChangeLeader('none');
                    }
                    if (boardId === 'monkey' || boardId === 'lizard') onChangeBoard('bird');
                  }
                }}
              >
                <strong>🧭 탐험대장 확장</strong>
                <small>리더 6명 · 카드 53장 · 원숭이/도마뱀 사원</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${expansions.missingExpedition ? 'is-active' : ''}`}
                onClick={() => {
                  const next = !expansions.missingExpedition;
                  onChangeExpansions({ ...expansions, missingExpedition: next });
                  if (!next) {
                    if (selectedLeader === 'journalist' || selectedLeader === 'mechanic') {
                      onChangeLeader('none');
                    }
                    if (boardId === 'tree' || boardId === 'waterfall') onChangeBoard('bird');
                  }
                }}
              >
                <strong>🗺️ 실종된 탐험대</strong>
                <small>기자·정비공 · 카드 46장 · 나무/폭포 사원</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${expansions.twistedPaths ? 'is-active' : ''}`}
                onClick={() => {
                  const next = !expansions.twistedPaths;
                  onChangeExpansions({ ...expansions, twistedPaths: next });
                  if (!next && (boardId === 'owl' || boardId === 'spider')) {
                    onChangeBoard('bird');
                  }
                }}
              >
                <strong>🕷️ 모험의 궤 (뒤틀린 길)</strong>
                <small>부엉이·거미 풀 보드 · 조수 8 · 수호자 4</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${expansions.redMoonStaff ? 'is-active' : ''}`}
                onClick={() =>
                  onChangeExpansions({ ...expansions, redMoonStaff: !expansions.redMoonStaff })
                }
              >
                <strong>🌑 빨간 달 지팡이</strong>
                <small>라운드 종료 시 시장 양옆 2장씩 고속 갱신</small>
              </button>
            </div>
          </div>
        )}

        {mode !== 'campaign' && (expansions.expeditionLeaders || expansions.missingExpedition) && (() => {
          const availableLeaders = ALL_LEADER_DEFS.filter((ld) => {
            const isMe = ME_LEADER_DEFS.some((m) => m.id === ld.id);
            return isMe ? Boolean(expansions.missingExpedition) : Boolean(expansions.expeditionLeaders);
          });
          return (
            <div className="ak-lobby-block">
              <div className="ak-block-title is-between">
                <span className="ak-bt-left">
                  <Users size={14} />
                  <span>내 탐험대장 선택 ({availableLeaders.length}명)</span>
                </span>
                <button
                  type="button"
                  className="ak-text-reset-btn"
                  onClick={() => {
                    const r = availableLeaders[Math.floor(Math.random() * availableLeaders.length)];
                    if (r) onChangeLeader(r.id);
                  }}
                >
                  🎲 랜덤
                </button>
              </div>
              <div className="ak-leader-picker">
                <button
                  type="button"
                  className={`ak-leader-card ${selectedLeader === 'none' ? 'is-active' : ''}`}
                  onClick={() => onChangeLeader('none')}
                >
                  <div className="ak-lc-head">
                    <strong>기본 탐험가</strong>
                    <small>표준</small>
                  </div>
                  <span>대칭 시작 덱 · 일꾼 2명</span>
                </button>
                {availableLeaders.map((ld) => (
                  <button
                    key={ld.id}
                    type="button"
                    className={`ak-leader-card ${selectedLeader === ld.id ? 'is-active' : ''}`}
                    style={{ borderColor: selectedLeader === ld.id ? ld.accentColor : undefined }}
                    onClick={() => onChangeLeader(ld.id)}
                  >
                    <img src={assetUrl(ld.imagePath)} alt={ld.nameKo} className="ak-lc-thumb" />
                    <div className="ak-lc-head">
                      <strong>{ld.nameKo}</strong>
                      <small>{'★'.repeat(ld.difficultyStars)}</small>
                    </div>
                    <span>{ld.taglineKo}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {mode !== 'campaign' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Compass size={14} />
              <span>사원 보드 선택 (8종 실물 맵)</span>
            </div>
            <div className="ak-seg-grid is-two">
              <button
                type="button"
                className={`ak-seg ${boardId === 'bird' ? 'is-active' : ''}`}
                onClick={() => onChangeBoard('bird')}
              >
                <strong>🦅 새 사원</strong>
                <small>표준 연구 트랙 · 균형형</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'snake' ? 'is-active' : ''}`}
                onClick={() => onChangeBoard('snake')}
              >
                <strong>🐍 뱀 사원</strong>
                <small>고득점 · 공포·우상 트랙</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'monkey' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.expeditionLeaders) {
                    onChangeExpansions({ ...expansions, expeditionLeaders: true });
                  }
                  onChangeBoard('monkey');
                }}
              >
                <strong>🐒 원숭이 사원</strong>
                <small>탐험대장 · 유물 무료 발동 · 9단계</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'lizard' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.expeditionLeaders) {
                    onChangeExpansions({ ...expansions, expeditionLeaders: true });
                  }
                  onChangeBoard('lizard');
                }}
              >
                <strong>🦎 도마뱀 사원</strong>
                <small>탐험대장 · 수호자 차단 · 정상 28점</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'tree' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.missingExpedition) {
                    onChangeExpansions({ ...expansions, missingExpedition: true });
                  }
                  onChangeBoard('tree');
                }}
              >
                <strong>🌳 나무 사원</strong>
                <small>실종된 탐험대 · 우상 2개 · 정상 27점</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'waterfall' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.missingExpedition) {
                    onChangeExpansions({ ...expansions, missingExpedition: true });
                  }
                  onChangeBoard('waterfall');
                }}
              >
                <strong>🌊 폭포 사원</strong>
                <small>실종된 탐험대 · 노트북 18점 · 유적지</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'owl' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.twistedPaths) {
                    onChangeExpansions({ ...expansions, twistedPaths: true });
                  }
                  onChangeBoard('owl');
                }}
              >
                <strong>🦉 부엉이 사원</strong>
                <small>모험의 궤 · 풀 보드 · 9단계</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${boardId === 'spider' ? 'is-active' : ''}`}
                onClick={() => {
                  if (!expansions.twistedPaths) {
                    onChangeExpansions({ ...expansions, twistedPaths: true });
                  }
                  onChangeBoard('spider');
                }}
              >
                <strong>🕷️ 거미 사원</strong>
                <small>모험의 궤 · 풀 보드 · 정상 31점</small>
              </button>
            </div>
          </div>
        )}

        {mode === 'campaign' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title is-between">
              <span className="ak-bt-left">
                <BookOpen size={14} />
                <span>
                  {selectedCampaignSeries === 'missing_expedition'
                    ? '실종된 탐험대 (6장) — 챕터 선택'
                    : '쿠틸 교수 수색 (4장) — 챕터 선택'}
                </span>
              </span>
              <button
                type="button"
                className="ak-text-reset-btn"
                onClick={onResetCampaign}
              >
                진행 초기화
              </button>
            </div>

            <div className="ak-seg-grid is-two" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={`ak-seg ${selectedCampaignSeries === 'kutil' ? 'is-active' : ''}`}
                onClick={() => onChangeCampaignSeries('kutil')}
              >
                <strong>📖 쿠틸 교수 수색</strong>
                <small>무료 웹 4챕터</small>
              </button>
              <button
                type="button"
                className={`ak-seg ${selectedCampaignSeries === 'missing_expedition' ? 'is-active' : ''}`}
                onClick={() => onChangeCampaignSeries('missing_expedition')}
              >
                <strong>🧭 실종된 탐험대</strong>
                <small>본편 6챕터 · 나무/폭포 사원</small>
              </button>
            </div>

            {selectedCampaignSeries === 'missing_expedition' ? (
              <>
                <div className="ak-chapter-grid">
                  {ME_CHAPTER_LIST.map((chId) => {
                    const def = ME_CHAPTERS[chId];
                    const rec = campaignProgress.meRecords?.[chId] ?? { cleared: false, bestScore: 0, achievementsDone: [] };
                    const unlocked = getMeUnlockedChapter(campaignProgress);
                    const locked = chId > unlocked;
                    return (
                      <button
                        key={chId}
                        type="button"
                        disabled={locked}
                        className={`ak-ch-card ${selectedMeChapter === chId ? 'is-active' : ''} ${locked ? 'is-locked' : ''} ${rec.cleared ? 'is-cleared' : ''}`}
                        onClick={() => onChangeMeChapter(chId)}
                      >
                        <div className="ak-ch-top">
                          <strong>제{chId}장</strong>
                          {locked ? (
                            <Lock size={12} />
                          ) : rec.cleared ? (
                            <span className="ak-ch-stars">
                              <Star size={11} />
                              {rec.achievementsDone.length}/3
                            </span>
                          ) : (
                            <small>도전 가능</small>
                          )}
                        </div>
                        <span>{def.titleKo.replace(/^제\d장:\s*/, '')}</span>
                        <small>{def.subtitleKo}</small>
                      </button>
                    );
                  })}
                </div>
                <div className="ak-ch-preview">
                  <strong>{ME_CHAPTERS[selectedMeChapter].introTitleKo}</strong>
                  <p>{ME_CHAPTERS[selectedMeChapter].introBodyKo}</p>
                </div>
              </>
            ) : (
              <>
                <div className="ak-chapter-grid">
                  {KUTIL_CHAPTER_LIST.map((chId) => {
                    const def = KUTIL_CHAPTERS[chId];
                    const rec = campaignProgress.records[chId];
                    const locked = chId > campaignProgress.unlockedChapter;
                    return (
                      <button
                        key={chId}
                        type="button"
                        disabled={locked}
                        className={`ak-ch-card ${selectedChapter === chId ? 'is-active' : ''} ${locked ? 'is-locked' : ''} ${rec.cleared ? 'is-cleared' : ''}`}
                        onClick={() => {
                          onChangeChapter(chId);
                          onChangeDifficulty(def.defaultDifficulty);
                        }}
                      >
                        <div className="ak-ch-top">
                          <strong>제{chId}장</strong>
                          {locked ? (
                            <Lock size={12} />
                          ) : rec.cleared ? (
                            <span className="ak-ch-stars">
                              <Star size={11} />
                              {rec.achievementsDone.length}/3
                            </span>
                          ) : (
                            <small>도전 가능</small>
                          )}
                        </div>
                        <span>{def.titleKo.replace(/^제\d장:\s*/, '')}</span>
                        <small>{def.subtitleKo}</small>
                      </button>
                    );
                  })}
                </div>

                <div className="ak-ch-preview">
                  <strong>{activeChapterDef.introTitleKo}</strong>
                  <p>{activeChapterDef.introBodyKo}</p>
                  {(campaignProgress.carryOver.rescuedAssistantDefId ||
                    campaignProgress.carryOver.carriedItemDefIds.length > 0) && (
                    <div className="ak-ch-carry">
                      {campaignProgress.carryOver.rescuedAssistantDefId && (
                        <span>
                          구출 조수: {ASSISTANT_MAP[campaignProgress.carryOver.rescuedAssistantDefId]?.nameKo}
                        </span>
                      )}
                      {campaignProgress.carryOver.carriedItemDefIds.length > 0 && (
                        <span>
                          계승 도구:{' '}
                          {campaignProgress.carryOver.carriedItemDefIds
                            .map((id) => ALL_CARD_DEFS[id]?.nameKo ?? id)
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {(mode === 'solo' || mode === 'campaign') && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Shield size={14} />
              <span>라이벌 AI 난이도</span>
            </div>
            <div className="ak-diff-row">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`ak-diff-btn ${difficulty === d ? 'is-active' : ''}`}
                  onClick={() => onChangeDifficulty(d)}
                >
                  {d === 6 ? 'M' : d}
                </button>
              ))}
            </div>
            <div className="ak-diff-caption">{DIFF_LABELS[difficulty]}</div>
          </div>
        )}

        <button type="button" className="ak-btn ak-btn-primary ak-start-cta" onClick={onStartNew}>
          <Flame size={17} />
          <span>
            {mode === 'campaign'
              ? `${selectedCampaignSeries === 'missing_expedition' ? ME_CHAPTERS[selectedMeChapter].titleKo : activeChapterDef.titleKo} 시작하기`
              : mode === 'smart_ai'
                ? `스마트 AI ${playerCount}인전 시작하기`
                : '모바일 탐험 시작하기'}
          </span>
        </button>
      </div>
    </div>
  );
}
