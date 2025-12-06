import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngExpression } from "leaflet";
import { normalizeText } from "./parser";
import { findFirstCoordinate, getGeometryCentroid } from "./geo";
import type { FeatureMetadata, IndoorProperties } from "../types";

type FloorOption = { label: string; value: string };

export const buildFloorOptions = (
  collection: FeatureCollection<Geometry, IndoorProperties>,
): FloorOption[] => {
  const normalizedFloorOptions = Array.from(
    new Set(
      collection.features
        .map((feature) => feature.properties?.["этаж"])
        .filter(
          (floor): floor is string | number =>
            floor !== undefined && floor !== null,
        ),
    ),
  ).sort((a, b) => {
    const numA = Number(a);
    const numB = Number(b);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return numA - numB;
    }
    return String(a).localeCompare(String(b));
  });

  return [
    { label: "All floors", value: "all" },
    ...normalizedFloorOptions.map((floor) => ({
      label: `Floor ${floor}`,
      value: String(floor),
    })),
  ];
};

export const buildFeatureMetadata = (
  collection: FeatureCollection<Geometry, IndoorProperties>,
): FeatureMetadata[] =>
  collection.features
    .map((feature) => {
      const props = feature.properties ?? {};
      const centroid = getGeometryCentroid(feature.geometry);
      return {
        centroid,
        floor: props["этаж"],
        semio: normalizeText(props["семио"]),
        number: normalizeText(props["номер"]),
        type: normalizeText(props["тип а�"]),
      };
    })
    .filter((meta): meta is FeatureMetadata => Boolean(meta.centroid));

export const deriveIndoorCenter = (
  collection: FeatureCollection<Geometry, IndoorProperties>,
): {
  latLng: LatLngExpression;
  coords: [number, number];
} => {
  const firstFeatureGeometry = collection.features[0]?.geometry;
  type GeometryWithCoords = Geometry & { coordinates: unknown };
  const firstCoordinates =
    firstFeatureGeometry && "coordinates" in firstFeatureGeometry
      ? (firstFeatureGeometry as GeometryWithCoords).coordinates
      : null;
  const point = firstCoordinates ? findFirstCoordinate(firstCoordinates) : null;
  if (!point) {
    return {
      latLng: [0, 0],
      coords: [0, 0],
    };
  }
  const [lng, lat] = point;
  return {
    latLng: [lat, lng],
    coords: [lng, lat],
  };
};
