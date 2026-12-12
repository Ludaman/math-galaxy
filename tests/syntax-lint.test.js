const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT_DIR } = require("./helpers/sandbox");

function listFilesRecursive(dir, extFilter) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full, extFilter));
    else if (full.endsWith(extFilter)) out.push(full);
  }
  return out;
}

test("All JS files pass Node syntax check (node --check)", () => {
  const jsFiles = listFilesRecursive(ROOT_DIR, ".js");
  assert(jsFiles.length >= 10, `Expected at least 10 JS files, found ${jsFiles.length}`);
  for (const file of jsFiles) {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  }
});

test("JSON files (manifest.json, package.json) parse cleanly and PWA orientation matches spec", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "manifest.json"), "utf8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "portrait");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test("index.html has unique IDs, valid local asset paths, and matching version cache-busters", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  const appJs = fs.readFileSync(path.join(ROOT_DIR, "js", "app.js"), "utf8");
  const versionMatch = appJs.match(/const\s+APP_VERSION\s*=\s*"v([^"]+)"/);
  assert(versionMatch, "APP_VERSION constant must exist in js/app.js");
  const appVer = versionMatch[1];
  assert.equal(appVer, pkg.version, "package.json version must match APP_VERSION");

  // Check duplicate IDs
  const idMatches = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  const duplicates = [];
  for (const id of idMatches) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `Duplicate HTML IDs found: ${duplicates.join(", ")}`);

  // Check local script/stylesheet references exist and use current ?v= query
  const localRefs = [
    ...html.matchAll(/(?:src|href)="(styles\.css[^"]*|data\/[^"]*|js\/[^"]*|vendor\/[^"]*|manifest\.json)"/g)
  ].map((m) => m[1]);
  assert(localRefs.length >= 10, "Expected local stylesheet, manifest, data, and js references");
  for (const ref of localRefs) {
    const [cleanRel, query] = ref.split("?");
    assert(fs.existsSync(path.join(ROOT_DIR, cleanRel)), `Missing referenced asset: ${cleanRel}`);
    if (query) {
      assert.match(query, /^v=\d+\.\d+\.\d+$/, `Invalid cache-buster on ${cleanRel}: ?${query}`);
    }
    if (cleanRel === "styles.css" || cleanRel === "js/app.js") {
      assert.equal(query, `v=${appVer}`, `Core entry asset ${cleanRel} cache-buster ?${query} !== ?v=${appVer}`);
    }
  }

  // Verify Service Worker cache version & CORE_ASSETS match index.html references
  const swPath = path.join(ROOT_DIR, "sw.js");
  assert(fs.existsSync(swPath), "sw.js Service Worker file must exist at repo root");
  const swCode = fs.readFileSync(swPath, "utf8");
  const swVerMatch = swCode.match(/const\s+CACHE_VERSION\s*=\s*"([^"]+)"/);
  assert(swVerMatch, "CACHE_VERSION constant must exist in sw.js");
  assert.equal(swVerMatch[1], appVer, `sw.js CACHE_VERSION (${swVerMatch[1]}) !== APP_VERSION (${appVer})`);
  for (const ref of localRefs) {
    assert(swCode.includes(`./${ref}`), `sw.js CORE_ASSETS missing ./${ref}`);
  }
});

test("CSS has balanced braces and no stray unclosed blocks", () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") depth--;
    assert(depth >= 0, `Unexpected closing brace in styles.css near index ${i}`);
  }
  assert.equal(depth, 0, `Unclosed CSS brace depth in styles.css: ${depth}`);
});

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]) {
  const linear = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test("Production JS and data modules follow static hygiene and offline CSP rules", () => {
  const prodFiles = [
    ...listFilesRecursive(path.join(ROOT_DIR, "js"), ".js"),
    ...listFilesRecursive(path.join(ROOT_DIR, "data"), ".js")
  ];
  const forbiddenPatterns = [
    { re: /\bfetch\s*\(/, label: "fetch()" },
    { re: /\bXMLHttpRequest\b/, label: "XMLHttpRequest" },
    { re: /\beval\s*\(/, label: "eval()" },
    { re: /\bnew\s+Function\s*\(/, label: "new Function()" },
    { re: /\bvar\s+[A-Za-z_$]/, label: "var declaration" },
    { re: /\bconsole\.log\s*\(/, label: "console.log()" }
  ];

  for (const file of prodFiles) {
    const content = fs.readFileSync(file, "utf8");
    const rel = path.relative(ROOT_DIR, file);
    for (const rule of forbiddenPatterns) {
      assert(!rule.re.test(content), `Forbidden ${rule.label} found in ${rel}`);
    }
  }
});

test("CSS layout and WCAG contrast guards enforce mobile fit, subtab contrast, and short-window rules", () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");

  // 1. Sublesson grid must clamp min track below narrow mobile widths and wrap action buttons
  assert(
    /\.sublesson-grid\s*\{[^}]*minmax\(\s*min\([^)]+,\s*100%\)/s.test(css),
    ".sublesson-grid must wrap minmax(..., 100%) to prevent mobile card overflow"
  );
  assert(
    /\.sub-actions\s*\{[^}]*flex-wrap:\s*wrap/s.test(css),
    ".sub-actions must allow flex-wrap: wrap so Boss buttons stay inside cards"
  );

  // 2. Mobile fraction special keypad row must not lock vertical padding with !important
  const specialRuleMatch = css.match(/\.pad-special\s*\{([^}]+)\}/);
  assert(specialRuleMatch, ".pad-special rule missing");
  assert(!/padding:[^;]*!important/.test(specialRuleMatch[1]), ".pad-special must not freeze padding with !important");

  // 3. Battle Pass subtitle must wrap cleanly rather than truncating with ellipsis
  const bpSubMatch = css.match(/\.bp-compact-sub\s*\{([^}]+)\}/);
  assert(bpSubMatch, ".bp-compact-sub rule missing");
  assert(!/text-overflow:\s*ellipsis/.test(bpSubMatch[1]), ".bp-compact-sub should wrap instead of ellipsis-truncating");

  // 4. Hangar subtab inactive label must maintain WCAG AA contrast (>= 4.5:1) against dark navy #1e2752
  const subtabMatch = css.match(/\.subtab-btn\s*\{([^}]+)\}/);
  assert(subtabMatch, ".subtab-btn rule missing");
  const colorMatch = subtabMatch[1].match(/color:\s*(#[0-9a-fA-F]{3,6})/);
  assert(colorMatch, ".subtab-btn must specify an explicit hex foreground color for contrast check");
  const ratio = contrastRatio(colorMatch[1], "#1e2752");
  assert(ratio >= 4.5, `.subtab-btn contrast ratio ${ratio.toFixed(2)} against #1e2752 is below 4.5:1`);

  // 5. Short viewport rule must hide/compact navigation & prompt above the fold
  assert(
    /@media\s*\(max-height:\s*540px\)\s*\{[\s\S]*body\.in-mission\s+\.main-nav/.test(css),
    "@media (max-height: 540px) must compact/hide non-essential nav chrome in active missions"
  );

  // 6. Active gameplay lock must anchor to live visualViewport vars instead of 100dvh + inset:0 bleed
  assert(
    css.includes("height: var(--app-vh, 100svh)") &&
      css.includes("top: var(--app-vtop, 0px)") &&
      /body\.in-mission,\s*body\.in-arcade\s*\{[^}]*min-height:\s*0/s.test(css) &&
      /body\.in-arcade\s*\{[^}]*min-height:\s*0/s.test(css),
    "Active mission/arcade layout must reset min-height: 0 and anchor to --app-vh and --app-vtop"
  );
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
  assert(
    !indexHtml.includes("viewport-fit=cover"),
    "index.html viewport must not enable viewport-fit=cover so OS nav bars do not overlap controls"
  );
  assert(
    /body\.in-tilt-game\s+\.rotate-portrait-overlay[\s\S]*?display:\s*none/.test(css),
    "body.in-tilt-game must suppress .rotate-portrait-overlay while tilt-steering Astro Pet Jump"
  );
});
