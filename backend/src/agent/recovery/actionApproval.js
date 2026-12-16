const APPROVAL_ACTIONS = new Set(['click_element', 'type_into_element', 'mouse_click', 'keyboard_type', 'keyboard_press']);
const SENSITIVE_INTENT = /\b(delete|remove|uninstall|format|shut\s*down|restart|sign\s*out|log\s*out|send|submit|purchase|buy|pay|post|publish|transfer)\b/i;

export function requiresHumanApproval(objective, step) {
  return APPROVAL_ACTIONS.has(step.tool) && SENSITIVE_INTENT.test(`${objective} ${step.description}`);
}

export function actionApprovalSignature(step) { return `${step.id}:${step.tool}:${step.description}`; }
