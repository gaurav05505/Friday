import { useState } from 'react';
import { Check, Circle, LoaderCircle, Pause, Play, ShieldAlert, Square, X } from 'lucide-react';
import type { AgentTaskSnapshot } from '../../types/friday';

interface Props { task: AgentTaskSnapshot | null; onPause: () => Promise<void>; onResume: () => Promise<void>; onCancel: () => Promise<void>; onApprove: () => Promise<void>; onClarify: (response: string) => Promise<void>; }

const stateLabel: Record<string, string> = { IDLE: 'Queued', PLANNING: 'Planning', EXECUTING: 'Executing', OBSERVING: 'Observing', RECOVERING: 'Recovering', AWAITING_APPROVAL: 'Waiting for approval', PAUSED: 'Paused', COMPLETED: 'Completed', FAILED: 'Stopped', CANCELLED: 'Cancelled' };

export const AgentExecutionCard = ({ task, onPause, onResume, onCancel, onApprove, onClarify }: Props) => {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState('');
  if (!task) return null;
  const run = async (action: () => Promise<void>) => { if (busy) return; setBusy(true); try { await action(); } finally { setBusy(false); } };
  const active = !['COMPLETED', 'FAILED', 'CANCELLED'].includes(task.state);
  return (
    <section className="rounded-2xl border border-[#FFB020]/20 bg-[#0B0C0F]/80 p-4 shadow-[0_12px_36px_rgba(0,0,0,0.28)]" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#FFB020]">Agent execution · {stateLabel[task.state] || task.state}</p>
          <p className="mt-1 line-clamp-2 text-sm text-[#F4EFE6]">{task.originalRequest}</p>
        </div>
        {active && <div className="flex shrink-0 gap-1.5">
          {task.state === 'PAUSED' ? <button disabled={busy} onClick={() => void run(onResume)} title="Resume" className="rounded-lg border border-white/10 p-2 text-[#FFE2A8] disabled:opacity-40"><Play size={15} /></button> : task.state !== 'AWAITING_APPROVAL' && <button disabled={busy} onClick={() => void run(onPause)} title="Pause" className="rounded-lg border border-white/10 p-2 text-[#FFE2A8] disabled:opacity-40"><Pause size={15} /></button>}
          <button disabled={busy} onClick={() => void run(onCancel)} title="Cancel task" className="rounded-lg border border-[#FF4D2E]/30 p-2 text-[#FF9B83] disabled:opacity-40"><Square size={14} /></button>
        </div>}
      </div>
      {task.plan?.length > 0 && <ol className="mt-3 space-y-2">
        {task.plan.map((step, index) => <li key={`${step.id}-${index}`} className="flex items-start gap-2 text-xs">
          {step.status === 'COMPLETED' ? <Check size={14} className="mt-0.5 shrink-0 text-emerald-400" /> : step.status === 'RUNNING' ? <LoaderCircle size={14} className="mt-0.5 shrink-0 animate-spin text-[#FFB020]" /> : step.status === 'FAILED' ? <X size={14} className="mt-0.5 shrink-0 text-[#FF6B55]" /> : step.status === 'AWAITING_APPROVAL' ? <ShieldAlert size={14} className="mt-0.5 shrink-0 text-[#FFB020]" /> : <Circle size={14} className="mt-0.5 shrink-0 text-white/25" />}
          <span className={step.status === 'COMPLETED' ? 'text-white/50' : 'text-white/80'}>{step.description}</span>
        </li>)}
      </ol>}
      {task.latestObservation && <p className="mt-3 border-t border-white/5 pt-2 text-[11px] text-white/45">Observed: {task.latestObservation}</p>}
      {task.history?.length > 0 && <div className="mt-3 space-y-1 border-t border-white/5 pt-2">
        <p className="text-[10px] uppercase tracking-wider text-white/35">Recent tool results</p>
        {task.history.slice(-3).map((entry, index) => <p key={`${String(entry.step)}-${index}`} className="text-[11px] text-white/55">{String(entry.tool)} · {String(entry.result || entry.error || '')}</p>)}
      </div>}
      {task.state === 'AWAITING_APPROVAL' && task.approval && <div className="mt-3 rounded-xl border border-[#FFB020]/20 bg-[#FFB020]/[0.06] p-3">
        <p className="text-xs text-[#FFE2A8]">{task.approval.summary}</p>
        {task.approval.kind === 'clarification' ? <form className="mt-2 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (answer.trim()) void run(async () => { await onClarify(answer.trim()); setAnswer(''); }); }}>
          <input value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={1000} aria-label="Clarification answer" placeholder="Add the missing detail" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-[#FFB020]/50" />
          <button disabled={busy || !answer.trim()} className="rounded-lg bg-[#FFB020] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-40">Continue</button>
        </form> : <button disabled={busy} onClick={() => void run(onApprove)} className="mt-2 rounded-lg bg-[#FFB020] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-40">{task.approval.manual ? 'Approve and continue' : 'Approve this action'}</button>}
      </div>}
      {task.finalResult && <p className="mt-3 border-t border-white/5 pt-2 text-xs text-[#FFE2A8]">{task.finalResult}</p>}
      {task.history?.length > 0 && <p className="mt-1 text-[10px] text-white/35">{task.history.length} tool result{task.history.length === 1 ? '' : 's'} · {task.retryCount} retry{task.retryCount === 1 ? '' : 'ies'}</p>}
    </section>
  );
};
