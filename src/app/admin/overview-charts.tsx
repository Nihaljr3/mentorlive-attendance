"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Chart colours (also used in legends, so each series has a text label):
// on time = brand purple, late = amber, leave = soft purple, absent = coral, unresolved = grey.
export const C = { onTime: "#512b81", late: "#e9a23b", leave: "#b9a3d6", absent: "#f26b61", open: "#c9c4d4" };

const axis = { fill: "#6b7280", fontSize: 12 };
const tooltip = { borderRadius: 8, border: "1px solid #e7e3ed", fontSize: 13, boxShadow: "none" };

export type TrendDay = { label: string; onTime: number; late: number; leave: number; absent: number; open: number };

/** Daily attendance for the last working days, stacked by outcome. */
export function TrendChart({ data }: { data: TrendDay[] }) {
  const summary = data.map((d) => `${d.label}: ${d.onTime} on time, ${d.late} late, ${d.leave} on leave, ${d.absent} absent, ${d.open} unresolved`).join(". ");
  return (
    <div role="img" aria-label={`Daily attendance. ${summary}`} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e3ed" />
          <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "#f4effa" }} contentStyle={tooltip} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="onTime" name="On time" stackId="a" fill={C.onTime} />
          <Bar dataKey="late" name="Late" stackId="a" fill={C.late} />
          <Bar dataKey="leave" name="On leave" stackId="a" fill={C.leave} />
          <Bar dataKey="absent" name="Absent" stackId="a" fill={C.absent} />
          <Bar dataKey="open" name="Unresolved" stackId="a" fill={C.open} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export type SplitSlice = { name: string; value: number; color: string };

/** One day's split: present, on leave, absent, not checked in. */
export function SplitChart({ data }: { data: SplitSlice[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const summary = data.map((d) => `${d.name}: ${d.value}`).join(", ");
  // Plain SVG donut: each slice is a stroked circle arc (dash length = its share of the ring).
  const r = 70;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div role="img" aria-label={`Attendance split. ${summary}`} className="relative h-48 w-48 shrink-0">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
          <circle cx="100" cy="100" r={r} fill="none" stroke="#eef0f4" strokeWidth="26" />
          {total > 0
            ? data
                .filter((d) => d.value > 0)
                .map((d) => {
                  const len = (d.value / total) * circ;
                  const el = (
                    <circle
                      key={d.name}
                      cx="100"
                      cy="100"
                      r={r}
                      fill="none"
                      stroke={d.color}
                      strokeWidth="26"
                      strokeDasharray={`${Math.max(0, len - 2)} ${circ - Math.max(0, len - 2)}`}
                      strokeDashoffset={-offset}
                    />
                  );
                  offset += len;
                  return el;
                })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-ink">{total}</span>
          <span className="text-xs text-ink-muted">expected</span>
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} aria-hidden />
              {d.name}
            </span>
            <span className="font-semibold text-ink">
              {d.value}
              <span className="ml-1.5 text-xs font-normal text-ink-muted">{total ? `${Math.round((d.value / total) * 100)}%` : "0%"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type LateDay = { label: string; late: number };

/** Number of late arrivals per working day. */
export function LateChart({ data }: { data: LateDay[] }) {
  const summary = data.map((d) => `${d.label}: ${d.late}`).join(", ");
  return (
    <div role="img" aria-label={`Late arrivals per day. ${summary}`} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e3ed" />
          <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltip} />
          <Line type="monotone" dataKey="late" name="Late arrivals" stroke={C.late} strokeWidth={2.5} dot={{ r: 3, fill: C.late }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export type DeptRow = { name: string; present: number; leave: number; absent: number; open: number };

/** Present / leave / absent / not checked in for each department on the selected day. */
export function DepartmentChart({ data }: { data: DeptRow[] }) {
  const summary = data.map((d) => `${d.name}: ${d.present} present, ${d.leave} on leave, ${d.absent} absent, ${d.open} not checked in`).join(". ");
  return (
    <div role="img" aria-label={`Attendance by department. ${summary}`} style={{ height: Math.max(180, data.length * 52 + 56) }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e7e3ed" />
          <XAxis type="number" allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={96} tick={axis} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "#f4effa" }} contentStyle={tooltip} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="present" name="Present" stackId="a" fill={C.onTime} />
          <Bar dataKey="leave" name="On leave" stackId="a" fill={C.leave} />
          <Bar dataKey="absent" name="Absent" stackId="a" fill={C.absent} />
          <Bar dataKey="open" name="Not checked in" stackId="a" fill={C.open} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
