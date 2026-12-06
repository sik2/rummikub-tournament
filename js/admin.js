/** 관리자 화면: 헤더 + 3개 탭 + 모달 + 연출 오버레이 */
import { store, TEAMS, newId, guessId, defaultState } from './store.js';
import { app, finalists, finalistName, sortByClass, guessUrl, isLocalhost, correctGuesses, saveJSON, DRAW_KEY } from './ctx.js';
import { t, KO } from './strings.ko.js';
import { esc, icon } from './dom.js';
import { audio } from './audio.js';
import { toast, confirmDialog, bigConfetti, smallConfetti, mediumConfetti, copyText, fmtTime } from './ui.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let rerender = () => {};
export function setRerender(fn) { rerender = fn; }

/* ================================================================== */
/* 헤더                                                                 */
/* ================================================================== */
function header() {
  const s = store.state;
  const cloud = store.mode !== 'local';
  const p = audio.prefs;
  const open = s?.guessOpen !== false;
  const bgmFile = audio.bgmFileName;
  const celebFile = audio.celebFileName;
  const sfxLabel = p.sfx ? t('header.sfxOn') : t('header.sfxOff');
  const bgmLabel = p.bgm ? t('header.bgmOn') : t('header.bgmOff');
  return `
  <header class="app-header sticky short:static top-0 z-40 border-b border-white/[0.06] bg-navy-900/70 backdrop-blur-xl">
    <div class="safe-x max-w-[1720px] mx-auto py-2.5 lg:py-0 lg:h-[76px] flex flex-wrap lg:flex-nowrap items-center gap-x-3 gap-y-2 lg:gap-4 2xl:gap-6">
      <div class="flex items-center gap-3 shrink-0 min-w-0">
        <div class="relative hidden sm:block">
          <span class="tile text-tile-red -rotate-6 absolute -left-1 top-0 scale-90 opacity-70">7</span>
          <span class="tile text-tile-blue relative left-3 rotate-3">R</span>
        </div>
        <div class="sm:pl-3">
          <h1 class="whitespace-nowrap text-lg sm:text-xl xl:text-[1.45rem] font-extrabold tracking-tight text-white">${esc(t('app.title'))}</h1>
          <div class="mt-0.5 flex items-center gap-2 text-xs font-semibold whitespace-nowrap ${cloud ? 'text-emerald-300' : 'text-amber-300'}">
            <span class="dot ${cloud ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
            ${esc(cloud ? t('sync.cloud') : t('sync.local'))}
            ${cloud ? `<span class="text-slate-500 font-medium">· ${esc(store.mode === 'firebase' ? t('sync.cloudFirebase') : t('sync.cloudSupabase'))}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="hdr-controls order-3 lg:order-2 w-full lg:w-auto lg:ml-auto min-w-0 flex items-center gap-1.5 2xl:gap-2 flex-nowrap">
        <button class="btn btn-ghost hdr-btn" data-action="resetBracket" title="${esc(t('header.reset'))}" aria-label="${esc(t('header.reset'))}">${icon('reset')}<span>${esc(t('header.reset'))}</span></button>
        <span class="hdr-sep"></span>
        <button class="btn btn-ghost hdr-btn hdr-compact ${p.sfx ? 'is-on' : ''}" data-action="toggleSfx" aria-pressed="${p.sfx}" title="${esc(sfxLabel)}" aria-label="${esc(sfxLabel)}">${icon(p.sfx ? 'volume' : 'volumeX')}<span class="hdr-label">${esc(sfxLabel)}</span></button>
        <button class="btn btn-ghost hdr-btn hdr-compact ${p.bgm ? 'is-on' : ''}" data-action="toggleBgm" aria-pressed="${p.bgm}" title="${esc(bgmLabel)}" aria-label="${esc(bgmLabel)}">${icon(p.bgm ? 'music' : 'musicOff')}<span class="hdr-label">${esc(bgmLabel)}</span></button>
        <button class="btn btn-ghost hdr-btn hdr-compact relative ${bgmFile ? 'is-on' : ''}" data-action="fileBtn" data-kind="bgm" aria-label="${esc(t('header.bgmLoad'))}" title="${esc(bgmFile ? `${t('header.fileLoadedBgm')}: ${bgmFile}` : `${t('header.bgmLoad')} · ${t('header.builtinBgm')}`)}">${icon('upload')}<span class="hdr-label">${esc(t('header.bgmLoad'))}</span>${bgmFile ? '<span class="hdr-dot"></span>' : ''}</button>
        <button class="btn btn-ghost hdr-btn hdr-compact relative ${celebFile ? 'is-on' : ''}" data-action="fileBtn" data-kind="celeb" aria-label="${esc(t('header.celebLoad'))}" title="${esc(celebFile ? `${t('header.fileLoadedCeleb')}: ${celebFile}` : `${t('header.celebLoad')} · ${t('header.builtinCeleb')}`)}">${icon('party')}<span class="hdr-label">${esc(t('header.celebLoad'))}</span>${celebFile ? '<span class="hdr-dot"></span>' : ''}</button>
      </div>
      <div class="order-2 lg:order-3 ml-auto lg:-ml-2.5 2xl:-ml-4 flex items-center gap-1.5 2xl:gap-2 shrink-0">
        <span class="hdr-sep hidden lg:block"></span>
        <button class="group flex items-center gap-2.5 rounded-xl p-1 sm:pl-1.5 sm:pr-3 sm:py-1.5 bg-white/[0.05] border border-white/10 hover:border-gold-300/50 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-300/80 focus-visible:outline-offset-2 transition shrink-0" data-action="openQr" title="${esc(t('qrModal.title'))}" aria-label="${esc(`${t('header.qrLabel')} · ${open ? t('status.open') : t('status.closed')}`)}">
          <div class="relative shrink-0"><div class="qr-box w-10 h-10 p-1 rounded-lg" id="qr-mini" data-morph-skip></div><span class="sm:hidden absolute -top-1 -right-1 w-3 h-3 rounded-full ring-2 ring-navy-900 ${open ? 'bg-emerald-400' : 'bg-rose-400'}" aria-hidden="true"></span></div>
          <div class="hidden sm:block text-left leading-tight">
            <div class="text-[0.8rem] font-bold text-white whitespace-nowrap">${esc(t('header.qrLabel'))}</div>
            <span class="badge mt-1 ${open ? 'badge-open' : 'badge-closed'}"><span class="w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-rose-400'}"></span>${esc(open ? t('status.open') : t('status.closed'))}</span>
          </div>
        </button>
        <button class="btn btn-indigo hdr-btn shrink-0" data-action="openPreview" aria-label="${esc(t('header.preview'))}" title="${esc(t('header.preview'))}">${icon('phone')}<span class="hidden sm:inline">${esc(t('header.preview'))}</span></button>
      </div>
    </div>
  </header>`;
}

function fileMenu() {
  const m = app.menu;
  if (!m) return '';
  const isBgm = m.kind === 'bgm';
  const name = isBgm ? audio.bgmFileName : audio.celebFileName;
  return `
  <div class="fixed inset-0 z-[60]" data-action="closeMenu"></div>
  <div class="menu fixed z-[61] w-72 glass-strong rounded-2xl p-2" style="top:${m.y}px; left:${Math.max(12, m.x - 288)}px">
    <div class="px-3 py-2">
      <div class="eyebrow">${esc(isBgm ? t('header.fileLoadedBgm') : t('header.fileLoadedCeleb'))}</div>
      <div class="mt-1 text-sm font-semibold text-gold-200 truncate">${esc(name)}</div>
    </div>
    ${!isBgm ? `<button class="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-white/10 text-sm font-semibold" data-action="previewCeleb">${icon('play')}${esc(t('header.fileMenuPlay'))}</button>` : ''}
    <button class="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-white/10 text-sm font-semibold" data-action="pickFile" data-kind="${m.kind}">${icon('upload')}${esc(t('header.fileMenuChange'))}</button>
    <button class="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-rose-500/15 text-rose-200 text-sm font-semibold" data-action="clearFile" data-kind="${m.kind}">${icon('reset')}${esc(isBgm ? t('header.fileMenuClearBgm') : t('header.fileMenuClearCeleb'))}</button>
  </div>`;
}

/* ================================================================== */
/* 탭 바                                                                */
/* ================================================================== */
const TABS = ['bracket', 'guess', 'draw'];
function tabbar() {
  const i = Math.max(0, TABS.indexOf(app.tab));
  return `
  <nav class="safe-x max-w-[1720px] mx-auto pt-4 sm:pt-6">
    <div class="tabbar glass rounded-[1.15rem] p-1.5 grid grid-cols-3" role="tablist">
      <div class="tab-indicator" style="left: calc(${i} * (100% - 12px) / 3 + 6px); width: calc((100% - 12px) / 3);"></div>
      ${TABS.map((k) => {
        const [emo, ...rest] = t(`tabs.${k}`).split(' ');
        return `
        <button class="tab-btn rounded-xl px-1.5 sm:px-2 py-2 sm:py-3.5 min-h-[56px] sm:min-h-0 text-[0.8rem] leading-tight sm:leading-normal sm:text-base lg:text-lg font-bold flex flex-col sm:block items-center justify-center gap-0.5 text-center sm:whitespace-nowrap" role="tab" aria-selected="${app.tab === k}" data-action="tab" data-tab="${k}"><span aria-hidden="true">${esc(emo)}</span> <span>${esc(rest.join(' '))}</span></button>`;
      }).join('')}
    </div>
  </nav>`;
}

/* ================================================================== */
/* 탭 1: 토너먼트 대진표                                                */
/* ================================================================== */
function sectionTitle(eyebrow, title, sub, right = '') {
  return `
  <div class="flex flex-wrap items-end justify-between gap-3 mb-5">
    <div>
      ${eyebrow ? `<div class="eyebrow mb-1.5">${esc(eyebrow)}</div>` : ''}
      <h2 class="text-2xl lg:text-[1.75rem] font-extrabold tracking-tight text-white leading-tight">${title}</h2>
      ${sub ? `<p class="mt-1.5 text-slate-400 text-sm lg:text-[0.95rem]">${esc(sub)}</p>` : ''}
    </div>
    ${right}
  </div>`;
}

function teamCard(team) {
  const s = store.state;
  const names = s.teams[team];
  const w = s.teamWinners[team];
  const winnerName = w != null ? names[w] : '';
  return `
  <div class="glass team-${team} rounded-3xl p-4 sm:p-5 relative overflow-hidden">
    <div class="absolute inset-x-0 top-0 h-1 team-bar opacity-80"></div>
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-3">
        <span class="w-10 h-10 rounded-xl team-soft team-accent grid place-items-center text-lg font-black">${team}</span>
        <h3 class="text-xl font-extrabold text-white">${esc(t('bracket.teamName', { team }))}</h3>
      </div>
      ${w != null ? `<span class="badge bg-gold-400/15 text-gold-200 border border-gold-400/40 pop-in" data-key="adv-${w}">${icon('check', 'w-3 h-3')}${esc(t('bracket.advanced'))}</span>` : ''}
    </div>
    <div class="space-y-2">
      ${names.map((n, i) => {
        const on = w === i;
        return `
        <div class="player-row ${on ? 'is-winner' : ''} rounded-2xl p-1.5 flex items-center gap-2">
          <span class="w-8 h-8 shrink-0 rounded-lg grid place-items-center text-sm font-black bg-white/5 team-accent">${i + 1}</span>
          <input class="field !py-2 text-base" data-bind="team" data-team="${team}" data-idx="${i}" value="${esc(n)}" placeholder="${esc(t('bracket.playerPlaceholder', { n: i + 1 }))}" maxlength="20" autocomplete="off" />
          <button class="btn ${on ? 'btn-gold' : 'btn-ghost'} !px-3 !py-2 max-sm:!px-2 max-sm:w-[4.75rem] text-[0.82rem] shrink-0" data-action="pickTeamWinner" data-team="${team}" data-idx="${i}" title="${on ? esc(t('bracket.deselectHint')) : ''}">
            ${on ? `${icon('crown', 'w-3.5 h-3.5')}${esc(t('bracket.picked'))}` : esc(t('bracket.pickWinner'))}
          </button>
        </div>`;
      }).join('')}
    </div>
    <div class="sr-only">${esc(winnerName)}</div>
  </div>`;
}

function byeCard() {
  const s = store.state;
  const has = !!s.bye.trim();
  return `
  <div class="glass team-BYE rounded-3xl p-4 sm:p-5 relative overflow-hidden flex flex-col">
    <div class="absolute inset-x-0 top-0 h-1 team-bar opacity-80"></div>
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-3">
        <span class="w-10 h-10 rounded-xl team-soft team-accent grid place-items-center">${icon('sparkles', 'w-5 h-5')}</span>
        <h3 class="text-xl font-extrabold text-white">${esc(t('bracket.byeTitle'))}</h3>
      </div>
      ${has ? `<span class="badge bg-gold-400/15 text-gold-200 border border-gold-400/40">${icon('check', 'w-3 h-3')}${esc(t('bracket.advanced'))}</span>` : ''}
    </div>
    <p class="text-sm text-slate-400 mb-3">${esc(t('bracket.byeSub'))}</p>
    <div class="player-row ${has ? 'is-winner' : ''} rounded-2xl p-1.5">
      <input class="field !py-2 text-base" data-bind="bye" value="${esc(s.bye)}" placeholder="${esc(t('bracket.byePlaceholder'))}" maxlength="20" autocomplete="off" />
    </div>
    <div class="flex-1 grid place-items-center mt-4 opacity-40 select-none" aria-hidden="true">
      <div class="flex gap-1.5">
        <span class="tile text-tile-red !w-7 !h-9 !text-base">1</span><span class="tile text-tile-blue !w-7 !h-9 !text-base -translate-y-1">2</span><span class="tile text-amber-500 !w-7 !h-9 !text-base">3</span><span class="tile text-slate-800 !w-7 !h-9 !text-base -translate-y-1">4</span>
      </div>
    </div>
  </div>`;
}

function finalCard(f) {
  const s = store.state;
  const isChamp = s.champion === f.slot;
  const someChamp = !!s.champion;
  const initial = f.name ? [...f.name][0] : '';
  return `
  <div class="finalist glass rounded-3xl px-3 pb-4 pt-7 sm:px-6 sm:pb-6 sm:pt-9 lg:px-7 lg:pb-7 lg:pt-10 text-center flex flex-col items-center ${!f.ready ? 'is-empty' : ''} ${isChamp ? 'is-champion shine' : someChamp ? 'is-dim' : ''}">
    <div class="relative mb-4">
      ${isChamp ? `<div class="absolute -top-7 left-1/2 -translate-x-1/2 text-gold-300 pop-in">${icon('crown', 'w-8 h-8')}</div>` : ''}
      <div class="w-14 h-14 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full grid place-items-center text-2xl sm:text-3xl lg:text-4xl font-black ${f.ready ? (isChamp ? 'bg-gradient-to-b from-gold-200 to-gold-500 text-navy-900' : 'bg-gradient-to-b from-indigo-400/40 to-indigo-600/30 text-white border border-white/15') : 'bg-white/[0.04] border border-dashed border-white/15 text-slate-600'}">
        ${f.ready ? esc(initial) : '?'}
      </div>
    </div>
    <div class="min-h-[3rem] lg:min-h-[3.5rem] flex items-center max-w-full">
      ${f.ready
        ? `<div class="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight ${isChamp ? 'text-gold-grad' : 'text-white'} break-all text-balance">${esc(f.name)}</div>`
        : `<div class="text-base sm:text-lg font-semibold text-slate-500">${esc(t('bracket.waiting'))}</div>`}
    </div>
    <div class="mt-4 sm:mt-5 w-full">
      ${isChamp
        ? `<button class="btn btn-gold w-full btn-lg final-btn" data-action="pickChampion" data-slot="${f.slot}">${icon('trophy', 'w-5 h-5')}${esc(t('bracket.champion'))}</button>
           <button class="mt-1 px-3 py-2 lg:mt-2 lg:p-0 coarse-tap text-xs text-slate-400 hover:text-slate-200 underline-offset-4 hover:underline" data-action="cancelChampion">${esc(t('bracket.cancelChampion'))}</button>`
        : `<button class="btn btn-ghost w-full btn-lg final-btn" data-action="pickChampion" data-slot="${f.slot}" ${f.ready ? '' : 'disabled'}>${icon('trophy', 'w-5 h-5')}${esc(t('bracket.confirmChampion'))}</button>`}
    </div>
  </div>`;
}

function bracketTab() {
  const fs = finalists();
  const ready = fs.filter((f) => f.ready).length;
  return `
  <section class="fade-up">
    ${sectionTitle('', esc(t('bracket.prelimTitle')), t('bracket.prelimSub'))}
    <div class="grid gap-5 md:grid-cols-2 2xl:grid-cols-4">
      ${TEAMS.map(teamCard).join('')}
      ${byeCard()}
    </div>
  </section>

  <section class="mt-12 fade-up">
    ${sectionTitle('', `<span class="text-gold-grad">${esc(t('bracket.finalTitle'))}</span>`, t('bracket.finalSub'),
      `<span class="chip !cursor-default ${ready === 4 ? 'is-active' : ''}">${icon('users', 'w-4 h-4')}${esc(t('bracket.finalistsReady', { n: ready }))}</span>`)}
    <div class="relative">
      <div class="absolute -inset-y-6 inset-x-0 sm:-inset-6 rounded-[2.5rem] bg-gradient-to-b from-gold-400/[0.06] to-indigo-500/[0.06] blur-2xl pointer-events-none"></div>
      <div class="relative grid gap-3 sm:gap-5 grid-cols-2 xl:grid-cols-4">
        ${fs.map(finalCard).join('')}
      </div>
    </div>
  </section>`;
}

/* ================================================================== */
/* 탭 2: QR 및 현황                                                     */
/* ================================================================== */
function guessTab() {
  const s = store.state;
  const open = s.guessOpen;
  const guesses = store.guesses;
  const total = guesses.length;
  const fs = finalists();
  const counts = Object.fromEntries(fs.map((f) => [f.slot, 0]));
  guesses.forEach((g) => { if (counts[g.pick] != null) counts[g.pick]++; });
  const max = Math.max(0, ...Object.values(counts));

  // 명단 필터·검색
  const q = app.search.trim().toLowerCase();
  let rows = sortByClass(guesses);
  if (app.filter !== 'all') rows = rows.filter((g) => g.pick === app.filter);
  if (q) {
    rows = rows.filter((g) => {
      const C = t('common.clsSuffix'); const N = t('common.numSuffix');
      const hay = [`${g.cls}${C}`, `${g.num}${N}`, String(g.cls), String(g.num), g.name, `${g.cls}${C} ${g.num}${N}`].join(' ').toLowerCase();
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
  }

  return `
  <section class="fade-up grid gap-6 lg:grid-cols-[minmax(320px,400px)_1fr] items-start">
    <div class="space-y-6 lg:sticky lg:top-[100px]">
      <div class="glass rounded-3xl p-5 sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-xl font-extrabold text-white">${esc(t('guessAdmin.qrCardTitle'))}</h3>
            <p class="text-sm text-slate-400 mt-1">${esc(t('guessAdmin.qrCardSub'))}</p>
          </div>
          <span class="badge ${open ? 'badge-open' : 'badge-closed'} text-sm !px-3 !py-1"><span class="w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-400' : 'bg-rose-400'}"></span>${esc(open ? t('status.open') : t('status.closed'))}</span>
        </div>
        <button class="mt-5 block w-full max-w-[280px] mx-auto group relative" data-action="openQr" aria-label="${esc(t('guessAdmin.qrBig'))}" title="${esc(t('guessAdmin.qrBig'))}">
          <div class="qr-box p-4 shadow-2xl shadow-black/40 transition group-hover:scale-[1.02] ${open ? '' : 'opacity-40 grayscale'}" id="qr-card" data-morph-skip></div>
          <span class="absolute bottom-2 right-2 w-9 h-9 rounded-xl bg-navy-900/80 text-white grid place-items-center opacity-0 group-hover:opacity-100 transition">${icon('maximize')}</span>
        </button>
        <div class="mt-3 text-center text-xs text-slate-500 break-all font-mono">${esc(guessUrl())}</div>
        ${isLocalhost() ? `<div class="mt-3 rounded-xl bg-amber-400/10 border border-amber-400/25 text-amber-200 text-xs p-3 leading-relaxed">${esc(t('guessAdmin.localhostWarn'))}</div>` : ''}
        <div class="mt-5 rounded-2xl bg-white/[0.04] border border-white/[0.06] p-4 flex items-center justify-between">
          <div class="flex items-center gap-2 text-slate-300 font-semibold">${icon('users', 'w-5 h-5 text-indigo-300')}${esc(t('guessAdmin.participants'))}</div>
          <div class="text-4xl font-black text-white tabular-nums">${total}<span class="text-lg text-slate-400 font-bold ml-1">${esc(t('common.unitPeople'))}</span></div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <button class="btn btn-ghost btn-lg" data-action="openQr">${icon('maximize')}${esc(t('guessAdmin.qrBig'))}</button>
          ${open
            ? `<button class="btn btn-gold btn-lg" data-action="closeGuess" ${app.busy ? 'disabled' : ''}>${icon('lock')}${esc(t('guessAdmin.closeBtn'))}</button>`
            : `<button class="btn btn-indigo btn-lg" data-action="reopenGuess">${icon('unlock')}${esc(t('guessAdmin.reopenBtn'))}</button>`}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 sm:p-6">
        <div class="flex items-center gap-3 mb-4">
          <span class="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-300 grid place-items-center">${icon('flask')}</span>
          <div>
            <h3 class="font-bold text-white">${esc(t('guessAdmin.toolsTitle'))}</h3>
            <p class="text-xs text-slate-400">${esc(t('guessAdmin.toolsSub'))}</p>
          </div>
        </div>
        <div class="grid gap-2">
          <button class="btn btn-ghost justify-start" data-action="addDummy">${icon('users')}${esc(t('guessAdmin.dummyBtn'))}</button>
          <button class="btn btn-danger justify-start" data-action="resetGuesses">${icon('trash')}${esc(t('guessAdmin.resetAllBtn'))}</button>
        </div>
      </div>
    </div>

    <div class="space-y-6 min-w-0">
      <div class="glass rounded-3xl p-5 sm:p-6">
        ${sectionTitle('', esc(t('guessAdmin.statsTitle')), t('guessAdmin.statsSub'), `<span class="text-sm text-slate-400 font-semibold">${esc(t('qrModal.count', { n: total }))}</span>`)}
        <div class="grid gap-4">
          ${fs.map((f) => {
            const c = counts[f.slot];
            const pct = total ? Math.round((c / total) * 1000) / 10 : 0;
            const lead = c > 0 && c === max;
            return `
            <div>
              <div class="flex items-baseline justify-between gap-3 mb-2">
                <div class="flex items-center gap-2 min-w-0">
                  ${lead ? `<span class="text-gold-300">${icon('crown', 'w-4 h-4')}</span>` : ''}
                  <span class="text-lg lg:text-xl font-bold truncate ${f.ready ? 'text-white' : 'text-slate-500'}">${esc(f.name || t('bracket.waiting'))}</span>
                </div>
                <div class="shrink-0 tabular-nums"><span class="text-xl lg:text-2xl font-black ${lead ? 'text-gold-200' : 'text-white'}">${c}</span><span class="ml-0.5 text-sm text-slate-400 font-semibold">${esc(t('common.unitVotes'))} · ${pct}%</span></div>
              </div>
              <div class="bar-track h-3.5"><div class="bar-fill ${lead ? 'is-lead' : ''}" style="width:${pct}%"></div></div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="glass rounded-3xl p-5 sm:p-6">
        ${sectionTitle('', esc(t('guessAdmin.rosterTitle')), t('guessAdmin.rosterSub'))}
        <div class="flex flex-col xl:flex-row xl:items-center gap-3 mb-4">
          <div class="flex flex-wrap gap-2">
            <button class="chip ${app.filter === 'all' ? 'is-active' : ''}" data-action="filter" data-slot="all">${esc(t('guessAdmin.filterAll'))}<span class="opacity-60 tabular-nums">${total}</span></button>
            ${fs.map((f) => `<button class="chip ${app.filter === f.slot ? 'is-active' : ''}" data-action="filter" data-slot="${f.slot}" ${f.ready || counts[f.slot] ? '' : 'disabled'}>${esc(f.name || t('bracket.waiting'))}<span class="opacity-60 tabular-nums">${counts[f.slot]}</span></button>`).join('')}
          </div>
          <label class="xl:ml-auto relative block xl:w-72">
            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">${icon('search')}</span>
            <input class="field !pl-9" type="search" data-bind="search" value="${esc(app.search)}" placeholder="${esc(t('guessAdmin.searchPlaceholder'))}" autocomplete="off" />
          </label>
        </div>
        <div class="overflow-x-auto -mx-2 scroll-y">
          <table class="roster w-full text-left sm:min-w-[560px]">
            <thead>
              <tr class="text-[0.8rem] text-slate-400 border-b border-white/[0.08]">
                <th class="px-3 py-3 font-semibold w-16">${esc(t('guessAdmin.colClass'))}</th>
                <th class="px-3 py-3 font-semibold w-16">${esc(t('guessAdmin.colNum'))}</th>
                <th class="px-3 py-3 font-semibold">${esc(t('guessAdmin.colName'))}</th>
                <th class="px-3 py-3 font-semibold">${esc(t('guessAdmin.colPick'))}</th>
                <th class="px-3 py-3 font-semibold hidden md:table-cell">${esc(t('guessAdmin.colTime'))}</th>
                <th class="px-3 py-3 font-semibold text-right w-20">${esc(t('guessAdmin.colAction'))}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((g) => `
              <tr class="border-b border-white/[0.04]" data-key="${esc(g.id)}">
                <td class="r-cls px-3 py-3 font-bold tabular-nums text-slate-200">${esc(g.cls)}<span class="sm:hidden">${esc(t('common.clsSuffix'))}</span></td>
                <td class="r-num px-3 py-3 font-bold tabular-nums text-slate-200">${esc(g.num)}<span class="sm:hidden">${esc(t('common.numSuffix'))}</span></td>
                <td class="r-name px-3 py-3 font-semibold text-white text-[1.05rem] break-all">${esc(g.name)}</td>
                <td class="r-pick px-3 py-3"><span class="inline-flex max-w-full break-all items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold ${s.champion && g.pick === s.champion ? 'bg-gold-400/15 text-gold-200' : 'bg-white/[0.06] text-slate-200'}">${esc(finalistName(g.pick, g.pickName || t('guessAdmin.pickUnknown')))}</span></td>
                <td class="px-3 py-3 text-sm text-slate-400 tabular-nums hidden md:table-cell">${esc(fmtTime(g.createdAt))}</td>
                <td class="r-del px-3 py-3 text-right"><button class="btn btn-icon row-del border" data-action="deleteGuess" data-id="${esc(g.id)}" title="${esc(t('common.delete'))}" aria-label="${esc(t('common.delete'))}">${icon('trash')}</button></td>
              </tr>`).join('') : `
              <tr><td colspan="6" class="px-3 py-16 text-center"><div class="mx-auto mb-3 w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.07] grid place-items-center text-slate-500">${icon(total ? 'search' : 'users', 'w-5 h-5')}</div><div class="text-slate-400 font-medium">${esc(total ? t('guessAdmin.rosterEmpty') : t('guessAdmin.statsEmpty'))}</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>`;
}

/* ================================================================== */
/* 탭 3: 추첨                                                           */
/* ================================================================== */
const QUICK = [5, 10, 15, 20, 30];

function validDraw() {
  const d = app.draw;
  const s = store.state;
  if (!d || !s) return null;
  if (d.sessionId !== s.sessionId) return null;
  return d;
}

function drawTab() {
  const s = store.state;
  const champName = s.champion ? finalistName(s.champion) : '';
  const pool = correctGuesses();
  const n = app.drawCount;
  const actual = Math.min(n, pool.length);
  const d = validDraw();

  let notice = '';
  if (!s.champion) notice = `<div class="rounded-2xl bg-amber-400/10 border border-amber-400/25 text-amber-100 text-sm p-4 leading-relaxed">${esc(t('draw.needChampion'))}</div>`;
  else if (!pool.length) notice = `<div class="rounded-2xl bg-white/[0.04] border border-white/10 text-slate-300 text-sm p-4">${esc(t('draw.noCorrect'))}</div>`;
  else if (pool.length < n) notice = `<div class="rounded-2xl bg-indigo-400/10 border border-indigo-400/30 text-indigo-100 text-sm p-4 leading-relaxed">${esc(t('draw.fewer', { correct: pool.length, n }))}</div>`;

  return `
  <section class="fade-up grid gap-6 lg:grid-cols-[minmax(320px,400px)_1fr] items-start">
    <div class="space-y-6 lg:sticky lg:top-[100px]">
      <div class="glass rounded-3xl p-5 sm:p-6">
        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-2xl bg-white/[0.04] border border-white/[0.06] p-4 min-w-0">
            <div class="eyebrow">${esc(t('draw.championLabel'))}</div>
            <div class="mt-2 text-xl sm:text-2xl font-extrabold break-all line-clamp-2 sm:line-clamp-none sm:break-normal sm:truncate leading-tight ${champName ? 'text-gold-grad' : 'text-slate-500 !text-base !font-semibold'}">${esc(champName || '—')}</div>
          </div>
          <div class="rounded-2xl bg-white/[0.04] border border-white/[0.06] p-4">
            <div class="eyebrow">${esc(t('draw.correctLabel'))}</div>
            <div class="mt-2 text-2xl font-extrabold text-white tabular-nums">${pool.length}<span class="text-base text-slate-400 ml-0.5">${esc(t('common.unitPeople'))}</span></div>
          </div>
        </div>

        <div class="mt-6">
          <h3 class="text-lg font-bold text-white">${esc(t('draw.settingsTitle'))}</h3>
          <p class="text-sm text-slate-400 mt-0.5">${esc(t('draw.settingsSub'))}</p>
          <div class="mt-4 flex items-center gap-3">
            <button class="btn btn-ghost !w-14 !h-14 !rounded-2xl" data-action="drawStep" data-d="-1" ${n <= 1 ? 'disabled' : ''} aria-label="${esc(t('draw.decrease'))}" title="${esc(t('draw.decrease'))}">${icon('minus', 'w-5 h-5')}</button>
            <div class="flex-1 min-w-0 relative">
              <input class="field text-center !text-4xl !font-black !py-2.5 !pr-9 sm:!pr-3 tabular-nums" type="number" inputmode="numeric" min="1" max="100" data-bind="drawCount" value="${n}" aria-label="${esc(t('draw.settingsTitle'))}" />
              <span class="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold pointer-events-none">${esc(t('common.unitPeople'))}</span>
            </div>
            <button class="btn btn-ghost !w-14 !h-14 !rounded-2xl" data-action="drawStep" data-d="1" ${n >= 100 ? 'disabled' : ''} aria-label="${esc(t('draw.increase'))}" title="${esc(t('draw.increase'))}">${icon('plus', 'w-5 h-5')}</button>
          </div>
          <div class="mt-4">
            <div class="eyebrow mb-2">${esc(t('draw.quick'))}</div>
            <div class="grid grid-cols-5 gap-2">
              ${QUICK.map((q) => `<button class="chip justify-center !px-0 ${n === q ? 'is-active' : ''}" data-action="drawQuick" data-n="${q}">${esc(t('common.people', { n: q }))}</button>`).join('')}
            </div>
          </div>
        </div>

        ${notice ? `<div class="mt-5">${notice}</div>` : ''}

        <button class="mt-6 btn btn-gold btn-xl w-full" data-action="startDraw" ${actual > 0 && !app.busy ? '' : 'disabled'}>
          ${icon('gift', 'w-6 h-6')}${esc(t('draw.start', { n: actual || n }))}
        </button>
      </div>
    </div>

    <div class="min-w-0">${d ? drawResults(d) : `
      <div class="glass rounded-3xl p-10 min-h-[420px] grid place-items-center text-center">
        <div>
          <div class="mx-auto w-20 h-20 rounded-3xl bg-indigo-500/10 border border-indigo-400/20 grid place-items-center text-indigo-300 mb-5">${icon('gift', 'w-9 h-9')}</div>
          <h3 class="text-2xl font-bold text-white">${esc(t('draw.resultTitle'))}</h3>
          <p class="text-slate-400 mt-2">${esc(t('draw.emptyResult'))}</p>
        </div>
      </div>`}
    </div>
  </section>`;
}

function drawResults(d) {
  const total = d.winners.length;
  const shown = d.revealed.filter(Boolean).length;
  let order = d.winners.map((w, i) => ({ w, i }));
  if (app.drawSort === 'class') order = sortByClass(d.winners).map((w) => ({ w, i: d.winners.indexOf(w) }));
  return `
  <div class="glass rounded-3xl p-5 sm:p-6">
    <div class="draw-head flex flex-wrap items-center gap-2 sm:gap-3 mb-5 sm:mb-6">
      <div class="mr-auto">
        <h3 class="text-2xl lg:text-3xl font-extrabold text-white">${esc(t('draw.resultTitle'))}</h3>
        <div class="mt-1 text-slate-400 font-semibold"><span class="text-gold-200 text-xl font-black tabular-nums">${shown}</span> / <span class="tabular-nums">${total}</span>${esc(t('common.revealSuffix'))}</div>
      </div>
      <div class="flex items-center rounded-xl bg-white/[0.05] border border-white/10 p-1">
        <button class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${app.drawSort === 'draw' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}" data-action="drawSort" data-sort="draw">${esc(t('draw.sortDraw'))}</button>
        <button class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${app.drawSort === 'class' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}" data-action="drawSort" data-sort="class">${esc(t('draw.sortClass'))}</button>
      </div>
      <button class="btn btn-ghost" data-action="copyWinners">${icon('copy')}${esc(t('draw.copy'))}</button>
      <button class="btn btn-indigo" data-action="revealNext" ${shown >= total ? 'disabled' : ''}>${icon('eye')}${esc(t('draw.next'))}</button>
      <button class="btn btn-gold" data-action="revealAll" ${shown >= total ? 'disabled' : ''}>${icon('sparkles')}${esc(t('draw.all'))}</button>
    </div>
    <div class="grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 stagger">
      ${order.map(({ w, i }) => {
        const r = d.revealed[i];
        return `
        <div class="flip h-40 sm:h-44 lg:h-48 ${r ? 'is-revealed' : ''}" data-key="card-${i}" data-action="revealOne" data-i="${i}" role="button" tabindex="0" aria-label="${r ? esc(w.name) : esc(t('draw.hidden'))}">
          <div class="flip-inner">
            <div class="flip-face card-mystery grid place-items-center p-4 text-center">
              <span class="absolute top-3 left-4 text-xs font-black text-indigo-200/70 tabular-nums">#${i + 1}</span>
              <div>
                <div class="q-mark">?</div>
                <div class="mt-2 text-xs font-semibold text-indigo-100/70">${esc(t('draw.hidden'))}</div>
              </div>
            </div>
            <div class="flip-face flip-back card-winner grid place-items-center p-4 text-center">
              <span class="absolute top-3 left-4 text-xs font-black text-gold-200/80 tabular-nums">#${i + 1}</span>
              <span class="absolute top-3 right-4 text-gold-300/80">${icon('crown', 'w-4 h-4')}</span>
              <div class="min-w-0 w-full">
                <div class="text-sm font-bold text-gold-100/80 tabular-nums">${esc(t('draw.clsNum', { cls: w.cls, num: w.num }))}</div>
                <div class="mt-1.5 text-2xl lg:text-3xl font-black text-white break-all text-balance leading-tight">${esc(w.name)}</div>
              </div>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="mt-6 flex justify-end">
      <button class="text-sm text-slate-400 hover:text-white inline-flex items-center gap-1.5 coarse-tap px-2 py-2 -mx-2 lg:p-0 lg:mx-0" data-action="redraw">${icon('shuffle', 'w-4 h-4')}${esc(t('draw.redraw'))}</button>
    </div>
  </div>`;
}

/* ================================================================== */
/* 모달                                                                 */
/* ================================================================== */
export function adminModal() {
  const s = store.state;
  if (app.modal === 'champion' && s?.champion) {
    const name = finalistName(s.champion);
    return `
    <div class="modal-backdrop grid place-items-center p-4" data-action="closeModal" data-self="1">
      <div class="modal-panel glass-strong gold-ring rounded-[2rem] w-full max-w-3xl px-6 py-10 sm:p-16 short:px-8 short:py-6 text-center relative overflow-hidden">
        <div class="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(240,187,75,0.25),transparent)] pointer-events-none"></div>
        <div class="relative">
          <div class="mx-auto w-24 h-24 sm:w-28 sm:h-28 short:w-16 short:h-16 rounded-full bg-gradient-to-b from-gold-200 to-gold-500 text-navy-900 grid place-items-center shadow-[0_0_80px_-10px_rgba(240,187,75,0.9)] pop-in">${icon('trophy', 'w-12 h-12 sm:w-14 sm:h-14 short:w-8 short:h-8')}</div>
          <div class="mt-8 short:mt-4 text-3xl sm:text-5xl short:text-3xl font-black text-gold-grad tracking-tight">${esc(t('championModal.title'))}</div>
          <div class="champ-name mt-6 short:mt-3 font-black text-white tracking-tight break-all text-balance pop-in" style="animation-delay:.15s">${esc(name)}</div>
          <p class="mt-6 short:mt-3 text-lg sm:text-xl text-slate-300">${esc(t('championModal.sub'))}</p>
          <button class="mt-10 short:mt-5 btn btn-gold btn-lg min-w-40" data-action="closeModal">${esc(t('championModal.close'))}</button>
        </div>
      </div>
    </div>`;
  }
  if (app.modal === 'qr') {
    const open = s?.guessOpen !== false;
    return `
    <div class="modal-backdrop grid place-items-center p-4" data-action="closeModal" data-self="1">
      <div class="modal-panel glass-strong rounded-[2rem] w-full max-w-[min(92vw,1100px)] px-5 pb-6 pt-16 sm:p-10 short:p-6 relative">
        <button class="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 btn btn-ghost btn-icon !rounded-full" data-action="closeModal" aria-label="${esc(t('common.close'))}" title="${esc(t('common.close'))}">${icon('x', 'w-5 h-5')}</button>
        <div class="grid md:grid-cols-[auto_minmax(340px,1fr)] gap-6 sm:gap-8 md:gap-12 short:gap-8 items-center">
          <div class="qr-box qr-big-box p-4 sm:p-6 mx-auto w-[min(78vw,62vh)] md:w-[min(40vw,66vh)] ${open ? '' : 'opacity-40 grayscale'}" id="qr-big" data-morph-skip></div>
          <div class="text-center md:text-left">
            <span class="badge ${open ? 'badge-open' : 'badge-closed'} text-base !px-4 !py-1.5"><span class="w-2 h-2 rounded-full ${open ? 'bg-emerald-400' : 'bg-rose-400'}"></span>${esc(open ? t('status.open') : t('status.closed'))}</span>
            <h2 class="mt-5 short:mt-3 text-[2.5rem] sm:text-5xl xl:text-6xl short:text-4xl font-black text-gold-grad tracking-tight leading-[1.1] whitespace-nowrap">${esc(t('qrModal.title'))}</h2>
            <p class="mt-4 text-xl lg:text-2xl text-slate-200 font-semibold leading-snug max-w-md md:mx-0 mx-auto">${esc(t('qrModal.sub'))}</p>
            <div class="mt-8 short:mt-4 inline-flex items-center gap-3 rounded-2xl bg-white/[0.06] border border-white/10 px-5 py-4 short:py-3">
              ${icon('users', 'w-7 h-7 text-indigo-300')}
              <span class="text-[1.65rem] sm:text-3xl lg:text-4xl short:text-2xl font-black text-white tabular-nums whitespace-nowrap">${esc(t('qrModal.count', { n: store.guesses.length }))}</span>
            </div>
            <div class="mt-6 short:mt-3 text-sm text-slate-500 break-all font-mono leading-relaxed">${esc(guessUrl())}</div>
          </div>
        </div>
      </div>
    </div>`;
  }
  return fileMenu();
}

/* ================================================================== */
/* 렌더                                                                 */
/* ================================================================== */
export function adminView() {
  if (!store.state) return '';
  const body = app.tab === 'guess' ? guessTab() : app.tab === 'draw' ? drawTab() : bracketTab();
  return `
    ${header()}
    ${tabbar()}
    <main class="safe-x max-w-[1720px] mx-auto pt-6 sm:pt-8 safe-pb" data-key="tab-${app.tab}">${body}</main>
    ${!audio.started && audio.prefs.bgm ? `<div class="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[max(1.25rem,env(safe-area-inset-left))] z-30 pointer-events-none glass-strong rounded-full pl-3 pr-4 py-2 text-sm text-slate-300 flex items-center gap-2 fade-up">${icon('music', 'w-4 h-4 text-gold-300')}${esc(t('media.tapToStart'))}</div>` : ''}`;
}

/* ================================================================== */
/* 동작                                                                 */
/* ================================================================== */
function setTeams(team, idx, value) {
  const s = store.state;
  const teams = { ...s.teams, [team]: s.teams[team].map((v, i) => (i === idx ? value : v)) };
  store.updateState({ teams }, { debounce: 350 });
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const r = new Uint32Array(1); crypto.getRandomValues(r);
    const j = r[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function overlay(html) {
  const root = document.getElementById('overlay-root');
  root.innerHTML = html;
  return root;
}
function clearOverlay() { document.getElementById('overlay-root').innerHTML = ''; }

async function runCloseCountdown() {
  if (app.busy) return;
  app.busy = true; rerender();
  const root = overlay(`
    <div class="modal-backdrop !z-[100] !bg-navy-950/90 grid place-items-center overflow-hidden" id="cd-wrap">
      <div class="text-center relative">
        <div class="text-xl sm:text-2xl font-bold text-gold-200/85">${esc(t('closing.countdownTitle'))}</div>
        <div class="relative h-[min(36vw,24rem)] min-h-[10rem] grid place-items-center glow-gold" id="cd-stage"></div>
      </div>
    </div>`);
  const stage = root.querySelector('#cd-stage');
  const wrap = root.querySelector('#cd-wrap');
  for (const n of [3, 2, 1]) {
    stage.innerHTML = `<div class="ring-burst"></div><div class="countdown-num text-gold-grad">${n}</div>`;
    wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake');
    audio.boom(n === 1 ? 1.25 : 1);
    await sleep(1000);
  }
  try { await store.updateState({ guessOpen: false }); } catch (e) { console.warn(e); }
  const count = store.guesses.length;
  overlay(`
    <div class="modal-backdrop !z-[100] grid place-items-center p-4">
      <div class="modal-panel glass-strong gold-ring rounded-[2rem] w-full max-w-xl px-6 py-10 sm:p-14 short:px-8 short:py-6 text-center">
        <div class="mx-auto w-20 h-20 short:w-14 short:h-14 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200 grid place-items-center pop-in">${icon('lock', 'w-9 h-9')}</div>
        <h2 class="mt-6 short:mt-3 text-3xl sm:text-5xl short:text-3xl font-black text-white tracking-tight text-balance">${esc(t('closing.doneTitle'))}</h2>
        <div class="mt-8 short:mt-3 text-slate-400 font-semibold text-lg">${esc(t('closing.doneBody'))}</div>
        <div class="mt-2 text-7xl sm:text-8xl short:text-6xl font-black text-gold-grad tabular-nums">${count}<span class="text-3xl sm:text-4xl ml-1">${esc(t('common.unitPeople'))}</span></div>
        <button class="mt-10 short:mt-4 btn btn-gold btn-lg min-w-40" id="cd-ok">${esc(t('closing.ok'))}</button>
      </div>
    </div>`).querySelector('#cd-ok').addEventListener('click', () => { clearOverlay(); });
  app.busy = false; rerender();
}

async function runDraw() {
  if (app.busy) return;
  const pool = correctGuesses();
  const n = Math.min(app.drawCount, pool.length);
  if (!n) return;
  app.busy = true; rerender();
  const root = overlay(`
    <div class="modal-backdrop !z-[100] !bg-navy-950/90 grid place-items-center p-4 overflow-hidden">
      <div class="absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_45%,rgba(99,102,241,0.35),transparent)]"></div>
      <div class="relative text-center w-full max-w-4xl m-auto">
        <div class="inline-flex items-center gap-2 rounded-full bg-white/[0.06] border border-white/10 px-5 py-2 text-lg sm:text-2xl font-bold text-gold-100">${icon('gift', 'w-6 h-6 text-gold-300')}${esc(t('draw.rolling'))}</div>
        <div class="mt-10 short:mt-3 h-[min(30vw,16rem)] min-h-[8rem] short:h-[40vh] short:min-h-0 grid place-items-center glow-gold" id="dr-stage"></div>
        <div class="mt-6 short:mt-3 glass rounded-3xl px-5 py-5 sm:px-6 sm:py-6 short:py-3 mx-auto max-w-2xl">
          <div class="roller text-white tabular-nums truncate" id="dr-roll">&nbsp;</div>
        </div>
      </div>
    </div>`);
  const stage = root.querySelector('#dr-stage');
  const roll = root.querySelector('#dr-roll');
  const stopRoll = audio.drumRoll(3.1);
  const rollTimer = setInterval(() => {
    const g = pool[Math.floor(Math.random() * pool.length)];
    roll.textContent = `${t('draw.clsNum', { cls: g.cls, num: g.num })} ${g.name}`;
  }, 65);
  for (const k of [3, 2, 1]) {
    stage.innerHTML = `<div class="countdown-num draw-num text-gold-grad">${k}</div>`;
    await sleep(1030);
  }
  clearInterval(rollTimer);
  const winners = shuffle(pool).slice(0, n);
  app.draw = { sessionId: store.state.sessionId, champion: store.state.champion, winners, revealed: winners.map(() => false), at: Date.now() };
  saveJSON(DRAW_KEY, app.draw);
  clearOverlay();
  app.busy = false;
  app.drawSort = 'draw';
  rerender();
  audio.celebrate();
  bigConfetti();
  void stopRoll;
}

function revealIndex(i, el) {
  const d = validDraw();
  if (!d || d.revealed[i]) return false;
  d.revealed[i] = true;
  saveJSON(DRAW_KEY, d);
  rerender();
  requestAnimationFrame(() => {
    const card = el || document.querySelector(`[data-key="card-${i}"]`);
    setTimeout(() => smallConfetti(card), 260);
  });
  return true;
}

async function handleFile(kind, file) {
  const ok = file && ((file.type || '').startsWith('audio') || (file.type || '').startsWith('video') || /\.(mp3|wav|m4a|aac|ogg|oga|flac|mp4|mov|m4v|webm)$/i.test(file.name));
  if (!ok) { toast(t('media.badFile'), 'error'); return; }
  const { media } = await import('./idb.js');
  const rec = await media.put(kind, file);
  if (kind === 'bgm') { audio.setUserBgm(rec); toast(t('media.loadedBgm', { name: file.name }), 'success'); }
  else { audio.setUserCeleb(rec); toast(t('media.loadedCeleb', { name: file.name }), 'success'); }
}

function makeDummies() {
  const fs = finalists().filter((f) => f.ready);
  if (!fs.length) { toast(t('guessAdmin.dummyNeedFinalists'), 'error'); return null; }
  const taken = new Set(store.guesses.map((g) => g.id));
  const L = KO.dummy.lastNames; const F = KO.dummy.firstNames;
  const rnd = (n) => Math.floor(Math.random() * n);
  const list = [];
  let guard = 0;
  while (list.length < 30 && guard++ < 5000) {
    const cls = 1 + rnd(10); const num = 1 + rnd(30);
    const id = guessId(cls, num);
    if (taken.has(id)) continue;
    taken.add(id);
    const f = fs[rnd(fs.length)];
    list.push({ id, cls, num, name: L[rnd(L.length)] + F[rnd(F.length)], pick: f.slot, pickName: f.name, sessionId: store.state.sessionId, createdAt: Date.now() - rnd(600000), dummy: true });
  }
  return list;
}

export const adminActions = {
  tab(el) { app.tab = el.dataset.tab; try { localStorage.setItem('rk:tab', app.tab); } catch { /* noop */ } rerender(); window.scrollTo({ top: 0, behavior: 'smooth' }); },

  async resetBracket() {
    const ok = await confirmDialog({ title: t('reset.title'), body: t('reset.body'), okText: t('reset.confirm'), danger: true, icon: 'reset' });
    if (!ok) return;
    const d = defaultState();
    await store.updateState({ teams: d.teams, bye: '', teamWinners: d.teamWinners, champion: null });
    toast(t('reset.done'), 'success');
  },
  toggleSfx() { audio.setSfx(!audio.prefs.sfx); },
  toggleBgm() { audio.setBgm(!audio.prefs.bgm); },
  fileBtn(el) {
    const kind = el.dataset.kind;
    const has = kind === 'bgm' ? audio.bgmFileName : audio.celebFileName;
    if (!has) { document.getElementById(`file-${kind}`).click(); return; }
    const r = el.getBoundingClientRect();
    app.menu = { kind, x: r.right, y: r.bottom + 8 };
    rerender();
  },
  pickFile(el) { const k = el.dataset.kind; app.menu = null; rerender(); document.getElementById(`file-${k}`).click(); },
  async clearFile(el) {
    const kind = el.dataset.kind;
    const { media } = await import('./idb.js');
    await media.remove(kind);
    if (kind === 'bgm') { audio.setUserBgm(null); toast(t('media.clearedBgm')); } else { audio.setUserCeleb(null); toast(t('media.clearedCeleb')); }
    app.menu = null; rerender();
  },
  previewCeleb() { app.menu = null; rerender(); audio.celebrate(); },
  closeMenu() { app.menu = null; rerender(); },
  openQr() { app.modal = 'qr'; rerender(); },
  openPreview() { app.view = 'guess'; app.modal = null; rerender(); window.scrollTo({ top: 0 }); },
  closeModal(el, e) {
    if (el.dataset.self && e.target !== el) return;
    if (app.modal === 'champion') audio.stopCelebrate();
    app.modal = null; rerender();
  },

  pickTeamWinner(el) {
    const team = el.dataset.team; const idx = Number(el.dataset.idx);
    const s = store.state;
    if (s.teamWinners[team] === idx) {
      const patch = { teamWinners: { ...s.teamWinners, [team]: null } };
      if (s.champion === team) patch.champion = null;
      store.updateState(patch);
      return;
    }
    const name = (s.teams[team][idx] || '').trim();
    if (!name) { toast(t('bracket.emptyNameToast'), 'error'); return; }
    store.updateState({ teamWinners: { ...s.teamWinners, [team]: idx } });
    audio.celebrate({ big: false });
    smallConfetti(el);
    toast(t('bracket.teamWinnerToast', { name }), 'success');
  },
  pickChampion(el) {
    const slot = el.dataset.slot;
    const f = finalists().find((x) => x.slot === slot);
    if (!f?.ready) return;
    store.updateState({ champion: slot });
    app.modal = 'champion';
    rerender();
    audio.celebrate();
    bigConfetti();
  },
  cancelChampion() { store.updateState({ champion: null }); },

  closeGuess() { runCloseCountdown(); },
  async reopenGuess() { await store.updateState({ guessOpen: true }); toast(t('guessAdmin.reopenedToast'), 'success'); },
  filter(el) { app.filter = el.dataset.slot; rerender(); },
  async deleteGuess(el) {
    const g = store.guesses.find((x) => x.id === el.dataset.id);
    if (!g) return;
    const ok = await confirmDialog({ title: t('guessAdmin.deleteTitle'), body: t('guessAdmin.deleteBody', { cls: g.cls, num: g.num, name: g.name }), okText: t('common.delete'), danger: true, icon: 'trash' });
    if (!ok) return;
    await store.deleteGuess(g.id);
    toast(t('guessAdmin.deletedToast'), 'success');
  },
  async addDummy() {
    const list = makeDummies();
    if (!list) return;
    await store.addGuesses(list);
    toast(t('guessAdmin.dummyDone', { n: list.length }), 'success');
  },
  async resetGuesses() {
    const ok = await confirmDialog({ title: t('guessAdmin.resetAllTitle'), body: t('guessAdmin.resetAllBody'), okText: t('guessAdmin.resetAllBtn'), danger: true, icon: 'trash' });
    if (!ok) return;
    await store.clearGuesses();
    await store.updateState({ sessionId: newId() });
    app.draw = null; saveJSON(DRAW_KEY, null);
    toast(t('guessAdmin.resetAllDone'), 'success');
  },

  drawStep(el) { app.drawCount = Math.min(100, Math.max(1, app.drawCount + Number(el.dataset.d))); rerender(); },
  drawQuick(el) { app.drawCount = Number(el.dataset.n); rerender(); },
  async startDraw() {
    if (validDraw()) {
      const ok = await confirmDialog({ title: t('draw.redrawTitle'), body: t('draw.redrawBody'), okText: t('draw.redraw'), icon: 'shuffle' });
      if (!ok) return;
    }
    runDraw();
  },
  async redraw() {
    const ok = await confirmDialog({ title: t('draw.redrawTitle'), body: t('draw.redrawBody'), okText: t('draw.redraw'), icon: 'shuffle' });
    if (!ok) return;
    app.draw = null; saveJSON(DRAW_KEY, null); rerender();
  },
  drawSort(el) { app.drawSort = el.dataset.sort; rerender(); },
  revealOne(el) {
    if (revealIndex(Number(el.dataset.i), el)) audio.celebrate({ big: false });
  },
  revealNext() {
    const d = validDraw(); if (!d) return;
    const i = d.revealed.findIndex((r) => !r);
    if (i >= 0 && revealIndex(i)) audio.celebrate({ big: false });
  },
  revealAll() {
    const d = validDraw(); if (!d) return;
    d.revealed = d.revealed.map(() => true);
    saveJSON(DRAW_KEY, d);
    rerender();
    audio.celebrate();
    setTimeout(() => { bigConfetti(); mediumConfetti(); }, 300);
  },
  async copyWinners() {
    const d = validDraw(); if (!d) return;
    const list = app.drawSort === 'class' ? sortByClass(d.winners) : d.winners;
    const text = [t('draw.copyHeader', { n: list.length }), ...list.map((w, k) => t('draw.copyLine', { i: k + 1, cls: w.cls, num: w.num, name: w.name }))].join('\n');
    if (await copyText(text)) toast(t('draw.copied'), 'success');
  },
};

export const adminBinds = {
  team(el) { setTeams(el.dataset.team, Number(el.dataset.idx), el.value); },
  bye(el) { store.updateState({ bye: el.value }, { debounce: 350 }); },
  search(el) { app.search = el.value; rerender(); },
  drawCount(el, e) {
    const v = parseInt(el.value, 10);
    if (Number.isFinite(v)) app.drawCount = Math.min(100, Math.max(1, v));
    if (e.type === 'change') { el.value = app.drawCount; }
    rerender();
  },
};

export { handleFile };
