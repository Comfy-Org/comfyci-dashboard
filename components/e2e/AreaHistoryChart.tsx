import { useRouter } from 'next/router'
import React from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS_META, runTitle } from './E2eStatus'
import { isE2eRunId, runHref } from '../../src/e2e/client'
import { isoSeconds, runArea } from '../../src/e2e/results'
import type { E2eRunSummary, E2eTestStatus } from '../../src/e2e/types'
import { dateUtc } from '../../utils/time'

/** The outcomes the chart stacks, bottom to top. Skipped tests are in the tooltip only. */
const STACK: E2eTestStatus[] = ['passed', 'failed', 'flaky', 'blocked']

interface Point {
    id: string
    label: string
    /** The axis text: the day, on the day's first run only. */
    tick?: string
    title: string
    passed: number
    failed: number
    flaky: number
    blocked: number
}

/**
 * One area's runs, oldest to newest: a bar per run with its passed, failed, flaky and
 * blocked tests stacked. A bar opens its run. Same axis and tooltip chrome as the
 * other charts on the site.
 */
export const AreaHistoryChart: React.FC<{ runs: E2eRunSummary[]; area: string; height?: number }> = ({
    runs,
    area,
    height = 220,
}) => {
    const router = useRouter()
    const points: Point[] = runs
        .slice()
        .reverse()
        .map((run, i) => {
            const c = runArea(run, area)
            const t = isoSeconds(run.started_at)
            return {
                // The x axis needs a unique key per bar; the label is the day.
                id: `${run.run_id}#${i}`,
                label: t != null ? dateUtc(t, false) : '',
                title: runTitle(run, c),
                passed: c?.passed ?? 0,
                failed: c?.failed ?? 0,
                flaky: c?.flaky ?? 0,
                blocked: c?.blocked ?? 0,
            }
        })
    // A day's label goes on its first run only, so the axis marks where each day starts.
    points.forEach((p, i) => {
        p.tick = i === 0 || points[i - 1].label !== p.label ? p.label : ''
    })
    const byId = new Map(points.map((p) => [p.id, p]))
    const open = (id: string | undefined) => {
        const runId = id?.split('#')[0]
        if (isE2eRunId(runId)) router.push(runHref(runId))
    }

    return (
        <div className="w-full cursor-pointer" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    data={points}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    barCategoryGap="18%"
                    onClick={(state) => open(state?.activeLabel as string | undefined)}
                >
                    <CartesianGrid strokeDasharray="3 3" stroke="#3c3d42" strokeOpacity={0.5} vertical={false} />
                    <XAxis
                        dataKey="id"
                        tickFormatter={(id: string) => byId.get(id)?.tick ?? ''}
                        tick={{ fontSize: 11, fill: '#8a8a8a' }}
                        stroke="#55565e"
                        tickLine={false}
                        interval={0}
                    />
                    <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#8a8a8a' }}
                        stroke="#55565e"
                        tickLine={false}
                        axisLine={false}
                        width={40}
                    />
                    <Tooltip
                        contentStyle={{
                            background: '#19161a',
                            border: '1px solid #3c3d42',
                            borderRadius: 8,
                            color: '#f3f3f3',
                            fontSize: 12,
                            whiteSpace: 'pre-line',
                        }}
                        // Each count in its series' colour, as the legend shows it.
                        itemStyle={{ padding: 0 }}
                        labelStyle={{ color: '#8a8a8a', marginBottom: 4 }}
                        cursor={{ fill: 'rgba(130, 130, 130, 0.12)' }}
                        labelFormatter={(id: string) => byId.get(id)?.title.split('\n').slice(0, 2).join('\n') ?? ''}
                        formatter={(value: number, name: string) => [value, name.toLowerCase()]}
                    />
                    {STACK.map((s) => (
                        <Bar
                            key={s}
                            dataKey={s}
                            name={STATUS_META[s].text}
                            stackId="tests"
                            fill={STATUS_META[s].fill}
                            maxBarSize={28}
                            isAnimationActive={false}
                        />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </div>
    )
}
