"use client";

import {
  CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

export type Game = {
  date: string;
  opp: string;
  home: boolean;
  min: number;
  pts: number;
  reb: number;
  ast: number;
};

type Props = {
  games: Game[];
  prediction: { points: number; low: number; high: number };
};

export default function RecentGamesChart({ games, prediction }: Props) {
  const data = games.map((g) => ({ ...g, label: `${g.date.slice(5)} ${g.home ? "vs" : "@"} ${g.opp}` }));
  const inRange = games.filter((g) => g.pts >= prediction.low && g.pts <= prediction.high).length;

  return (
    <section className="rounded-3xl bg-panel p-6">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold">Last {games.length} games</h2>
        <span className="text-xs text-muted">Band = predicted range · dashed = prediction</span>
      </div>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#2E1A5E" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "#D9D2F5", fontSize: 11 }} interval="preserveStartEnd" stroke="#3A2670" />
            <YAxis tick={{ fill: "#D9D2F5", fontSize: 11 }} allowDecimals={false} domain={[0, "auto"]} stroke="#3A2670" />
            <Tooltip
              contentStyle={{ background: "#160B33", border: "2px solid #3A2670", borderRadius: 12 }}
              labelStyle={{ color: "#D9D2F5" }}
              itemStyle={{ color: "#C6F432" }}
              formatter={(value) => [`${value} pts`, "Scored"]}
            />
            <ReferenceArea y1={prediction.low} y2={prediction.high} fill="#FF6B2C" fillOpacity={0.18} ifOverflow="extendDomain" />
            <ReferenceLine y={prediction.points} stroke="#FF6B2C" strokeDasharray="5 4" strokeWidth={1.5} />
            <Line type="linear" dataKey="pts" stroke="#C6F432" strokeWidth={2.5} dot={{ r: 4.5, fill: "#C6F432", stroke: "#251450", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-sm text-muted">
        {inRange} of {games.length} recent games landed inside the predicted range.
      </p>
    </section>
  );
}