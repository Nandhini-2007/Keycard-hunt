const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;
const HUD_H = 40;

// Scoring and rules
const CARD_POINTS = 100;
const VIOLATION_PENALTY = 50;
const TIME_BONUS = 10;       // points per second left on win
const MAX_VIOLATIONS = 3;    // reach this many and you lose

// Game state: "playing", "won", "lost"
let state = "playing";
let endReason = "";

// HUD values
let score = 0;
let timeLeft = 60;
let cardsCollected = 0;

// Violation tracking
let violations = 0;
let inZone = false;

// Player
const player = {
  x: 60,
  y: 250,
  w: 24,
  h: 24,
  speed: 180
};

// Walls (temporary layout, real levels come in Phase 12)
const walls = [
  { x: 200, y: 40, w: 20, h: 200 },
  { x: 200, y: 320, w: 20, h: 180 },
  { x: 400, y: 120, w: 20, h: 260 },
  { x: 600, y: 40, w: 20, h: 180 },
  { x: 600, y: 300, w: 20, h: 200 }
];

// Restricted zones (temporary layout)
const zones = [
  { x: 230, y: 60, w: 150, h: 100 },
  { x: 230, y: 360, w: 150, h: 120 },
  { x: 440, y: 200, w: 140, h: 120 },
  { x: 640, y: 80, w: 130, h: 110 }
];

// Keycards (temporary layout)
const cards = [
  { x: 300, y: 250, w: 18, h: 14, collected: false },
  { x: 500, y: 430, w: 18, h: 14, collected: false },
  { x: 700, y: 130, w: 18, h: 14, collected: false }
];
const cardsTotal = cards.length;

// Floating text popups
const popups = [];

function addPopup(text, x, y, color) {
  popups.push({ text, x, y, color, life: 1.0 });
}

// Keyboard input
const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key.toLowerCase())) {
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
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

function getZoneAt(rect) {
  for (const z of zones) {
    if (rectsOverlap(rect, z)) return z;
  }
  return null;
}

// Ends the game with a result and a reason message
function endGame(result, reason) {
  state = result;
  endReason = reason;
  inZone = false; // stop the red flash and warning text
}

function update(dt) {
  animTime += dt;

  // popups keep animating even after the game ends
  for (const p of popups) {
    p.y -= 40 * dt;
    p.life -= dt;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    if (popups[i].life <= 0) popups.splice(i, 1);
  }

  if (state !== "playing") return;

  // Countdown timer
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

  const oldX = player.x;
  player.x += dx * player.speed * dt;
  player.x = Math.max(0, Math.min(W - player.w, player.x));
  if (hitsWall(player)) player.x = oldX;

  const oldY = player.y;
  player.y += dy * player.speed * dt;
  player.y = Math.max(HUD_H, Math.min(H - player.h, player.y));
  if (hitsWall(player)) player.y = oldY;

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

  // Win check comes first, so grabbing the last card always counts
  if (cardsCollected === cardsTotal) {
    const bonus = Math.floor(timeLeft) * TIME_BONUS;
    score += bonus;
    endGame("won", "All keycards collected! Time bonus: +" + bonus);
    return;
  }

  // Lose checks
  if (violations >= MAX_VIOLATIONS) {
    endGame("lost", "Security caught you: too many violations.");
    return;
  }
  if (timeLeft <= 0) {
    endGame("lost", "Time ran out.");
    return;
  }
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
}

function drawZones() {
  for (const z of zones) {
    ctx.fillStyle = "rgba(255, 60, 60, 0.25)";
    ctx.fillRect(z.x, z.y, z.w, z.h);

    ctx.strokeStyle = "#ff5252";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);

    ctx.fillStyle = "#ff8a8a";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RESTRICTED", z.x + z.w / 2, z.y + z.h / 2 + 24);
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
  ctx.fillText("VIOLATION!", W / 2, HUD_H + 40);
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

// Win/lose overlay
function drawEndScreen() {
  if (state === "playing") return;
  const won = state === "won";

  // dim the whole scene
  ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "bold 56px sans-serif";
  ctx.fillStyle = won ? "#66ff99" : "#ff5252";
  ctx.fillText(won ? "MISSION COMPLETE" : "MISSION FAILED", W / 2, H / 2 - 60);

  ctx.font = "20px sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(endReason, W / 2, H / 2);

  ctx.font = "bold 28px sans-serif";
  ctx.fillStyle = "#ffd54a";
  ctx.fillText("Final Score: " + score, W / 2, H / 2 + 50);

  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#aaaaaa";
  ctx.fillText("Refresh the page to play again (restart button comes next phase)", W / 2, H / 2 + 100);
}

function draw() {
  ctx.fillStyle = "#1e1e2a";
  ctx.fillRect(0, 0, W, H);

  drawZones();
  drawWalls();
  drawCards();
  drawPlayer();
  drawPopups();
  drawWarning();
  drawHUD();
  drawEndScreen();
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);