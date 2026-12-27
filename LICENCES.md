# Licences des composants

| Composant | Où | Licence |
| --- | --- | --- |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.12.20 (paquet npm) | `reco/sherpa-*.js`, `reco/moteur-*.bin` | [Apache 2.0](licences/sherpa-onnx-Apache-2.0.txt) |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime), inclus dans le moteur | `reco/moteur-*.bin` | [MIT](licences/onnxruntime-MIT.txt) |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng), inclus dans le moteur, non utilisé par l'outil | `reco/moteur-*.bin` | [GPL 3.0](licences/espeak-ng-GPL-3.0.txt) |
| [Kroko-ASR](https://huggingface.co/Banafo/Kroko-ASR), modèle français « community » de Banafo | `reco/enc-*.bin`, `decoder.bin`, `joiner.bin`, `tokens.txt` | [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/deed.fr) selon son auteur |
| [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 et ses données françaises | `photo/` | [Apache 2.0](licences/tesseract-Apache-2.0.txt) |
| [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) 1.2.7 | `son/lame.js` | [LGPL 3.0](licences/lamejs-LGPL-3.0.txt), [notice](licences/lamejs-notice.txt) |

Modifications : `reco/sherpa-wasm.js` a été adapté pour marcher dans un navigateur (blocage réservé à Node retiré, chemins de fichiers fournis par `reco/worker.js`). Le moteur et le modèle sont seulement coupés en morceaux.
