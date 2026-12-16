import dotenv from 'dotenv';
import app from './src/app.js';
import { getTranscriber } from './src/service/stt.service.js';

dotenv.config({ path: new URL('./.env', import.meta.url) });

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  // Pre-load cached local Whisper STT model in background so first mic command is fast
  getTranscriber().catch((err) => {
    console.warn('Whisper warmup skipped:', err.message);
  });
});
