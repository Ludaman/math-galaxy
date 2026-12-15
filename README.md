# 🚀 Math Galaxy Quest

A free, privacy-first, mobile-friendly space math game built with plain HTML, CSS, and vanilla JavaScript—no logins, no backend servers, and no tracking.

## Features
- **4 Core Math Tracks (54 Sub-Lessons, 1,096 Problems):**
  - **Addition, Subtraction, Multiplication, and Division**
  - Covers foundational facts through 3-digit problems, negative numbers, decimals, like & unlike fractions, exponents, order of operations (PEMDAS), and one-step algebra.
  - **Parent Sub-Lesson Locks (`🔓`/`🔒`):** Control which sub-lessons appear in random Quick Play modes. Multi-digit, fraction, negative, decimal, exponent, PEMDAS, and algebra sub-lessons start locked by default.
- **Multiple Ways to Play:**
  - **Quick Play:** Adaptive mix weighted toward unmastered and missed problems.
  - **Launch / Quick 5 / Boss Battle:** Practice individual sub-lessons with horizontal or vertical layouts and unlock a timed Boss Battle at 50% sub-lesson progress.
  - **Asteroid Attack:** Interactive arcade mode where answers fly in as asteroids at varied speeds and angles.
  - **Mystery Pod:** Missing-number equations (e.g., `6 × ? = 42`).
  - **Alien Scanner:** Fast True/False equation verification.
- **Rewards & Multi-Kid Profiles:**
  - Star Coins (`🪙`), Daily Launch Bonus streaks, Pilot Ranks & Badges, Battle Pass progression, Mystery Pet Eggs, ship gear, and Pet Treats & Hangar Toys.
  - **Bonus Mini-Games & Parent Rules:** 12 modular HTML5 `<canvas>` & WebGL 3D mini-games (**Astro Pet Jump** with optional phone tilt, **Solar System Duel**, **Thruster Dash**, **Space Brick Breaker**, **Orbit Hopper**, **Alien Squadron**, **Meteor Coin Frenzy**, **Star Trail**, **Warp Lane Dash**, **Cosmic Black Hole**, **Pet Racer 3D** with 6 named tracks, and **Demolition Derby 3D** with 5 named wall-ride arenas), featuring each kid's equipped Ship & Pet plus pre-match map selection and per-map best score & time tracking.
  - **Earn After Math or Buy in Shop:** Configure each kid's **Problems per Bonus Game** (default `20`) and **Auto-Open Game Picker** toggle (default `off`) in **⚙️ Settings**; kids see their bonus progress meter after every match, pick **any of the 12 mini-games** once unlocked (1 run until losing, with 1 free Quick-Crash retry if lost under 4.5s), and earn up to **`50 🪙`** back per match (or buy a pass in **Pets & Ships → Shop** for **`50 🪙`**). Includes a PIN-protected Parent Test Lab inside **⚙️ Settings** (with extra prototype **Crash Junction 3D**).
  - Supports multiple local kid profiles and a shared family leaderboard (managed in **⚙️**).
- **Privacy & Cross-Device Save Transfer (`❓` Help):**
  - Zero server-side storage: all progress stays in browser `localStorage`.
  - Versioned (`MGQ1:` v1 Base64) plain-text **Export / Import** lets parents copy a kid's name, mastery progress, unlocks, and lesson locks across browsers or devices.

## Project Structure
```text
├── index.html          # App shell, strict CSP meta tag, game views & modals
├── styles.css          # Space theme, responsive mobile layout, stacked fractions
├── sw.js               # Offline cache-first service worker
├── manifest.json       # Web app manifest
├── ARCHITECTURE.md     # Mermaid UML diagrams & module quick-index
├── TESTING.md          # Automated CLI & GUI test report
├── data/
│   ├── addition.js     # Addition sub-lessons & problems
│   ├── subtraction.js  # Subtraction sub-lessons & problems
│   ├── multiplication.js
│   ├── division.js
│   └── rewards.js      # Battle pass tiers, ships, pets, and cosmetic items
└── js/
    ├── sound.js        # Web Audio API sound effects (no external audio files)
    ├── svg-renderer.js # Procedural SVG spaceships, pets, eggs, and bosses
    ├── storage.js      # Sanitized localStorage persistence & MGQ1 export/import
    ├── minigames/      # Modular HTML5 canvas mini-games (Parent Test Lab & Bonus Passes)
    │   ├── lab.js            # Shared stage host, coin rewards & SVG-to-canvas sprites
    │   ├── pet-jump.js       # Astro Pet Jump (vertical asteroid jumper + tilt)
    │   ├── solar-duel.js     # Solar System Duel (bouncing ship arena)
    │   ├── thruster-dash.js  # Thruster Dash (tap-to-boost asteroid runner)
    │   ├── brick-breaker.js  # Space Brick Breaker (paddle & orb block breaker)
    │   ├── orbit-hopper.js   # Orbit Hopper (gravity slingshot)
    │   ├── alien-squadron.js # Alien Squadron (wave-based fleet blaster)
    │   ├── comet-catcher.js  # Meteor Coin Frenzy (coin & meteor dodge)
    │   ├── star-trail.js     # Star Trail (cosmic trail collector)
    │   ├── warp-lanes.js     # Warp Lane Dash (3-lane ship swipe & jump dodger)
    │   └── black-hole.js     # Cosmic Black Hole (gravity growth swallower)
    └── app.js          # Game loop, mastery engine, UI rendering & input handling
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for component, data-model, state-machine, and sequence diagrams, and [TESTING.md](TESTING.md) for test coverage details.

## Self-Hosting
Because Math Galaxy Quest is 100% static files with no build step:

1. **Local preview:** Open `index.html` directly or serve the folder with any static server (`npx serve .` or `python -m http.server`).
2. **GitHub Pages (Free):**
   - Fork or push this repo to a public GitHub repository.
   - Go to **Settings → Pages → Deploy from a branch**, pick `main` and `/ (root)`, and click **Save**.
3. **Firebase Hosting / Cloudflare Pages / Netlify:** Deploy the repository root directly. (On platforms supporting custom HTTP headers, adding `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` alongside the `<meta>` CSP in `index.html` is recommended.)

## License & Cost
Free for families, teachers, and self-hosters, with no plans to ever charge for access.
