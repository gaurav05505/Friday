import { EventEmitter } from 'events';
import crypto from 'crypto';
import { isTerminalTaskState, isValidTaskState } from '../planner/planValidator.js';

const tasks = new Map();
const MAX_TASKS = 40;
const MAX_EVENTS = 250;
const transitions = {
  IDLE: ['PLANNING', 'CANCELLED'], PLANNING: ['EXECUTING', 'AWAITING_APPROVAL', 'FAILED', 'CANCELLED'],
  AWAITING_APPROVAL: ['EXECUTING', 'CANCELLED', 'FAILED'], EXECUTING: ['OBSERVING', 'RECOVERING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED'],
  OBSERVING: ['EXECUTING', 'RECOVERING', 'COMPLETED', 'FAILED', 'PAUSED', 'CANCELLED'],
  RECOVERING: ['PLANNING', 'EXECUTING', 'FAILED', 'PAUSED', 'CANCELLED'], PAUSED: ['EXECUTING', 'CANCELLED', 'FAILED'],
  COMPLETED: [], FAILED: [], CANCELLED: [],
};

function publicTask(task) {
  const plan = task.plan?.map(({ id, description, tool, successCondition, status }) => ({ id, description, tool, successCondition, status })) || null;
  return { id: task.id, originalRequest: task.originalRequest, objective: task.objective, plan, currentStep: task.currentStep,
    completedSteps: task.completedSteps, failedSteps: task.failedSteps, history: task.history, latestObservation: task.latestObservation,
    retryCount: task.retryCount, state: task.state, startedAt: task.startedAt, completedAt: task.completedAt, finalResult: task.finalResult,
    lastEventSequence: task.events.at(-1)?.sequence || 0,
    approval: task.approval ? { summary: task.approval.summary, manual: task.approval.manual, kind: task.approval.kind } : null };
}

export function createTask(originalRequest) {
  const task = { id: `task_${crypto.randomUUID()}`, originalRequest, objective: originalRequest, plan: null, currentStep: 0, completedSteps: [], failedSteps: [], history: [], latestObservation: null,
    retryCount: 0, state: 'IDLE', startedAt: new Date().toISOString(), completedAt: null, finalResult: null, approval: null, userClarification: null, successfulActions: [],
    events: [], emitter: new EventEmitter(), abortController: new AbortController(), pauseRequested: false, cancelRequested: false };
  task.emitter.setMaxListeners(30);
  tasks.set(task.id, task);
  while (tasks.size > MAX_TASKS) { const oldest = tasks.keys().next().value; if (tasks.get(oldest)?.state === 'IDLE') break; tasks.delete(oldest); }
  return task;
}

export function getTask(id) { const task = tasks.get(id); return task ? publicTask(task) : null; }
export function getTaskInternal(id) { return tasks.get(id) || null; }
export function listTaskEvents(id, after = 0) { return tasks.get(id)?.events.filter((event) => event.sequence > after) || null; }
export function subscribeTask(id, listener) { const task = tasks.get(id); if (!task) return null; task.emitter.on('event', listener); return () => task.emitter.off('event', listener); }

export function transitionTask(task, state) {
  if (!isValidTaskState(state) || !transitions[task.state]?.includes(state)) throw new Error(`Invalid task transition ${task.state} → ${state}.`);
  task.state = state;
  if (isTerminalTaskState(state)) task.completedAt = new Date().toISOString();
}

export function emitTaskEvent(task, type, details = {}) {
  const event = { type, taskId: task.id, timestamp: new Date().toISOString(), sequence: (task.events.at(-1)?.sequence || 0) + 1, ...details };
  task.events.push(event);
  if (task.events.length > MAX_EVENTS) task.events.shift();
  task.emitter.emit('event', event);
  return event;
}

export function requestTaskCancel(task) { task.cancelRequested = true; task.abortController.abort(new Error('Task cancelled by user.')); }
export function requestTaskPause(task) { task.pauseRequested = true; }
export function resumeTask(task) { task.pauseRequested = false; }
export function isTaskCancelled(task) { return task.cancelRequested || (task.abortController.signal.aborted && !task.timeoutExceeded); }
