# Math Galaxy Quest — Testing & Quality Assurance Guide

This document defines the four verification layers used for **Math Galaxy Quest**, when each runs, what elements are checked, and how automated CLI tests and live browser GUI checks work together.

---

## 1. Test Pyramid & Run Cadence

| Layer | Type | Runner / Command | Runs When | Goal |
| :--- | :--- | :--- | :--- | :--- |
| **1. Syntax & Static Lint** | Automated CLI | `npm run test:lint` (`node --test tests/syntax-lint.test.js`) | Every edit / before commit | Catch syntax errors (`node --check`), broken HTML IDs/assets, `?v=` cache-buster drift, unbalanced CSS braces, invalid `manifest.json`, and CSP violations (`fetch`, `eval`, `console.log`). |
| **2. Method / Unit Regression** | Automated CLI | `npm run test:unit` (and `tests/minigames.test.js` in `npm test`) | After touching `data/*.js`, `js/app.js`, `js/minigames/*.js`, or `js/svg-renderer.js` | Verify all 54 sub-lessons & 1,096 math problems, answer matching (`isAnswerMatch`), distractors, Mystery Pod, Alien Scanner, Ranks, Daily Bonus dedup, Badges, Battle Pass vs Shop uniqueness, SVG generation, and all 8 canvas mini-games (coins, hazards, tilt, one-shot bonus pass). |
| **3. Security & Save Transfer** | Automated CLI | Included in `npm test` (`tests/security-transfer.test.js`) | After touching `js/storage.js`, `sw.js`, or `index.html` | Verify `MGQ1:` export/import round-trips (incl. per-kid bonus game settings), `sanitizePilotName`, oversized/malformed rejection, `__proto__` pollution block, coin caps, SW cache carryover, and offline CSP headers. |
| **4. Live GUI & Mobile Usability (Local)** | Browser Subagent (`npm run serve:local` -> `http://127.0.0.1:8765/`) | **Only when explicitly requested** (target affected screen/viewport first to save tokens) | On-demand after major UI/layout overhauls or when explicitly asked | Measure overflow (`scrollWidth <= innerWidth`), keypad reachability, fixed-height layout stability (`Stack` vs `Row`), touch target sizing, and visual layout on changed screens. |
| **5. Deployed Production Parity (On-Demand)** | Browser Subagent against `https://ludaman.github.io/math-galaxy/` | **Only when explicitly requested** after GitHub Pages deploy | After a `git push` + GitHub Pages build settles, only if asked | Compare `#help-app-version`, console error count, and key viewport metrics against local to verify live deployment parity. |

Run the entire automated CLI suite at once from the project root:

```bash
npm test
```

*(Zero external npm packages are required; all checks run on Node.js 22 built-ins.)*

---

## 2. Live GUI Usability Test Plan

### Viewport & Orientation Matrix

| Profile | Viewport (W × H) | What It Validates |
| :--- | :--- | :--- |
| **Small Portrait Phone** | `360 × 640` | Worst-case mobile squeeze: nav row wrap, 6-row fraction/decimal keypad (`- / .`) fit, topbar wrapping, horizontal overflow. |
| **Standard Portrait Phone** | `390 × 844` | Modern phone baseline (iPhone/Pixel class): vertical rhythm, Battle Pass scrolling, Crate/Egg modal centering, summary top CTA visibility. |
| **Short Compact Window** | `700 × 480` | `@media (max-height: 540px)` fallback: ensures scroll unlocks rather than trapping keypad or summary buttons offscreen. |
| **Desktop / Tablet** | `1280 × 800` | Centered layout framing, multi-column Hangar / Leaderboard cards, Star Tables legibility, Help `MGQ1:` transfer textarea ergonomics. |
| **Landscape Check** | `844 × 390` | Confirms layout behavior when flipped sideways. *Note:* `#rotate-portrait-overlay` requires `@media (pointer: coarse)` (touch hardware) and therefore does **not** activate in mouse/desktop browser emulation. |

---

## 3. Screen-by-Screen GUI Assertion Checklist

1. **Global Chrome & Navigation**
   - `document.documentElement.scrollWidth <= window.innerWidth` at every viewport (no sideways pan).
   - Header pills (`#active-kid-label`, `#active-rank-pill`, `#daily-bonus-pill`, coin/streak pills, `❓` Help) remain readable without clipping controls.
   - Main navigation bar renders cleanly on one row without horizontal overflow or overlapping labels.
   - Help modal (`❓`) opens via `#help-info-btn`, displays current `#help-app-version`, and closes cleanly.
   - Zero console errors or uncaught exceptions across navigation and modal interactions.

2. **Mission Select & Progression**
   - Operation cards (`+`, `-`, `×`, `÷`), difficulty/grade labels, and Battle Pass track render without clipping or overlapping SVGs.
   - Scrollable Battle Pass tiers & sub-lesson lists remain reachable on `360 × 640`.

3. **Active Mission Gameplay (`Quick Play`, `Mystery Pod`, `Alien Scanner`, `Asteroid Attack`)**
   - **Layout Stability (`Stack` vs `Row`)**: Toggling `Stack` vs `Row` inside Quick Play does not shift keypad button `top` Y-coordinates vertically.
   - **Keypad Fit**: On integer (5-row) and fraction/decimal (6-row with `- / .`) problems at `360 × 640`, all digit buttons, `CLEAR`, and `GO` fit inside the viewport with tap heights `>= 36px`.
   - **Alien Scanner**: `TRUE` / `FALSE` buttons fit comfortably and register single clicks cleanly.
   - **Asteroid Attack**: Canvas/playfield fits inside viewport width with bottom/on-screen answer controls reachable.

4. **Mission Summary (`#mission-summary-view`)**
   - Top `.summary-actions` buttons and `#summary-variety-nudge` appear above the fold without requiring scrolling.
   - Tap-anywhere dismissal works outside interactive buttons without blocking button clicks.
   - Reward reveal modals (`#egg-hatch-modal` for Eggs & Ship Crates) center within viewport margins and dismiss on click.

5. **Hangar, Star Tables & Leaderboard**
   - Hangar subtabs (Ships, Pets, Coin Shop, Pet Treats) show distinct Battle Pass vs Coin Shop items with valid SVG previews and usable equip/buy buttons.
   - Star Tables grid fits cleanly without breaking page width on `360 × 640`.
   - Leaderboard renders family profiles + NPC bots with crisp text contrast.
   - Help modal `MGQ1:` export generates a valid save string and import restores without JS errors.

---

## 4. On-Demand GitHub Pages Parity Check

Do **not** run checks against `https://ludaman.github.io/math-galaxy/` automatically during routine local edits, because GitHub Pages CDN propagation can lag behind `git push`.

When explicitly requested after a release push settles:
1. Run `npm test` + local GUI audit (`npm run serve:local`) first to capture the exact local baseline.
2. Wait for GitHub Pages deploy completion, then run the same browser GUI checklist against `https://ludaman.github.io/math-galaxy/`.
3. Verify parity between Deployed vs Local:
   - `#help-app-version` matches `APP_VERSION` (`package.json` version).
   - Zero console/network/CSP errors on load.
   - `scrollWidth`, keypad fit, and Hangar/Leaderboard counts match local measurements.

---

## 5. Implemented & Backlog Tests

Implemented in `tests/`:
- **Syntax & Static CSS/HTML Lint (`tests/syntax-lint.test.js`)**: `node --check`, JSON checks, unique HTML IDs, asset version parity, balanced CSS braces, offline CSP rules, mobile layout regression guards (`.sublesson-grid`, `.sub-actions`, `.pad-special`, `.bp-compact-sub`), WCAG contrast check (`>= 4.5:1`) on `.subtab-btn`, and `@media (max-height: 540px)` navigation hiding.
- **Math Gameplay & Progression (`tests/math-gameplay.test.js`)**: 54 sub-lessons, 1,096 math checks, strict fraction/decimal answer matching, distractor/Mystery/Scanner generation, Pilot Ranks, Daily Bonus dedup, Badges, Variety Nudge pacing logic, sequential Egg/Crate/Daily `revealQueue`, `syncAppViewportVars`, and sub-lesson lock toggles.
- **Mini-Games Suite (`tests/minigames.test.js`)**: Registration of all 10 mini-games (`pet-jump`, `solar-duel`, `thruster-dash`, `brick-breaker`, `orbit-hopper`, `alien-squadron`, `comet-catcher`, `star-trail`, `warp-lanes`, `black-hole`), mock `<canvas>` frame/control execution, per-kid high-score persistence, Orbit Hopper hazards & spawn grace, one-shot bonus pass button locking, 4.5s Quick-Crash Free Retry mulligan, `50 🪙` coin cap per match, Alien Squadron march pacing, and `Astro Pet Jump` `DeviceOrientationEvent` tilt handling.
- **Rewards Exclusivity & SVG Integrity (`tests/rewards-svg.test.js`)**: Battle Pass vs Coin Shop zero-overlap check, `>= 20` items per customization category, SVG markup generation across all ships/pets/weapons/eggs/crates, and SVG `<defs>` ID uniqueness + `url(#...)` reference validation.
- **Security & Transfer (`tests/security-transfer.test.js`)**: `sanitizePilotName`, multi-kid `MGQ1:` export/import round-trips (including `autoPlayBonusGame`, `bonusProblemsInterval`, `bonusCorrectProgress`), oversized/corrupt rejection, `__proto__` pollution block, coin clamping, `sw.js` asset carryover & cache-first offline behavior, and CSP header checks.

Remaining future candidates:
- Unit coverage for Asteroid Attack timer/shield state and keyboard shortcut dispatch (`keydown`).
- Optional Playwright suite (`pointer: coarse` / touch emulation) to automate `#rotate-portrait-overlay` and mobile bounding-box assertions in CI.
