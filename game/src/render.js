// Ember Strikers — canvas renderer. Reads match state and draws one frame:
// night stadium, striped pitch, goals with nets, numbered players, the
// scoreboard and the title / goal / full-time screens. Nothing here feeds
// back into the simulation. Crowd dots come from a fixed seed, so the
// picture is the same every run.
import * as C from './config.js';
import { mulberry32 } from './random.js';

const CROWD_COLORS = ['#f5d76e', '#e8e8e8', '#7fb3d5', '#f1948a', '#82e0aa', '#f0a35e', '#a569bd'];

function buildCrowd() {
  const rng = mulberry32(20261207);
  const dots = [];
  const strips = [
    { x0: 0, y0: 0, x1: 1280, y1: 88 }, // top, behind the scoreboard
    { x0: 0, y0: 96, x1: 72, y1: 624 }, // left stand
    { x0: 1208, y0: 96, x1: 1280, y1: 624 }, // right stand
    { x0: 0, y0: 632, x1: 1280, y1: 720 }, // bottom stand
  ];
  for (const s of strips) {
    const count = Math.round(((s.x1 - s.x0) * (s.y1 - s.y0)) / 260);
    for (let i = 0; i < count; i++) {
      dots.push({
        x: s.x0 + rng() * (s.x1 - s.x0),
        y: s.y0 + rng() * (s.y1 - s.y0),
        r: 1.6 + rng() * 2.2,
        color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      });
    }
  }
  return dots;
}

function fmtClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd();

  function drawStadium() {
    const g = ctx.createLinearGradient(0, 0, 0, C.VIEW_H);
    g.addColorStop(0, '#0a0f22');
    g.addColorStop(0.5, '#0d1530');
    g.addColorStop(1, '#080d1d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    // Floodlight glow over the pitch.
    const glow = ctx.createRadialGradient(640, 360, 80, 640, 360, 720);
    glow.addColorStop(0, 'rgba(190, 220, 255, 0.10)');
    glow.addColorStop(1, 'rgba(190, 220, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    for (const d of crowd) {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#237a37' : '#1e6c31';
      ctx.fillRect(
        C.FIELD.x + (C.FIELD.w / stripes) * i,
        C.FIELD.y,
        C.FIELD.w / stripes + 1,
        C.FIELD.h,
      );
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2;
    ctx.strokeRect(C.FIELD.x, C.FIELD.y, C.FIELD.w, C.FIELD.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(C.FIELD_CX, C.FIELD.y);
    ctx.lineTo(C.FIELD_CX, C.FIELD_BOTTOM);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C.FIELD_CX, C.FIELD_CY, 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(C.FIELD_CX, C.FIELD_CY, 3, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal boxes, spots, arcs, corner arcs.
    for (const side of [1, -1]) {
      const gx = side === 1 ? C.FIELD.x : C.FIELD_RIGHT;
      const dir = side === 1 ? 1 : -1;
      const cy = C.FIELD_CY;
      ctx.strokeRect(
        side === 1 ? gx : gx - 120,
        cy - 160,
        120,
        320,
      );
      ctx.strokeRect(side === 1 ? gx : gx - 55, cy - 100, 55, 200);
      ctx.beginPath();
      ctx.arc(gx + dir * 95, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      // Penalty arc, only the part outside the box.
      ctx.beginPath();
      ctx.arc(gx + dir * 95, cy, 85, side === 1 ? -0.9 : Math.PI - 0.9, side === 1 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    for (const [cx, cy] of [
      [C.FIELD.x, C.FIELD.y],
      [C.FIELD_RIGHT, C.FIELD.y],
      [C.FIELD.x, C.FIELD_BOTTOM],
      [C.FIELD_RIGHT, C.FIELD_BOTTOM],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [1, -1]) {
      const gx = side === 1 ? C.FIELD.x : C.FIELD_RIGHT;
      const outward = side === 1 ? -1 : 1;
      const top = C.FIELD_CY - C.GOAL_HALF;
      // Net box behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(
        side === 1 ? gx - C.GOAL_DEPTH : gx,
        top,
        C.GOAL_DEPTH,
        C.GOAL_MOUTH,
      );
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const x = gx + outward * (C.GOAL_DEPTH / 5) * i;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + C.GOAL_MOUTH);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i++) {
        const y = top + (C.GOAL_MOUTH / 6) * i;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + outward * C.GOAL_DEPTH, y);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, top, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx, top + C.GOAL_MOUTH, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, top + C.GOAL_MOUTH);
      ctx.stroke();
    }
  }

  function drawBall(state) {
    const b = state.ball;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, C.BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Spinning black patches.
    ctx.fillStyle = '#222222';
    for (let i = 0; i < 5; i++) {
      const a = b.angle + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayers(state) {
    for (const p of state.players) {
      const team = C.TEAMS[p.team];
      const color = p.role === 'GK' ? team.gkColor : team.color;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 9, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, C.PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.facing.x * (C.PLAYER_R + 4), p.y + p.facing.y * (C.PLAYER_R + 4));
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), p.x, p.y + 0.5);
      // The controlled player wears a gold ring and a name tag.
      if (p.controlled) {
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, C.PLAYER_R + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillStyle = '#ffd700';
        ctx.fillText(p.name + (p.captain ? ' (C)' : ''), p.x, p.y - C.PLAYER_R - 12);
      }
    }
  }

  function drawAim(state, ui) {
    if (state.phase !== 'play' || !ui.mouse || !ui.mouse.inside) return;
    const m = ui.mouse;
    ctx.strokeStyle = 'rgba(255,215,0,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(m.x - 13, m.y);
    ctx.lineTo(m.x - 5, m.y);
    ctx.moveTo(m.x + 5, m.y);
    ctx.lineTo(m.x + 13, m.y);
    ctx.moveTo(m.x, m.y - 13);
    ctx.lineTo(m.x, m.y - 5);
    ctx.moveTo(m.x, m.y + 5);
    ctx.lineTo(m.x, m.y + 13);
    ctx.stroke();
    // A faint guide from the ball while our player has it.
    const b = state.ball;
    if (b.owner && b.owner.team === 'ember') {
      ctx.strokeStyle = 'rgba(255,215,0,0.35)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawScoreboard(state) {
    const panelW = 560;
    const x0 = (C.VIEW_W - panelW) / 2;
    ctx.fillStyle = 'rgba(6,10,24,0.78)';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0, 10, panelW, 66, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ff7a45';
    ctx.fillText('EMBER STRIKERS', x0 + 118, 30);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillText('TIDE ROVERS', x0 + panelW - 118, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${state.score.ember} — ${state.score.tide}`, x0 + panelW / 2, 30);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = state.timeLeft <= 10 && state.phase === 'play' ? '#ff5252' : '#e8ecf4';
    ctx.fillText(fmtClock(state.timeLeft), x0 + panelW / 2, 58);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#9aa7bd';
    ctx.fillText('SOLAR CUP FINAL  ·  5-A-SIDE  ·  2:00', x0 + 118, 58);
    ctx.fillText(state.phase === 'play' ? 'LIVE' : state.phase.toUpperCase(), x0 + panelW - 118, 58);
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(4,8,20,0.82)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || '#ffd700';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, C.VIEW_W / 2, 170);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#e8ecf4';
    lines.forEach((line, i) => {
      ctx.fillText(line, C.VIEW_W / 2, 250 + i * 34);
    });
  }

  function drawTitle(state, ui) {
    overlay('EMBER STRIKERS', ['SOLAR CUP FINAL  ·  5 lawan 5  ·  2 menit'], '#ffd700');
    // Line-ups, two columns.
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ff7a45';
    ctx.fillText('EMBER STRIKERS', 330, 330);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillText('TIDE ROVERS', 760, 330);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#e8ecf4';
    C.EMBER.players.forEach((p, i) => {
      ctx.fillText(`${p.number}  ${p.name}${p.captain ? ' (C)' : ''} — ${p.role}`, 330, 360 + i * 26);
    });
    C.TIDE.players.forEach((p, i) => {
      ctx.fillText(`${p.number}  ${p.name} — ${p.role}`, 760, 360 + i * 26);
    });
    ctx.textAlign = 'center';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#9aa7bd';
    const controls = [
      'Gerak: WASD / panah      Aim: mouse      Tembak: klik kiri / Spasi',
      'Oper: X / klik kanan      Sprint: Shift      Jeda: P      Ulang: R      Suara: M',
      'Cincin emas = pemain yang kamu kendalikan — kendali pindah otomatis ke pemain Ember terdekat bola.',
    ];
    controls.forEach((line, i) => ctx.fillText(line, C.VIEW_W / 2, 520 + i * 26));
    if (Math.floor((ui.now || 0) / 500) % 2 === 0) {
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = '#ffd700';
      ctx.fillText('TEKAN ENTER UNTUK KICK-OFF', C.VIEW_W / 2, 620);
    }
  }

  function drawGoal(state) {
    drawConfetti(state);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('GOAL!', C.VIEW_W / 2, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    const s = state.scorer;
    ctx.fillText(
      s ? `${s.name} #${s.number} — ${C.TEAMS[s.team].name}` : 'Gol!',
      C.VIEW_W / 2,
      350,
    );
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(
      `${C.EMBER.short} ${state.score.ember} — ${state.score.tide} ${C.TIDE.short}`,
      C.VIEW_W / 2,
      420,
    );
  }

  function drawFulltime(state) {
    const lines = [
      state.score.ember > state.score.tide
        ? 'Ember Strikers lift the Solar Cup!'
        : state.score.tide > state.score.ember
          ? 'Tide Rovers lift the Solar Cup!'
          : 'Dead level after two minutes — honours shared.',
      '',
      `Skor akhir:  Ember ${state.score.ember} — ${state.score.tide} Tide`,
      '',
      `Tembakan   Ember ${state.stats.ember.shots}  ·  Tide ${state.stats.tide.shots}`,
      `Penyelamatan   Ember ${state.stats.ember.saves}  ·  Tide ${state.stats.tide.saves}`,
      `Sentuhan   Ember ${state.stats.ember.touches}  ·  Tide ${state.stats.tide.touches}`,
      '',
      'Tekan R untuk main lagi.',
    ];
    overlay('FULL TIME', lines, '#ffd700');
  }

  function render(state, ui) {
    drawStadium();
    drawPitch();
    drawGoals();
    drawBall(state);
    drawPlayers(state);
    drawAim(state, ui);
    drawScoreboard(state);
    if (state.phase === 'goal') drawGoal(state);
    if (state.phase === 'title') drawTitle(state, ui);
    if (state.phase === 'fulltime') drawFulltime(state);
    if (state.phase === 'countdown') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 110px system-ui, sans-serif';
      ctx.fillText(String(Math.max(1, Math.ceil(state.countdownT))), C.VIEW_W / 2, 300);
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = '#ffd700';
      ctx.fillText('SIAP-SIAP…', C.VIEW_W / 2, 400);
    }
    if (state.paused && state.phase === 'play') {
      ctx.fillStyle = 'rgba(4,8,20,0.6)';
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 48px system-ui, sans-serif';
      ctx.fillText('JEDA', C.VIEW_W / 2, 340);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Tekan P untuk lanjut', C.VIEW_W / 2, 400);
    }
    if (state.shootDeniedT > 0 && state.phase === 'play') {
      ctx.textAlign = 'center';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = '#ffd700';
      ctx.fillText('Pelan dulu untuk menembak!', state.ball.x, state.ball.y - 30);
    }
    if (ui.muted) {
      ctx.textAlign = 'left';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = '#9aa7bd';
      ctx.fillText('Suara: mati (M)', 14, C.VIEW_H - 14);
    }
  }

  return { render };
}
