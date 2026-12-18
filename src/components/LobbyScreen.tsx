import { Compass, Flame, Play, RotateCcw, Shield, Sparkles, Users } from 'lucide-react';
import type { GameMode, TempleBoardId } from '../types/arnak';
import { assetUrl } from '../utils/assets';
import type { SavedArnakSummary } from '../utils/storage';

interface LobbyScreenProps {
  boardId: TempleBoardId;
  mode: GameMode;
  difficulty: number;
  savedSummary: SavedArnakSummary | null;
  onChangeBoard: (b: TempleBoardId) => void;
  onChangeMode: (m: GameMode) => void;
  onChangeDifficulty: (d: number) => void;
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
  savedSummary,
  onChangeBoard,
  onChangeMode,
  onChangeDifficulty,
  onStartNew,
  onResume,
  onDiscardSave,
}: LobbyScreenProps) {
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
                {savedSummary.mode === 'solo' ? `솔로 Lv.${savedSummary.difficulty}` : '2인 핫시트'} · 우상 {savedSummary.idols}개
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

        <div className="ak-lobby-block">
          <div className="ak-block-title">
            <Users size={14} />
            <span>플레이 모드</span>
          </div>
          <div className="ak-seg-grid">
            <button
              type="button"
              className={`ak-seg ${mode === 'solo' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('solo')}
            >
              <strong>🤖 공식 솔로 대전</strong>
              <small>라이벌 AI 봇과 1:1 경쟁</small>
            </button>
            <button
              type="button"
              className={`ak-seg ${mode === 'hotseat' ? 'is-active' : ''}`}
              onClick={() => onChangeMode('hotseat')}
            >
              <strong>👥 2인 로컬 핫시트</strong>
              <small>한 화면에서 교대 플레이</small>
            </button>
          </div>
        </div>

        {mode === 'solo' && (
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
          <span>모바일 탐험 시작하기</span>
        </button>
      </div>
    </div>
  );
}
