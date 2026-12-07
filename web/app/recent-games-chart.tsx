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
  // Short labels like "12-04 @ ATL" for the x-axis
  const data = games.map((g) => ({ ...g, label: `${g.date.slice(5)} ${g.home ? "vs" : "@"} ${g.opp}` }));
  const inRange = games.filter((g) => g.pts >= prediction.low && g.pts <= prediction.high).length;

  return (
    <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
      <p className="text-sm text-zinc-400">
        Last {games.length} games — shaded band is the predicted range, dashed line is the prediction
      </p>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke="#27272a" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "#a1a1aa", fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} allowDecimals={false} />
            <Tooltip
              contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8 }}
              labelStyle={{ color: "#a1a1aa" }}
              formatter={(value) => [`${value} pts`, "Scored"]}
            />
            <ReferenceArea y1={prediction.low} y2={prediction.high} fill="#f97316" fillOpacity={0.12} />
            <ReferenceLine y={prediction.points} stroke="#fb923c" strokeDasharray="4 4" />
            <Line type="linear" dataKey="pts" stroke="#e4e4e7" strokeWidth={2} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        {inRange} of {games.length} recent games landed inside the predicted range.
      </p>
    </div>
  );
}