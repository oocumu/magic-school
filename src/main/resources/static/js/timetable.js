/* ════════════════════════════════════════════════════════════
   10분 단위 하루 표 (144칸)
   slots 문자열 한 글자 = 10분.  S/C/R/A/V/E = 하는 일 종류, '.' = 방에 있음(쉬는 중), '-' = 없음/자리비움
   window.TT_CATEGORIES = [{name, code, label, emoji, color}] 는 템플릿이 넣어 준다.
   ════════════════════════════════════════════════════════════ */
(() => {
  const CATS = window.TT_CATEGORIES || [];
  const byCode = Object.fromEntries(CATS.map(c => [c.code, c]));
  const byName = Object.fromEntries(CATS.map(c => [c.name, c]));
  const pad = (n) => String(n).padStart(2, '0');
  const dur = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? `${h}시간 ${m}분` : `${m}분`; };

  function slotTitle(i, ch) {
    const h = Math.floor(i / 6), m = (i % 6) * 10;
    const what = byCode[ch] ? `${byCode[ch].emoji} ${byCode[ch].label}` : ch === '.' ? '방에서 쉬는 중' : '기록 없음';
    return `${pad(h)}:${pad(m)}~${pad(m + 10 === 60 ? h + 1 : h)}:${pad((m + 10) % 60)} · ${what}`;
  }

  /** 24시간 × 6칸 표를 그린다 (0~11시 / 12~23시 두 기둥) */
  function render(el, slots, opts = {}) {
    if (!el) return;
    slots = (slots || '').padEnd(144, '-');
    const nowIdx = opts.today ? Math.floor((new Date().getHours() * 60 + new Date().getMinutes()) / 10) : -1;
    const half = (from) => {
      let html = '<div><div class="tt-cols"><span></span>' + ['00', '10', '20', '30', '40', '50'].map(m => `<span>${m}</span>`).join('') + '</div><div class="tt">';
      for (let h = from; h < from + 12; h++) {
        html += `<div class="h">${pad(h)}시</div>`;
        for (let k = 0; k < 6; k++) {
          const i = h * 6 + k, ch = slots[i], c = byCode[ch];
          const style = c ? ` style="background:${c.color}"` : '';
          html += `<div class="c${ch === '.' ? ' present' : ''}${i === nowIdx ? ' now' : ''}"${style} title="${slotTitle(i, ch)}"></div>`;
        }
      }
      return html + '</div></div>';
    };
    el.innerHTML = `<div class="tt-wrap">${half(0)}${half(12)}</div>`;
  }

  /** 카드용 한 줄 띠 */
  function renderStrip(el, slots) {
    slots = (slots || '').padEnd(144, '-');
    el.innerHTML = [...slots].map(ch => {
      const c = byCode[ch];
      return c ? `<i style="background:${c.color}"></i>` : ch === '.' ? '<i class="present"></i>' : '<i></i>';
    }).join('');
  }

  function renderSum(el, data) {
    if (!el) return;
    const parts = Object.entries(data.byCategory || {}).filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, s]) => { const c = byName[name]; return `<span style="border-left:8px solid ${c ? c.color : '#000'}">${c ? c.emoji + ' ' + c.label : name} ${dur(s)}</span>`; });
    el.innerHTML = `<span>🕯️ 총 집중 <b>${dur(data.focusSeconds || 0)}</b></span>` + parts.join('');
  }

  /** PNG 로 저장: 캔버스에 도트 표를 직접 그린다 */
  function downloadPng(slots, title, filename) {
    slots = (slots || '').padEnd(144, '-');
    const cell = 22, gap = 3, left = 60, top = 70, W = left + 6 * (cell + gap) * 2 + 60, H = top + 12 * (cell + gap) + 50;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#e9dcbf'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1c140f'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#1c140f'; g.font = 'bold 20px Galmuri11, sans-serif'; g.fillText(title, 20, 36);
    g.font = '12px Galmuri11, sans-serif'; g.fillStyle = '#6a5642'; g.fillText('노크턴 · 10분 단위 하루 표', 20, 56);
    for (let col = 0; col < 2; col++) {
      const x0 = left + col * (6 * (cell + gap) + 60);
      for (let r = 0; r < 12; r++) {
        const h = col * 12 + r, y = top + r * (cell + gap);
        g.fillStyle = '#6a5642'; g.font = '12px Galmuri11, sans-serif'; g.fillText(pad(h) + '시', x0 - 40, y + 16);
        for (let k = 0; k < 6; k++) {
          const ch = slots[h * 6 + k], c = byCode[ch], x = x0 + k * (cell + gap);
          g.fillStyle = c ? c.color : ch === '.' ? '#d2c39d' : '#f3e8cf';
          g.fillRect(x, y, cell, cell);
          g.strokeStyle = '#1c140f'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        }
      }
    }
    let lx = 20; const ly = H - 22;
    g.font = '12px Galmuri11, sans-serif';
    for (const c of CATS) {
      g.fillStyle = c.color; g.fillRect(lx, ly - 11, 12, 12);
      g.fillStyle = '#1c140f'; g.fillText(c.label, lx + 16, ly); lx += 16 + g.measureText(c.label).width + 14;
    }
    const a = document.createElement('a');
    a.download = filename || 'nocturne-timetable.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  }

  window.Timetable = { render, renderStrip, renderSum, downloadPng };

  document.addEventListener('DOMContentLoaded', () => {
    // 카드 띠
    document.querySelectorAll('[data-strip]').forEach(el => renderStrip(el, el.dataset.strip));
    // 고정 표 (상세 페이지)
    document.querySelectorAll('[data-slots]').forEach(el => render(el, el.dataset.slots));

    // ── 마이페이지: 날짜 고르기 + 저장·공유 ──
    const grid = document.getElementById('tt-grid');
    const dateInput = document.getElementById('tt-date');
    let current = window.TT_TODAY || null;
    const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    function show(data) {
      current = data;
      render(grid, data.slots, { today: data.date === todayStr() });
      renderSum(document.getElementById('tt-sum'), data);
    }
    if (grid && current) show(current);
    if (dateInput) dateInput.addEventListener('change', async () => {
      try { show(await api('GET', '/api/members/me/timetable?date=' + dateInput.value)); }
      catch (e) { toast(e.message, true); }
    });
    const shareBtn = document.getElementById('tt-share');
    if (shareBtn) shareBtn.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/timetables', { date: current ? current.date : todayStr(), comment: document.getElementById('tt-comment').value });
        document.getElementById('tt-comment').value = '';
        const url = location.origin + r.url;
        try { await navigator.clipboard.writeText(url); toast('하루 표를 게시판에 올리고 링크를 복사했어요 📜'); }
        catch (e) { toast('하루 표를 게시판에 올렸어요: ' + url); }
        const list = document.getElementById('shared-list');
        if (list) {
          list.querySelector('.empty')?.remove();
          list.insertAdjacentHTML('afterbegin', `<li><a href="${r.url}">${r.date} · ${dur(r.focusSeconds)}</a><small>${esc(r.comment || '')}</small></li>`);
        }
      } catch (e) { toast(e.message, true); }
    });
    const pngBtn = document.getElementById('tt-png');
    if (pngBtn) pngBtn.addEventListener('click', () => {
      const slots = current ? current.slots : pngBtn.dataset.slotsValue;
      const date = current ? current.date : pngBtn.dataset.date;
      downloadPng(slots, `${pngBtn.dataset.name || '나'}의 하루 · ${date}`, `nocturne-${date}.png`);
    });

    // ── 공유 표 응원 / 삭제 ──
    const cheerBtn = document.getElementById('tt-cheer');
    if (cheerBtn) cheerBtn.addEventListener('click', async () => {
      try {
        const r = await api('POST', `/api/timetables/${cheerBtn.dataset.code}/cheers`);
        document.getElementById('tt-cheer-count').textContent = r.cheerCount;
        toast('촛불 하나를 밝혀 응원했어요 🕯️');
      } catch (e) { toast(e.message, true); }
    });
    const delBtn = document.getElementById('tt-delete');
    if (delBtn) delBtn.addEventListener('click', async () => {
      if (!confirm('이 공유를 지울까요?')) return;
      try { await api('DELETE', `/api/timetables/${delBtn.dataset.code}`); location.href = '/timetables'; }
      catch (e) { toast(e.message, true); }
    });
    const copyBtn = document.getElementById('tt-copy');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.href); toast('링크를 복사했어요'); } catch (e) { toast(location.href); }
    });
  });
})();
