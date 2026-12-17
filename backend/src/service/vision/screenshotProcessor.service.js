import fs from 'fs';
import path from 'path';
import Jimp from 'jimp';
import { FileType, screen } from '@nut-tree-fork/nut-js';
import { createSecurityError } from '../computer/security.service.js';

const CAPTURES_DIR = process.env.FRIDAY_DATA_DIR
  ? path.join(path.resolve(process.env.FRIDAY_DATA_DIR), 'captures')
  : path.resolve(
      new URL('../../../captures', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
    );

const MAX_VISION_IMAGE_BYTES = 950 * 1024;
const TARGET_VISION_WIDTH = 1280;

/**
 * Captures the primary Windows display and processes it into a vision-model-friendly JPEG
 * while preserving original logical (mouse) and physical screen dimensions.
 */
export async function captureAndProcessDesktop({
  save = false,
  maxWidth = TARGET_VISION_WIDTH,
  quality = 84,
} = {}) {
  let tempPath = null;
  try {
    fs.mkdirSync(CAPTURES_DIR, { recursive: true });
    const baseName = `friday-vision-${Date.now()}`;
    tempPath = await screen.capture(baseName, FileType.PNG, CAPTURES_DIR);

    const [logicalWidth, logicalHeight] = await Promise.all([
      screen.width(),
      screen.height(),
    ]);

    const img = await Jimp.read(tempPath);
    const physicalWidth = img.bitmap.width;
    const physicalHeight = img.bitmap.height;

    const targetW = Math.min(maxWidth, physicalWidth);
    if (physicalWidth > targetW) {
      img.resize(targetW, Jimp.AUTO);
    }

    let currentQuality = quality;
    img.quality(currentQuality);
    let buffer = await img.getBufferAsync(Jimp.MIME_JPEG);

    // Compress further if oversized while keeping aspect ratio intact
    if (buffer.length > MAX_VISION_IMAGE_BYTES) {
      img.resize(Math.min(1024, img.bitmap.width), Jimp.AUTO);
      currentQuality = 72;
      img.quality(currentQuality);
      buffer = await img.getBufferAsync(Jimp.MIME_JPEG);
    }

    const processedWidth = img.bitmap.width;
    const processedHeight = img.bitmap.height;

    if (!save && tempPath && fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
      tempPath = null;
    }

    const base64 = buffer.toString('base64');

    return {
      ok: true,
      mimeType: 'image/jpeg',
      screenWidth: logicalWidth,
      screenHeight: logicalHeight,
      physicalWidth,
      physicalHeight,
      processedWidth,
      processedHeight,
      dpiScale: Number((physicalWidth / Math.max(1, logicalWidth)).toFixed(2)),
      sizeBytes: buffer.length,
      base64,
      dataUrl: `data:image/jpeg;base64,${base64}`,
      filePath: save ? tempPath : null,
      capturedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (!save && tempPath && fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore cleanup errors
      }
    }
    throw createSecurityError(
      `Desktop screenshot capture/processing failed: ${err.message}`,
      500,
      'SCREENSHOT_PROCESS_FAILED'
    );
  }
}
