import express from 'express';
import {
  handleAskAI,
  handleAskAIStream,
  handleCommand,
} from '../controller/command.Controller.js';

const router = express.Router();

router.post('/command', handleCommand);
router.post('/ask', handleAskAI);
router.post('/ask/stream', handleAskAIStream);

export default router;
