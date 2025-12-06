import type { FeatureCollection, Geometry } from "geojson";

const MERCATOR_RADIUS = 6378137;

const mercatorToLngLat = (x: number, y: number): [number, number] => {
  const lng = (x / MERCATOR_RADIUS) * (180 / Math.PI);
  const lat =
    (2 * Math.atan(Math.exp(y / MERCATOR_RADIUS)) - Math.PI / 2) *
    (180 / Math.PI);
  return [lng, lat];
};

const convertCoordinates = (value: unknown): unknown => {
  if (!Array.isArray(value)) {
    return value;
  }
  if (value.length === 0) {
    return value;
  }
  const [first, second] = value as [unknown, unknown];
  if (typeof first === "number" && typeof second === "number") {
    return mercatorToLngLat(first, second);
  }
  return value.map((item) => convertCoordinates(item));
};

type GeometryWithCoords = Geometry & { coordinates: unknown };
const reprojectGeometry = (geometry: Geometry): Geometry => {
  if (geometry.type === "GeometryCollection" && "geometries" in geometry) {
    return {
      ...geometry,
      geometries: geometry.geometries.map((child) => reprojectGeometry(child)),
    };
  }
  if ("coordinates" in geometry) {
    const coords = (geometry as GeometryWithCoords).coordinates;
    return {
      ...geometry,
      coordinates: convertCoordinates(coords) as any,
    };
  }
  return geometry;
};

export const reprojectFeatureCollection = (
  collection: FeatureCollection<Geometry, Record<string, unknown>>,
): FeatureCollection<Geometry, Record<string, unknown>> => ({
  ...collection,
  features: collection.features.map((feature) => ({
    ...feature,
    geometry: feature.geometry
      ? reprojectGeometry(feature.geometry)
      : feature.geometry,
  })),
});

export const findFirstCoordinate = (
  value: unknown,
): [number, number] | null => {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const [first, second] = value as [unknown, unknown];
  if (typeof first === "number" && typeof second === "number") {
    return [first, second];
  }
  return findFirstCoordinate(first);
};

export function getGeometryCentroid(
  geometry?: Geometry | null,
): [number, number] | null {
  if (!geometry) {
    return null;
  }
  const positions: [number, number][] = [];
  const collect = (coords: unknown) => {
    if (!Array.isArray(coords)) {
      return;
    }
    if (
      coords.length === 2 &&
      typeof coords[0] === "number" &&
      typeof coords[1] === "number"
    ) {
      positions.push([coords[0], coords[1]]);
      return;
    }
    coords.forEach((item) => collect(item));
  };
  if ("geometries" in geometry && Array.isArray(geometry.geometries)) {
    geometry.geometries.forEach((child) => {
      if ("coordinates" in child) {
        collect(child.coordinates);
      }
    });
  } else if ("coordinates" in geometry) {
    collect(geometry.coordinates);
  }
  if (positions.length === 0) {
    return null;
  }
  const [sumX, sumY] = positions.reduce(
    ([accX, accY], [x, y]) => [accX + x, accY + y],
    [0, 0],
  );
  return [sumX / positions.length, sumY / positions.length];
}
