"use client";

import { memo, useMemo } from "react";
import map from "@/data/northeast-map.json";
import { LEAD_KINDS, type LatLon, type LeadRow } from "@/lib/leads";
import { cn } from "@/lib/utils";

const LEAD_STATES = ["ME", "NH", "VT", "MA", "RI", "CT", "NY"];
const LABELS: Record<string, LatLon> = {
  ME: [45.4, -69.2], NH: [43.9, -71.6], VT: [44.1, -72.7], MA: [42.35, -71.9], RI: [41.55, -71.2],
  CT: [41.6, -72.7], NY: [42.7, -75.3], PA: [41.1, -77.5], NJ: [40.15, -74.5],
};
const COLOR: Record<string, string> = Object.fromEntries(LEAD_KINDS.map((k) => [k.key, k.color]));

const project = ([lat, lon]: LatLon) => [(lon - map.lon0) * map.k * map.s, (map.lat1 - lat) * map.s] as const;

/** Leads share town-center points, so ones in the same town are fanned out around it. */
function placePins(leads: LeadRow[]) {
  const inTown = new Map<string, number>();
  const at = new Map<number, readonly [number, number]>();
  for (const l of leads) {
    if (l.lat === null || l.lon === null) continue;
    const town = `${l.lat},${l.lon}`;
    const n = inTown.get(town) ?? 0;
    inTown.set(town, n + 1);
    const [x, y] = project([l.lat, l.lon]);
    const r = 3.2 * Math.sqrt(n);
    at.set(l.id, [x + r * Math.cos(n * 2.4), y + r * Math.sin(n * 2.4)]);
  }
  return at;
}

function LeadsMap({
  all,
  shown,
  state,
  selectedId,
  origin,
  onSelect,
  onState,
}: {
  all: LeadRow[];
  shown: LeadRow[];
  state: string;
  selectedId: number | null;
  origin: LatLon | null;
  onSelect: (id: number) => void;
  onState: (state: string) => void;
}) {
  const pins = useMemo(() => placePins(all), [all]);

  // Zoom to the chosen state's leads, keeping the map's proportions.
  const box = useMemo(() => {
    const pts = state ? all.filter((l) => l.state === state).flatMap((l) => (pins.has(l.id) ? [pins.get(l.id)!] : [])) : [];
    if (!pts.length) return [0, 0, map.w, map.h];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const ratio = map.w / map.h;
    const w = Math.max(x1 - x0 + 80, 180, (y1 - y0 + 80) * ratio);
    return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w / ratio / 2, w, w / ratio];
  }, [all, pins, state]);

  const zoom = box[2] / map.w;
  const r = Math.max(3.2, 7 * Math.sqrt(zoom));
  const here = origin && project(origin);

  return (
    <svg
      viewBox={box.map((n) => n.toFixed(1)).join(" ")}
      role="img"
      aria-label={`Map of ${shown.length} leads. The same leads are in the table.`}
      className="block h-auto w-full bg-muted"
    >
      {Object.entries(map.paths).map(([k, d]) => {
        const ours = LEAD_STATES.includes(k);
        return (
          <path
            key={k}
            d={d}
            vectorEffect="non-scaling-stroke"
            onClick={ours ? () => onState(state === k ? "" : k) : undefined}
            className={cn("stroke-border", ours ? "cursor-pointer fill-card hover:fill-primary-soft" : "fill-muted")}
          />
        );
      })}
      {Object.entries(LABELS).map(([k, p]) => {
        const [x, y] = project(p);
        return (
          <text key={k} x={x} y={y} textAnchor="middle" fontSize={22 * Math.max(zoom, 0.4)} className="pointer-events-none fill-muted-foreground font-semibold opacity-60">
            {k}
          </text>
        );
      })}
      {shown.map((l) => {
        const p = pins.get(l.id);
        if (!p) return null;
        const on = l.id === selectedId;
        return (
          <circle
            key={l.id}
            cx={p[0].toFixed(1)}
            cy={p[1].toFixed(1)}
            r={on ? r * 1.5 : r}
            fill={COLOR[l.kind]}
            strokeWidth={on ? 3 : 1.2}
            vectorEffect="non-scaling-stroke"
            onClick={() => onSelect(l.id)}
            className={cn("cursor-pointer", on ? "stroke-foreground" : "stroke-card")}
          >
            <title>{`${l.name}, ${l.city}`}</title>
          </circle>
        );
      })}
      {here && (
        <path
          d={`M${here[0]} ${here[1] - r * 2.6}l${r * 1.5} ${r * 2.6}h${-r * 3}z`}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          className="pointer-events-none fill-foreground stroke-card"
        />
      )}
    </svg>
  );
}

export default memo(LeadsMap);
