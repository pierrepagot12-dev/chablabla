/* Reconnaissance vocale sur le téléphone : aucun son ne quitte l'appareil.
   Moteur sherpa-onnx (Apache 2.0), modèle français Kroko-ASR de Banafo. */
// Le moteur a été compilé pour Node : on lui fournit les chemins de fichiers
self.cheminPosix = (() => {
  const normalize = p => {
    const abs = p[0] === '/', r = [];
    for (const x of p.split('/')) if (x === '..') r.pop(); else if (x && x !== '.') r.push(x);
    return (abs ? '/' : '') + r.join('/') || (abs ? '/' : '.');
  };
  const join = (...a) => normalize(a.filter(Boolean).join('/'));
  const resolve = (...a) => { let p = ''; for (const x of a.reverse()) { p = p ? x + '/' + p : x; if (p[0] === '/') break; } return normalize('/' + p); };
  const dirname = p => { const i = p.replace(/\/+$/, '').lastIndexOf('/'); return i > 0 ? p.slice(0, i) : i ? '.' : '/'; };
  const c = { normalize, join, resolve, dirname, basename: p => p.replace(/\/+$/, '').split('/').pop(), isAbsolute: p => p[0] === '/', relative: (a, b) => b };
  return c.posix = c;
})();
importScripts('sherpa-wasm.js', 'sherpa-asr.js');
// Fichiers coupés en parts de 4 Mio : les hébergeurs gratuits refusent les gros fichiers
const parts = (nom, n) => Array.from({ length: n }, (_, i) => nom + '-' + String(i).padStart(2, '0') + '.bin');
const ENCODEUR = parts('enc', 17), WASM = parts('moteur', 4);
const FICHIERS = [...ENCODEUR, 'decoder.bin', 'joiner.bin', 'tokens.txt', ...WASM];
const TOTAL = 83_800_000, VERSION = 'kroko-fr-2';
let reco = null, flux = null, dernier = '';

function base() {
  return new Promise((ok, non) => {
    const r = indexedDB.open('souffleur-moteur', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
  });
}
const req = r => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });

let recu = 0;
async function charger(nom, bd) {
  const cle = VERSION + '/' + nom;
  if (bd) try {
    const garde = await req(bd.transaction('f').objectStore('f').get(cle));
    if (garde) { recu += garde.byteLength; avance(); return new Uint8Array(garde); }
  } catch {}
  const rep = await fetch(nom);
  if (!rep.ok) throw new Error(nom + ' : ' + rep.status);
  const morceaux = []; let n = 0;
  const lecteur = rep.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value); n += value.length; recu += value.length; avance();
  }
  const tout = new Uint8Array(n); let p = 0;
  for (const m of morceaux) { tout.set(m, p); p += m.length; }
  if (bd) try { await req(bd.transaction('f', 'readwrite').objectStore('f').put(tout.buffer, cle)); } catch {}
  return tout;
}
let vu = -1;
function avance() {
  const pc = Math.min(99, Math.floor(recu / TOTAL * 100));
  if (pc !== vu) postMessage({ t: 'charge', pc: vu = pc });
}

async function demarrer() {
  const bd = await base().catch(() => null), f = {};
  for (const nom of FICHIERS) f[nom] = await charger(nom, bd);
  const coller = noms => { const t = new Uint8Array(noms.reduce((s, n) => s + f[n].length, 0)); let p = 0; for (const n of noms) { t.set(f[n], p); p += f[n].length; delete f[n]; } return t; };
  const M = await new Promise((ok, non) => {
    const m = { wasmBinary: coller(WASM), print() {}, printErr() {}, onAbort: non };
    m.onRuntimeInitialized = () => ok(m);
    Module(m);
  });
  const ecrire = (n, d) => M.FS_createDataFile('/', n, d, true, true, true);
  ecrire('encoder.onnx', coller(ENCODEUR)); ecrire('decoder.onnx', f['decoder.bin']);
  ecrire('joiner.onnx', f['joiner.bin']); ecrire('tokens.txt', f['tokens.txt']);
  reco = createOnlineRecognizer(M, {
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: '/encoder.onnx', decoder: '/decoder.onnx', joiner: '/joiner.onnx' },
      paraformer: { encoder: '', decoder: '' }, zipformer2Ctc: { model: '' }, nemoCtc: { model: '' }, toneCtc: { model: '' },
      tokens: '/tokens.txt', numThreads: 1, provider: 'cpu', debug: 0, modelType: '', modelingUnit: '', bpeVocab: '',
    },
    decodingMethod: 'greedy_search', maxActivePaths: 4, enableEndpoint: 0,
    rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 1.2, rule3MinUtteranceLength: 20,
    hotwordsFile: '', hotwordsScore: 1.5, ctcFstDecoderConfig: { graph: '', maxActive: 3000 }, ruleFsts: '', ruleFars: '',
  });
  for (const n of ['encoder', 'decoder', 'joiner']) try { M.FS_unlink('/' + n + '.onnx'); } catch {}
  postMessage({ t: 'pret' });
}

function decoder(s) { while (reco.isReady(s)) reco.decode(s); return reco.getResult(s).text.trim(); }
function ouvrir() { const s = reco.createStream(); s.acceptWaveform(16000, new Float32Array(4800)); return s; }
function finir(s) { s.acceptWaveform(16000, new Float32Array(28800)); s.inputFinished(); const x = decoder(s); s.free(); return x; }

onmessage = ({ data: d }) => {
  try {
    if (d.t === 'init') demarrer().catch(e => postMessage({ t: 'panne', msg: String(e?.message || e) }));
    else if (!reco) return;
    else if (d.t === 'debut') { flux?.free(); flux = ouvrir(); dernier = ''; }
    else if (d.t === 'son' && flux) {
      flux.acceptWaveform(16000, d.pcm);
      const x = decoder(flux);
      if (x !== dernier) postMessage({ t: 'partiel', id: d.id, texte: dernier = x });
    }
    else if (d.t === 'fin' && flux) { const x = finir(flux); flux = null; postMessage({ t: 'final', id: d.id, texte: x }); }
    else if (d.t === 'abandon') { flux?.free(); flux = null; }
    else if (d.t === 'entier') { const s = ouvrir(); s.acceptWaveform(16000, d.pcm); postMessage({ t: 'final', id: d.id, texte: finir(s) }); }
  } catch (e) { postMessage({ t: 'erreur', id: d.id, msg: String(e?.message || e) }); }
};
