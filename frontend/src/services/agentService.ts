import type { AgentTaskEvent, AgentTaskSnapshot } from '../types/friday';

const API_BASE = import.meta.env.DEV ? '/api/agent' : 'http://localhost:5000/api/agent';
const ACTIVE_TASK_KEY = 'friday.agent.activeTask.v1';

async function post(path: string, body: Record<string, unknown> = {}): Promise<AgentTaskSnapshot> {
  const response = await fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Agent request failed (${response.status}).`);
  return data.task as AgentTaskSnapshot;
}

async function consume(response: Response, onEvent: (event: AgentTaskEvent) => void): Promise<void> {
  if (!response.ok || !response.body) throw new Error(`Agent stream HTTP ${response.status}.`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      const line = block.split(/\r?\n/).find((item) => item.startsWith('data:'));
      if (!line) continue;
      const eventName = block.split(/\r?\n/).find((item) => item.startsWith('event:'))?.slice(6).trim();
      try {
        const payload = JSON.parse(line.slice(5).trim()) as AgentTaskEvent & { task?: AgentTaskSnapshot };
        onEvent(payload.type ? payload : { ...payload, taskId: payload.taskId || payload.task?.id || '', type: eventName || 'message' });
      } catch { /* Ignore malformed progress data. */ }
    }
  }
}

export const agentService = {
  async execute(objective: string, onEvent: (event: AgentTaskEvent) => void, onTaskId?: (id: string) => void): Promise<void> {
    const response = await fetch(`${API_BASE}/execute`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ objective }) });
    let taskId = '';
    let cursor = 0;
    const receive = (event: AgentTaskEvent) => { taskId = event.taskId || taskId; cursor = Math.max(cursor, Number(event.sequence || 0)); onEvent(event); };
    taskId = response.headers.get('X-Task-Id') || '';
    if (taskId) { onTaskId?.(taskId); try { if (typeof window !== 'undefined') sessionStorage.setItem(ACTIVE_TASK_KEY, taskId); } catch { /* Task progress still works if browser storage is unavailable. */ } }
    try { await consume(response, receive); }
    catch (initialError) {
      if (!taskId) throw initialError;
      for (let attempt = 0; attempt < 3; attempt++) {
        const task = await this.getTask(taskId);
        if (['COMPLETED', 'FAILED', 'CANCELLED', 'AWAITING_APPROVAL'].includes(task.state)) return;
        try { await this.streamTask(taskId, cursor, receive); return; } catch { await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1))); }
      }
      throw initialError;
    }
  },
  async getTask(id: string): Promise<AgentTaskSnapshot> {
    const response = await fetch(`${API_BASE}/tasks/${encodeURIComponent(id)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to reconnect to agent task.');
    return data.task as AgentTaskSnapshot;
  },
  loadActiveTaskId(): string | null { try { return typeof window === 'undefined' ? null : sessionStorage.getItem(ACTIVE_TASK_KEY); } catch { return null; } },
  clearActiveTaskId() { try { if (typeof window !== 'undefined') sessionStorage.removeItem(ACTIVE_TASK_KEY); } catch { /* Ignore unavailable storage. */ } },
  async streamTask(id: string, after: number, onEvent: (event: AgentTaskEvent) => void): Promise<void> {
    const response = await fetch(`${API_BASE}/tasks/${encodeURIComponent(id)}/events?after=${after}`);
    await consume(response, onEvent);
  },
  pause(id: string) { return post(`/tasks/${encodeURIComponent(id)}/pause`); },
  resume(id: string) { return post(`/tasks/${encodeURIComponent(id)}/resume`); },
  cancel(id: string) { return post(`/tasks/${encodeURIComponent(id)}/cancel`); },
  async approve(id: string, onEvent: (event: AgentTaskEvent) => void) {
    const task = await post(`/tasks/${encodeURIComponent(id)}/approve`);
    if (!['FAILED', 'CANCELLED'].includes(task.state)) await this.streamTask(id, task.lastEventSequence, onEvent);
    return task;
  },
  async respond(id: string, response: string, onEvent: (event: AgentTaskEvent) => void) {
    const task = await post(`/tasks/${encodeURIComponent(id)}/respond`, { response });
    await this.streamTask(id, task.lastEventSequence, onEvent);
  },
};
