import express from 'express';
import { requireLocalhost } from '../service/computer/security.service.js';
import {
  clickMouseController,
  confirmAction,
  emergencyStop,
  getStatus,
  moveMouseController,
  openApp,
  pressKeyboardController,
  screenshotController,
  scrollMouseController,
  typeKeyboardController,
  updateConfig,
} from '../controller/computer.Controller.js';

const router = express.Router();

// Enforce localhost-only access on every computer-control route
router.use(requireLocalhost);

router.get('/status', getStatus);
router.post('/config', updateConfig);
router.post('/emergency-stop', emergencyStop);
router.post('/confirm', confirmAction);

router.post('/open-app', openApp);
router.post('/mouse/move', moveMouseController);
router.post('/mouse/click', clickMouseController);
router.post('/mouse/scroll', scrollMouseController);
router.post('/keyboard/type', typeKeyboardController);
router.post('/keyboard/press', pressKeyboardController);
router.post('/screenshot', screenshotController);

export default router;
