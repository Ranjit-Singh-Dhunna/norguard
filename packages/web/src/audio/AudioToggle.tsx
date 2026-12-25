import { useEffect, useRef, useState } from 'react';
import { soundManager } from './soundManager';

interface AudioToggleProps {
  /** 'hud' matches the compact in-game top-right bar; 'landing' matches the landing page pill bar. */
  variant?: 'hud' | 'landing';
}

/** Game-style Audio settings popover (Master / Music / SFX sliders, separate mutes, test chime & reset). */
export function AudioToggle({ variant = 'hud' }: AudioToggleProps) {
  const [prefs, setPrefs] = useState(() => soundManager.getPrefs());
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => soundManager.subscribe(() => setPrefs(soundManager.getPrefs())), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const allSilent =
    prefs.muted ||
    prefs.masterVol <= 0.005 ||
    ((prefs.musicMuted || prefs.musicVol <= 0.005) && (prefs.sfxMuted || prefs.sfxVol <= 0.005));

  const btnClass =
    variant === 'landing'
      ? `landing-pill-btn ng-audio-trigger-landing ${open ? 'active' : ''} ${allSilent ? 'is-muted' : ''}`
      : `hud-log-toggle ng-audio-trigger-hud ${open ? 'active' : ''} ${allSilent ? 'is-muted' : ''}`;

  const pctNum = (v: number, muted: boolean) => (muted ? 0 : Math.round(v * 100));

  const sliderStyle = (val: number) =>
    ({ '--pct': `${val}%` } as React.CSSProperties);

  const masterVal = pctNum(prefs.masterVol, prefs.muted);
  const musicVal = pctNum(prefs.musicVol, prefs.muted || prefs.musicMuted);
  const sfxVal = pctNum(prefs.sfxVol, prefs.muted || prefs.sfxMuted);

  return (
    <div className={`ng-audio-wrap ${variant}`} ref={wrapRef}>
      <button
        type="button"
        className={btnClass}
        onClick={() => {
          soundManager.unlock();
          setOpen((v) => !v);
        }}
        title={allSilent ? 'Audio Muted (click for controls)' : 'Audio Settings'}
        aria-label="Audio Settings"
        aria-expanded={open}
      >
        Audio
      </button>

      {open && (
        <div className="ng-audio-pop" role="dialog" aria-label="Audio Settings">
          <div className="ng-audio-head">
            <span>Audio Settings</span>
            <button
              type="button"
              className={`ng-audio-mute-btn ${prefs.muted ? 'muted' : ''}`}
              onClick={() => soundManager.toggleMute()}
            >
              {prefs.muted ? 'Unmute All' : 'Mute All'}
            </button>
          </div>

          <div className="ng-audio-group">
            <div className="ng-audio-label-row">
              <span className="ng-audio-name">Master</span>
              <span className="ng-audio-pct">{masterVal}%</span>
            </div>
            <input
              type="range"
              className="ng-audio-slider"
              style={sliderStyle(masterVal)}
              min={0}
              max={1}
              step={0.01}
              value={prefs.muted ? 0 : prefs.masterVol}
              onChange={(e) => soundManager.setMasterVolume(Number(e.target.value))}
              aria-label="Master Volume"
            />
          </div>

          <div className="ng-audio-group">
            <div className="ng-audio-label-row">
              <button
                type="button"
                className={`ng-audio-chip-mute ${prefs.musicMuted || prefs.muted ? 'muted' : ''}`}
                onClick={() => soundManager.toggleMusicMute()}
                title={prefs.musicMuted ? 'Unmute Music' : 'Mute Music'}
              >
                Music
              </button>
              <span className="ng-audio-pct">{musicVal}%</span>
            </div>
            <input
              type="range"
              className="ng-audio-slider"
              style={sliderStyle(musicVal)}
              min={0}
              max={1}
              step={0.01}
              value={prefs.muted || prefs.musicMuted ? 0 : prefs.musicVol}
              onChange={(e) => soundManager.setMusicVolume(Number(e.target.value))}
              aria-label="Music Volume"
            />
          </div>

          <div className="ng-audio-group">
            <div className="ng-audio-label-row">
              <button
                type="button"
                className={`ng-audio-chip-mute ${prefs.sfxMuted || prefs.muted ? 'muted' : ''}`}
                onClick={() => soundManager.toggleSfxMute()}
                title={prefs.sfxMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
              >
                SFX
              </button>
              <span className="ng-audio-pct">{sfxVal}%</span>
            </div>
            <input
              type="range"
              className="ng-audio-slider"
              style={sliderStyle(sfxVal)}
              min={0}
              max={1}
              step={0.01}
              value={prefs.muted || prefs.sfxMuted ? 0 : prefs.sfxVol}
              onChange={(e) => soundManager.setSfxVolume(Number(e.target.value))}
              aria-label="Sound Effects Volume"
            />
          </div>

          <div className="ng-audio-foot">
            <button
              type="button"
              className="ng-audio-foot-btn"
              onClick={() => {
                soundManager.unlock();
                soundManager.play('territory_close', { volume: 0.85 });
              }}
            >
              Test SFX
            </button>
            <button
              type="button"
              className="ng-audio-foot-btn subtle"
              onClick={() => {
                soundManager.resetDefaults();
                soundManager.play('click', { volume: 0.55 });
              }}
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
