/** 공통 UI: 토스트, 확인 모달, 축포 */
import { esc, icon } from './dom.js';
import { t } from './strings.ko.js';

export function toast(msg, kind = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  const tone = kind === 'error' ? 'border-rose-400/40 text-rose-100' : kind === 'success' ? 'border-emerald-400/40 text-emerald-50' : 'border-white/15 text-slate-50';
  el.className = `toast glass-strong pointer-events-auto rounded-2xl px-5 py-3 text-sm sm:text-base font-semibold border ${tone} max-w-[90vw] text-center`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 300); }, 2600);
}

/** 확인 모달 → Promise<boolean> */
export function confirmDialog({ title, body, okText = t('common.confirm'), danger = false, icon: ic = 'sparkles' }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop grid place-items-center p-4';
    wrap.innerHTML = `
      <div class="modal-panel glass-strong w-full max-w-md rounded-3xl p-6 sm:p-7" role="dialog" aria-modal="true">
        <div class="w-12 h-12 rounded-2xl grid place-items-center mb-4 ${danger ? 'bg-rose-500/15 text-rose-300' : 'bg-gold-400/15 text-gold-300'}">${icon(ic, 'w-6 h-6')}</div>
        <h3 class="text-xl font-bold text-white">${esc(title)}</h3>
        <p class="mt-2 text-slate-300 leading-relaxed whitespace-pre-line">${esc(body)}</p>
        <div class="mt-6 grid grid-cols-2 sm:flex gap-2 sm:justify-end">
          <button class="btn btn-ghost" data-r="0">${esc(t('common.cancel'))}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-gold'}" data-r="1">${esc(okText)}</button>
        </div>
      </div>`;
    const close = (v) => { document.removeEventListener('keydown', onKey); wrap.remove(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(false); if (e.key === 'Enter') close(true); };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) close(b.dataset.r === '1');
      else if (e.target === wrap) close(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    wrap.querySelector('[data-r="1"]').focus();
  });
}

/* 축포 ------------------------------------------------------------ */
const GOLD = ['#fde68a', '#f0bb4b', '#ffffff', '#a5b4fc', '#6366f1', '#f87171', '#60a5fa'];
const fire = (o) => window.confetti?.({ zIndex: 120, colors: GOLD, disableForReducedMotion: true, ...o });

export function bigConfetti() {
  const end = Date.now() + 2600;
  fire({ particleCount: 160, spread: 100, startVelocity: 55, origin: { y: 0.6 } });
  (function frame() {
    fire({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.75 } });
    fire({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.75 } });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
  setTimeout(() => fire({ particleCount: 120, spread: 160, startVelocity: 40, scalar: 1.1, origin: { y: 0.35 } }), 700);
}

export function smallConfetti(el) {
  let origin = { x: 0.5, y: 0.5 };
  if (el) {
    const r = el.getBoundingClientRect();
    origin = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
  }
  fire({ particleCount: 70, spread: 75, startVelocity: 32, scalar: 0.85, ticks: 140, origin });
}

export function mediumConfetti() {
  fire({ particleCount: 90, spread: 80, origin: { x: 0.3, y: 0.7 } });
  fire({ particleCount: 90, spread: 80, origin: { x: 0.7, y: 0.7 } });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 폴백 */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* noop */ }
  ta.remove(); return ok;
}

export function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** QRCode.js 렌더링 (같은 내용이면 다시 그리지 않음) */
export function renderQR(el, text, size) {
  if (!el || !window.QRCode) return;
  const sig = `${text}|${size}`;
  if (el.dataset.qrSig === sig && el.childElementCount) return;
  el.innerHTML = '';
  el.dataset.qrSig = sig;
  // eslint-disable-next-line no-new
  new window.QRCode(el, { text, width: size, height: size, colorDark: '#0b1124', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
  el.removeAttribute('title');
}
