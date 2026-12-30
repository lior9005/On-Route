import { Coordinates, RawCandidate } from "../models";
import { OsmWay, StreetLabel, StreetNetwork } from "../services/OsmService";
import { CONFIG } from "../constants/config";
import {
  distanceToPolyline,
  haversineDistance,
  pointAlongPolyline,
  samplePolyline,
} from "./distance";

/**
 * Turn small streets into candidate meeting points:
 * corners between small streets, a point every STREET_SAMPLE_INTERVAL_METERS,
 * and a point just inside each small street where it leaves a big road,
 * within walking distance of the passenger and away from big roads.
 */
export function buildStreetCandidates(
  network: StreetNetwork,
  passengerHome: Coordinates,
  maxWalkingMeters: number,
  driverRoute: Coordinates[],
): RawCandidate[] {
  const points: Array<{
    location: Coordinates;
    /** Names of the streets the point is on, if no label is found there */
    fallbackNames: string[];
    isIntersection: boolean;
  }> = [];

  // Corners: points where 3+ distinct street directions meet. Counting unique
  // neighbouring vertices ignores a street split into several pieces (or
  // repeated in two map tiles), which would otherwise look like a corner.
  const nodes = new Map<number, { location: Coordinates; names: Set<string>; neighbours: Set<number> }>();
  for (const way of network.smallStreets) {
    way.nodeIds.forEach((nodeId, i) => {
      const location = way.geometry[i];
      if (!location) return;
      const entry = nodes.get(nodeId) ?? { location, names: new Set(), neighbours: new Set() };
      if (i > 0) entry.neighbours.add(way.nodeIds[i - 1]);
      if (i < way.nodeIds.length - 1) entry.neighbours.add(way.nodeIds[i + 1]);
      if (way.name) entry.names.add(way.name);
      nodes.set(nodeId, entry);
    });
  }
  for (const entry of nodes.values()) {
    if (entry.neighbours.size < 3) continue;
    points.push({
      location: entry.location,
      fallbackNames: [...entry.names],
      isIntersection: true,
    });
  }

  // Points along each small street
  for (const way of network.smallStreets) {
    for (const location of samplePolyline(way.geometry, CONFIG.STREET_SAMPLE_INTERVAL_METERS)) {
      points.push({ location, fallbackNames: way.name ? [way.name] : [], isIntersection: false });
    }
  }

  // Just around the corner from a big road: the 100 m samples start at the
  // street's end, which the big-road buffer drops, so without these the
  // nearest spot off a main road would be 100 m into the side street
  for (const way of network.smallStreets) {
    for (const i of bigRoadJunctions(way, network.bigRoads)) {
      const forward = way.geometry.slice(i);
      const backward = way.geometry.slice(0, i + 1).reverse();
      for (const line of [forward, backward]) {
        const location = pointAlongPolyline(line, CONFIG.ROAD_ENTRY_OFFSET_METERS);
        if (location) {
          points.push({ location, fallbackNames: way.name ? [way.name] : [], isIntersection: false });
        }
      }
    }
  }

  return points
    .filter((p) => haversineDistance(p.location, passengerHome) <= maxWalkingMeters)
    .filter((p) =>
      network.bigRoads.every(
        (road) => distanceToPolyline(p.location, road.geometry) >= CONFIG.BIG_ROAD_BUFFER_METERS,
      ),
    )
    .map((p) => ({
      id: `street:${p.location.lat.toFixed(5)},${p.location.lon.toFixed(5)}`,
      location: p.location,
      name: pointName(p.location, network.labels, p.fallbackNames, p.isIntersection ? 2 : 1),
      kind: "STREET" as const,
      isIntersection: p.isIntersection,
      onDriverRoute:
        driverRoute.length > 0 &&
        distanceToPolyline(p.location, driverRoute) <= CONFIG.ON_ROUTE_THRESHOLD_METERS,
    }));
}

/**
 * Vertex indexes where a small street meets a big road: a vertex shared with
 * a big road (map tiles put both on the same coordinate), or a street end
 * touching one
 */
function bigRoadJunctions(way: OsmWay, bigRoads: OsmWay[]): number[] {
  const bigRoadNodes = bigRoadNodeIds(bigRoads);
  const junctions = new Set<number>();
  way.nodeIds.forEach((nodeId, i) => {
    if (bigRoadNodes.has(nodeId)) junctions.add(i);
  });
  const last = way.geometry.length - 1;
  for (const i of [0, last]) {
    if (
      i >= 0 &&
      !junctions.has(i) &&
      bigRoads.some(
        (road) => distanceToPolyline(way.geometry[i], road.geometry) <= JUNCTION_TOUCH_METERS,
      )
    ) {
      junctions.add(i);
    }
  }
  return [...junctions];
}

// A street end this close to a big road joins it
const JUNCTION_TOUCH_METERS = 5;

const nodeIdCache = new WeakMap<OsmWay[], Set<number>>();
function bigRoadNodeIds(bigRoads: OsmWay[]): Set<number> {
  let ids = nodeIdCache.get(bigRoads);
  if (!ids) {
    ids = new Set(bigRoads.flatMap((road) => road.nodeIds));
    nodeIdCache.set(bigRoads, ids);
  }
  return ids;
}

/**
 * Name a point after the streets whose name labels run through it (nearest
 * first, up to `maxNames`), so a corner is named after the streets that
 * actually meet there. Falls back to the names of the street pieces.
 */
export function pointName(
  location: Coordinates,
  labels: StreetLabel[],
  fallbackNames: string[],
  maxNames: number,
): string {
  const near = labels
    .map((label) => ({ name: label.name, distance: distanceToPolyline(location, label.geometry) }))
    .filter((l) => l.distance <= CONFIG.STREET_NAME_MATCH_METERS)
    .sort((a, b) => a.distance - b.distance);
  const names = [...new Set(near.map((l) => l.name))];
  const chosen = (names.length > 0 ? names : fallbackNames).slice(0, maxNames);
  if (chosen.length > 0) return chosen.join(" & ");
  return maxNames > 1 ? "Street corner" : "Side street";
}

/**
 * The spot on the driver's route closest to the passenger that is on a small
 * street and at least BIG_ROAD_BUFFER_METERS from big roads, so the driver
 * stops on the way instead of the passenger walking to a point further along.
 * Null if the route never passes such a spot within walking distance.
 */
export function closestRouteCandidate(
  network: StreetNetwork,
  passengerHome: Coordinates,
  maxWalkingMeters: number,
  driverRoute: Coordinates[],
): RawCandidate | null {
  let best: { location: Coordinates; name?: string; distance: number } | null = null;

  for (const location of samplePolyline(driverRoute, CONFIG.ROUTE_SAMPLE_INTERVAL_METERS)) {
    const distance = haversineDistance(location, passengerHome);
    if (distance > maxWalkingMeters || (best && distance >= best.distance)) continue;

    // Must be on a small street (route polyline is approximate, allow some slack)
    const street = network.smallStreets.find(
      (way) => distanceToPolyline(location, way.geometry) <= CONFIG.ON_ROUTE_THRESHOLD_METERS,
    );
    if (!street) continue;

    const nearBigRoad = network.bigRoads.some(
      (road) => distanceToPolyline(location, road.geometry) < CONFIG.BIG_ROAD_BUFFER_METERS,
    );
    if (nearBigRoad) continue;

    best = { location, name: street.name, distance };
  }

  if (!best) return null;

  return {
    id: `route:${best.location.lat.toFixed(5)},${best.location.lon.toFixed(5)}`,
    location: best.location,
    name: best.name ?? "Side street",
    kind: "STREET",
    onDriverRoute: true,
    isClosestOnRoute: true,
  };
}

/**
 * Cheap straight-line estimate of the driver's extra distance via a point (meters)
 */
export function estimateDetour(start: Coordinates, point: Coordinates, end: Coordinates): number {
  return (
    haversineDistance(start, point) +
    haversineDistance(point, end) -
    haversineDistance(start, end)
  );
}

/**
 * Pick the most promising candidates before calling Google APIs:
 * rank by estimated detour (on-route points and corners preferred),
 * drop points closer than mergeRadius to a better one, keep the top `limit`.
 */
export function preselectCandidates(
  candidates: RawCandidate[],
  start: Coordinates,
  end: Coordinates,
  mergeRadius: number,
  limit: number,
  customScore?: (c: RawCandidate) => number,
): RawCandidate[] {
  const score = customScore ?? ((c: RawCandidate) =>
    (c.isClosestOnRoute ? -Infinity : 0) +
    estimateDetour(start, c.location, end) -
    (c.onDriverRoute ? 1000 : 0) -
    (c.isIntersection ? 20 : 0));

  const ranked = [...candidates].sort((a, b) => score(a) - score(b));
  const selected: RawCandidate[] = [];

  for (const c of ranked) {
    if (selected.length >= limit) break;
    const tooClose = selected.some(
      (s) => haversineDistance(s.location, c.location) < mergeRadius,
    );
    if (!tooClose) selected.push(c);
  }

  return selected;
}
