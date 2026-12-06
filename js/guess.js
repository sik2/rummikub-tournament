/** 학생 참여 화면 (?mode=guess 또는 관리자 미리보기) */
import { store, guessId } from './store.js';
import { app, finalists, finalistName, loadJSON, saveJSON, LOCK_KEY } from './ctx.js';
import { t } from './strings.ko.js';
import { esc, icon } from './dom.js';
import { audio } from './audio.js';
import { toast, confirmDialog, smallConfetti, fmtTime } from './ui.js';

let rerender = () => {};
export function setGuessRerender(fn) { rerender = fn; }

const isPreview = () => !app.isGuessMode || app.isPreviewUrl;

/** 이 기기의 참여 잠금: 세션 ID가 같고 DB에 기록이 남아 있을 때만 유효 */
export function currentLock() {
  const lock = loadJSON(LOCK_KEY, null);
  const s = store.state;
  if (!lock || !s) return null;
  if (lock.sessionId !== s.sessionId) return null;
  const exists = store.guesses.some((g) => g.id === lock.id);
  if (exists) { if (app.pendingLockId === lock.id) app.pendingLockId = null; return lock; }
  if (app.pendingLockId === lock.id) return lock; // 방금 제출해 아직 동기화 전
  return null;
}

function previewBar() {
  if (!isPreview()) return '';
  return `
  <div class="app-header sticky short:static top-0 z-40 bg-indigo-600/90 backdrop-blur-xl border-b border-indigo-300/30 shadow-lg shadow-indigo-950/40">
    <div class="safe-x max-w-3xl mx-auto py-2 flex items-center gap-2">
      <span class="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-indigo-100 whitespace-nowrap">${icon('eye', 'w-4 h-4')}${esc(t('guess.previewBar'))}</span>
      <div class="ml-auto grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
        <button class="btn preview-btn !bg-white/15 hover:!bg-white/25 text-white !py-2 !px-3 text-[0.8rem]" data-action="previewBack">${icon('arrowLeft')}${esc(t('guess.previewBack'))}</button>
        <button class="btn preview-btn !bg-white text-indigo-700 hover:!bg-indigo-50 !py-2 !px-3 text-[0.8rem]" data-action="previewUnlock">${icon('unlock')}${esc(t('guess.previewUnlock'))}</button>
      </div>
    </div>
  </div>`;
}

function topBrand() {
  const p = audio.prefs;
  const on = p.bgm || p.sfx;
  const open = store.state?.guessOpen !== false;
  return `
  <div class="flex items-center justify-between gap-3">
    <div class="flex items-center gap-2.5 min-w-0">
      <span class="tile text-tile-blue !w-8 !h-10 !text-base rotate-3">R</span>
      <span class="font-bold text-slate-200 truncate whitespace-nowrap">${esc(t('app.title'))}</span>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <span class="badge ${open ? 'badge-open' : 'badge-closed'}"><span class="w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-rose-400'}"></span>${esc(open ? t('status.open') : t('status.closed'))}</span>
      <button class="btn btn-ghost !p-2 !rounded-full ${on ? 'is-on' : ''}" data-action="studentSound" aria-pressed="${on}" aria-label="${esc(on ? t('guess.soundOn') : t('guess.soundOff'))}" title="${esc(on ? t('guess.soundOn') : t('guess.soundOff'))}">${icon(on ? 'volume' : 'volumeX')}</button>
    </div>
  </div>`;
}

function hero() {
  return `
  <div class="text-center mt-8 mb-7">
    <h1 class="text-[2.6rem] leading-none sm:text-6xl font-black tracking-tight text-gold-grad">${esc(t('guess.heroTitle'))}</h1>
    <p class="mt-3 text-slate-300 text-base sm:text-lg">${esc(t('guess.heroSub'))}</p>
    <div class="mt-5 inline-flex items-center gap-2 rounded-full bg-gold-400/10 border border-gold-400/35 text-gold-100 px-4 py-2 text-sm font-bold">
      ${icon('lock', 'w-4 h-4 text-gold-300')}${esc(t('guess.onceBadge'))}
    </div>
  </div>`;
}

function stateCard(ic, title, body, tone = 'indigo') {
  const tones = { indigo: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30', rose: 'bg-rose-500/15 text-rose-200 border-rose-400/30' };
  return `
  <div class="glass rounded-3xl p-8 text-center fade-up">
    <div class="mx-auto w-16 h-16 rounded-2xl border grid place-items-center ${tones[tone]}">${icon(ic, 'w-8 h-8')}</div>
    <h2 class="mt-5 text-2xl font-extrabold text-white">${esc(title)}</h2>
    <p class="mt-2 text-slate-400 leading-relaxed">${esc(body)}</p>
  </div>`;
}

function doneCard(lock) {
  const s = store.state;
  const g = store.guesses.find((x) => x.id === lock.id) || lock;
  const pickName = finalistName(g.pick, g.pickName);
  let result = '';
  if (s.champion) {
    const ok = s.champion === g.pick;
    result = `
    <div class="mt-4 rounded-2xl p-4 border ${ok ? 'bg-gold-400/[0.12] border-gold-400/50 text-gold-100' : 'bg-white/[0.04] border-white/10 text-slate-300'} font-bold text-center">
      <div class="text-xs eyebrow !text-current opacity-70 break-all">${esc(t('guess.resultChampion'))} · ${esc(finalistName(s.champion))}</div>
      <div class="mt-1 text-lg">${esc(ok ? t('guess.resultCorrect') : t('guess.resultWrong'))}</div>
    </div>`;
  }
  return `
  <div class="glass gold-ring rounded-3xl p-5 sm:p-8 fade-up" data-key="done">
    <div class="text-center">
      <div class="mx-auto w-20 h-20 rounded-full bg-gradient-to-b from-gold-200 to-gold-500 text-navy-900 grid place-items-center pop-in shadow-[0_0_60px_-10px_rgba(240,187,75,0.9)]">${icon('check', 'w-10 h-10')}</div>
      <h2 class="mt-5 text-3xl font-black text-white">${esc(t('guess.doneTitle'))}</h2>
      <p class="mt-2 text-gold-100 font-semibold">${esc(t('guess.doneOnce'))}</p>
    </div>
    <div class="mt-7 rounded-2xl bg-navy-950/50 border border-white/[0.07] divide-y divide-white/[0.06]">
      <div class="px-5 py-4">
        <div class="eyebrow">${esc(t('guess.doneMine'))}</div>
        <div class="mt-1.5 text-xl font-bold text-white [overflow-wrap:anywhere] text-balance">${esc(t('common.clsNumName', { cls: g.cls, num: g.num, name: g.name }))}</div>
      </div>
      <div class="px-5 py-4">
        <div class="eyebrow">${esc(t('guess.donePick'))}</div>
        <div class="mt-1.5 text-3xl font-black text-gold-grad break-all text-balance">${esc(pickName)}</div>
      </div>
      <div class="px-5 py-3 flex items-center justify-between text-sm">
        <span class="text-slate-400">${esc(t('guess.doneTime'))}</span>
        <span class="text-slate-200 font-semibold tabular-nums">${esc(fmtTime(g.createdAt))}</span>
      </div>
    </div>
    ${result || `<p class="mt-5 text-center text-slate-400">${esc(t('guess.doneWait'))}</p>`}
  </div>`;
}

function form() {
  const f = app.form;
  const fs = finalists();
  return `
  <form class="space-y-5 fade-up" data-form="guess" novalidate>
    <div class="glass rounded-3xl p-5 sm:p-6">
      <div class="flex items-center gap-2.5 mb-4">
        <span class="w-7 h-7 rounded-full bg-indigo-500/25 text-indigo-200 grid place-items-center text-sm font-black">1</span>
        <h2 class="text-lg font-bold text-white">${esc(t('guess.stepInfo'))}</h2>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="block text-sm font-semibold text-slate-300 mb-1.5">${esc(t('guess.clsLabel'))}</span>
          <input class="field !text-lg !py-3" type="number" inputmode="numeric" pattern="[0-9]*" min="1" max="99" data-bind="form" data-k="cls" value="${esc(f.cls)}" placeholder="${esc(t('guess.clsPlaceholder'))}" autocomplete="off" />
        </label>
        <label class="block">
          <span class="block text-sm font-semibold text-slate-300 mb-1.5">${esc(t('guess.numLabel'))}</span>
          <input class="field !text-lg !py-3" type="number" inputmode="numeric" pattern="[0-9]*" min="1" max="99" data-bind="form" data-k="num" value="${esc(f.num)}" placeholder="${esc(t('guess.numPlaceholder'))}" autocomplete="off" />
        </label>
      </div>
      <label class="block mt-3">
        <span class="block text-sm font-semibold text-slate-300 mb-1.5">${esc(t('guess.nameLabel'))}</span>
        <input class="field !text-lg !py-3" type="text" maxlength="12" data-bind="form" data-k="name" value="${esc(f.name)}" placeholder="${esc(t('guess.namePlaceholder'))}" autocomplete="off" />
      </label>
    </div>

    <div class="glass rounded-3xl p-5 sm:p-6">
      <div class="flex items-center gap-2.5">
        <span class="w-7 h-7 rounded-full bg-indigo-500/25 text-indigo-200 grid place-items-center text-sm font-black">2</span>
        <h2 class="text-lg font-bold text-white">${esc(t('guess.stepPick'))}</h2>
      </div>
      <p class="text-sm text-slate-400 mt-1.5 mb-4 pl-[2.4rem]">${esc(t('guess.pickSub'))}</p>
      <div class="grid gap-2.5" role="radiogroup">
        ${fs.map((x) => {
          const sel = f.pick === x.slot;
          return `
          <button type="button" class="pick-card w-full flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-4 text-left ${sel ? 'is-selected' : ''} disabled:opacity-40" role="radio" aria-checked="${sel}" data-action="pick" data-slot="${x.slot}" ${x.ready ? '' : 'disabled'}>
            <span class="pick-radio w-7 h-7 shrink-0 rounded-full border-2 border-white/25 grid place-items-center">${sel ? icon('check', 'w-4 h-4') : ''}</span>
            <span class="text-xl font-bold ${x.ready ? 'text-white' : 'text-slate-500'} break-all">${esc(x.ready ? x.name : t('guess.notReady'))}</span>
          </button>`;
        }).join('')}
      </div>
    </div>

    ${app.formError ? `<div class="rounded-2xl bg-rose-500/[0.12] border border-rose-400/35 text-rose-100 px-4 py-3 font-semibold text-sm fade-up" role="alert" data-key="err-${esc(app.formError)}">${esc(app.formError)}</div>` : ''}

    <div class="submit-dock sticky short:static bottom-0 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button type="submit" class="btn btn-gold btn-lg w-full !py-4 !text-lg" ${app.submitting ? 'disabled' : ''}>
        ${app.submitting ? esc(t('guess.submitting')) : `${icon('check', 'w-5 h-5')}${esc(t('guess.submit'))}`}
      </button>
    </div>
  </form>`;
}

export function guessView() {
  const s = store.state;
  let content = '';
  if (!s) content = `<div class="text-center text-slate-400 py-20">${esc(t('app.loading'))}</div>`;
  else {
    const lock = currentLock();
    if (lock) content = doneCard(lock);
    else if (!s.guessOpen) content = stateCard('lock', t('guess.closedTitle'), t('guess.closedBody'), 'rose');
    else if (!finalists().some((f) => f.ready)) content = stateCard('users', t('guess.notReadyTitle'), t('guess.notReadyBody'));
    else content = form();
  }
  return `
  ${previewBar()}
  <main class="safe-x max-w-lg mx-auto pb-10 safe-pt" data-key="guess-main">
    ${topBrand()}
    ${hero()}
    ${content}
  </main>`;
}

/* ---------------------------------------------------------------- */
async function submit() {
  const f = app.form;
  const s = store.state;
  const cls = parseInt(f.cls, 10); const num = parseInt(f.num, 10);
  const name = f.name.trim();
  const err = !Number.isInteger(cls) || cls < 1 || cls > 99 ? t('guess.errCls')
    : !Number.isInteger(num) || num < 1 || num > 99 ? t('guess.errNum')
    : !name ? t('guess.errName')
    : !finalists().find((x) => x.slot === f.pick && x.ready) ? t('guess.errPick') : '';
  if (err) { app.formError = err; rerender(); return; }
  const pickName = finalistName(f.pick);
  const ok = await confirmDialog({ title: t('guess.confirmTitle'), body: t('guess.confirmBody', { cls, num, name, pick: pickName }), okText: t('guess.confirmOk'), icon: 'check' });
  if (!ok) return;
  const g = { id: guessId(cls, num), cls, num, name, pick: f.pick, pickName, sessionId: s.sessionId, createdAt: Date.now() };
  app.submitting = true; app.formError = ''; rerender();
  try {
    await store.submitGuess(g);
    app.pendingLockId = g.id;
    saveJSON(LOCK_KEY, g);
    app.form = { cls: '', num: '', name: '', pick: '' };
    app.submitting = false;
    rerender();
    smallConfetti();
  } catch (e) {
    app.submitting = false;
    app.formError = e.message === 'duplicate' ? t('guess.errDuplicate') : e.message === 'closed' ? t('guess.errClosed') : t('guess.errNetwork');
    if (!['duplicate', 'closed'].includes(e.message)) console.warn(e);
    rerender();
  }
}

export const guessActions = {
  pick(el) { app.form.pick = el.dataset.slot; app.formError = ''; rerender(); },
  previewBack() {
    if (app.isGuessMode) { location.href = location.pathname; return; }
    app.view = 'admin'; rerender(); window.scrollTo({ top: 0 });
  },
  previewUnlock() { saveJSON(LOCK_KEY, null); app.pendingLockId = null; rerender(); toast(t('guess.unlocked'), 'success'); },
  studentSound() {
    const p = audio.prefs; const on = !(p.bgm || p.sfx);
    audio.setBgm(on); audio.setSfx(on);
  },
};

export const guessBinds = {
  form(el) { app.form[el.dataset.k] = el.value; if (app.formError) { app.formError = ''; rerender(); } },
};

export function bindGuessSubmit() {
  document.addEventListener('submit', (e) => {
    if (e.target.matches('[data-form="guess"]')) { e.preventDefault(); submit(); }
  });
}
