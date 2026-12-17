/*
   물약 공방 (가방 · 가마솥 · 상점) 화면
   - 성(castle.js)에서 채집 장소·가마솥·상점 카운터를 누르면 이 파일의 window.Alchemy 를 부른다.
   - 서버 API: /api/alchemy/me, gather, brew, sell, shop, buy  (AlchemyApiController)
   - three.js 를 쓰지 않는 보통 스크립트. castle.js 보다 먼저 읽힌다.
   ════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  // 서버 호출: 429 의 retryAfterSec 까지 넘겨주려고 common.js 의 api() 대신 따로 둔다
  async function call(method, url, body) {
    const headers = { Accept: 'application/json' };
    const token = decodeURIComponent((document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) || [])[1] || '') || document.querySelector('meta[name="_csrf"]')?.content;  // 쿠키 값이 항상 최신
    const header = document.querySelector('meta[name="_csrf_header"]')?.content;
    if (token && header) headers[header] = token;
    const opt = { method, headers, credentials: 'same-origin' };
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const res = await (window.fetchRetry ? fetchRetry(url, opt) : fetch(url, opt));
    if (window.showUpdating) showUpdating(false);
    if (res.status === 401) { location.href = '/login'; throw { status: 401, message: '로그인이 필요해요.' }; }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw { status: res.status, message: data?.message || `요청 실패 (${res.status})`, retryAfterSec: data?.retryAfterSec || 0 };
    }
    return data;
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (msg, err) => { if (window.toast) window.toast(msg, !!err); };

  // 상태
  let state = { coins: 0, brewed: 0, items: [], recipes: [], cooldowns: {} };
  const localCd = {};                // spotId → 다시 채집 가능한 시각(ms)
  const listeners = [];
  let openName = null;              // 'bag' | 'brew' | 'shop' | null
  let shopList = null;

  function changed() {
    renderHud();
    if (openName === 'bag') renderBag();
    if (openName === 'brew' && !resultShown) renderBrew();
    if (session) renderBook();
    if (openName === 'shop') renderShop();
    for (const cb of listeners) { try { cb(state); } catch (e) { console.error(e); } }
  }

  async function refresh() {
    const t0 = Date.now();
    state = await call('GET', '/api/alchemy/me');
    for (const [spot, sec] of Object.entries(state.cooldowns || {})) localCd[spot] = t0 + sec * 1000;
    changed();
    return state;
  }

  // 바탕 DOM
  // 화면 문구: castle.html 이 messages*.properties 로 채운 window.I18N 을 쓰고, 없으면(미리보기 등) 한국어 기본값
  const T = (key, fallback) => (window.I18N && window.I18N[key]) || fallback;

  const root = document.createElement('div');
  root.className = 'al-root';
  root.innerHTML = `
    <div class="al-overlay" id="al-overlay" hidden>
      <section class="cw-window al-win" id="al-win" role="dialog" aria-modal="true">
        <header class="cw-title"><span id="al-title">${T('al.bag', '🎒 가방')}</span><button type="button" class="cw-x" id="al-close" title="닫기">✕</button></header>
        <div class="al-tabs" id="al-tabs"></div>
        <div class="al-body" id="al-body"></div>
        <footer class="al-keys" id="al-keys"></footer>
      </section>
    </div>`;
  const $ = (id) => root.querySelector('#' + id);

  function mount() {
    (document.querySelector('.castle-wrap') || document.body).appendChild(root);
    // 왼쪽 위 HUD: 골드 + 가방 버튼 (찾은 비밀 아래)
    const hud = document.createElement('div');
    hud.className = 'al-hud';
    hud.innerHTML = `<span class="al-coins" id="al-coins" title="${T('al.coins.tip', '물약을 팔아 모은 골드')}">🪙 <b>0</b> ${T('al.coins', '골드')}</span>
      <button type="button" class="cw-btn al-bagbtn" id="al-bag-btn">${T('al.bag', '🎒 가방')} <kbd>B</kbd></button>`;
    const left = document.querySelector('.cw-hud-left');
    (left || root).appendChild(hud);
    hud.querySelector('#al-bag-btn').addEventListener('click', () => (openName === 'bag' ? close() : openBag()));
    $('al-close').addEventListener('click', close);
    $('al-overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'al-overlay') close(); });
  }

  function renderHud() {
    const c = document.getElementById('al-coins');
    if (!c) return;
    const b = c.querySelector('b');
    const before = Number(b.textContent) || 0;
    b.textContent = state.coins;
    if (state.coins !== before) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  }

  // 창 열고 닫기
  function show(name, title, keys) {
    openName = name;
    resultShown = false;
    $('al-title').textContent = title;
    $('al-keys').innerHTML = keys;
    $('al-win').dataset.kind = name;
    $('al-overlay').hidden = false;
  }
  function close() {
    openName = null;
    $('al-overlay').hidden = true;
  }
  const isOpen = () => openName !== null;

  function tabs(list, current, onPick) {
    const t = $('al-tabs');
    t.innerHTML = list.map(([k, label]) => `<button type="button" class="${k === current ? 'on' : ''}" data-k="${k}">${label}</button>`).join('');
    t.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => onPick(b.dataset.k)));
    t.hidden = list.length === 0;
  }

  // 가방
  let bagTab = 'INGREDIENT';
  function openBag() {
    show('bag', T('al.bag', '🎒 가방'), T('al.bag.keys', '<kbd>B</kbd> 가방 닫기 · <kbd>Esc</kbd> 닫기 · 물약 교실의 가마솥에서 조합, 상점에서 판매'));
    renderBag();
  }
  function renderBag() {
    tabs([['INGREDIENT', '🌿 재료'], ['POTION', '🧪 물약']], bagTab, (k) => { bagTab = k; renderBag(); });
    const rows = state.items.filter((i) => i.kind === bagTab);
    const total = rows.reduce((s, i) => s + i.qty * i.sellPrice, 0);
    $('al-body').innerHTML = `
      <table class="cw-table al-items">
        <thead><tr><th>아이템</th><th class="n">수량</th><th class="n">판매가</th></tr></thead>
        <tbody>${rows.length ? rows.map((i) => `
          <tr><th><span class="al-name"><span class="al-ico" style="--c:${i.color}">${i.emoji}</span>${esc(i.label)}</span></th>
              <td class="n">${i.qty}</td><td class="n">🪙 ${i.sellPrice}</td></tr>`).join('')
        : `<tr class="empty"><td colspan="3">${bagTab === 'POTION' ? '아직 만든 물약이 없어요. 물약 교실의 가마솥을 찾아가 보세요 🧪' : '가방이 비었어요. 안뜰과 금지된 숲에서 재료를 모아 보세요 🌿'}</td></tr>`}
        </tbody>
      </table>
      <div class="al-sum"><span>🪙 가진 골드 <b>${state.coins}</b></span><span>이 칸을 모두 팔면 <b>${total}</b> 골드 · 만든 물약 <b>${state.brewed || 0}</b>병</span></div>`;
    rowHover();
  }

  function rowHover() {
    $('al-body').querySelectorAll('tbody tr:not(.empty)').forEach((tr) => {
      tr.addEventListener('mouseenter', () => { tr.parentElement.querySelectorAll('tr.on').forEach((x) => x.classList.remove('on')); tr.classList.add('on'); });
    });
  }

  // 가마솥: 조합법 고르기 → (성 안 3D 가마솥에서) 직접 끓이기
  let pick = null, resultShown = false;
  const brewHooks = [];              // castle.js 가 등록: 조합법을 고르면 3D 가마솥 모드로 들어간다
  const HEAT_NAME = ['꺼짐', '약불', '중불', '강불'];
  const stepText = (st) => st.type === 'ADD' ? `${st.emoji} ${esc(st.label)} ${st.qty}개 넣기`
    : st.type === 'HEAT' ? `🔥 불을 <b>${HEAT_NAME[st.level]}</b>으로`
    : `🥄 ${st.dir === 'CW' ? '시계 방향 ↻' : '반시계 방향 ↺'} ${st.qty}바퀴 젓기`;

  function openBrew() {
    show('brew', T('al.brew', '⚗️ 물약 교실 · 조합서'), T('al.brew.keys', '<kbd>↑↓</kbd> 조합법 고르기 · <kbd>Enter</kbd> 가마솥 앞에 서기 · <kbd>Esc</kbd> 닫기'));
    if (!pick || !state.recipes.find((r) => r.key === pick)) pick = (state.recipes.find((r) => r.canBrew) || state.recipes[0])?.key;
    renderBrew();
  }
  function renderBrew() {
    resultShown = false;
    tabs([], null, null);
    const r = state.recipes.find((x) => x.key === pick) || state.recipes[0];
    $('al-body').innerHTML = `
      <div class="al-brew">
        <table class="cw-table al-recipes">
          <thead><tr><th>조합법</th><th class="n">판매가</th></tr></thead>
          <tbody>${state.recipes.map((x) => `
            <tr class="${x.key === r?.key ? 'on' : ''} ${x.canBrew ? 'can' : 'cant'}" data-k="${x.key}">
              <th><span class="al-name"><span class="al-ico" style="--c:${x.color}">${x.emoji}</span>${esc(x.label)}${x.canBrew ? ' <i class="al-ok">✓</i>' : ''}</span></th>
              <td class="n">🪙 ${x.sellPrice}</td></tr>`).join('')}
          </tbody>
        </table>
        <div class="al-detail">${r ? `
          <h3><span class="al-ico big" style="--c:${r.color}">${r.emoji}</span>${esc(r.label)}</h3>
          <p class="al-desc">${esc(r.description)}</p>
          <ul class="al-need">${r.ingredients.map((g) => `
            <li class="${g.have >= g.qty ? 'ok' : 'miss'}"><span>${g.emoji} ${esc(g.label)}</span><b>${g.have} / ${g.qty}</b></li>`).join('')}
          </ul>
          <ol class="al-steps mini">${(r.steps || []).map((st) => `<li>${stepText(st)}</li>`).join('')}</ol>
          <div class="cw-actions"><button type="button" class="cw-btn primary" id="al-brew-go" ${r.canBrew ? '' : 'disabled'}>
            ${r.canBrew ? '🔥 가마솥 앞에 서기 <kbd>Enter</kbd>' : '재료가 모자라요'}</button></div>` : '<p>조합법이 없어요.</p>'}
        </div>
      </div>`;
    $('al-body').querySelectorAll('.al-recipes tbody tr').forEach((tr) => tr.addEventListener('click', () => { pick = tr.dataset.k; renderBrew(); }));
    $('al-brew-go')?.addEventListener('click', goBrew);
  }
  function goBrew() {
    const r = state.recipes.find((x) => x.key === pick);
    if (!r || !r.canBrew) return;
    if (!brewHooks.length) { say('가마솥은 물약 교실에 있어요.', true); return; }
    close();
    brewHooks.forEach((cb) => cb(r.key));
  }

  // 조리 세션: 단계 순서·불 세기·젓는 방향을 따라 품질(0~100)을 깎는다
  let session = null;
  function beginBrew(key) {
    const r = state.recipes.find((x) => x.key === key);
    if (!r) return null;
    if (!r.canBrew) { say('재료가 모자라요.', true); return null; }
    const avail = {};
    state.items.filter((i) => i.kind === 'INGREDIENT').forEach((i) => { avail[i.key] = i.qty; });
    const need = {};
    r.steps.filter((st) => st.type === 'ADD').forEach((st) => { need[st.item] = (need[st.item] || 0) + st.qty; });
    const subs = [];
    const s = session = {
      recipe: r, steps: r.steps, idx: 0, part: 0,       // part: 현재 단계에서 채운 양(개수/바퀴)
      quality: 100, heat: 0, overT: 0, ruined: false, done: false, busy: false,
      avail, need, used: {}, early: {}, log: [], color: '#7fc4e8', mood: 'calm',
      on(cb) { subs.push(cb); return () => subs.splice(subs.indexOf(cb), 1); },
      emit(type, data) { subs.forEach((cb) => { try { cb(type, data || {}); } catch (e) { console.error(e); } }); renderBook(); },
      get step() { return this.steps[this.idx] || null; },
      // 불이 허용치보다 세면 끓어 넘친다 (지금까지 나온 HEAT 단계 기준, 아직 없으면 첫 HEAT 값)
      get allowed() {
        let lv = 0, seen = false;
        for (let i = 0; i < this.steps.length; i++) {
          const st = this.steps[i];
          if (st.type !== 'HEAT') continue;
          if (i <= this.idx || !seen) lv = st.level;
          seen = true;
          if (i >= this.idx) break;
        }
        return lv;
      },
      penalty(n, why) {
        this.quality = Math.max(0, this.quality - n);
        this.log.push(`-${n} ${why}`);
        this.emit('mistake', { amount: n, why });
      },
      advance() {
        this.idx++; this.part = 0;
        // 미리 넣어 둔 재료·미리 맞춘 불은 차례가 오면 바로 인정
        for (;;) {
          const st = this.step;
          if (!st) break;
          if (st.type === 'HEAT' && this.heat === st.level) { this.idx++; continue; }
          if (st.type === 'ADD' && this.early[st.item]) {
            const take = Math.min(this.early[st.item], st.qty);
            this.early[st.item] -= take; this.part = take;
            if (take >= st.qty) { this.idx++; this.part = 0; continue; }
          }
          break;
        }
        if (!this.step) { this.done = true; this.emit('complete'); } else this.emit('step', { idx: this.idx });
      },
      add(item) {
        if (this.done || this.ruined) return false;
        if (!(this.avail[item] > 0)) { say('그 재료가 없어요.', true); return false; }
        this.avail[item]--;
        this.used[item] = (this.used[item] || 0) + 1;
        const info = state.items.find((i) => i.key === item) || {};
        this.color = mix(this.color, info.color || '#888', 0.45);
        this.emit('add', { item, color: info.color, emoji: info.emoji });
        const st = this.step;
        if (st && st.type === 'ADD' && st.item === item) {
          if (++this.part >= st.qty) this.advance();
        } else if (this.used[item] > (this.need[item] || 0)) {
          this.color = mix(this.color, '#4a4a2a', 0.5);
          this.penalty(35, (this.need[item] ? '너무 많이 넣었어요' : '조합서에 없는 재료예요'));
        } else {
          this.early[item] = (this.early[item] || 0) + 1;
          this.penalty(15, '넣는 순서가 달라요');
        }
        this.check();
        return true;
      },
      setHeat(lv) {
        lv = Math.max(0, Math.min(3, lv | 0));
        if (this.done || this.ruined || lv === this.heat) return;
        this.heat = lv;
        if (lv <= this.allowed) this.overT = Math.min(this.overT, 1);
        this.emit('heat', { level: lv });
        const st = this.step;
        if (st && st.type === 'HEAT' && st.level === lv) this.advance();
      },
      stir(dir) {     // 한 바퀴 다 돌았을 때 부른다 (dir: 'CW' | 'CCW')
        if (this.done || this.ruined) return;
        this.emit('stir', { dir });
        const st = this.step;
        if (st && st.type === 'STIR') {
          if (st.dir === dir) { if (++this.part >= st.qty) this.advance(); }
          else this.penalty(10, '젓는 방향이 반대예요');
        } else this.penalty(5, '아직 저을 때가 아니에요');
        this.check();
      },
      tick(dt) {
        if (this.done || this.ruined) return;
        if (this.heat > this.allowed) {
          this.overT += dt;
          if (this.overT > 2.5) {
            const before = Math.floor(this.quality);
            this.quality = Math.max(0, this.quality - 6 * dt);
            if (Math.floor(this.quality) !== before) renderBook();
            this.mood = 'smoke';
          }
          if (this.overT > 7) { this.log.push('끓어 넘쳤어요'); this.ruin('끓어 넘쳤어요!'); }
        } else {
          this.overT = Math.max(0, this.overT - dt * 2);
          this.mood = this.heat >= 2 ? 'boil' : 'calm';
        }
      },
      check() { if (this.quality < 20 && !this.ruined && !this.done) this.ruin('물약이 질척하게 망가졌어요…'); },
      ruin(why) { this.ruined = true; this.color = '#4f4b2e'; this.emit('ruin', { why }); },
      // 완성(또는 망침) → 서버가 재료를 쓰고 물약을 준다
      async finish() {
        if (this.busy || !(this.done || this.ruined)) return null;
        this.busy = true;
        const quality = this.ruined ? 0 : Math.round(this.quality);
        try {
          const res = await call('POST', '/api/alchemy/brew', { recipe: this.recipe.key, quality, steps: this.log });
          refresh().catch(() => {});
          this.result = res;
          return res;
        } catch (e) { say(e.message, true); this.busy = false; throw e; }
      },
      abort() { if (session === this) { session = null; renderBook(); } },
    };
    renderBook();
    return s;
  }
  function endBrew() { session = null; renderBook(); }
  function mix(a, b, t) {
    const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
    const c = [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // 조합서 패널 (화면 왼쪽, 끓이는 동안만)
  const book = document.createElement('aside');
  book.className = 'cw-window al-book';
  book.hidden = true;
  book.setAttribute('aria-live', 'polite');
  function trayList() {
    if (!session) return [];
    return Object.keys(session.avail).filter((k) => session.avail[k] > 0 || session.need[k])
      .map((k) => ({ key: k, qty: session.avail[k], info: state.items.find((i) => i.key === k) || { emoji: '?', label: k, color: '#888' } }));
  }
  function renderBook() {
    if (!book.isConnected) (document.querySelector('.castle-wrap') || document.body).appendChild(book);
    const s = session;
    book.hidden = !s;
    if (!s) return;
    const q = Math.round(s.quality);
    const grade = s.ruined ? '실패' : q >= 85 ? '완벽' : q >= 50 ? '좋음' : q >= 20 ? '평범' : '실패';
    const tray = trayList();
    book.innerHTML = `
      <header class="cw-title"><span>📖 조합서 · ${s.recipe.emoji} ${esc(s.recipe.label)}</span>
        <button type="button" class="cw-x" data-act="quit" aria-label="그만두기">✕</button></header>
      <div class="al-book-body">
        <ol class="al-steps">${s.steps.map((st, i) => `
          <li class="${i < s.idx || s.done ? 'done' : i === s.idx && !s.ruined ? 'now' : ''}">${stepText(st)}${
            i === s.idx && !s.done && st.qty > 1 ? ` <i class="al-part">${s.part}/${st.qty}</i>` : ''}</li>`).join('')}
        </ol>
        <div class="al-meter ${grade === '완벽' ? 'perfect' : grade === '실패' ? 'bad' : ''}">
          <span>품질</span><i><b style="width:${q}%"></b></i><em>${q} · ${grade}</em></div>
        <div class="al-heat" role="group" aria-label="불 세기">${HEAT_NAME.map((n, i) => `
          <button type="button" class="${s.heat === i ? 'on' : ''} lv${i}" data-heat="${i}">${i ? '🔥'.repeat(i) : '·'} ${n}</button>`).join('')}
        </div>
        ${s.heat > s.allowed ? `<p class="al-warn">${s.overT > 2.5 ? '💨 끓어 넘치고 있어요! 불을 줄여요' : '불이 너무 세요…'}</p>` : ''}
        <div class="al-tray">${tray.map((t, i) => `
          <button type="button" data-add="${t.key}" ${t.qty > 0 ? '' : 'disabled'} title="${esc(t.info.label)}">
            <kbd>${i + 1}</kbd><span class="al-ico" style="--c:${t.info.color}">${t.info.emoji}</span><b>${t.qty}</b></button>`).join('')}
        </div>
        ${s.done || s.ruined ? `<div class="cw-actions"><button type="button" class="cw-btn primary" data-act="pour">${
          s.ruined ? '🫠 솥 비우기' : '🧪 병에 담기'} <kbd>E</kbd></button></div>` : ''}
      </div>
      <div class="al-keys"><span><kbd>1~9</kbd> 재료</span> · <span><kbd>↑↓</kbd> 불</span> · <span>원 그리기 또는 <kbd>←→</kbd> 젓기</span> · <span><kbd>Esc</kbd> 그만두기</span></div>`;
  }
  book.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !session) return;
    if (b.dataset.heat) session.setHeat(+b.dataset.heat);
    else if (b.dataset.add) session.add(b.dataset.add);
    else if (b.dataset.act) session.emit('ui', { act: b.dataset.act });
  });

  // 3D 가마솥이 없는 곳에서 결과를 보여줄 때 쓰는 창
  function showBrewResult(res, r) {
    if (!openName) show('brew', T('al.brew', '⚗️ 물약 교실 · 조합서'), '<kbd>Esc</kbd> ' + T('common.close', '닫기'));
    resultShown = true;
    const cls = res.grade === '완벽' ? 'perfect' : res.grade === '좋음' ? 'good' : 'meh';
    $('al-body').innerHTML = `
      <div class="al-result ${cls}">
        <div class="al-flask" style="--c:${r.color}">${res.potion.emoji}</div>
        <p class="al-grade">${res.grade === '완벽' ? '✨ 완벽해요! ✨' : res.grade === '좋음' ? '잘 끓였어요!' : res.grade === '실패' ? '앗, 망쳤어요…' : '조금 아쉽지만 완성!'}</p>
        <h3>${esc(res.potion.label)} <b>×${res.qty}</b></h3>
        <p class="al-desc">품질 ${res.quality}점 · 등급 <b>${res.grade}</b></p>
        <div class="cw-actions"><button type="button" class="cw-btn" id="al-again">${T('al.again', '⚗️ 하나 더 끓이기')}</button>
          <button type="button" class="cw-btn primary" id="al-tobag">${T('al.tobag', '🎒 가방 보기')}</button></div>
      </div>`;
    $('al-again').addEventListener('click', () => renderBrew());
    $('al-tobag').addEventListener('click', () => { bagTab = 'POTION'; openBag(); });
  }

  // 상점
  let shopTab = 'sell';
  const qtys = {};
  async function openShop() {
    show('shop', T('al.shop', '🦉 부엉이 상점'), T('al.shop.keys', '<kbd>+</kbd><kbd>−</kbd> 수량 · <kbd>Esc</kbd> 닫기 · 물약은 재료보다 훨씬 비싸게 팔려요'));
    renderShop();
    if (!shopList) {
      try { shopList = (await call('GET', '/api/alchemy/shop')).buy; if (openName === 'shop') renderShop(); }
      catch (e) { say(e.message, true); }
    }
  }
  function stepper(key, max) {
    const q = Math.min(Math.max(1, qtys[key] || 1), Math.max(1, max));
    qtys[key] = q;
    return `<span class="al-step"><button type="button" data-step="-1" data-k="${key}">−</button><b>${q}</b><button type="button" data-step="1" data-k="${key}" data-max="${max}">+</button></span>`;
  }
  function renderShop() {
    tabs([['sell', T('al.shop.sell', '🪙 팔기')], ['buy', T('al.shop.buy', '🛒 사기')]], shopTab, (k) => { shopTab = k; renderShop(); });
    let html;
    if (shopTab === 'sell') {
      const rows = [...state.items].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'POTION' ? -1 : 1));
      const potionTotal = state.items.filter((i) => i.kind === 'POTION').reduce((s, i) => s + i.qty * i.sellPrice, 0);
      html = `
        <table class="cw-table al-items">
          <thead><tr><th>아이템</th><th class="n">가진 수</th><th class="n">한 개</th><th class="n">팔 수량</th><th></th></tr></thead>
          <tbody>${rows.length ? rows.map((i) => `
            <tr class="${i.kind === 'POTION' ? 'potion' : ''}"><th><span class="al-name"><span class="al-ico" style="--c:${i.color}">${i.emoji}</span>${esc(i.label)}</span></th>
              <td class="n">${i.qty}</td><td class="n">🪙 ${i.sellPrice}</td><td class="n">${stepper(i.key, i.qty)}</td>
              <td class="n"><button type="button" class="cw-btn mini" data-sell="${i.key}">팔기</button>
                <button type="button" class="cw-btn mini ghost" data-sellall="${i.key}" title="${i.qty}개 모두">전부</button></td></tr>`).join('')
          : '<tr class="empty"><td colspan="5">팔 물건이 없어요. 재료를 모으거나 물약을 끓여 오세요!</td></tr>'}
          </tbody>
        </table>
        <div class="al-sum"><span>🪙 가진 골드 <b>${state.coins}</b></span>
          <button type="button" class="cw-btn primary" id="al-sell-potions" ${potionTotal ? '' : 'disabled'}>🧪 물약 전부 팔기 (+${potionTotal})</button></div>`;
    } else {
      html = `
        <table class="cw-table al-items">
          <thead><tr><th>물건</th><th class="n">가격</th><th class="n">수량</th><th></th></tr></thead>
          <tbody>${shopList ? shopList.map((i) => `
            <tr><th><span class="al-name"><span class="al-ico">${i.emoji}</span>${esc(i.label)}</span></th><td class="n">🪙 ${i.price}</td>
              <td class="n">${stepper('buy-' + i.key, 20)}</td>
              <td class="n"><button type="button" class="cw-btn mini" data-buy="${i.key}" ${state.coins < i.price ? 'disabled' : ''}>사기</button></td></tr>`).join('')
          : '<tr class="empty"><td colspan="4">부엉이가 물건을 꺼내는 중…</td></tr>'}
          </tbody>
        </table>
        <div class="al-sum"><span>🪙 가진 골드 <b>${state.coins}</b></span><span>🐉 용의 비늘은 용기의 물약 재료예요</span></div>`;
    }
    $('al-body').innerHTML = html;
    rowHover();
    const body = $('al-body');
    body.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, max = Number(b.dataset.max || 999);
      qtys[k] = Math.min(Math.max(1, (qtys[k] || 1) + Number(b.dataset.step)), max || 1);
      renderShop();
    }));
    body.querySelectorAll('[data-sell]').forEach((b) => b.addEventListener('click', () => sell(b.dataset.sell, qtys[b.dataset.sell] || 1)));
    body.querySelectorAll('[data-sellall]').forEach((b) => b.addEventListener('click', () => {
      const it = state.items.find((i) => i.key === b.dataset.sellall); if (it) sell(it.key, it.qty);
    }));
    body.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => buy(b.dataset.buy, qtys['buy-' + b.dataset.buy] || 1)));
    $('al-sell-potions')?.addEventListener('click', async () => {
      for (const i of state.items.filter((x) => x.kind === 'POTION')) await sell(i.key, i.qty, true);
      refresh().catch(() => {});
    });
  }
  async function sell(key, qty, quiet) {
    const it = state.items.find((i) => i.key === key);
    try {
      const r = await call('POST', '/api/alchemy/sell', { item: key, qty });
      say(`${it ? it.emoji + ' ' + it.label : key} ${qty}개를 팔았어요. +${r.earned} 골드 🪙`);
      qtys[key] = 1;
      if (!quiet) await refresh();
    } catch (e) { say(e.message, true); }
  }
  async function buy(key, qty) {
    try {
      const r = await call('POST', '/api/alchemy/buy', { item: key, qty });
      const it = shopList?.find((i) => i.key === key);
      say(`${it ? it.emoji + ' ' + it.label : key} ${qty}개를 샀어요. −${r.spent} 골드`);
      await refresh();
    } catch (e) { say(e.message, true); }
  }

  // 채집
  function cooldown(spotId) {
    const t = localCd[spotId];
    return t ? Math.max(0, Math.ceil((t - Date.now()) / 1000)) : 0;
  }
  async function gather(spotId) {
    try {
      const r = await call('POST', '/api/alchemy/gather', { spot: spotId });
      localCd[spotId] = Date.now() + r.cooldownSec * 1000;
      say(`${r.item.emoji} ${r.item.label} +${r.qty}${r.rare ? ' ✨희귀!' : ''}`);
      refresh().catch(() => {});
      return r;
    } catch (e) {
      if (e.status === 429) {
        localCd[spotId] = Date.now() + (e.retryAfterSec || 1) * 1000;
        say(`아직 자라는 중이에요 (${e.retryAfterSec}초)`, true);
      } else say(e.message, true);
      throw e;
    }
  }

  // 키보드
  window.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
    if (typing) return;
    if (e.key === 'Escape' && isOpen()) { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !session) {
      e.preventDefault(); openName === 'bag' ? close() : openBag(); return;
    }
    if (!isOpen()) return;
    if (openName === 'brew') {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = state.recipes.findIndex((r) => r.key === pick);
        const n = state.recipes.length;
        pick = state.recipes[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n].key;
        renderBrew(); return;
      }
      if (e.key === 'Enter' && !resultShown) { e.preventDefault(); goBrew(); return; }
    }
    // 창이 열려 있으면 WASD 등이 성으로 새지 않게
    if (/^(w|a|s|d|e|m|W|A|S|D|E|M)$/.test(e.key) || e.code === 'Space' || e.key.startsWith('Arrow')) e.stopImmediatePropagation();
  }, true);

  // 시작
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  function boot() {
    mount();
    refresh().then(resolveReady, (e) => { console.warn('물약 공방 정보를 못 불러왔어요', e); resolveReady(state); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.Alchemy = {
    ready,
    get state() { return state; },
    refresh,
    gather,
    cooldown,
    openBag,
    openBrew,
    openShop,
    close,
    isOpen,
    onChange(cb) { listeners.push(cb); },
    // 3D 가마솥 조리
    onBeginBrew(cb) { brewHooks.push(cb); },
    beginBrew,
    endBrew,
    get brewSession() { return session; },
    isBrewing: () => !!session,
    trayList,
    showBrewResult,
  };
})();
