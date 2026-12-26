/** The colours the player can choose from to highlight with: what's on them is white or dark, whichever reads better. */
export const ACCENTS = [
  { id: 'violet', name: 'Violet', value: '#7a5cff', on: '#fff' },
  { id: 'teal', name: 'Teal', value: '#3ddbc4', on: '#0b0e13' },
  { id: 'blue', name: 'Blue', value: '#3b82f6', on: '#fff' },
  { id: 'green', name: 'Green', value: '#4ade80', on: '#0b0e13' },
  { id: 'amber', name: 'Amber', value: '#ffb020', on: '#0b0e13' },
  { id: 'rose', name: 'Rose', value: '#ff5c8a', on: '#0b0e13' },
] as const;
export type Accent = (typeof ACCENTS)[number]['id'];

/** For the styles, on whatever holds a page of ours. */
export function accentStyle(id: Accent): object {
  const { value, on } = ACCENTS.find((a) => a.id === id) ?? ACCENTS[0];
  const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)).join(',');
  return { '--accent': value, '--on-accent': on, '--glow': `rgba(${rgb},.75)`, '--accent-soft': `rgba(${rgb},.55)` };
}
