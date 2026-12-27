/* Comparaison mot à mot entre la réplique écrite et ce que le micro a entendu.
   Fonctions pures, sans page : testables à part. */
const Texte = (() => {
  // Texte réellement dit : sans les indications entre parenthèses ou crochets
  const dit = t => t.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

  function mots(t) {
    return (dit(t).normalize('NFC').replace(/[’‘ʼ]/g, "'").match(/[\p{L}\p{N}]+'?/gu) || []);
  }

  // Clé sonore approximative : « vers », « vert » et « verre » donnent la même
  function son(mot) {
    let m = mot.toLowerCase().replace(/'/g, '').replace(/œu|œ/g, 'e').replace(/æ/g, 'e').replace(/ç/g, 'S');
    if (/^(est|es|et|ai|ait|aie|aies|aient|hais|eh|hé)$/.test(m)) return 'E';
    if (/^(eu|eut|eus|eût|hue)$/.test(m)) return 'u';
    if (/^(les|des|mes|tes|ses|ces)$/.test(m)) return (m[0] === 'c' ? 's' : m[0]) + 'E';
    m = m.replace(/(e[rz]|ée?s?)$/, m.length > 3 ? 'E' : '$1').replace(/[éèêë]/g, 'E')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/ph/g, 'f').replace(/sch|ch/g, 'C').replace(/gn/g, 'N').replace(/h/g, '')
      .replace(/e?au/g, 'o').replace(/ill(?=[aeiou])/g, 'Y').replace(/(ai|ei)(?![nm]([^aeiouynm]|$))/g, 'E')
      .replace(/ou/g, 'U').replace(/oin/g, 'w2').replace(/oi/g, 'wa').replace(/ien(?![aeiouynE])/g, 'i2')
      .replace(/(ai|ei|i|y|u)[nm](?![aeiouynmE])/g, '2').replace(/[ae][nm](?![aeiouynmE])/g, '1').replace(/o[nm](?![aeiouynmE])/g, '3')
      .replace(/qu|q/g, 'k').replace(/ge(?=[ao])/g, 'j').replace(/gu(?=[eiE])/g, 'G').replace(/g(?=[eiyE])/g, 'j').replace(/G/g, 'g')
      .replace(/sc(?=[eiyE])/g, 'S').replace(/c(?=[eiyE])/g, 'S').replace(/c/g, 'k')
      .replace(/ss/g, 'S').replace(/([aeiouyEU123])s(?=[aeiouyEU123])/g, '$1z').replace(/S/g, 's').replace(/y/g, 'i')
      .replace(/([a-zA-Z])\1/g, '$1');

    if (m.length > 2) m = m.replace(/[sxtdpz]+$/, '');
    if (m.length > 1) m = m.replace(/e$/, '');
    return m || mot[0].toLowerCase();
  }

  function ecart(a, b) {
    let l = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const n = [i];
      for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] !== b[j - 1]));
      l = n;
    }
    return l[b.length];
  }
  const loin = (a, b) => ecart(a, b) / Math.max(a.length, b.length, 1);

  function aligner(E, H) {
    const n = E.length, m = H.length, T = .8, C = [];
    const cout = (i, j) => E[i].s === H[j].s ? 0 : .45 + .9 * loin(E[i].s, H[j].s);
    for (let i = 0; i <= n; i++) { C[i] = [i * T]; for (let j = 1; j <= m; j++) C[i][j] = i ? Math.min(C[i - 1][j] + T, C[i][j - 1] + T, C[i - 1][j - 1] + cout(i - 1, j - 1)) : j * T; }
    const p = []; let i = n, j = m;
    while (i || j) {
      if (i && j && Math.abs(C[i][j] - C[i - 1][j - 1] - cout(i - 1, j - 1)) < 1e-9) p.push([E[--i], H[--j]]);
      else if (i && Math.abs(C[i][j] - C[i - 1][j] - T) < 1e-9) p.push([E[--i], null]);
      else p.push([null, H[--j]]);
    }
    return p.reverse();
  }

  /* Rend la liste des morceaux : {e: mot écrit, h: mot entendu, k}
     k = juste | oubli | ajout | autre (mot remplacé), et doute = à vérifier à l'oreille */
  function comparer(ecrit, entendu) {
    const f = t => mots(t).map(w => ({ w, s: son(w) }));
    const p = aligner(f(ecrit), f(entendu)), out = [];
    for (let i = 0; i < p.length;) {
      const [e, h] = p[i];
      if (e && h && e.s === h.s) { out.push({ e: e.w, h: h.w, k: 'juste' }); i++; continue; }
      let j = i; while (j < p.length && !(p[j][0] && p[j][1] && p[j][0].s === p[j][1].s)) j++;
      const bloc = p.slice(i, j), se = bloc.map(x => x[0]?.s || '').join(''), sh = bloc.map(x => x[1]?.s || '').join('');
      const pareil = se && se === sh;                    // même son, découpé autrement
      const voisin = se && sh && loin(se, sh) <= .34;    // à une lettre sonore près
      for (const [e, h] of bloc) {
        if (pareil) { if (e) out.push({ e: e.w, h: h?.w, k: 'juste' }); continue; }
        const k = e && h ? 'autre' : e ? 'oubli' : 'ajout';
        const doute = voisin || (e && h ? loin(e.s, h.s) <= .5 : (e || h).s.length <= 1);
        out.push({ e: e?.w, h: h?.w, k, doute });
      }
      i = j;
    }
    return out;
  }

  // Où en est le comédien : nombre de mots écrits déjà passés, et la fin est-elle dite ?
  function avancee(ecrit, entendu) {
    const f = t => mots(t).map(w => ({ w, s: son(w) })), E = f(ecrit), H = f(entendu);
    if (!H.length) return { pos: 0, part: 0, fin: false };
    const p = aligner(E, H); let pos = 0, n = 0, i = 0;
    for (const [e, h] of p) { if (e) i++; if (e && h && loin(e.s, h.s) <= .5) { pos = i; n++; } }
    const dernier = loin(E.at(-1).s, H.at(-1).s) <= .34;
    return { pos, part: n / E.length, fin: dernier && pos === E.length && n / E.length >= .5 };
  }

  const TRAIT = /^(vous|moi|toi|il|ils|elles?|on|nous|les?|la|lui|leur|ce|je|tu|y|en|ci|là|même|mêmes|t)(?![\p{L}])/u;
  // Recolle un mot coupé en fin de ligne
  const coller = (a, b) => /\p{L}[-¬‐]$/u.test(a) && /^\p{Ll}/u.test(b) ? (TRAIT.test(b) ? a.replace(/[¬‐]$/, '-') : a.slice(0, -1)) + b : (a + ' ' + b).trim();

  /* Découpage d'un texte en répliques. Une ligne est {texte, nom, moi, haut} :
     nom est le nom marqué en couleur au début de la ligne, moi dit qu'il est en jaune, haut qu'elle ouvre une page. */
  const NOM = "\\p{Lu}[\\p{Lu}\\p{M}\\d'’\\-. ]{1,38}?";
  // « NOM : réplique », « NOM. — réplique », « NOM, à part. réplique », NOM seul sur sa ligne, « Nom : réplique »
  const SUIVI = new RegExp(`^(${NOM})\\s*(\\([^)]*\\)|,\\s*[^:.—–]{1,60})?\\s*(?::|\\.?\\s*[—–-]|\\.)\\s*(.*)$`, 'u');
  const ISOLE = new RegExp(`^(${NOM})\\s*(\\([^)]*\\))?\\s*[.:]?$`, 'u'), MINUSCULE = /^(\p{Lu}[\p{L}'’\- ]{1,28}?)\s*:\s+(.+)$/u;
  const TITRE = /^(ACTE|SC[ÈE]NE)\b/i, CAPITALES = /^[^\p{Ll}!?…]*\p{Lu}{2}[^\p{Ll}!?…]*$/u;
  const jeu = t => t ? '(' + t.replace(/^[,(]\s*|\)$/g, '').trim() + ') ' : '';
  const cle = n => n.toLocaleUpperCase('fr').normalize('NFD').replace(/[^A-Z\d]/g, '');
  const proche = (a, b) => a === b || (Math.min(a.length, b.length) > 4 && a.replace(/\D/g, '') === b.replace(/\D/g, '') && loin(a, b) <= .2);

  // Début de réplique : {nom, texte, sur}, ou null. sur : nom marqué ou en capitales
  function ouverture(l) {
    const t = l.texte.trim(); let m;
    if (l.nom) {
      if (m = t.match(/^,\s*(\p{Ll}[^:.—–]{1,60})(?:[:.]\s*[—–-]?|[—–-])\s*(.*)$/u)) return { nom: l.nom, texte: jeu(m[1]) + m[2], sur: true };
      return { nom: l.nom, texte: t.replace(/^[\s.:,;—–-]+/, ''), sur: true };
    }
    if (TITRE.test(t)) return null;
    if (m = t.match(ISOLE)) return { nom: m[1].trim(), texte: jeu(m[2]), sur: true };
    if (m = t.match(SUIVI)) return { nom: m[1].trim(), texte: jeu(m[2]) + m[3], sur: true };
    if (m = t.match(MINUSCULE)) return { nom: m[1].trim(), texte: m[2], sur: false };
    return null;
  }

  /* Personnages possibles : {nom, vus, n, moi, sur}. vus : façons dont le nom a été lu.
     sur : à retenir d'office ; les autres sont seulement proposés */
  function personnages(lignes) {
    const couleur = lignes.some(l => l.nom), P = new Map();
    for (const l of lignes) {
      const o = ouverture(l); if (!o || !cle(o.nom)) continue;
      const k = cle(o.nom), p = P.get(k) || { nom: o.nom.toLocaleUpperCase('fr').replace(/[.\s]+$/, ''), vus: [k], n: 0, moi: 0, marques: 0, capitales: false };
      p.n++; if (l.nom) p.marques++; if (l.moi) p.moi++; p.capitales ||= o.sur; P.set(k, p);
    }
    // Une lettre mal lue ne crée pas un personnage : le nom rare rejoint le nom fréquent
    const tri = [...P.values()].sort((a, b) => b.n - a.n), out = [];
    for (const p of tri) {
      const q = out.find(q => p.n <= Math.max(1, q.n * .2) && q.n > p.n && proche(q.vus[0], p.vus[0]));
      if (q) { q.vus.push(...p.vus); q.n += p.n; q.moi += p.moi; q.marques += p.marques; } else out.push(p);
    }
    const net = out.some(p => p.capitales);
    return out.map(p => ({ nom: p.nom, vus: p.vus, n: p.n, moi: p.moi * 2 > p.marques, sur: couleur ? p.marques > 0 : p.capitales || !net }))
      .filter(p => p.sur || p.n > 1 || !couleur);
  }

  // Répliques, ouvertes seulement par les personnages validés
  function decouper(lignes, noms) {
    const couleur = lignes.some(l => l.nom), out = []; let role = null;
    const qui = n => { const k = cle(n); return (noms.find(p => p.vus.includes(k) || cle(p.nom) === k) || noms.find(p => p.vus.some(v => proche(v, k))))?.nom; };
    const poser = (role, text) => out.push({ role, text });
    for (const l of lignes) {
      const t = l.texte.trim(), o = ouverture(l), nom = o && qui(o.nom);
      if (nom) { role = nom; poser(nom, o.texte); continue; }
      if (!l.nom && !t) continue;
      if (l.haut && CAPITALES.test(t) && !TITRE.test(t)) continue;                       // titre courant en haut de page
      if (TITRE.test(t) || (o?.sur && !couleur) || (CAPITALES.test(t) && cle(t).length > 3)) { poser('', t); role = null; continue; }
      const texte = l.nom ? l.nom + ' ' + t : t;
      if (role) out.at(-1).text = coller(out.at(-1).text.trim(), texte); else poser('', texte);
    }
    return out.map(x => ({ ...x, text: x.text.trim() })).filter(x => x.text);
  }
  return { dit, mots, son, comparer, avancee, personnages, decouper };
})();
if (typeof module === 'object') module.exports = Texte;
