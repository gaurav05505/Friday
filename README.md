# F.R.I.D.A.Y. — Persistent Windows Desktop AI Assistant

A calm, obsidian-and-molten-gold Windows desktop assistant powered by **Electron**, **React + TypeScript + Vite**, **Node.js / Express**, **NVIDIA NIM** (LLM + Multimodal Vision), **Whisper ONNX** local STT, **Edge TTS**, and `@nut-tree-fork/nut-js` desktop automation.

---

## 1. Architecture Overview

- `electron/` — Secure Electron desktop host (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` with restricted `preload.cjs`):
  - `main.mjs`: Frameless transparent floating overlay (`COLLAPSED_SIZE` orb ↔ `EXPANDED_SIZE` panel), full dashboard window, single-instance lock, Windows system tray, global shortcuts (`Ctrl+Space`, `Ctrl+Shift+Space`), multi-monitor work-area clamping, and opt-in startup registration.
  - `backendManager.mjs`: Health-checked backend lifecycle manager (`/api/health`) that attaches to an existing healthy instance or spawns & cleanly terminates `backend/server.js`.
  - `configStore.mjs`: Persists overlay coordinates, shortcuts, visibility, assistant toggle, and startup preference in Electron `userData`.
- `frontend/` — React + TypeScript + Tailwind CSS UI:
  - Standard dashboard (`App.tsx`) accessible in any browser (`npm run dev:frontend`) or via Tray → **Open Full Dashboard**.
  - Floating desktop overlay (`?mode=overlay` → `overlay/OverlayApp.tsx`) reusing `CoreOrb`, `AgentExecutionCard`, `aiService`, `commandService`, `computerService`, `speechService`, and `storageService`.
- `backend/` — Express API server (port `5000`):
  - Conversational streaming + tool calling (`ai.service.js`), Phase 1 Windows control (`computer.service.js`), Phase 2 vision (`vision.service.js`), Autonomous agent planner/executor (`agent/`), Whisper STT (`stt.service.js`), and Edge TTS.

---

## 2. Requirements & Setup

Ensure `backend/.env` contains your NVIDIA NIM key:

```env
NVIDIA_API_KEY=your_nvidia_nim_key
PORT=5000
```

Install dependencies (root + backend + frontend):

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

---

## 3. Running FRIDAY

### Persistent Windows Desktop App (Electron + Vite + Managed Backend)
```bash
npm run dev
```

### Packaged Production Preview (from built frontend)
```bash
npm start
```

### Web-Only Mode (Existing Browser Website Workflow)
```bash
npm --prefix backend run dev
npm --prefix frontend run dev
```

---

## 4. Packaging for Windows (.exe & Installer)

- Build unpacked Windows app folder (`release/win-unpacked/FRIDAY.exe`):
  ```bash
  npm run pack:win
  ```
- Build Windows NSIS installer (`release/FRIDAY Setup 1.0.0.exe`):
  ```bash
  npm run dist:win
  ```

---

## 5. Default Global Shortcuts & Tray Controls

- `Ctrl + Space`: Toggle / expand the floating FRIDAY command panel from any app.
- `Ctrl + Shift + Space`: Expand FRIDAY and activate microphone voice input.
- `Escape` (when overlay panel is focused): Stop active voice/agent interaction or collapse back to the floating orb.
- **System Tray Menu**: Open FRIDAY, Show/Hide Floating Orb, Start Voice Input, Open Full Dashboard, Enable Desktop Assistant, Settings, Quit FRIDAY.

Shortcuts, orb position reset, startup-on-boot (disabled by default), and backend restarts can all be configured under **Settings → Windows Desktop Overlay**.
