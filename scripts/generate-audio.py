"""
Norguard Original Audio Generator (100% Free / Self-Generated / Commercial-Safe!)
Uses pure Python DSP (numpy + scipy + soundfile + ffmpeg) to synthesize:
  - 2 seamless looping warm Nordic ambient music tracks (D Dorian / D Minor)
      * music_meadow.mp3  (sunlit fjord: warm bowed drone, Karplus-Strong lyre, soft flute, hearth/breeze)
      * music_winter.mp3  (cozy winter: hushed wind, crystalline harp harmonics, low cello, warm crackle)
  - 18 warm, tactile Nordic tabletop SFX (all sharing one subtle wooden room reverb)

Zero third-party copyrighted samples, zero attribution requirements, safe to publish/sell!
"""
import math
import os
import subprocess
import numpy as np
import soundfile as sf
from scipy.signal import butter, filtfilt, lfilter

SR = 44100
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "audio")
TMP_DIR = "/tmp/norguard_audio"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

RNG = np.random.default_rng(20261224)


# ---------------------------------------------------------------------
# DSP Studio Utilities
# ---------------------------------------------------------------------
def norm(sig: np.ndarray, peak: float = 0.85) -> np.ndarray:
    m = float(np.max(np.abs(sig))) if sig.size else 0.0
    return sig * (peak / m) if m > 1e-8 else sig


def lowpass(sig: np.ndarray, fc: float, order: int = 3) -> np.ndarray:
    b, a = butter(order, min(0.49, fc / (SR * 0.5)), btype="low")
    return filtfilt(b, a, sig, axis=0)


def highpass(sig: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    b, a = butter(order, max(0.001, fc / (SR * 0.5)), btype="high")
    return filtfilt(b, a, sig, axis=0)


def bandpass(sig: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    b, a = butter(order, [max(0.001, lo / (SR * 0.5)), min(0.49, hi / (SR * 0.5))], btype="band")
    return filtfilt(b, a, sig, axis=0)


def make_reverb_ir(dur: float = 1.6, decay: float = 2.8, bright_hz: float = 3400.0) -> np.ndarray:
    n = int(SR * dur)
    t = np.arange(n) / SR
    ir_l = RNG.standard_normal(n) * np.exp(-t * decay * 1.15)
    ir_r = RNG.standard_normal(n) * np.exp(-t * decay * 1.10)
    # Soft pre-delay + warm hall darkening
    pre = int(SR * 0.018)
    ir_l[:pre] *= 0.08
    ir_r[:pre] *= 0.08
    ir_l = lowpass(ir_l, bright_hz, 2)
    ir_r = lowpass(ir_r, bright_hz, 2)
    ir = np.stack([ir_l, ir_r], axis=-1)
    ir /= (np.sqrt(np.mean(ir ** 2)) * 12.0 + 1e-8)
    return ir


HALL_IR = make_reverb_ir(dur=2.4, decay=2.0, bright_hz=2600.0)
ROOM_IR = make_reverb_ir(dur=0.65, decay=5.8, bright_hz=3200.0)


def convolve_stereo(sig: np.ndarray, ir: np.ndarray, wet: float = 0.30) -> np.ndarray:
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=-1)
    n_fft = 1 << int(math.ceil(math.log2(len(sig) + len(ir))))
    out = np.zeros((len(sig), 2), dtype=np.float64)
    for ch in range(2):
        S = np.fft.rfft(sig[:, ch], n_fft)
        H = np.fft.rfft(ir[:, ch], n_fft)
        conv = np.fft.irfft(S * H, n_fft)[:len(sig)]
        out[:, ch] = sig[:, ch] * (1.0 - wet) + conv * wet
    return out


def env_ad(n: int, att_s: float, dec_s: float, curve: float = 1.0) -> np.ndarray:
    t = np.arange(n) / SR
    a = np.clip(t / max(1e-4, att_s), 0.0, 1.0)
    d = np.exp(-np.maximum(0.0, t - att_s) / max(1e-4, dec_s)) ** curve
    return a * d


def env_adsr(n: int, att_s: float, dec_s: float, sus: float, rel_s: float) -> np.ndarray:
    t = np.arange(n) / SR
    dur = n / SR
    a = np.clip(t / max(1e-4, att_s), 0.0, 1.0)
    d_mask = t > att_s
    env = a.copy()
    env[d_mask] = sus + (1.0 - sus) * np.exp(-(t[d_mask] - att_s) / max(1e-4, dec_s))
    rel_start = max(0.0, dur - rel_s)
    r_mask = t > rel_start
    env[r_mask] *= np.clip((dur - t[r_mask]) / max(1e-4, rel_s), 0.0, 1.0) ** 1.4
    return env


def mix_at(dest: np.ndarray, src: np.ndarray, start_s: float, gain: float = 1.0, pan: float = 0.0, wrap: bool = False):
    i0 = int(start_s * SR)
    if src.ndim == 1:
        gl = gain * math.cos((pan + 1.0) * math.pi * 0.25)
        gr = gain * math.sin((pan + 1.0) * math.pi * 0.25)
        st = np.stack([src * gl, src * gr], axis=-1)
    else:
        st = src * gain
    L = len(dest)
    for k in range(len(st)):
        idx = i0 + k
        if wrap:
            idx %= L
        elif idx < 0 or idx >= L:
            continue
        dest[idx] += st[k]


def save_mp3(name: str, stereo: np.ndarray, bitrate: str = "128k"):
    if stereo.ndim == 1:
        stereo = np.stack([stereo, stereo], axis=-1)
    # Soft analog-style warm saturation to eliminate harsh digital peaks
    stereo = np.tanh(stereo * 1.15) * 0.90
    wav_path = os.path.join(TMP_DIR, f"{name}.wav")
    mp3_path = os.path.join(OUT_DIR, f"{name}.mp3")
    sf.write(wav_path, stereo.astype(np.float32), SR, subtype="PCM_16")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", bitrate, "-ar", "44100", mp3_path],
        check=True,
    )
    kb = os.path.getsize(mp3_path) // 1024
    print(f"SAVED {name:24s} {kb:4d} KB  ({len(stereo)/SR:.2f}s)")


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


# ---------------------------------------------------------------------
# Acoustic-Feeling Nordic Instrument Models
# ---------------------------------------------------------------------
def pluck_lyre(freq: float, dur: float, brightness: float = 0.52, damping: float = 0.9965) -> np.ndarray:
    """Karplus-Strong plucked wooden Nordic lyre/harp string with warm wooden resonance."""
    n = int(SR * dur)
    delay = max(2, int(round(SR / freq)))
    # Warm filtered pluck excitation
    exc = RNG.uniform(-1.0, 1.0, delay)
    exc = lowpass(exc, 1100.0 + brightness * 3800.0, 2)
    buf = np.zeros(n + delay, dtype=np.float64)
    buf[:delay] = exc
    for i in range(delay, n + delay):
        buf[i] = damping * 0.5 * (buf[i - delay] + buf[i - delay - 1])
    sig = buf[:n]
    # Gentle wooden harp body warmth
    sig = lowpass(sig, 1800.0 + brightness * 2400.0, 2)
    body = bandpass(sig, 140.0, 480.0, 2) * 0.45
    sig = (sig + body) * env_ad(n, 0.004, dur * 0.55)
    return norm(sig, 0.65)


def bowed_string(freq: float, dur: float, vib_hz: float = 4.6, vib_cents: float = 11.0, warmth: float = 680.0) -> np.ndarray:
    """Warm bowed Nordic tagelharpa / cello pad with soft vibrato and rosin breath."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    vib = (vib_cents / 1200.0) * np.sin(2.0 * math.pi * vib_hz * t) * np.clip(t / 0.8, 0.0, 1.0)
    # Two slightly detuned rich strings for lush organic chorus
    sig = np.zeros(n, dtype=np.float64)
    for det in (-0.0028, 0.0028):
        phase = 2.0 * math.pi * np.cumsum(freq * (2.0 ** vib) * (1.0 + det)) / SR
        # Warm additive bow harmonic stack (fundamental + mellow 2..6 harmonics)
        voice = (
            1.00 * np.sin(phase)
            + 0.42 * np.sin(2 * phase)
            + 0.24 * np.sin(3 * phase)
            + 0.12 * np.sin(4 * phase)
            + 0.06 * np.sin(5 * phase)
        )
        sig += voice * 0.5
    # Soft bow rosin air
    rosin = bandpass(RNG.standard_normal(n), freq * 1.5, min(2800.0, freq * 6.0), 2) * 0.025
    sig = lowpass(sig + rosin, warmth, 3)
    env = env_adsr(n, min(1.2, dur * 0.28), 0.6, 0.78, min(1.4, dur * 0.30))
    return norm(sig * env, 0.55)


def wooden_flute(freq: float, dur: float) -> np.ndarray:
    """Soft airy wooden Nordic flute / recorder tone."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    vib = (12.0 / 1200.0) * np.sin(2.0 * math.pi * 5.0 * t) * np.clip(t / 0.45, 0.0, 1.0)
    phase = 2.0 * math.pi * np.cumsum(freq * (2.0 ** vib)) / SR
    tone = 0.82 * np.sin(phase) + 0.18 * np.sin(2 * phase) + 0.06 * np.sin(3 * phase)
    breath = bandpass(RNG.standard_normal(n), freq * 1.2, min(4200.0, freq * 4.2), 2) * 0.08
    sig = lowpass(tone + breath, min(3200.0, freq * 4.0), 2)
    env = env_adsr(n, min(0.22, dur * 0.18), 0.25, 0.80, min(0.38, dur * 0.28))
    return norm(sig * env, 0.45)


def nordic_horn(freq: float, dur: float) -> np.ndarray:
    """Warm bronze lur Viking war-horn swell."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    # Slight brassy lip-bend attack settling onto pitch
    bend = 1.0 - 0.028 * np.exp(-t * 9.0) + 0.004 * np.sin(2.0 * math.pi * 4.4 * t) * np.clip(t / 0.5, 0, 1)
    phase = 2.0 * math.pi * np.cumsum(freq * bend) / SR
    sig = (
        0.95 * np.sin(phase)
        + 0.62 * np.sin(2 * phase)
        + 0.36 * np.sin(3 * phase)
        + 0.20 * np.sin(4 * phase)
        + 0.10 * np.sin(5 * phase)
        + 0.06 * np.sin(6 * phase)
    )
    sig = lowpass(sig, 950.0 + 420.0 * env_adsr(n, 0.25, 0.4, 0.55, 0.5), 3) if False else lowpass(sig, 1150.0, 3)
    env = env_adsr(n, 0.24, 0.35, 0.82, min(0.85, dur * 0.42))
    return norm(sig * env, 0.72)


def warm_wind(dur: float, level: float = 0.08, bright: float = 540.0) -> np.ndarray:
    n = int(SR * dur)
    t = np.arange(n) / SR
    l = bandpass(RNG.standard_normal(n), 90.0, bright, 2)
    r = bandpass(RNG.standard_normal(n), 90.0, bright * 1.08, 2)
    swell = 0.55 + 0.45 * np.sin(2.0 * math.pi * t / (dur / 3.0) + 0.4)
    return np.stack([l * swell, r * (0.55 + 0.45 * np.cos(2.0 * math.pi * t / (dur / 2.0)))], axis=-1) * level


# ---------------------------------------------------------------------
# 1. SEAMLESS LOOPING MUSIC TRACKS
# ---------------------------------------------------------------------
def build_music_meadow():
    """Sunlit Nordic Fjord Theme - D Dorian @ 72 BPM (16 bars = 53.33s seamless loop)."""
    beat = 60.0 / 72.0
    bar = beat * 4.0
    bars = 16
    dur = bar * bars
    mix = np.zeros((int(SR * dur), 2), dtype=np.float64)

    # Chord roots & Dorian voicings (warm, hopeful, sunlit & wistful)
    chords = [
        (50, [57, 62, 65, 69]),  # Dm7
        (50, [57, 62, 65, 69]),  # Dm7
        (48, [55, 60, 64, 67]),  # Cmaj
        (48, [55, 60, 64, 67]),  # Cmaj
        (45, [52, 57, 60, 64]),  # Am7
        (45, [52, 57, 60, 64]),  # Am7
        (46, [53, 58, 62, 65]),  # Bbmaj (wistful Norse color!)
        (45, [52, 57, 61, 64]),  # A (soft return)
        (50, [57, 62, 65, 69]),  # Dm7
        (53, [60, 65, 69, 72]),  # Fmaj7
        (48, [55, 60, 64, 67]),  # Cmaj
        (55, [62, 67, 71, 74]),  # G (Dorian IV lift!)
        (45, [52, 57, 60, 64]),  # Am7
        (50, [57, 62, 65, 69]),  # Dm7
        (48, [55, 60, 64, 67]),  # Cmaj
        (50, [57, 62, 65, 69]),  # Dm7
    ]

    # Warm bowed low cello/tagelharpa drone chords (wrapped cleanly across loop seam!)
    for bi, (root, _tones) in enumerate(chords):
        t0 = bi * bar
        mix_at(mix, bowed_string(midi_hz(root - 12), bar * 1.45, vib_hz=4.0, vib_cents=9, warmth=420), t0, gain=0.22, pan=-0.12, wrap=True)
        mix_at(mix, bowed_string(midi_hz(root - 5), bar * 1.40, vib_hz=4.3, vib_cents=10, warmth=520), t0, gain=0.14, pan=0.14, wrap=True)

    # Gentle sunlit plucked Nordic lyre arpeggios
    arp_patterns = [[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 2, 3, 1, 2]]
    for bi, (_root, tones) in enumerate(chords):
        pat = arp_patterns[bi % 2]
        for step, idx in enumerate(pat):
            m = tones[idx] + (12 if (bi >= 8 and step % 4 == 3) else 0)
            note = pluck_lyre(midi_hz(m), beat * 2.8, brightness=0.45 + 0.12 * (step % 2), damping=0.9968)
            g = 0.21 if step in (0, 4) else 0.15
            pan = -0.32 + 0.64 * (step / 7.0)
            mix_at(mix, note, bi * bar + step * (beat * 0.5), gain=g, pan=pan, wrap=True)

    # Soothing sunlit wooden flute melody singing over bars 4..15
    melody = [
        (4.0, 74, 2.5), (6.5, 72, 1.5), (8.0, 69, 3.0), (11.0, 67, 1.0),
        (12.0, 69, 2.0), (14.0, 72, 2.0), (16.0, 74, 3.5), (20.0, 76, 2.0),
        (22.0, 74, 2.0), (24.0, 72, 3.0), (27.0, 69, 1.0), (28.0, 67, 3.5),
        (32.0, 77, 2.0), (34.0, 76, 2.0), (36.0, 74, 2.5), (38.5, 72, 1.5),
        (40.0, 74, 2.0), (42.0, 72, 1.5), (43.5, 69, 2.5), (46.0, 67, 2.0),
        (48.0, 69, 3.5), (52.0, 67, 2.0), (54.0, 69, 2.0), (56.0, 74, 5.0),
    ]
    for b_pos, m, b_len in melody:
        fl = wooden_flute(midi_hz(m), b_len * beat)
        mix_at(mix, fl, b_pos * beat, gain=0.19, pan=0.06, wrap=True)

    # Subtle cozy distant fjord breeze underneath
    mix += warm_wind(dur, level=0.045, bright=480.0)
    mix = convolve_stereo(mix, HALL_IR, wet=0.42)
    mix = norm(mix, 0.72)
    save_mp3("music_meadow", mix, bitrate="128k")


def build_music_winter():
    """Hushed Cozy Winter & Year Summary Theme - D Minor (8 bars = 29.0s seamless loop)."""
    beat = 60.0 / 66.0
    bar = beat * 4.0
    bars = 8
    dur = bar * bars
    mix = np.zeros((int(SR * dur), 2), dtype=np.float64)

    chords = [
        (50, [62, 65, 69, 74]),
        (46, [58, 62, 65, 70]),
        (48, [60, 64, 67, 72]),
        (45, [57, 60, 64, 69]),
        (50, [62, 65, 69, 77]),
        (43, [55, 58, 62, 67]),
        (46, [58, 62, 65, 74]),
        (45, [57, 61, 64, 69]),
    ]
    for bi, (root, tones) in enumerate(chords):
        t0 = bi * bar
        mix_at(mix, bowed_string(midi_hz(root - 12), bar * 1.5, vib_hz=3.6, vib_cents=10, warmth=340), t0, gain=0.25, pan=-0.1, wrap=True)
        for step, idx in enumerate([0, 2, 1, 3]):
            note = pluck_lyre(midi_hz(tones[idx] + 12), beat * 3.4, brightness=0.72, damping=0.9978)
            mix_at(mix, note, t0 + step * beat, gain=0.14, pan=-0.35 + 0.23 * step, wrap=True)

    mix += warm_wind(dur, level=0.075, bright=650.0)
    mix = convolve_stereo(mix, HALL_IR, wet=0.50)
    mix = norm(mix, 0.68)
    save_mp3("music_winter", mix, bitrate="128k")


# ---------------------------------------------------------------------
# 2. 18 WARM NORDIC TABLETOP SOUND EFFECTS
# ---------------------------------------------------------------------
def wood_tap(pitch_hz: float = 420.0, dur: float = 0.14) -> np.ndarray:
    n = int(SR * dur)
    t = np.arange(n) / SR
    body = np.sin(2 * math.pi * pitch_hz * t) * env_ad(n, 0.002, 0.028)
    hi = np.sin(2 * math.pi * pitch_hz * 2.35 * t) * env_ad(n, 0.001, 0.012) * 0.45
    click = bandpass(RNG.standard_normal(n), pitch_hz * 1.6, pitch_hz * 4.2, 2) * env_ad(n, 0.001, 0.008) * 0.55
    return norm(body + hi + click, 0.78)


def sfx_click():
    """Ultra-subtle, warm, muffled matte-wood thumb tick (zero harsh beep or hiss)."""
    n = int(SR * 0.065)
    t = np.arange(n) / SR
    f = 220.0 * np.exp(-t * 28.0) + 115.0
    thump = np.sin(2.0 * math.pi * np.cumsum(f) / SR) * env_ad(n, 0.004, 0.016)
    brush = lowpass(RNG.standard_normal(n), 520.0, 2) * env_ad(n, 0.003, 0.011) * 0.22
    sig = lowpass(thump * 0.85 + brush, 640.0, 2)
    save_mp3("sfx_click", norm(sig, 0.42), "96k")


def sfx_card_play():
    dur = 0.22
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    snap = bandpass(RNG.standard_normal(int(SR * 0.085)), 900, 3800, 2) * env_ad(int(SR * 0.085), 0.003, 0.022)
    mix_at(mix, snap, 0.0, 0.65)
    mix_at(mix, wood_tap(340.0, 0.12), 0.035, 0.58)
    save_mp3("sfx_card_play", norm(convolve_stereo(mix, ROOM_IR, 0.18), 0.78), "96k")


def sfx_card_draw():
    n = int(SR * 0.19)
    t = np.arange(n) / SR
    rustle = bandpass(RNG.standard_normal(n), 1100, 4200, 2)
    env = np.sin(math.pi * np.clip(t / 0.17, 0, 1)) ** 1.2
    save_mp3("sfx_card_draw", norm(convolve_stereo(rustle * env, ROOM_IR, 0.14), 0.58), "96k")


def sfx_tile_place():
    dur = 0.68
    n = int(SR * dur)
    t = np.arange(n) / SR
    # Solid heavy stone-slab thump dropping onto calm water
    f = 95.0 * np.exp(-t * 8.5) + 46.0
    thud = np.sin(2 * math.pi * np.cumsum(f) / SR) * env_ad(n, 0.004, 0.16)
    gravel = lowpass(RNG.standard_normal(n), 620, 2) * env_ad(n, 0.006, 0.10) * 0.55
    lap = bandpass(RNG.standard_normal(n), 280, 1400, 2) * env_adsr(n, 0.05, 0.25, 0.18, 0.25) * 0.22
    sig = thud * 0.9 + gravel + lap
    save_mp3("sfx_tile_place", norm(convolve_stereo(sig, ROOM_IR, 0.28), 0.86), "96k")


def sfx_build():
    dur = 0.72
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Double warm carpenter hammer knock + rising oak chord chime
    mix_at(mix, wood_tap(280.0, 0.18), 0.00, 0.80, -0.15)
    mix_at(mix, wood_tap(315.0, 0.18), 0.15, 0.92, 0.12)
    mix_at(mix, pluck_lyre(midi_hz(62), 0.45, 0.55), 0.24, 0.36, -0.1)
    mix_at(mix, pluck_lyre(midi_hz(69), 0.45, 0.60), 0.32, 0.38, 0.1)
    save_mp3("sfx_build", norm(convolve_stereo(mix, ROOM_IR, 0.28), 0.82), "96k")


def _formant_voice(freq: float, dur: float, f1: float, f2: float, f3: float, scoop: float = 0.14) -> np.ndarray:
    """Warm male Norse warcry vowel using glottal harmonic stack + vocal tract formants."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    # Raw aggressive rally pitch scoop up -> heroic hold -> fierce grit drop
    pitch = freq * (1.0 - scoop * np.exp(-t * 16.0) + 0.008 * np.sin(2.0 * math.pi * 5.2 * t) * np.clip(t / 0.15, 0, 1))
    pitch *= np.where(t > dur * 0.72, 1.0 - 0.08 * ((t - dur * 0.72) / (dur * 0.28)), 1.0)
    phase = 2.0 * math.pi * np.cumsum(pitch) / SR
    # Glottal buzz (fundamental + rich odd/even chest harmonics)
    src = sum((1.0 / (k ** 0.78)) * np.sin(k * phase + (0.4 * k)) for k in range(1, 18))
    # Subtle throaty grit breath
    grit = bandpass(RNG.standard_normal(n), 320, 2600, 2) * 0.22
    raw = src + grit
    v1 = bandpass(raw, max(120, f1 - 140), f1 + 140, 2) * 1.10
    v2 = bandpass(raw, max(260, f2 - 220), f2 + 220, 2) * 0.85
    v3 = bandpass(raw, max(800, f3 - 380), f3 + 380, 2) * 0.36
    env = env_adsr(n, 0.045, 0.12, 0.82, dur * 0.34)
    return norm(lowpass(v1 + v2 + v3, 2900.0, 2) * env, 0.78)


def sfx_recruit():
    """Fierce stirring Viking warcry / shield-wall rally chant + war drum stomp!"""
    dur = 1.05
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Heavy leather shield-drum double stomp
    for ts, g in ((0.0, 0.78), (0.14, 0.58)):
        dn = int(SR * 0.24)
        dt = np.arange(dn) / SR
        df = 96.0 * np.exp(-dt * 12.0) + 48.0
        drum = np.sin(2 * math.pi * np.cumsum(df) / SR) * env_ad(dn, 0.004, 0.095)
        mix_at(mix, drum, ts, g, -0.05)
    # Layered 4-warrior unison/fifth warcry ("HAA-OO!")
    voices = (
        (0.05, midi_hz(48), 0.72, 680, 1180, 2400, 0.16, -0.30, 0.44),   # lead baritone
        (0.08, midi_hz(50), 0.68, 620, 1080, 2350, 0.14,  0.28, 0.42),   # fierce grit tenor
        (0.07, midi_hz(43), 0.78, 560,  960, 2200, 0.12,  0.00, 0.48),   # deep chest bass
        (0.11, midi_hz(55), 0.62, 640, 1140, 2480, 0.15, -0.10, 0.36),   # heroic fifth shout
    )
    for ts, hz, vdur, f1, f2, f3, scoop, pan, gain in voices:
        mix_at(mix, _formant_voice(hz, vdur, f1, f2, f3, scoop), ts, gain, pan)
    # Low warm bronze horn undertone giving regal weight
    mix_at(mix, nordic_horn(midi_hz(50), 0.72), 0.06, 0.26, 0.0)
    save_mp3("sfx_recruit", norm(convolve_stereo(mix, HALL_IR, 0.34), 0.84), "96k")


def sfx_move():
    dur = 0.55
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    for i, ts in enumerate((0.0, 0.17, 0.33)):
        step = lowpass(RNG.standard_normal(int(SR * 0.10)), 380 + i * 35, 2) * env_ad(int(SR * 0.10), 0.008, 0.032)
        mix_at(mix, step, ts, 0.72 if i % 2 == 0 else 0.58, -0.12 if i % 2 == 0 else 0.12)
    save_mp3("sfx_move", norm(convolve_stereo(mix, ROOM_IR, 0.18), 0.72), "96k")


def sfx_territory_close():
    dur = 1.65
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    for i, m in enumerate((62, 65, 69, 74)):
        mix_at(mix, pluck_lyre(midi_hz(m), 1.25, 0.65), i * 0.09, 0.42, -0.25 + 0.16 * i)
    mix_at(mix, nordic_horn(midi_hz(50), 1.1), 0.05, 0.24)
    save_mp3("sfx_territory_close", norm(convolve_stereo(mix, HALL_IR, 0.40), 0.80), "96k")


def sfx_harvest():
    dur = 1.30
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    for i, m in enumerate((62, 67, 69, 74, 76)):
        mix_at(mix, pluck_lyre(midi_hz(m), 0.85, 0.62), i * 0.075, 0.38, -0.3 + 0.15 * i)
    save_mp3("sfx_harvest", norm(convolve_stereo(mix, HALL_IR, 0.35), 0.76), "96k")


def sfx_winter():
    dur = 1.60
    n = int(SR * dur)
    t = np.arange(n) / SR
    mix = warm_wind(dur, level=0.45, bright=780.0) * (np.sin(math.pi * t / dur) ** 0.8)[:, None]
    # Soft distant bronze bell toll in D3
    bell = (
        np.sin(2 * math.pi * midi_hz(50) * t)
        + 0.42 * np.sin(2 * math.pi * midi_hz(62) * t)
        + 0.20 * np.sin(2 * math.pi * midi_hz(65) * t)
    ) * env_ad(n, 0.01, 0.85)
    mix_at(mix, bell, 0.05, 0.36)
    save_mp3("sfx_winter", norm(convolve_stereo(mix, HALL_IR, 0.45), 0.76), "96k")


def sfx_creature_move():
    dur = 0.75
    n = int(SR * dur)
    t = np.arange(n) / SR
    mix = np.zeros((n, 2))
    # Heavy beast thump + muted low growl rumble
    stomp = np.sin(2 * math.pi * (78 * np.exp(-t * 9) + 36) * t) * env_ad(n, 0.006, 0.15)
    mix_at(mix, stomp, 0.0, 0.62)
    gr_n = int(SR * 0.48)
    gr_t = np.arange(gr_n) / SR
    growl = bandpass(RNG.standard_normal(gr_n), 85, 290, 2) * (0.55 + 0.45 * np.sin(2 * math.pi * 24 * gr_t)) * env_adsr(gr_n, 0.06, 0.12, 0.6, 0.18)
    mix_at(mix, growl, 0.12, 0.68)
    save_mp3("sfx_creature_move", norm(convolve_stereo(mix, ROOM_IR, 0.25), 0.76), "96k")


def sfx_battle_start():
    dur = 1.85
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Iconic warm bronze lur war-horn fifth!
    mix_at(mix, nordic_horn(midi_hz(45), 1.55), 0.0, 0.68, -0.15)
    mix_at(mix, nordic_horn(midi_hz(52), 1.40), 0.14, 0.48, 0.18)
    save_mp3("sfx_battle_start", norm(convolve_stereo(mix, HALL_IR, 0.42), 0.84), "96k")


def _felt_die_knock(pitch_hz: float, strength: float) -> np.ndarray:
    """Natural warm muffled wooden/bone die landing on felt-lined oak tray (zero beep!)."""
    n = int(SR * 0.09)
    t = np.arange(n) / SR
    # Broad woody transient noise + heavily damped low cavity knock
    thud = np.sin(2.0 * math.pi * (pitch_hz * np.exp(-t * 22.0) + 120.0) * t) * env_ad(n, 0.002, 0.015)
    clack = bandpass(RNG.standard_normal(n), 320.0, 1450.0, 2) * env_ad(n, 0.001, 0.009) * 0.85
    body = lowpass(thud * 0.65 + clack * 0.90, 1350.0, 2)
    return body * strength


def sfx_dice_roll():
    """Organic tumbling wooden/bone dice settling softly on a felt tabletop tray."""
    dur = 0.64
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Irregular tumbling bounce cadence slowing to a soft final rest
    bounces = (
        (0.00, 195, 0.78, -0.22),
        (0.055, 240, 0.62, 0.14),
        (0.11, 210, 0.74, -0.08),
        (0.175, 265, 0.54, 0.22),
        (0.245, 200, 0.64, -0.14),
        (0.34, 230, 0.42, 0.08),
        (0.455, 185, 0.28, -0.04),
    )
    for ts, hz, g, pan in bounces:
        mix_at(mix, _felt_die_knock(hz, g), ts, 1.0, pan)
    # Soft brief felt sliding texture underneath the bounces
    slide_n = int(SR * 0.38)
    slide = bandpass(RNG.standard_normal(slide_n), 280.0, 980.0, 2) * env_adsr(slide_n, 0.02, 0.14, 0.22, 0.16)
    mix_at(mix, slide, 0.0, 0.16, 0.0)
    save_mp3("sfx_dice_roll", norm(convolve_stereo(mix, ROOM_IR, 0.18), 0.76), "96k")


def sfx_clash():
    dur = 0.58
    n = int(SR * dur)
    t = np.arange(n) / SR
    # Forged steel axe-on-shield metallic ring + woody impact thud
    ring = (
        np.sin(2 * math.pi * 1180 * t) * 0.40
        + np.sin(2 * math.pi * 1840 * t) * 0.30
        + np.sin(2 * math.pi * 2760 * t) * 0.22
        + np.sin(2 * math.pi * 3420 * t) * 0.14
    ) * env_ad(n, 0.002, 0.20)
    scrape = bandpass(RNG.standard_normal(n), 1500, 5200, 2) * env_ad(n, 0.001, 0.045) * 0.55
    thud = wood_tap(170.0, 0.24)
    sig = ring * 0.62 + scrape + np.pad(thud, (0, max(0, n - len(thud))))[:n] * 0.72
    save_mp3("sfx_clash", norm(convolve_stereo(sig, ROOM_IR, 0.30), 0.84), "96k")


def sfx_victory():
    dur = 2.0
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Warm heroic Nordic brass + lyre fanfare (D–A–D–F#)
    mix_at(mix, nordic_horn(midi_hz(50), 1.4), 0.00, 0.46, -0.15)
    mix_at(mix, nordic_horn(midi_hz(57), 1.3), 0.16, 0.42, 0.15)
    mix_at(mix, nordic_horn(midi_hz(62), 1.25), 0.32, 0.48, 0.0)
    for i, m in enumerate((62, 66, 69, 74)):
        mix_at(mix, pluck_lyre(midi_hz(m), 1.15, 0.72), 0.26 + i * 0.08, 0.34, -0.25 + 0.16 * i)
    save_mp3("sfx_victory", norm(convolve_stereo(mix, HALL_IR, 0.44), 0.84), "96k")


def sfx_defeat():
    dur = 1.9
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    mix_at(mix, bowed_string(midi_hz(50), 1.2, vib_hz=4.0, vib_cents=12, warmth=440), 0.00, 0.46, -0.1)
    mix_at(mix, bowed_string(midi_hz(45), 1.35, vib_hz=3.8, vib_cents=12, warmth=380), 0.45, 0.48, 0.1)
    save_mp3("sfx_defeat", norm(convolve_stereo(mix, HALL_IR, 0.46), 0.76), "96k")


def sfx_stone():
    dur = 0.55
    n = int(SR * dur)
    t = np.arange(n) / SR
    chime = (np.sin(2 * math.pi * 660 * t) + 0.38 * np.sin(2 * math.pi * 990 * t) + 0.18 * np.sin(2 * math.pi * 1320 * t)) * env_ad(n, 0.003, 0.22)
    tap = np.pad(wood_tap(340.0, 0.12), (0, n - int(SR * 0.12))) * 0.42
    save_mp3("sfx_stone", norm(convolve_stereo(chime * 0.55 + tap, ROOM_IR, 0.32), 0.76), "96k")


def sfx_clan_pick():
    """Warm heroic Norse lyre chord + resonant bronze reveal swell when picking a Clan card."""
    dur = 1.45
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    # Soft parchment flip at start
    flip = bandpass(RNG.standard_normal(int(SR * 0.09)), 700, 2400, 2) * env_ad(int(SR * 0.09), 0.004, 0.024)
    mix_at(mix, flip, 0.0, 0.38)
    # Warm sunlit D5–A5–D6–F#6 Nordic reveal chord
    for i, m in enumerate((50, 57, 62, 66)):
        mix_at(mix, pluck_lyre(midi_hz(m), 1.25, 0.60, damping=0.9972), 0.03 + i * 0.065, 0.38, -0.24 + 0.16 * i)
    mix_at(mix, nordic_horn(midi_hz(50), 0.95), 0.06, 0.24, 0.0)
    save_mp3("sfx_clan_pick", norm(convolve_stereo(mix, HALL_IR, 0.42), 0.80), "96k")


def sfx_card_pick():
    """Crisp warm parchment card flip + soft wooden chime when drafting/choosing a card."""
    dur = 0.55
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    flip = bandpass(RNG.standard_normal(int(SR * 0.10)), 850, 2800, 2) * env_ad(int(SR * 0.10), 0.005, 0.025)
    mix_at(mix, flip, 0.0, 0.48, -0.10)
    mix_at(mix, pluck_lyre(midi_hz(69), 0.42, 0.55, damping=0.9965), 0.035, 0.34, 0.10)
    mix_at(mix, pluck_lyre(midi_hz(74), 0.42, 0.58, damping=0.9965), 0.095, 0.28, -0.06)
    save_mp3("sfx_card_pick", norm(convolve_stereo(mix, ROOM_IR, 0.28), 0.72), "96k")


def sfx_social_send():
    """Warm parchment seal tap + gentle rising fifth chime when sending a friend request or invite."""
    dur = 0.58
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    seal = lowpass(RNG.standard_normal(int(SR * 0.06)), 680.0, 2) * env_ad(int(SR * 0.06), 0.003, 0.015) * 0.35
    mix_at(mix, seal, 0.0, 0.72)
    mix_at(mix, pluck_lyre(midi_hz(62), 0.42, 0.58, damping=0.9968), 0.02, 0.36, -0.14)
    mix_at(mix, pluck_lyre(midi_hz(69), 0.48, 0.64, damping=0.9970), 0.11, 0.40, 0.14)
    save_mp3("sfx_social_send", norm(convolve_stereo(mix, ROOM_IR, 0.30), 0.76), "96k")


def sfx_social_receive():
    """Friendly double Nordic raven-bell chime when a friend request or game invite arrives."""
    dur = 0.95
    n = int(SR * dur)
    mix = np.zeros((n, 2))
    for i, (ts, m, pan, g) in enumerate(((0.00, 69, -0.18, 0.36), (0.13, 74, 0.18, 0.42), (0.28, 81, 0.0, 0.32))):
        bn = int(SR * 0.62)
        bt = np.arange(bn) / SR
        bell = (
            np.sin(2 * math.pi * midi_hz(m) * bt) * 0.75
            + np.sin(2 * math.pi * midi_hz(m + 12) * bt) * 0.25
        ) * env_ad(bn, 0.005, 0.28)
        mix_at(mix, bell, ts, g, pan)
        mix_at(mix, pluck_lyre(midi_hz(m - 12), 0.55, 0.62, damping=0.9972), ts, g * 0.65, -pan)
    save_mp3("sfx_social_receive", norm(convolve_stereo(mix, HALL_IR, 0.38), 0.78), "96k")


def sfx_error():
    save_mp3("sfx_error", norm(convolve_stereo(wood_tap(160.0, 0.20), ROOM_IR, 0.18), 0.62), "96k")


if __name__ == "__main__":
    print("=== Generating Norguard 100% Free Original Nordic Audio ===")
    build_music_meadow()
    build_music_winter()
    for fn in (
        sfx_click, sfx_card_play, sfx_card_draw, sfx_card_pick, sfx_clan_pick,
        sfx_social_send, sfx_social_receive,
        sfx_tile_place, sfx_build, sfx_recruit, sfx_move, sfx_territory_close,
        sfx_harvest, sfx_winter, sfx_creature_move, sfx_battle_start,
        sfx_dice_roll, sfx_clash, sfx_victory, sfx_defeat, sfx_stone, sfx_error,
    ):
        fn()
    print("ALL_AUDIO_DONE")
