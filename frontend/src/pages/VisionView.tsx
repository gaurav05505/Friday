import { useEffect, useState } from 'react';
import { Crosshair, Eye, MousePointerClick, ScanSearch } from 'lucide-react';
import type {
  VisionAnalyzeResult,
  VisionElement,
  VisionStatusResult,
} from '../types/friday';
import { visionService } from '../services/visionService';
import { computerService } from '../services/computerService';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';

interface VisionViewProps {
  onToast: (title: string, subtitle?: string, tone?: 'gold' | 'ember') => void;
}

export const VisionView = ({ onToast }: VisionViewProps) => {
  const [status, setStatus] = useState<VisionStatusResult | null>(null);
  const [analysis, setAnalysis] = useState<VisionAnalyzeResult | null>(null);
  const [locateQuery, setLocateQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'idle' | 'analyzing' | 'locating' | 'clicking'>('idle');

  useEffect(() => {
    visionService.getStatus().then(setStatus).catch(() => {});
  }, []);

  const handleAnalyze = async () => {
    setBusy('analyzing');
    try {
      const res = await visionService.analyze({
        maxElements: 16,
        includeScreenshot: true,
      });
      setAnalysis(res);
      setSelectedId(res.elements[0]?.id || null);
      onToast(
        'Desktop Analyzed',
        `${res.activeApplication} · ${res.elements.length} UI elements`,
        'gold'
      );
    } catch (err) {
      onToast(
        'Vision Analysis Failed',
        err instanceof Error ? err.message : 'Unable to analyze desktop.',
        'ember'
      );
    } finally {
      setBusy('idle');
    }
  };

  const handleLocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locateQuery.trim()) return;
    setBusy('locating');
    try {
      const res = await visionService.locate({
        query: locateQuery.trim(),
        includeScreenshot: true,
      });
      setAnalysis({
        ok: res.ok,
        model: res.model,
        capturedAt: res.capturedAt,
        activeApplication: res.activeApplication,
        screenWidth: res.screenWidth,
        screenHeight: res.screenHeight,
        summary: res.message,
        elements: res.matches,
        screenshot: res.screenshot,
      });
      setSelectedId(res.bestMatch?.id || res.matches[0]?.id || null);
      onToast(
        res.found ? 'Element Located' : 'Not Found',
        res.message,
        res.found ? 'gold' : 'ember'
      );
    } catch (err) {
      onToast(
        'Locate Failed',
        err instanceof Error ? err.message : 'Vision locate error.',
        'ember'
      );
    } finally {
      setBusy('idle');
    }
  };

  const handleClickElement = async (el: VisionElement) => {
    setBusy('clicking');
    try {
      const res = await computerService.clickMouse({
        button: 'left',
        x: el.center.x,
        y: el.center.y,
      });
      onToast(
        'Clicked UI Element',
        `${el.label} at (${res.x ?? el.center.x}, ${res.y ?? el.center.y})`,
        'gold'
      );
    } catch (err) {
      onToast(
        'Click Failed',
        err instanceof Error ? err.message : 'Unable to click element.',
        'ember'
      );
    } finally {
      setBusy('idle');
    }
  };

  return (
    <div className="space-y-5 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
            Phase 2 · Desktop Understanding
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
            Computer Vision
          </h1>
          <p className="text-sm text-[#8C867A] mt-1">
            Model: <code className="text-[#FFE2A8]">{status?.model || 'nvidia/nemotron-3.5-super-vl-120b-a12b'}</code>
            {analysis ? ` · Active: ${analysis.activeApplication} (${analysis.screenWidth}x${analysis.screenHeight})` : ''}
          </p>
        </div>

        <MagneticButton
          type="button"
          onClick={handleAnalyze}
          disabled={busy !== 'idle'}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] px-4 py-2.5 text-xs font-semibold text-[#07080A] shadow-[0_0_20px_rgba(255,176,32,0.3)] disabled:opacity-40"
        >
          <ScanSearch size={15} />
          <span>{busy === 'analyzing' ? 'Analyzing Screen...' : 'Analyze Desktop'}</span>
        </MagneticButton>
      </div>

      {/* Locate Element Bar */}
      <form onSubmit={handleLocate} className="flex gap-2.5 max-w-xl">
        <div className="relative flex-1">
          <Crosshair
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#FFB020]"
          />
          <input
            type="text"
            value={locateQuery}
            onChange={(e) => setLocateQuery(e.target.value)}
            placeholder='Locate UI element (e.g. "Chrome address bar", "Settings button")'
            className="w-full rounded-2xl border border-[rgba(255,200,120,0.16)] bg-white/[0.04] backdrop-blur-xl pl-10 pr-4 py-2.5 text-sm text-[#F4EFE6] placeholder-[#8C867A] focus:outline-none focus:border-[#FFB020]/50"
          />
        </div>
        <MagneticButton
          type="submit"
          disabled={busy !== 'idle' || !locateQuery.trim()}
          className="rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/15 hover:bg-[#FFB020]/25 px-4 py-2.5 text-xs font-medium text-[#FFE2A8] disabled:opacity-40"
        >
          {busy === 'locating' ? 'Locating...' : 'Locate'}
        </MagneticButton>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Annotated Desktop Screenshot */}
        <GlassCard className="lg:col-span-7 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye size={15} className="text-[#FFB020]" />
              <span className="font-display text-sm font-semibold text-[#F4EFE6]">
                Desktop Snapshot &amp; Element Bounds
              </span>
            </div>
            {analysis && (
              <span className="font-mono-tech text-[10px] text-[#8C867A]">
                {analysis.elements.length} detected
              </span>
            )}
          </div>

          {analysis?.screenshot?.dataUrl ? (
            <div className="relative w-full overflow-hidden rounded-2xl border border-[rgba(255,200,120,0.16)] bg-black/50">
              <img
                src={analysis.screenshot.dataUrl}
                alt="Analyzed Windows desktop"
                className="w-full h-auto block"
              />
              {analysis.elements.map((el) => {
                const left = `${(el.bounds.x / analysis.screenWidth) * 100}%`;
                const top = `${(el.bounds.y / analysis.screenHeight) * 100}%`;
                const width = `${(el.bounds.width / analysis.screenWidth) * 100}%`;
                const height = `${(el.bounds.height / analysis.screenHeight) * 100}%`;
                const isSelected = selectedId === el.id;

                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => setSelectedId(el.id)}
                    style={{ left, top, width, height }}
                    title={`${el.label} (${el.center.x}, ${el.center.y})`}
                    className={`absolute border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#FF4D2E] bg-[#FF4D2E]/15 shadow-[0_0_12px_rgba(255,77,46,0.45)]'
                        : 'border-[#FFB020]/70 bg-[#FFB020]/10 hover:border-[#FFE2A8]'
                    }`}
                  >
                    <span className="absolute -top-5 left-0 rounded bg-[#07080A]/90 px-1.5 py-0.5 font-mono-tech text-[9px] text-[#FFE2A8] whitespace-nowrap border border-[#FFB020]/40">
                      {el.label} ({Math.round(el.confidence * 100)}%)
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[rgba(255,200,120,0.16)] py-16 text-center text-xs text-[#8C867A]">
              Click <strong>Analyze Desktop</strong> or run a vision command to inspect your live screen.
            </div>
          )}

          {analysis?.summary && (
            <p className="text-xs text-[#F4EFE6]/90 leading-relaxed border-t border-[rgba(255,200,120,0.1)] pt-2.5">
              {analysis.summary}
            </p>
          )}
        </GlassCard>

        {/* Detected UI Elements List */}
        <GlassCard className="lg:col-span-5 p-4 flex flex-col">
          <h2 className="font-display text-sm font-semibold text-[#F4EFE6] mb-3">
            Detected UI Elements
          </h2>

          <div className="friday-scroll max-h-[420px] overflow-y-auto space-y-2.5 pr-1">
            {!analysis || analysis.elements.length === 0 ? (
              <p className="text-xs text-[#8C867A] py-6 text-center">
                No analyzed elements yet.
              </p>
            ) : (
              analysis.elements.map((el) => (
                <div
                  key={el.id}
                  onClick={() => setSelectedId(el.id)}
                  className={`rounded-2xl border p-3 transition-colors cursor-pointer ${
                    selectedId === el.id
                      ? 'border-[#FFB020]/60 bg-[#FFB020]/10'
                      : 'border-[rgba(255,200,120,0.1)] bg-white/[0.025] hover:border-[rgba(255,200,120,0.28)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F4EFE6] truncate">
                        {el.label}
                      </p>
                      <p className="font-mono-tech text-[10px] text-[#FFB020] mt-0.5">
                        {el.type} · ({el.center.x}, {el.center.y}) · {Math.round(el.confidence * 100)}%
                      </p>
                      {el.visibleText && (
                        <p className="text-[11px] text-[#8C867A] truncate mt-1">
                          &ldquo;{el.visibleText}&rdquo;
                        </p>
                      )}
                    </div>

                    <MagneticButton
                      type="button"
                      strength={0.16}
                      disabled={busy !== 'idle'}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClickElement(el);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[rgba(255,200,120,0.2)] bg-white/[0.04] hover:border-[#FFB020]/60 hover:text-[#FFE2A8] px-2.5 py-1.5 font-mono-tech text-[10px] text-[#F4EFE6] shrink-0"
                    >
                      <MousePointerClick size={11} />
                      <span>Click</span>
                    </MagneticButton>
                  </div>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
