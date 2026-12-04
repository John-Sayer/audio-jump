"""裁掉配音首尾静音，并同步到 web/audio 与 minigame/audio。

用法：
    python -I trim_voices.py [源目录] [目标目录...]

默认源目录 ./tts/out，目标目录 web/audio 与 minigame/audio。
TTS 生成的 wav 头部通常有 0.4-0.5 秒静音，失败提示要立刻响，
不裁掉的话玩家松手后要等半秒才听到判定结果。
"""
import os
import sys
import glob
import wave
import numpy as np

HEAD = 0.04   # 保留的头部余量（秒）
TAIL = 0.08   # 保留的尾部余量（秒）
FADE = 0.008  # 两端淡入淡出，防爆音


def read_wav(path):
    with wave.open(path, "rb") as f:
        ch, sw, sr, n = f.getnchannels(), f.getsampwidth(), f.getframerate(), f.getnframes()
        raw = f.readframes(n)
    if sw != 2:
        raise ValueError("只处理 16bit wav: " + path)
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    return x, sr


def write_wav(path, x, sr):
    x = np.clip(x, -1.0, 1.0)
    pcm = (x * 32767).astype(np.int16)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sr)
        f.writeframes(pcm.tobytes())


def trim(x, sr):
    fl = max(1, int(sr * 0.03))
    n = len(x) // fl
    if n < 2:
        return x
    frames = x[: n * fl].reshape(n, fl)
    rms = np.sqrt((frames ** 2).mean(axis=1))
    thr = max(rms.max() * 0.02, 0.003)
    idx = np.where(rms > thr)[0]
    if len(idx) == 0:
        return x
    a = max(0, int(idx[0] * fl - HEAD * sr))
    b = min(len(x), int((idx[-1] + 1) * fl + TAIL * sr))
    y = x[a:b].copy()

    f = min(int(FADE * sr), len(y) // 2)
    if f > 0:
        ramp = np.linspace(0.0, 1.0, f, dtype=np.float32)
        y[:f] *= ramp
        y[-f:] *= ramp[::-1]
    return y


def main():
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(base, "tts", "out")
    dsts = sys.argv[2:] or [os.path.join(base, "web", "audio"),
                            os.path.join(base, "minigame", "audio")]

    for p in sorted(glob.glob(os.path.join(src, "*.wav"))):
        x, sr = read_wav(p)
        before = len(x) / sr
        y = trim(x, sr)
        after = len(y) / sr
        write_wav(p, y, sr)
        for d in dsts:
            os.makedirs(d, exist_ok=True)
            write_wav(os.path.join(d, os.path.basename(p)), y, sr)
        print(f"{os.path.basename(p):16s} {before:5.2f}s -> {after:5.2f}s  "
              f"省 {before - after:4.2f}s", flush=True)


if __name__ == "__main__":
    main()
