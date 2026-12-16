import { useEffect, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import type { TranscriptEntry } from '../../types/friday';
import { GlassCard } from '../ui/GlassCard';

interface TranscriptCardProps {
  entries: TranscriptEntry[];
  onOpenChatLog?: () => void;
}

function TypewriterText({ text }: { text: string }) {
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    if (!text) return;

    const interval = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= text.length) {
          clearInterval(interval);
          return prev;
        }
        return prev + 2;
      });
    }, 16);

    return () => clearInterval(interval);
  }, [text]);

  return (
    <span>
      {text.slice(0, visibleCount)}
      {visibleCount < text.length && (
        <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#FFB020] animate-pulse" />
      )}
    </span>
  );
}

export const TranscriptCard = ({ entries, onOpenChatLog }: TranscriptCardProps) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const recent = entries.slice(0, 5);
  const latestAssistantId = entries.find((e) => e.role === 'assistant')?.id;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <GlassCard className="p-4 flex-1 min-h-[150px] flex flex-col" delay={0.22}>
      <div className="flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-[#FFB020]" />
          <h2 className="font-display text-sm font-semibold tracking-wide text-[#F4EFE6]">
            Live Transcript
          </h2>
        </div>

        {onOpenChatLog && (
          <button
            type="button"
            onClick={onOpenChatLog}
            className="font-mono-tech text-[11px] text-[#8C867A] hover:text-[#FFE2A8] transition-colors cursor-pointer"
          >
            View all
          </button>
        )}
      </div>

      <div className="friday-scroll flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
        {recent.length === 0 ? (
          <p className="text-xs text-[#8C867A] py-4">
            Awaiting your first directive...
          </p>
        ) : (
          recent.map((entry) => {
            const isAssistant = entry.role === 'assistant';
            const isLatestAssistant = isAssistant && entry.id === latestAssistantId;

            return (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-2xl border px-3.5 py-2.5 ${
                  isAssistant
                    ? 'border-[rgba(255,200,120,0.14)] bg-white/[0.03]'
                    : 'border-white/[0.06] bg-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className={`font-mono-tech text-[10px] uppercase tracking-[0.18em] ${
                      isAssistant ? 'text-[#FFB020]' : 'text-[#8C867A]'
                    }`}
                  >
                    {isAssistant ? 'FRIDAY' : 'YOU'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[10px] text-[#8C867A]">
                      {entry.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.id, entry.text)}
                      title="Copy text"
                      className="text-[#8C867A] hover:text-[#FFE2A8] transition-colors cursor-pointer"
                    >
                      {copiedId === entry.id ? (
                        <Check size={12} className="text-[#FFB020]" />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#F4EFE6]/95">
                  {entry.streaming ? (
                    <span>
                      {entry.text || 'Thinking...'}
                      <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#FFB020] animate-pulse" />
                    </span>
                  ) : isLatestAssistant && !entry.fromStream ? (
                    <TypewriterText key={entry.id} text={entry.text} />
                  ) : (
                    entry.text
                  )}
                </p>

                {entry.screenshotDataUrl && (
                  <div className="mt-2 overflow-hidden rounded-xl border border-[rgba(255,200,120,0.18)] bg-black/40">
                    <img
                      src={entry.screenshotDataUrl}
                      alt="Captured Windows desktop screenshot"
                      className="w-full max-h-32 object-cover object-top"
                    />
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </div>
    </GlassCard>
  );
};
