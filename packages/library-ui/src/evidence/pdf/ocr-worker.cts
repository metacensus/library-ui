/*! Tesseract's Node worker. From tesseract.js 7.0.0's
 * src/worker-script/node/index.js and getCore.js.
 *
 * Copyright Kevin Kwok, Guillermo Webster and Jerome Wu
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * Modified: the core is fixed to tesseract-core-simd-lstm, where upstream
 * picks one by feature detection and relaxed SIMD's results vary by hardware;
 * it fetches nothing and writes no cache. CommonJS, as upstream is.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { parentPort } from 'node:worker_threads'
import { gunzipSync } from 'node:zlib'

// engine() in ocr.ts resolves both paths before this worker starts.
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
