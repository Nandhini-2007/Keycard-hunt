const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;
const HUD_H = 40;

let state = "playing";

let score = 0;
let timeLeft = 60;
let cardsCollected = 0;
let cardsTotal = 3;

const player = {
  x: 60,
  y: 250,
  w: 24,
  h: 24,
  speed: 180 
};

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

function update(dt) {
  if (state !== "playing") return;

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

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;
  player.x = Math.max(0, Math.min(W - player.w, player.x));
  player.y = Math.max(HUD_H, Math.min(H - player.h, player.y));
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
}
function drawPlayer() {
  ctx.fillStyle = "#66ff99";
  ctx.fillRect(player.x, player.y, player.w, player.h);
}
function draw() {
  ctx.fillStyle = "#1e1e2a";
  ctx.fillRect(0, 0, W, H);
  drawPlayer();
  drawHUD();
}
function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05); // cap dt to avoid jumps
  lastTime = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);