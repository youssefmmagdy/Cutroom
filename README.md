# Cutroom

An open-source video editor for Windows, with an AI that can edit next to you. Your video files stay on your computer.

![Cutroom with its sample project](docs/cutroom.webp)

## What it can do

- **Cut** on as many rows as you need, with fine trimming, several cameras, compound clips and several timelines in one project, such as 16:9 and 9:16 side by side.
- **Cut a talk like a text.** Speech becomes text, and what you delete in the text leaves the video.
- **Captions** by themselves, word by word, in two languages if you like, with a translator that works offline.
- **A big library:** about 150 transitions, 250 effects, 150 filters, 90 animations and 148 text templates, plus stickers, shapes, sounds and ready layouts.
- **Color and sound tools:** curves, color wheels, scopes, a mixer, loudness goals and voice effects.
- **Masks and tracking:** free masks, text behind a person, color that follows a face, and a video that stays on the screen of a phone.
- **A recorder** for the screen, a window, the camera, the microphone and the sound of the computer. Each one becomes its own clip.
- **AI chat:** Claude or GPT works on the open project with your own API key. Everything it adds is a normal item that you can move, change or undo.
- **Export** as H.264, HEVC, ProRes, GIF or only the sound, or go on in Premiere Pro, DaVinci Resolve or Final Cut Pro with a timeline file.

Everything is explained in the [manual](docs/manual.md).

## Install

1. Download the newest **Cutroom-Setup** from the [Releases page](https://github.com/youssefmmagdy/Cutroom/releases).
2. Open it. It is not signed yet, so Windows may show a warning first.

Cutroom runs on Windows x64. Big parts, such as speech recognition, are not in the installer. The app downloads them when you want to use them.

## Build it yourself

You need Windows x64, Git and [Node.js](https://nodejs.org) 24.

```powershell
git clone https://github.com/youssefmmagdy/Cutroom.git
cd Cutroom
npm ci
npm start
```

The first start downloads the engines for media, captions and people, so it takes a while.

| Command | What it does |
|---|---|
| `npm start` | Opens Cutroom from the source code |
| `npm test` | Runs all tests, about 480. Hidden copies of the app open for them, so it takes several minutes |
| `npm run package` | Builds the installer into `dist` |

## Find your way in the code

| Folder | What is in it |
|---|---|
| `src/renderer` | The window: plain JavaScript modules, without a framework or a bundler |
| `src/main` | Files, projects, the export with FFmpeg, the recorder and the connection to the AI |
| `test` | Tests for Node's own test runner |
| `scripts` | Setup, checks in a hidden copy of the app, and the recipes of the built-in sounds |

## Contribute

Everybody is welcome to improve Cutroom.

1. Fork this repository and make a branch.
2. Keep the change small, add a test for it, and run `npm test`.
3. Open a pull request. Say what changed and how you tried it. A picture helps when something looks different.

For a bug or an idea, open an [issue](https://github.com/youssefmmagdy/Cutroom/issues). Please also ask there before you add a package, a download or an online service, because the installer should stay small.

Two rules hold for every change:

- Cutroom never cuts anybody's footage unless they ask for it.
- Projects from older versions open and look the same as before.

## Built with

[Electron](https://www.electronjs.org), [FFmpeg](https://ffmpeg.org), [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [MediaPipe](https://ai.google.dev/edge/mediapipe) and the translator of [Firefox](https://github.com/mozilla/translations). Their licenses are listed in the [manual](docs/manual.md#media-engine).
