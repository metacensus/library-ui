// Tesseract's Node worker, with its core fixed to the SIMD LSTM build: its own
// worker picks the core by feature detection, and relaxed SIMD's results vary
// by hardware. CommonJS, as Tesseract's own is.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { parentPort } from 'node:worker_threads'
import { gunzipSync } from 'node:zlib'

const tesseract = createRequire(require.resolve('tesseract.js'))
const worker = tesseract('./worker-script/index.js')
const core = tesseract('tesseract.js-core/tesseract-core-simd-lstm.js')

worker.setAdapter({
  getCore: async () => core,
  gunzip: gunzipSync,
  readCache: readFile,
})
parentPort!.on('message', (packet) =>
  worker.dispatchHandlers(packet, (message: unknown) =>
    parentPort!.postMessage(message),
  ),
)
