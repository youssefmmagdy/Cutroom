"""Makes the music without instruments from recordings of real people and a real frame drum.

    python scripts/generate-music.py <recordings> <output folder> [name ...]

<recordings> holds two folders. `voices` has the held tones and scales of the men in VocalSet 1.1 (CC BY 4.0,
doi.org/10.5281/zenodo.1442513), `drums` has the frame drum and the claps of the Versilian Community Sample Library (CC0).
The melodies are written here, in Arabic scales. It needs Python with NumPy and SciPy.
"""
import functools
import glob
import os
import subprocess
import sys
import tempfile
import zlib
from fractions import Fraction

import numpy as np
from scipy.signal import resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voice_tools import HOP, RATE, Take, blend, hall, highpass, in_hall, lowpass, notes_in, sing

FFMPEG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../vendor/ffmpeg/ffmpeg.exe')
FOLDER = sys.argv[1] if len(sys.argv) > 1 else ''


def load(file):
    made = subprocess.run([FFMPEG, '-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
                          capture_output=True, stdin=subprocess.DEVNULL, check=True)
    return np.frombuffer(made.stdout, np.float32).astype(float)


# --- Voices -------------------------------------------------------------------------------------------------------------

@functools.lru_cache(None)
def takes(singer, vowel, manner):
    found = []
    wanted = {'soft': ['long_straight', 'long_pp', 'scales_straight'], 'full': ['long_messa', 'long_straight', 'scales_vibrato'],
              'strong': ['long_forte', 'long_straight', 'scales_vibrato']}[manner]
    for order, kind in enumerate(wanted):
        file = os.path.join(FOLDER, 'voices', f'm{singer}_{kind}_{vowel}.wav')
        if not os.path.exists(file):
            continue
        data = load(file)
        for start, end, midi in notes_in(data):
            if end - start < (0.6 if kind.startswith('scales') else 0.9):
                continue
            try:
                take = Take(data, start, end, midi)
            except (ValueError, IndexError):
                continue
            take.order = order
            found.append(take)
    if not found:
        raise SystemExit(f'No takes of singer {singer}, {vowel}, {manner}.')
    return found


def choose(bank, midi, seconds):
    # Near in pitch first, then long enough, then the manner that was asked for.
    return min(bank, key=lambda take: abs(take.midi - midi) + 1.2 * max(0, 1 - take.seconds / max(0.8, min(seconds, 3))) + 0.7 * take.order)


def smooth(size):
    return 0.5 - 0.5 * np.cos(np.pi * (np.arange(size) + 0.5) / size)


def phrase(singer, notes, vowel='a', manner='full', glide=0.09, sway=0.0, random=None, attack=0.09, release=0.28):
    """One breath: notes are (seconds, midi) one after the other. Returns the sound."""
    random = random or np.random.default_rng(1)
    bank = takes(singer, vowel, manner)
    total = sum(length for length, _ in notes)
    steps = int((total + release) * RATE / HOP)
    tones = np.zeros(steps)
    at, before = 0.0, None
    for length, midi in notes:
        first, last = int(at * RATE / HOP), int((at + length) * RATE / HOP)
        tones[first:] = midi
        if before is not None:
            size = max(2, int(min(glide, length * 0.7) * RATE / HOP))
            size = min(size, steps - first)
            tones[first:first + size] = before + (midi - before) * smooth(size)
        if sway and length > 0.7:
            time = np.arange(last - first) * HOP / RATE
            depth = sway * np.clip((time - 0.35) / 0.6, 0, 1)
            tones[first:last] += depth * np.sin(2 * np.pi * (5.2 + random.uniform(-0.2, 0.2)) * time)
        at, before = at + length, midi
    # A real voice comes in a little under the tone, and sinks a little when the breath ends.
    size = min(steps, int(0.12 * RATE / HOP))
    tones[:size] -= 0.7 * (1 - smooth(size))
    tail = int(release * RATE / HOP)
    tones[-tail:] -= 0.5 * smooth(tail)

    # Notes that suit the same recording are sung with it in one go. Others fade over while the pitch moves.
    groups, at = [], 0.0
    for length, midi in notes:
        take = choose(bank, midi, length)
        if groups and (groups[-1][0] is take or abs(groups[-1][0].midi - midi) < 2.6 or length < 0.3):
            groups[-1][2] = at + length
        else:
            groups.append([take, at, at + length])
        at += length
    groups[-1][2] = total + release
    out = np.zeros(steps * HOP)
    fade = 0.07
    for index, (take, start, end) in enumerate(groups):
        first = max(0, int((start - (fade if index else 0)) * RATE / HOP))
        last = min(steps, int((end + (fade if index < len(groups) - 1 else 0)) * RATE / HOP))
        count = last - first
        # There and back through the steady part of the recording, never standing still.
        low, high = take.seconds * (0.06 if index == 0 else 0.2), take.seconds * 0.84
        way = np.arange(count) * HOP / RATE + (0 if index == 0 else random.uniform(0, 0.3) * (high - low))
        way = np.mod(way, 2 * (high - low))
        source = low + np.where(way < high - low, way, 2 * (high - low) - way)
        part = sing(take, tones[first:last], source)
        size = int(2 * fade * RATE)
        if index and len(part) > size:
            part[:size] *= np.sin(np.pi / 2 * smooth(size))
        if index < len(groups) - 1 and len(part) > size:
            part[-size:] *= np.cos(np.pi / 2 * smooth(size))
        out[first * HOP:first * HOP + len(part)] += part
    size = int(attack * RATE)
    out[:size] *= smooth(size)
    size = int(release * RATE)
    out[-size:] *= 1 - smooth(size)
    # Louder in the middle of the breath, a small dip where the note changes.
    time = np.linspace(0, 1, len(out))
    return out * (0.72 + 0.28 * np.sin(np.pi * time ** 0.8))


class Track:
    def __init__(self, seconds, seed):
        self.sound = np.zeros((2, int(seconds * RATE)))
        self.random = np.random.default_rng(seed)

    def put(self, data, at, level=1.0, side=0.0):
        start = max(0, int(round(at * RATE)))
        data = data[:self.sound.shape[1] - start]
        angle = (side + 1) * np.pi / 4
        self.sound[0, start:start + len(data)] += data * level * np.cos(angle)
        self.sound[1, start:start + len(data)] += data * level * np.sin(angle)

    def solo(self, singer, at, notes, level=1.0, side=0.0, **options):
        self.put(phrase(singer, notes, random=self.random, **options), at, level, side)

    def group(self, singers, at, notes, level=1.0, wide=0.7, loose=0.035, **options):
        """People who sing the same line: each a little early or late, high or low, and in another place."""
        for index, singer in enumerate(singers):
            place = 0 if len(singers) == 1 else index / (len(singers) - 1) * 2 - 1
            off = self.random.normal(0, 0.06)
            mine = [(max(0.05, length + self.random.normal(0, 0.012)), midi + off) for length, midi in notes]
            self.put(phrase(singer, mine, random=self.random, **options), at + abs(self.random.normal(0, loose)),
                     level / np.sqrt(len(singers)), place * wide)


SCALES = {'hijaz': [0, 1, 4, 5, 7, 8, 10], 'bayati': [0, 1.5, 3, 5, 7, 8, 10], 'saba': [0, 1.5, 3, 4, 7, 8, 10],
          'nahawand': [0, 2, 3, 5, 7, 8, 10], 'rast': [0, 2, 3.5, 5, 7, 9, 10.5], 'kurd': [0, 1, 3, 5, 7, 8, 10]}


def tune(text, scale, home, beat=1.0):
    """'1:2 2:.5 3' -> notes. The number is the step of the scale (0 is the one under the first), then the beats."""
    notes = []
    for word in text.split():
        step, _, length = word.partition(':')
        octave, place = divmod(int(step) - 1, 7)
        notes.append((float(length or 1) * beat, home + 12 * octave + SCALES[scale][place]))
    return notes


BASSES, TENORS, ALL = [3, 8, 6], [1, 5, 4], [3, 5, 8, 6, 1, 11, 4, 2]


def hold(track, singers, tone, start, end, level, breath=6.5, vowel='o', manner='soft'):
    """A tone that never stops, because the singers do not breathe at the same time."""
    for index, singer in enumerate(singers):
        at = start - index * breath / len(singers)
        while at < end:
            first, last = max(start, at), min(end, at + breath)
            if last - first > 1.2:
                track.solo(singer, first, [(last - first, tone + track.random.normal(0, 0.04))], level=level / np.sqrt(len(singers)),
                           side=(index / max(1, len(singers) - 1) * 2 - 1) * 0.6 if len(singers) > 1 else 0,
                           vowel=vowel, manner=manner, attack=0.7, release=0.9)
            at += breath - 0.9


# --- Drums and hands ----------------------------------------------------------------------------------------------------

@functools.lru_cache(None)
def stroke(name, speed=1.0, low=0, high=0, seconds=0.0):
    data = load(os.path.join(FOLDER, 'drums', f'{name}.wav'))
    if speed != 1:
        ratio = Fraction(1 / speed).limit_denominator(60)
        data = resample_poly(data, ratio.numerator, ratio.denominator)
    if low:
        data = highpass(data, low)
    if high:
        data = lowpass(data, high)
    peak = np.abs(data).max()
    start = max(0, int(np.argmax(np.abs(data) > peak * 0.08)) - 48)
    data = data[start:] / peak
    if seconds:
        data = data[:int(seconds * RATE)]
    size = min(len(data) // 3, int(0.12 * RATE))
    data = data.copy()
    data[-size:] *= 1 - smooth(size)
    return data


def strokes(kind, size):
    if kind == 'D':  # dum: the middle of the big drum
        return [stroke(f'HDrumL_Hit_v3_rr{n}_Sum', speed * size) for n in (1, 2) for speed in (0.93, 0.95)]
    if kind == 'T':  # tak: the edge of the small drum
        return [stroke(f'HDrumS_{hit}_v3_rr{n}_Sum', speed * size, low=170, seconds=0.4) for hit in ('HitMuted', 'Hit') for n in (1, 2) for speed in (1.18, 1.22)]
    if kind == 'k':  # ka: the fingers of the other hand
        return [stroke(f'HDrumS_HitMuted_v3_rr{n}_Sum', speed * size, low=320, seconds=0.2) for n in (1, 2) for speed in (1.38, 1.44)]
    if kind == 'C':  # a group that claps
        return [stroke(f'Clap_rr{n}', size) for n in range(1, 7)]
    if kind == 'c':  # one person who claps
        return [stroke(f'SoloClap_vl{n}', size, low=250) for n in (2, 3, 4)]
    if kind == 'S':  # a foot on the floor, made from the claps
        return [stroke(f'Clap_rr{n}', 0.22, high=260, low=38, seconds=0.35) for n in (1, 3, 4)]
    raise KeyError(kind)


LEVELS = {'D': 1.0, 'T': 0.62, 'k': 0.3, 'C': 0.5, 'c': 0.34, 'S': 1.0}


def play(track, line, bpm, at=0.0, level=1.0, size=1.0, side=0.0, loose=0.005):
    """Sixteenths such as 'D.T...T.D...T...', with the small unevenness of hands. `at` is in beats."""
    step = 60 / bpm / 4
    for index, kind in enumerate(line):
        if kind == '.':
            continue
        accent = 1.08 if index % 16 == 0 else 1 if index % 4 == 0 else 0.84
        sounds = strokes(kind, size)
        track.put(sounds[track.random.integers(len(sounds))], max(0, at * 60 / bpm + index * step + track.random.normal(0, loose)),
                  level * LEVELS[kind] * accent * track.random.uniform(0.86, 1.06), side)


def beat(name, bpm, bars, main, more, turn, extra=(), size=1.0, room=(0.9, 0.35)):
    track = Track((bars * 4 + 1) * 60 / bpm + 1.8, zlib.crc32(name.encode()))
    for bar in range(bars):
        play(track, turn if bar % 8 == 7 else more if bar >= 4 and bar % 2 else main, bpm, bar * 4, size=size)
        if 4 <= bar < bars - 1:
            for line, options in extra:
                play(track, line, bpm, bar * 4, **options)
    play(track, 'D', bpm, bars * 4, 1.1, size)
    track.sound = in_hall(track.sound, hall(room[0], seed=5, early=0.004), room[1])
    return track


# --- The music ----------------------------------------------------------------------------------------------------------

def beat_duff():
    return beat('duff', 84, 14, 'D.....T.D...T...', 'D.....T.D.k.T.k.', 'D.T...T.D.kkT.kk', [('....k.......k...', dict(level=0.7, size=1.12, side=0.5))])


def beat_khaleeji():
    return beat('khaleeji', 96, 20, 'D..D..T.D..D..T.', 'D.kD.kT.D.kD.kTk', 'D..D..T.TkTkT.T.',
                [('C..C..C.C..C..C.', dict(level=0.55, side=0.3)), ('k.kk.kk.k.kk.kk.', dict(level=0.6, size=1.12, side=-0.5))])


def beat_lively():
    return beat('lively', 108, 24, 'D.T...T.D...T...', 'D.Tk..T.D.k.Tkk.', 'D.T.kkT.D.T.TkTk',
                [('..k.k.k...k.k.k.', dict(level=0.7, size=1.12, side=0.55)), ('D.......D.......', dict(level=0.45, size=0.85, side=-0.4))])


def beat_fast():
    return beat('fast', 132, 30, 'D..T..T.D..T..T.', 'D.kT.kT.D.kT.kT.', 'D..T..T.DkkTkkTk',
                [('....C.......C...', dict(level=0.8, side=0.3)), ('..k...k...k...k.', dict(level=0.7, size=1.12, side=-0.55))])


def big_drums(track, bpm, first, last, level=1.0, full_from=4):
    for bar in range(first, last):
        line = 'D.....D.D.D.DDDD' if bar % 4 == 3 else 'D.....D.D.......'
        sizes = [(0.66, 0, 1)] if bar < full_from else [(0.66, -0.35, 0.9), (0.74, 0.4, 0.75), (0.56, 0, 0.8)]
        for size, side, loud in sizes:
            play(track, line, bpm, bar * 4, level * loud, size, side, 0.009)
        if bar >= full_from + 4:
            play(track, '....T.....T.T.TT' if bar % 4 == 3 else '....T.......T..k', bpm, bar * 4, level * 0.6, 0.8)


def beat_epic():
    track = Track(20 * 4 * 60 / 90 + 4, 12)
    big_drums(track, 90, 0, 20)
    for size in (0.66, 0.56):
        play(track, 'D', 90, 80, 1.1, size)
    track.sound = in_hall(track.sound, hall(2.4, seed=6, early=0.008), 0.6)
    return track


def beat_claps():
    track = Track(22 * 4 * 60 / 100 + 2.5, 13)
    for bar in range(22):
        play(track, 'S.S.C...S.S.C...', 100, bar * 4, loose=0.007)
        play(track, 'S.S.C...S.S.C...', 100, bar * 4, 0.6, 0.94, 0.4, 0.012)
        if bar >= 4:
            play(track, '........c.c.c.cc' if bar % 4 == 3 else '......c.......c.', 100, bar * 4, 0.9, side=-0.5)
    play(track, 'C', 100, 88, 1.2)
    track.sound = in_hall(track.sound, hall(1.1, seed=7, early=0.004), 0.45)
    return track


def finish_voices(track, seconds, wet):
    track.sound = in_hall(track.sound, hall(seconds, seed=8), wet)
    return track


def ahat_solo():
    """One man, no beat. Hijaz on A."""
    track = Track(58, 21)
    lines = [(0.4, '1:3.2'), (4.6, '1:1.1 2:.5 3:2.6'), (9.8, '3:.8 4:.7 3:.16 4:.16 3:.6 2:.6 1:2.6'),
             (17.0, '5:3.4 4:.16 5:.16 4:.9'), (22.6, '4:.8 5:.6 6:.9 5:.15 6:.15 5:1 4:.5 3:2'), (30.2, '5:.8 6:.5 7:1.2 6:.16 7:.16 6:.7 5:2.4'),
             (37.6, '6:.7 5:.6 4:.8 3:.15 4:.15 3:1 2:.8 1:2.4'), (45.6, '1:.7 0:.8 1:.6 2:.18 1:.18 2:1.2 1:5')]
    for at, text in lines:
        track.solo(5, at, tune(text, 'hijaz', 57), sway=0.16, glide=0.12, manner='full')
    return finish_voices(track, 3.8, 0.6)


def ahat_low():
    """One man over low voices that hold. Bayati on G."""
    track = Track(60, 22)
    hold(track, BASSES, 43, 0.2, 56, 0.55)
    hold(track, [5, 4], 50, 5, 56, 0.3)
    lines = [(3.5, '1:1.2 2:.6 3:2.6'), (9.5, '3:.7 4:1.2 3:.16 4:.16 3:.7 2:.8 1:2.2'), (17.5, '4:.7 5:2.6 4:.16 5:.16 4:.6 3:1.4'),
             (25.0, '5:.8 6:.7 5:.15 6:.15 5:.6 4:.7 3:.7 4:2.2'), (33.0, '5:.6 6:.6 7:.8 8:2.8 7:.5 6:.5 5:1.5'),
             (42.2, '6:.6 5:.6 4:.7 3:.16 4:.16 3:.8 2:.9 1:2'), (50.0, '2:.6 3:.6 2:.8 1:3.8')]
    for at, text in lines:
        track.solo(1, at, tune(text, 'bayati', 55), sway=0.15, glide=0.11, level=0.95)
    return finish_voices(track, 3.4, 0.5)


def ahat_men():
    """Men together, first four and then all eight. Nahawand on A, 66 beats a minute."""
    beat_ = 60 / 66
    track = Track(60 * beat_ + 5, 23)
    hold(track, BASSES, 45, 0.2, 59 * beat_, 0.5)
    lines = ['1:2 3:1 2:1 1:3', '3:1 4:1 5:2 4:1 3:2', '5:1.5 6:.5 5:1 4:1 3:3', '2:1 3:1 2:1 0:1 1:3',
             '5:2 7:1 6:1 5:3', '6:1 5:1 4:2 3:1 4:2', '2:1 3:1 2:1 0:1 1:3']
    for index, text in enumerate(lines):
        at = index * 8 * beat_ + 0.3
        track.group(ALL[:4] if index < 2 else ALL, at, tune(text, 'nahawand', 57, beat_), manner='strong' if index > 3 else 'full')
        if index > 3:
            track.group(BASSES, at, tune(text, 'nahawand', 45, beat_), level=0.45, vowel='o')
    track.group(ALL, 56 * beat_, tune('1:4', 'nahawand', 57, beat_), level=0.9, release=0.9)
    return finish_voices(track, 3.0, 0.42)


def ahat_sad():
    """Soft and close. Saba on G."""
    track = Track(58, 24)
    hold(track, [6, 3], 43, 6, 54, 0.35, manner='soft')
    lines = [(0.5, '1:1 2:.8 3:2.8'), (7.0, '4:1.4 3:.18 4:.18 3:1 2:.9 1:2.6'), (15.0, '3:.8 4:1.8 3:.8 2:.8 3:2'), (22.8, '1:.8 3:.7 4:2.4 3:.16 4:.16 3:.7 2:2'),
             (31.0, '5:.9 6:1.8 5:.16 6:.16 5:.7 4:.9 3:2'), (39.4, '4:.9 3:.8 2:.16 3:.16 2:1 1:2.8'), (47.4, '2:.7 3:.7 2:.9 1:4')]
    for at, text in lines:
        track.solo(6, at, tune(text, 'saba', 55), manner='soft', sway=0.12, glide=0.14)
    for at, text in lines[4:]:
        track.group([5, 1], at + 0.05, tune(text, 'saba', 55), manner='soft', vowel='o', level=0.4)
    return finish_voices(track, 3.6, 0.6)


def ahat_epic():
    """Men and big drums. Hijaz on A, 80 beats a minute."""
    bpm, beat_ = 80, 60 / 80
    track = Track(72 * beat_ + 5, 25)
    hold(track, BASSES, 45, 0.2, 72 * beat_, 0.5)
    call = '1:1.5 2:.5 3:2 4:1 3:1 2:2', '3:1.5 4:.5 5:2 4:.5 3:.5 2:1 1:2', '5:1.5 6:.5 5:2 4:1 5:1 6:2', '6:1 5:1 4:1 3:1 2:1 1:3'
    track.solo(5, 0.4, tune('1:3 2:1 3:4', 'hijaz', 57, beat_), sway=0.16)
    for index in range(8):
        at = 8 + index * 8
        track.group(ALL, at * beat_, tune(call[index % 4], 'hijaz', 57, beat_)[:], manner='strong')
        if index > 3:
            track.group(BASSES + [2], at * beat_, tune(call[index % 4], 'hijaz', 45, beat_), level=0.6, vowel='o', manner='strong')
    drums = Track(72 * beat_ + 5, 26)
    big_drums(drums, bpm, 2, 18, 1.5, 6)
    for size in (0.66, 0.56):
        play(drums, 'D', bpm, 72, 1.6, size)
    track.sound = blend(track.sound, drums.sound, 0.6)
    return finish_voices(track, 2.8, 0.42)


def chords(track, singers, list_, beats, beat_, level, vowel='o', manner='soft', start=0):
    """Every singer holds his tone of each chord, and keeps it when the next one has it too."""
    for voice, people in enumerate(singers):
        index = 0
        while index < len(list_):
            last = index + 1
            while last < len(list_) and last - index < 2 and list_[last][voice] == list_[index][voice]:
                last += 1
            track.group(people, (start + index * beats) * beat_ + 0.05, [((last - index) * beats * beat_ - 0.25, list_[index][voice])],
                        level=level[voice], vowel=vowel, manner=manner, attack=0.4, release=0.5, wide=0.8)
            index = last


CHOIR = [[3, 8], [6, 11], [1, 4]]


def voices_calm():
    beat_ = 60 / 72
    track = Track(64 * beat_ + 4, 31)
    one, two = [[45, 52, 60], [45, 53, 60], [43, 52, 60], [43, 50, 59]], [[45, 52, 60], [45, 53, 57], [47, 52, 56], [45, 52, 57]]
    chords(track, CHOIR, one + two + one + two, 4, beat_, [0.75, 0.5, 0.42])
    line = [(16, '5:3 4:1 3:3 2:1'), (24, '3:2 5:2 4:4'), (32, '5:3 6:1 6:2 5:2'), (40, '5:2 3:1 2:1 1:4'),
            (48, '5:3 4:1 3:3 2:1'), (56, '3:2 2:1 0:1 1:3.6')]
    for at, text in line:
        track.group([5] if at < 32 else [5, 1, 4], at * beat_, tune(text, 'nahawand', 57, beat_), manner='full', sway=0.12, wide=0.35, level=0.95)
    return finish_voices(track, 3.2, 0.45)


def voices_hopeful():
    beat_ = 60 / 84
    track = Track(72 * beat_ + 4, 32)
    round_ = [[43, 50, 59], [45, 50, 57], [43, 52, 59], [48, 52, 60]]
    chords(track, CHOIR, round_ * 4 + [[43, 50, 59], [43, 50, 59]], 4, beat_, [0.7, 0.5, 0.42], manner='full')
    # The major scale of G.
    def major(text): return [(length, midi) for length, midi in ((n * beat_, 55 + [0, 2, 4, 5, 7, 9, 11, 12][s - 1]) for s, n in text)]
    tune_ = [(3, 1.5), (5, .5), (8, 2), (7, 1.5), (6, .5), (5, 2)], [(6, 1.5), (7, .5), (8, 2), (6, 2), (5, 1.6)]
    reply = [(5, 2), (6, 1), (8, 1), (7, 3), (5, .8)], [(8, 2), (7, 1), (6, 1), (5, 2), (7, 1.6)]
    for start, lines, people in [(16, tune_, [5]), (32, reply, [5, 1, 11]), (48, tune_, ALL)]:
        for index, text in enumerate(lines):
            track.group(people, (start + index * 8) * beat_, major(text), manner='strong' if start > 40 else 'full', wide=0.6, sway=0.1)
    track.group(ALL, 64 * beat_, [(7 * beat_, 67)], level=0.6, attack=0.4, release=1)
    track.group(BASSES, 64 * beat_, [(7 * beat_, 55)], level=0.6, attack=0.4, release=1)
    return finish_voices(track, 2.8, 0.42)


def voices_deep():
    track = Track(60, 33)
    hold(track, BASSES + [2], 43, 0.2, 56, 0.8)
    hold(track, [6, 11], 50, 3, 56, 0.45)
    lines = [(7, '1:2.4 2:.8 1:2.6'), (15, '3:1.4 4:1.2 3:.8 2:.8 1:2.4'), (24, '1:1 3:1 4:2.4 3:.9 2:2'), (33, '5:2.4 4:1 3:1 2:.9 1:2'),
             (42, '3:1 2:1 1:.9 0:1 1:3.6')]
    for at, text in lines:
        track.group([8, 3, 2, 6], at, tune(text, 'hijaz', 50), level=1.05, vowel='o', manner='full', wide=0.45, glide=0.13)
    return finish_voices(track, 3.8, 0.5)


def nasheed_calm():
    bpm, beat_ = 84, 60 / 84
    track = Track(72 * beat_ + 4, 41)
    round_ = [[45, 52, 60], [41, 53, 60], [48, 52, 60], [43, 50, 59]]
    chords(track, CHOIR, round_ * 4 + [[45, 52, 60]] * 2, 4, beat_, [0.7, 0.42, 0.36])
    one, two = ('5:3 4:1 3:3 4:.8', '5:2 7:2 4:3.6'), ('8:3 7:1 6:2 5:1.8', '5:3 4:1 2:2 4:1.7')
    for start, lines, people in [(16, one, [5]), (32, two, [5, 1, 4]), (48, one, ALL)]:
        for index, text in enumerate(lines):
            track.group(people, (start + index * 8) * beat_, tune(text, 'nahawand', 57, beat_), wide=0.5, sway=0.12)
    track.group(ALL, 64 * beat_, tune('1:6', 'nahawand', 57, beat_), level=0.8, release=0.9)
    drums = Track(72 * beat_ + 4, 42)
    for bar in range(2, 17):
        play(drums, 'D.....T.D.k.T.k.' if bar % 4 == 3 else 'D.....T.D...T...', bpm, bar * 4, 1.1 if bar < 4 else 1.5)
    play(drums, 'D', bpm, 68, 1.5)
    track.sound = blend(track.sound, drums.sound, 0.5)
    return finish_voices(track, 2.4, 0.4)


def nasheed_upbeat():
    bpm, beat_ = 117, 60 / 117
    track = Track(112 * beat_ + 2.8, 43)
    round_ = [[50, 57, 62], [45, 57, 61], [47, 54, 62], [43, 55, 59]]
    chords(track, CHOIR, round_ * 3, 8, beat_, [0.6, 0.36, 0.3], start=16)
    # Rast on D, a bright Arabic scale.
    one = '3:1.5 2:.5 1:2 2:1 3:1 2:1.8', '1:1.5 0:.5 1:2 0:1 1:1 1:1.6'
    two = '5:2 3:1 5:1 5:1.5 6:.5 5:1.8', '3:1.5 2:.5 1:2 2:1 1:1 1:1.6'
    for start, lines, people, loud in [(16, one, [5, 1], 1), (32, one, ALL[:5], 1), (48, two, ALL[:5], 1), (64, two, ALL, 1), (80, one, ALL, 1.1), (96, one, ALL, 1.1)]:
        for index, text in enumerate(lines):
            track.group(people, (start + index * 8) * beat_, tune(text, 'rast', 57, beat_), manner='strong', loose=0.02, glide=0.06, attack=0.05, release=0.16, level=loud)
    drums = Track(112 * beat_ + 2.8, 44)
    for bar in range(28):
        play(drums, 'D.T.kkT.D.T.TkTk' if bar % 8 == 7 else 'D.Tk..T.D.k.Tk..' if bar % 2 else 'D.T...T.D...T...', bpm, bar * 4, 1.7)
        if bar >= 8:
            play(drums, '....C.......C...', bpm, bar * 4, 1.4, side=0.25)
    play(drums, 'D', bpm, 112, 1.8)
    track.sound = blend(track.sound, drums.sound, 0.7)
    return finish_voices(track, 1.7, 0.32)


def nasheed_epic():
    bpm, beat_ = 90, 60 / 90
    track = Track(80 * beat_ + 4.5, 45)
    hold(track, BASSES, 50 - 5, 0.2, 80 * beat_, 0.3)
    hold(track, BASSES, 50, 0.2, 80 * beat_, 0.45)
    call = '1:1.5 2:.5 1:2 0:1 -1:1 -2:1.8', '-1:1.5 0:.5 1:2 0:1 -1:1 -2:1.7'
    answer = '-2:1 -1:1 1:2 3:1 2:1 1:1.8', '2:1 1:1 0:2 -1:1 0:1 1:1.8'
    for start, lines in [(16, call), (32, answer), (48, call), (64, answer)]:
        for index, text in enumerate(lines):
            at = (start + index * 8) * beat_
            track.group(ALL, at, tune(text, 'kurd', 62, beat_), manner='strong', loose=0.025, glide=0.07)
            if start >= 48:
                track.group(BASSES + [2, 11], at, tune(text, 'kurd', 50, beat_), manner='strong', vowel='o', level=0.75, loose=0.025)
    drums = Track(80 * beat_ + 4.5, 46)
    big_drums(drums, bpm, 2, 20, 1.6, 6)
    play(drums, 'D', bpm, 80, 1.8, 0.6)
    track.sound = blend(track.sound, drums.sound, 0.75)
    return finish_voices(track, 2.6, 0.4)


MUSIC = {name.replace('_', '-'): make for name, make in list(globals().items()) if name.startswith(('beat_', 'ahat_', 'voices_', 'nasheed_'))}


def write(name, folder):
    sound = MUSIC[name]().sound
    if not name.startswith('beat-'):
        # Less mud from many low voices, more air on top.
        sound = np.stack([highpass(side, 60) - 0.25 * lowpass(highpass(side, 150), 420) + 0.35 * highpass(side, 2600) for side in sound])
    else:
        sound = np.stack([highpass(side, 32) for side in sound])
    sound *= 10 ** ((-21 if name.startswith('beat-') else -22) / 20) / np.sqrt((sound ** 2).mean())
    sound = np.tanh(sound * 1.5) / 1.5
    count = sound.shape[1]
    sound *= np.minimum(1, np.minimum(np.arange(count) / 200, np.arange(count)[::-1] / (1.5 * RATE)))
    with tempfile.TemporaryDirectory() as work:
        raw = os.path.join(work, 'sound.pcm')
        (sound.T * 32767).round().astype('<i2').tofile(raw)
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', raw, '-map_metadata', '-1',
                        '-c:a', 'aac', '-b:a', '160k', '-fflags', '+bitexact', '-flags:a', '+bitexact', os.path.join(folder, f'{name}.m4a')],
                       check=True, stdin=subprocess.DEVNULL)
    return count / RATE


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    for wanted in sys.argv[3:] or MUSIC:
        print(wanted, round(write(wanted, sys.argv[2]), 2), flush=True)
