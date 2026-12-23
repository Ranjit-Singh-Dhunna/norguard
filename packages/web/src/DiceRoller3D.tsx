import { useEffect, useRef, useState } from 'react';
import type { DieFace } from '@norguard/shared';
import { AxeIcon, SkullIcon } from './Icons';

interface DiceRoller3DProps {
  /** Engine-rolled face ID to land on (triggers tumble whenever rollKey changes) */
  faceId?: string;
  rollKey?: string | number;
  label?: string;
  size?: number;
  allowTestRoll?: boolean;
  onFaceClick?: (face: DieFace) => void;
}

const FACE_TRANSFORMS: Record<string, { rx: number; ry: number; title: string; tone: string }> = {
  die_0: { rx: 0, ry: 0, title: 'Blank', tone: 'blank' },
  die_1a: { rx: 0, ry: -90, title: '1 Axe', tone: 'axe' },
  die_2a: { rx: 0, ry: 90, title: '2 Axes', tone: 'axe' },
  die_3a: { rx: -90, ry: 0, title: '3 Axes', tone: 'axe-crit' },
  die_1s: { rx: 90, ry: 0, title: '1 Skull', tone: 'skull' },
  die_hybrid: { rx: 0, ry: 180, title: '1 Axe or 1 Skull', tone: 'hybrid' },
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
  const [impactTick, setImpactTick] = useState(0);
  const prevKeyRef = useRef<string | number | undefined>(rollKey);
  const half = size / 2;

  const triggerRoll = (targetFaceId: string) => {
    setRolling(true);
    setActiveFace(targetFaceId);
    setSpins((prev) => ({
      x: prev.x + 720,
      y: prev.y + 1080,
    }));
    window.setTimeout(() => {
      setRolling(false);
      setImpactTick((n) => n + 1);
    }, 900);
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
  const rotX = spins.x + target.rx - 15;
  const rotY = spins.y + target.ry - 22;

  const handleTestRoll = () => {
    const pick = FACE_IDS[Math.floor(Math.random() * FACE_IDS.length)]!;
    triggerRoll(pick);
  };

  const faceStyle = (transform: string) => ({
    width: size,
    height: size,
    transform,
  });

  const iconSize = Math.round(size * 0.34);

  return (
    <div className={`ng-dice-wrap tone-${target.tone}`}>
      <div
        className={`ng-dice-stage ${rolling ? 'rolling' : ''}`}
        style={{ width: size + 36, height: size + 36, perspective: 620 }}
      >
        {/* Expanding impact shockwave ring when the sculpted die slams down */}
        {impactTick > 0 && <span key={impactTick} className="ng-dice-shockwave" aria-hidden="true" />}
        <div
          className="ng-dice-shadow"
          style={{ width: size * 0.88, height: size * 0.32 }}
          aria-hidden="true"
        />
        <div
          className="ng-dice-cube"
          style={{
            width: size,
            height: size,
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          }}
        >
          {/* Face 0: Blank Rune */}
          <div className="ng-dice-face blank" style={faceStyle(`translateZ(${half}px)`)}>
            <span className="ng-dice-rune-ring" />
            <span className="ng-dice-num">0</span>
            <span className="ng-dice-sub">MISS</span>
          </div>

          {/* Face 1: 1 Axe */}
          <div className="ng-dice-face axe" style={faceStyle(`rotateY(90deg) translateZ(${half}px)`)}>
            <div className="ng-dice-emblem">
              <span className="ng-dice-num">1</span>
              <AxeIcon size={iconSize} color="#b86e06" />
            </div>
            <span className="ng-dice-sub">AXE</span>
          </div>

          {/* Face 2: 2 Axes */}
          <div className="ng-dice-face axe" style={faceStyle(`rotateY(-90deg) translateZ(${half}px)`)}>
            <div className="ng-dice-emblem">
              <span className="ng-dice-num">2</span>
              <AxeIcon size={iconSize} color="#9c5904" />
            </div>
            <span className="ng-dice-sub">AXES</span>
          </div>

          {/* Face 3: 3 Axes (Critical!) */}
          <div className="ng-dice-face axe-crit" style={faceStyle(`rotateX(90deg) translateZ(${half}px)`)}>
            <div className="ng-dice-emblem">
              <span className="ng-dice-num">3</span>
              <AxeIcon size={iconSize} color="#7a4202" />
            </div>
            <span className="ng-dice-sub">CRIT</span>
          </div>

          {/* Face 4: 1 Skull */}
          <div className="ng-dice-face skull" style={faceStyle(`rotateX(-90deg) translateZ(${half}px)`)}>
            <div className="ng-dice-emblem">
              <span className="ng-dice-num">1</span>
              <SkullIcon size={iconSize} color="#a8202c" />
            </div>
            <span className="ng-dice-sub">SKULL</span>
          </div>

          {/* Face 5: Hybrid Choice */}
          <div className="ng-dice-face hybrid" style={faceStyle(`rotateY(180deg) translateZ(${half}px)`)}>
            <div className="ng-dice-emblem hybrid">
              <AxeIcon size={Math.round(iconSize * 0.85)} color="#9c5e04" />
              <span className="ng-dice-slash">/</span>
              <SkullIcon size={Math.round(iconSize * 0.85)} color="#a8202c" />
            </div>
            <span className="ng-dice-sub">CHOICE</span>
          </div>
        </div>
      </div>

      <div className="ng-dice-meta">
        <div className={`ng-dice-pill tone-${target.tone}`}>{label ?? target.title}</div>
        {allowTestRoll && (
          <button
            className="ng-dice-roll-btn"
            onClick={handleTestRoll}
            disabled={rolling}
          >
            {rolling ? 'Rolling…' : 'Test Roll'}
          </button>
        )}
      </div>
    </div>
  );
}
