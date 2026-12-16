/* ════════════════════════════════════════════════
 *  노크턴 소리: 클릭할 때 "딸깍" + 신비로운 배경 음악
 *  - 음악 파일 없이 Web Audio API 로 그 자리에서 소리를 합성한다 (저작권 걱정 없음, 용량 0)
 *  - 브라우저는 사용자가 한 번 누르기 전에는 소리를 못 내게 막으므로, 첫 클릭/키 입력 때 시작
 *  - 화면 위쪽(시계 옆) 버튼으로 음악·효과음을 따로 켜고 끌 수 있고, 설정은 localStorage 에 저장
 * ════════════════════════════════════════════════ */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || window.NocturneSound) return;

  var KEY_BGM = 'nocturne.bgm', KEY_SFX = 'nocturne.sfx';
  var pref = {
    bgm: localStorage.getItem(KEY_BGM) !== 'off',
    sfx: localStorage.getItem(KEY_SFX) !== 'off'
  };

  var ctx = null, master, bgmBus, sfxBus, reverb, padFilter, lfo;
  var scheduler = null, nextChordAt = 0, nextBellAt = 0, chordIdx = 0;

  /* ── 음 높이 ── */
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* D 도리안 느낌의 4마디 진행 (Dm9 → B♭maj7 → Gm9 → Asus4) */
  var CHORDS = [
    [50, 57, 62, 65, 69],
    [46, 53, 62, 65, 69],
    [43, 50, 58, 62, 69],
    [45, 52, 62, 64, 69]
  ];
  /* 오르골/첼레스타 음: D 도리안 위쪽 음들 */
  var BELL = [74, 76, 77, 79, 81, 84, 86, 88, 89];
  var CHORD_LEN = 8;          // 화음 하나 길이(초)

  /* ── 오디오 그래프 준비 ── */
  function setup() {
    if (ctx) return true;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0; bgmBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);

    // 리버브: 무작위 잡음이 천천히 사라지는 "잔향"을 직접 만든다 (넓은 석조 홀 느낌)
    reverb = ctx.createConvolver();
    var len = ctx.sampleRate * 4.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverb.buffer = ir;
    var wet = ctx.createGain(); wet.gain.value = 0.85;
    reverb.connect(wet); wet.connect(bgmBus);

    // 화음 패드용 저역 필터 + 아주 느린 흔들림(LFO) → 숨 쉬듯 밝아졌다 어두워짐
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass'; padFilter.frequency.value = 900; padFilter.Q.value = 0.7;
    lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    var lfoAmt = ctx.createGain(); lfoAmt.gain.value = 420;
    lfo.connect(lfoAmt); lfoAmt.connect(padFilter.frequency); lfo.start();
    var padDry = ctx.createGain(); padDry.gain.value = 0.35;
    padFilter.connect(padDry); padDry.connect(bgmBus);
    padFilter.connect(reverb);

    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else if (pref.bgm || pref.sfx) ctx.resume();
    });
    return true;
  }

  /* ── 배경 음악 ── */
  function padVoice(midi, t0, dur, level) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 2.8);
    g.gain.setValueAtTime(level, t0 + dur - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 3.2);
    g.connect(padFilter);
    [-6, 6].forEach(function (cents, k) {
      var o = ctx.createOscillator();
      o.type = k ? 'sawtooth' : 'triangle';
      o.frequency.value = hz(midi);
      o.detune.value = cents;
      var og = ctx.createGain(); og.gain.value = k ? 0.35 : 1;
      o.connect(og); og.connect(g);
      o.start(t0); o.stop(t0 + dur + 3.4);
    });
  }

  function bell(midi, t0, level) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(level, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
    var send = ctx.createGain(); send.gain.value = 0.9;
    g.connect(send); send.connect(reverb);
    var dry = ctx.createGain(); dry.gain.value = 0.25;
    g.connect(dry); dry.connect(bgmBus);
    // 기음 + 살짝 어긋난 배음 = 오르골/첼레스타처럼 반짝이는 소리
    [[1, 1], [2.01, 0.35], [3.98, 0.12]].forEach(function (p) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = hz(midi) * p[0];
      var og = ctx.createGain(); og.gain.value = p[1];
      o.connect(og); og.connect(g);
      o.start(t0); o.stop(t0 + 2.7);
    });
  }

  function drone(t0, dur) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = hz(38);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 3);
    o.connect(g); g.connect(bgmBus);
    o.start(t0); o.stop(t0 + dur + 3.2);
  }

  function tick() {
    var now = ctx.currentTime, ahead = now + 1.5;
    while (nextChordAt < ahead) {
      var ch = CHORDS[chordIdx % CHORDS.length];
      ch.forEach(function (m, i) { padVoice(m, nextChordAt, CHORD_LEN, i === 0 ? 0.05 : 0.035); });
      if (chordIdx % 2 === 0) drone(nextChordAt, CHORD_LEN * 2);
      chordIdx++;
      nextChordAt += CHORD_LEN;
    }
    while (nextBellAt < ahead) {
      // 띄엄띄엄, 가끔은 두세 음이 이어지는 짧은 악구
      if (Math.random() < 0.55) {
        var start = Math.floor(Math.random() * BELL.length);
        var n = Math.random() < 0.35 ? 3 : 1;
        for (var k = 0; k < n; k++) {
          var idx = Math.max(0, Math.min(BELL.length - 1, start + (Math.random() < 0.5 ? -k : k)));
          bell(BELL[idx], nextBellAt + k * 0.32, 0.05 + Math.random() * 0.03);
        }
      }
      nextBellAt += 1.1 + Math.random() * 1.6;
    }
  }

  function startBgm() {
    if (!setup() || scheduler) return;
    var now = ctx.currentTime;
    // 페이지를 옮겨도 같은 화음 흐름이 이어지도록 시계 기준으로 시작 화음을 고른다
    chordIdx = Math.floor(Date.now() / (CHORD_LEN * 1000)) % CHORDS.length;
    nextChordAt = now + 0.05;
    nextBellAt = now + 2;
    bgmBus.gain.cancelScheduledValues(now);
    bgmBus.gain.setValueAtTime(bgmBus.gain.value, now);
    bgmBus.gain.linearRampToValueAtTime(0.5, now + 3);
    tick();
    scheduler = setInterval(tick, 250);
  }

  function stopBgm() {
    if (!ctx || !scheduler) return;
    clearInterval(scheduler); scheduler = null;
    var now = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(now);
    bgmBus.gain.setValueAtTime(bgmBus.gain.value, now);
    bgmBus.gain.linearRampToValueAtTime(0, now + 1.2);
  }

  /* ── 딸깍 ── */
  var lastClick = 0;
  function click() {
    if (!pref.sfx || !setup()) return;
    var t = ctx.currentTime;
    if (t - lastClick < 0.03) return;
    lastClick = t;
    // ① 아주 짧은 잡음(나무/돌 스위치가 닿는 소리)
    var len = Math.floor(ctx.sampleRate * 0.018), buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 1.2;
    var ng = ctx.createGain(); ng.gain.value = 0.9;
    src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
    src.start(t);
    // ② 높은 음이 톡 떨어지는 "깍"
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(1900, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.03);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000;
    o.connect(lp); lp.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + 0.05);
  }

  /* ── 첫 입력 때 소리 켜기 (브라우저 자동 재생 정책) ── */
  function wake() {
    if (!(pref.bgm || pref.sfx) || !setup()) return;
    if (ctx.state !== 'running') ctx.resume();
    if (pref.bgm) startBgm();
  }

  document.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    wake();
    if (!e.target.closest || !e.target.closest('#snd-dock')) click();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      var el = document.activeElement;
      if (el && /^(BUTTON|A)$/.test(el.tagName)) { wake(); click(); return; }
    }
    wake();
  }, true);

  /* ── 켜고 끄는 버튼 ── */
  function render() {
    var dock = document.getElementById('snd-dock');
    if (!dock) return;
    var b = dock.querySelector('[data-snd=bgm]'), s = dock.querySelector('[data-snd=sfx]');
    b.classList.toggle('off', !pref.bgm);
    s.classList.toggle('off', !pref.sfx);
    b.querySelector('i').textContent = pref.bgm ? '🎵' : '🔇';
    s.querySelector('i').textContent = pref.sfx ? '🔔' : '🔕';
    b.title = pref.bgm ? '배경 음악 끄기' : '배경 음악 켜기';
    s.title = pref.sfx ? '클릭 소리 끄기' : '클릭 소리 켜기';
    b.setAttribute('aria-pressed', String(pref.bgm));
    s.setAttribute('aria-pressed', String(pref.sfx));
  }

  function mountDock() {
    if (document.getElementById('snd-dock')) return;
    var css = document.createElement('style');
    css.textContent =
      '#snd-dock{display:flex;gap:6px;align-items:center}' +
      '#snd-dock.floating{position:fixed;left:14px;bottom:14px;z-index:900}' +
      '#snd-dock button{display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;word-break:keep-all;' +
      'width:38px;height:38px;padding:0;font-family:inherit;color:#f3e6c4;background:rgba(24,18,32,.82);' +
      'border:2px solid #c9a24a;border-radius:8px;box-shadow:0 3px 0 rgba(0,0,0,.45);' +
      'cursor:var(--cur-pointer,pointer)}' +
      '#snd-dock button:hover{background:rgba(54,38,66,.92);transform:translateY(-1px)}' +
      '#snd-dock button.off{opacity:.6;border-color:#6d5f7c}' +
      '#snd-dock button i{font-style:normal;font-size:16px;line-height:1}' +
      '.gbar #snd-dock button{width:34px;height:34px}';
    document.head.appendChild(css);
    var dock = document.createElement('div');
    dock.id = 'snd-dock';
    dock.innerHTML =
      '<button type="button" data-snd="bgm" aria-label="배경 음악"><i>🎵</i></button>' +
      '<button type="button" data-snd="sfx" aria-label="클릭 소리"><i>🔔</i></button>';
    dock.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var which = btn.dataset.snd;
      pref[which] = !pref[which];
      localStorage.setItem(which === 'bgm' ? KEY_BGM : KEY_SFX, pref[which] ? 'on' : 'off');
      if (which === 'bgm') { if (pref.bgm) { wake(); startBgm(); } else stopBgm(); }
      else if (pref.sfx) { wake(); click(); }
      render();
      btn.blur();   // 스페이스바가 게임 조작으로 다시 이 버튼을 누르지 않도록
    });
    // 화면 위쪽 줄에 자리(data-snd-host)가 있으면 거기에, 없으면 왼쪽 아래에 띄운다
    var host = document.querySelector('[data-snd-host]');
    if (host) host.appendChild(dock);
    else { dock.classList.add('floating'); document.body.appendChild(dock); }
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountDock);
  else mountDock();

  // 다른 스크립트에서도 쓸 수 있게 (예: 문이 열릴 때 NocturneSound.click())
  window.NocturneSound = { click: click, startBgm: startBgm, stopBgm: stopBgm, prefs: pref };
})();
