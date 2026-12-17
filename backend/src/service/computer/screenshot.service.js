import fs from 'fs';
import path from 'path';
import { FileType, screen } from '@nut-tree-fork/nut-js';
import { createSecurityError } from './security.service.js';

const CAPTURES_DIR = process.env.FRIDAY_DATA_DIR
  ? path.join(path.resolve(process.env.FRIDAY_DATA_DIR), 'captures')
  : path.resolve(new URL('../../../captures', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

export async function captureDesktopScreenshot({ save = true, includeBase64 = true } = {}) {
  try {
    fs.mkdirSync(CAPTURES_DIR, { recursive: true });
    const baseName = `friday-screen-${Date.now()}`;
    const filePath = await screen.capture(baseName, FileType.PNG, CAPTURES_DIR);

    const [width, height] = await Promise.all([screen.width(), screen.height()]);
    const buffer = fs.readFileSync(filePath);
    const base64 = includeBase64 ? buffer.toString('base64') : undefined;
    const filename = path.basename(filePath);

    if (!save) {
      fs.unlink(filePath, () => {});
    }

    return {
      ok: true,
      filename,
      filePath: save ? filePath : null,
      saved: Boolean(save),
      mimeType: 'image/png',
      width,
      height,
      sizeBytes: buffer.length,
      base64,
      dataUrl: base64 ? `data:image/png;base64,${base64}` : undefined,
      capturedAt: new Date().toISOString(),
      message: `Captured ${width}x${height} desktop screenshot${save ? ` (${filename})` : ''}.`,
    };
  } catch (err) {
    throw createSecurityError(
      `Failed to capture desktop screenshot: ${err.message}`,
      500,
      'SCREENSHOT_FAILED'
    );
  }
}
