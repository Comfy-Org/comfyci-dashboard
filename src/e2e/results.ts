// Helpers for the E2E tab: area order, statuses of runs and areas, the words for triggers
// and selections, and each catalog case's latest result read from recent runs.
import { isAreaId } from './client'
import type {
    E2eCounts,
    E2eCoverage,
    E2eCoverageCase,
    E2eFailureCategory,
    E2eIndex,
    E2eRun,
    E2eRunSummary,
    E2eSelection,
    E2eTestStatus,
    E2eTrigger,
} from './types'

/** The suite's areas in the order its contract lists them; any other area follows, sorted. */
export const AREA_ORDER = [
    'billing',
    'auth',
    'admin',
    'workspaces-teams',
    'enterprise',
    'cloud-workflows',
    'api-nodes',
    'desktop',
]

const own = (obj: object | null | undefined, key: string) =>
    obj != null && Object.prototype.hasOwnProperty.call(obj, key)

/** Every area the catalog or a listed run names, in AREA_ORDER; ids of another shape are left out. */
export function areaIds(coverage: E2eCoverage | null | undefined, runs: E2eRunSummary[]): string[] {
    const ids = new Set<string>()
    for (const id of Object.keys(coverage?.areas ?? {})) ids.add(id)
    for (const run of runs) for (const id of Object.keys(run.areas ?? {})) ids.add(id)
    const rank = (id: string) => {
        const i = AREA_ORDER.indexOf(id)
        return i === -1 ? AREA_ORDER.length : i
    }
    return Array.from(ids)
        .filter(isAreaId)
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

/** The catalog entry of an area, only when coverage.json itself lists it. */
export const coverageArea = (coverage: E2eCoverage | null | undefined, area: string) =>
    coverage && own(coverage.areas, area) ? coverage.areas[area] : undefined

/** The area's counts in a run, only when the run lists the area. */
export const runArea = (run: E2eRunSummary, area: string) => (own(run.areas, area) ? run.areas[area] : undefined)

/** The run tested the area: it lists the area with at least one test. */
export const ranArea = (run: E2eRunSummary, area: string) => (runArea(run, area)?.total ?? 0) > 0

/** index.json's runs, newest first by start time (the file is, but a merge could reorder it). */
export const indexRuns = (index: E2eIndex | null | undefined): E2eRunSummary[] =>
    [...(index?.runs ?? [])].sort((a, b) => (isoSeconds(b.started_at) ?? 0) - (isoSeconds(a.started_at) ?? 0))

// ── Statuses ──

/** Worst first: when several tests carry one case, the case reads as the worst of them. */
const STATUS_RANK: Record<E2eTestStatus, number> = {
    failed: 5,
    blocked: 4,
    flaky: 3,
    passed: 2,
    skipped: 1,
}

export const worstStatus = (a: E2eTestStatus | null, b: E2eTestStatus): E2eTestStatus =>
    a == null || (STATUS_RANK[b] ?? 0) > (STATUS_RANK[a] ?? 0) ? b : a

/**
 * One status for a set of counts, by the run rule (a failure first, then a blocked test)
 * extended to the other outcomes: flaky, then passed, then skipped. Null with no tests.
 */
export function countsStatus(c: Partial<E2eCounts> | null | undefined): E2eTestStatus | null {
    if (!c) return null
    if ((c.failed ?? 0) > 0) return 'failed'
    if ((c.blocked ?? 0) > 0) return 'blocked'
    if ((c.flaky ?? 0) > 0) return 'flaky'
    if ((c.passed ?? 0) > 0) return 'passed'
    if ((c.skipped ?? 0) > 0) return 'skipped'
    return null
}

/** Display order of the outcomes in counts, bars and legends. */
export const STATUS_ORDER: E2eTestStatus[] = ['passed', 'failed', 'flaky', 'blocked', 'skipped']

export const TRIGGER_LABEL: Record<E2eTrigger, string> = {
    schedule: 'Scheduled',
    dispatch: 'Manual',
    release: 'Release',
    pr: 'Pull request',
    local: 'Local',
}

export const SELECTION_LABEL: Record<E2eSelection, string> = {
    full: 'Full suite',
    smoke: 'Smoke',
    custom: 'Custom',
}

export const triggerLabel = (t: string) => TRIGGER_LABEL[t as E2eTrigger] ?? t
export const selectionLabel = (s: string) => SELECTION_LABEL[s as E2eSelection] ?? s

export const CATEGORY_LABEL: Record<E2eFailureCategory, string> = {
    assertion: 'assertion',
    timeout: 'timeout',
    infra: 'infra',
    'env-missing': 'env missing',
    'deploy-changed': 'deploy changed',
}

export const categoryLabel = (c: string | null | undefined) => (c ? CATEGORY_LABEL[c as E2eFailureCategory] ?? c : null)

// ── Time ──

/** Unix seconds of an ISO timestamp; null for a missing or unreadable one. */
export function isoSeconds(iso: string | null | undefined): number | null {
    if (!iso) return null
    const ms = Date.parse(iso)
    return Number.isFinite(ms) ? ms / 1000 : null
}

/** Wall time of a run in seconds; null when either end is missing. */
export function runSeconds(run: Pick<E2eRunSummary, 'started_at' | 'finished_at'>): number | null {
    const start = isoSeconds(run.started_at)
    const end = isoSeconds(run.finished_at)
    return start != null && end != null && end >= start ? end - start : null
}

// ── Case results ──

/** One case in one run: the worst outcome of the tests that carry its tag. */
export interface CaseResult {
    status: E2eTestStatus
    /** Summed over its tests. */
    durationMs: number
    tests: number
    category: E2eFailureCategory | null
    runId: string
    /** Start of the run, unix seconds. */
    at: number | null
}

/** What the loaded runs say about one case. */
export interface CaseHistory {
    /** Its result in the newest loaded run that has a test with its tag. */
    last: CaseResult | null
    /** The newest loaded run where it passed (a flaky pass counts). */
    lastPassed: CaseResult | null
    /** Loaded runs that had a test with its tag. */
    runs: number
}

/** One run's results per case id of one area. */
function runCaseResults(run: E2eRun, area: string): Map<string, CaseResult> {
    const out = new Map<string, CaseResult>()
    const at = isoSeconds(run.started_at)
    for (const t of run.tests ?? []) {
        if (t.area !== area) continue
        for (const id of t.case_ids ?? []) {
            const prev = out.get(id)
            const status = worstStatus(prev?.status ?? null, t.status)
            out.set(id, {
                status,
                durationMs: (prev?.durationMs ?? 0) + (t.duration_ms ?? 0),
                tests: (prev?.tests ?? 0) + 1,
                category: status === t.status ? t.failure_category ?? prev?.category ?? null : prev?.category ?? null,
                runId: run.run_id,
                at,
            })
        }
    }
    return out
}

/** Every case's latest and last passing result in `runs`, newest first. */
export function caseHistories(runs: E2eRun[], area: string): Map<string, CaseHistory> {
    const out = new Map<string, CaseHistory>()
    for (const run of runs) {
        runCaseResults(run, area).forEach((result, id) => {
            const h = out.get(id) ?? { last: null, lastPassed: null, runs: 0 }
            h.runs += 1
            if (!h.last) h.last = result
            if (!h.lastPassed && (result.status === 'passed' || result.status === 'flaky')) h.lastPassed = result
            out.set(id, h)
        })
    }
    return out
}

/** A case that counts toward coverage: required and active. */
export const isRequiredActive = (c: E2eCoverageCase) => c.priority === 'required' && c.status === 'active'

/** Percentage with one decimal, as coverage.json writes it, from a pair of counts; null for 0 of 0. */
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)

/**
 * The pass rate: tests that passed (flaky ones included) out of those that passed or
 * failed. Blocked and skipped tests prove nothing either way, so they don't count; null
 * when no test passed or failed.
 */
export function passRate(c: Partial<E2eCounts> | null | undefined): number | null {
    const ok = Math.max(0, c?.passed ?? 0) + Math.max(0, c?.flaky ?? 0)
    return pct(ok, ok + Math.max(0, c?.failed ?? 0))
}

/** Every count of these runs added up: the whole suite's, or one area's when `area` is given. */
export function sumCounts(runs: E2eRunSummary[], area?: string): E2eCounts {
    const sum: E2eCounts = {
        total: 0,
        passed: 0,
        failed: 0,
        flaky: 0,
        skipped: 0,
        blocked: 0,
    }
    for (const run of runs) {
        const c = area ? runArea(run, area) : run.totals
        if (!c) continue
        for (const k of Object.keys(sum) as (keyof E2eCounts)[]) sum[k] += Math.max(0, Number(c[k]) || 0)
    }
    return sum
}

export const formatPct = (value: number | null | undefined) =>
    value == null || !Number.isFinite(value) ? '—' : `${Number.isInteger(value) ? value : value.toFixed(1)}%`

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
