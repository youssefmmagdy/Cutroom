# Working on Cutroom with several sessions at once

Each session has its own worktree and branch. One session merges everything, tests it together, sets the version and builds the installer.

## Start

1. `node scripts/link-tools.cjs` gives the worktree FFmpeg, the models and Electron as hard links. It takes no space. Never use junctions. A session's worktree lies in `.claude/worktrees/` inside the main folder: stay inside your own.
2. `node --test test/sound.test.cjs` runs one test file. Use the files that belong to your work while you work.
3. `node --test --test-concurrency=2 "test/*.test.cjs"` runs everything (about 5 minutes, run it in the background). Do that once, before the last commit. Other sessions test on the same computer, so a test that fails there gets a second run alone before you look for a fault.

## Look at the real app

`node scripts/look.cjs <check.cjs>` runs the app off-screen and muted, with its own data folder and pipe, and hands it to your check. See the top of `scripts/look.cjs`. Keep checks and pictures outside the repository. `scripts/check-speed.cjs` measures how smooth big projects are, and exports `bigProject()`. Version 1.32.0 on a quiet computer: 3 clips 57 pictures a second, split 46 ms, zoom 17 ms; 100 clips 10, 350 ms, 277 ms; 160 clips 6, 579 ms, 476 ms. All with 100 captions.

The person at this computer must not see or hear anything. Never touch the installed Cutroom, its folder `%APPDATA%\Cutroom`, other worktrees or the main folder. The `mcp__cutroom__*` tools act on the real app, so do not use them.

Start Electron only through `scripts/look.cjs` and the tests, never directly: an error there opens a window on that person's screen. It has happened once.

## Keep merging easy

- New code goes into new files. In files that everyone needs (`editor.js`, `index.html`, `style.css`, `index.cjs`, `preload.cjs`, `project-model.js`, `project-check.cjs`, `claude-edits.js`) make small additions next to related code. Do not move or reformat anything.
- Do not change `package.json`, `package-lock.json`, `projectVersion` or the version in `README.md`. Do not build an installer, merge or push.
- Commit to your own branch often, in steps that work. The Claude limit can run out in the middle, and only what is committed is safe. The working tree uses CRLF.

## What a new feature needs

- **Look and words:** plain English in the window, like the text around it. Comments are short and say why. Functions are small.
- **A new file for the window:** add it to `appFiles` in `src/main/index.cjs`, or it will not load. New calls to the main process go through `handle()` there and through `preload.cjs`.
- **A new stored value:** it is optional and left out while it has its usual value, so older projects stay the same byte for byte. `validatedProject()` in `src/main/project-check.cjs` lets only known values through. Put the cleaning function next to the others in `project-model.js`.
- **Preview and export agree.** The picture has one painter for both (`picture-painter.js`). Sound is played with Web Audio and exported with FFmpeg, so compare the two in a test.
- **Every edit is one step of undo** and goes through `commit()` in `editor.js`.
- **The AI can use it too:** the edit in `claude-edits.js`, its description in `claude-guide.cjs`, a new tool in `claude-protocol.cjs`. The AI never cuts footage by itself.
- **The app stays small.** It will be published, and the installer has to stay small (196 MB in 1.32.0, 144 MB in 1.33.0, at most 150 MB: `scripts/check-size.cjs`). Draw with code. No new pictures, videos, sounds, fonts or programs inside the app. Anything big becomes an optional download in the app (`packs` in `src/main/extras.cjs`), and only after the user's yes.
- **Looks for the graphics chip** (warps, page turns, liquid, paint) use `shade()` in `src/renderer/picture-shader.js`: one piece of GLSL each, the same in the preview, the cards and the export.
- **It stays fast.** Nothing heavy runs on every frame or on every edit.
- **A test** that measures a result, not only that something was called.
- **The manual:** the section about your feature in `README.md`.

No downloads, no new packages and no online services without the user's yes.
