/* 모든 화면이 쓰는 공통 도우미: REST 호출, 알림(토스트) */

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
  const res = await fetch(url, options);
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
