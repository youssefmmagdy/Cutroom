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
- Do not change `package.json`, `package-lock.json`, `projectVersion` or the version in `docs/manual.md`. Do not build an installer, merge or push.
- Commit to your own branch often, in steps that work. The Claude limit can run out in the middle, and only what is committed is safe. The working tree uses CRLF.

## What a new feature needs

- **Look and words:** plain English in the window, like the text around it. Comments are short and say why. Functions are small.
- **A new file for the window** in `src/renderer` loads by itself, it needs no list. New calls to the main process go through `handle()` in `src/main/index.cjs` and through `preload.cjs`.
- **A new stored value:** it is optional and left out while it has its usual value, so older projects stay the same byte for byte. `validatedProject()` in `src/main/project-check.cjs` lets only known values through. Put the cleaning function next to the others in `project-model.js`.
- **Preview and export agree.** The picture has one painter for both (`picture-painter.js`). Sound is played with Web Audio and exported with FFmpeg, so compare the two in a test.
- **Every edit is one step of undo** and goes through `commit()` in `editor.js`.
- **The AI can use it too:** the edit in `claude-edits.js`, its description in `claude-guide.cjs`, a new tool in `claude-protocol.cjs`. The AI never cuts footage by itself.
- **The app stays small.** It will be published, and the installer has to stay small (196 MB in 1.32.0, 144 MB in 1.33.0, 147 MB in 1.34.0 to 1.38.0, at most 150 MB: `scripts/check-size.cjs`). Draw with code. No new pictures, videos, sounds, fonts or programs inside the app. Anything big becomes an optional download in the app (`packs` in `src/main/extras.cjs`), and only after the user's yes.
- **Looks for the graphics chip** (warps, page turns, liquid, paint) use `shade()` in `src/renderer/picture-shader.js`: one piece of GLSL each, the same in the preview, the cards and the export.
- **It stays fast.** Nothing heavy runs on every frame or on every edit.
- **A test** that measures a result, not only that something was called.
- **The manual:** the section about your feature in `docs/manual.md`.

No downloads, no new packages and no online services without the user's yes.

## Pieces to build on

- **Timeline:** only what is near the view has an element. Ask the project (`trackEntries`, `selectedClips`), never `querySelectorAll('[data-clip]')`. A clip on the timeline is `.timeline-clip[data-clip="…"]`. If something new changes how a clip looks there, add it to `signOf` in `timeline.js`.
- **Several timelines:** the open one is in the usual fields, the closed ones in `project.timelines`. For "is this file used?" ask `rowsOfAll()` or `everyTimeline()` (`timelines.js`). A new field that belongs to the whole project goes into `shared` there.
- **Library, rows, markers:** `markFiles()` and `mediaList()` in `media-library.js`, `changeRows()` and `duplicateRow()` in `rows.js`. Read markers through `allMarks(project)` (`markers.js`), because some lie on clips. `paintColors()` draws the eight colors.
- **Parts of a file:** `insertPart()` in `source-edits.js` puts the marked part of a file on the timeline in four ways. What a project knows about a file is in `itemInfo[assetId]` and changes through `withItemInfo()`: more about a file (folder, stars, color) goes there too.
- **Trimming:** everything in `trim-tools.js` takes a project and gives a new one, with linked sound in step. A new way to drag is one entry in `dragTools` and one in `forDrag` (`drag-tools.js`).
- **Cuts and transitions:** `cutPairs(track)` gives the cuts of any video row. On upper rows a transition has to keep see-through places empty: `comeIn` and `onPictures` for drawn kinds, `ground`, `cover` and `dark` for the graphics chip. `scripts/check-transitions.cjs` checks all kinds.
- **Masks:** a new ready shape is one name and one maker in `mask-shapes.js`. Everything in `mask-tools.js` takes a clip and gives a new one; `swapMask(clip, i)` puts another mask first for code that knows only `clip.mask`. Ask `maskIndex(group)` for the keyframes of a mask, never `startsWith('mask.')`. Whenever a clip gets another file, `notFollowing(clip)` takes the ways of the old one out.
- **Screens and devices:** `standing()` in `corners.js` says where a picture stands, with its corners, its turn in space or the screen it sits on. A new device is one entry in `parts` and its drawing in `devices.js`, a new move in space one line in `space-moves.js`. `pen-stage.js` is a layer over the preview for points to drag. Fields in the Screen settings only need `data-form="card.round"`.
- **A new field of a picture** also belongs into `soundPart()` in `cameras.js`, `lookKeys` and `partKeys` in `editor.js` and `bare()` in `color-eye.js`.
- **Measuring canvases:** read them back through a canvas with `willReadFrequently: true`. Otherwise everything gets 5 to 20 times slower after about 100 reads.
- **Preview quality:** `paint({ …, part })` gets 1, 0.5 or 0.25. Sizes that follow the canvas need nothing, smallest sizes in points do. New looks go into the list of `scripts/check-quality.cjs`.
- **Library cards:** `playWhile(card, play, rest)` in `card-play.js` for everything that moves, `createCardQueue()` for drawing only what is seen. If the usual moment of a new look shows little, name a better one in `card-moments.js`. `extra` and `shown` of `editing-library.js` let a file add its own part to a tab.
- **Stickers:** a new kind in the tab adds its button to `.sticker-kinds` and listens there for "filtered" (`emoji-cards.js`).
- **Captions:** draw what `drawnCaption(cue, look, show)` gives, never `cue.text`: a caption can carry two languages and lines of different sizes.
- **Fonts:** `fontPicker.dress(select, none)` puts the font list in front of a `<select>`. `fontsIn(project)` finds every `font` in a project, so an export waits for fonts that still have to be loaded.
- **Moving pictures:** the media have `moving`, and a clip plays them only with `moving: {}`. Whoever makes a clip from media has to set it.
- **Optional parts:** every entry of `packs` needs `source` and `license`, and its maker a line in `notices` of `online-sources.js`. Single files come through `online-files.cjs`.
- **Second screen:** the window gets a copy of `#video` right after every picture (`picturePreview.onDraw`) and of everything in `#text-stage`. What belongs to the video goes into one of the two, handles and guides next to them. A check with full screen needs `scripts/look.cjs`, which switches it off, or it would show up on the display.
- **Past edits:** `commit()` stays as it is. The name of a step comes from the project before and after it (`edit-names.js`). A new field of a clip is one line in `settings` there, a new field of the project one line in `projectEdit()`; without it the list says “Changed the settings of …”.
- **Search (Ctrl+K):** new commands, menu entries, library cards and settings with a label are found by themselves. Other names, also Arabic, are one line in `other-names.js`. Why something is gray is in `whyNotCommand`, `whyNotMenu` and `whyNotLibrary` (`search-entries.js`). A new window needs one line in `buttons` of `command-search.js`, a new state in which nothing may open one word in `blocked` (`editor.js`). `scripts/check-search.cjs` tests it.
- **Layouts and templates** are lists of data: `layout-library.js` and `template-library.js`. Their words are explained at the top.
- **Export formats:** a new kind of file is one entry in `export-kinds.js` (its steps, ending, ways for captions), its coding in `videoCoding()` of `export-formats.cjs`, and an option in the export window. `renderRaw()` gives FFmpeg the drawn pictures untouched, with or without background. `sizePlan()` in `file-size.js` says what fits into a file size.
- **Sound by kind:** `soundPartOf(track, assets)` says whether a row holds voice, music or effects. A corrected row has `soundPart`.
- **Other editors:** `plain()` in `handover.cjs` gives the timeline in whole pictures. What a new feature cannot hand over needs a line in `handover-notes.js`.
- **Without internet:** `scripts/stand-in.cjs` and `CUTROOM_ONLINE_URL` for the hidden app. With Mozilla's files in a folder, `CUTROOM_TRANSLATOR=<folder>` tests the real translator.
