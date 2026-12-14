"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

// ─────────────────────────────────────────────
//  Pisten-Flitzer – kleines Ski-Spiel auf Canvas
//  Steuerung: ← → lenken, ↓ in die Hocke (schneller), ↑ bremsen,
//  Leertaste: Start / Trick in der Luft, P / Esc: Pause
//  Handy: linke / rechte Bildschirmhälfte gedrückt halten, in der Luft tippen = Trick
// ─────────────────────────────────────────────

const PX_PER_METER = 20;
const START_LIVES = 3;

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function loadBest() {
  try {
    return Number(localStorage.getItem("ski-best")) || 0;
  } catch {
    return 0;
  }
}
function saveBest(v) {
  try {
    localStorage.setItem("ski-best", String(v));
  } catch {}
}

export default function SkiPage() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let W = 0,
      H = 0,
      raf = 0,
      last = performance.now();

    // ── Spielzustand ──
    const g = {
      state: "start", // start | play | pause | over
      best: loadBest(),
      newBest: false,
    };
    let player, objects, trail, particles, filled, bonus, lives, combo, popups;
    const input = { steer: 0, keyL: false, keyR: false, down: false, up: false, touch: 0 };

    function reset() {
      player = {
        x: 0,
        y: 0,
        angle: 0, // 0 = gerade runter, + = nach rechts
        speed: 0,
        air: 0, // Restzeit in der Luft
        airTotal: 0,
        spin: 0, // Trick-Rotation
        tricks: 0,
        crashed: 0, // Restzeit am Boden nach Sturz
        invincible: 0,
      };
      objects = [];
      trail = [];
      particles = [];
      popups = [];
      filled = new Set();
      bonus = 0;
      lives = START_LIVES;
      combo = 1;
      g.newBest = false;
    }
    reset();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    const meters = () => Math.max(0, Math.floor(player.y / PX_PER_METER));
    const score = () => meters() + bonus;
    const difficulty = () => Math.min(1, meters() / 2500);

    // ── Pisten-Objekte erzeugen ──
    // Die Welt ist in Kacheln aufgeteilt. Jede Kachel wird einmal gefüllt,
    // sobald sie in die Nähe des Bildschirms kommt – so ist die Piste
    // auch dann voll, wenn man weit zur Seite fährt.
    const CELL = 260;
    function fillCell(cx, cy) {
      const x0 = cx * CELL;
      const y0 = cy * CELL;
      if (y0 < 0) return;
      const d = Math.min(1, y0 / PX_PER_METER / 2500);
      const r = Math.random();

      // Tor (zwei Fahnen) – Kachel sonst leer
      if (r < 0.1 && y0 > 400) {
        const gap = 115 - d * 35;
        objects.push({ type: "gate", x: x0 + rand(70, CELL - 70), y: y0 + rand(40, CELL - 40), gap, color: Math.random() < 0.5 ? "#e11d48" : "#2563eb", done: false });
        return;
      }
      // Sprungschanze
      if (r < 0.17 && y0 > 400) {
        objects.push({ type: "ramp", x: x0 + rand(40, CELL - 40), y: y0 + rand(40, CELL - 40), used: false });
      }
      const count = Math.round(rand(0.6, 1.8) + d * 2.8);
      for (let i = 0; i < count; i++) {
        const x = x0 + Math.random() * CELL;
        const y = y0 + Math.random() * CELL;
        if (y < 650 && Math.abs(x) < 140) continue; // Startbereich frei halten
        const t = Math.random();
        if (t < 0.62) objects.push({ type: "tree", x, y, s: rand(0.8, 1.25) });
        else if (t < 0.82) objects.push({ type: "rock", x, y, s: rand(0.8, 1.3) });
        else objects.push({ type: "bump", x, y });
      }
    }
    function ensureWorld() {
      const p = player;
      const top = Math.floor((p.y - H * 0.3) / CELL);
      const bottom = Math.floor((p.y + H * 1.3) / CELL);
      const leftC = Math.floor((p.x - W / 2 - CELL) / CELL);
      const rightC = Math.floor((p.x + W / 2 + CELL) / CELL);
      for (let cy = top; cy <= bottom; cy++) {
        for (let cx = leftC; cx <= rightC; cx++) {
          const key = cx + "," + cy;
          if (!filled.has(key)) {
            filled.add(key);
            fillCell(cx, cy);
          }
        }
      }
    }

    function burst(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = rand(40, 200);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), color });
      }
    }

    function popup(text, color) {
      popups.push({ text, color, x: player.x, y: player.y - 30, life: 1.1 });
    }

    function crash() {
      player.crashed = 1.3;
      player.speed = 0;
      player.air = 0;
      player.spin = 0;
      combo = 1;
      lives -= 1;
      burst(player.x, player.y, 26, "#ffffff");
      popup("Autsch!", "#b91c1c");
    }

    function startGame() {
      reset();
      g.state = "play";
    }

    function gameOver() {
      g.state = "over";
      if (score() > g.best) {
        g.best = score();
        g.newBest = true;
        saveBest(g.best);
      }
    }

    function trick() {
      if (player.air > 0.15 && player.spin === 0) {
        player.spin = 0.0001;
      }
    }

    // ── Update ──
    function update(dt) {
      // Partikel & Popups laufen immer weiter
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
      }
      particles = particles.filter((p) => p.life > 0);
      for (const p of popups) {
        p.y -= 40 * dt;
        p.life -= dt;
      }
      popups = popups.filter((p) => p.life > 0);

      if (g.state !== "play") return;

      const p = player;
      const steer = (input.keyR ? 1 : 0) - (input.keyL ? 1 : 0) + input.touch;

      if (p.crashed > 0) {
        p.crashed -= dt;
        if (p.crashed <= 0) {
          if (lives <= 0) return gameOver();
          p.invincible = 2;
          p.angle = 0;
        }
        return;
      }
      if (p.invincible > 0) p.invincible -= dt;

      // Lenken (in der Luft nicht)
      if (p.air <= 0) {
        p.angle += Math.max(-1, Math.min(1, steer)) * 2.4 * dt;
        if (input.down) p.angle *= Math.pow(0.02, dt);
        p.angle = Math.max(-1.35, Math.min(1.35, p.angle));
      }

      // Tempo
      const base = 330 + difficulty() * 380;
      let target = base * Math.max(0, Math.cos(p.angle));
      if (Math.abs(p.angle) > 1.2) target = 0;
      if (input.down) target *= 1.25;
      if (input.up) target *= 0.35;
      if (p.air > 0) target = p.speed;
      p.speed += (target - p.speed) * Math.min(1, dt * 1.6);

      p.x += Math.sin(p.angle) * p.speed * dt;
      p.y += Math.cos(p.angle) * p.speed * dt;

      // Sprung & Trick
      if (p.air > 0) {
        p.air -= dt;
        if (p.spin > 0) {
          p.spin += dt * 11;
          if (p.spin >= Math.PI * 2) {
            p.spin = 0;
            p.tricks += 1;
            bonus += 150;
            popup("Trick! +150", "#7c3aed");
          }
        }
        if (p.air <= 0) {
          if (p.spin > 0) {
            // halb gedreht gelandet = Sturz
            p.spin = 0;
            crash();
            return;
          }
          bonus += 50;
          popup("Landung +50", "#0f766e");
          burst(p.x, p.y, 10, "#ffffff");
        }
      }

      // Spur
      if (p.air <= 0 && p.speed > 20) {
        trail.push({ x: p.x, y: p.y, a: p.angle });
        if (trail.length > 260) trail.shift();
      } else if (p.air > 0) {
        trail.push(null);
      }

      // Neue Kacheln füllen, Objekte weit hinter dem Spieler löschen
      ensureWorld();
      const camTop = p.y - H * 0.3 - 120;
      objects = objects.filter((o) => o.y > camTop);

      // Kollisionen
      for (const o of objects) {
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        if (o.type === "gate") {
          if (!o.done && p.y >= o.y) {
            o.done = true;
            if (Math.abs(dx) < o.gap / 2) {
              const pts = 50 * combo;
              bonus += pts;
              popup(combo > 1 ? `Tor x${combo} +${pts}` : `Tor +${pts}`, o.color);
              combo = Math.min(combo + 1, 8);
            } else {
              combo = 1;
            }
          }
          continue;
        }
        if (o.type === "ramp") {
          if (!o.used && p.air <= 0 && Math.abs(dx) < 28 && dy > -14 && dy < 14) {
            o.used = true;
            p.airTotal = 0.75 + p.speed / 900;
            p.air = p.airTotal;
            popup("Hopp!", "#0369a1");
          }
          continue;
        }
        if (p.air > 0 || p.invincible > 0) continue;
        if (o.type === "bump") {
          if (Math.abs(dx) < 14 && Math.abs(dy) < 6) p.speed *= 0.97;
          continue;
        }
        const r = o.type === "tree" ? 13 * o.s : 12 * o.s;
        if (dx * dx + dy * dy < (r + 7) * (r + 7)) {
          crash();
          return;
        }
      }
    }

    // ── Zeichnen ──
    function drawTree(x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = "rgba(30,41,59,0.12)";
      ctx.beginPath();
      ctx.ellipse(6, 2, 18, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7c4a1e";
      ctx.fillRect(-3, -8, 6, 10);
      const layers = [
        [-8, 22, 20],
        [-22, 18, 18],
        [-35, 13, 16],
      ];
      for (const [ly, w, h] of layers) {
        ctx.fillStyle = "#166534";
        ctx.beginPath();
        ctx.moveTo(0, ly - h);
        ctx.lineTo(w, ly);
        ctx.lineTo(-w, ly);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.moveTo(0, ly - h);
        ctx.lineTo(w * 0.35, ly - h * 0.6);
        ctx.lineTo(-w * 0.35, ly - h * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawRock(x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = "rgba(30,41,59,0.12)";
      ctx.beginPath();
      ctx.ellipse(4, 3, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#64748b";
      ctx.beginPath();
      ctx.moveTo(-14, 2);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-2, -13);
      ctx.lineTo(9, -10);
      ctx.lineTo(14, 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(-9, -8);
      ctx.lineTo(-2, -12);
      ctx.lineTo(4, -9);
      ctx.lineTo(-3, -5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-6, -13, 10, 3);
      ctx.restore();
    }

    function drawBump(x, y) {
      ctx.fillStyle = "rgba(148,163,184,0.35)";
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 3, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(x, y, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawRamp(x, y) {
      ctx.fillStyle = "rgba(30,41,59,0.15)";
      ctx.fillRect(x - 26, y + 2, 52, 6);
      ctx.fillStyle = "#bae6fd";
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 16);
      ctx.lineTo(x + 24, y - 16);
      ctx.lineTo(x + 28, y + 4);
      ctx.lineTo(x - 28, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      for (let i = -18; i <= 18; i += 12) {
        ctx.beginPath();
        ctx.moveTo(x + i, y - 13);
        ctx.lineTo(x + i + 3, y + 1);
        ctx.stroke();
      }
    }

    function drawFlag(x, y, color, dir) {
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.lineTo(x, y - 30);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - 30);
      ctx.lineTo(x + 16 * dir, y - 24);
      ctx.lineTo(x, y - 18);
      ctx.closePath();
      ctx.fill();
    }

    function drawGate(o) {
      drawFlag(o.x - o.gap / 2, o.y, o.color, -1);
      drawFlag(o.x + o.gap / 2, o.y, o.color, 1);
      if (!o.done) {
        ctx.strokeStyle = o.color + "55";
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x - o.gap / 2, o.y);
        ctx.lineTo(o.x + o.gap / 2, o.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function drawSkier() {
      const p = player;
      const lift = p.air > 0 ? Math.sin(Math.PI * (1 - p.air / p.airTotal)) * 38 : 0;

      // Schatten
      ctx.fillStyle = "rgba(30,41,59,0.18)";
      ctx.beginPath();
      ctx.ellipse(p.x + lift * 0.3, p.y + 4, 11 - lift * 0.08, 5 - lift * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.invincible > 0 && Math.floor(p.invincible * 10) % 2 === 0) return;

      ctx.save();
      ctx.translate(p.x, p.y - lift);

      if (p.crashed > 0) {
        // gestürzt
        ctx.rotate(1.3);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-14, -2, 30, 3);
        ctx.rotate(-2.2);
        ctx.fillRect(-14, -2, 30, 3);
        ctx.rotate(0.9);
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.ellipse(0, -2, 11, 7, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fcd34d";
        ctx.beginPath();
        ctx.arc(10, -6, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      ctx.rotate(-p.angle + p.spin);
      // Ski
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-6, -12, 3, 28);
      ctx.fillRect(3, -12, 3, 28);
      // Stöcke
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-13, -16);
      ctx.moveTo(9, -4);
      ctx.lineTo(13, -16);
      ctx.stroke();
      // Körper
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.ellipse(0, -2, 9, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Kopf mit Helm
      ctx.fillStyle = "#1d4ed8";
      ctx.beginPath();
      ctx.arc(0, 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(-4, 6, 8, 2);
      ctx.restore();
    }

    function heart(x, y, full) {
      ctx.fillStyle = full ? "#e11d48" : "rgba(148,163,184,0.5)";
      ctx.beginPath();
      ctx.moveTo(x, y + 5);
      ctx.bezierCurveTo(x - 9, y - 2, x - 5, y - 9, x, y - 4);
      ctx.bezierCurveTo(x + 5, y - 9, x + 9, y - 2, x, y + 5);
      ctx.fill();
    }

    function panel(lines, sub) {
      ctx.fillStyle = "rgba(15,23,42,0.55)";
      ctx.fillRect(0, 0, W, H);
      const bw = Math.min(380, W - 32);
      const bh = 70 + lines.length * 30 + (sub ? 30 : 0);
      const bx = (W - bw) / 2;
      const by = (H - bh) / 2;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 16);
      ctx.fill();
      ctx.textAlign = "center";
      let y = by + 44;
      lines.forEach((l, i) => {
        ctx.fillStyle = i === 0 ? "#0f172a" : "#334155";
        ctx.font = i === 0 ? "bold 26px system-ui, sans-serif" : "15px system-ui, sans-serif";
        ctx.fillText(l, W / 2, y);
        y += i === 0 ? 36 : 26;
      });
      if (sub) {
        ctx.fillStyle = "#2563eb";
        ctx.font = "bold 16px system-ui, sans-serif";
        ctx.fillText(sub, W / 2, y + 10);
      }
      ctx.textAlign = "left";
    }

    function draw() {
      const p = player;
      const camX = p.x - W / 2;
      const camY = p.y - H * 0.3;

      // Schnee
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#f8fbff");
      grad.addColorStop(1, "#e6eef8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.translate(-camX, -camY);

      // Spur
      ctx.strokeStyle = "rgba(148,163,184,0.45)";
      ctx.lineWidth = 2;
      for (const off of [-4, 4]) {
        ctx.beginPath();
        let started = false;
        for (const t of trail) {
          if (!t) {
            started = false;
            continue;
          }
          const ox = Math.cos(t.a) * off;
          const oy = -Math.sin(t.a) * off;
          if (!started) {
            ctx.moveTo(t.x + ox, t.y + oy);
            started = true;
          } else ctx.lineTo(t.x + ox, t.y + oy);
        }
        ctx.stroke();
      }

      // flache Objekte zuerst
      for (const o of objects) {
        if (o.type === "bump") drawBump(o.x, o.y);
        else if (o.type === "ramp") drawRamp(o.x, o.y);
      }
      // hohe Objekte nach Tiefe sortiert, Skifahrer dazwischen
      const tall = objects.filter((o) => o.type === "tree" || o.type === "rock" || o.type === "gate");
      tall.sort((a, b) => a.y - b.y);
      let skierDrawn = false;
      for (const o of tall) {
        if (!skierDrawn && o.y > p.y) {
          drawSkier();
          skierDrawn = true;
        }
        if (o.type === "tree") drawTree(o.x, o.y, o.s);
        else if (o.type === "rock") drawRock(o.x, o.y, o.s);
        else drawGate(o);
      }
      if (!skierDrawn) drawSkier();

      // Partikel
      for (const q of particles) {
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Popups
      ctx.textAlign = "center";
      ctx.font = "bold 16px system-ui, sans-serif";
      for (const q of popups) {
        ctx.globalAlpha = Math.min(1, q.life * 1.5);
        ctx.fillStyle = q.color;
        ctx.fillText(q.text, q.x, q.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "left";
      ctx.restore();

      // HUD
      if (g.state !== "start") {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.roundRect(12, 12, 170, 78, 12);
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 20px system-ui, sans-serif";
        ctx.fillText(`${score()} Punkte`, 24, 38);
        ctx.font = "13px system-ui, sans-serif";
        ctx.fillStyle = "#475569";
        ctx.fillText(`${meters()} m  ·  ${Math.round(p.speed * 0.2)} km/h`, 24, 58);
        ctx.fillText(combo > 1 ? `Tor-Combo x${combo}` : `Rekord: ${g.best}`, 24, 77);
        for (let i = 0; i < START_LIVES; i++) heart(W - 24 - i * 24, 30, i < lives);
      }

      if (g.state === "start") {
        panel(
          ["⛷️ Pisten-Flitzer", "← → lenken · ↓ Hocke · ↑ bremsen", "Durch Tore fahren = Bonus (Combo!)", "Schanze + Leertaste = Trick", "Handy: Bildschirmhälften halten"],
          "Tippen oder Leertaste zum Starten"
        );
      } else if (g.state === "pause") {
        panel(["Pause", "P oder Esc zum Weiterfahren"], "Tippen zum Weiterfahren");
      } else if (g.state === "over") {
        panel(
          ["Game Over", `${score()} Punkte · ${meters()} m`, g.newBest ? "🏆 Neuer Rekord!" : `Rekord: ${g.best}`, `Tricks: ${player.tricks}`],
          "Tippen oder Leertaste für Neustart"
        );
      }
    }

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    // ── Eingabe ──
    function onKey(e, down) {
      const k = e.key;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k)) e.preventDefault();
      if (k === "ArrowLeft" || k === "a" || k === "A") input.keyL = down;
      else if (k === "ArrowRight" || k === "d" || k === "D") input.keyR = down;
      else if (k === "ArrowDown" || k === "s" || k === "S") input.down = down;
      else if (k === "ArrowUp" || k === "w" || k === "W") input.up = down;
      if (!down) return;
      if (k === " " || k === "Enter") {
        if (g.state === "start" || g.state === "over") startGame();
        else if (g.state === "pause") g.state = "play";
        else trick();
      }
      if ((k === "p" || k === "P" || k === "Escape") && (g.state === "play" || g.state === "pause")) {
        g.state = g.state === "play" ? "pause" : "play";
      }
    }
    const kd = (e) => onKey(e, true);
    const ku = (e) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const pointers = new Map();
    function updateTouch() {
      let s = 0;
      for (const x of pointers.values()) s += x < W / 2 ? -1 : 1;
      input.touch = Math.max(-1, Math.min(1, s));
    }
    function pd(e) {
      e.preventDefault();
      if (g.state === "start" || g.state === "over") return startGame();
      if (g.state === "pause") {
        g.state = "play";
        return;
      }
      if (player.air > 0) trick();
      pointers.set(e.pointerId, e.clientX - canvas.getBoundingClientRect().left);
      updateTouch();
    }
    function pm(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, e.clientX - canvas.getBoundingClientRect().left);
      updateTouch();
    }
    function pu(e) {
      pointers.delete(e.pointerId);
      updateTouch();
    }
    canvas.addEventListener("pointerdown", pd);
    canvas.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    window.addEventListener("pointercancel", pu);

    function onVis() {
      if (document.hidden && g.state === "play") g.state = "pause";
    }
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      canvas.removeEventListener("pointerdown", pd);
      canvas.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pu);
      window.removeEventListener("pointercancel", pu);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <div className="ski-wrap">
      <canvas ref={canvasRef} className="ski-canvas" />
      <Link href="/" className="ski-back">
        ← Zurück zur Umfrage
      </Link>
    </div>
  );
}
