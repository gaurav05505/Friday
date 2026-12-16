import { approveAgentTask, cancelAgentTask, pauseAgentTask, respondAgentTask, resumeAgentTask, startAgentTask } from './agent.service.js';
import { emitTaskEvent, getTask, getTaskInternal, listTaskEvents, subscribeTask } from './memory/taskContext.service.js';
import { listAgentTools } from './tools/toolRegistry.js';

function sendError(res, error) { return res.status(error.statusCode || 500).json({ ok: false, error: error.message || 'Agent request failed.' }); }
function writeSse(res, event) { if (!res.writableEnded && !res.destroyed) res.write(`id: ${event.sequence}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`); }

export const listTools = (_req, res) => res.json({ ok: true, tools: listAgentTools() });

export const executeAgent = (req, res) => {
  try {
    const task = startAgentTask(req.body?.objective);
    res.status(202);
    res.setHeader('X-Task-Id', task.id);
    res.setHeader('Access-Control-Expose-Headers', 'X-Task-Id');
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const unsubscribe = subscribeTask(task.id, (event) => writeSse(res, event));
    const heartbeat = setInterval(() => { if (!res.writableEnded) res.write(': keep-alive\n\n'); }, 15000);
    res.on('close', () => { clearInterval(heartbeat); unsubscribe?.(); });
    for (const event of listTaskEvents(task.id, 0) || []) writeSse(res, event);
    const finish = (event) => {
      if (['task_completed', 'task_failed', 'task_cancelled', 'approval_required', 'clarification_required'].includes(event.type)) {
        res.write(`event: task_snapshot\ndata: ${JSON.stringify({ task: getTask(task.id) })}\n\n`);
        res.end();
      }
    };
    const detachFinish = subscribeTask(task.id, finish);
    res.on('close', () => detachFinish?.());
    const latest = getTaskInternal(task.id)?.events.at(-1);
    if (latest && ['task_completed', 'task_failed', 'task_cancelled', 'approval_required', 'clarification_required'].includes(latest.type)) {
      res.write(`event: task_snapshot\ndata: ${JSON.stringify({ task: getTask(task.id) })}\n\n`); res.end(); detachFinish?.();
    }
  } catch (error) { if (res.headersSent) return res.end(); return sendError(res, error); }
};

export const getAgentTask = (req, res) => {
  const task = getTask(req.params.taskId);
  if (!task) return res.status(404).json({ ok: false, error: 'Task not found.' });
  return res.json({ ok: true, task });
};

export const streamAgentTask = (req, res) => {
  const task = getTaskInternal(req.params.taskId);
  if (!task) return res.status(404).json({ ok: false, error: 'Task not found.' });
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform'); res.setHeader('Connection', 'keep-alive'); res.flushHeaders?.();
  const cursor = Number(req.get('Last-Event-ID') || req.query.after || 0);
  const pastEvents = listTaskEvents(task.id, Number.isFinite(cursor) ? cursor : 0) || [];
  for (const event of pastEvents) writeSse(res, event);
  if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(task.state)) { res.end(); return; }
  if (task.state === 'AWAITING_APPROVAL') { res.end(); return; }
  const unsubscribe = subscribeTask(task.id, (event) => { writeSse(res, event); if (['task_completed', 'task_failed', 'task_cancelled', 'approval_required', 'clarification_required'].includes(event.type)) res.end(); });
  const heartbeat = setInterval(() => { if (!res.writableEnded) res.write(': keep-alive\n\n'); }, 15000);
  res.on('close', () => { clearInterval(heartbeat); unsubscribe?.(); });
};

export const pauseTask = (req, res) => { try { const task = pauseAgentTask(req.params.taskId); return res.json({ ok: true, task: getTask(task.id) }); } catch (error) { return sendError(res, error); } };
export const resumeTaskController = (req, res) => { try { const task = resumeAgentTask(req.params.taskId); return res.json({ ok: true, task: getTask(task.id) }); } catch (error) { return sendError(res, error); } };
export const cancelTask = (req, res) => { try { const task = cancelAgentTask(req.params.taskId); if (task.state !== 'CANCELLED') emitTaskEvent(task, 'cancellation_requested', { message: 'Cancellation requested; waiting for the active operation to stop.' }); return res.json({ ok: true, task: getTask(task.id) }); } catch (error) { return sendError(res, error); } };
export const approveTask = async (req, res) => { try { const task = await approveAgentTask(req.params.taskId); return res.json({ ok: true, task: getTask(task.id) }); } catch (error) { return sendError(res, error); } };
export const respondTask = (req, res) => { try { const task = respondAgentTask(req.params.taskId, req.body?.response); return res.json({ ok: true, task: getTask(task.id) }); } catch (error) { return sendError(res, error); } };
