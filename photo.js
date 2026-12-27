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

  const toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; };
  const ROUGE = 1, BLEU = 2, JAUNE = 3, AUTRE = 4;

  // Angle de la page : celui où les lignes de texte se détachent le mieux
  function pente(im, L, H) {
    const k = 700 / Math.max(L, H), l = Math.round(L * k), h = Math.round(H * k), x = toile(l, h).getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, l, h); const p = x.getImageData(0, 0, l, h).data, pts = [];
    const v = (u, y) => p[(y * l + u) * 4 + 1];
    for (let y = 4; y < h - 4; y++) for (let u = 4; u < l - 4; u++) if (v(u, y) < .8 * Math.max(v(u, y - 4), v(u, y + 4))) pts.push(u - l / 2, y - h / 2);
    let mieux = -1, angle = 0;
    for (let a = -6; a <= 6; a += .25) {
      const t = Math.tan(a * Math.PI / 180), r = new Uint32Array(h * 2); let n = 0;
      for (let i = 0; i < pts.length; i += 2) r[Math.round(pts[i + 1] - pts[i] * t + h)]++;
      for (let i = 1; i < r.length; i++) n += (r[i] - r[i - 1]) ** 2;
      if (n > mieux) { mieux = n; angle = a; }
    }
    return angle * Math.PI / 180;
  }

  /* Redresse la page, repère les encres de couleur, puis rend une image grise pour la lecture.
     Le papier de chaque endroit sert de blanc : ombres, page jaunie et lumière chaude s'effacent. */
  async function preparer(fichier) {
    const im = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2400 / Math.max(im.width, im.height)), L = Math.round(im.width * k), H = Math.round(im.height * k);
    const c = toile(L, H), x = c.getContext('2d', { willReadFrequently: true }), a = pente(im, im.width, im.height);
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, H); x.filter = 'blur(.8px)';
    x.translate(L / 2, H / 2); x.rotate(-a); x.drawImage(im, -L / 2, -H / 2, L, H); im.close?.();
    const d = x.getImageData(0, 0, L, H), p = d.data;
    // Papier : valeur claire (90e centile) autour de chaque case, pour le rouge, le vert et le bleu
    const papier = (N, R) => {
      const gl = Math.ceil(L / N) + 1, gh = Math.ceil(H / N) + 1, f = new Float32Array(gl * gh * 3), pas = Math.max(2, N >> 4);
      for (let b = 0; b < gh; b++) for (let e = 0; e < gl; e++) {
        const h = [0, 1, 2].map(() => new Uint32Array(256)); let n = 0;
        for (let y = Math.max(0, b * N - R); y < Math.min(H, b * N + R); y += pas) for (let u = Math.max(0, e * N - R); u < Math.min(L, e * N + R); u += pas) { const o = (y * L + u) * 4; h[0][p[o]]++; h[1][p[o + 1]]++; h[2][p[o + 2]]++; n++; }
        for (let q = 0; q < 3; q++) { let s = 0, v = 255; while (v > 0 && (s += h[q][v]) < n * .1) v--; f[(b * gl + e) * 3 + q] = Math.max(40, v); }
      }
      return { N, gl, f };
    };
    const pres = papier(24, 24), large = papier(120, 200), blanc = [0, 0, 0];
    // Teinte moyenne du papier : un grand aplat de fluo ne doit pas passer pour du papier
    const med = q => { const v = []; for (let i = 0; i < large.f.length; i += 3) v.push(large.f[i + q] / Math.max(large.f[i], large.f[i + 1], large.f[i + 2])); return v.sort((m, n) => m - n)[v.length >> 1]; };
    const T = [med(0), med(1), med(2)];
    for (let i = 0; i < large.f.length; i += 3) { const m = Math.max(large.f[i], large.f[i + 1], large.f[i + 2]); for (let q = 0; q < 3; q++) large.f[i + q] = m * Math.min(T[q] * 1.08, Math.max(T[q] * .92, large.f[i + q] / m)); }
    const lit = (g, u, y) => { const fx = u / g.N, fy = y / g.N, e = fx | 0, b = fy | 0, tx = fx - e, ty = fy - b, i = (b * g.gl + e) * 3, j = i + g.gl * 3; for (let q = 0; q < 3; q++) blanc[q] = (g.f[i + q] * (1 - tx) + g.f[i + 3 + q] * tx) * (1 - ty) + (g.f[j + q] * (1 - tx) + g.f[j + 3 + q] * tx) * ty; };
    const l2 = L >> 1, h2 = H >> 1, votes = new Uint8Array(l2 * h2 * 5);
    for (let y = 0; y < H; y++) for (let u = 0; u < L; u++) {
      const o = (y * L + u) * 4, r0 = p[o], v0 = p[o + 1], b0 = p[o + 2];
      lit(large, u, y); const r = r0 / blanc[0], v = v0 / blanc[1], b = b0 / blanc[2], M = Math.max(r, v, b), m = Math.min(r, v, b), sat = (M - m) / M;
      let t = 0;
      if (M > .38 && sat > .18) {
        const e = M - m, q = M === r ? 60 * ((v - b) / e) : M === v ? 120 + 60 * ((b - r) / e) : 240 + 60 * ((r - v) / e), teinte = (q + 360) % 360;
        if (teinte < 33 || teinte > 305) { if (sat > .28) t = ROUGE; } else if (teinte < 78) { if (sat > .24 && M > .6) t = JAUNE; }
        else if (teinte > 165 && teinte < 262) t = BLEU; else if (sat > .3) t = AUTRE;
        const y2 = y >> 1, u2 = u >> 1; if (t && y2 < h2 && u2 < l2) votes[(y2 * l2 + u2) * 5 + t]++;
      }
      let g;
      if (t) g = sat > .55 && M > .65 ? 1 : M; // l'encre de couleur s'efface, le texte noir dessous reste
      else { lit(pres, u, y); g = (r0 * 77 + v0 * 150 + b0 * 29) / (blanc[0] * 77 + blanc[1] * 150 + blanc[2] * 29); }
      p[o] = p[o + 1] = p[o + 2] = Math.max(0, Math.min(255, (g - .35) * 510));
    }
    x.putImageData(d, 0, 0);
    // Carte des couleurs à demi-échelle ; les franges d'un pixel au bord des lettres ne font pas trois votes sur quatre
    const carte = new Uint8Array(l2 * h2);
    for (let i = 0; i < carte.length; i++) for (let t = 1; t < 4; t++) if (votes[i * 5 + t] >= 3) carte[i] = t;
    return { image: c, carte, l: l2, h: h2 };
  }

  // Taches d'une couleur, avec leur cadre ; les poussières sont effacées de la carte
  function taches({ carte, l, h }, t) {
    const vu = new Uint8Array(carte.length), out = [], pile = [];
    for (let d = 0; d < carte.length; d++) {
      if (carte[d] !== t || vu[d]) continue;
      const s = { x0: l, y0: h, x1: 0, y1: 0, pts: [] }; vu[d] = 1; pile.push(d);
      while (pile.length) {
        const i = pile.pop(), u = i % l, y = (i / l) | 0; s.pts.push(i);
        s.x0 = Math.min(s.x0, u); s.x1 = Math.max(s.x1, u); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
        for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++) for (let a = Math.max(0, u - 2); a <= Math.min(l - 1, u + 2); a++) { const j = b * l + a; if (carte[j] === t && !vu[j]) { vu[j] = 1; pile.push(j); } }
      }
      if (s.pts.length < 40 || Math.max(s.x1 - s.x0, s.y1 - s.y0) < 12) for (const i of s.pts) carte[i] = 0; else out.push(s);
    }
    return out;
  }

  /* Grands tracés rouges : ce qu'un cadre entoure, ou le rectangle d'une croix ou d'une diagonale.
     hl : hauteur d'une ligne de texte sur la carte */
  function passages(m, hl) {
    const { l, h } = m, coupe = new Uint8Array(l * h);
    for (const s of taches(m, ROUGE)) {
      const w = s.x1 - s.x0 + 1, v = s.y1 - s.y0 + 1;
      if (v < 1.8 * hl || w < 2 * hl) continue;
      // Cadre : ce que l'extérieur n'atteint pas, petits trous du trait bouchés
      const G = 3, a = w + 2 * G + 2, b = v + 2 * G + 2, mur = new Uint8Array(a * b), pile = [0];
      for (const i of s.pts) { const u = i % l - s.x0 + G + 1, y = ((i / l) | 0) - s.y0 + G + 1; for (let q = -G; q <= G; q++) for (let r = -G; r <= G; r++) mur[(y + q) * a + u + r] = 1; }
      mur[0] = 2;
      while (pile.length) { const i = pile.pop(), u = i % a, y = (i / a) | 0; for (const j of [u > 0 && i - 1, u < a - 1 && i + 1, y > 0 && i - a, y < b - 1 && i + a]) if (j !== false && !mur[j]) { mur[j] = 2; pile.push(j); } }
      let dedans = 0; for (let i = 0; i < mur.length; i++) if (!mur[i]) dedans++;
      const cadre = dedans > .35 * w * v;
      if (!cadre) {
        // Peu d'encre pour la surface : croix, diagonale ou cadre resté ouvert. Sinon ce sont des lignes barrées, jugées mot à mot
        let maigres = 0; const bandes = Math.max(1, Math.round(v / hl)), vus = Array.from({ length: bandes }, () => new Uint8Array(w));
        for (const i of s.pts) vus[Math.min(bandes - 1, ((((i / l) | 0) - s.y0) * bandes / v) | 0)][i % l - s.x0] = 1;
        for (const q of vus) if (q.reduce((n, z) => n + z, 0) < .5 * w) maigres++;
        if (maigres < .6 * bandes) continue;
      }
      for (let y = 0; y < v; y++) for (let u = 0; u < w; u++) if (!cadre || !mur[(y + G + 1) * a + u + G + 1]) coupe[(y + s.y0) * l + u + s.x0] = 1;
      for (const i of s.pts) m.carte[i] = 0; // son trait ne barre ni ne souligne les lignes voisines
    }
    return coupe;
  }

  // Part de la largeur d'un mot touchée par une couleur : surligné, souligné, entouré ou barré
  function part({ carte, l, h }, t, b, hl) {
    const yc = (b.y0 + b.y1) / 4, y0 = Math.max(0, Math.round(Math.min(b.y0 / 2, yc - hl * .3))), y1 = Math.min(h - 1, Math.round(Math.max(b.y1 / 2 + hl * .35, yc + hl * .5)));
    let n = 0, x0 = b.x0 >> 1, x1 = Math.min(l - 1, b.x1 >> 1);
    for (let u = x0; u <= x1; u++) for (let y = y0; y <= y1; y++) if (carte[y * l + u] === t) { n++; break; }
    return n / Math.max(1, x1 - x0 + 1);
  }

  // Poussières lues en marge : signes isolés avant le premier mot ou après le dernier
  const marges = (l, guillemets) => l.replace(guillemets ? /^[^\p{L}\d«"(\[?!:;]+/u : /^[^\p{L}\d"(\[?!:;]+/u, '').replace(/([.!?…»)])\s+\S$/u, (m, a) => /[!?»:;)]$/.test(m) ? m : a);
  const propre = l => l.replace(/[|¦]/g, ' ').replace(/[“”]/g, '"').replace(/’|‘/g, "'").replace(/\s+/g, ' ').trim();
  const vide = l => !l || /^[\W\d_]*$/.test(l) || /^\W*\d{1,4}\W*$/.test(l);

  return {
    preparer, taches, passages,
    /* Rend les lignes de la page, sans ce qui est en rouge : {texte, nom, moi}
       nom : début de ligne marqué en bleu ou en jaune ; moi : en jaune */
    async lire(fichier, avance) {
      const w = await ouvrir(), m = await preparer(fichier); suivi = avance;
      try {
        const { data } = await w.recognize(m.image, {}, { text: true, blocks: true });
        const L = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.words.length);
        const hs = L.map(l => l.bbox.y1 - l.bbox.y0).sort((a, b) => a - b), hl = (hs[hs.length >> 1] || 40) / 2;
        const coupe = passages(m, hl); taches(m, BLEU); taches(m, JAUNE);
        const guil = (data.text || '').includes('»'), lignes = []; let rouges = 0, avant = false;
        for (const l of L) {
          // Ombre ou bord de table pris pour une ligne : que des bouts de mots, sans ponctuation
          if (l.words.every(b => b.text.replace(/[^\p{L}\d]/gu, '').length < 3) && !l.words.some(b => /[.!?…:]$/.test(b.text) && b.confidence > 80)) continue;
          // Bruit : signe douteux, ou bout de mot que le moteur ne croit pas lui-même
          const mots = l.words.filter(b => /[\p{L}\d]/u.test(b.text) ? b.confidence > 15 || b.text.length > 3 : b.confidence > 60).map(b => {
            const q = b.bbox, c = coupe[Math.min(m.h - 1, (q.y0 + q.y1) >> 2) * m.l + Math.min(m.l - 1, (q.x0 + q.x1) >> 2)] || part(m, ROUGE, q, hl) >= .5;
            const j = part(m, JAUNE, q, hl), e = part(m, BLEU, q, hl);
            return { t: b.text, c: c ? ROUGE : Math.max(j, e) < .5 ? 0 : j >= e ? JAUNE : BLEU };
          });
          for (const b of mots) { if (b.c === ROUGE && !avant && /\p{L}/u.test(b.t)) rouges++; if (/\p{L}/u.test(b.t)) avant = b.c === ROUGE; }
          const reste = mots.filter(b => b.c !== ROUGE); let i = 0;
          while (i < reste.length && !reste[i].c && !/[\p{L}\d]/u.test(reste[i].t)) i++;       // poussières de marge
          let f = i; while (f < reste.length && (reste[f].c === BLEU || reste[f].c === JAUNE)) f++;
          const lettres = reste.slice(i, f).filter(b => /\p{L}/u.test(b.t));
          let nom = propre(lettres.map(b => b.t).join(' ')).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
          let texte = propre((nom ? reste.slice(f) : reste).map(b => b.t).join(' '));
          if (nom) { const p = reste.slice(i, f).at(-1).t.match(/[.:,;—–-]+$/)?.[0]; if (p) texte = p + ' ' + texte; }
          else { texte = marges(texte, guil); if (vide(texte)) continue; }
          lignes.push(nom ? { texte, nom, moi: lettres.filter(b => b.c === JAUNE).length * 2 >= lettres.length } : { texte });
        }
        if (lignes[0]) lignes[0].haut = true;
        return { lignes, rouges };
      } finally { suivi = null; m.image.width = 0; }
    },
    async fermer() { const m = moteur; moteur = null; try { await (await m)?.terminate(); } catch {} },
  };
})();
