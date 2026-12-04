"""分析 Kenney music-jingles 包，按音高走势给胜利/失败候选排序。

用法：
    python -I analyze_jingles.py <jingles目录>

判据：
    rise = 结尾三分之一的中位音高 - 开头三分之一的中位音高（半音）
    正数越大越像"胜利"（上行），负数越大越像"失败"（下行）。
"""
import os
import sys
import glob
import numpy as np
import librosa


def analyze(path):
    y, sr = librosa.load(path, sr=22050, mono=True)
    dur = len(y) / sr
    if dur < 0.2:
        return None
    f0, voiced, _ = librosa.pyin(y, fmin=80, fmax=2000, sr=sr, frame_length=2048)
    f0 = f0[np.isfinite(f0)]
    if len(f0) < 8:
        return None
    n = len(f0)
    head = np.median(f0[: max(3, n // 3)])
    tail = np.median(f0[-max(3, n // 3):])
    rise = 12 * np.log2(tail / head) if head > 0 and tail > 0 else 0.0
    centroid = float(np.mean(librosa.feature.spectral_centroid(y=y, sr=sr)))
    rms = float(np.mean(librosa.feature.rms(y=y)))
    return dict(path=path, dur=round(dur, 2), rise=round(float(rise), 1),
                head=round(float(head), 0), tail=round(float(tail), 0),
                centroid=round(centroid, 0), rms=round(rms, 4))


def main():
    root = sys.argv[1]
    files = sorted(glob.glob(os.path.join(root, "**", "*.ogg"), recursive=True))
    rows = []
    for f in files:
        try:
            r = analyze(f)
            if r:
                rows.append(r)
        except Exception as e:
            print("skip", os.path.basename(f), e, file=sys.stderr)

    print(f"共 {len(rows)} 个可分析\n")

    print("=== 上行最明显（胜利候选）===")
    for r in sorted(rows, key=lambda x: -x["rise"])[:12]:
        print(f"{os.path.basename(r['path']):26s} 时长{r['dur']:5.2f}s  走势{r['rise']:+5.1f}半音  "
              f"{r['head']:.0f}->{r['tail']:.0f}Hz  质心{r['centroid']:.0f}")

    print("\n=== 下行最明显（失败候选）===")
    for r in sorted(rows, key=lambda x: x["rise"])[:12]:
        print(f"{os.path.basename(r['path']):26s} 时长{r['dur']:5.2f}s  走势{r['rise']:+5.1f}半音  "
              f"{r['head']:.0f}->{r['tail']:.0f}Hz  质心{r['centroid']:.0f}")

    print("\n=== 按时长排序（短小优先）===")
    for r in sorted(rows, key=lambda x: x["dur"])[:15]:
        print(f"{os.path.basename(r['path']):26s} 时长{r['dur']:5.2f}s  走势{r['rise']:+5.1f}半音")


if __name__ == "__main__":
    main()
