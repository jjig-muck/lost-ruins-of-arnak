import { BookOpen, Compass, Flame, Lock, Play, RotateCcw, Shield, Sparkles, Star, Users } from 'lucide-react';
import { ALL_CARD_DEFS } from '../data/arnakCards';
import { ASSISTANT_MAP } from '../data/arnakTiles';
import { KUTIL_CHAPTER_LIST, KUTIL_CHAPTERS } from '../data/kutilCampaign';
import type { CampaignProgress, GameMode, KutilChapterId, TempleBoardId } from '../types/arnak';
import { assetUrl } from '../utils/assets';
import type { SavedArnakSummary } from '../utils/storage';

interface LobbyScreenProps {
  boardId: TempleBoardId;
  mode: GameMode;
  difficulty: number;
  selectedChapter: KutilChapterId;
  campaignProgress: CampaignProgress;
  savedSummary: SavedArnakSummary | null;
  onChangeBoard: (b: TempleBoardId) => void;
  onChangeMode: (m: GameMode) => void;
  onChangeDifficulty: (d: number) => void;
  onChangeChapter: (ch: KutilChapterId) => void;
  onResetCampaign: () => void;
  onStartNew: () => void;
  onResume: () => void;
  onDiscardSave: () => void;
}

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
  selectedChapter,
  campaignProgress,
  savedSummary,
  onChangeBoard,
  onChangeMode,
  onChangeDifficulty,
  onChangeChapter,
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
            실물 양면 보드 · 도구 40 · 유물 35 · 수호자 15 · 조수 12 · 공식 솔로 라이벌 타일 100% 탑재 모바일 특화 버전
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
                {savedSummary.boardId === 'bird' ? '새 사원' : '뱀 사원'} · {savedSummary.round}/5라운드 ·{' '}
                {savedSummary.mode === 'campaign'
                  ? `캠페인 제${savedSummary.campaignChapter ?? 1}장`
                  : savedSummary.mode === 'solo'
                    ? `솔로 Lv.${savedSummary.difficulty}`
                    : '2인 핫시트'}{' '}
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
          <div className="ak-seg-grid is-three">
            <button
              type="button"
              className={`ak-seg ${mode === 'solo' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('solo')}
            >
              <strong>🤖 솔로 대전</strong>
              <small>라이벌 AI 1:1</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'campaign' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('campaign')}
            >
              <strong>📖 쿠틸 교수 수색</strong>
              <small>공식 4챕터 캠페인</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'hotseat' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('hotseat')}
            >
              <strong>👥 2인 핫시트</strong>
              <small>한 화면 교대</small>
            </button>
          </div>
        </div>

        {mode !== 'campaign' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title">
              <Compass size={14} />
              <span>사원 보드 선택 (양면 실물 맵)</span>
            </div>
            <div className="ak-seg-grid">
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
            </div>
          </div>
        )}

        {mode === 'campaign' && (
          <div className="ak-lobby-block">
            <div className="ak-block-title is-between">
              <span className="ak-bt-left">
                <BookOpen size={14} />
                <span>쿠틸 교수 수색 — 챕터 선택</span>
              </span>
              <button
                type="button"
                className="ak-text-reset-btn"
                onClick={onResetCampaign}
              >
                진행 초기화
              </button>
            </div>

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
              ? `${activeChapterDef.titleKo} 시작하기`
              : '모바일 탐험 시작하기'}
          </span>
        </button>
      </div>
    </div>
  );
}
