import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngExpression } from "leaflet";

export type IndoorProperties = Record<string, unknown>;

export type FeatureMetadata = {
  centroid: [number, number];
  floor: string | number | null | undefined;
  semio: string;
  number: string;
  type: string;
};

export type EmployeeRecord = {
  employeeId: string;
  employeeName: string;
  department: string;
  zoneName: string;
  zoneType: string;
  timestamp: string;
  seconds: number;
  floorTag?: string;
};

export type EmployeePosition = {
  employeeId: string;
  name: string;
  department: string;
  position: LatLngExpression;
  color: string;
  zoneName: string;
  floor?: string;
};

export type BuildingCollection = FeatureCollection<Geometry, IndoorProperties>;

export type EmployeeTimeRatio = {
  employeeId: string;
  employeeName: string;
  department: string;
  ratios: Record<string, number>;
  totalSeconds: number;
};
