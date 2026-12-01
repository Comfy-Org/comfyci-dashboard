// What a run's environment says about the code paths it took. The worker keeps up to
// eight lines of ComfyUI's startup output that name a comfy-kitchen kernel backend, the
// attention implementation or comfy-aimdo (`env.runtime_backends`). They are log lines,
// colour codes and all, so this reads the facts out of them. Published JSON is not
// shape-checked: anything that is not of the expected type is left out, and every string
// read here is shown as text, nothing more.

export type KernelState = 'on' | 'off' | 'unavailable'

export interface KernelBackend {
    name: string
    state: KernelState
    /** Why an unavailable backend is not available, as comfy-kitchen says it. */
    reason?: string
}

export interface RuntimeFacts {
    /** comfy-kitchen's backends: those in use first, then disabled, then unavailable. */
    kernels: KernelBackend[]
    /** The attention implementation ComfyUI chose ("PyTorch", "SageAttention", ...). */
    attention: string | null
    /** comfy-aimdo started on the GPU. */
    aimdo: boolean
    /** The GPU memory comfy-aimdo found, in MB. */
    vramTotalMb: number | null
    xformers: string | null
    /** Every line without colour codes and log level, for whoever wants the source. */
    lines: string[]
}

// ESC [ ... m, and the same with the ESC lost on the way ("[32m[INFO][0m").
const COLOUR = /\u001b\[[0-9;]*m|\[[0-9;]+m/g
const LEVEL = /^\[(?:DEBUG|INFO|WARNING|WARN|ERROR|CRITICAL)\]\s*/i

/** A log line without terminal colour codes and its leading log level. */
export const cleanLogLine = (line: string): string =>
    line.replace(COLOUR, '').trim().replace(LEVEL, '').trim()

// "Found comfy_kitchen backend cuda: {'available': True, 'disabled': False,
// 'unavailable_reason': None, 'capabilities': [...]". The worker cuts a line at 200
// characters, inside the capabilities list, so only the fields before it are read.
const KITCHEN =
    /backend\s+([\w.-]+):\s*\{'available':\s*(True|False)(?:,\s*'disabled':\s*(True|False))?(?:,\s*'unavailable_reason':\s*(?:'([^']*)'|"([^"]*)"))?/
const ATTENTION = /^Using (\S+) attention\b/i
const AIMDO = /comfy-aimdo inited|^aimdo:/i
const AIMDO_VRAM = /\(VRAM:\s*(\d+)\s*MB\)/i
const XFORMERS = /xformers version:\s*(\S+)/i

const ATTENTION_NAMES: Record<string, string> = {
    pytorch: 'PyTorch',
    sage: 'SageAttention',
    flash: 'FlashAttention',
    xformers: 'xformers',
}

const STATE_ORDER: Record<KernelState, number> = { on: 0, off: 1, unavailable: 2 }

function linesOf(raw: unknown): string[] {
    if (typeof raw === 'string') return [raw]
    if (Array.isArray(raw)) return raw.filter((l): l is string => typeof l === 'string')
    // An early worker wrote a map of names to values.
    if (raw != null && typeof raw === 'object') {
        return Object.entries(raw as Record<string, unknown>)
            .filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v))
            .map(([k, v]) => (v === true ? k : `${k}=${String(v)}`))
    }
    return []
}

/** The facts in `env.runtime_backends`, or null when it holds no line at all. */
export function readRuntime(raw: unknown): RuntimeFacts | null {
    const lines = linesOf(raw).map(cleanLogLine).filter((l) => l.length > 0)
    if (lines.length === 0) return null
    const kernels = new Map<string, KernelBackend>()
    let attention: string | null = null
    let aimdo = false
    let vramTotalMb: number | null = null
    let xformers: string | null = null
    for (const line of lines) {
        const k = KITCHEN.exec(line)
        if (k) {
            const state: KernelState =
                k[2] === 'False' ? 'unavailable' : k[3] === 'True' ? 'off' : 'on'
            const reason = k[4] ?? k[5]
            kernels.set(k[1], { name: k[1], state, ...(reason ? { reason } : {}) })
            continue
        }
        const a = ATTENTION.exec(line)
        if (a) {
            attention = ATTENTION_NAMES[a[1].toLowerCase()] ?? a[1]
            continue
        }
        if (AIMDO.test(line)) {
            aimdo = true
            const v = AIMDO_VRAM.exec(line)
            if (v) vramTotalMb = Number(v[1])
            continue
        }
        const x = XFORMERS.exec(line)
        if (x) xformers = x[1]
    }
    return {
        // The worker writes them in the order the log has them, which differs from run
        // to run; a fixed order keeps two cards comparable at a glance.
        kernels: [...kernels.values()].sort(
            (a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.name.localeCompare(b.name)
        ),
        attention,
        aimdo,
        vramTotalMb,
        xformers,
        lines,
    }
}

/** True when the facts name something a card can show beyond the raw lines. */
export const hasRuntimeFacts = (f: RuntimeFacts): boolean =>
    f.kernels.length > 0 || f.attention != null || f.aimdo || f.xformers != null

export interface GpuFacts {
    /** The card's name without the vendor's brand words: "RTX 4090". */
    name: string
    /** The CUDA allocator torch reports, e.g. "cudaMallocAsync". */
    allocator: string | null
    raw: string
}

/**
 * torch's device string, "cuda:0 NVIDIA GeForce RTX 4090 : cudaMallocAsync", read as the
 * GPU and the allocator. Null for anything that is not a non-empty string.
 */
export function readGpu(raw: unknown): GpuFacts | null {
    if (typeof raw !== 'string' || raw.trim() === '') return null
    const s = raw.trim()
    const m = /^(?:cuda:\d+\s+)?(.+?)(?:\s+:\s+(\S+))?$/.exec(s)
    const full = (m?.[1] ?? s).trim()
    const name = full.replace(/^NVIDIA\s+/i, '').replace(/^GeForce\s+/i, '').trim() || full
    return { name, allocator: m?.[2] ?? null, raw: s }
}
