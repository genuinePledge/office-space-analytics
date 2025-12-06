import Fastify from "fastify";
import fastifyCors from "@fastify/cors";
import { readFile } from "node:fs/promises";
import { reprojectFeatureCollection } from "../../src/utils/geo.ts";
import { parseFloorTag, parseTimeValue } from "../../src/utils/parser.ts";
import type { FeatureCollection, Geometry } from "geojson";

type EmployeeRecord = {
  employeeId: string;
  employeeName: string;
  department: string;
  zoneName: string;
  zoneType: string;
  timestamp: string;
  seconds: number;
  floorTag?: string;
};

const assetsDir = new URL("../assets/", import.meta.url);
const buildingPath = new URL("itpark-indoor.json", assetsDir);
const employeeCsvPath = new URL("main_table.csv", assetsDir);

const indoorGeoJson = JSON.parse(
  await readFile(buildingPath, "utf-8"),
) as FeatureCollection<Geometry, Record<string, unknown>>;
const indoorCollection = reprojectFeatureCollection(indoorGeoJson);

const employeeCsvRaw = await readFile(employeeCsvPath, "utf-8");
const employeeRecords = parseEmployeeCsv(employeeCsvRaw);
const employeeTimeRatios = buildEmployeeTimeRatios(employeeRecords);

function parseEmployeeCsv(raw: string): EmployeeRecord[] {
  const cleaned = raw.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/).filter((line) => line.trim());
  const header = lines.shift()?.split(";") ?? [];
  const rows = lines.map((line) => line.split(";"));
  return rows
    .map((cells) => {
      const row: Record<string, string> = {};
      header.forEach((column, index) => {
        row[column] = cells[index] ?? "";
      });
      const zoneName = row["zone_name"] ?? "";
      return {
        employeeId: row["employee_id"] ?? "",
        employeeName: row["employee_name_fio"] ?? "",
        department: row["department_name"] ?? "",
        zoneName,
        zoneType: row["zone_type"] ?? "",
        timestamp: row["timestamp"] ?? "",
        seconds: parseTimeValue(row["timestamp"] ?? ""),
        floorTag: parseFloorTag(zoneName),
      };
    })
    .filter((record) => record.employeeId && record.zoneName);
}

function buildEmployeeTimeRatios(records: EmployeeRecord[]) {
  const grouped: Record<string, EmployeeRecord[]> = {};
  records.forEach((record) => {
    const bucket = grouped[record.employeeId] ?? [];
    bucket.push(record);
    grouped[record.employeeId] = bucket;
  });

  return Object.entries(grouped).map(([employeeId, timeline]) => {
    timeline.sort((a, b) => a.seconds - b.seconds);
    const zoneTotals: Record<string, number> = {};
    let totalSeconds = 0;
    for (let i = 0; i < timeline.length - 1; i += 1) {
      const current = timeline[i];
      const next = timeline[i + 1];
      const duration = Math.max(0, next.seconds - current.seconds);
      const zoneKey = current.zoneType || "unknown";
      zoneTotals[zoneKey] = (zoneTotals[zoneKey] ?? 0) + duration;
      totalSeconds += duration;
    }
    const ratios: Record<string, number> = {};
    if (totalSeconds > 0) {
      Object.entries(zoneTotals).forEach(([zoneType, seconds]) => {
        ratios[zoneType] = seconds / totalSeconds;
      });
    }
    return {
      employeeId,
      employeeName: timeline[0]?.employeeName ?? "",
      department: timeline[0]?.department ?? "",
      ratios,
      totalSeconds,
    };
  });
}

const fastify = Fastify({ logger: true });

fastify.register(fastifyCors, {
  origin: true,
});

fastify.get("/building", async () => indoorCollection);
fastify.get("/employee", async () => employeeRecords);
fastify.get("/employee-time-ratios", async () => employeeTimeRatios);

const start = async () => {
  try {
    await fastify.listen({ port: 4000, host: "0.0.0.0" });
  } catch (error) {
    fastify.log.error(error);
    process.exit(1);
  }
};

start();
