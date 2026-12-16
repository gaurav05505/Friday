import { validateToolCall } from '../tools/toolRegistry.js';

const TERMINAL_STATES = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
const ALLOWED_STATES = new Set(['IDLE', 'PLANNING', 'AWAITING_APPROVAL', 'EXECUTING', 'OBSERVING', 'RECOVERING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED']);

export function validatePlan(value, maxSteps = 12) {
  const plan = typeof value === 'string' ? JSON.parse(value) : value;
  if (!plan || typeof plan !== 'object' || typeof plan.objective !== 'string' || !plan.objective.trim()) throw new Error('Planner returned no objective.');
  if (!Array.isArray(plan.steps) || plan.steps.length < 1 || plan.steps.length > maxSteps) throw new Error(`Plan must contain 1 to ${maxSteps} steps.`);
  const ids = new Set();
  const steps = plan.steps.map((step, index) => {
    if (!step || typeof step !== 'object') throw new Error(`Invalid step ${index + 1}.`);
    const id = String(step.id ?? index + 1);
    if (ids.has(id)) throw new Error(`Duplicate step id ${id}.`);
    ids.add(id);
    if (typeof step.description !== 'string' || !step.description.trim()) throw new Error(`Step ${id} has no description.`);
    if (typeof step.successCondition !== 'string' || !step.successCondition.trim()) throw new Error(`Step ${id} has no success condition.`);
    validateToolCall(step.tool, step.args || {});
    return { id, description: step.description.trim().slice(0, 500), tool: step.tool, args: step.args || {}, successCondition: step.successCondition.trim().slice(0, 500), status: 'PENDING' };
  });
  return { objective: plan.objective.trim().slice(0, 1000), steps };
}

export function isTerminalTaskState(state) { return TERMINAL_STATES.has(state); }
export function isValidTaskState(state) { return ALLOWED_STATES.has(state); }
