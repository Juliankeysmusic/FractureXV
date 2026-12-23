const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const hud = {
  state: document.getElementById("stateLabel"),
  pieces: document.getElementById("piecesLabel"),
  contact: document.getElementById("contactLabel"),
  status: document.getElementById("statusLabel"),
};

const REQUIRED_CONTACT_SEC = 1.0;

class SoundEngine {
  constructor() {
    this.ctx = null;
  }
  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }
  playCue(kind) {
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === "whisper") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.35);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.37);
    } else if (kind === "scream") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.setValueAtTime(560, now + 0.06);
      osc.frequency.setValueAtTime(340, now + 0.12);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === "restored") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.2);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }
}

const sound = new SoundEngine();

const mazeWalls = [
  { x: 220, y: 0,   w: 24, h: 170 },
  { x: 220, y: 270, w: 24, h: 230 },
  { x: 420, y: 90,  w: 24, h: 190 },
  { x: 420, y: 380, w: 24, h: 120 },
  { x: 610, y: 0,   w: 24, h: 140 },
  { x: 610, y: 245, w: 24, h: 255 },
  { x: 244, y: 165, w: 120, h: 22 },
  { x: 444, y: 315, w: 115, h: 22 },
];

const game = {
  state: "ACTIVE_CHASE",
  walls: mazeWalls,
  runner: {
    x: 120,
    y: 250,
    radius: 14,
    speed: 210,
    lives: 3,
    invulnTimer: 0,
  },
  pieces: [
    { id: "P1", name: "Vigía de Óleo", x: 540, y: 120, radius: 22, state: "DORMANT_DRIFT", hasEyes: false, hasHands: false, contactTimer: 0, cueCooldown: 0, driftAngle: 0.4 },
    { id: "P2", name: "Cortador de Borde", x: 620, y: 360, radius: 22, state: "DORMANT_DRIFT", hasEyes: false, hasHands: false, contactTimer: 0, cueCooldown: 0, driftAngle: 2.1 },
    { id: "P3", name: "Acechador de Sombra", x: 420, y: 250, radius: 22, state: "DORMANT_DRIFT", hasEyes: false, hasHands: false, contactTimer: 0, cueCooldown: 0, driftAngle: 1.2 },
    { id: "P4", name: "Ensamblador de Cierre", x: 680, y: 210, radius: 22, state: "DORMANT_DRIFT", hasEyes: false, hasHands: false, contactTimer: 0, cueCooldown: 0, driftAngle: 4.0 },
  ],
};

function resolveCircleRectCollision(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));

  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= circle.radius * circle.radius) return false;

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const overlap = circle.radius - dist;
    circle.x += (dx / dist) * overlap;
    circle.y += (dy / dist) * overlap;
  } else {
    const leftPen = Math.abs(circle.x - rect.x);
    const rightPen = Math.abs(rect.x + rect.w - circle.x);
    const topPen = Math.abs(circle.y - rect.y);
    const bottomPen = Math.abs(rect.y + rect.h - circle.y);
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) circle.x = rect.x - circle.radius;
    else if (minPen === rightPen) circle.x = rect.x + rect.w + circle.radius;
    else if (minPen === topPen) circle.y = rect.y - circle.radius;
    else circle.y = rect.y + rect.h + circle.radius;
  }
  return true;
}

function applyMazeCollisions(circle, walls) {
  for (const wall of walls) {
    resolveCircleRectCollision(circle, wall);
  }
}

const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === "r" && (game.state === "END_VICTORY" || game.state === "END_DEFEAT")) {
    resetRound();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

function resetRound() {
  game.state = "ACTIVE_CHASE";
  game.runner.x = 120;
  game.runner.y = 250;
  game.runner.lives = 3;
  game.runner.invulnTimer = 0;

  const spawns = [
    [540, 120],
    [620, 360],
    [420, 250],
    [680, 210],
  ];
  game.pieces.forEach((p, idx) => {
    p.x = spawns[idx][0];
    p.y = spawns[idx][1];
    p.state = "DORMANT_DRIFT";
    p.hasEyes = false;
    p.hasHands = false;
    p.contactTimer = 0;
    p.cueCooldown = 0;
  });
}

function updateRunner(dt) {
  const r = game.runner;
  if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);

  let dx = 0;
  let dy = 0;
  if (keys["w"] || keys["arrowup"]) dy -= 1;
  if (keys["s"] || keys["arrowdown"]) dy += 1;
  if (keys["a"] || keys["arrowleft"]) dx -= 1;
  if (keys["d"] || keys["arrowright"]) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    const vx = (dx / len) * r.speed * dt;
    const vy = (dy / len) * r.speed * dt;

    r.x += vx;
    applyMazeCollisions(r, game.walls);
    r.y += vy;
    applyMazeCollisions(r, game.walls);
  }

  r.x = Math.max(r.radius, Math.min(canvas.width - r.radius, r.x));
  r.y = Math.max(r.radius, Math.min(canvas.height - r.radius, r.y));
}

function updatePieces(dt) {
  const r = game.runner;
  let maxActiveContact = 0;

  for (const p of game.pieces) {
    if (p.state === "RESTORED") continue;

    if (p.cueCooldown > 0) p.cueCooldown = Math.max(0, p.cueCooldown - dt);

    const dist = Math.hypot(r.x - p.x, r.y - p.y);
    const detectionRadius = 175;

    if (p.state === "DORMANT_DRIFT") {
      p.x += Math.cos(p.driftAngle) * 18 * dt;
      applyMazeCollisions(p, game.walls);
      p.y += Math.sin(p.driftAngle) * 18 * dt;
      applyMazeCollisions(p, game.walls);

      if (dist <= detectionRadius) {
        p.state = "MUTATED_HUNT";
        p.hasEyes = true;
        p.hasHands = p.id === "P3" || p.id === "P4";
        p.cueCooldown = 0.2;
        sound.playCue("scream");
      }
    } else if (p.state === "MUTATED_HUNT") {
      const angle = Math.atan2(r.y - p.y, r.x - p.x);
      const jitter = p.id === "P3" ? Math.sin(performance.now() * 0.025) * 0.65 : 0;
      const speed = p.id === "P3" ? 135 : 95;

      p.x += Math.cos(angle + jitter) * speed * dt;
      applyMazeCollisions(p, game.walls);
      p.y += Math.sin(angle + jitter) * speed * dt;
      applyMazeCollisions(p, game.walls);

      if (dist <= detectionRadius + 40 && p.cueCooldown <= 0) {
        p.cueCooldown = 2.8;
        sound.playCue(Math.random() < 0.5 ? "whisper" : "scream");
      }
    }

    p.x = Math.max(p.radius + 6, Math.min(canvas.width - p.radius - 6, p.x));
    p.y = Math.max(p.radius + 6, Math.min(canvas.height - p.radius - 6, p.y));

    const touching = dist <= r.radius + p.radius;
    if (touching) {
      p.contactTimer += dt;
      if (p.contactTimer > maxActiveContact) {
        maxActiveContact = p.contactTimer;
      }

      if (p.contactTimer >= REQUIRED_CONTACT_SEC) {
        p.state = "RESTORED";
        p.contactTimer = 0;
        sound.playCue("restored");
      }
    } else {
      if (p.contactTimer > 0 && p.contactTimer < REQUIRED_CONTACT_SEC) {
        p.contactTimer = 0;
      }

      if (p.hasHands && dist < r.radius + p.radius + 14 && r.invulnTimer <= 0) {
        r.lives -= 1;
        r.invulnTimer = 1.1;
        const pushAngle = Math.atan2(r.y - p.y, r.x - p.x);
        r.x += Math.cos(pushAngle) * 28;
        applyMazeCollisions(r, game.walls);
        r.y += Math.sin(pushAngle) * 28;
        applyMazeCollisions(r, game.walls);
      }
    }
  }

  hud.contact.textContent = `CONTACTO: ${maxActiveContact.toFixed(2)}s / ${REQUIRED_CONTACT_SEC.toFixed(2)}s`;
}

function checkEndConditions() {
  const remaining = game.pieces.filter((p) => p.state !== "RESTORED").length;
  hud.pieces.textContent = `PIEZAS RESTANTES: ${remaining}`;
  hud.status.textContent = `VIDAS: ${game.runner.lives}`;

  if (remaining === 0) {
    game.state = "END_VICTORY";
  } else if (game.runner.lives <= 0) {
    game.state = "END_DEFEAT";
  }
  hud.state.textContent = `ESTADO: ${game.state}`;
}

function drawMazeWalls(walls) {
  ctx.save();
  for (const w of walls) {
    ctx.fillStyle = "#24201c";
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.strokeStyle = "#5c5142";
    ctx.lineWidth = 2;
    ctx.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawMazeWalls(game.walls);

  for (const p of game.pieces) {
    if (p.state === "RESTORED") continue;

    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.state === "DORMANT_DRIFT" ? "#3b352c" : "#7a2723";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = p.state === "DORMANT_DRIFT" ? "#8c7d65" : "#f0c674";
    ctx.stroke();

    if (p.hasEyes) {
      ctx.fillStyle = "#fff8e7";
      ctx.beginPath();
      ctx.arc(-10, -14, 4, 0, Math.PI * 2);
      ctx.arc(10, -14, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (p.hasHands) {
      ctx.strokeStyle = "#e8c39e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.radius, 0);
      ctx.lineTo(p.radius + 10, -5);
      ctx.moveTo(-p.radius, 0);
      ctx.lineTo(-p.radius - 10, 5);
      ctx.stroke();
    }

    if (p.contactTimer > 0) {
      const ratio = Math.min(1, p.contactTimer / REQUIRED_CONTACT_SEC);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = "#7be0ad";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(game.runner.x, game.runner.y, game.runner.radius, 0, Math.PI * 2);
  ctx.fillStyle = game.runner.invulnTimer > 0 ? "#ff9f68" : "#6ec1e4";
  ctx.fill();

  if (game.state === "END_VICTORY" || game.state === "END_DEFEAT") {
    ctx.fillStyle = "rgba(8, 8, 12, 0.85)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#efe6d5";
    ctx.font = "22px monospace";
    ctx.textAlign = "center";
    const title = game.state === "END_VICTORY"
      ? "LIENZO RESTAURADO — VISTA DE REGISTRO"
      : "EQUIPO CAPTURADO — VISTA DE VIGILANCIA";
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 14);
    ctx.font = "14px monospace";
    ctx.fillText("Pulsa [R] para reiniciar la ronda", canvas.width / 2, canvas.height / 2 + 18);
  }
}

let lastTime = performance.now();
function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(0.05, Math.max(0, rawDt));

  if (game.state === "ACTIVE_CHASE") {
    updateRunner(dt);
    updatePieces(dt);
    checkEndConditions();
  }

  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);