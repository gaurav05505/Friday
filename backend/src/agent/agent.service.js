import { confirmAndExecuteToken } from '../service/computer/computer.service.js';
import { createTask, emitTaskEvent, getTaskInternal, requestTaskCancel, requestTaskPause, resumeTask, transitionTask } from './memory/taskContext.service.js';
import { executeTask } from './executor/executor.service.js';
import { actionApprovalSignature } from './recovery/actionApproval.js';

const queuedTaskIds = [];
let activeTaskId = null;

function releaseActiveAndRunNext(taskId) {
  if (activeTaskId !== taskId) return;
  activeTaskId = null;
  const nextId = queuedTaskIds.shift();
  const next = nextId ? getTaskInternal(nextId) : null;
  if (next && next.state === 'IDLE') runTask(next);
}

function runTask(task, options) {
  activeTaskId = task.id;
  setImmediate(async () => {
    try { await executeTask(task, options); }
    catch (error) {
      task.finalResult = error.message || 'Task failed.';
      if (!['FAILED', 'CANCELLED', 'COMPLETED'].includes(task.state)) transitionTask(task, 'FAILED');
      emitTaskEvent(task, 'task_failed', { message: task.finalResult });
    }
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(task.state)) releaseActiveAndRunNext(task.id);
  });
}

export function startAgentTask(request) {
  if (typeof request !== 'string' || !request.trim()) throw Object.assign(new Error('Task request is required.'), { statusCode: 400 });
  if (request.length > 2000) throw Object.assign(new Error('Task request cannot exceed 2000 characters.'), { statusCode: 400 });
  // If a prior task is idle in AWAITING_APPROVAL, supersede it cleanly instead of queueing the new request behind it
  if (activeTaskId) {
    const active = getTaskInternal(activeTaskId);
    if (active && active.state === 'AWAITING_APPROVAL') {
      cancelAgentTask(active.id);
    }
  }
  const task = createTask(request.trim());
  if (activeTaskId) { queuedTaskIds.push(task.id); emitTaskEvent(task, 'task_queued', { position: queuedTaskIds.length, request: task.originalRequest }); }
  else runTask(task);
  return task;
}

export function pauseAgentTask(id) {
  const task = getTaskInternal(id);
  if (!task || !['EXECUTING', 'OBSERVING'].includes(task.state)) throw Object.assign(new Error('Task is not currently running.'), { statusCode: 409 });
  requestTaskPause(task); return task;
}

export function resumeAgentTask(id) {
  const task = getTaskInternal(id);
  if (!task || task.state !== 'PAUSED') throw Object.assign(new Error('Task is not paused.'), { statusCode: 409 });
  resumeTask(task); return task;
}

export function cancelAgentTask(id) {
  const task = getTaskInternal(id);
  if (!task || ['COMPLETED', 'FAILED', 'CANCELLED'].includes(task.state)) throw Object.assign(new Error('Task is not active.'), { statusCode: 409 });
  requestTaskCancel(task);
  if (activeTaskId !== task.id || task.state === 'AWAITING_APPROVAL') {
    if (queuedTaskIds.includes(task.id)) queuedTaskIds.splice(queuedTaskIds.indexOf(task.id), 1);
    if (task.state === 'IDLE' || task.state === 'AWAITING_APPROVAL') transitionTask(task, 'CANCELLED');
    task.finalResult = 'Task cancelled.';
    emitTaskEvent(task, 'task_cancelled', { message: task.finalResult });
    releaseActiveAndRunNext(task.id);
  }
  return task;
}

export async function approveAgentTask(id) {
  const task = getTaskInternal(id);
  if (!task || task.state !== 'AWAITING_APPROVAL' || !task.approval) throw Object.assign(new Error('Task has no pending action approval.'), { statusCode: 409 });
  const stepIndex = task.pendingStep;
  if (task.approval.manual === true && task.approval.kind === 'clarification') throw Object.assign(new Error('Please answer the clarification question instead of approving it.'), { statusCode: 409 });
  try {
    if (task.approval.manual === true) {
      task.approvedAction = task.approval.summary;
      if (task.approval.kind === 'action') {
        task.approvedActionSignature = actionApprovalSignature(task.plan[task.pendingStep]);
        task.approval = null;
        transitionTask(task, 'EXECUTING');
        emitTaskEvent(task, 'approval_granted', { step: task.pendingStep + 1 });
        runTask(task, { resume: true });
        return task;
      }
      task.approval = null;
      transitionTask(task, 'PLANNING');
      emitTaskEvent(task, 'approval_granted', { summary: task.approvedAction });
      runTask(task, { resume: true, replan: true });
      return task;
    }
    const result = await confirmAndExecuteToken(task.approval.token);
    task.history.push({ step: stepIndex + 1, tool: task.plan[stepIndex].tool, ok: result.ok, result: result.message });
    task.plan[stepIndex].status = result.ok ? 'COMPLETED' : 'FAILED';
    if (result.ok) task.completedSteps.push(stepIndex + 1);
    task.approval = null;
    transitionTask(task, result.ok ? 'EXECUTING' : 'FAILED');
    emitTaskEvent(task, result.ok ? 'step_completed' : 'task_failed', { step: stepIndex + 1, message: result.message });
    if (!result.ok) { task.finalResult = result.message; return task; }
    runTask(task, { resume: true, fromStep: stepIndex + 1 });
    return task;
  } catch (error) {
    task.approval = null;
    if (!['FAILED', 'CANCELLED'].includes(task.state)) transitionTask(task, 'FAILED');
    task.finalResult = error.message;
    emitTaskEvent(task, 'task_failed', { message: error.message });
    releaseActiveAndRunNext(task.id);
    throw error;
  }
}

export function respondAgentTask(id, response) {
  const task = getTaskInternal(id);
  if (!task || task.state !== 'AWAITING_APPROVAL' || task.approval?.kind !== 'clarification') throw Object.assign(new Error('Task is not waiting for clarification.'), { statusCode: 409 });
  if (typeof response !== 'string' || !response.trim() || response.length > 1000) throw Object.assign(new Error('A clarification response of 1 to 1000 characters is required.'), { statusCode: 400 });
  task.userClarification = response.trim();
  task.approval = null;
  transitionTask(task, 'PLANNING');
  emitTaskEvent(task, 'clarification_received', { message: task.userClarification });
  runTask(task, { resume: true, replan: true });
  return task;
}
