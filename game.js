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
let lastTime = 0;
function update(dt) {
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
function draw() {
  ctx.fillStyle = "#1e1e2a";
  ctx.fillRect(0, 0, W, H);

  drawHUD();
}
function loop(timestamp) {
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);