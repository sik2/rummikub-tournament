/** 앱 전역 상태와 공통 계산 */
import { CONFIG } from '../config.js';
import { store, SLOTS, TEAMS } from './store.js';

const EVENT = CONFIG.eventId || 'rummikub';
export const LOCK_KEY = `rk:${EVENT}:lock`;
export const DRAW_KEY = `rk:${EVENT}:draw`;

const params = new URLSearchParams(location.search);

export const app = {
  isGuessMode: params.get('mode') === 'guess',
  isPreviewUrl: params.get('preview') === '1',
  view: params.get('mode') === 'guess' ? 'guess' : 'admin', // 'admin' | 'guess'
  tab: (() => { try { return localStorage.getItem('rk:tab') || 'bracket'; } catch { return 'bracket'; } })(),
  // 참여 현황
  filter: 'all',
  search: '',
  // 추첨
  drawCount: 20,
  drawSort: 'draw', // 'draw' | 'class'
  draw: loadJSON(DRAW_KEY, null), // { sessionId, champion, winners:[guess], revealed:[bool], at }
  // 모달/메뉴
  modal: null, // 'champion' | 'qr'
  menu: null, // { kind:'bgm'|'celeb', x, y }
  busy: false,
  // 학생 폼
  form: { cls: '', num: '', name: '', pick: '' },
  formError: '',
  submitting: false,
  pendingLockId: null,
};

export function loadJSON(k, fb) { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } }
export function saveJSON(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* noop */ } }

/** 결승 진출자 4명: [{ slot, name }] — 이름만 사용 (팀 표시 없음) */
export function finalists(state = store.state) {
  if (!state) return SLOTS.map((slot) => ({ slot, name: '', ready: false }));
  return SLOTS.map((slot) => {
    if (slot === 'BYE') { const name = state.bye.trim(); return { slot, name, ready: !!name }; }
    const idx = state.teamWinners[slot];
    const name = idx == null ? '' : (state.teams[slot][idx] || '').trim();
    return { slot, name, ready: idx != null && !!name };
  });
}
export function finalistName(slot, fallback = '') {
  return finalists().find((f) => f.slot === slot)?.name || fallback;
}

/** 반 → 번호 → 이름 순 정렬 */
export function sortByClass(list) {
  return [...list].sort((a, b) => (a.cls - b.cls) || (a.num - b.num) || String(a.name).localeCompare(String(b.name), 'ko'));
}

export function guessUrl() {
  if (CONFIG.publicUrl) {
    const u = new URL(CONFIG.publicUrl, location.href);
    u.searchParams.set('mode', 'guess');
    return u.toString();
  }
  return `${location.origin}${location.pathname}?mode=guess`;
}
export const isLocalhost = () => !CONFIG.publicUrl && /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname) || location.protocol === 'file:';

export function correctGuesses() {
  const s = store.state;
  if (!s?.champion) return [];
  return store.guesses.filter((g) => g.pick === s.champion);
}

export { TEAMS, SLOTS };
