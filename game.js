const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;
const HUD_H = 40;
const HINT_H = 30;
const PLAY_BOTTOM = H - HINT_H;

// Scoring and rules
const CARD_POINTS = 100;
const VIOLATION_PENALTY = 50;
const TIME_BONUS = 10;
const MAX_VIOLATIONS = 3;

// Energy rules (only used on levels with an energy cap)
const ENERGY_PER_PIXEL = 1;  // energy spent per pixel walked
const SWITCH_COST = 40;      // energy spent each time a switch is toggled

// ---------- LEVEL DATA ----------
// zone.on defaults to true. A switch's "links" are zone numbers (0 = first zone).
// energy: 0 means no energy limit on that level.
const LEVELS = [
  {
    name: "Level 1: Training",
    tutorial: true,
    time: 75,
    energy: 0,
    start: { x: 40, y: 250 },
    walls: [
      { x: 260, y: 40,  w: 20, h: 160 },
      { x: 260, y: 300, w: 20, h: 170 },
      { x: 520, y: 40,  w: 20, h: 120 },
      { x: 520, y: 260, w: 20, h: 210 }
    ],
    zones: [
      { x: 290, y: 60,  w: 220, h: 120 },
      { x: 550, y: 300, w: 220, h: 140 }
    ],
    switches: [],
    cards: [
      { x: 130, y: 250 },
      { x: 390, y: 330 },
      { x: 700, y: 200 }
    ]
  },
  {
    name: "Level 2: Infiltration",
    tutorial: false,
    time: 60,
    energy: 2200,
    start: { x: 40, y: 400 },
    walls: [
      { x: 200, y: 40,  w: 20, h: 260 },
      { x: 200, y: 380, w: 20, h: 90 },
      { x: 400, y: 40,  w: 20, h: 100 },
      { x: 400, y: 220, w: 20, h: 250 },
      { x: 600, y: 40,  w: 20, h: 260 },
      { x: 600, y: 380, w: 20, h: 90 }
    ],
    zones: [
      { x: 230, y: 50,  w: 160, h: 80 },   // 0
      { x: 230, y: 410, w: 160, h: 60 },   // 1
      { x: 430, y: 50,  w: 100, h: 70 },   // 2
      { x: 430, y: 400, w: 160, h: 70 },   // 3
      { x: 660, y: 170, w: 90,  h: 70 },   // 4
      { x: 388, y: 140, w: 44,  h: 80 },   // 5: gate 1 (closed at start)
      { x: 588, y: 296, w: 44,  h: 84 }    // 6: gate 2 (closed at start)
    ],
    switches: [
      { x: 250, y: 180, w: 22, h: 22, links: [5] },
      { x: 540, y: 250, w: 22, h: 22, links: [6] }
    ],
    cards: [
      { x: 90,  y: 120 },
      { x: 300, y: 260 },
      { x: 480, y: 300 },
      { x: 720, y: 90 }
    ]
  }
];

let currentLevel = 0;
let levelStartScore = 0;

// Game state: "playing", "levelclear", "won", "lost"
let state = "playing";
let endReason = "";

// HUD values
let score = 0;
let timeLeft = LEVELS[0].time;
let cardsCollected = 0;

// Energy (maxEnergy = 0 means this level has no cap)
let energy = 0;
let maxEnergy = 0;

// Violation tracking
let violations = 0;
let inZone = false;

// Player
const player = { x: 0, y: 0, w: 24, h: 24, speed: 180 };

// Filled in by loadLevel()
let walls = [];
let zones = [];
let switches = [];
let cards = [];
let cardsTotal = 0;

// Floating text popups
const popups = [];

function addPopup(text, x, y, color) {
  popups.push({ text, x, y, color, life: 1.0 });
}

function hasEnergyCap() {
  return maxEnergy > 0;
}

// Copies a level's data into the live game variables
function loadLevel(index) {
  const lvl = LEVELS[index];
  currentLevel = index;

  walls = lvl.walls.map((w) => ({ ...w }));
  zones = lvl.zones.map((z) => ({ ...z, on: z.on !== false }));
  switches = lvl.switches.map((s) => ({ ...s, pressed: false }));
  cards = lvl.cards.map((c) => ({ x: c.x, y: c.y, w: 18, h: 14, collected: false }));
  cardsTotal = cards.length;

  timeLeft = lvl.time;
  cardsCollected = 0;

  maxEnergy = lvl.energy || 0;
  energy = maxEnergy;

  player.x = lvl.start.x;
  player.y = lvl.start.y;

  popups.length = 0;
}

function resetGame() {
  if (state === "won") {
    currentLevel = 0;
    levelStartScore = 0;
  }
  state = "playing";
  endReason = "";
  score = levelStartScore;
  violations = 0;
  inZone = false;
  loadLevel(currentLevel);
}

function nextLevel() {
  if (state !== "levelclear") return;
  levelStartScore = score;
  state = "playing";
  endReason = "";
  violations = 0;
  inZone = false;
  loadLevel(currentLevel + 1);
}

// Keyboard input
const keys = {};
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    e.preventDefault();
  }
  if (k === "r") resetGame();
  if ((k === "enter" || k === " ") && state === "levelclear") nextLevel();
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener("click", () => {
  if (state === "levelclear") nextLevel();
});

const restartBtn = document.getElementById("restartBtn");
restartBtn.addEventListener("click", () => {
  resetGame();
  restartBtn.blur();
});

let lastTime = 0;
let animTime = 0;

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function hitsWall(rect) {
  for (const wall of walls) {
    if (rectsOverlap(rect, wall)) return true;
  }
  return false;
}

// Only zones that are switched on count
function getZoneAt(rect) {
  for (const z of zones) {
    if (z.on && rectsOverlap(rect, z)) return z;
  }
  return null;
}

// Toggles the zones linked to a switch, once per step-on
function updateSwitches() {
  for (const s of switches) {
    const touching = rectsOverlap(player, s);
    if (touching && !s.pressed) {
      let opened = false;
      for (const idx of s.links) {
        zones[idx].on = !zones[idx].on;
        if (!zones[idx].on) opened = true;
      }

      // toggling a switch costs energy on capped levels
      let label = opened ? "GATE OPEN" : "GATE CLOSED";
      if (hasEnergyCap()) {
        energy = Math.max(0, energy - SWITCH_COST);
        label += "  -" + SWITCH_COST + " energy";
      }
      addPopup(label, s.x + s.w / 2, s.y - 8, opened ? "#66ff99" : "#ff8a8a");
    }
    s.pressed = touching;
  }
}

function endGame(result, reason) {
  state = result;
  endReason = reason;
  inZone = false;
}

function update(dt) {
  animTime += dt;

  for (const p of popups) {
    p.y -= 40 * dt;
    p.life -= dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    if (popups[i].life <= 0) popups.splice(i, 1);
  }

  if (state !== "playing") return;

  timeLeft = Math.max(0, timeLeft - dt);

  let dx = 0;
  let dy = 0;
  if (keys["arrowleft"] || keys["a"]) dx -= 1;
  if (keys["arrowright"] || keys["d"]) dx += 1;
  if (keys["arrowup"] || keys["w"]) dy -= 1;
  if (keys["arrowdown"] || keys["s"]) dy += 1;

  if (dx !== 0 && dy !== 0) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }

  // remember where the frame started, to measure distance moved
  const startX = player.x;
  const startY = player.y;

  const oldX = player.x;
  player.x += dx * player.speed * dt;
  player.x = Math.max(0, Math.min(W - player.w, player.x));
  if (hitsWall(player)) player.x = oldX;

  const oldY = player.y;
  player.y += dy * player.speed * dt;
  player.y = Math.max(HUD_H, Math.min(PLAY_BOTTOM - player.h, player.y));
  if (hitsWall(player)) player.y = oldY;

  // Energy drain: only the distance actually moved (walls block = no cost)
  if (hasEnergyCap()) {
    const moved = Math.hypot(player.x - startX, player.y - startY);
    energy = Math.max(0, energy - moved * ENERGY_PER_PIXEL);
  }

  // Switches first, so a gate you just opened is safe right away
  updateSwitches();

  // Zone-entry detection (one penalty per entry)
  const touching = getZoneAt(player) !== null;
  if (touching && !inZone) {
    violations++;
    score = Math.max(0, score - VIOLATION_PENALTY);
    addPopup("-" + VIOLATION_PENALTY, player.x, player.y - 6, "#ff5252");
  }
  inZone = touching;

  // Keycard pickup
  for (const c of cards) {
    if (!c.collected && rectsOverlap(player, c)) {
      c.collected = true;
      cardsCollected++;
      score += CARD_POINTS;
      addPopup("+" + CARD_POINTS, c.x, c.y - 6, "#ffd54a");
    }
  }

  // Win check first: grabbing the last card with 0 energy left still counts
  if (cardsCollected === cardsTotal) {
    const bonus = Math.floor(timeLeft) * TIME_BONUS;
    score += bonus;
    const msg = "All keycards collected! Time bonus: +" + bonus;
    if (currentLevel < LEVELS.length - 1) {
      endGame("levelclear", msg);
    } else {
      endGame("won", msg);
    }
    return;
  }

  // Lose checks
  if (violations >= MAX_VIOLATIONS) {
    endGame("lost", "Security caught you: too many violations.");
    return;
  }
  if (hasEnergyCap() && energy <= 0) {
    endGame("lost", "Out of energy.");
    return;
  }
  if (timeLeft <= 0) {
    endGame("lost", "Time ran out.");
    return;
  }
}

function getHint() {
  if (state !== "playing") return "";
  if (inZone) return "You are in a RESTRICTED zone! Get out now!";
  if (!LEVELS[currentLevel].tutorial) {
    if (hasEnergyCap() && energy / maxEnergy < 0.25) {
      return "Energy low! Take the shortest path to the last cards.";
    }
    return "Every step and switch costs energy. Plan a route. No backtracking!";
  }
  if (cardsCollected === 0) return "Move with WASD or arrow keys. Collect the blue keycards.";
  if (cardsCollected === 1) return "Red zones cost points. " + MAX_VIOLATIONS + " violations = mission failed. Walk around them.";
  return "Last card! Reach it without touching any red zone.";
}

function drawHUD() {
  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.fillStyle = "#444";
  ctx.fillRect(0, HUD_H - 2, W, 2);

  ctx.font = "bold 18px sans-serif";
  ctx.textBaseline = "middle";

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd54a";
  ctx.fillText("Score: " + score, 15, HUD_H / 2);

  ctx.textAlign = "center";
  ctx.fillStyle = timeLeft <= 10 ? "#ff5252" : "#ffffff";
  ctx.fillText("Time: " + Math.ceil(timeLeft), W / 2, HUD_H / 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#4fc3f7";
  ctx.fillText("Keycards: " + cardsCollected + "/" + cardsTotal, W - 15, HUD_H / 2);

  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = violations > 0 ? "#ff5252" : "#aaaaaa";
  ctx.fillText("Violations: " + violations + "/" + MAX_VIOLATIONS, 15, HUD_H + 16);

  ctx.textAlign = "right";
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText(LEVELS[currentLevel].name, W - 15, HUD_H + 16);
}

// Energy bar, shown only on levels with an energy cap
function drawEnergyBar() {
  if (!hasEnergyCap()) return;

  const barW = 220;
  const barH = 12;
  const x = W / 2 - barW / 2;
  const y = HUD_H + 10;
  const pct = Math.max(0, energy / maxEnergy);

  // frame
  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(x - 2, y - 2, barW + 4, barH + 4);

  // fill color changes as energy drops; flashes when very low
  let color = "#66ff99";
  if (pct < 0.4) color = "#ffd54a";
  if (pct < 0.2) color = (Math.floor(animTime * 6) % 2 === 0) ? "#ff5252" : "#ff9a9a";
  ctx.fillStyle = color;
  ctx.fillRect(x, y, barW * pct, barH);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2, y - 2, barW + 4, barH + 4);

  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("ENERGY " + Math.ceil(pct * 100) + "%", W / 2, y + barH / 2 + 1);
}

function drawHintBar() {
  const text = getHint();
  if (!text) return;

  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(0, PLAY_BOTTOM, W, HINT_H);
  ctx.fillStyle = "#444";
  ctx.fillRect(0, PLAY_BOTTOM, W, 2);

  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = inZone ? "#ff5252" : "#cfe8ff";
  ctx.fillText(text, W / 2, PLAY_BOTTOM + HINT_H / 2 + 1);
}

function drawZones() {
  for (const z of zones) {
    const on = z.on;

    ctx.fillStyle = on ? "rgba(255, 60, 60, 0.25)" : "rgba(102, 255, 153, 0.08)";
    ctx.fillRect(z.x, z.y, z.w, z.h);

    ctx.strokeStyle = on ? "#ff5252" : "#66ff99";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);

    if (z.w >= 80) {
      ctx.fillStyle = on ? "#ff8a8a" : "#9dffbf";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(on ? "RESTRICTED" : "OPEN", z.x + z.w / 2, z.y + z.h / 2);
    }
  }
}

function drawSwitches() {
  for (const s of switches) {
    ctx.strokeStyle = "rgba(255, 213, 74, 0.35)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    for (const idx of s.links) {
      const z = zones[idx];
      ctx.beginPath();
      ctx.moveTo(s.x + s.w / 2, s.y + s.h / 2);
      ctx.lineTo(z.x + z.w / 2, z.y + z.h / 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.fillStyle = s.pressed ? "#8a6d00" : "#ffd54a";
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x, s.y, s.w, s.h);

    ctx.fillStyle = "#0b0b12";
    ctx.fillRect(s.x + s.w / 2 - 2, s.y + 4, 4, s.h - 8);
  }
}

function drawWalls() {
  ctx.fillStyle = "#5c6370";
  for (const wall of walls) {
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
  }
}

function drawCards() {
  for (const c of cards) {
    if (c.collected) continue;
    const bob = Math.sin(animTime * 4 + c.x) * 3;

    ctx.fillStyle = "#4fc3f7";
    ctx.fillRect(c.x, c.y + bob, c.w, c.h);

    ctx.fillStyle = "#0b3d52";
    ctx.fillRect(c.x, c.y + bob + 3, c.w, 3);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(c.x, c.y + bob, c.w, c.h);
  }
}

function drawPlayer() {
  ctx.fillStyle = inZone ? "#ff3b3b" : "#66ff99";
  ctx.fillRect(player.x, player.y, player.w, player.h);
}

function drawWarning() {
  if (!inZone || state !== "playing") return;
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ff3b3b";
  ctx.fillText("VIOLATION!", W / 2, HUD_H + 50);
}

function drawPopups() {
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawEndScreen() {
  if (state === "playing") return;

  let title, color, footer;
  if (state === "levelclear") {
    title = "LEVEL CLEAR";
    color = "#66ff99";
    footer = "Press Enter, Space, or click to start " + LEVELS[currentLevel + 1].name;
  } else if (state === "won") {
    title = "MISSION COMPLETE";
    color = "#66ff99";
    footer = "Press R or click Restart to play again from Level 1";
  } else {
    title = "MISSION FAILED";
    color = "#ff5252";
    footer = "Press R or click Restart to retry this level";
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "bold 56px sans-serif";
  ctx.fillStyle = color;
  ctx.fillText(title, W / 2, H / 2 - 60);

  ctx.font = "20px sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(endReason, W / 2, H / 2);

  ctx.font = "bold 28px sans-serif";
  ctx.fillStyle = "#ffd54a";
  ctx.fillText((state === "won" ? "Final Score: " : "Score: ") + score, W / 2, H / 2 + 50);

  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText(footer, W / 2, H / 2 + 100);
}

function draw() {
  ctx.fillStyle = "#1e1e2a";
  ctx.fillRect(0, 0, W, H);

  drawZones();
  drawSwitches();
  drawWalls();
  drawCards();
  drawPlayer();
  drawPopups();
  drawWarning();
  drawHintBar();
  drawHUD();
  drawEnergyBar();
  drawEndScreen();
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(loop);
}

// Start the game with Level 1
resetGame();
requestAnimationFrame(loop);
