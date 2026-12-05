const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface IAiService {
  generateReply(prompt: string): Promise<string>;
}

const CANNED_RESPONSES: Array<{ match: (p: string) => boolean; reply: () => string }> = [
  {
    match: (p) => p.includes('hello') || p.includes('hey') || p.includes('hi friday'),
    reply: () => 'Online and standing by. What would you like me to handle?',
  },
  {
    match: (p) => p.includes('how are you') || p.includes('status'),
    reply: () =>
      'All core routines are operating smoothly. Telemetry, voice recognition, and quick launchers are ready.',
  },
  {
    match: (p) => p.includes('who are you') || p.includes('what can you do'),
    reply: () =>
      'I am FRIDAY — your personal command interface. Try "open youtube", "open spotify", "open vs code", "search artificial intelligence", or ask for the time and date.',
  },
  {
    match: (p) => p.includes('briefing') || p.includes('summary') || p.includes('schedule'),
    reply: () =>
      'Simulated briefing: No urgent alerts on deck. Focus mode is optimal, memory pressure is nominal, and your workspace tools are one command away.',
  },
  {
    match: (p) => p.includes('thank'),
    reply: () => 'Always a pleasure. Let me know if you need anything else.',
  },
];

/**
 * Simulated AI conversation service.
 * Replace generateReply() with a real LLM API call when connecting a backend.
 */
export const aiService: IAiService = {
  async generateReply(prompt: string): Promise<string> {
    const normalized = prompt.toLowerCase().trim();
    await delay(550 + Math.floor(Math.random() * 350));

    const match = CANNED_RESPONSES.find((entry) => entry.match(normalized));
    if (match) return match.reply();

    return `Simulated response: I noted "${prompt}". Connect aiService.ts to your model endpoint to unlock live reasoning.`;
  },
};
