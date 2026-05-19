/**
 * NEON SERPENT — 主入口
 * 状态管理、输入处理（滑动优先）、游戏循环
 */
(function() {
  var G = window.Game;

  // ===== DOM =====
  var canvas = document.getElementById('canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var levelNameEl = document.getElementById('level-name');
  var levelNumEl = document.getElementById('level-num');
  var progressFill = document.getElementById('progress-fill');
  var progressText = document.getElementById('progress-text');
  var buffBar = document.getElementById('buff-bar');
  var overlayStart = document.getElementById('overlay-start');
  var overlayPause = document.getElementById('overlay-pause');
  var overlayDead = document.getElementById('overlay-dead');
  var overlayLevel = document.getElementById('overlay-level');
  var finalScoreEl = document.getElementById('final-score');
  var finalLevelEl = document.getElementById('final-level');

  // ===== Canvas Init =====
  function initCanvas() {
    var dpr = window.devicePixelRatio || 1;
    canvas.width = G.COLS * G.CELL * dpr;
    canvas.height = G.ROWS * G.CELL * dpr;
    canvas.style.width = G.COLS * G.CELL + 'px';
    canvas.style.height = G.ROWS * G.CELL + 'px';
    ctx.scale(dpr, dpr);
  }
  initCanvas();

  // ===== HUD Update =====
  function updateHUD() {
    scoreEl.textContent = G.score;
    bestEl.textContent = G.bestScore;

    var level = G.LEVELS[G.levelIndex];
    levelNameEl.textContent = level.name;
    levelNumEl.textContent = 'L' + (G.levelIndex + 1);

    var pct = Math.min(100, Math.round((G.foodEaten / level.foodToAdvance) * 100));
    progressFill.style.width = pct + '%';
    progressText.textContent = G.foodEaten + '/' + level.foodToAdvance;

    // Buff bar
    var html = '';
    var now = Date.now();
    var buffKeys = ['infinite_shield', 'shield', 'ghost', 'double_score', 'slow'];
    for (var i = 0; i < buffKeys.length; i++) {
      var key = buffKeys[i];
      var b = G.buffs[key];
      if (!b.active) continue;
      var def = G.POWERUP_TYPES[key];
      var remaining = Math.max(0, Math.ceil((b.expires - now) / 1000));
      html += '<div class="buff-item" style="border-color:' + def.color + ';color:' + def.color + '">'
        + def.icon + ' ' + (def.duration > 0 ? remaining + 's' : '')
        + '</div>';
    }
    buffBar.innerHTML = html;
  }

  // ===== Game Loop =====
  var lastTick = 0;
  var rafId = 0;

  function loop(timestamp) {
    rafId = requestAnimationFrame(loop);

    var dt = Math.min((timestamp - lastTick) / 1000, 0.1);

    G.updateParticles(dt);

    if (G.state === 'playing') {
      var spd = G.getEffectiveSpeed();
      if (timestamp - lastTick >= spd) {
        G.tick();
        lastTick = timestamp;
      }
    }

    G.draw(ctx);
    updateHUD();
  }

  // ===== Input: Direction =====
  function setDirection(dir) {
    if (dir !== G.OPPOSITE[G.direction]) {
      G.nextDirection = dir;
    }
  }

  // Keyboard
  document.addEventListener('keydown', function(e) {
    var key = e.key;
    var keyMap = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', W: 'up', s: 'down', S: 'down',
      a: 'left', A: 'left', d: 'right', D: 'right',
    };

    if (keyMap[key]) {
      e.preventDefault();
      if (G.state === 'playing') setDirection(keyMap[key]);
      return;
    }

    if (key === ' ' || key === 'Enter') {
      e.preventDefault();
      handleAction();
    }
    if (key === 'Escape' || key === 'p' || key === 'P') {
      if (G.state === 'playing') {
        G.state = 'paused';
        showOverlay(overlayPause);
      } else if (G.state === 'paused') {
        resumeGame();
      }
    }
  });

  // ===== Swipe (mobile-first) =====
  var touchStartX = 0;
  var touchStartY = 0;
  var touchStartTime = 0;
  var SWIPE_MIN = 25;  // min px for swipe

  // Listen on the whole document body for maximum responsiveness
  document.body.addEventListener('touchstart', function(e) {
    // Don't capture touches on buttons
    if (e.target.closest('.overlay-content')) return;
    var touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    touchStartTime = Date.now();
  }, { passive: true });

  document.body.addEventListener('touchmove', function(e) {
    if (G.state !== 'playing') return;
    if (e.target.closest('.overlay-content')) return;

    var touch = e.touches[0];
    var dx = touch.clientX - touchStartX;
    var dy = touch.clientY - touchStartY;
    var absDx = Math.abs(dx);
    var absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) >= SWIPE_MIN) {
      if (absDx > absDy) {
        setDirection(dx > 0 ? 'right' : 'left');
      } else {
        setDirection(dy > 0 ? 'down' : 'up');
      }
      // Reset origin for continuous swiping
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
    }
  }, { passive: true });

  document.body.addEventListener('touchend', function(e) {
    if (G.state !== 'playing') return;
    if (e.target.closest('.overlay-content')) return;

    var touch = e.changedTouches[0];
    var dx = touch.clientX - touchStartX;
    var dy = touch.clientY - touchStartY;
    var elapsed = Date.now() - touchStartTime;

    // Short tap on non-overlay = pause
    if (Math.abs(dx) < 15 && Math.abs(dy) < 15 && elapsed < 200) {
      G.state = 'paused';
      showOverlay(overlayPause);
    }
  }, { passive: true });

  // ===== Action (start/pause/retry) =====
  function handleAction() {
    switch (G.state) {
      case 'idle': startGame(); break;
      case 'playing':
        G.state = 'paused';
        showOverlay(overlayPause);
        break;
      case 'paused': resumeGame(); break;
      case 'dead': startGame(); break;
      case 'levelup': break; // can't interrupt
    }
  }

  function startGame() {
    G.resetGame();
    G.state = 'playing';
    lastTick = performance.now();
    hideAllOverlays();
  }

  function resumeGame() {
    G.state = 'playing';
    lastTick = performance.now();
    hideAllOverlays();
  }

  // Tap overlay to dismiss
  document.querySelectorAll('.overlay').forEach(function(el) {
    el.addEventListener('pointerdown', function(e) {
      e.preventDefault();
      handleAction();
    });
  });

  // ===== Overlay Helpers =====
  function showOverlay(el) {
    hideAllOverlays();
    if (el === overlayDead) {
      finalScoreEl.textContent = G.score;
      finalLevelEl.textContent = '关卡 ' + (G.levelIndex + 1) + ' · ' + G.LEVELS[G.levelIndex].name;
    }
    el.classList.remove('hidden');
  }

  function hideAllOverlays() {
    overlayStart.classList.add('hidden');
    overlayPause.classList.add('hidden');
    overlayDead.classList.add('hidden');
    overlayLevel.classList.add('hidden');
  }

  // ===== Bootstrap =====
  // Register death callback from engine
  G.onDie = function() {
    showOverlay(overlayDead);
  };

  G.resetGame();
  bestEl.textContent = G.bestScore;
  updateHUD();
  rafId = requestAnimationFrame(loop);
})();
