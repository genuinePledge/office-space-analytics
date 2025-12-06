import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  LayersControl,
  LayerGroup,
  CircleMarker,
  Tooltip,
} from "react-leaflet";
import type { LatLngExpression, LatLngTuple } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";
import { typeLabelMap, typePalette, getColorForKey } from "./constants";
import {
  buildFloorOptions,
  buildFeatureMetadata,
  deriveIndoorCenter,
} from "./utils/building";
import { normalizeText, formatTime } from "./utils/parser";
import { findFeatureCentroid } from "./utils/featureMatching";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "./components/ui/chart";
import type { ChartConfig } from "./components/ui/chart";
import * as RechartsPrimitive from "recharts";
import type {
  BuildingCollection,
  EmployeePosition,
  EmployeeRecord,
  FeatureMetadata,
  EmployeeTimeRatio,
} from "./types";

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const BASE_CENTER: LatLngTuple = [62.032584, 129.75032];
const emptyCollection: BuildingCollection = {
  type: "FeatureCollection",
  features: [],
};

const toLatLngTuple = (value: LatLngExpression): [number, number] => {
  if (Array.isArray(value)) {
    const [lat, lng] = value;
    return [lat, lng];
  }
  return [value.lat, value.lng];
};

function App() {
  const [buildingCollection, setBuildingCollection] =
    useState<BuildingCollection | null>(null);
  const [featureMetadata, setFeatureMetadata] = useState<FeatureMetadata[]>([]);
  const [floorOptions, setFloorOptions] = useState<
    { label: string; value: string }[]
  >([{ label: "All floors", value: "all" }]);
  const [indoorCenter, setIndoorCenter] = useState<LatLngExpression>([0, 0]);
  const [employeeRecords, setEmployeeRecords] = useState<EmployeeRecord[]>([]);
  const [activeFloor, setActiveFloor] = useState<string>("all");
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<EmployeeTimeRatio[]>([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadBuilding = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/building`);
        if (!response.ok) {
          throw new Error("Failed to load building data");
        }
        const data = (await response.json()) as BuildingCollection;
        if (cancelled) {
          return;
        }
        setBuildingCollection(data);
      } catch (error) {
        console.error("Building fetch error", error);
      }
    };
    loadBuilding();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadEmployees = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/employee`);
        if (!response.ok) {
          throw new Error("Failed to load employee data");
        }
        const data = (await response.json()) as EmployeeRecord[];
        if (cancelled) {
          return;
        }
        setEmployeeRecords(data);
      } catch (error) {
        console.error("Employee fetch error", error);
      }
    };
    loadEmployees();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!analyticsOpen || analyticsData.length > 0) {
      return;
    }
    let cancelled = false;
    const loadAnalytics = async () => {
      setAnalyticsLoading(true);
      setAnalyticsError(null);
      try {
        const response = await fetch(`${API_BASE_URL}/employee-time-ratios`);
        if (!response.ok) {
          throw new Error("Failed to load analytics data");
        }
        const data = (await response.json()) as EmployeeTimeRatio[];
        if (cancelled) {
          return;
        }
        setAnalyticsData(data);
      } catch (error) {
        if (cancelled) {
          return;
        }
        setAnalyticsError(
          error instanceof Error ? error.message : "Unknown analytics error",
        );
      } finally {
        if (!cancelled) {
          setAnalyticsLoading(false);
        }
      }
    };
    loadAnalytics();
    return () => {
      cancelled = true;
    };
  }, [analyticsOpen, analyticsData.length]);

  useEffect(() => {
    if (!buildingCollection) {
      return;
    }
    const options = buildFloorOptions(buildingCollection);
    setFloorOptions(options);
    setFeatureMetadata(buildFeatureMetadata(buildingCollection));
    const center = deriveIndoorCenter(buildingCollection);
    setIndoorCenter(center.latLng);
  }, [buildingCollection]);

  useEffect(() => {
    if (activeFloor !== "all" || floorOptions.length <= 1) {
      return;
    }
    const defaultFloor = floorOptions.find((option) => option.value !== "all");
    if (defaultFloor) {
      setActiveFloor(defaultFloor.value);
    }
  }, [floorOptions, activeFloor]);

  const sliderRange = useMemo(() => {
    if (employeeRecords.length === 0) {
      return { min: 0, max: 86400 };
    }
    return employeeRecords.reduce(
      (acc, entry) => {
        return {
          min: Math.min(acc.min, entry.seconds),
          max: Math.max(acc.max, entry.seconds),
        };
      },
      { min: Infinity, max: -Infinity },
    );
  }, [employeeRecords]);

  useEffect(() => {
    if (employeeRecords.length === 0) {
      setCurrentTime(0);
      return;
    }
    setCurrentTime((prev) => {
      if (prev < sliderRange.min || prev > sliderRange.max) {
        return sliderRange.min;
      }
      return prev;
    });
  }, [sliderRange.min, sliderRange.max, employeeRecords.length]);

  const employeeTimelineMap = useMemo(() => {
    const map: Record<string, EmployeeRecord[]> = {};
    employeeRecords.forEach((record) => {
      const bucket = map[record.employeeId] ?? [];
      bucket.push(record);
      map[record.employeeId] = bucket;
    });
    Object.values(map).forEach((timeline) =>
      timeline.sort((a, b) => a.seconds - b.seconds),
    );
    return map;
  }, [employeeRecords]);

  const filteredCollection = useMemo(() => {
    if (!buildingCollection) {
      return emptyCollection;
    }
    if (activeFloor === "all") {
      return buildingCollection;
    }
    const features = buildingCollection.features.filter((feature) => {
      const floor = feature.properties?.["этаж"];
      return (
        floor !== undefined && floor !== null && String(floor) === activeFloor
      );
    });
    return {
      ...buildingCollection,
      features,
    };
  }, [buildingCollection, activeFloor]);

  const legendEntries = useMemo(() => {
    const counts = filteredCollection.features.reduce<Record<string, number>>(
      (acc, feature) => {
        const featureType =
          normalizeText(feature.properties?.["тип а�"]) || "room";
        acc[featureType] = (acc[featureType] ?? 0) + 1;
        return acc;
      },
      {},
    );
    return Object.entries(counts)
      .map(([type, count]) => ({
        type,
        label: typeLabelMap[type] ?? type,
        color: typePalette[type] ?? "#94a3b8",
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredCollection]);

  const activeEmployees = useMemo(() => {
    const fallbackCentroid = toLatLngTuple(indoorCenter);
    const candidates: (EmployeePosition | null)[] = Object.entries(
      employeeTimelineMap,
    ).map(([employeeId, timeline]) => {
      let selected: EmployeeRecord | null = null;
      for (let i = timeline.length - 1; i >= 0; i -= 1) {
        if (timeline[i].seconds <= currentTime) {
          selected = timeline[i];
          break;
        }
      }
      if (!selected) {
        return null;
      }
      const centroid = findFeatureCentroid(selected, featureMetadata) ?? [
        fallbackCentroid[1],
        fallbackCentroid[0],
      ];
      const [lng, lat] = centroid;
      return {
        employeeId,
        name: selected.employeeName,
        department: selected.department,
        zoneName: selected.zoneName,
        floor: selected.floorTag,
        color: getColorForKey(employeeId),
        position: [lat, lng] as LatLngExpression,
      };
    });
    return candidates.filter(
      (position): position is EmployeePosition => position !== null,
    );
  }, [currentTime, employeeTimelineMap, featureMetadata, indoorCenter]);

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-controls">
          <div className="floor-selector">
            {floorOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`floor-button ${
                  activeFloor === option.value ? "is-active" : ""
                }`}
                onClick={() => setActiveFloor(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="time-slider">
            <label htmlFor="time-range">Время дня</label>
            <div className="time-slider-row">
              <span>{formatTime(currentTime)}</span>
              <input
                id="time-range"
                type="range"
                min={sliderRange.min}
                max={sliderRange.max}
                value={currentTime}
                step={60}
                onChange={(event) =>
                  setCurrentTime(Number(event.currentTarget.value))
                }
              />
              <span>{formatTime(sliderRange.max)}</span>
            </div>
          </div>
          <div className="analytics-toggle">
            <button
              type="button"
              className="floor-button"
              onClick={() => setAnalyticsOpen((prev) => !prev)}
            >
              {analyticsOpen ? "Hide analytics" : "Analytics"}
            </button>
          </div>
        </div>
      </header>

      <section className="map-panel">
        <div className="map-shell">
          <MapContainer
            center={BASE_CENTER}
            zoom={19}
            scrollWheelZoom={false}
            className="office-map"
            attributionControl={false}
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
              maxNativeZoom={25}
              maxZoom={25}
            />

            <LayersControl position="topright">
              <LayersControl.Overlay name="Itpark indoor plan" checked>
                <LayerGroup>
                  <GeoJSON
                    key={`indoor-${filteredCollection.features.length}`}
                    data={filteredCollection}
                    style={(feature) => {
                      if (!feature) {
                        return {
                          color: "#0b2545",
                          weight: 2,
                          fillColor: "#94a3b8",
                          fillOpacity: 0.45,
                        };
                      }
                      const props = feature.properties;
                      const featureType =
                        normalizeText(props?.["тип а�"]) || "room";
                      const fillColor = typePalette[featureType] ?? "#94a3b8";
                      return {
                        color: "#0b2545",
                        weight: 2,
                        fillColor,
                        fillOpacity: 0.45,
                        dashArray: featureType === "corridor" ? "6" : "1",
                      };
                    }}
                    onEachFeature={(feature, layer) => {
                      const props = feature.properties;
                      if (!props) {
                        return;
                      }
                      const roomType = normalizeText(props["тип а�"]) || "room";
                      const label = String(
                        props["семио"] ??
                          props["номер"] ??
                          props["этажт"] ??
                          "Space",
                      );
                      const floor = props["этаж"];
                      const floorText =
                        typeof floor === "number" || typeof floor === "string"
                          ? `Floor ${floor}`
                          : "Floor unknown";
                      layer.bindPopup(
                        `<strong>${label}</strong><br/>${
                          typeLabelMap[roomType] ?? roomType
                        }<br/>${floorText}`,
                      );
                    }}
                  />
                  {activeEmployees.map((person) => (
                    <CircleMarker
                      key={`${person.employeeId}-${currentTime}`}
                      center={person.position}
                      radius={7}
                      pathOptions={{
                        color: person.color,
                        fillColor: person.color,
                        fillOpacity: 0.9,
                      }}
                    >
                      <Tooltip direction="top" offset={[0, -10]}>
                        <strong>{person.name}</strong>
                        <br />
                        {person.employeeId}
                        <br />
                        {person.zoneName}
                      </Tooltip>
                    </CircleMarker>
                  ))}
                </LayerGroup>
              </LayersControl.Overlay>
            </LayersControl>
          </MapContainer>
        </div>

        <aside className="legend">
          <h2>People on map</h2>
          <ul className="employee-list">
            {activeEmployees.map((person) => (
              <li key={person.employeeId}>
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: person.color }}
                />
                <div>
                  <strong>{person.name}</strong>
                  <p>
                    {person.employeeId} · {person.zoneName}
                  </p>
                  <small>
                    {person.department} · Floor {person.floor ?? "unknown"}
                  </small>
                </div>
              </li>
            ))}
            {activeEmployees.length === 0 && (
              <li>
                <p>No employees recorded yet for this time.</p>
              </li>
            )}
          </ul>

          <h2>Layers & counts</h2>
          <ul>
            {legendEntries.map((entry) => (
              <li key={entry.type}>
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: entry.color }}
                />
                <div>
                  <strong>{entry.label}</strong>
                  <p>{entry.count} objects</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="legend-hint">
            Click any feature to see its zone and floor information.
          </p>
        </aside>
      </section>
      {analyticsOpen && (
        <section className="analytics-panel mt-8">
          <div className="analytics-header mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-semibold">Employee analytics</h2>
              <p className="text-muted-foreground">
                Time shares per zone type for each employee
              </p>
            </div>
          </div>
          {analyticsLoading ? (
            <p className="text-muted-foreground">Loading analytics...</p>
          ) : analyticsError ? (
            <p className="text-destructive">{analyticsError}</p>
          ) : analyticsData.length === 0 ? (
            <p className="text-muted-foreground">
              No analytics data available yet.
            </p>
          ) : (
            <div className="analytics-grid mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {analyticsData.map((entry) => {
                const chartEntries = Object.entries(entry.ratios)
                  .filter(([, value]) => value > 0)
                  .map(([zoneType, ratio]) => {
                    const color = typePalette[zoneType] ?? "#94a3b8";
                    return {
                      name: zoneType,
                      label: typeLabelMap[zoneType] ?? zoneType,
                      value: ratio,
                      fill: color,
                    };
                  });
                const chartConfig: ChartConfig = chartEntries.reduce(
                  (acc, item) => {
                    acc[item.name] = {
                      label: item.label,
                      color: typePalette[item.name] ?? "#94a3b8",
                    };
                    return acc;
                  },
                  {} as ChartConfig,
                );

                console.log(chartConfig);

                return (
                  <Card key={entry.employeeId}>
                    <CardHeader>
                      <div>
                        <CardTitle>
                          {entry.employeeName + " (" + entry.employeeId + ")"}
                        </CardTitle>
                        <CardDescription>
                          {entry.department} · Total{" "}
                          {formatTime(entry.totalSeconds)}
                        </CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {chartEntries.length === 0 ? (
                        <p className="text-muted-foreground text-sm">
                          No time breakdown available.
                        </p>
                      ) : (
                        <ChartContainer
                          config={chartConfig}
                          className="h-90 mx-auto aspect-square"
                        >
                          <RechartsPrimitive.PieChart>
                            <RechartsPrimitive.Pie
                              data={chartEntries}
                              dataKey="value"
                              nameKey="label"
                              paddingAngle={2}
                              stroke="transparent"
                            />
                            <ChartTooltip
                              content={<ChartTooltipContent hideIndicator />}
                            />
                          </RechartsPrimitive.PieChart>
                        </ChartContainer>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default App;
