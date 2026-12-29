const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mainMenu = document.getElementById("mainMenu");
const instructionsPanel = document.getElementById("instructionsPanel");
const levelSelectPanel = document.getElementById("levelSelectPanel");
const inGameMenuBtn = document.getElementById("inGameMenuBtn");

const playBtn = document.getElementById("playBtn");
const levelSelectBtn = document.getElementById("levelSelectBtn");
const instructionsBtn = document.getElementById("instructionsBtn");
const backFromInstructionsBtn = document.getElementById("backFromInstructionsBtn");
const backFromLevelsBtn = document.getElementById("backFromLevelsBtn");
const levelButtons = document.querySelectorAll(".level-btn");

const GRID_SIZE = 40;
let gameState = "menu"; // "menu" | "playing"
let currentLevel = 1;
let lastTime = 0;

const keys = {};

const player = {
  x: 150,
  y: 460,
  radius: 12,
  speed: 220,
  angle: -Math.PI / 2
};

function resetPlayer() {
  player.x = 150;
  player.y = 460;
  player.angle = -Math.PI / 2;
}

// Single-screen 2D security facility (960x600)
const facility = {
  rooms: [
    { name: "ENTRY LOBBY", x: 20, y: 340, w: 260, h: 240 },
    { name: "SERVER ROOM", x: 20, y: 20, w: 300, h: 220 },
    { name: "CENTRAL CORRIDOR", x: 280, y: 240, w: 380, h: 100 },
    { name: "SECURITY OFFICE", x: 580, y: 20, w: 360, h: 220 },
    { name: "EXECUTIVE VAULT", x: 660, y: 340, w: 280, h: 240 }
  ],
  restrictedZones: [
    { label: "RESTRICTED: SERVER", x: 40, y: 40, w: 260, h: 180 },
    { label: "RESTRICTED: VAULT", x: 680, y: 360, w: 240, h: 200 }
  ],
  walls: [
    // Outer perimeter
    { x: 0, y: 0, w: 960, h: 20 },
    { x: 0, y: 580, w: 960, h: 20 },
    { x: 0, y: 20, w: 20, h: 560 },
    { x: 940, y: 20, w: 20, h: 560 },

    // Server Room bottom & right walls (with corridor doorway)
    { x: 20, y: 240, w: 200, h: 20 },
    { x: 280, y: 240, w: 40, h: 20 },
    { x: 320, y: 20, w: 20, h: 220 },

    // Security Office left & bottom walls (with corridor doorway)
    { x: 560, y: 20, w: 20, h: 220 },
    { x: 560, y: 240, w: 120, h: 20 },
    { x: 740, y: 240, w: 200, h: 20 },

    // Entry Lobby right & top walls (with corridor doorway)
    { x: 280, y: 340, w: 20, h: 110 },
    { x: 280, y: 510, w: 20, h: 70 },
    { x: 20, y: 340, w: 100, h: 20 },
    { x: 180, y: 340, w: 100, h: 20 },

    // Executive Vault top & left walls (with vault doorway)
    { x: 660, y: 340, w: 120, h: 20 },
    { x: 840, y: 340, w: 100, h: 20 },
    { x: 660, y: 360, w: 20, h: 220 }
  ],
  doors: [
    { x: 120, y: 344, w: 60, h: 12, locked: false, label: "LOBBY" },
    { x: 220, y: 244, w: 60, h: 12, locked: true, label: "SERVER" },
    { x: 680, y: 244, w: 60, h: 12, locked: false, label: "OFFICE" },
    { x: 780, y: 344, w: 60, h: 12, locked: true, label: "VAULT" }
  ],
  keycards: [
    { id: "cyan", label: "LVL-1", x: 760, y: 120, color: "#38bdf8", collected: false },
    { id: "amber", label: "LVL-2", x: 160, y: 130, color: "#fbbf24", collected: false },
    { id: "emerald", label: "MASTER", x: 800, y: 470, color: "#34d399", collected: false }
  ],
  exitZone: { x: 60, y: 490, w: 70, h: 70 }
};

function showScreen(screen) {
  mainMenu.classList.add("hidden");
  instructionsPanel.classList.add("hidden");
  levelSelectPanel.classList.add("hidden");
  inGameMenuBtn.classList.add("hidden");

  if (screen === "menu") {
    mainMenu.classList.remove("hidden");
    gameState = "menu";
  } else if (screen === "instructions") {
    instructionsPanel.classList.remove("hidden");
  } else if (screen === "levels") {
    levelSelectPanel.classList.remove("hidden");
  } else if (screen === "playing") {
    inGameMenuBtn.classList.remove("hidden");
    gameState = "playing";
  }
}

function startGame(level = 1) {
  currentLevel = level;
  resetPlayer();
  showScreen("playing");
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key) && gameState === "playing") {
    e.preventDefault();
  }
  keys[key] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

playBtn.addEventListener("click", () => startGame(1));
levelSelectBtn.addEventListener("click", () => showScreen("levels"));
instructionsBtn.addEventListener("click", () => showScreen("instructions"));
backFromInstructionsBtn.addEventListener("click", () => showScreen("menu"));
backFromLevelsBtn.addEventListener("click", () => showScreen("menu"));
inGameMenuBtn.addEventListener("click", () => showScreen("menu"));

levelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const selectedLevel = Number(btn.dataset.level) || 1;
    startGame(selectedLevel);
  });
});

function drawStealthBackground() {
  // Base dark gradient
  const bgGradient = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    60,
    canvas.width / 2,
    canvas.height / 2,
    canvas.width * 0.75
  );
  bgGradient.addColorStop(0, "#101722");
  bgGradient.addColorStop(1, "#070a0f");

  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle tactical grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
  ctx.lineWidth = 1;

  for (let x = 0; x <= canvas.width; x += GRID_SIZE) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (let y = 0; y <= canvas.height; y += GRID_SIZE) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawFacility(time) {
  // Room floor labels
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "left";
  facility.rooms.forEach((room) => {
    ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
    ctx.fillText(room.name, room.x + 12, room.y + 22);
  });

  // Restricted zones
  facility.restrictedZones.forEach((zone) => {
    ctx.fillStyle = "rgba(239, 68, 68, 0.08)";
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(248, 113, 113, 0.65)";
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(zone.label, zone.x + 10, zone.y + zone.h - 10);
  });

  // Extraction / Exit zone
  const exit = facility.exitZone;
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fillRect(exit.x, exit.y, exit.w, exit.h);
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);
  ctx.fillStyle = "#34d399";
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("EXIT", exit.x + exit.w / 2, exit.y + exit.h / 2 + 4);
  ctx.textAlign = "left";

  // Doors
  facility.doors.forEach((door) => {
    ctx.fillStyle = door.locked ? "#ef4444" : "#38bdf8";
    ctx.fillRect(door.x, door.y, door.w, door.h);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.strokeRect(door.x, door.y, door.w, door.h);
  });

  // Walls
  facility.walls.forEach((wall) => {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  });

  // Keycard locations
  const pulse = 0.75 + 0.25 * Math.sin(time * 0.005);
  facility.keycards.forEach((card) => {
    if (card.collected) return;

    ctx.save();
    ctx.shadowColor = card.color;
    ctx.shadowBlur = 12 * pulse;
    ctx.fillStyle = card.color;
    ctx.fillRect(card.x - 11, card.y - 7, 22, 14);
    ctx.restore();

    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(card.x - 7, card.y - 2, 6, 4);

    ctx.fillStyle = card.color;
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(card.label, card.x, card.y - 12);
    ctx.textAlign = "left";
  });
}

function circleIntersectsRect(cx, cy, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

function collidesWithWalls(x, y) {
  for (const wall of facility.walls) {
    if (circleIntersectsRect(x, y, player.radius, wall)) {
      return true;
    }
  }
  return false;
}

function updatePlayer(dt) {
  let moveX = 0;
  let moveY = 0;

  if (keys["w"] || keys["arrowup"]) moveY -= 1;
  if (keys["s"] || keys["arrowdown"]) moveY += 1;
  if (keys["a"] || keys["arrowleft"]) moveX -= 1;
  if (keys["d"] || keys["arrowright"]) moveX += 1;

  if (moveX === 0 && moveY === 0) return;

  const length = Math.hypot(moveX, moveY);
  moveX /= length;
  moveY /= length;

  player.angle = Math.atan2(moveY, moveX);

  const nextX = player.x + moveX * player.speed * dt;
  if (!collidesWithWalls(nextX, player.y)) {
    player.x = nextX;
  }

  const nextY = player.y + moveY * player.speed * dt;
  if (!collidesWithWalls(player.x, nextY)) {
    player.y = nextY;
  }
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Outer stealth glow
  ctx.shadowColor = "#34d399";
  ctx.shadowBlur = 12;

  // Operative body
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ecfdf5";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Facing visor indicator
  ctx.fillStyle = "#064e3b";
  ctx.beginPath();
  ctx.arc(player.radius * 0.45, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function gameLoop(time = 0) {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  drawStealthBackground();

  if (gameState === "playing") {
    updatePlayer(dt);
    drawFacility(time);
    drawPlayer();

    ctx.fillStyle = "rgba(52, 211, 153, 0.9)";
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`MISSION ACTIVE — LEVEL 0${currentLevel}`, 30, 42);
  }

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
