// Pets (15), Spaceships (15), Customizations, Pet Animations, Ship Weapons, and Battle Pass

window.GAME_REWARDS = {
  ships: [
    { id: "comet-cruiser",  name: "Comet Cruiser",   tagline: "Reliable starter scout ship",       unlockAt: 0 },
    { id: "nova-rocket",    name: "Nova Rocket",     tagline: "Twin-fin supersonic booster",       unlockAt: 6 },
    { id: "star-dart",      name: "Star Dart",       tagline: "Razor-fast needle interceptor",     unlockAt: 14 },
    { id: "saucer-zing",    name: "Saucer Zing",     tagline: "Spinning cosmic UFO cruiser",       unlockAt: 24 },
    { id: "astro-blimp",    name: "Astro Blimp",     tagline: "Cozy sky-whale dirigible",          unlockAt: 34 },
    { id: "twin-pod",       name: "Twin Pod Racer",  tagline: "Dual-engine canyon speedster",      unlockAt: 46 },
    { id: "hyper-wing",     name: "Hyper Wing",      tagline: "Sleek delta-wing starfighter",      unlockAt: 58 },
    { id: "solar-sailer",   name: "Solar Sailer",    tagline: "Golden crescent sun-glider",        unlockAt: 72 },
    { id: "meteor-tank",    name: "Meteor Cruiser",  tagline: "Armored asteroid-breaker rig",      unlockAt: 88 },
    { id: "quantum-orb",    name: "Quantum Orb",     tagline: "Gyro-ringed energy sphere",         unlockAt: 105 },
    { id: "trident-jet",    name: "Trident Jet",     tagline: "Three-pronged warp fighter",        unlockAt: 122 },
    { id: "nebula-whale",   name: "Nebula Whale",    tagline: "Gentle giant star-whale ship",      unlockAt: 140 },
    { id: "omega-shuttle",  name: "Omega Shuttle",   tagline: "Classic deep-space orbiter",        unlockAt: 160 },
    { id: "galaxy-dragon",  name: "Galaxy Phoenix",  tagline: "Solar-winged firebird flagship",    unlockAt: 185 },
    { id: "cosmic-crown",   name: "Cosmic Sovereign",tagline: "Legendary golden command ship",     unlockAt: 215 }
  ],

  pets: [
    { id: "astro-pup",         name: "Astro Pup",         tagline: "Loyal space hound who loves treats",   unlockAt: 0 },
    { id: "cosmo-cat",         name: "Cosmo Cat",         tagline: "Quick-thinking cosmic kitty",          unlockAt: 3 },
    { id: "byte-bunny",        name: "Byte Bunny",        tagline: "Super-speedy calculator hopper",       unlockAt: 10 },
    { id: "star-fox",          name: "Star Fox",          tagline: "Clever orange comet explorer",         unlockAt: 18 },
    { id: "luna-panda",        name: "Luna Panda",        tagline: "Bamboo-munching moon bear",            unlockAt: 28 },
    { id: "nebula-dino",       name: "Nebula Dino",       tagline: "Friendly green star-saurus",           unlockAt: 40 },
    { id: "turbo-turtle",      name: "Turbo Turtle",      tagline: "Rocket-shelled space cruiser",         unlockAt: 52 },
    { id: "plasma-penguin",    name: "Plasma Penguin",    tagline: "Ice-cool galaxy waddler",              unlockAt: 65 },
    { id: "comet-frog",        name: "Comet Frog",        tagline: "Bouncy zero-G leap champion",          unlockAt: 80 },
    { id: "robo-owl",          name: "Robo Owl",          tagline: "Wise math-scanning cyber bird",        unlockAt: 96 },
    { id: "glitch-dragon",     name: "Glitch Dragon",     tagline: "Spark-breathing baby star dragon",     unlockAt: 114 },
    { id: "galaxy-axolotl",    name: "Galaxy Axolotl",    tagline: "Smiling pink nebula swimmer",          unlockAt: 132 },
    { id: "quantum-koala",     name: "Quantum Koala",     tagline: "Sleepy-eyed eucalyptus astronaut",     unlockAt: 150 },
    { id: "solar-lion",        name: "Solar Lion",        tagline: "Brave golden star-cub",                unlockAt: 172 },
    { id: "starlight-unicorn", name: "Starlight Unicorn", tagline: "Mythic rainbow-horned legend",         unlockAt: 200 }
  ],

  shipPaints: [
    { id: "paint-cobalt",  name: "Cobalt Blue",   primary: "#38bdf8", secondary: "#0284c7", accent: "#fde047", cost: 0 },
    { id: "paint-crimson", name: "Crimson Flame", primary: "#f43f5e", secondary: "#be123c", accent: "#fbbf24", cost: 15 },
    { id: "paint-nebula",  name: "Nebula Violet", primary: "#a855f7", secondary: "#6d28d9", accent: "#67e8f9", cost: 20 },
    { id: "paint-emerald", name: "Emerald Mint",  primary: "#34d399", secondary: "#059669", accent: "#fef08a", cost: 25 },
    { id: "paint-gold",    name: "Solar Gold",    primary: "#fbbf24", secondary: "#d97706", accent: "#ffffff", cost: 35 },
    { id: "paint-stealth", name: "Cyber Neon",    primary: "#334155", secondary: "#0f172a", accent: "#22d3ee", cost: 45 }
  ],

  shipTrails: [
    { id: "trail-classic", name: "Classic Flame",  colors: ["#f97316", "#facc15"], cost: 0 },
    { id: "trail-plasma",  name: "Plasma Cyan",    colors: ["#22d3ee", "#3b82f6"], cost: 15 },
    { id: "trail-emerald", name: "Ion Emerald",    colors: ["#34d399", "#a3e635"], cost: 20 },
    { id: "trail-pink",    name: "Comet Berry",    colors: ["#f472b6", "#c084fc"], cost: 25 },
    { id: "trail-rainbow", name: "Rainbow Warp",   colors: ["#f43f5e", "#facc15", "#34d399", "#38bdf8"], cost: 45 }
  ],

  shipDecals: [
    { id: "decal-star",   name: "Star Emblem",   symbol: "★",  cost: 0 },
    { id: "decal-bolt",   name: "Bolt Strike",   symbol: "⚡", cost: 12 },
    { id: "decal-paw",    name: "Paw Crest",     symbol: "🐾", cost: 18 },
    { id: "decal-planet", name: "Ringed Planet", symbol: "🪐", cost: 24 },
    { id: "decal-crown",  name: "Galaxy Crown",  symbol: "👑", cost: 40 }
  ],

  // NEW Ship Extra: Weapons!
  shipWeapons: [
    { id: "weapon-none",      name: "Scout Bumper",       desc: "Clean unarmed explorer",      color: "#94a3b8", cost: 0 },
    { id: "weapon-laser",     name: "Twin Laser Blasters",desc: "Crisp cyan wing lasers",      color: "#22d3ee", cost: 15 },
    { id: "weapon-starburst", name: "Starburst Blasters", desc: "Battle Pass triple star-beam",color: "#f472b6", cost: 0, bpExclusive: true, battlePassTier: 6 },
    { id: "weapon-plasma",    name: "Plasma Nose Cannon", desc: "Glowing purple energy tip",   color: "#c084fc", cost: 22 },
    { id: "weapon-missiles",  name: "Star Missile Pods",  desc: "Twin mini rocket launchers",  color: "#f43f5e", cost: 28 },
    { id: "weapon-ion",       name: "Ion Lightning Coil", desc: "Electric zapper emitter",     color: "#fde047", cost: 35 },
    { id: "weapon-nova",      name: "Nova Tri-Beam",      desc: "Rainbow star-power array",    color: "#34d399", cost: 45 }
  ],

  petSuits: [
    { id: "suit-sky",    name: "Sky Suit",     color: "#60a5fa", trim: "#fde047", cost: 0 },
    { id: "suit-berry",  name: "Berry Suit",   color: "#f472b6", trim: "#ffffff", cost: 15 },
    { id: "suit-lime",   name: "Turbo Lime",   color: "#4ade80", trim: "#fef08a", cost: 20 },
    { id: "suit-orange", name: "Mars Orange",  color: "#fb923c", trim: "#38bdf8", cost: 25 },
    { id: "suit-royal",  name: "Royal Purple", color: "#a78bfa", trim: "#fbbf24", cost: 35 }
  ],

  petHats: [
    { id: "hat-none",    name: "Space Helmet",    cost: 0 },
    { id: "hat-cap",     name: "Pilot Cap",       cost: 15 },
    { id: "hat-visor",   name: "Cyber Holo-Visor",cost: 0, bpExclusive: true, battlePassTier: 8 },
    { id: "hat-shades",  name: "Cool Shades",     cost: 20 },
    { id: "hat-antenna", name: "Alien Antenna",   cost: 25 },
    { id: "hat-wizard",  name: "Star Wizard",     cost: 35 },
    { id: "hat-crown",   name: "Royal Crown",     cost: 45 }
  ],

  petAuras: [
    { id: "aura-none",     name: "No Aura",       color: "transparent", cost: 0 },
    { id: "aura-sparkles", name: "Star Sparkles", color: "#fde047",     cost: 18 },
    { id: "aura-shield",   name: "Holo Ring",     color: "#38bdf8",     cost: 28 },
    { id: "aura-nova",     name: "Nova Glow",     color: "#f472b6",     cost: 40 }
  ],

  // NEW Pet Extra: Custom Idle Animations!
  petAnims: [
    { id: "anim-dance",    name: "Space Groove",  desc: "Classic happy sway",          cost: 0 },
    { id: "anim-bounce",   name: "Super Hopper",  desc: "Bouncy elastic hops",         cost: 12 },
    { id: "anim-starhop",  name: "Comet Leap",    desc: "Battle Pass zero-G flip hop", cost: 0, bpExclusive: true, battlePassTier: 3 },
    { id: "anim-float",    name: "Zero-G Drift",  desc: "Smooth space floating",       cost: 18 },
    { id: "anim-wiggle",   name: "Turbo Jelly",   desc: "Fast excited wiggle",         cost: 24 },
    { id: "anim-moonwalk", name: "Moonwalk Glide",desc: "Side-to-side star glide",     cost: 30 },
    { id: "anim-spin",     name: "Dizzy Twirl",   desc: "Playful 360 twirl dance",     cost: 38 }
  ],

  // Coin-Shop-Exclusive Spaceships & Pets (never unlocked via Battle Pass)
  shopShips: [
    { id: "shop-ship-interceptor", name: "Shadow Fang",       desc: "Swept-wing stealth racer",     cost: 35 },
    { id: "shop-ship-ufo",         name: "Disco Saucer",      desc: "Neon party dome UFO",          cost: 50 },
    { id: "shop-ship-hornet",      name: "Turbo Hornet",      desc: "Split-wing canyon sprinter",   cost: 70 },
    { id: "shop-ship-titan",       name: "Titan Dreadnought", desc: "Triple-core flagship cruiser", cost: 95 }
  ],

  shopPets: [
    { id: "shop-pet-otter",     name: "Orbit Otter",      desc: "Splashy zero-G star swimmer", cost: 35 },
    { id: "shop-pet-redpanda",  name: "Nebula Red Panda", desc: "Fluffy cosmic bandit pal",    cost: 50 },
    { id: "shop-pet-chameleon", name: "Prism Chameleon",  desc: "Rainbow star-tail lizard",    cost: 70 },
    { id: "shop-pet-phoenix",   name: "Ember Phoenix",    desc: "Fiery mythic star-bird",      cost: 95 }
  ],

  // Extended Battle Pass covering all 14 unlockable eggs, 14 unlockable ship crates & BP-exclusive gear
  battlePass: [
    { tier: 1,  unlockAt: 3,   kind: "pet",   id: "cosmo-cat",         name: "Cosmo Cat",         subtitle: "Space Pet",          icon: "🐾" },
    { tier: 2,  unlockAt: 6,   kind: "ship",  id: "nova-rocket",       name: "Nova Rocket",       subtitle: "Spaceship",          icon: "🚀" },
    { tier: 3,  unlockAt: 8,   kind: "item",  id: "anim-starhop",      name: "Comet Leap",        subtitle: "BP Pet Animation",   equipKey: "petAnimId",    icon: "🌟" },
    { tier: 4,  unlockAt: 10,  kind: "pet",   id: "byte-bunny",        name: "Byte Bunny",        subtitle: "Space Pet",          icon: "🐾" },
    { tier: 5,  unlockAt: 14,  kind: "ship",  id: "star-dart",         name: "Star Dart",         subtitle: "Spaceship",          icon: "🚀" },
    { tier: 6,  unlockAt: 16,  kind: "item",  id: "weapon-starburst",  name: "Starburst Blasters",subtitle: "BP Ship Weapon",     equipKey: "shipWeaponId", icon: "💥" },
    { tier: 7,  unlockAt: 18,  kind: "pet",   id: "star-fox",          name: "Star Fox",          subtitle: "Space Pet",          icon: "🐾" },
    { tier: 8,  unlockAt: 22,  kind: "item",  id: "hat-visor",         name: "Cyber Holo-Visor",  subtitle: "BP Pet Visor",       equipKey: "petHatId",     icon: "🕶️" },
    { tier: 9,  unlockAt: 24,  kind: "ship",  id: "saucer-zing",       name: "Saucer Zing",       subtitle: "Spaceship",          icon: "🛸" },
    { tier: 10, unlockAt: 28,  kind: "pet",   id: "luna-panda",        name: "Luna Panda",        subtitle: "Space Pet",          icon: "🐾" },
    { tier: 11, unlockAt: 34,  kind: "ship",  id: "astro-blimp",       name: "Astro Blimp",       subtitle: "Spaceship",          icon: "🚀" },
    { tier: 12, unlockAt: 40,  kind: "pet",   id: "nebula-dino",       name: "Nebula Dino",       subtitle: "Space Pet",          icon: "🐾" },
    { tier: 13, unlockAt: 46,  kind: "ship",  id: "twin-pod",          name: "Twin Pod Racer",    subtitle: "Spaceship",          icon: "🚀" },
    { tier: 14, unlockAt: 52,  kind: "pet",   id: "turbo-turtle",      name: "Turbo Turtle",      subtitle: "Space Pet",          icon: "🐾" },
    { tier: 15, unlockAt: 58,  kind: "ship",  id: "hyper-wing",        name: "Hyper Wing",        subtitle: "Spaceship",          icon: "🚀" },
    { tier: 16, unlockAt: 65,  kind: "pet",   id: "plasma-penguin",    name: "Plasma Penguin",    subtitle: "Space Pet",          icon: "🐾" },
    { tier: 17, unlockAt: 72,  kind: "ship",  id: "solar-sailer",      name: "Solar Sailer",      subtitle: "Spaceship",          icon: "🚀" },
    { tier: 18, unlockAt: 80,  kind: "pet",   id: "comet-frog",        name: "Comet Frog",        subtitle: "Space Pet",          icon: "🐾" },
    { tier: 19, unlockAt: 88,  kind: "ship",  id: "meteor-tank",       name: "Meteor Cruiser",    subtitle: "Spaceship",          icon: "🚀" },
    { tier: 20, unlockAt: 96,  kind: "pet",   id: "robo-owl",          name: "Robo Owl",          subtitle: "Space Pet",          icon: "🐾" },
    { tier: 21, unlockAt: 105, kind: "ship",  id: "quantum-orb",       name: "Quantum Orb",       subtitle: "Spaceship",          icon: "🛸" },
    { tier: 22, unlockAt: 114, kind: "pet",   id: "glitch-dragon",     name: "Glitch Dragon",     subtitle: "Space Pet",          icon: "🐾" },
    { tier: 23, unlockAt: 122, kind: "ship",  id: "trident-jet",       name: "Trident Jet",       subtitle: "Spaceship",          icon: "🚀" },
    { tier: 24, unlockAt: 132, kind: "pet",   id: "galaxy-axolotl",    name: "Galaxy Axolotl",    subtitle: "Space Pet",          icon: "🐾" },
    { tier: 25, unlockAt: 140, kind: "ship",  id: "nebula-whale",      name: "Nebula Whale",      subtitle: "Spaceship",          icon: "🐋" },
    { tier: 26, unlockAt: 150, kind: "pet",   id: "quantum-koala",     name: "Quantum Koala",     subtitle: "Space Pet",          icon: "🐾" },
    { tier: 27, unlockAt: 160, kind: "ship",  id: "omega-shuttle",     name: "Omega Shuttle",     subtitle: "Spaceship",          icon: "🚀" },
    { tier: 28, unlockAt: 172, kind: "pet",   id: "solar-lion",        name: "Solar Lion",        subtitle: "Space Pet",          icon: "🐾" },
    { tier: 29, unlockAt: 185, kind: "ship",  id: "galaxy-dragon",     name: "Galaxy Phoenix",    subtitle: "Legendary Ship",     icon: "🚀" },
    { tier: 30, unlockAt: 200, kind: "pet",   id: "starlight-unicorn", name: "Starlight Unicorn", subtitle: "Mythic Space Pet",   icon: "🦄" },
    { tier: 31, unlockAt: 215, kind: "ship",  id: "cosmic-crown",      name: "Cosmic Sovereign",  subtitle: "Grand Flagship + 50🪙", coins: 50, icon: "👑" }
  ],

  starterLeaderboard: [
    { id: "npc_1", name: "Cadet Pip",    operation: "addition",       subLessonTitle: "Sums up to 10",       correct: 8,  total: 10, elapsedSec: 34.5, isNpc: true },
    { id: "npc_2", name: "Robo-7",       operation: "multiplication", subLessonTitle: "Tables of 2, 5 & 10", correct: 9,  total: 10, elapsedSec: 26.2, isNpc: true },
    { id: "npc_3", name: "Captain Nova", operation: "division",       subLessonTitle: "Divide by 2, 5 & 10", correct: 10, total: 10, elapsedSec: 21.8, isNpc: true }
  ],

  pilotRanks: [
    { id: "rank-cadet",     minCorrect: 0,   title: "Space Cadet",      icon: "🛰️", color: "#94a3b8" },
    { id: "rank-rookie",    minCorrect: 15,  title: "Orbit Rookie",     icon: "🛸", color: "#38bdf8" },
    { id: "rank-pilot",     minCorrect: 40,  title: "Star Pilot",       icon: "🚀", color: "#34d399" },
    { id: "rank-ace",       minCorrect: 80,  title: "Comet Ace",        icon: "☄️", color: "#a78bfa" },
    { id: "rank-captain",   minCorrect: 140, title: "Nebula Captain",   icon: "🌌", color: "#f472b6" },
    { id: "rank-commander", minCorrect: 220, title: "Galaxy Commander", icon: "👑", color: "#fbbf24" }
  ],

  badges: [
    { id: "badge-first-flight", name: "First Liftoff",    icon: "🚀", desc: "Solve your first 5 problems" },
    { id: "badge-streak-10",    name: "Hot Streak",       icon: "🔥", desc: "Reach a 10-answer streak" },
    { id: "badge-daily-3",      name: "Daily Explorer",   icon: "☀️", desc: "Play 3 days in a row" },
    { id: "badge-boss-slayer",  name: "Boss Vanquisher",  icon: "👾", desc: "Defeat a Sub-Lesson Boss" },
    { id: "badge-star-50",      name: "Star Gatherer",    icon: "⭐", desc: "Solve 50 total problems" },
    { id: "badge-star-150",     name: "Supernova Hero",   icon: "🌟", desc: "Solve 150 total problems" },
    { id: "badge-pet-pal",      name: "Best Pet Pal",     icon: "💖", desc: "Spoil your pet with 5 treats or toys" }
  ],

  petTreats: [
    { id: "treat-starberry",   name: "Starberry Bite",   icon: "🍓", cost: 5,  moodGain: 15, reaction: "Yum! Sweet starberries! 💖" },
    { id: "treat-cometcrunch", name: "Comet Crunch",     icon: "🍪", cost: 8,  moodGain: 25, reaction: "CRUNCH! Cosmic cookie power! ⭐" },
    { id: "treat-nebulamilk",  name: "Nebula Milkshake", icon: "🥤", cost: 12, moodGain: 35, reaction: "Slurp! Creamy galaxy fuel! 🚀" },
    { id: "treat-galaxycake",  name: "Galaxy Cupcake",   icon: "🧁", cost: 18, moodGain: 50, reaction: "FROSTING HEAVEN! Best day ever! 🎉" }
  ],

  hangarToys: [
    { id: "toy-ball",    name: "Asteroid Bouncer",    icon: "☄️", cost: 15, moodGain: 15, reaction: "Boing! Caught the bouncy meteor! 🐾" },
    { id: "toy-laser",   name: "Starlight Laser",     icon: "🔴", cost: 22, moodGain: 20, reaction: "Zoom! Chasing the cosmic dot! ⚡" },
    { id: "toy-frisbee", name: "Holo Ring Frisbee",   icon: "🥏", cost: 30, moodGain: 25, reaction: "Mid-air flip catch! Whoa! 🌟" },
    { id: "toy-rocket",  name: "Mini Squeaky Rocket", icon: "🚀", cost: 40, moodGain: 30, reaction: "Squeak-squeak! Ready to fly! 💫" }
  ]
};
