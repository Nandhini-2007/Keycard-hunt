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
  showScreen("playing");
}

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

function gameLoop() {
  drawStealthBackground();

  if (gameState === "playing") {
    ctx.fillStyle = "rgba(52, 211, 153, 0.85)";
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`MISSION ACTIVE — LEVEL 0${currentLevel}`, 20, 30);
  }

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
