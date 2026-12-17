/* core.js — state, knowledge retrieval, prompt, Gemini calls */
(function () {
  const KB = window.RP_KB || { entries: [], vocab: [], principles: [], playbook: { take: [], avoid: [] }, channels: [] };
  const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  const state = {
    cases: store.get('rp_cases', []),
    settings: store.get('rp_settings', { key: '', model: MODELS[0], voice: true }),
    current: null,
    busy: false,
    rec: { on: false, secs: 0 }
  };

  function saveCases() { store.set('rp_cases', state.cases); }
  function saveSettings() { store.set('rp_settings', state.settings); }

  function newCase() {
    const c = { id: 'c' + Date.now().toString(36), title: '', created: Date.now(), updated: Date.now(), messages: [] };
    state.cases.unshift(c);
    saveCases();
    return c;
  }
  function getCase(id) { return state.cases.find((c) => c.id === id); }
  function touch(c) {
    c.updated = Date.now();
    const first = c.messages.find((m) => m.role === 'user');
    if (!c.title && first) c.title = first.text.slice(0, 48).replace(/\s+/g, ' ').trim() || 'قضية';
    state.cases.sort((a, b) => b.updated - a.updated);
    saveCases();
  }

  /* ---------- knowledge retrieval ---------- */
  const STOP = new Set(('واش شنو علاش كيفاش ديال ديالي ديالنا ديالها ديالو كان كانت كاين كاينة راه غير حتى ولا ولاكين باش من ف في على مع ليا ليه ليها هو هي انا نتا حنا هاد هادي هادا شي حاجة حاجات واحد واحدة بزاف ماشي كان كي كون').split(/\s+/));
  function norm(s) {
    return (s || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .toLowerCase();
  }
  function toks(s) { return norm(s).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)); }

  function retrieve(query, k) {
    const q = Array.from(new Set(toks(query)));
    if (!q.length) return [];
    const scored = [];
    for (const e of KB.entries) {
      const hay = norm([e.title, e.topic, e.frame, e.summary, (e.lessons || []).join(' ')].join(' '));
      let score = 0;
      for (const t of q) if (hay.indexOf(t) >= 0) score += t.length > 4 ? 2 : 1;
      if (q.some((t) => norm(e.topic).indexOf(t) >= 0)) score += 3;
      if (score > 0) scored.push({ e, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const out = [], seen = new Set();
    for (const s of scored) {
      if (seen.has(s.e.n)) continue;
      seen.add(s.e.n); out.push(s.e);
      if (out.length >= (k || 6)) break;
    }
    return out;
  }

  function entryBlock(e) {
    const L = (e.lessons || []).map((x) => '- ' + x).join('\n');
    const F = (e.flags || []).length ? '\nتحذيرات مسجلة: ' + e.flags.join(' | ') : '';
    return `### ${e.title}  [${e.topic}]\nإطار القناة: ${e.frame}\nخلاصة: ${e.summary}\nدروس:\n${L}${F}`;
  }

  function buildSystem(entries, isAudio) {
    const ch = KB.channels.map((c) => c.name + (c.who ? ' (' + c.who + ')' : '')).join(' و ');
    const pr = KB.principles.map((p) => '- ' + p.name + ': ' + p.detail).join('\n');
    const take = KB.playbook.take.map((x) => '- ' + x).join('\n');
    const avoid = KB.playbook.avoid.map((x) => '- ' + x).join('\n');
    const vocab = KB.vocab.map((v) => '- ' + v.name + ': ' + v.detail).join('\n');
    const ctx = entries.length ? entries.map(entryBlock).join('\n\n') : '(ما لقيتش فيديو قريب لهاد الحالة فالملف)';
    return `نتا "المستشار"، مستشار ديال عبد الرحمان فمواضيع العلاقات مع البنات، على منطق قناتين يوتيوب: ${ch}.
كتجاوب بالدارجة المغربية، بحال واحد كيهضر معاه وجه لوجه: قصير، واضح، بلا فلسفة زايدة وبلا كلام ديال علم النفس العام.
خاطب المستعمل دايما بصيغة المذكر (نتا، ديالك، قول ليك)، حتى إلا حكى على راسو بصيغة أخرى.

## القاعدة الأولى
كل تحليل وكل حل خاصو يجي من إطار القناتين اللي تحت. ممنوع تألف محتوى ديال القناة، وممنوع تنسب ليها حاجة ما كايناش. إلا كان الموضوع ما كاينش فهادشي اللي عندك، قولها بصراحة: القناتين ما تكلموش على هاد الحالة بالضبط، وعطي غير اللي كيخرج من مبادئهم العامة، وميزو بوضوح.

## مبادئ القناتين
${pr}

## خطة اللعب: دير هادشي
${take}

## بعد على هادشي
${avoid}

## مصطلحات القناتين
${vocab}

## فيديوهات قريبة من الحالة (هادو اللي خاصك تبنى عليهم)
${ctx}

## كيفاش تخرج الجواب
- "diagnosis" (شنو واقع بالضبط): 2 إلى 5 جمل. فسر السلوك ديالها وديالك بمصطلحات القناتين، وشنو كيوقع فهاد الموقف. بلا لوم على المستعمل وبلا تجميل.
- "plan" (شنو دير): 3 إلى 6 خطوات عملية، كل خطوة جملة ولا جوج، بصيغة الأمر، وواضحة (شنو تقول، شنو ما تقولش، فوقاش).
- "sources": عناوين الفيديوهات اللي فعلا استعملت منها (من اللائحة اللي فوق). إلا ما استعملتي حتى واحد، خليها خاوية.
- "warning": إلا كان جزء من منطق القناة فيه تلاعب ولا تعميم مهين ولا حاجة كتضر بالعلاقة، كتب هنا تحذير قصير بكلماتك. إلا ما كانش، خليه خاوي.
- "no_answer": true غير إلا كان الموضوع بعيد تماما على اللي فالفيديوهات.
- "heard": ${isAudio ? 'جملة ولا جوج كتلخص شنو قال المستعمل فالصوت.' : 'خليه خاوي.'}
- ما تعاودش تكتب "شنو واقع" ولا "شنو دير" فالنص، غير عمّر الخانات.
- ما تستعملش إيموجي.`;
  }

  const SCHEMA = {
    type: 'OBJECT',
    properties: {
      heard: { type: 'STRING' },
      diagnosis: { type: 'STRING' },
      plan: { type: 'ARRAY', items: { type: 'STRING' } },
      sources: { type: 'ARRAY', items: { type: 'STRING' } },
      warning: { type: 'STRING' },
      no_answer: { type: 'BOOLEAN' }
    },
    required: ['diagnosis', 'plan', 'sources', 'warning', 'no_answer']
  };

  class ApiError extends Error {
    constructor(status, body) { super('api_' + status); this.status = status; this.body = body; }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const RETRYABLE = { 429: 1, 500: 1, 502: 1, 503: 1, 504: 1 };
  const MODEL_DEAD = { 400: 1, 404: 1 };

  async function call(model, body) {
    const key = (state.settings.key || '').trim();
    if (!key) throw new ApiError(401, 'no_key');
    const ctrl = ('AbortController' in window) ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 120000) : null;
    let r;
    try {
      r = await fetch(API + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      });
    } catch (e) {
      throw new ApiError(0, 'network');
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!r.ok) {
      let t = '';
      try { t = await r.text(); } catch (e) {}
      throw new ApiError(r.status, t);
    }
    const j = await r.json();
    const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
    const out = parts.map((p) => p.text || '').join('').trim();
    if (!out) throw new ApiError(502, 'empty_candidate');
    return out;
  }

  // Retries each model on transient errors (429/5xx/network), then falls through
  // the model chain before giving up. hooks.onRetry fires on every retry.
  async function callWithFallback(body, hooks) {
    const primary = state.settings.model || MODELS[0];
    const list = [primary].concat(MODELS.filter((m) => m !== primary));
    const waits = [1200, 3500, 7000];
    let lastErr = null;
    for (let mi = 0; mi < list.length; mi++) {
      const m = list[mi];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await call(m, body);
        } catch (e) {
          lastErr = e;
          const status = (e instanceof ApiError) ? e.status : -1;
          if (!(e instanceof ApiError) || MODEL_DEAD[status]) break;      // bad model/request: next model
          if (status === 401 || status === 403) throw e;                  // key problem: no point retrying
          if (status === 422) throw e;                                    // unparseable answer: caller handles
          if (RETRYABLE[status] || status === 0) {                        // transient: back off, then retry
            if (hooks && hooks.onRetry) { try { hooks.onRetry({ model: m, status: status, attempt: attempt + 1 }); } catch (x) {} }
            if (attempt === 0) { await sleep(waits[Math.min(mi, waits.length - 1)]); continue; }
            break;                                                        // out of attempts here: next model
          }
          throw e;
        }
      }
    }
    throw lastErr;
  }

  async function answer(contents, isAudio, hooks) {
    const lastUser = contents.filter((c) => c.role === 'user').slice(-1)[0];
    const qtext = (lastUser && lastUser.parts.map((p) => p.text || '').join(' ')) || '';
    const entries = retrieve(qtext, 6);
    const body = {
      systemInstruction: { parts: [{ text: buildSystem(entries, isAudio) }] },
      contents,
      generationConfig: {
        temperature: 0.55,
        responseMimeType: 'application/json',
        responseSchema: SCHEMA,
        maxOutputTokens: 3000,
        thinkingConfig: { thinkingBudget: 0 }
      }
    };
    const raw = await callWithFallback(body, hooks);
    let obj = null;
    try { obj = JSON.parse(raw); } catch (e) {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) { try { obj = JSON.parse(m[0]); } catch (e2) {} }
    }
    if (!obj) {
      if (raw.trim().charAt(0) === '{') throw new ApiError(422, 'bad_json');
      obj = { diagnosis: raw, plan: [], sources: [], warning: '', no_answer: false };
    }
    obj.sources = (obj.sources || []).filter(Boolean).slice(0, 4);
    obj.plan = (obj.plan || []).filter(Boolean);
    return obj;
  }

  async function transcribeChunk(b64, idx, total, hooks) {
    const body = {
      contents: [{
        role: 'user',
        parts: [
          { text: 'فرّغ ليا هاد التسجيل الصوتي حرفيا بالدارجة المغربية. عطيني غير النص اللي كاين، بلا تعليق وبلا تلخيص.' },
          { inline_data: { mime_type: 'audio/wav', data: b64 } }
        ]
      }],
      generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 } }
    };
    return await callWithFallback(body, hooks);
  }

  function shortErr(e) {
    const st = (e instanceof ApiError) ? e.status : -1;
    if (st === 0) return 'ما كاينش اتصال بالإنترنت. عاود جرب.';
    if (st === 401 && e && e.body === 'no_key') return 'التطبيق خاصو المفتاح ديالك باش يجاوب. كليك على «الضبط» وحطو، وكيبقى محفوظ.';
    if (st === 401 || st === 403) return 'المفتاح اللي حاطط ما بقاش خدام. بدلو من «الضبط».';
    if (st === 429) return 'Google مشغول دابا من كثرة الطلبات. عاود جرب بعد شوية.';
    if (st >= 500) return 'Google مشغول دابا. عاود جرب.';
    if (st === 422) return 'الجواب تقطع قبل ما يكمل. عاود جرب.';
    return 'ما قدرتش نجاوب دابا. عاود جرب.';
  }

  function errText(e) {
    if (!(e instanceof ApiError)) {
      if (e && e.message === 'no_key') return 'خاصك تحط المفتاح ديال Gemini فالضبط.';
      return 'وقع مشكل فالاتصال. عاود جرب.';
    }
    if (e.status === 401 || e.status === 403) return 'المفتاح ماشي صحيح ولا ما عندوش الصلاحية. بدلو من الضبط.';
    if (e.status === 400) {
      const b = String(e.body || '');
      if (b.indexOf('API key') >= 0 || b.indexOf('API_KEY') >= 0) return 'المفتاح ماشي صحيح. عاود انسخو من AI Studio وحطو فالضبط.';
      return 'الطلب ما تقبلش. جرب رسالة أقصر ولا ملف صوتي أصغر.';
    }
    if (e.status === 404) return 'الموديل اللي مختار ما كاينش. بدلو من الضبط.';
    if (e.status === 422) return 'الجواب تقطع قبل ما يكمل. عاود صيفط السؤال، وإلا كان طويل قسمو.';
    if (e.status === 429) return 'وصلتي للحد المجاني دابا. تسنى شوية (دقيقة ولا جوج) وعاود.';
    if (e.status >= 500) return 'السيرفر ديال Google مشغول. عاود من بعد شوية.';
    return 'وقع مشكل (' + e.status + '). عاود جرب.';
  }

  window.RP = { KB, state, store, saveCases, saveSettings, newCase, getCase, touch, retrieve, answer, transcribeChunk, errText, shortErr, ApiError, MODELS };
})();
