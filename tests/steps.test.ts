import assert from "node:assert/strict";
import test from "node:test";
import { buildSteps } from "../src/lib/steps.ts";

const st = (id: number, en: string) => ({ id, name_en: en, name_ar: null });
const ride = (line: string, ids: [number, string][], extra: Record<string, unknown> = {}) =>
  ({ type: "metro", line_id: 1, line_name: line, line_short_en: line, line_short_ar: line, minutes: ids.length * 2,
     change_from_previous: null, stations: ids.map(([i, n]) => st(i, n)), direction: "forward", toward: [st(99, "End")], ...extra }) as never;

test("a ride says the line, where it points, how many stops and where to get off", () => {
  const [step] = buildSteps({ legs: [ride("Line 1", [[1, "A"], [2, "B"], [3, "C"], [4, "D"]])] });
  assert.equal(step.kind, "ride");
  if (step.kind !== "ride") return;
  assert.equal(step.stops, 3);
  assert.equal(step.getOff.name_en, "D");
  assert.deepEqual(step.toward.map((s) => s.name_en), ["End"]);
});

test("a change to another line is its own step, between the two rides", () => {
  const steps = buildSteps({ legs: [
    ride("Line 1", [[1, "A"], [2, "B"]]),
    ride("Line 2", [[3, "C"], [4, "D"]], { change_from_previous: { type: "transfer", walk_min: 4.4, wait_min: null } }),
  ] });
  assert.deepEqual(steps.map((s) => s.kind), ["ride", "change", "ride"]);
  const change = steps[1];
  assert.ok(change.kind === "change" && change.how === "walk" && change.walkMin === 4.4 && change.at.name_en === "B" && change.nextLineEn === "Line 2");
});

test("the same direction on the next row of Line 3 is one ride, not a change", () => {
  const steps = buildSteps({ legs: [
    ride("Line 3", [[1, "Cairo Univ"], [2, "Kit Kat"]], { direction: "backward", toward: [st(50, "Adly Mansour")] }),
    ride("Line 3", [[2, "Kit Kat"], [3, "Nasser"], [4, "Attaba"]], { direction: "backward", toward: [st(50, "Adly Mansour")],
      change_from_previous: { type: "branch", walk_min: null, wait_min: null } }),
  ] });
  assert.equal(steps.length, 1);
  const r = steps[0];
  assert.ok(r.kind === "ride" && r.stops === 3 && r.getOff.name_en === "Attaba" && r.stations.length === 4);
});

test("a branch change in the opposite direction is changing trains at Kit Kat", () => {
  const steps = buildSteps({ legs: [
    ride("Line 3", [[1, "Cairo Univ"], [2, "Kit Kat"]], { direction: "backward", toward: [st(50, "Adly Mansour")] }),
    ride("Line 3", [[2, "Kit Kat"], [3, "Rod El Farag"]], { direction: "forward", toward: [st(60, "Rod El Farag Axis")],
      change_from_previous: { type: "branch", walk_min: null, wait_min: null } }),
  ] });
  assert.deepEqual(steps.map((s) => s.kind), ["ride", "change", "ride"]);
  assert.ok(steps[1].kind === "change" && steps[1].how === "train" && steps[1].at.name_en === "Kit Kat");
});

test("walks at the ends and not-covered legs keep their place in the numbering", () => {
  const steps = buildSteps({ legs: [
    { type: "walk", role: "access", minutes: 5 } as never,
    ride("Line 1", [[1, "A"], [2, "B"]]),
    { type: "uncovered", role: "egress", minutes: null } as never,
  ] });
  assert.deepEqual(steps.map((s) => s.kind), ["walk", "ride", "uncovered"]);
});
