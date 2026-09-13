import { materials } from './materials';

/** Full card faces share a 3:4 silhouette; dense lists use a matching miniature. */
export const cardVisual = {
  ratio: 3 / 4, height: 148, radius: 8,
  paper: materials.paper, ink: materials.ink,
  muted: '#655d4e', border: '#a48a62', selected: '#9a5b30',
  art: '#dfd2b8', monster: '#806947', spell: '#9a4d2f', field: '#67724b',
} as const;
export const cardWidthForHeight = (height: number) => height * cardVisual.ratio;
