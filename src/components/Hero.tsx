const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 37) % 200 + 12,
  r: 1.5 + (i % 3),
  delay: (i * 0.73) % 6,
  duration: 5 + (i % 5),
}))

/** Cosy reading corner: snowy window, a cat on the sill, lamp and a steaming cup. */
function Scene() {
  return (
    <svg className="scene" viewBox="0 0 420 260" role="img" aria-hidden="true">
      <defs>
        <radialGradient id="lamp-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd27a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f4f63" />
          <stop offset="1" stopColor="#5a3a6b" />
        </linearGradient>
        <clipPath id="window-clip"><rect x="40" y="24" width="224" height="170" rx="10" /></clipPath>
      </defs>
      {/* window with night sky and snow */}
      <rect x="40" y="24" width="224" height="170" rx="10" fill="url(#sky)" />
      <g clipPath="url(#window-clip)">
        <circle cx="220" cy="60" r="16" fill="#fff4d6" />
        <path d="M40 170 Q90 140 150 160 T264 150 V194 H40 Z" fill="#e8f0ff" />
        <path d="M70 160 l14 -34 l14 34 z M190 156 l12 -28 l12 28 z" fill="#2f6b4f" stroke="#2b1d14" strokeWidth="2" />
        {FLAKES.map((f, i) => (
          <circle key={i} className="flake" cx={f.x + 40} cy="10" r={f.r} fill="#fff"
            style={{ animationDelay: `-${f.delay}s`, animationDuration: `${f.duration}s` }} />
        ))}
      </g>
      <rect x="40" y="24" width="224" height="170" rx="10" fill="none" stroke="#2b1d14" strokeWidth="5" />
      <path d="M152 24 V194 M40 108 H264" stroke="#7a4527" strokeWidth="7" />
      <path d="M152 24 V194 M40 108 H264" stroke="#2b1d14" strokeWidth="2" fill="none" />
      {/* sill with snow and cat */}
      <rect x="26" y="192" width="252" height="18" rx="5" fill="#a5643a" stroke="#2b1d14" strokeWidth="3" />
      <g className="cat">
        {/* tail and body */}
        <path d="M168 186 q-26 2 -24 -12 q2 -10 14 -6" fill="none" stroke="#3a2a3f" strokeWidth="8" strokeLinecap="round" />
        <path d="M168 186 q-26 2 -24 -12 q2 -10 14 -6" fill="none" stroke="#f0a35e" strokeWidth="4.5" strokeLinecap="round" />
        <ellipse cx="196" cy="179" rx="34" ry="15" fill="#f0a35e" stroke="#3a2a3f" strokeWidth="2.5" />
        <path d="M184 168 q4 6 0 12 M196 166 q4 6 0 12" fill="none" stroke="#d27f3a" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="180" cy="191" rx="8" ry="4.5" fill="#fff4e3" stroke="#3a2a3f" strokeWidth="2" />
        <ellipse cx="214" cy="191" rx="8" ry="4.5" fill="#fff4e3" stroke="#3a2a3f" strokeWidth="2" />
        {/* head */}
        <path d="M211 150 l-2 -24 l19 13 z M255 150 l2 -24 l-19 13 z" fill="#f0a35e" stroke="#3a2a3f" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M213 145 l-1 -13 l10 7 z M253 145 l1 -13 l-10 7 z" fill="#f4b3b8" />
        <ellipse cx="233" cy="160" rx="27" ry="23" fill="#f0a35e" stroke="#3a2a3f" strokeWidth="2.5" />
        <ellipse cx="233" cy="171" rx="13" ry="8" fill="#fff4e3" />
        {/* little witch hat */}
        <path d="M218 141 q15 -6 30 0 l-4 -4 l-6 -22 q-2 -6 6 -10 q-10 0 -14 8 l-8 24 z" fill="#5a2e4f" stroke="#3a2a3f" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M221 136 q12 -4 24 0" fill="none" stroke="#e3b04b" strokeWidth="3" />
        <path d="M236 120 l1 2.6 l2.6 1 l-2.6 1 l-1 2.6 l-1 -2.6 l-2.6 -1 l2.6 -1 z" fill="#e3b04b" />
        {/* big soft eyes */}
        <ellipse cx="221" cy="160" rx="6" ry="7.5" fill="#3a2a3f" />
        <ellipse cx="245" cy="160" rx="6" ry="7.5" fill="#3a2a3f" />
        <ellipse cx="221" cy="163" rx="4" ry="3.6" fill="#2f8f8a" />
        <ellipse cx="245" cy="163" rx="4" ry="3.6" fill="#2f8f8a" />
        <circle cx="223.2" cy="156.8" r="2.4" fill="#fff" />
        <circle cx="247.2" cy="156.8" r="2.4" fill="#fff" />
        <circle cx="219.4" cy="164" r="1.1" fill="#fff" />
        <circle cx="243.4" cy="164" r="1.1" fill="#fff" />
        {/* cheeks, nose, mouth, whiskers */}
        <ellipse cx="211" cy="169" rx="4.5" ry="2.4" fill="#e98a8a" opacity="0.6" />
        <ellipse cx="255" cy="169" rx="4.5" ry="2.4" fill="#e98a8a" opacity="0.6" />
        <path d="M231 167 h4 l-2 2.3 z" fill="#d9646e" stroke="#3a2a3f" strokeWidth="1" strokeLinejoin="round" />
        <path d="M228.5 170.5 q2.2 2.6 4.5 0 q2.3 2.6 4.5 0" fill="none" stroke="#3a2a3f" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M206 165 l-10 -2 M206 169 l-10 2 M260 165 l10 -2 M260 169 l10 2" stroke="#3a2a3f" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      <g className="sparkles">
        <path d="M274 134 l1.8 5 l5 1.8 l-5 1.8 l-1.8 5 l-1.8 -5 l-5 -1.8 l5 -1.8 z" fill="#e3b04b" />
        <path d="M194 142 l1.2 3.4 l3.4 1.2 l-3.4 1.2 l-1.2 3.4 l-1.2 -3.4 l-3.4 -1.2 l3.4 -1.2 z" fill="#fff4d6" />
        <path d="M284 168 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 l-3 -1 l3 -1 z" fill="#e3b04b" />
      </g>
      {/* floor lamp */}
      <circle cx="350" cy="78" r="70" fill="url(#lamp-glow)" />
      <path d="M350 92 V236" stroke="#2b1d14" strokeWidth="5" />
      <path d="M322 92 L334 56 H366 L378 92 Z" fill="#d9643a" stroke="#2b1d14" strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="350" cy="238" rx="22" ry="6" fill="#2b1d14" />
      {/* side table, books, cup */}
      <rect x="292" y="196" width="104" height="12" rx="4" fill="#7a4527" stroke="#2b1d14" strokeWidth="3" />
      <path d="M304 208 V246 M384 208 V246" stroke="#2b1d14" strokeWidth="5" />
      <rect x="300" y="182" width="52" height="14" rx="2" fill="#3d7a8c" stroke="#2b1d14" strokeWidth="2.5" />
      <rect x="304" y="168" width="46" height="14" rx="2" fill="#7a9e4f" stroke="#2b1d14" strokeWidth="2.5" />
      <path d="M360 172 h26 v18 q0 8 -8 8 h-10 q-8 0 -8 -8 z" fill="#fbf3e4" stroke="#2b1d14" strokeWidth="2.5" />
      <path d="M386 178 q9 0 9 7 q0 6 -9 6" fill="none" stroke="#2b1d14" strokeWidth="2.5" />
      <path className="steam" d="M368 164 q-5 -8 0 -14 q5 -6 0 -14 M378 164 q-5 -8 0 -14 q5 -6 0 -14" fill="none" stroke="#fbf3e4" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** compact: while results are shown, the picture makes room for them (on small screens it is hidden). */
export function Hero({ children, compact = false }: { children: React.ReactNode; compact?: boolean }) {
  return (
    <section className={compact ? 'hero hero-compact' : 'hero'}>
      <div className="hero-text">
        {children}
      </div>
      <Scene />
    </section>
  )
}
