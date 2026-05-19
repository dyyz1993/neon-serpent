/**
 * NEON SERPENT - Game Configuration
 */
var Game = window.Game || {};

Game.COLS = 25;
Game.ROWS = 25;
Game.CELL = 20;
Game.INITIAL_SPEED = 140;
Game.SPEED_INCREMENT = 2;
Game.MIN_SPEED = 45;

Game.OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
Game.DELTA = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

Game.FOOD_TYPES = {
  apple: {
    name: '能量球', color: '#ff2d75', glow: 'rgba(255,45,117,0.5)',
    score: 10, growth: 1, weight: 50, particleColor: '#ff2d75', shape: 'circle',
  },
  golden: {
    name: '金苹果', color: '#ffd700', glow: 'rgba(255,215,0,0.5)',
    score: 30, growth: 1, weight: 15, particleColor: '#ffd700', shape: 'diamond',
  },
  blueberry: {
    name: '蓝莓', color: '#00f0ff', glow: 'rgba(0,240,255,0.5)',
    score: 5, growth: 0, weight: 20, particleColor: '#00f0ff', shape: 'circle',
  },
  chili: {
    name: '辣椒', color: '#ff6a00', glow: 'rgba(255,106,0,0.5)',
    score: 20, growth: 1, weight: 10, particleColor: '#ff6a00', shape: 'triangle',
    effect: 'speed_boost',
  },
  diamond: {
    name: '钻石', color: '#e0e0ff', glow: 'rgba(224,224,255,0.7)',
    score: 50, growth: 0, weight: 5, particleColor: '#ffffff', shape: 'diamond',
  },
};

Game.POWERUP_TYPES = {
  shield: {
    name: '护盾', icon: '\uD83D\uDEE1\uFE0F', color: '#4488ff',
    glow: 'rgba(68,136,255,0.5)', duration: 15000,
    description: '抵挡一次碰撞', particleColor: '#4488ff',
  },
  infinite_shield: {
    name: '无限护盾', icon: '\u267E\uFE0F', color: '#ffdd00',
    glow: 'rgba(255,221,0,0.6)', duration: 8000,
    description: '8秒无敌', particleColor: '#ffdd00',
  },
  ghost: {
    name: '穿墙术', icon: '\uD83D\uDC7B', color: '#bf5af2',
    glow: 'rgba(191,90,242,0.5)', duration: 10000,
    description: '穿越墙壁和自身', particleColor: '#bf5af2',
  },
  double_score: {
    name: '双倍得分', icon: '\uD83D\uDC8E', color: '#00f0ff',
    glow: 'rgba(0,240,255,0.5)', duration: 20000,
    description: '得分翻倍', particleColor: '#00f0ff',
  },
  shrink: {
    name: '瘦身药', icon: '\u2702\uFE0F', color: '#39ff14',
    glow: 'rgba(57,255,20,0.5)', duration: 0,
    description: '缩短3节', particleColor: '#39ff14',
  },
  slow: {
    name: '减速器', icon: '\uD83D\uDC0C', color: '#88cc44',
    glow: 'rgba(136,204,68,0.5)', duration: 12000,
    description: '降低速度', particleColor: '#88cc44',
  },
};

function _makeObs() {
  function corners() {
    var o = [];
    var c = [[2,2],[20,2],[2,20],[20,20]];
    for (var i = 0; i < c.length; i++)
      for (var dx = 0; dx < 3; dx++)
        for (var dy = 0; dy < 3; dy++)
          o.push({ x: c[i][0]+dx, y: c[i][1]+dy });
    return o;
  }
  function vWalls() {
    var o = [];
    for (var y = 2; y < 23; y++) {
      if (y !== 8 && y !== 16) o.push({ x: 8, y: y });
      if (y !== 12 && y !== 20) o.push({ x: 16, y: y });
    }
    return o;
  }
  function hex() {
    var o = [];
    var cs = [[6,6],[18,6],[6,18],[18,18],[12,12]];
    for (var i = 0; i < cs.length; i++) {
      var cx = cs[i][0], cy = cs[i][1];
      o.push({x:cx,y:cy},{x:cx-1,y:cy},{x:cx+1,y:cy},{x:cx,y:cy-1},{x:cx,y:cy+1});
    }
    return o;
  }
  function spiral() {
    var o = [];
    var x, y;
    for (x = 4; x < 21; x++) o.push({x:x,y:4});
    for (y = 5; y < 21; y++) o.push({x:20,y:y});
    for (x = 19; x > 7; x--) o.push({x:x,y:20});
    for (y = 19; y > 7; y--) o.push({x:8,y:y});
    for (x = 9; x < 17; x++) o.push({x:x,y:8});
    for (y = 9; y < 17; y++) o.push({x:16,y:y});
    return o;
  }
  function rift() {
    return [
      [3,3],[3,4],[4,3],[21,3],[21,4],[20,3],
      [3,21],[3,20],[4,21],[21,21],[21,20],[20,21],
      [10,6],[11,6],[13,6],[14,6],
      [10,18],[11,18],[13,18],[14,18],
      [6,10],[6,11],[6,13],[6,14],
      [18,10],[18,11],[18,13],[18,14],
      [12,9],[12,10],[12,14],[12,15],
      [9,12],[10,12],[14,12],[15,12],
    ].map(function(p){ return {x:p[0],y:p[1]}; });
  }
  function ultimate() {
    var o = [];
    var x, y;
    for (x = 2; x < 23; x++) {
      if (x !== 12) { o.push({x:x,y:2}); o.push({x:x,y:22}); }
    }
    for (y = 3; y < 22; y++) {
      if (y !== 12) { o.push({x:2,y:y}); o.push({x:22,y:y}); }
    }
    for (var i = 9; i < 16; i++) {
      if (i !== 12) { o.push({x:i,y:12}); o.push({x:12,y:i}); }
    }
    for (var dx = 0; dx < 3; dx++)
      for (var dy = 0; dy < 3; dy++)
        o.push(
          {x:5+dx,y:5+dy},{x:17+dx,y:5+dy},
          {x:5+dx,y:17+dy},{x:17+dx,y:17+dy}
        );
    return o;
  }
  return { corners: corners, vWalls: vWalls, hex: hex, spiral: spiral, rift: rift, ultimate: ultimate };
}

var _h = _makeObs();

Game.LEVELS = [
  {
    name: '新手村', speed: 140, foodToAdvance: 5,
    obstacles: [], powerupChance: 0.12, bgAccent: 'rgba(57,255,20,0.02)',
  },
  {
    name: '迷雾森林', speed: 130, foodToAdvance: 7,
    obstacles: [{x:12,y:12},{x:11,y:12},{x:13,y:12},{x:12,y:11},{x:12,y:13}],
    powerupChance: 0.15, bgAccent: 'rgba(0,200,100,0.02)',
  },
  {
    name: '蛇形走廊', speed: 120, foodToAdvance: 8,
    obstacles: [
      {x:4,y:6},{x:5,y:6},{x:6,y:6},{x:7,y:6},
      {x:17,y:6},{x:18,y:6},{x:19,y:6},{x:20,y:6},
      {x:4,y:18},{x:5,y:18},{x:6,y:18},{x:7,y:18},
      {x:17,y:18},{x:18,y:18},{x:19,y:18},{x:20,y:18},
    ],
    powerupChance: 0.15, bgAccent: 'rgba(0,240,255,0.02)',
  },
  {
    name: '环形竞技场', speed: 115, foodToAdvance: 10,
    obstacles: _h.corners(), powerupChance: 0.18, bgAccent: 'rgba(255,200,0,0.02)',
  },
  {
    name: '霓虹迷宫', speed: 110, foodToAdvance: 10,
    obstacles: [
      {x:6,y:3},{x:6,y:4},{x:6,y:5},{x:6,y:6},{x:6,y:7},
      {x:6,y:17},{x:6,y:18},{x:6,y:19},{x:6,y:20},{x:6,y:21},
      {x:18,y:3},{x:18,y:4},{x:18,y:5},{x:18,y:6},{x:18,y:7},
      {x:18,y:17},{x:18,y:18},{x:18,y:19},{x:18,y:20},{x:18,y:21},
      {x:9,y:10},{x:10,y:10},{x:11,y:10},
      {x:13,y:14},{x:14,y:14},{x:15,y:14},
    ],
    powerupChance: 0.20, bgAccent: 'rgba(191,90,242,0.02)',
  },
  {
    name: '双蛇通道', speed: 105, foodToAdvance: 12,
    obstacles: _h.vWalls(), powerupChance: 0.20, bgAccent: 'rgba(255,45,117,0.02)',
  },
  {
    name: '蜂巢阵地', speed: 100, foodToAdvance: 12,
    obstacles: _h.hex(), powerupChance: 0.22, bgAccent: 'rgba(255,106,0,0.02)',
  },
  {
    name: '死亡螺旋', speed: 95, foodToAdvance: 15,
    obstacles: _h.spiral(), powerupChance: 0.25, bgAccent: 'rgba(255,0,0,0.02)',
  },
  {
    name: '虚空裂隙', speed: 88, foodToAdvance: 15,
    obstacles: _h.rift(), powerupChance: 0.28, bgAccent: 'rgba(150,0,255,0.02)',
  },
  {
    name: '终极试炼', speed: 80, foodToAdvance: 20,
    obstacles: _h.ultimate(), powerupChance: 0.30, bgAccent: 'rgba(255,255,0,0.03)',
  },
];

window.Game = Game;
