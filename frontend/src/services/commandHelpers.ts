import type {
  AgentTaskEvent,
  AgentTaskSnapshot,
  AppIconKey,
} from '../types/friday';
import { speechService } from './speechService';

export const formatClock = (d: Date) =>
  d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function resolveAppIconKey(appId?: string): AppIconKey {
  switch (appId) {
    case 'notepad':
      return 'notepad';
    case 'calculator':
      return 'calculator';
    case 'explorer':
      return 'explorer';
    case 'vscode':
      return 'vscode';
    case 'chrome':
      return 'chrome';
    case 'terminal':
      return 'terminal';
    default:
      return 'globe';
  }
}

export function formatToolLabel(tool: string, args?: Record<string, unknown>): string {
  switch (tool) {
    case 'open_app':
      return `Opening ${String(args?.app || args?.targetPath || 'app')}`;
    case 'focus_app':
      return `Focusing ${String(args?.app || 'app')}`;
    case 'open_url':
      return `Opening ${String(args?.title || args?.url || 'website')}`;
    case 'mouse_move':
      return 'Moving mouse';
    case 'mouse_click':
      return 'Clicking mouse';
    case 'mouse_scroll':
      return 'Scrolling';
    case 'keyboard_type':
      return 'Typing text';
    case 'keyboard_press':
      return 'Pressing shortcut';
    case 'take_screenshot':
      return 'Capturing screen';
    case 'describe_screen':
      return 'Describing screen';
    case 'analyze_screen':
      return 'Analyzing screen';
    case 'locate_element':
      return `Locating ${String(args?.query || 'element')}`;
    case 'click_element':
      return `Clicking ${String(args?.query || 'element')}`;
    case 'type_into_element':
      return `Typing into ${String(args?.query || 'element')}`;
    default:
      return 'Controlling PC';
  }
}

export const VISION_TOOLS = new Set([
  'describe_screen',
  'analyze_screen',
  'locate_element',
  'click_element',
  'type_into_element',
]);

export function isAutonomousRequest(text: string) {
  return /\b(and then|then|after that|research|read the|summari[sz]e|open .+ and|search .+ and)\b/i.test(
    text
  );
}

export function enqueueSpeechSentences(text: string, onQueueIdle: () => void) {
  const sentences =
    text
      .match(/[^.!?]+(?:[.!?]+|$)/g)
      ?.map((part) => part.trim())
      .filter(Boolean) || [text];
  sentences.forEach((sentence, index) =>
    speechService.enqueueSpeech(
      sentence,
      index === sentences.length - 1 ? onQueueIdle : undefined
    )
  );
}

export function applyAgentEventToSnapshot(
  current: AgentTaskSnapshot | null,
  event: AgentTaskEvent
): AgentTaskSnapshot {
  const base: AgentTaskSnapshot =
    current?.id === event.taskId
      ? current
      : {
          id: event.taskId,
          originalRequest: String(event.request || ''),
          objective: '',
          plan: [],
          currentStep: 0,
          completedSteps: [],
          failedSteps: [],
          history: [],
          latestObservation: null,
          retryCount: 0,
          state: 'PLANNING',
          startedAt: new Date().toISOString(),
          completedAt: null,
          finalResult: null,
          lastEventSequence: 0,
          approval: null,
        };

  if (event.type === 'task_snapshot' && event.task && typeof event.task === 'object') {
    return event.task as AgentTaskSnapshot;
  }

  const next = { ...base };
  switch (event.type) {
    case 'task_started':
      next.state = 'PLANNING';
      next.originalRequest = String(event.request || next.originalRequest);
      break;
    case 'task_queued':
      next.state = 'IDLE';
      next.originalRequest = String(event.request || next.originalRequest);
      break;
    case 'planning_started':
      next.state = 'PLANNING';
      break;
    case 'plan_created':
    case 'plan_updated':
      next.state = 'EXECUTING';
      next.objective = String(event.objective || next.objective);
      next.plan = (event.plan as AgentTaskSnapshot['plan']) || next.plan;
      break;
    case 'step_started':
      next.state = 'EXECUTING';
      next.currentStep = Number(event.step || 0);
      next.plan = next.plan.map((step, index) => ({
        ...step,
        status: index + 1 === next.currentStep ? 'RUNNING' : step.status,
      }));
      break;
    case 'tool_called':
      next.state = 'EXECUTING';
      break;
    case 'tool_completed':
      next.history = [
        ...next.history,
        {
          step: event.step,
          tool: event.tool,
          ok: event.ok,
          result: (event.result as { message?: string })?.message || event.result,
        },
      ];
      if (event.ok === false) {
        next.history[next.history.length - 1].error =
          (event.result as { message?: string })?.message || 'Tool failed.';
      }
      break;
    case 'observation_received':
      next.state = 'OBSERVING';
      next.latestObservation = String(event.observation || '');
      break;
    case 'step_completed':
      next.completedSteps = [...new Set([...next.completedSteps, Number(event.step)])];
      next.plan = next.plan.map((step, index) => ({
        ...step,
        status: index + 1 === Number(event.step) ? 'COMPLETED' : step.status,
      }));
      break;
    case 'recovery_started':
      next.state = 'RECOVERING';
      break;
    case 'approval_required':
      next.state = 'AWAITING_APPROVAL';
      next.approval = {
        summary: String(event.summary || 'Approval required.'),
        manual: !event.toolConfirmation,
        kind: 'approval',
      };
      break;
    case 'clarification_required':
      next.state = 'AWAITING_APPROVAL';
      next.approval = {
        summary: String(event.question || 'Please clarify the task.'),
        manual: true,
        kind: 'clarification',
      };
      break;
    case 'clarification_received':
      next.state = 'PLANNING';
      next.approval = null;
      break;
    case 'task_paused':
      next.state = 'PAUSED';
      break;
    case 'task_resumed':
      next.state = 'EXECUTING';
      break;
    case 'task_completed':
      next.state = 'COMPLETED';
      next.completedAt = String(event.timestamp || new Date().toISOString());
      next.finalResult = String(event.message || 'Task completed.');
      break;
    case 'task_failed':
      next.state = 'FAILED';
      next.completedAt = String(event.timestamp || new Date().toISOString());
      next.finalResult = String(event.message || 'Task stopped safely.');
      break;
    case 'task_cancelled':
      next.state = 'CANCELLED';
      next.completedAt = String(event.timestamp || new Date().toISOString());
      next.finalResult = String(event.message || 'Task cancelled.');
      break;
  }
  return next;
}
