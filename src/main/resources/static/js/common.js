/* 모든 화면이 쓰는 공통 도우미: REST 호출, 알림(토스트) */

/* 서버가 다시 배포되는 몇십 초 동안은 연결이 안 되거나 502/503 이 온다.
   그때는 오류를 띄우지 않고 잠깐 기다렸다가 다시 보낸다 (최대 약 90초). */
async function fetchRetry(url, options) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, options);
      if (![502, 503, 504].includes(res.status) || i >= 30) return res;
    } catch (e) {
      if (i >= 30) throw new Error('서버에 연결할 수 없어요.');
    }
    showUpdating(true);
    await new Promise(r => setTimeout(r, 3000));
  }
}
function showUpdating(on) {
  let bar = document.getElementById('updating-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'updating-bar';
    bar.textContent = '✨ 학교를 잠깐 손보는 중이에요. 곧 이어져요…';
    bar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9999;padding:8px 16px;border-radius:10px;background:#262046;color:#f3e6c8;border:2px solid #e3b65a;font-size:14px;white-space:nowrap;display:none';
    document.body.appendChild(bar);
  }
  bar.style.display = on ? 'block' : 'none';
}

/** CSRF 토큰을 실어서 REST API 를 호출하고 JSON 을 돌려준다. 실패하면 서버 메시지로 에러를 던진다. */
async function api(method, url, body) {
  const headers = { 'Accept': 'application/json' };
  const token = decodeURIComponent((document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) || [])[1] || '') || document.querySelector('meta[name="_csrf"]')?.content;  // 쿠키 값이 항상 최신
  const header = document.querySelector('meta[name="_csrf_header"]')?.content;
  if (token && header) headers[header] = token;

  const options = { method, headers, credentials: 'same-origin' };
  if (body instanceof FormData) {
    options.body = body;                        // 파일 업로드: Content-Type 은 브라우저가 정함
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetchRetry(url, options);
  showUpdating(false);
  if (res.status === 401) { location.href = '/login'; throw new Error('로그인이 필요해요.'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const fieldMsg = data?.fieldErrors ? Object.values(data.fieldErrors)[0] : null;
    throw new Error(fieldMsg || data?.message || `요청 실패 (${res.status})`);
  }
  return data;
}

/** 오른쪽 아래에 잠깐 떴다 사라지는 알림 */
function toast(message, isError = false) {
  let zone = document.getElementById('toast-zone');
  if (!zone) { zone = document.createElement('div'); zone.id = 'toast-zone'; document.body.appendChild(zone); }
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' err' : '');
  el.textContent = (isError ? '⚠️ ' : '🕯️ ') + message;
  zone.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

/** HTML 특수문자 이스케이프 (사용자 입력을 innerHTML 에 넣을 때 XSS 방지) */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* 리다이렉트 후 flash 메시지 */
document.addEventListener('DOMContentLoaded', () => {
  if (window.__flash?.ok) toast(window.__flash.ok);
  if (window.__flash?.err) toast(window.__flash.err, true);

  /* 회원가입: 아이디 중복 실시간 확인 */
  const u = document.querySelector('[data-check-username]');
  if (u) {
    const out = document.getElementById('username-check');
    let timer;
    u.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!/^[a-zA-Z0-9_]{4,20}$/.test(u.value)) { out.hidden = true; return; }
        const r = await api('GET', '/api/members/check-username?username=' + encodeURIComponent(u.value));
        out.hidden = false;
        out.className = r.available ? 'field-ok' : 'field-error';
        out.textContent = r.available ? '✔ 쓸 수 있는 아이디예요' : '이미 사용 중인 아이디예요';
      }, 350);
    });
  }
});

/* 위쪽 인사 줄: 시계 · 날짜 · 시간대 인사 / 사이드바: 오늘의 팁 */
document.addEventListener('DOMContentLoaded', () => {
  const t = document.getElementById('ts-time'), d = document.getElementById('ts-date'), g = document.getElementById('ts-greet');
  if (t) {
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const tick = () => {
      const n = new Date(), h = n.getHours();
      t.textContent = `${String(h).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
      if (d) d.textContent = `${n.getMonth() + 1}월 ${n.getDate()}일 (${days[n.getDay()]})`;
      if (g) g.textContent = h < 5 ? '깊은 밤이에요' : h < 11 ? '좋은 아침이에요' : h < 17 ? '좋은 오후예요' : h < 21 ? '좋은 저녁이에요' : '좋은 밤이에요';
    };
    tick(); setInterval(tick, 15000);
  }
  const tip = document.querySelector('#side-tip p[data-tips]');
  if (tip) { const all = tip.dataset.tips.split('|'); tip.textContent = all[Math.floor(Math.random() * all.length)]; }
});

/* 새 버전 알림: 서버 빌드 번호가 처음 연 뒤 바뀌면 아래쪽에 새로고침 안내를 한 번만 띄운다.
   - 배포 중에는 옛 서버와 새 서버가 번갈아 답할 수 있어서, 새 번호가 두 번 연달아 보여야 띄운다
   - 안내는 화면에 하나만, 닫으면 같은 버전으로는 다시 뜨지 않는다 (그다음 새 버전이 오면 다시 뜸) */
(function watchVersion() {
  if (window.__versionWatch) return;            // common.js 가 두 번 들어와도 감시는 하나만
  window.__versionWatch = true;
  let first = null, candidate = null, handled = null, timer = null;
  async function fetchVersion() {
    try {
      const res = await fetch('/api/version', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) return null;
      return (await res.json()).version || null;
    } catch (e) { return null; }               // 배포 중에는 잠깐 실패할 수 있음
  }
  async function check() {
    if (document.hidden) return;
    const v = await fetchVersion();
    if (!v) return;
    if (first === null) { first = v; return; }
    if (v === first || v === handled) { candidate = null; return; }
    if (candidate !== v) {                      // 처음 본 새 번호: 5초 뒤 한 번 더 확인
      candidate = v;
      clearTimeout(timer);
      timer = setTimeout(check, 5000);
      return;
    }
    handled = v;
    show();
  }
  function show() {
    if (document.querySelector('.update-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>✨ 새로운 내용이 업데이트됐어요</span>'
      + '<button type="button" class="update-reload">새로고침</button>'
      + '<button type="button" class="update-later" aria-label="닫기">✕</button>';
    bar.querySelector('.update-reload').addEventListener('click', (e) => { e.currentTarget.disabled = true; location.reload(); });
    bar.querySelector('.update-later').addEventListener('click', () => bar.remove());
    document.body.appendChild(bar);
  }
  check();
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
