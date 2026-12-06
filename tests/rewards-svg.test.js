const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { createAppSandbox, runRepoScript } = require("./helpers/sandbox");

function loadRewardsAndSvg() {
  const { sandbox } = createAppSandbox();
  runRepoScript(sandbox, path.join("data", "rewards.js"));
  runRepoScript(sandbox, path.join("js", "svg-renderer.js"));
  return {
    R: sandbox.window.GAME_REWARDS,
    SVG: sandbox.window.SVGRenderer
  };
}

test("Battle Pass items and Coin Shop items remain 100% exclusive with zero ID overlap", () => {
  const { R } = loadRewardsAndSvg();
  assert.equal(R.battlePass.length, 31);
  assert.equal(R.ships.length, 15);
  assert.equal(R.shopShips.length, 4);
  assert.equal(R.pets.length, 15);
  assert.equal(R.shopPets.length, 4);

  const bpIds = new Set(R.battlePass.map((t) => t.id));
  const shopPurchasableIds = [
    ...R.shopShips.map((x) => x.id),
    ...R.shopPets.map((x) => x.id),
    ...[
      ...R.shipPaints,
      ...R.shipTrails,
      ...R.shipDecals,
      ...R.shipWeapons,
      ...R.petSuits,
      ...R.petHats,
      ...R.petAuras,
      ...R.petAnims
    ]
      .filter((x) => !x.bpExclusive && x.cost > 0)
      .map((x) => x.id)
  ];

  for (const sid of shopPurchasableIds) {
    assert(!bpIds.has(sid), `Overlap found between Battle Pass and Coin Shop: ${sid}`);
  }
});

test("SVGRenderer produces valid SVG markup for all 19 ships, 19 pets, eggs, and 15 ship crates", () => {
  const { R, SVG } = loadRewardsAndSvg();
  const allShips = [...R.ships, ...R.shopShips];
  const allPets = [...R.pets, ...R.shopPets];

  for (const s of allShips) {
    const html = SVG.renderShip({ shipId: s.id, shipWeaponId: "weapon-starburst" });
    assert(html.includes("<svg") && html.includes("</svg>"), `Ship SVG failed for ${s.id}`);
  }
  for (const p of allPets) {
    const html = SVG.renderPet({ petId: p.id, petHatId: "hat-visor", petAnimId: "anim-starhop" });
    assert(html.includes("<svg") && html.includes("</svg>"), `Pet SVG failed for ${p.id}`);
  }
  for (const s of R.ships) {
    const closed = SVG.renderShipCrate(s.id, false);
    const opened = SVG.renderShipCrate(s.id, true);
    assert(closed.includes("crate-svg") && opened.includes("crate-svg"), `Crate SVG failed for ${s.id}`);
  }
  for (const p of R.pets) {
    const closedEgg = SVG.renderEgg(p.id, false);
    const openEgg = SVG.renderEgg(p.id, true);
    assert(closedEgg.includes("<svg") && openEgg.includes("<svg"), `Egg SVG failed for ${p.id}`);
  }
});

test("SVGRenderer scopes gradient/aura IDs uniquely and resolves all url(#...) references", () => {
  const { R, SVG } = loadRewardsAndSvg();
  const renderedSamples = [
    ...R.ships.slice(0, 5).map((s) => SVG.renderShipCrate(s.id, false)),
    ...R.pets.slice(0, 5).map((p) => SVG.renderEgg(p.id, false))
  ];

  const allIds = [];
  for (const svgHtml of renderedSamples) {
    const localIds = new Set([...svgHtml.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    const urlRefs = [...svgHtml.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
    for (const ref of urlRefs) {
      assert(localIds.has(ref), `Dangling SVG url(#${ref}) not defined inside same <svg>`);
    }
    for (const id of localIds) {
      assert(!allIds.includes(id), `Duplicate SVG def id across rendered items: ${id}`);
      allIds.push(id);
    }
  }
});
