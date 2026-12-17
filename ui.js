/* ui.js — screens, composer, audio flow, speech */
(function () {
  const { state, saveCases, saveSettings, newCase, getCase, touch, answer, transcribeChunk, errText, shortErr } = window.RP;
  const A = window.RPAudio;
  const app = document.getElementById('app');
  const filepick = document.getElementById('filepick');
  const toastEl = document.getElementById('toast');

  let statusEl = null;

  const IC = {
    gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7"/></svg>',
    clip: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M20 11.5 12.3 19a4.6 4.6 0 0 1-6.5-6.5l8-8a3.1 3.1 0 0 1 4.4 4.4l-7.9 8a1.6 1.6 0 0 1-2.2-2.2l7.2-7.2"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 13h9.4l.8-13M10 11v5M14 11v5"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    speak: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM16 9a4.5 4.5 0 0 1 0 6M18.7 6.3a8.5 8.5 0 0 1 0 11.4"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
    cancel: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 5.5H6a2.5 2.5 0 0 0-2.5 2.5v9.5"/></svg>'
  };


  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.hidden = true; }, ms || 2600);
  }
  function when(ts) {
    const d = new Date(ts), now = new Date();
    const same = d.toDateString() === now.toDateString();
    if (same) return d.toLocaleTimeString('ar-MA', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('ar-MA', { day: 'numeric', month: 'short' });
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    if (window.RP_REC && window.RP_REC.active) window.RP_REC.cancel();
    state.current = null;
    const noKey = !state.settings.key;
    const list = state.cases.map((c) => {
      const last = c.messages.slice(-1)[0];
      const prev = last ? (last.role === 'user' ? last.text : (last.obj && last.obj.diagnosis) || '') : '';
      return `<button class="case" data-open="${c.id}">
        <span class="dot"></span>
        <span class="body">
          <span class="t">${esc(c.title || 'قضية جديدة')}</span>
          <span class="p">${esc((prev || '').slice(0, 70))}</span>
          <span class="d">${when(c.updated)}</span>
        </span>
      </button>`;
    }).join('');

    app.innerHTML = `
      <header class="hdr">
        <div class="ttl">
          <h1>المستشار</h1>
          <div class="sub">ريد بيل · <span dir="ltr">@uusa</span> + <span dir="ltr">@brotherhamid13</span></div>
        </div>
        <button class="ico" data-settings title="الضبط">${IC.gear}</button>
      </header>
      <div class="wrap">
        ${noKey ? `<div class="banner">
            <h3>خاصك مفتاح مجاني باش يخدم</h3>
            <p>المستشار كيخدم ب Gemini من Google: مجاني، ما كيطلبش كارطة. كليك واحدة وكيبقى محفوظ.</p>
            <button class="btn sm" data-setup>كيفاش ناخد المفتاح</button>
          </div>` : ''}
        <button class="btn" data-new>+ قضية جديدة</button>
        <div class="hint">شرح ليا المشكل ولا صيفط أوديو، ونجاوبك: شنو واقع، وشنو دير.</div>
        <div class="cases">${list || '<div class="empty">ما كاين حتى قضية دابا.<br>بدا بواحدة جديدة.</div>'}</div>
      </div>`;
  }

  /* ---------------- case ---------------- */
  function msgHTML(m) {
    if (m.role === 'error') {
      return `<div class="msg err">
        <div class="errtext">${esc(m.text)}</div>
        <div class="errbtns">
          <button class="retrybtn" data-retry="1">عاود جرب</button>
          <button class="retrybtn ghost" data-settings="1">الضبط</button>
        </div>
      </div>`;
    }
    if (m.role === 'user') {
      const tag = m.kind === 'audio' ? `<span class="tag">أوديو · ${esc(m.text || '')}</span>` : '';
      const q = m.queued ? `<div class="queued">كنتسناو الإنترنت… ${m.kind === 'audio' ? 'التسجيل محفوظ' : 'الرسالة محفوظة'} وغادي ${m.kind === 'audio' ? 'يتفرغ ويتصيفط لـGoogle' : 'تتصيفط لـGoogle'} بوحدو ملي يرجع الإنترنت.</div>` : '';
      return `<div class="msg user">${tag}${m.kind === 'audio' ? '' : esc(m.text)}${q}</div>`;
    }
    const o = m.obj || {};
    const plan = (o.plan || []).map((p) => `<li>${esc(p)}</li>`).join('');
    const srcs = (o.sources || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('');
    const heard = m.heard ? `<div class="sec"><h4>سمعت منك</h4><p>${esc(m.heard)}</p></div>` : '';
    return `<div class="msg ai">
      ${heard}
      <div class="sec"><h4>شنو واقع</h4><p>${esc(o.diagnosis || '')}</p></div>
      ${plan ? `<div class="sec plan"><h4>شنو دير</h4><ol>${plan}</ol></div>` : ''}
      ${o.no_answer ? `<div class="noans">ملاحظة: هاد الحالة بالضبط ما كايناش فالفيديوهات اللي تحللو. اللي فوق هو اللي كيخرج من مبادئهم العامة.</div>` : ''}
      ${o.warning ? `<div class="warnbox"><b>تحذير:</b> ${esc(o.warning)}</div>` : ''}
      ${srcs ? `<div class="srcs">من القنوات: ${srcs}</div>` : ''}
      <div class="aifoot">
        <button data-speak="${m.id}">${IC.speak} سمعني</button>
        <button data-copy="${m.id}">${IC.copy} نسخ</button>
      </div>
    </div>`;
  }

  function renderCase(keepScroll) {
    if (window.RP_REC && window.RP_REC.active) window.RP_REC.cancel();
    const c = state.current;
    if (!c) return renderHome();
    app.innerHTML = `
      <header class="hdr">
        <button class="ico plain" data-home>${IC.back}</button>
        <div class="ttl">
          <h1>${esc((c.title || 'قضية جديدة').slice(0, 40))}</h1>
          <div class="sub">${c.messages.length ? c.messages.length + ' رسالة' : 'بدا الشرح'}</div>
        </div>
        <button class="ico" data-del title="حذف">${IC.trash}</button>
      </header>
      <div class="chat" id="chat">
        ${isOffline() ? '<div class="offbanner">بلا إنترنت دابا. اللي كتكتب ولا كتسجل كيتسجل فالتيليفون، وغادي يتصيفط لـGoogle ويجاوبك بوحدو أول ما يرجع الإنترنت.</div>' : ''}
        ${c.messages.map(msgHTML).join('')}
        ${c.messages.length ? '' : '<div class="empty">حكي ليا شنو وقع، ولا سجل أوديو بالضغط على زر الميكرو.<br>كل قضية كتبقى محفوظة، وتقدر تكمل فيها من بعد.</div>'}
      </div>
      <div class="composer">
        <div id="recbar" class="recbar" hidden>
          <div class="rrow">
            <span class="rdot"></span>
            <span id="rectime" class="rtime">0:00</span>
            <span class="rhint">كنسجل…</span>
            <button class="rbtn stop" id="recstop" title="وقف وصيفط">${IC.stop}</button>
            <button class="rbtn" id="reccancel" title="لغي">${IC.cancel}</button>
          </div>
          <div class="rpriv">الصوت كيتصيفط لـGoogle ملي توقف. ما تحطش أسماء حقيقية ولا تفاصيل حساسة.</div>
        </div>
        <div class="crow" id="crow">
          <button class="cbtn" id="attach" title="صوت من التيليفون">${IC.clip}</button>
          <textarea class="ta" id="ta" rows="1" placeholder="كتب هنا…"></textarea>
          <button class="cbtn" id="mic" title="اضغط وسجل">${IC.mic}</button>
          <button class="cbtn send" id="send" disabled>${IC.send}</button>
        </div>
        <div class="privfoot">اللي كتكتب ولا كتسجل كيتصيفط لـGoogle (Gemini) باش يجاوبك.</div>
      </div>`;
    wireComposer();
    if (!keepScroll) scrollBottom();
    if (!isOffline() && c.messages.some((m) => m.queued)) setTimeout(() => processQueued(c), 500);
  }

  function scrollBottom() {
    const chat = document.getElementById('chat');
    if (chat) window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }
  function status(text) {
    const chat = document.getElementById('chat');
    if (!chat) return;
    if (!statusEl) {
      statusEl = document.createElement('div');
      statusEl.className = 'status';
      chat.appendChild(statusEl);
    }
    statusEl.innerHTML = `<span class="spin"></span><span>${esc(text)}</span>`;
    scrollBottom();
  }
  function clearStatus() { if (statusEl) { statusEl.remove(); statusEl = null; } }

  /* ---------------- composer ---------------- */
  function wireComposer() {
    const ta = document.getElementById('ta');
    const send = document.getElementById('send');
    const mic = document.getElementById('mic');
    const attach = document.getElementById('attach');
    const recbar = document.getElementById('recbar');
    const rectime = document.getElementById('rectime');

    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(130, ta.scrollHeight) + 'px'; send.disabled = !ta.value.trim() || state.busy; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 720) { e.preventDefault(); doSendText(); }
    });
    send.addEventListener('click', doSendText);
    attach.addEventListener('click', async () => { await showNotice(); filepick.click(); });

    const crow = document.getElementById('crow');
    const recstop = document.getElementById('recstop');
    const reccancel = document.getElementById('reccancel');
    let recording = false, recT0 = 0, recTimer = null;

    const fmtClock = (ms) => {
      const t = Math.floor(ms / 1000);
      return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    };
    const micError = (e) => {
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError') return 'ما عطيتيش الإذن للميكرو. فعلو من إعدادات المتصفح (الموقع ← الميكروفون) وعاود.';
      if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'ما لقيتش ميكرو فالتيليفون.';
      if (n === 'NotReadableError') return 'الميكرو مشغول بتطبيق آخر. سدو وعاود.';
      return 'ما قدرتش نشعل الميكرو. عاود جرب.';
    };

    const startRec = async () => {
      if (state.busy || recording) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        toast('هاد المتصفح ما كيدعمش التسجيل. استعمل 📎.', 4200); return;
      }
      mic.disabled = true;
      try {
        await A.Rec.start();
      } catch (e) {
        mic.disabled = false;
        toast(micError(e), 5000);
        return;
      }
      mic.disabled = false;
      recording = true;
      recT0 = Date.now();
      crow.hidden = true;
      recbar.hidden = false;
      rectime.textContent = '0:00';
      recTimer = setInterval(() => {
        const ms = Date.now() - recT0;
        rectime.textContent = fmtClock(ms);
        if (ms > 600000) stopRec(true);
      }, 250);
    };

    const stopRec = async (sendIt) => {
      if (!recording) return;
      recording = false;
      clearInterval(recTimer); recTimer = null;
      recbar.hidden = true;
      crow.hidden = false;
      const res = await A.Rec.stop();
      if (!sendIt) return;
      if (!res || !res.blob || res.blob.size < 800 || res.seconds < 0.8) {
        toast('التسجيل خاوي. عاود سجل شوية أطول.', 4200);
        return;
      }
      handleAudio(res.blob, res.seconds, 'تسجيل');
    };

    window.RP_REC = { get active() { return recording; }, cancel() { stopRec(false); } };
    mic.addEventListener('click', async (e) => { e.preventDefault(); await showNotice(); startRec(); });
    recstop.addEventListener('click', (e) => { e.preventDefault(); stopRec(true); });
    reccancel.addEventListener('click', (e) => { e.preventDefault(); stopRec(false); });

    function doSendText() {
      const text = ta.value.trim();
      if (!text || state.busy) return;
      ta.value = ''; grow();
      handleText(text);
    }
  }

  /* ---------------- sending ---------------- */
  let pending = null; // {kind:'answer'|'audio', blob, seconds, label}
  let processing = false;
  const isOffline = () => (typeof navigator !== 'undefined' && navigator.onLine === false);

  /* ---- tiny IndexedDB store for recordings made while offline ---- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('rp-offline', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('audio')) r.result.createObjectStore('audio'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbPut(id, blob) {
    try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) {}
  }
  async function idbGet(id) {
    try { const db = await idb(); return await new Promise((res, rej) => { const tx = db.transaction('audio', 'readonly'); const q = tx.objectStore('audio').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); } catch (e) { return null; }
  }
  async function idbDel(id) {
    try { const db = await idb(); await new Promise((res) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').delete(id); tx.oncomplete = res; tx.onerror = res; }); } catch (e) {}
  }

  function historyContents(c) {
    const out = [];
    const msgs = c.messages.filter((m) => m.role !== 'error').slice(-8);
    for (const m of msgs) {
      if (m.role === 'user') out.push({ role: 'user', parts: [{ text: m.transcript || m.heard || m.text }] });
      else {
        const o = m.obj || {};
        const t = 'تشخيص: ' + (o.diagnosis || '') + '\nخطة: ' + (o.plan || []).join(' / ');
        out.push({ role: 'model', parts: [{ text: t }] });
      }
    }
    return out;
  }

  function addError(c, text, kind, extra) {
    c.messages = c.messages.filter((m) => m.role !== 'error');
    c.messages.push({ id: 'e' + Date.now(), role: 'error', text, ts: Date.now() });
    pending = Object.assign({ kind: kind || 'answer' }, extra || {});
    touch(c);
  }

  function retryHooks() { return { onRetry: () => status('كنعاود نجرب…') }; }

  async function runAnswer(c, isAudio) {
    if (isOffline()) { markWaiting(c); return false; }
    state.busy = true;
    status('كنفكر…');
    try {
      const obj = await answer(historyContents(c), !!isAudio, retryHooks());
      clearStatus();
      c.messages = c.messages.filter((m) => m.role !== 'error');
      const prevUser = c.messages.slice().reverse().find((m) => m.role === 'user');
      if (prevUser && prevUser.kind === 'audio' && obj.heard) prevUser.heard = obj.heard;
      c.messages.push({ id: 'm' + Date.now(), role: 'model', obj, heard: obj.heard || '', ts: Date.now() });
      pending = null;
      touch(c); renderCase(true); scrollBottom();
      if (state.settings.voice) speak(obj);
      return true;
    } catch (e) {
      clearStatus();
      const st = (e && typeof e.status === 'number') ? e.status : -1;
      if (st === 0) { markWaiting(c); return false; }
      addError(c, shortErr(e), 'answer');
      renderCase(true); scrollBottom();
      return false;
    } finally {
      state.busy = false;
      const s = document.getElementById('send');
      if (s) s.disabled = !document.getElementById('ta').value.trim();
    }
  }

  function markWaiting(c) {
    const lastUser = c.messages.slice().reverse().find((m) => m.role === 'user');
    if (lastUser) lastUser.queued = true;
    c.messages = c.messages.filter((m) => m.role !== 'error');
    pending = { kind: 'answer' };
    touch(c); renderCase(true); scrollBottom();
  }

  async function handleText(text) {
    const c = state.current;
    if (!c || state.busy) return;
    c.messages = c.messages.filter((m) => m.role !== 'error');
    c.messages.push({ id: 'm' + Date.now(), role: 'user', kind: 'text', text, queued: isOffline(), ts: Date.now() });
    touch(c); renderCase(true);
    if (isOffline()) { scrollBottom(); return; }
    await runAnswer(c, false);
  }

  async function transcribeMessage(c, msg, blob) {
    state.busy = true;
    status('كنحول الصوت…');
    try {
      const buf = await blob.arrayBuffer();
      const f32 = await A.decodeToMono(buf);
      const dur = f32.length / A.SR;
      if (dur > 3600) throw new Error('too_long');
      const parts = A.split(f32, 240);
      const texts = [];
      for (let i = 0; i < parts.length; i++) {
        status(parts.length > 1 ? `كنسمع الجزء ${i + 1} من ${parts.length}…` : 'كنسمع…');
        const b64 = A.b64(A.encodeWav(parts[i]));
        const t = await transcribeChunk(b64, i, parts.length, retryHooks());
        if (t) texts.push(t);
        if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 1200));
      }
      const transcript = texts.join('\n').trim();
      if (!transcript) throw new Error('empty_audio');
      clearStatus();
      msg.transcript = transcript;
      msg.queued = false;
      touch(c); renderCase(true);
      state.busy = false;
      return true;
    } catch (e) {
      clearStatus();
      state.busy = false;
      if (e && e.message === 'too_long') { toast('الأوديو طويل بزاف (أكثر من ساعة). قسمه لجوج.', 4200); return; }
      if (e && e.message === 'empty_audio') { toast('ما سمعت حتى كلام فهاد الأوديو. عاود سجلو.', 4200); return; }
      if ((e && e.status === 0) || isOffline()) {
        msg.queued = true; touch(c); renderCase(true); scrollBottom();
        toast('بلا إنترنت. التسجيل محفوظ وغادي يتفرغ ملي يرجع.', 4200);
        return;
      }
      msg.queued = false;
      addError(c, shortErr(e), 'audio', { blob, seconds: msg.dur, label: msg.label });
      renderCase(true); scrollBottom();
      return false;
    }
  }

  async function processAudioMessage(c, msg, blob) {
    const ok = await transcribeMessage(c, msg, blob);
    if (ok) await runAnswer(c, true);
  }

  async function handleAudio(blob, seconds, label) {
    const c = state.current;
    if (!c) return;
    const msg = { id: 'm' + Date.now(), role: 'user', kind: 'audio', text: label + ' · ' + fmtDur(seconds), dur: seconds, label, ts: Date.now() };
    c.messages = c.messages.filter((m) => m.role !== 'error');
    c.messages.push(msg);
    touch(c);
    if (isOffline()) {
      msg.queued = true;
      await idbPut(msg.id, blob);
      renderCase(true); scrollBottom();
      return;
    }
    renderCase(true);
    await processAudioMessage(c, msg, blob);
  }

  async function processQueued(c) {
    if (!c || isOffline() || processing) return;
    processing = true;
    try { await processQueuedInner(c); } finally { processing = false; }
  }

  async function processQueuedInner(c) {
    let did = false;
    const audios = c.messages.filter((m) => m.role === 'user' && m.queued && m.kind === 'audio');
    for (const m of audios) {
      const blob = await idbGet(m.id);
      if (!blob) { m.queued = false; m.failed = true; touch(c); renderCase(true); continue; }
      if (await transcribeMessage(c, m, blob)) did = true;
      await idbDel(m.id);
    }
    const texts = c.messages.filter((m) => m.role === 'user' && m.queued && m.kind === 'text');
    if (texts.length) { texts.forEach((m) => { m.queued = false; }); did = true; touch(c); renderCase(true); }
    if (did) await runAnswer(c, audios.length > 0);
  }

  async function retryNow() {
    const c = state.current;
    if (!c || state.busy) return;
    const p = pending;
    if (p && p.kind === 'audio') {
      if (!p.blob) { toast('الأوديو ما بقاش فالميموري. عاود صيفطو.', 4000); return; }
      c.messages = c.messages.filter((m) => m.role !== 'error');
      renderCase(true);
      await handleAudio(p.blob, p.seconds, p.label || 'تسجيل');
      return;
    }
    c.messages = c.messages.filter((m) => m.role !== 'error');
    renderCase(true);
    const idx = c.messages.map((m) => m.role).lastIndexOf('user');
    if (idx < 0) { renderHome(); return; }
    const answered = c.messages.slice(idx + 1).some((m) => m.role === 'model' && !m.offline);
    if (answered) { toast('هاد الرسالة تجاوبت. صيفط سؤالك من جديد.', 3600); return; }
    await runAnswer(c, c.messages[idx].kind === 'audio');
  }

  function fmtDur(s) {
    const m = Math.floor(s / 60), r = Math.round(s % 60);
    return m ? m + ' د ' + r + ' ث' : r + ' ث';
  }

  filepick.addEventListener('change', async () => {
    const f = filepick.files && filepick.files[0];
    filepick.value = '';
    if (!f) return;
    if (f.size > 120 * 1024 * 1024) { toast('الملف كبير بزاف.', 4000); return; }
    if (!state.current) { state.current = newCase(); renderCase(); }
    handleAudio(f, 0, f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 30));
  });

  /* ---------------- speech ---------------- */
  function speak(obj) {
    if (!('speechSynthesis' in window) || !obj) return;
    const text = [obj.diagnosis].concat(obj.plan || []).filter(Boolean).join('. ');
    if (!text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const vs = window.speechSynthesis.getVoices() || [];
      const ar = vs.find((v) => /ar[-_]?(MA|SA|EG|DZ|TN)/i.test(v.lang)) || vs.find((v) => /^ar/i.test(v.lang));
      if (ar) u.voice = ar;
      u.lang = ar ? ar.lang : 'ar-SA';
      u.rate = 0.98;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ---------------- modals ---------------- */
  function modal(html) {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<div class="sheet">${html}</div>`;
    d.addEventListener('click', (e) => { if (e.target === d) d.remove(); });
    document.body.appendChild(d);
    return d;
  }

  function noticeSeen() { return !!state.settings.notice; }

  function showNotice() {
    if (noticeSeen()) return Promise.resolve();
    return new Promise((resolve) => {
      const d = modal(`
        <h2>قبل ما تبدا</h2>
        <div class="notice">
          <p>اللي كتكتب ولا كتسجل كيتصيفط لـGoogle (Gemini) باش يجاوبك.</p>
          <p>فالنسخة المجانية، Google يقدر يستعمل المحتوى باش يحسن الموديلات ديالو، وقراه بنادم للمراجعة.</p>
          <p>دونك ما تحطش أسماء حقيقية ولا تفاصيل حساسة.</p>
          <p class="dim">إلا ما صيفطتي والو، ما كيمشي حتى حاجة لأي بلاصة.</p>
        </div>
        <button class="btn" id="oknotice">فهمت</button>
      `);
      const done = () => { state.settings.notice = true; saveSettings(); d.remove(); resolve(); };
      d.querySelector('#oknotice').onclick = done;
      d.addEventListener('click', (e) => { if (e.target === d) done(); });
    });
  }

  function openSettings() {
    const s = state.settings;
    const d = modal(`
      <button class="close" data-x>✕</button>
      <h2>الضبط</h2>
      <div class="field">
        <label>مفتاح Gemini (كيبقى غير فالتيليفون ديالك)</label>
        <div class="row">
          <input id="k" type="password" placeholder="الصق المفتاح هنا" value="${esc(s.key)}">
          <button class="btn sm ghost" id="showk">بين</button>
        </div>
        <div class="hint"><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></div>
      </div>
      <div class="field">
        <label>الموديل</label>
        <select id="mdl">
          ${window.RP.MODELS.map((m) => `<option value="${m}" ${m === s.model ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
      </div>
      <div class="switch"><span>قراية الجواب بالصوت</span><input type="checkbox" id="vo" ${s.voice ? 'checked' : ''}></div>
      <div class="field"><button class="btn sm ghost" id="test">جرب المفتاح</button></div>
      <div class="field"><button class="btn sm ghost danger" id="wipe">حذف كل القضايا</button></div>
    `);
    const k = d.querySelector('#k');
    d.querySelector('#showk').onclick = () => { k.type = k.type === 'password' ? 'text' : 'password'; };
    d.querySelector('#mdl').onchange = (e) => { state.settings.model = e.target.value; saveSettings(); };
    d.querySelector('#vo').onchange = (e) => { state.settings.voice = e.target.checked; saveSettings(); };
    d.querySelector('[data-x]').onclick = () => { state.settings.key = k.value.trim(); saveSettings(); d.remove(); render(); };
    d.querySelector('#test').onclick = async (e) => {
      state.settings.key = k.value.trim(); saveSettings();
      e.target.textContent = 'كنجرب…';
      try {
        const obj = await answer([{ role: 'user', parts: [{ text: 'جرب: واش نتا خدام؟ جاوبني بجملة قصيرة.' }] }], false);
        e.target.textContent = 'المفتاح خدام ✓';
        if (obj && obj.diagnosis) toast('خدام مزيان');
      } catch (err) {
        e.target.textContent = 'جرب المفتاح';
        toast(errText(err), 4500);
      }
    };
    d.querySelector('#wipe').onclick = () => {
      if (confirm('تحذف كل القضايا؟ ما تقدرش ترجعهم.')) {
        state.cases = []; saveCases(); d.remove(); renderHome();
      }
    };
  }

  function openSetup() {
    const d = modal(`
      <button class="close" data-x>✕</button>
      <h2>المفتاح المجاني ديال Gemini</h2>
      <div class="hint">مرة وحدة، وكيبقى محفوظ فالتيليفون. مجاني 100%، ما كيطلبش كارطة.</div>
      <ol class="steps">
        <li>حل <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></li>
        <li>دخل بحسابك ديال Google (نفس الحساب اللي كتستعمل عادة).</li>
        <li>كليك على <b>Create API key</b>، وإلا طلب منك مشروع، اختار <b>Create new project</b>.</li>
        <li>نسخ المفتاح (كيبان بحال <span class="kbd">AIza…</span> ولا <span class="kbd">AQ.Ab8…</span>)</li>
        <li>رجع هنا، لصقو فخانة المفتاح فالضبط، وكليك <b>جرب المفتاح</b>.</li>
      </ol>
      <button class="btn" data-go>فهمت، حل الضبط</button>
    `);
    d.querySelector('[data-x]').onclick = () => d.remove();
    d.querySelector('[data-go]').onclick = () => { d.remove(); openSettings(); };
  }

  /* ---------------- events + router ---------------- */
  app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-open],[data-new],[data-settings],[data-home],[data-del],[data-speak],[data-copy],[data-setup],[data-retry]');
    if (!t) return;
    if (t.hasAttribute('data-retry')) { retryNow(); return; }
    if (t.dataset.open) { state.current = getCase(t.dataset.open); renderCase(); }
    else if (t.dataset.new !== undefined && t.hasAttribute('data-new')) { state.current = newCase(); renderCase(); }
    else if (t.hasAttribute('data-settings')) openSettings();
    else if (t.hasAttribute('data-setup')) openSetup();
    else if (t.hasAttribute('data-home')) renderHome();
    else if (t.hasAttribute('data-del')) {
      if (confirm('تحذف هاد القضية؟')) {
        state.cases = state.cases.filter((c) => c.id !== state.current.id);
        saveCases(); renderHome();
      }
    } else if (t.dataset.speak) {
      const m = state.current.messages.find((x) => x.id === t.dataset.speak);
      if (m) speak(m.obj);
    } else if (t.dataset.copy) {
      const m = state.current.messages.find((x) => x.id === t.dataset.copy);
      if (m && m.obj) {
        const txt = 'شنو واقع: ' + m.obj.diagnosis + '\n\nشنو دير:\n' + (m.obj.plan || []).map((p, i) => (i + 1) + '. ' + p).join('\n');
        navigator.clipboard.writeText(txt).then(() => toast('تنسخ')).catch(() => toast('ما قدرتش ننسخ'));
      }
    }
  });

  function render() { if (state.current) renderCase(true); else renderHome(); }
  window.RP_UI = { render, renderHome, renderCase, toast };

  // boot
  window.addEventListener('online', () => {
    render();
    if (state.current) { processQueued(state.current); }
    toast('الإنترنت رجع.', 2500);
  });
  window.addEventListener('offline', () => { render(); });
  if ('speechSynthesis' in window) { try { window.speechSynthesis.getVoices(); } catch (e) {} }
  renderHome();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
