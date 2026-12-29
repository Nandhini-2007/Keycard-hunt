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
const levelCompletePanel = document.getElementById("levelCompletePanel");
const completeTitle = document.getElementById("completeTitle");
const completeStats = document.getElementById("completeStats");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const replayLevelBtn = document.getElementById("replayLevelBtn");
const completeMenuBtn = document.getElementById("completeMenuBtn");
const pausePanel = document.getElementById("pausePanel");
const resumeBtn = document.getElementById("resumeBtn");
const pauseRestartBtn = document.getElementById("pauseRestartBtn");
const pauseMenuBtn = document.getElementById("pauseMenuBtn");
const gameOverPanel = document.getElementById("gameOverPanel");
const loseReason = document.getElementById("loseReason");
const retryLevelBtn = document.getElementById("retryLevelBtn");
const loseMenuBtn = document.getElementById("loseMenuBtn");
const levelButtons = document.querySelectorAll(".level-btn");

const GRID_SIZE = 40;
let gameState = "menu"; // "menu" | "playing" | "completed"
let currentLevel = 1;
let unlockedLevel = Number(localStorage.getItem("keycardHunt_unlockedLevel")) || 1;
let lastTime = 0;
let alarmActive = false;
let detectedByCamera = false;
let resources = 0;
let score = 0;
let elapsedTime = 0;
let lives = 3;
let invulnerableTimer = 0;
let particles = [];

// Web Audio API Synthesizer for BGM & SFX
let audioCtx = null;
let bgmInterval = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "sine", volume = 0.12, delay = 0) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const startTime = audioCtx.currentTime + delay;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

function playKeycardSFX() {
  playTone(587.33, 0.12, "triangle", 0.15, 0);
  playTone(880, 0.2, "triangle", 0.15, 0.08);
}

function playSwitchSFX() {
  playTone(320, 0.08, "square", 0.08, 0);
  playTone(480, 0.12, "triangle", 0.1, 0.06);
}

function playDoorSFX() {
  playTone(220, 0.14, "sine", 0.12, 0);
  playTone(330, 0.18, "sine", 0.1, 0.09);
}

function playAlarmSFX() {
  playTone(680, 0.18, "sawtooth", 0.12, 0);
  playTone(440, 0.18, "sawtooth", 0.12, 0.18);
  playTone(680, 0.22, "sawtooth", 0.12, 0.36);
}

function playWinSFX() {
  playTone(523.25, 0.15, "triangle", 0.14, 0);
  playTone(659.25, 0.15, "triangle", 0.14, 0.1);
  playTone(783.99, 0.15, "triangle", 0.14, 0.2);
  playTone(1046.5, 0.35, "triangle", 0.16, 0.3);
}

function startBGM() {
  if (bgmInterval || !audioCtx) return;
  const bassNotes = [110, 110, 130.81, 98];
  let step = 0;
  bgmInterval = setInterval(() => {
    if (gameState !== "playing") return;
    playTone(bassNotes[step % bassNotes.length], 0.35, "sine", 0.05);
    step++;
  }, 450);
}

function stopBGM() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
}

const keys = {};

const player = {
  x: 150,
  y: 460,
  vx: 0,
  vy: 0,
  radius: 12,
  speed: 220,
  angle: -Math.PI / 2,
  targetAngle: -Math.PI / 2,
  walkCycle: 0,
  isMoving: false,
  isHidden: false
};

function resetPlayer() {
  player.x = 150;
  player.y = 460;
  player.vx = 0;
  player.vy = 0;
  player.angle = -Math.PI / 2;
  player.targetAngle = -Math.PI / 2;
  player.walkCycle = 0;
  player.isMoving = false;
  player.isHidden = false;
}

function resetFacility() {
  alarmActive = false;
  detectedByCamera = false;
  score = 0;
  elapsedTime = 0;
  lives = 3;
  invulnerableTimer = 0;
  particles = [];

  if (currentLevel === 1) {
    // Level 1: Beginner-friendly starter stage with 1 very slow camera, no obstacles, and easy keycards
    facility.cameras = [
      { x: 470, y: 255, baseAngle: Math.PI / 2, sweepRange: 0.45, sweepSpeed: 0.55, fov: 0.4, range: 95, angle: Math.PI / 2 }
    ];
    facility.keycards = [
      { id: "cyan", label: "LVL-1", x: 350, y: 290, color: "#38bdf8", collected: false },
      { id: "amber", label: "LVL-2", x: 160, y: 150, color: "#fbbf24", collected: false },
      { id: "emerald", label: "MASTER", x: 760, y: 450, color: "#34d399", collected: false }
    ];
    facility.switches = [];
    facility.obstacles = [];
    facility.patrols = [];
    resources = 0;
  } else if (currentLevel === 2) {
    // Level 2: Increased camera difficulty, moving patrols, interactive switches, and limited resources
    resources = 3;
    facility.obstacles = [];
    facility.cameras = [
      { x: 40, y: 40, baseAngle: Math.PI / 4, sweepRange: 0.55, sweepSpeed: 1.9, fov: 0.65, range: 195, angle: Math.PI / 4 },
      { x: 920, y: 360, baseAngle: (Math.PI * 3) / 4, sweepRange: 0.55, sweepSpeed: 2.1, fov: 0.65, range: 205, angle: (Math.PI * 3) / 4 },
      { x: 470, y: 255, baseAngle: Math.PI / 2, sweepRange: 0.85, sweepSpeed: 1.8, fov: 0.62, range: 155, angle: Math.PI / 2 }
    ];
    facility.patrols = [
      {
        x: 340,
        y: 290,
        waypoints: [{ x: 340, y: 290 }, { x: 620, y: 290 }],
        targetIndex: 1,
        speed: 95,
        radius: 11,
        angle: 0,
        fov: 0.6,
        range: 120
      },
      {
        x: 700,
        y: 130,
        waypoints: [{ x: 640, y: 130 }, { x: 880, y: 130 }],
        targetIndex: 1,
        speed: 85,
        radius: 11,
        angle: 0,
        fov: 0.55,
        range: 115
      }
    ];
    facility.keycards = [
      { id: "cyan", label: "LVL-1", x: 760, y: 120, color: "#38bdf8", collected: false },
      { id: "amber", label: "LVL-2", x: 160, y: 130, color: "#fbbf24", collected: false },
      { id: "emerald", label: "MASTER", x: 800, y: 470, color: "#34d399", collected: false }
    ];
    facility.switches = [
      { id: "sw1", label: "SW-1", x: 840, y: 80, r: 14, activated: false, targetDoor: "SERVER", targetZone: "RESTRICTED: SERVER" },
      { id: "sw2", label: "SW-2", x: 70, y: 180, r: 14, activated: false, targetDoor: "VAULT", targetZone: "RESTRICTED: VAULT" }
    ];
  } else {
    // Level 3: Challenging facility with extra corridors/obstacles, 4 keycards, 5 cameras, and 3 locked doors
    resources = 3;
    facility.obstacles = [
      { x: 380, y: 120, w: 120, h: 24 },
      { x: 380, y: 410, w: 180, h: 24 },
      { x: 480, y: 434, w: 24, h: 90 },
      { x: 730, y: 160, w: 90, h: 22 }
    ];
    facility.cameras = [
      { x: 40, y: 40, baseAngle: Math.PI / 4, sweepRange: 0.5, sweepSpeed: 1.6, fov: 0.58, range: 175, angle: Math.PI / 4 },
      { x: 920, y: 360, baseAngle: (Math.PI * 3) / 4, sweepRange: 0.5, sweepSpeed: 1.8, fov: 0.58, range: 185, angle: (Math.PI * 3) / 4 },
      { x: 470, y: 255, baseAngle: Math.PI / 2, sweepRange: 0.75, sweepSpeed: 1.5, fov: 0.55, range: 145, angle: Math.PI / 2 },
      { x: 920, y: 40, baseAngle: (Math.PI * 3) / 4, sweepRange: 0.45, sweepSpeed: 1.5, fov: 0.52, range: 160, angle: (Math.PI * 3) / 4 },
      { x: 350, y: 560, baseAngle: -Math.PI / 2, sweepRange: 0.55, sweepSpeed: 1.4, fov: 0.5, range: 140, angle: -Math.PI / 2 }
    ];
    facility.keycards = [
      { id: "cyan", label: "LVL-1", x: 520, y: 290, color: "#38bdf8", collected: false },
      { id: "amber", label: "LVL-2", x: 160, y: 130, color: "#fbbf24", collected: false },
      { id: "violet", label: "LVL-3", x: 860, y: 110, color: "#a78bfa", collected: false },
      { id: "emerald", label: "MASTER", x: 840, y: 500, color: "#34d399", collected: false }
    ];
    facility.switches = [
      { id: "sw1", label: "SW-1", x: 440, y: 480, r: 14, activated: false, targetDoor: "OFFICE", targetZone: null },
      { id: "sw2", label: "SW-2", x: 70, y: 180, r: 14, activated: false, targetDoor: "VAULT", targetZone: "RESTRICTED: VAULT" }
    ];
  }

  facility.restrictedZones.forEach((zone) => {
    zone.disabled = false;
  });

  facility.doors.forEach((door) => {
    door.locked =
      door.label === "SERVER" ||
      door.label === "VAULT" ||
      (currentLevel === 3 && door.label === "OFFICE");
  });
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
    { x: 120, y: 344, w: 60, h: 12, locked: false, label: "LOBBY", requiredCard: null },
    { x: 220, y: 244, w: 60, h: 12, locked: true, label: "SERVER", requiredCard: "LVL-1" },
    { x: 680, y: 244, w: 60, h: 12, locked: false, label: "OFFICE", requiredCard: null },
    { x: 780, y: 344, w: 60, h: 12, locked: true, label: "VAULT", requiredCard: "LVL-2" }
  ],
  keycards: [
    { id: "cyan", label: "LVL-1", x: 760, y: 120, color: "#38bdf8", collected: false },
    { id: "amber", label: "LVL-2", x: 160, y: 130, color: "#fbbf24", collected: false },
    { id: "emerald", label: "MASTER", x: 800, y: 470, color: "#34d399", collected: false }
  ],
  cameras: [
    { x: 40, y: 40, baseAngle: Math.PI / 4, sweepRange: 0.45, sweepSpeed: 1.4, fov: 0.55, range: 170, angle: Math.PI / 4 },
    { x: 920, y: 360, baseAngle: (Math.PI * 3) / 4, sweepRange: 0.45, sweepSpeed: 1.6, fov: 0.55, range: 180, angle: (Math.PI * 3) / 4 },
    { x: 470, y: 255, baseAngle: Math.PI / 2, sweepRange: 0.7, sweepSpeed: 1.2, fov: 0.5, range: 130, angle: Math.PI / 2 }
  ],
  hidingSpots: [
    { x: 448, y: 278, w: 44, h: 44, label: "HIDE" },
    { x: 255, y: 50, w: 44, h: 44, label: "HIDE" },
    { x: 600, y: 175, w: 44, h: 44, label: "HIDE" },
    { x: 700, y: 500, w: 44, h: 44, label: "HIDE" }
  ],
  exitZone: { x: 60, y: 490, w: 70, h: 70 }
};

function showScreen(screen) {
  mainMenu.classList.add("hidden");
  instructionsPanel.classList.add("hidden");
  levelSelectPanel.classList.add("hidden");
  levelCompletePanel.classList.add("hidden");
  pausePanel.classList.add("hidden");
  gameOverPanel.classList.add("hidden");
  inGameMenuBtn.classList.add("hidden");

  if (screen === "menu") {
    mainMenu.classList.remove("hidden");
    gameState = "menu";
  } else if (screen === "instructions") {
    instructionsPanel.classList.remove("hidden");
  } else if (screen === "levels") {
    updateLevelButtons();
    levelSelectPanel.classList.remove("hidden");
  } else if (screen === "paused") {
    pausePanel.classList.remove("hidden");
    gameState = "paused";
    stopBGM();
  } else if (screen === "lost") {
    gameOverPanel.classList.remove("hidden");
    gameState = "lost";
    stopBGM();
  } else if (screen === "completed") {
    levelCompletePanel.classList.remove("hidden");
    gameState = "completed";
    stopBGM();
  } else if (screen === "playing") {
    inGameMenuBtn.classList.remove("hidden");
    gameState = "playing";
    initAudio();
    startBGM();
  }
}

function updateLevelButtons() {
  levelButtons.forEach((btn) => {
    const level = Number(btn.dataset.level) || 1;
    const isLocked = level > unlockedLevel;
    btn.disabled = isLocked;
    btn.classList.toggle("locked-level", isLocked);

    const diffEl = btn.querySelector(".level-diff");
    if (diffEl) {
      if (!btn.dataset.origDiff) {
        btn.dataset.origDiff = diffEl.textContent;
      }
      diffEl.textContent = isLocked ? "LOCKED" : btn.dataset.origDiff;
    }
  });
}

function startGame(level = 1) {
  if (level > unlockedLevel) return;
  currentLevel = level;
  resetPlayer();
  resetFacility();
  showScreen("playing");
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if ((key === "escape" || key === "p") && (gameState === "playing" || gameState === "paused")) {
    showScreen(gameState === "playing" ? "paused" : "playing");
    return;
  }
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
inGameMenuBtn.addEventListener("click", () => showScreen("paused"));
nextLevelBtn.addEventListener("click", () => startGame(Math.min(currentLevel + 1, 3)));
replayLevelBtn.addEventListener("click", () => startGame(currentLevel));
completeMenuBtn.addEventListener("click", () => showScreen("menu"));
resumeBtn.addEventListener("click", () => showScreen("playing"));
pauseRestartBtn.addEventListener("click", () => startGame(currentLevel));
pauseMenuBtn.addEventListener("click", () => showScreen("menu"));
retryLevelBtn.addEventListener("click", () => startGame(currentLevel));
loseMenuBtn.addEventListener("click", () => showScreen("menu"));

levelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const selectedLevel = Number(btn.dataset.level) || 1;
    startGame(selectedLevel);
  });
});

function spawnParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 110;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.4 + Math.random() * 0.35,
      maxLife: 0.75,
      size: 2 + Math.random() * 2.5,
      color
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

function drawParticles() {
  particles.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawStealthBackground(time = 0) {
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

  // Subtle animated tactical scanline
  const scanY = (time * 0.04) % canvas.height;
  const scanGrad = ctx.createLinearGradient(0, scanY - 24, 0, scanY + 24);
  scanGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
  scanGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.04)");
  scanGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 24, canvas.width, 48);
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
    if (zone.disabled) {
      ctx.fillStyle = "rgba(16, 185, 129, 0.05)";
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.25)";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
      ctx.setLineDash([]);
      return;
    }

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

  // Extraction / Exit zone (also a safe area)
  const exit = facility.exitZone;
  ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
  ctx.fillRect(exit.x, exit.y, exit.w, exit.h);
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);
  ctx.fillStyle = "#34d399";
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("SAFE / EXIT", exit.x + exit.w / 2, exit.y + exit.h / 2 + 4);
  ctx.textAlign = "left";

  // Hiding spots
  facility.hidingSpots.forEach((spot) => {
    const active = circleIntersectsRect(player.x, player.y, player.radius, spot);
    ctx.fillStyle = active ? "rgba(56, 189, 248, 0.22)" : "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(spot.x, spot.y, spot.w, spot.h);

    ctx.strokeStyle = active ? "#38bdf8" : "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(spot.x, spot.y, spot.w, spot.h);
    ctx.setLineDash([]);

    ctx.fillStyle = active ? "#bae6fd" : "rgba(148, 163, 184, 0.7)";
    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(spot.label, spot.x + spot.w / 2, spot.y + spot.h / 2 + 3);
    ctx.textAlign = "left";
  });

  // Doors
  facility.doors.forEach((door) => {
    ctx.fillStyle = door.locked ? "#ef4444" : "#38bdf8";
    ctx.fillRect(door.x, door.y, door.w, door.h);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.strokeRect(door.x, door.y, door.w, door.h);

    ctx.fillStyle = door.locked ? "#fca5a5" : "#bae6fd";
    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    const doorText = door.locked && door.requiredCard ? `LOCKED (${door.requiredCard})` : "OPEN";
    ctx.fillText(doorText, door.x + door.w / 2, door.y - 4);
    ctx.textAlign = "left";
  });

  // Walls with drop shadows
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  facility.walls.forEach((wall) => {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  });
  ctx.restore();

  // Environmental obstacles with shadows
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  (facility.obstacles || []).forEach((obs) => {
    ctx.fillStyle = "#273549";
    ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
  });
  ctx.restore();

  // Environmental switches
  (facility.switches || []).forEach((sw) => {
    ctx.save();
    ctx.fillStyle = sw.activated ? "#10b981" : "#f59e0b";
    ctx.shadowColor = sw.activated ? "#34d399" : "#fbbf24";
    ctx.shadowBlur = sw.activated ? 10 : 6;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = sw.activated ? "#34d399" : "#fbbf24";
    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(sw.activated ? `${sw.label} ON` : sw.label, sw.x, sw.y - sw.r - 5);
    ctx.textAlign = "left";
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
  for (const obs of facility.obstacles || []) {
    if (circleIntersectsRect(x, y, player.radius, obs)) {
      return true;
    }
  }
  for (const door of facility.doors) {
    if (door.locked && circleIntersectsRect(x, y, player.radius, door)) {
      return true;
    }
  }
  return false;
}

function lerpAngle(current, target, factor) {
  let diff = target - current;
  while (diff < -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;
  return current + diff * factor;
}

function updatePlayer(dt) {
  if (invulnerableTimer > 0) {
    invulnerableTimer = Math.max(0, invulnerableTimer - dt);
  }

  let inputX = 0;
  let inputY = 0;

  if (keys["w"] || keys["arrowup"]) inputY -= 1;
  if (keys["s"] || keys["arrowdown"]) inputY += 1;
  if (keys["a"] || keys["arrowleft"]) inputX -= 1;
  if (keys["d"] || keys["arrowright"]) inputX += 1;

  const hasInput = inputX !== 0 || inputY !== 0;
  if (hasInput) {
    const length = Math.hypot(inputX, inputY);
    inputX /= length;
    inputY /= length;
    player.targetAngle = Math.atan2(inputY, inputX);
  }

  // Smooth acceleration / deceleration
  const accel = hasInput ? 14 : 16;
  const blend = Math.min(1, accel * dt);
  player.vx += (inputX * player.speed - player.vx) * blend;
  player.vy += (inputY * player.speed - player.vy) * blend;

  // Smooth directional rotation
  player.angle = lerpAngle(player.angle, player.targetAngle, Math.min(1, 14 * dt));

  const currentSpeed = Math.hypot(player.vx, player.vy);
  player.isMoving = currentSpeed > 8;

  if (player.isMoving) {
    player.walkCycle += (currentSpeed / player.speed) * dt * 12;
  } else {
    player.vx = 0;
    player.vy = 0;
  }

  const nextX = player.x + player.vx * dt;
  if (!collidesWithWalls(nextX, player.y)) {
    player.x = nextX;
  } else {
    player.vx = 0;
  }

  const nextY = player.y + player.vy * dt;
  if (!collidesWithWalls(player.x, nextY)) {
    player.y = nextY;
  } else {
    player.vy = 0;
  }

  checkKeycardCollection();
  checkSwitches();
  checkHidingSpots();
  checkRestrictedZones();
  checkCameraDetection();
  checkPatrolDetection();
  checkWinCondition();
}

function checkSwitches() {
  (facility.switches || []).forEach((sw) => {
    if (sw.activated) return;
    if (currentLevel >= 2 && resources <= 0) return;

    const dist = Math.hypot(player.x - sw.x, player.y - sw.y);
    if (dist <= player.radius + sw.r) {
      if (currentLevel >= 2) {
        resources -= 1;
      }
      sw.activated = true;
      score += 150;
      playSwitchSFX();
      spawnParticles(sw.x, sw.y, "#34d399", 16);
      const door = facility.doors.find((d) => d.label === sw.targetDoor);
      if (door && door.locked) {
        door.locked = false;
        playDoorSFX();
      }

      const zone = facility.restrictedZones.find((z) => z.label === sw.targetZone);
      if (zone) zone.disabled = true;
    }
  });
}

function checkWinCondition() {
  const allCollected = facility.keycards.every((card) => card.collected);
  if (!allCollected) return;

  if (circleIntersectsRect(player.x, player.y, player.radius, facility.exitZone)) {
    if (currentLevel >= unlockedLevel && currentLevel < 3) {
      unlockedLevel = currentLevel + 1;
      localStorage.setItem("keycardHunt_unlockedLevel", String(unlockedLevel));
    }

    const stealthBonus = alarmActive ? 0 : 500;
    const resourceBonus = resources * 100;
    const finalScore = score + stealthBonus + resourceBonus;

    const total = facility.keycards.length;
    const status = alarmActive ? "Alarm Triggered" : "Undetected (+500)";
    completeTitle.textContent = `LEVEL 0${currentLevel} COMPLETE`;
    completeStats.textContent = `Keycards: ${total}/${total} • Status: ${status} • Score: ${finalScore}`;
    nextLevelBtn.classList.toggle("hidden", currentLevel >= 3);
    playWinSFX();
    showScreen("completed");
  }
}

function checkHidingSpots() {
  if (circleIntersectsRect(player.x, player.y, player.radius, facility.exitZone)) {
    player.isHidden = true;
    return;
  }
  player.isHidden = facility.hidingSpots.some((spot) =>
    circleIntersectsRect(player.x, player.y, player.radius, spot)
  );
}

function hasLineOfSight(x1, y1, x2, y2) {
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 10);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    for (const wall of facility.walls) {
      if (px >= wall.x && px <= wall.x + wall.w && py >= wall.y && py <= wall.y + wall.h) {
        return false;
      }
    }
  }
  return true;
}

function isPlayerInCameraVision(cam) {
  const dx = player.x - cam.x;
  const dy = player.y - cam.y;
  const dist = Math.hypot(dx, dy);
  if (dist > cam.range + player.radius) return false;

  const angleToPlayer = Math.atan2(dy, dx);
  let diff = angleToPlayer - cam.angle;
  while (diff < -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;

  if (Math.abs(diff) > cam.fov / 2) return false;
  return hasLineOfSight(cam.x, cam.y, player.x, player.y);
}

function triggerLose(reason) {
  if (invulnerableTimer > 0) return;

  lives -= 1;
  playAlarmSFX();

  if (lives > 0) {
    resetPlayer();
    invulnerableTimer = 1.5;
    spawnParticles(player.x, player.y, "#f87171", 14);
    return;
  }

  alarmActive = true;
  loseReason.textContent = reason;
  showScreen("lost");
}

function checkCameraDetection() {
  detectedByCamera = false;
  if (player.isHidden) return;

  for (const cam of facility.cameras) {
    if (isPlayerInCameraVision(cam)) {
      detectedByCamera = true;
      triggerLose("Detected by a security camera! Stay out of vision cones or use HIDE.");
      return;
    }
  }
}

function checkRestrictedZones() {
  for (const zone of facility.restrictedZones) {
    if (zone.disabled || zone.label === "RESTRICTED: SERVER") continue;
    if (zone.label === "RESTRICTED: VAULT") {
      const vaultDoor = facility.doors.find((d) => d.label === "VAULT");
      if (vaultDoor && !vaultDoor.locked) continue;
    }
    if (circleIntersectsRect(player.x, player.y, player.radius, zone)) {
      triggerLose("You entered a restricted zone and triggered the facility alarm!");
      return;
    }
  }
}

function checkPatrolDetection() {
  if (player.isHidden) return;
  for (const patrol of facility.patrols || []) {
    if (isPlayerInCameraVision(patrol)) {
      detectedByCamera = true;
      triggerLose("Spotted by a moving security patrol!");
      return;
    }
  }
}

function updatePatrols(dt) {
  (facility.patrols || []).forEach((patrol) => {
    const target = patrol.waypoints[patrol.targetIndex];
    const dx = target.x - patrol.x;
    const dy = target.y - patrol.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
      patrol.targetIndex = (patrol.targetIndex + 1) % patrol.waypoints.length;
      return;
    }

    const targetAngle = Math.atan2(dy, dx);
    patrol.angle = lerpAngle(patrol.angle, targetAngle, Math.min(1, 10 * dt));
    patrol.x += (dx / dist) * patrol.speed * dt;
    patrol.y += (dy / dist) * patrol.speed * dt;
  });
}

function drawPatrols() {
  (facility.patrols || []).forEach((patrol) => {
    const startAngle = patrol.angle - patrol.fov / 2;
    const endAngle = patrol.angle + patrol.fov / 2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(patrol.x, patrol.y);
    ctx.arc(patrol.x, patrol.y, patrol.range, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = alarmActive
      ? "rgba(239, 68, 68, 0.24)"
      : "rgba(248, 113, 113, 0.14)";
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(patrol.x, patrol.y, patrol.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fee2e2";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function updateCameras(time) {
  facility.cameras.forEach((cam) => {
    if (alarmActive) {
      const targetAngle = Math.atan2(player.y - cam.y, player.x - cam.x);
      cam.angle = lerpAngle(cam.angle, targetAngle, 0.12);
    } else {
      cam.angle = cam.baseAngle + Math.sin(time * 0.001 * cam.sweepSpeed) * cam.sweepRange;
    }
  });
}

function drawCameras() {
  facility.cameras.forEach((cam) => {
    const startAngle = cam.angle - cam.fov / 2;
    const endAngle = cam.angle + cam.fov / 2;

    // Vision cone with radial lighting gradient
    ctx.save();
    const coneGrad = ctx.createRadialGradient(cam.x, cam.y, 6, cam.x, cam.y, cam.range);
    if (alarmActive) {
      coneGrad.addColorStop(0, "rgba(239, 68, 68, 0.38)");
      coneGrad.addColorStop(1, "rgba(239, 68, 68, 0.04)");
    } else {
      coneGrad.addColorStop(0, "rgba(251, 191, 36, 0.24)");
      coneGrad.addColorStop(1, "rgba(251, 191, 36, 0.02)");
    }

    ctx.beginPath();
    ctx.moveTo(cam.x, cam.y);
    ctx.arc(cam.x, cam.y, cam.range, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = coneGrad;
    ctx.fill();

    ctx.strokeStyle = alarmActive
      ? "rgba(248, 113, 113, 0.65)"
      : "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Camera housing
    ctx.fillStyle = alarmActive ? "#ef4444" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(cam.x, cam.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function checkKeycardCollection() {
  facility.keycards.forEach((card) => {
    if (card.collected) return;

    const cardRect = { x: card.x - 11, y: card.y - 7, w: 22, h: 14 };
    if (circleIntersectsRect(player.x, player.y, player.radius, cardRect)) {
      card.collected = true;
      score += 250;
      playKeycardSFX();
      spawnParticles(card.x, card.y, card.color, 18);

      if (card.id === "cyan") {
        const serverDoor = facility.doors.find((d) => d.label === "SERVER");
        if (serverDoor && serverDoor.locked) {
          serverDoor.locked = false;
          playDoorSFX();
        }
      } else if (card.id === "amber") {
        const vaultDoor = facility.doors.find((d) => d.label === "VAULT");
        if (vaultDoor && vaultDoor.locked) {
          vaultDoor.locked = false;
          playDoorSFX();
        }
      }
    }
  });
}

function drawPlayer() {
  const stride = player.isMoving ? Math.sin(player.walkCycle) * 5 : 0;
  const bob = player.isMoving ? Math.abs(Math.cos(player.walkCycle)) * 1.4 : 0;

  ctx.save();
  if (invulnerableTimer > 0 && Math.floor(invulnerableTimer * 10) % 2 === 0) {
    ctx.globalAlpha = 0.3;
  } else {
    ctx.globalAlpha = player.isHidden ? 0.45 : 1;
  }
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Subtle ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 2, player.radius + 2, player.radius - 1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated footsteps (left & right)
  ctx.fillStyle = "#065f46";
  ctx.beginPath();
  ctx.arc(stride, -7, 3.6, 0, Math.PI * 2);
  ctx.arc(-stride, 7, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Outer stealth glow
  ctx.shadowColor = "#34d399";
  ctx.shadowBlur = player.isMoving ? 14 : 10;

  // Operative body with subtle bob
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.arc(0, -bob * 0.5, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ecfdf5";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Facing visor indicator
  ctx.fillStyle = "#064e3b";
  ctx.beginPath();
  ctx.arc(player.radius * 0.45, -bob * 0.5, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawLevel1Guide() {
  const hasCyan = facility.keycards.find((c) => c.id === "cyan")?.collected;
  const hasAmber = facility.keycards.find((c) => c.id === "amber")?.collected;
  const hasEmerald = facility.keycards.find((c) => c.id === "emerald")?.collected;

  let hint = "TIP: Use WASD / Arrows to move. Grab LVL-1 in the corridor (use HIDE to avoid the camera).";
  if (hasCyan && !hasAmber) {
    hint = "TIP: SERVER door is OPEN! Walk in and grab the yellow LVL-2 keycard.";
  } else if (hasAmber && !hasEmerald) {
    hint = "TIP: VAULT door is OPEN! Grab the green MASTER keycard inside.";
  } else if (hasEmerald) {
    hint = "TIP: All keycards collected! Head back to SAFE / EXIT in the Entry Lobby to win!";
  }

  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(210, canvas.height - 46, 540, 28);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(210, canvas.height - 46, 540, 28);

  ctx.fillStyle = "#bae6fd";
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(hint, canvas.width / 2, canvas.height - 28);
  ctx.textAlign = "left";
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function drawHUD() {
  const collectedCount = facility.keycards.filter((c) => c.collected).length;
  const totalCount = facility.keycards.length;
  const allCollected = collectedCount === totalCount;
  const objectiveText = allCollected
    ? "Extract at SAFE / EXIT"
    : `Collect keycards (${totalCount - collectedCount} left)`;

  // Top HUD bar
  ctx.fillStyle = "rgba(8, 12, 20, 0.88)";
  ctx.fillRect(0, 0, canvas.width, 44);
  ctx.strokeStyle = alarmActive ? "rgba(239, 68, 68, 0.55)" : "rgba(52, 211, 153, 0.3)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(canvas.width, 44);
  ctx.stroke();

  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "left";

  // Level
  ctx.fillStyle = "#34d399";
  ctx.fillText(`LVL 0${currentLevel}`, 18, 27);

  // Timer
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("TIME", 90, 27);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(formatTime(elapsedTime), 130, 27);

  // Keycards
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("KEYCARDS", 195, 27);
  ctx.fillStyle = allCollected ? "#34d399" : "#38bdf8";
  ctx.fillText(`${collectedCount}/${totalCount}`, 268, 27);

  // Resources
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("RES", 322, 27);
  ctx.fillStyle = currentLevel >= 2 ? "#fbbf24" : "#64748b";
  ctx.fillText(currentLevel >= 2 ? `${resources}` : "—", 354, 27);

  // Score
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("SCORE", 400, 27);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(`${score}`, 450, 27);

  // Lives
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("LIVES", 510, 27);
  ctx.fillStyle = lives > 1 ? "#34d399" : "#f87171";
  ctx.fillText("♥".repeat(Math.max(0, lives)), 552, 27);

  // Objective
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("OBJ:", 602, 27);
  ctx.fillStyle = allCollected ? "#34d399" : "#e2e8f0";
  ctx.fillText(objectiveText, 636, 27);

  // Stealth badge
  if (player.isHidden) {
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("HIDDEN", 830, 27);
  }
}

function gameLoop(time = 0) {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  drawStealthBackground(time);

  if (gameState === "playing") {
    elapsedTime += dt;
    updatePlayer(dt);
    updateCameras(time);
    updatePatrols(dt);
    updateParticles(dt);
    drawFacility(time);
    drawCameras();
    drawPatrols();
    drawParticles();
    drawPlayer();

    if (alarmActive) {
      const flash = 0.12 + 0.1 * Math.sin(time * 0.015);
      ctx.fillStyle = `rgba(239, 68, 68, ${flash})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#f87171";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "right";
      ctx.fillText(
        detectedByCamera ? "DETECTED — ALARM!" : "ALARM TRIGGERED!",
        canvas.width - 96,
        27
      );
      ctx.textAlign = "left";
    }

    drawHUD();

    if (currentLevel === 1) {
      drawLevel1Guide();
    }
  }

  updateLevelButtons();
requestAnimationFrame(gameLoop);
}

updateLevelButtons();
requestAnimationFrame(gameLoop);
