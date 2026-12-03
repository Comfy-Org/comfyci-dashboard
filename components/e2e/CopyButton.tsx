import React from 'react'
import { FiCheck, FiCopy } from 'react-icons/fi'
import { useCopy } from '../ReblessCallout'

/**
 * A small button that copies `text`, such as a command. The tooltip shows what it copies;
 * `label` names it for screen readers. With `text` shown (the default), it reads Copy.
 */
export const CopyButton: React.FC<{
    text: string
    label: string
    showText?: boolean
    className?: string
}> = ({ text, label, showText = true, className = '' }) => {
    const [copied, copy] = useCopy(text)
    const Icon = copied ? FiCheck : FiCopy
    return (
        <button
            type="button"
            onClick={copy}
            title={`${label}:\n${text}`}
            aria-label={copied ? 'Copied' : label}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border border-smoke-300 dark:border-charcoal-400/60 bg-white dark:bg-charcoal-700 px-2 py-1 text-[11px] font-semibold text-charcoal-800 dark:text-smoke-200 transition hover:border-electric/50 hover:text-sapphire-700 dark:hover:text-electric focus:outline-none focus:ring-2 focus:ring-electric/40 ${
                copied ? 'text-emerald-600 dark:text-emerald-400' : ''
            } ${className}`}
        >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {showText && (copied ? 'Copied' : 'Copy')}
        </button>
    )
}
