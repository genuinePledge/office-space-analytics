import { normalizeText } from "./parser";
import type { EmployeeRecord, FeatureMetadata } from "../types";

export const findFeatureCentroid = (
  record: EmployeeRecord,
  metadataList: FeatureMetadata[],
): [number, number] | null => {
  const normalizedZone = normalizeText(record.zoneName);
  const normalizedType = normalizeText(record.zoneType);
  const floorTag = record.floorTag;
  let best: { score: number; centroid: [number, number] | null } = {
    score: -1,
    centroid: null,
  };
  metadataList.forEach((meta) => {
    if (!meta.centroid) {
      return;
    }
    let score = 0;
    if (floorTag && meta.floor !== undefined && meta.floor !== null) {
      if (String(meta.floor) === floorTag) {
        score += 2;
      }
    }
    if (meta.semio && normalizedZone.includes(meta.semio)) {
      score += 3;
    }
    if (meta.number && normalizedZone.includes(meta.number)) {
      score += 3;
    }
    if (normalizedZone.includes(meta.type!) && meta.type) {
      score += 1;
    }
    if (normalizedType && meta.type === normalizedType) {
      score += 1;
    }
    if (score > best.score && meta.centroid) {
      best = { score, centroid: meta.centroid };
    }
  });
  return best.centroid;
};
