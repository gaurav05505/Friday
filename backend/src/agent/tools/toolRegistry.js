import { AI_COMPUTER_TOOLS, executeComputerTool } from '../../service/computer/computer.service.js';

const definitions = new Map(AI_COMPUTER_TOOLS.map((item) => [item.function.name, item.function]));

export function listAgentTools() {
  return [...definitions.values()].map(({ name, description, parameters }) => ({ name, description, parameters }));
}

const stringFields = {
  describe_screen: ['question'], analyze_screen: ['focus'], locate_element: ['query'],
  click_element: ['query', 'button'], type_into_element: ['query', 'text'],
  open_app: ['app', 'targetPath'], open_url: ['url', 'title'], mouse_scroll: ['direction'], keyboard_type: ['text'],
  take_screenshot: [], get_cursor_position: [],
};

export function validateToolCall(name, args) {
  const definition = definitions.get(name);
  if (!definition) throw new Error(`Tool "${name}" is not registered.`);
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Tool arguments must be an object.');
  const properties = definition.parameters?.properties || {};
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(properties, key)) throw new Error(`Unexpected argument "${key}" for ${name}.`);
  }
  for (const key of definition.parameters?.required || []) {
    if (!Object.hasOwn(args, key)) throw new Error(`Missing required argument "${key}" for ${name}.`);
  }
  for (const [key, value] of Object.entries(args)) {
    const schema = properties[key];
    if (schema.type === 'string' && typeof value !== 'string') throw new Error(`Argument "${key}" must be text.`);
    if (schema.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error(`Argument "${key}" must be a finite number.`);
    if (schema.type === 'boolean' && typeof value !== 'boolean') throw new Error(`Argument "${key}" must be true or false.`);
    if (schema.type === 'array' && (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))) throw new Error(`Argument "${key}" must be a list of text values.`);
    if (schema.enum && !schema.enum.includes(value)) throw new Error(`Invalid value for "${key}".`);
  }
  for (const key of stringFields[name] || []) {
    if (args[key] !== undefined && typeof args[key] !== 'string') throw new Error(`Argument "${key}" must be text.`);
  }
  if (['locate_element', 'click_element'].includes(name) && !args.query?.trim()) throw new Error(`Tool ${name} needs a non-empty query.`);
  if (name === 'type_into_element' && (!args.query?.trim() || typeof args.text !== 'string')) throw new Error('type_into_element needs a query and text.');
  if (name === 'open_app' && !args.app?.trim() && !args.targetPath?.trim()) throw new Error('open_app needs an app name or target path.');
  if (name === 'open_url' && !args.url?.trim()) throw new Error('open_url needs a URL.');
  if (name === 'mouse_move') {
    const hasX = args.x !== undefined; const hasY = args.y !== undefined;
    if (Boolean(args.preset) === (hasX && hasY) || hasX !== hasY) throw new Error('mouse_move needs either a preset or both coordinates.');
  }
  if (name === 'mouse_click' && ((args.x === undefined) !== (args.y === undefined))) throw new Error('mouse_click needs both coordinates or neither.');
  if (name === 'keyboard_press' && !args.keys) throw new Error('keyboard_press needs keys.');
  if (name === 'mouse_scroll' && !args.direction) throw new Error('mouse_scroll needs a direction.');
  if (name === 'keyboard_type' && (args.text.length === 0 || args.text.length > 2000)) throw new Error('Text must contain 1 to 2000 characters.');
  if (name === 'type_into_element' && (args.text.length === 0 || args.text.length > 2000)) throw new Error('Text must contain 1 to 2000 characters.');
  if (name === 'click_element' && args.button && !['left', 'right', 'middle'].includes(args.button)) throw new Error('Invalid mouse button.');
  return args;
}

export async function dispatchAgentTool(name, args, options = {}) {
  validateToolCall(name, args);
  if (name === 'take_screenshot') args = { ...args, save: false };
  return executeComputerTool(name, args, options);
}
