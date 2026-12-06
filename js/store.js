/**
 * 실시간 데이터 저장소
 * - Firebase Firestore / Supabase / localStorage(로컬 테스트 모드) 중 하나를 사용
 * - 설정이 비어 있거나 연결에 실패하면 조용히 로컬 모드로 폴백
 *
 * 공통 인터페이스
 *   init()                    → 'firebase' | 'supabase' | 'local'
 *   onState(cb) / onGuesses(cb)
 *   updateState(patch)
 *   submitGuess(guess)        → 실패 시 Error('duplicate' | 'closed')
 *   deleteGuess(id) / clearGuesses() / addGuesses(list)
 */
import { CONFIG } from '../config.js';

const EVENT = CONFIG.eventId || 'rummikub';

export const SLOTS = ['A', 'B', 'C', 'BYE'];
export const TEAMS = ['A', 'B', 'C'];

export function newId() {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return Date.now().toString(36) + a[0].toString(36) + a[1].toString(36);
}

export function defaultState() {
  return {
    teams: { A: ['', '', '', ''], B: ['', '', '', ''], C: ['', '', '', ''] },
    bye: '',
    teamWinners: { A: null, B: null, C: null },
    champion: null,
    guessOpen: true,
    sessionId: newId(),
    updatedAt: Date.now(),
  };
}

/** 누락된 필드를 기본값으로 채워 항상 같은 모양을 보장 */
export function normalizeState(s) {
  const d = defaultState();
  if (!s) return null;
  const teams = {};
  for (const k of TEAMS) {
    const arr = Array.isArray(s.teams?.[k]) ? s.teams[k] : [];
    teams[k] = [0, 1, 2, 3].map((i) => (typeof arr[i] === 'string' ? arr[i] : ''));
  }
  const tw = {};
  for (const k of TEAMS) tw[k] = Number.isInteger(s.teamWinners?.[k]) ? s.teamWinners[k] : null;
  return {
    teams,
    bye: typeof s.bye === 'string' ? s.bye : '',
    teamWinners: tw,
    champion: SLOTS.includes(s.champion) ? s.champion : null,
    guessOpen: s.guessOpen !== false,
    sessionId: s.sessionId || d.sessionId,
    updatedAt: s.updatedAt || Date.now(),
  };
}

export const guessId = (cls, num) => `c${cls}_n${num}`;

/* ------------------------------------------------------------------ */
/* 공통 구독 관리                                                       */
/* ------------------------------------------------------------------ */
const listeners = { state: new Set(), guesses: new Set() };
let cache = { state: null, guesses: [] };
let mode = 'local';
let impl = null;
let writeTimer = null;

function emitState(s) {
  cache.state = normalizeState(s);
  listeners.state.forEach((cb) => cb(cache.state));
}
function emitGuesses(list) {
  cache.guesses = (list || []).filter(Boolean);
  listeners.guesses.forEach((cb) => cb(cache.guesses));
}

export const store = {
  get mode() { return mode; },
  get state() { return cache.state; },
  get guesses() { return cache.guesses; },

  async init({ isAdmin = false } = {}) {
    const p = CONFIG.provider;
    try {
      if (p === 'firebase' && CONFIG.firebase?.apiKey && CONFIG.firebase?.projectId) {
        impl = await firebaseImpl();
        mode = 'firebase';
      } else if (p === 'supabase' && CONFIG.supabase?.url && CONFIG.supabase?.anonKey) {
        impl = await supabaseImpl();
        mode = 'supabase';
      }
    } catch (e) {
      console.warn('[store] 클라우드 연결 실패 → 로컬 모드로 실행합니다.', e);
      impl = null;
    }
    if (!impl) { impl = localImpl(); mode = 'local'; }
    await impl.start({ isAdmin });
    return mode;
  },

  onState(cb) { listeners.state.add(cb); if (cache.state) cb(cache.state); return () => listeners.state.delete(cb); },
  onGuesses(cb) { listeners.guesses.add(cb); cb(cache.guesses); return () => listeners.guesses.delete(cb); },

  /** opts.debounce(ms): 화면에는 즉시 반영하고 저장은 잠시 모아서 (이름 입력용) */
  async updateState(patch, opts = {}) {
    const next = normalizeState({ ...(cache.state || defaultState()), ...patch, updatedAt: Date.now() });
    emitState(next); // 낙관적 반영
    clearTimeout(writeTimer);
    if (opts.debounce) {
      writeTimer = setTimeout(() => impl.writeState(cache.state).catch((e) => console.warn(e)), opts.debounce);
      return;
    }
    await impl.writeState(next);
  },
  submitGuess: (g) => impl.submitGuess(g),
  deleteGuess: (id) => impl.deleteGuess(id),
  clearGuesses: () => impl.clearGuesses(),
  addGuesses: (list) => impl.addGuesses(list),
};

/* ------------------------------------------------------------------ */
/* 로컬 모드 (localStorage + BroadcastChannel + storage 이벤트)          */
/* ------------------------------------------------------------------ */
function localImpl() {
  const KS = `rk:${EVENT}:state`;
  const KG = `rk:${EVENT}:guesses`;
  let bc = null;
  try { bc = new BroadcastChannel(`rk-sync:${EVENT}`); } catch { /* 미지원 브라우저 */ }

  const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };
  const readGuesses = () => Object.values(read(KG, {}));
  const ping = (what) => { try { bc?.postMessage({ what }); } catch { /* noop */ } };

  const reload = (what) => {
    if (what !== 'guesses') emitState(read(KS, null) || defaultState());
    if (what !== 'state') emitGuesses(readGuesses());
  };

  return {
    async start({ isAdmin }) {
      let s = read(KS, null);
      if (!s && isAdmin) { s = defaultState(); write(KS, s); }
      emitState(s || defaultState());
      emitGuesses(readGuesses());
      if (bc) bc.onmessage = (e) => reload(e.data?.what);
      window.addEventListener('storage', (e) => {
        if (e.key === KS) reload('state');
        else if (e.key === KG) reload('guesses');
      });
    },
    async writeState(s) { write(KS, s); ping('state'); },
    async submitGuess(g) {
      const s = normalizeState(read(KS, null)) || cache.state;
      if (s && !s.guessOpen) throw new Error('closed');
      const all = read(KG, {});
      if (all[g.id]) throw new Error('duplicate');
      all[g.id] = g;
      write(KG, all); ping('guesses'); emitGuesses(Object.values(all));
    },
    async deleteGuess(id) {
      const all = read(KG, {}); delete all[id];
      write(KG, all); ping('guesses'); emitGuesses(Object.values(all));
    },
    async clearGuesses() { write(KG, {}); ping('guesses'); emitGuesses([]); },
    async addGuesses(list) {
      const all = read(KG, {});
      list.forEach((g) => { if (!all[g.id]) all[g.id] = g; });
      write(KG, all); ping('guesses'); emitGuesses(Object.values(all));
    },
  };
}

/* ------------------------------------------------------------------ */
/* Firebase Firestore                                                 */
/*   rummikub/{eventId}                 ← 대회 상태 문서                 */
/*   rummikub/{eventId}/guesses/{c3_n12} ← 학생 참여 문서                */
/* ------------------------------------------------------------------ */
async function firebaseImpl() {
  const V = '10.12.2';
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const app = initializeApp(CONFIG.firebase);
  const db = fs.getFirestore(app);
  const stateRef = fs.doc(db, 'rummikub', EVENT);
  const guessCol = fs.collection(db, 'rummikub', EVENT, 'guesses');

  // 연결 확인 (권한·설정 오류면 여기서 실패 → 로컬 폴백)
  const first = await withTimeout(fs.getDoc(stateRef), 6000);

  return {
    async start({ isAdmin }) {
      if (!first.exists() && isAdmin) await fs.setDoc(stateRef, defaultState());
      emitState(first.exists() ? first.data() : defaultState());
      fs.onSnapshot(stateRef, (snap) => { if (snap.exists()) emitState(snap.data()); });
      fs.onSnapshot(guessCol, (snap) => emitGuesses(snap.docs.map((d) => d.data())));
    },
    async writeState(s) { await fs.setDoc(stateRef, s); },
    async submitGuess(g) {
      await fs.runTransaction(db, async (tx) => {
        const st = await tx.get(stateRef);
        if (st.exists() && st.data().guessOpen === false) throw new Error('closed');
        const ref = fs.doc(guessCol, g.id);
        const ex = await tx.get(ref);
        if (ex.exists()) throw new Error('duplicate');
        tx.set(ref, g);
      });
    },
    async deleteGuess(id) { await fs.deleteDoc(fs.doc(guessCol, id)); },
    async clearGuesses() {
      const snap = await fs.getDocs(guessCol);
      for (let i = 0; i < snap.docs.length; i += 400) {
        const b = fs.writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    },
    async addGuesses(list) {
      const b = fs.writeBatch(db);
      list.forEach((g) => b.set(fs.doc(guessCol, g.id), g));
      await b.commit();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Supabase (Postgres + Realtime)                                      */
/*   rk_state(id, data jsonb) / rk_guesses(event_id, id, data jsonb)   */
/* ------------------------------------------------------------------ */
async function supabaseImpl() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
  const sb = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);

  const fetchState = async () => {
    const { data, error } = await sb.from('rk_state').select('data').eq('id', EVENT).maybeSingle();
    if (error) throw error;
    return data?.data || null;
  };
  const fetchGuesses = async () => {
    const { data, error } = await sb.from('rk_guesses').select('data').eq('event_id', EVENT).limit(5000);
    if (error) throw error;
    return (data || []).map((r) => r.data);
  };

  const first = await withTimeout(fetchState(), 6000);

  let gTimer = null;
  const refreshGuesses = () => {
    clearTimeout(gTimer);
    gTimer = setTimeout(async () => { try { emitGuesses(await fetchGuesses()); } catch (e) { console.warn(e); } }, 120);
  };

  return {
    async start({ isAdmin }) {
      if (!first && isAdmin) await sb.from('rk_state').upsert({ id: EVENT, data: defaultState() });
      emitState(first || defaultState());
      emitGuesses(await fetchGuesses());
      sb.channel(`rk-${EVENT}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rk_state', filter: `id=eq.${EVENT}` },
          (p) => { if (p.new?.data) emitState(p.new.data); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rk_guesses' }, refreshGuesses)
        .subscribe();
    },
    async writeState(s) {
      const { error } = await sb.from('rk_state').upsert({ id: EVENT, data: s });
      if (error) throw error;
    },
    async submitGuess(g) {
      const st = await fetchState();
      if (st && st.guessOpen === false) throw new Error('closed');
      const { error } = await sb.from('rk_guesses').insert({ event_id: EVENT, id: g.id, data: g });
      if (error) throw new Error(error.code === '23505' ? 'duplicate' : (error.message || 'network'));
      refreshGuesses();
    },
    async deleteGuess(id) { await sb.from('rk_guesses').delete().eq('event_id', EVENT).eq('id', id); refreshGuesses(); },
    async clearGuesses() { await sb.from('rk_guesses').delete().eq('event_id', EVENT); refreshGuesses(); },
    async addGuesses(list) {
      await sb.from('rk_guesses').upsert(list.map((g) => ({ event_id: EVENT, id: g.id, data: g })), { onConflict: 'event_id,id', ignoreDuplicates: true });
      refreshGuesses();
    },
  };
}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
