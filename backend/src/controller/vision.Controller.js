import {
  analyzeDesktop,
  clickLocatedElement,
  describeDesktop,
  getVisionStatus,
  locateElement,
} from '../service/vision/vision.service.js';

function handleVisionError(res, err) {
  const status = err.statusCode || 500;
  return res.status(status).json({
    ok: false,
    error: err.message || 'Vision processing error.',
    code: err.code || 'VISION_ERROR',
  });
}

export const statusVision = (_req, res) => {
  try {
    return res.json(getVisionStatus());
  } catch (err) {
    return handleVisionError(res, err);
  }
};

export const analyzeVision = async (req, res) => {
  try {
    const {
      focus,
      maxElements = 14,
      includeScreenshot = false,
      saveScreenshot = false,
    } = req.body || {};

    const result = await analyzeDesktop({
      focus,
      maxElements: Number(maxElements) || 14,
      includeScreenshot: Boolean(includeScreenshot),
      saveScreenshot: Boolean(saveScreenshot),
    });
    return res.json(result);
  } catch (err) {
    return handleVisionError(res, err);
  }
};

export const locateVision = async (req, res) => {
  try {
    const { query, minConfidence, includeScreenshot = false } = req.body || {};
    const result = await locateElement({
      query,
      minConfidence: minConfidence !== undefined ? Number(minConfidence) : undefined,
      includeScreenshot: Boolean(includeScreenshot),
    });
    return res.json(result);
  } catch (err) {
    return handleVisionError(res, err);
  }
};

export const describeVision = async (req, res) => {
  try {
    const { question, includeScreenshot = false } = req.body || {};
    const result = await describeDesktop({
      question,
      includeScreenshot: Boolean(includeScreenshot),
    });
    return res.json(result);
  } catch (err) {
    return handleVisionError(res, err);
  }
};

export const clickLocatedVision = async (req, res) => {
  try {
    const {
      query,
      button = 'left',
      doubleClick = false,
      minConfidence,
      verifyAfterClick = true,
      confirmed = false,
    } = req.body || {};

    const result = await clickLocatedElement({
      query,
      button,
      doubleClick: Boolean(doubleClick),
      minConfidence: minConfidence !== undefined ? Number(minConfidence) : undefined,
      verifyAfterClick: verifyAfterClick !== false,
      confirmed: Boolean(confirmed),
    });

    if (result?.requiresConfirmation) {
      return res.status(409).json(result);
    }
    return res.json(result);
  } catch (err) {
    return handleVisionError(res, err);
  }
};
