// Sonido: efectos Web Audio + música (../subidos/musica.* o secuenciador propio).
export class Audio {
  constructor() { this.ctx = null; this.mudo = false; this.musica = null; this.seq = null; this.bioma = "bosque"; this.combate = false; }
  iniciar() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.maestro = this.ctx.createGain(); this.maestro.gain.value = this.mudo ? 0 : 0.8; this.maestro.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.6; this.sfx.connect(this.maestro);
    this.mus = this.ctx.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.maestro);
    // Reverberación simple
    this.eco = this.ctx.createDelay(); this.eco.delayTime.value = 0.28; const fb = this.ctx.createGain(); fb.gain.value = 0.3;
    this.eco.connect(fb); fb.connect(this.eco); this.eco.connect(this.mus);
    this.probarMusica(["../subidos/musica.mp3", "../subidos/musica.ogg", "../subidos/musica.wav"]);
  }
  probarMusica(lista) {
    if (!lista.length) { this.secuenciador(); return; }
    const a = new window.Audio(); a.loop = true; a.volume = 0.5; a.src = lista[0];
    a.addEventListener("canplaythrough", () => { if (this.musica) return; this.musica = a; a.muted = this.mudo; a.play().catch(() => {}); }, { once: true });
    a.addEventListener("error", () => this.probarMusica(lista.slice(1)), { once: true });
    a.load();
  }
  alternarMudo() {
    this.mudo = !this.mudo;
    if (this.maestro) this.maestro.gain.value = this.mudo ? 0 : 0.8;
    if (this.musica) this.musica.muted = this.mudo;
    return this.mudo;
  }
  tono(f, dur, { tipo = "sine", vol = 0.3, desliz = 0, ret = 0, destino } = {}) {
    if (!this.ctx) return; const t = this.ctx.currentTime + ret;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, t); if (desliz) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * desliz), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(destino || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  ruido(dur, { vol = 0.3, filtro = 1200, q = 1, ret = 0 } = {}) {
    if (!this.ctx) return; const t = this.ctx.currentTime + ret;
    const b = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * dur), this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = b; f.type = "bandpass"; f.frequency.value = filtro; f.Q.value = q; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t);
  }
  paso(suelo) { const f = { arena: 500, barro: 300, agua: 900, roca: 1800 }[suelo] || 800; this.ruido(0.08, { vol: 0.12, filtro: f, q: 2 }); }
  golpe() { this.ruido(0.15, { vol: 0.35, filtro: 2500, q: 0.8 }); this.tono(300, 0.12, { tipo: "triangle", vol: 0.15, desliz: 0.5 }); }
  impacto() { this.ruido(0.12, { vol: 0.5, filtro: 700 }); this.tono(140, 0.15, { tipo: "square", vol: 0.15, desliz: 0.4 }); }
  dano() { this.tono(220, 0.25, { tipo: "sawtooth", vol: 0.18, desliz: 0.5 }); }
  esquiva() { this.ruido(0.25, { vol: 0.2, filtro: 3000, q: 0.5 }); }
  recoger() { this.tono(660, 0.12, { tipo: "triangle", vol: 0.2 }); this.tono(990, 0.18, { tipo: "triangle", vol: 0.2, ret: 0.07 }); }
  fabricar() { [523, 659, 784, 1046].forEach((f, i) => this.tono(f, 0.2, { tipo: "triangle", vol: 0.18, ret: i * 0.06 })); this.ruido(0.1, { vol: 0.2, filtro: 4000 }); }
  nivel() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tono(f, 0.4, { tipo: "triangle", vol: 0.2, ret: i * 0.09 })); }
  descubrir() { [293, 440, 587, 698, 880].forEach((f, i) => this.tono(f, 0.9, { tipo: "sine", vol: 0.16, ret: i * 0.13, destino: this.eco })); }
  destello() { this.tono(660, 0.28, { tipo: "sine", vol: 0.22, desliz: 2.4 }); this.tono(1320, 0.22, { tipo: "triangle", vol: 0.12, desliz: 1.5, ret: 0.04 }); this.ruido(0.14, { vol: 0.2, filtro: 4200, q: 0.7 }); }
  latido(k = 0.5) { this.tono(520, 0.18, { tipo: "sine", vol: 0.05 + 0.07 * k, desliz: 0.8 }); this.tono(1040, 0.3, { tipo: "sine", vol: 0.03 + 0.04 * k, ret: 0.03, destino: this.eco }); }
  brujula() { this.tono(1760, 0.3, { vol: 0.07 }); this.tono(2637, 0.4, { vol: 0.05, ret: 0.05 }); }
  // La música se abre un instante (al descubrir un hito grande): acorde amplio y más volumen unos segundos
  abrir() {
    if (!this.ctx) return; const t = this.ctx.currentTime, g = this.mus.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.62, t + 0.4); g.setValueAtTime(0.62, t + 3.2); g.linearRampToValueAtTime(0.32, t + 6);
    if (this.musica) { const a = this.musica; a.volume = 0.85; setTimeout(() => { a.volume = 0.5; }, 5000); }
    [146.8, 220, 293.7, 370, 440, 587.3].forEach((f, i) => this.tono(f, 3.6, { tipo: i % 2 ? "triangle" : "sine", vol: 0.09, ret: i * 0.09, destino: this.eco }));
    this.aperturas = (this.aperturas || 0) + 1;
  }
  menu() { this.tono(880, 0.06, { tipo: "triangle", vol: 0.12 }); }
  // Música propia: re dórico, pad + arpa + flauta; cambia por bioma y en combate
  secuenciador() {
    if (this.seq) return; const ctx = this.ctx;
    const escala = [0, 2, 3, 5, 7, 9, 10]; const base = { bosque: 50, desierto: 52, pantano: 48, mar: 45 };
    const acordes = [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]];
    const n2f = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const nota = (grado, oct) => { const b = base[this.bioma] || 50; return b + escala[((grado % 7) + 7) % 7] + 12 * (oct + Math.floor(grado / 7)); };
    let paso = 0; const dur = 0.42;
    let siguiente = ctx.currentTime + 0.1;
    const melodia = [4, null, 5, 4, 2, null, 1, 2, 0, null, null, 2, 4, 5, 7, null];
    const tick = () => {
      while (siguiente < ctx.currentTime + 0.3) {
        const t = siguiente - ctx.currentTime, compas = Math.floor(paso / 8) % 4, ac = acordes[compas];
        if (paso % 8 === 0) ac.forEach(g => this.tono(n2f(nota(g, 0)), dur * 8, { tipo: "sine", vol: 0.05, ret: t, destino: this.mus }));
        if (paso % 8 === 0) this.tono(n2f(nota(ac[0], -1)), dur * 4, { tipo: "triangle", vol: 0.08, ret: t, destino: this.mus });
        const arp = ac[[0, 1, 2, 1][paso % 4]];
        this.tono(n2f(nota(arp, 1)), 0.5, { tipo: "triangle", vol: this.combate ? 0.06 : 0.04, ret: t, destino: this.eco });
        const m = melodia[paso % 16];
        if (m !== null && Math.floor(paso / 16) % 2 === 1) this.tono(n2f(nota(m, 1)), dur * 1.8, { tipo: "sine", vol: 0.06, ret: t, destino: this.eco });
        if (this.combate && paso % 2 === 0) this.ruido(0.1, { vol: 0.1, filtro: 120, ret: t });
        paso++; siguiente += this.combate ? dur * 0.7 : dur;
      }
    };
    this.seq = setInterval(tick, 80);
  }
}
