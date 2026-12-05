import { useMemo, useState } from 'react';
import { Check, Copy, Search, Trash2 } from 'lucide-react';
import type { TranscriptEntry } from '../types/friday';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';

interface ChatLogViewProps {
  entries: TranscriptEntry[];
  onClear: () => void;
}

export const ChatLogView = ({ entries, onClear }: ChatLogViewProps) => {
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.text.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
            Conversation Archive
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
            AI Response Log
          </h1>
          <p className="text-sm text-[#8C867A] mt-1">
            Persisted locally in <code className="text-[#FFE2A8]">localStorage</code>. Searchable across all prompts and replies.
          </p>
        </div>

        <MagneticButton
          type="button"
          onClick={onClear}
          disabled={entries.length === 0}
          className="inline-flex items-center gap-2 rounded-2xl border border-[#FF4D2E]/35 bg-[#FF4D2E]/10 hover:bg-[#FF4D2E]/20 disabled:opacity-35 px-4 py-2 text-xs font-medium text-[#FFE2A8] transition-colors"
        >
          <Trash2 size={14} />
          <span>Clear History</span>
        </MagneticButton>
      </div>

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search
          size={15}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C867A]"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chat log..."
          className="w-full rounded-2xl border border-[rgba(255,200,120,0.14)] bg-white/[0.04] backdrop-blur-xl pl-10 pr-4 py-2.5 text-sm text-[#F4EFE6] placeholder-[#8C867A] focus:outline-none focus:border-[#FFB020]/50"
        />
      </div>

      <GlassCard className="p-5">
        {filtered.length === 0 ? (
          <p className="text-sm text-[#8C867A] py-8 text-center">
            {entries.length === 0
              ? 'No messages logged yet.'
              : 'No entries match your search.'}
          </p>
        ) : (
          <div className="space-y-3 max-h-[58vh] overflow-y-auto friday-scroll pr-1">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-2xl border p-4 ${
                  entry.role === 'assistant'
                    ? 'border-[rgba(255,200,120,0.16)] bg-white/[0.03]'
                    : 'border-white/[0.06] bg-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`font-mono-tech text-[11px] uppercase tracking-[0.18em] ${
                      entry.role === 'assistant' ? 'text-[#FFB020]' : 'text-[#8C867A]'
                    }`}
                  >
                    {entry.role === 'assistant' ? 'FRIDAY' : 'OPERATOR'}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tech text-[11px] text-[#8C867A]">
                      {entry.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.id, entry.text)}
                      className="text-[#8C867A] hover:text-[#FFE2A8] transition-colors cursor-pointer"
                      title="Copy message"
                    >
                      {copiedId === entry.id ? (
                        <Check size={14} className="text-[#FFB020]" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#F4EFE6] leading-relaxed">{entry.text}</p>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
