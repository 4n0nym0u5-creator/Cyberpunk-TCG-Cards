/**
 * Starter units sleeved at the end of the Street binder, after the MS01 ×6 run.
 * Each stack fills top-to-bottom. A short stack leaves the rest of its column empty
 * so the next card starts at the top of the next column.
 */
export const STREET_TAIL = [
  { id: 'SD01-002', copies: 3 }, // Dexter DeShawn: One Last Chance
  { id: 'SD01-015', copies: 3 }, // MT0D12 Flathead
  { id: 'NIGHTCITYBRAWL-S1-00', copies: 2 }, // Minotaur
  { id: 'SD02-017', copies: 2 }, // Goro Takemura: Losing His Way · B017
];

export function streetTailEntry(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  return STREET_TAIL.find((row) => row.id === id) || null;
}
