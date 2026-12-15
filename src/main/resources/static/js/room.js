/* ════════════════════════════════════════════════════════════
   자습실 화면 로직 — 모든 데이터는 REST API 로 주고받는다.
   입장(POST) → 30초마다 heartbeat(PUT) → 나가기(DELETE)
   5초마다 presence/tasks 를 다시 읽어(GET) 화면과 3D 방을 갱신.
   ════════════════════════════════════════════════════════════ */
(() => {
  const R = window.ROOM;
  const base = `/api/rooms/${R.id}`;
  const $ = (id) => document.getElementById(id);
  let presence = [];
  let lastCheerCounts = {};        // 내 카드의 응원 수 변화 감지용
  let left = false;
  let away = false;
  let sideClosed = false;          // 오른쪽 노트 창을 접었는지
  const CAT = Object.fromEntries((R.categories || []).map(c => [c.name, c]));
  const catChip = (name) => { const c = CAT[name]; return c ? `<span class="cat" style="background:${c.color}">${c.emoji} ${esc(c.label)}</span>` : ''; };

  // ───────── 입장 / heartbeat / 퇴장 ─────────
  async function enter() {
    try {
      presence = await api('POST', `${base}/presence`);
      renderPresence();
      toast('자습실에 들어왔어요. 촛불이 켜졌어요!');
    } catch (e) {
      toast(e.message, true);
      setTimeout(() => location.href = '/rooms', 2000);
    }
  }
  function leaveBeacon() {
    if (left) return;
    left = true;
    const token = document.querySelector('meta[name="_csrf"]').content;
    const header = document.querySelector('meta[name="_csrf_header"]').content;
    // 창을 닫아도 요청이 끝까지 가도록 keepalive 사용
    fetch(`${base}/presence`, { method: 'DELETE', keepalive: true, credentials: 'same-origin', headers: { [header]: token } });
  }
  $('leave-btn').addEventListener('click', async (ev) => {
    ev.preventDefault();
    left = true;
    try { await api('DELETE', `${base}/presence`); } catch (e) { /* 무시 */ }
    location.href = `/castle?from=${R.id}`;        // 성 복도의 이 방 문 앞으로 돌아간다
  });
  window.addEventListener('pagehide', leaveBeacon);
  setInterval(() => { if (!left) api('PUT', `${base}/presence`).catch(() => enter()); }, 30_000);

  // ───────── 함께 있는 사람 ─────────
  async function refreshPresence() {
    try { presence = await api('GET', `${base}/presence`); renderPresence(); } catch (e) { /* 다음 주기에 다시 */ }
  }
  function renderPresence() {
    const mine = presence.find(p => p.member.id === R.meId);
    if (mine && mine.away !== away) { away = !!mine.away; renderAway(); }
    // 상단 🧙 버튼을 누르면 열리는 표: 이름 · 지금 하는 일
    $('presence-list').innerHTML = presence.length ? `<table class="ptable"><thead><tr><th>마법사</th><th>지금</th></tr></thead><tbody>${presence.map(p => {
      const st = p.away ? '💤 자리비움' : p.focusing ? `🕯️ ${esc(CAT[p.focusCategory]?.label || '')} ${esc(p.focusLabel || '')}` : '☕ 쉬는 중';
      return `<tr class="${p.member.id === R.meId ? 'me' : ''} ${p.focusing ? 'focusing' : ''} ${p.away ? 'away' : ''}">
        <td><span class="pp-name"><span class="dot" style="background:${p.member.houseColor}">${p.member.hasAvatar ? `<img src="/api/members/${p.member.id}/avatar" alt="">` : '🧙'}</span>${esc(p.member.nickname)}${p.member.id === R.meId ? ' (나)' : ''}</span></td>
        <td class="pp-st">${st}</td></tr>`;
    }).join('')}</tbody></table>` : '<p class="empty">아무도 없어요</p>';
    window.__presence = presence;
    const pc = $('people-count');
    if (pc) pc.textContent = String(presence.length);
    updateStatus();
    window.dispatchEvent(new CustomEvent('presence', { detail: presence }));
  }

  // 상단 바: 내 상태 알약
  function updateStatus() {
    const el = $('my-status');
    if (!el) return;
    const s = away ? ['away', '💤 자리비움'] : running ? ['focusing', '🕯️ 집중 중'] : ['rest', '☕ 쉬는 중'];
    if (el.dataset.state === s[0]) return;
    el.dataset.state = s[0];
    el.className = `gbar-pill status ${s[0]}`;
    el.textContent = s[1];
  }

  // ───────── 집중 모래시계 ─────────
  let running = R.running;   // {id, startedAt, label} 또는 null
  let targetMin = 0;
  let startedClientMs = running ? new Date(running.startedAt).getTime() : 0;

  document.querySelectorAll('#presets button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#presets button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    targetMin = Number(b.dataset.min);
    tick();
  }));

  function fmt(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }
  function tick() {
    updateStatus();
    const clock = $('clock');
    if (!running) {
      clock.textContent = targetMin ? fmt(targetMin * 60) : '00:00';
      clock.classList.remove('running');
      $('hourglass').classList.remove('spin');
      $('focus-btn').textContent = '시작';
      $('focus-btn').className = 'btn mint';
      $('focus-label').disabled = false;
      $('focus-category').disabled = false;
      $('timer-goal').textContent = '';
      return;
    }
    const elapsed = Math.max(0, Math.floor((Date.now() - startedClientMs) / 1000));
    if (targetMin) {
      const remain = targetMin * 60 - elapsed;
      clock.textContent = fmt(Math.max(0, remain));
      if (remain <= 0) { stopFocus(true); return; }
    } else {
      clock.textContent = fmt(elapsed);
    }
    clock.classList.add('running');
    $('hourglass').classList.add('spin');
    $('focus-btn').textContent = '멈춤';
    $('focus-btn').className = 'btn pink';
    $('focus-label').disabled = true;
    $('focus-category').disabled = true;
    const c = CAT[running.category];
    $('timer-goal').textContent = `${c ? c.emoji + ' ' + c.label + ' · ' : '🕯️ '}${running.label}`;
  }
  async function startFocus() {
    try {
      if (away) await setAway(false);
      running = await api('POST', `${base}/focus-sessions`, { label: $('focus-label').value, category: $('focus-category').value });
      startedClientMs = Date.now();
      toast('모래시계를 뒤집었어요. 집중 시작!');
      tick(); refreshPresence();
    } catch (e) { toast(e.message, true); }
  }
  async function stopFocus(completed) {
    const id = running.id;
    running = null; tick();
    try {
      const r = await api('PUT', `/api/focus-sessions/${id}`, { status: 'DONE' });
      toast(completed ? `🎉 목표 시간 완료! ${fmt(r.focusSeconds)} 집중했어요` : `${fmt(r.focusSeconds)} 집중했어요. 수고했어요!`);
      window.dispatchEvent(new CustomEvent('cheer-fx', { detail: { memberId: R.meId, emoji: '⭐' } }));
      refreshPresence();
    } catch (e) { toast(e.message, true); }
  }
  $('focus-btn').addEventListener('click', () => running ? stopFocus(false) : startFocus());
  setInterval(tick, 1000);
  tick();

  // ───────── 지금 하는 일 + 응원 ─────────
  let tasks = [];
  async function refreshTasks() {
    try { tasks = await api('GET', `${base}/tasks`); renderTasks(); } catch (e) { /* 무시 */ }
  }
  function renderTasks() {
    // 내 카드에 새 응원이 왔는지 확인
    tasks.filter(t => t.member.id === R.meId).forEach(t => {
      const before = lastCheerCounts[t.id];
      if (before !== undefined && t.cheerCount > before) {
        toast(`누군가 "${t.content}" 에 응원을 보냈어요!`);
        window.dispatchEvent(new CustomEvent('cheer-fx', { detail: { memberId: R.meId, emoji: '💌' } }));
      }
      lastCheerCounts[t.id] = t.cheerCount;
    });
    const list = $('task-list');
    if (!tasks.length) { list.innerHTML = '<li class="empty">아직 공유된 일이 없어요. 첫 카드를 올려 볼까요?</li>'; return; }
    list.innerHTML = tasks.map(t => {
      const mine = t.member.id === R.meId;
      const canDelete = mine || R.ownerId === R.meId;
      const cheers = mine ? '' : Object.entries(window.CHEERS)
        .map(([type, emoji]) => `<button class="cheer-btn" data-cheer="${type}" data-task="${t.id}" title="응원 보내기">${emoji}</button>`).join('');
      return `<li class="task ${t.status}" data-id="${t.id}">
        <div class="who"><i class="house" style="background:${t.member.houseColor}"></i>${esc(t.member.nickname)} · ${t.createdAt.substring(11, 16)} ${catChip(t.category)}</div>
        <div class="content">${esc(t.content)}</div>
        <div class="actions">
          ${cheers}
          ${mine ? `<button class="mine" data-toggle="${t.id}" data-status="${t.status}">${t.status === 'DONE' ? '↩ 다시 하기' : '✔ 다 했어요'}</button>` : ''}
          ${canDelete ? `<button class="mine" data-delete="${t.id}">지우기</button>` : ''}
          <span class="count" data-count="${t.id}" title="받은 응원 보기">💖 ${t.cheerCount}</span>
        </div></li>`;
    }).join('');
  }
  $('task-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const input = $('task-input');
    try {
      await api('POST', `${base}/tasks`, { content: input.value, category: $('task-category').value });
      input.value = '';
      refreshTasks();
    } catch (e) { toast(e.message, true); }
  });
  $('task-list').addEventListener('click', async (ev) => {
    const b = ev.target.closest('button, .count');
    if (!b) return;
    try {
      if (b.dataset.cheer) {
        await sendCheer(Number(b.dataset.task), b.dataset.cheer, b);
      } else if (b.dataset.toggle) {
        await api('PUT', `/api/tasks/${b.dataset.toggle}`, { status: b.dataset.status === 'DONE' ? 'DOING' : 'DONE' });
        refreshTasks();
      } else if (b.dataset.delete) {
        if (!confirm('이 카드를 지울까요?')) return;
        await api('DELETE', `/api/tasks/${b.dataset.delete}`);
        refreshTasks();
      } else if (b.dataset.count) {
        const list = await api('GET', `/api/tasks/${b.dataset.count}/cheers`);
        toast(list.length ? list.slice(0, 5).map(c => `${c.emoji} ${c.senderNickname}${c.message ? ': ' + c.message : ''}`).join(' · ') : '아직 받은 응원이 없어요');
      }
    } catch (e) { toast(e.message, true); }
  });

  async function sendCheer(taskId, type, anchor) {
    const task = tasks.find(t => t.id === taskId);
    await api('POST', `/api/tasks/${taskId}/cheers`, { type });
    if (anchor) {
      const pop = document.createElement('span');
      pop.className = 'cheer-pop';
      pop.textContent = window.CHEERS[type];
      anchor.closest('.task').appendChild(pop);
      setTimeout(() => pop.remove(), 1000);
    }
    if (task) window.dispatchEvent(new CustomEvent('cheer-fx', { detail: { memberId: task.member.id, emoji: window.CHEERS[type] } }));
    toast(`${task ? task.member.nickname + ' 님에게 ' : ''}${window.CHEERS[type]} 응원을 보냈어요`);
    refreshTasks();
  }

  // 3D 방에서 친구 아바타를 클릭하면 → 그 친구의 최근 "하는 일" 에 별가루 응원
  window.addEventListener('avatar-click', async (ev) => {
    const memberId = ev.detail.memberId;
    if (memberId === R.meId) { toast('나 자신에게도 박수 👏'); return; }
    const task = tasks.find(t => t.member.id === memberId && t.status === 'DOING') || tasks.find(t => t.member.id === memberId);
    if (!task) { toast('이 친구는 아직 하는 일을 공유하지 않았어요'); return; }
    try { await sendCheer(task.id, 'STAR'); } catch (e) { toast(e.message, true); }
  });

  // ───────── 자료실 (파일 업로드/다운로드) ─────────
  function size(n) { return n < 1024 ? n + 'B' : n < 1048576 ? (n / 1024).toFixed(1) + 'KB' : (n / 1048576).toFixed(1) + 'MB'; }
  async function refreshFiles() {
    try {
      const files = await api('GET', `${base}/files`);
      $('file-list').innerHTML = files.map(f => `
        <li>📄 <a href="${f.downloadUrl}" title="${esc(f.originalName)} 내려받기">${esc(f.originalName)}</a>
          <small>${size(f.size)} · ${esc(f.uploader)} · ⬇${f.downloadCount}</small>
          ${(f.uploaderId === R.meId || R.ownerId === R.meId) ? `<button class="mine" data-file="${f.id}">✖</button>` : ''}
        </li>`).join('') || '<li class="empty" style="border:none;background:none">아직 올라온 자료가 없어요</li>';
    } catch (e) { /* 무시 */ }
  }
  $('file-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const input = $('file-input');
    if (!input.files.length) return;
    if (input.files[0].size > 10 * 1024 * 1024) { toast('파일은 10MB 까지 올릴 수 있어요.', true); return; }
    const form = new FormData();
    form.append('file', input.files[0]);
    try {
      await api('POST', `${base}/files`, form);
      input.value = '';
      toast('자료를 책장에 꽂았어요 📚');
      refreshFiles();
    } catch (e) { toast(e.message, true); }
  });
  $('file-list').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-file]');
    if (b && confirm('이 자료를 지울까요?')) {
      try { await api('DELETE', `/api/files/${b.dataset.file}`); refreshFiles(); } catch (e) { toast(e.message, true); }
    } else if (ev.target.closest('a')) {
      setTimeout(refreshFiles, 1200);   // 다운로드 수 갱신
    }
  });

  // ───────── 자리비움 (이 시간은 하루 표에 남지 않음) ─────────
  function renderAway() {
    $('away-btn').textContent = away ? '🔔 돌아왔어요' : '💤 자리비움';
    $('away-btn').classList.toggle('away-on', away);
    $('away-banner').classList.toggle('on', away);
    $('focus-btn').disabled = away;
    updateStatus();
  }
  async function setAway(on) {
    await api('PUT', `${base}/presence/status`, { status: on ? 'AWAY' : 'ACTIVE' });
    away = on;
    if (on && running) { running = null; tick(); }   // 서버가 켜진 타이머를 끝낸다
    renderAway();
    refreshPresence();
  }
  $('away-btn').addEventListener('click', async () => {
    try {
      await setAway(!away);
      toast(away ? '자리비움으로 바꿨어요. 다녀오세요!' : '다시 왔어요. 촛불을 켤까요?');
    } catch (e) { toast(e.message, true); }
  });

  // ───────── 위치 동기화 (3D 방에서 걷기) ─────────
  async function refreshPositions() {
    try {
      const list = await api('GET', `${base}/positions`);
      window.__positions = list;
      window.dispatchEvent(new CustomEvent('positions', { detail: list }));
    } catch (e) { /* 무시 */ }
  }
  let pendingMove = null, moveTimer = null;
  window.addEventListener('my-move', (ev) => {
    pendingMove = ev.detail;
    if (moveTimer) return;
    moveTimer = setTimeout(async () => {
      moveTimer = null;
      const m = pendingMove; pendingMove = null;
      if (m && !left) { try { await api('PUT', `${base}/positions/me`, m); } catch (e) { /* 무시 */ } }
    }, 250);
  });

  // ───────── 초대장 ─────────
  const inviteBtn = $('invite-btn');
  if (inviteBtn) {
    inviteBtn.addEventListener('click', () => {
      showTab('info');
      const p = $('invite-panel');
      p.style.display = 'block';
      p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    $('invite-create').addEventListener('click', async () => {
      try {
        const inv = await api('POST', `${base}/invites`, { message: $('invite-msg').value });
        const url = location.origin + inv.url;
        $('invite-url').value = url;
        $('invite-open').href = inv.url;
        $('invite-box').classList.add('on');
        toast('초대장을 봉인했어요! 링크를 친구에게 보내 주세요 💌');
      } catch (e) { toast(e.message, true); }
    });
    $('invite-copy').addEventListener('click', async () => {
      const input = $('invite-url');
      try { await navigator.clipboard.writeText(input.value); }
      catch (e) { input.select(); document.execCommand('copy'); }
      toast('링크를 복사했어요');
    });
  }

  // ───────── 오른쪽 탭 ─────────
  let activeTab = 'chat';
  function showTab(name) {
    activeTab = name;
    document.querySelectorAll('.gtabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.gpanel[data-panel]').forEach(p => p.classList.toggle('on', p.dataset.panel === name));
    if (name === 'chat') { setUnread(0); scrollChat(true); }
  }
  document.querySelectorAll('.gtabs [data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // ───────── 채팅 (2초마다 after=마지막id 로 새 줄만) ─────────
  const chatLog = $('chat-log'), chatInput = $('chat-input'), chatNew = $('chat-new');
  const seen = new Set();
  let lastChatId = 0, unread = 0, chatFilter = 'all', chatLoaded = false, chatBusy = false;

  function setUnread(n) {
    unread = n;
    for (const b of [$('chat-unread'), $('side-unread')]) {
      if (b) { b.textContent = n > 99 ? '99+' : String(n); b.classList.toggle('on', n > 0); }
    }
  }
  const nearBottom = () => chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 40;
  function scrollChat(force) {
    if (force || nearBottom()) { chatLog.scrollTop = chatLog.scrollHeight; chatNew.classList.remove('on'); }
  }
  function chatLine(m) {
    const li = document.createElement('li');
    const time = (m.createdAt || '').substring(11, 16);
    if (m.type === 'SYSTEM' || !m.member) {
      li.className = 'sys';
      li.innerHTML = `<span class="t">${time}</span> ${esc(m.content)}`;
    } else {
      const mine = m.member.id === R.meId;
      li.className = 'msg' + (mine ? ' mine' : '');
      li.innerHTML = `<div class="msg-head"><b class="who" style="--hc:${m.member.houseColor || '#9c6d22'}">${esc(m.member.nickname)}${mine ? ' (나)' : ''}</b><span class="t">${time}</span></div>`
        + `<div class="msg-body">${esc(m.content)}</div>`;
    }
    li.dataset.id = m.id;
    return li;
  }
  function addChat(list, bubbles) {
    const fresh = list.filter(m => !seen.has(m.id));
    if (!fresh.length) return;
    const stick = nearBottom();
    chatLog.querySelector('.chat-empty')?.remove();
    const frag = document.createDocumentFragment();
    fresh.forEach(m => {
      seen.add(m.id);
      if (m.id > lastChatId) lastChatId = m.id;
      frag.appendChild(chatLine(m));
      if (bubbles && m.type === 'TALK' && m.member) {
        window.dispatchEvent(new CustomEvent('chat-bubble', { detail: { memberId: m.member.id, text: m.content } }));
      }
    });
    chatLog.appendChild(frag);
    while (chatLog.children.length > 200) chatLog.firstElementChild.remove();
    if (!chatLoaded || stick) scrollChat(true);
    else chatNew.classList.add('on');
    if (bubbles && (activeTab !== 'chat' || sideClosed)) setUnread(unread + fresh.filter(m => m.type === 'TALK').length);
  }
  async function refreshChat() {
    if (chatBusy) return;
    chatBusy = true;
    try {
      const list = await api('GET', `${base}/chat?after=${lastChatId}`);
      addChat(list || [], chatLoaded);   // 첫 로딩은 말풍선 없이
      chatLoaded = true;
    } catch (e) { /* 다음 주기에 */ }
    finally { chatBusy = false; }
  }
  chatLog.addEventListener('scroll', () => { if (nearBottom()) chatNew.classList.remove('on'); });
  chatNew.addEventListener('click', () => scrollChat(true));

  document.querySelectorAll('.chat-filter [data-filter]').forEach(b => b.addEventListener('click', () => {
    chatFilter = b.dataset.filter;
    document.querySelectorAll('.chat-filter [data-filter]').forEach(x => x.classList.toggle('on', x === b));
    chatLog.classList.toggle('talk-only', chatFilter === 'talk');
    scrollChat(true);
  }));

  const updateCount = () => { $('chat-count').textContent = `${chatInput.value.length}/200`; };
  chatInput.addEventListener('input', updateCount);
  document.querySelectorAll('.chat-emoji [data-emoji]').forEach(b => b.addEventListener('click', () => {
    if (chatInput.value.length + b.dataset.emoji.length > 200) return;
    chatInput.value += b.dataset.emoji;
    updateCount();
    chatInput.focus();
  }));

  $('chat-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const content = chatInput.value.trim();
    if (!content) return;
    if (content.length > 200) { toast('메시지는 200자까지 보낼 수 있어요.', true); return; }
    chatInput.value = ''; updateCount();
    try {
      const m = await api('POST', `${base}/chat`, { content });
      if (m && m.id) addChat([m], true);   // 내 말풍선도 바로 띄움 (id 로 중복 방지)
      else refreshChat();
      scrollChat(true);
    } catch (e) {
      chatInput.value = content; updateCount();
      toast(/429|too many|천천히/i.test(e.message) ? '조금 천천히 말해 주세요 🦉' : e.message, true);
    }
  });

  // Enter → 채팅 입력, Esc → 입력창 빠져나오기 (다른 입력 중일 때는 건드리지 않음)
  document.addEventListener('keydown', (ev) => {
    const t = ev.target;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (ev.key === 'Escape' && t === chatInput) { chatInput.blur(); return; }
    if (ev.key === 'Enter' && !typing && !ev.isComposing) {
      ev.preventDefault();
      setSide(true);
      showTab('chat');
      chatInput.focus();
      return;
    }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 'f' && !$('focus-btn').disabled) { ev.preventDefault(); $('focus-btn').click(); }   // F: 모래시계 시작/멈춤
    if (k === 'z') { ev.preventDefault(); $('away-btn').click(); }                               // Z: 자리비움
    if (ev.key === 'Escape') closePeople();
  });

  // ───────── 창 접기/펴기 (오른쪽 노트 · 아래 도크 · 사람 목록) ─────────
  function setSide(open) {
    sideClosed = !open;
    $('gmain').classList.toggle('side-closed', sideClosed);
    $('side-open').hidden = !sideClosed;
    if (open && activeTab === 'chat') setUnread(0);
    window.dispatchEvent(new Event('resize'));            // 3D 캔버스 크기 다시 맞추기
  }
  $('side-close').addEventListener('click', () => setSide(false));
  $('side-open').addEventListener('click', () => setSide(true));
  $('dock-min').addEventListener('click', () => {
    const min = $('gdock').classList.toggle('min');
    $('dock-min').textContent = min ? '＋' : '－';
    window.dispatchEvent(new Event('resize'));
  });
  const pop = $('people-pop'), pbtn = $('people-btn');
  function closePeople() { pop.hidden = true; pbtn.setAttribute('aria-expanded', 'false'); }
  pbtn.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; pbtn.setAttribute('aria-expanded', String(!pop.hidden)); });
  pop.querySelector('[data-close]').addEventListener('click', closePeople);
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) closePeople(); });

  // ───────── 카메라 버튼 (3D 방으로 전달) ─────────
  const camZoom = (delta) => window.dispatchEvent(new CustomEvent('camera-zoom', { detail: { delta } }));
  $('zoom-in')?.addEventListener('click', () => camZoom(+1));    // +1 = 가까이
  $('zoom-out')?.addEventListener('click', () => camZoom(-1));   // -1 = 멀리
  $('zoom-reset')?.addEventListener('click', () => window.dispatchEvent(new CustomEvent('camera-reset')));

  // ───────── 상단 시계 ─────────
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function gameClock() {
    const d = new Date(), h = d.getHours();
    const word = h < 5 ? '깊은 밤' : h < 8 ? '새벽' : h < 11 ? '아침' : h < 17 ? '낮' : h < 20 ? '저녁' : '깊은 밤';
    const gc = $('game-clock'), gd = $('game-date');
    if (gc) gc.textContent = `${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (gd) gd.textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]}) · ${word}`;
  }
  gameClock();
  setInterval(gameClock, 1000);

  // ───────── 시작 ─────────
  enter().then(() => { refreshTasks(); refreshFiles(); refreshChat(); });
  setInterval(() => { if (!left) refreshChat(); }, 2000);
  setInterval(() => { if (!left) { refreshPresence(); refreshTasks(); } }, 5000);
  setInterval(() => { if (!left) refreshFiles(); }, 15000);
  setInterval(() => { if (!left) refreshPositions(); }, 1000);
})();
