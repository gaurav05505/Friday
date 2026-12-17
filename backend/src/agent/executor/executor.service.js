import { registerAbortController, getSecurityState } from '../../service/computer/security.service.js';
import { dispatchAgentTool } from '../tools/toolRegistry.js';
import { createPlan, evaluateStep } from '../planner/planner.service.js';
import { emitTaskEvent, transitionTask, isTaskCancelled } from '../memory/taskContext.service.js';
import { shouldRetryTool } from '../recovery/retryManager.js';
import { actionApprovalSignature, requiresHumanApproval } from '../recovery/actionApproval.js';

const MAX_DURATION_MS = Number(process.env.FRIDAY_AGENT_MAX_DURATION_MS || 240000);
const MAX_STEPS = Number(process.env.FRIDAY_AGENT_MAX_STEPS || 12);
const MAX_RETRIES = Number(process.env.FRIDAY_AGENT_MAX_RETRIES || 1);
const OBSERVATION_TOOLS = new Set(['open_app', 'open_url', 'click_element', 'type_into_element', 'keyboard_press', 'mouse_click', 'mouse_scroll', 'keyboard_type']);
const DIRECT_INPUT_TOOLS = new Set(['keyboard_type', 'keyboard_press', 'mouse_move', 'mouse_click', 'mouse_scroll']);
const READ_ONLY_TOOLS = new Set(['describe_screen', 'analyze_screen', 'locate_element', 'get_cursor_position', 'take_screenshot']);

function toolTimeoutMs(toolName) {
  if (toolName === 'click_element' || toolName === 'type_into_element') return 75000;
  if (toolName === 'describe_screen' || toolName === 'analyze_screen' || toolName === 'locate_element') return 45000;
  return 30000;
}
async function withToolTimeout(task, operation, ms) {
  let timer;
  let timedOut = false;
  const outcome = await Promise.race([
    operation.then((value) => ({ value }), (error) => ({ error })),
    new Promise((resolve) => { timer = setTimeout(() => { timedOut = true; resolve({ timeout: true }); }, ms); }),
  ]);
  clearTimeout(timer);
  if (timedOut) {
    task.timeoutExceeded = true;
    task.abortController.abort(new Error('Tool execution timed out.'));
    // Do not release the desktop task lock while an uninterruptible native UI call is still running.
    await operation.catch(() => {});
    throw new Error('Tool execution timed out.');
  }
  if (outcome.error) throw outcome.error;
  return outcome.value;
}

function publicResult(result) {
  if (!result || typeof result !== 'object') return { message: String(result ?? 'Tool completed.') };
  return { ok: result.ok !== false, message: result.message || result.description || result.summary || 'Tool completed.',
    appId: result.appId, appName: result.appName, activeApplication: result.activeApplication,
    filename: result.filename, element: result.element ? { label: result.element.label, confidence: result.element.confidence } : undefined };
}
const publicPlan = (steps) => steps.map(({ id, description, tool, successCondition, status }) => ({ id, description, tool, successCondition, status }));

function actionIdentity(step) {
  if (step.tool === 'open_app') return `open_app:${String(step.args?.app || '').trim().toLowerCase()}:${String(step.args?.targetPath || '').trim().toLowerCase()}`;
  if (step.tool === 'open_url') return `open_url:${String(step.args?.url || '').trim().toLowerCase()}`;
  if (step.tool === 'keyboard_type') return `keyboard_type:${String(step.args?.text || '')}`;
  if (step.tool === 'type_into_element') return `type_into_element:${String(step.args?.query || '').trim().toLowerCase()}:${String(step.args?.text || '')}`;
  if (step.tool === 'click_element') return `click_element:${String(step.args?.query || '').trim().toLowerCase()}:${String(step.args?.button || 'left').toLowerCase()}`;
  const normalizedArgs = Object.fromEntries(Object.entries(step.args || {}).sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => [key,
    typeof value === 'string' && ['app', 'query', 'targetPath', 'button', 'direction'].includes(key) ? value.trim().toLowerCase() : value]));
  return `${step.tool}:${JSON.stringify(normalizedArgs)}`;
}

function checkStop(task, deadline) {
  if (task.timeoutExceeded) throw new Error('Tool execution timed out.');
  if (isTaskCancelled(task)) throw new Error('Task cancelled by user.');
  if (Date.now() >= deadline) throw new Error('Maximum task duration exceeded.');
  if (task.pauseRequested) { transitionTask(task, 'PAUSED'); emitTaskEvent(task, 'task_paused'); }
}

async function prepareRevisedPlan(task, signal) {
  const revised = await createPlan(task.originalRequest, { observation: task.latestObservation, history: task.history, completedActions: task.successfulActions.map((item) => ({ tool: item.tool, description: item.description })) }, signal);
  if (revised.steps.length > MAX_STEPS) throw new Error(`Revised plan exceeds the ${MAX_STEPS}-step limit.`);
  transitionTask(task, 'PLANNING');
  task.objective = revised.objective;
  task.plan = revised.steps.filter((step) => READ_ONLY_TOOLS.has(step.tool) || !task.successfulActions.some((done) => done.identity === actionIdentity(step)));
  task.completedSteps = [];
  task.objectiveVerified = false;
  if (revised.needsClarification) {
    task.approval = { summary: revised.clarificationQuestion, manual: true, kind: 'clarification' };
    transitionTask(task, 'AWAITING_APPROVAL'); emitTaskEvent(task, 'clarification_required', { question: revised.clarificationQuestion });
    return false;
  }
  if (revised.approvalRequired) {
    task.approval = { summary: revised.approvalSummary || 'This revised plan needs approval.', manual: true, kind: 'planner' };
    transitionTask(task, 'AWAITING_APPROVAL'); emitTaskEvent(task, 'approval_required', { summary: task.approval.summary });
    return false;
  }
  if (task.plan.length === 0) {
    task.finalResult = 'I could not verify the earlier action, and I will not repeat it. I stopped safely.';
    transitionTask(task, 'FAILED'); emitTaskEvent(task, 'task_failed', { message: task.finalResult });
    return false;
  }
  emitTaskEvent(task, 'plan_updated', { objective: task.objective, plan: publicPlan(task.plan) });
  transitionTask(task, 'EXECUTING');
  return true;
}

async function waitIfPaused(task) {
  while (task.pauseRequested && !isTaskCancelled(task)) await new Promise((resolve) => setTimeout(resolve, 200));
  if (task.state === 'PAUSED') { transitionTask(task, 'EXECUTING'); emitTaskEvent(task, 'task_resumed'); }
}

export async function executeTask(task, { resume = false, replan = false } = {}) {
  const signal = task.abortController.signal;
  const unregister = registerAbortController(task.abortController);
  const started = Date.now();
  const deadline = started + MAX_DURATION_MS;
  emitTaskEvent(task, 'task_started', { request: task.originalRequest });
  try {
    let plan;
    if (!resume || replan) {
      if (resume && replan) emitTaskEvent(task, 'planning_started');
      else {
      transitionTask(task, 'PLANNING');
      emitTaskEvent(task, 'planning_started');
      }
      plan = await createPlan(task.originalRequest, resume ? { approvedAction: task.approvedAction, userClarification: task.userClarification, history: task.history, observation: task.latestObservation } : {}, signal);
      if (plan.steps.length > MAX_STEPS) throw new Error(`Plan exceeds the ${MAX_STEPS}-step limit.`);
      task.plan = plan.steps;
      task.objective = plan.objective;
      emitTaskEvent(task, 'plan_created', { objective: task.objective, plan: publicPlan(task.plan) });
      if (plan.needsClarification) {
        task.approval = { summary: plan.clarificationQuestion, manual: true, kind: 'clarification' };
        transitionTask(task, 'AWAITING_APPROVAL'); emitTaskEvent(task, 'clarification_required', { question: plan.clarificationQuestion }); return;
      }
      if (plan.approvalRequired) {
        task.approval = { summary: plan.approvalSummary || 'This task needs approval for a sensitive action.', manual: true, kind: 'planner' };
        transitionTask(task, 'AWAITING_APPROVAL');
        emitTaskEvent(task, 'approval_required', { summary: task.approval.summary });
        return;
      }
      task.approvedAction = null;
      task.userClarification = null;
      transitionTask(task, 'EXECUTING');
    } else {
      plan = { steps: task.plan, objective: task.objective };
      if (task.state !== 'EXECUTING') throw new Error('Task is not ready to resume.');
    }
    let replans = 0;
    for (let i = task.completedSteps.length; i < task.plan.length; i++) {
      checkStop(task, deadline);
      await waitIfPaused(task);
      const step = task.plan[i];
      task.currentStep = i + 1;
      const signature = actionApprovalSignature(step);
      if (requiresHumanApproval(task.originalRequest, step) && task.approvedActionSignature !== signature) {
        step.status = 'AWAITING_APPROVAL'; task.pendingStep = i;
        task.approval = { summary: `Please confirm this action: ${step.description}`, manual: true, kind: 'action' };
        transitionTask(task, 'AWAITING_APPROVAL');
        emitTaskEvent(task, 'approval_required', { step: i + 1, summary: task.approval.summary, manualApproval: true });
        return;
      }
      step.status = 'RUNNING';
      emitTaskEvent(task, 'step_started', { step: i + 1, totalSteps: task.plan.length, description: step.description, tool: step.tool });
      if (DIRECT_INPUT_TOOLS.has(step.tool) && (!task.latestObservation || task.latestObservation.startsWith('Observation unavailable:'))) {
        transitionTask(task, 'OBSERVING');
        try {
          const state = await withToolTimeout(task, dispatchAgentTool('describe_screen', { question: 'Describe the current application and focused input area before I interact with it.' }, { signal, includeBase64: false }), Math.min(toolTimeoutMs('describe_screen'), Math.max(1000, deadline - Date.now())));
          task.latestObservation = state?.description || state?.summary || state?.message || '';
          if (!task.latestObservation || !state?.ok) throw new Error('The current screen could not be verified.');
          emitTaskEvent(task, 'observation_received', { step: i + 1, observation: task.latestObservation });
          transitionTask(task, 'EXECUTING');
        } catch (error) {
          if (isTaskCancelled(task)) throw error;
          task.latestObservation = `Observation unavailable: ${error.message}`;
          task.finalResult = 'I could not verify the current window, so I stopped before sending input.';
          transitionTask(task, 'RECOVERING'); transitionTask(task, 'FAILED');
          emitTaskEvent(task, 'task_failed', { message: task.finalResult }); return;
        }
      }
      let result;
      let attempt = 0;
      while (true) {
        checkStop(task, deadline);
        await waitIfPaused(task);
        task.approvedActionSignature = null;
        emitTaskEvent(task, 'tool_called', { step: i + 1, tool: step.tool });
        try {
          result = await withToolTimeout(task, dispatchAgentTool(step.tool, step.args, { signal, includeBase64: false }), Math.min(toolTimeoutMs(step.tool), Math.max(1000, deadline - Date.now())));
          task.history.push({ step: i + 1, tool: step.tool, ok: result?.ok !== false, result: result?.message || result?.summary || 'Tool completed.' });
          if (result?.ok === true && !READ_ONLY_TOOLS.has(step.tool)) task.successfulActions.push({ identity: actionIdentity(step), tool: step.tool, description: step.description });
          emitTaskEvent(task, 'tool_completed', { step: i + 1, tool: step.tool, ok: result?.ok !== false, result: publicResult(result) });
          break;
        } catch (error) {
          task.history.push({ step: i + 1, tool: step.tool, ok: false, error: error.message });
          emitTaskEvent(task, 'tool_completed', { step: i + 1, tool: step.tool, ok: false, result: { ok: false, message: error.message } });
          if (shouldRetryTool(step.tool, attempt, MAX_RETRIES, isTaskCancelled(task))) { attempt++; task.retryCount++; continue; }
          result = { ok: false, error: error.message };
          break;
        }
      }
      if (result?.requiresConfirmation) {
        step.status = 'AWAITING_APPROVAL';
        task.approval = result.confirmation;
        task.pendingStep = i;
        transitionTask(task, 'AWAITING_APPROVAL');
        emitTaskEvent(task, 'approval_required', { step: i + 1, summary: result.confirmation.summary, toolConfirmation: true });
        return;
      }
      checkStop(task, deadline);
      await waitIfPaused(task);
      if (OBSERVATION_TOOLS.has(step.tool)) {
        if (result?.verification?.ok && result?.verification?.observation) {
          task.latestObservation = result.verification.observation;
          emitTaskEvent(task, 'observation_received', { step: i + 1, observation: task.latestObservation });
        } else {
          transitionTask(task, 'OBSERVING');
          try {
            const observation = await withToolTimeout(task, dispatchAgentTool('describe_screen', { question: `Did this action succeed? Expected: ${step.successCondition}` }, { signal, includeBase64: false }), Math.min(toolTimeoutMs('describe_screen'), Math.max(1000, deadline - Date.now())));
            task.latestObservation = observation?.description || observation?.summary || observation?.message || JSON.stringify(observation).slice(0, 1500);
            emitTaskEvent(task, 'observation_received', { step: i + 1, observation: task.latestObservation });
          } catch (error) { task.latestObservation = `Observation unavailable: ${error.message}`; }
        }
      }
      const evaluation = await evaluateStep(
        {
          objective: task.objective,
          step,
          stepNumber: i + 1,
          totalSteps: task.plan.length,
          nextStep: task.plan[i + 1] || null,
          result,
          history: task.history,
          observation: task.latestObservation,
        },
        signal
      );
      task.objectiveVerified = evaluation.complete === true;
      if (evaluation.complete && evaluation.message) task.finalSummary = evaluation.message;
      if (result?.ok === false && evaluation.success) {
        emitTaskEvent(task, 'step_completed', { step: i + 1, totalSteps: task.plan.length, message: evaluation.message || 'The current screen confirms the step completed.' });
      }
      if (!evaluation.success) {
        task.failedSteps.push({ step: i + 1, error: evaluation.message || 'Step success could not be verified.' });
        step.status = 'FAILED';
        transitionTask(task, 'RECOVERING');
        emitTaskEvent(task, 'recovery_started', { step: i + 1, message: evaluation.message || 'Step success could not be verified.' });
        if (replans >= 1 || !evaluation.needsReplan) { task.finalResult = evaluation.message || `I could not verify step ${i + 1}; I stopped safely.`; transitionTask(task, 'FAILED'); emitTaskEvent(task, 'task_failed', { message: task.finalResult }); return; }
        if (!await prepareRevisedPlan(task, signal)) return;
        i = -1; replans++; continue;
      }
      step.status = 'COMPLETED';
      task.completedSteps.push(i + 1);
      emitTaskEvent(task, 'step_completed', { step: i + 1, totalSteps: task.plan.length, message: evaluation.message || step.successCondition });
      if (evaluation.complete) {
        for (let j = i + 1; j < task.plan.length; j++) task.plan[j].status = 'SKIPPED';
        break;
      }
      if (task.state === 'OBSERVING') transitionTask(task, 'EXECUTING');
      const shouldReplanForRemainingWork =
        (evaluation.needsReplan && i < task.plan.length - 1) ||
        (evaluation.nextStepValid === false && i < task.plan.length - 1) ||
        (!evaluation.complete && i === task.plan.length - 1);
      if (shouldReplanForRemainingWork) {
        if (replans >= 1) {
          if (i === task.plan.length - 1) break;
          task.finalResult = 'The desktop changed again after replanning. I stopped safely.';
          transitionTask(task, 'FAILED');
          emitTaskEvent(task, 'task_failed', { message: task.finalResult });
          return;
        }
        transitionTask(task, 'RECOVERING');
        emitTaskEvent(task, 'recovery_started', {
          step: i + 1,
          message:
            evaluation.message ||
            (i === task.plan.length - 1
              ? 'Objective still needs another step on the current screen.'
              : 'The next planned step no longer fits the current screen.'),
        });
        if (!await prepareRevisedPlan(task, signal)) return;
        replans++; i = -1;
      }
    }
    if (task.state === 'EXECUTING' || task.state === 'OBSERVING') {
      if (!task.objectiveVerified) {
        task.finalResult = task.finalSummary || 'The planned steps ran, but I could not verify that the full objective was met.';
        transitionTask(task, 'FAILED'); emitTaskEvent(task, 'task_failed', { message: task.finalResult });
      } else {
        task.finalResult = task.finalSummary || `Completed: ${task.objective}`;
        transitionTask(task, 'COMPLETED'); emitTaskEvent(task, 'task_completed', { message: task.finalResult, history: task.history });
      }
    }
  } catch (error) {
    task.finalResult = isTaskCancelled(task) ? 'Task cancelled.' : error.message || 'Task failed.';
    if (!['CANCELLED', 'FAILED', 'COMPLETED'].includes(task.state)) transitionTask(task, isTaskCancelled(task) ? 'CANCELLED' : 'FAILED');
    emitTaskEvent(task, isTaskCancelled(task) ? 'task_cancelled' : 'task_failed', { message: task.finalResult });
  } finally { unregister(); }
}
