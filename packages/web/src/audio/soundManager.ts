import { assetUrl } from '../assetUrl';

export type SfxId =
  | 'click'
  | 'card_play'
  | 'card_draw'
  | 'card_pick'
  | 'clan_pick'
  | 'social_send'
  | 'social_receive'
  | 'tile_place'
  | 'build'
  | 'recruit'
  | 'move'
  | 'territory_close'
  | 'harvest'
  | 'winter'
  | 'creature_move'
  | 'battle_start'
  | 'dice_roll'
  | 'clash'
  | 'victory'
  | 'defeat'
  | 'stone'
  | 'error';

export type MusicTrackId = 'meadow' | 'winter';
export type MusicMode = 'auto' | 'meadow' | 'winter';

const STORAGE_KEY = 'norguard.audio.v2';

export interface AudioPrefs {
  muted: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  masterVol: number;
  musicVol: number;
  sfxVol: number;
  musicMode: MusicMode;
}

const DEFAULT_PREFS: AudioPrefs = {
  muted: false,
  musicMuted: false,
  sfxMuted: false,
  masterVol: 0.9,
  musicVol: 0.4,
  sfxVol: 0.78,
  musicMode: 'auto',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function loadPrefs(): AudioPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<AudioPrefs>;
    return {
      muted: Boolean(p.muted),
      musicMuted: Boolean(p.musicMuted),
      sfxMuted: Boolean(p.sfxMuted),
      masterVol: typeof p.masterVol === 'number' ? clamp01(p.masterVol) : DEFAULT_PREFS.masterVol,
      musicVol: typeof p.musicVol === 'number' ? clamp01(p.musicVol) : DEFAULT_PREFS.musicVol,
      sfxVol: typeof p.sfxVol === 'number' ? clamp01(p.sfxVol) : DEFAULT_PREFS.sfxVol,
      musicMode: p.musicMode === 'meadow' || p.musicMode === 'winter' ? p.musicMode : 'auto',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(p: AudioPrefs) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore private-mode storage errors
  }
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private sfxBuffers = new Map<SfxId, AudioBuffer>();
  private loadingSfx = new Map<SfxId, Promise<AudioBuffer | null>>();
  private musicEls: Partial<Record<MusicTrackId, HTMLAudioElement>> = {};
  private currentTrack: MusicTrackId | null = null;
  private seasonalTrack: MusicTrackId = 'meadow';
  private fadeTimer: number | null = null;
  private unlocked = false;
  private prefs: AudioPrefs = typeof window !== 'undefined' ? loadPrefs() : DEFAULT_PREFS;
  private listeners = new Set<() => void>();

  public getPrefs(): AudioPrefs {
    return { ...this.prefs };
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private effectiveSfxVol(): number {
    return this.prefs.muted || this.prefs.sfxMuted ? 0 : this.prefs.masterVol * this.prefs.sfxVol;
  }

  private effectiveMusicVol(): number {
    return this.prefs.muted || this.prefs.musicMuted ? 0 : this.prefs.masterVol * this.prefs.musicVol;
  }

  private effectiveTrack(): MusicTrackId {
    return this.seasonalTrack;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || import.meta.env.VITE_LEGACY_CLIENT === 'true') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.effectiveSfxVol();
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private syncGains() {
    if (this.sfxGain) this.sfxGain.gain.value = this.effectiveSfxVol();
    this.syncMusicElementVolumes();
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.unlocked) {
      this.unlocked = true;
      for (const id of ['click', 'card_play', 'card_draw', 'tile_place', 'build', 'move', 'dice_roll', 'clash'] as SfxId[]) {
        void this.loadSfx(id);
      }
      this.applyMusicTrack(this.effectiveTrack());
    }
  }

  private update(patch: Partial<AudioPrefs>) {
    this.prefs = { ...this.prefs, ...patch };
    savePrefs(this.prefs);
    this.syncGains();
    this.emit();
  }

  public toggleMute() {
    this.unlock();
    this.update({ muted: !this.prefs.muted });
  }

  public toggleMusicMute() {
    this.unlock();
    this.update({ musicMuted: !this.prefs.musicMuted, muted: this.prefs.musicMuted ? false : this.prefs.muted });
  }

  public toggleSfxMute() {
    this.unlock();
    this.update({ sfxMuted: !this.prefs.sfxMuted, muted: this.prefs.sfxMuted ? false : this.prefs.muted });
  }

  public setMasterVolume(v: number) {
    const next = clamp01(v);
    this.update({ masterVol: next, muted: next > 0 ? false : this.prefs.muted });
  }

  public setMusicVolume(v: number) {
    const next = clamp01(v);
    this.update({ musicVol: next, musicMuted: next > 0 ? false : this.prefs.musicMuted, muted: next > 0 ? false : this.prefs.muted });
  }

  public setSfxVolume(v: number) {
    const next = clamp01(v);
    this.update({ sfxVol: next, sfxMuted: next > 0 ? false : this.prefs.sfxMuted, muted: next > 0 ? false : this.prefs.muted });
  }

  public setMusicMode(mode: MusicMode) {
    this.unlock();
    this.update({ musicMode: mode });
    if (this.unlocked) {
      this.applyMusicTrack(this.effectiveTrack());
    }
  }

  public resetDefaults() {
    this.unlock();
    this.update({ ...DEFAULT_PREFS });
    if (this.unlocked) {
      this.applyMusicTrack(this.effectiveTrack());
    }
  }

  private getMusicEl(id: MusicTrackId): HTMLAudioElement {
    let el = this.musicEls[id];
    if (!el) {
      el = new Audio(assetUrl(`/audio/music_${id}.mp3`));
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.musicEls[id] = el;
    }
    return el;
  }

  private syncMusicElementVolumes() {
    const targetVol = this.effectiveMusicVol();
    for (const [id, el] of Object.entries(this.musicEls) as Array<[MusicTrackId, HTMLAudioElement | undefined]>) {
      if (!el) continue;
      el.volume = id === this.currentTrack ? targetVol : 0;
      if (id === this.currentTrack && targetVol > 0 && el.paused && this.unlocked) {
        void el.play().catch(() => {});
      }
    }
  }

  public setMusicTrack(id: MusicTrackId) {
    this.seasonalTrack = id;
    if (!this.unlocked) return;
    this.applyMusicTrack(this.effectiveTrack());
  }

  private applyMusicTrack(id: MusicTrackId) {
    if (import.meta.env.VITE_LEGACY_CLIENT === 'true') return;
    if (this.currentTrack === id) {
      const el = this.getMusicEl(id);
      if (el.paused && this.effectiveMusicVol() > 0) void el.play().catch(() => {});
      return;
    }
    const prevId = this.currentTrack;
    this.currentTrack = id;
    const nextEl = this.getMusicEl(id);
    const prevEl = prevId ? this.musicEls[prevId] : undefined;
    nextEl.volume = 0;
    void nextEl.play().catch(() => {});

    if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
    const steps = 18;
    let step = 0;
    const prevStart = prevEl?.volume ?? 0;
    this.fadeTimer = window.setInterval(() => {
      step += 1;
      const t = step / steps;
      const goal = this.effectiveMusicVol();
      nextEl.volume = goal * t;
      if (prevEl) prevEl.volume = prevStart * (1 - t);
      if (step >= steps) {
        if (this.fadeTimer !== null) {
          window.clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        if (prevEl) {
          prevEl.pause();
          prevEl.volume = 0;
        }
      }
    }, 60);
  }

  private loadSfx(id: SfxId): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers.get(id);
    if (cached) return Promise.resolve(cached);
    const pending = this.loadingSfx.get(id);
    if (pending) return pending;

    const p = (async () => {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      try {
        const res = await fetch(assetUrl(`/audio/sfx_${id}.mp3`));
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        this.sfxBuffers.set(id, buf);
        return buf;
      } catch {
        return null;
      } finally {
        this.loadingSfx.delete(id);
      }
    })();
    this.loadingSfx.set(id, p);
    return p;
  }

  public play(id: SfxId, opts?: { volume?: number; pitchJitter?: number; delayMs?: number }) {
    if (this.effectiveSfxVol() <= 0.001) return;
    const fire = () => {
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const trigger = (buf: AudioBuffer | null) => {
        if (!buf || !this.ctx || !this.sfxGain || this.effectiveSfxVol() <= 0.001) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const jitter = opts?.pitchJitter ?? (id === 'click' || id === 'move' || id === 'dice_roll' ? 0.05 : 0.02);
        if (jitter > 0) {
          src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
        }
        if (opts?.volume !== undefined && opts.volume !== 1) {
          const g = this.ctx.createGain();
          g.gain.value = opts.volume;
          src.connect(g);
          g.connect(this.sfxGain);
        } else {
          src.connect(this.sfxGain);
        }
        src.start();
      };
      const cached = this.sfxBuffers.get(id);
      if (cached) trigger(cached);
      else void this.loadSfx(id).then(trigger);
    };

    if (opts?.delayMs && opts.delayMs > 0) {
      window.setTimeout(fire, opts.delayMs);
    } else {
      fire();
    }
  }
}

export const soundManager = new SoundManager();
