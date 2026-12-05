import { Communicate } from 'edge-tts-universal';

const TTS_TIMEOUT_MS = 3500;

export const speakText = async (req, res) => {
  const {
    text,
    voice = 'en-GB-RyanNeural',
    rate = '+5%',
    pitch = '-4Hz',
    volume = '+0%',
  } = req.body || {};

  if (!text?.trim()) {
    return res.status(400).json({ error: 'Text is required' });
  }

  let timeoutId;
  try {
    const synthesizePromise = (async () => {
      const communicate = new Communicate(text, {
        voice,
        rate,
        pitch,
        volume,
        connectionTimeout: TTS_TIMEOUT_MS,
      });

      const chunks = [];
      for await (const chunk of communicate.stream()) {
        if (chunk.type === 'audio' && chunk.data) {
          chunks.push(chunk.data);
        }
      }
      return Buffer.concat(chunks);
    })();

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Edge TTS upstream timed out or was rejected (403).'));
      }, TTS_TIMEOUT_MS);
    });

    const audioBuffer = await Promise.race([synthesizePromise, timeoutPromise]);
    clearTimeout(timeoutId);

    if (!audioBuffer || audioBuffer.length === 0) {
      return res.status(502).json({ error: 'No audio received from TTS provider.' });
    }

    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': audioBuffer.length,
    });
    return res.send(audioBuffer);
  } catch (error) {
    clearTimeout(timeoutId);
    console.error('Edge TTS Error:', error.message);
    return res.status(502).json({ error: 'Failed to generate speech.' });
  }
};
