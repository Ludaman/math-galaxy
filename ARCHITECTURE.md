# Architecture & UML Reference — Math Galaxy Quest

> This document uses GitHub-native [Mermaid](https://mermaid.js.org/) diagrams to describe the static runtime architecture, browser storage schema, mission state machine, and core runtime flows of **Math Galaxy Quest**.
>
> It also serves as a **quick-navigation index** so both developers and AI assistants can pinpoint the exact file and module responsible for any behavior without scanning every line of code.

---

## 1. Component & Module Architecture

Math Galaxy Quest runs 100% client-side with zero build step and zero backend dependencies. Static `<script>` tags attach domain data and utilities onto `window` globals in load order inside [`index.html`](index.html).

```mermaid
flowchart LR
  subgraph Browser["Browser Runtime (Offline-First PWA)"]
    HTML["index.html + styles.css<br/>App Shell, CSP & Views"]
    SW["sw.js<br/>Service Worker (Cache-First)"]
    Cache[("Cache Storage<br/>math-galaxy-v*")]
    LS[("localStorage<br/>math_galaxy_profiles_v1")]
    ArcadeLS[("localStorage<br/>math_galaxy_arcade_scores_v1")]
    Audio["Web Audio API"]
    Tilt["DeviceOrientation API<br/>(HTTPS Tilt Input)"]

    subgraph Data["data/ (Static Catalogs)"]
      Lessons["MATH_LESSONS<br/>addition, subtraction,<br/>multiplication, division"]
      Rewards["GAME_REWARDS<br/>Battle Pass, Shop,<br/>Ranks, Badges, Toys"]
    end

    subgraph Modules["js/ (Application Modules)"]
      Storage["GameStorage<br/>js/storage.js"]
      SVG["SVGRenderer<br/>js/svg-renderer.js"]
      Sound["SoundFX<br/>js/sound.js"]
      MiniLab["MiniGameLab + Games<br/>js/minigames/*"]
      App["Game Controller & UI<br/>js/app.js"]
    end
  end

  subgraph Tests["tests/ (Node CLI Suite)"]
    TestRunner["node --test tests/*.test.js"]
    Sandbox["tests/helpers/sandbox.js<br/>VM Context + Mock DOM"]
  end

  HTML --> Lessons
  HTML --> Rewards
  HTML --> Storage
  HTML --> SVG
  HTML --> Sound
  HTML --> MiniLab
  HTML --> App

  App --> Lessons
  App --> Rewards
  App --> Storage
  App --> SVG
  App --> Sound
  App --> MiniLab
  MiniLab --> SVG
  MiniLab --> Sound

  Storage <--> LS
  MiniLab <--> ArcadeLS
  Tilt -. "e.gamma (iOS requestPermission)" .-> MiniLab
  Sound --> Audio
  SW <--> Cache
  HTML -. "registers & update check" .-> SW

  TestRunner --> Sandbox
  Sandbox -. "loads & verifies" .-> Data
  Sandbox -. "loads & verifies" .-> Modules
  TestRunner -. "lints & validates" .-> HTML
  TestRunner -. "verifies asset carryover" .-> SW
```

---

## 2. Data Model & Persistence Schema

All player progress lives in `window.GameStorage` ([`js/storage.js`](js/storage.js)) under `localStorage["math_galaxy_profiles_v1"]` and transfers across devices using Base64-encoded `MGQ1:` save codes.

```mermaid
classDiagram
  class RootState {
    +string activeKidId
    +boolean muted
    +Object kidsById
    +LeaderboardEntry[] sharedLeaderboard
  }

  class KidState {
    +string pilotName
    +number coins
    +number totalCorrect
    +number totalAttempted
    +number bestStreak
    +number dailyStreak
    +string lastDailyBonusDate
    +number petHappiness
    +number petTreatsGiven
    +number bossWins
    +string[] earnedBadges
    +string problemLayout
    +string[] unlockedItems
    +Object questionStatsById
    +number[] claimedPassTiers
    +string[] lockedSubLessons
    +string[] seenDefaultLocks
    +boolean autoPlayBonusGame
    +number bonusProblemsInterval
    +number bonusCorrectProgress
  }

  class EquippedLoadout {
    +string shipId
    +string shipPaintId
    +string shipTrailId
    +string shipDecalId
    +string shipWeaponId
    +string petId
    +string petSuitId
    +string petHatId
    +string petAuraId
    +string petAnimId
  }

  class QuestionStat {
    +number correct
    +number wrong
    +number bestTimeSec
    +number lastTimeSec
    +number masteryPoints
    +boolean lastWrong
  }

  class MathTrack {
    +string operation
    +string label
    +string symbol
    +string color
    +SubLesson[] subLessons
  }

  class SubLesson {
    +string id
    +string title
    +number level
    +number masteryTarget
    +boolean defaultLocked
    +Problem[] problems
  }

  class Problem {
    +string id
    +string q
    +number_or_string a
    +number difficulty
    +string bestTime
  }

  class ExportPayload {
    +number schemaVersion
    +string app
    +string exportedAt
    +KidState[] kids
  }

  RootState "1" *-- "1..20" KidState : contains
  KidState "1" *-- "1" EquippedLoadout : equipped
  KidState "1" *-- "0..3000" QuestionStat : questionStats
  MathTrack "1" *-- "*" SubLesson : subLessons
  SubLesson "1" *-- "*" Problem : problems
  RootState ..> ExportPayload : exportSaveCode / importSaveCode
```

---

## 3. UI Views & Mission Lifecycle State Machine

Navigation uses top-level tab panels (`#tab-play`, `#tab-hangar`, `#tab-leaderboard`, `#tab-tables`, plus `#tab-arcade-lab`), sub-views inside `#tab-play`, browser History API guards for the Android back button, and viewport height locking (`html.in-mission-lock`, `body.in-mission`, `body.in-arcade`, `body.in-minigame`) during active gameplay.

```mermaid
stateDiagram-v2
  [*] --> PlayHome : Boot & initServiceWorker

  state "Main Navigation Tabs" as Tabs {
    PlayHome : Play Home (#mission-select-view)
    Hangar : Pets & Ships + Store (#tab-hangar)
    Leaderboard : Leaderboard (#tab-leaderboard)
    Tables : Settings, Kid Rules & PIN Gate (#tab-tables)
    TestLab : Parent Mini-Game Test Lab (#tab-arcade-lab)

    PlayHome --> Hangar : switchTab("hangar")
    Hangar --> PlayHome : switchTab("play")
    PlayHome --> Leaderboard : switchTab("leaderboard")
    Leaderboard --> PlayHome : switchTab("play")
    PlayHome --> Tables : Settings icon
    Tables --> TestLab : Base64 PIN verified
    TestLab --> Tables : Back / auto-relock on tab leave
    Tables --> PlayHome : Back / tab switch
  }

  PlayHome --> MissionPlay : startMission standard / mystery / scanner / boss
  PlayHome --> AsteroidArcade : startMission asteroidAttack

  state "Active Math Gameplay" as ActivePlay {
    MissionPlay : #mission-play-view - Quick Play / Launch / Boss / Pod / Scanner
    AsteroidArcade : #asteroid-arcade-view - Flying Answer Asteroids + Shields
  }

  MissionPlay --> FinishMission : Last question or Boss defeated / Pet KO
  AsteroidArcade --> FinishMission : Asteroids cleared or Shields == 0
  MissionPlay --> PlayHome : exitMissionToMenu()
  AsteroidArcade --> PlayHome : exitMissionToMenu()

  FinishMission --> RevealQueue : Award coins, daily bonus, pass tiers, badges & update bonus meter

  state "Post-Mission Reveal Queue" as RevealQueue {
    DailyBonus : Daily Streak Modal
    MysteryEgg : Pet Egg / Ship Crate Modal
    DailyBonus --> MysteryEgg : closeDailyBonusModal -> playNextReveal
  }

  RevealQueue --> SummaryView : Reveal queue empty
  SummaryView : #mission-summary-view<br/>Score, Bonus Progress Meter & Pass Card
  SummaryView --> PlayHome : Return / Fly Again

  SummaryView --> MiniGameStage : Bonus Pass Earned - manual or autoPlay
  Hangar --> MiniGameStage : Buy Store Arcade Pass - 50 coins
  TestLab --> MiniGameStage : Parent Test Run - 0 coins

  state "Canvas Mini-Game Stage" as MiniGameStage {
    Running : #minigame-stage-view - rAF + Pointer / Keyboard / Tilt
    GameOver : #mg-gameover-overlay - High Score + up to 50 coins
    Running --> GameOver : Lose / End Run
    GameOver --> Running : Replay - Test Lab only
  }

  MiniGameStage --> PlayHome : One-shot Bonus Exit
  MiniGameStage --> Hangar : One-shot Store Exit
  MiniGameStage --> TestLab : Test Lab Exit
```

---

## 4. Core Runtime Sequences

### 4A. Mission Loop, Mastery & Reward Pipeline

```mermaid
sequenceDiagram
  autonumber
  actor Player
  participant UI as app.js (UI & Loop)
  participant Data as MATH_LESSONS / GAME_REWARDS
  participant Store as GameStorage (localStorage)
  participant FX as SVGRenderer & SoundFX

  Player->>UI: Tap Play / Asteroid / Boss
  UI->>Data: buildQuestionQueue() or buildAdaptiveQueue()
  UI->>UI: startMission() + syncAppViewportVars()
  loop Each Question
    UI->>FX: renderPet() / renderShip() / renderBoss()
    Player->>UI: Submit answer / tap Asteroid / tap Scanner
    UI->>UI: evaluateAnswer() & update questionStats (max 50 pts)
    alt Correct
      UI->>FX: fireShipLaserAt() / SoundFX.correct(streak)
    else Wrong or Timeout
      UI->>FX: pet shake / shield hit / SoundFX.wrong()
    end
  end
  UI->>UI: finishMission()
  UI->>UI: checkAndAwardDailyBonus()
  UI->>Data: claimEligibleBattlePassTiers() + syncEarnedBadges()
  UI->>Store: saveRoot()
  UI->>UI: playNextReveal - Daily Modal, Eggs, Crates
  UI-->>Player: Render #mission-summary-view
```

### 4B. Offline Cache-First Service Worker (`sw.js`)

When bumped to a new `CACHE_VERSION`, unchanged query-versioned assets (like `data/addition.js?v=1.2.0`) are copied locally from the old cache instead of being re-downloaded over the network.

```mermaid
sequenceDiagram
  autonumber
  participant Page as index.html / app.js
  participant SW as sw.js (Service Worker)
  participant OldCache as Previous math-galaxy-v*
  participant NewCache as New math-galaxy-v*
  participant Net as GitHub Pages / Server

  Page->>SW: navigator.serviceWorker.register("./sw.js")
  SW->>OldCache: inspect old caches on install
  loop Every URL in CORE_ASSETS
    alt Unchanged asset exists in OldCache (not shell)
      OldCache-->>SW: cachedHit.clone()
      SW->>NewCache: put(url, cachedHit)
    else Shell or newly bumped ?v= asset
      SW->>Net: fetch(url, { cache: "no-cache" })
      Net-->>SW: Response
      SW->>NewCache: put(url, Response)
    end
  end
  SW->>SW: skipWaiting() -> activate
  SW->>OldCache: delete old math-galaxy-v* caches
  SW->>Page: clients.claim() + deferred toast (waits if in-mission/in-minigame)

  Note over Page,Net: Runtime Requests
  Page->>SW: GET same-origin asset (not sw.js)
  SW->>NewCache: cache.match(request)
  alt Cache Hit
    NewCache-->>Page: Return cached Response offline/instantly
  else Cache Miss
    SW->>Net: fetch(request)
    Net-->>Page: Return & backfill NewCache
  end
```

### 4C. Cross-Device Profile Transfer (`MGQ1:`)

```mermaid
sequenceDiagram
  autonumber
  actor Parent
  participant UI as app.js (Settings Modal)
  participant Storage as GameStorage (js/storage.js)

  Parent->>UI: Click Export (Active Kid or All Kids)
  UI->>Storage: exportSaveCode(root, scope)
  Storage->>Storage: compactStatsForExport() + JSON + UTF-8 Base64
  Storage-->>UI: "MGQ1:<base64>"

  Parent->>UI: Paste save code on another device & Import
  UI->>Storage: importSaveCode(root, rawText, mode)
  Storage->>Storage: Check <= 500k chars & reject __proto__/constructor
  Storage->>Storage: Decode UTF-8 Base64 -> JSON.parse() -> normalizeKid()
  Storage->>Storage: saveRoot(root)
  Storage-->>UI: { ok: true, importedCount, firstKidId }
```

### 4D. Earned Bonus Mini-Game, Store Pass & Coin Payout

```mermaid
sequenceDiagram
  autonumber
  actor Kid
  participant App as app.js (Controller)
  participant Lab as MiniGameLab (lab.js)
  participant Game as Mini-Game Module (Canvas + Tilt)
  participant Store as GameStorage & Arcade Scores

  alt Earned After Math Mission
    App->>App: finishMission() adds mission.correct to bonusCorrectProgress
    App->>App: Beat mission AND progress >= bonusProblemsInterval
    App->>Lab: grant bonusPassAvailable & reset bonusCorrectProgress = 0
    alt kid.autoPlayBonusGame == true
      App-->>Kid: Open #bonus-picker-modal with all 10 games
      Kid->>Lab: Pick game -> launchBonusGameById(id, oneShot=true, awardCoins=true)
    else autoPlayBonusGame == false
      App-->>Kid: Show #summary-bonus-grid with all 10 games
      Kid->>Lab: Pick game -> launchBonusGameById(id, oneShot=true, awardCoins=true)
    end
  else Purchased in Store
    Kid->>App: Click Play 50 Coins in Shop
    App->>Store: Deduct 50 coins & saveRoot()
    App->>Lab: launchGame(id, oneShot=true, awardCoins=true, isStoreRun=true)
  end

  Lab->>Game: create(ctx, api) & rAF loop
  opt Astro Pet Jump (supportsTilt)
    Kid-->>Lab: DeviceOrientation e.gamma / Touch / Keys
    Lab->>Game: onTilt(gamma)
  end
  Game-->>Lab: endRun(score, msg)
  Lab->>Store: saveBestScore(gameId, kidId, score)
  Lab->>App: awardMiniGameCoins(min(50, scaledCoins))
  App->>Store: Add earned coins <= 50 & saveRoot()
  Lab-->>Kid: Game Over (one-shot exit back to Math or Shop)
```

---

## 5. Module & Codebase Quick-Index (For Developers & LLMs)

| File | Global / Responsibility | Key Entry Points & Notes |
| --- | --- | --- |
| [`index.html`](index.html) | App shell, `<meta>` same-origin CSP, modals & all view containers | Views: `#mission-select-view`, `#mission-play-view`, `#asteroid-arcade-view`, `#mission-summary-view`, `#tab-hangar`, `#tab-arcade-lab` (PIN-gated Test Lab + stage), `#tab-leaderboard`, `#tab-tables` |
| [`styles.css`](styles.css) | Dark space theme, mobile responsive layout, stacked fractions, animations | Active-play viewport locks: `html.in-mission-lock`, `body.in-mission`, `body.in-arcade`, `body.in-minigame`, mobile media query (`max-width: 600px`) |
| [`sw.js`](sw.js) | Offline cache-first PWA service worker | `CACHE_VERSION`, `CORE_ASSETS`, asset carryover on `install`, cleanup on `activate` |
| [`data/addition.js`](data/addition.js), [`subtraction.js`](data/subtraction.js), [`multiplication.js`](data/multiplication.js), [`division.js`](data/division.js) | `window.MATH_LESSONS[opKey]` | 4 operations, 54 sub-lessons, 1,096 problems `{ id, q, a, difficulty, bestTime }` |
| [`data/rewards.js`](data/rewards.js) | `window.GAME_REWARDS` | 20 `ships` + 20 `shopShips`, 20 `pets` + 20 `shopPets`, 27 `shipWeapons`, 24–25 items per customization category, 64 `battlePass` tiers, `pilotRanks`, `badges`, `petTreats`, `hangarToys` |
| [`js/storage.js`](js/storage.js) | `window.GameStorage` | `loadRoot`, `saveRoot`, `addKid`, `resetActiveKid`, `exportSaveCode`, `importSaveCode`, `sanitizePilotName`, `normalizeKid` (incl. bonus interval & auto-play fields) |
| [`js/svg-renderer.js`](js/svg-renderer.js) | `window.SVGRenderer` | Procedural SVG markup: `renderShip`, `renderPet`, `renderEgg`, `renderShipCrate`, `renderBoss` (scoped gradient IDs) |
| [`js/sound.js`](js/sound.js) | `window.SoundFX` | Web Audio API synthesis: `getAudioContext`, `click`, `correct`, `wrong`, `unlock`, `missionComplete`, `setMuted` |
| [`vendor/three.min.js`](vendor/three.min.js) | `window.THREE` | Self-hosted Three.js (`v0.187.0` subset + MIT license) powering offline 3D WebGL mini-games |
| [`js/minigames/`](js/minigames/lab.js) | `window.MiniGameLab` | Modular 13-game 2D/3D arcade (`lab.js`, `pet-jump.js` w/ tilt, `solar-duel.js`, `thruster-dash.js`, `brick-breaker.js`, `orbit-hopper.js`, `alien-squadron.js`, `comet-catcher.js`, `star-trail.js`, `warp-lanes.js`, `black-hole.js`, plus PIN-lab-only `crash-junction.js`, 4-map sandy desert `pet-racer.js` w/ smashable props & NPCs, and 3-arena 3D-driver `demolition-derby.js`), 4.5s Quick-Crash retry, 50-coin cap (`calculateCoinsEarned`), SVG-to-canvas sprites & `localStorage["math_galaxy_arcade_scores_v1"]` |
| [`js/app.js`](js/app.js) | Main controller, math engine & view renderers (`4,288` lines) | Viewport & ranks (`~1–175`), pass/locks/tabs (`~176–580`), queue/distractors/asteroid weapons (`~580–1500`), boss/parser/bonus pass/mission loop (`~1500–2480`), summary/reveal modals (`~2480–2640`), hangar/shop passes/kids/tables/PIN gate/leaderboard/events/SW (`~2640–4288`) |
| [`tests/`](tests/syntax-lint.test.js) | `npm test` (`node --test tests/*.test.js`) | `math-gameplay.test.js`, `minigames.test.js`, `rewards-svg.test.js`, `security-transfer.test.js`, `syntax-lint.test.js`, plus VM `helpers/sandbox.js` |
