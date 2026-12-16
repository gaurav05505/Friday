export const SAFE_RETRY_TOOLS = new Set(['describe_screen', 'analyze_screen', 'locate_element', 'get_cursor_position', 'take_screenshot']);

export function shouldRetryTool(tool, attempt, maxRetries, cancelled = false) {
  return !cancelled && attempt < maxRetries && SAFE_RETRY_TOOLS.has(tool);
}
