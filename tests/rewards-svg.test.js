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

test("Battle Pass items and Coin Shop items remain 100% exclusive with >= 20 store items per category", () => {
  const { R } = loadRewardsAndSvg();
  assert(R.battlePass.length >= 50, `Expected >= 50 battlePass tiers, got ${R.battlePass.length}`);
  assert.equal(R.ships.length, 20);
  assert(R.shopShips.length >= 20, `Expected >= 20 shopShips, got ${R.shopShips.length}`);
  assert.equal(R.pets.length, 20);
  assert(R.shopPets.length >= 20, `Expected >= 20 shopPets, got ${R.shopPets.length}`);

  const categoryArrays = [
    ["shipPaints", R.shipPaints],
    ["shipTrails", R.shipTrails],
    ["shipDecals", R.shipDecals],
    ["shipWeapons", R.shipWeapons],
    ["petSuits", R.petSuits],
    ["petHats", R.petHats],
    ["petAuras", R.petAuras],
    ["petAnims", R.petAnims]
  ];

  const bpIds = new Set(R.battlePass.map((t) => t.id));
  for (const [label, arr] of categoryArrays) {
    const shopItems = arr.filter((x) => !x.bpExclusive && x.cost > 0);
    assert(shopItems.length >= 20, `Category ${label} has only ${shopItems.length} store items (need >= 20)`);
    for (const bpItem of arr.filter((x) => x.bpExclusive)) {
      assert(bpIds.has(bpItem.id), `BP exclusive ${bpItem.id} missing from R.battlePass`);
    }
  }

  const shopPurchasableIds = [
    ...R.shopShips.map((x) => x.id),
    ...R.shopPets.map((x) => x.id),
    ...categoryArrays.flatMap(([, arr]) => arr.filter((x) => !x.bpExclusive && x.cost > 0).map((x) => x.id))
  ];

  for (const sid of shopPurchasableIds) {
    assert(!bpIds.has(sid), `Overlap found between Battle Pass and Coin Shop: ${sid}`);
  }
});

test("SVGRenderer produces valid SVG markup for all 40 ships, 40 pets, 25+ weapons, gradient paints/suits, eggs, and crates", () => {
  const { R, SVG } = loadRewardsAndSvg();
  const allShips = [...R.ships, ...R.shopShips];
  const allPets = [...R.pets, ...R.shopPets];

  for (const s of allShips) {
    const html = SVG.renderShip({ shipId: s.id, shipWeaponId: "weapon-starburst", shipPaintId: "paint-grad-galaxy" });
    assert(html.includes("<svg") && html.includes("</svg>"), `Ship SVG failed for ${s.id}`);
  }
  for (const w of R.shipWeapons) {
    const html = SVG.renderShip({ shipId: "comet-cruiser", shipWeaponId: w.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Weapon SVG failed for ${w.id}`);
  }
  for (const pnt of R.shipPaints) {
    const html = SVG.renderShip({ shipId: "comet-cruiser", shipPaintId: pnt.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Paint SVG failed for ${pnt.id}`);
  }
  for (const tr of R.shipTrails) {
    const html = SVG.renderShip({ shipId: "comet-cruiser", shipTrailId: tr.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Trail SVG failed for ${tr.id}`);
  }
  for (const p of allPets) {
    const html = SVG.renderPet({ petId: p.id, petHatId: "hat-visor", petSuitId: "suit-grad-galaxy", petAnimId: "anim-starhop" });
    assert(html.includes("<svg") && html.includes("</svg>"), `Pet SVG failed for ${p.id}`);
  }
  for (const h of R.petHats) {
    const html = SVG.renderPet({ petId: "astro-pup", petHatId: h.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Hat SVG failed for ${h.id}`);
  }
  for (const au of R.petAuras) {
    const html = SVG.renderPet({ petId: "astro-pup", petAuraId: au.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Aura SVG failed for ${au.id}`);
  }
  for (const su of R.petSuits) {
    const html = SVG.renderPet({ petId: "astro-pup", petSuitId: su.id });
    assert(html.includes("<svg") && html.includes("</svg>"), `Suit SVG failed for ${su.id}`);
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
    ...R.pets.slice(0, 5).map((p) => SVG.renderEgg(p.id, false)),
    SVG.renderShip({ shipId: "comet-cruiser", shipPaintId: "paint-grad-galaxy" }),
    SVG.renderShip({ shipId: "nova-rocket", shipPaintId: "paint-grad-rainbow" }),
    SVG.renderPet({ petId: "astro-pup", petSuitId: "suit-grad-galaxy" }),
    SVG.renderPet({ petId: "cosmo-cat", petSuitId: "suit-grad-rainbow" })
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
