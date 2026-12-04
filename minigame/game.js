/**
 * 听声跳跃 —— 微信小游戏（单文件）
 *
 * v0.4.0 乐谱玩法：
 *   游戏按《小星星》的乐谱一个一个音地出题。每个音先完整响一遍，
 *   玩家按住屏幕，按一样长的时间再松手，就算弹对了。
 *   五关分别要弹 1 / 4 / 8 / 12 / 16 个音，全部弹完即通关。
 *
 * 音频：
 *   参考音、提示音、反馈音全部用 WebAudio 实时合成，时值就是题目本身。
 *   开场白、通关、失败提示用预录配音（audio/*.wav）。
 */

// ---------------- 画布 ----------------
const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
const W = info.windowWidth;
const H = info.windowHeight;
const DPR = info.pixelRatio || 1;

const canvas = wx.createCanvas();
canvas.width = W * DPR;
canvas.height = H * DPR;
const ctx = canvas.getContext('2d');
ctx.scale(DPR, DPR);

// 静音键不影响，也不打断别的音频
if (wx.setInnerAudioOption) {
  wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true });
}

// ---------------- 音频 ----------------
const actx = wx.createWebAudioContext();
try { actx.resume(); } catch (e) {}

// A4 = 440Hz 的标准音高表
const NOTE = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00,
  B5: 987.77, C6: 1046.50,
};

// ---------------- 乐谱 ----------------
// 小星星（Ah! vous dirai-je, maman，约 1761 年，公有领域）。
// 4/4 拍写成 [音名, 拍数]，一拍 = 1 秒。前 16 个音分成五关。
const SCORE = [
  ['C5', 1], ['C5', 1], ['G5', 1], ['G5', 1],
  ['A5', 1], ['A5', 1], ['G5', 2],
  ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1],
  ['D5', 1], ['D5', 1], ['C5', 2],
  ['G5', 1], ['G5', 1],
];
const LEVEL_NOTES = [1, 4, 8, 12, 16];   // 每关要弹的音数，全部弹完即通关
const BEAT = 1.0;                        // 一拍 1 秒，和第一关的「按住一秒」一致
const RECAP_BEAT = 0.7;                  // 每关通过后整段回放的速度

const PERFECT = 0.12;
const OK = 0.30;

function noteFreq(i) { return NOTE[SCORE[i][0]]; }
function noteSec(i) { return SCORE[i][1] * BEAT; }

// 带包络的单音（短音）
function tone(opts) {
  const freq = opts.freq;
  const dur = opts.dur || 0.2;
  const type = opts.type || 'sine';
  const vol = opts.vol === undefined ? 0.3 : opts.vol;
  const delay = opts.delay || 0;

  const t = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(g);
  g.connect(actx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// 时值明确的长音：响满写明的时值，玩家才听得出是一拍还是两拍
function bellHold(freq, at, dur, vol) {
  const partials = [[1, 1.0], [2, 0.26], [3, 0.09]];
  partials.forEach(function (p) {
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * p[0], at);

    const peak = Math.max(vol * p[1], 0.0002);
    const rel = Math.min(0.18, Math.max(0.07, dur * 0.3));
    const holdEnd = at + Math.max(dur - rel, 0.02);

    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    g.gain.setValueAtTime(peak, holdEnd);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    o.connect(g);
    g.connect(actx.destination);
    o.start(at);
    o.stop(at + dur + 0.06);
  });
}

function playCue() { tone({ freq: 660, dur: 0.09, type: 'triangle', vol: 0.14 }); }
function playTap() { tone({ freq: 520, dur: 0.05, type: 'triangle', vol: 0.10 }); }
function playFail() {
  tone({ freq: 220, dur: 0.3, type: 'sawtooth', vol: 0.12 });
  tone({ freq: 233, dur: 0.3, type: 'sawtooth', vol: 0.12 });
}
// 按短了给上滑（再按久一点），按长了给下滑
function playHint(tooShort, delay) {
  tone({
    freq: tooShort ? 200 : 500,
    dur: 0.3,
    type: 'triangle',
    vol: 0.22,
    delay: delay === undefined ? 0.18 : delay,
    slideTo: tooShort ? 500 : 200,
  });
}

// 配音
// 只预加载实际用到的六条
const VOICE_NAMES = ['intro2', 'level1', 'all_clear', 'round_fail', 'too_near_fast', 'too_far_fast'];
const voices = {};
VOICE_NAMES.forEach(function (n) {
  const a = wx.createInnerAudioContext();
  a.src = 'audio/' + n + '.wav';
  a.volume = 1;
  a.autoplay = false;
  a.loop = false;
  voices[n] = a;
});

// 乐句：胜利、失败各一条
const sfx = {};
['win', 'lose'].forEach(function (n) {
  const a = wx.createInnerAudioContext();
  a.src = 'audio/' + n + '.wav';
  a.volume = 0.9;
  a.autoplay = false;
  a.loop = false;
  sfx[n] = a;
});

// ---------------- 乐句：音符合成版 ----------------
const JINGLE_SYNTH = false;

function playWinSynth() {
  const t0 = actx.currentTime + 0.02;
  const seq = [[NOTE.C5, 0], [NOTE.E5, 0.11], [NOTE.G5, 0.22], [NOTE.C6, 0.33]];
  seq.forEach(function (n, i) {
    const last = (i === seq.length - 1);
    bellHold(n[0], t0 + n[1], last ? 0.80 : 0.35, 0.22);
  });
}
function playLoseSynth() {
  const t0 = actx.currentTime + 0.02;
  const seq = [[NOTE.G4, 0], [NOTE.F4, 0.16], [NOTE.D4, 0.32]];
  seq.forEach(function (n, i) {
    const last = (i === seq.length - 1);
    bellHold(n[0], t0 + n[1], last ? 0.85 : 0.30, 0.20);
  });
}
function playSfx(name) {
  if (JINGLE_SYNTH) {
    if (name === 'win') playWinSynth();
    else if (name === 'lose') playLoseSynth();
    return;
  }
  const a = sfx[name];
  if (!a) return;
  try { a.stop(); } catch (e) {}
  a.play();
}

let voiceToken = 0;

function speak(name, cb) {
  const a = voices[name];
  if (!a) {
    if (cb) cb();
    return;
  }
  const token = ++voiceToken;
  let done = false;
  function finish() {
    if (done || token !== voiceToken) return;
    done = true;
    if (cb) cb();
  }
  if (a.offEnded) a.offEnded();
  if (a.offError) a.offError();
  a.onEnded(finish);
  if (a.onError) a.onError(finish);
  try { a.stop(); } catch (e) {}
  a.play();
  setTimeout(finish, 12000);
}

function stopVoice(name) {
  const a = voices[name];
  if (!a) return;
  try { a.stop(); } catch (e) {}
}

function stopAllVoices() {
  voiceToken += 1;
  VOICE_NAMES.forEach(stopVoice);
  Object.keys(sfx).forEach(function (n) {
    try { sfx[n].stop(); } catch (e) {}
  });
}

// ---------------- 状态 ----------------
// 调试用：直接从某一关开始，测通关
const START_LEVEL = 1;
const SHOW_DEBUG = false;

let state = 'menu';   // menu / ready / ref / listen / charging / result / over / win
let level = 1;
let noteIdx = 0;
let score = 0;
let best = 0;
let lives = 3;
let targetSec = 1.0;
let pressT0 = 0;
let runToken = 0;
let resultText = '';
let resultColor = '#e8edf5';

function cancelTimers() { runToken += 1; }
function later(fn, ms) {
  const t = runToken;
  setTimeout(function () { if (t === runToken) fn(); }, ms);
}

function begin() {
  try { actx.resume(); } catch (e) {}
  stopAllVoices();
  cancelTimers();
  level = START_LEVEL;
  noteIdx = 0;
  score = 0;
  lives = 3;
  resultText = '';
  enterLevel();
}

function enterLevel() {
  cancelTimers();
  noteIdx = 0;
  targetSec = noteSec(0);
  state = 'ready';
  resultText = '第 ' + level + ' 关 · 共 ' + LEVEL_NOTES[level - 1] + ' 个音';
  resultColor = '#7a8496';
  if (level === 1) {
    speak('level1', function () {
      if (state === 'ready') playReference();
    });
  } else {
    const t = actx.currentTime + 0.05;
    bellHold(NOTE.G4, t, 0.22, 0.16);
    bellHold(NOTE.C5, t + 0.26, 0.35, 0.18);
    later(playReference, 900);
  }
}

function playReference() {
  cancelTimers();
  const i = noteIdx;
  targetSec = noteSec(i);
  state = 'ref';
  resultText = '听：这个音有多长';
  resultColor = '#7a8496';
  bellHold(noteFreq(i), actx.currentTime + 0.08, targetSec, 0.26);
  later(function () {
    playCue();
    state = 'listen';
    resultText = '按住，按一样长';
    resultColor = '#7a8496';
  }, (targetSec + 0.7) * 1000);
}

function judge(held) {
  const diff = held - targetSec;
  const ad = Math.abs(diff);

  // 第一关不判定，只教「听长度、按住」
  if (level === 1) { completeNote(true, true); return; }

  if (ad <= PERFECT) { completeNote(true, false); return; }
  if (ad <= OK) { completeNote(false, false); return; }

  const tooShort = diff < 0;
  lives -= 1;
  state = 'result';
  resultText = tooShort ? '太近了（按短了）' : '太远了（按长了）';
  resultColor = '#f87171';
  playFail();
  if (wx.vibrateShort) wx.vibrateShort({ type: 'heavy' });
  playHint(tooShort, 0.18);

  speak(tooShort ? 'too_near_fast' : 'too_far_fast', function () {
    if (lives <= 0) {
      gameOver();
    } else {
      playReference();
    }
  });
}

function completeNote(perfect, tutorial) {
  const i = noteIdx;
  score += tutorial ? 1 : (perfect ? 2 : 1);
  resultText = (perfect && !tutorial) ? '完美' : '成功';
  resultColor = '#4ade80';
  state = 'result';

  // 回应一声：让玩家听到自己弹的音
  bellHold(noteFreq(i), actx.currentTime + 0.02, 0.5, 0.2);

  noteIdx += 1;
  if (noteIdx >= LEVEL_NOTES[level - 1]) {
    later(levelClear, 700);
  } else {
    later(playReference, 950);
  }
}

// 过关：整段回放一遍，作为奖励和进度确认
function levelClear() {
  state = 'result';
  resultText = '第 ' + level + ' 关通过';
  resultColor = '#4ade80';
  playPhrase(LEVEL_NOTES[level - 1], RECAP_BEAT, function () {
    if (level >= LEVEL_NOTES.length) {
      allClear();
    } else {
      level += 1;
      enterLevel();
    }
  });
}

function playPhrase(count, beat, cb) {
  let total = 0;
  const t = actx.currentTime + 0.05;
  for (let i = 0; i < count; i++) {
    const d = SCORE[i][1] * beat;
    bellHold(noteFreq(i), t + total, Math.max(d * 0.95, 0.2), 0.22);
    total += d;
  }
  later(cb, (total + 0.6) * 1000);
}

function allClear() {
  state = 'win';
  if (score > best) best = score;
  playSfx('win');
  later(function () { speak('all_clear'); }, 900);
}

function gameOver() {
  state = 'over';
  if (score > best) best = score;
  playSfx('lose');
  later(function () { if (state === 'over') speak('round_fail'); }, 500);
}

// ---------------- 触摸 ----------------
function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

wx.onTouchStart(function () {
  try { actx.resume(); } catch (err) {}

  if (state === 'menu') {
    state = 'intro';
    speak('intro2', function () { if (state === 'intro') begin(); });
    return;
  }
  if (state === 'intro') { begin(); return; }
  if (state === 'over' || state === 'win') { begin(); return; }
  if (state !== 'listen') return;

  pressT0 = now();
  state = 'charging';
  resultText = '按住…';
  resultColor = '#f59e0b';
  playTap();
});

wx.onTouchEnd(function () {
  if (state !== 'charging') return;
  const held = (now() - pressT0) / 1000;
  judge(held);
});

wx.onTouchCancel(function () {
  if (state === 'charging') {
    state = 'listen';
    resultText = '按住，按一样长';
  }
});

// ---------------- 绘制 ----------------
function drawMenu() {
  ctx.textAlign = 'center';

  ctx.fillStyle = '#e8edf5';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('听声跳跃', W / 2, H * 0.30);

  ctx.fillStyle = '#7a8496';
  ctx.font = '16px sans-serif';
  ctx.fillText('戴上耳机', W / 2, H * 0.40);
  ctx.fillText('听一个音，听它有多长', W / 2, H * 0.40 + 30);
  ctx.fillText('按住屏幕，按一样长，松手', W / 2, H * 0.40 + 60);

  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('轻触屏幕开始', W / 2, H * 0.72);

  if (best > 0) {
    ctx.fillStyle = '#5c6678';
    ctx.font = '14px sans-serif';
    ctx.fillText('最高分 ' + best, W / 2, H * 0.8);
  }
}

function drawOver() {
  ctx.textAlign = 'center';

  ctx.fillStyle = '#e8edf5';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('游戏结束', W / 2, H * 0.34);

  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('本局 ' + score + ' 分', W / 2, H * 0.44);

  ctx.fillStyle = '#5c6678';
  ctx.font = '15px sans-serif';
  ctx.fillText('最高 ' + best + ' 分', W / 2, H * 0.5);

  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('轻触屏幕再来一局', W / 2, H * 0.7);
}

function drawWin() {
  ctx.textAlign = 'center';

  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('全部通关', W / 2, H * 0.34);

  ctx.fillStyle = '#e8edf5';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('本局 ' + score + ' 分', W / 2, H * 0.45);

  ctx.fillStyle = '#7a8496';
  ctx.font = '16px sans-serif';
  ctx.fillText('整首小星星，你弹完了', W / 2, H * 0.53);

  ctx.fillStyle = '#3b82f6';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('轻触屏幕再来一局', W / 2, H * 0.7);
}

function draw() {
  ctx.fillStyle = '#080b10';
  ctx.fillRect(0, 0, W, H);

  if (state === 'menu' || state === 'intro') {
    drawMenu();
  } else if (state === 'over') {
    drawOver();
  } else if (state === 'win') {
    drawWin();
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5c6678';
    ctx.font = '14px sans-serif';
    ctx.fillText('第 ' + level + ' 关', 20, 34);

    ctx.textAlign = 'right';
    ctx.fillText('分数 ' + score + '   命 ' + Math.max(lives, 0), W - 20, 34);

    ctx.textAlign = 'center';
    ctx.fillStyle = resultColor;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(resultText, W / 2, H * 0.42);

    ctx.fillStyle = '#5c6678';
    ctx.font = '14px sans-serif';
    if (state === 'ref') {
      ctx.fillText('听完再按', W / 2, H * 0.42 + 34);
    } else if (state === 'listen') {
      ctx.fillText('松手时按满一样的时长', W / 2, H * 0.42 + 34);
    } else if (state === 'charging') {
      ctx.fillText('松手', W / 2, H * 0.42 + 34);
    }

    ctx.fillStyle = '#5c6678';
    ctx.fillText('第 ' + Math.min(noteIdx + 1, LEVEL_NOTES[level - 1]) + ' / ' + LEVEL_NOTES[level - 1] + ' 个音', W / 2, H * 0.78);

    if (SHOW_DEBUG) {
      ctx.fillStyle = '#3b4a60';
      ctx.font = '12px monospace';
      ctx.fillText('state=' + state + '  target=' + targetSec.toFixed(2) + 's  note=' + noteIdx, W / 2, H - 24);
    }
  }

  requestAnimationFrame(draw);
}

// 开场白等玩家点第一下再放（微信要求有触摸才能出声）
draw();
