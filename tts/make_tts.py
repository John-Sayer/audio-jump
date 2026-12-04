r"""生成游戏配音。用 Qwen3-TTS-12Hz-0.6B-CustomVoice 离线合成。

用法：
    python make_tts.py            # 全部
    python make_tts.py level1     # 只做指定条目

模型路径默认取仓库根的 models/ 目录，也可以用环境变量 QWEN_TTS_MODEL 指定：
    set QWEN_TTS_MODEL=D:\models\Qwen3-TTS-12Hz-0.6B-CustomVoice
输出到 ./out/*.wav（22.05k 或模型原生采样率，单声道 16bit）。
"""
import os
import sys
import wave
import numpy as np
import torch
from qwen_tts import Qwen3TTSModel

MODEL = os.environ.get("QWEN_TTS_MODEL") or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "models", "Qwen3-TTS-12Hz-0.6B-CustomVoice")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
os.makedirs(OUT, exist_ok=True)

TEXTS = {
    # 开场白：v0.3.x 的距离玩法（已停用，代码改用 intro2）
    "intro": "欢迎来到这个游戏。远处的目标会发出声音。声音越高，说明它越远。按住屏幕，按得越久，跳得越远。听准了，就松手。",
    # 开场白：v0.4.0 乐谱玩法（听一个音的长度，按住一样长）
    "intro2": "欢迎来到听声跳跃。听一个音有多长，按住屏幕，按一样长的时间，松手。五关弹完小星星。",
    # 全部通关（v0.4.0）
    "all_clear": "全部通关。整首小星星，你从头弹到了尾。",
    # 第一关提示（2026-11-19 用户要求：一秒，原两秒太长）
    "level1": "第一关很简单。按住一秒。",
    # 第一关过关提示（2026-11-19 新增，控制在四秒内）
    "first_clear": "过关。接下来，目标会变远，也会变近。",
    # 整轮结束提示（2026-11-19 新增）
    "round_fail": "本轮失败。点击屏幕继续。",
    # 失败提示（短，要能打断）
    "too_near": "太近了。",
    "too_far": "太远了。",
    # 成功
    "good": "好。",
}

SPEAKER = "Vivian"  # 预设音色，可换


def save_wav(path, data, sr):
    x = np.asarray(data, dtype=np.float32).reshape(-1)
    x = np.clip(x, -1.0, 1.0)
    pcm = (x * 32767).astype(np.int16)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(int(sr))
        f.writeframes(pcm.tobytes())


def main():
    print("loading model ...", flush=True)
    m = Qwen3TTSModel.from_pretrained(MODEL, device_map="cuda:0", dtype=torch.bfloat16)
    if hasattr(m, "get_supported_speakers"):
        try:
            print("speakers:", m.get_supported_speakers(), flush=True)
        except Exception as e:
            print("speakers query failed:", e, flush=True)

    only = set(sys.argv[1:])
    items = [(k, v) for k, v in TEXTS.items() if not only or k in only]
    if only:
        missing = only - set(TEXTS)
        if missing:
            print("不认识的条目：", ", ".join(sorted(missing)), flush=True)
            sys.exit(2)

    for key, text in items:
        print("generating", key, flush=True)
        wavs, sr = m.generate_custom_voice(
            text=text,
            language="Chinese",
            speaker=SPEAKER,
            instruct=None,
        )
        w = wavs[0]
        if hasattr(w, "detach"):
            w = w.detach().float().cpu().numpy()
        path = os.path.join(OUT, key + ".wav")
        save_wav(path, w, sr)
        print("ok", key, "sr=", sr, "dur=", round(len(np.asarray(w).reshape(-1)) / sr, 2), "s", flush=True)

    print("DONE", flush=True)


if __name__ == "__main__":
    main()
