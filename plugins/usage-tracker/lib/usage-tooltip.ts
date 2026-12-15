import { sidebarAccountIdentity, sidebarUsageDetailRows } from "./sidebar-usage.ts";
import {
  formatCost,
  formatResetCredits,
  formatUsedPercent,
  providerStatusLabel,
  type ProviderUsage,
} from "./usage.ts";

function timestamp(value: string | null): string | null {
  if (value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const format = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
  return `${format.format(date)} (${format.resolvedOptions().timeZone})`;
}

function duration(milliseconds: number): string {
  const minutes = Math.ceil(milliseconds / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return [days > 0 ? `${days}d` : "", hours > 0 ? `${hours}h` : "", `${minutes % 60}m`]
    .filter(Boolean)
    .join(" ");
}

export function sidebarUsageTooltip(
  provider: ProviderUsage,
  currentProvider: ProviderUsage | undefined,
  fetchedAt: string | null,
  now = Date.now(),
): string {
  const account = sidebarAccountIdentity(provider);
  const lines = [
    ...(provider.id === "codex" || provider.id === "claudeCode"
      ? [`${provider.name} status: ${providerStatusLabel(provider.status)}`]
      : [
          [provider.name, provider.planLabel].filter(Boolean).join(" · "),
          `Status: ${providerStatusLabel(provider.status)}`,
        ]),
    ...(account ? [`Account: ${account}`] : []),
  ];
  const rows = sidebarUsageDetailRows(provider).sort(
    (left, right) => Number(right.label === "Weekly limit") - Number(left.label === "Weekly limit"),
  );
  for (const { label, window } of rows) {
    if (window === null) continue;
    const lastKnown = !currentProvider?.windows.includes(window);
    lines.push(
      "",
      `${label}${lastKnown ? " (last known)" : ""}: ${formatUsedPercent(window.usedPercent, undefined, true)}% remaining · ${formatUsedPercent(window.usedPercent)}% used`,
    );
    const reset = timestamp(window.resetsAt);
    if (reset === null) {
      lines.push("Reset unavailable");
    } else {
      const remaining = Date.parse(window.resetsAt!) - now;
      lines.push(`Resets: ${reset}`);
      lines.push(remaining > 0
        ? `Time left: ${duration(remaining)}`
        : "Reset time passed; awaiting refreshed usage");
    }
    if (window.cost !== null) {
      lines.push(`Credits: ${formatCost(window.cost)} used · ${formatCost(window.cost, undefined, true)}`);
    }
  }
  if (provider.windows.length === 0) lines.push("No limits reported");
  if (provider.resetCredits != null) {
    lines.push(`Usage resets: ${formatResetCredits(provider.resetCredits.availableCount)}`);
  }
  if (provider.message) lines.push(provider.message);
  const updated = timestamp(fetchedAt);
  lines.push("", updated === null ? "Snapshot update time unavailable" : `Snapshot updated: ${updated}`);
  return lines.join("\n");
}
