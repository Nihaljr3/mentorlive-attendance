"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type WeekDay = { label: string; Present: number; Late: number; Leave: number; Absent: number; Unresolved: number };

// Last 7 days, one stacked bar per working day. Colours: brand purple / coral / soft purple /
// dark purple / grey. Every series also has a legend label and a tooltip value.
export function WeekChart({ data }: { data: WeekDay[] }) {
  const summary = data.map((d) => `${d.label}: ${d.Present} present, ${d.Late} late, ${d.Leave} on leave, ${d.Absent} absent, ${d.Unresolved} unresolved`).join(". ");
  return (
    <div role="img" aria-label={`Attendance for the last 7 days. ${summary}`} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6e0ee" />
          <XAxis dataKey="label" tick={{ fill: "#5c566a", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: "#5c566a", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "#f3eef9" }} contentStyle={{ borderRadius: 8, border: "1px solid #e6e0ee", fontSize: 13 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Present" stackId="a" fill="#512b81" />
          <Bar dataKey="Late" stackId="a" fill="#ff6b5e" />
          <Bar dataKey="Leave" name="On leave" stackId="a" fill="#b9a3d6" />
          <Bar dataKey="Absent" stackId="a" fill="#2e1650" />
          <Bar dataKey="Unresolved" stackId="a" fill="#c9c4d4" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
