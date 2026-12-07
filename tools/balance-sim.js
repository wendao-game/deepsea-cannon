// 数值模拟器：node tools/balance-sim.js - rtp        （各打法回报率）
//            node tools/balance-sim.js - progress x 120   （2 小时成长曲线）
// 无头模拟器：加载真实 game.js，用桩替代 DOM/Canvas，由机器人玩家驱动
const fs = require('fs'), vm = require('vm');
const path = require('path');
const GAME = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : path.join(__dirname, '..', 'game.js');

function makeGame(saveObj) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const makeCtx = () => new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 0 });
      if (typeof k === 'string' && k.startsWith('create')) return () => grad;
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  const canvas = () => ({ getContext: makeCtx, width: 0, height: 0, addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: noop });
  const store = {};
  if (saveObj) store.deepsea_cannon_save_v1 = JSON.stringify(saveObj);
  const sb = {
    Math, JSON, Date, Object, Array, Set, Number, String, console, Infinity, NaN, parseInt, parseFloat, isNaN,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    addEventListener: noop, requestAnimationFrame: noop, setInterval: noop, setTimeout: noop,
    performance: { now: () => Date.now() },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }, clear: () => {} },
  };
  const cv = canvas();
  sb.document = { getElementById: () => cv, createElement: canvas, addEventListener: noop, hidden: false, visibilityState: 'visible' };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(GAME, 'utf8'), sb);
  return sb.__game;
}

// 机器人：每 0.25s 决策一次
function runBot(G, { minutes, strategy, betIdx, skills, progress, log }) {
  const g = G.game, s = G.save;
  g.panel = null; g.state = 'play'; g.tideTimer = 130; g.bossTimer = 40;
  if (betIdx != null) s.betIdx = betIdx;
  const seen = new WeakSet();
  let spent = 0, shots = 0, t = 0, fixedAim = { x: 640, y: 300 }, fixT = 0;
  const earn0 = s.stats.earn || 0, coins0 = s.coins, catch0 = s.stats.catch || 0, boss0 = s.stats.boss || 0;
  const milestones = {};
  const DT = 0.25;
  while (t < minutes * 60) {
    // 选目标
    const live = G.fishes().filter(f => !f.dead && f.visible && !f.flee && f.x > 40 && f.x < 1240 && f.y > 30 && f.y < 600);
    let tgt = null;
    if (strategy === 'spray') {
      fixT -= DT;
      if (fixT <= 0) { fixT = 3; fixedAim = { x: 200 + Math.random() * 880, y: 120 + Math.random() * 380 }; }
      g.aimX = fixedAim.x; g.aimY = fixedAim.y;
    } else {
      // 鱼王的价值 = 自身 ×3 + 同屏同种鱼（打死鱼王会一起收网）
      // 悬赏鱼 ×2
      const val = f => (f.king ? f.t.mult * (3 + live.filter(o => o.t === f.t && o !== f).length) : f.t.mult) * (f.bounty ? 2 : 1);
      const score = f => strategy === 'big' ? val(f) * 1000 - f.hp : (val(f) / Math.max(1, f.hp)) * (1 + (f.t.hp - f.hp) * 0.05);
      for (const f of live) if (!tgt || score(f) > score(tgt)) tgt = f;
      if (tgt) { g.aimX = tgt.x; g.aimY = tgt.y; }
    }
    // 自动调炮倍（进度模式）：炮倍不超过金币的 1/150
    if (progress) {
      let k = 0;
      for (let i = 0; i < 7; i++) if (G.save.level >= [1, 1, 3, 5, 8, 12, 16][i] && [1, 2, 5, 10, 20, 50, 100][i] * 150 <= s.coins) k = i;
      s.betIdx = k;
    }
    g.firing = true;
    if (skills) {
      if (g.freezeCd <= 0 && live.length > 15) G.useFreeze && G.useFreeze();
      if (g.lockCd <= 0 && live.some(f => f.t.mult >= 30)) G.useLock && G.useLock();
      if (g.energy >= 100) G.fireLaser();
    }
    G.step(DT);
    if (progress && Math.abs(t % 60) < DT / 2) G.claimAll();
    for (const b of G.bullets()) if (!seen.has(b)) { seen.add(b); spent += b.cost ?? b.bet; shots++; } // cost：武器模式下这一发的实际花费
    t += DT;
    if (progress) {
      for (const lv of [3, 6, 8, 12, 16, 20]) if (!milestones[lv] && s.level >= lv) milestones[lv] = +(t / 60).toFixed(1);
    }
    if (log && Math.abs(t % 600) < DT / 2) console.log(`  t=${(t / 60).toFixed(0)}m coins=${s.coins} lv=${s.level} bet=${[1, 2, 5, 10, 20, 50, 100][s.betIdx]}`);
  }
  const earned = (s.stats.earn || 0) - earn0;
  return {
    strategy, bet: [1, 2, 5, 10, 20, 50, 100][s.betIdx], minutes, shots, spent, earned,
    rtp: +(earned / spent).toFixed(3),
    hitsPerNet: +(G.dbg.netHits / G.dbg.nets).toFixed(2),
    rtpBySrc: Object.fromEntries(Object.entries(G.dbg.earn).map(([k, v]) => [k, +(v / spent).toFixed(3)])),
    netPerMin: Math.round((s.coins - coins0) / minutes),
    killsPerMin: +(((s.stats.catch || 0) - catch0) / minutes).toFixed(1),
    bosses: (s.stats.boss || 0) - boss0, level: s.level, coins: s.coins, milestones,
  };
}

module.exports = { makeGame, runBot };

if (require.main === module) {
  const mode = process.argv[3] || 'rtp';
  if (mode === 'rtp') {
    for (const strategy of ['spray', 'smart', 'big']) {
      for (const betIdx of [0, 3]) {
        const G = makeGame({ coins: 1e9, level: 20, betIdx, lastSign: 'x' });
        const r = runBot(G, { minutes: 15, strategy, betIdx, skills: false });
        console.log(JSON.stringify(r));
      }
    }
    const G = makeGame({ coins: 1e9, level: 20, betIdx: 3 });
    console.log('smart+skills', JSON.stringify(runBot(G, { minutes: 15, strategy: 'smart', betIdx: 3, skills: true })));
  } else if (mode === 'progress') {
    for (const strategy of ['spray', 'smart']) {
      const G = makeGame(null);
      const r = runBot(G, { minutes: +(process.argv[5] || 120), strategy, skills: strategy === 'smart', progress: true, log: process.argv[4] === 'log' });
      console.log(strategy, JSON.stringify(r));
    }
  }
}
