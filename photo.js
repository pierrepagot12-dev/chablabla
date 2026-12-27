/* Lecture des photos de pages sur le téléphone (Tesseract, Apache 2.0) : l'image n'est envoyée nulle part. */
const Photo = (() => {
  let moteur = null, suivi = null;
  const script = src => new Promise((ok, non) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); non(new Error('chargement')); }; document.head.append(s); });
  const ouvrir = () => moteur ||= (async () => {
    if (!window.Tesseract) await script('photo/tesseract.min.js');
    const ici = new URL('photo/', location.href).href;
    const w = await Tesseract.createWorker('fra', 1, { workerPath: ici + 'worker.min.js', corePath: ici, langPath: ici, workerBlobURL: false,
      logger: m => { if (m.status === 'recognizing text') suivi?.(m.progress); }, errorHandler() {} });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' });
    return w;
  })().catch(e => { moteur = null; throw e; });

  // Gris, puis division par l'éclairage local : efface les ombres et la page jaunie
  async function preparer(fichier) {
    const im = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2400 / Math.max(im.width, im.height)), L = Math.round(im.width * k), H = Math.round(im.height * k);
    const toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; };
    const c = toile(L, H), x = c.getContext('2d', { willReadFrequently: true }); x.filter = 'blur(.8px)'; x.drawImage(im, 0, 0, L, H); im.close?.();
    const d = x.getImageData(0, 0, L, H), p = d.data, N = 24, gl = Math.ceil(L / N) + 1, gh = Math.ceil(H / N) + 1;
    const g = new Uint8Array(L * H); for (let i = 0; i < g.length; i++) g[i] = (p[i * 4] * 77 + p[i * 4 + 1] * 150 + p[i * 4 + 2] * 29) >> 8;
    // fond : valeur claire (90e centile) de chaque case, puis moyenne avec les voisines
    const fond = new Float32Array(gl * gh);
    for (let b = 0; b < gh; b++) for (let a = 0; a < gl; a++) {
      const h = new Uint16Array(256); let n = 0;
      for (let y = Math.max(0, b * N - N); y < Math.min(H, b * N + N); y += 2) for (let u = Math.max(0, a * N - N); u < Math.min(L, a * N + N); u += 2) { h[g[y * L + u]]++; n++; }
      let s = 0, v = 255; while (v > 0 && (s += h[v]) < n * .1) v--; fond[b * gl + a] = Math.max(40, v);
    }
    for (let y = 0; y < H; y++) { const fy = y / N, b = fy | 0, ty = fy - b; for (let u = 0; u < L; u++) {
      const fx = u / N, a = fx | 0, tx = fx - a, q = b * gl + a;
      const f = (fond[q] * (1 - tx) + fond[q + 1] * tx) * (1 - ty) + (fond[q + gl] * (1 - tx) + fond[q + gl + 1] * tx) * ty;
      const v = Math.max(0, Math.min(255, (g[y * L + u] / f - .35) * 510)), o = (y * L + u) * 4; p[o] = p[o + 1] = p[o + 2] = v; } }
    x.putImageData(d, 0, 0); return c;
  }

  const TRAIT = /^(vous|moi|toi|il|ils|elles?|on|nous|les?|la|lui|leur|ce|je|tu|y|en|ci|là|même|mêmes|t)(?![\p{L}])/u;
  // Poussières lues en marge : signes isolés avant le premier mot ou après le dernier
  const marges = (l, guillemets) => l.replace(guillemets ? /^[^\p{L}\d«"(\[]+/u : /^[^\p{L}\d"(\[]+/u, '').replace(/([.!?…»)])\s+\S$/u, (m, a) => /[!?»:;)]$/.test(m) ? m : a);
  function nettoyer(t) {
    const g = t.includes('»');
    return t.replace(/[|¦]/g, ' ').replace(/[“”]/g, '"').replace(/’|‘/g, "'")
      .replace(/(\p{L})[-¬‐]\s*\n\s*(\p{Ll}[\p{L}]*)/gu, (_, a, b) => a + (TRAIT.test(b) ? '-' : '') + b)
      .split('\n').map(l => marges(l.trim(), g)).filter(l => l && !/^[\W\d_]*$/.test(l) && !/^\W*\d{1,4}\W*$/.test(l)).join('\n');
  }
  return {
    preparer, nettoyer,
    async lire(fichier, avance) {
      const w = await ouvrir(), c = await preparer(fichier); suivi = avance;
      try { return nettoyer((await w.recognize(c, { rotateAuto: true })).data.text); } finally { suivi = null; c.width = 0; }
    },
    async fermer() { const m = moteur; moteur = null; try { await (await m)?.terminate(); } catch {} },
  };
})();
