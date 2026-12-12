import React from 'react';

interface FlakeSpec {
  id: number;
  left: string;
  size: string;
  duration: string;
  delay: string;
  opacity: number;
  glyph: '❄' | '❅' | '❆' | '•';
  drift: string;
}

const SNOWFLAKES: FlakeSpec[] = Array.from({ length: 44 }, (_, i) => {
  const glyphs: FlakeSpec['glyph'][] = ['❄', '•', '❅', '•', '❆', '•'];
  const glyph = glyphs[i % glyphs.length];
  const isDot = glyph === '•';
  return {
    id: i,
    left: `${(i * 2.31 + (i % 5) * 1.4) % 99}%`,
    size: isDot ? `${8 + (i % 4) * 4}px` : `${11 + (i % 4) * 5}px`,
    duration: `${8 + (i % 9) * 1.9}s`,
    delay: `${-((i * 1.37) % 16)}s`,
    opacity: isDot ? 0.55 + (i % 3) * 0.14 : 0.48 + (i % 4) * 0.12,
    glyph,
    drift: `${(i % 2 === 0 ? 1 : -1) * (18 + (i % 4) * 10)}px`,
  };
});

const BULB_COLORS = [
  { fill: '#ff4d5a', glow: 'rgba(255, 77, 90, 0.85)' },   // Holly Red
  { fill: '#ffd15c', glow: 'rgba(255, 209, 92, 0.85)' },  // Warm Gold
  { fill: '#38d996', glow: 'rgba(56, 217, 150, 0.85)' },  // Pine Emerald
  { fill: '#60c7ff', glow: 'rgba(96, 199, 255, 0.85)' },  // Frost Blue
  { fill: '#ff8a3d', glow: 'rgba(255, 138, 61, 0.85)' },  // Fireplace Amber
];

/**
 * Draped evergreen string-lights garland across the top edge of the viewport.
 */
export const ChristmasLightsGarland: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const bulbCount = compact ? 14 : 24;
  return (
    <div
      className="no-print pointer-events-none relative z-40 w-full overflow-hidden select-none"
      style={{ height: compact ? 34 : 42 }}
      aria-hidden="true"
    >
      {/* Draped wire + pine garland SVG */}
      <svg
        viewBox="0 0 1200 44"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        {/* Subtle evergreen pine bough silhouette */}
        <path
          d="M0,4 Q75,24 150,8 Q225,24 300,8 Q375,24 450,8 Q525,24 600,8 Q675,24 750,8 Q825,24 900,8 Q975,24 1050,8 Q1125,24 1200,4 L1200,0 L0,0 Z"
          fill="rgba(12, 58, 42, 0.82)"
        />
        <path
          d="M0,6 Q75,25 150,9 Q225,25 300,9 Q375,25 450,9 Q525,25 600,9 Q675,25 750,9 Q825,25 900,9 Q975,25 1050,9 Q1125,25 1200,6"
          fill="none"
          stroke="#19523b"
          strokeWidth="3.5"
        />
        <path
          d="M0,6 Q75,25 150,9 Q225,25 300,9 Q375,25 450,9 Q525,25 600,9 Q675,25 750,9 Q825,25 900,9 Q975,25 1050,9 Q1125,25 1200,6"
          fill="none"
          stroke="#2d7a59"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        />
      </svg>

      {/* Hanging glowing bulbs */}
      <div className="relative flex h-full w-full items-start justify-around px-2">
        {Array.from({ length: bulbCount }, (_, i) => {
          const color = BULB_COLORS[i % BULB_COLORS.length];
          const waveOffset = Math.round(Math.sin((i / (bulbCount - 1)) * Math.PI * 8) * 5 + 10);
          return (
            <div
              key={i}
              className="flex flex-col items-center"
              style={{ marginTop: `${compact ? Math.max(4, waveOffset - 3) : waveOffset}px` }}
            >
              <span className="h-1.5 w-2 rounded-t-sm bg-emerald-950 border border-emerald-700/60" />
              <span
                className="christmas-bulb h-3.5 w-2.5 rounded-b-full rounded-t-sm"
                style={{
                  backgroundColor: color.fill,
                  boxShadow: `0 0 10px 3px ${color.glow}, 0 0 20px 4px ${color.glow}`,
                  animationDelay: `${(i % 5) * 0.45}s`,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Rich multi-layered falling snowflakes across the viewport.
 */
export const SnowfallOverlay: React.FC = () => {
  return (
    <div
      className="no-print pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
      aria-hidden="true"
    >
      {SNOWFLAKES.map((flake) => (
        <span
          key={flake.id}
          className="snowflake-rich"
          style={
            {
              left: flake.left,
              fontSize: flake.size,
              opacity: flake.opacity,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              '--snow-drift': flake.drift,
            } as React.CSSProperties
          }
        >
          {flake.glyph}
        </span>
      ))}
    </div>
  );
};

/**
 * Cozy frosted evergreen pine trees & snowdrift horizon anchored at the bottom edge.
 */
export const SnowyPineBackdrop: React.FC = () => {
  return (
    <div
      className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-0 overflow-hidden select-none"
      style={{ height: 118 }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="snowDriftBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(226, 244, 255, 0.24)" />
            <stop offset="100%" stopColor="rgba(180, 220, 240, 0.06)" />
          </linearGradient>
          <linearGradient id="snowDriftFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(241, 249, 255, 0.34)" />
            <stop offset="100%" stopColor="rgba(215, 238, 252, 0.12)" />
          </linearGradient>
        </defs>

        {/* Evergreen silhouettes tucked along left & right edges */}
        <g fill="rgba(12, 58, 44, 0.72)">
          <polygon points="45,108 75,38 105,108" />
          <polygon points="95,112 120,56 145,112" />
          <polygon points="15,115 38,62 62,115" />

          <polygon points="1335,108 1365,36 1395,108" />
          <polygon points="1290,112 1315,58 1340,112" />
          <polygon points="1385,115 1412,56 1438,115" />

          <polygon points="310,116 330,72 350,116" opacity="0.55" />
          <polygon points="1095,116 1118,68 1140,116" opacity="0.55" />
        </g>

        {/* Tiny golden tree topper stars */}
        <g fill="#fde28a" opacity="0.85">
          <circle cx="75" cy="36" r="2.8" />
          <circle cx="1365" cy="34" r="2.8" />
          <circle cx="120" cy="54" r="2" />
          <circle cx="1315" cy="56" r="2" />
        </g>

        {/* Gentle rolling snowdrifts */}
        <path
          d="M0,92 Q210,64 420,90 T860,86 T1240,92 T1440,80 L1440,120 L0,120 Z"
          fill="url(#snowDriftBack)"
        />
        <path
          d="M0,104 Q280,82 560,104 T1120,100 T1440,94 L1440,120 L0,120 Z"
          fill="url(#snowDriftFront)"
        />
      </svg>
    </div>
  );
};

/**
 * Crisp festive Holly leaves & red berries emblem.
 */
export const HollySprig: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    {/* Left holly leaf */}
    <path
      d="M23 25 C17 17, 8 16, 4 21 C8 23, 8 27, 5 30 C11 30, 16 33, 22 27 Z"
      fill="#1e7d4f"
      stroke="#0f472d"
      strokeWidth="1.2"
    />
    {/* Right holly leaf */}
    <path
      d="M25 25 C31 17, 40 16, 44 21 C40 23, 40 27, 43 30 C37 30, 32 33, 26 27 Z"
      fill="#259960"
      stroke="#0f472d"
      strokeWidth="1.2"
    />
    {/* Top leaf accent */}
    <path
      d="M24 22 C20 14, 21 7, 24 4 C27 7, 28 14, 24 22 Z"
      fill="#1b7248"
      stroke="#0f472d"
      strokeWidth="1.1"
    />
    {/* Glowing crimson holly berries */}
    <circle cx="24" cy="25" r="4.2" fill="#e52e42" />
    <circle cx="19.5" cy="28.5" r="3.6" fill="#c91f32" />
    <circle cx="28.5" cy="28.5" r="3.6" fill="#d9293c" />
    {/* Berry highlights */}
    <circle cx="22.8" cy="23.6" r="1.2" fill="#ff9ca6" />
    <circle cx="18.5" cy="27.3" r="1" fill="#ff9ca6" />
    <circle cx="27.5" cy="27.3" r="1" fill="#ff9ca6" />
  </svg>
);

/**
 * Frosted snowdrift cap that sits gently along the top edge of festive cards.
 */
export const CardSnowCap: React.FC = () => (
  <div
    className="no-print pointer-events-none absolute inset-x-0 top-0 z-10 h-3 overflow-hidden rounded-t-3xl opacity-75"
    aria-hidden="true"
  >
    <svg viewBox="0 0 800 16" preserveAspectRatio="none" className="h-full w-full">
      <path
        d="M0,0 L800,0 L800,6 Q760,14 720,7 Q680,2 640,9 Q590,15 540,7 Q480,2 430,10 Q380,15 330,6 Q280,2 230,9 Q180,15 120,7 Q60,2 0,10 Z"
        fill="rgba(235, 247, 255, 0.32)"
      />
    </svg>
  </div>
);
