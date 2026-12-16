import express from 'express';
import { speakText } from '../controller/ttsController.js';
import { transcribeAudio } from '../controller/stt.Controller.js';
import { requireLocalhost } from '../service/computer/security.service.js';

const router = express.Router();

router.post('/speak', speakText);
router.post(
  '/stt',
  requireLocalhost,
  express.raw({ type: 'application/octet-stream', limit: '4mb' }),
  transcribeAudio
);

export default router;
