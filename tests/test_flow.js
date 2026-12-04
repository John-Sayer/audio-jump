/**
 * 网页版流程自动测试：用假时钟跑完整个五关，检查每一关的音数、
 * 目标时长、计分，以及能不能走到「全部通关」。
 *
 * 用法：node tests/test_flow.js
 * 不是交付物，只是验证脚本。
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(ROOT + '/web/index.html', 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function run(search, plan) {
  let clock = 0;
  let seq = 0;
  const timers = [];
  const notes = [];

  function later(fn, ms) {
    timers.push({ t: clock + (ms || 0), id: ++seq, fn });
    return seq;
  }
  function advance(ms) {
    const end = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.t - b.t || a.id - b.id);
      if (!timers.length || timers[0].t > end) break;
      const job = timers.shift();
      clock = job.t;
      job.fn();
    }
    clock = end;
  }

  class Param {
    setValueAtTime(v) { this.v = v; }
    linearRampToValueAtTime(v) { this.v = v; }
    exponentialRampToValueAtTime(v) { this.v = v; }
  }
  class Osc {
    constructor() { this.type = 'sine'; this.frequency = new Param(); }
    connect() {}
    start(t) { this.t0 = t; }
    stop(t) { notes.push({ start: this.t0, stop: t, freq: this.frequency.v, dur: +(t - this.t0).toFixed(3) }); }
  }
  class Gain {
    constructor() { this.gain = new Param(); }
    connect() {}
  }
  class FakeCtx {
    constructor() { this.state = 'running'; this.destination = {}; }
    get currentTime() { return clock / 1000; }
    resume() {}
    createOscillator() { return new Osc(); }
    createGain() { return new Gain(); }
  }
  class FakeAudio {
    constructor(src) {
      this.src = src; this.preload = ''; this.volume = 1;
      this.currentTime = 0; this.onended = null; this.onerror = null;
    }
    play() {
      const cb = this.onended;
      if (cb) { this.onended = null; later(cb, 0); }
      return Promise.resolve();
    }
    pause() {}
  }

  const listeners = {};
  const ctxStub = new Proxy({}, {
    get(t, k) { if (!(k in t)) t[k] = () => {}; return t[k]; },
    set(t, k, v) { t[k] = v; return true; },
  });
  const canvas = {
    width: 0, height: 0,
    getContext() { return ctxStub; },
    addEventListener(n, fn) { listeners[n] = fn; },
  };

  const sandbox = {
    console,
    setTimeout: later,
    clearTimeout() {},
    setInterval() { return 0; },
    clearInterval() {},
    requestAnimationFrame() { return 0; },
    document: { getElementById() { return canvas; } },
    location: { search },
    navigator: {},
    performance: { now() { return clock; } },
    Audio: FakeAudio,
    Promise,
  };
  sandbox.window = sandbox;
  sandbox.window.innerWidth = 390;
  sandbox.window.innerHeight = 844;
  sandbox.window.devicePixelRatio = 2;
  sandbox.window.addEventListener = () => {};
  sandbox.window.AudioContext = FakeCtx;
  sandbox.window.webkitAudioContext = FakeCtx;

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const dbg = () => sandbox.window.__aj();
  const tap = (type) => listeners[type]({ cancelable: false, preventDefault() {} });

  tap('pointerdown');
  advance(1);

  const steps = [];
  let guard = 0;
  let lastNote = -1;

  while (guard++ < 20000) {
    const d = dbg();
    if (d.state === 'win' || d.state === 'over') break;
    if (d.state === 'listen') {
      if (d.level === 1 && d.noteIdx === 0) {
        // 教学关没有参考音？仍然有，这里正常按
      }
      const hold = plan ? plan(d) : d.targetSec;
      tap('pointerdown');
      advance(Math.round(hold * 1000));
      tap('pointerup');
      const after = dbg();
      steps.push({
        level: d.level, note: d.noteIdx + 1, target: +d.targetSec.toFixed(2),
        held: +hold.toFixed(2), lives: after.lives, score: after.score,
      });
      lastNote = d.noteIdx;
      continue;
    }
    advance(20);
  }

  const final = dbg();
  return { final, steps, notes, clock };
}

// ---------- 场景一：全部按对，走完五关 ----------
const r1 = run('?debug=1', null);
const perLevel = {};
r1.steps.forEach((s) => { perLevel[s.level] = (perLevel[s.level] || 0) + 1; });
console.log('场景一：全按对');
console.log('  最终状态:', r1.final.state, '关卡:', r1.final.level, '分数:', r1.final.score, '命:', r1.final.lives);
console.log('  每关音数:', JSON.stringify(perLevel));
console.log('  总音数:', r1.steps.length, '虚拟时长:', (r1.clock / 1000).toFixed(1) + 's');
console.log('  前 6 步:', JSON.stringify(r1.steps.slice(0, 6)));
console.log('  最后 3 步:', JSON.stringify(r1.steps.slice(-3)));

const ok =
  r1.final.state === 'win' &&
  r1.steps.length === 41 &&
  perLevel[1] === 1 && perLevel[2] === 4 && perLevel[3] === 8 &&
  perLevel[4] === 12 && perLevel[5] === 16 &&
  r1.final.score === 81;

// ---------- 场景二：第二关第一音按长 0.6 秒，扣命并重试 ----------
let seenTarget = -1;
const r2 = run('?debug=1&start=2', (d) => {
  if (d.level === 2 && d.noteIdx === 0 && seenTarget < 0) {
    seenTarget = d.targetSec;
    return d.targetSec + 0.6;      // 故意按长
  }
  return d.targetSec;
});
const failStep = r2.steps[0];
console.log('场景二：第二关先按长一次');
console.log('  第一次判定后命数:', failStep.lives, '（期望 2）');
console.log('  最终状态:', r2.final.state, '分数:', r2.final.score, '命:', r2.final.lives);
console.log('  总音数:', r2.steps.length, '（第二关起共 40 个音，加一次重试，期望 41）');

const ok2 = failStep.lives === 2 && r2.final.state === 'win' && r2.steps.length === 41;

console.log(ok && ok2 ? 'PASS' : 'FAIL');
process.exit(ok && ok2 ? 0 : 1);
