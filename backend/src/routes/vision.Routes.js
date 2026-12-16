import express from 'express';
import { requireLocalhost } from '../service/computer/security.service.js';
import {
  analyzeVision,
  clickLocatedVision,
  describeVision,
  locateVision,
  statusVision,
} from '../controller/vision.Controller.js';

const router = express.Router();

// Restrict vision endpoints to localhost clients only
router.use(requireLocalhost);

router.get('/status', statusVision);
router.post('/analyze', analyzeVision);
router.post('/locate', locateVision);
router.post('/describe', describeVision);
router.post('/click-element', clickLocatedVision);

export default router;
