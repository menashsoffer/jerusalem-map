import { describe, expect, it } from "vitest";
import { planSurveyRoute, type RoadEdge, type RoadGraph } from "./planSurveyRoute";

/** Nodes 0-1-2-3 stand 1 km apart on a straight road; at 60 km/h each piece takes a minute. */
const nodes = [0, 1, 2, 3].map((id) => ({ id, x: id * 1000, z: 0 }));
const road = (from: number, to: number, oneWay = false, lengthM = 1000): RoadEdge => ({ from, to, lengthM, speedKmh: 60, oneWay });
const line: RoadGraph = { nodes, edges: [road(0, 1), road(1, 2), road(2, 3)] };
const stop = (id: string, x: number, z = 0) => ({ id, x, z, visitMinutes: 10 });

describe("planSurveyRoute", () => {
  it("visits stops in driving order and adds up the time", () => {
    const route = planSurveyRoute(line, { x: 0, z: 0 }, [stop("far", 3000), stop("near", 1000), stop("middle", 2000)]);
    expect(route.orderedStopIds).toEqual(["near", "middle", "far"]);
    expect(route.pathNodeIds).toEqual([0, 1, 2, 3]);
    expect(route.driveMinutes).toBeCloseTo(3);
    expect(route.visitMinutes).toBe(30);
  });

  it("changes the order for a one-way street", () => {
    // A ring that can only be driven 0 > 3 > 2 > 1 > 0.
    const ring: RoadGraph = { nodes, edges: [road(0, 3, true), road(3, 2, true), road(2, 1, true), road(1, 0, true)] };
    const route = planSurveyRoute(ring, { x: 0, z: 0 }, [stop("near", 1000), stop("far", 3000)]);
    expect(route.orderedStopIds).toEqual(["far", "near"]);
    expect(route.pathNodeIds).toEqual([0, 3, 2, 1]);
  });

  it("reports stops that are far from a road or cut off", () => {
    const island: RoadGraph = { nodes: [...nodes, { id: 4, x: 9000, z: 0 }, { id: 5, x: 9500, z: 0 }], edges: [...line.edges, road(4, 5)] };
    const route = planSurveyRoute(island, { x: 0, z: 0 }, [stop("field", 1000, 500), stop("island", 9000), stop("ok", 1000)]);
    expect(route.orderedStopIds).toEqual(["ok"]);
    expect(route.unreachableStopIds).toEqual(["field", "island"]);
  });

  it("uses the reachable street when a cut-off lane is closer", () => {
    const lane: RoadGraph = { nodes: [...nodes, { id: 4, x: 1000, z: 40 }, { id: 5, x: 1100, z: 40 }], edges: [...line.edges, road(4, 5)] };
    const route = planSurveyRoute(lane, { x: 0, z: 0 }, [stop("house", 1000, 50)]);
    expect(route.unreachableStopIds).toEqual([]);
    expect(route.pathNodeIds).toEqual([0, 1]);
  });

  it("handles one stop and no stops", () => {
    expect(planSurveyRoute(line, { x: 0, z: 0 }, [stop("only", 1000)]).orderedStopIds).toEqual(["only"]);
    expect(planSurveyRoute(line, { x: 0, z: 0 }, [])).toEqual({
      orderedStopIds: [], pathNodeIds: [], driveMinutes: 0, visitMinutes: 0, unreachableStopIds: [],
    });
  });

  it("keeps a dead end for last instead of losing the stops behind it", () => {
    const graph: RoadGraph = { nodes, edges: [road(0, 1, true), road(0, 2), road(2, 3)] };
    const route = planSurveyRoute(graph, { x: 0, z: 0 }, [stop("dead-end", 1000), stop("a", 2000), stop("b", 3000)]);
    expect(route.orderedStopIds).toHaveLength(3);
    expect(route.orderedStopIds[2]).toBe("dead-end");
    expect(route.unreachableStopIds).toEqual([]);
  });

  it("gives the same route for the same stops, also between equal ways", () => {
    const square: RoadGraph = {
      nodes: [{ id: 0, x: 0, z: 0 }, { id: 1, x: 1000, z: 0 }, { id: 2, x: 0, z: 1000 }, { id: 3, x: 1000, z: 1000 }],
      edges: [road(0, 1), road(0, 2), road(1, 3), road(2, 3)],
    };
    const stops = [stop("east", 1000), stop("south", 0, 1000), stop("corner", 1000, 1000)];
    const plan = () => planSurveyRoute(square, { x: 0, z: 0 }, stops);
    expect(plan()).toEqual(plan());
    expect(plan().orderedStopIds).toHaveLength(3);
  });
});
