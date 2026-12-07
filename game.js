'use strict';
/* 深海炮台 —— 原创捕鱼类 H5 游戏原型
 * 逻辑分辨率 1280x720，横屏，Canvas 2D，所有美术均为代码绘制，无外部素材。
 */
(() => {
const W = 1280, H = 720, TAU = Math.PI * 2;
const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d');
let dpr = 1, scale = 1, offX = 0, offY = 0;
let gfxLevel = 0; // 画质：0 高（最高 2 倍像素密度），1 中（1 倍），2 低（再减少粒子、关掉焦散和鱼影）

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, gfxLevel >= 1 ? 1 : 2);
  const cw = window.innerWidth, ch = window.innerHeight;
  cvs.width = Math.round(cw * dpr);
  cvs.height = Math.round(ch * dpr);
  scale = Math.min(cw / W, ch / H);
  offX = (cw - W * scale) / 2;
  offY = (ch - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const easeOut = k => 1 - (1 - k) * (1 - k);

function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/* ---------------- 存档 ---------------- */
const SAVE_KEY = 'deepsea_cannon_save_v1';
const save = {
  coins: 1000, level: 1, xp: 0, betIdx: 0, muted: false, music: true,
  signDay: 0, lastSign: '', mDate: '', missions: [], skins: ['std'], skin: 'std',
  area: 'reef', visited: ['reef'], stats: {}, ach: {}, caught: {},
  deep: {}, up: {}, stars: {}, // 深度 { 海域: {max, cur} } / 炮台强化等级 / 已领取的精通星数
  weekly: [], wIdx: null, season: { id: null, pts: 0, claimed: [] },
  adDay: '', adN: 0, adFree: 0, signAd: '', // 激励广告：当天日期 / 当天已看次数 / 主页免费金币次数 / 签到翻倍日期
  tut: {}, gfx: 0, // 新手引导完成情况 / 画质档位（0 高，1 中，2 低）
  skinStar: {}, titles: ['t0'], title: 't0', // 皮肤星级 / 已拥有的称号 / 当前称号
  lastSeen: 0, journey: null, online: null, // 上次在线时间（离线收益）/ 七日启航 / 每日在线宝箱
  wmode: 'std', aqua: null, // 武器模式 / 水族馆 { own: 买下的鱼, show: 展示中的鱼, deco: 装饰, slots: 格子数 }
};
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* ignore */ }
const LAST_SEEN = +save.lastSeen || 0; // 先记下来：之后任何一次存档都会刷新 lastSeen
if (!save.journey || typeof save.journey !== 'object') save.journey = { start: null, got: {} };
if (!save.journey.got || typeof save.journey.got !== 'object') save.journey.got = {};
if (!save.online || typeof save.online !== 'object') save.online = { day: '', sec: 0, got: 0 };
if (!save.aqua || typeof save.aqua !== 'object') save.aqua = { own: [], show: [], deco: [], slots: 4 };
for (const k of ['own', 'show', 'deco']) if (!Array.isArray(save.aqua[k])) save.aqua[k] = [];
save.aqua.slots = Math.max(4, Math.min(10, save.aqua.slots | 0));
save.aqua.show = save.aqua.show.filter(id => save.aqua.own.includes(id)).slice(0, save.aqua.slots);
for (const k of ['stats', 'caught', 'ach', 'deep', 'up', 'stars', 'tut', 'skinStar']) if (!save[k] || typeof save[k] !== 'object' || Array.isArray(save[k])) save[k] = {};
if (!Array.isArray(save.weekly)) save.weekly = [];
if (!save.season || typeof save.season !== 'object' || !Array.isArray(save.season.claimed)) save.season = { id: null, pts: 0, claimed: [] };
save.season.pts = Math.max(0, +save.season.pts || 0);
if (!Array.isArray(save.visited)) save.visited = ['reef'];
if (!Array.isArray(save.missions)) save.missions = [];
if (!Array.isArray(save.skins) || !save.skins.includes('std')) save.skins = ['std'];
if (!Array.isArray(save.titles) || !save.titles.includes('t0')) save.titles = ['t0'];
if (!save.titles.includes(save.title)) save.title = 't0';
save.adN = Math.max(0, save.adN | 0); save.adFree = Math.max(0, save.adFree | 0);
save.gfx = clamp(save.gfx | 0, 0, 2);
gfxLevel = save.gfx; resize();
if ((save.stats.catch || 0) > 30) save.tut = { aim: 1, bet: 1, laser: 1, skill: 1 }; // 老玩家跳过新手引导
function persist() { save.lastSeen = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }

/* ---------------- 数值配置（调平衡改这里） ---------------- */
const BETS = [1, 2, 5, 10, 20, 50, 100];          // 炮倍 = 每发消耗
const BET_UNLOCK = [1, 1, 3, 5, 8, 12, 16];       // 解锁所需等级
const TIER_COL = ['#a9c4dc', '#5fd38a', '#45b8ff', '#a77bff', '#ff6fb1', '#ffb52e', '#ff5050'];
const xpNeed = lv => 200 * lv + 25 * lv * lv; // 前几级快，之后逐渐变慢
const FREEZE_DUR = 6, FREEZE_CD = 30, LOCK_DUR = 10, LOCK_CD = 35;
const RELIEF_WAIT = 20, RELIEF_COINS = 300;
// 激励视频广告：只有玩家主动点“看广告”才播放，看完才发奖励；金币只能在游戏里用，不能兑换任何东西
const AD_DAILY = 12;        // 每天最多看几次（所有广告位合计）
const AD_FREE_DAILY = 5;    // 主页“免费金币”每天最多几次
const AD_RELIEF_MULT = 3;   // 金币用完时看广告：救济金立即到账并 ×3
const AD_BOSS_WINDOW = 7;   // Boss 击破后“再领一份”按钮显示几秒
const adFreeAmt = () => 300 * (1 + Math.floor(save.level / 5));
// 适龄提示：上线前按《网络游戏适龄提示》团体标准自评后修改
const AGE_RATING = { label: '12+', col: '#3b8cff', text: [
  '本游戏适合 12 岁以上用户。',
  '游戏为卡通风格的休闲射击玩法，没有暴力血腥画面。',
  '游戏内金币只能在游戏里使用，不能充值购买，也不能兑换现金或实物。',
  '玩家之间不能交易或赠送金币。',
  '游戏会提供激励视频广告，是否观看由玩家自己决定。',
  '请合理安排游戏时间，注意休息。',
] };
const HEALTH_TIPS = ['抵制不良游戏，拒绝盗版游戏。', '注意自我保护，谨防受骗上当。', '适度游戏益脑，沉迷游戏伤身。', '合理安排时间，享受健康生活。'];

// 炮台皮肤：纯外观，不影响数值
const SKINS = [
  { id: 'std', name: '标准炮台', price: 0, col: null, bullet: 'orb', desc: '颜色随炮倍变化' },
  { id: 'coral', name: '珊瑚炮', price: 3000, col: '#ff7a8a', bullet: 'orb', trail: '#ffb3c0', desc: '粉色拖尾' },
  { id: 'ice', name: '冰晶炮', price: 8000, col: '#7fe8ff', bullet: 'star', trail: '#d8f8ff', desc: '星形冰晶弹' },
  { id: 'gold', name: '黄金炮', price: 20000, col: '#ffc928', bullet: 'star', trail: '#ffe066', desc: '金光闪闪' },
  { id: 'thunder', name: '雷霆炮', price: 50000, col: '#b07cff', bullet: 'spark', trail: '#e2ccff', desc: '电光子弹' },
  { id: 'lava', name: '熔岩炮', price: 100000, col: '#ff5a1f', bullet: 'flame', trail: '#ffb347', desc: '火焰弹' },
  { id: 'aurora', name: '极光炮', price: 200000, col: null, rainbow: true, bullet: 'star', desc: '七彩变色' },
  // 以下皮肤买不到，只能靠长期目标解锁
  { id: 'abyssal', name: '深渊炮', price: 0, req: { stat: 'deepMax', goal: 5, text: '任一海域到达深度 5' }, col: '#2de0c0', bullet: 'spark', trail: '#9ffff0', desc: '幽光电弧' },
  { id: 'starry', name: '星辉炮', price: 0, req: { stat: 'stars', goal: 27, text: '精通星星 27 颗' }, col: '#fff2a8', bullet: 'star', trail: '#ffffff', desc: '星光拖尾' },
  { id: 'king', name: '海皇炮', price: 0, req: { stat: 'deepSum', goal: 32, text: '五个海域深度合计 32' }, col: '#ff4fd8', bullet: 'flame', trail: '#ffd84a', desc: '王者之焰' },
];
const curSkin = () => SKINS.find(s => s.id === save.skin) || SKINS[0];
// 色相 → #rrggbb（饱和度 90%，亮度 62%），极光炮用
function hueHex(h) {
  const a = 0.9 * 0.38;
  const f = n => {
    const k = (n + h / 30) % 12, v = 0.62 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}
const skinCol = (tier, skin = curSkin()) => (skin.rainbow ? hueHex((game.time * 90) % 360) : skin.col || TIER_COL[tier]);

// 7 天签到循环
const SIGN_REWARDS = [200, 300, 400, 500, 700, 900, 2000];

// 每日任务池：每天随机抽 3 个
const MISSION_POOL = [
  { id: 'catch', ev: 'catch', goals: [40, 70, 100], base: 300, text: g => `捕获任意鱼 ${g} 条` },
  { id: 'turtle', ev: 'catch', fish: 'turtle', goals: [3, 5], base: 400, text: g => `捕获海龟 ${g} 只` },
  { id: 'puffer', ev: 'catch', fish: 'puffer', goals: [5, 8], base: 350, text: g => `捕获刺豚 ${g} 条` },
  { id: 'jelly', ev: 'catch', fish: 'jelly', goals: [2, 4], base: 450, text: g => `捕获电光水母 ${g} 只` },
  { id: 'bomb', ev: 'catch', fish: 'bomb', goals: [1, 2], base: 500, text: g => `引爆炸弹鱼 ${g} 次` },
  { id: 'shark', ev: 'catch', fish: 'shark', goals: [1, 2], base: 600, text: g => `捕获大白鲨 ${g} 条` },
  { id: 'boss', ev: 'boss', goals: [1], base: 1000, text: () => '击败任意 Boss 1 次' },
  { id: 'combo', ev: 'combo', max: true, goals: [15, 25], base: 400, text: g => `达成 ${g} 连击` },
  { id: 'laser', ev: 'laser', goals: [2, 3], base: 400, text: g => `发射能量炮 ${g} 次` },
  { id: 'big', ev: 'big', goals: [3, 5], base: 500, text: g => `触发“大丰收” ${g} 次` },
  { id: 'skill', ev: 'skill', goals: [3, 5], base: 300, text: g => `使用冰冻或锁定 ${g} 次` },
  { id: 'earn', ev: 'earn', goals: [2000, 5000], base: 500, earn: true, text: g => `累计赢得 ${g} 金币` },
  { id: 'chest', ev: 'catch', fish: 'chest', goals: [1, 2], base: 500, text: g => `捕获宝箱鱼 ${g} 条` },
  { id: 'golden', ev: 'goldcatch', goals: [10, 20], base: 400, text: g => `在黄金时刻捕获 ${g} 条鱼` },
  { id: 'star', ev: 'catch', fish: 'star', goals: [2, 3], base: 450, text: g => `捕获幸运海星 ${g} 只` },
  { id: 'seahorse', ev: 'catch', fish: 'seahorse', goals: [2, 4], base: 400, text: g => `捕获时光海马 ${g} 只` },
  { id: 'bubble', ev: 'catch', fish: 'bubble', goals: [3, 5], base: 350, text: g => `戳破泡泡鱼群 ${g} 个` },
  { id: 'king', ev: 'king', goals: [2, 3], base: 450, text: g => `击败鱼王 ${g} 条` },
  { id: 'bounty', ev: 'bounty', goals: [2, 3], base: 450, text: g => `完成悬赏 ${g} 次` },
  { id: 'ghost', ev: 'catch', fish: 'ghost', goals: [2, 4], base: 500, ok: () => save.level >= 24, text: g => `在沉船遗迹捕获幽灵鱼 ${g} 条` },
];
// 每周任务：每周一刷新，抽 4 个；目标大、奖励高，还给更多赛季积分
const WEEK_POOL = [
  { id: 'w_catch', week: true, ev: 'catch', goals: [3000, 5000], base: 3000, text: g => `本周捕获任意鱼 ${g} 条` },
  { id: 'w_boss', week: true, ev: 'boss', goals: [20, 30], base: 4000, text: g => `本周击败 Boss ${g} 次` },
  { id: 'w_earn', week: true, ev: 'earn', goals: [60000, 120000], base: 4000, earn: true, text: g => `本周累计赢得 ${fmtNum(g)} 金币` },
  { id: 'w_laser', week: true, ev: 'laser', goals: [40, 60], base: 3000, text: g => `本周发射能量炮 ${g} 次` },
  { id: 'w_chest', week: true, ev: 'catch', fish: 'chest', goals: [10, 15], base: 3500, text: g => `本周捕获宝箱鱼 ${g} 条` },
  { id: 'w_golden', week: true, ev: 'goldcatch', goals: [150, 250], base: 3000, text: g => `本周在黄金时刻捕获 ${g} 条鱼` },
  { id: 'w_combo', week: true, ev: 'combo', max: true, goals: [50, 80], base: 3000, text: g => `本周达成 ${g} 连击` },
  { id: 'w_big', week: true, ev: 'big', goals: [60, 100], base: 3000, text: g => `本周触发“大丰收” ${g} 次` },
  { id: 'w_deep', week: true, ev: 'deepboss', goals: [2, 4], base: 5000, ok: () => statVal('deepMax') >= 2, text: g => `在深度 2 以上击败 Boss ${g} 次` },
  { id: 'w_up', week: true, ev: 'upbuy', goals: [2, 3], base: 3000, text: g => `本周强化炮台 ${g} 次` },
];
// 赛季（免费通行证）：每 28 天一期，30 级，每级 300 积分；做任务、打 Boss 拿积分
const SEASON_TIERS = 30, SEASON_TIER_PTS = 300;
const SEASON_PTS = { day: 100, week: 400, boss: 10 };
const EPOCH_DAY = Date.UTC(2026, 10, 30) / 864e5; // 2026-11-30（周一）= 第 1 赛季第 1 天
const dayNum = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const weekIdx = () => Math.floor((dayNum() - EPOCH_DAY) / 7);
const seasonIdx = () => Math.floor((dayNum() - EPOCH_DAY) / 28);
const seasonDaysLeft = () => 28 - (((dayNum() - EPOCH_DAY) % 28) + 28) % 28;
const seasonTier = () => Math.floor(save.season.pts / SEASON_TIER_PTS);
// 赛季限定皮肤：4 款轮换，第 30 级奖励，拿到永久拥有
const SEASON_SKINS = [
  { id: 'ss_tide', name: '潮汐炮', season: true, col: '#3fd0ff', bullet: 'orb', trail: '#bff4ff', desc: '赛季限定 · 潮汐' },
  { id: 'ss_fest', name: '珊瑚节炮', season: true, col: '#ff7ad9', bullet: 'star', trail: '#ffd1f2', desc: '赛季限定 · 珊瑚节' },
  { id: 'ss_star', name: '星海炮', season: true, col: '#8f8bff', bullet: 'spark', trail: '#d7d5ff', desc: '赛季限定 · 星海' },
  { id: 'ss_gold', name: '熔金炮', season: true, col: '#ffb000', bullet: 'flame', trail: '#fff0a0', desc: '赛季限定 · 熔金' },
];
SEASON_SKINS.forEach(s => { s.price = 0; SKINS.push(s); });
// 七日启航限定：第 7 天全部完成后领取
SKINS.push({ id: 'voyage', name: '启航炮', price: 0, limited: true, col: '#3ff0b0', bullet: 'star', trail: '#c8ffe8', desc: '七日启航限定' });
const seasonSkin = () => SEASON_SKINS[((seasonIdx() % SEASON_SKINS.length) + SEASON_SKINS.length) % SEASON_SKINS.length];

/* ---------------- 金币用途：皮肤升星 / 称号 / Boss 号角 ----------------
 * 升星和称号只改外观，不影响数值；号角花金币立刻召唤当前海域的 Boss（价格按最高炮倍算，不会变成赚钱手段） */
const SKIN_STAR_MAX = 5, SKIN_STAR_K = [1, 2, 4, 8, 16]; // 第 n 颗星的价格 = 基础价 × K[n]
const skinStar = id => clamp((save.skinStar || {})[id] | 0, 0, SKIN_STAR_MAX);
const starBase = s => (s.season || s.limited ? 100000 : s.req ? 150000 : Math.max(20000, s.price));
const starCost = (s, n = skinStar(s.id)) => starBase(s) * SKIN_STAR_K[n];
const SKIN_STAR_FX = ['子弹变大', '全炮倍拖尾', '网花', '炮台光环', '金色光环']; // ★1..★5 依次解锁的效果
function upSkinStar(s) {
  if (!s || !save.skins.includes(s.id)) { toast('先获得这款皮肤才能升星'); return; }
  const n = skinStar(s.id);
  if (n >= SKIN_STAR_MAX) { toast(`${s.name} 已经满星`); return; }
  const cost = starCost(s, n);
  if (save.coins < cost) { toast(`金币不足，升星需要 ${cost.toLocaleString()}`); return; }
  save.coins -= cost; save.skinStar[s.id] = n + 1;
  sfx.level(); toast(`${s.name} 升到 ★${n + 1}：${SKIN_STAR_FX[n]}`); persist();
}
// 称号：买下后可以随时切换，显示在等级旁边和主页
const TITLES = [
  { id: 't0', name: '见习炮手', price: 0, col: '#cfe8ff' },
  { id: 't1', name: '捕鱼好手', price: 20000, col: '#7dffb0' },
  { id: 't2', name: '珊瑚领主', price: 100000, col: '#ff8fa3' },
  { id: 't3', name: '深海富商', price: 300000, col: '#7fe3ff' },
  { id: 't4', name: '深渊之主', price: 1000000, col: '#5ff3e0' },
  { id: 't5', name: '冰海霸主', price: 3000000, col: '#c8f4ff' },
  { id: 't6', name: '熔岩王者', price: 10000000, col: '#ff9a4a' },
  { id: 't7', name: '七海传说', price: 50000000, col: '#ffd84a', glow: true },
  { id: 't8', name: '海洋之神', price: 200000000, col: null, rainbow: true, glow: true },
];
const curTitle = () => TITLES.find(t => t.id === save.title) || TITLES[0];
const titleCol = t => (t.rainbow ? hueHex((game.time * 90) % 360) : t.col);
function buyTitle(t) {
  if (!t) return;
  if (save.titles.includes(t.id)) { save.title = t.id; sfx.click(); persist(); return; }
  if (save.coins < t.price) { toast(`金币不足，还差 ${(t.price - save.coins).toLocaleString()}`); return; }
  save.coins -= t.price; save.titles.push(t.id); save.title = t.id;
  sfx.big(); toast(`获得称号「${t.name}」！`); persist();
}
// Boss 号角：价格 = 当前海域 Boss 倍数 × 已解锁的最高炮倍 × 0.5 × 深度奖励系数（整百）
const hornCost = () => Math.max(100, Math.round(byId(curArea().boss).mult * BETS[maxBetIdx()] * 0.5 * rwK(curDepth()) / 100) * 100);
const bossAlive = () => fishes.some(f => f.t.boss && !f.dead && !f.gone);
function useHorn() {
  if (game.tideT > 0) { toast('鱼潮中不能召唤 Boss'); return; }
  if (bossAlive()) { toast('Boss 已经在场上了'); return; }
  const cost = hornCost();
  if (save.coins < cost) { toast(`召唤 Boss 需要 ${cost.toLocaleString()} 金币`); return; }
  if (!(game.hornArm > game.time)) { // 第一次点只是确认，3 秒内再点一次才花钱
    game.hornArm = game.time + 3;
    toast(`再点一次：花 ${cost.toLocaleString()} 金币立刻召唤 ${byId(curArea().boss).name}`); return;
  }
  game.hornArm = 0; save.coins -= cost; addStat('horn');
  spawnBoss(); game.bossTimer = Math.max(game.bossTimer, 70); persist();
}
/* ---------------- 留存：离线收益 / 回归礼包 / 七日启航 / 在线宝箱 / 下一个目标 ---------------- */
// 离线收益：离开 10 分钟以上，按“每小时 100 × 等级”算，最多累计 8 小时；离开 3 天以上再送回归礼包
const OFFLINE_MIN_MS = 10 * 60e3, OFFLINE_CAP_H = 8, COMEBACK_DAYS = 3;
const offlineRate = () => Math.round(100 * save.level * (1 + aquaBonus())); // 水族馆最多再 +60%
const comebackGift = () => 3000 * (1 + Math.floor(save.level / 5));
function computeOffline(last = LAST_SEEN, now = Date.now()) {
  if (!last || now - last < OFFLINE_MIN_MS) return;
  const away = now - last, hrs = Math.min(OFFLINE_CAP_H, away / 3.6e6), days = Math.floor(away / 864e5);
  game.offline = { amt: Math.round(hrs * offlineRate() / 10) * 10, away, days, back: days >= COMEBACK_DAYS ? comebackGift() : 0 };
}
function claimOffline(mult) {
  const o = game.offline; if (!o) return;
  game.offline = null; game.panel = null;
  const amt = o.amt * mult + o.back;
  save.coins += amt; sfx.big(); toast(`领取 +${amt.toLocaleString()} 金币`); persist();
}
function fmtAway(ms) {
  const m = Math.floor(ms / 60e3), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d >= 1 ? `${d} 天 ${h % 24} 小时` : h >= 1 ? `${h} 小时 ${m % 60} 分钟` : `${m} 分钟`;
}
function drawOfflinePanel(c) {
  const o = game.offline; if (!o) { game.panel = null; return; }
  c.fillStyle = 'rgba(0,10,20,0.7)'; c.fillRect(0, 0, W, H);
  addBtn(0, 0, W, H, () => {});
  const x = 330, y = 160, w = 620, h = o.back ? 400 : 340;
  c.fillStyle = 'rgba(8,40,72,0.97)'; rrect(c, x, y, w, h, 26); c.fill();
  c.strokeStyle = '#ffd84a'; c.lineWidth = 3; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, o.back ? '欢迎回来！' : '离线收益', W / 2, y + 48, 34, '#fff');
  c.font = `500 17px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText(`你离开了 ${fmtAway(o.away)}，小潜艇一直在帮你捕鱼`, W / 2, y + 96);
  drawCoin(c, W / 2 - 110, y + 150, 20, game.time * 3);
  c.textAlign = 'left'; outlinedText(c, `+${o.amt.toLocaleString()}`, W / 2 - 80, y + 151, 38, '#ffe066');
  c.textAlign = 'center'; c.font = `500 13px ${FONT}`; c.fillStyle = '#7fa8c8';
  const ab = Math.round(aquaBonus() * 100);
  c.fillText(`每小时 ${offlineRate().toLocaleString()}（随等级提高${ab ? `，水族馆 +${ab}%` : ''}），最多累计 ${OFFLINE_CAP_H} 小时`, W / 2, y + 192);
  let by = y + 226;
  if (o.back) {
    c.fillStyle = 'rgba(255,210,80,0.14)'; rrect(c, x + 60, by - 6, w - 120, 50, 14); c.fill();
    outlinedText(c, `回归礼包 +${o.back.toLocaleString()}`, W / 2, by + 19, 22, '#ffd84a', '#5a3000', 800);
    by += 66;
  }
  const canAd = adLeft() > 0;
  btn(c, canAd ? W / 2 - 250 : W / 2 - 110, by + 10, 220, 58, '领取', () => claimOffline(1), 'green', 24);
  if (canAd) btn(c, W / 2 + 10, by + 10, 240, 58, '▶ 看视频领双倍', () => showAd('offline', () => claimOffline(2)), 'gold', 21);
}

/* ---------------- 水族馆：把精通 ★1 的鱼买进鱼缸养着看，展示的鱼和装饰提高离线收益 ---------------- */
// 全部是明码标价的金币消耗，没有随机；离线收益加成 = 每条展示的鱼 +5%、每件装饰 +3%，最多 +60%
const AQUA_SLOT_COST = [10000, 25000, 50000, 100000, 200000, 400000]; // 展示位 4 → 10
const AQUA_DECO = [
  { id: 'coral', name: '红珊瑚', cost: 3000 },
  { id: 'anemone', name: '海葵', cost: 6000 },
  { id: 'chest', name: '沉底宝箱', cost: 12000 },
  { id: 'castle', name: '小城堡', cost: 25000 },
  { id: 'wreck', name: '小沉船', cost: 50000 },
  { id: 'pearl', name: '珍珠贝', cost: 100000 },
];
const AQUA_TANK = { x: 240, y: 128, w: 800, h: 246 };
const aquaFishCost = t => Math.max(2000, t.mult * 300);
const aquaOk = t => starsOf(t) >= 1;
const aquaBonus = () => Math.min(0.6, 0.05 * save.aqua.show.length + 0.03 * save.aqua.deco.length);
// 两次点击确认：第一次点只提示价格，3 秒内再点同一个才花钱
function aquaConfirm(key, msg) {
  if (game.aquaArm === key && game.time < game.aquaArmT) { game.aquaArm = null; return true; }
  game.aquaArm = key; game.aquaArmT = game.time + 3; toast(msg); return false;
}
const aquaArmed = key => game.aquaArm === key && game.time < game.aquaArmT;
function aquaTapFish(t) {
  const a = save.aqua;
  if (!save.caught[t.id]) { toast('还没捕获过这种鱼'); return; }
  if (!a.own.includes(t.id)) {
    if (!aquaOk(t)) { toast(`${t.name}精通 ★1 后才能养（再捕获 ${starGoals(t)[0] - (save.caught[t.id] || 0)} 条）`); return; }
    const cost = aquaFishCost(t);
    if (save.coins < cost) { toast(`需要 ${cost.toLocaleString()} 金币`); return; }
    if (!aquaConfirm('f_' + t.id, `再点一次：花 ${cost.toLocaleString()} 金币把${t.name}放进水族馆`)) return;
    save.coins -= cost; a.own.push(t.id); addStat('aqua');
    if (a.show.length < a.slots) a.show.push(t.id);
    toast(a.show.includes(t.id) ? `${t.name}住进鱼缸了！` : `${t.name}已买下，展示位满了，先放在仓库`);
    sfx.big(); persist(); return;
  }
  const i = a.show.indexOf(t.id);
  if (i >= 0) { a.show.splice(i, 1); toast(`${t.name}收进仓库`); }
  else if (a.show.length >= a.slots) { toast(`展示位满了（${a.slots} 个），先收起一条或扩建鱼缸`); return; }
  else { a.show.push(t.id); toast(`${t.name}放进鱼缸展示`); }
  sfx.coin(); persist();
}
function aquaTapDeco(d) {
  const a = save.aqua;
  if (a.deco.includes(d.id)) { toast(`${d.name}已经摆在鱼缸里了`); return; }
  if (save.coins < d.cost) { toast(`需要 ${d.cost.toLocaleString()} 金币`); return; }
  if (!aquaConfirm('d_' + d.id, `再点一次：花 ${d.cost.toLocaleString()} 金币买${d.name}`)) return;
  save.coins -= d.cost; a.deco.push(d.id); toast(`${d.name}摆好了！离线收益 +3%`); sfx.big(); persist();
}
function aquaExpand() {
  const a = save.aqua, cost = AQUA_SLOT_COST[a.slots - 4];
  if (cost == null) return;
  if (save.coins < cost) { toast(`扩建需要 ${cost.toLocaleString()} 金币`); return; }
  if (!aquaConfirm('slot', `再点一次：花 ${cost.toLocaleString()} 金币扩建到 ${a.slots + 1} 个展示位`)) return;
  save.coins -= cost; a.slots++; toast(`鱼缸扩建完成：${a.slots} 个展示位`); sfx.big(); persist();
}
// 鱼缸里每条鱼按自己的李萨如曲线游（不存状态，由时间算出位置）
function aquaFishPos(id) {
  const t = byId(id), T = AQUA_TANK, L = clamp(t.len, 40, 130), k = game.time;
  const i = Math.max(0, save.aqua.own.indexOf(id)); // 按买下的顺序定游动路线，收起 / 放出别的鱼时不会跳位置
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const w1 = 0.13 + (h % 7) * 0.018, w2 = 0.31 + (h % 5) * 0.05, p1 = h + i * 2.1, p2 = h * 0.7;
  const ax = T.w / 2 - L / 2 - 20, ay = (T.h - 70) / 2 - L * 0.2;
  const x = T.x + T.w / 2 + ax * Math.sin(w1 * k + p1);
  const y = T.y + 18 + (T.h - 70) / 2 + ay * Math.sin(w2 * k + p2) * (0.6 + 0.4 * ((i % 3) / 2));
  const vx = Math.cos(w1 * k + p1), vy = w2 * ay * Math.cos(w2 * k + p2) / (w1 * ax + 1);
  return { t, x, y, L, dir: vx >= 0 ? 1 : -1, tilt: clamp(vy, -0.4, 0.4) * 0.5, wag: Math.sin(k * (6 + (h % 4)) + h) };
}
function drawDeco(c, id, x, y, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (id === 'coral') {
    c.strokeStyle = '#ff5a6a'; c.lineCap = 'round';
    const br = (x0, y0, a, len, w, d) => {
      const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
      c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      if (d > 0) { br(x1, y1, a - 0.5, len * 0.72, w * 0.7, d - 1); br(x1, y1, a + 0.45, len * 0.7, w * 0.7, d - 1); }
    };
    br(0, 0, -Math.PI / 2, 22, 7, 3);
  } else if (id === 'anemone') {
    for (let i = 0; i < 9; i++) {
      const bx = -18 + i * 4.5, sw = Math.sin(game.time * 2 + i) * 6;
      c.strokeStyle = i % 2 ? '#ff9ad0' : '#c86ae8'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx + sw, -22, bx + sw * 1.6, -40 - (i % 3) * 5); c.stroke();
    }
    c.fillStyle = '#7a3a8a'; c.beginPath(); c.ellipse(0, 0, 22, 7, 0, 0, TAU); c.fill();
  } else if (id === 'chest') {
    c.fillStyle = '#8a5418'; rrect(c, -24, -26, 48, 26, 4); c.fill();
    c.fillStyle = '#b8782a'; c.beginPath(); c.ellipse(0, -26, 24, 10, 0, Math.PI, TAU); c.fill();
    c.strokeStyle = '#ffd84a'; c.lineWidth = 3; c.strokeRect(-24, -26, 48, 26);
    c.fillStyle = '#ffd84a'; c.fillRect(-4, -30, 8, 10);
    c.globalAlpha = 0.6 + 0.4 * Math.sin(game.time * 3);
    c.fillStyle = '#fff2a0'; c.beginPath(); c.arc(10, -14, 3, 0, TAU); c.arc(-12, -10, 2, 0, TAU); c.fill();
  } else if (id === 'castle') {
    c.fillStyle = '#c9b48a';
    c.fillRect(-34, -40, 20, 40); c.fillRect(14, -40, 20, 40); c.fillRect(-16, -58, 32, 58);
    for (const [bx, by, bw] of [[-34, -40, 20], [14, -40, 20], [-16, -58, 32]]) for (let i = 0; i < bw; i += 8) c.fillRect(bx + i, by - 6, 5, 6);
    c.fillStyle = '#3a2a1a'; c.beginPath(); c.arc(0, -10, 8, Math.PI, TAU); c.rect(-8, -10, 16, 10); c.fill();
    c.fillStyle = '#ff5a4a'; c.beginPath(); c.moveTo(0, -78); c.lineTo(14, -72); c.lineTo(0, -66); c.closePath(); c.fill();
    c.strokeStyle = '#6a5a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -58); c.lineTo(0, -78); c.stroke();
  } else if (id === 'wreck') {
    c.rotate(-0.15);
    c.fillStyle = '#5a3a22'; c.beginPath(); c.moveTo(-50, -26); c.lineTo(46, -26); c.lineTo(34, 0); c.lineTo(-40, 0); c.closePath(); c.fill();
    c.strokeStyle = '#3a2412'; c.lineWidth = 2; for (let i = -40; i < 40; i += 12) { c.beginPath(); c.moveTo(i, -26); c.lineTo(i + 3, 0); c.stroke(); }
    c.strokeStyle = '#4a3020'; c.lineWidth = 4; c.beginPath(); c.moveTo(-6, -26); c.lineTo(-10, -70); c.stroke();
    c.fillStyle = 'rgba(230,220,200,0.55)'; c.beginPath(); c.moveTo(-9, -66); c.lineTo(16, -52); c.lineTo(-7, -40); c.closePath(); c.fill();
  } else if (id === 'pearl') {
    const op = 0.35 + 0.15 * Math.sin(game.time * 1.5);
    c.fillStyle = '#e8d8f0'; c.beginPath(); c.ellipse(0, 0, 28, 10, 0, 0, Math.PI); c.fill();
    c.save(); c.rotate(-op); c.fillStyle = '#d2bfe0'; c.beginPath(); c.ellipse(24, 0, 28, 10, 0, Math.PI, TAU); c.fill(); c.restore();
    const g = c.createRadialGradient(-3, -9, 1, 0, -6, 10); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#f0d8ff');
    c.fillStyle = g; c.beginPath(); c.arc(0, -6, 8, 0, TAU); c.fill();
    c.globalAlpha = 0.4 + 0.4 * Math.sin(game.time * 4); c.fillStyle = '#fff'; c.beginPath(); c.arc(-3, -9, 2.5, 0, TAU); c.fill();
  }
  c.restore();
}
const AQUA_DECO_X = { coral: 300, anemone: 420, chest: 560, wreck: 760, castle: 900, pearl: 972 };
function drawAquaTank(c) {
  const T = AQUA_TANK, a = save.aqua;
  c.save(); rrect(c, T.x, T.y, T.w, T.h, 16); c.clip();
  const g = c.createLinearGradient(0, T.y, 0, T.y + T.h);
  g.addColorStop(0, '#2aa8d8'); g.addColorStop(0.6, '#0f5f9a'); g.addColorStop(1, '#0a3a66');
  c.fillStyle = g; c.fillRect(T.x, T.y, T.w, T.h);
  c.globalAlpha = 0.12; c.fillStyle = '#ffffff'; // 光柱
  for (let i = 0; i < 4; i++) {
    const bx = T.x + 120 + i * 190 + Math.sin(game.time * 0.4 + i) * 20;
    c.beginPath(); c.moveTo(bx, T.y); c.lineTo(bx + 50, T.y); c.lineTo(bx + 130, T.y + T.h); c.lineTo(bx + 40, T.y + T.h); c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
  const sy = T.y + T.h - 30; // 沙地
  c.fillStyle = '#d8b878'; c.beginPath(); c.moveTo(T.x, sy + 8);
  for (let x = 0; x <= T.w; x += 40) c.lineTo(T.x + x, sy + 6 * Math.sin(x * 0.02));
  c.lineTo(T.x + T.w, T.y + T.h); c.lineTo(T.x, T.y + T.h); c.closePath(); c.fill();
  for (const id of a.deco) drawDeco(c, id, AQUA_DECO_X[id], sy + 10);
  for (let i = 0; i < 10; i++) { // 气泡
    const k = (game.time * (0.18 + (i % 3) * 0.05) + i * 0.37) % 1;
    c.globalAlpha = 0.5 * (1 - k); c.strokeStyle = '#e0f6ff'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(T.x + 60 + i * 76 + Math.sin(k * 9 + i) * 6, sy - k * (T.h - 30), 3 + (i % 3), 0, TAU); c.stroke();
  }
  c.globalAlpha = 1;
  const order = a.show.map((id, i) => aquaFishPos(id)).sort((p, q) => q.L - p.L); // 大鱼先画，小鱼不会被挡住
  order.forEach(p => {
    const id = p.t.id;
    c.save(); c.translate(p.x, p.y); c.rotate(p.tilt * p.dir); if (p.dir < 0) c.scale(-1, 1);
    if (game.aquaPoke && game.aquaPoke.id === id) { const k = game.time - game.aquaPoke.t; if (k < 0.5) c.scale(1 + 0.25 * Math.sin(k * TAU * 2) * (1 - k * 2), 1); }
    drawBody(c, p.t, p.L, p.wag);
    c.restore();
  });
  if (!a.show.length) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, '鱼缸还空着：鱼种精通 ★1 后可以在下面买来养', T.x + T.w / 2, T.y + T.h / 2 - 20, 20, '#e8f6ff');
  }
  const pk = game.aquaPoke; // 点鱼：头顶冒出名字
  if (pk && game.time - pk.t < 1.6) {
    const i = a.show.indexOf(pk.id);
    if (i >= 0) {
      const p = aquaFishPos(pk.id);
      c.globalAlpha = Math.min(1, 2 * (1.6 - (game.time - pk.t)));
      c.textAlign = 'center';
      outlinedText(c, `${p.t.name}  已捕获 ${(save.caught[pk.id] || 0).toLocaleString()} 条`, p.x, p.y - p.L * 0.4 - 18, 16, '#fff');
      c.globalAlpha = 1;
    }
  }
  c.restore();
  c.strokeStyle = '#bfe8ff'; c.lineWidth = 4; rrect(c, T.x, T.y, T.w, T.h, 16); c.stroke();
  addBtn(T.x, T.y, T.w, T.h, () => { // 点鱼缸：最近的那条鱼抖一下
    let best = null, bd = 1e9;
    a.show.forEach((id, i) => { const p = aquaFishPos(id), d = Math.hypot(p.x - game.tapX, p.y - game.tapY); if (d < bd) { bd = d; best = id; } });
    if (best && bd < 120) { game.aquaPoke = { id: best, t: game.time }; sfx.coin(); }
  });
}
function drawAquaPanel(c) {
  panelFrame(c, '水族馆');
  const a = save.aqua, T = AQUA_TANK;
  drawAquaTank(c);
  const by = T.y + T.h + 20;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  outlinedText(c, `展示 ${a.show.length}/${a.slots}   装饰 ${a.deco.length}/${AQUA_DECO.length}   离线收益 +${Math.round(aquaBonus() * 100)}%`, T.x + 4, by, 18, '#cfe8ff');
  const sc = AQUA_SLOT_COST[a.slots - 4];
  if (sc != null) btn(c, T.x + T.w - 236, by - 17, 236, 34, aquaArmed('slot') ? '再点确认扩建' : `扩建展示位 ${fmtNum(sc)}`, aquaExpand, save.coins >= sc ? 'gold' : 'gray', 16);
  const tab = game.aquaTab || 'fish', ty = by + 34;
  btn(c, T.x, ty - 15, 100, 30, '鱼', () => { game.aquaTab = 'fish'; }, tab === 'fish' ? 'green' : 'gray', 16);
  btn(c, T.x + 110, ty - 15, 100, 30, '装饰', () => { game.aquaTab = 'deco'; }, tab === 'deco' ? 'green' : 'gray', 16);
  c.textAlign = 'left'; c.font = `500 ${hudSize(13)}px ${FONT}`; c.fillStyle = '#7fa8c8';
  c.fillText(tab === 'fish' ? '点鱼买下 / 放进鱼缸 / 收回仓库；每条展示 +5% 离线收益' : '每件装饰 +3% 离线收益（合计最多 +60%）', T.x + 226, ty);
  const gy = ty + 22;
  if (tab === 'fish') {
    FISH.forEach((t, i) => {
      const x = T.x + 4 + (i % 8) * 100, y = gy + Math.floor(i / 8) * 64, w = 94, h = 60;
      const caught = !!save.caught[t.id], own = a.own.includes(t.id), show = a.show.includes(t.id), ok = caught && aquaOk(t);
      c.fillStyle = show ? 'rgba(60,200,120,0.25)' : own ? 'rgba(90,160,255,0.2)' : 'rgba(0,0,0,0.3)'; rrect(c, x, y, w, h, 10); c.fill();
      if (show || aquaArmed('f_' + t.id)) { c.strokeStyle = show ? '#7dffb0' : '#ffd84a'; c.lineWidth = 2; c.stroke(); }
      drawIcon(c, t, x + w / 2, y + 22, 78, 30, !caught);
      const cost = aquaFishCost(t);
      const [txt, col] = !caught ? ['???', '#6a8aa8'] : show ? ['展示中', '#7dffb0'] : own ? ['仓库', '#9cc8ff'] :
        !ok ? ['需 ★1', '#8a9aa8'] : aquaArmed('f_' + t.id) ? ['再点确认', '#ffd84a'] : [fmtNum(cost), save.coins >= cost ? '#ffe066' : '#c08a6a'];
      c.textAlign = 'center'; outlinedText(c, txt, x + w / 2, y + 48, 13, col);
      addBtn(x, y, w, h, () => aquaTapFish(t));
    });
  } else {
    AQUA_DECO.forEach((d, i) => {
      const x = T.x + 4 + i * 133, y = gy, w = 126, h = 188, has = a.deco.includes(d.id);
      c.fillStyle = has ? 'rgba(60,200,120,0.22)' : 'rgba(0,0,0,0.3)'; rrect(c, x, y, w, h, 12); c.fill();
      if (has || aquaArmed('d_' + d.id)) { c.strokeStyle = has ? '#7dffb0' : '#ffd84a'; c.lineWidth = 2; c.stroke(); }
      drawDeco(c, d.id, x + w / 2, y + 110, 1.1);
      c.textAlign = 'center';
      outlinedText(c, d.name, x + w / 2, y + 136, 17, '#fff');
      outlinedText(c, has ? '已摆放' : aquaArmed('d_' + d.id) ? '再点确认' : fmtNum(d.cost), x + w / 2, y + 164, 15, has ? '#7dffb0' : save.coins >= d.cost ? '#ffe066' : '#c08a6a');
      addBtn(x, y, w, h, () => aquaTapDeco(d));
    });
  }
}

// 七日启航：每天解锁 3 个任务（看累计数据，可以提前做，进度保留），第 7 天全部完成送限定皮肤“启航炮”
const JOURNEY = [
  [['catch', 30, '捕获任意鱼 30 条'], ['level', 3, '达到 Lv.3'], ['laser', 1, '发射 1 次能量炮']],
  [['catch', 150, '累计捕获 150 条鱼'], ['boss', 1, '击败 1 个 Boss'], ['level', 6, '达到 Lv.6']],
  [['areas', 2, '去过 2 个海域'], ['chest', 1, '捕获 1 条宝箱鱼'], ['maxCombo', 15, '达成 15 连击']],
  [['upSum', 2, '炮台强化累计 2 级'], ['species', 12, '图鉴收集 12 种鱼'], ['level', 10, '达到 Lv.10']],
  [['boss', 5, '累计击败 5 个 Boss'], ['stars', 3, '获得 3 颗精通星'], ['chain', 3, '触发 3 次闪电链']],
  [['deepMax', 2, '任一海域到达深度 2'], ['catch', 1000, '累计捕获 1000 条鱼'], ['level', 14, '达到 Lv.14']],
  [['species', 16, '图鉴收集 16 种鱼'], ['boss', 10, '累计击败 10 个 Boss'], ['stars', 8, '获得 8 颗精通星']],
];
const jTaskReward = d => 400 * d, jDayBonus = d => (d < 7 ? 1000 * d : 20000);
function journeyDay() {
  if (save.journey.start == null) { save.journey.start = dayNum(); persist(); }
  return Math.max(1, dayNum() - save.journey.start + 1);
}
const jGot = k => !!save.journey.got[k];
const jDone = (d, i) => { const [k, g] = JOURNEY[d - 1][i]; return statVal(k) >= g; };
const jCanTask = (d, i) => journeyDay() >= d && !jGot(`${d}-${i}`) && jDone(d, i);
const jCanBonus = d => journeyDay() >= d && !jGot(`${d}-b`) && [0, 1, 2].every(i => jGot(`${d}-${i}`));
const journeyDone = () => jGot('7-b');
const journeyReady = () => { for (let d = 1; d <= 7; d++) { if (jCanBonus(d)) return true; for (let i = 0; i < 3; i++) if (jCanTask(d, i)) return true; } return false; };
function claimJourney(d, i) {
  if (!jCanTask(d, i)) return;
  save.journey.got[`${d}-${i}`] = 1; const amt = jTaskReward(d);
  save.coins += amt; sfx.coin(); toast(`七日启航 +${amt.toLocaleString()} 金币`); persist();
}
function claimJourneyBonus(d) {
  if (!jCanBonus(d)) return;
  save.journey.got[`${d}-b`] = 1; save.coins += jDayBonus(d);
  if (d === 7 && !save.skins.includes('voyage')) { save.skins.push('voyage'); save.skin = 'voyage'; toast('获得限定皮肤「启航炮」！已经换上'); }
  else toast(`第 ${d} 天全部完成 +${jDayBonus(d).toLocaleString()} 金币`);
  sfx.big(); persist();
}
function drawJourneyPanel(c) {
  panelFrame(c, '七日启航');
  const today = journeyDay();
  if (!game.jDay) game.jDay = Math.min(7, today);
  for (let d = 1; d <= 7; d++) {
    const x = 252 + (d - 1) * 112, sel = game.jDay === d, open = today >= d;
    btn(c, x, 128, 104, 46, `第${d}天`, () => { game.jDay = d; }, sel ? 'gold' : open ? 'blue' : 'gray', 18);
    if (jCanBonus(d) || [0, 1, 2].some(i => jCanTask(d, i))) redDot(c, x + 98, 132);
    if (jGot(`${d}-b`)) { c.textAlign = 'center'; outlinedText(c, '✔', x + 14, 132, 15, '#7dffb0'); }
  }
  const d = game.jDay, open = today >= d;
  c.textAlign = 'center'; c.font = `500 14px ${FONT}`; c.fillStyle = open ? '#9cc8e8' : '#ffcf7a';
  c.fillText(open ? `今天是启航第 ${Math.min(today, 7)} 天` : `还有 ${d - today} 天解锁领取；任务可以先做，进度会保留`, W / 2, 192);
  JOURNEY[d - 1].forEach(([k, goal, desc], i) => {
    const x = 262, y = 206 + i * 88, w = 756, h = 78, v = statVal(k), got = jGot(`${d}-${i}`), can = jCanTask(d, i);
    c.fillStyle = can ? 'rgba(255,210,80,0.14)' : 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 14); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'middle';
    outlinedText(c, desc, x + 20, y + 26, 20, got ? '#8fa' : '#fff', '#0a2540', 800);
    c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, x + 20, y + 50, 320, 10, 5); c.fill();
    c.fillStyle = '#7dffb0'; rrect(c, x + 20, y + 50, Math.max(10, 320 * Math.min(1, v / goal)), 10, 5); c.fill();
    c.font = `600 13px ${FONT}`; c.fillStyle = '#cfe8ff'; c.fillText(`${fmtNum(Math.min(v, goal))}/${fmtNum(goal)}`, x + 352, y + 55);
    outlinedText(c, `+${fmtNum(jTaskReward(d))}`, x + 470, y + 39, 20, '#ffe066', '#0a2540', 800);
    const bx = x + w - 150, by = y + 18;
    if (got) btn(c, bx, by, 130, 42, '已领取', null, 'gray', 17);
    else if (can) btn(c, bx, by, 130, 42, '领取', () => claimJourney(d, i), 'gold', 19);
    else btn(c, bx, by, 130, 42, open ? '进行中' : '未解锁', null, 'gray', 17);
  });
  // 当天全部完成的奖励
  const y = 474, gotB = jGot(`${d}-b`), canB = jCanBonus(d);
  c.fillStyle = d === 7 ? 'rgba(63,240,176,0.12)' : 'rgba(255,210,80,0.1)'; rrect(c, 262, y, 756, 112, 16); c.fill();
  c.textAlign = 'left'; c.textBaseline = 'middle';
  outlinedText(c, `第 ${d} 天 3 个任务全部完成`, 290, y + 34, 20, '#fff', '#0a2540', 800);
  if (d === 7) {
    c.save(); c.translate(730, y + 92); c.scale(0.62, 0.62);
    drawTurret(c, 0, 0, -Math.PI / 2 + Math.sin(game.time * 1.5) * 0.4, 3, SKINS.find(s => s.id === 'voyage'), 0, null);
    c.restore();
    outlinedText(c, '限定皮肤「启航炮」+ 2 万金币', 290, y + 74, 18, '#3ff0b0', '#0a2540', 800);
  } else outlinedText(c, `+${fmtNum(jDayBonus(d))} 金币`, 290, y + 74, 20, '#ffe066', '#0a2540', 800);
  if (gotB) btn(c, 848, y + 32, 150, 48, '已领取', null, 'gray', 18);
  else btn(c, 848, y + 32, 150, 48, canB ? '领取' : '未完成', canB ? () => claimJourneyBonus(d) : null, canB ? 'gold' : 'gray', 20);
  c.textAlign = 'center'; c.font = `500 14px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('每天解锁一组任务，7 天全部完成送限定皮肤「启航炮」', W / 2, 618);
}

// 每日在线宝箱：今天累计玩够 3 / 8 / 15 / 30 分钟各开一个，第二天重置
const ONLINE_MIN = [3, 8, 15, 30], ONLINE_K = [1, 2, 3, 5];
function onlineState() {
  const d = todayStr();
  if (save.online.day !== d) save.online = { day: d, sec: 0, got: 0 };
  return save.online;
}
const onlineDone = () => onlineState().got >= ONLINE_MIN.length;
const onlineReward = i => 200 * (1 + Math.floor(save.level / 5)) * ONLINE_K[i];
const onlineLeft = () => { const o = onlineState(); return o.got >= ONLINE_MIN.length ? 0 : Math.max(0, ONLINE_MIN[o.got] * 60 - o.sec); };
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function claimOnline() {
  const o = onlineState(); if (o.got >= ONLINE_MIN.length) return;
  const left = onlineLeft();
  if (left > 0) { toast(`再玩 ${fmtTime(left)} 就能开在线宝箱（今天第 ${o.got + 1}/${ONLINE_MIN.length} 个）`); return; }
  const amt = onlineReward(o.got); o.got++;
  save.coins += amt; const b = ui('chest');
  burst(b.x, b.y, '#ffe27a', 24, 220, 0.6, 4); sfx.big();
  toast(o.got < ONLINE_MIN.length ? `在线宝箱 +${amt.toLocaleString()}，下一个在 ${ONLINE_MIN[o.got]} 分钟` : `在线宝箱 +${amt.toLocaleString()}，今天的宝箱都开完了`); persist();
}
function drawOnlineChest(c) {
  if (onlineDone()) return;
  const b = ui('chest'), left = onlineLeft(), ready = left <= 0, o = onlineState();
  const bob = ready ? Math.sin(game.time * 8) * 3 : 0;
  c.fillStyle = 'rgba(4,24,48,0.72)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
  if (ready) { c.globalAlpha = 0.35 + 0.3 * Math.sin(game.time * 8); c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(b.x, b.y, b.r + 8, 0, TAU); c.fill(); c.globalAlpha = 1; }
  c.strokeStyle = ready ? '#ffd84a' : '#c8862a'; c.lineWidth = 2.5; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.stroke();
  // 进度环
  if (!ready) {
    const tot = ONLINE_MIN[o.got] * 60 - (o.got ? ONLINE_MIN[o.got - 1] * 60 : 0), k = 1 - left / tot;
    c.strokeStyle = '#ffd84a'; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, b.r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, Math.min(1, k))); c.stroke();
  }
  // 小宝箱
  const x = b.x, y = b.y - 2 + bob;
  c.fillStyle = '#c8862a'; rrect(c, x - 13, y - 4, 26, 15, 3); c.fill();
  c.fillStyle = '#e0a050'; rrect(c, x - 14, y - 12, 28, 9, 4); c.fill();
  c.fillStyle = '#ffd23f'; c.fillRect(x - 2, y - 8, 4, 8);
  c.strokeStyle = '#5a3410'; c.lineWidth = 1.5; rrect(c, x - 13, y - 4, 26, 15, 3); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, ready ? '领取!' : fmtTime(left), b.x, b.y + b.r + 12, 13, ready ? '#ffe066' : '#dff3ff', '#0a2540', 800);
}

// 主页“下一个目标”：给玩家一个马上能追的小目标
function nextGoal() {
  if (journeyReady()) return '七日启航有奖励没领，点左边的按钮领取';
  if (!journeyDone()) {
    const today = Math.min(7, journeyDay());
    for (let d = 1; d <= today; d++) for (let i = 0; i < 3; i++) {
      if (jGot(`${d}-${i}`) || jDone(d, i)) continue;
      const [k, g, desc] = JOURNEY[d - 1][i];
      return `${desc}（${fmtNum(Math.min(statVal(k), g))}/${fmtNum(g)}）`;
    }
  }
  const nb = BET_UNLOCK.findIndex(lv => lv > save.level);
  if (nb > 0) return `Lv.${BET_UNLOCK[nb]} 解锁 ${BETS[nb]} 倍炮台（还差 ${BET_UNLOCK[nb] - save.level} 级）`;
  const na = AREAS.find(a => a.unlock > save.level);
  if (na) return `Lv.${na.unlock} 解锁新海域「${na.name}」（还差 ${na.unlock - save.level} 级）`;
  const u = UPGRADES[0];
  if (upLv(u.id) < u.max) return `把威力强化到 ${upLv(u.id) + 1} 级（${fmtNum(upCost(u))} 金币），能潜得更深`;
  return `挑战更深的海域：现在最深到过第 ${statVal('deepMax')} 层`;
}
// 皮肤 ★4/★5：炮台周围转动的星环（★5 是金色、更多星星）
function drawStarAura(c, x, y, st, col) {
  if (st < 4) return;
  const gold = st >= 5, n = gold ? 10 : 6, R = 74, rot = game.time * 0.9;
  c.save();
  c.strokeStyle = 'rgba(10,37,64,0.5)'; c.lineWidth = 5; c.beginPath(); c.arc(x, y, R, Math.PI, TAU); c.stroke();
  c.strokeStyle = gold ? 'rgba(255,215,90,0.9)' : col; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, R, Math.PI, TAU); c.stroke();
  c.strokeStyle = 'rgba(10,37,64,0.8)'; c.lineWidth = 1.5;
  for (let i = 0; i < n; i++) {
    const a = rot + i * TAU / n, px = x + Math.cos(a) * R, py = y + Math.sin(a) * R;
    if (py > y + 4) continue; // 下半圈被底座挡住，不画
    const s = (gold ? 11 : 8) * (0.8 + 0.3 * Math.sin(game.time * 5 + i));
    c.fillStyle = gold ? '#ffe27a' : col;
    c.beginPath(); c.moveTo(px, py - s); c.lineTo(px + s * 0.3, py - s * 0.3); c.lineTo(px + s, py); c.lineTo(px + s * 0.3, py + s * 0.3);
    c.lineTo(px, py + s); c.lineTo(px - s * 0.3, py + s * 0.3); c.lineTo(px - s, py); c.lineTo(px - s * 0.3, py - s * 0.3); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}
// 海域：每个海域背景、鱼群比例、Boss 不同
const AREAS = [
  { id: 'reef', name: '珊瑚浅海', unlock: 1, boss: 'whale', desc: '温暖浅海，鱼群最密集',
    grad: ['#0b78b4', '#075189', '#04213f'], far: 'rgba(3,28,56,0.55)', sand: ['#c9a86a', '#7a5c33'], speck: 'rgba(255,240,200,0.25)',
    rock: ['#8aa0b0', '#3a4b5a'], weed: ['#2f8f4e', '#43b05e'], rayA: 1, weights: { bubble: 1.4, star: 1.2 } },
  { id: 'abyss', name: '深渊峡谷', unlock: 6, boss: 'squid', desc: '水母、灯笼鱼、炸弹鱼更多',
    grad: ['#0b3352', '#061a33', '#02060f'], far: 'rgba(1,8,20,0.7)', sand: ['#3b3552', '#14111e'], speck: 'rgba(160,255,240,0.25)',
    rock: ['#4a4f6a', '#15182a'], weed: ['#1f5f6b', '#2f7f8a'], rayA: 0.3, glow: true,
    weights: { lantern: 3, jelly: 3, bomb: 1.8, fry: 0.6, seahorse: 1.6 } },
  { id: 'ice', name: '冰封极海', unlock: 12, boss: 'crab', desc: '大白鲨、魔鬼鱼频繁出没',
    grad: ['#8fd3ee', '#3b88bb', '#123a63'], far: 'rgba(20,60,100,0.45)', sand: ['#eaf6fb', '#9bbfd3'], speck: 'rgba(255,255,255,0.6)',
    rock: ['#c8dceb', '#6b8aa3'], weed: ['#4fa89a', '#6fc8b8'], rayA: 1.4,
    weights: { shark: 2.4, ray: 1.8, puffer: 1.6, clown: 0.5, turtle: 0.6 } },
  { id: 'lava', name: '熔岩海沟', unlock: 18, boss: 'dragon', desc: '熔岩鳗、炸弹鱼出没',
    grad: ['#5a2216', '#2e0e0a', '#110302'], far: 'rgba(20,4,2,0.7)', sand: ['#3a2a28', '#120a08'], speck: 'rgba(255,150,60,0.35)',
    rock: ['#5a4a48', '#1a1010'], weed: ['#5a2418', '#7a3420'], rayA: 0.25, ember: true,
    weights: { lantern: 1.5, bomb: 2, shark: 1.2, ray: 1.2, eel: 1.6 } },
  { id: 'wreck', name: '沉船遗迹', unlock: 24, boss: 'angler', desc: '宝箱鱼更多，幽灵鱼出没',
    grad: ['#0f4a4a', '#072a2e', '#020c10'], far: 'rgba(2,16,18,0.72)', sand: ['#4a4636', '#16140e'], speck: 'rgba(170,255,210,0.28)',
    rock: ['#4a5a52', '#141c18'], weed: ['#2a5a3a', '#3a7a4a'], rayA: 0.45, glow: true,
    weights: { chest: 2, lantern: 1.5, shark: 1.2, turtle: 1.3, fry: 0.7 } },
];
const curArea = () => AREAS.find(a => a.id === save.area) || AREAS[0];
// 画面氛围：焦散强度、雾色（r,g,b）、顶部光源颜色、光源在上方还是下方
const LOOK = {
  reef: { caus: 1, fog: '20,140,200', glow: '190,240,255', glowY: -120 },
  abyss: { caus: 0.3, fog: '10,40,80', glow: '90,200,220', glowY: -200 },
  ice: { caus: 0.85, fog: '170,225,245', glow: '255,255,255', glowY: -100 },
  lava: { caus: 0.12, fog: '120,30,10', glow: '255,110,40', glowY: 820 },
  wreck: { caus: 0.4, fog: '20,70,70', glow: '120,255,200', glowY: -150 },
};
const curLook = () => LOOK[curArea().id] || LOOK.reef;

// 成就：基于累计统计，一次性奖励
const ACHS = [
  { id: 'c100', name: '初出茅庐', desc: '累计捕获 100 条鱼', stat: 'catch', goal: 100, reward: 500 },
  { id: 'c1000', name: '捕鱼能手', desc: '累计捕获 1000 条鱼', stat: 'catch', goal: 1000, reward: 3000 },
  { id: 'c5000', name: '海洋霸主', desc: '累计捕获 5000 条鱼', stat: 'catch', goal: 5000, reward: 15000 },
  { id: 'b1', name: 'Boss 猎人', desc: '击败 1 个 Boss', stat: 'boss', goal: 1, reward: 1000 },
  { id: 'b10', name: '深海传说', desc: '击败 10 个 Boss', stat: 'boss', goal: 10, reward: 8000 },
  { id: 'e1', name: '小有积蓄', desc: '累计赢得 10 万金币', stat: 'earn', goal: 100000, reward: 2000 },
  { id: 'e2', name: '富甲四海', desc: '累计赢得 100 万金币', stat: 'earn', goal: 1000000, reward: 20000 },
  { id: 'win', name: '一鱼千金', desc: '单条鱼赢得 2000 金币', stat: 'maxWin', goal: 2000, reward: 1500 },
  { id: 'chain', name: '电光石火', desc: '触发闪电链 10 次', stat: 'chain', goal: 10, reward: 1500 },
  { id: 'bomb', name: '爆破专家', desc: '引爆炸弹鱼 10 次', stat: 'bomb', goal: 10, reward: 1500 },
  { id: 'combo', name: '连击大师', desc: '达成 30 连击', stat: 'maxCombo', goal: 30, reward: 2000 },
  { id: 'laser', name: '能量满溢', desc: '发射能量炮 20 次', stat: 'laser', goal: 20, reward: 2000 },
  { id: 'lv20', name: '资深炮手', desc: '达到 20 级', stat: 'level', goal: 20, reward: 5000 },
  { id: 'areas', name: '环游五海', desc: '去过全部 5 个海域', stat: 'areas', goal: 5, reward: 3000 },
  { id: 'chest10', name: '寻宝达人', desc: '捕获 10 条宝箱鱼', stat: 'chest', goal: 10, reward: 3000 },
  { id: 'species', name: '图鉴大师', desc: '集齐全部 23 种鱼', stat: 'species', goal: 23, reward: 10000 },
  { id: 'lucky10', name: '幸运连连', desc: '捕获 10 只幸运海星', stat: 'lucky', goal: 10, reward: 3000 },
  { id: 'school30', name: '戳泡泡', desc: '戳破 30 个泡泡鱼群', stat: 'school', goal: 30, reward: 3000 },
  { id: 'deep3', name: '初探深海', desc: '任一海域到达深度 3', stat: 'deepMax', goal: 3, reward: 5000 },
  { id: 'deep6', name: '深渊行者', desc: '任一海域到达深度 6', stat: 'deepMax', goal: 6, reward: 40000 },
  { id: 'up10', name: '炮台工匠', desc: '炮台强化累计 10 级', stat: 'upSum', goal: 10, reward: 8000 },
  { id: 'star18', name: '精通之路', desc: '获得 18 颗精通星星', stat: 'stars', goal: 18, reward: 20000 },
  { id: 'skin10', name: '精益求精', desc: '皮肤升星累计 10 次', stat: 'skinStars', goal: 10, reward: 20000 },
  { id: 'horn10', name: '号角长鸣', desc: '用号角召唤 Boss 10 次', stat: 'horn', goal: 10, reward: 10000 },
];
const statVal = k => (k === 'level' ? save.level : k === 'areas' ? save.visited.length
  : k === 'species' ? FISH.filter(t => save.caught[t.id]).length
  : k === 'deepMax' ? Math.max(1, ...AREAS.map(a => deepOf(a.id).max))
  : k === 'deepSum' ? AREAS.reduce((s, a) => s + deepOf(a.id).max, 0)
  : k === 'upSum' ? UPGRADES.reduce((s, u) => s + upLv(u.id), 0)
  : k === 'stars' ? FISH.reduce((s, t) => s + (save.stars[t.id] || 0), 0)
  : k === 'skinStars' ? SKINS.reduce((s, sk) => s + skinStar(sk.id), 0)
  : k === 'titles' ? save.titles.length
  : save.stats[k] || 0);
const addStat = (k, n = 1) => { save.stats[k] = (save.stats[k] || 0) + n; };
const maxStat = (k, v) => { if (v > (save.stats[k] || 0)) save.stats[k] = v; };
const achReady = a => statVal(a.stat) >= a.goal && !save.ach[a.id];
const NET_R = 50;
const COMBO_WINDOW = 2.5, LASER_DMG = 20, CHAIN_DMG = 5, BOMB_DMG = 10, ENERGY_PER_MULT = 0.5;
const VORTEX_R = 210, VORTEX_DMG = 2, DRILL_DMG = 10;  // 漩涡螺 / 钻头鱼
const RAGE_HP = 0.3, RAGE_SPEED = 1.4;                  // Boss 血量低于 30% 狂暴，速度 ×1.4
// 连击奖励（× 炮倍）：只在里程碑发放，100 连之后每 100 连 +15，避免连击越长奖励越爆炸
const COMBO_BONUS = { 10: 2, 25: 5, 50: 10, 100: 15 };
const comboBonusMult = n => COMBO_BONUS[n] || (n > 100 && n % 100 === 0 ? 15 : 0);
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const canSign = () => save.lastSign !== todayStr();

// hp = 需要命中几次（确定性，不是概率捕获）；奖励 = mult × 炮倍
const FISH = [
  { id: 'fry', name: '小银鱼', shape: 'fish', len: 36, fat: 0.2, hp: 2, mult: 2, speed: 95, w: 30, c1: '#cfe9ff', c2: '#5f9fd8', belly: '#ffffff' },
  { id: 'clown', name: '斑纹鱼', shape: 'fish', len: 46, fat: 0.27, hp: 4, mult: 3, speed: 85, w: 24, c1: '#ff8a2a', c2: '#d4500c', belly: '#ffc07a', stripes: true },
  { id: 'tang', name: '蓝尾鱼', shape: 'fish', len: 54, fat: 0.32, hp: 5, mult: 4, speed: 78, w: 18, c1: '#3d7dff', c2: '#1a3a9e', belly: '#8fb6ff', tail: '#ffd23f' },
  { id: 'puffer', name: '刺豚', shape: 'puffer', len: 60, hp: 7, mult: 6, speed: 55, w: 12, c1: '#ffd65a', c2: '#b9831a' },
  { id: 'lantern', name: '灯笼鱼', shape: 'fish', len: 72, fat: 0.3, hp: 10, mult: 8, speed: 60, w: 9, c1: '#36508f', c2: '#18224a', belly: '#6f86c2', lure: true },
  { id: 'jelly', name: '电光水母', shape: 'jelly', len: 70, hp: 12, mult: 10, speed: 42, w: 4, c1: '#9ef0ff', c2: '#c77dff', special: 'chain' },
  { id: 'turtle', name: '海龟', shape: 'turtle', len: 92, hp: 14, mult: 12, speed: 45, w: 6, c1: '#a6c35a', c2: '#3f6a24' },
  { id: 'bomb', name: '炸弹鱼', shape: 'bomb', len: 66, hp: 18, mult: 15, speed: 50, w: 2.5, c1: '#4a4f5c', c2: '#1d2029', special: 'bomb' },
  { id: 'vortex', name: '漩涡螺', shape: 'vortex', len: 72, hp: 20, mult: 15, speed: 46, w: 2, c1: '#5fe0c8', c2: '#1d6f80', special: 'vortex' },
  { id: 'drill', name: '钻头鱼', shape: 'fish', len: 112, fat: 0.21, nose: 0.5, hp: 21, mult: 16, speed: 66, w: 2.2, c1: '#4f8fff', c2: '#1b3a86', belly: '#dce8ff', drill: true, special: 'drill' },
  { id: 'ray', name: '魔鬼鱼', shape: 'ray', len: 124, hp: 21, mult: 18, speed: 55, w: 4, c1: '#8c7fb8', c2: '#4b3f7a' },
  { id: 'shark', name: '大白鲨', shape: 'fish', len: 184, fat: 0.15, nose: 0.55, hp: 34, mult: 30, speed: 70, w: 2.2, c1: '#8fa3b5', c2: '#4c6174', belly: '#eef3f7', shark: true },
  // 新特殊鱼：幸运海星（死后开启黄金时刻）、时光海马（死后全场减速）、泡泡鱼群（死后放出一群小银鱼）
  { id: 'bubble', name: '泡泡鱼群', shape: 'bubble', len: 74, hp: 14, mult: 5, speed: 44, w: 1.2, c1: '#bfefff', c2: '#4aa8d8', special: 'school' },
  { id: 'star', name: '幸运海星', shape: 'star', len: 58, hp: 16, mult: 10, speed: 50, w: 0.7, c1: '#ffb83a', c2: '#c8601a', special: 'lucky' },
  { id: 'seahorse', name: '时光海马', shape: 'seahorse', len: 66, hp: 15, mult: 12, speed: 46, w: 1.3, c1: '#b58cff', c2: '#4a2a9a', special: 'slow' },
  { id: 'whale', name: '黄金鲸', shape: 'fish', len: 300, fat: 0.25, nose: 0.9, hp: 90, mult: 80, speed: 34, w: 0, c1: '#ffd45e', c2: '#d8941a', belly: '#fff4c8', boss: true, eye: 0.6 },
  { id: 'squid', name: '深渊巨鱿', shape: 'squid', len: 270, hp: 110, mult: 100, speed: 30, w: 0, c1: '#d24a72', c2: '#6a1a3a', boss: true },
  { id: 'crab', name: '冰晶巨蟹', shape: 'crab', len: 220, hp: 130, mult: 120, speed: 28, w: 0, c1: '#3f9fe0', c2: '#173f78', boss: true },
  // 第 4 海域专属鱼（area 字段 = 只在该海域出现）
  { id: 'eel', name: '熔岩鳗', shape: 'eel', len: 150, hp: 23, mult: 20, speed: 62, w: 2.5, c1: '#ff7a2a', c2: '#4a140a', area: 'lava' },
  // 第 5 海域专属：幽灵鱼，每隔几秒变透明，透明时子弹会穿过去
  { id: 'ghost', name: '幽灵鱼', shape: 'fish', len: 92, fat: 0.24, nose: 0.8, hp: 24, mult: 22, speed: 58, w: 2.5, c1: '#bff8ee', c2: '#3aa89a', belly: '#f2fffb', tail: '#8fe8d8', area: 'wreck', special: 'ghost' },
  // 宝箱鱼：所有海域都有，稀有、跑得快，击杀额外充能 50%
  { id: 'chest', name: '宝箱鱼', shape: 'chest', len: 70, hp: 22, mult: 25, speed: 78, w: 1.2, c1: '#c8862a', c2: '#5a3410', special: 'chest' },
  { id: 'dragon', name: '熔岩海龙', shape: 'dragon', len: 320, hp: 165, mult: 150, speed: 30, w: 0, c1: '#ff6a2a', c2: '#4a0e06', boss: true },
  { id: 'angler', name: '鮟鱇巨王', shape: 'angler', len: 290, hp: 200, mult: 180, speed: 28, w: 0, c1: '#3a5a6a', c2: '#0e1c26', boss: true },
];
const FIRST_BONUS = 20; // 首次捕获某种鱼：一次性奖励 倍数 × 20 金币（不乘炮倍）
const GOLD_DUR = 15, GOLD_MULT = 1.5; // 黄金时刻：15 秒内奖励 ×1.5
FISH.forEach(t => {
  if (t.shape === 'fish') { t.ha = t.len * 0.44; t.hb = t.len * t.fat * 0.95; }
  else if (t.shape === 'puffer') { t.ha = t.hb = t.len * 0.36; }
  else if (t.shape === 'turtle') { t.ha = t.len * 0.42; t.hb = t.len * 0.32; }
  else if (t.shape === 'ray') { t.ha = t.len * 0.36; t.hb = t.len * 0.4; }
  else if (t.shape === 'jelly') { t.ha = t.len * 0.34; t.hb = t.len * 0.3; }
  else if (t.shape === 'bomb') { t.ha = t.hb = t.len * 0.36; }
  else if (t.shape === 'squid') { t.ha = t.len * 0.45; t.hb = t.len * 0.17; }
  else if (t.shape === 'crab') { t.ha = t.len * 0.32; t.hb = t.len * 0.42; }
  else if (t.shape === 'eel') { t.ha = t.len * 0.45; t.hb = t.len * 0.14; }
  else if (t.shape === 'dragon') { t.ha = t.len * 0.45; t.hb = t.len * 0.14; }
  else if (t.shape === 'chest') { t.ha = t.len * 0.38; t.hb = t.len * 0.32; }
  else if (t.shape === 'vortex') { t.ha = t.hb = t.len * 0.37; }
  else if (t.shape === 'star') { t.ha = t.hb = t.len * 0.45; }
  else if (t.shape === 'seahorse') { t.ha = t.len * 0.3; t.hb = t.len * 0.48; }
  else if (t.shape === 'bubble') { t.ha = t.hb = t.len * 0.5; }
  else if (t.shape === 'angler') { t.ha = t.len * 0.4; t.hb = t.len * 0.3; }
});
// 新特殊鱼的参数
const LUCKY_GOLD = 8, SLOW_DUR = 6, SLOW_K = 0.4, SCHOOL_N = 5;
// Boss 技能：每个 Boss 一个，冰冻期间不会放技能
//   黄金鲸 召唤：撒出一圈小鱼；深渊巨鱿 喷墨：留下一团墨汁挡住视线；
//   冰晶巨蟹 冰甲：2.5 秒内只受 20% 伤害；熔岩海龙 冲刺：蓄力后 3 倍速冲 1.2 秒
const BOSS_SKILL = {
  whale: { name: '召唤鱼群', cd: [7, 9] },
  squid: { name: '喷墨', cd: [8, 10] },
  crab: { name: '冰甲', cd: [9, 11], dur: 2.5, dmgK: 0.2 },
  dragon: { name: '冲刺', cd: [7, 9], charge: 0.8, dur: 1.2, spd: 3 },
  angler: { name: '吞食', cd: [8, 10], r: 230, n: 3, maxMult: 8, heal: 0.04 }, // 鮟鱇巨王：吞掉附近最多 3 条小鱼，每条回 4% 血
};
// 幽灵鱼：每 3.7 秒里有 1.2 秒是透明的，透明时子弹、渔网、锁定都碰不到它
const GHOST_CYCLE = 3.7, GHOST_OFF = 1.2;
const isPhased = f => f.t.special === 'ghost' && !f.dead && ((game.time + f.seed) % GHOST_CYCLE) > GHOST_CYCLE - GHOST_OFF;
// 鱼王：小鱼里偶尔出现一条戴王冠的（同时最多一条），血量 ×4、自身奖励 ×3、体型 ×1.35；
// 打死它时，同屏所有同种鱼一起收网，每条按正常倍数给奖励。全部是确定性的：看得见有几条同伴再决定打不打
const KING_IDS = ['fry', 'clown', 'tang', 'puffer', 'lantern'], KING_P = 0.06, KING_HP = 4, KING_MULT = 3, KING_SC = 1.35;
// 多重捕获：接连两次捕获间隔不超过 0.3 秒就算同一波，3 条起弹出播报（只是演出，不加奖励）
const MK_GAP = 0.3;
// 狂热模式：连击到 30 时触发（每段连击一次，两次之间至少隔 90 秒），8 秒内射速 ×1.8。每发的花费和收益都不变，只是打得更爽；鱼更少逃走，模拟里回报率约 +1~2%
const FRENZY_COMBO = 30, FRENZY_DUR = 8, FRENZY_RATE = 1.8, FRENZY_CD = 90;
// 悬赏鱼：每 60~80 秒点名一条中等鱼（6~30 倍），20 秒内打死奖励 ×2。被点名的是哪条、什么时候点名都是公开的，没有隐藏概率
const BOUNTY_EVERY = [60, 80], BOUNTY_DUR = 20, BOUNTY_K = 2, BOUNTY_MULT = [6, 30];
// 武器模式：同一个炮倍下的不同打法。奖励永远是“鱼倍数 × 炮倍”，区别只在花费怎么变成伤害；
// 每种模式的参数都用数值模拟调过，平均回报率和普通模式接近，只是擅长的场面不同
const WMODES = [
  { id: 'std', name: '普通', icon: '●', lv: 1, desc: '一发一网，什么场面都能打' },
  { id: 'spread', name: '散射', icon: '⁂', lv: 4, desc: '一次扇形 3 发，每发花 1/3 炮倍，适合打散开的小鱼' },
  { id: 'pierce', name: '穿透', icon: '➹', lv: 7, desc: '不撒网，子弹最多穿过 4 条鱼，适合打排成一线的鱼群' },
  { id: 'heavy', name: '重炮', icon: '◉', lv: 10, desc: '一发花 2 倍炮倍、射速减半，伤害 ×2，适合打厚血的大鱼和 Boss' },
];
// 数值模拟结果（10 分钟，三片海域、乱打/挑鱼打）：散射约 -1%，穿透约 +4%，重炮约 +3%，都在普通模式的波动范围内。
// 伤害对“几发刚好打死”很敏感（例如穿透 0.5 时两发正好 1 点血，回报率会跳高 20%），改数前先跑模拟
const SPREAD_N = 3, SPREAD_ANG = 0.2, SPREAD_DMG = 0.38, PIERCE_MAX = 4, PIERCE_DMG = 0.46, HEAVY_COST = 2, HEAVY_DMG = 2, HEAVY_NET = 1;
const wmodeOk = m => save.level >= m.lv;
const curWMode = () => WMODES.find(m => m.id === save.wmode && wmodeOk(m)) || WMODES[0];
function cycleWMode() {
  const ok = WMODES.filter(wmodeOk);
  if (ok.length < 2) { toast(`Lv.${WMODES[1].lv} 解锁武器模式`); return; }
  const m = ok[(ok.indexOf(curWMode()) + 1) % ok.length];
  save.wmode = m.id; persist();
  toast(`武器模式：${m.name} —— ${m.desc}`);
}
// 周末活动（周六、周日）：宝箱鱼和幸运海星出现得更多
const isWeekend = () => { const d = new Date().getDay(); return d === 0 || d === 6; };
const WEEKEND_W = { chest: 2.5, star: 2 };
const NORMAL = FISH.filter(t => t.w > 0);
const byId = id => FISH.find(t => t.id === id);

/* ---------------- 长线成长：深海挑战 / 炮台强化 / 鱼种精通 ---------------- */
// 深海挑战：每个海域有无限层深度。击败当前最深一层的 Boss 解锁下一层。
// 深度 d：鱼血量 ×(1 + 0.4(d-1))（Boss 0.3），奖励 ×(1 + 0.55(d-1))。奖励涨得比血量快，
// 但鱼更难打死、更容易逃走，威力不够时下潜反而亏 —— 强化 → 下潜 → 赚更多 → 再强化。
const DEPTH_HP = 0.4, DEPTH_BOSS_HP = 0.3, DEPTH_RW = 0.55;
const hpK = (d, boss = false) => 1 + (boss ? DEPTH_BOSS_HP : DEPTH_HP) * (d - 1);
const rwK = d => 1 + DEPTH_RW * (d - 1);
const deepOf = id => {
  const v = save.deep[id];
  return v && v.max >= 1 ? v : (save.deep[id] = { max: 1, cur: 1 });
};
const curDepth = () => { const v = deepOf(save.area); return clamp(v.cur | 0, 1, v.max); };
const depthClearReward = (areaId, d) => 5000 * (AREAS.findIndex(a => a.id === areaId) + 1) * d; // 首通奖励

// 炮台强化：永久提升，价格指数增长（主要的长期金币消耗）
const UPGRADES = [
  { id: 'power', name: '威力', icon: '⚔', max: 25, base: 2000, grow: 1.45, col: '#ff8a5a',
    fmt: lv => `伤害 +${Math.round(lv * 2)}%`, desc: '所有伤害（子弹、能量炮、特殊鱼）都提高，下潜更深的关键' },
  { id: 'charge', name: '充能', icon: '⚡', max: 10, base: 5000, grow: 1.7, col: '#ffd84a',
    fmt: lv => `充能速度 +${Math.round(lv * 8)}%`, desc: '击杀鱼获得的能量更多，能量炮更频繁' },
  { id: 'cool', name: '冷却', icon: '❄', max: 10, base: 5000, grow: 1.7, col: '#8fe6ff',
    fmt: lv => `技能冷却 -${Math.round(lv * 4)}%`, desc: '冰冻、锁定的冷却时间缩短' },
];
const upLv = id => clamp(save.up[id] | 0, 0, (UPGRADES.find(u => u.id === id) || { max: 0 }).max);
const upCost = (u, lv = upLv(u.id)) => Math.round(u.base * Math.pow(u.grow, lv) / 100) * 100;
const upReady = () => UPGRADES.some(u => upLv(u.id) < u.max && save.coins >= upCost(u) * 3); // 钱够买 3 次才亮红点，避免一直亮
const dmgMul = () => 1 + upLv('power') * 0.02;
const chargeMul = () => 1 + upLv('charge') * 0.08;
const coolMul = () => 1 - upLv('cool') * 0.04;

// 鱼种精通：每种鱼 3 颗星，按累计捕获数解锁。门槛按模拟里各鱼的实际捕获量定：
// 第 1 颗星一局内就能拿，第 2 颗几小时，第 3 颗要长期（认真玩约 50–100 小时）
const STAR_GOALS = {
  fry: [300, 3000, 40000], clown: [300, 3000, 40000], tang: [100, 1000, 10000],
  puffer: [60, 600, 6000], lantern: [60, 600, 6000], turtle: [40, 400, 3000],
  jelly: [30, 300, 2000], bomb: [30, 300, 2000], ray: [30, 300, 2000], shark: [30, 300, 2000],
  eel: [20, 200, 1500], vortex: [15, 150, 1000], drill: [15, 150, 1000], chest: [8, 80, 500],
  star: [12, 120, 800], seahorse: [15, 150, 1000], bubble: [20, 200, 1500], ghost: [20, 200, 1500],
};
const starGoals = t => STAR_GOALS[t.id] || (t.boss ? [3, 25, 80] : [30, 300, 2000]);
const STAR_REWARD = [500, 3000, 15000]; // 第 1/2/3 颗星的奖励（Boss ×2）
const starsOf = t => starGoals(t).filter(g => (save.caught[t.id] || 0) >= g).length;
function pickType() {
  const A = curArea(), wt = A.weights, we = isWeekend() ? WEEKEND_W : {};
  const wOf = t => (t.area && t.area !== A.id ? 0 : t.w * (wt[t.id] ?? 1) * (we[t.id] ?? 1));
  let r = Math.random() * NORMAL.reduce((s, t) => s + wOf(t), 0);
  for (const t of NORMAL) { if ((r -= wOf(t)) <= 0 && wOf(t) > 0) return t; }
  return NORMAL[0];
}

/* ---------------- 音效（WebAudio 合成，无素材） ---------------- */
let actx = null, lastCoinSfx = 0;
function unlockAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (actx && actx.state === 'suspended') actx.resume();
  decodeAudio();
  startMusic();
}
function tone(freq, dur, type = 'sine', vol = 0.1, slide = 0, delay = 0) {
  if (!actx || save.muted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  // 炮倍越高，炮声越低沉越响
  shoot: (tier = 0) => {
    tone(620 - tier * 55, 0.07 + tier * 0.012, 'square', 0.03 + tier * 0.005, 0.45);
    if (tier >= 4) tone(110 - tier * 6, 0.12, 'sine', 0.05 + (tier - 4) * 0.02, 0.5);
  },
  vortex: () => { tone(300, 1.2, 'sine', 0.07, 0.25); tone(600, 1.0, 'triangle', 0.035, 0.3, 0.1); },
  drill: () => { tone(900, 0.5, 'sawtooth', 0.04, 0.4); tone(1400, 0.4, 'square', 0.025, 0.6, 0.05); },
  net: () => tone(180, 0.12, 'triangle', 0.07, 0.5),
  coin: (p = 1) => {
    const n = performance.now(); if (n - lastCoinSfx < 70) return; lastCoinSfx = n;
    tone(1320 * p, 0.07, 'sine', 0.05); tone(1760 * p, 0.09, 'sine', 0.045, 0, 0.06);
  },
  big: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, 0, i * 0.08)),
  multi: (lv = 1) => [659, 784, 988, 1319].forEach((f, i) => tone(f * (1 + 0.12 * (lv - 1)), 0.14, 'triangle', 0.07, 0, i * 0.05)), // 多重捕获，越多音越高
  level: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.22, 'square', 0.045, 0, i * 0.1)),
  alarm: () => [0, 0.3, 0.6].forEach(d => tone(440, 0.22, 'sawtooth', 0.05, 1.5, d)),
  freeze: () => tone(1800, 0.5, 'sine', 0.06, 0.3),
  lock: () => { tone(900, 0.08, 'square', 0.04); tone(1200, 0.08, 'square', 0.04, 0, 0.09); },
  click: () => tone(700, 0.04, 'square', 0.03),
  laser: () => { tone(180, 0.7, 'sawtooth', 0.07, 4); tone(900, 0.5, 'square', 0.035, 0.5, 0.05); },
  zap: () => { tone(1400, 0.18, 'sawtooth', 0.04, 0.3); tone(900, 0.2, 'square', 0.03, 2, 0.05); },
  boom: () => {
    if (!actx || save.muted) return;
    const t = actx.currentTime, len = actx.sampleRate * 0.6;
    const buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.35;
    src.connect(f).connect(g).connect(actx.destination); src.start(t);
    tone(90, 0.5, 'sine', 0.2, 0.4);
  },
};

// 外部音效（可选）：assets/manifest.json 里登记了 sfx_xxx 就播放音频文件，否则用上面的合成音
// 每个音效的相对音量（文件先自动统一响度，再乘这个）；manifest 里的 vol 再乘一次
const SFX_VOL = { shoot: 0.3, net: 0.3, coin: 0.4, click: 0.4, big: 0.75, level: 0.7, alarm: 0.6, freeze: 0.6, lock: 0.5, laser: 0.8, zap: 0.5, boom: 0.7, vortex: 0.6, drill: 0.6 };
// 很频繁的音效限制最长播放时间（结尾淡出），避免一秒好几次叠成一团
const SFX_MAXDUR = { shoot: 0.25, net: 0.4, coin: 0.35, click: 0.15, zap: 0.4, lock: 0.35 };
let lastCoinSample = 0;
function playSample(key, rate = 1, vol = 1) {
  const k = 'sfx_' + key, buf = AUDIO[k];
  if (!buf || !actx || save.muted || actx.state !== 'running') return !!buf;
  const meta = ART_META[k], info = AUDIO_INFO[k] || { start: 0, end: buf.duration, gain: 1 };
  const src = actx.createBufferSource(), g = actx.createGain();
  src.buffer = buf; src.playbackRate.value = rate;
  const v = info.gain * (meta && meta.vol != null ? meta.vol : 1) * (SFX_VOL[key] || 0.6) * vol;
  const len = Math.min(info.end - info.start, SFX_MAXDUR[key] || 99), real = len / rate, t = actx.currentTime;
  g.gain.setValueAtTime(v, t);
  if (SFX_MAXDUR[key] && SFX_MAXDUR[key] < info.end - info.start) { // 截断时淡出，避免“咔”一声
    g.gain.setValueAtTime(v, t + Math.max(0, real - 0.05)); g.gain.linearRampToValueAtTime(0.0001, t + real);
  }
  src.connect(g).connect(actx.destination); src.start(t, info.start, len + 0.01);
  return true;
}
// 金币入账声：连续入账时音调一点点升高（叮、叮、叮↑），停顿 0.4 秒后回到原调
let coinRun = 0, coinRunT = 0;
function coinPitch() {
  const n = performance.now();
  coinRun = n - coinRunT < 400 ? Math.min(14, coinRun + 1) : 0; coinRunT = n;
  return 1 + coinRun * 0.035;
}
for (const key of Object.keys(sfx)) {
  const synth = sfx[key];
  sfx[key] = (...args) => {
    if (key === 'coin' && !args.length) args = [coinPitch()];
    if (!AUDIO['sfx_' + key]) { synth(...args); return; }
    if (key === 'coin') { const n = performance.now(); if (n - lastCoinSample < 70) return; lastCoinSample = n; playSample(key, args[0]); return; }
    if (key === 'shoot') { const tier = args[0] || 0; playSample(key, 1.08 - tier * 0.05, 0.8 + tier * 0.08); return; }
    playSample(key);
  };
}

/* ---------------- 背景音乐（程序生成，A 小调循环） ---------------- */
const music = { timer: null, gain: null, next: 0, step: 0 };
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const ARP = [0, 1, 2, 1, 2, 0, 2, 1];
const BEAT = 0.26;
function musicNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(music.gain); o.start(t); o.stop(t + dur + 0.05);
}
function musicTick() {
  if (!actx) return;
  const want = save.music && !document.hidden ? (game.state === 'paused' && !game.panel ? 0.4 : 1) : 0;
  const bgm = AUDIO.bgm, info = AUDIO_INFO.bgm;
  const bgmVol = (ART_META.bgm && ART_META.bgm.vol != null ? ART_META.bgm.vol : 0.35) * (info ? info.gain : 1);
  music.gain.gain.setTargetAtTime(want * (bgm ? bgmVol : 0.9), actx.currentTime, 0.25);
  if (actx.state !== 'running') return;
  if (bgm) { // 外部背景音乐：只循环有声音的部分（去掉首尾空白），接缝处不会停顿
    if (!music.src) {
      music.src = actx.createBufferSource(); music.src.buffer = bgm; music.src.loop = true;
      if (info) { music.src.loopStart = info.start; music.src.loopEnd = info.end; }
      music.src.connect(music.gain); music.src.start(actx.currentTime, info ? info.start : 0);
    }
    return;
  }
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const s = music.step, chord = CHORDS[Math.floor(s / 8) % 4], t = music.next;
    const oct = (Math.floor(s / 32) % 2) ? 24 : 12;
    musicNote(NOTE(chord[ARP[s % 8]] + oct), t, BEAT * 1.6, 'triangle', 0.035);
    if (s % 8 === 0) musicNote(NOTE(chord[0] - 12), t, BEAT * 7.5, 'sine', 0.07);
    if (s % 4 === 2) musicNote(NOTE(chord[2]), t, BEAT * 3, 'sine', 0.02);
    music.next += BEAT; music.step++;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain(); music.gain.gain.value = 0;
  music.gain.connect(actx.destination);
  music.timer = setInterval(musicTick, 100);
}

/* ---------------- 游戏状态 ---------------- */
const PIV = { x: 640, y: 692 }, BSPD = 820, MAX_B = 24;
// 炮口朝向某点的角度（只能朝上半边）
function aimTo(x, y) {
  let a = Math.atan2(y - PIV.y, x - PIV.x);
  if (a > 0) a = a > Math.PI / 2 ? -Math.PI : 0;
  return clamp(a, -Math.PI + 0.12, -0.12);
}
const COIN_HUD = { x: 44, y: 687 };
const game = {
  state: 'splash', time: 0, splashT: 0,
  ad: null, bossAd: null, tip: null, // 正在播放的广告 / Boss 再领一份 / 当前新手提示
  freezeT: 0, freezeCd: 0, lockT: 0, lockCd: 0, auto: false, target: null,
  tideT: 0, tideTimer: 140, bossTimer: 40, spawnT: 0, relief: null,
  aimX: 640, aimY: 300, aimAng: -Math.PI / 2, firing: false, fireCd: 0, recoil: 0,
  coinBump: 0, dispCoins: save.coins, saveT: 0, lowToastT: 0,
  panel: null, panelFrom: null, shake: 0, dailyT: 0,
  combo: 0, comboT: 0, comboPop: 0, energy: 0, achT: 0, achNotified: new Set(),
  goldT: 0, goldTimer: 180, laserArm: false, slowFishT: 0,
  slowT: 0, stopT: 0, flash: 0, bigWin: null, // 慢动作 / 顿帧 / 闪白 / Boss 奖励展示
  callout: null, mk: { n: 0, last: -9 }, gain: { amt: 0, t: 9, pop: 0 }, // 大字播报 / 多重捕获计数 / 金币栏上方的 +N
  frenzyT: 0, frenzyUsed: false, frenzyCd: 0, // 狂热模式剩余时间 / 这段连击是否已经触发过
  bounty: null, bountyLeft: 0, bountyTimer: 45, // 悬赏鱼 / 悬赏剩余时间 / 距下一次悬赏
};
let fishes = [], bullets = [], nets = [], coins = [], texts = [], bubbles = [], banners = [];
let particles = [], effects = [];
let toastMsg = null;

/* ---------------- 每日任务 / 每周任务 / 赛季 ---------------- */
function rollMissions(poolDef, n, rewardMul) {
  const avail = poolDef.filter(p => !p.ok || p.ok());
  const pool = avail.slice().sort(() => Math.random() - 0.5).slice(0, n);
  const lvMul = 1 + Math.floor(save.level / 5);
  return pool.map(p => {
    const gi = randi(0, p.goals.length - 1);
    let goal = p.goals[gi];
    if (p.earn) goal *= BETS[maxBetIdxFor(save.level)];
    return { pid: p.id, goal, prog: 0, claimed: false, reward: Math.round(p.base * (1 + gi * 0.5) * lvMul * rewardMul / 10) * 10 };
  });
}
function checkDaily() {
  const today = todayStr();
  if (!(save.mDate === today && save.missions.length)) {
    save.missions = rollMissions(MISSION_POOL, 3, 1);
    save.mDate = today;
  }
  // 每周任务：每周一刷新
  const wk = weekIdx();
  if (save.wIdx !== wk || !save.weekly.length) { save.weekly = rollMissions(WEEK_POOL, 4, 1); save.wIdx = wk; }
  // 赛季：每 28 天一期，换季时积分清零
  const sid = seasonIdx();
  if (save.season.id !== sid) save.season = { id: sid, pts: 0, claimed: [] };
  persist();
}
const mDef = m => MISSION_POOL.find(p => p.id === m.pid) || WEEK_POOL.find(p => p.id === m.pid);
const isReady = m => m.prog >= m.goal && !m.claimed;
const missionReady = () => save.missions.some(isReady) || save.weekly.some(isReady);
function track(ev, n = 1, fishId = null) {
  for (const m of save.missions.concat(save.weekly)) {
    const p = mDef(m);
    if (!p || m.claimed || m.prog >= m.goal || p.ev !== ev) continue;
    if (p.fish && p.fish !== fishId) continue;
    m.prog = Math.min(m.goal, p.max ? Math.max(m.prog, n) : m.prog + n);
    if (m.prog >= m.goal) toast(`${p.week ? '每周' : ''}任务完成：${p.text(m.goal)}  快去领奖`);
  }
}
function claimMission(m) {
  if (m.claimed || m.prog < m.goal) return;
  const p = mDef(m), pts = p && p.week ? SEASON_PTS.week : SEASON_PTS.day;
  m.claimed = true; save.coins += m.reward; sfx.big();
  addSeasonPts(pts);
  toast(`领取任务奖励 +${m.reward} 金币，赛季积分 +${pts}`); persist();
}
function addSeasonPts(n) {
  const before = seasonTier();
  save.season.pts += n;
  if (seasonTier() > before && seasonTier() <= SEASON_TIERS) toast(`赛季等级提升到 ${seasonTier()}！去“赛季”领奖`);
}
function seasonReward(t) { // 第 t 级（1..30）的奖励
  if (t === SEASON_TIERS) return { kind: 'skin', skin: seasonSkin().id };
  if (t % 10 === 0) return { kind: 'power' };
  return { kind: 'coins', amt: 500 * (1 + Math.floor(save.level / 5)) * (1 + Math.floor(t / 5)) };
}
const tierReady = t => t <= seasonTier() && !save.season.claimed.includes(t);
const seasonReady = () => { for (let t = 1; t <= Math.min(SEASON_TIERS, seasonTier()); t++) if (tierReady(t)) return true; return false; };
function claimTier(t) {
  if (!tierReady(t)) return;
  const r = seasonReward(t);
  save.season.claimed.push(t);
  if (r.kind === 'skin') {
    const s = seasonSkin();
    if (!save.skins.includes(s.id)) { save.skins.push(s.id); toast(`获得赛季限定皮肤 ${s.name}！`); }
    else { const amt = 50000; save.coins += amt; toast(`已拥有 ${s.name}，改发 ${amt.toLocaleString()} 金币`); }
  } else if (r.kind === 'power') {
    const u = UPGRADES[0];
    if (upLv(u.id) < u.max) { save.up[u.id] = upLv(u.id) + 1; toast(`免费强化：威力升到 ${upLv(u.id)} 级`); }
    else { const amt = 100000; save.coins += amt; toast(`威力已满级，改发 ${amt.toLocaleString()} 金币`); }
  } else { save.coins += r.amt; toast(`赛季奖励 +${r.amt.toLocaleString()} 金币`); }
  sfx.big(); persist();
}
function doSign() {
  if (!canSign()) return;
  const reward = SIGN_REWARDS[save.signDay % 7];
  save.coins += reward; save.signDay++; save.lastSign = todayStr();
  sfx.big(); toast(`签到成功 +${reward} 金币`); persist();
}

/* ---------------- 激励视频广告 ----------------
 * 正式版由平台适配层提供 window.DeepSeaAds = { showRewarded(placement) → Promise<boolean 是否看完> }，
 * 示例见 ads-adapter.example.js。没有适配层时播放 3 秒的“测试广告”，方便开发时走通流程。 */
function adLeft() {
  const d = todayStr();
  if (save.adDay !== d) { save.adDay = d; save.adN = 0; save.adFree = 0; }
  return Math.max(0, AD_DAILY - save.adN);
}
function showAd(placement, onReward) {
  if (game.ad) return;
  if (adLeft() <= 0) { toast('今天的广告奖励次数已经用完，明天再来'); return; }
  const prev = game.panel;
  if (!prev) game.panelFrom = game.state;
  if (game.state === 'play') { game.state = 'paused'; game.firing = false; }
  const sdk = !!(window.DeepSeaAds && window.DeepSeaAds.showRewarded);
  game.ad = { placement, onReward, prev, sdk, start: game.time, end: game.time + 3 };
  game.panel = 'ad';
  if (actx && actx.state === 'running') actx.suspend().catch(() => {});
  if (sdk) {
    const ad = game.ad;
    Promise.resolve().then(() => window.DeepSeaAds.showRewarded(placement))
      .then(ok => { if (game.ad === ad) finishAd(!!ok); }, () => { if (game.ad === ad) finishAd(false, '广告加载失败，请稍后再试'); });
  }
}
function finishAd(ok, failMsg) {
  const a = game.ad; if (!a) return;
  game.ad = null; game.panel = a.prev;
  if (!a.prev && game.panelFrom === 'play') game.state = 'play';
  if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
  if (!ok) { toast(failMsg || '广告没有看完，没有奖励'); return; }
  save.adN++; addStat('ads');
  a.onReward(); persist();
}
function adFreeCoins() {
  adLeft();
  if (save.adFree >= AD_FREE_DAILY) { toast('今天的免费金币已经领完，明天再来'); return; }
  showAd('free', () => { const amt = adFreeAmt(); save.adFree++; save.coins += amt; sfx.big(); toast(`免费金币 +${amt.toLocaleString()}`); });
}
function adRelief() {
  showAd('relief', () => {
    const amt = RELIEF_COINS * AD_RELIEF_MULT;
    game.relief = null; save.coins += amt; sfx.big(); toast(`救济金 +${amt.toLocaleString()}`);
  });
}
function adSignDouble() {
  const amt = SIGN_REWARDS[(save.signDay + 6) % 7];
  showAd('sign', () => { save.signAd = todayStr(); save.coins += amt; sfx.big(); toast(`签到奖励再领一份 +${amt.toLocaleString()}`); });
}
function adBossDouble() {
  const b = game.bossAd; if (!b) return;
  game.bossAd = null;
  showAd('boss', () => { save.coins += b.amt; sfx.big(); toast(`Boss 奖励再领一份 +${b.amt.toLocaleString()}`); });
}
function buySkin(s) {
  if (save.skins.includes(s.id)) { save.skin = s.id; sfx.click(); persist(); return; }
  if (s.limited) { toast(`${s.name} 是七日启航第 7 天的奖励`); return; }
  if (s.season) { toast(`${s.name} 是赛季限定皮肤：在对应赛季把通行证升到 ${SEASON_TIERS} 级领取`); return; }
  if (s.req) { // 目标解锁的皮肤：达成条件后免费领取
    const v = statVal(s.req.stat);
    if (v < s.req.goal) { toast(`${s.name}：${s.req.text}（当前 ${v}/${s.req.goal}）`); return; }
    save.skins.push(s.id); save.skin = s.id;
    sfx.level(); toast(`解锁 ${s.name}！`); persist(); return;
  }
  if (save.coins < s.price) { toast(`金币不足，还差 ${(s.price - save.coins).toLocaleString()}`); return; }
  save.coins -= s.price; save.skins.push(s.id); save.skin = s.id;
  sfx.level(); toast(`获得 ${s.name}！`); persist();
}

function toast(s) { toastMsg = { s, t: 0 }; }
function banner(title, sub, col) { if (banners.length < 4) banners.push({ title, sub, col, t: 0, dur: 2.4 }); }
const maxBetIdxFor = lvl => { let k = 0; BET_UNLOCK.forEach((lv, i) => { if (lvl >= lv) k = i; }); return k; };
const maxBetIdx = () => maxBetIdxFor(save.level);
save.betIdx = clamp(save.betIdx | 0, 0, maxBetIdx());

/* ---------------- 鱼 ---------------- */
function pathLen(p) {
  let len = 0, px = p.p0.x, py = p.p0.y;
  for (let i = 1; i <= 12; i++) {
    const u = i / 12, v = 1 - u;
    const x = v * v * p.p0.x + 2 * v * u * p.p1.x + u * u * p.p2.x;
    const y = v * v * p.p0.y + 2 * v * u * p.p1.y + u * u * p.p2.y;
    len += Math.hypot(x - px, y - py); px = x; py = y;
  }
  return len;
}
const offscreen = (x, y, m) => x < -m || x > W + m || y < -m || y > H + m;

class Fish {
  constructor(t, path, o = {}) {
    this.t = t; this.depth = curDepth();
    this.king = !!o.king; this.sc = this.king ? KING_SC : 1; // sc：体型倍数（画图和判定一起放大）
    this.maxHp = t.hp * hpK(this.depth, t.boss) * (this.king ? KING_HP : 1); this.hp = this.maxHp;
    this.hpLag = this.maxHp; // 血条上的白色“掉血残影”，被打后稍等一下再缩回去
    this.p0 = path.p0; this.p1 = path.p1; this.p2 = path.p2;
    this.plen = pathLen(path);
    this.speed = o.speed || t.speed * rand(0.85, 1.15);
    this.u = o.u || 0; this.wait = o.wait || 0;
    this.along = o.along || 0; this.perp = o.perp || 0;
    this.phase = rand(0, TAU); this.hitT = 0; this.seed = rand(0, GHOST_CYCLE);
    this.dead = false; this.dieT = 0; this.flee = false; this.gone = false;
    this.ox = 0; this.oy = 0; this.rage = false; // ox/oy：被漩涡吸走的偏移
    this.visible = this.wait <= 0;
    this.exitOff = !!o.exitOff; // 从屏幕中间放出来的鱼：游出屏幕就消失
    this.place();
  }
  place() {
    const u = this.u, v = 1 - u, { p0, p1, p2 } = this;
    const bx = v * v * p0.x + 2 * v * u * p1.x + u * u * p2.x;
    const by = v * v * p0.y + 2 * v * u * p1.y + u * u * p2.y;
    let dx = 2 * v * (p1.x - p0.x) + 2 * u * (p2.x - p1.x);
    let dy = 2 * v * (p1.y - p0.y) + 2 * u * (p2.y - p1.y);
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    this.x = bx + dx * this.along - dy * this.perp + this.ox;
    this.y = by + dy * this.along + dx * this.perp + this.oy;
    this.ang = Math.atan2(dy, dx);
  }
  update(dt) {
    if (this.dead) { this.dieT += dt; if (this.dieT > 0.8) this.gone = true; return; }
    if (this.hitT > 0) this.hitT -= dt;
    else if (this.hpLag > this.hp) this.hpLag = Math.max(this.hp, this.hpLag - Math.max(this.maxHp * 0.5, (this.hpLag - this.hp) * 4) * dt);
    if (game.freezeT > 0 && !this.flee) return;
    if (this.wait > 0) { this.wait -= dt; return; }
    this.visible = true;
    const dec = Math.pow(0.6, dt); this.ox *= dec; this.oy *= dec; // 漩涡结束后慢慢回到原路线
    let sp = this.speed * (this.flee ? 5 : 1);
    if (game.slowFishT > 0 && !this.flee) sp *= SLOW_K;
    if (this.t.boss && !this.flee) sp *= bossSkillTick(this, dt);
    this.u += sp * dt / this.plen;
    this.phase += dt * (4 + sp / 20);
    this.place();
    if ((this.u > 1 && offscreen(this.x, this.y, this.t.len)) || this.u > 1.6) this.gone = true;
    if (this.exitOff && offscreen(this.x, this.y, this.t.len)) this.gone = true;
  }
}

function randomPath(len) {
  const m = len * 0.8 + 30;
  let p0, p2;
  const s = Math.random();
  if (s < 0.42) { p0 = { x: -m, y: rand(70, H - 200) }; p2 = { x: W + m, y: rand(70, H - 200) }; }
  else if (s < 0.84) { p0 = { x: W + m, y: rand(70, H - 200) }; p2 = { x: -m, y: rand(70, H - 200) }; }
  else { // 从顶部斜着游进来
    p0 = { x: rand(200, W - 200), y: -m };
    p2 = Math.random() < 0.5 ? { x: -m, y: rand(200, 480) } : { x: W + m, y: rand(200, 480) };
  }
  const p1 = {
    x: (p0.x + p2.x) / 2 + rand(-300, 300),
    y: clamp((p0.y + p2.y) / 2 + rand(-220, 220), 60, H - 220),
  };
  return { p0, p1, p2 };
}
const straight = (x0, y, x1) => ({ p0: { x: x0, y }, p1: { x: (x0 + x1) / 2, y }, p2: { x: x1, y } });

function spawnFish(t, path, o) { const f = new Fish(t, path, o); fishes.push(f); return f; }
function spawnRandom(o = {}) {
  const t = pickType();
  const path = randomPath(t.len);
  const king = KING_IDS.includes(t.id) && Math.random() < KING_P && !fishes.some(f => f.king && !f.dead);
  if ((t.id === 'fry' || t.id === 'clown') && Math.random() < 0.35) { // 鱼群：鱼王当领头的那条
    const n = randi(4, 7), sp = t.speed * rand(0.9, 1.1);
    for (let i = 0; i < n; i++) spawnFish(t, path, { wait: i * 0.3, perp: rand(-20, 20), speed: sp, u: o.u, king: king && i === 0 });
  } else spawnFish(t, path, king ? { ...o, king } : o);
  if (king && game.state === 'play' && !(save.stats.king > 0)) toast(`鱼王出现！打死戴王冠的${t.name}，同屏的${t.name}全部收网`);
}
function spawnBoss() {
  const t = byId(curArea().boss), ltr = Math.random() < 0.5, y = rand(220, 360);
  const path = ltr ? straight(-220, y, W + 220) : straight(W + 220, y, -220);
  path.p1.y += rand(-80, 80);
  spawnFish(t, path, { speed: t.speed });
  const d = curDepth(), v = deepOf(save.area);
  banner(`${t.name} 出现！`, d === v.max ? `深度 ${d} Boss，击败它解锁深度 ${d + 1}！` : `×${t.mult} 倍 Boss，集中火力！`, '#ffd84a');
  sfx.alarm();
}
function startTide() {
  game.tideT = 24;
  banner('鱼潮来袭！', '大量鱼群正在靠近', '#7fe3ff');
  sfx.alarm();
  fishes.forEach(f => { f.flee = true; });
  const D = 2.5;
  // 上方两行 左→右，下方两行 右→左
  for (let i = 0; i < 22; i++) {
    const t = byId(i % 2 ? 'fry' : 'clown');
    spawnFish(t, straight(-60, 130, W + 60), { wait: D + i * 0.5, speed: 120 });
    spawnFish(t, straight(-60, 190, W + 60), { wait: D + 0.25 + i * 0.5, speed: 120 });
    spawnFish(t, straight(W + 60, 480, -60), { wait: D + i * 0.5, speed: 120 });
    spawnFish(t, straight(W + 60, 540, -60), { wait: D + 0.25 + i * 0.5, speed: 120 });
  }
  // 中间两个鱼环
  const ring = (center, around, path, wait) => {
    spawnFish(byId(center), path, { wait, speed: 85, u: 0 });
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      spawnFish(byId(around), path, { wait, speed: 85, along: Math.cos(a) * 95, perp: Math.sin(a) * 75 });
    }
  };
  ring('turtle', 'tang', straight(-220, 335, W + 220), D + 1);
  ring('lantern', 'clown', straight(W + 220, 335, -220), D + 12);
  spawnFish(byId('shark'), straight(-200, 335, W + 200), { wait: D + 19, speed: 95 });
}
function startGolden() {
  game.goldT = GOLD_DUR; game.goldTimer = rand(240, 300);
  banner('黄金时刻！', `${GOLD_DUR} 秒内捕获奖励 ×${GOLD_MULT}`, '#ffd84a');
  sfx.big();
}

/* ---------------- 子弹 / 渔网 ---------------- */
class Bullet {
  // o：武器模式参数 { cost 这一发的花费, dmg 伤害倍数, netK 网的大小倍数, pierce 还能穿过几条鱼, szK 子弹大小 }
  constructor(x, y, ang, tier, target, o = {}) {
    this.x = x; this.y = y;
    this.vx = Math.cos(ang) * BSPD; this.vy = Math.sin(ang) * BSPD;
    this.tier = tier; this.bet = BETS[tier]; this.target = target;
    const sk = curSkin();
    this.col = skinCol(tier, sk); this.shape = sk.bullet; this.skin = sk.id;
    // 炮倍越高子弹越大，20 倍以上即使标准皮肤也带拖尾（纯视觉）
    this.trail = sk.rainbow ? this.col : sk.trail || (tier >= 4 ? this.col : null);
    this.star = skinStar(sk.id); // 皮肤星级：★1 起子弹变大，★2 起所有炮倍都有拖尾
    this.sz = (0.85 + tier * 0.12) * (1 + 0.06 * this.star);
    if (!this.trail && this.star >= 2) this.trail = this.col;
    this.life = 5; this.dead = false;
    this.cost = o.cost ?? this.bet; this.dmg = o.dmg ?? 1; this.netK = o.netK || 1;
    this.pierce = o.pierce || 0; this.hits = this.pierce ? new Set() : null;
    this.sz *= o.szK || 1;
    if (this.pierce && !this.trail) this.trail = this.col; // 穿透弹总是带拖尾，看得出它在“穿”
  }
}
function localHit(f, x, y, pad) {
  const dx = x - f.x, dy = y - f.y, c = Math.cos(-f.ang), s = Math.sin(-f.ang);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const sc = f.sc || 1, a = f.t.ha * sc + pad, b = f.t.hb * sc + pad;
  return (lx * lx) / (a * a) + (ly * ly) / (b * b) <= 1;
}
const targetable = f => f && !f.dead && !f.gone && f.visible && !f.flee && !isPhased(f) &&
  f.x > 30 && f.x < W - 30 && f.y > 30 && f.y < H - 120;
function fishAt(x, y) {
  let best = null;
  for (const f of fishes) if (targetable(f) && localHit(f, x, y, 20) && (!best || f.t.mult > best.t.mult)) best = f;
  return best;
}
function pickTarget() {
  let best = null;
  for (const f of fishes) if (targetable(f) && (!best || f.t.mult > best.t.mult)) best = f;
  game.target = best;
}

// 调试统计（不存档）：用于数值模拟，记录金币来源
const dbg = { nets: 0, netHits: 0, earn: { net: 0, chain: 0, bomb: 0, laser: 0, combo: 0, vortex: 0, drill: 0, king: 0 } };
let dmgSrc = 'net';
function withSrc(src, fn) { const prev = dmgSrc; dmgSrc = src; try { fn(); } finally { dmgSrc = prev; } }
function explode(b) {
  b.dead = true;
  dbg.nets++;
  const R = NET_R * b.netK; // 所有炮倍渔网一样大：炮倍只放大收益和成本，不改变回报率（重炮的网大一圈）
  nets.push({ x: b.x, y: b.y, r: R, t: 0, col: b.col, skin: b.skin, rot: rand(0, TAU) });
  if (b.star >= 3) { burst(b.x, b.y, b.col, 6, 200, 0.45, 3); if (b.star >= 5) burst(b.x, b.y, '#ffe27a', 5, 160, 0.5, 3); } // ★3 网花、★5 金色网花
  sfx.net();
  for (const f of fishes) {
    if (f.dead || !f.visible || isPhased(f)) continue;
    if (localHit(f, b.x, b.y, R * 0.6)) damage(f, b.bet, b.dmg);
  }
}
// 穿透弹碰到一条鱼：造成少量伤害，继续往前飞（同一条鱼只打一次）
function pierceHit(b, f) {
  b.hits.add(f); b.pierce--;
  damage(f, b.bet, b.dmg);
  burst(b.x, b.y, b.col, 6, 180, 0.3, 3);
  effects.push({ type: 'pop', x: b.x, y: b.y, r: 18, t: 0, dur: 0.25 });
  if (b.pierce <= 0) b.dead = true;
  if (b.target === f) b.target = null;
}
function damage(f, bet, n = 1) {
  if (f.dead) return;
  if (dmgSrc === 'net') dbg.netHits++;
  if (f.shieldT > 0) n *= BOSS_SKILL.crab.dmgK; // 冰晶巨蟹的冰甲
  f.hp -= n * dmgMul(); f.hitT = 0.12;
  if (f.hp <= 1e-6) { kill(f, bet); return; }
  // Boss 狂暴：血量低于 30% 时变红加速，想逃跑
  if (f.t.boss && !f.rage && f.hp <= f.maxHp * RAGE_HP) {
    f.rage = true; f.speed *= RAGE_SPEED;
    toast(`${f.t.name} 狂暴了！要逃跑了，快追！`); sfx.alarm();
    burst(f.x, f.y, '#ff4a3a', 30, 300, 0.6, 5);
  }
}
function burst(x, y, col, n, spd = 220, life = 0.6, r = 4) {
  const cap = gfxLevel >= 2 ? 200 : 500;
  if (gfxLevel >= 2) n = Math.ceil(n / 2);
  for (let i = 0; i < n && particles.length < cap; i++) {
    const a = rand(0, TAU), v = rand(spd * 0.3, spd);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rand(r * 0.5, r), col });
  }
}
function jagged(x1, y1, x2, y2) {
  const pts = [[x1, y1]], n = 7, nx = -(y2 - y1), ny = x2 - x1, d = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < n; i++) {
    const k = i / n, o = rand(-22, 22);
    pts.push([x1 + (x2 - x1) * k + nx / d * o, y1 + (y2 - y1) * k + ny / d * o]);
  }
  pts.push([x2, y2]);
  return pts;
}
// 电光水母：闪电链击附近最多 6 条鱼，每条 3 点伤害
function chainLightning(src, bet) {
  const near = fishes.filter(f => f !== src && !f.dead && f.visible && !offscreen(f.x, f.y, 0) &&
    Math.hypot(f.x - src.x, f.y - src.y) < 300).sort((p, q) => Math.hypot(p.x - src.x, p.y - src.y) - Math.hypot(q.x - src.x, q.y - src.y)).slice(0, 6);
  let px = src.x, py = src.y;
  const links = [];
  for (const f of near) { links.push([px, py, f.x, f.y]); px = f.x; py = f.y; }
  effects.push({ type: 'bolt', links, t: 0, dur: 0.45 });
  burst(src.x, src.y, '#bff6ff', 24, 260, 0.5, 4);
  sfx.zap();
  withSrc('chain', () => { for (const f of near) { burst(f.x, f.y, '#bff6ff', 8, 140, 0.4, 3); damage(f, bet, CHAIN_DMG); } });
}
// 炸弹鱼：爆炸范围 230，范围内每条鱼 6 点伤害
function bombBlast(src, bet) {
  const R = 230;
  effects.push({ type: 'boom', x: src.x, y: src.y, r: R, t: 0, dur: 0.6 });
  burst(src.x, src.y, '#ffb14a', 40, 380, 0.7, 6);
  burst(src.x, src.y, '#fff3c0', 20, 200, 0.5, 4);
  game.shake = 0.45;
  sfx.boom();
  for (const f of fishes) {
    if (f === src || f.dead || !f.visible) continue;
    if (Math.hypot(f.x - src.x, f.y - src.y) < R + Math.max(f.t.ha, f.t.hb) * 0.5) withSrc('bomb', () => damage(f, bet, BOMB_DMG));
  }
}
// 漩涡螺：死后留下 1.5 秒的漩涡，把附近的鱼往中心吸，每 0.2 秒造成 VORTEX_DMG 点伤害
function startVortex(src, bet) {
  effects.push({ type: 'vortex', x: src.x, y: src.y, r: VORTEX_R, t: 0, dur: 1.5, tick: 0.2, bet });
  burst(src.x, src.y, '#7ff6e0', 30, 260, 0.6, 5);
  sfx.vortex();
}
// 钻头鱼：死后沿游动方向射出钻头，贯穿路上每条鱼，各造成 DRILL_DMG 点伤害
function startDrill(src, bet) {
  effects.push({ type: 'drill', x: src.x, y: src.y, dx: Math.cos(src.ang), dy: Math.sin(src.ang), t: 0, dur: 1.6, bet, hit: new Set([src]) });
  burst(src.x, src.y, '#dfe8f0', 24, 240, 0.5, 4);
  sfx.drill();
}
// 幸运海星：开启 10 秒黄金时刻；已经在黄金时刻里就延长 5 秒
function luckyStar(src) {
  burst(src.x, src.y, '#ffe27a', 36, 300, 0.8, 5); burst(src.x, src.y, '#fff6c0', 16, 160, 0.5, 4);
  if (game.goldT > 0) { game.goldT = Math.min(GOLD_DUR, game.goldT + 5); banner('幸运星！', '黄金时刻延长 5 秒', '#ffd84a'); }
  else { game.goldT = LUCKY_GOLD; banner('幸运星！', `黄金时刻 ${LUCKY_GOLD} 秒，捕获奖励 ×${GOLD_MULT}`, '#ffd84a'); }
  sfx.big();
}
// 时光海马：6 秒内所有鱼（包括 Boss）速度降到 40%
function timeSlow(src) {
  game.slowFishT = SLOW_DUR;
  effects.push({ type: 'slowwave', x: src.x, y: src.y, t: 0, dur: 0.9 });
  burst(src.x, src.y, '#d9c4ff', 30, 260, 0.7, 5);
  banner('时光减速！', `${SLOW_DUR} 秒内所有鱼游得更慢`, '#c9a7ff');
  sfx.freeze();
}
// 从 (x, y) 向四周放出一圈小鱼，游出屏幕就消失
function scatterFish(x, y, ids, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rand(-0.2, 0.2), x1 = x + Math.cos(a) * 1000, y1 = y + Math.sin(a) * 1000;
    spawnFish(byId(ids[i % ids.length]), { p0: { x, y }, p1: { x: (x + x1) / 2, y: (y + y1) / 2 }, p2: { x: x1, y: y1 } },
      { speed: speed * rand(0.85, 1.15), exitOff: true });
  }
}
// 泡泡鱼群：泡泡破掉，放出 8 条游得慢的小银鱼
function releaseSchool(src) {
  scatterFish(src.x, src.y, ['fry'], SCHOOL_N, 60);
  effects.push({ type: 'pop', x: src.x, y: src.y, r: src.t.len * 0.55, t: 0, dur: 0.45 });
  burst(src.x, src.y, '#e8fbff', 30, 220, 0.6, 5);
  sfx.net();
}
// Boss 技能：每帧调用，返回这一帧的速度倍数
function bossSkillTick(f, dt) {
  const S = BOSS_SKILL[f.t.id]; if (!S) return 1;
  if (f.skT == null) f.skT = rand(S.cd[0], S.cd[1]) * 0.6;
  if (f.shieldT > 0) f.shieldT -= dt;
  if (f.dashT > 0) { f.dashT -= dt; return S.spd; }
  if (f.chargeT > 0) { f.chargeT -= dt; if (f.chargeT <= 0) { f.dashT = S.dur; sfx.drill(); } return 0.25; }
  if (game.state !== 'play' || offscreen(f.x, f.y, -60)) return 1; // 只在屏幕里放技能
  f.skT -= dt;
  if (f.skT > 0) return 1;
  f.skT = rand(S.cd[0], S.cd[1]);
  const say = s => texts.push({ x: f.x, y: f.y - f.t.hb - 30, s, t: 0, sz: 30 });
  if (f.t.id === 'whale') {
    scatterFish(f.x, f.y, ['fry', 'clown'], 6, 80);
    burst(f.x, f.y, '#fff2b0', 24, 260, 0.6, 5); say('召唤鱼群！'); sfx.net();
  } else if (f.t.id === 'squid') {
    const bx = f.x - Math.cos(f.ang) * f.t.ha * 0.6, by = f.y - Math.sin(f.ang) * f.t.ha * 0.6;
    effects.push({ type: 'ink', x: bx, y: by, r: 190, t: 0, dur: 3.5, seed: Math.random() * 100 });
    say('喷墨！'); sfx.vortex();
  } else if (f.t.id === 'crab') {
    f.shieldT = S.dur; burst(f.x, f.y, '#dff6ff', 30, 240, 0.6, 5); say('冰甲！伤害 -80%'); sfx.freeze();
  } else if (f.t.id === 'dragon') {
    f.chargeT = S.charge; say('冲刺！'); sfx.alarm();
  } else if (f.t.id === 'angler') {
    anglerDevour(f, S, say);
  }
  return 1;
}
// 鮟鱇巨王 吞食：诱饵一亮，把嘴边最近的几条小鱼吸进嘴里（不给奖励），每条回一点血
function anglerDevour(f, S, say) {
  const mx = f.x + Math.cos(f.ang) * f.t.ha * 0.75, my = f.y + Math.sin(f.ang) * f.t.ha * 0.75; // 嘴的位置
  const prey = fishes.filter(o => o !== f && !o.dead && o.visible && !o.t.boss && o.t.mult <= S.maxMult && !offscreen(o.x, o.y, 0) &&
    Math.hypot(o.x - mx, o.y - my) < S.r).sort((p, q) => Math.hypot(p.x - mx, p.y - my) - Math.hypot(q.x - mx, q.y - my)).slice(0, S.n);
  effects.push({ type: 'lure', x: mx, y: my, r: S.r, t: 0, dur: 0.7 });
  if (!prey.length) { say('吞食……没吃到'); sfx.lock(); return; }
  const links = [];
  for (const o of prey) {
    links.push([o.x, o.y, mx, my]);
    o.dead = true; o.dieT = 0.3; o.eaten = true;
    burst(o.x, o.y, '#9fffe0', 8, 120, 0.4, 3);
  }
  effects.push({ type: 'suck', links, t: 0, dur: 0.6 });
  const heal = Math.min(f.maxHp - f.hp, f.maxHp * S.heal * prey.length);
  f.hp += heal;
  say(`吞食！回血 ${Math.round(heal / f.maxHp * 100)}%`); sfx.vortex();
}
function updateSpecials(dt) {
  for (const e of effects) {
    if (e.type === 'vortex') {
      for (const f of fishes) {
        if (f.dead || !f.visible || Math.hypot(f.x - e.x, f.y - e.y) > e.r) continue;
        const k = (f.t.boss ? 0.25 : 1.6) * dt;
        f.ox += (e.x - f.x) * k; f.oy += (e.y - f.y) * k; f.place();
      }
      e.tick -= dt;
      if (e.tick <= 0 && e.t < e.dur - 0.1) {
        e.tick = 0.2;
        withSrc('vortex', () => {
          for (const f of fishes.slice()) {
            if (!f.dead && f.visible && Math.hypot(f.x - e.x, f.y - e.y) <= e.r) damage(f, e.bet, VORTEX_DMG);
          }
        });
      }
    } else if (e.type === 'drill') {
      e.x += e.dx * 900 * dt; e.y += e.dy * 900 * dt;
      if (particles.length < 480) particles.push({ x: e.x, y: e.y, vx: rand(-40, 40), vy: rand(-40, 40), life: 0.35, max: 0.35, r: 5, col: '#ffd27a' });
      withSrc('drill', () => {
        for (const f of fishes.slice()) {
          if (f.dead || !f.visible || e.hit.has(f)) continue;
          if (localHit(f, e.x, e.y, 26)) { e.hit.add(f); burst(f.x, f.y, '#fff2c0', 10, 180, 0.4, 4); damage(f, e.bet, DRILL_DMG); }
        }
      });
      if (offscreen(e.x, e.y, 40)) e.t = e.dur;
    }
  }
}
// Boss 击破演出：慢动作 + 闪白 + 满屏金币雨 + 中间滚动的奖励数字
function bossShow(f, reward) {
  game.slowT = 1.3; game.flash = 1; game.shake = 0.6;
  effects.push({ type: 'boom', x: f.x, y: f.y, r: 420, t: 0, dur: 1.0 });
  burst(f.x, f.y, '#fff6c0', 60, 520, 1.0, 7); burst(f.x, f.y, f.t.c1, 50, 380, 1.1, 6);
  for (let i = 0; i < 46; i++) {
    coins.push({ sx: rand(80, W - 80), sy: rand(60, 520), t: -0.35 - i * 0.035, dur: 0.85, spin: rand(0, TAU) });
  }
  game.bigWin = { name: f.t.name, amt: reward, t: 0, dur: 3 };
  if (adLeft() > 0) game.bossAd = { amt: reward, until: game.time + AD_BOSS_WINDOW };
  sfx.boom(); sfx.big(); setTimeout(() => sfx.big(), 450);
}
function kill(f, bet) {
  f.dead = true; f.dieT = 0;
  tutDone('aim');
  const gold = game.goldT > 0;
  const bounty = f.bounty && game.bounty === f;
  const reward = Math.round(f.t.mult * bet * rwK(f.depth || 1) * (gold ? GOLD_MULT : 1) * (f.king ? KING_MULT : 1) * (bounty ? BOUNTY_K : 1));
  save.coins += reward; addGain(reward);
  dbg.earn[dmgSrc] += reward;
  if (gold) track('goldcatch');
  // 图鉴：首次捕获奖励（固定金币，不乘炮倍，不计入回报率）
  const first = !save.caught[f.t.id];
  save.caught[f.t.id] = (save.caught[f.t.id] || 0) + 1;
  if (first) {
    const fb = f.t.mult * FIRST_BONUS;
    save.coins += fb; dbg.first = (dbg.first || 0) + fb;
    banner('发现新鱼种！', `${f.t.name} 已加入图鉴  首捕奖励 +${fb}`, '#7fe3ff');
  }
  checkStars(f.t);
  if (f.t.boss) checkDepthClear(f);
  track('catch', 1, f.t.id);
  track('earn', reward);
  if (f.t.mult >= 18) track('big');
  addStat('catch'); addStat('earn', reward); maxStat('maxWin', reward);
  if (f.t.boss) {
    addStat('boss'); track('boss'); addSeasonPts(SEASON_PTS.boss);
    if ((f.depth || 1) >= 2) track('deepboss');
  }
  // 连击 & 能量
  game.combo++; game.comboT = COMBO_WINDOW; game.comboPop = 1;
  maxStat('maxCombo', game.combo);
  if (game.combo >= FRENZY_COMBO && !game.frenzyUsed && game.frenzyCd <= 0 && game.state === 'play') startFrenzy();
  track('combo', game.combo);
  const cm = comboBonusMult(game.combo);
  if (cm > 0) {
    const bonus = bet * cm;
    save.coins += bonus; addStat('earn', bonus); dbg.earn.combo += bonus; addGain(bonus);
    texts.push({ x: 300, y: 175, s: `${game.combo} 连击奖励 +${bonus}`, t: 0, big: false });
    sfx.coin();
  }
  const wasFull = game.energy >= 100;
  game.energy = Math.min(100, game.energy + f.t.mult * ENERGY_PER_MULT * chargeMul() + (f.t.special === 'chest' ? 50 : 0));
  if (!wasFull && game.energy >= 100) toast('能量已满！点击右侧“能量炮”发射');
  if (f.t.special === 'chain') { addStat('chain'); chainLightning(f, bet); }
  else if (f.t.special === 'bomb') { addStat('bomb'); bombBlast(f, bet); }
  else if (f.t.special === 'chest') {
    addStat('chest');
    burst(f.x, f.y, '#ffd84a', 36, 320, 0.8, 5); burst(f.x, f.y, '#fff6c0', 16, 180, 0.5, 4);
    texts.push({ x: f.x, y: f.y - 62, s: '宝箱！能量 +50%', t: 0, big: false });
  } else if (f.t.special === 'vortex') { addStat('vortex'); startVortex(f, bet); }
  else if (f.t.special === 'drill') { addStat('drill'); startDrill(f, bet); }
  else if (f.t.special === 'lucky') { addStat('lucky'); luckyStar(f); }
  else if (f.t.special === 'slow') { addStat('slow'); timeSlow(f); }
  else if (f.t.special === 'school') { addStat('school'); releaseSchool(f); }
  const fountain = f.t.mult >= 18 || f.king; // 大鱼 / 鱼王：金币先从鱼身上喷成一圈，再飞向金币栏
  const n = f.king ? 16 : Math.min(f.t.special === 'chest' || fountain ? 24 : 14, 1 + Math.floor(f.t.mult / 3) * (f.t.special === 'chest' ? 2 : 1));
  for (let i = 0; i < n; i++) {
    if (fountain) {
      const a = rand(0, TAU), r = rand(50, 150), t0 = -0.45 - i * 0.035;
      coins.push({ ox: f.x, oy: f.y, sx: f.x + Math.cos(a) * r, sy: f.y + Math.sin(a) * r * 0.7, t: t0, t0, dur: 0.75, spin: rand(0, TAU) });
    } else coins.push({ sx: f.x + rand(-18, 18), sy: f.y + rand(-18, 18), t: -0.25 - i * 0.05, dur: 0.75, spin: rand(0, TAU) });
  }
  // 打击感：碎屑、震屏、顿帧、数字大小都随倍数变大
  burst(f.x, f.y, f.t.c1 || '#ffffff', Math.min(30, 6 + f.t.mult), 160 + Math.min(240, f.t.len * 1.5), 0.55, 3 + Math.min(4, f.t.len / 40));
  if (f.t.mult >= 12 && !f.t.boss) game.shake = Math.max(game.shake, Math.min(0.32, f.t.mult / 110));
  if (!f.t.boss && f.t.mult >= 18) game.stopT = Math.max(game.stopT, f.t.mult >= 30 ? 0.09 : 0.055);
  texts.push({ x: f.x, y: f.y - 20, s: '+' + reward.toLocaleString(), t: 0, big: f.t.mult >= 18, sz: Math.min(52, 20 + Math.log10(reward + 1) * 7),
    col: f.king ? '#fff6b0' : f.t.mult >= 18 ? '#ff9a4a' : f.t.mult >= 10 ? '#ffc63a' : '#ffe066' }); // 倍数越大颜色越暖
  if (f.t.boss) bossShow(f, reward);
  else if (f.t.mult >= 18) { // 大丰收：顿帧之后接一小段慢动作 + 金色光圈 + 中间的大字播报
    callout({ title: '大丰收！', sub: `${f.t.name}  +${reward.toLocaleString()} 金币`, col: '#ffd84a', pri: 2, kind: 'big' });
    game.slowT = Math.max(game.slowT, 0.55);
    effects.push({ type: 'goldring', x: f.x, y: f.y, r: 150 + f.t.len * 0.5, t: 0, dur: 0.7 });
    sfx.big();
  }
  if (!f.t.boss) noteMultiKill();
  if (bounty) {
    game.bounty = null; game.bountyTimer = rand(...BOUNTY_EVERY);
    addStat('bounty'); track('bounty');
    callout({ title: '悬赏完成！', sub: `${f.t.name}  奖励 ×${BOUNTY_K}  +${reward.toLocaleString()}`, col: '#ff6a5a', pri: 3, kind: 'bounty' });
    effects.push({ type: 'goldring', x: f.x, y: f.y, r: 180, t: 0, dur: 0.7 });
    sfx.big();
  }
  if (f.king) kingSweep(f, bet, reward);
  if (game.target === f) game.target = null;
  gainXp(f.t.mult);
}
// 悬赏鱼：倒计时到了就从场上挑一条中等鱼点名；鱼游走 / 逃跑 / 超时就作废，过一会儿再点名
function updateBounty(dt) {
  const b = game.bounty;
  if (b) {
    game.bountyLeft -= dt;
    if (b.dead) { game.bounty = null; game.bountyTimer = rand(...BOUNTY_EVERY); } // 一般在 kill() 里就清掉了，这里兜底
    else if (b.gone || b.flee || game.bountyLeft <= 0 || (!b.dead && offscreen(b.x, b.y, 0))) {
      b.bounty = false; game.bounty = null; game.bountyTimer = rand(...BOUNTY_EVERY);
      dbg.bountyFail = (dbg.bountyFail || 0) + 1;
      toast('悬赏失效，下一次悬赏稍后发布');
    }
    return;
  }
  if (game.bigWin || bossAlive()) return; // Boss 战期间不发悬赏
  game.bountyTimer -= dt;
  if (game.bountyTimer > 0) return;
  const list = fishes.filter(f => targetable(f) && !f.t.boss && !f.king && !f.t.special &&
    f.t.mult >= BOUNTY_MULT[0] && f.t.mult <= BOUNTY_MULT[1] && f.x > 200 && f.x < W - 200);
  if (!list.length) { game.bountyTimer = 5; return; }
  startBounty(list[Math.floor(Math.random() * list.length)]);
}
function startBounty(f) {
  f.bounty = true; game.bounty = f; game.bountyLeft = BOUNTY_DUR;
  dbg.bountyStart = (dbg.bountyStart || 0) + 1;
  toast(`悬赏：${BOUNTY_DUR} 秒内打到${f.t.name}，奖励 ×${BOUNTY_K}`);
  effects.push({ type: 'pop', x: f.x, y: f.y, r: 60, t: 0, dur: 0.4 });
  sfx.lock();
}
function startFrenzy() {
  game.frenzyT = FRENZY_DUR; game.frenzyUsed = true; game.frenzyCd = FRENZY_CD; addStat('frenzy');
  callout({ title: '狂热模式！', sub: `${FRENZY_DUR} 秒内射速 ×${FRENZY_RATE}`, col: '#ff8a4a', pri: 3, kind: 'frenzy' });
  sfx.multi(3);
}
// 金币栏上方的“+N”：把这一小段时间赚到的金币累加起来显示
function addGain(n) { game.gain.amt += n; game.gain.t = 0; game.gain.pop = 1; }
// 中间的大字播报：优先级高的不会被低的顶掉（同一类会刷新，比如多重捕获的数字往上涨）
function callout(o) {
  const c = game.callout;
  if (c && c.t < c.dur && c.kind !== o.kind && o.pri < c.pri) return;
  game.callout = { ...o, t: 0, dur: o.dur || 1.5 };
}
function noteMultiKill() {
  const m = game.mk;
  if (game.time - m.last > MK_GAP) m.n = 0;
  m.n++; m.last = game.time;
  if (m.n < 3) return;
  const lv = m.n >= 10 ? 3 : m.n >= 6 ? 2 : 1;
  callout({ title: `${['多重捕获', '一扫而空', '全屏横扫'][lv - 1]} ×${m.n}`, col: ['#7fe3ff', '#ffb52e', '#ff6fb1'][lv - 1], pri: lv, kind: 'mk', dur: 1.2 });
  if (m.n === 3 || m.n === 6 || m.n === 10) sfx.multi(lv);
  maxStat('maxMulti', m.n);
}
// 鱼王被打死：金色光束连到同屏每一条同种鱼，全部收网（各按正常倍数给奖励）
function kingSweep(f, bet, reward) {
  addStat('king'); track('king');
  const list = fishes.filter(g => g !== f && g.t === f.t && !g.dead && g.visible && !isPhased(g) && !offscreen(g.x, g.y, 10));
  effects.push({ type: 'kingbeam', x: f.x, y: f.y, links: list.map(g => [g.x, g.y]), t: 0, dur: 0.8 });
  effects.push({ type: 'goldring', x: f.x, y: f.y, r: 260, t: 0, dur: 0.8 });
  withSrc('king', () => { for (const g of list) { burst(g.x, g.y, '#ffe27a', 10, 200, 0.5, 4); kill(g, bet); } });
  game.slowT = Math.max(game.slowT, 0.8); game.shake = Math.max(game.shake, 0.35); game.flash = Math.max(game.flash, 0.35);
  callout({ title: '鱼王！一网打尽', sub: list.length ? `同屏 ${list.length} 条${f.t.name}全部收网` : `鱼王奖励 ×${KING_MULT}  +${reward.toLocaleString()}`, col: '#ffe14a', pri: 4, kind: 'king', dur: 1.8 });
  sfx.big(); sfx.zap();
}
// 鱼种精通：达到门槛自动发星和奖励（不乘炮倍，不计入回报率）
function checkStars(t) {
  const have = save.stars[t.id] || 0, now = starsOf(t);
  for (let s = have; s < now; s++) {
    const r = STAR_REWARD[s] * (t.boss ? 2 : 1);
    save.coins += r; dbg.stars = (dbg.stars || 0) + r;
    banner(`${t.name} 精通 ${'★'.repeat(s + 1)}`, `累计捕获 ${starGoals(t)[s].toLocaleString()} 条  奖励 +${r.toLocaleString()}`, '#ffe066');
    sfx.level();
  }
  if (now > have) save.stars[t.id] = now;
}
// 击败当前海域最深一层的 Boss：解锁下一层并发首通奖励
function checkDepthClear(f) {
  const A = AREAS.find(a => a.boss === f.t.id);
  if (!A || A.id !== save.area) return;
  const v = deepOf(A.id);
  if (f.depth !== v.max) return;
  const r = depthClearReward(A.id, v.max);
  v.max++;
  save.coins += r; dbg.deep = (dbg.deep || 0) + r;
  banner(`深度 ${v.max} 已解锁！`, `${A.name} 深度 ${v.max - 1} 首通奖励 +${r.toLocaleString()}  在“选择海域”里下潜`, '#7fe3ff');
  persist();
}
// 切换当前海域的深度（会刷新鱼群）
function setDepth(d) {
  const v = deepOf(save.area);
  d = clamp(d | 0, 1, v.max);
  if (d === v.cur) return;
  v.cur = d;
  fishes = [];
  for (let i = 0; i < 12; i++) spawnRandom({ u: rand(0.1, 0.7) });
  game.bossTimer = 40;
  persist();
}
function buyUp(u) {
  const lv = upLv(u.id);
  if (lv >= u.max) { toast(`${u.name} 已满级`); return; }
  const cost = upCost(u, lv);
  if (save.coins < cost) { toast(`金币不足，还差 ${(cost - save.coins).toLocaleString()}`); return; }
  save.coins -= cost; save.up[u.id] = lv + 1; track('upbuy');
  sfx.level(); toast(`${u.name} 升到 ${lv + 1} 级：${u.fmt(lv + 1)}`); persist();
}
function gainXp(x) {
  save.xp += x;
  while (save.xp >= xpNeed(save.level)) {
    save.xp -= xpNeed(save.level);
    save.level++;
    const bonus = save.level * 100;
    save.coins += bonus;
    banner(`升级 Lv.${save.level}`, `奖励 ${bonus} 金币`, '#7dffb0');
    sfx.level();
    const k = BET_UNLOCK.indexOf(save.level);
    if (k > 0) toast(`解锁 ${BETS[k]} 倍炮台！点 + 切换`);
    const wm = WMODES.find(m => m.lv === save.level && m.lv > 1);
    if (wm) banner(`解锁武器模式：${wm.name}`, '点炮台左边的按钮切换打法', '#ffb07a');
    const na = AREAS.find(a => a.unlock === save.level && a.unlock > 1);
    if (na) banner(`新海域：${na.name}`, '回到标题，点“选择海域”前往', '#7fe3ff');
  }
}

function tryFire() {
  let wm = curWMode();
  if (wm.id === 'heavy' && save.coins < BETS[0] * HEAVY_COST) wm = WMODES[0]; // 钱只够最小炮倍的普通一发时，退回普通模式
  const n = wm.id === 'spread' ? SPREAD_N : 1, ck = wm.id === 'heavy' ? HEAVY_COST : 1;
  if (game.fireCd > 0 || bullets.length + n > MAX_B) return;
  const tier = save.betIdx, bet = BETS[tier], cost = bet * ck;
  if (save.coins < cost) {
    let k = tier;
    while (k > 0 && BETS[k] * ck > save.coins) k--;
    if (BETS[k] * ck <= save.coins) { save.betIdx = k; toast('金币不足，已自动降低炮倍'); }
    else if (game.lowToastT <= 0 && game.relief == null) { toast('金币不足'); game.lowToastT = 2; }
    game.fireCd = 0.3;
    return;
  }
  save.coins -= cost;
  const tg = game.lockT > 0 && targetable(game.target) ? game.target : null;
  const a = game.aimAng;
  const ml = muzzleLen(), bx = PIV.x + Math.cos(a) * ml, by = PIV.y + Math.sin(a) * ml;
  const shots = wm.id === 'spread'
    ? [-1, 0, 1].map(i => [clamp(a + i * SPREAD_ANG, -Math.PI + 0.05, -0.05), i === 0 ? tg : null, { cost: bet / SPREAD_N, dmg: SPREAD_DMG, szK: 0.75 }])
    : wm.id === 'pierce' ? [[a, tg, { pierce: PIERCE_MAX, dmg: PIERCE_DMG, szK: 1.1 }]]
    : wm.id === 'heavy' ? [[a, tg, { cost, dmg: HEAVY_DMG, netK: HEAVY_NET, szK: 1.45 }]]
    : [[a, tg, {}]];
  let b;
  for (const [ang, t, o] of shots) {
    b = new Bullet(bx, by, ang, tier, t, o);
    if (game.frenzyT > 0 && !b.trail) b.trail = '#ffae6a'; // 狂热时所有子弹都带火焰拖尾
    bullets.push(b);
  }
  effects.push({ type: 'muzzle', x: bx, y: by, ang: a, tier: tier + (wm.id === 'heavy' ? 2 : 0), col: b.col, t: 0, dur: 0.12 });
  game.fireCd = (wm.id === 'heavy' ? 0.32 : 0.16) / (game.frenzyT > 0 ? FRENZY_RATE : 1); game.recoil = 1;
  if (tier >= 5 || wm.id === 'heavy') game.shake = Math.max(game.shake, 0.05 + Math.max(0, tier - 5) * 0.04 + (wm.id === 'heavy' ? 0.06 : 0));
  sfx.shoot(Math.min(6, tier + (wm.id === 'heavy' ? 2 : 0)));
}

/* ---------------- 按钮 / 技能 ---------------- */
function changeBet(d) {
  const k = save.betIdx + d;
  if (k < 0 || k >= BETS.length) return;
  if (k > maxBetIdx()) { toast(`${BETS[k]} 倍炮台需要 Lv.${BET_UNLOCK[k]} 解锁`); return; }
  save.betIdx = k;
  if (d > 0) tutDone('bet');
}
/* ---------------- 新手引导 ----------------
 * 不暂停游戏，只在要点的位置画一个提示气泡；做到了或超时就不再出现。
 * aim：第一次开炮打鱼；laser：第一次能量满；skill：第一次遇到 Boss；bet：抓到 8 条鱼后提示加炮倍 */
const TIPS = {
  aim: { text: '按住屏幕，炮台会朝手指方向连续开炮', max: 1e9 },
  laser: { text: '能量满了！点这里，再点屏幕发射能量炮', max: 12 },
  skill: { text: 'Boss 来了！冰冻能定住它，锁定会让子弹自动追踪', max: 12 },
  bet: { text: '点 + 提高炮倍：每发多花一点，奖励也按倍数翻', max: 10 },
};
function tutDone(id) {
  if (save.tut[id]) return;
  save.tut[id] = 1;
  if (game.tip && game.tip.id === id) game.tip = null;
}
function tipTarget(tip) {
  if (tip.id === 'laser') return ui('laser');
  if (tip.id === 'skill') return ui('freeze');
  if (tip.id === 'bet') return ui('plus');
  // aim：盯住屏幕中间附近的一条小鱼，死了再换
  if (!tip.fish || tip.fish.dead || tip.fish.gone || !tip.fish.visible) {
    let best = null, bd = 1e9;
    for (const f of fishes) {
      if (f.dead || !f.visible || f.t.boss || f.x < 200 || f.x > W - 200 || f.y > 560) continue;
      const d = Math.hypot(f.x - 640, f.y - 320);
      if (d < bd) { bd = d; best = f; }
    }
    tip.fish = best;
  }
  return tip.fish ? { x: tip.fish.x, y: tip.fish.y } : { x: 640, y: 330 };
}
function updateTip(dt) {
  const T = save.tut;
  if (game.tip) {
    game.tip.t += dt;
    if (game.tip.t > TIPS[game.tip.id].max) tutDone(game.tip.id);
    return;
  }
  let id = null;
  if (!T.aim) id = 'aim';
  else if (!T.laser && game.energy >= 100) id = 'laser';
  else if (!T.skill && game.freezeCd <= 0 && fishes.some(f => f.t.boss && !f.dead && f.visible)) id = 'skill';
  else if (!T.bet && (save.stats.catch || 0) >= 8 && save.betIdx < maxBetIdx()) id = 'bet';
  if (id) game.tip = { id, t: 0 };
}
function drawTip(c) {
  const tip = game.tip; if (!tip) return;
  const p = tipTarget(tip), k = game.time;
  const a = Math.min(1, tip.t / 0.3);
  c.save(); c.globalAlpha = a;
  // 目标处的脉冲圈
  const pr = 34 + 10 * Math.sin(k * 6);
  c.strokeStyle = '#ffe066'; c.lineWidth = 4; c.beginPath(); c.arc(p.x, p.y, pr, 0, TAU); c.stroke();
  c.globalAlpha = a * 0.35; c.beginPath(); c.arc(p.x, p.y, pr + 14, 0, TAU); c.stroke(); c.globalAlpha = a;
  // 气泡：目标上方（太靠上就放到下方），左右不出屏
  c.font = `700 20px ${FONT}`;
  const tw = c.measureText(TIPS[tip.id].text).width + 44;
  const above = p.y > 230;
  const bx = clamp(p.x, tw / 2 + 20, W - tw / 2 - 110), by = above ? p.y - 120 : p.y + 120;
  c.fillStyle = 'rgba(255,248,214,0.96)'; rrect(c, bx - tw / 2, by - 26, tw, 52, 26); c.fill();
  c.strokeStyle = '#d08a10'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#5a3000'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(TIPS[tip.id].text, bx, by + 1);
  // 气泡指向目标的箭头（上下跳动）
  const bob = Math.sin(k * 8) * 6;
  const ang = Math.atan2(p.y - by, p.x - bx), dist = Math.hypot(p.x - bx, p.y - by);
  const ax = bx + Math.cos(ang) * (dist - pr - 18 + bob), ay = by + Math.sin(ang) * (dist - pr - 18 + bob);
  c.translate(ax, ay); c.rotate(ang);
  c.fillStyle = '#ffe066'; c.strokeStyle = '#d08a10'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(14, 0); c.lineTo(-10, -13); c.lineTo(-4, 0); c.lineTo(-10, 13); c.closePath(); c.fill(); c.stroke();
  c.restore();
}
function useFreeze() {
  if (game.freezeCd > 0) { toast(`冰冻冷却中 ${Math.ceil(game.freezeCd)}s`); return; }
  game.freezeT = FREEZE_DUR; game.freezeCd = FREEZE_CD * coolMul(); sfx.freeze(); track('skill'); tutDone('skill');
}
function useLock() {
  if (game.lockCd > 0) { toast(`锁定冷却中 ${Math.ceil(game.lockCd)}s`); return; }
  game.lockT = LOCK_DUR; game.lockCd = LOCK_CD * coolMul(); pickTarget(); sfx.lock(); track('skill'); tutDone('skill');
  toast('自动锁定最高倍的鱼，点其他鱼可切换目标');
}
// 能量炮：贯穿瞄准方向上的所有鱼，每条 8 点伤害
function fireLaser() {
  if (game.energy < 100) { toast(`能量 ${Math.floor(game.energy)}%，击杀鱼可以充能`); return; }
  game.energy = 0;
  const dx = Math.cos(game.aimAng), dy = Math.sin(game.aimAng);
  const ml = muzzleLen(), sx = PIV.x + dx * ml, sy = PIV.y + dy * ml;
  effects.push({ type: 'laser', x: sx, y: sy, dx, dy, t: 0, dur: 0.7, col: skinCol(save.betIdx) });
  const bet = BETS[save.betIdx];
  for (const f of fishes) {
    if (f.dead || !f.visible) continue;
    const px = f.x - sx, py = f.y - sy;
    if (px * dx + py * dy < -20) continue;
    if (Math.abs(px * dy - py * dx) <= Math.max(f.t.ha, f.t.hb) * 0.6 + 26) {
      burst(f.x, f.y, '#fff6c0', 10, 180, 0.4, 4);
      withSrc('laser', () => damage(f, bet, LASER_DMG));
    }
  }
  game.shake = 0.3; game.recoil = 1;
  addStat('laser'); track('laser'); sfx.laser(); tutDone('laser');
}
// 点能量炮按钮只是“上膛”，下一次点屏幕才朝那个方向发射（否则鼠标移到按钮时炮口已经转到右边了）
function armLaser() {
  if (game.energy < 100) { fireLaser(); return; } // 能量不足：fireLaser 会提示
  game.laserArm = !game.laserArm;
  if (game.laserArm) toast('点击屏幕任意位置，朝那里发射能量炮（电脑上也可按空格）');
}
function setArea(id) {
  const A = AREAS.find(a => a.id === id);
  if (!A) return;
  if (save.level < A.unlock) { toast(`${A.name} 需要 Lv.${A.unlock} 解锁`); return; }
  if (save.area === id) return;
  save.area = id;
  if (!save.visited.includes(id)) save.visited.push(id);
  paintBg();
  fishes = [];
  for (let i = 0; i < 12; i++) spawnRandom({ u: rand(0.1, 0.7) });
  game.bossTimer = 40;
  sfx.level(); toast(`已前往 ${A.name}`); persist();
}
function pauseGame() { if (game.state === 'play') { game.state = 'paused'; game.firing = false; persist(); } }
const UI = [
  { id: 'minus', x: 548, y: 700, r: 22, on: () => changeBet(-1) },
  { id: 'plus', x: 732, y: 700, r: 22, on: () => changeBet(1) },
  { id: 'laser', x: 1214, y: 310, r: 36, on: armLaser },
  { id: 'auto', x: 1214, y: 400, r: 36, on: () => { game.auto = !game.auto; } },
  { id: 'freeze', x: 1214, y: 490, r: 36, on: useFreeze },
  { id: 'lock', x: 1214, y: 580, r: 36, on: useLock },
  { id: 'horn', x: 1214, y: 216, r: 30, on: useHorn },
  { id: 'chest', x: 44, y: 172, r: 26, on: claimOnline, hide: () => onlineDone() },
  { id: 'wmode', x: 456, y: 688, r: 28, on: cycleWMode, hide: () => save.level < WMODES[1].lv },
  { id: 'season', x: 992, y: 40, r: 22, on: () => openPanel('season') },
  { id: 'mission', x: 1052, y: 40, r: 22, on: () => openPanel('missions') },
  { id: 'pause', x: 1112, y: 40, r: 22, on: pauseGame },
  { id: 'music', x: 1172, y: 40, r: 22, on: toggleMusic },
  { id: 'sound', x: 1232, y: 40, r: 22, on: toggleSound },
];
const ui = id => UI.find(b => b.id === id);
// 点击判定：圆形按钮至少放宽到屏幕上约 48px 直径（TAP_MIN_CSS 是直径）；重叠时选离得最近的
const TAP_MIN_CSS = 48;
function uiAt(p) {
  let best = null, bd = 1e9;
  for (const b of UI) {
    if (b.hide && b.hide()) continue;
    const d = Math.hypot(p.x - b.x, p.y - b.y), R = Math.max(b.r + 8, TAP_MIN_CSS / 2 / scale);
    if (d <= R && d - b.r < bd) { best = b; bd = d - b.r; }
  }
  return best;
}
function toggleMusic() { save.music = !save.music; persist(); toast(save.music ? '音乐：开' : '音乐：关'); }
function toggleSound() { save.muted = !save.muted; persist(); toast(save.muted ? '音效：关' : '音效：开'); }
function openPanel(name) {
  if (game.panel) return;
  game.panelFrom = game.state;
  if (game.state === 'play') { game.state = 'paused'; game.firing = false; }
  game.panel = name;
}
function closePanel() {
  game.panel = null;
  if (game.panelFrom === 'play') game.state = 'play';
  persist();
}
// 每帧绘制时登记可点击的矩形按钮（菜单 / 暂停 / 面板用）
let hitBtns = [];
const addBtn = (x, y, w, h, on) => hitBtns.push({ x, y, w, h, on });
function startGame() {
  game.state = 'play';
  game.tideTimer = rand(120, 150); game.bossTimer = 40; game.relief = null;
  game.goldT = 0; game.goldTimer = rand(150, 210);
  game.frenzyT = 0; game.frenzyUsed = false; game.frenzyCd = 0; game.combo = 0; game.comboT = 0;
  game.bounty = null; game.bountyLeft = 0; game.bountyTimer = 45;
  if (save.tut.aim) toast('按住屏幕瞄准开炮，打到鱼就有金币'); // 新玩家由新手引导提示
  if (isWeekend()) banner('周末宝藏日', '宝箱鱼和幸运海星出现得更多', '#ffd84a');
  FISH.forEach(checkStars); // 老存档：补发已经达到的精通星

}

/* ---------------- 输入 ---------------- */
function toLogical(e) {
  const r = cvs.getBoundingClientRect();
  return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
}
let activePointer = null;
cvs.addEventListener('pointerdown', e => {
  e.preventDefault();
  unlockAudio();
  const p = toLogical(e);
  game.tapX = p.x; game.tapY = p.y; // 面板里需要知道点在哪（例如水族馆点鱼）
  if (game.state === 'splash') { if (game.splashT > 0.8) game.state = 'menu'; return; }
  const hitRect = () => {
    for (let i = hitBtns.length - 1; i >= 0; i--) {
      const b = hitBtns[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { sfx.click(); b.on(); return true; }
    }
    // 小屏：没点中任何按钮时，再把按钮四周放宽一点找最近的（手指比鼠标粗）
    const pad = Math.min(14, Math.max(0, (TAP_MIN_CSS / scale - 40) / 2));
    if (pad > 0) {
      let best = null, bd = 1e9;
      for (const b of hitBtns) {
        const dx = Math.max(b.x - p.x, 0, p.x - b.x - b.w), dy = Math.max(b.y - p.y, 0, p.y - b.y - b.h);
        if (dx <= pad && dy <= pad && dx + dy < bd) { best = b; bd = dx + dy; }
      }
      if (best) { sfx.click(); best.on(); return true; }
    }
    return false;
  };
  if (game.state === 'menu' || game.state === 'paused') { hitRect(); return; }
  if (hitRect()) return; // 游戏中的矩形按钮（看广告领救济金 / Boss 再领一份）
  const ub = uiAt(p);
  if (ub) { sfx.click(); ub.on(); return; }
  if (game.laserArm) {
    game.laserArm = false; game.aimX = p.x; game.aimY = p.y; game.aimAng = aimTo(p.x, p.y);
    fireLaser(); return;
  }
  if (game.lockT > 0) { const f = fishAt(p.x, p.y); if (f) { game.target = f; sfx.lock(); return; } }
  activePointer = e.pointerId; game.firing = true;
  game.aimX = p.x; game.aimY = p.y;
  try { cvs.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
cvs.addEventListener('pointermove', e => {
  if (game.state !== 'play') return;
  if (activePointer !== null && e.pointerId !== activePointer) return;
  if (activePointer === null && e.pointerType !== 'mouse') return;
  const p = toLogical(e);
  if (activePointer === null && uiAt(p)) return; // 鼠标悬停在按钮上时不改变瞄准
  game.aimX = p.x; game.aimY = p.y;
});
const release = e => { if (e.pointerId === activePointer) { activePointer = null; game.firing = false; } };
cvs.addEventListener('pointerup', release);
cvs.addEventListener('pointercancel', release);
cvs.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.code === 'Space' && game.state === 'play') { // 空格：朝鼠标方向发射能量炮
    e.preventDefault(); game.laserArm = false;
    game.aimAng = aimTo(game.aimX, game.aimY); fireLaser(); return;
  }
  if ((e.key === 'q' || e.key === 'Q') && game.state === 'play') { cycleWMode(); return; } // Q：切换武器模式
  if (e.key === 'Escape' || e.key === 'p') {
    if (game.panel === 'ad') return; // 广告播放中不能用键盘关掉
    if (game.panel) closePanel();
    else if (game.state === 'play') pauseGame();
    else if (game.state === 'paused') game.state = 'play';
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); pauseGame(); } });
window.addEventListener('pagehide', persist);

/* ---------------- 更新 ---------------- */
function updateSpawner(dt) {
  if (game.tideT > 0) {
    game.tideT -= dt;
    if (game.tideT <= 0) game.tideTimer = rand(120, 160);
    return;
  }
  if (game.state === 'play') {
    game.tideTimer -= dt; game.bossTimer -= dt;
    if (game.tideTimer <= 0) { startTide(); return; }
    if (game.bossTimer <= 0) {
      game.bossTimer = rand(70, 95);
      if (!fishes.some(f => f.t.boss && !f.dead)) spawnBoss();
    }
  }
  game.spawnT -= dt;
  let alive = 0; for (const f of fishes) if (!f.dead) alive++;
  if (game.spawnT <= 0 && alive < 28) { game.spawnT = rand(0.3, 0.75); spawnRandom(); }
}

let bubbleT = 0;
function updateBubbles(dt) {
  bubbleT -= dt;
  if (bubbleT <= 0) { bubbleT = 0.12; bubbles.push({ x: rand(0, W), y: H - 30, r: rand(2, 6), v: rand(40, 90), ph: rand(0, TAU) }); }
  for (const b of bubbles) { b.y -= b.v * dt; b.x += Math.sin(game.time * 2 + b.ph) * 12 * dt; }
  bubbles = bubbles.filter(b => b.y > -10);
}

function update(dt) {
  game.time += dt;
  if (toastMsg) { toastMsg.t += dt; if (toastMsg.t > 2.2) toastMsg = null; }
  game.dispCoins += (save.coins - game.dispCoins) * Math.min(1, dt * 8);
  if (Math.abs(save.coins - game.dispCoins) < 0.5) game.dispCoins = save.coins;
  if (game.ad && !game.ad.sdk && game.time >= game.ad.end) finishAd(true); // 测试广告播完
  if (game.state === 'splash') { game.splashT += dt; if (game.splashT > 3) game.state = 'menu'; }
  if (game.state === 'menu' && game.offline && !game.panel) { game.panelFrom = 'menu'; game.panel = 'offline'; } // 离线收益 / 回归礼包
  game.saveT = (game.saveT || 0) + dt;
  if (game.saveT > 30) { game.saveT = 0; persist(); } // 定时存档（也刷新离线时间）
  if (game.state === 'paused') return;
  if (game.state === 'play' && !document.hidden) onlineState().sec += dt; // 今天的在线时长（在线宝箱）
  // 演出按真实时间走；顿帧 / 慢动作让后面的世界时间变慢
  game.flash = Math.max(0, game.flash - dt * 2.5);
  if (game.bigWin) { game.bigWin.t += dt; if (game.bigWin.t > game.bigWin.dur) game.bigWin = null; }
  if (game.callout) { game.callout.t += dt; if (game.callout.t > game.callout.dur) game.callout = null; }
  game.gain.t += dt; if (game.gain.t > 1.8) game.gain.amt = 0;
  game.gain.pop = Math.max(0, game.gain.pop - dt * 5);
  if (game.stopT > 0) { game.stopT -= dt; dt *= 0.08; }
  else if (game.slowT > 0) { // 前段 0.3 倍速，最后 0.4 秒逐渐恢复
    game.slowT -= dt;
    dt *= game.slowT > 0.4 ? 0.3 : 1 - 0.7 * Math.max(0, game.slowT) / 0.4;
  }
  updateBubbles(dt);
  updateSpawner(dt);
  for (const f of fishes) f.update(dt);
  fishes = fishes.filter(f => !f.gone);

  if (game.state === 'play') {
    if (game.freezeT > 0) game.freezeT -= dt;
    if (game.slowFishT > 0) game.slowFishT -= dt;
    if (game.freezeCd > 0) game.freezeCd -= dt;
    if (game.lockCd > 0) game.lockCd -= dt;
    if (game.lockT > 0) {
      game.lockT -= dt;
      if (!targetable(game.target)) pickTarget();
      if (game.lockT <= 0) game.target = null;
    }
    if (game.lowToastT > 0) game.lowToastT -= dt;
    if (game.comboT > 0) { game.comboT -= dt; if (game.comboT <= 0) { game.combo = 0; game.frenzyUsed = false; } }
    if (game.frenzyCd > 0) game.frenzyCd -= dt;
    updateBounty(dt);
    if (game.frenzyT > 0) {
      game.frenzyT -= dt;
      if (Math.random() < dt * 24 && particles.length < 450) { // 屏幕两侧往上飘的火星
        const x = Math.random() < 0.5 ? rand(0, 90) : rand(W - 90, W);
        particles.push({ x, y: rand(200, 640), vx: 0, vy: rand(-90, -40), life: 0.8, max: 0.8, r: rand(2, 4), col: '#ff8a3a' });
      }
    }
    game.comboPop = Math.max(0, game.comboPop - dt * 4);
    // 黄金时刻（鱼潮期间不开始）
    if (game.goldT > 0) {
      game.goldT -= dt;
      if (Math.random() < dt * 30 && particles.length < 450) {
        particles.push({ x: rand(0, W), y: rand(60, 620), vx: 0, vy: rand(-40, -15), life: 0.9, max: 0.9, r: rand(2, 4), col: '#ffd84a' });
      }
    } else if (game.tideT <= 0) {
      game.goldTimer -= dt;
      if (game.goldTimer <= 0) startGolden();
    }
    game.achT -= dt;
    if (game.achT <= 0) {
      game.achT = 1;
      for (const a of ACHS) {
        if (achReady(a) && !game.achNotified.has(a.id)) {
          game.achNotified.add(a.id);
          banner('成就达成！', `${a.name}：${a.desc}`, '#c9a7ff'); sfx.level();
        }
      }
    }

    // 瞄准
    let tx = game.aimX, ty = game.aimY;
    if (game.lockT > 0 && game.target) { tx = game.target.x; ty = game.target.y; }
    game.aimAng = aimTo(tx, ty);

    game.fireCd -= dt;
    if (game.firing || game.auto || (game.lockT > 0 && game.target)) tryFire();
    updateTip(dt);

    // 救济金
    if (game.relief == null && save.coins < BETS[0] && bullets.length === 0) {
      game.relief = RELIEF_WAIT; toast(`金币用完啦，${RELIEF_WAIT} 秒后发放救济金`);
    }
    if (game.relief != null) {
      game.relief -= dt;
      if (game.relief <= 0) { game.relief = null; save.coins += RELIEF_COINS; toast(`救济金 +${RELIEF_COINS}`); sfx.coin(); }
    }
  }

  // 子弹
  for (const b of bullets) {
    b.life -= dt;
    if (b.life <= 0) { b.dead = true; continue; }
    if (b.target && !targetable(b.target)) b.target = null;
    if (b.target) {
      const a = Math.atan2(b.target.y - b.y, b.target.x - b.x);
      b.vx = Math.cos(a) * BSPD; b.vy = Math.sin(a) * BSPD;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.trail && gfxLevel < 2 && particles.length < 500) particles.push({ x: b.x, y: b.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.28, max: 0.28, r: 4 * b.sz, col: b.trail });
    if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx); } else if (b.x > W) { b.x = W; b.vx = -Math.abs(b.vx); }
    if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy); } else if (b.y > H) { b.y = H; b.vy = -Math.abs(b.vy); }
    if (b.pierce) {
      for (const f of fishes) {
        if (b.dead) break;
        if (f.dead || !f.visible || isPhased(f) || b.hits.has(f)) continue;
        if (localHit(f, b.x, b.y, 6)) pierceHit(b, f);
      }
    } else if (b.target) { if (localHit(b.target, b.x, b.y, 6)) explode(b); }
    else {
      for (const f of fishes) {
        if (f.dead || !f.visible || isPhased(f)) continue;
        if (localHit(f, b.x, b.y, 6)) { explode(b); break; }
      }
    }
  }
  bullets = bullets.filter(b => !b.dead);

  for (const n of nets) n.t += dt;
  nets = nets.filter(n => n.t < 0.45);
  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    const k = Math.pow(0.04, dt); p.vx *= k; p.vy *= k;
  }
  particles = particles.filter(p => p.life > 0);
  for (const e of effects) e.t += dt;
  updateSpecials(dt);
  effects = effects.filter(e => e.t < e.dur);
  game.shake = Math.max(0, game.shake - dt);
  game.dailyT -= dt;
  if (game.dailyT <= 0) { game.dailyT = 10; checkDaily(); }
  for (const c of coins) {
    c.t += dt; c.spin += dt * 10;
    if (c.t >= c.dur) { c.done = true; sfx.coin(); game.coinBump = 1; }
  }
  coins = coins.filter(c => !c.done);
  for (const t of texts) t.t += dt;
  texts = texts.filter(t => t.t < 1.1);
  // 大字播报期间横幅先等着，避免叠在一起
  if (banners.length && !game.bigWin && !game.callout) { banners[0].t += dt; if (banners[0].t > banners[0].dur) banners.shift(); }
  game.recoil = Math.max(0, game.recoil - dt * 8);
  game.coinBump = Math.max(0, game.coinBump - dt * 5);
  game.saveT += dt;
  if (game.saveT > 3) { game.saveT = 0; persist(); }
}

/* ---------------- 背景（每个海域一套，切换海域时重画） ---------------- */
/* 外部美术（可选）：assets/manifest.json 里列出的图片会替换对应的代码绘制。
 * 例：{ "bg_reef": "bg_reef.jpg", "fish_whale": "fish_whale.png" }，说明见 ART_PROMPTS.md */
// 每一项可以是 "文件名"，也可以是 { "file": "文件名", "scale": 1.2, "flip": true }
// scale：在自动适配大小的基础上再放大/缩小；flip：原图头朝左时水平翻转
// 音效 / 音乐：键名 sfx_xxx 或 bgm，文件是 mp3/ogg/wav，可加 "vol" 调音量（见 SOUND_PROMPTS.md）
const ART = {}, ART_META = {}, AUDIO = {}, AUDIO_RAW = {};
function loadArt() {
  if (typeof fetch === 'undefined' || typeof Image === 'undefined') return;
  fetch('assets/manifest.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).then(m => {
    for (const [key, v] of Object.entries(m || {})) {
      if (key.startsWith('_')) continue;
      const meta = typeof v === 'string' ? { file: v } : v;
      if (!meta || typeof meta.file !== 'string') continue;
      ART_META[key] = {
        scale: +meta.scale || 1, flip: !!meta.flip, vol: meta.vol != null ? +meta.vol : null,
        pivot: Array.isArray(meta.pivot) && meta.pivot.length === 2 ? meta.pivot.map(Number) : null,
      };
      if (key.startsWith('sfx_') || key === 'bgm') {
        fetch('assets/' + meta.file).then(r => (r.ok ? r.arrayBuffer() : null)).then(buf => {
          if (!buf) return;
          AUDIO_RAW[key] = buf; decodeAudio();
        }).catch(() => {});
        continue;
      }
      const img = new Image();
      img.onload = () => { ART[key] = img; if (key === 'bg_' + save.area) paintBg(); };
      img.src = 'assets/' + meta.file;
    }
  }).catch(() => { /* 没有 assets 目录时就用代码绘制 */ });
}
// 浏览器要等玩家第一次点击后才能创建 AudioContext，所以下载好的音频先存着，有了 actx 再解码
function decodeAudio() {
  if (!actx) return;
  for (const [key, buf] of Object.entries(AUDIO_RAW)) {
    delete AUDIO_RAW[key];
    actx.decodeAudioData(buf).then(b => { AUDIO_INFO[key] = analyzeAudio(b); AUDIO[key] = b; }).catch(() => {});
  }
}
// 自动处理 AI 生成的音频：找出开头/结尾的静音（mp3 编码也会在开头加一小段空白），
// 并按响度统一到 -20 dB（RMS），这样换文件时不用手动剪辑和调音量
const AUDIO_INFO = {};
function analyzeAudio(b) {
  const ch = b.getChannelData(0), sr = b.sampleRate, n = ch.length;
  let peak = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(ch[i]); if (v > peak) peak = v; }
  const thr = Math.max(0.002, peak * 0.05);
  let a = 0, z = n - 1;
  while (a < n && Math.abs(ch[a]) <= thr) a++;
  while (z > a && Math.abs(ch[z]) <= thr) z--;
  let sum = 0;
  for (let i = a; i <= z; i++) sum += ch[i] * ch[i];
  const rms = Math.sqrt(sum / Math.max(1, z - a + 1)) || 1e-4;
  const gain = clamp(Math.min(Math.pow(10, -20 / 20) / rms, 0.95 / Math.max(peak, 1e-4)), 0.1, 8);
  return { start: Math.max(0, a / sr - 0.004), end: Math.min(b.duration, z / sr + 0.03), gain };
}
// 鱼图的显示尺寸：等比缩放到刚好装进命中椭圆外扩一圈的框里，所以图大小和命中范围一致
function spriteSize(t, spr) {
  const meta = ART_META['fish_' + t.id] || { scale: 1 };
  const s = Math.min(t.ha * 2.5 / spr.width, t.hb * 3.1 / spr.height) * meta.scale;
  return { w: spr.width * s, h: spr.height * s, flip: meta.flip };
}
// 大图每帧缩小绘制会有锯齿也费性能：按需要的尺寸（×2 适配高清屏）预先缩一份
const sprCache = new Map();
function spriteFor(t, spr, w) {
  const want = Math.min(spr.width, Math.ceil(w * 2));
  let cv = sprCache.get(spr);
  if (cv && cv.width >= want * 0.9) return cv;
  let src = spr, sw = spr.width, sh = spr.height;
  while (sw / 2 >= want) { // 逐级减半，画质更好
    const nw = Math.round(sw / 2), nh = Math.round(sh / 2), tmp = document.createElement('canvas');
    tmp.width = nw; tmp.height = nh;
    const tc = tmp.getContext('2d'); tc.imageSmoothingQuality = 'high';
    tc.drawImage(src, 0, 0, nw, nh);
    src = tmp; sw = nw; sh = nh;
  }
  cv = src === spr ? spr : src;
  if (cv !== spr) sprCache.set(spr, cv);
  return cv;
}

const BS = 1.5;
const bg = document.createElement('canvas');
bg.width = W * BS; bg.height = H * BS;
function paintBg() {
  const A = curArea(), LK = curLook();
  const c = bg.getContext('2d');
  c.setTransform(BS, 0, 0, BS, 0, 0);
  const art = ART['bg_' + A.id];
  if (art) { // 外部背景图：等比铺满
    const s = Math.max(W / art.width, H / art.height), iw = art.width * s, ih = art.height * s;
    c.drawImage(art, (W - iw) / 2, (H - ih) / 2, iw, ih);
    return;
  }
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, A.grad[0]); g.addColorStop(0.45, A.grad[1]); g.addColorStop(1, A.grad[2]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 光源（海面阳光 / 熔岩的底部红光）
  const sg0 = c.createRadialGradient(W / 2, LK.glowY, 0, W / 2, LK.glowY, 760);
  sg0.addColorStop(0, `rgba(${LK.glow},0.45)`); sg0.addColorStop(0.5, `rgba(${LK.glow},0.12)`); sg0.addColorStop(1, `rgba(${LK.glow},0)`);
  c.fillStyle = sg0; c.fillRect(0, 0, W, H);
  // 最远的山影（带雾，很淡）
  c.fillStyle = `rgba(${LK.fog},0.22)`;
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 30) c.lineTo(x, 500 - Math.abs(Math.sin(x * 0.006 + A.unlock * 2)) * 110 - Math.sin(x * 0.023) * 22);
  c.lineTo(W, H); c.closePath(); c.fill();
  // 远处的岩柱
  c.fillStyle = `rgba(${LK.fog},0.16)`;
  [[180, 60, 300], [470, 40, 220], [820, 70, 330], [1110, 50, 260]].forEach(([x, w, h]) => {
    c.beginPath(); c.moveTo(x - w, 600); c.quadraticCurveTo(x - w * 0.4, 600 - h * 0.6, x - w * 0.15, 600 - h);
    c.lineTo(x + w * 0.2, 600 - h * 0.92); c.quadraticCurveTo(x + w * 0.5, 600 - h * 0.5, x + w, 600); c.closePath(); c.fill();
  });
  if (A.id === 'ice') { // 头顶的浮冰
    for (let x = -30; x < W; x += rand(110, 170)) {
      const w = rand(120, 210), d = rand(50, 120);
      const ig = c.createLinearGradient(0, 0, 0, d);
      ig.addColorStop(0, 'rgba(255,255,255,0.95)'); ig.addColorStop(1, 'rgba(200,240,255,0.5)');
      c.fillStyle = ig; c.beginPath(); c.moveTo(x, 0);
      for (let i = 1; i < 6; i++) c.lineTo(x + w * i / 6 + rand(-8, 8), d * (i % 2 ? rand(0.65, 1) : rand(0.2, 0.45)));
      c.lineTo(x + w, 0); c.closePath(); c.fill();
    }
  }
  // 远处剪影
  c.fillStyle = A.far;
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) c.lineTo(x, 590 - Math.abs(Math.sin(x * 0.011 + A.unlock)) * 70 - Math.sin(x * 0.037) * 18);
  c.lineTo(W, H); c.closePath(); c.fill();
  if (A.id === 'reef') {
    const coral = (x, y, len, ang, w, d, col) => {
      if (d === 0) return;
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      coral(x2, y2, len * 0.75, ang - rand(0.3, 0.6), w * 0.72, d - 1, col);
      coral(x2, y2, len * 0.75, ang + rand(0.3, 0.6), w * 0.72, d - 1, col);
    };
    [[150, '#e8637a'], [330, '#f39a4a'], [940, '#c45cd6'], [1130, '#e8637a'], [60, '#f3c14a'], [1230, '#f39a4a']]
      .forEach(([x, col]) => coral(x, 660, rand(26, 38), -Math.PI / 2 + rand(-0.2, 0.2), 9, 5, col));
  } else if (A.id === 'abyss') { // 发光蘑菇和管虫
    [[90, '#5ff3e0'], [210, '#c77dff'], [370, '#5ff3e0'], [930, '#c77dff'], [1080, '#5ff3e0'], [1210, '#c77dff']].forEach(([x, col]) => {
      for (let k = 0; k < 3; k++) {
        const sx = x + k * 26 - 26, h = rand(30, 80), r = rand(12, 22);
        c.strokeStyle = '#3a3f5a'; c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(sx, 662); c.quadraticCurveTo(sx + rand(-10, 10), 662 - h / 2, sx, 662 - h); c.stroke();
        const halo = c.createRadialGradient(sx, 662 - h, 0, sx, 662 - h, r * 3);
        halo.addColorStop(0, col + '66'); halo.addColorStop(1, col + '00');
        c.fillStyle = halo; c.beginPath(); c.arc(sx, 662 - h, r * 3, 0, TAU); c.fill();
        c.fillStyle = col; c.beginPath(); c.ellipse(sx, 662 - h, r, r * 0.6, 0, Math.PI, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.6)';
        for (let d = 0; d < 3; d++) { c.beginPath(); c.arc(sx + rand(-r * 0.6, r * 0.6), 662 - h - rand(2, r * 0.4), 2, 0, TAU); c.fill(); }
      }
    });
    for (let i = 0; i < 14; i++) {
      const x = rand(440, 880), h = rand(18, 50);
      c.strokeStyle = '#d8d2c4'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(x, 665); c.lineTo(x + rand(-4, 4), 665 - h); c.stroke();
      c.fillStyle = '#ff4a5a'; c.beginPath(); c.arc(x, 665 - h, 4, 0, TAU); c.fill();
    }
  } else if (A.id === 'lava') { // 火山口
    [[130, 90], [360, 60], [930, 70], [1150, 100]].forEach(([x, h]) => {
      const w = h * 0.9;
      const vg = c.createLinearGradient(0, 664 - h, 0, 664);
      vg.addColorStop(0, '#2a1612'); vg.addColorStop(1, '#0c0605');
      c.fillStyle = vg;
      c.beginPath(); c.moveTo(x - w, 664); c.lineTo(x - w * 0.22, 664 - h); c.lineTo(x + w * 0.22, 664 - h); c.lineTo(x + w, 664); c.closePath(); c.fill();
      const halo = c.createRadialGradient(x, 664 - h, 0, x, 664 - h, h * 1.2);
      halo.addColorStop(0, 'rgba(255,140,40,0.55)'); halo.addColorStop(1, 'rgba(255,60,0,0)');
      c.fillStyle = halo; c.beginPath(); c.arc(x, 664 - h, h * 1.2, 0, TAU); c.fill();
      c.fillStyle = '#ffb347'; c.beginPath(); c.ellipse(x, 664 - h, w * 0.22, 5, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,120,30,0.8)'; c.lineWidth = 3; c.lineCap = 'round'; // 流下的岩浆
      c.beginPath(); c.moveTo(x - w * 0.1, 664 - h); c.quadraticCurveTo(x - w * 0.3, 664 - h * 0.5, x - w * 0.45, 664); c.stroke();
    });
  } else if (A.id === 'wreck') { // 斜躺在海底的沉船、断桅、锚、木桶和散落的金币
    c.save(); c.translate(960, 640); c.rotate(-0.09);
    // 断掉的桅杆和破帆
    c.strokeStyle = '#1a2622'; c.lineWidth = 12; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-40, -70); c.lineTo(10, -330); c.stroke();
    c.lineWidth = 7; c.beginPath(); c.moveTo(-60, -250); c.lineTo(90, -280); c.stroke();
    c.fillStyle = 'rgba(150,190,170,0.22)';
    c.beginPath(); c.moveTo(-50, -245); c.lineTo(80, -272); c.lineTo(70, -200); c.lineTo(40, -215); c.lineTo(20, -150); c.lineTo(-10, -175); c.lineTo(-40, -140); c.closePath(); c.fill();
    c.strokeStyle = '#1a2622'; c.lineWidth = 9;
    c.beginPath(); c.moveTo(150, -60); c.lineTo(190, -190); c.stroke(); // 第二根桅杆，断了一半
    // 船身
    const hg = c.createLinearGradient(0, -120, 0, 30);
    hg.addColorStop(0, '#2c3c36'); hg.addColorStop(1, '#0a1210');
    c.fillStyle = hg;
    c.beginPath(); c.moveTo(-260, -110); c.lineTo(-200, -60); c.quadraticCurveTo(-60, 30, 160, 20);
    c.lineTo(250, -40); c.lineTo(280, -120); c.lineTo(190, -95); c.lineTo(120, -128); c.lineTo(60, -100);
    c.lineTo(-20, -112); c.lineTo(-90, -96); c.lineTo(-170, -118); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 2;
    for (let i = 0; i < 4; i++) { // 船板
      c.beginPath(); c.moveTo(-220 + i * 12, -88 + i * 24); c.quadraticCurveTo(-40, -50 + i * 26, 255 - i * 10, -100 + i * 22); c.stroke();
    }
    c.fillStyle = '#060a09'; // 船身上的破洞
    c.beginPath(); c.moveTo(40, -60); c.lineTo(85, -75); c.lineTo(110, -40); c.lineTo(70, -20); c.lineTo(50, -35); c.closePath(); c.fill();
    for (const px of [-150, -90, -30, 150, 200]) { // 舷窗：里面透出幽绿的光
      const pg = c.createRadialGradient(px, -72, 0, px, -72, 26);
      pg.addColorStop(0, 'rgba(140,255,210,0.45)'); pg.addColorStop(1, 'rgba(140,255,210,0)');
      c.fillStyle = pg; c.beginPath(); c.arc(px, -72, 26, 0, TAU); c.fill();
      c.fillStyle = 'rgba(170,255,220,0.75)'; c.beginPath(); c.arc(px, -72, 6, 0, TAU); c.fill();
      c.strokeStyle = '#4a5a40'; c.lineWidth = 2.5; c.stroke();
    }
    c.restore();
    // 锚（半埋在沙里）
    c.save(); c.translate(230, 650); c.rotate(0.35);
    c.strokeStyle = '#2a3430'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, -110); c.lineTo(0, 0); c.stroke();
    c.beginPath(); c.moveTo(-28, -88); c.lineTo(28, -88); c.stroke();
    c.beginPath(); c.arc(0, -40, 42, 0.25, Math.PI - 0.25); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.arc(0, -122, 11, 0, TAU); c.stroke();
    c.restore();
    // 木桶
    for (const [x, ang] of [[360, 0.2], [410, -1.2]]) {
      c.save(); c.translate(x, 650); c.rotate(ang);
      const bg2 = c.createLinearGradient(-26, 0, 26, 0);
      bg2.addColorStop(0, '#2a1e12'); bg2.addColorStop(0.5, '#5a4128'); bg2.addColorStop(1, '#22180e');
      c.fillStyle = bg2; c.beginPath(); c.ellipse(0, -18, 24, 32, 0, 0, TAU); c.fill();
      c.strokeStyle = '#3a4038'; c.lineWidth = 4;
      for (const y of [-38, 2]) { c.beginPath(); c.moveTo(-22, y); c.lineTo(22, y); c.stroke(); }
      c.restore();
    }
    // 海草
    for (const x of [90, 140, 520, 590, 1230]) {
      c.strokeStyle = A.weed[x % 2]; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, 664);
      for (let k = 1; k <= 6; k++) c.lineTo(x + Math.sin(k * 1.3 + x) * 10, 664 - k * 22);
      c.stroke();
    }
  } else { // 冰晶簇
    const shard = (x, ang, h, w) => {
      c.save(); c.translate(x, 664); c.rotate(ang);
      const sg = c.createLinearGradient(-w, 0, w, 0);
      sg.addColorStop(0, 'rgba(220,250,255,0.9)'); sg.addColorStop(0.5, 'rgba(150,215,245,0.75)'); sg.addColorStop(1, 'rgba(90,160,210,0.8)');
      c.fillStyle = sg;
      c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h); c.lineTo(0, -h - w * 1.4); c.lineTo(w, -h); c.lineTo(w, 0); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(-w * 0.4, -4); c.lineTo(-w * 0.4, -h); c.stroke();
      c.restore();
    };
    [100, 300, 960, 1150].forEach(x => {
      for (let k = 0; k < 4; k++) shard(x + rand(-30, 30), rand(-0.5, 0.5), rand(40, 110), rand(8, 14));
    });
  }
  // 海底上方的雾带，让远景和海底过渡更自然
  const fogG = c.createLinearGradient(0, 540, 0, 670);
  fogG.addColorStop(0, `rgba(${LK.fog},0)`); fogG.addColorStop(1, `rgba(${LK.fog},0.28)`);
  c.fillStyle = fogG; c.fillRect(0, 540, W, 130);
  // 海底
  const sg = c.createLinearGradient(0, 640, 0, H);
  sg.addColorStop(0, A.sand[0]); sg.addColorStop(1, A.sand[1]);
  c.fillStyle = sg;
  c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) c.lineTo(x, 652 + Math.sin(x * 0.012) * 8 + Math.sin(x * 0.041) * 3);
  c.lineTo(W, H); c.closePath(); c.fill();
  c.fillStyle = A.speck;
  for (let i = 0; i < 260; i++) c.fillRect(rand(0, W), rand(662, H), 2, 2);
  [[260, 676, 34, 18], [880, 680, 44, 20], [1040, 684, 26, 13], [420, 688, 20, 10]].forEach(([x, y, rx, ry]) => {
    const rg = c.createRadialGradient(x - rx * 0.3, y - ry * 0.5, 2, x, y, rx);
    rg.addColorStop(0, A.rock[0]); rg.addColorStop(1, A.rock[1]);
    c.fillStyle = rg; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
  });
  if (A.id === 'lava') { // 海底发光的岩浆裂缝
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      let x = rand(0, W), y = rand(664, 712);
      const pts = [[x, y]];
      for (let k = 0; k < 5; k++) { x += rand(18, 40); y += rand(-7, 7); pts.push([x, y]); }
      for (const [lw, col] of [[7, 'rgba(255,80,20,0.35)'], [2.5, '#ffb347']]) {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        pts.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke();
      }
    }
  }
  if (A.id === 'reef') {
    const star = (x, y, r, col) => {
      c.fillStyle = col; c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      c.closePath(); c.fill();
    };
    star(380, 700, 12, '#ff7b4a'); star(1000, 704, 10, '#ffb84a'); star(200, 708, 9, '#ff5e7a');
  }
  if (A.id === 'wreck') { // 沙里散落的金币，闪着光
    for (let i = 0; i < 26; i++) {
      const x = i < 16 ? rand(820, 1180) : rand(300, 520), y = rand(668, 708);
      c.fillStyle = 'rgba(255,210,80,0.22)'; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill();
      c.fillStyle = i % 3 ? '#d8a830' : '#ffe27a'; c.beginPath(); c.ellipse(x, y, 4, 2.4, rand(-0.4, 0.4), 0, TAU); c.fill();
    }
  }
}
if (save.level < curArea().unlock) save.area = 'reef';
computeOffline();
paintBg();
loadArt();

/* ---------------- 氛围层：焦散光纹、海雪、暗角（每帧绘制） ---------------- */
// 可平铺的焦散纹理：Voronoi 边缘，启动时生成一次
const CN = 192, caustic = document.createElement('canvas');
let causticPat = null;
(function makeCaustic() {
  caustic.width = caustic.height = CN;
  const c = caustic.getContext('2d');
  const img = c.createImageData && c.createImageData(CN, CN);
  if (!img || !img.data) return; // 无头模拟时跳过
  const d = img.data, pts = Array.from({ length: 13 }, () => [Math.random() * CN, Math.random() * CN]);
  for (let y = 0; y < CN; y++) {
    for (let x = 0; x < CN; x++) {
      let f1 = 1e9, f2 = 1e9;
      // 坐标扭曲（周期整除 CN，保证可平铺），让光纹变成弯曲的
      const wx = x + Math.sin(y / CN * TAU * 2) * 7 + Math.sin(y / CN * TAU * 5) * 2.5;
      const wy = y + Math.sin(x / CN * TAU * 3) * 6;
      for (const [px, py] of pts) {
        let dx = Math.abs(((wx % CN) + CN) % CN - px), dy = Math.abs(((wy % CN) + CN) % CN - py);
        if (dx > CN / 2) dx = CN - dx; if (dy > CN / 2) dy = CN - dy;
        const dd = dx * dx + dy * dy;
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      const e = Math.sqrt(f2) - Math.sqrt(f1), v = Math.max(0, 1 - e / 9), i = (y * CN + x) * 4;
      d[i] = 215; d[i + 1] = 248; d[i + 2] = 255; d[i + 3] = Math.pow(v, 3) * 255;
    }
  }
  c.putImageData(img, 0, 0);
  causticPat = ctx.createPattern(caustic, 'repeat');
})();
// 焦散先画到半分辨率的离屏画布，再用渐变遮罩（上方和海底亮、中间淡）
const fx = document.createElement('canvas');
fx.width = W / 2; fx.height = H / 2;
function drawCaustics(c) {
  const k = curLook().caus;
  if (gfxLevel >= 2 || !causticPat || k <= 0 || ART['bg_' + curArea().id] && k < 0.5) return;
  const f = fx.getContext('2d');
  f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1;
  f.clearRect(0, 0, fx.width, fx.height);
  f.fillStyle = causticPat;
  for (const [sp, sc, al, dir] of [[9, 0.9, 0.8, 1], [6, 0.65, 0.6, -1]]) {
    const tx = (game.time * sp * dir) % (CN * sc), ty = (game.time * sp * 0.5) % (CN * sc);
    f.save(); f.globalAlpha = al; if (dir < 0) f.globalCompositeOperation = 'lighter';
    f.translate(tx, ty); f.scale(sc, sc * 0.65);
    f.fillRect(-tx / sc - CN, -ty / (sc * 0.65) - CN, fx.width / sc + CN * 2, fx.height / (sc * 0.65) + CN * 2);
    f.restore();
  }
  f.globalCompositeOperation = 'destination-in';
  const m = f.createLinearGradient(0, 0, 0, fx.height);
  m.addColorStop(0, 'rgba(0,0,0,0.85)'); m.addColorStop(0.3, 'rgba(0,0,0,0.12)');
  m.addColorStop(0.8, 'rgba(0,0,0,0.04)'); m.addColorStop(0.91, 'rgba(0,0,0,0.9)'); m.addColorStop(1, 'rgba(0,0,0,0.7)');
  f.fillStyle = m; f.fillRect(0, 0, fx.width, fx.height);
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.24 * k;
  c.drawImage(fx, 0, 0, W, H);
  c.restore();
}
// 海面：顶部闪烁的波光
function drawSurface(c) {
  const LK = curLook();
  if (LK.glowY > 0) return; // 熔岩海沟看不到海面
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = `rgba(${LK.glow},${0.12 - i * 0.03})`;
    c.beginPath();
    for (let x = 0; x <= W; x += 16) c.lineTo(x, 8 + i * 9 + Math.sin(x * 0.02 + game.time * (1.6 + i * 0.4) + i) * 4);
    c.stroke();
  }
  c.restore();
}
// 海雪：缓慢飘落的细小颗粒，近大远小，有景深
const snow = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), ph: rand(0, TAU) }));
let snowT = 0;
function drawSnow(c) {
  const dt = clamp(game.time - snowT, 0, 0.1); snowT = game.time;
  const A = curArea(), col = A.ember ? '255,170,90' : A.glow ? '140,255,235' : '230,245,255';
  c.save();
  for (const s of snow) {
    s.y += (6 + 14 * s.z) * dt * (A.ember ? -1 : 1); s.x += Math.sin(game.time * 0.5 + s.ph) * 6 * dt;
    if (s.y > H) { s.y = -4; s.x = rand(0, W); } else if (s.y < -6) { s.y = H; s.x = rand(0, W); }
    c.fillStyle = `rgba(${col},${0.12 + 0.3 * s.z})`;
    c.beginPath(); c.arc(s.x, s.y, 0.6 + 1.6 * s.z, 0, TAU); c.fill();
  }
  c.restore();
}
// 暗角：四周压暗，视线集中到中间
const vig = document.createElement('canvas');
vig.width = W / 2; vig.height = H / 2;
(function makeVignette() {
  const c = vig.getContext('2d');
  const g = c.createRadialGradient(W / 4, H / 4 - 20, H * 0.22, W / 4, H / 4, W * 0.36);
  g.addColorStop(0, 'rgba(0,8,20,0)'); g.addColorStop(1, 'rgba(0,8,20,0.5)');
  c.fillStyle = g; c.fillRect(0, 0, W / 2, H / 2);
})();
// 鱼投在海底的影子
function drawFishShadows(c) {
  if (gfxLevel >= 2) return;
  c.save();
  for (const f of fishes) {
    if (!f.visible || f.dead || f.t.len < 60 || f.y > 640) continue;
    const k = 0.25 + 0.75 * (f.y / 640), w = f.t.ha * (0.6 + 0.5 * k);
    c.globalAlpha = 0.16 * k;
    c.fillStyle = '#000814';
    c.beginPath(); c.ellipse(f.x, 676 + (1 - k) * 6, w, w * 0.16, 0, 0, TAU); c.fill();
  }
  c.restore();
}

const weeds = Array.from({ length: 11 }, (_, i) => ({
  x: i < 5 ? rand(20, 470) : rand(810, 1260), h: rand(70, 160), seg: 9, ph: rand(0, TAU),
  ci: Math.random() < 0.5 ? 0 : 1, w: rand(5, 9),
}));

/* ---------------- 绘制：鱼 ---------------- */
function bodyPath(c, a, b, nose) {
  c.beginPath();
  c.moveTo(a, 0);
  c.bezierCurveTo(a * nose, -b * 1.25, -a * 0.55, -b * 1.15, -a, 0);
  c.bezierCurveTo(-a * 0.55, b * 1.15, a * nose, b * 1.25, a, 0);
  c.closePath();
}
function drawGeneric(c, t, L, wag) {
  const a = L * 0.36, b = L * t.fat, nose = t.nose || 1;
  if (t.boss) {
    const p = 0.5 + 0.5 * Math.sin(game.time * 3);
    const hg = c.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.62);
    hg.addColorStop(0, `rgba(255,220,90,${0.35 + 0.2 * p})`); hg.addColorStop(1, 'rgba(255,220,90,0)');
    c.fillStyle = hg; c.beginPath(); c.arc(0, 0, L * 0.62, 0, TAU); c.fill();
  }
  // 尾巴
  const tx = -a * 0.85, sw = wag * b * 0.5;
  c.fillStyle = t.tail || t.c2;
  c.beginPath();
  c.moveTo(tx + a * 0.1, 0);
  c.quadraticCurveTo(tx - a * 0.3, -b * 0.3 + sw, tx - a * 0.55, -b * (t.shark ? 1.4 : 1.05) + sw);
  c.quadraticCurveTo(tx - a * 0.38, sw, tx - a * 0.55, b * 1.05 + sw);
  c.quadraticCurveTo(tx - a * 0.3, b * 0.3 + sw, tx + a * 0.1, 0);
  c.fill();
  // 背鳍 / 腹鳍
  c.fillStyle = t.c2;
  c.beginPath(); c.moveTo(-a * 0.45, -b * 0.7);
  c.quadraticCurveTo(-a * 0.1, -b * (t.shark ? 2.3 : 1.6), a * 0.3, -b * 0.8); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-a * 0.3, b * 0.75);
  c.quadraticCurveTo(-a * 0.1, b * 1.4, a * 0.15, b * 0.8); c.closePath(); c.fill();
  if (t.drill) { // 钻头鱼：头上旋转的金属钻头
    const dl = L * 0.32, dw = b * 0.55, x0 = a * 0.8;
    const dg = c.createLinearGradient(0, -dw, 0, dw);
    dg.addColorStop(0, '#f4f8fc'); dg.addColorStop(0.5, '#a9b6c4'); dg.addColorStop(1, '#5d6b7a');
    c.fillStyle = dg; c.beginPath(); c.moveTo(x0, -dw); c.lineTo(x0 + dl, 0); c.lineTo(x0, dw); c.closePath(); c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(40,50,60,0.6)'; c.lineWidth = 2;
    const off = (game.time * 60) % 10;
    for (let k = -1; k < dl / 10 + 1; k++) {
      const x = x0 + k * 10 + off;
      c.beginPath(); c.moveTo(x, -dw); c.lineTo(x + 6, dw); c.stroke();
    }
    c.restore();
    c.strokeStyle = '#3a4654'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x0, -dw); c.lineTo(x0 + dl, 0); c.lineTo(x0, dw); c.stroke();
  }
  // 身体
  const g = c.createLinearGradient(0, -b, 0, b);
  g.addColorStop(0, t.c2); g.addColorStop(0.45, t.c1); g.addColorStop(1, t.belly || '#fff');
  c.fillStyle = g; bodyPath(c, a, b, nose); c.fill();
  if (t.stripes) {
    c.save(); bodyPath(c, a, b, nose); c.clip();
    c.fillStyle = '#fff'; c.strokeStyle = '#2a1408'; c.lineWidth = 1.5;
    for (const sx of [a * 0.38, -a * 0.25]) {
      c.beginPath(); c.ellipse(sx, 0, b * 0.22, b * 1.4, 0, 0, TAU); c.fill(); c.stroke();
    }
    c.restore();
  }
  if (t.lure) {
    c.fillStyle = '#9fe8ff';
    for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(a * 0.5 - i * a * 0.28, b * 0.55, b * 0.08, 0, TAU); c.fill(); }
    const lx = a * 1.25, ly = -b * 1.9 + wag * b * 0.15;
    c.strokeStyle = t.c2; c.lineWidth = Math.max(1.5, L * 0.02);
    c.beginPath(); c.moveTo(a * 0.55, -b * 0.85); c.quadraticCurveTo(a * 0.8, -b * 2.3, lx, ly); c.stroke();
    const pulse = 0.7 + 0.3 * Math.sin(game.time * 5);
    const gg = c.createRadialGradient(lx, ly, 0, lx, ly, b * 1.1);
    gg.addColorStop(0, `rgba(255,250,180,${0.9 * pulse})`); gg.addColorStop(1, 'rgba(255,240,120,0)');
    c.fillStyle = gg; c.beginPath(); c.arc(lx, ly, b * 1.1, 0, TAU); c.fill();
    c.fillStyle = '#fff8c0'; c.beginPath(); c.arc(lx, ly, b * 0.22, 0, TAU); c.fill();
  }
  if (t.boss) {
    c.strokeStyle = 'rgba(170,110,20,0.35)'; c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      c.beginPath(); c.moveTo(a * 0.75, b * (0.3 + i * 0.13));
      c.quadraticCurveTo(a * 0.2, b * (0.5 + i * 0.13), -a * 0.3, b * (0.45 + i * 0.1)); c.stroke();
    }
    for (let i = 0; i < 3; i++) { // 闪光
      const k = (game.time * 0.7 + i / 3) % 1;
      const sx = a * (0.6 - k * 1.4), sy = -b * (0.3 + 0.2 * Math.sin(i * 2));
      c.fillStyle = `rgba(255,255,255,${Math.sin(k * Math.PI) * 0.9})`;
      c.beginPath(); c.arc(sx, sy, 3, 0, TAU); c.fill();
    }
  }
  if (t.shark) {
    c.strokeStyle = 'rgba(30,40,50,0.45)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(a * (0.42 - i * 0.08), -b * 0.35); c.lineTo(a * (0.38 - i * 0.08), b * 0.3); c.stroke(); }
    c.beginPath(); c.moveTo(a * 0.95, b * 0.25); c.quadraticCurveTo(a * 0.75, b * 0.45, a * 0.6, b * 0.3); c.stroke();
  } else {
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, L * 0.018);
    c.beginPath(); c.arc(a * 0.45, 0, b * 0.7, Math.PI * 0.65, Math.PI * 1.35); c.stroke();
  }
  // 胸鳍
  c.globalAlpha *= 0.85; c.fillStyle = t.c2;
  c.beginPath(); c.ellipse(a * 0.12, b * 0.25, b * 0.45, b * 0.17, 0.5 + wag * 0.3, 0, TAU); c.fill();
  c.globalAlpha /= 0.85;
  // 眼睛
  const er = Math.max(2.5, b * 0.26 * (t.eye || 1)), ex = a * (t.shark ? 0.7 : 0.6), ey = -b * 0.2;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(ex + er * 0.15, ey, er * 0.58, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + er * 0.3, ey - er * 0.3, er * 0.2, 0, TAU); c.fill();
}
function drawPuffer(c, t, L, wag) {
  const r = L * 0.32;
  c.fillStyle = t.c2;
  c.beginPath(); c.moveTo(-r * 0.8, 0);
  c.lineTo(-r * 1.5, -r * 0.55 + wag * r * 0.2); c.lineTo(-r * 1.5, r * 0.55 + wag * r * 0.2); c.closePath(); c.fill();
  c.strokeStyle = t.c2; c.lineWidth = 2.2; c.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU;
    c.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    c.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25);
  }
  c.stroke();
  const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#fff6c8'); g.addColorStop(0.6, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,240,0.7)'; c.beginPath(); c.ellipse(0, r * 0.45, r * 0.7, r * 0.4, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(120,70,10,0.5)';
  [[-0.3, -0.4], [0.05, -0.55], [-0.55, -0.05], [0.2, -0.2]].forEach(([x, y]) => { c.beginPath(); c.arc(x * r, y * r, r * 0.08, 0, TAU); c.fill(); });
  c.fillStyle = t.c2; c.beginPath(); c.ellipse(-r * 0.05, r * 0.15, r * 0.3, r * 0.12, 0.6 + wag * 0.4, 0, TAU); c.fill();
  const er = r * 0.24;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(r * 0.45, -r * 0.25, er, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(r * 0.52, -r * 0.25, er * 0.55, 0, TAU); c.fill();
  c.strokeStyle = '#7a4a0a'; c.lineWidth = 2; c.beginPath(); c.arc(r * 0.88, r * 0.12, r * 0.08, 0, TAU); c.stroke();
}
function drawTurtle(c, t, L, wag) {
  const a = L * 0.32, b = L * 0.26;
  c.fillStyle = '#86c06b';
  for (const s of [-1, 1]) {
    c.save(); c.translate(a * 0.35, s * b * 0.75); c.rotate(s * (-0.35 + wag * 0.45));
    c.beginPath(); c.ellipse(-b * 0.15, s * b * 0.5, b * 0.24, b * 0.62, s * 0.5, 0, TAU); c.fill(); c.restore();
    c.save(); c.translate(-a * 0.65, s * b * 0.6); c.rotate(s * (0.3 - wag * 0.3));
    c.beginPath(); c.ellipse(-b * 0.1, s * b * 0.25, b * 0.16, b * 0.3, -s * 0.5, 0, TAU); c.fill(); c.restore();
  }
  c.beginPath(); c.moveTo(-a * 0.9, 0); c.lineTo(-a * 1.3, wag * b * 0.1 - b * 0.08); c.lineTo(-a * 1.3, wag * b * 0.1 + b * 0.08); c.fill();
  c.beginPath(); c.ellipse(a * 1.12, wag * b * 0.04, a * 0.3, b * 0.3, 0, 0, TAU); c.fill();
  c.fillStyle = '#111';
  c.beginPath(); c.arc(a * 1.25, -b * 0.15, 2.5, 0, TAU); c.arc(a * 1.25, b * 0.15, 2.5, 0, TAU); c.fill();
  const g = c.createRadialGradient(-a * 0.2, -b * 0.2, 4, 0, 0, a);
  g.addColorStop(0, t.c1); g.addColorStop(0.7, '#5f8a33'); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, a, b, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(40,60,20,0.75)'; c.lineWidth = 2;
  const hr = b * 0.42, pts = [];
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const an = i / 6 * TAU, px = Math.cos(an) * hr * 1.2, py = Math.sin(an) * hr;
    pts.push([px, py]); i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath(); c.stroke();
  c.beginPath();
  pts.forEach(([px, py]) => { c.moveTo(px, py); c.lineTo(px / (hr * 1.2) * a * 0.95, py / hr * b * 0.95); });
  c.stroke();
  c.strokeStyle = 'rgba(255,255,220,0.35)'; c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, 0, a * 0.97, b * 0.97, 0, 0, TAU); c.stroke();
}
function drawRay(c, t, L, wag) {
  const a = L * 0.32, w = L * 0.42 * (0.88 + 0.12 * wag), tipx = -a * 0.1 + wag * a * 0.08;
  c.strokeStyle = t.c2; c.lineWidth = Math.max(2, L * 0.022); c.lineCap = 'round';
  c.beginPath(); c.moveTo(-a * 0.6, 0); c.quadraticCurveTo(-a * 1.4, wag * a * 0.15, -a * 2.0, -wag * a * 0.05); c.stroke();
  const g = c.createLinearGradient(a, 0, -a, 0);
  g.addColorStop(0, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(a, 0);
  c.quadraticCurveTo(a * 0.4, -w * 0.3, tipx, -w);
  c.quadraticCurveTo(-a * 0.3, -w * 0.4, -a * 0.7, 0);
  c.quadraticCurveTo(-a * 0.3, w * 0.4, tipx, w);
  c.quadraticCurveTo(a * 0.4, w * 0.3, a, 0);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  [[0.1, -0.35], [-0.2, 0.3], [0.25, 0.2], [-0.25, -0.15], [0, 0.55], [0.05, -0.6]].forEach(([x, y]) => { c.beginPath(); c.arc(x * a, y * w, L * 0.025, 0, TAU); c.fill(); });
  c.fillStyle = t.c2;
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(a * 0.98, s * w * 0.1, a * 0.16, w * 0.05, s * 0.3, 0, TAU); c.fill(); }
  c.fillStyle = '#111';
  c.beginPath(); c.arc(a * 0.6, -w * 0.12, 3, 0, TAU); c.arc(a * 0.6, w * 0.12, 3, 0, TAU); c.fill();
}
function drawJelly(c, t, L, wag) {
  const rx = L * 0.26, ry = L * 0.3 * (1 + 0.1 * wag), bx = L * 0.05;
  // 电光光晕
  const p = 0.5 + 0.5 * Math.sin(game.time * 6);
  const hg = c.createRadialGradient(bx, 0, 2, bx, 0, L * 0.55);
  hg.addColorStop(0, `rgba(160,240,255,${0.25 + 0.15 * p})`); hg.addColorStop(1, 'rgba(160,240,255,0)');
  c.fillStyle = hg; c.beginPath(); c.arc(bx, 0, L * 0.55, 0, TAU); c.fill();
  // 触手
  c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const y0 = (i / 5 - 0.5) * ry * 1.5;
    c.strokeStyle = i % 2 ? 'rgba(220,170,255,0.75)' : 'rgba(170,240,255,0.75)';
    c.lineWidth = i % 2 ? 2 : 3;
    c.beginPath(); c.moveTo(bx - rx * 0.2, y0);
    for (let k = 1; k <= 6; k++) {
      const x = bx - rx * 0.2 - k * L * 0.1;
      c.lineTo(x, y0 + Math.sin(game.time * 5 + i + k * 0.9) * (3 + k * 1.5));
    }
    c.stroke();
  }
  // 伞盖
  const g = c.createRadialGradient(bx + rx * 0.3, -ry * 0.2, 2, bx, 0, ry * 1.1);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.4, 'rgba(158,240,255,0.85)'); g.addColorStop(1, 'rgba(199,125,255,0.8)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(bx, 0, rx, ry, 0, -Math.PI / 2, Math.PI / 2);
  for (let k = 0; k <= 6; k++) c.lineTo(bx - rx * 0.25 + (k % 2 ? -5 : 0), ry - k * ry * 2 / 6);
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.5; c.stroke();
  // 体内电弧（随机闪烁）
  if (Math.random() < 0.5) {
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.beginPath();
    let x = bx, y = rand(-ry * 0.5, ry * 0.5); c.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += rx * 0.18; y += rand(-ry * 0.2, ry * 0.2); c.lineTo(x, y); }
    c.stroke();
  }
  c.fillStyle = 'rgba(255,120,200,0.6)';
  c.beginPath(); c.arc(bx + rx * 0.2, 0, rx * 0.25, 0, TAU); c.fill();
}
function drawBomb(c, t, L, wag) {
  const r = L * 0.32;
  c.fillStyle = t.c2;
  c.beginPath(); c.moveTo(-r * 0.8, 0);
  c.lineTo(-r * 1.5, -r * 0.6 + wag * r * 0.2); c.lineTo(-r * 1.35, wag * r * 0.1); c.lineTo(-r * 1.5, r * 0.6 + wag * r * 0.2);
  c.closePath(); c.fill();
  // 引信
  const fx = r * 0.35, fy = -r * 1.45 + wag * 2;
  c.strokeStyle = '#c9a36a'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, -r * 0.9); c.quadraticCurveTo(-r * 0.1, -r * 1.3, fx, fy); c.stroke();
  // 身体
  const g = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#9aa3b5'); g.addColorStop(0.5, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.fillStyle = '#5a6270'; rrect(c, -r * 0.25, -r * 1.02, r * 0.5, r * 0.22, 3); c.fill();
  // 红色警示带
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
  c.fillStyle = '#e8453c'; c.fillRect(-r * 0.15, -r, r * 0.3, r * 2);
  c.fillStyle = '#ffd23f';
  for (let k = -3; k <= 3; k++) { c.beginPath(); c.arc(0, k * r * 0.3, r * 0.06, 0, TAU); c.fill(); }
  c.restore();
  // 鳍
  c.fillStyle = t.c2; c.beginPath(); c.ellipse(-r * 0.2, r * 0.45, r * 0.3, r * 0.12, 0.5 + wag * 0.4, 0, TAU); c.fill();
  // 生气的眼睛
  const ex = r * 0.5, ey = -r * 0.2, er = r * 0.22;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.fill();
  c.fillStyle = '#d22'; c.beginPath(); c.arc(ex + er * 0.2, ey + er * 0.1, er * 0.55, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(ex + er * 0.25, ey + er * 0.1, er * 0.28, 0, TAU); c.fill();
  c.strokeStyle = '#111'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(ex - er * 1.1, ey - er * 1.3); c.lineTo(ex + er * 1.0, ey - er * 0.6); c.stroke();
  // 火花
  const fl = 0.6 + Math.random() * 0.6;
  const sg = c.createRadialGradient(fx, fy, 0, fx, fy, r * 0.5 * fl);
  sg.addColorStop(0, 'rgba(255,255,220,1)'); sg.addColorStop(0.3, 'rgba(255,200,60,0.9)'); sg.addColorStop(1, 'rgba(255,90,0,0)');
  c.fillStyle = sg; c.beginPath(); c.arc(fx, fy, r * 0.5 * fl, 0, TAU); c.fill();
}
function bossHalo(c, L, rgb) {
  const p = 0.5 + 0.5 * Math.sin(game.time * 3);
  const hg = c.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.6);
  hg.addColorStop(0, `rgba(${rgb},${0.3 + 0.2 * p})`); hg.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = hg; c.beginPath(); c.arc(0, 0, L * 0.6, 0, TAU); c.fill();
}
function drawSquid(c, t, L, wag) {
  bossHalo(c, L, '255,70,140');
  c.lineCap = 'round'; c.lineJoin = 'round';
  // 触手（向后拖）
  for (let i = 0; i < 8; i++) {
    const y0 = (i / 7 - 0.5) * L * 0.18;
    c.strokeStyle = i % 2 ? t.c2 : t.c1; c.lineWidth = L * (i % 2 ? 0.022 : 0.03);
    c.beginPath(); c.moveTo(-L * 0.06, y0);
    for (let k = 1; k <= 8; k++) {
      c.lineTo(-L * 0.06 - k * L * 0.06, y0 * (1 + k * 0.12) + Math.sin(game.time * 4 + i + k * 0.8) * k * 2.2);
    }
    c.stroke();
  }
  // 两条长触腕
  for (const s of [-1, 1]) {
    c.strokeStyle = t.c1; c.lineWidth = L * 0.016;
    c.beginPath(); c.moveTo(-L * 0.06, s * L * 0.04);
    let x = 0, y = 0;
    for (let k = 1; k <= 10; k++) {
      x = -L * 0.06 - k * L * 0.066; y = s * L * (0.04 + k * 0.012) + Math.sin(game.time * 3 + k * 0.6 + s) * k * 2;
      c.lineTo(x, y);
    }
    c.stroke();
    c.fillStyle = t.c1; c.beginPath(); c.ellipse(x - L * 0.03, y, L * 0.05, L * 0.022, 0, 0, TAU); c.fill();
  }
  // 头
  c.fillStyle = t.c2; c.beginPath(); c.ellipse(-L * 0.05, 0, L * 0.08, L * 0.12, 0, 0, TAU); c.fill();
  // 鳍
  const fl = wag * L * 0.02;
  c.fillStyle = t.c2;
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(L * 0.26, s * L * 0.08); c.lineTo(L * 0.4, s * (L * 0.2 + fl)); c.lineTo(L * 0.47, 0); c.closePath(); c.fill();
  }
  // 外套膜
  const g = c.createLinearGradient(L * 0.47, 0, -L * 0.02, 0);
  g.addColorStop(0, '#ff9ab8'); g.addColorStop(0.5, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(L * 0.5, 0);
  c.quadraticCurveTo(L * 0.22, -L * 0.15, -L * 0.02, -L * 0.11); c.lineTo(-L * 0.02, L * 0.11);
  c.quadraticCurveTo(L * 0.22, L * 0.15, L * 0.5, 0); c.fill();
  // 发光斑点
  const p = 0.5 + 0.5 * Math.sin(game.time * 4);
  c.fillStyle = `rgba(140,255,240,${0.5 + 0.4 * p})`;
  [[0.1, -0.05], [0.2, 0.04], [0.3, -0.03], [0.05, 0.06], [0.38, 0.01], [0.15, -0.09]].forEach(([x, y]) => {
    c.beginPath(); c.arc(x * L, y * L, L * 0.012, 0, TAU); c.fill();
  });
  // 眼睛
  for (const s of [-1, 1]) {
    c.fillStyle = '#ffe14a'; c.beginPath(); c.arc(-L * 0.04, s * L * 0.085, L * 0.04, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.ellipse(-L * 0.035, s * L * 0.085, L * 0.012, L * 0.03, 0, 0, TAU); c.fill();
  }
}
function drawCrab(c, t, L, wag) {
  bossHalo(c, L, '90,170,255');
  const a = L * 0.26, b = L * 0.3, OUT = 'rgba(8,24,52,0.9)';
  c.lineCap = 'round'; c.lineJoin = 'round';
  // 腿（先描深色外框再画本色，避免融进浅色背景）
  for (const [lw, col] of [[L * 0.05, OUT], [L * 0.032, t.c1]]) {
    c.strokeStyle = col; c.lineWidth = lw;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const bx = a * 0.45 - i * a * 0.38, wig = Math.sin(game.time * 8 + i * 1.3 + (s > 0 ? 0 : Math.PI)) * a * 0.08;
        c.beginPath(); c.moveTo(bx, s * b * 0.75);
        c.lineTo(bx - a * 0.12 + wig, s * b * 1.25);
        c.lineTo(bx - a * 0.32 + wig, s * b * 1.6);
        c.stroke();
      }
    }
  }
  // 钳子
  const open = 0.25 + 0.2 * Math.sin(game.time * 2.5);
  for (const s of [-1, 1]) {
    c.strokeStyle = OUT; c.lineWidth = L * 0.065;
    c.beginPath(); c.moveTo(a * 0.55, s * b * 0.55); c.lineTo(a * 1.05, s * b * 0.75); c.stroke();
    c.strokeStyle = t.c1; c.lineWidth = L * 0.045; c.stroke();
    c.save(); c.translate(a * 1.3, s * b * 0.72);
    const pg = c.createRadialGradient(-a * 0.1, -s * b * 0.05, 2, 0, 0, a * 0.35);
    pg.addColorStop(0, '#d8f4ff'); pg.addColorStop(0.35, t.c1); pg.addColorStop(1, t.c2);
    c.fillStyle = pg;
    c.beginPath(); c.ellipse(0, 0, a * 0.34, b * 0.22, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    c.fillStyle = 'rgba(10,30,60,0.85)';
    c.beginPath(); c.moveTo(-a * 0.02, 0); c.lineTo(a * 0.4, -s * b * open * 0.5); c.lineTo(a * 0.4, s * b * open * 0.3); c.closePath(); c.fill();
    c.restore();
  }
  // 甲壳
  const g = c.createRadialGradient(-a * 0.2, -b * 0.25, 4, 0, 0, b);
  g.addColorStop(0, '#d8f4ff'); g.addColorStop(0.3, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, a, b, 0, 0, TAU); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 4; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, 0, a * 0.9, b * 0.9, 0, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
  // 背上的冰晶
  c.fillStyle = 'rgba(255,255,255,0.85)';
  [[-0.3, -0.35, 0.5], [0.05, -0.1, 0.7], [-0.1, 0.3, 0.55], [0.35, 0.15, 0.45]].forEach(([x, y, s]) => {
    const cx = x * a, cy = y * b, h = L * 0.07 * s;
    c.beginPath(); c.moveTo(cx - h * 0.35, cy); c.lineTo(cx, cy - h); c.lineTo(cx + h * 0.35, cy); c.lineTo(cx, cy + h * 0.4); c.closePath(); c.fill();
  });
  // 眼柄
  for (const s of [-1, 1]) {
    c.strokeStyle = t.c2; c.lineWidth = L * 0.018;
    c.beginPath(); c.moveTo(a * 0.75, s * b * 0.18); c.lineTo(a * 1.02, s * b * 0.24); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(a * 1.04, s * b * 0.25, L * 0.024, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(a * 1.05, s * b * 0.25 - L * 0.008, L * 0.008, 0, TAU); c.fill();
  }
}
// 蛇形身体：头在 +x，尾巴在 -x，越靠尾巴摆动越大
function serpent(n, x0, x1, amp, thick, ph) {
  const mid = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    mid.push([x0 + (x1 - x0) * k, Math.sin(ph - k * 7) * amp * k, thick(k)]);
  }
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const [x, y, th] = mid[i], p = mid[Math.max(0, i - 1)], q = mid[Math.min(n, i + 1)];
    let dx = q[0] - p[0], dy = q[1] - p[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    top.push([x + dy * th, y - dx * th]); bot.push([x - dy * th, y + dx * th]);
  }
  return { mid, top, bot };
}
function serpentPath(c, s) {
  c.beginPath();
  s.top.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  for (let i = s.bot.length - 1; i >= 0; i--) c.lineTo(s.bot[i][0], s.bot[i][1]);
  c.closePath();
}
function drawEel(c, t, L) {
  const s = serpent(18, L * 0.45, -L * 0.5, L * 0.07, k => L * 0.075 * Math.min(1, 0.45 + k * 6) * (1 - 0.85 * k), game.time * 6);
  // 背鳍
  c.strokeStyle = t.c2; c.lineWidth = Math.max(2, L * 0.02); c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); s.top.slice(3, 17).forEach(([x, y], i) => (i ? c.lineTo(x, y - L * 0.02) : c.moveTo(x, y - L * 0.02))); c.stroke();
  const g = c.createLinearGradient(0, -L * 0.08, 0, L * 0.08);
  g.addColorStop(0, t.c2); g.addColorStop(0.55, t.c1); g.addColorStop(1, '#ffc27a');
  c.fillStyle = g; serpentPath(c, s); c.fill();
  c.strokeStyle = 'rgba(40,6,0,0.6)'; c.lineWidth = 1.5; c.stroke();
  // 发光斑点
  const p = 0.6 + 0.4 * Math.sin(game.time * 5);
  c.fillStyle = `rgba(255,220,120,${p})`;
  for (let i = 3; i < 16; i += 2) { const [x, y, th] = s.mid[i]; c.beginPath(); c.arc(x, y - th * 0.35, Math.max(1.5, th * 0.22), 0, TAU); c.fill(); }
  // 眼睛 / 嘴
  const hx = L * 0.4;
  c.fillStyle = '#ffe14a'; c.beginPath(); c.arc(hx, -L * 0.022, L * 0.02, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.ellipse(hx + 1, -L * 0.022, L * 0.006, L * 0.016, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(40,6,0,0.8)'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(L * 0.45, L * 0.012); c.lineTo(L * 0.38, L * 0.02); c.stroke();
}
function drawDragon(c, t, L) {
  bossHalo(c, L, '255,110,40');
  const s = serpent(22, L * 0.36, -L * 0.5, L * 0.06, k => L * 0.07 * Math.min(1, 0.7 + k * 4) * (1 - 0.8 * k), game.time * 4);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 背刺
  c.fillStyle = '#2a0703';
  for (let i = 2; i < 20; i += 2) {
    const [x, y] = s.top[i], [x2, y2] = s.top[i + 1], [mx, my, th] = s.mid[i];
    const nx = x - mx, ny = y - my, d = Math.hypot(nx, ny) || 1;
    c.beginPath(); c.moveTo(x, y); c.lineTo((x + x2) / 2 + nx / d * th * 0.9, (y + y2) / 2 + ny / d * th * 0.9); c.lineTo(x2, y2); c.closePath(); c.fill();
  }
  // 尾焰
  const [tx, ty] = s.mid[22];
  const fl = 0.7 + 0.3 * Math.sin(game.time * 14);
  const fg = c.createRadialGradient(tx, ty, 0, tx, ty, L * 0.08 * fl);
  fg.addColorStop(0, 'rgba(255,240,160,0.95)'); fg.addColorStop(0.5, 'rgba(255,120,30,0.6)'); fg.addColorStop(1, 'rgba(255,40,0,0)');
  c.fillStyle = fg; c.beginPath(); c.arc(tx, ty, L * 0.08 * fl, 0, TAU); c.fill();
  // 身体
  const g = c.createLinearGradient(0, -L * 0.07, 0, L * 0.07);
  g.addColorStop(0, t.c2); g.addColorStop(0.5, '#a3260e'); g.addColorStop(1, '#ff9a4a');
  c.fillStyle = g; serpentPath(c, s); c.fill();
  c.strokeStyle = 'rgba(20,2,0,0.85)'; c.lineWidth = 2.5; c.stroke();
  // 发光裂纹
  const p = 0.55 + 0.45 * Math.sin(game.time * 3);
  c.strokeStyle = `rgba(255,200,80,${p})`; c.lineWidth = 2;
  for (let i = 2; i < 19; i += 3) {
    const [x, y, th] = s.mid[i];
    c.beginPath(); c.moveTo(x + th * 0.4, y - th * 0.5); c.lineTo(x, y); c.lineTo(x + th * 0.3, y + th * 0.4); c.lineTo(x - th * 0.2, y + th * 0.6); c.stroke();
  }
  // 前爪
  c.strokeStyle = '#3a0a04'; c.lineWidth = L * 0.016;
  for (const i of [5, 12]) {
    const [x, y, th] = s.mid[i];
    c.beginPath(); c.moveTo(x, y + th * 0.6); c.lineTo(x - L * 0.02, y + th + L * 0.04 * (1 + Math.sin(game.time * 6 + i) * 0.3)); c.stroke();
  }
  // 头
  const hx = L * 0.38;
  const hg = c.createLinearGradient(0, -L * 0.06, 0, L * 0.06);
  hg.addColorStop(0, '#3a0a04'); hg.addColorStop(0.5, t.c1); hg.addColorStop(1, '#ffb070');
  c.fillStyle = hg;
  c.beginPath(); c.ellipse(hx, 0, L * 0.07, L * 0.055, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(hx + L * 0.075, L * 0.008, L * 0.05, L * 0.032, 0, 0, TAU); c.fill(); c.stroke();
  // 角
  c.strokeStyle = '#f2d6a0'; c.lineWidth = L * 0.014;
  for (const k of [0, 1]) {
    c.beginPath(); c.moveTo(hx - L * 0.01 + k * L * 0.02, -L * 0.045);
    c.quadraticCurveTo(hx - L * 0.05, -L * 0.1, hx - L * (0.11 - k * 0.02), -L * (0.085 + k * 0.02)); c.stroke();
  }
  // 须
  c.strokeStyle = 'rgba(255,190,90,0.85)'; c.lineWidth = 2;
  for (const s2 of [-1, 1]) {
    c.beginPath(); c.moveTo(hx + L * 0.1, L * 0.012 * s2);
    for (let k = 1; k <= 6; k++) c.lineTo(hx + L * 0.1 - k * L * 0.03, L * (0.03 + k * 0.012) * s2 + Math.sin(game.time * 5 + k + s2) * 4);
    c.stroke();
  }
  // 眼
  c.fillStyle = '#ffe14a'; c.beginPath(); c.arc(hx + L * 0.02, -L * 0.018, L * 0.016, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.ellipse(hx + L * 0.022, -L * 0.018, L * 0.005, L * 0.013, 0, 0, TAU); c.fill();
}
// 鮟鱇巨王：圆滚滚的大身体、地包天的大嘴和尖牙、头顶垂着一盏发光的诱饵
function drawAngler(c, t, L, wag) {
  bossHalo(c, L, '80,255,200');
  const bx = -L * 0.02, rx = L * 0.3, ry = L * 0.26;
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 尾巴
  const sw = wag * L * 0.03;
  c.fillStyle = '#1a2e3a';
  c.beginPath(); c.moveTo(bx - rx * 0.85, 0);
  c.quadraticCurveTo(-L * 0.42, -L * 0.04 + sw, -L * 0.5, -L * 0.15 + sw);
  c.quadraticCurveTo(-L * 0.45, sw, -L * 0.5, L * 0.15 + sw);
  c.quadraticCurveTo(-L * 0.42, L * 0.04 + sw, bx - rx * 0.85, 0); c.fill();
  c.strokeStyle = 'rgba(120,200,190,0.35)'; c.lineWidth = 2;
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-L * 0.36, i * L * 0.015); c.lineTo(-L * 0.48, i * L * 0.055 + sw); c.stroke(); }
  // 背上的刺鳍
  c.fillStyle = '#132530';
  c.beginPath(); c.moveTo(-L * 0.2, -ry * 0.82);
  for (let i = 0; i < 5; i++) {
    const x = -L * 0.2 + i * L * 0.05;
    c.lineTo(x + L * 0.02, -ry * 1.12 - Math.sin(game.time * 3 + i) * 3); c.lineTo(x + L * 0.05, -ry * 0.9);
  }
  c.closePath(); c.fill();
  // 身体
  const g = c.createRadialGradient(bx - rx * 0.2, -ry * 0.35, rx * 0.1, bx, 0, rx * 1.05);
  g.addColorStop(0, '#6a8a96'); g.addColorStop(0.5, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.ellipse(bx, 0, rx, ry, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(4,12,18,0.8)'; c.lineWidth = 3; c.stroke();
  // 斑点（会微微发光）
  const p = 0.5 + 0.5 * Math.sin(game.time * 2.5);
  c.fillStyle = `rgba(140,255,220,${0.25 + 0.25 * p})`;
  for (const [sx, sy, r] of [[-0.12, -0.12, 0.018], [-0.05, -0.17, 0.012], [-0.18, 0.02, 0.014], [0.02, -0.06, 0.01], [-0.1, 0.1, 0.012], [-0.22, -0.08, 0.01]]) {
    c.beginPath(); c.arc(L * sx, L * sy, L * r, 0, TAU); c.fill();
  }
  // 胸鳍
  c.fillStyle = 'rgba(40,70,80,0.95)';
  c.beginPath(); c.ellipse(-L * 0.04, ry * 0.45, L * 0.09, L * 0.035, 0.6 + wag * 0.35, 0, TAU); c.fill();
  // 大嘴：张合，下颚比上颚长（地包天）
  const open = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(game.time * 1.6));
  const mx = L * 0.08, ux = L * 0.3, uy = -L * 0.02, lx = L * 0.34, ly = L * (0.05 + 0.1 * open);
  c.fillStyle = '#05080c';
  c.beginPath(); c.moveTo(ux, uy); c.quadraticCurveTo(L * 0.16, L * 0.0, mx, L * 0.05);
  c.quadraticCurveTo(L * 0.2, ly + L * 0.02, lx, ly); c.closePath(); c.fill();
  c.fillStyle = 'rgba(160,30,50,0.6)'; // 嘴里的红色
  c.beginPath(); c.ellipse(L * 0.17, L * 0.035 + ly * 0.25, L * 0.06, L * 0.02 + ly * 0.12, 0.2, 0, TAU); c.fill();
  c.strokeStyle = t.c2; c.lineWidth = L * 0.018;
  c.beginPath(); c.moveTo(mx, L * 0.05); c.quadraticCurveTo(L * 0.2, ly + L * 0.02, lx, ly); c.stroke();
  // 牙齿
  c.fillStyle = '#f2f6f0';
  for (let i = 0; i < 6; i++) { // 上牙朝下
    const k = 0.15 + i * 0.15, x = ux + (mx - ux) * k, y = uy + (L * 0.05 - uy) * k * k;
    c.beginPath(); c.moveTo(x - L * 0.011, y); c.lineTo(x, y + L * (0.03 + (i % 2) * 0.015)); c.lineTo(x + L * 0.011, y); c.closePath(); c.fill();
  }
  for (let i = 0; i < 6; i++) { // 下牙朝上
    const k = 0.1 + i * 0.15, x = lx + (mx - lx) * k, y = ly + (L * 0.05 - ly) * k * k;
    c.beginPath(); c.moveTo(x - L * 0.012, y); c.lineTo(x, y - L * (0.035 + ((i + 1) % 2) * 0.015)); c.lineTo(x + L * 0.012, y); c.closePath(); c.fill();
  }
  // 眼睛
  const ex = L * 0.13, ey = -L * 0.11;
  c.fillStyle = '#e8f05a'; c.beginPath(); c.arc(ex, ey, L * 0.028, 0, TAU); c.fill();
  c.fillStyle = '#0a0a0a'; c.beginPath(); c.arc(ex + L * 0.006, ey, L * 0.015, 0, TAU); c.fill();
  c.strokeStyle = t.c2; c.lineWidth = L * 0.01; // 眉骨
  c.beginPath(); c.moveTo(ex - L * 0.04, ey - L * 0.04); c.lineTo(ex + L * 0.03, ey - L * 0.025); c.stroke();
  // 诱饵：从头顶伸出的弯杆 + 发光的灯球
  const bob = Math.sin(game.time * 2.2) * L * 0.015;
  const ox = L * 0.05, oy = -ry * 0.95, qx = L * 0.4, qy = -L * 0.22 + bob;
  c.strokeStyle = '#7a9aa6'; c.lineWidth = L * 0.016;
  c.beginPath(); c.moveTo(ox, oy); c.quadraticCurveTo(L * 0.26, -L * 0.44, qx, qy - L * 0.03); c.stroke();
  const pl = 0.75 + 0.25 * Math.sin(game.time * 5);
  const lg = c.createRadialGradient(qx, qy, 0, qx, qy, L * 0.15 * pl);
  lg.addColorStop(0, 'rgba(230,255,250,1)'); lg.addColorStop(0.3, 'rgba(120,255,220,0.65)'); lg.addColorStop(1, 'rgba(60,255,200,0)');
  c.fillStyle = lg; c.beginPath(); c.arc(qx, qy, L * 0.15 * pl, 0, TAU); c.fill();
  c.fillStyle = '#f4fffc'; c.beginPath(); c.arc(qx, qy, L * 0.03, 0, TAU); c.fill();
}
// 漩涡螺：转动的螺旋壳 + 前方的触手
function drawVortex(c, t, L, wag) {
  const r = L * 0.34, cx = -L * 0.06;
  const p = 0.5 + 0.5 * Math.sin(game.time * 4);
  const hg = c.createRadialGradient(cx, 0, r * 0.4, cx, 0, r * 1.9);
  hg.addColorStop(0, `rgba(110,255,225,${0.25 + 0.15 * p})`); hg.addColorStop(1, 'rgba(110,255,225,0)');
  c.fillStyle = hg; c.beginPath(); c.arc(cx, 0, r * 1.9, 0, TAU); c.fill();
  // 触手
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y0 = (i / 6 - 0.5) * r * 0.9;
    c.strokeStyle = i % 2 ? '#f2c9a0' : '#e8b07a'; c.lineWidth = Math.max(1.5, L * 0.03);
    c.beginPath(); c.moveTo(cx + r * 0.8, y0);
    for (let k = 1; k <= 4; k++) c.lineTo(cx + r * 0.8 + k * L * 0.07, y0 * (1 + k * 0.15) + Math.sin(game.time * 6 + i + k) * 2.5);
    c.stroke();
  }
  // 壳
  const g = c.createRadialGradient(cx - r * 0.3, -r * 0.35, r * 0.1, cx, 0, r);
  g.addColorStop(0, '#e8fff8'); g.addColorStop(0.45, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; c.beginPath(); c.arc(cx, 0, r, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(10,50,60,0.7)'; c.lineWidth = 2; c.stroke();
  // 旋转的螺旋纹（暗示它会放漩涡）
  const rot = game.time * 2.5;
  c.strokeStyle = 'rgba(10,60,70,0.75)'; c.lineWidth = Math.max(1.5, L * 0.028);
  c.beginPath();
  for (let a = 0; a <= TAU * 2.2; a += 0.15) {
    const rr = r * 0.92 * (1 - a / (TAU * 2.4));
    const x = cx + Math.cos(a + rot) * rr, y = Math.sin(a + rot) * rr;
    a ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2;
  c.beginPath(); c.arc(cx, 0, r * 0.85, Math.PI * 1.1, Math.PI * 1.55); c.stroke();
  // 眼睛
  c.fillStyle = '#111'; c.beginPath(); c.arc(cx + r * 0.78, -r * 0.32, r * 0.13, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + r * 0.82, -r * 0.37, r * 0.05, 0, TAU); c.fill();
}
function drawChest(c, t, L, wag) {
  const r = L * 0.34, hh = r * 0.7;
  // 金光
  const p = 0.5 + 0.5 * Math.sin(game.time * 4);
  const hg = c.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2);
  hg.addColorStop(0, `rgba(255,215,80,${0.3 + 0.2 * p})`); hg.addColorStop(1, 'rgba(255,215,80,0)');
  c.fillStyle = hg; c.beginPath(); c.arc(0, 0, r * 2, 0, TAU); c.fill();
  // 尾巴
  c.fillStyle = '#e0a040';
  c.beginPath(); c.moveTo(-r * 0.9, 0);
  c.lineTo(-r * 1.55, -r * 0.55 + wag * r * 0.2); c.lineTo(-r * 1.4, wag * r * 0.1); c.lineTo(-r * 1.55, r * 0.55 + wag * r * 0.2);
  c.closePath(); c.fill();
  // 腹鳍
  c.beginPath(); c.ellipse(-r * 0.2, hh + 2, r * 0.3, r * 0.1, 0.4 + wag * 0.4, 0, TAU); c.fill();
  // 箱体
  const g = c.createLinearGradient(0, -hh, 0, hh);
  g.addColorStop(0, '#e0a050'); g.addColorStop(0.5, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; rrect(c, -r, -hh * 0.35, r * 2, hh * 1.35, 5); c.fill();
  c.strokeStyle = '#3a2008'; c.lineWidth = 2; c.stroke();
  // 箱盖（会张合）：缝里露出金光和一双眼睛
  const open = 0.18 + 0.14 * (wag + 1) / 2;
  c.fillStyle = 'rgba(255,230,120,0.95)';
  c.beginPath(); c.moveTo(-r, -hh * 0.35); c.lineTo(r, -hh * 0.35); c.lineTo(r, -hh * 0.35 - r * open * 1.6); c.closePath(); c.fill();
  c.fillStyle = '#111';
  for (const ex of [r * 0.35, r * 0.7]) { c.beginPath(); c.arc(ex, -hh * 0.35 - r * open * 0.5, r * 0.07, 0, TAU); c.fill(); }
  c.save(); c.translate(-r, -hh * 0.35); c.rotate(-open);
  c.fillStyle = g; rrect(c, 0, -hh * 0.75, r * 2, hh * 0.75, 6); c.fill();
  c.strokeStyle = '#3a2008'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#ffd23f';
  for (const bx of [r * 0.45, r * 1.55]) c.fillRect(bx - r * 0.08, -hh * 0.75, r * 0.16, hh * 0.75);
  c.restore();
  // 金属包边和锁
  c.fillStyle = '#ffd23f';
  for (const bx of [-r * 0.55, r * 0.55]) c.fillRect(bx - r * 0.08, -hh * 0.35, r * 0.16, hh * 1.35);
  rrect(c, -r * 0.14, -hh * 0.3, r * 0.28, r * 0.32, 3); c.fill();
  c.fillStyle = '#5a3410'; c.beginPath(); c.arc(0, -hh * 0.3 + r * 0.14, r * 0.05, 0, TAU); c.fill();
  // 闪光
  const k = (game.time * 0.8) % 1;
  c.fillStyle = `rgba(255,255,255,${Math.sin(k * Math.PI)})`;
  c.beginPath(); c.arc(r * (0.8 - k * 1.6), hh * 0.3, 2.5, 0, TAU); c.fill();
}
// 幸运海星：五条胖胖的腕，慢慢自转，身上有小疙瘩和闪光
function drawStar(c, t, L, wag) {
  const R = L * 0.47, r = R * 0.42, rot = game.time * 0.8;
  const p = 0.5 + 0.5 * Math.sin(game.time * 4);
  const hg = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.35);
  hg.addColorStop(0, `rgba(255,230,120,${0.35 + 0.2 * p})`); hg.addColorStop(1, 'rgba(255,220,90,0)');
  c.fillStyle = hg; c.beginPath(); c.arc(0, 0, R * 1.35, 0, TAU); c.fill();
  const star = () => {
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + i * TAU / 5 - Math.PI / 2, b = a + TAU / 10;
      const ax = Math.cos(a) * R, ay = Math.sin(a) * R;
      if (!i) c.moveTo(ax, ay); else c.quadraticCurveTo(Math.cos(a - TAU / 20) * R * 0.62, Math.sin(a - TAU / 20) * R * 0.62, ax, ay);
      c.quadraticCurveTo(Math.cos(a + TAU / 20) * R * 0.62, Math.sin(a + TAU / 20) * R * 0.62, Math.cos(b) * r, Math.sin(b) * r);
    }
    c.quadraticCurveTo(Math.cos(rot - Math.PI / 2 - TAU / 20) * R * 0.62, Math.sin(rot - Math.PI / 2 - TAU / 20) * R * 0.62,
      Math.cos(rot - Math.PI / 2) * R, Math.sin(rot - Math.PI / 2) * R);
    c.closePath();
  };
  const g = c.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.05, 0, 0, R);
  g.addColorStop(0, '#fff2b8'); g.addColorStop(0.45, t.c1); g.addColorStop(1, t.c2);
  c.fillStyle = g; star(); c.fill();
  c.strokeStyle = t.c2; c.lineWidth = Math.max(1.5, L * 0.03); c.stroke();
  c.fillStyle = 'rgba(255,250,220,0.85)';
  for (let i = 0; i < 5; i++) { // 每条腕上的小疙瘩
    const a = rot + i * TAU / 5 - Math.PI / 2;
    for (const d of [0.45, 0.7]) { c.beginPath(); c.arc(Math.cos(a) * R * d, Math.sin(a) * R * d, L * 0.025, 0, TAU); c.fill(); }
  }
  // 脸
  const er = L * 0.055;
  for (const ex of [-L * 0.08, L * 0.08]) {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, -L * 0.02, er, 0, TAU); c.fill();
    c.fillStyle = '#3a1a00'; c.beginPath(); c.arc(ex + er * 0.15, -L * 0.02, er * 0.6, 0, TAU); c.fill();
  }
  c.strokeStyle = '#7a3000'; c.lineWidth = Math.max(1.2, L * 0.022);
  c.beginPath(); c.arc(0, L * 0.05, L * 0.05, 0.2, Math.PI - 0.2); c.stroke();
  const k = (game.time * 0.9) % 1; // 闪光
  c.fillStyle = `rgba(255,255,255,${Math.sin(k * Math.PI)})`;
  c.beginPath(); c.arc(R * 0.3, -R * 0.35, 2.5 + 2 * Math.sin(k * Math.PI), 0, TAU); c.fill();
}
// 时光海马：竖着的 S 形身体、卷尾巴、背鳍扇动，周围有淡紫色光
function drawSeahorse(c, t, L, wag) {
  const p = 0.5 + 0.5 * Math.sin(game.time * 3);
  const hg = c.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.6);
  hg.addColorStop(0, `rgba(200,170,255,${0.25 + 0.15 * p})`); hg.addColorStop(1, 'rgba(200,170,255,0)');
  c.fillStyle = hg; c.beginPath(); c.arc(0, 0, L * 0.6, 0, TAU); c.fill();
  // 身体：沿曲线从尾到头画一串圆，圆越来越大（肚子最大）
  const P = s => { // s=0 头部下方，s=1 尾巴起点
    const v = 1 - s, x0 = L * 0.04, y0 = -L * 0.2, cx = -L * 0.26, cy = L * 0.08, x1 = L * 0.02, y1 = L * 0.3;
    return [v * v * x0 + 2 * v * s * cx + s * s * x1, v * v * y0 + 2 * v * s * cy + s * s * y1];
  };
  const rad = s => L * (0.075 + 0.07 * Math.sin(Math.min(1, s * 1.6) * Math.PI) * (1 - s * 0.5)) * (1 - s * 0.55);
  // 尾巴卷
  c.strokeStyle = t.c2; c.lineWidth = L * 0.06; c.lineCap = 'round';
  const [tx, ty] = P(1);
  c.beginPath(); c.moveTo(tx, ty);
  for (let a = 0; a <= 4.2; a += 0.2) {
    const rr = L * 0.11 * (1 - a / 5.5);
    c.lineTo(tx + L * 0.1 - Math.cos(a) * rr, ty + Math.sin(a) * rr * 0.9);
  }
  c.stroke();
  // 背鳍（左边，随摆动扇动）
  const [fx, fy] = P(0.5);
  c.fillStyle = 'rgba(230,210,255,0.8)';
  c.beginPath(); c.moveTo(fx - rad(0.5) * 0.6, fy - L * 0.08);
  c.quadraticCurveTo(fx - L * (0.2 + 0.03 * wag), fy, fx - rad(0.5) * 0.6, fy + L * 0.09); c.closePath(); c.fill();
  for (let i = 20; i >= 0; i--) {
    const s = i / 20, [x, y] = P(s), r = rad(s);
    const g = c.createLinearGradient(x - r, y, x + r, y);
    g.addColorStop(0, t.c2); g.addColorStop(0.55, t.c1); g.addColorStop(1, '#efe4ff');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    if (i % 3 === 0) { c.strokeStyle = 'rgba(60,30,120,0.35)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, r * 0.95, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); }
  }
  // 头：圆头 + 向右的长嘴 + 头冠
  const hx = L * 0.06, hy = -L * 0.3, hr = L * 0.11;
  c.fillStyle = t.c1;
  c.beginPath(); c.ellipse(hx + L * 0.16, hy + L * 0.03, L * 0.11, L * 0.04, 0.15, 0, TAU); c.fill();
  const hg2 = c.createRadialGradient(hx - hr * 0.3, hy - hr * 0.4, hr * 0.1, hx, hy, hr);
  hg2.addColorStop(0, '#f2eaff'); hg2.addColorStop(0.6, t.c1); hg2.addColorStop(1, t.c2);
  c.fillStyle = hg2; c.beginPath(); c.arc(hx, hy, hr, 0, TAU); c.fill();
  c.fillStyle = t.c2;
  c.beginPath(); c.moveTo(hx - hr * 0.6, hy - hr * 0.6); c.lineTo(hx - hr * 0.2, hy - hr * 1.5); c.lineTo(hx + hr * 0.2, hy - hr * 0.8);
  c.lineTo(hx + hr * 0.5, hy - hr * 1.3); c.lineTo(hx + hr * 0.6, hy - hr * 0.5); c.closePath(); c.fill();
  const er = hr * 0.38;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(hx + hr * 0.25, hy - hr * 0.1, er, 0, TAU); c.fill();
  c.fillStyle = '#1a0a33'; c.beginPath(); c.arc(hx + hr * 0.32, hy - hr * 0.1, er * 0.6, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(hx + hr * 0.4, hy - hr * 0.2, er * 0.22, 0, TAU); c.fill();
}
// 泡泡鱼群：一个大泡泡，里面有几条小鱼在打转
function drawBubble(c, t, L, wag) {
  const R = L * 0.46, wob = 1 + 0.03 * Math.sin(game.time * 5);
  c.save(); c.scale(wob, 2 - wob);
  for (let i = 0; i < 5; i++) { // 里面的小鱼
    const a = game.time * 1.6 + i * TAU / 5, d = R * (0.35 + 0.18 * Math.sin(i * 1.7));
    const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8;
    c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2);
    const s = L * 0.075;
    c.fillStyle = i % 2 ? '#ff9a3a' : '#cfe9ff';
    c.beginPath(); c.ellipse(0, 0, s * 1.4, s * 0.7, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-s * 1.1, 0); c.lineTo(-s * 2, -s * 0.7); c.lineTo(-s * 2, s * 0.7); c.closePath(); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(s * 0.7, -s * 0.15, s * 0.22, 0, TAU); c.fill();
    c.restore();
  }
  const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.7, 'rgba(160,225,255,0.14)'); g.addColorStop(1, 'rgba(120,200,255,0.35)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(225,250,255,0.9)'; c.lineWidth = Math.max(2, L * 0.035); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = Math.max(2, L * 0.05); c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, R * 0.78, Math.PI * 1.1, Math.PI * 1.4); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(R * 0.45, -R * 0.5, L * 0.04, 0, TAU); c.fill();
  c.restore();
}
function drawBody(c, t, L, wag) {
  const spr = ART['fish_' + t.id];
  if (spr) { // 外部鱼图（朝右）：靠斜切和轻微伸缩做摆尾
    if (t.boss) bossHalo(c, L, '255,220,120');
    const k = L / t.len, { w, h, flip } = spriteSize(t, spr);
    c.save(); c.scale(k * (flip ? -1 : 1), k);
    c.transform(1 + wag * 0.015, wag * 0.035, 0, 1, 0, 0);
    c.drawImage(spriteFor(t, spr, w), -w / 2, -h / 2, w, h);
    c.restore();
    return;
  }
  switch (t.shape) {
    case 'eel': drawEel(c, t, L); break;
    case 'dragon': drawDragon(c, t, L); break;
    case 'chest': drawChest(c, t, L, wag); break;
    case 'vortex': drawVortex(c, t, L, wag); break;
    case 'squid': drawSquid(c, t, L, wag); break;
    case 'crab': drawCrab(c, t, L, wag); break;
    case 'jelly': drawJelly(c, t, L, wag); break;
    case 'bomb': drawBomb(c, t, L, wag); break;
    case 'puffer': drawPuffer(c, t, L, wag); break;
    case 'turtle': drawTurtle(c, t, L, wag); break;
    case 'ray': drawRay(c, t, L, wag); break;
    case 'star': drawStar(c, t, L, wag); break;
    case 'seahorse': drawSeahorse(c, t, L, wag); break;
    case 'bubble': drawBubble(c, t, L, wag); break;
    case 'angler': drawAngler(c, t, L, wag); break;
    default: drawGeneric(c, t, L, wag);
  }
}
// 悬赏鱼：红色旋转准星 + 头顶“悬赏 ×2”和倒计时
function drawBountyMark(c) {
  const f = game.bounty;
  if (!f || f.dead || !f.visible) return;
  const r = Math.max(f.t.ha, f.t.hb) * (f.sc || 1) + 18 + 4 * Math.sin(game.time * 6), rot = game.time * 1.6;
  const urgent = game.bountyLeft < 5;
  c.save(); c.translate(f.x, f.y);
  c.strokeStyle = urgent && game.time % 0.4 < 0.2 ? '#ffffff' : '#ff5a4a'; c.lineWidth = 3; c.lineCap = 'round';
  c.globalAlpha = 0.9;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.setLineDash([10, 8]); c.lineDashOffset = -rot * 20; c.stroke(); c.setLineDash([]);
  c.rotate(rot);
  for (let i = 0; i < 4; i++) { // 四个朝里的刻度
    c.rotate(TAU / 4);
    c.beginPath(); c.moveTo(r + 10, 0); c.lineTo(r - 8, 0); c.stroke();
  }
  c.restore();
  // 标签
  const ty = f.y - r - 18;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(120,10,0,0.8)'; rrect(c, f.x - 54, ty - 13, 108, 26, 13); c.fill();
  c.strokeStyle = '#ffb0a0'; c.lineWidth = 1.5; c.stroke();
  outlinedText(c, `悬赏 ×${BOUNTY_K}  ${Math.ceil(game.bountyLeft)}s`, f.x, ty, 16, '#ffe0d8', '#4a0a00', 900);
}
function drawFish(c, f) {
  if (!f.visible) return;
  const t = f.t;
  let ang = f.ang, alpha = 1;
  if (f.dead) { ang += Math.sin(f.dieT * 28) * 0.35; alpha = Math.max(0, 1 - f.dieT / 0.8); }
  if (t.special === 'ghost' && !f.dead) { // 幽灵鱼：平时半透明，隐身时几乎看不见（前后 0.25 秒渐变）
    const ph = (game.time + f.seed) % GHOST_CYCLE, s0 = GHOST_CYCLE - GHOST_OFF;
    const k = ph >= s0 ? 1 : Math.max(0, 1 - (s0 - ph) / 0.25, 1 - ph / 0.25);
    alpha = 0.82 - 0.66 * k;
  }
  c.save(); c.translate(f.x, f.y);
  if (t.special === 'ghost' && !f.dead) { // 幽灵鱼周围淡淡的青色鬼火
    const R = t.len * 0.7, rg = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    rg.addColorStop(0, `rgba(150,255,230,${0.3 * alpha})`); rg.addColorStop(1, 'rgba(150,255,230,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  }
  if (f.king && !f.dead) { // 鱼王：金色光晕 + 旋转的虚线圈 + 头顶上下浮动的王冠
    const R = Math.max(t.ha, t.hb) * f.sc + 14;
    const rg = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.25);
    rg.addColorStop(0, 'rgba(255,220,90,0.38)'); rg.addColorStop(1, 'rgba(255,220,90,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, R * 1.25, 0, TAU); c.fill();
    c.save(); c.rotate(game.time * 1.6); c.setLineDash([10, 8]);
    c.strokeStyle = 'rgba(255,225,110,0.9)'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke(); c.restore();
    drawCrown(c, 0, -R - 12 + Math.sin(game.time * 4) * 3, 15);
  }
  if (f.rage && !f.dead) { // 狂暴：脉动的红色光晕
    const p = 0.5 + 0.5 * Math.sin(game.time * 12), R = t.len * 0.6;
    const rg = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
    rg.addColorStop(0, `rgba(255,40,30,${0.35 + 0.25 * p})`); rg.addColorStop(1, 'rgba(255,40,30,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  }
  if ((f.chargeT > 0 || f.dashT > 0) && !f.dead) { // 熔岩海龙蓄力 / 冲刺：橙色强光
    const R = t.len * 0.7, p = f.chargeT > 0 ? 0.5 + 0.5 * Math.sin(game.time * 30) : 1;
    const rg = c.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
    rg.addColorStop(0, `rgba(255,190,60,${0.4 + 0.3 * p})`); rg.addColorStop(1, 'rgba(255,120,20,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  }
  c.rotate(ang);
  if (f.dashT > 0 && !f.dead) { // 冲刺时身后的速度线
    c.strokeStyle = 'rgba(255,200,120,0.7)'; c.lineWidth = 4; c.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const y = i * t.hb * 0.45, x0 = -t.ha * 0.9 - Math.abs(i) * 10;
      c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 - 80 - rand(0, 40), y); c.stroke();
    }
  }
  if (Math.cos(f.ang) < 0) c.scale(1, -1);
  // 被击中时轻微放大，死亡时先鼓起再消失
  const pop = (f.dead ? 1 + Math.min(0.25, f.dieT * 1.2) * (1 - f.dieT) : 1 + f.hitT * 0.6) * (f.sc || 1);
  if (pop !== 1) c.scale(pop, pop);
  c.globalAlpha = alpha;
  const wag = Math.sin(f.phase);
  drawBody(c, t, t.len, wag);
  const flash = f.dead ? Math.max(0, 1 - f.dieT / 0.15) : f.hitT / 0.12;
  if (flash > 0) { // 闪白：用叠加模式把鱼本身再画一遍
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55 * flash * alpha;
    drawBody(c, t, t.len, wag);
    c.globalCompositeOperation = 'source-over';
    if (f.rage) { c.globalAlpha = 0.3 * flash; c.fillStyle = '#ff3a3a'; c.beginPath(); c.ellipse(0, 0, t.ha * 0.9, t.hb, 0, 0, TAU); c.fill(); }
  } else if (game.freezeT > 0 && !f.dead && !f.flee) {
    c.globalAlpha = 0.35; c.fillStyle = '#bff0ff';
    c.beginPath(); c.ellipse(0, 0, t.ha * 0.9, t.hb, 0, 0, TAU); c.fill();
  }
  if (f.shieldT > 0 && !f.dead) { // 冰晶巨蟹的冰甲：半透明的冰壳，快结束时闪烁
    const a = f.shieldT < 0.6 ? 0.5 + 0.5 * Math.sin(game.time * 30) : 1;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = a;
    const A = t.ha * 1.12, B = t.hb * 1.15;
    c.fillStyle = 'rgba(190,240,255,0.3)'; c.beginPath(); c.ellipse(0, 0, A, B, 0, 0, TAU); c.fill();
    c.strokeStyle = '#eafcff'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 8; i++) {
      const q = i / 8 * TAU, q2 = q + TAU / 8;
      c.moveTo(Math.cos(q) * A * 0.4, Math.sin(q) * B * 0.4); c.lineTo(Math.cos(q) * A, Math.sin(q) * B);
      c.moveTo(Math.cos(q) * A * 0.4, Math.sin(q) * B * 0.4); c.lineTo(Math.cos(q2) * A * 0.4, Math.sin(q2) * B * 0.4);
    }
    c.stroke();
  }
  c.restore();
}
function drawCrown(c, x, y, s) {
  c.save(); c.translate(x, y);
  c.beginPath();
  c.moveTo(-s, s * 0.5); c.lineTo(-s, -s * 0.4); c.lineTo(-s * 0.5, s * 0.05); c.lineTo(0, -s * 0.7);
  c.lineTo(s * 0.5, s * 0.05); c.lineTo(s, -s * 0.4); c.lineTo(s, s * 0.5); c.closePath();
  c.fillStyle = '#ffd23f'; c.fill(); c.strokeStyle = '#8a5200'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#ff4a6a'; c.beginPath(); c.arc(0, s * 0.18, s * 0.17, 0, TAU); c.fill();
  c.fillStyle = '#fff6c8'; for (const px of [-1, 0, 1]) { c.beginPath(); c.arc(px * s * (px ? 1 : 0), px ? -s * 0.4 : -s * 0.7, s * 0.12, 0, TAU); c.fill(); }
  c.restore();
}
// hidden = 尚未捕获：画成黑色剪影
function drawIcon(c, t, x, y, maxW, maxH, hidden = false) {
  const L = t.len, spr = ART['fish_' + t.id];
  let s;
  if (spr) { const z = spriteSize(t, spr); s = Math.min(1, maxW / (z.w * 1.05), maxH / (z.h * 1.05)); }
  else {
    const h = t.shape === 'fish' ? L * t.fat * 3.2 : t.shape === 'eel' || t.shape === 'dragon' ? L * 0.3 : L * 0.85;
    s = Math.min(1, maxW / (L * 1.1), maxH / h);
  }
  c.save(); c.translate(x, y); c.scale(s, s);
  if (hidden) { c.filter = 'brightness(0)'; c.globalAlpha *= 0.45; }
  drawBody(c, t, L, Math.sin(game.time * 5));
  c.restore();
}

/* ---------------- 绘制：其他 ---------------- */
function drawCoin(c, x, y, r, spin) {
  const sx = Math.max(0.15, Math.abs(Math.cos(spin)));
  c.save(); c.translate(x, y); c.scale(sx, 1);
  if (ART.coin) { // 外部金币图（正面）：缩放到直径 2r，靠横向压扁做旋转
    const d = r * 2.1 * (ART_META.coin ? ART_META.coin.scale : 1);
    c.drawImage(ART.coin, -d / 2, -d / 2, d, d); c.restore(); return;
  }
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, '#fff6b0'); g.addColorStop(0.6, '#ffc928'); g.addColorStop(1, '#c47f00');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = '#a86a00'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, r * 0.68, 0, TAU); c.stroke();
  c.restore();
}
// 小屏手机：游戏中 HUD 的小字放大到屏幕上至少约 10px（hudText = 逻辑字号下限，0 = 不放大；只在画 HUD 时生效）
const HUD_MIN_CSS = 10;
let hudText = 0;
const hudSize = n => (hudText ? Math.max(n, hudText) : n);
function outlinedText(c, s, x, y, size, fill, stroke = '#0a2540', weight = 800) {
  size = hudSize(size);
  c.font = `${weight} ${size}px ${FONT}`;
  c.lineJoin = 'round'; c.lineWidth = Math.max(3, size * 0.16); c.strokeStyle = stroke;
  c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y);
}
function drawNet(c, n) {
  const k = n.t / 0.45, r = n.r * (0.55 + 0.45 * easeOut(Math.min(1, k * 2)));
  const img = ART['net_' + n.skin] || ART.net;
  if (img) { // 外部渔网图：缩放到网的直径，慢慢转着淡出
    const meta = ART_META['net_' + n.skin] || ART_META.net || { scale: 1 }, d = r * 2.3 * meta.scale;
    c.save(); c.globalAlpha = 1 - k * k; c.translate(n.x, n.y); c.rotate(n.rot + k * 0.6);
    c.drawImage(img, -d / 2, -d / 2, d, d * img.height / img.width); c.restore(); return;
  }
  c.save(); c.globalAlpha = 1 - k * k;
  c.beginPath(); c.arc(n.x, n.y, r, 0, TAU);
  c.fillStyle = n.col + '33'; c.fill();
  c.save(); c.clip();
  c.strokeStyle = n.col; c.lineWidth = 1.5; c.beginPath();
  for (let d = -r * 2; d <= r * 2; d += 11) {
    c.moveTo(n.x + d - r, n.y - r); c.lineTo(n.x + d + r, n.y + r);
    c.moveTo(n.x + d + r, n.y - r); c.lineTo(n.x + d - r, n.y + r);
  }
  c.stroke(); c.restore();
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(n.x, n.y, r, 0, TAU); c.stroke();
  c.restore();
}
function drawBulletShape(c, x, y, ang, col, shape, s = 1, skinId = null) {
  c.save(); c.translate(x, y); c.rotate(ang);
  if (s !== 1) c.scale(s, s);
  const img = skinId && ART['bullet_' + skinId];
  if (img) { // 外部子弹图：图里子弹头朝上，宽 30px
    const meta = ART_META['bullet_' + skinId], w = 30 * meta.scale, h = w * img.height / img.width;
    c.globalAlpha = 0.35; c.fillStyle = col; c.beginPath(); c.ellipse(-4, 0, h * 0.55, w * 0.45, 0, 0, TAU); c.fill();
    c.globalAlpha = 1; c.rotate(Math.PI / 2);
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.restore(); return;
  }
  if (shape === 'star') {
    c.rotate(game.time * 12);
    c.globalAlpha = 0.35; c.fillStyle = col; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.fill();
    c.globalAlpha = 1; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 4 : 10; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
  } else if (shape === 'flame') {
    const fl = 0.85 + 0.15 * Math.sin(game.time * 40);
    c.globalAlpha = 0.4; c.fillStyle = col; c.beginPath(); c.ellipse(-6, 0, 22 * fl, 10, 0, 0, TAU); c.fill();
    c.globalAlpha = 1; c.beginPath();
    c.moveTo(10, 0); c.quadraticCurveTo(2, -8, -16 * fl, 0); c.quadraticCurveTo(2, 8, 10, 0); c.fill();
    c.fillStyle = '#fff2b0'; c.beginPath(); c.ellipse(3, 0, 5, 2.6, 0, 0, TAU); c.fill();
  } else {
    c.globalAlpha = 0.35; c.fillStyle = col; c.beginPath(); c.ellipse(-4, 0, 18, 9, 0, 0, TAU); c.fill();
    c.globalAlpha = 1; c.beginPath(); c.ellipse(0, 0, 11, 5, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(2, 0, 5, 2.2, 0, 0, TAU); c.fill();
    if (shape === 'spark') {
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rand(0, TAU); c.moveTo(0, 0);
        c.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); c.lineTo(Math.cos(a + 0.4) * 16, Math.sin(a + 0.4) * 16);
      }
      c.stroke();
    }
  }
  c.restore();
}
function drawBullet(c, b) {
  if (b.tier >= 5) { // 50 / 100 倍：子弹外面一圈光晕
    const R = 26 + (b.tier - 5) * 10;
    const g = c.createRadialGradient(b.x, b.y, 2, b.x, b.y, R);
    g.addColorStop(0, b.col + 'aa'); g.addColorStop(1, b.col + '00');
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g;
    c.beginPath(); c.arc(b.x, b.y, R, 0, TAU); c.fill(); c.restore();
  }
  drawBulletShape(c, b.x, b.y, Math.atan2(b.vy, b.vx), b.col, b.shape, b.sz, b.skin);
}
function drawCannon(c) {
  const glowCol = skinCol(save.betIdx);
  // 炮台下方的光晕
  const tier = save.betIdx, GR = 90 + tier * 18 + (tier >= 5 ? Math.sin(game.time * 5) * 8 : 0);
  const gg = c.createRadialGradient(PIV.x, PIV.y, 10, PIV.x, PIV.y, GR);
  gg.addColorStop(0, glowCol + (tier >= 5 ? '88' : '55')); gg.addColorStop(1, glowCol + '00');
  c.fillStyle = gg; c.beginPath(); c.arc(PIV.x, PIV.y, GR, 0, TAU); c.fill();
  // 金属底座
  const pg = c.createLinearGradient(0, 646, 0, H);
  pg.addColorStop(0, '#5d86ad'); pg.addColorStop(0.25, '#36597d'); pg.addColorStop(1, '#0f2236');
  c.fillStyle = pg;
  c.beginPath(); c.moveTo(488, H + 2); c.lineTo(510, 668);
  c.quadraticCurveTo(640, 636, 770, 668); c.lineTo(792, H + 2); c.closePath(); c.fill();
  c.strokeStyle = '#9fd0ff'; c.lineWidth = 2.5; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; // 高光线
  c.beginPath(); c.moveTo(520, 672); c.quadraticCurveTo(640, 644, 760, 672); c.stroke();
  c.fillStyle = '#9fd0ff'; // 铆钉
  for (const x of [528, 590, 690, 752]) { c.beginPath(); c.arc(x, 700, 3, 0, TAU); c.fill(); }
  drawStarAura(c, PIV.x, PIV.y, skinStar(save.skin), glowCol);
  drawTurret(c, PIV.x, PIV.y, game.aimAng, save.betIdx, curSkin(), game.recoil, String(BETS[save.betIdx]));
}
// 炮口离转轴的距离：代码画的炮管是 70；用了炮台图片时按图算（图里炮口约在图高 3–6% 处）
function muzzleLen() {
  const key = 'turret_' + curSkin().id;
  if (!ART[key]) return 70;
  const meta = ART_META[key], ay = (meta.pivot || [0.5, 0.72])[1];
  return Math.round(120 * meta.scale * (ay - 0.06));
}
function drawTurret(c, px, py, aim, tier, skin, recoil, label) {
  const col = skinCol(tier, skin);
  const img = ART['turret_' + skin.id];
  if (img) { // 外部炮台图：炮管朝上，绕转轴（默认在图宽 50%、图高 72% 处）旋转；高度约 120px
    const meta = ART_META['turret_' + skin.id], [ax, ay] = meta.pivot || [0.5, 0.72];
    const h = 120 * meta.scale, w = h * img.width / img.height;
    c.save(); c.translate(px, py); c.rotate(aim + Math.PI / 2); c.translate(0, recoil * 8);
    c.drawImage(img, -w * ax, -h * ay, w, h);
    c.restore();
    if (label) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      outlinedText(c, label, px, py + 2, label.length >= 3 ? 17 : 21, '#fff');
    }
    return;
  }
  c.save(); c.translate(px, py); c.rotate(aim + Math.PI / 2);
  const rec = recoil * 8;
  const offs = tier < 2 ? [0] : tier < 4 ? [-8, 8] : [-13, 0, 13];
  const bw = offs.length === 1 ? 18 : offs.length === 2 ? 13 : 11;
  for (const ox of offs) {
    const g = c.createLinearGradient(ox - bw / 2, 0, ox + bw / 2, 0);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, '#1b2b3d');
    c.fillStyle = g; rrect(c, ox - bw / 2, -66 + rec, bw, 52, 4); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = col; rrect(c, ox - bw / 2 - 2, -70 + rec, bw + 4, 9, 3); c.fill();
  }
  c.restore();
  const tg = c.createRadialGradient(px - 8, py - 10, 3, px, py, 30);
  if (skin.col || skin.rainbow) { tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.5, col); tg.addColorStop(1, '#1a2333'); }
  else { tg.addColorStop(0, '#e6f2ff'); tg.addColorStop(0.5, '#6d8eb0'); tg.addColorStop(1, '#203a56'); }
  c.fillStyle = tg; c.beginPath(); c.arc(px, py, 28, 0, TAU); c.fill();
  c.strokeStyle = col; c.lineWidth = 4; c.stroke();
  if (label) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, label, px, py + 2, label.length >= 3 ? 17 : 21, '#fff');
  }
}
function drawRoundBtn(c, b, label, col = '#7fc8ff') {
  c.fillStyle = 'rgba(4,24,48,0.7)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
  c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, label, b.x, b.y + 1, b.r * 1.1, '#fff');
}
function drawSkill(b, icon, label, active, cd, cdMax, col) {
  const c = ctx;
  c.fillStyle = 'rgba(4,24,48,0.72)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
  c.strokeStyle = col; c.lineWidth = active ? 4 + Math.sin(game.time * 10) * 1.5 : 2.5; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, icon, b.x, b.y - 7, 26, active ? col : '#fff');
  outlinedText(c, label, b.x, b.y + 20, 13, '#dff3ff', '#0a2540', 700);
  if (!active && cd > 0) {
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.beginPath(); c.moveTo(b.x, b.y); c.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + TAU * (cd / cdMax)); c.closePath(); c.fill();
    outlinedText(c, String(Math.ceil(cd)), b.x, b.y, 22, '#fff');
  }
}
function drawHUD(c) {
  // 等级 / 经验
  c.fillStyle = 'rgba(4,24,48,0.65)'; rrect(c, 14, 14, 270, 52, 26); c.fill();
  c.fillStyle = '#ffb52e'; c.beginPath(); c.arc(40, 40, 22, 0, TAU); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, String(save.level), 40, 41, 20, '#fff');
  c.textAlign = 'left';
  outlinedText(c, `Lv.${save.level}`, 70, 30, 15, '#ffe9a8', '#0a2540', 700);
  const lvW = c.measureText(`Lv.${save.level}`).width, ti = curTitle();
  if (ti.id !== 't0') outlinedText(c, ti.name, 78 + lvW, 30, 13, titleCol(ti), '#0a2540', 800);
  const need = xpNeed(save.level), k = save.xp / need;
  c.fillStyle = 'rgba(0,0,0,0.5)'; rrect(c, 70, 44, 196, 10, 5); c.fill();
  c.fillStyle = '#7dffb0'; rrect(c, 70, 44, Math.max(10, 196 * k), 10, 5); c.fill();
  if (!hudText) { // 小屏上字放大后会和称号挤在一起，只留经验条
    c.font = `600 11px ${FONT}`; c.fillStyle = '#cfe'; c.textAlign = 'right';
    c.fillText(`${save.xp}/${need}`, 266, 30);
  }
  // 当前海域 / 深度（底框跟着文字宽度变长）
  const dep = curDepth(), depS = `${curArea().name} · 深度 ${dep}${dep > 1 ? `（奖励 ×${rwK(dep).toFixed(2)}）` : ''}`, dsz = hudSize(13);
  c.font = `600 ${dsz}px ${FONT}`;
  const dw = Math.max(196, c.measureText(depS).width + 26), dh = Math.max(24, dsz + 10);
  c.fillStyle = 'rgba(4,24,48,0.55)'; rrect(c, 24, 70, dw, dh, dh / 2); c.fill();
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = dep > 1 ? '#7fe3ff' : '#cfe8ff';
  c.fillText(depS, 36, 70 + dh / 2 + 1);
  // 金币
  const bump = 1 + game.coinBump * 0.12;
  c.fillStyle = 'rgba(4,24,48,0.72)'; rrect(c, 14, 664, 240, 46, 23); c.fill();
  c.strokeStyle = '#ffc928'; c.lineWidth = 2; c.stroke();
  drawCoin(c, COIN_HUD.x, COIN_HUD.y, 16 * bump, 0);
  c.textAlign = 'left'; c.textBaseline = 'middle';
  outlinedText(c, Math.round(game.dispCoins).toLocaleString(), 70, 688, 24 * bump, '#ffe066');
  if (game.gain.amt > 0 && game.relief == null) { // 这一小段时间赚了多少：连续捕获时一直往上加
    const ga = Math.min(1, (1.8 - game.gain.t) / 0.4), gs = 1 + game.gain.pop * 0.25;
    c.save(); c.globalAlpha = Math.max(0, ga); c.translate(72, 648); c.scale(gs, gs);
    c.textAlign = 'left'; c.textBaseline = 'middle';
    outlinedText(c, '+' + Math.round(game.gain.amt).toLocaleString(), 0, 0, 20, '#a8ffb8', '#0a2540', 900);
    c.restore();
  }
  if (game.relief != null) {
    c.textAlign = 'left';
    outlinedText(c, `救济金 ${Math.ceil(game.relief)}s`, 20, 645, 16, '#9ff', '#0a2540', 700);
    if (adLeft() > 0) btn(c, 130, 624, 250, 36, `▶ 看视频立即领 ${RELIEF_COINS * AD_RELIEF_MULT}`, adRelief, 'green', 16);
  }
  // 炮倍加减
  drawRoundBtn(c, ui('minus'), '−', save.betIdx > 0 ? '#7fc8ff' : '#456');
  drawRoundBtn(c, ui('plus'), '+', save.betIdx < maxBetIdx() ? '#7fc8ff' : '#456');
  // 技能
  // 能量炮：外圈显示充能进度
  const lb = ui('laser'), full = game.energy >= 100;
  drawSkill(lb, '⚡', game.laserArm ? '点屏幕' : full ? '能量炮!' : '能量炮', full, 0, 1, '#ffd84a');
  c.strokeStyle = full ? '#ffd84a' : '#ffb52e'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.arc(lb.x, lb.y, lb.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * game.energy / 100); c.stroke();
  if (full) {
    c.globalAlpha = 0.3 + 0.3 * Math.sin(game.time * 8);
    c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(lb.x, lb.y, lb.r + 12, 0, TAU); c.fill();
    c.globalAlpha = 1;
  }
  // 连击
  if (game.combo >= 3) {
    const s = 1 + game.comboPop * 0.35;
    const col = game.combo >= 30 ? '#ff6fb1' : game.combo >= 15 ? '#ffb52e' : '#7fe3ff';
    c.save(); c.translate(150, 112); c.scale(s, s);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `${game.combo} 连击`, 0, 0, 32, col, '#0a2540', 900);
    c.restore();
    c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, 90, 136, 120, 6, 3); c.fill();
    c.fillStyle = col; rrect(c, 90, 136, Math.max(6, 120 * game.comboT / COMBO_WINDOW), 6, 3); c.fill();
  }
  if (game.goldT > 0) {
    const s = 1 + 0.05 * Math.sin(game.time * 8);
    c.save(); c.translate(W / 2, 42); c.scale(s, s);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `黄金时刻 ×${GOLD_MULT}  ${Math.ceil(game.goldT)}s`, 0, 0, 28, '#ffd84a', '#5a3000', 900);
    c.restore();
  }
  if (game.slowFishT > 0) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `时光减速  ${Math.ceil(game.slowFishT)}s`, W / 2, game.goldT > 0 ? 80 : 42, 24, '#e2d4ff', '#2a1060', 900);
  }
  if (game.frenzyT > 0) {
    const fy = 42 + (game.goldT > 0 ? 38 : 0) + (game.slowFishT > 0 ? 38 : 0), s = 1 + 0.06 * Math.sin(game.time * 14);
    c.save(); c.translate(W / 2, fy); c.scale(s, s); c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `狂热 射速×${FRENZY_RATE}  ${Math.ceil(game.frenzyT)}s`, 0, 0, 24, '#ffb07a', '#5a1a00', 900);
    c.restore();
  }
  if (game.bounty) {
    const by = 42 + (game.goldT > 0 ? 38 : 0) + (game.slowFishT > 0 ? 38 : 0) + (game.frenzyT > 0 ? 38 : 0);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `悬赏 ${game.bounty.t.name} ×${BOUNTY_K}  ${Math.ceil(game.bountyLeft)}s`, W / 2, by, 24, game.bountyLeft < 5 && game.time % 0.5 < 0.25 ? '#ffffff' : '#ff8a7a', '#4a0a00', 900);
  }
  if (save.level >= WMODES[1].lv) { const wm = curWMode(); drawSkill(ui('wmode'), wm.icon, wm.name, wm.id !== 'std', 0, 1, '#ffb07a'); }
  drawSkill(ui('auto'), 'A', game.auto ? '自动中' : '自动', game.auto, 0, 1, '#7dffb0');
  drawSkill(ui('freeze'), '❄', '冰冻', game.freezeT > 0, game.freezeCd, FREEZE_CD * coolMul(), '#8fe6ff');
  drawSkill(ui('lock'), '◎', '锁定', game.lockT > 0, game.lockCd, LOCK_CD * coolMul(), '#ff6f8a');
  // Boss 号角：上方写价格；场上有 Boss 或钱不够时变灰
  const hb = ui('horn'), hc = hornCost(), hOk = !bossAlive() && save.coins >= hc && !(game.tideT > 0), armed = game.hornArm > game.time;
  drawSkill(hb, '♛', armed ? '再点确认' : '召唤', armed, 0, 1, hOk ? '#ffb84a' : '#5a6a7a');
  c.textAlign = 'center'; outlinedText(c, `${fmtNum(hc)}`, hb.x, hb.y - hb.r - 12, 14, hOk ? '#ffe066' : '#8a9aa8', '#0a2540', 800);
  // 任务 / 暂停 / 音乐 / 音效
  drawOnlineChest(c);
  drawRoundBtn(c, ui('season'), '★', '#c9a7ff');
  if (seasonReady()) redDot(c, ui('season').x + 16, ui('season').y - 16);
  drawRoundBtn(c, ui('mission'), '☰');
  if (missionReady()) redDot(c, ui('mission').x + 16, ui('mission').y - 16);
  drawRoundBtn(c, ui('pause'), 'II');
  drawRoundBtn(c, ui('music'), '♫', save.music ? '#7fc8ff' : '#456');
  drawRoundBtn(c, ui('sound'), save.muted ? '✕' : '♪', save.muted ? '#456' : '#7fc8ff');
}
// Boss 击破后：看视频再领一份（画在 Boss 奖励演出上层）
function drawBossAd(c) {
  const b = game.bossAd; if (!b) return;
  if (game.time > b.until) { game.bossAd = null; return; }
  const left = b.until - game.time, a = Math.min(1, (AD_BOSS_WINDOW - left) / 0.4, left / 0.4);
  c.save(); c.globalAlpha = Math.max(0, a);
  btn(c, W / 2 - 170, 410, 340, 60, `▶ 看视频再领 +${b.amt.toLocaleString()}`, adBossDouble, 'green', 22);
  c.fillStyle = 'rgba(255,255,255,0.8)'; rrect(c, W / 2 - 150, 476, 300 * left / AD_BOSS_WINDOW, 4, 2); c.fill();
  c.restore();
}
function redDot(c, x, y) {
  c.fillStyle = '#ff3b3b'; c.beginPath(); c.arc(x, y, 7 + Math.sin(game.time * 6), 0, TAU); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
}
function drawEffects(c) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const k = p.life / p.max;
    c.globalAlpha = k; c.fillStyle = p.col;
    c.beginPath(); c.arc(p.x, p.y, p.r * (0.4 + k * 0.6), 0, TAU); c.fill();
  }
  for (const e of effects) {
    const k = e.t / e.dur;
    if (e.type === 'bolt') {
      c.globalAlpha = 1 - k;
      for (const [x1, y1, x2, y2] of e.links) {
        const pts = jagged(x1, y1, x2, y2);
        for (const [w, col] of [[8, 'rgba(120,220,255,0.45)'], [2.5, '#ffffff']]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath();
          pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
          c.stroke();
        }
      }
    } else if (e.type === 'laser') {
      const w = 46 * Math.sin(Math.min(1, k * 1.4) * Math.PI) + 4;
      const ex = e.x + e.dx * 1600, ey = e.y + e.dy * 1600;
      c.globalAlpha = 1 - k * 0.5;
      for (const [lw, col] of [[w * 1.8, e.col + '55'], [w, e.col], [w * 0.35, '#ffffff']]) {
        c.strokeStyle = col; c.lineWidth = lw * (0.9 + 0.1 * Math.sin(game.time * 60));
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(ex, ey); c.stroke();
      }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(e.x, e.y, w * 0.8, 0, TAU); c.fill();
    } else if (e.type === 'muzzle') { // 炮口火光，炮倍越高越大
      const R = (16 + e.tier * 7) * (1 - k * 0.5);
      c.globalAlpha = 1 - k;
      const mg = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, R);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.35, e.col); mg.addColorStop(1, e.col + '00');
      c.fillStyle = mg; c.beginPath(); c.arc(e.x, e.y, R, 0, TAU); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2 + e.tier * 0.4; c.beginPath();
      for (const da of [-0.5, 0, 0.5]) {
        c.moveTo(e.x, e.y); c.lineTo(e.x + Math.cos(e.ang + da) * R * (da ? 1 : 1.6), e.y + Math.sin(e.ang + da) * R * (da ? 1 : 1.6));
      }
      c.stroke();
    } else if (e.type === 'vortex') { // 漩涡：旋转的螺旋臂
      const fade = Math.min(1, e.t / 0.2, (e.dur - e.t) / 0.3);
      c.globalAlpha = 0.85 * fade;
      const vg = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r);
      vg.addColorStop(0, 'rgba(160,255,235,0.45)'); vg.addColorStop(1, 'rgba(60,200,200,0)');
      c.fillStyle = vg; c.beginPath(); c.arc(e.x, e.y, e.r, 0, TAU); c.fill();
      c.lineCap = 'round';
      for (let arm = 0; arm < 4; arm++) {
        c.strokeStyle = arm % 2 ? 'rgba(200,255,245,0.8)' : 'rgba(110,240,220,0.8)'; c.lineWidth = 5;
        c.beginPath();
        for (let s = 0; s <= 1; s += 0.05) {
          const a = arm * TAU / 4 - e.t * 7 + s * 4.5, rr = e.r * (1 - s) * 0.95;
          const x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr;
          s ? c.lineTo(x, y) : c.moveTo(x, y);
        }
        c.stroke();
      }
    } else if (e.type === 'drill') { // 飞行的钻头
      c.globalAlpha = 1;
      const a = Math.atan2(e.dy, e.dx);
      c.save(); c.translate(e.x, e.y); c.rotate(a);
      const tg = c.createLinearGradient(-90, 0, 0, 0);
      tg.addColorStop(0, 'rgba(255,200,90,0)'); tg.addColorStop(1, 'rgba(255,220,140,0.8)');
      c.fillStyle = tg; c.fillRect(-90, -9, 90, 18);
      c.fillStyle = '#e8eef4'; c.beginPath(); c.moveTo(-6, -14); c.lineTo(34, 0); c.lineTo(-6, 14); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(80,90,100,0.9)'; c.lineWidth = 2;
      const off = (game.time * 90) % 9;
      for (let x = -6 + off; x < 30; x += 9) { c.beginPath(); c.moveTo(x, -14 * (1 - (x + 6) / 40)); c.lineTo(x + 5, 14 * (1 - (x + 11) / 40)); c.stroke(); }
      c.restore();
    } else if (e.type === 'boom') {
      c.globalAlpha = 1 - k;
      const fg = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * (0.5 + k));
      fg.addColorStop(0, 'rgba(255,240,180,0.9)'); fg.addColorStop(0.5, 'rgba(255,140,40,0.5)'); fg.addColorStop(1, 'rgba(255,60,0,0)');
      c.fillStyle = fg; c.beginPath(); c.arc(e.x, e.y, e.r * (0.5 + k), 0, TAU); c.fill();
      c.strokeStyle = '#ffd27a'; c.lineWidth = 12 * (1 - k);
      c.beginPath(); c.arc(e.x, e.y, e.r * easeOut(k), 0, TAU); c.stroke();
    } else if (e.type === 'slowwave') { // 时光海马：紫色的时钟波纹
      c.globalAlpha = 1 - k;
      for (let i = 0; i < 3; i++) {
        const r = 60 + easeOut(Math.min(1, k * 1.3 + i * 0.12)) * 700;
        c.strokeStyle = i ? 'rgba(200,170,255,0.6)' : '#e8dcff'; c.lineWidth = 10 - i * 3;
        c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.stroke();
      }
    } else if (e.type === 'pop') { // 泡泡破掉
      c.globalAlpha = 1 - k; c.strokeStyle = '#e8fbff'; c.lineWidth = 6 * (1 - k);
      c.beginPath(); c.arc(e.x, e.y, e.r * (1 + k * 0.8), 0, TAU); c.stroke();
    } else if (e.type === 'lure') { // 鮟鱇巨王的诱饵闪光：向内收缩的青色光圈
      c.globalAlpha = 1 - k;
      const lg = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * (1 - k * 0.6));
      lg.addColorStop(0, 'rgba(160,255,230,0.55)'); lg.addColorStop(1, 'rgba(80,255,200,0)');
      c.fillStyle = lg; c.beginPath(); c.arc(e.x, e.y, e.r * (1 - k * 0.6), 0, TAU); c.fill();
      c.strokeStyle = '#bfffee'; c.lineWidth = 5;
      c.beginPath(); c.arc(e.x, e.y, e.r * (1 - easeOut(k) * 0.85), 0, TAU); c.stroke();
    } else if (e.type === 'goldring') { // 大丰收 / 鱼王：向外扩散的金圈 + 旋转光芒
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#ffe27a'; c.lineWidth = 10 * (1 - k);
      c.beginPath(); c.arc(e.x, e.y, e.r * easeOut(k), 0, TAU); c.stroke();
      c.save(); c.translate(e.x, e.y); c.rotate(k * 1.5);
      const rg = c.createLinearGradient(0, 0, e.r, 0);
      rg.addColorStop(0, 'rgba(255,220,100,0.5)'); rg.addColorStop(1, 'rgba(255,220,100,0)');
      c.fillStyle = rg;
      for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(0, 0); c.lineTo(e.r, -16); c.lineTo(e.r, 16); c.closePath(); c.fill(); }
      c.restore();
    } else if (e.type === 'kingbeam') { // 鱼王：从鱼王射向每条同种鱼的金色光束
      const q = easeOut(Math.min(1, k / 0.3));
      c.globalAlpha = 1 - Math.max(0, k - 0.3) / 0.7; c.lineCap = 'round';
      for (const [x2, y2] of e.links) {
        const ex = e.x + (x2 - e.x) * q, ey = e.y + (y2 - e.y) * q;
        for (const [w, col] of [[12, 'rgba(255,210,80,0.45)'], [4, '#fff6c8']]) {
          c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(ex, ey); c.stroke();
        }
        c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(ex, ey, 8, 0, TAU); c.fill();
      }
    } else if (e.type === 'suck') { // 被吸进嘴里的鱼：沿线飞向嘴巴的光点
      c.globalAlpha = 1 - k * 0.6; c.lineCap = 'round';
      for (const [x1, y1, x2, y2] of e.links) {
        const q = easeOut(Math.min(1, k * 1.4));
        c.strokeStyle = 'rgba(150,255,220,0.5)'; c.lineWidth = 6 * (1 - k);
        c.beginPath(); c.moveTo(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q); c.lineTo(x2, y2); c.stroke();
        c.fillStyle = '#eafff8'; c.beginPath(); c.arc(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, 7 * (1 - k * 0.5), 0, TAU); c.fill();
      }
    }
  }
  c.restore();
}
// 深渊巨鱿的墨汁：几团深色的云，慢慢扩散再淡出（挡住下面的鱼）
function drawInk(c) {
  for (const e of effects) {
    if (e.type !== 'ink') continue;
    const k = e.t / e.dur, a = Math.min(1, e.t / 0.25, (e.dur - e.t) / 0.8);
    const R = e.r * (0.6 + 0.4 * easeOut(Math.min(1, k * 3)));
    c.save(); c.globalAlpha = 0.92 * a;
    for (let i = 0; i < 7; i++) {
      const ang = e.seed + i * 2.4, d = i ? R * 0.45 : 0, rr = R * (i ? 0.55 : 0.75);
      const x = e.x + Math.cos(ang) * d + Math.sin(game.time * 0.8 + i) * 6, y = e.y + Math.sin(ang) * d * 0.7;
      const g = c.createRadialGradient(x, y, rr * 0.2, x, y, rr);
      g.addColorStop(0, 'rgba(14,6,26,1)'); g.addColorStop(0.7, 'rgba(30,12,48,0.85)'); g.addColorStop(1, 'rgba(30,12,48,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
    }
    c.restore();
  }
}
function drawLock(c) {
  const f = game.target;
  if (!(game.lockT > 0 && f && !f.dead)) return;
  c.save();
  c.strokeStyle = 'rgba(255,90,120,0.55)'; c.setLineDash([8, 10]); c.lineWidth = 2;
  c.beginPath(); c.moveTo(PIV.x, PIV.y); c.lineTo(f.x, f.y); c.stroke();
  c.setLineDash([]);
  const r = Math.max(f.t.ha, f.t.hb) * 0.8 + 10;
  c.translate(f.x, f.y); c.rotate(game.time * 2);
  c.strokeStyle = '#ff5a78'; c.lineWidth = 3;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(r - 8, 0); c.lineTo(r + 10, 0); c.stroke(); }
  c.restore();
}
function drawBanner(c) {
  const b = banners[0]; if (!b) return;
  const tIn = Math.min(1, b.t / 0.25), tOut = Math.min(1, (b.dur - b.t) / 0.4);
  const a = Math.min(tIn, tOut), s = 0.6 + 0.4 * easeOut(tIn);
  c.save(); c.globalAlpha = a; c.translate(W / 2, 250); c.scale(s, s);
  const g = c.createLinearGradient(-420, 0, 420, 0);
  g.addColorStop(0, 'rgba(0,20,40,0)'); g.addColorStop(0.2, 'rgba(0,20,40,0.7)');
  g.addColorStop(0.8, 'rgba(0,20,40,0.7)'); g.addColorStop(1, 'rgba(0,20,40,0)');
  c.fillStyle = g; c.fillRect(-420, -70, 840, 140);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, b.title, 0, -18, 60, b.col, '#0a2540', 900);
  if (b.sub) outlinedText(c, b.sub, 0, 40, 26, '#fff', '#0a2540', 700);
  c.restore();
}
// Boss 击破：中间的大标题 + 从 0 滚动到总奖励的数字 + 旋转光芒
function drawBigWin(c) {
  const b = game.bigWin, k = b.t;
  const a = Math.min(1, k / 0.2, (b.dur - k) / 0.4);
  const s = 0.5 + 0.5 * easeOut(Math.min(1, k / 0.35));
  c.save(); c.globalAlpha = Math.max(0, a); c.translate(W / 2, 270); c.scale(s, s);
  c.save(); c.rotate(k * 0.6); c.globalCompositeOperation = 'lighter'; // 光芒
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    const g = c.createLinearGradient(0, 0, 360, 0);
    g.addColorStop(0, 'rgba(255,220,100,0.35)'); g.addColorStop(1, 'rgba(255,220,100,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(360, -34); c.lineTo(360, 34); c.closePath(); c.fill();
  }
  c.restore();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, `${b.name} 击破！`, 0, -58, 54, '#ffd84a', '#5a2a00', 900);
  const shown = Math.round(b.amt * easeOut(Math.min(1, k / 1.4)));
  const pulse = k > 1.4 ? 1 + 0.06 * Math.sin((k - 1.4) * 14) : 1;
  c.save(); c.scale(pulse, pulse);
  outlinedText(c, '+' + shown.toLocaleString(), 0, 22, 84, '#fff2a0', '#6a3a00', 900);
  c.restore();
  outlinedText(c, '金币', 0, 86, 26, '#ffe066', '#5a2a00', 800);
  c.restore();
}
// 中间的大字播报（多重捕获 / 大丰收 / 鱼王）：弹出时先放大过头再回弹
function drawCallout(c) {
  const o = game.callout; if (!o) return;
  const k = o.t, a = Math.min(1, k / 0.08, (o.dur - k) / 0.35);
  const s = k < 0.14 ? 0.5 + 0.75 * (k / 0.14) : k < 0.28 ? 1.25 - 0.25 * ((k - 0.14) / 0.14) : 1;
  c.save(); c.globalAlpha = Math.max(0, a); c.translate(W / 2, 178); c.scale(s, s);
  c.save(); c.scale(1, 0.32);
  const g = c.createRadialGradient(0, 0, 10, 0, 0, 330);
  g.addColorStop(0, 'rgba(0,20,40,0.6)'); g.addColorStop(1, 'rgba(0,20,40,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 330, 0, TAU); c.fill();
  c.restore();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, o.title, 0, o.sub ? -14 : 0, 54, o.col, '#0a2540', 900);
  if (o.sub) outlinedText(c, o.sub, 0, 32, 23, '#fff', '#0a2540', 700);
  c.restore();
}
function drawToast(c) {
  if (!toastMsg) return;
  const a = Math.min(1, toastMsg.t / 0.15, (2.2 - toastMsg.t) / 0.3);
  c.save(); c.globalAlpha = Math.max(0, a);
  c.font = `600 20px ${FONT}`;
  const w = c.measureText(toastMsg.s).width + 48;
  const ty = game.panel ? 668 : 92; // 面板打开时放到面板下方，避免挡住标题
  c.fillStyle = 'rgba(0,15,30,0.85)'; rrect(c, W / 2 - w / 2, ty, w, 42, 21); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(toastMsg.s, W / 2, ty + 22);
  c.restore();
}
const BTN_STYLES = {
  blue: ['#5fc3ff', '#1a6fb0'], green: ['#7dffb0', '#1fa85a'],
  gold: ['#ffe07a', '#d08a10'], gray: ['#7d8a99', '#4a5563'],
};
function btn(c, x, y, w, h, label, on, style = 'blue', size = 22) {
  const cols = BTN_STYLES[style];
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
  c.fillStyle = g; rrect(c, x, y, w, h, h / 2); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, label, x + w / 2, y + h / 2 + 1, size, '#fff');
  if (on) addBtn(x, y, w, h, on);
}
// 图鉴：8 列 × 3 行；没抓到过的鱼显示剪影和首捕奖励
function drawFishTable(c, y0) {
  const COLS = 8, step = 116, x0 = W / 2 - (COLS * step - 4) / 2;
  FISH.forEach((t, i) => {
    const col = i % COLS, row = Math.floor(i / COLS);
    const x = x0 + col * step, y = y0 + row * 150, w = step - 4, cx = x + w / 2;
    const n = save.caught[t.id] || 0;
    c.fillStyle = t.boss ? 'rgba(255,210,80,0.1)' : 'rgba(255,255,255,0.06)'; rrect(c, x, y, w, 140, 14); c.fill();
    drawIcon(c, t, cx, y + 46, w - 22, 60, !n);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!n) {
      outlinedText(c, `??? ×${t.mult}`, cx, y + 96, 17, '#8fa6bb', '#0a2540', 800);
      c.font = `500 13px ${FONT}`; c.fillStyle = '#7fe3ff';
      c.fillText(`首捕奖励 +${t.mult * FIRST_BONUS}`, cx, y + 122);
      return;
    }
    const label = `${t.name} ×${t.mult}`;
    c.font = `800 16px ${FONT}`;
    const lw = c.measureText(label).width + 6, fs = lw > w - 8 ? Math.floor(16 * (w - 8) / lw) : 16; // 名字太长就缩小字号
    outlinedText(c, label, cx, y + 96, fs, t.boss ? '#ffd84a' : '#fff', '#0a2540', 800);
    c.font = `500 12px ${FONT}`; c.fillStyle = t.special || t.boss || t.area ? '#ffcf7a' : '#9cc8e8';
    const area = t.boss ? AREAS.find(a => a.boss === t.id) : t.area ? AREAS.find(a => a.id === t.area) : null;
    const tip = t.special === 'chain' ? `${t.hp} 血 · 闪电链` : t.special === 'bomb' ? `${t.hp} 血 · 大爆炸`
      : t.special === 'chest' ? `${t.hp} 血 · 充能 50%` : t.special === 'vortex' ? `${t.hp} 血 · 漩涡吸鱼`
      : t.special === 'drill' ? `${t.hp} 血 · 钻头贯穿` : t.special === 'lucky' ? `${t.hp} 血 · 黄金时刻`
      : t.special === 'slow' ? `${t.hp} 血 · 全场减速` : t.special === 'school' ? `${t.hp} 血 · 放出鱼群`
      : t.special === 'ghost' ? `${t.hp} 血 · 会隐身` : t.boss ? `Boss · ${t.hp} 血` : area ? `${area.name} · ${t.hp} 血` : `需命中 ${t.hp} 次`;
    c.fillText(tip, cx, y + 120);
    // 精通：左上角 3 颗星，右上角 已捕/下一颗星的门槛
    const st = starsOf(t), goals = starGoals(t);
    c.textAlign = 'left'; c.font = `700 13px ${FONT}`;
    for (let k = 0; k < 3; k++) { c.fillStyle = k < st ? '#ffd84a' : 'rgba(255,255,255,0.22)'; c.fillText('★', x + 8 + k * 14, y + 14); }
    c.textAlign = 'right'; c.font = `600 11px ${FONT}`; c.fillStyle = st >= 3 ? '#ffd84a' : '#7dffb0';
    c.fillText(st >= 3 ? `已捕 ${fmtNum(n)}` : `${fmtNum(n)}/${fmtNum(goals[st])}`, x + w - 8, y + 14);
  });
}
function drawMenu(c) {
  c.fillStyle = 'rgba(2,20,40,0.4)'; c.fillRect(0, 0, W, H);
  const bob = Math.sin(game.time * 2) * 6;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 100px ${FONT}`;
  const g = c.createLinearGradient(0, 100, 0, 200);
  g.addColorStop(0, '#fff6c2'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#ff9a1f');
  c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#0b2f5a';
  c.strokeText('深海炮台', W / 2, 145 + bob);
  c.fillStyle = g; c.fillText('深海炮台', W / 2, 145 + bob);
  outlinedText(c, '瞄准 · 开炮 · 收网', W / 2, 228, 26, '#bfe8ff', '#0a2540', 700);
  const sp = Math.min(68, 1220 / FISH.length);
  FISH.forEach((t, i) => {
    const x = W / 2 + (i - (FISH.length - 1) / 2) * sp;
    drawIcon(c, t, x, 322, sp - 8, 42, !save.caught[t.id]);
    c.textAlign = 'center';
    outlinedText(c, `×${t.mult}`, x, 368, 14, '#ffd84a');
  });
  if (isWeekend()) outlinedText(c, '周末宝藏日：宝箱鱼、幸运海星出现得更多', W / 2, 396, 17, '#ffd84a', '#5a3000', 800);
  // 七日启航（左）和下一个目标提示
  if (!journeyDone()) {
    btn(c, 230, 440, 230, 52, '七日启航', () => openPanel('journey'), 'green', 21);
    if (journeyReady()) redDot(c, 452, 446);
    c.font = `500 ${hudSize(13)}px ${FONT}`; c.fillStyle = '#cfe8ff'; c.textAlign = 'center';
    c.fillText(`第 ${Math.min(7, journeyDay())} 天 · 7 天送限定皮肤`, 345, 506);
  }
  c.textAlign = 'center';
  outlinedText(c, `下一个目标：${nextGoal()}`, W / 2, 530, 16, '#ffe9a8', '#0a2540', 700);
  // 开始按钮
  const s = 1 + Math.sin(game.time * 4) * 0.04;
  c.save(); c.translate(W / 2, 466); c.scale(s, s);
  const bg2 = c.createLinearGradient(0, -38, 0, 38);
  bg2.addColorStop(0, '#7dffb0'); bg2.addColorStop(1, '#1fa85a');
  c.fillStyle = bg2; rrect(c, -140, -38, 280, 76, 38); c.fill();
  c.strokeStyle = '#0b3f22'; c.lineWidth = 4; c.stroke();
  c.textAlign = 'center';
  outlinedText(c, '开始游戏', 0, 2, 34, '#fff', '#0b3f22', 900);
  c.restore();
  addBtn(500, 428, 280, 76, startGame);
  // 免费金币（激励视频）
  adLeft();
  const freeLeft = Math.min(AD_FREE_DAILY - save.adFree, adLeft());
  if (freeLeft > 0) {
    btn(c, 820, 440, 230, 52, `▶ 免费金币 +${adFreeAmt().toLocaleString()}`, adFreeCoins, 'gold', 19);
    c.font = `500 ${hudSize(13)}px ${FONT}`; c.fillStyle = '#cfe8ff'; c.textAlign = 'center';
    c.fillText(`今天还能领 ${freeLeft} 次`, 935, 506);
  }
  // 适龄提示（点击查看说明）
  drawAgeBadge(c, 24, 16, 0.8);
  addBtn(24, 16, 52, 62, () => openPanel('age'));
  // 功能按钮
  const MB = [['选择海域', 'areas'], ['炮台强化', 'up'], ['赛季', 'season'], ['签到', 'sign'], ['任务', 'missions'], ['成就', 'achs'], ['皮肤', 'skins'], ['称号', 'titles'], ['水族馆', 'aqua']];
  MB.forEach(([label, p], i) => {
    const x = 64 + i * 128;
    btn(c, x, 552, 120, 58, label, () => openPanel(p), p === 'areas' || p === 'up' ? 'green' : p === 'season' ? 'gold' : p === 'aqua' ? 'green' : 'blue', 20);
    const dot = (p === 'sign' && canSign()) || (p === 'missions' && missionReady()) || (p === 'achs' && ACHS.some(achReady)) ||
      (p === 'up' && upReady()) || (p === 'season' && seasonReady()) ||
      (p === 'skins' && SKINS.some(s => s.req && !save.skins.includes(s.id) && statVal(s.req.stat) >= s.req.goal));
    if (dot) redDot(c, x + 112, 558);
  });
  // 音乐 / 音效开关
  drawRoundBtn(c, ui('music'), '♫', save.music ? '#7fc8ff' : '#456');
  drawRoundBtn(c, ui('sound'), save.muted ? '✕' : '♪', save.muted ? '#456' : '#7fc8ff');
  addBtn(1148, 16, 48, 48, toggleMusic);
  addBtn(1208, 16, 48, 48, toggleSound);
  c.textAlign = 'center';
  c.font = `500 ${hudSize(18)}px ${FONT}`; c.fillStyle = '#cfe8ff';
  c.fillText(`金币 ${save.coins.toLocaleString()}   ·   Lv.${save.level} ${curTitle().name}   ·   当前海域：${curArea().name}   ·   ${curSkin().name}`, W / 2, 656);
}
function drawPause(c) {
  c.fillStyle = 'rgba(0,10,20,0.6)'; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(8,40,72,0.95)'; rrect(c, 170, 40, 940, 650, 26); c.fill();
  c.strokeStyle = '#7fc8ff'; c.lineWidth = 3; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, `暂停 · 鱼种图鉴 ${statVal('species')}/${FISH.length}  ·  精通 ★${statVal('stars')}/${FISH.length * 3}`, W / 2, 82, 30, '#fff');
  drawFishTable(c, 116);
  btn(c, 990, 58, 104, 38, `画质：${['高', '中', '低'][gfxLevel]}`, () => { setGfx((gfxLevel + 1) % 3, true); toast(`画质：${['高', '中', '低'][gfxLevel]}`); }, 'gray', 16);
  btn(c, 215, 600, 150, 56, '继续游戏', () => { game.state = 'play'; }, 'green', 22);
  btn(c, 385, 600, 150, 56, '炮台强化', () => openPanel('up'), 'green', 22);
  if (upReady()) redDot(c, 527, 606);
  btn(c, 555, 600, 150, 56, '赛季', () => openPanel('season'), 'gold', 22);
  if (seasonReady()) redDot(c, 697, 606);
  btn(c, 725, 600, 150, 56, '任务', () => openPanel('missions'), 'blue', 22);
  if (missionReady()) redDot(c, 867, 606);
  btn(c, 895, 600, 150, 56, '返回标题', () => {
    game.state = 'menu'; bullets = []; game.auto = false; game.lockT = 0; game.freezeT = 0; game.goldT = 0; game.laserArm = false; game.slowFishT = 0; persist();
  }, 'gray', 24);
}
function panelFrame(c, title) {
  c.fillStyle = 'rgba(0,10,20,0.65)'; c.fillRect(0, 0, W, H);
  addBtn(0, 0, W, H, () => {}); // 挡住面板下方的按钮
  c.fillStyle = 'rgba(8,40,72,0.97)'; rrect(c, 220, 60, 840, 600, 26); c.fill();
  c.strokeStyle = '#7fc8ff'; c.lineWidth = 3; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  outlinedText(c, title, W / 2, 104, 34, '#fff');
  drawCoin(c, 264, 104, 13, 0);
  c.textAlign = 'left';
  outlinedText(c, Math.round(game.dispCoins).toLocaleString(), 284, 105, 20, '#ffe066');
  c.fillStyle = '#e8453c'; c.beginPath(); c.arc(1030, 90, 22, 0, TAU); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  c.textAlign = 'center';
  outlinedText(c, '✕', 1030, 91, 22, '#fff');
  addBtn(1004, 64, 52, 52, closePanel);
}
function drawSignPanel(c) {
  panelFrame(c, '每日签到');
  const can = canSign();
  let done = save.signDay % 7;
  if (!can && done === 0 && save.signDay > 0) done = 7;
  for (let i = 0; i < 7; i++) {
    const x = 246 + i * 114, y = 160, w = 104, h = 180;
    const claimed = i < done, today = i === done && can;
    c.fillStyle = i === 6 ? 'rgba(255,210,80,0.12)' : 'rgba(255,255,255,0.07)';
    rrect(c, x, y, w, h, 14); c.fill();
    if (today) { c.strokeStyle = '#ffd84a'; c.lineWidth = 3 + Math.sin(game.time * 6); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, `第${i + 1}天`, x + w / 2, y + 26, 18, '#fff', '#0a2540', 700);
    if (i === 6) {
      drawCoin(c, x + w / 2 - 16, y + 84, 16, game.time * 3);
      drawCoin(c, x + w / 2 + 14, y + 78, 16, game.time * 3 + 1);
      drawCoin(c, x + w / 2, y + 98, 18, game.time * 3 + 2);
    } else drawCoin(c, x + w / 2, y + 88, 20, game.time * 3 + i);
    outlinedText(c, `+${SIGN_REWARDS[i]}`, x + w / 2, y + 144, 22, '#ffe066');
    if (claimed) {
      c.fillStyle = 'rgba(0,0,0,0.5)'; rrect(c, x, y, w, h, 14); c.fill();
      outlinedText(c, '✔', x + w / 2, y + 90, 48, '#7dffb0');
    }
  }
  if (can) btn(c, 540, 390, 200, 64, '签到领取', doSign, 'gold', 26);
  else if (save.signAd !== todayStr() && save.signDay > 0 && adLeft() > 0) {
    btn(c, 380, 390, 220, 64, '今日已签到', null, 'gray', 24);
    btn(c, 620, 390, 280, 64, `▶ 看视频再领 +${SIGN_REWARDS[(save.signDay + 6) % 7]}`, adSignDouble, 'green', 22);
  } else btn(c, 520, 390, 240, 64, '今日已签到', null, 'gray', 24);
  c.textAlign = 'center'; c.font = `500 18px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('第 7 天可领 2000 金币大奖，签满后重新开始', W / 2, 500);
  c.fillText(`已累计签到 ${save.signDay} 天`, W / 2, 536);
}
function drawMissionPanel(c) {
  const week = game.mTab === 'week';
  panelFrame(c, week ? '每周任务' : '每日任务');
  // 标签：每日 / 每周
  const tab = (label, id, x) => {
    btn(c, x, 80, 96, 40, label, () => { game.mTab = id; sfx.click(); }, (game.mTab || 'day') === id ? 'gold' : 'gray', 17);
    const list = id === 'week' ? save.weekly : save.missions;
    if (list.some(isReady)) redDot(c, x + 90, 84);
  };
  tab('每日', 'day', 780); tab('每周', 'week', 884);
  const list = week ? save.weekly : save.missions, rowH = week ? 110 : 136, boxH = week ? 98 : 118;
  list.forEach((m, i) => {
    const p = mDef(m); if (!p) return;
    const x = 260, y = 140 + i * rowH, w = 760, h = boxH;
    const ready = m.prog >= m.goal && !m.claimed;
    c.fillStyle = ready ? 'rgba(255,210,80,0.12)' : 'rgba(255,255,255,0.07)';
    rrect(c, x, y, w, h, 16); c.fill();
    const ty = week ? 30 : 36, bary = week ? 56 : 66, cy = h / 2;
    c.textAlign = 'left'; c.textBaseline = 'middle';
    outlinedText(c, p.text(m.goal), x + 28, y + ty, 22, '#fff', '#0a2540', 700);
    c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, x + 28, y + bary, 440, 18, 9); c.fill();
    c.fillStyle = m.prog >= m.goal ? '#ffd84a' : '#7dffb0';
    rrect(c, x + 28, y + bary, Math.max(18, 440 * m.prog / m.goal), 18, 9); c.fill();
    c.textAlign = 'center';
    outlinedText(c, `${m.prog.toLocaleString()} / ${m.goal.toLocaleString()}`, x + 248, y + bary + 10, 14, '#fff', '#0a2540', 700);
    drawCoin(c, x + 512, y + cy - 10, 16, 0);
    c.textAlign = 'left';
    outlinedText(c, `+${fmtNum(m.reward)}`, x + 534, y + cy - 9, 24, '#ffe066');
    c.font = `600 13px ${FONT}`; c.fillStyle = '#c9a7ff';
    c.fillText(`赛季积分 +${week ? SEASON_PTS.week : SEASON_PTS.day}`, x + 500, y + cy + 22);
    if (ready) btn(c, x + 620, y + cy - 28, 120, 56, '领取', () => claimMission(m), 'gold');
    else btn(c, x + 620, y + cy - 28, 120, 56, m.claimed ? '已领取' : '进行中', null, 'gray', 20);
  });
  c.textAlign = 'center'; c.font = `500 18px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText(week ? `每周一刷新，还剩 ${7 - (((dayNum() - EPOCH_DAY) % 7) + 7) % 7} 天；奖励更多，赛季积分也更多`
    : '任务每天 0 点刷新，领奖同时获得赛季积分', W / 2, 612);
}
function drawSkinPanel(c) {
  panelFrame(c, '炮台皮肤');
  const seasonTab = game.skinTab === 'season';
  btn(c, 780, 80, 96, 40, '常规', () => { game.skinTab = 'base'; sfx.click(); }, seasonTab ? 'gray' : 'gold', 17);
  btn(c, 884, 80, 96, 40, '限定', () => { game.skinTab = 'season'; sfx.click(); }, seasonTab ? 'gold' : 'gray', 17);
  const list = seasonTab ? [...SEASON_SKINS, ...SKINS.filter(s => s.limited)] : SKINS.filter(s => !s.season && !s.limited);
  list.forEach((s, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const x = 241 + col * 162, y = 132 + row * 240, w = 150, h = 228;
    const owned = save.skins.includes(s.id), using = save.skin === s.id;
    const isCur = s.season && s.id === seasonSkin().id;
    c.fillStyle = s.season ? (isCur ? 'rgba(201,167,255,0.2)' : 'rgba(201,167,255,0.08)') : s.req ? 'rgba(127,227,255,0.1)' : s.price >= 100000 ? 'rgba(255,210,80,0.1)' : 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 16); c.fill();
    if (using) { c.strokeStyle = '#7dffb0'; c.lineWidth = 3; c.stroke(); }
    c.save(); rrect(c, x, y, w, h, 16); c.clip();
    drawBulletShape(c, x + 28, y + 34 + Math.sin(game.time * 3 + i) * 5, -Math.PI / 2, skinCol(3, s), s.bullet, 1, s.id);
    c.save(); c.translate(x + w / 2 + 8, y + 100); c.scale(0.8, 0.8);
    drawTurret(c, 0, 0, -Math.PI / 2 + Math.sin(game.time * 1.5 + i) * 0.4, 3, s, 0, null);
    c.restore();
    c.restore();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, s.name, x + w / 2, y + 150, 17, '#fff', '#0a2540', 700);
    c.font = `500 12px ${FONT}`; c.fillStyle = s.req && !owned ? '#7fe3ff' : s.season ? '#c9a7ff' : '#9cc8e8';
    c.fillText(s.limited && !owned ? '七日启航第 7 天奖励' : s.req && !owned ? s.req.text : s.season && !owned ? (isCur ? `本赛季 ${SEASON_TIERS} 级奖励` : '以后的赛季轮换') : s.desc, x + w / 2, y + 170);
    const bx = x + 20, by = y + 182, bw = 110, bh = 38;
    if (owned) { // 星级（右上角）+ 使用 / 升星两个按钮
      const st = skinStar(s.id);
      c.textAlign = 'right'; c.font = `700 14px ${FONT}`;
      for (let k = 0; k < SKIN_STAR_MAX; k++) { c.fillStyle = k < st ? '#ffd84a' : 'rgba(255,255,255,0.25)'; c.fillText('★', x + w - 8 - (SKIN_STAR_MAX - 1 - k) * 14, y + 16); }
      c.textAlign = 'center';
      btn(c, x + 8, by, 62, bh, using ? '使用中' : '使用', using ? null : () => buySkin(s), using ? 'gray' : 'blue', 15);
      if (st >= SKIN_STAR_MAX) btn(c, x + 74, by, 68, bh, '满星', null, 'gray', 15);
      else { const sc = starCost(s, st); btn(c, x + 74, by, 68, bh, `★${fmtNum(sc)}`, () => upSkinStar(s), save.coins >= sc ? 'gold' : 'gray', 14); }
    }
    else if (s.limited) btn(c, bx, by, bw, bh, '七日启航', () => buySkin(s), 'gray', 16);
    else if (s.season) btn(c, bx, by, bw, bh, isCur ? `${Math.min(seasonTier(), SEASON_TIERS)}/${SEASON_TIERS} 级` : '未开放', () => buySkin(s), 'gray', 16);
    else if (s.req) {
      const v = statVal(s.req.stat), ok = v >= s.req.goal;
      btn(c, bx, by, bw, bh, ok ? '领取' : `${Math.min(v, s.req.goal)}/${s.req.goal}`, () => buySkin(s), ok ? 'gold' : 'gray', 16);
    } else btn(c, bx, by, bw, bh, fmtNum(s.price), () => buySkin(s), save.coins >= s.price ? 'gold' : 'gray', 17);
  });
  c.textAlign = 'center'; c.font = `500 15px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText(seasonTab ? `赛季皮肤 4 款轮换，每期通行证 ${SEASON_TIERS} 级奖励一款；启航炮是七日启航奖励；拿到都永久拥有`
    : '皮肤只改变外观，不影响威力；最后 3 款买不到，只能靠深海挑战和鱼种精通解锁', W / 2, seasonTab ? 410 : 622);
  c.fillStyle = '#ffcf7a';
  c.fillText(`金币升星（只改外观）：${SKIN_STAR_FX.map((t, i) => `★${i + 1} ${t}`).join('  ')}`, W / 2, seasonTab ? 436 : 644);
}
// 称号：3 × 3，买下后随时切换
function drawTitlePanel(c) {
  panelFrame(c, '称号');
  TITLES.forEach((t, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 250 + col * 264, y = 140 + row * 150, w = 252, h = 138;
    const owned = save.titles.includes(t.id), using = save.title === t.id;
    c.fillStyle = t.glow ? 'rgba(255,210,80,0.12)' : 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 16); c.fill();
    if (using) { c.strokeStyle = '#7dffb0'; c.lineWidth = 3; c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (t.glow) { // 顶级称号：后面一团会呼吸的金光
      const p = 0.5 + 0.5 * Math.sin(game.time * 3), gg = c.createRadialGradient(x + w / 2, y + 46, 4, x + w / 2, y + 46, 110);
      gg.addColorStop(0, `rgba(255,220,100,${0.25 + 0.2 * p})`); gg.addColorStop(1, 'rgba(255,220,100,0)');
      c.fillStyle = gg; c.fillRect(x, y, w, h);
    }
    outlinedText(c, t.name, x + w / 2, y + 46, 32, owned ? titleCol(t) : 'rgba(200,215,230,0.55)', '#0a2540', 900);
    c.font = `500 13px ${FONT}`; c.fillStyle = '#9cc8e8';
    c.fillText(t.price ? `价格 ${fmtNum(t.price)} 金币` : '初始称号', x + w / 2, y + 82);
    const bx = x + w / 2 - 70, by = y + 94;
    if (using) btn(c, bx, by, 140, 36, '使用中', null, 'gray', 16);
    else if (owned) btn(c, bx, by, 140, 36, '使用', () => buyTitle(t), 'blue', 17);
    else btn(c, bx, by, 140, 36, `购买 ${fmtNum(t.price)}`, () => buyTitle(t), save.coins >= t.price ? 'gold' : 'gray', 16);
  });
  c.textAlign = 'center'; c.font = `500 15px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('称号显示在等级旁边和主页上，只是展示，不影响数值；买下后可以随时切换', W / 2, 612);
}
const fmtNum = n => (n >= 1e8 ? `${+(n / 1e8).toFixed(n % 1e8 ? 1 : 0)}亿` : n >= 10000 ? `${+(n / 10000).toFixed(n % 10000 ? 1 : 0)}万` : String(n));
function claimAch(a) {
  if (!achReady(a)) return;
  save.ach[a.id] = true; save.coins += a.reward;
  sfx.big(); toast(`成就奖励 +${a.reward} 金币`); persist();
}
function drawAreaPanel(c) {
  panelFrame(c, '选择海域');
  AREAS.forEach((A, i) => {
    const n = AREAS.length, w = Math.min(190, Math.floor(812 / n) - 8), x = W / 2 - (n * (w + 8) - 8) / 2 + i * (w + 8), y = 150, h = 440, tw = w - 24;
    const locked = save.level < A.unlock, here = save.area === A.id;
    c.fillStyle = 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 18); c.fill();
    if (here) { c.strokeStyle = '#7dffb0'; c.lineWidth = 3; c.stroke(); }
    // 缩略图
    c.save(); rrect(c, x + 12, y + 12, tw, 150, 12); c.clip();
    const g = c.createLinearGradient(0, y + 12, 0, y + 162);
    g.addColorStop(0, A.grad[0]); g.addColorStop(0.6, A.grad[1]); g.addColorStop(1, A.grad[2]);
    c.fillStyle = g; c.fillRect(x + 12, y + 12, tw, 150);
    c.fillStyle = A.sand[0]; c.fillRect(x + 12, y + 142, tw, 20);
    drawIcon(c, byId(A.boss), x + w / 2 + 4, y + 82, tw - 22, 100);
    if (locked) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x + 12, y + 12, tw, 150); }
    c.restore();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (locked) outlinedText(c, '🔒', x + w / 2, y + 88, 40, '#fff');
    outlinedText(c, A.name, x + w / 2, y + 194, 24, '#fff', '#0a2540', 900);
    c.font = `500 13px ${FONT}`; c.fillStyle = '#9cc8e8';
    c.fillText(A.desc, x + w / 2, y + 230);
    const boss = byId(A.boss);
    outlinedText(c, `Boss ${boss.name} ×${boss.mult}`, x + w / 2, y + 264, 15, '#ffd84a', '#0a2540', 700);
    if (locked) {
      c.font = `500 14px ${FONT}`; c.fillStyle = '#ff9a9a';
      c.fillText(`需要 Lv.${A.unlock}`, x + w / 2, y + 298);
    } else { // 深度选择：◀ 深度 3/5 ▶
      const v = deepOf(A.id), cur = clamp(v.cur | 0, 1, v.max);
      const pick = d => {
        if (d < 1 || d > v.max) return;
        if (here) setDepth(d); else v.cur = d;
        sfx.click();
      };
      btn(c, x + 8, y + 284, 36, 34, '◀', cur > 1 ? () => pick(cur - 1) : null, cur > 1 ? 'blue' : 'gray', 16);
      btn(c, x + w - 44, y + 284, 36, 34, '▶', cur < v.max ? () => pick(cur + 1) : null, cur < v.max ? 'blue' : 'gray', 16);
      c.textAlign = 'center';
      outlinedText(c, `深度 ${cur}`, x + w / 2, y + 301, 19, cur > 1 ? '#7fe3ff' : '#fff', '#0a2540', 800);
      c.font = `500 12px ${FONT}`; c.fillStyle = '#9cc8e8';
      c.fillText(`最深 ${v.max} · 血×${hpK(cur).toFixed(2)} 奖×${rwK(cur).toFixed(2)}`, x + w / 2, y + 334);
      c.fillStyle = '#ffcf7a';
      c.fillText(`深度 ${v.max} 首通 +${fmtNum(depthClearReward(A.id, v.max))}`, x + w / 2, y + 354);
    }
    const by = y + 374;
    if (here) btn(c, x + 10, by, w - 20, 52, '当前海域', null, 'gray', 19);
    else if (locked) btn(c, x + 10, by, w - 20, 52, `Lv.${A.unlock} 解锁`, null, 'gray', 19);
    else btn(c, x + 10, by, w - 20, 52, '前往', () => { setArea(A.id); closePanel(); }, 'green', 23);
  });
  c.textAlign = 'center'; c.font = `500 16px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('深海挑战：越深鱼越硬、奖励越高；打败最深一层的 Boss 解锁下一层（强化“威力”更容易下潜）', W / 2, 620);
}
function drawAchPanel(c) {
  panelFrame(c, '成就');
  const done = ACHS.filter(a => save.ach[a.id]).length;
  c.textAlign = 'right'; c.font = `600 16px ${FONT}`; c.fillStyle = '#c9a7ff';
  c.fillText(`已领取 ${done}/${ACHS.length}`, 990, 104);
  ACHS.forEach((a, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 244 + col * 400, y = 130 + row * 44, w = 388, h = 40;
    const v = statVal(a.stat), claimed = !!save.ach[a.id], ready = achReady(a);
    c.fillStyle = ready ? 'rgba(201,167,255,0.18)' : 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 12); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'middle';
    outlinedText(c, a.name, x + 14, y + 13, 15, claimed ? '#8fa' : '#fff', '#0a2540', 800);
    c.font = `500 12px ${FONT}`; c.fillStyle = '#9cc8e8'; c.fillText(a.desc, x + 14, y + 30);
    outlinedText(c, `+${fmtNum(a.reward)}`, x + 186, y + 13, 14, '#ffe066', '#0a2540', 800);
    c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, x + 186, y + 26, 100, 7, 3.5); c.fill();
    c.fillStyle = '#c9a7ff'; rrect(c, x + 186, y + 26, Math.max(7, 100 * Math.min(1, v / a.goal)), 7, 3.5); c.fill();
    if (ready) btn(c, x + 298, y + 4, 80, 32, '领取', () => claimAch(a), 'gold', 16);
    else if (claimed) btn(c, x + 298, y + 4, 80, 32, '✔', null, 'gray', 17);
    else {
      c.textAlign = 'center'; c.font = `600 12px ${FONT}`; c.fillStyle = '#cfe8ff';
      c.fillText(`${fmtNum(Math.min(v, a.goal))}/${fmtNum(a.goal)}`, x + 338, y + 20);
    }
  });
}
function drawUpgradePanel(c) {
  panelFrame(c, '炮台强化');
  UPGRADES.forEach((u, i) => {
    const x = 260, y = 140 + i * 136, w = 760, h = 118, lv = upLv(u.id), maxed = lv >= u.max;
    const cost = maxed ? 0 : upCost(u, lv), can = !maxed && save.coins >= cost;
    c.fillStyle = can ? 'rgba(255,210,80,0.1)' : 'rgba(255,255,255,0.07)'; rrect(c, x, y, w, h, 16); c.fill();
    // 图标
    c.fillStyle = 'rgba(4,24,48,0.8)'; c.beginPath(); c.arc(x + 58, y + h / 2, 38, 0, TAU); c.fill();
    c.strokeStyle = u.col; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, u.icon, x + 58, y + h / 2 + 1, 32, u.col);
    c.textAlign = 'left';
    outlinedText(c, `${u.name}  Lv.${lv}/${u.max}`, x + 116, y + 28, 22, '#fff', '#0a2540', 800);
    c.font = `500 14px ${FONT}`; c.fillStyle = '#9cc8e8'; c.fillText(u.desc, x + 116, y + 56);
    // 等级格子
    const cw = Math.min(22, 400 / u.max);
    for (let k = 0; k < u.max; k++) {
      c.fillStyle = k < lv ? u.col : 'rgba(0,0,0,0.4)';
      rrect(c, x + 116 + k * cw, y + 76, cw - 3, 12, 3); c.fill();
    }
    c.font = `600 14px ${FONT}`; c.fillStyle = '#7dffb0';
    c.fillText(maxed ? `当前 ${u.fmt(lv)}（已满级）` : `当前 ${lv ? u.fmt(lv) : '无加成'}  →  下一级 ${u.fmt(lv + 1)}`, x + 116, y + 104);
    if (maxed) btn(c, x + 600, y + 31, 140, 56, '已满级', null, 'gray', 20);
    else btn(c, x + 600, y + 31, 140, 56, fmtNum(cost), () => buyUp(u), can ? 'gold' : 'gray', 22);
  });
  c.textAlign = 'center'; c.font = `500 17px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('强化永久生效，价格逐级上涨；配合“选择海域”里的深海挑战，越强越能往深处打', W / 2, 612);
}
function drawSeasonPanel(c) {
  const sk = seasonSkin(), n = seasonIdx() + 1;
  panelFrame(c, `第 ${n} 赛季 · ${sk.name.replace('炮', '')}`);
  const tier = Math.min(SEASON_TIERS, seasonTier()), pts = save.season.pts;
  c.textAlign = 'right'; c.font = `600 16px ${FONT}`; c.fillStyle = '#c9a7ff';
  c.fillText(`剩余 ${seasonDaysLeft()} 天`, 990, 104);
  // 等级与进度
  c.textAlign = 'left';
  outlinedText(c, `赛季等级 ${tier}/${SEASON_TIERS}`, 252, 150, 22, '#fff', '#0a2540', 800);
  const into = tier >= SEASON_TIERS ? SEASON_TIER_PTS : pts - tier * SEASON_TIER_PTS;
  c.fillStyle = 'rgba(0,0,0,0.45)'; rrect(c, 470, 141, 380, 18, 9); c.fill();
  c.fillStyle = '#c9a7ff'; rrect(c, 470, 141, Math.max(18, 380 * into / SEASON_TIER_PTS), 18, 9); c.fill();
  c.textAlign = 'center';
  outlinedText(c, tier >= SEASON_TIERS ? '已满级' : `${into} / ${SEASON_TIER_PTS} 积分`, 660, 151, 13, '#fff', '#0a2540', 700);
  if (seasonReady()) btn(c, 870, 128, 140, 44, '全部领取', () => { for (let t = 1; t <= SEASON_TIERS; t++) claimTier(t); }, 'gold', 19);
  // 30 格奖励：3 行 × 10
  for (let t = 1; t <= SEASON_TIERS; t++) {
    const i = t - 1, col = i % 10, row = Math.floor(i / 10);
    const x = 250 + col * 79, y = 186 + row * 128, w = 74, h = 118;
    const r = seasonReward(t), got = save.season.claimed.includes(t), ready = tierReady(t), locked = t > seasonTier();
    c.fillStyle = r.kind !== 'coins' ? 'rgba(201,167,255,0.18)' : 'rgba(255,255,255,0.07)';
    rrect(c, x, y, w, h, 12); c.fill();
    if (ready) { c.strokeStyle = '#ffd84a'; c.lineWidth = 2.5 + Math.sin(game.time * 6); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    outlinedText(c, String(t), x + w / 2, y + 14, 14, locked ? '#8fa6bb' : '#fff', '#0a2540', 800);
    if (r.kind === 'coins') {
      drawCoin(c, x + w / 2, y + 52, 15, game.time * 2 + t);
      outlinedText(c, fmtNum(r.amt), x + w / 2, y + 86, 14, '#ffe066', '#0a2540', 800);
    } else if (r.kind === 'power') {
      outlinedText(c, '⚔', x + w / 2, y + 52, 28, '#ff8a5a');
      outlinedText(c, '威力+1', x + w / 2, y + 86, 13, '#ffb08a', '#0a2540', 800);
    } else {
      c.save(); c.translate(x + w / 2, y + 66); c.scale(0.45, 0.45);
      drawTurret(c, 0, 0, -Math.PI / 2 + Math.sin(game.time * 1.5) * 0.3, 3, sk, 0, null);
      c.restore();
      outlinedText(c, sk.name, x + w / 2, y + 98, 12, '#e3d2ff', '#0a2540', 800);
    }
    if (ready) addBtn(x, y, w, h, () => claimTier(t));
    if (got) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; rrect(c, x, y, w, h, 12); c.fill();
      outlinedText(c, '✔', x + w / 2, y + h / 2, 34, '#7dffb0');
    } else if (locked) { c.fillStyle = 'rgba(0,0,0,0.28)'; rrect(c, x, y, w, h, 12); c.fill(); }
  }
  c.textAlign = 'center'; c.font = `500 16px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText(`免费通行证：每日任务 +${SEASON_PTS.day}、每周任务 +${SEASON_PTS.week}、每打败一个 Boss +${SEASON_PTS.boss} 积分；换季后积分清零`, W / 2, 586);
  c.fillText(`第 ${SEASON_TIERS} 级送赛季限定皮肤，第 10 / 20 级送威力强化`, W / 2, 614);
}
function drawAdPanel(c) {
  const a = game.ad;
  if (!a) { game.panel = null; return; }
  c.fillStyle = 'rgba(0,0,0,0.88)'; c.fillRect(0, 0, W, H);
  addBtn(0, 0, W, H, () => {});
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (a.sdk) { // 真实广告由 SDK 全屏播放，这里只是垫底；10 秒后还没回调就给一个关闭按钮
    outlinedText(c, '广告加载中…', W / 2, H / 2 - 20, 30, '#fff');
    if (game.time - a.start > 10) btn(c, W / 2 - 80, H / 2 + 40, 160, 50, '关闭', () => finishAd(false, '广告加载失败，请稍后再试'), 'gray', 20);
    return;
  }
  const left = Math.max(0, a.end - game.time);
  c.fillStyle = 'rgba(20,40,70,0.95)'; rrect(c, W / 2 - 300, H / 2 - 150, 600, 300, 20); c.fill();
  c.strokeStyle = '#7fc8ff'; c.lineWidth = 2; c.stroke();
  outlinedText(c, '测试广告', W / 2, H / 2 - 100, 30, '#fff');
  c.beginPath(); c.arc(W / 2, H / 2 - 10, 46, 0, TAU); c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 8; c.stroke();
  c.beginPath(); c.arc(W / 2, H / 2 - 10, 46, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - left / 3)); c.strokeStyle = '#7dffb0'; c.stroke();
  outlinedText(c, String(Math.ceil(left)), W / 2, H / 2 - 9, 36, '#fff');
  c.font = `500 15px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText('还没接入广告 SDK，这里用 3 秒倒计时代替真实的激励视频', W / 2, H / 2 + 70);
  btn(c, W / 2 + 200, H / 2 - 140, 90, 36, '跳过', () => finishAd(false), 'gray', 16);
}
function drawAgePanel(c) {
  panelFrame(c, `适龄提示 ${AGE_RATING.label}`);
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `500 20px ${FONT}`; c.fillStyle = '#dff3ff';
  AGE_RATING.text.forEach((s, i) => c.fillText(s, 290, 180 + i * 46));
  c.textAlign = 'center'; c.font = `600 18px ${FONT}`; c.fillStyle = '#ffd84a';
  c.fillText('健康游戏忠告', W / 2, 480);
  c.font = `500 16px ${FONT}`; c.fillStyle = '#9cc8e8';
  c.fillText(HEALTH_TIPS.slice(0, 2).join('  '), W / 2, 516);
  c.fillText(HEALTH_TIPS.slice(2).join('  '), W / 2, 544);
}
function drawAgeBadge(c, x, y, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = AGE_RATING.col; rrect(c, 0, 0, 64, 76, 10); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 28px ${FONT}`; c.fillStyle = '#fff'; c.fillText(AGE_RATING.label, 32, 30);
  c.font = `700 12px ${FONT}`; c.fillText('适龄提示', 32, 60);
  c.restore();
}
function drawSplash(c) {
  c.fillStyle = 'rgba(2,16,34,0.82)'; c.fillRect(0, 0, W, H);
  drawAgeBadge(c, 40, 30);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 84px ${FONT}`;
  const g = c.createLinearGradient(0, 170, 0, 250);
  g.addColorStop(0, '#fff6c2'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#ff9a1f');
  c.lineJoin = 'round'; c.lineWidth = 12; c.strokeStyle = '#0b2f5a';
  c.strokeText('深海炮台', W / 2, 220); c.fillStyle = g; c.fillText('深海炮台', W / 2, 220);
  outlinedText(c, '健康游戏忠告', W / 2, 360, 26, '#ffd84a', '#0a2540', 800);
  c.font = `500 20px ${FONT}`; c.fillStyle = '#dff3ff';
  c.fillText(HEALTH_TIPS.slice(0, 2).join('    '), W / 2, 410);
  c.fillText(HEALTH_TIPS.slice(2).join('    '), W / 2, 446);
  c.font = `500 15px ${FONT}`; c.fillStyle = '#7fa6c8';
  c.fillText('本游戏没有任何充值，游戏内金币不能兑换现金或实物', W / 2, 560);
  if (game.splashT > 0.8) { c.globalAlpha = 0.5 + 0.4 * Math.sin(game.time * 4); c.fillText('点击屏幕继续', W / 2, 640); c.globalAlpha = 1; }
}
function drawPanel(c) {
  if (game.panel === 'ad') drawAdPanel(c);
  else if (game.panel === 'age') drawAgePanel(c);
  else if (game.panel === 'season') drawSeasonPanel(c);
  else if (game.panel === 'up') drawUpgradePanel(c);
  else if (game.panel === 'areas') drawAreaPanel(c);
  else if (game.panel === 'achs') drawAchPanel(c);
  else if (game.panel === 'sign') drawSignPanel(c);
  else if (game.panel === 'missions') drawMissionPanel(c);
  else if (game.panel === 'skins') drawSkinPanel(c);
  else if (game.panel === 'titles') drawTitlePanel(c);
  else if (game.panel === 'journey') drawJourneyPanel(c);
  else if (game.panel === 'offline') drawOfflinePanel(c);
  else if (game.panel === 'aqua') drawAquaPanel(c);
}


function render() {
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#021428'; c.fillRect(0, 0, cvs.width, cvs.height);
  c.setTransform(dpr * scale, 0, 0, dpr * scale, offX * dpr, offY * dpr);
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
  hitBtns = [];
  if (game.shake > 0) c.translate(rand(-1, 1) * game.shake * 18, rand(-1, 1) * game.shake * 18);

  c.drawImage(bg, 0, 0, W, H);
  // 越深越暗
  const dk = Math.min(0.4, (curDepth() - 1) * 0.035);
  if (dk > 0) { c.fillStyle = `rgba(0,6,22,${dk})`; c.fillRect(0, 0, W, H); }
  // 光柱
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = 120 + i * 260 + Math.sin(game.time * 0.3 + i) * 40;
    const al = (0.05 + 0.035 * Math.sin(game.time * 0.7 + i * 1.7)) * curArea().rayA;
    const g = c.createLinearGradient(0, 0, 0, 560);
    g.addColorStop(0, `rgba(200,240,255,${al})`); g.addColorStop(1, 'rgba(200,240,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(x - 30, 0); c.lineTo(x + 40, 0); c.lineTo(x + 160, 560); c.lineTo(x - 20, 560); c.closePath(); c.fill();
  }
  c.restore();
  drawCaustics(c);
  drawSurface(c);
  // 水草（用了外部背景图时不画）
  c.lineCap = 'round';
  if (!ART['bg_' + curArea().id]) for (const s of weeds) {
    c.strokeStyle = curArea().weed[s.ci]; c.lineWidth = s.w; c.beginPath();
    c.moveTo(s.x, 670);
    for (let i = 1; i <= s.seg; i++) {
      const k = i / s.seg;
      c.lineTo(s.x + Math.sin(game.time * 1.3 + s.ph + i * 0.6) * k * 16, 670 - k * s.h);
    }
    c.stroke();
  }
  // 气泡
  if (curArea().glow) { // 深渊：发光浮游生物
    c.fillStyle = 'rgba(120,255,230,0.55)';
    for (const b of bubbles) { c.globalAlpha = 0.4 + 0.4 * Math.sin(game.time * 3 + b.ph); c.beginPath(); c.arc(b.x, b.y, b.r * 0.5, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
  } else if (curArea().ember) { // 熔岩：上升的火星
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const b of bubbles) {
      c.globalAlpha = 0.35 + 0.35 * Math.sin(game.time * 5 + b.ph);
      c.fillStyle = b.r > 4 ? '#ff7a2a' : '#ffc060';
      c.beginPath(); c.arc(b.x, b.y, b.r * 0.45, 0, TAU); c.fill();
    }
    c.restore();
  } else {
    c.strokeStyle = 'rgba(220,245,255,0.5)'; c.lineWidth = 1.2;
    for (const b of bubbles) { c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.stroke(); }
  }

  drawSnow(c);
  drawFishShadows(c);
  // 鱼（大的先画，小鱼在上层）
  const sorted = fishes.slice().sort((p, q) => q.t.len - p.t.len);
  for (const f of sorted) drawFish(c, f);
  // 血条 / Boss 名
  for (const f of fishes) {
    if (f.dead || !f.visible || f.maxHp < 9) continue;
    const y = f.y - Math.max(f.t.ha, f.t.hb) * 0.75 - 16;
    if (f.t.boss) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const dl = f.depth > 1 ? `  深度${f.depth}` : '';
      outlinedText(c, `${f.t.name} ×${f.t.mult}${dl}${f.rage ? '  狂暴!' : ''}`, f.x, y - 16, 18, f.rage ? '#ff6a5a' : '#ffd84a');
    }
    if (f.hp < f.maxHp || f.t.boss) {
      const w = Math.min(120, f.t.len * 0.6), k = Math.max(0, f.hp / f.maxHp), lag = Math.max(k, f.hpLag / f.maxHp);
      c.fillStyle = 'rgba(0,0,0,0.55)'; rrect(c, f.x - w / 2, y - 4, w, 8, 4); c.fill();
      if (lag > k + 0.005) { c.fillStyle = '#fff4d0'; rrect(c, f.x - w / 2, y - 4, Math.max(6, w * lag), 8, 4); c.fill(); }
      c.fillStyle = k > 0.4 ? '#7dffb0' : '#ff6f6f';
      rrect(c, f.x - w / 2, y - 4, Math.max(6, w * k), 8, 4); c.fill();
    }
  }
  if (game.state !== 'menu') drawBountyMark(c);
  if (game.state !== 'menu') {
    for (const n of nets) drawNet(c, n);
    for (const b of bullets) drawBullet(c, b);
    drawEffects(c);
    drawInk(c);
    drawLock(c);
    if (game.laserArm && game.state === 'play') { // 能量炮瞄准预览
      const a = aimTo(game.aimX, game.aimY), dx = Math.cos(a), dy = Math.sin(a);
      c.save();
      c.setLineDash([24, 14]); c.lineDashOffset = -game.time * 120; c.lineCap = 'round';
      const ml = muzzleLen();
      c.beginPath(); c.moveTo(PIV.x + dx * ml, PIV.y + dy * ml); c.lineTo(PIV.x + dx * 1500, PIV.y + dy * 1500);
      c.strokeStyle = `rgba(255,200,40,${0.55 + 0.25 * Math.sin(game.time * 10)})`; c.lineWidth = 9; c.stroke();
      c.strokeStyle = 'rgba(255,255,235,0.9)'; c.lineWidth = 3; c.stroke();
      c.restore();
    }
  }
  // 冰冻滤镜
  if (game.freezeT > 0 && game.state !== 'menu') {
    const a = Math.min(1, game.freezeT / 0.5);
    c.fillStyle = `rgba(150,215,255,${0.14 * a})`; c.fillRect(0, 0, W, H);
    c.strokeStyle = `rgba(230,250,255,${0.5 * a})`; c.lineWidth = 14; c.strokeRect(0, 0, W, H);
  }
  // 时光减速滤镜
  if (game.slowFishT > 0 && game.state !== 'menu') {
    const a = Math.min(1, game.slowFishT / 0.5, (SLOW_DUR - game.slowFishT) / 0.3);
    c.fillStyle = `rgba(170,130,255,${0.09 * a})`; c.fillRect(0, 0, W, H);
    c.strokeStyle = `rgba(200,170,255,${0.4 * a})`; c.lineWidth = 10; c.strokeRect(0, 0, W, H);
  }
  // 狂热滤镜：屏幕边缘脉动的橙红色
  if (game.frenzyT > 0 && game.state !== 'menu') {
    const a = Math.min(1, game.frenzyT / 0.6, (FRENZY_DUR - game.frenzyT) / 0.3);
    c.strokeStyle = `rgba(255,120,50,${(0.4 + 0.25 * Math.sin(game.time * 12)) * a})`; c.lineWidth = 16; c.strokeRect(0, 0, W, H);
  }
  // 黄金时刻滤镜
  if (game.goldT > 0 && game.state !== 'menu') {
    const a = Math.min(1, game.goldT / 0.6, (GOLD_DUR - game.goldT) / 0.4);
    c.fillStyle = `rgba(255,200,60,${0.07 * a})`; c.fillRect(0, 0, W, H);
    c.strokeStyle = `rgba(255,210,80,${(0.45 + 0.25 * Math.sin(game.time * 6)) * a})`; c.lineWidth = 12; c.strokeRect(0, 0, W, H);
  }

  c.drawImage(vig, 0, 0, W, H);
  if (game.state === 'splash') { drawSplash(c); c.restore(); return; }
  if (game.state === 'menu') { hudText = 9 / scale > 14 ? Math.min(18, 9 / scale) : 0; drawMenu(c); hudText = 0; drawPanel(c); drawToast(c); c.restore(); return; }

  // 金币飞行
  for (const k of coins) {
    let x, y;
    if (k.t < 0 && k.ox != null) { // 喷泉金币：先从鱼身上弹出去，再停一下
      const q = easeOut(clamp((k.t - k.t0) / 0.32, 0, 1));
      x = k.ox + (k.sx - k.ox) * q; y = k.oy + (k.sy - k.oy) * q - Math.sin(q * Math.PI) * 50;
    } else if (k.t < 0) { x = k.sx; y = k.sy - Math.sin(Math.min(1, (k.t + 0.6) / 0.6) * Math.PI) * 14; }
    else {
      const u = k.t / k.dur, e = u * u * (3 - 2 * u), v = 1 - e;
      const cx = k.sx + (COIN_HUD.x - k.sx) * 0.3, cy = Math.min(k.sy, COIN_HUD.y) - 140;
      x = v * v * k.sx + 2 * v * e * cx + e * e * COIN_HUD.x;
      y = v * v * k.sy + 2 * v * e * cy + e * e * COIN_HUD.y;
    }
    drawCoin(c, x, y, 11, k.spin);
  }
  for (const t of texts) {
    c.save(); c.globalAlpha = Math.max(0, 1 - Math.max(0, t.t - 0.6) / 0.5);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const pop = 1 + Math.max(0, 0.15 - t.t) * 3; // 数字弹出时先放大
    outlinedText(c, t.s, t.x, t.y - t.t * 45, (t.sz || (t.big ? 38 : 24)) * pop, t.col || '#ffe066', '#6a3a00', 900);
    c.restore();
  }
  if (game.flash > 0) { c.fillStyle = `rgba(255,250,230,${game.flash * 0.55})`; c.fillRect(0, 0, W, H); }
  drawCannon(c);
  hudText = HUD_MIN_CSS / scale > 14 ? Math.min(22, HUD_MIN_CSS / scale) : 0; // 桌面上字本来就够大，不放大
  drawHUD(c);
  hudText = 0;
  if (game.bigWin) drawBigWin(c); else if (game.callout) drawCallout(c); else drawBanner(c);
  if (game.state === 'play') { drawTip(c); drawBossAd(c); }
  if (game.state === 'paused' && !(game.panel && game.panelFrom === 'play')) drawPause(c);
  drawPanel(c);
  drawToast(c);
  c.restore();
}

/* ---------------- 启动 ---------------- */
for (let i = 0; i < 12; i++) spawnRandom({ u: rand(0.1, 0.7) });
checkDaily();
ACHS.forEach(a => { if (achReady(a)) game.achNotified.add(a.id); }); // 老存档已达成的不重复弹横幅
if (canSign()) { game.panel = 'sign'; game.panelFrom = 'menu'; } // 每天第一次打开自动弹签到
let last = performance.now();
// 自动画质：游戏中每 3 秒测一次帧率，连续两次低于 40 帧就降一档（玩家手动选过画质后不再自动调整）
const perf = { acc: 0, n: 0, slow: 0 };
function setGfx(lv, manual) {
  gfxLevel = save.gfx = clamp(lv, 0, 2);
  if (manual) save.gfxManual = true;
  resize(); persist();
}
function perfTick(raw) {
  if (game.state !== 'play' || document.hidden || save.gfxManual || gfxLevel >= 2 || raw > 0.5) { perf.acc = perf.n = 0; return; }
  perf.acc += raw; perf.n++;
  if (perf.acc < 3) return;
  const fps = perf.n / perf.acc; perf.acc = perf.n = 0;
  if (fps >= 40) { perf.slow = 0; return; }
  if (++perf.slow >= 2) {
    perf.slow = 0;
    // 屏幕本来就是 1 倍像素密度时，中档没有区别，直接降到低档
    setGfx((window.devicePixelRatio || 1) <= 1 ? 2 : gfxLevel + 1, false);
  }
}
function frame(now) {
  const raw = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  perfTick(raw);
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 调试用（浏览器控制台）：__game.save.coins = 99999
window.__game = {
  game, save, fishes: () => fishes, bullets: () => bullets, startTide, spawnBoss,
  step: (sec) => { for (let i = 0; i < sec * 60; i++) update(1 / 60); render(); },
  spawnAt: (id, x, y, king = false) => spawnFish(byId(id), straight(x - 400, y, x + 400), { u: 0.5, speed: 1, king }),
  hit: (f, n = 1) => damage(f, BETS[save.betIdx], n),
  buySkin: id => buySkin(SKINS.find(s => s.id === id)),
  setArea, fireLaser, useFreeze, useLock, dbg, startGolden,
  showAd, adLeft, adFreeCoins, adRelief, adBossDouble, tutDone, setGfx, openPanel, startGame,
  useHorn, hornCost, claimOnline, onlineState, computeOffline, claimJourney, claimJourneyBonus, journeyDay, nextGoal, upSkinStar: id => upSkinStar(SKINS.find(s => s.id === id)), buyTitle: id => buyTitle(TITLES.find(t => t.id === id)),
  claimAll: () => {
    save.missions.forEach(claimMission); save.weekly.forEach(claimMission); ACHS.forEach(claimAch);
    for (let t = 1; t <= SEASON_TIERS; t++) claimTier(t);
  },
  checkDaily, seasonTier, seasonSkin,
  assets: () => ({ art: Object.keys(ART), audio: Object.keys(AUDIO), pending: Object.keys(AUDIO_RAW), actx: actx && actx.state, info: AUDIO_INFO }),
  sfx, music,
  playSample,
  // 长线系统
  UPGRADES, upLv, upCost, buyUp: id => buyUp(UPGRADES.find(u => u.id === id)), setDepth, deepOf, curDepth, hpK, rwK,
  statVal, starsOf,
};
})();
