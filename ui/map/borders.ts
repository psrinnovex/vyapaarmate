/**
 * Maps shown in India must draw India's borders as the Survey of India does; OpenStreetMap draws
 * disputed borders its own way. A shop pin needs no borders, so the map draws none: every layer
 * drawn from the tiles' "boundary" layer (countries, states, disputed lines) is hidden.
 */
export const INDIA_VIEW: [[number, number], [number, number]] = [
  [66, 5],
  [99.5, 38.5]
];

interface StyleLayer {
  id: string;
  "source-layer"?: string;
  layout?: { visibility?: string };
}

/** The ids of the border layers that are still showing. */
export function borderLayers(layers: readonly StyleLayer[] | undefined): string[] {
  return (layers ?? []).filter((l) => l["source-layer"] === "boundary" && l.layout?.visibility !== "none").map((l) => l.id);
}
