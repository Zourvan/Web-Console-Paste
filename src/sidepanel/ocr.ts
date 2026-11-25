import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';

export type OcrProgress = (status: string, progress: number) => void;

let sharedWorker: Worker | null = null;
let workerReady: Promise<Worker> | null = null;
let progressCb: OcrProgress | undefined;

function ocrUrl(path: string): string {
  return chrome.runtime.getURL(`ocr/${path}`);
}

async function getWorker(): Promise<Worker> {
  if (sharedWorker) return sharedWorker;
  if (!workerReady) {
    workerReady = (async () => {
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: ocrUrl('worker.min.js'),
        corePath: ocrUrl('tesseract-core-simd-lstm.wasm.js'),
        langPath: chrome.runtime.getURL('ocr'),
        workerBlobURL: false,
        logger: (m) => {
          if (!progressCb || typeof m.progress !== 'number') return;
          progressCb(String(m.status ?? 'recognizing'), m.progress);
        },
      });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: '1',
      });
      sharedWorker = worker;
      return worker;
    })().catch((err) => {
      workerReady = null;
      throw err;
    });
  }
  return workerReady;
}

/** OCR a data-URL / blob URL image. Returns cleaned text. */
export async function recognizeImage(
  image: string,
  onProgress?: OcrProgress,
): Promise<string> {
  progressCb = onProgress;
  try {
    const worker = await getWorker();
    onProgress?.('recognizing text', 0);
    const {
      data: { text },
    } = await worker.recognize(image);
    return text.replace(/\u000c/g, '').trim();
  } finally {
    progressCb = undefined;
  }
}

export async function terminateOcr(): Promise<void> {
  if (sharedWorker) {
    await sharedWorker.terminate();
    sharedWorker = null;
    workerReady = null;
  }
}
