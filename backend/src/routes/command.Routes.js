import express from 'express';
import {
  handleAskAI,
  handleAskAIStream,
  handleCommand,
  handleHealth,
} from '../controller/command.Controller.js';

const router = express.Router();

router.get('/health', handleHealth);
router.post('/command', handleCommand);
router.post('/ask', handleAskAI);
router.post('/ask/stream', handleAskAIStream);

export default router;
