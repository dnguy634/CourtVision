"use client";

import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { WeeklyAccuracy } from "@/lib/accuracy";

type Props = { weeks: WeeklyAccuracy[]; testMae: number | null };

const axis = { tick: { fill: "#D9D2F5", fontSize: 11 }, stroke: "#3A2670" };
const tooltip = {
  contentStyle: { background: "#160B33", border: "2px solid #3A2670", borderRadius: 12 },
  labelStyle: { color: "#D9D2F5" },
  itemStyle: { color: "#C6F432" },
};

export default function AccuracyCharts({ weeks, testMae }: Props) {
  const data = weeks.map((w) => ({
    ...w,
    label: new Date(`${w.week}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    coveragePct: Math.round(w.coverage * 1000) / 10,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-3xl bg-panel p-6">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-display text-xl font-extrabold">Average error by week</h2>
          <span className="text-xs text-muted">Lower is better · dashed = test set</span>
        </div>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#2E1A5E" vertical={false} />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" />
              <YAxis {...axis} domain={[0, "auto"]} />
              <Tooltip {...tooltip} formatter={(value) => [`${value} pts`, "Avg error"]} />
              {testMae !== null && (
                <ReferenceLine y={testMae} stroke="#FF6B2C" strokeDasharray="5 4" strokeWidth={1.5} />
              )}
              <Line type="linear" dataKey="mae" stroke="#C6F432" strokeWidth={2.5}
                dot={{ r: 4.5, fill: "#C6F432", stroke: "#251450", strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-3xl bg-panel p-6">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-display text-xl font-extrabold">Results inside the 80% range</h2>
          <span className="text-xs text-muted">Closer to 80% is better · dashed = target</span>
        </div>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#2E1A5E" vertical={false} />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" />
              <YAxis {...axis} domain={[50, 100]} ticks={[50, 60, 70, 80, 90, 100]} unit="%" />
              <Tooltip {...tooltip} formatter={(value) => [`${value}%`, "Inside range"]} />
              <ReferenceLine y={80} stroke="#FF6B2C" strokeDasharray="5 4" strokeWidth={1.5} />
              <Line type="linear" dataKey="coveragePct" stroke="#C6F432" strokeWidth={2.5}
                dot={{ r: 4.5, fill: "#C6F432", stroke: "#251450", strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}