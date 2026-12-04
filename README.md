# 听声跳跃（audio-jump）

简体中文 | [English](README.en.md)

纯音频的乐谱游戏。每个音先完整响一遍，玩家按住屏幕、按一样长的时间再松手，就算把音弹对了。乐谱用《小星星》，五关分别 1 / 4 / 8 / 12 / 16 个音，全部弹完即通关。

微信小游戏的 Canvas 没有 DOM，读屏读不到任何内容；这个版本把「听」当成主通道，视觉只做辅助。

## 怎么玩

- 戴耳机。外放时分不出左右，音高和时长的分辨也会变差。
- 每个音会先响一遍，静 0.7 秒，再给一个提示音；从提示音开始按住屏幕，按到和刚才那个音一样长，松手。
- 音值只有一拍（1 秒）和两拍（2 秒），差一秒，容差再宽也不会混。
- 判定：完美 ±0.12 秒，成功 ±0.30 秒；三条命，失败重听同一个音。
- 五关音数 1 / 4 / 8 / 12 / 16，第一关是固定 1 秒的教学关，不判定。

## 两个版本

| 版本 | 入口 | 说明 |
|---|---|---|
| 网页版 | `web/index.html` | 单文件，手机浏览器直接打开 |
| 微信小游戏 | `minigame/` | 原生框架，`game.js` 单文件，逻辑与网页版同源 |

### 网页版

直接打开 `web/index.html`。iOS 和微信内置浏览器要求先有一次触摸才允许出声，页面已做首次点击解锁，开场后点一下屏幕才开始。

手机同局域网试玩：

```bash
python serve.py --host 0.0.0.0 --port 8080
```

然后手机访问 `http://<电脑局域网 IP>:8080/`。默认只监听 `127.0.0.1`；`--host 0.0.0.0` 会让同网段的人都能访问。

调试参数（只在网页版有效）：

- `?debug=1`：显示内部状态，并暴露 `window.__aj()`；
- `?start=5`：直接从第 5 关开始，测通关用；
- `?jingle=synth`：把 win/lose 采样换成实时合成的乐句。

### 微信小游戏

1. 打开微信开发者工具 → 导入项目 → 目录选 `minigame/`；
2. 项目类型选「小游戏」，AppID 用测试号（`project.config.json` 已写 `touristappid`）；
3. 编译后在模拟器里点。

游客模式下「预览」和「真机调试」通常不可用；要在手机上跑，换成自己在微信公众平台注册的小游戏 AppID。

## 音频与许可

- 配音 11 条，加上 win / lose 2 条乐句，共 13 个音频。配音用 Qwen3-TTS-12Hz-0.6B-CustomVoice 离线合成，预设音色 `Vivian`，模型许可 Apache-2.0。
- win / lose 两条乐句来自 Kenney Music Jingles（CC0 1.0），原曲是 `STEEL02` 和 `STEEL12`。
- 乐谱《小星星》是公有领域作品。
- 微信开发者工具和运行时是腾讯的专有软件，不在本仓库内。

详见 [NOTICE](NOTICE)。

### 重新生成配音

模型权重不随仓库分发。先把模型放到 `models/Qwen3-TTS-12Hz-0.6B-CustomVoice`，或用环境变量指定：

```bash
pip install numpy torch qwen-tts
set QWEN_TTS_MODEL=D:\models\Qwen3-TTS-12Hz-0.6B-CustomVoice
python tts/make_tts.py            # 全部
python tts/make_tts.py level1     # 只做指定条目
python tools/trim_voices.py       # 裁掉首尾静音，同步到 web/ 和 minigame/
```

`tools/trim_voices.py` 必须跑：TTS 输出首尾有 0.4–0.5 秒静音，不裁的话失败提示会慢半秒。

## 测试

```bash
node tests/test_flow.js
```

用假时钟跑完整局，检查五关音数（1 / 4 / 8 / 12 / 16）、计分（81 分）、失败重试和通关，最后输出 `PASS`。

## 目录

| 路径 | 用途 |
|---|---|
| `web/index.html` | 网页版，单文件 |
| `web/audio/` | 网页版音频：配音 11 条 + win / lose 2 条，共 13 个音频 |
| `minigame/game.js` | 微信小游戏版，单文件 |
| `minigame/audio/` | 小游戏版音频，同上 |
| `tts/make_tts.py` | 配音生成脚本 |
| `tools/trim_voices.py` | 裁掉配音首尾静音并同步到两个版本 |
| `tools/analyze_jingles.py` | 按首尾音高差给 jingle 排序，挑胜利 / 失败乐句用 |
| `tests/test_flow.js` | 流程自动测试 |
| `serve.py` | 本地静态服务器，供手机试玩 |

## 已知限制

- 必须戴耳机；外放会明显影响前后、左右和时长的分辨。
- iOS 和微信内置浏览器要求先触摸才能出声；页面已处理，但不同机型仍可能有半拍延迟。
- 只在 Chrome / Edge 和微信开发者工具模拟器里测过；其他小游戏容器未验证。
- Canvas 没有 DOM，系统读屏无法读取画面；这个游戏本来就不靠画面。

## 许可

Apache License 2.0。第三方说明见 [NOTICE](NOTICE)。
