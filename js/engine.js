/**
 * NEON SERPENT — 游戏引擎
 * 碰撞检测、食物/道具生成、道具效果、关卡推进
 */
(function() {
  var G = window.Game;

  // ===== 道具效果状态 =====
  G.buffs = {
    shield: { active: false, expires: 0, hits: 0 },
    infinite_shield: { active: false, expires: 0 },
    ghost: { active: false, expires: 0 },
    double_score: { active: false, expires: 0 },
    slow: { active: false, expires: 0 },
  };

  // ===== 关卡/得分状态 =====
  G.levelIndex = 0;
  G.score = 0;
  G.bestScore = G.loadBest ? G.loadBest() : 0;
  G.foodEaten = 0;         // 当前关卡已吃食物数
  G.food = null;           // { x, y, type }
  G.powerup = null;        // { x, y, type } or null
  G.powerupTimer = 0;      // 道具在场上存在的倒计时
  G.snake = [];
  G.direction = 'right';
  G.nextDirection = 'right';
  G.speed = G.INITIAL_SPEED;
  G.state = 'idle';        // idle | playing | paused | dead | levelup

  // ===== 粒子 =====
  G.particles = [];

  function spawnParticles(px, py, color, count) {
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var spd = 1 + Math.random() * 3;
      G.particles.push({
        x: px, y: py,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 1,
        maxLife: 0.6 + Math.random() * 0.4,
        color: color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function updateParticles(dt) {
    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt / p.maxLife;
      if (p.life <= 0) G.particles.splice(i, 1);
    }
  }

  // ===== 占位集合（用于生成食物/道具时排除） =====
  function getOccupiedSet() {
    var s = {};
    for (var i = 0; i < G.snake.length; i++) {
      s[G.snake[i].x + ',' + G.snake[i].y] = true;
    }
    var level = G.LEVELS[G.levelIndex];
    for (var j = 0; j < level.obstacles.length; j++) {
      s[level.obstacles[j].x + ',' + level.obstacles[j].y] = true;
    }
    if (G.food) s[G.food.x + ',' + G.food.y] = true;
    if (G.powerup) s[G.powerup.x + ',' + G.powerup.y] = true;
    return s;
  }

  function randomFreeCell() {
    var occ = getOccupiedSet();
    var free = [];
    for (var x = 0; x < G.COLS; x++) {
      for (var y = 0; y < G.ROWS; y++) {
        if (!occ[x + ',' + y]) free.push({ x: x, y: y });
      }
    }
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)];
  }

  // ===== 食物生成（加权随机类型） =====
  function pickFoodType() {
    var types = Object.keys(G.FOOD_TYPES);
    var totalWeight = 0;
    for (var i = 0; i < types.length; i++) {
      totalWeight += G.FOOD_TYPES[types[i]].weight;
    }
    var r = Math.random() * totalWeight;
    var acc = 0;
    for (var j = 0; j < types.length; j++) {
      acc += G.FOOD_TYPES[types[j]].weight;
      if (r <= acc) return types[j];
    }
    return types[0];
  }

  function placeFood() {
    var cell = randomFreeCell();
    if (!cell) {
      G.state = 'dead';
      if (typeof G.onDie === 'function') G.onDie();
      return;
    }
    G.food = { x: cell.x, y: cell.y, type: pickFoodType() };
  }

  // ===== 道具生成 =====
  function maybeSpawnPowerup() {
    if (G.powerup) return;
    var level = G.LEVELS[G.levelIndex];
    if (Math.random() > level.powerupChance) return;
    var cell = randomFreeCell();
    if (!cell) return;
    var keys = Object.keys(G.POWERUP_TYPES);
    var type = keys[Math.floor(Math.random() * keys.length)];
    G.powerup = { x: cell.x, y: cell.y, type: type };
    G.powerupTimer = 300; // ~5 seconds at 60fps
  }

  // ===== 道具激活 =====
  function activatePowerup(type) {
    var def = G.POWERUP_TYPES[type];
    var now = Date.now();

    if (type === 'shrink') {
      // 立即效果：缩短蛇身
      for (var i = 0; i < 3 && G.snake.length > 3; i++) {
        var tail = G.snake.pop();
        spawnParticles(
          tail.x * G.CELL + G.CELL / 2,
          tail.y * G.CELL + G.CELL / 2,
          def.particleColor, 4
        );
      }
      return;
    }

    if (type === 'slow') {
      G.buffs.slow.active = true;
      G.buffs.slow.expires = now + def.duration;
      return;
    }

    if (type === 'shield') {
      G.buffs.shield.active = true;
      G.buffs.shield.expires = now + def.duration;
      G.buffs.shield.hits = 1;
      return;
    }

    if (type === 'infinite_shield') {
      G.buffs.infinite_shield.active = true;
      G.buffs.infinite_shield.expires = now + def.duration;
      return;
    }

    // ghost, double_score
    G.buffs[type].active = true;
    G.buffs[type].expires = now + def.duration;
  }

  function updateBuffs() {
    var now = Date.now();
    for (var key in G.buffs) {
      var b = G.buffs[key];
      if (b.active && b.expires > 0 && now >= b.expires) {
        b.active = false;
      }
    }
  }

  function hasAnyShield() {
    return G.buffs.shield.active || G.buffs.infinite_shield.active;
  }

  // ===== 获取当前速度（考虑buff） =====
  function getEffectiveSpeed() {
    var base = G.speed;
    if (G.buffs.slow.active) return Math.min(base + 40, 180);
    return base;
  }

  // ===== 重置游戏 =====
  function resetGame() {
    var midX = Math.floor(G.COLS / 2);
    var midY = Math.floor(G.ROWS / 2);
    G.snake = [
      { x: midX, y: midY },
      { x: midX - 1, y: midY },
      { x: midX - 2, y: midY },
    ];
    G.direction = 'right';
    G.nextDirection = 'right';
    G.score = 0;
    G.levelIndex = 0;
    G.foodEaten = 0;
    G.speed = G.LEVELS[0].speed;
    G.particles = [];
    G.food = null;
    G.powerup = null;
    G.powerupTimer = 0;
    for (var k in G.buffs) {
      G.buffs[k].active = false;
      G.buffs[k].expires = 0;
    }
    placeFood();
  }

  // ===== 核心 tick =====
  function tick() {
    G.direction = G.nextDirection;
    var head = G.snake[0];
    var d = G.DELTA[G.direction];
    var nx = head.x + d.x;
    var ny = head.y + d.y;

    // Ghost mode: wrap around walls
    if (G.buffs.ghost.active) {
      if (nx < 0) nx = G.COLS - 1;
      else if (nx >= G.COLS) nx = 0;
      if (ny < 0) ny = G.ROWS - 1;
      else if (ny >= G.ROWS) ny = 0;
    }

    var newHead = { x: nx, y: ny };

    // Wall collision
    if (!G.buffs.ghost.active) {
      if (nx < 0 || nx >= G.COLS || ny < 0 || ny >= G.ROWS) {
        if (hasAnyShield()) {
          consumeShield();
          // bounce back — don't move this tick
          return;
        }
        die();
        return;
      }
    }

    // Obstacle collision
    var level = G.LEVELS[G.levelIndex];
    for (var oi = 0; oi < level.obstacles.length; oi++) {
      if (level.obstacles[oi].x === nx && level.obstacles[oi].y === ny) {
        if (G.buffs.ghost.active) continue;
        if (hasAnyShield()) {
          consumeShield();
          return;
        }
        die();
        return;
      }
    }

    // Self collision
    var skipSelf = G.buffs.ghost.active;
    if (!skipSelf) {
      for (var si = 0; si < G.snake.length; si++) {
        if (G.snake[si].x === nx && G.snake[si].y === ny) {
          if (hasAnyShield()) {
            consumeShield();
            return;
          }
          die();
          return;
        }
      }
    }

    G.snake.unshift(newHead);
    var ate = false;

    // Check food
    if (G.food && nx === G.food.x && ny === G.food.y) {
      var fdef = G.FOOD_TYPES[G.food.type];
      var pts = fdef.score;
      if (G.buffs.double_score.active) pts *= 2;
      G.score += pts;
      G.foodEaten++;

      var fx = G.food.x * G.CELL + G.CELL / 2;
      var fy = G.food.y * G.CELL + G.CELL / 2;
      spawnParticles(fx, fy, fdef.particleColor, 12);
      spawnParticles(fx, fy, '#39ff14', 6);

      // Growth
      if (fdef.growth === 0) {
        G.snake.pop(); // no growth
      }
      // growth > 0: already unshifted, don't pop

      // Speed boost from chili
      if (fdef.effect === 'speed_boost') {
        G.speed = Math.max(G.MIN_SPEED, G.speed - 8);
      } else {
        G.speed = Math.max(G.MIN_SPEED, G.speed - G.SPEED_INCREMENT);
      }

      placeFood();
      maybeSpawnPowerup();
      ate = true;

      // Check level advance
      if (G.foodEaten >= level.foodToAdvance) {
        if (G.levelIndex < G.LEVELS.length - 1) {
          advanceLevel();
        }
      }
    } else {
      G.snake.pop();
    }

    // Check powerup
    if (G.powerup && nx === G.powerup.x && ny === G.powerup.y) {
      var pdef = G.POWERUP_TYPES[G.powerup.type];
      var px = G.powerup.x * G.CELL + G.CELL / 2;
      var py = G.powerup.y * G.CELL + G.CELL / 2;
      spawnParticles(px, py, pdef.particleColor, 15);
      activatePowerup(G.powerup.type);
      G.powerup = null;
      G.powerupTimer = 0;
    }

    // Powerup expiry
    if (G.powerup) {
      G.powerupTimer--;
      if (G.powerupTimer <= 0) {
        G.powerup = null;
      }
    }

    updateBuffs();
  }

  function consumeShield() {
    if (G.buffs.infinite_shield.active) return; // infinite shield doesn't consume
    if (G.buffs.shield.active) {
      G.buffs.shield.hits--;
      if (G.buffs.shield.hits <= 0) G.buffs.shield.active = false;
      spawnParticles(
        G.snake[0].x * G.CELL + G.CELL / 2,
        G.snake[0].y * G.CELL + G.CELL / 2,
        '#4488ff', 10
      );
    }
  }

  function advanceLevel() {
    G.levelIndex++;
    G.foodEaten = 0;
    G.speed = G.LEVELS[G.levelIndex].speed;
    G.powerup = null;
    G.powerupTimer = 0;

    // Clear buffs on level change
    for (var k in G.buffs) {
      G.buffs[k].active = false;
      G.buffs[k].expires = 0;
    }

    // Level up effect
    for (var i = 0; i < 30; i++) {
      var angle = (Math.PI * 2 / 30) * i;
      var cx = G.COLS * G.CELL / 2;
      var cy = G.ROWS * G.CELL / 2;
      G.particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * 5,
        vy: Math.sin(angle) * 5,
        life: 1,
        maxLife: 1.2,
        color: '#ffd700',
        size: 4,
      });
    }

    // Make sure snake isn't on new obstacles
    var level = G.LEVELS[G.levelIndex];
    var occ = {};
    for (var j = 0; j < level.obstacles.length; j++) {
      occ[level.obstacles[j].x + ',' + level.obstacles[j].y] = true;
    }
    for (var s = G.snake.length - 1; s >= 0; s--) {
      if (occ[G.snake[s].x + ',' + G.snake[s].y]) {
        G.snake.splice(s, 1);
      }
    }
    if (G.snake.length < 3) {
      var midX = Math.floor(G.COLS / 2);
      var midY = Math.floor(G.ROWS / 2);
      while (G.snake.length < 3) {
        G.snake.push({ x: midX - G.snake.length, y: midY });
      }
    }

    placeFood();
    G.state = 'levelup';
    setTimeout(function() {
      if (G.state === 'levelup') G.state = 'playing';
    }, 1500);
  }

  function die() {
    G.state = 'dead';
    var head = G.snake[0];
    spawnParticles(
      head.x * G.CELL + G.CELL / 2,
      head.y * G.CELL + G.CELL / 2,
      '#ff2d75', 25
    );
    spawnParticles(
      head.x * G.CELL + G.CELL / 2,
      head.y * G.CELL + G.CELL / 2,
      '#00f0ff', 15
    );

    if (G.score > G.bestScore) {
      G.bestScore = G.score;
      if (G.saveBest) G.saveBest(G.bestScore);
    }

    // Notify game.js to show death overlay
    if (typeof G.onDie === 'function') G.onDie();
  }

  // ===== Persistence =====
  G.loadBest = function() {
    try {
      var val = localStorage.getItem('neon-serpent-best');
      return val ? parseInt(val, 10) : 0;
    } catch (e) {
      return 0;
    }
  };

  G.saveBest = function(val) {
    try {
      localStorage.setItem('neon-serpent-best', String(val));
    } catch (e) { /* noop */ }
  };

  // ===== Death callback (set by game.js) =====
  G.onDie = null;

  // ===== Exports =====
  G.spawnParticles = spawnParticles;
  G.updateParticles = updateParticles;
  G.resetGame = resetGame;
  G.tick = tick;
  G.getEffectiveSpeed = getEffectiveSpeed;
  G.hasAnyShield = hasAnyShield;
})();
