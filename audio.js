/* audio.js — recording, decoding, chunking, transcription helpers */
(function () {
  const SR = 16000;

  function pickMime() {
    const c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const m of c) {
      try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) {}
    }
    return '';
  }

  const Rec = {
    mr: null, chunks: [], started: 0, stream: null, timer: null, mime: '',
    async start(onTick) {
      this.mime = pickMime();
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
      });
      const opts = this.mime ? { mimeType: this.mime, audioBitsPerSecond: 32000 } : {};
      this.mr = new MediaRecorder(this.stream, opts);
      this.chunks = [];
      this.mr.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.mr.start(1000);
      this.started = Date.now();
      if (onTick) this.timer = setInterval(() => onTick(this.seconds()), 250);
      return true;
    },
    seconds() { return this.started ? (Date.now() - this.started) / 1000 : 0; },
    stop() {
      return new Promise((resolve) => {
        if (!this.mr) return resolve(null);
        clearInterval(this.timer); this.timer = null;
        const secs = this.seconds();
        this.mr.onstop = () => {
          const blob = new Blob(this.chunks, { type: this.mime || 'audio/webm' });
          this.cleanup();
          resolve({ blob, seconds: secs });
        };
        try { this.mr.stop(); } catch (e) { this.cleanup(); resolve(null); }
      });
    },
    cancel() {
      try { if (this.mr && this.mr.state !== 'inactive') this.mr.stop(); } catch (e) {}
      this.cleanup();
    },
    cleanup() {
      clearInterval(this.timer); this.timer = null;
      if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
      this.mr = null; this.started = 0;
    }
  };

  async function decodeToMono(buf) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no_audio_context');
    const ac = new AC();
    let audioBuf;
    try {
      audioBuf = await ac.decodeAudioData(buf.slice(0));
    } finally {
      try { await ac.close(); } catch (e) {}
    }
    const dur = audioBuf.duration;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dur * SR)), SR);
    const src = off.createBufferSource();
    src.buffer = audioBuf;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  }

  function encodeWav(f32) {
    const len = f32.length;
    const ab = new ArrayBuffer(44 + len * 2);
    const v = new DataView(ab);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, len * 2, true);
    let o = 44;
    for (let i = 0; i < len; i++) {
      let s = f32[i];
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
    return new Uint8Array(ab);
  }

  function b64(u8) {
    let out = '';
    const CH = 0x8000;
    for (let i = 0; i < u8.length; i += CH) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    }
    return btoa(out);
  }

  function split(f32, seconds) {
    const n = Math.floor(SR * seconds);
    const out = [];
    for (let i = 0; i < f32.length; i += n) out.push(f32.subarray(i, Math.min(i + n, f32.length)));
    return out;
  }

  window.RPAudio = { Rec, decodeToMono, encodeWav, b64, split, SR };
})();
