import dotenv from 'dotenv';
import app from './src/app.js';
import { getTranscriber } from './src/service/stt.service.js';

dotenv.config({ path: new URL('./.env', import.meta.url) });

const PORT = Number(process.env.PORT || 5000);

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  // Pre-load cached local Whisper STT model in background so first mic command is fast
  getTranscriber().catch((err) => {
    console.warn('Whisper warmup skipped:', err.message);
  });
});

server.on('error', (err) => {
  console.error(`Backend server failed on port ${PORT}:`, err.message);
  process.exit(1);
});

function shutdown(signal) {
  console.log(`Backend shutting down (${signal})...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2500).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
