/** 앱 시작점: 저장소 연결, 화면 전환, 이벤트 위임 */
import { store } from './store.js';
import { app } from './ctx.js';
import { t } from './strings.ko.js';
import { morph } from './dom.js';
import { audio } from './audio.js';
import { media } from './idb.js';
import { renderQR } from './ui.js';
import { adminView, adminModal, adminActions, adminBinds, setRerender, handleFile } from './admin.js';
import { guessView, guessActions, guessBinds, setGuessRerender, bindGuessSubmit } from './guess.js';
import { guessUrl } from './ctx.js';

const $app = document.getElementById('app');
const $modal = document.getElementById('modal-root');

let queued = false;
function rerender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function render() {
  const isAdmin = app.view === 'admin';
  document.title = isAdmin ? t('app.docTitleAdmin') : t('app.docTitleGuess');
  morph($app, isAdmin ? adminView() : guessView());
  morph($modal, isAdmin ? adminModal() : '');
  // QR 코드 채우기 (data-morph-skip 영역)
  const url = guessUrl();
  renderQR(document.getElementById('qr-mini'), url, 128);
  renderQR(document.getElementById('qr-card'), url, 512);
  renderQR(document.getElementById('qr-big'), url, 1024);
}

setRerender(rerender);
setGuessRerender(rerender);

const actions = { ...adminActions, ...guessActions };
const binds = { ...adminBinds, ...guessBinds };

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-action]')) {
    e.preventDefault(); e.target.click();
  }
  if (e.key === 'Escape' && (app.modal || app.menu)) { app.modal = null; app.menu = null; audio.stopCelebrate(); rerender(); }
});
const onBind = (e) => {
  const el = e.target.closest('[data-bind]');
  if (!el) return;
  const fn = binds[el.dataset.bind];
  if (fn) fn(el, e);
};
document.addEventListener('input', onBind);
document.addEventListener('change', onBind);
bindGuessSubmit();

// 첫 사용자 동작에 오디오 시작 (브라우저 자동재생 정책)
const unlock = () => { audio.unlock(); };
document.addEventListener('pointerdown', unlock, { capture: true });
document.addEventListener('keydown', unlock, { capture: true });
audio.onChange(rerender);

// 파일 입력 (모핑 영역 밖에 고정)
for (const kind of ['bgm', 'celeb']) {
  const input = document.createElement('input');
  input.type = 'file';
  input.id = `file-${kind}`;
  input.accept = 'audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.mp4,.mov,.m4v,.webm';
  input.className = 'hidden';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (file) { await handleFile(kind, file); rerender(); }
  });
  document.body.appendChild(input);
}

window.addEventListener('resize', () => { if (app.menu) { app.menu = null; rerender(); } });

(async function boot() {
  morph($app, `<div class="min-h-screen grid place-items-center text-slate-400">${t('app.loading')}</div>`);
  await store.init({ isAdmin: !app.isGuessMode });
  store.onState(rerender);
  store.onGuesses(rerender);
  // 저장된 사용자 음원 복원 (관리자 PC)
  const [bgm, celeb] = await Promise.all([media.get('bgm'), media.get('celeb')]);
  if (bgm) audio.setUserBgm(bgm);
  if (celeb) audio.setUserCeleb(celeb);
  render();
})();

// 디버그/테스트용
window.__rk = { app, store, audio };
