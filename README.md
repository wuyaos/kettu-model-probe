# Model Probe (`model-probe`)

Kettu plugin for local AI model behavioral fingerprinting using the [aimodeltester.com](https://aimodeltester.com/) algorithm and reference bank.

## Features

- **Dual Probing Channels**:
  - **Kettu Agent (0-Session Silent Probing)**: Runs supported local Agents (`antigravity`, `codex`, `pi`, `claude`, including multi-account profiles) via one-shot headless CLI (`process.start`) without creating any Kettu sessions; supports parallel or serial sampling and instant cancellation. Also supports paired remote computers via temporary remote sessions with automatic archiving.
  - **Model Provider**: Uses Kettu's configured Model Providers via `models.ask` (no API key handling, no tools, no conversation context).
- **100% Local Scoring & 12×12 Colored Fingerprint**:
  - Downloads and caches the official `shared_detector.bin` reference bank, `/api/models` catalog, and `fingerprint_palette.json` from `aimodeltester.com`.
  - Computes Top-5 candidate matches, calibrated closed-set probabilities (`ranking-temperature`), sequence-shape diagnostics, and the 12×12 OKLCH crisp-edge SVG matrix locally.
- **Privacy First (Opt-In Share)**:
  - Probe replies stay strictly local by default.
  - Clicking **Generate Official Share Link** manually POSTs only the numeric sequences and summary to `https://aimodeltester.com/api/fingerprint-results`.
- **Kettu Entry Points**:
  - **Sidebar Page & Side Panel** (`probe` adaptive light/dark custom view + `probe-fallback` declarative view)
  - **Session Context Menu** (`Probe this model` / `探测此模型`)
  - **Split Status Bar Items**: One-click 2-step confirm trigger (`▷ 探测` / `▷ 重测`) + per-session scoped result pill (`✓ 64%`) with Top-3 hover tooltip and relative age
  - **Board → Status Panel** (`model-probe-board`): Native multi-line Top-3 confidence progress bars
  - **Search Action** (`Open Model Probe` / `打开模型指纹探测`)

## Development

```bash
node --test
```

## License

MIT
