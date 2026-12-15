import { useId, useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

function legendLabel(value) {
  return <span className="text-slate-700">{value}</span>
}

function timelineTicks(buckets) {
  if (buckets.length < 8) return buckets.map(({ utc }) => utc)
  return Array.from({ length: 8 }, (_, index) => buckets[Math.round(index * (buckets.length - 1) / 7)].utc)
}

export function TimelinePlot({ buckets, series, formatters, peopleAxis }) {
  const id = useId()
  const ticks = useMemo(() => timelineTicks(buckets), [buckets])
  const title = peopleAxis ? 'Hourly average occupancy' : 'Hourly male and female counts'
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={buckets} title={title} desc="Use the left and right arrow keys to move between readings."
        margin={{ top: 8, right: 12, left: 0, bottom: 2 }} accessibilityLayer>
        <defs>
          {series.map(({ key, color }) => (
            <linearGradient key={key} id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.15} />
              <stop offset="100%" stopColor={color} stopOpacity={0.025} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="#e5eaed" strokeDasharray="3 4" />
        <XAxis dataKey="utc" type="number" domain={['dataMin', 'dataMax']} ticks={ticks} tickFormatter={formatters.axis}
          tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} tickMargin={9} minTickGap={24} />
        <YAxis width={peopleAxis ? 51 : 38} domain={[0, 'auto']} allowDecimals={peopleAxis} tick={{ fill: '#475569', fontSize: 11 }}
          tickLine={false} axisLine={false} label={peopleAxis ? { value: 'People', angle: -90, position: 'insideLeft', fill: '#475569', fontSize: 10 } : undefined} />
        <Tooltip labelFormatter={formatters.tooltip} contentStyle={{ borderRadius: 8, borderColor: '#dbe3e7', fontSize: 12 }} />
        {series.map(({ key, label, color, dash }) => (
          <Area key={key} dataKey={key} name={label} type="linear" stroke={color} strokeWidth={2} strokeDasharray={dash}
            fill={`url(#${id}-${key})`} connectNulls={false} isAnimationActive={false} dot={buckets.length === 1 ? { r: 3 } : false} />
        ))}
        <Legend iconType="circle" iconSize={8} formatter={legendLabel} wrapperStyle={{ fontSize: 12 }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

