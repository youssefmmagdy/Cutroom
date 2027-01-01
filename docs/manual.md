# Cutroom manual

Cutroom is a local Windows video editor. Each video card includes its source audio, and imported audio sits on separate tracks. Cutroom opens to your **Projects**, each with a cover, its name, its length, and the day of its last edit. Create a project there, search by name, open a project file, or edit **The North Coast** sample. The x on a card takes it off the list and leaves its file alone.

## Open the app

- Install the newest **Cutroom-Setup** from the [Releases page](https://github.com/youssefmmagdy/Cutroom/releases), then open Cutroom from the Start menu.
- The installer has only the app. Speech recognition for captions (1.1 GB), the tools for people and faces (26 MB), the part that takes voice and music apart (68 MB) and the offline translator (26 to 122 MB for a language) are downloaded inside the app, the first time you use them or from **Optional parts** on the Projects page. A stopped download goes on where it stopped. After that they work without internet, and you can remove them again.
- To run from source on Windows x64, install Node.js and run `npm ci`, then `npm start`. The first launch downloads the media, caption and person engines and their models if needed.
- To rebuild the Windows installer, run `npm run package`. It stops when the installer grows over 150 MB. Then try the finished program, unseen and unheard: `node scripts/check-packed.mjs "dist/win-unpacked/Cutroom.exe"`.
- Run `npm test` for media export and timeline tests after setting up the media engine.

## Make your first edit

1. Choose **Create project** and import media from disk into the library. Click **+** on a card to add it at the playhead, or drag it to any place on the timeline. Rows appear by themselves.
2. Scrub the ruler or click an empty area of the timeline to move the playhead. Click clips to select them and drag to reorder them. Drag either edge of a clip to trim it, with its new length beside the pointer. **I** and **O** start and end the selected clip at the playhead. Press **Ctrl+B** or **S** to split at the playhead, **Q** to remove everything left of it in the clip, and **W** to remove everything right of it. These act on the selected clip or caption, or on the main video when nothing is selected.
3. To put a video on top of another, move the playhead over the main video and click **+** on the new one, or drop it on the upper part of the main row. With the playhead at the end of the main video, **+** continues it. Click the name of the main row first to add between its clips. Use the track controls to lock, mute, hide video, or change the order of the rows. Trimming or deleting a main-track clip closes the gap on that track. Enable **Ripple other tracks** to move later clips and captions along with the main edit.
4. Set the format and the background of the video with the **Canvas** button under the preview, next to the mute button. Then select a clip to edit its transform, playback speed, or duration at the top right. Enable **Preserve pitch** to keep the original pitch when changing speed.
5. Cutroom saves projects automatically. Use **Ctrl+S** for an immediate save, **Save as** for a copy, or **All projects** in the project menu to return home. New projects are stored in Cutroom’s app data. Edited projects from earlier releases are saved as upgraded copies. Use **Locate file** if a source moves.
6. Click **Export video**, choose the settings, then save the file. Export composites the visible picture tracks in order and mixes the enabled audio.
   - **Made for** fills in the settings for Instagram Reels, TikTok, YouTube Shorts or YouTube, for a small file to send, or for further editing. The window opens with the settings you used last.
   - **Format**: H.264 plays everywhere, HEVC makes a smaller file, GIF makes a short loop without sound for chats and websites, and WAV or MP3 saves only the sound. A GIF can be 60 seconds long at most, and its file grows quickly. AV1 makes the smallest files. It is in the list only when the graphics chip of your computer can make it.
   - **Largest file size** keeps an MP4 under a number of MB. The picture becomes smaller only when it would look poor otherwise, and the window tells you before you export.
   - **Presets, several files at once** saves your settings under a name. Tick several presets, and each becomes a file of its own in one folder. Your presets stay on this computer.
   - **Captions** can be a part of the picture, a track that the viewer switches on and off, or SRT and VTT files beside the video. Captions in two languages become two tracks or files.
   - **Review copy** is a small video with the time code, the name of the project, the date and your own text over the picture.
   - **Resolution** goes up to 4K, and 4K footage keeps its full detail. The window tells you when your footage is smaller than the size you chose.
   - The window tells you when something in the project is broken, and **Show me** opens the list. When your markers have names, **Copy them** copies the chapters for YouTube.
   - **Part** exports the whole video, the selected clips, the part between two markers, or a time range that you type.
   - You can keep editing, or open another project, while files are being made. The button at the top shows the progress, the time left and the files that wait. Each file shows the project as it was when you exported it.

### Files for professionals

- **For further editing** makes a MOV file in ProRes or DNxHR with uncompressed sound. These files are large and keep nearly the whole quality. ProRes 422 is the usual choice, and Proxy, LT and LB are smaller. Most phones and websites do not play them.
- **Without background** leaves the background out and keeps everything without a picture see-through: as ProRes 4444, as a small WebM, or as PNG pictures in a folder.
- **Voice, music, effects apart** makes three WAV files of the same length (48 kHz, 24 bit). Played together they are the finished sound. Cutroom guesses which row is what, and you can correct it in the export window.
- **Go on in another editor** saves the timeline for Final Cut Pro and DaVinci Resolve (FCPXML), for Premiere Pro and Resolve (XML), or only the cuts of the main video (EDL). Files, cuts, rows, even speed, volume, place, size, turn, dissolves, markers and plain titles come along. Colors, filters, masks, effects, animations and captions do not. The window lists what is missing in your project, and a text file in the folder says it again.
   - Cutroom can copy the used files into the folder, and add the finished video to compare with.
   - The timeline files follow the published formats. They were not opened in Final Cut Pro, Premiere Pro or Resolve, so look them over there.

### Your work is safe

- **Earlier versions** in the project menu lists dated copies of the project: the last 20, taken a few minutes apart, and one for each day of two weeks. A copy opens as a new project.
- A damaged project still opens. Cutroom names what it had to leave out, never changes the damaged file, and offers the last whole copy.
- Cutroom runs once. Starting it again, or double-clicking a `.cutroom` file, uses the window that is open. If another program changed the project file, Cutroom warns you and does not overwrite it.
- If the window stops, it opens again with the project as it was last saved. Errors are written to a log on this computer (**Show the error log**) and are never sent anywhere.
- **Pack project** copies the project and all its files into one folder that opens on another computer. **Find missing files** searches a folder for everything that was moved.

HDR videos from phones are converted to ordinary colors, in the preview and in the export, so they do not look gray and pale.

Cutroom imports MP4, MOV, M4V, MKV, WebM, AVI, MPEG, and MTS/M2TS video, PNG, JPEG, and WebP pictures, moving GIF, WebP and PNG pictures, and MP3, WAV, M4A, AAC, FLAC, Ogg, Opus, AIFF, and WMA audio. Cutroom prepares a compatible preview for sources the player cannot decode directly. Edits leave the original files intact.

## Record the screen or the camera

Press **Record** on the Projects page or beside **Import media** (Ctrl Shift R). Choose a whole screen, one window, or only the camera. Beside it you choose the microphone, the camera, the sound of the computer, 30 or 60 pictures a second and a countdown. Cutroom remembers all of that except which window it was.

- **While it records,** Cutroom steps aside and a card at the bottom right shows the time, with **Pause**, **Stop** and **Discard**. After three seconds it shrinks to a small button with a red dot. Click it for the card. While you pause, the card stays, and you can drag it to another place. Neither is in the recording. **Ctrl F9** stops from every program, and only while a recording runs.
- **When you stop,** Cutroom asks what to do next. **Edit it** goes on with the recording on the timeline. **Save as a video** opens the export window for the recording alone and makes one file of it, with the camera and all sounds. The recording stays in the project in both cases.
- **On the timeline** the screen lies on the main row, the camera above it as a small round picture, and each sound on its own row. They are linked, so a cut goes through all of them. Unlink them with Ctrl Shift G. Cutroom cuts nothing.
- **Suggested zooms:** where the pointer stayed at one place, Cutroom offers a zoom. Switch off what you do not want, choose a strength and press **Add**. They are ordinary items, and one undo takes them all back. Open the list again with a right-click on the screen clip, **Suggested zooms…**. For a single window this works only when it fills its screen.
- **Nothing gets lost:** the recording goes to the disk while it runs. After a crash the next start offers what was saved. With less than 2 GB free it stops by itself and keeps everything.

What is stored: every recording has a folder in `%APPDATA%\Cutroom\recordings\screen` with the videos (MP4), the sounds (M4A), `pointer.txt` with the places of the pointer, and `recording.json` with what is in it. Nothing leaves this computer, and key presses are never recorded. Projects use these files, so delete a folder only when no project needs it. The camera and the screen are open to Cutroom only while the recorder is. The AI cannot start a recording.

## Start from a template

- **Templates** in the library turns your videos and photos into a finished video. There are 52, in groups with a search: fast, calm, selling, social, travel, food, sport, family, Ramadan and Eid, business, before and after, top list, steps and quotes. Each has its own cuts, movements, transitions, look and texts, and many show several pictures at once. They fit wide, upright and square videos and never bring music. Mark some media first to use only those, or it takes everything in the library. The new clips start after what is on the timeline, and what is there stays as it is. Their sound is off. Choose another template right after to swap it. Everything it adds is a normal clip, so change the example words to your own.
- **Text** has 148 text templates in groups with a search: titles, openings, chapters, names, places, quotes, lists, charts and numbers, sales, reviews, polls, chats, news, food, travel, sport, family, Ramadan and Eid, and endings. Each one is made of several texts and shapes on rows of their own, and you can change, move or delete every one of them. Rest the mouse on a card to see it move. Click one to add it at the playhead, or drag it to the timeline, then change the words.

## Show several pictures at once

**Layouts** in the library has 62 ready ones for two to nine videos or photos: halves and thirds, one large with small ones, grids, magazine pages, a speaker with a screen, slanted parts, circles, hearts, cards and loose photos. The small drawing on a card shows where each picture goes.

- Select the clips with **Ctrl** and a click, then click a layout. Or right-click them and choose **Layout**. With nothing selected it takes the pictures at the playhead. If the number is wrong, Cutroom says how many it needs.
- Clips that follow each other move to rows above the first one and start together with it. Nothing is cut and every clip keeps its sound, so mute the ones you don't want to hear. One **Undo** takes it all back.
- The clips stay as long as they are. When one ends sooner, its place is empty from there on, and Cutroom tells you when.
- **Gap** and **Roundness** work on every layout, also right after you chose one. Slanted parts, circles and hearts keep their own edges.
- **Give every picture the next place** lets the pictures change places, until you like it.
- Faces stay in the picture. To choose another part of a picture, use **Crop and flip** on the right.

In our test nine videos at once played at about 50 pictures a second, but large ones skip some of their own pictures in the preview. The exported video has them all.

## Cut a talk like a text

**Speech** in the library writes down what people say. Then you cut the video by its words.

- Press **Write down what is said**, once for each video. It takes one to two times as long as the video, and everything stays on this computer. After that the words are there at once, in other projects too.
- Select words and press **Delete** or **Cut**. Picture, sound, captions and texts stay together, and the cut goes into the quiet between two words. **Keep only this** cuts everything before and after. A click on a word goes to its place, and the words light up while the video plays.
- **Pauses**, **Filler words**, **Repeats** and **Other sounds** mark what the talk can do without: silence, “um” and “امم”, earlier tries of a sentence that is said again, and short sounds without a word. What would go is red, in the text and on the timeline. Nothing goes before you press **Cut all marked**. The two numbers below set from which length a pause counts and how much of it stays, so nobody sounds rushed.
- **Find words** goes to every place where something is said.
- **New video** opens the selected words as a project of their own. **Short 9:16** does the same as an upright video that fills the screen, with word captions. The long video stays as it is.
- With more than one recording, **Who is talking** chooses whose words and pauses count.

## Moves

**Moves** in the library has 82 finished moves that good editors use, separated into groups for video, images, transitions, story, text, audio and endings, with a search. They are made of normal clips, keyframes, texts and sounds. Put the playhead at the right moment and click a card. Every part can be moved, changed or deleted, and **Ctrl+Z** takes the whole move back.

- **Video:** Crash zoom, Punch-in, Slow push, Pull back, Hit, Focus pull, Rewind bounce, Mirror move and **Second camera**, which brings every second shot of a talking video a little closer.
- **Images:** Snapshot, Photo burst, Picture on a stage, Three windows, Pan across picture, Picture rises and Picture frames. Image moves target the selected picture when one is selected.
- **Transitions:** Whip, Glitch cut, Warp cut, Turn the page, Soft fade cut, Push cut and Whip back cut, each with its cut and sound.
- **Story:** Meet the character, Record scratch, Flashback, Silence before the hit, Build-up, Smash to black, Where and when, Film moment, Long, long ago, Daydream, Nerves, Awkward silence, Color comes back, Lightning, Caught on camera and more.
- **Talking:** 3-second hook, Count the points, Look here, One big word, Words on black, 3, 2, 1, Wrong!, Right!, Bleep a word, This or that, A message arrives, Ask the viewer, Price drop, Celebrate, and the two sound cuts **Hear it first** (J-cut) and **Let it finish** (L-cut), where the sound of one clip runs under the picture of the other.
- **Ending:** Soft ending, Endless loop, To be continued, The end, Switched off, Follow for more and Next time.

A move never cuts your footage away. What looks like a second picture is a copy that lies above the video.

## Check the video before you share it

**Check** in the library looks through the whole project. On top is what is broken: black gaps, missing files, flickers of a few frames, cuts through a word, clips that are much louder than the others, music that covers a voice, a logo that stops too early, sample words that are still there, and texts that are gone too soon or lie under the buttons of the apps. Below are ideas, such as silence at the start, black bars, or a shot that stays for a long time.

Click a place in the list to go there. Many findings have a button that repairs them, and **Ctrl+Z** takes that back. The list stays up to date while you work.

## Brand kit

**Brand kit…** in the project menu keeps your colors, one font and your logo for every project, on this computer. New texts start with the font, and every color field offers the colors. **Use on all texts** gives the font and the first color to the texts and captions of the open project. **Put the logo on this video** adds it in the corner you chose, from start to end.

## Several timelines

One project can hold several timelines, such as the long video and a short of it. They share the files of the library, and each has its own rows, captions, markers and format.

- **Add a timeline** in the project menu adds an empty one. From then on, tabs stand above the timeline: click one to open it, double-click it to rename it, drag it to another place, and right-click it for the rest.
- To make a 9:16 version of a 16:9 video, open the format menu below the preview and choose **Copy it as**. The copy frames every picture anew and keeps heads in view where it finds them. Look through it once: every picture can be moved. The first timeline stays as it is.
- Undo works across timelines and opens the one where the edit was made. Deleting a timeline can be undone too.
- With more than one timeline, the export window lets you tick which ones you want. Each becomes a file of its own.

## Sorting your files

The tools for this appear in the library as soon as there are eight files, or a folder.

- Make folders, and one more level of folders in them. Drag files onto a folder, or right-click them.
- Search by name and note, show only some files, such as those you have not used yet, change the order, and switch between cards and a list.
- Right-click a file for one to five stars, a color, or **Details**. There you can write a note, and see the facts of the file and every place where it is used. Click a place to go there.
- Show **Not used yet**, then press **Remove what is not used** to clear them out together. It first shows the files. One that is used in another timeline always stays. Nothing is deleted from your disk.
- When files were moved, find one of them. Cutroom then offers the others from the same folder if name, length and picture size fit. It asks before it takes a file that is different.

## Rows

Rows work like layers: the row above covers the row below, in the preview and in the export. Video, text, filter, effect and audio rows can stand in any order.

- While you drag, the timeline already shows the result: clips make room, and the dashed item is where yours will land.
- Drag a clip, or a card from the library, onto the line between two rows to make a new row there. The same happens when it has no room on the row, or when the row is for something else.
- Point at a row and click **+** at its top or bottom to add an empty row above or below it. New items of that kind go there. A row that loses its last clip goes away by itself, and **Undo** brings both back. Click the name of a row to choose it, or to let it go.
- Drag a row by its name, or use its arrows, to move it.
- Double-click the name of a row to rename it. Right-click it for a color, a small, usual or large height for this row or for all, and a copy of the row with its clips.
- A filter or effect changes every picture on the rows below it. It does not change text. Captions always stay on top.
- A trimmed edge stops at the next clip on the row.

## The settings of a clip

Click an item on the timeline and its settings open at the top right, sorted into tabs in one row that scrolls. A video has Video, Audio, Speed, Animation, and Adjust, and Video is split into Basic, Remove BG, Mask, Screen, and Retouch. A sound has Basic, Voice changer, and Speed. A text has Text (Basic, Bubble, Effects), Animation, Tracking, and Text to speech. An effect or a filter has Basic and Mask.

Every slider has a number box: click the number to type, or use its arrows. The diamond at the end of a row adds a keyframe, and the small arrows beside it go to the keyframe before or after.

- **Transform** (in Basic) has the size, place and rotation of a picture. Use the sliders and arrows, type a number, or turn the dial, and line the picture up with the edges or the middle of the frame. Switch **Uniform scale** off to set the width and the height apart. The round arrow puts a section back as it was.
- **Mask** shows one part of the picture, in one of 33 shapes, in a shape you draw, or inside words (see **Masks**). Drag it on the preview to move it, and drag a corner to change its size. It can have a soft edge, round corners, or hide its inside instead. **Inside the mask** can also blur or pixelate that part, for a face or a number plate, and **Follow what is inside** keeps the mask on it while it moves.
- **Remove the background** (in Remove BG) leaves only the people in a video or a photo, without a green screen. It takes about two to four seconds for each second of video, up to 5 minutes at once. Thin hair and fast hands can lose a little of their edge. **Outline** adds a line or a glow around what is left, and around stickers and logos too.
- **Behind the person** (in Remove BG) puts a text, a blur, a dark layer or a background without color between the person and the rest. The person gets a row of their own, and anything you move between the two rows appears behind them.
- **Remove BG** also removes a green or blue screen.
- **Retouch** smooths and evens skin, brightens eyes and teeth, and adds lip color and blush. It stays on every face in the clip while it moves, and the shape of the face stays as it is. **Hide faces** blurs or pixelates them all. A face that is turned away or half covered can be missed, so watch the whole clip before you share it.
- **Text**: Basic has the font, size, bold, underline, italic, capitals and small letters, color, spacing, outline and place. **Bubble** puts one of 48 shapes behind the text, such as a speech bubble, and it grows with the text. **Effects** has the ready styles. **Save as preset** keeps your look there for other texts, on this computer.
- **Effects and filters** have a strength, an opacity and, when they move, a speed. Their **Mask** makes them work in one part of the picture only.
- **Blend** (in Basic) sets how a picture mixes with the rows below it, and its opacity. Its check mark switches both off and on again.
- Click a sticker, a text or a picture on the preview to get a box around it. Drag a **corner** to change its size, the round arrow to turn it and the × to remove it. It holds on to every eighth of a turn, and Ctrl turns freely.
- **Animation** has cards for how an item comes in (**In**), goes out (**Out**) and moves while it is shown (**Loop**): 91 ways to come in and go out and 46 loops for clips. **Length**, right below In, Out and Loop, makes an animation faster or slower, from 0.1 to 5 seconds, and plays it once after each change. The buttons above the cards show one group, such as openings, pieces, in space, liquid, light, glitch or slow camera, and the search finds a name. A slow camera goes once over the whole clip; a shorter **One round** makes it go farther. Rest the mouse on a card to see its movement. Choosing one plays it once on the preview.
- **Adjust** has sliders for light, contrast, highlights, shadows, color, tint, fade, sharpness, vignette and grain. **Auto adjust** measures the picture and sets them. Double-click a slider to reset it. Below them are color curves, wheels for dark, middle and bright tones, sliders for single colors, and LUTs. You can open your own .cube files, or **match** the colors of another clip.
- **Speed** can change inside a clip. Choose one of 23 ready curves or draw your own. **Smooth slow motion** makes new frames for slow clips. It takes about ten seconds for each second of Full HD video.
- **Improve picture** (in Basic) steadies a shaking camera and calms grain and flicker. Cutroom works on a copy, and your file stays as it is.
- **Reframe** (in Basic) keeps something in the middle, for example to turn a wide video into a tall one. **Keep the person in the middle** finds the person by itself. For anything else, click on it, and the picture moves with it.
- **Tracking** ties a text, a sticker or a clip on an upper row to a moving thing. Choose **Motion tracking** and click on the thing in the preview. It works best on something with edges or a pattern. **Head**, **Left hand**, **Right hand** and **Body** find a person without a click.
- **Motion blur** (in Animation) softens a clip while its animations and keyframes move it.

The **Adjustment** filter is a layer without a look of its own. It has the same color tools as a clip and changes everything below it.

### Masks

Open **Video**, **Mask** and click a shape. The first pictures are **No mask**, **Draw your own shape** and **Words**.

- **Draw your own shape**: click on the preview to set corners, hold and pull for a curve, and click on the first point to close it. **Enter** closes it too, **Backspace** takes back the last point, **Escape** stops.
- Change it afterwards: drag a point, click on the line to add one, press **Delete** to remove the chosen one, and double-click a point to make it round or sharp. A round point has two handles; **Alt** moves only one of them.
- **Change its points** turns a ready shape into one you can change like that.
- The diamond beside **Shape** sets a keyframe for the shape. It changes smoothly from one to the next. A point you add or remove changes in all of them.
- **Words** shows the picture inside a text, in any font of the app, Arabic too.
- **Add another mask** gives up to 8 for one clip, filter or effect. In the list you turn them on and off, change their order and remove them. **With the others** says whether a mask adds, takes away, or keeps only what both show. What happens inside, such as blurring, counts for all of them together.
- **Grow or shrink** moves the edge, **Soft edge** makes it softer.

### Screens, devices and small pictures

**Video**, **Screen** is for app videos and small pictures.

- **Ready looks**: a circle with a ring for a talking head, a rounded card, a frame and more, with one click.
- **Device** puts the clip into a phone, a tablet, a laptop, a desktop screen or a browser window, in six colors. It stays an ordinary clip.
- **Corners, border and shadow** has round corners, a border with its color, and a shadow with its strength, distance, softness, direction and color. With a mask the border goes along the mask.
- **Turn in space** turns the picture left and right, up and down. The buttons below are ready moves, such as **Slow turn** or **In from the side**. They set keyframes that you can change.
- **Four corners**: drag the corners on the preview, or a side between two of them. **Shift** moves them slowly.
- **Put on a screen**: place the app video on a row above a shot of a phone, a laptop or a wall. Drag its four corners onto the screen in the shot and press **Follow the screen from here**. It stays there while the camera moves, and Cutroom tells you where it lost the screen. Start at a moment when all corners can be seen. **Light of the shot** lets a little of the light on the real screen through.
- A finger in front of the screen: draw a mask around it on the app video and choose **Hide the inside instead**.
- The AI can do all of this too.

### Moving pictures

A GIF, a moving WebP or a moving PNG is a clip that plays. Import it with the button, drop it on the window, or paste a copied file with **Ctrl+V**. What is see-through stays see-through, also in an export without a background.

- It repeats for as long as the clip lasts, so drag its edge to any length. In **Speed**, set how fast it plays, from 0.1 to 10 times, and whether it plays **again and again**, **once** and then stays on its last picture, or stands still.
- Everything that works for a picture works here: place, size, masks, colors, blend modes, keyframes, animations. Finding faces and cutting out a person work only on pictures that stand still.
- Pictures up to 60 MB, 4 million pixels and 6,000 single pictures can be used. For something larger, make a video of it first.
- Projects from earlier versions look as before: their moving pictures stand still until you choose something else for **Play** in **Speed**.

## The preview on a second screen

The button with the two screens above the preview, or **Ctrl+Shift+P**, opens a window with nothing but the picture: no handles, guides or lines, and no sound of its own. It follows playing, scrubbing and every change.

- With a second display the picture fills it. With only one display it is a free window that stays on top.
- **F11** changes between full screen and a free window, which you can drag to another display. Cutroom remembers your choice for the next time.
- **Escape** in that window or the button closes it. It also closes when its display is unplugged. All other keys work there as in the editor, for example **Space**.

## Past edits

The clock beside Undo, or **Ctrl+Shift+H**, opens the list of what you did since the project was opened, newest first, with the time. Edits of the AI are marked with “AI:”.

- Click an entry to go back to that point in one step, or forward again. The picture and the timeline show it at once. If you go on working from there, what came after goes away, as with Undo.
- **Keep this state** saves the project as it is now under a name, such as “Before the client's changes”. It is in **Project menu › Earlier versions**, opens as a new project and is never cleaned up on its own.

The list goes back 200 edits. It starts anew when you open a project.

## Search for everything

Press **Ctrl+K** or click **Search** at the top. One field finds what the whole app can do:

- **Tools** with their keys, also those of the right-click menus.
- **Settings** of clips, texts, sounds, filters, effects, captions and the project. Cutroom opens the right place and lights the setting up.
- **The library:** effects, transitions, filters, animations, templates, stickers, layouts and sounds. **Enter** adds the chosen one, as a click on its card does. A sound goes to the playhead.
- **What was said:** the words of captions and texts. **Enter** moves the playhead there. **Said** without a word lists everything in order.
- **Places:** tabs, windows, chapters and your last projects.

Type in English or Arabic. Many names from other editors work too, and one wrong letter does not matter. Choose with the arrows and **Enter** or with the mouse, and close with **Escape**. What cannot be used now is gray and says why. Before you type, the things you used last are at the top.

If nothing is selected, a tool or a setting means the item at the playhead. Deleting and copying always need a selection.

## Selecting and navigating

- **Ctrl-click** media cards to select sources. Drag a selected card to add the selection at a timeline position, or use **Add to timeline** to add the group from the library.
- Drag from empty timeline space to select clips, titles, and captions across tracks. Hold **Ctrl** to add to the selection by dragging or clicking. Use **Ctrl+X**, **Ctrl+C**, **Ctrl+V**, **Ctrl+D**, or **Delete** to act on the selection, or right-click the timeline for the same actions. Right-click a text field to cut, copy, or paste its text. A sound plays when an export finishes.
- Use **Ctrl + mouse wheel** or two fingers on a touchpad over the timeline, the zoom slider, or **Ctrl +** and **Ctrl −** to zoom around the playhead. Click **Fit** or press **Shift+Z** to see the whole timeline. **N** switches snapping on and off, and **Ctrl+Shift+F** shows the preview on the full screen.
- Click the time under the preview to type a moment: `12.5`, `1:30`, or `+5` to go five seconds on.
- **Full**, **Half** and **Quarter** above the preview choose how finely the picture is drawn while the video plays. Choose a smaller one if playing is not smooth, for example with 4K video or many effects. The picture is full again as soon as you stop, and exports, covers and saved pictures are always full. The choice stays on this computer.
- Use a horizontal scroll gesture or **Alt + mouse wheel** over the timeline to move left and right.

## Watching a file before you use it

Point at a card in the library and click its small eye, double-click the card, or press **Shift+F** on a clip to see its whole file. It opens in a window of its own beside the preview, or as a tab in a small window. The project stays as it is until you put something on the timeline.

- Play with **Space**, or with **L** and **K**. Press **I** and **O** to mark the part you want, or drag the two edges of the strip. The marks stay with the file in this project, and **+** and dragging the card use only that part. Click the length to use the whole file again.
- **Insert** (**,**) puts the part at the playhead and moves everything after it along, on the other rows too. **Overwrite** (**.**) replaces what lies there. **On top** (**P**) puts it on a row above. **Fit** fills the range, or the gap at the playhead, and changes the speed for it.
- The three signs below the picture choose picture and sound, only the picture, or only the sound. You can also drag the picture onto the timeline.

## Trimming finely

- The arrow above the timeline, beside snapping, chooses what dragging does. **Ripple** trims an edge and the rest of the row follows. **Roll** moves the cut between two clips. **Slip** shows another part of the clip in the same place. **Slide** moves a clip between its neighbours, which get longer and shorter. **Stretch** makes a clip longer or shorter by changing its speed. **Esc** goes back to the normal pointer.
- **T** shows the two pictures beside the cut nearest to the playhead. Move the left side, the right side or both by 1 or 10 pictures, and press **Space** to watch the cut again and again.
- **E** brings the nearest cut, or the edge of the selected clip, to the playhead.
- **U** joins pieces that a split made, when they still run on in the file. The joined clip keeps the look of the first piece.

## Working with several items

- Drag from an empty place over the items, or **Ctrl**+click them. Then drag one, and all of them move with the same spacing. Clips of the main video move as one block. Drag an edge, and every selected item that starts or ends at the same moment gets the same new edge.
- **Ctrl+G** groups the selected items, so a click on one selects all. **Alt**+click chooses one item alone. **Ctrl+Shift+G** ungroups them. Captions move with a selection but do not stay in groups.
- **Detach audio** links the sound to its picture. Moving, cutting, trimming, freezing or changing the speed keeps them in step, also when something before them changes. To make the sound start earlier or later than the picture, use **Alt**+drag on its edge.
- **Shift**+drag inside a clip shows an earlier or later part of it in the same place. **Shift**+drag on an edge moves the cut between two neighbours, and nothing else moves.
- **Split scenes**, with a right-click on a video, finds the cuts in a finished video and splits it there. A cut between two nearly black shots can be missed.
- **Replace clip…**, with a right-click on a clip, puts another file in its place. The length, the place and the look stay.
- **Sync video and audio**, with a right-click on two selected recordings of the same moment, compares their sound and puts them in step, for example a camera and a separate microphone.
- **A** selects everything after the playhead and **Ctrl+A** everything. To close a gap, right-click it, or put the playhead in it and press **Shift+Delete**.

## The right-click menus

Right-click a video, a sound, a text or any other item on the timeline. An entry that cannot be used now is gray, and it says why when you point at it.

- **Copy attributes** (**Ctrl+Shift+C**) and **Paste attributes** (**Ctrl+Shift+V**) carry the look of one clip to others. On a video you can paste only the position, the color, the mask, the animation or the sound.
- **Edit** has the quick changes: split, delete left or right of the playhead, freeze, play backwards, mirror, rotate, crop and fill the frame.
- **AI edit…** opens the AI chat with a request about this clip, and you say what should change. **More AI tools** leads to the tools for people, the picture and the color.
- **Transcript** shows the words of the clip in **Speech**. **Generate audio** makes a sound from a description, or lets the AI choose fitting sound effects.
- **Separate audio** keeps only the voice of a recording, or only the music and sounds behind it, or puts both on two rows. The picture does not change: the sound of a video gets a linked row of its own. It takes about 10 seconds for a minute of sound, stays on this computer, and works for clips of up to an hour. **Back to the whole sound** undoes it at any time. Listen to the result, because a little of the music can stay behind the voice. It uses [Spleeter](https://github.com/deezer/spleeter) (MIT) through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0).
- **Extract audio** (**Ctrl+Shift+S**) puts the sound of a video on a row of its own.
- **Deactivate clip** (**V**) hides and mutes a clip without deleting it. Press **V** again to bring it back.
- **Trim clip…** opens a window where you see the whole file and choose the part to keep.
- **Export selected clips…** makes a video of only what is selected.
- **Save preset…** keeps the selected items with their looks as a card in **Templates**, for every project.
- **Restore LUT** turns flat, gray footage from a camera’s log mode into normal colors.
- **Range** marks a part of the timeline, with **Shift+I** and **Shift+O** at the playhead, **Shift+X** around the selection and **Alt+X** to remove it. The export window can export only the range.
- **Show variable speed animation** draws the speed of each clip on it as a line.
- **Link to media…** finds the file of a clip that was moved, and **Open file location** shows it in Windows.

A right-click on a file in the library adds it, shows where it is, or removes it from the project. **Delete** removes the selected files too, when nothing on the timeline uses them.

### Compound clips

**Create compound clip** (**Alt+G**) joins the selected items into one clip that you can move, cut and color like a video. It first shows a smaller temporary preview while Cutroom renders the full-quality clip in the background; wait for that render to finish before exporting. Double-click it to open it and change what is inside, then go back to the whole video. **Take compound clip apart** (**Alt+Shift+G**) puts everything back on the timeline. A compound clip that plays backwards or was steadied opens again after you undo that.

### Multi-camera clips

Film one moment with several cameras, select the videos, and choose **Create multi-camera clip**. Cutroom puts them in step by their sound and shows every camera beside the preview. Play the video and press **1** to **9** or click a camera: from there on you see that one. Hold **Shift** to change the whole piece instead. **Shift+C** shows or hides the cameras.

## Frames, guides and scopes

- A project has one frame rate, for cuts, steps, the time display and the export. It follows your first video. The button with the format under the preview changes it. The last number of the time counts frames.
- **J**, **K** and **L** play backwards, stop and play. Press **J** or **L** again for 2× and 4×. Backwards there is no sound.
- The grid button above the preview shows what the buttons of Instagram Reels, TikTok and YouTube Shorts cover, thirds and the center. The apps do not publish exact numbers, so the areas are approximate. Pictures and texts you drag hold on to the edges, the center and these lines. Hold **Ctrl** to move freely. Guides are never in the export.
- The button beside it shows **color scopes** for the finished picture under the playhead. **Brightness** goes from black at 0 to white at 100, from left to right as in the picture. **RGB** shows the three colors side by side. **Color** shows which colors there are and how strong. The line named **Skin** is where skin of every shade belongs, from very light to very dark, and the soft band beside it is how much people differ. When there is skin in the picture, the scope says whether it is on the line or leans to red or to yellow.
- **Shortcuts**, at the bottom right, lists every key. Click a key to change it.

## Edit with AI

Claude or GPT can work on the project that is open in Cutroom: read it, look at frames, and add captions, sounds, zooms, color, text, graphics and cards. Everything they add is a normal item on the timeline with a small orange dot. You can move, change, delete or undo it like your own. Both ways below are optional. Cutroom works fully without them.

### Chat inside Cutroom

1. Click **AI chat** at the top. A chat opens beside the timeline.
2. Choose **Claude** or **OpenAI**, paste your own API key from that company and click **Turn on the chat**. **Get a key** opens the page where you create one.
3. Type what you want, for example "Add a soft zoom on my face at second 4". **Enter** sends, **Shift+Enter** starts a new line, and **Stop** ends the work.

- **Skills**, below the message box, has 21 ready requests: finish the video, a stronger start, captions word by word, shorts from a long video, or the style of known editors, from MrBeast to a calm documentary. A click only writes the request into the message box, so you can change it before you send it. **Save my message as a request** keeps your own there. Apps that show the prompts of their tools, such as the Claude app, offer the same requests.
- The AI can also cut a talk like a text, make shorts as projects of their own, use the moves, caption looks, counting numbers and your brand kit, and look for problems with the same check. It cuts your footage only when you ask for that.
- The chat shows each step and the frames the AI looked at. Click a frame to go to that moment, or **Undo** next to an edit to take it back.
- Choose the model below the message box: **Opus 5.6** or **Sonnet 5.6** from Claude, **GPT-6.2 Sol**, **GPT-6.3 Astra** or **GPT-6.1 Terra** from OpenAI. Add the second company's key in the chat settings to have all of them. You can change the model in the middle of a chat. Between companies, the next model gets the text of what was said and reads the project again.
- The company charges your API account for what you use. The chat shows an estimate. Start a **New chat** for a new topic, because long chats cost more per message.
- Claude Max, Ultra and Team plans include monthly API credits that you claim on claude.ai. A ChatGPT plan does not pay for an OpenAI key. To use a normal plan, connect its app as described below.
- Your messages, the project's text and the small frames go to the company whose model you chose, and each key goes only to its own company. Video files stay on your computer. Both companies can keep what they receive for up to 30 days. If Claude's safety check declines a request, Anthropic can answer with another Claude model.
- Windows encrypts the keys for your account. Cutroom never writes them into a project. **Remove key** in the chat settings deletes one.

### From the Claude app or Codex

1. Install the Claude app or Codex and open it once.
2. In Cutroom, click **AI chat** at the top, then **Use the Claude app or Codex**, and **Connect** next to the app you use. Cutroom adds itself to that app's own list of local tools and changes nothing else there. It keeps a copy of the old settings file next to it.
3. Close that app completely, also from the icons next to the clock, and open it again. The window in Cutroom shows when it is linked.
4. Ask there for an edit while your project is open, for example: "Look at my open Cutroom project and add captions."

The Codex app, its command line and its editor plugin share one list, so one **Connect** covers all three.

### What to expect

- Each edit arrives as one undo step. If you changed something since the AI last looked, its edit is refused and it is told what you changed, so it cannot write over your work.
- **Watch AI edits**, at the bottom right and at the top of the AI chat, chooses whether you see the work. While it is on, each edit is played back on the timeline: a pointer goes through one row at a time, says what it does there, and the preview shows that moment. The edit itself is already done, so the AI does not wait for the replay. Press **Skip** to see the result at once. Click, scroll or press a key in the editor to take over. While you are working yourself, the view stays where you are.
- The AI searches the effects, filters, transitions, backgrounds, layouts, templates and animations by words, so you can ask in your own: “something like an old film”, “snow”, “a calm moving background”.
- You can also ask it to insert an exact part of a file, to slide or stretch a clip, or to join pieces. It never cuts or trims your footage unless you ask for that.
- While it is off, edits land without a replay. In the AI chat, **Watch** next to an edit still plays that one.
- It works in the timeline that is open. It can open another one, copy it in another format, sort files into folders, and use stars, notes and markers. It never deletes a timeline or a file.
- The AI never replaces a file on disk. Exports and covers always go to new files.
- The connection stays between Cutroom and the Claude and Codex apps of your Windows account, with no network port. What they read from the project, including the frames they look at, goes to Anthropic or OpenAI like anything else you share in a chat.
- **Disconnect** in the same window removes the entry. **Set it up by hand** shows the command and the settings for other setups.

## Keyframes

A keyframe holds a value at one moment. Between two keyframes the value moves on its own, for example from the left of the picture to the right.

- Press the diamond beside a setting to give it a keyframe at the playhead. Move the playhead and change the setting: the second keyframe is made for you. The small arrows beside a diamond go to the keyframes before and after. Each setting has its own keyframes, so a clip can move, turn and fade at different moments.
- These can move: position, scale, rotation, opacity, crop, volume, color, masks, the strength of effects and filters, the point of a zoom, and the position, size, rotation and opacity of text.
- The diamonds on the timeline are the moments with keyframes. Drag one to change its moment, press **Delete** to remove it, or use **Ctrl+C** and **Ctrl+V** to put the same values at another moment or on another item. **[** and **]** go to the previous and the next one.
- Put the playhead between two keyframes and choose under **Keyframes** how the value goes on: constant speed, smooth, slow start, slow end, or hold and then jump. Drag the two points of the graph for your own curve.
- The dotted line in the preview is the path of a movement. Its small points are equal steps of time, so it goes slowly where they are close together. Click a diamond on the path to go to that moment.
- Projects made with an older version keep their movements. Cutroom keeps a copy of the old project file, because older versions cannot open the new one.

## Sound

- **Volume line:** select a clip with sound and drag the white line on it up or down. Double-click the line for a point, then drag the points: the volume moves from one to the next. Double-click a point or press **Delete** to remove it. The line gives quiet volumes more room, because music under speech lives there.
- **Lower under speech:** select the music and press **Lower it under speech** under **Clip audio**. Cutroom listens to the other clips and makes the music quieter while somebody speaks. The result is ordinary points that you can move or remove. It cannot tell speech from other loud sounds in your videos, such as wind, so listen to the result.
- **Mixer:** the button beside the level meter, under the preview, has a volume for every track, a meter for each, and the loudness of the whole project. **Play as loud as the export** raises or lowers the preview by the same amount as the export, so the two sound alike.
- **Tone** has five bands from bass to air. **More even** brings quiet parts up and loud parts down. **Softer S** takes the sharpness out of S and T sounds. Double-click a slider to put it back.
- **Volume** is in decibels: 0 dB is the sound as it is in the file. **Normalize loudness** brings a clip to the loudness that social apps play at.
- **Enhance voice** lowers hum and hiss and evens the level. Use it for speech, not for music.
- The waves on the timeline show a hundred moments of every second. Zoom in to cut between two words.
- In the export, a sound that starts or stops at a cut gets a fade of four thousandths of a second, so it does not click.

### Sound tools for finer work

- **Crossfades:** a transition between two clips blends their sound too. **Blend the sound too** in its window turns that off. Two touching sounds on any row run over into each other with **Crossfade** in the right-click menu, or with the **Crossfade** slider under **Audio**. The extra sound comes from the hidden part of both files. Where there is little of it the crossfade gets shorter, and where there is none the cut gets a short fade. Transitions from older projects keep their hard cut until you turn the switch on.
- **Solo:** the headphones on a row, or in the mixer, let you hear only that row. You can choose several. It is only for listening: the export always has every row, and it is not saved. A sign above the timeline shows that it is on.
- **Left and right:** **Balance** turns down the other side, for a clip here or for a whole row in the mixer. **Play** repairs recordings that are heard on one side only: the left or the right side for both ears, both mixed, or swapped. **Check** finds such clips and offers the repair.
- **Sound while scrubbing:** you hear a short piece of sound while you drag the playhead or step through frames. The button beside snapping, or **Shift+S**, turns it off and on. Cutroom remembers it on this computer.
- **Whole rows:** the button at the end of a row in the mixer opens its balance, its tone and **Even volume**, which brings everything on the row to one loudness. This comes after the settings of each clip.
- **Loudness goal**, in the mixer: Social apps (−14 LUFS), Podcast (−16), TV (−23), or as it is. **Highest peak** is the limit that no moment goes over, usually −1 dB. The mixer shows the measured loudness, how much it changes, and the highest peak, compared with the goal.
- **Fill the silence with room tone**, under **Fit and fill**: Cutroom looks for a quiet piece in the recording and lays it under its gaps and muted places, on a row called Room tone. Press it again after more cuts, and the old filling is replaced. A recording in which nobody pauses, or with complete silence between the words, has no room tone to take.
- **Fit to the video**, in the same place, makes music on a sound row as long as the video, or as long as the range if there is one. The beginning and the ending stay, and whole bars in the middle go or come twice. What is left is made up with a speed change of 4 % at most. The result is ordinary clips. Without a steady beat, music that is too long fades out at the end, and music that is too short stays as it is. Cutroom only uses music that you have.

## Color

Select a clip and open **Adjust** at the top right. An adjustment layer (under **Filters**) has the same tools for everything beneath it. Nothing here changes a picture until you use it.

- **Before and after** (**Shift+D**, or the button above the preview) shows the picture without its color settings, LUTs, filters and adjustment layers. Masks, cutouts and positions stay. The arrow beside it puts both pictures side by side with a line you can drag. This is only for looking: exports, covers and the pictures for the AI always have their color.
- **Pick something white or gray** corrects a color cast. Click a white wall, paper or a gray shirt in the preview, and **Warmth** and **Tint** are set so that it has no color any more. Choose something that is not burnt out. If the light was so colored that the sliders end first, Cutroom goes as far as it can and says so.
- **Vibrance** makes weak colors stronger and leaves strong ones and skin nearly as they are. It is the gentle way to more color with people in the picture.
- **Change only one color** works on one color and nothing else. Click **Pick a color** and then the thing in the picture, or press **Skin**. Change its hue, saturation, brightness and warmth. **Show what it reaches** turns the rest gray while you look, and the ranges and **Soft edges** make it reach more or less. A clip can have four such colors.
- **Curves** has more kinds in its list: **Hue to hue**, **Hue to saturation** and **Hue to brightness** bend one range of colors, and **Brightness to saturation** makes dark or bright parts more or less colorful. **Pick from the picture** puts a point where the color you click lies. Gray stays gray.
- **Color that follows**: give a filter, an effect or an adjustment layer a **Mask**, put it on a face or a thing and press **Follow what is inside**. It stays there when you move, trim, zoom or speed up the clip beneath it. It belongs to that recording: where another picture is on screen, the layer rests, and the mask settings say so.
- **Brighten the face**, under **Video**, **Retouch**, does this with one click: it finds the largest face and puts a soft light on a layer of its own that follows it. Change the light under **Adjust** and the oval under **Mask**.
- **Reference pictures**: the arrow beside **Before and after** has **Keep this picture as a reference**. It keeps the picture at the playhead without texts, with a name, on this computer and for every project. Choose it under **Compare with** to see it beside your picture. **Match the color to it** gives the selected clip its light and color. The same pictures are in **LUTs and color match**.

The AI can do all of this too, for example "make only the red shirt a little darker" or "the wall behind me should be white".

## Text, transitions, and adjustments

- Open **Text** at the top left and click **Add text** to put text at the playhead. With a text selected, its styles, font, size, and colors are at the top right, with animations in the next tab. There are 148 styles in groups with a search, among them neon, fire, metal, gold, 3D, comic, paper and typewriter, and every font on your computer. **Outline color**, **Letter spacing**, **Rotation** and **Opacity** are under the styles. Drag the text into position in the preview, or enter **Position X** and **Position Y**. **Counting number** makes a number in a text count up or down: write “10,000 people” or “0:30” and tick the box. A 0 at the end makes a countdown.
- **Stickers** has 900 stickers. The buttons on top show one kind: **Shapes**, **Moving**, **Words**, **Drawn** and **Emoji**. The small pictures below jump to a group, the search looks through all of them, and the star keeps one in **Favorites**. **Moving** has 175 that pulse, swing or bounce, and they move in the list while the mouse is on them. **Words** has 51 moving words in English and Arabic, countdowns and still words. **Drawn** has 77 hand-drawn marks, such as arrows, circles, labels and speech bubbles: choose one of the six colors above them, and Cutroom remembers it. Click a sticker to add it at the playhead, or drag it to the timeline. Emoji look the way your version of Windows draws them.
- **Transitions** has 150 kinds with moving pictures, in groups: basic, camera, 3D, shapes, patterns, blur, liquid, light, glitch, color panels, and phone and photo. Click one to put it on the cut nearest to the playhead, or drag it onto a cut. They work on every video row, wherever two clips touch, and stay inside the size, the mask and the see-through parts of the clips. Click the sign on the cut to change its kind and length, or to put it on every cut of that row. A clip without spare footage holds its first or last frame.
- The star on a transition, effect or filter keeps it under **Favorites**. Drag the fade handles on a clip with audio, or enter fade durations in the Inspector.
- Drag the line between two sections to make the library, the settings, the chat or the timeline bigger or smaller. The preview takes the rest. Double-click the line for the usual size. Cutroom remembers the sizes.
- Drag a picture, video or graphic from any place on it in the preview to move it. A click selects it. Drag a corner to resize it. Something that reaches beyond the edge of the video can be taken there too, inside its frame. When the preview is magnified, dragging the main video moves the view instead. Click the percentage above the preview to see all of it again, then drag the video.
- Press **F** or click **Freeze** to hold the frame at the playhead. The sound pauses with it, and later items move along.
- The **Reverse** button plays a clip backwards. Press it again to turn the clip back. Clips can be up to 10 minutes long.
- Press **M** to add or remove a marker at the playhead. Clips snap to markers. Double-click a marker to give it a name, a color, a longer note, or a length when it marks a stretch. **Moves with the clip under it** ties it to that clip. You can also right-click a clip for a marker on it. The button beside the flag lists all markers, with a search, to go there, rename or remove them. The names are the chapters of your video, and **Copy chapters for YouTube** in the same card copies them for the description. YouTube needs at least three, the first at 0:00 and each at least 10 seconds long, and Cutroom tells you what is missing. In the list you can choose that only markers of one color become chapters. With music selected, **Mark the beats** puts a small marker on every beat, and **Cuts to the beat** moves the cuts of the main video to the nearest beat. The video keeps its length.
- Press **R** or the microphone button to record your voice while the video plays. Press it again to stop. The recording lands on an audio row.
- Over the preview, **Ctrl + mouse wheel** or two fingers on a touchpad make the picture bigger or smaller at the pointer. This changes only the view. When the picture is bigger than its place, the mouse wheel moves it up and down and **Alt + mouse wheel** moves it sideways.
- The **Zoom** effect moves in on a point you drag in the preview. At its end it zooms back out the same way. Set how strong it is and how long each way takes. **Zoom back** at 0 keeps the zoom until the end.
- **Camera shake**, **White flash**, **Dip to black** and **Glitch** are short effects for one moment. **Old film** and **Camcorder** change the look of a whole part, and **Progress bar** fills up along the edge, so people see how much is left.
- **Voice changer** has 53 effects in four groups: **Studio** (warm, bright, radio host, less boom, wide), **Characters** (robots, monster, ghost, helium, two voices), **Places** (church, cave, stadium, bathroom, behind a door) and **Devices** (telephone, walkie-talkie, television, gramophone, helmet). Search for one, star the ones you use, or tick **Apply to all** to give every clip the same voice. The length stays the same, so lips stay in step, and an echo ends with the clip. **Even volume** and **Clearer speech** help quiet recordings.
- **Ctrl+Shift+C** copies the look of a clip: color, position, volume, fades and voice cleanup. **Ctrl+Shift+V** puts it on the selected clips.
- **Place in** puts a picture in the top or bottom half of the frame, for a split screen. **Background**, under **Canvas** below the preview, fills the free space around pictures: with a color, a blurred copy of the picture in three strengths, one of 26 gradients (studio walls, skies, mixed lights), one of 28 patterns (dots, stripes, checks, paper, tiles) or one of 13 moving ones (drifting lights, waves, bubbles, rays). Hold the mouse on a moving one to see it move.
- **Audio** has its parts on the left: your files, your sounds, halal music, and 193 built-in sound effects in 14 groups, from whooshes and clicks to doors, machines, games and places. None of them is music. Click a sound to listen, and use the player at the bottom to pause or move through it. Press + or drag it to the timeline. The star keeps it in **Favorites**, and the search looks through all sounds.
- **Halal music** is the place for your own nasheeds and vocal backgrounds. **Add halal tracks** chooses files and keeps them ready for every project. Cutroom comes with no music of its own, so check that you may use a track in your videos. As music, the AI chat uses only your halal tracks.
- **Your sounds**, in the same place, keeps sound files for every project. **Add sounds** chooses files, and **Keep selected for all projects**, under **Import**, takes audio files you already imported. Cutroom copies them, so you can move or delete the originals.
- **Make a sound with AI** is optional and paid. Add your own ElevenLabs API key, describe a sound and choose its length. Cutroom shows the cost before you press the button, sends only the description, the length and whether it should repeat, and keeps the result in **Your sounds**. The AI chat cannot use it, so only you can spend money there.
- The picture button under the preview saves the current frame as a cover image.
- **Filters** and **Effects** add a layer at the playhead on their own timeline track. A layer changes every video track below it for as long as it runs: drag its edges to set the time range, set its type, strength and opacity at the top right, and press Delete to remove it. Overlapping filters on separate tracks stack, and higher tracks apply on top.
- The cards of filters, effects, transitions, moves and templates show the sea. A filter card is the photo after the filter, and with the mouse on it the picture changes once from before to after. Effects and transitions rest at their best moment, and with the mouse on them they play over moving waves until you leave. Keyboard focus does the same. **My video**, beside the search, shows every look on a frame of your own video instead, and **Sea** brings the waves back. Cutroom remembers it.
- In a narrow library the groups are one row above the cards: scroll it sideways with the mouse wheel. Pull the library wider and they stand on the left, with more cards beside them.
- The 156 filters are sorted into Bright, Portrait, Food, Nature, Sea, City, Night, Film, Cinema, Retro, Black and white, Pastel, Seasons, Travel, Product, Mood and more. Many color the shadows and the light differently, as film does. A strength of about 60% often looks more natural than the full one.
- The 252 effects are sorted into groups too. **Motion**, **Blur**, **Lens** and **Distortion** move and bend the picture. **Light**, **Weather**, **Nature**, **Particles** and **Party** lay something over it. **Retro**, **Glitch**, **Drawing** and **One color** change what it is made of. **Split** shows it several times, **Frames** puts something around it, **Intro and outro** opens or closes a shot, and **Progress** shows how much is left. Type a word such as “rain” into the search to find one.

### The look of texts

A title has these settings under its styles, and captions have them in **Appearance**. Each part is folded and off until you turn it on. All of it looks the same in the exported video, and Arabic letters stay joined everywhere.

- **Shadow**, **Glow** and **Gradient** each have their own colors and sizes. A gradient takes two or three colors in any direction.
- **Lines** sets the alignment, the space between lines and the width of the text. You can also drag the handle at the side of the text in the preview to choose where its lines break.
- **Curved text** bends the text up or down, from a light arch to nearly a full circle. With a width of its own a curved text keeps several lines. Long text gets smaller, so it stays inside the picture.
- A text has 86 ways to come in, 80 to go out and 33 movements that repeat, in groups. Many move letter by letter, word by word or line by line by themselves.
- In the animation tab, **Moves** decides whether the text comes, goes or repeats as a whole, by letter, by word or by line. Set how long it takes, how much the parts overlap, and where it starts: at the start, the end, the middle, or mixed. Arabic starts from the right. A text of more than 160 letters moves by word.

### Animated emoji

**Stickers** has a group **Animated emoji** with 881 moving emoji by Google, in groups, with skin tones, favorites and the last ones you used. The search field at the top finds them too, also without internet.

- An arrow marks an emoji that is not on this computer yet. Rest the pointer on it, or go to it with the keyboard, and it is loaded and moves. Most have less than 500 KB. After that it works without internet.
- Click one to add it at the playhead, or drag it to the timeline. It is an ordinary clip: size, place, keyframes, masks and speed work as for a picture. **Pack project** takes it along.
- The license (CC BY 4.0) asks you to name Google where you publish the video. **Copy credit line** copies the words for the description.

### Fonts

The list where you choose a font for a text, the captions or the brand kit has 96 fonts from Google Fonts next to the ones of Windows, 38 of them Arabic. Every name is drawn in its own letters, and there are groups and a search.

- A font with an arrow is not on this computer yet. Choose it, and it is loaded, checked and used at once. After that it works without internet.
- When a project needs a font that is not here, Cutroom says so and offers to load it. Until then a similar one is shown. An export starts only when all fonts are there, so the video has the letters you chose.
- All of them are free for every video (Open Font License or Apache License 2.0). The AI can choose them too.

### Shapes for product demos

**Stickers** starts with **Pointers and shapes**: arrows that draw themselves, lines, boxes, frames, rings, a click ring, markers, numbered steps, speech bubbles, a spotlight and a magnifier. Click one to add it at the playhead. A shape is moved, resized, turned, animated and given keyframes like a text.

- Drag the points on the shape in the preview: both ends of an arrow and the point that bends it, the tip of a speech bubble, the sides of a box, a spotlight or a magnifier.
- At the top right are its fill, line, dashes, round corners, arrow heads and size. Shadow, glow, gradient and opacity work as for a text.
- **Drawing itself** sets how many seconds a shape takes to draw itself, and to go away again. At 0 it is there at once.
- **Spotlight** makes everything around a place darker. **Magnifier** enlarges the videos and pictures under it, not the texts.
- A numbered step and a speech bubble grow with their words. A step with Arabic words has its number on the right.
- The AI can do all of this too. Ask it, for example, to point an arrow at a button when you talk about it.

## Automatic captions

Open **Captions** at the top left and click **Auto captions**. At the top right, choose Arabic, German, English, or **Auto detect**, then click **Generate**. The first time, Cutroom asks you to download speech recognition. Then it transcribes the enabled timeline audio offline, including standalone clips. Captions appear in the preview and on their own timeline lane. Every word gets its own time from the speech engine, so the marks sit on the voice. This takes longer than in earlier versions, one to two times as long as the video.

**Ready-made looks** change all captions with one click: **Punch**, **Word box**, **Bounce**, **Karaoke**, **One word**, **Typed**, **Marker**, **Neon**, **Film**, **Easy to read** and many more. There are 203 in 15 groups with a search, and every card shows its own line in English and Arabic. **Show at once** chooses how much is on screen: whole lines, short lines, two or three words, or one word. A name and **Save** above the cards keep the look of your captions as a card of your own under **Mine**, in every project.

Select a caption in the list or timeline. Text and valid timing changes appear as you type, and Cutroom saves them automatically. To turn one caption into two, place the text cursor between the parts and choose **Split at cursor**. Cutroom estimates the split time from the text.

On the timeline, drag a caption to move it, or drag either edge to change when it starts or ends. Captions can run at the same time: they get rows above each other on the timeline, and a caption that joins another moves to a free place on screen so both can be read. Drag it in the preview to put it anywhere else. With a caption selected, move the playhead inside it and press **S** to split it there.

Open **Appearance** to change the selected caption's alignment, scale, font, color, and style. Use the **Horizontal** and **Vertical** sliders for fine positioning, or drag the caption in the preview while the Captions panel is open. Tick **Apply to all captions** and each change goes to every caption: style, font, color, size, position, animation and presets. Only the setting you change is copied, so captions keep the rest of their own look. **Copy look to all** gives every caption exactly the look of the selected one. Use **Edit track defaults** to change the appearance inherited by captions without their own settings.

**Spoken word** in **Appearance** chooses how the word that is said stands out: another color, a box behind it, larger, or filled from the left like karaoke. **Key words** always have the highlight color, and **Find key words** suggests them: numbers, strong words and what the video is about. Save the look as a named preset to reuse it in other projects. Use **Find** and **Replace all** in **Text & timing** to correct repeated text. Regenerate captions when you want fresh word timings.

Use **Regenerate** after changing cuts that affect speech timing. In the export window, **Part of the picture** keeps the look of every caption, and the other choices save only the words. **Load SRT or VTT** replaces the captions with the ones from a file, also from older Arabic files. **Save SRT** exports text and timing to a UTF-8 `.srt` file.

### Two languages

A caption can carry its translation as a second line. **Translate** in the captions panel fills it for all captions at once, or puts the translation in the place of the text. It shows how far it is, **Stop** keeps what is there, and one **Ctrl+Z** takes everything back. Pressing it again translates only the captions that are still missing. There are three ways, and the panel offers those that are ready:

- **Claude or ChatGPT**, with your own API key from the AI chat. The best choice, above all for Egyptian Arabic and other spoken dialect. Only the text of the captions goes there.
- **Speech recognition** listens to the video again and writes it in English, on this computer.
- **Offline translator**, an optional free download for each of 15 languages. It works without internet and also understands Egyptian Arabic. It translates every caption on its own, so read the result through once. Two languages without English go through English.

**Translate new captions into** does the same right after captions are generated. You can also type or correct every translation yourself, below the text of the caption. **Languages in the video** shows both, only the first or only the second. **Second language** in **Appearance** sets the place, size, color and font of that line. Beside **Save SRT** you choose the languages of the file. Captions of one or two words become short lines when they get a second language.

## Reading aloud

- **Text to speech** in the Audio library reads a text with a voice of Windows and adds it at the playhead. **Read it aloud** on a text, and **Read aloud** in the captions panel, use the same voice. To add voices and languages, open the Windows settings, **Time & language**, **Speech**. The text stays on your computer.

## Bundled sample

`assets/sample` contains three MP4s and JPEG covers. The built-in ImageGen tool generated the stills using these prompts. The sample MP4s animate the stills and include synthesized surf ambience.

- **Basalt coast** — Create one single wide 16:9 1920x1080 cinematic photorealistic landscape video keyframe to be bundled as the sample clip for a professional indie desktop video editor. An Icelandic coastal sea stack at sunset: tall jagged dark sea stacks on the left and left-center rising out of a black volcanic beach, foamy teal Atlantic water winds from the lower right toward the cliffs, black pebbled shoreline across the foreground, a slim distant grassy headland on far right, cloudy golden peach sunset sky. High-end travel film 35mm still, deep black volcanic stone, cyan-gray water, muted orange sky, soft atmospheric sea mist, realistic small details, moody dramatic color grade, strong silhouettes, no people. Low wide camera from the shore, grounded composition with sky on top 40 percent and banded surf below. Fill entire frame, photo only, no text, no logos, no borders.
- **Atlantic surf** — Create one wide 16:9 cinematic photorealistic Iceland travel film keyframe, an aerial drone shot looking steeply down at dark teal Atlantic waves breaking in tight white foam bands across a black volcanic sand beach, diagonal shoreline from bottom left to upper right. A few dark basalt boulders scattered on black beach upper left. Evening after sunset, muted petrol-blue teal, slate, charcoal; realistic small textures and moving-looking surf; dramatic moody professional landscape grade. Single wide photograph, no collage, no text, no lettering.
- **Golden headland** — Create one wide 16:9 cinematic photorealistic Iceland travel film keyframe showing a long mossy green cliff jutting into the Atlantic, golden sunset light at the edge of a cloudy sky, seen from a high coastal overlook. Distant solitary sea stack at the horizon, long white surf below, black volcanic rocks, natural mist, deep forest greens and warm amber. Elegant understated travel film color grade, grounded camera and visible layered depth. Single wide full-bleed photo, no collage, no text or logos.

## Built-in sounds

`scripts/generate-sounds.cjs` makes most of the sound effects in `assets/sounds` from code. All built-in sounds are generated, so there is nothing to license or credit. Run it again after a change: `node scripts/generate-sounds.cjs [name ...]`

The newer ones have their recipes in `scripts/more-sounds.cjs` and are stored as Opus, which keeps 126 sounds under 3 MB. `node scripts/measure-sounds.cjs [folder] [name ...]` prints length, peak, loudness and the closest other sound of each. `node scripts/measure-voices.cjs <speech.wav> [name ...]` does the same for the voice effects in `src/renderer/voice-effects.js` and `more-voices.js`: change of length, delay, peak, loudness and the closest other voice.

## Optional parts

**Optional parts**, on the Projects page and in the project menu, lists everything that is not in the installer: what it is for, its size, where it comes from, its license, and whether it is on this computer. Big parts are downloaded and removed there. Animated emoji and fonts are loaded one by one when you use them, and **Remove unused** deletes those that no project on this computer uses. It looks through all projects Cutroom knows, their earlier versions, your templates and the brand kit. The same page lists what Cutroom is made with.

For developers: `src/renderer/online-sources.js` holds the sources that give single files, and `onlineStores` in `src/main/index.cjs` their stores. One more source needs an entry in both. `node scripts/make-emoji-list.cjs` and `node scripts/make-font-list.cjs` make the two lists again. Emoji come from `fonts.gstatic.com`, fonts from one fixed state of `github.com/google/fonts` with a checksum for each file. Only the address of the file is sent.

## Media engine

The app bundles the Gyan.dev FFmpeg and FFprobe 9.1 Windows essentials binaries with their upstream license and build information under `resources/ffmpeg`. [Windows builds and sources](https://www.gyan.dev/ffmpeg/builds/) · [FFmpeg licensing](https://ffmpeg.org/legal.html)

The caption engine bundles whisper.cpp and the Silero voice detector with their licenses under `resources/whisper`. The app downloads the Whisper Large V3 model (Q5_0, 1.08 GB) from Hugging Face and checks every byte. Downloads are in the `downloads` folder of the app data. [whisper.cpp release](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.8.6) · [Whisper model](https://huggingface.co/ggerganov/whisper.cpp/blob/fb5ed9369c26eaf08392504d8446da431e0fffb9/ggml-large-v3-q5_0.bin) · [Silero model](https://huggingface.co/ggml-org/whisper-vad)

The offline translator uses the Bergamot engine and the language models of Firefox by Mozilla (Mozilla Public License 2.0). The app downloads them from Mozilla, and the script that starts the engine from the source code of Firefox, and checks every byte. Arabic into English uses [Arabic and Egyptian Arabic to English](https://huggingface.co/miscovery/arabic-egyptian-to-english-77m) by Miscovery (Apache License 2.0), made from OPUS-MT by the University of Helsinki. Cutroom runs that model with its own code. Nothing you translate leaves the computer. [Source of the engine and models](https://github.com/mozilla/translations)

The tools for people and faces use MediaPipe by Google (Apache License 2.0) under `resources/vision`. The app downloads its models for segmentation, faces and poses from Google and checks every byte. They run on your graphics chip, in a hidden window without access to the network. Your videos stay on your computer, and the usage statistics MediaPipe would send to Google are blocked. [MediaPipe](https://github.com/google-ai-edge/mediapipe)

The Windows speech engine uses the Microsoft Visual C++ x64 runtime. [Microsoft runtime downloads](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist/)
