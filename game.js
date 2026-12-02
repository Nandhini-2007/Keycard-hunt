const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;
const HUD_H = 40;
const HINT_H = 30;
const PLAY_BOTTOM = H - HINT_H;
const FONT = "'Segoe UI', Arial, sans-serif";

const CARD_POINTS = 100;
const VIOLATION_PENALTY = 50;
const TIME_BONUS = 5;        // points per second left on clear
const STEALTH_BONUS = 150;   // bonus for a level with zero violations
const ZONE_FORGIVE = 4;      // pixels of forgiveness when grazing a zone
const LOW_ENERGY = 0.2;      // below this fraction: beep + warning hint

const ENERGY_PER_PIXEL = 1;
const SWITCH_COST = 40;

let audioCtx = null;
let master = null;
let muted = false;

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  master = audioCtx.createGain();
  master.gain.value = 0.3;
  master.connect(audioCtx.destination);
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!audioCtx || muted) return;
  const t = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type || "square";
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const sfx = {
  pickup() {
    tone(660, 0.08, "triangle", 0.25);
    tone(990, 0.14, "triangle", 0.25, null, 0.07);
  },
  violation() {
    tone(180, 0.35, "sawtooth", 0.3, 70);
  },
  gateOpen() {
    tone(300, 0.18, "square", 0.15, 700);
  },
  gateClose() {
    tone(600, 0.18, "square", 0.15, 250);
  },
  tick() {
    tone(1000, 0.05, "square", 0.1);
  },
  lowEnergy() {
    tone(440, 0.12, "square", 0.2);
    tone(440, 0.12, "square", 0.2, null, 0.18);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, "triangle", 0.28, null, i * 0.12));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, "sawtooth", 0.22, null, i * 0.18));
  },
  restart() {
    tone(500, 0.06, "square", 0.12);
  }
};

const muteBtn = document.getElementById("muteBtn");
function toggleMute() {
  muted = !muted;
  muteBtn.textContent = muted ? "Sound: OFF (M)" : "Sound: ON (M)";
}
muteBtn.addEventListener("click", () => {
  ensureAudio();
  toggleMute();
  muteBtn.blur();
});

// ---------- LEVEL DATA ----------
const LEVELS = [
  {
    name: "Level 1: Training",
    tutorial: true,
    time: 40,
    energy: 0,
    maxViolations: 5,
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
    time: 35,
    energy: 1900,
    maxViolations: 3,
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
      { x: 388, y: 140, w: 44,  h: 80 },   // 5: gate 1
      { x: 588, y: 296, w: 44,  h: 84 }    // 6: gate 2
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
let unlockedLevel = 0; // highest level index the player may enter

// Game state: "menu", "playing", "levelclear", "won", "lost"
let state = "menu";
let endReason = "";
let endTimer = 0;

// HUD values
let score = 0;
let timeLeft = LEVELS[0].time;
let cardsCollected = 0;
let lastSecond = 0;
let lowEnergyWarned = false;

// Energy (maxEnergy = 0 means no cap)
let energy = 0;
let maxEnergy = 0;

// Violation tracking (maxViolations is set per level)
let violations = 0;
let maxViolations = 3;
let inZone = false;

// Player
const player = { x: 0, y: 0, w: 24, h: 24, speed: 180, faceX: 1, faceY: 0 };

// Filled in by loadLevel()
let walls = [];
let zones = [];
let switches = [];
let cards = [];
let cardsTotal = 0;

// Effects
const popups = [];
const particles = [];
let shakeTime = 0;
let flashTime = 0;

function addPopup(text, x, y, color) {
  popups.push({ text, x, y, color, life: 1.0 });
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 120;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      life: 0.5 + Math.random() * 0.3,
      max: 0.8,
      color
    });
  }
}

function hasEnergyCap() {
  return maxEnergy > 0;
}

// ---------- PRE-DRAWN BACKGROUND ----------
const bgCanvas = document.createElement("canvas");
bgCanvas.width = W;
bgCanvas.height = H;
(function buildBackground() {
  const b = bgCanvas.getContext("2d");
  b.fillStyle = "#1a1a26";
  b.fillRect(0, 0, W, H);

  for (let y = HUD_H; y < H; y += 40) {
    for (let x = 0; x < W; x += 40) {
      if ((x / 40 + y / 40) % 2 === 0) {
        b.fillStyle = "rgba(255, 255, 255, 0.025)";
        b.fillRect(x, y, 40, 40);
      }
    }
  }

  b.strokeStyle = "rgba(255, 255, 255, 0.045)";
  b.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    b.beginPath(); b.moveTo(x + 0.5, HUD_H); b.lineTo(x + 0.5, H); b.stroke();
  }
  for (let y = HUD_H; y <= H; y += 40) {
    b.beginPath(); b.moveTo(0, y + 0.5); b.lineTo(W, y + 0.5); b.stroke();
  }

  const g = b.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 520);
  g.addColorStop(0, "rgba(0, 0, 0, 0)");
  g.addColorStop(1, "rgba(0, 0, 0, 0.5)");
  b.fillStyle = g;
  b.fillRect(0, 0, W, H);
})();

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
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
  lastSecond = Math.ceil(timeLeft);
  cardsCollected = 0;
  maxViolations = lvl.maxViolations;

  maxEnergy = lvl.energy || 0;
  energy = maxEnergy;
  lowEnergyWarned = false;

  player.x = lvl.start.x;
  player.y = lvl.start.y;
  player.faceX = 1;
  player.faceY = 0;

  popups.length = 0;
  particles.length = 0;
  shakeTime = 0;
  flashTime = 0;
}

// Restart the current level (or the whole game after a final win)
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

// Advance after a level is cleared
function nextLevel() {
  if (state !== "levelclear") return;
  levelStartScore = score;
  state = "playing";
  endReason = "";
  violations = 0;
  inZone = false;
  loadLevel(currentLevel + 1);
  sfx.restart();
}

// Jump to a level, but only if it is unlocked
function goToLevel(i) {
  if (i < 0 || i >= LEVELS.length) return;
  if (i > unlockedLevel) {
    addPopup("Clear Level " + i + " first!", W / 2, HUD_H + 70, "#ff8a8a");
    sfx.violation();
    return;
  }
  state = "playing";
  endReason = "";
  score = 0;
  levelStartScore = 0;
  violations = 0;
  inZone = false;
  loadLevel(i);
  sfx.restart();
}

// Updates the Level 2 button label and look
function updateLevelButtons() {
  const btn = document.getElementById("lvl2Btn");
  const open = unlockedLevel >= 1;
  btn.textContent = open ? "Level 2 (2)" : "Level 2 (locked)";
  btn.style.opacity = open ? "1" : "0.45";
}

// Leaves the start screen and begins Level 1
function startGame() {
  if (state !== "menu") return;
  ensureAudio();
  state = "playing";
  sfx.restart();
}

// ---------- INPUT ----------
const keys = {};
window.addEventListener("keydown", (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey || e.altKey; // ignore Ctrl+R, etc.
  keys[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    e.preventDefault();
  }
  if (k === "m" && !e.repeat && !mod) toggleMute();
  if (k === "r" && !e.repeat && !mod && state !== "menu") { resetGame(); sfx.restart(); }
  if (k === "1" && !e.repeat && !mod) goToLevel(0);
  if (k === "2" && !e.repeat && !mod) goToLevel(1);
  if ((k === "enter" || k === " ") && state === "menu") startGame();
  if ((k === "enter" || k === " ") && state === "levelclear") nextLevel();
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

// Releasing a key while the window is unfocused used to leave it "stuck"
window.addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
});

// Converts a mouse event to canvas coordinates
function mousePos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height)
  };
}

// Start button on the menu screen
const START_BTN = { x: W / 2 - 110, y: H / 2 + 40, w: 220, h: 58 };
let menuHover = false;

function overStartBtn(e) {
  const p = mousePos(e);
  const b = START_BTN;
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

canvas.addEventListener("mousemove", (e) => {
  menuHover = state === "menu" && overStartBtn(e);
  canvas.style.cursor = menuHover ? "pointer" : "default";
});

canvas.addEventListener("click", (e) => {
  ensureAudio();
  if (state === "menu") {
    if (overStartBtn(e)) startGame();
    return;
  }
  if (state === "levelclear") nextLevel();
});

const restartBtn = document.getElementById("restartBtn");
restartBtn.addEventListener("click", () => {
  ensureAudio();
  if (state !== "menu") { resetGame(); sfx.restart(); }
  restartBtn.blur();
});

document.getElementById("lvl1Btn").addEventListener("click", (e) => {
  ensureAudio();
  goToLevel(0);
  e.currentTarget.blur();
});
document.getElementById("lvl2Btn").addEventListener("click", (e) => {
  ensureAudio();
  goToLevel(1);
  e.currentTarget.blur();
});

let lastTime = 0;
let animTime = 0;

// ---------- COLLISION HELPERS ----------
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

// Uses a slightly smaller hitbox so grazing a zone corner is forgiven
function getZoneAt(rect) {
  const f = ZONE_FORGIVE;
  const box = { x: rect.x + f, y: rect.y + f, w: rect.w - 2 * f, h: rect.h - 2 * f };
  for (const z of zones) {
    if (z.on && rectsOverlap(box, z)) return z;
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

      let label = opened ? "GATE OPEN" : "GATE CLOSED";
      if (hasEnergyCap()) {
        energy = Math.max(0, energy - SWITCH_COST);
        label += "  -" + SWITCH_COST + " energy";
      }
      addPopup(label, s.x + s.w / 2, s.y - 8, opened ? "#66ff99" : "#ff8a8a");
      burst(s.x + s.w / 2, s.y + s.h / 2, opened ? "#66ff99" : "#ffd54a", 14);
      if (opened) sfx.gateOpen(); else sfx.gateClose();
    }
    s.pressed = touching;
  }
}

function endGame(result, reason) {
  state = result;
  endReason = reason;
  endTimer = 0;
  inZone = false;
  if (result === "lost") sfx.lose(); else sfx.win();
}

// ---------- UPDATE ----------
function update(dt) {
  animTime += dt;

  for (const p of popups) {
    p.y -= 40 * dt;
    p.life -= dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    if (popups[i].life <= 0) popups.splice(i, 1);
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 200 * dt;
    p.life -= dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }

  shakeTime = Math.max(0, shakeTime - dt);
  flashTime = Math.max(0, flashTime - dt);

  // menu, level clear, win and lose screens: no gameplay
  if (state !== "playing") {
    endTimer += dt;
    return;
  }

  timeLeft = Math.max(0, timeLeft - dt);

  const sec = Math.ceil(timeLeft);
  if (sec !== lastSecond) {
    if (sec <= 10 && sec > 0) sfx.tick();
    lastSecond = sec;
  }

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

  if (dx !== 0 || dy !== 0) {
    player.faceX = dx;
    player.faceY = dy;
  }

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

  if (hasEnergyCap()) {
    const moved = Math.hypot(player.x - startX, player.y - startY);
    energy = Math.max(0, energy - moved * ENERGY_PER_PIXEL);
  }

  updateSwitches();

  if (hasEnergyCap() && !lowEnergyWarned && energy / maxEnergy < LOW_ENERGY) {
    lowEnergyWarned = true;
    sfx.lowEnergy();
  }

  const touching = getZoneAt(player) !== null;
  if (touching && !inZone) {
    violations++;
    score = Math.max(0, score - VIOLATION_PENALTY);
    addPopup("-" + VIOLATION_PENALTY, player.x, player.y - 6, "#ff5252");
    burst(player.x + player.w / 2, player.y + player.h / 2, "#ff5252", 18);
    shakeTime = 0.25;
    flashTime = 0.3;
    sfx.violation();
  }
  inZone = touching;

  for (const c of cards) {
    if (!c.collected && rectsOverlap(player, c)) {
      c.collected = true;
      cardsCollected++;
      score += CARD_POINTS;
      addPopup("+" + CARD_POINTS, c.x, c.y - 6, "#ffd54a");
      burst(c.x + c.w / 2, c.y + c.h / 2, "#4fc3f7", 16);
      sfx.pickup();
    }
  }

  if (cardsCollected === cardsTotal) {
    const timeBonus = Math.floor(timeLeft) * TIME_BONUS;
    const stealth = violations === 0 ? STEALTH_BONUS : 0;
    score += timeBonus + stealth;
    let msg = "Time bonus: +" + timeBonus;
    if (stealth > 0) msg += "   Stealth bonus: +" + stealth;
    if (currentLevel < LEVELS.length - 1) {
      unlockedLevel = Math.max(unlockedLevel, currentLevel + 1);
      updateLevelButtons();
      endGame("levelclear", msg);
    } else {
      endGame("won", msg);
    }
    return;
  }

  // Lose checks
  if (violations >= maxViolations) {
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
    if (hasEnergyCap() && energy / maxEnergy < LOW_ENERGY) {
      return "Energy low! Take the shortest path to the last cards.";
    }
    return "Every step and switch costs energy. Plan a route. No backtracking!";
  }
  if (cardsCollected === 0) return "Move with WASD or arrow keys. Collect the blue keycards.";
  if (cardsCollected === 1) return "Red zones cost points. " + maxViolations + " violations = mission failed. Walk around them.";
  return "Last card! Finish with no violations for a stealth bonus.";
}
function drawHUD() {
  const g = ctx.createLinearGradient(0, 0, 0, HUD_H);
  g.addColorStop(0, "#14141f");
  g.addColorStop(1, "#08080e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.fillStyle = "#4fc3f7";
  ctx.globalAlpha = 0.5;
  ctx.fillRect(0, HUD_H - 2, W, 2);
  ctx.globalAlpha = 1;

  ctx.font = "bold 18px " + FONT;
  ctx.textBaseline = "middle";

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd54a";
  ctx.fillText("Score: " + score, 15, HUD_H / 2);

  ctx.textAlign = "center";
  if (timeLeft <= 10 && state === "playing") {
    ctx.fillStyle = Math.floor(animTime * 4) % 2 === 0 ? "#ff5252" : "#ff9a9a";
  } else {
    ctx.fillStyle = "#ffffff";
  }
  ctx.fillText("Time: " + Math.ceil(timeLeft), W / 2, HUD_H / 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#4fc3f7";
  ctx.fillText("Keycards: " + cardsCollected + "/" + cardsTotal, W - 15, HUD_H / 2);

  ctx.font = "bold 14px " + FONT;
  ctx.textAlign = "left";
  ctx.fillStyle = violations > 0 ? "#ff5252" : "#aaaaaa";
  ctx.fillText("Violations: " + violations + "/" + maxViolations, 15, HUD_H + 16);

  ctx.textAlign = "right";
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText(LEVELS[currentLevel].name, W - 15, HUD_H + 16);
}

function drawEnergyBar() {
  if (!hasEnergyCap()) return;

  const barW = 220;
  const barH = 14;
  const x = W / 2 - barW / 2;
  const y = HUD_H + 8;
  const pct = Math.max(0, energy / maxEnergy);

  ctx.fillStyle = "#08080e";
  rr(x - 3, y - 3, barW + 6, barH + 6, 6);
  ctx.fill();

  let color = "#66ff99";
  if (pct < 0.4) color = "#ffd54a";
  if (pct < LOW_ENERGY) color = (Math.floor(animTime * 6) % 2 === 0) ? "#ff5252" : "#ff9a9a";
  if (pct > 0) {
    ctx.fillStyle = color;
    rr(x, y, Math.max(6, barW * pct), barH, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    rr(x + 2, y + 2, Math.max(2, barW * pct - 4), 4, 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#8a90a0";
  ctx.lineWidth = 1;
  rr(x - 3, y - 3, barW + 6, barH + 6, 6);
  ctx.stroke();

  ctx.font = "bold 11px " + FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("ENERGY " + Math.ceil(pct * 100) + "%", W / 2, y + barH / 2 + 1);
}

function drawHintBar() {
  const text = getHint();
  if (!text) return;

  const g = ctx.createLinearGradient(0, PLAY_BOTTOM, 0, H);
  g.addColorStop(0, "#14141f");
  g.addColorStop(1, "#08080e");
  ctx.fillStyle = g;
  ctx.fillRect(0, PLAY_BOTTOM, W, HINT_H);
  ctx.fillStyle = inZone ? "#ff5252" : "#4fc3f7";
  ctx.globalAlpha = 0.5;
  ctx.fillRect(0, PLAY_BOTTOM, W, 2);
  ctx.globalAlpha = 1;

  ctx.font = "bold 15px " + FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = inZone ? "#ff5252" : "#cfe8ff";
  ctx.fillText(text, W / 2, PLAY_BOTTOM + HINT_H / 2 + 1);
}

function drawZones() {
  for (const z of zones) {
    const on = z.on;

    ctx.fillStyle = on ? "rgba(255, 60, 60, 0.20)" : "rgba(102, 255, 153, 0.07)";
    ctx.fillRect(z.x, z.y, z.w, z.h);

    if (on) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(z.x, z.y, z.w, z.h);
      ctx.clip();
      ctx.strokeStyle = "rgba(255, 82, 82, 0.18)";
      ctx.lineWidth = 6;
      const off = (animTime * 20) % 24;
      for (let i = -z.h; i < z.w + z.h; i += 24) {
        ctx.beginPath();
        ctx.moveTo(z.x + i + off, z.y + z.h);
        ctx.lineTo(z.x + i + off + z.h, z.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.globalAlpha = on ? 0.7 + 0.3 * Math.sin(animTime * 4) : 1;
    ctx.strokeStyle = on ? "#ff5252" : "#66ff99";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    if (z.w >= 80) {
      ctx.fillStyle = on ? "#ff8a8a" : "#9dffbf";
      ctx.font = "bold 12px " + FONT;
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

    ctx.shadowColor = "#ffd54a";
    ctx.shadowBlur = s.pressed ? 0 : 8 + 6 * Math.sin(animTime * 4);
    ctx.fillStyle = s.pressed ? "#8a6d00" : "#ffd54a";
    rr(s.x, s.y, s.w, s.h, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    rr(s.x, s.y, s.w, s.h, 4);
    ctx.stroke();

    ctx.fillStyle = "#0b0b12";
    ctx.fillRect(s.x + s.w / 2 - 2, s.y + 4, 4, s.h - 8);
  }
}

function drawWalls() {
  for (const wall of walls) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fillRect(wall.x + 4, wall.y + 4, wall.w, wall.h);

    ctx.fillStyle = "#4a505c";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.fillStyle = "#7a8394";
    ctx.fillRect(wall.x, wall.y, wall.w, 2);
    ctx.fillRect(wall.x, wall.y, 2, wall.h);

    ctx.fillStyle = "#2f333c";
    ctx.fillRect(wall.x, wall.y + wall.h - 2, wall.w, 2);
    ctx.fillRect(wall.x + wall.w - 2, wall.y, 2, wall.h);
  }
}

function drawCards() {
  for (const c of cards) {
    if (c.collected) continue;
    const bob = Math.sin(animTime * 4 + c.x) * 3;

    ctx.shadowColor = "#4fc3f7";
    ctx.shadowBlur = 12 + 4 * Math.sin(animTime * 3 + c.x);
    ctx.fillStyle = "#4fc3f7";
    rr(c.x, c.y + bob, c.w, c.h, 3);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#0b3d52";
    ctx.fillRect(c.x, c.y + bob + 3, c.w, 3);

    ctx.fillStyle = "#ffd54a";
    ctx.fillRect(c.x + 3, c.y + bob + 8, 5, 4);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    rr(c.x, c.y + bob, c.w, c.h, 3);
    ctx.stroke();
  }
}

function drawPlayer() {
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;

  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(cx, player.y + player.h + 2, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  const body = inZone ? "#ff3b3b" : "#66ff99";
  ctx.shadowColor = body;
  ctx.shadowBlur = 14;
  ctx.fillStyle = body;
  rr(player.x, player.y, player.w, player.h, 6);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
  rr(player.x + 3, player.y + 3, player.w - 6, 6, 3);
  ctx.fill();

  const ex = player.faceX * 3;
  const ey = player.faceY * 3;
  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(cx - 6 + ex, cy - 3 + ey, 4, 5);
  ctx.fillRect(cx + 2 + ex, cy - 3 + ey, 4, 5);
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawWarning() {
  if (!inZone || state !== "playing") return;
  ctx.font = "bold 28px " + FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#ff3b3b";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ff3b3b";
  ctx.fillText("VIOLATION!", W / 2, HUD_H + 50);
  ctx.shadowBlur = 0;
}

function drawPopups() {
  ctx.font = "bold 18px " + FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.7)";
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

// Overlay for level clear, final win, and lose (not shown on the menu)
function drawEndScreen() {
  if (state === "playing" || state === "menu") return;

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

  ctx.globalAlpha = Math.min(1, endTimer / 0.35);

  ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "bold 56px " + FONT;
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.fillText(title, W / 2, H / 2 - 60);
  ctx.shadowBlur = 0;

  ctx.font = "20px " + FONT;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(endReason, W / 2, H / 2);

  ctx.font = "bold 28px " + FONT;
  ctx.fillStyle = "#ffd54a";
  ctx.fillText((state === "won" ? "Final Score: " : "Score: ") + score, W / 2, H / 2 + 50);

  ctx.font = "16px " + FONT;
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText(footer, W / 2, H / 2 + 100);

  ctx.globalAlpha = 1;
}

// Start screen
function drawMenu() {
  if (state !== "menu") return;

  ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "bold 64px " + FONT;
  ctx.shadowColor = "#4fc3f7";
  ctx.shadowBlur = 24;
  ctx.fillStyle = "#4fc3f7";
  ctx.fillText("KEYCARD HUNT", W / 2, H / 2 - 100);
  ctx.shadowBlur = 0;

  ctx.font = "20px " + FONT;
  ctx.fillStyle = "#cfe8ff";
  ctx.fillText("Collect every keycard. Stay out of the red zones.", W / 2, H / 2 - 50);

  // start button (pulses, brighter on hover)
  const pulse = 1 + 0.03 * Math.sin(animTime * 4);
  const b = START_BTN;
  const bw = b.w * pulse;
  const bh = b.h * pulse;
  const bx = b.x + (b.w - bw) / 2;
  const by = b.y + (b.h - bh) / 2;

  ctx.shadowColor = "#66ff99";
  ctx.shadowBlur = menuHover ? 26 : 14;
  ctx.fillStyle = menuHover ? "#8affb4" : "#66ff99";
  rr(bx, by, bw, bh, 10);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.font = "bold 28px " + FONT;
  ctx.fillStyle = "#0b0b12";
  ctx.fillText("START", W / 2, b.y + b.h / 2 + 1);

  ctx.font = "15px " + FONT;
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText("or press Enter / Space", W / 2, b.y + b.h + 26);
  ctx.fillText("Move: WASD / Arrow keys     Mute: M     Restart: R", W / 2, b.y + b.h + 52);
}

function draw() {
  ctx.fillStyle = "#1a1a26";
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  if (shakeTime > 0) {
    const m = shakeTime * 30;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  ctx.drawImage(bgCanvas, 0, 0);
  drawZones();
  drawSwitches();
  drawWalls();
  drawCards();
  drawPlayer();
  drawParticles();
  drawPopups();
  ctx.restore();

  if (flashTime > 0) {
    ctx.fillStyle = "rgba(255, 0, 0, " + (flashTime / 0.3) * 0.22 + ")";
    ctx.fillRect(0, HUD_H, W, PLAY_BOTTOM - HUD_H);
  }

  drawWarning();
  drawHintBar();
  drawHUD();
  drawEnergyBar();
  drawEndScreen();
  drawMenu();
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(loop);
}

// Load Level 1, lock Level 2, then show the start screen first
updateLevelButtons();
resetGame();
state = "menu";
requestAnimationFrame(loop);
