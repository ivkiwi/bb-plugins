import assert from "node:assert/strict";
import test from "node:test";
import { sidebarUsageCompactReadings } from "../lib/sidebar-usage.ts";
import type { ProviderUsage, UsageWindow } from "../lib/usage.ts";

const usageWindow = (label: string, usedPercent: number): UsageWindow => ({
  label,
  usedPercent,
  barPercent: usedPercent,
  resetsAt: null,
  cost: null,
});

const provider = (
  id: ProviderUsage["id"],
  windows: UsageWindow[],
  planLabel: string | null = null,
): ProviderUsage => ({
  id,
  name: id,
  status: "ok",
  accountEmail: null,
  planLabel,
  message: null,
  windows,
});

test("compact readings show five-hour, weekly and scoped model windows", () => {
  const readings = sidebarUsageCompactReadings(
    provider("claudeCode", [
      usageWindow("Current session", 4),
      usageWindow("Weekly limit", 5),
      usageWindow("Fable", 6),
    ]),
  );
  assert.deepEqual(
    readings.map(({ short, window }) => [short, window.usedPercent]),
    [["5h", 4], ["W", 5], ["F", 6]],
  );
});

test("compact readings skip windows the provider does not report", () => {
  const readings = sidebarUsageCompactReadings(
    provider("codex", [usageWindow("Weekly", 2)], "Pro"),
  );
  assert.deepEqual(
    readings.map(({ short }) => short),
    ["W"],
  );
});
