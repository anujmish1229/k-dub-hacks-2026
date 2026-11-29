// The rivers (OpenStreetMap) as plain lines with their names: the drainage fix, the boat route and the residents'
// guidance all read them. Its own small module so the residents' page loads it without the map's panels.
import { dataUrl } from "./site";
import type { RiverLine } from "./fix";

/** The rivers as lines with their names, fetched once. */
let riversP: Promise<RiverLine[]> | null = null;
export const loadRivers = () =>
  (riversP ??= fetch(dataUrl("osm-rivers.geojson"))
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((fc: { features: { properties: { name?: string } | null; geometry: GeoJSON.Geometry }[] }) =>
      fc.features.flatMap((f) => {
        const name = f.properties?.name ?? null;
        if (f.geometry.type === "LineString") return [{ name, coords: f.geometry.coordinates as [number, number][] }];
        if (f.geometry.type === "MultiLineString") return f.geometry.coordinates.map((c) => ({ name, coords: c as [number, number][] }));
        return [];
      }),
    )
    .catch(() => []));
