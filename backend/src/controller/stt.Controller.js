import { transcribePcm16k } from '../service/stt.service.js';

export const transcribeAudio = async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length < 4) {
    return res.status(400).json({ ok: false, error: 'Missing PCM audio payload.' });
  }

  if (buf.length % 4 !== 0) {
    return res.status(400).json({ ok: false, error: 'PCM payload must be Float32 aligned.' });
  }

  try {
    // Copy to an aligned ArrayBuffer view before constructing Float32Array
    const aligned = Uint8Array.from(buf).buffer;
    const samples = new Float32Array(aligned);
    const result = await transcribePcm16k(samples);
    return res.json(result);
  } catch (err) {
    console.error('Local Whisper STT Error:', err.message);
    return res.status(500).json({
      ok: false,
      error: err.message || 'Speech transcription failed.',
    });
  }
};
