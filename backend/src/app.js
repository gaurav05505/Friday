import express from 'express';
import cors from 'cors';
import commandRoutes from './routes/command.Routes.js';
import ttsRoutes from './routes/tts.Routes.js';
import computerRoutes from './routes/computer.Routes.js';
import visionRoutes from './routes/vision.Routes.js';
import agentRoutes from './agent/agent.routes.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => {
  res.send('working....');
});

app.use('/api', commandRoutes);
app.use('/api', ttsRoutes);
app.use('/api/computer', computerRoutes);
app.use('/api/vision', visionRoutes);
app.use('/api/agent', agentRoutes);

export default app;
