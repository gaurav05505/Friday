# F.R.I.D.A.Y. — 2026 Personal AI Command Interface (Frontend)

A calm, obsidian-and-molten-gold glassmorphism desktop UI for **FRIDAY**, built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, and **Framer Motion**.  
All backend/OS interactions are cleanly isolated inside `src/services/` with `localStorage` persistence so you can plug in a real API, LLM, or desktop bridge later without modifying UI components.

---

## 1. How to Run

```bash
cd frontend
npm install
npm run dev
```

Useful scripts:
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run `oxlint`
- `npm run build` — Typecheck + production Vite bundle

---

## 2. Folder Structure

```text
frontend/
├── index.html
├── package.json
├── tsconfig.json
└── src/
    ├── App.tsx                       # App shell, boot sequence, state orchestration, page transitions
    ├── main.tsx                      # React entry point
    ├── index.css                     # Tailwind CSS + CSS variables + film grain + reduced-motion
    ├── styles/
    │   └── tokens.ts                 # Centralized design tokens (colors, radii, typography, springs)
    ├── types/
    │   └── friday.ts                 # Shared TypeScript interfaces
    ├── hooks/
    │   └── useAnimatedNumber.ts      # Smooth 60fps number counter hook
    ├── services/                     # All simulated/adapter logic lives here
    │   ├── aiService.ts              # Simulated AI conversation replies
    │   ├── commandService.ts         # Extensible command-mapping registry + launcher
    │   ├── speechService.ts          # Browser Web Speech API (STT + TTS) wrapper
    │   ├── systemService.ts          # Browser clock + performance.memory / mocked telemetry
    │   └── storageService.ts         # localStorage persistence (chat log, history, settings)
    ├── components/
    │   ├── core/
    │   │   └── CoreOrb.tsx           # Reactive living arc-core (idle/listening/thinking/speaking)
    │   ├── layout/
    │   │   ├── Sidebar.tsx           # Hover-expanding icon rail with glowing gold active pill
    │   │   └── StatusBar.tsx         # Bottom status bar with live mini waveform
    │   ├── ui/
    │   │   ├── AmbientBackdrop.tsx   # Obsidian aurora, faint grid, dust particles, film grain
    │   │   ├── GlassCard.tsx         # Cursor-glow frosted glass card (24px radius)
    │   │   └── MagneticButton.tsx    # Spring magnetic hover button
    │   └── widgets/
    │       ├── AppIcon.tsx
    │       ├── CommandBar.tsx        # Input bar, mic button, Ctrl+K focus, quick chips
    │       ├── RecentAppsCard.tsx
    │       ├── StatWidget.tsx        # Animated circular gauge
    │       ├── SystemInfoCard.tsx
    │       └── TranscriptCard.tsx    # Live typewriter transcript + copy button
    └── pages/
        ├── HomeView.tsx
        ├── CommandView.tsx
        ├── VoiceView.tsx
        ├── ChatLogView.tsx
        ├── AppHistoryView.tsx
        ├── SystemView.tsx
        └── SettingsView.tsx
```

---

## 3. How to Add a New Command

Open `src/services/commandService.ts` and append an entry to `COMMAND_REGISTRY`:

```ts
{
  id: 'open-linear',
  label: 'Open Linear',
  example: 'open linear',
  description: 'Opens Linear issue tracker in a new tab.',
  category: 'Web',
  kind: 'website',
  match: (cmd) => cmd === 'open linear' || cmd === 'linear',
  execute: () => ({
    reply: 'Opening Linear workspace.',
    targetName: 'Linear',
    url: 'https://linear.app',
    iconKey: 'globe',
  }),
}
```

It will immediately work in the Command Bar, Voice input, App History, and appear automatically on the **Command Matrix** page.

---

## 4. How to Add a New Glass Card

1. Create a component in `src/components/widgets/YourCard.tsx` wrapped in `<GlassCard className="p-5">...</GlassCard>`.
2. Mount it inside `src/pages/HomeView.tsx` (right-side stack) or any dedicated view under `src/pages/`.

---

## 5. Connecting a Real Backend Later (`/services`)

Every external integration maps 1-to-1 to a single file in `src/services/`:

- **`src/services/aiService.ts`** → Replace `generateReply(prompt)` with a `fetch()` or streaming call to your LLM backend.
- **`src/services/commandService.ts`** → Replace desktop simulation handlers (`kind: 'desktop_sim'`) with calls to your local daemon or desktop IPC bridge.
- **`src/services/systemService.ts`** → Replace `getSnapshot()` with an endpoint returning real CPU, RAM, and battery metrics.
- **`src/services/speechService.ts`** → Swap the Web Speech API wrapper for Whisper STT / ElevenLabs or Cartesia TTS without altering any UI component.
- **`src/services/storageService.ts`** → Swap `localStorage` calls for remote persistence if desired.
