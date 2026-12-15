import assert from "node:assert/strict";
import test from "node:test";
import { sidebarAccountIdentity } from "../lib/sidebar-usage.ts";
import { sidebarUsageTooltip } from "../lib/usage-tooltip.ts";
import type { ProviderUsage, UsageWindow } from "../lib/usage.ts";

const now = Date.parse("2026-11-17T10:00:00Z");
const fetchedAt = "2026-11-17T09:59:00Z";
const weekly: UsageWindow = {
  label: "Weekly limit",
  usedPercent: 31,
  barPercent: 31,
  resetsAt: "2026-11-19T14:12:00Z",
  cost: null,
};
const provider = (windows: UsageWindow[] = [weekly]): ProviderUsage => ({
  id: "codex",
  name: "Codex",
  status: "ok",
  accountEmail: "user@example.test",
  planLabel: "Pro",
  message: null,
  windows,
  resetCredits: { availableCount: 2 },
});

test("hover details show quota, status, exact reset timezone and freshness", () => {
  const usage = provider();
  const text = sidebarUsageTooltip(usage, usage, fetchedAt, now);
  assert.match(text, /^Codex status: Available/);
  assert.doesNotMatch(text, /user@example\.test/);
  assert.match(text, /Weekly limit: 69% remaining · 31% used/);
  const format = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", weekday: "short",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
  assert.ok(text.includes(`Resets: ${format.format(new Date(weekly.resetsAt!))} (${format.resolvedOptions().timeZone})`));
  assert.match(text, /Time left: 2d 4h 12m/);
  assert.match(text, /Usage resets: 2 resets available/);
  assert.match(text, /Snapshot updated:/);
  assert.doesNotMatch(text, /last known/);
});

test("counts down on each hover, rounds up partial minutes and handles passed resets", () => {
  const usage = provider();
  const reset = Date.parse(weekly.resetsAt!);
  assert.match(sidebarUsageTooltip(usage, usage, fetchedAt, reset - 30_000), /Time left: 1m/);
  assert.match(sidebarUsageTooltip(usage, usage, fetchedAt, reset - 3_600_000), /Time left: 1h 0m/);
  const passed = sidebarUsageTooltip(usage, usage, fetchedAt, reset);
  assert.match(passed, /Reset time passed; awaiting refreshed usage/);
  assert.doesNotMatch(passed, /Time left:/);
});

test("marks individual retained windows when a partial refresh omits them", () => {
  const session = { ...weekly, label: "Current session", resetsAt: null };
  const current = provider([session]);
  const merged = provider([session, weekly]);
  const text = sidebarUsageTooltip(merged, current, fetchedAt, now);
  assert.match(text, /Weekly limit \(last known\)/);
  assert.doesNotMatch(text, /5-hour limit \(last known\)/);
  assert.match(text, /Reset unavailable/);
  assert.ok(text.indexOf("Weekly limit") < text.indexOf("5-hour limit"));
  assert.match(sidebarUsageTooltip(merged, undefined, fetchedAt, now), /5-hour limit \(last known\)/);
});

test("shows retained values on provider errors and handles unavailable dates", () => {
  const usage = provider([{ ...weekly, resetsAt: "invalid" }]);
  usage.status = "error";
  usage.message = "Usage request failed";
  const text = sidebarUsageTooltip(usage, provider([]), "invalid", now);
  assert.match(text, /^Codex status: Unavailable/);
  assert.match(text, /Weekly limit \(last known\)/);
  assert.match(text, /Reset unavailable/);
  assert.match(text, /Usage request failed/);
  assert.match(text, /Snapshot update time unavailable/);
  assert.doesNotMatch(text, /Invalid Date|NaN/);
});

test("includes model limits, credit amounts and preserves usage above 100 percent", () => {
  const model = { ...weekly, label: "Fable", usedPercent: 120, cost: { usedUsdCents: 1200, limitUsdCents: 1000 } };
  const usage = provider([weekly, model]);
  const text = sidebarUsageTooltip(usage, usage, fetchedAt, now);
  assert.match(text, /Fable: 0% remaining · 120% used/);
  const money = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
  assert.ok(text.includes(`Credits: ${money.format(12)} of ${money.format(10)} used · ${money.format(0)} remaining of ${money.format(10)}`));
});

test("empty providers and pooled account identity remain useful without exposing email", () => {
  const usage = provider([]);
  usage.accountEmail = null;
  usage.planLabel = null;
  usage.resetCredits = null;
  usage.currentAccountId = "current";
  usage.accounts = [{
    id: "current", label: "user@example.test", status: "ok", accountEmail: null,
    planLabel: null, message: null, observedAt: null, windows: [],
  }];
  const text = sidebarUsageTooltip(usage, usage, null, now);
  assert.match(text, /Account: Account 1/);
  assert.doesNotMatch(text, /user@example\.test/);
  assert.match(text, /No limits reported/);
  assert.doesNotMatch(text, /null|undefined|Usage resets:/);
});


test("hides Claude and Codex account emails in overview and pooled detail labels", () => {
  for (const id of ["codex", "claudeCode"] as const) {
    const name = id === "codex" ? "Codex" : "Claude Code";
    const usage = { ...provider(), id, name, planLabel: "Team" };
    assert.equal(sidebarAccountIdentity(usage), null);
    const tooltip = sidebarUsageTooltip(usage, usage, fetchedAt, now);
    assert.equal(tooltip.split("\n")[0], `${name} status: Available`);
    assert.doesNotMatch(tooltip, /user@example\.test|Team/);
    const first = {
      id: "first", label: "first@example.test", status: "ok" as const,
      accountEmail: "first@example.test", planLabel: null, message: null,
      observedAt: null, windows: [],
    };
    const second = { ...first, id: "second", accountEmail: "second@example.test" };
    usage.accounts = [first, second];
    usage.currentAccountId = second.id;
    assert.equal(sidebarAccountIdentity(usage), "Account 2");
    assert.equal(sidebarAccountIdentity(usage, first), "Account 1");
    assert.equal(sidebarAccountIdentity(usage, second), "Account 2");
    assert.doesNotMatch(sidebarUsageTooltip(usage, usage, fetchedAt, now), /@example\.test/);
  }
  assert.equal(sidebarAccountIdentity({ ...provider(), id: "cursor" }), "user@example.test");
});
