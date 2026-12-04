# Audio Jump (audio-jump)

[简体中文](README.md) | English

A pure-audio rhythm game. Each note is played once; the player holds the screen for the same duration and releases. The melody is "Twinkle, Twinkle, Little Star", split into five levels of 1 / 4 / 8 / 12 / 16 notes.

WeChat Mini Game renders to Canvas and exposes no DOM, so screen readers have nothing to read. This game makes listening the primary channel and uses visuals only as a supplement.

## How to play

- Wear headphones. Speakers make left/right and duration discrimination much worse.
- A note plays once, then 0.7 s of silence, then a prompt tone. Hold from the prompt for the same duration as the note, then release.
- Note values are one beat (1 s) or two beats (2 s); the one-second difference is easy to hear.
- Judgement: perfect within ±0.12 s, success within ±0.30 s. Three lives; a miss replays the same note.
- Level sizes: 1 / 4 / 8 / 12 / 16 notes. Level 1 is a fixed one-second tutorial with no judging.

## Two builds

| Build | Entry | Notes |
|---|---|---|
| Web | `web/index.html` | Single file, opens in a mobile browser |
| WeChat Mini Game | `minigame/` | Native framework, single `game.js`, same logic |

### Web

Open `web/index.html`. iOS and WeChat's in-app browser require a touch before audio can start; the page unlocks audio on the first tap.

Phone on the same LAN:

```bash
python serve.py --host 0.0.0.0 --port 8080
```

Then open `http://<your-lan-ip>:8080/`. The server listens on `127.0.0.1` by default; `0.0.0.0` exposes it to the whole network.

Debug parameters (web only):

- `?debug=1`: show internal state and expose `window.__aj()`;
- `?start=5`: start from level 5;
- `?jingle=synth`: replace the sampled win/lose jingles with synthesized ones.

### WeChat Mini Game

1. Open WeChat DevTools → Import project → select `minigame/`.
2. Choose **Mini Game** and a test AppID (`project.config.json` contains `touristappid`).
3. Compile.

In tourist mode, preview and remote debugging are usually unavailable. To run on a phone, use an AppID registered on the WeChat public platform.

## Audio and licenses

- 11 voice prompts plus 2 win/lose jingles, 13 audio files in total. The prompts were generated offline with Qwen3-TTS-12Hz-0.6B-CustomVoice, preset speaker `Vivian` (Apache-2.0).
- The win/lose jingles come from Kenney Music Jingles (CC0 1.0), originally `STEEL02` and `STEEL12`.
- The melody of "Twinkle, Twinkle, Little Star" is public domain.
- WeChat DevTools and the Mini Game runtime are proprietary Tencent software and are not included.

See [NOTICE](NOTICE) for details.

### Regenerating the voices

Model weights are not distributed with this repository. Put the model at `models/Qwen3-TTS-12Hz-0.6B-CustomVoice`, or point `QWEN_TTS_MODEL` at it:

```bash
pip install numpy torch qwen-tts
set QWEN_TTS_MODEL=D:\models\Qwen3-TTS-12Hz-0.6B-CustomVoice
python tts/make_tts.py
python tools/trim_voices.py
```

`trim_voices.py` is required: TTS output has 0.4–0.5 s of leading silence, which delays the failure prompts.

## Tests

```bash
node tests/test_flow.js
```

Runs a full five-level game with a fake clock and checks note counts, score (81), retry behavior, and the win state; prints `PASS`.

## Layout

| Path | Purpose |
|---|---|
| `web/index.html` | Web build, single file |
| `web/audio/` | Web audio: 11 voice prompts + 2 win/lose jingles (13 files) |
| `minigame/game.js` | WeChat Mini Game build, single file |
| `minigame/audio/` | Mini Game audio, same set |
| `tts/make_tts.py` | Voice generation script |
| `tools/trim_voices.py` | Trim leading/trailing silence and sync both builds |
| `tools/analyze_jingles.py` | Rank jingles by pitch movement |
| `tests/test_flow.js` | Headless flow test |
| `serve.py` | Local static server for phone play |

## Known limitations

- Headphones are required; speakers degrade left/right and duration perception.
- iOS and WeChat's in-app browser need a touch before audio starts; there may still be a small device-dependent latency.
- Tested only in Chrome / Edge and the WeChat DevTools simulator.
- Canvas has no DOM; the game deliberately does not rely on visuals.

## License

Apache License 2.0. See [NOTICE](NOTICE).
