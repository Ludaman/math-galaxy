# Project Testing & Token Budget Rules (`math-galaxy`)

1. **Always Run Fast CLI Checks (`npm test`):**
   Run `npm test` (`node --test tests/*.test.js`) after any code or data edit. It executes syntax checks, static CSS/HTML/CSP lints, and unit tests in under 1 second using zero browser tokens.

2. **Do NOT Run Browser GUI Tests Automatically:**
   - **Never** launch the `browser` subagent automatically on routine commits, JS/data updates, or CSS tweaks unless the user explicitly asks to run GUI tests.
   - **Never** test `https://ludaman.github.io/math-galaxy/` unless the user explicitly requests a live deploy parity check.
   - When the user *does* ask for a local GUI check (`tests/serve-local.js`), default to checking **only the affected screen/viewport** (e.g., `360x640` mobile + `1280x800` desktop) rather than running the full 5-viewport audit every time, unless they ask for the `"full GUI matrix"`.
   - Split multi-screen GUI checks into short focused passes (one viewport/screen per pass) and update the checklist after each pass so the user sees live step progress instead of waiting on one long silent run.

3. **Architecture & Code Index (`ARCHITECTURE.md`):**
   - Check `ARCHITECTURE.md` first for UML diagrams, state schemas, and exact module/section line ranges in `js/app.js` before scanning whole files. Keep `ARCHITECTURE.md` updated when adding modules, storage fields, or views.
