/** The Game Atlas icon cut out of one colour, for Decky's list: it follows Decky's theme. */
export const PlainIcon = () => (
  <svg viewBox="8 8 144 144" width="1em" height="1em" aria-hidden="true">
    <mask id="game-atlas-icon">
      <rect x="8" y="8" width="144" height="144" rx="36" fill="white" />
      <rect x="28" y="24" width="104" height="66" rx="10" />
      {[[116, 105], [128, 117], [104, 117], [116, 129]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="6" />)}
      <path d="M44 99 L50 111 L62 117 L50 123 L44 135 L38 123 L26 117 L38 111 Z" />
      <path d="M67 44l26 26M93 44l-26 26" stroke="white" strokeWidth="10" strokeLinecap="round" />
    </mask>
    <rect x="8" y="8" width="144" height="144" rx="36" fill="currentColor" mask="url(#game-atlas-icon)" />
  </svg>
);
