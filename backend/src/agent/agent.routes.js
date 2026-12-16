import express from 'express';
import { requireLocalhost } from '../service/computer/security.service.js';
import { approveTask, cancelTask, executeAgent, getAgentTask, listTools, pauseTask, respondTask, resumeTaskController, streamAgentTask } from './agent.controller.js';

const router = express.Router();
router.use(requireLocalhost);
router.get('/tools', listTools);
router.post('/execute', executeAgent);
router.get('/tasks/:taskId', getAgentTask);
router.get('/tasks/:taskId/events', streamAgentTask);
router.post('/tasks/:taskId/pause', pauseTask);
router.post('/tasks/:taskId/resume', resumeTaskController);
router.post('/tasks/:taskId/cancel', cancelTask);
router.post('/tasks/:taskId/approve', approveTask);
router.post('/tasks/:taskId/respond', respondTask);
export default router;
