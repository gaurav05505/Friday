import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan } from './planValidator.js';
import { validateToolCall } from '../tools/toolRegistry.js';
import { createTask, transitionTask, emitTaskEvent, getTask, subscribeTask } from '../memory/taskContext.service.js';
import { shouldRetryTool } from '../recovery/retryManager.js';
import { approveAgentTask, cancelAgentTask } from '../agent.service.js';
import { streamAgentTask } from '../agent.controller.js';
import { EventEmitter } from 'events';
import { requiresHumanApproval } from '../recovery/actionApproval.js';

test('validates a plan against registered tools and step requirements', () => {
  const plan = validatePlan({ objective: 'Open Chrome', steps: [{ id: '1', description: 'Launch Chrome', tool: 'open_app', args: { app: 'Chrome' }, successCondition: 'Chrome is visible' }] });
  assert.equal(plan.steps[0].status, 'PENDING');
  assert.equal(plan.steps[0].tool, 'open_app');
});

test('rejects unavailable tools, malformed schemas, and duplicate step identifiers', () => {
  assert.throws(() => validatePlan({ objective: 'Use shell', steps: [{ description: 'run shell', tool: 'run_shell', args: {}, successCondition: 'done' }] }), /not registered/i);
  assert.throws(() => validateToolCall('keyboard_type', { text: 42 }), /must be text/i);
  assert.throws(() => validateToolCall('keyboard_type', { text: 'safe', extra: true }), /Unexpected argument/i);
  assert.throws(() => validatePlan({ objective: 'two', steps: [1, 2].map(() => ({ id: 'same', description: 'same', tool: 'describe_screen', args: {}, successCondition: 'visible' })) }), /Duplicate step/i);
});

test('task states reject invalid transitions and publish sequenced events', () => {
  const task = createTask('state transition test');
  assert.throws(() => transitionTask(task, 'COMPLETED'), /Invalid task transition/);
  transitionTask(task, 'PLANNING');
  transitionTask(task, 'EXECUTING');
  const seen = [];
  const unsubscribe = subscribeTask(task.id, (event) => seen.push(event));
  emitTaskEvent(task, 'step_started', { step: 1 });
  unsubscribe();
  assert.equal(seen[0].sequence, 1);
  assert.equal(getTask(task.id).state, 'EXECUTING');
});

test('retries only read-only tools and never after cancellation', () => {
  assert.equal(shouldRetryTool('describe_screen', 0, 1), true);
  assert.equal(shouldRetryTool('keyboard_type', 0, 1), false);
  assert.equal(shouldRetryTool('describe_screen', 0, 1, true), false);
  assert.equal(shouldRetryTool('describe_screen', 1, 1), false);
});

test('sensitive desktop actions stop for explicit approval', () => {
  assert.equal(requiresHumanApproval('Send this message', { tool: 'keyboard_type', description: 'Type the message' }), true);
  assert.equal(requiresHumanApproval('Open Chrome and search for React', { tool: 'keyboard_type', description: 'Enter the search query' }), false);
});

test('cancels queued tasks and preserves clarification gates', async () => {
  const queued = createTask('queued cancellation test');
  cancelAgentTask(queued.id);
  assert.equal(getTask(queued.id).state, 'CANCELLED');

  const clarify = createTask('ambiguous destructive request');
  transitionTask(clarify, 'PLANNING');
  transitionTask(clarify, 'AWAITING_APPROVAL');
  clarify.approval = { summary: 'Which file do you mean?', manual: true, kind: 'clarification' };
  await assert.rejects(() => approveAgentTask(clarify.id), /answer the clarification question/i);
  assert.equal(getTask(clarify.id).state, 'AWAITING_APPROVAL');
});

test('replays sequenced SSE progress and closes after terminal events', () => {
  const task = createTask('SSE reconnect test');
  transitionTask(task, 'PLANNING');
  emitTaskEvent(task, 'planning_started');
  const response = new EventEmitter();
  response.headers = {};
  response.output = '';
  response.setHeader = (key, value) => { response.headers[key] = value; };
  response.flushHeaders = () => {};
  response.write = (chunk) => { response.output += chunk; };
  response.end = () => { response.ended = true; };
  const req = { params: { taskId: task.id }, query: { after: '0' }, get: () => undefined };
  streamAgentTask(req, response);
  assert.match(response.output, /event: planning_started/);
  transitionTask(task, 'FAILED');
  emitTaskEvent(task, 'task_failed', { message: 'stopped' });
  assert.equal(response.ended, true);
  response.emit('close');
});
