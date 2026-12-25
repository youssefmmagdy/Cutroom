// Speaks a text with one of the voices that Windows has, and keeps it as a sound file. Nothing leaves the computer.
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { base, ffmpeg, run } = require('./media.cjs');

const longest = 5000;
const start = `$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8;
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime];`;
const askVoices = `${start}
$usual = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::DefaultVoice.Id;
ConvertTo-Json -Compress @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ForEach-Object { @{ id = $_.Id; name = $_.DisplayName; language = $_.Language; gender = "$($_.Gender)"; usual = ($_.Id -eq $usual) } })`;
// The text and the choices come in through the environment, never as part of the command.
const speakOut = `${start}
Add-Type -AssemblyName System.Runtime.WindowsRuntime;
$wish = ConvertFrom-Json $env:CUTROOM_SPEECH;
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Id -eq $wish.voice } | Select-Object -First 1;
if (-not $voice) { throw 'no voice' }
$speaker = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer;
$speaker.Voice = $voice;
$speaker.Options.SpeakingRate = $wish.rate;
$speaker.Options.AudioPitch = $wish.pitch;
$wait = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' } | Select-Object -First 1;
$task = $wait.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($speaker.SynthesizeTextToStreamAsync($wish.text)));
$task.Wait();
$source = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result);
$target = [System.IO.File]::Create($wish.file);
$source.CopyTo($target);
$target.Dispose(); $source.Dispose(); $speaker.Dispose();`;

function shell(command, env = {}) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 120000, encoding: 'utf8', maxBuffer: 1e6, env: { ...process.env, ...env } }, (error, output) => error ? reject(error) : resolve(output));
  });
}

let known;
function voices(again = false) {
  if (again) known = undefined;
  known ??= shell(askVoices).then((output) => {
    const list = JSON.parse(output);
    return (Array.isArray(list) ? list : [list]).filter(({ id }) => id).map(({ id, name, language, gender, usual }) => ({ id, name: name.replace(/^Microsoft /, ''), language, gender: gender.toLowerCase(), usual }));
  }).catch(() => { known = undefined; return []; });
  return known;
}

async function speak({ text, voice, rate = 1, pitch = 1 }, folder) {
  if (typeof text !== 'string' || !text.trim() || text.length > longest) throw new Error(`Write a text of at most ${longest} letters to speak.`);
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 3 || !Number.isFinite(pitch) || pitch < 0 || pitch > 2) throw new Error('The speed or pitch of the voice is out of range.');
  const list = await voices(!voice);
  if (!list.length) throw new Error('Windows has no voices to speak with. Add one in the Windows settings, under Time & language, Speech.');
  const chosen = list.find(({ id }) => id === voice) ?? voiceFor(text, list);
  await fs.mkdir(folder, { recursive: true });
  const words = text.replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).slice(0, 5).join(' ').slice(0, 40).trim() || 'text';
  const taken = new Set((await fs.readdir(folder)).map((name) => name.toLowerCase()));
  let name = `Speech ${words}.m4a`;
  for (let number = 2; taken.has(name.toLowerCase()); number++) name = `Speech ${words} ${number}.m4a`;
  const raw = path.join(folder, `.${randomUUID()}.wav`);
  const temp = path.join(folder, `.${randomUUID()}.m4a`);
  try {
    await shell(speakOut, { CUTROOM_SPEECH: JSON.stringify({ text: text.trim(), voice: chosen.id, rate, pitch, file: raw }) })
      .catch(() => { throw new Error('Windows could not speak this text. Try another voice.'); });
    // The silence that the voices leave at both ends goes, so the words start where the sound starts.
    const edge = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02';
    await run(ffmpeg, [...base, '-i', raw, '-ac', '2', '-af', `aresample=48000,${edge},areverse,${edge.replace('0.02', '0.12')},areverse`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temp], { quiet: true });
    await fs.rename(temp, path.join(folder, name));
  } finally { await Promise.all([raw, temp].map((file) => fs.rm(file, { force: true }).catch(() => {}))); }
  return path.join(folder, name);
}

const scripts = [[/[\u0600-\u06ff]/, 'ar'], [/[\u0590-\u05ff]/, 'he'], [/[\u0400-\u04ff]/, 'ru'], [/[\u3040-\u30ff]/, 'ja'], [/[\uac00-\ud7af]/, 'ko'], [/[\u4e00-\u9fff]/, 'zh'], [/[\u0900-\u097f]/, 'hi'], [/[\u0370-\u03ff]/, 'el'], [/[\u0e00-\u0e7f]/, 'th']];
// Without a choice: the usual voice, or one that can read the letters of the text.
function voiceFor(text, list) {
  const language = scripts.find(([letters]) => letters.test(text))?.[1];
  if (!language) return list.find(({ usual }) => usual) ?? list[0];
  const fits = list.find((voice) => voice.language.toLowerCase().startsWith(language));
  if (!fits) throw new Error(`Windows has no voice for this language yet. Add one in the Windows settings, under Time & language, Speech, then try again.`);
  return fits;
}

module.exports = { speak, voiceFor, voices };
