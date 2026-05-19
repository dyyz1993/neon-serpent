/**
 * NEON SERPENT — 渲染器
 * Canvas 绘制：蛇、食物、障碍物、道具、粒子、特效
 */
(function() {
  var G = window.Game;

  function drawGrid(ctx) {
    var w = G.COLS * G.CELL;
    var h = G.ROWS * G.CELL;
    ctx.strokeStyle = 'rgba(57, 255, 20, 0.04)';
    ctx.lineWidth = 0.5;
    for (var x = 0; x <= G.COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * G.CELL, 0);
      ctx.lineTo(x * G.CELL, h);
      ctx.stroke();
    }
    for (var y = 0; y <= G.ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * G.CELL);
      ctx.lineTo(w, y * G.CELL);
      ctx.stroke();
    }
  }

  function drawObstacles(ctx) {
    var level = G.LEVELS[G.levelIndex];
    for (var i = 0; i < level.obstacles.length; i++) {
      var ob = level.obstacles[i];
      var px = ob.x * G.CELL;
      var py = ob.y * G.CELL;

      ctx.save();
      ctx.shadowColor = 'rgba(255, 60, 60, 0.4)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#3a1520';
      roundRect(ctx, px + 1, py + 1, G.CELL - 2, G.CELL - 2, 2);
      ctx.fill();

      // X pattern
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 60, 60, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 4, py + 4);
      ctx.lineTo(px + G.CELL - 4, py + G.CELL - 4);
      ctx.moveTo(px + G.CELL - 4, py + 4);
      ctx.lineTo(px + 4, py + G.CELL - 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFood(ctx) {
    if (!G.food) return;
    var fdef = G.FOOD_TYPES[G.food.type];
    var fx = G.food.x * G.CELL + G.CELL / 2;
    var fy = G.food.y * G.CELL + G.CELL / 2;
    var pulse = 0.8 + 0.2 * Math.sin(Date.now() * 0.005);
    var r = (G.CELL / 2 - 2) * pulse;

    ctx.save();
    ctx.shadowColor = fdef.glow;
    ctx.shadowBlur = 16 * pulse;
    ctx.fillStyle = fdef.color;

    if (fdef.shape === 'diamond') {
      ctx.translate(fx, fy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else if (fdef.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(fx, fy - r);
      ctx.lineTo(fx - r, fy + r * 0.7);
      ctx.lineTo(fx + r, fy + r * 0.7);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // highlight
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(fx - 2, fy - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPowerup(ctx) {
    if (!G.powerup) return;
    var pdef = G.POWERUP_TYPES[G.powerup.type];
    var px = G.powerup.x * G.CELL + G.CELL / 2;
    var py = G.powerup.y * G.CELL + G.CELL / 2;
    var pulse = 0.7 + 0.3 * Math.sin(Date.now() * 0.008);
    var flashAlpha = G.powerupTimer < 60 ? (0.4 + 0.6 * Math.abs(Math.sin(Date.now() * 0.02))) : 1;

    ctx.save();
    ctx.globalAlpha = flashAlpha;
    ctx.shadowColor = pdef.glow;
    ctx.shadowBlur = 20 * pulse;
    ctx.fillStyle = pdef.color;

    // Outer ring
    ctx.beginPath();
    ctx.arc(px, py, G.CELL / 2, 0, Math.PI * 2);
    ctx.fill();

    // Icon text
    ctx.shadowBlur = 0;
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0a0a0f';
    ctx.fillText(pdef.icon, px, py + 1);
    ctx.restore();
  }

  function drawSnake(ctx) {
    var len = G.snake.length;
    var isGhost = G.buffs.ghost.active;
    var hasShield = G.hasAnyShield();

    for (var i = len - 1; i >= 0; i--) {
      var seg = G.snake[i];
      var t = 1 - i / len;
      var px = seg.x * G.CELL;
      var py = seg.y * G.CELL;

      ctx.save();

      if (isGhost) ctx.globalAlpha = 0.55;
      if (hasShield) ctx.globalAlpha = Math.max(ctx.globalAlpha || 0, 0.7);

      if (i === 0) {
        // Shield aura
        if (G.buffs.infinite_shield.active) {
          ctx.shadowColor = '#ffdd00';
          ctx.shadowBlur = 18;
          ctx.fillStyle = 'rgba(255,221,0,0.15)';
          ctx.beginPath();
          ctx.arc(px + G.CELL / 2, py + G.CELL / 2, G.CELL / 2 + 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (G.buffs.shield.active) {
          ctx.shadowColor = '#4488ff';
          ctx.shadowBlur = 14;
          ctx.fillStyle = 'rgba(68,136,255,0.12)';
          ctx.beginPath();
          ctx.arc(px + G.CELL / 2, py + G.CELL / 2, G.CELL / 2 + 3, 0, Math.PI * 2);
          ctx.fill();
        }

        var headColor = G.buffs.infinite_shield.active ? '#ffdd00' : '#39ff14';
        ctx.shadowColor = headColor;
        ctx.shadowBlur = 14;
        ctx.fillStyle = headColor;
        roundRect(ctx, px + 1, py + 1, G.CELL - 2, G.CELL - 2, 4);
        ctx.fill();

        // Eyes
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0a0a0f';
        var eyeOff = 5, eyeR = 2.5;
        var dir = G.direction;
        if (dir === 'left' || dir === 'right') {
          var ex = dir === 'right' ? px + G.CELL - 6 : px + 6;
          ctx.beginPath(); ctx.arc(ex, py + eyeOff, eyeR, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(ex, py + G.CELL - eyeOff, eyeR, 0, Math.PI * 2); ctx.fill();
        } else {
          var ey = dir === 'down' ? py + G.CELL - 6 : py + 6;
          ctx.beginPath(); ctx.arc(px + eyeOff, ey, eyeR, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(px + G.CELL - eyeOff, ey, eyeR, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        var green = Math.round(180 + 75 * t);
        ctx.shadowColor = 'rgba(57,255,20,' + (0.3 * t) + ')';
        ctx.shadowBlur = 8 * t;
        if (isGhost) {
          ctx.fillStyle = 'rgba(191,90,242,' + (0.5 + 0.5 * t) + ')';
        } else {
          ctx.fillStyle = 'rgb(30,' + green + ',10)';
        }
        var inset = 1 + (1 - t) * 1.5;
        roundRect(ctx, px + inset, py + inset, G.CELL - inset * 2, G.CELL - inset * 2, 3);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawParticles(ctx) {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawLevelUpText(ctx) {
    if (G.state !== 'levelup') return;
    var level = G.LEVELS[G.levelIndex];
    var cx = G.COLS * G.CELL / 2;
    var cy = G.ROWS * G.CELL / 2;

    ctx.save();
    var alpha = 0.6 + 0.4 * Math.sin(Date.now() * 0.006);
    ctx.globalAlpha = alpha;
    ctx.font = '900 28px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd700';
    ctx.shadowColor = 'rgba(255,215,0,0.6)';
    ctx.shadowBlur = 20;
    ctx.fillText('LEVEL ' + (G.levelIndex + 1), cx, cy - 14);
    ctx.font = '400 14px "Share Tech Mono", monospace';
    ctx.fillStyle = '#e0e0e0';
    ctx.shadowBlur = 8;
    ctx.fillText(level.name, cx, cy + 16);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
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

  // ===== Main draw =====
  G.draw = function(ctx) {
    var w = G.COLS * G.CELL;
    var h = G.ROWS * G.CELL;
    ctx.clearRect(0, 0, w, h);
    drawGrid(ctx);
    drawObstacles(ctx);
    drawFood(ctx);
    drawPowerup(ctx);
    drawSnake(ctx);
    drawParticles(ctx);
    drawLevelUpText(ctx);
  };
})();
