"""Sings a melody with recordings of real voices: the recording keeps its sound, only the pitch follows the melody (PSOLA)."""
import numpy as np
from scipy.signal import butter, sosfiltfilt, fftconvolve

RATE = 48000
HOP = 240  # 5 ms


def highpass(data, frequency):
    return sosfiltfilt(butter(4, frequency, 'high', fs=RATE, output='sos'), data)


def lowpass(data, frequency):
    return sosfiltfilt(butter(4, frequency, 'low', fs=RATE, output='sos'), data)


def pitch_track(data, low=70, high=520):
    """Pitch in hertz for every 5 ms, 0 where there is none, from the normalised autocorrelation."""
    small = lowpass(data, 1500)[::4]
    rate = RATE // 4
    size, hop = 600, HOP // 4
    shortest, longest = int(rate / high), int(rate / low)
    small = np.pad(small, (size // 2 + longest // 2, size + longest))
    count = len(data) // HOP
    pitch, clear = np.zeros(count), np.zeros(count)
    loud = np.abs(data).max() * 0.02
    for index in range(count):
        frame = small[index * hop:index * hop + size + longest]
        first = frame[:size]
        if np.abs(first).max() < loud:
            continue
        line = np.fft.irfft(np.fft.rfft(frame, 2048) * np.conj(np.fft.rfft(first, 2048)))[:longest + 1]
        power = np.concatenate([[0], np.cumsum(frame ** 2)])
        energy = power[size:size + longest + 1] - power[:longest + 1]
        line = line / np.sqrt(energy * energy[0] + 1e-12)
        part = line[shortest:longest]
        best = part.max()
        # The shortest period that is nearly as good, so that a voice is not heard an octave too low.
        peaks = np.flatnonzero((part[1:-1] >= part[:-2]) & (part[1:-1] >= part[2:]) & (part[1:-1] > best * 0.93)) + 1
        if best < 0.6 or not len(peaks):
            continue
        at = peaks[0] + shortest
        if at + 1 >= len(line):
            continue
        a, b, c = line[at - 1], line[at], line[at + 1]
        pitch[index] = rate / (at + 0.5 * (a - c) / (a - 2 * b + c - 1e-12))
        clear[index] = b
    return pitch, clear


def notes_in(data):
    """The parts of a recording that hold one tone: (start, end, pitch) in seconds and hertz."""
    pitch, clear = pitch_track(data)
    tone = np.where(pitch > 0, 12 * np.log2(np.maximum(pitch, 1) / 440) + 69, np.nan)
    found, start = [], None
    for index in range(len(tone) + 1):
        good = index < len(tone) and np.isfinite(tone[index]) and clear[index] > 0.8
        if good and start is not None:
            middle = np.median(tone[max(start, index - 60):index])
            good = abs(tone[index] - middle) < 0.95
        if good and start is None:
            start = index
        elif not good and start is not None:
            if index - start > 90:
                found.append((start * HOP / RATE, index * HOP / RATE, float(np.median(tone[start:index]))))
            start = index if index < len(tone) and np.isfinite(tone[index]) else None
    return found


class Take:
    """One held tone of one singer, with a mark on every pulse of the voice."""

    def __init__(self, data, start, end, midi):
        edge = int(0.03 * RATE)
        first, last = max(0, int(start * RATE) - edge), min(len(data), int(end * RATE) + edge)
        self.data = highpass(data[first:last], 65)
        self.midi = midi
        pitch, _ = pitch_track(self.data)
        known = np.flatnonzero(pitch > 0)
        if len(known) < 40:
            raise ValueError('no tone')
        self.pitch = np.interp(np.arange(len(pitch)), known, pitch[known])
        wide = np.ones(61) / 61
        self.even = np.convolve(np.pad(self.pitch, 30, 'edge'), wide, 'valid')
        self.marks = self._marks()
        level = np.sqrt(np.convolve(self.data ** 2, np.ones(4800) / 4800, 'same')) + 1e-9
        self.data = self.data / np.maximum(level, level.max() * 0.15)
        self.seconds = len(self.data) / RATE

    def _marks(self):
        # The strongest swing of the low tones is the same point in each period.
        low = lowpass(self.data, 700)
        if abs(low.min()) > low.max():
            low = -low
        at = int(np.argmax(low[:int(RATE / self.pitch[0] * 1.5) + 1]))
        marks = [at]
        while True:
            period = RATE / self.pitch[min(len(self.pitch) - 1, at // HOP)]
            guess = at + period
            from_, to = int(guess - period * 0.18), int(guess + period * 0.18) + 1
            if to >= len(low):
                break
            piece = low[from_:to] * np.hanning(to - from_ + 2)[1:-1] ** 0.3
            at = from_ + int(np.argmax(piece))
            marks.append(at)
        return np.array(marks)


def sing(take, tones, source, natural=1.0):
    """The take at a new pitch. `tones` (midi) and `source` (seconds in the take) have a value for every 5 ms."""
    length = len(tones) * HOP
    out = np.zeros(length + RATE // 10)
    at = 0.0
    while at < length - 1:
        step = min(len(tones) - 1, int(at / HOP))
        where = source[step] * RATE
        near = np.searchsorted(take.marks, where)
        near = min(max(1, near), len(take.marks) - 2)
        if abs(take.marks[near - 1] - where) < abs(take.marks[near] - where) and near > 1:
            near -= 1
        frame = min(len(take.pitch) - 1, take.marks[near] // HOP)
        sway = (take.pitch[frame] / take.even[frame]) ** natural
        period = RATE / (440 * 2 ** ((tones[step] - 69) / 12) * sway)
        half = int(min(max(take.marks[near] - take.marks[near - 1], take.marks[near + 1] - take.marks[near]), period * 1.5))
        middle = take.marks[near]
        left, right = max(0, middle - half), min(len(take.data), middle + half)
        window = 0.5 + 0.5 * np.cos(np.pi * np.arange(left - middle, right - middle) / half)
        grain = take.data[left:right] * window
        begin = int(round(at)) - (middle - left)
        if begin >= 0 and begin + len(grain) <= len(out):
            out[begin:begin + len(grain)] += grain
        at += period
    return out[:length]


def hall(seconds, dark=3500, seed=1, early=0.02):
    """A room to sing in: two different sides, darker with time."""
    random = np.random.default_rng(seed)
    count = int(seconds * 1.3 * RATE)
    time = np.arange(count) / RATE
    sides = []
    for _ in range(2):
        rough = random.standard_normal(count)
        bright = rough * np.exp(-6.9 * time / (seconds * 0.45))
        soft = lowpass(random.standard_normal(count), dark) * 1.6 * np.exp(-6.9 * time / seconds)
        side = highpass(lowpass(bright, 7000) * 0.5 + soft, 180) * np.minimum(1, time / early)
        sides.append(side / np.sqrt((side ** 2).sum()))
    return np.stack(sides)


def in_hall(track, room, wet):
    """`wet` is how loud the echo is next to the sound itself."""
    size = track.shape[1]
    echo = np.stack([fftconvolve(track[0], room[0])[:size], fftconvolve(track[1], room[1])[:size]])
    return track + echo * wet * np.sqrt((track ** 2).mean() / (echo ** 2).mean())


def blend(voices, drums, share):
    """Adds drums, as loud next to the voices as `share` says."""
    return voices + drums * share * np.sqrt((voices ** 2).mean() / (drums ** 2).mean())
