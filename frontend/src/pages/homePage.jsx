import { useEffect, useState } from 'react';
import JarvisCore from '../component/JarvisCore';
import {
  HudHexCluster,
  HudNodeMatrix,
  HudTerminal,
  HudWaveform,
} from '../component/HudPanels';

const API_URL = 'http://localhost:3000/api/command';

const QUICK_COMMANDS = [
  'open youtube',
  'youtube lofi beats',
  'google react',
  'what is the time',
];

const HomePage = () => {
  const [command, setCommand] = useState('');
  const [status, setStatus] = useState('idle'); // idle | processing | active | error
  const [autoOpenUrl, setAutoOpenUrl] = useState(true);
  const [listening, setListening] = useState(false);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString());
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const executeCommand = async (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed || status === 'processing') return;

    setStatus('processing');

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: trimmed }),
      });

      const data = await res.json();

      if (autoOpenUrl && data.action === 'OPEN_URL' && data.url) {
        window.open(data.url, '_blank', 'noopener,noreferrer');
      }

      setHistory((prev) => [
        {
          id: Date.now(),
          command: trimmed,
          data,
          error: null,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);

      setCommand('');
      setStatus(res.ok ? 'active' : 'error');
      setTimeout(() => {
        setStatus((curr) => (curr === 'active' ? 'idle' : curr));
      }, 2200);
    } catch (err) {
      setHistory((prev) => [
        {
          id: Date.now(),
          command: trimmed,
          data: null,
          error: err.message || 'Backend unreachable at localhost:3000',
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
      setStatus('error');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeCommand(command);
  };

  const handleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setCommand(transcript);
      executeCommand(transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const latest = history[0];
  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#212121] text-cyan-50 flex flex-col justify-between">
      {/* Subtle HUD atmospheric background blended into #212121 */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: `
            radial-gradient(circle at 50% 45%, rgba(251, 146, 60, 0.08) 0%, rgba(34, 211, 238, 0.05) 32%, rgba(33, 33, 33, 0) 68%),
            linear-gradient(rgba(34, 211, 238, 0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(34, 211, 238, 0.03) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* Top HUD Bar */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/15 px-4 sm:px-8 py-3 font-mono text-[11px]">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
          <span className="tracking-[0.28em] text-cyan-200 uppercase font-semibold">
            F.R.I.D.A.Y. // HUD INTERFACE
          </span>
        </div>

        <div className="flex items-center gap-5 text-cyan-300/75">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoOpenUrl}
              onChange={(e) => setAutoOpenUrl(e.target.checked)}
              className="accent-cyan-400"
            />
            <span className="tracking-wider uppercase text-[10px]">Auto-Open URL</span>
          </label>
          <span className="hidden sm:inline text-cyan-400/50">|</span>
          <span className="tracking-[0.2em] text-amber-300/90">{clock}</span>
        </div>
      </header>

      {/* Main HUD Grid */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left HUD Column */}
        <div className="lg:col-span-4 order-2 lg:order-1 space-y-4">
          <HudTerminal history={history} onClear={() => setHistory([])} />
          <HudNodeMatrix
            status={status}
            lastAction={latest?.data?.action || (latest?.error ? 'ERR' : 'IDLE')}
          />
        </div>

        {/* Center Core + Command Console */}
        <div className="lg:col-span-4 order-1 lg:order-2 flex flex-col items-center justify-center space-y-5">
          <JarvisCore
            status={status}
            onCoreClick={() => {
              setStatus('active');
              setTimeout(() => setStatus('idle'), 1400);
            }}
          />

          {/* Latest Reply Banner */}
          <div className="w-full max-w-md min-h-[44px] rounded-sm border border-cyan-400/20 bg-[#1a1d20]/65 px-3.5 py-2 text-center font-mono text-xs backdrop-blur-sm">
            {latest ? (
              latest.error ? (
                <span className="text-rose-400">{latest.error}</span>
              ) : (
                <span className="text-cyan-100">{latest.data?.reply}</span>
              )
            ) : (
              <span className="text-cyan-400/60">
                Standing by. Issue a command below, sir.
              </span>
            )}
          </div>

          {/* Futuristic Command Input */}
          <form onSubmit={handleSubmit} className="w-full max-w-md space-y-2.5">
            <div className="flex items-center gap-2 rounded-sm border border-cyan-400/35 bg-[#1a1d20]/85 p-1.5 shadow-[0_0_20px_rgba(34,211,238,0.08)] focus-within:border-cyan-300">
              <span className="pl-2 font-mono text-xs text-amber-400">&gt;</span>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Enter command (e.g. open youtube)"
                className="flex-1 bg-transparent px-1.5 py-1.5 font-mono text-xs sm:text-sm text-cyan-50 placeholder-cyan-400/40 focus:outline-none"
              />

              {speechSupported && (
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  disabled={status === 'processing'}
                  title="Voice command"
                  className={`rounded-sm border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
                    listening
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200 animate-pulse'
                      : 'border-cyan-400/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/40'
                  }`}
                >
                  {listening ? 'REC' : 'MIC'}
                </button>
              )}

              <button
                type="submit"
                disabled={status === 'processing' || !command.trim()}
                className="rounded-sm border border-cyan-400/50 bg-cyan-500/20 hover:bg-cyan-500/35 disabled:opacity-40 disabled:cursor-not-allowed px-3.5 py-1.5 font-mono text-[11px] tracking-[0.15em] text-cyan-100 uppercase transition-colors cursor-pointer"
              >
                {status === 'processing' ? 'RUN...' : 'EXEC'}
              </button>
            </div>

            {/* Quick Command Chips */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => executeCommand(cmd)}
                  disabled={status === 'processing'}
                  className="rounded-sm border border-cyan-400/20 bg-[#1a1d20]/60 hover:border-cyan-400/55 hover:text-cyan-100 px-2.5 py-1 font-mono text-[10px] text-cyan-300/80 transition-colors cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </form>
        </div>

        {/* Right HUD Column */}
        <div className="lg:col-span-4 order-3 space-y-4">
          <HudHexCluster status={status} commandCount={history.length} />
          <HudWaveform status={status} />
        </div>
      </main>

      {/* Bottom Micro Footer */}
      <footer className="relative z-10 border-t border-cyan-400/10 px-6 py-2 flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-cyan-400/50 uppercase">
        <span>MARK // VII TELEMETRY</span>
        <span>BG #212121 BLEND MODE</span>
      </footer>
    </div>
  );
};

export default HomePage;
