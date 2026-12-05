import express from 'express';
import { handleAskAI, handleCommand } from '../controller/command.Controller.js';

const router = express.Router();

router.post('/command', handleCommand);
router.post('/ask', handleAskAI);

export default router;
