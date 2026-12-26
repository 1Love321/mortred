const SPARK = 'M44 99 L50 111 L62 117 L50 123 L44 135 L38 123 L26 117 L38 111 Z';
/** The Game Atlas icon: in its own colours, or cut out of one colour, for Decky's list. */
function Drawing({ ground, shapes, cross, mask }: { ground: string; shapes: string; cross: string; mask?: string }) {
  const block = (fill: string) => <rect x="8" y="8" width="144" height="144" rx="36" fill={fill} />;
  const inside = (
    <>
      <rect x="28" y="24" width="104" height="66" rx="10" fill={shapes} />
      {[[116, 105], [128, 117], [104, 117], [116, 129]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="6" fill={shapes} />)}
      <path d={SPARK} fill={shapes} />
      <path d="M67 44l26 26M93 44l-26 26" stroke={cross} strokeWidth="10" strokeLinecap="round" />
    </>
  );
  return mask ? <><mask id={mask}>{block('white')}{inside}</mask><g mask={`url(#${mask})`}>{block(ground)}</g></> : <>{block(ground)}{inside}</>;
}
/** Always violet, whatever the accent colour. */
export const ColourIcon = () => <svg viewBox="8 8 144 144" aria-hidden="true"><Drawing ground="#7a5cff" shapes="#0b0f14" cross="#f4f7fa" /></svg>;
export const PlainIcon = () => (
  <svg viewBox="8 8 144 144" width="1em" height="1em" aria-hidden="true"><Drawing ground="currentColor" shapes="black" cross="white" mask="game-atlas-icon" /></svg>
);
