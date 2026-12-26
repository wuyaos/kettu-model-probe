# Model Probe (`model-probe`)

Kettu plugin for local AI model behavioral fingerprinting using the [aimodeltester.com](https://aimodeltester.com/) algorithm and reference bank.

## Features

- **Dual Probing Channels**:
  - **Model Provider**: Uses Kettu's configured providers via `models.ask` (no API key handling, no tools, no conversation context) to send 3 concurrent fingerprint prompts.
  - **Kettu Agent**: Starts 3 temporary scratch sessions concurrently via `sessions.start`, reads the replies, and automatically stops & archives every scratch session when done.
- **100% Local Scoring & 12×12 Colored Fingerprint**:
  - Downloads and caches the official `shared_detector.bin` reference bank, `/api/models` catalog, and `fingerprint_palette.json` from `aimodeltester.com`.
  - Computes Top-5 candidate matches, calibrated closed-set probabilities (`ranking-temperature`), sequence-shape diagnostics, and the 12×12 OKLCH crisp-edge SVG matrix locally.
- **Privacy First (Opt-In Share)**:
  - Probe replies stay strictly local by default.
  - Clicking **Generate Official Share Link** manually POSTs only the numeric sequences and summary to `https://aimodeltester.com/api/fingerprint-results`.
- **Kettu Entry Points**:
  - **Sidebar Page & Side Panel** (`probe` custom view + `probe-fallback` declarative page view)
  - **Session Context Menu** (`Probe this model` / `探测此模型`)
  - **Status Bar Item** (`Model Probe` latest conclusion for the active session's model)
  - **Search Action** (`Open Model Probe` / `打开模型指纹探测`)

## Development

```bash
node --test
```
