import {
  Bar,
  BarChart,
  Line,
  LineChart,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
export function AttendanceChart({
  hours,
  reduce,
}: {
  hours: { label: string; count: number }[];
  reduce: boolean;
}) {
  return (
    <ResponsiveContainer>
      <BarChart data={hours}>
        <CartesianGrid
          vertical={false}
          stroke="var(--line)"
          strokeDasharray="4 5"
        />
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          tickMargin={10}
          minTickGap={6}
        />
        <YAxis
          allowDecimals={false}
          width={28}
          axisLine={false}
          tickLine={false}
          domain={[0, (v: number) => Math.max(4, v)]}
        />
        <Tooltip
          cursor={{ fill: "var(--hover)" }}
          contentStyle={{
            background: "var(--panel)",
            border: "1px solid var(--line)",
            borderRadius: 10,
          }}
        />
        <Bar
          name="Entradas"
          dataKey="count"
          isAnimationActive={!reduce}
          animationDuration={220}
          fill="var(--green)"
          radius={[6, 6, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
export function TrendChart({
  samples,
  k,
  name,
  short,
}: {
  samples: Record<string, any>[];
  k: string;
  name: string;
  short: (value: string) => string;
}) {
  return (
    <ResponsiveContainer>
      <LineChart
        data={samples}
        margin={{ top: 14, right: 25, bottom: 4, left: 0 }}
      >
        <CartesianGrid
          vertical={false}
          stroke="var(--line)"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey="day"
          tickFormatter={short}
          minTickGap={30}
          fontSize={11}
        />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(n: number) => n.toLocaleString("es-CO")}
          fontSize={11}
        />
        <Tooltip
          labelFormatter={(x) => short(String(x))}
          contentStyle={{
            background: "var(--panel)",
            border: "1px solid var(--line)",
          }}
        />
        <Line
          type="linear"
          name={name}
          dataKey={k}
          stroke="var(--green)"
          strokeWidth={2.5}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
