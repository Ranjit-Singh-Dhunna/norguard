import { useEffect, useRef, useState } from 'react';
import type { DieFace } from '@norguard/shared';

interface DiceRoller3DProps {
  /** Engine-rolled face ID to land on (triggers tumble whenever rollKey changes) */
  faceId?: string;
  rollKey?: string | number;
  label?: string;
  size?: number;
  allowTestRoll?: boolean;
  onFaceClick?: (face: DieFace) => void;
}

const FACE_TRANSFORMS: Record<string, { rx: number; ry: number; title: string; glyph: string }> = {
  die_0: { rx: 0, ry: 0, title: 'Blank', glyph: '·' },
  die_1a: { rx: 0, ry: -90, title: '1 Axe', glyph: '🪓' },
  die_2a: { rx: 0, ry: 90, title: '2 Axes', glyph: '🪓🪓' },
  die_3a: { rx: -90, ry: 0, title: '3 Axes', glyph: '🪓🪓🪓' },
  die_1s: { rx: 90, ry: 0, title: '1 Skull', glyph: '💀' },
  die_hybrid: { rx: 0, ry: 180, title: '1 Axe OR 1 Skull', glyph: '🪓/💀' },
};

const FACE_IDS = Object.keys(FACE_TRANSFORMS);

export function DiceRoller3D({
  faceId = 'die_hybrid',
  rollKey,
  label,
  size = 64,
  allowTestRoll = false,
}: DiceRoller3DProps) {
  const [activeFace, setActiveFace] = useState(faceId);
  const [spins, setSpins] = useState({ x: 0, y: 0 });
  const [rolling, setRolling] = useState(false);
  const prevKeyRef = useRef<string | number | undefined>(rollKey);
  const half = size / 2;

  const triggerRoll = (targetFaceId: string) => {
    setRolling(true);
    setActiveFace(targetFaceId);
    setSpins((prev) => ({
      x: prev.x + 720,
      y: prev.y + 1080,
    }));
    window.setTimeout(() => setRolling(false), 950);
  };

  useEffect(() => {
    if (rollKey !== undefined && rollKey !== prevKeyRef.current) {
      prevKeyRef.current = rollKey;
      triggerRoll(faceId);
    } else if (faceId && faceId !== activeFace && rollKey === undefined) {
      setActiveFace(faceId);
    }
  }, [faceId, rollKey]);

  const target = FACE_TRANSFORMS[activeFace] ?? FACE_TRANSFORMS['die_0']!;
  // Resting slight isometric tilt showing front, right & top cleanly right-side up
  const rotX = spins.x + target.rx - 14;
  const rotY = spins.y + target.ry - 20;

  const handleTestRoll = () => {
    const pick = FACE_IDS[Math.floor(Math.random() * FACE_IDS.length)]!;
    triggerRoll(pick);
  };

  const faceStyle = (transform: string) => ({
    width: size,
    height: size,
    transform,
  });

  return (
    <div className="dice3d-wrap">
      <div
        className={`dice3d-stage ${rolling ? 'rolling' : ''}`}
        style={{ width: size + 30, height: size + 30, perspective: 520 }}
      >
        <div
          className="dice3d-cube"
          style={{
            width: size,
            height: size,
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          }}
        >
          <div className="dice3d-face" style={faceStyle(`translateZ(${half}px)`)}>
            <span className="dice3d-glyph blank">○</span>
            <span className="dice3d-sub">BLANK</span>
          </div>
          <div className="dice3d-face" style={faceStyle(`rotateY(90deg) translateZ(${half}px)`)}>
            <span className="dice3d-glyph">🪓</span>
            <span className="dice3d-sub">1 AXE</span>
          </div>
          <div className="dice3d-face" style={faceStyle(`rotateY(-90deg) translateZ(${half}px)`)}>
            <span className="dice3d-glyph">🪓🪓</span>
            <span className="dice3d-sub">2 AXES</span>
          </div>
          <div className="dice3d-face" style={faceStyle(`rotateX(90deg) translateZ(${half}px)`)}>
            <span className="dice3d-glyph small">🪓🪓🪓</span>
            <span className="dice3d-sub">3 AXES</span>
          </div>
          <div className="dice3d-face skull" style={faceStyle(`rotateX(-90deg) translateZ(${half}px)`)}>
            <span className="dice3d-glyph">💀</span>
            <span className="dice3d-sub">1 SKULL</span>
          </div>
          <div className="dice3d-face hybrid" style={faceStyle(`rotateY(180deg) translateZ(${half}px)`)}>
            <span className="dice3d-glyph small">🪓 / 💀</span>
            <span className="dice3d-sub">CHOICE</span>
          </div>
        </div>
      </div>
      <div className="dice3d-meta">
        <div className="dice3d-label">{label ?? target.title}</div>
        {allowTestRoll && (
          <button
            className="dice3d-roll-btn"
            onClick={handleTestRoll}
            disabled={rolling}
          >
            {rolling ? 'Rolling…' : 'Roll 3D Die'}
          </button>
        )}
      </div>
    </div>
  );
}
