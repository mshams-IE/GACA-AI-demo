import { Info, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { KeyValue, StepState } from '../../domain/types'
import type { RiskBand } from '../../domain/models/risk'
import { useT } from '../../app/i18n'

export const BAND_COLOR: Record<RiskBand, string> = {
  critical: '#D92D20',
  high: '#E08A00',
  watch: '#C9A227',
  normal: '#1FBC8E',
}
export const BAND_LABEL: Record<RiskBand, { en: string; ar: string }> = {
  critical: { en: 'Critical', ar: 'حرج' },
  high: { en: 'High', ar: 'مرتفع' },
  watch: { en: 'Watch', ar: 'مراقبة' },
  normal: { en: 'Normal', ar: 'طبيعي' },
}

export function BandChip({ band, score }: { band: RiskBand; score?: number }) {
  const { locale } = useT()
  const c = BAND_COLOR[band]
  return (
    <span className="chip" style={{ background: `color-mix(in srgb, ${c} 11%, transparent)`, color: band === 'watch' ? '#8A6A00' : c }}>
      <span className="h-2 w-2 rounded-full" style={{ background: c }} />
      {BAND_LABEL[band][locale]}
      {score !== undefined && <span className="num">· {Math.round(score)}</span>}
    </span>
  )
}

/** Utilisation colour: green below 85%, amber to 100%, red above. */
export const utilColor = (u: number) => (u > 1 ? '#D92D20' : u >= 0.85 ? '#E08A00' : '#1FBC8E')

export function SourceTag({ kind }: { kind: 'synthetic' | 'published' }) {
  const { locale } = useT()
  const label = kind === 'published' ? (locale === 'ar' ? 'منشور' : 'Published') : locale === 'ar' ? 'مصطنع' : 'Synthetic'
  return (
    <span className={`chip !py-0 !text-[0.66rem] ${kind === 'published' ? 'bg-[#E3F7F0] text-[#0E8A66]' : 'bg-[#EEF1F6] text-muted'}`} data-testid={`tag-${kind}`}>
      {label}
    </span>
  )
}

export const STEP_STATE_STYLE: Record<StepState, { bg: string; fg: string; en: string; ar: string }> = {
  queued: { bg: '#EEF1F6', fg: '#5B6B8C', en: 'Queued', ar: 'في الانتظار' },
  running: { bg: 'var(--color-se-pale)', fg: 'var(--color-se-blue)', en: 'Running', ar: 'قيد التنفيذ' },
  completed: { bg: '#E3F7F0', fg: '#0E8A66', en: 'Completed', ar: 'مكتمل' },
  failed: { bg: '#FDE8E6', fg: '#D92D20', en: 'Failed', ar: 'فشل' },
  cancelled: { bg: '#F1F2F5', fg: '#7A869E', en: 'Not run', ar: 'لم يُنفذ' },
  stale: { bg: '#FDF3DC', fg: '#9A6200', en: 'Stale', ar: 'قديم' },
}

export function StepStateChip({ state }: { state: StepState }) {
  const { locale } = useT()
  const s = STEP_STATE_STYLE[state]
  return (
    <span className="chip" style={{ background: s.bg, color: s.fg }}>
      {state === 'running' && <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: s.fg }} />}
      {s[locale]}
    </span>
  )
}

const TONE: Record<NonNullable<KeyValue['tone']>, string> = {
  neutral: 'var(--color-se-navy)',
  warning: '#9A6200',
  critical: '#D92D20',
  positive: '#0E8A66',
}

export function KeyValueList({ items, compact }: { items: KeyValue[]; compact?: boolean }) {
  const { p } = useT()
  return (
    <dl className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {items.map((kv, i) => (
        <div key={i} className="flex items-baseline justify-between gap-3 text-[0.88rem]">
          <dt className="text-muted">{p(kv.label)}</dt>
          <dd className="num text-end font-semibold" style={{ color: TONE[kv.tone ?? 'neutral'] }}>
            {typeof kv.value === 'string' ? kv.value : p(kv.value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Click-to-open info popover for definitions. */
export function InfoPopover({ title, children, label }: { title: string; children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="relative inline-flex" ref={ref}>
      <button
        type="button"
        aria-label={label ?? title}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-se-pale hover:text-se-blue"
      >
        <Info size={16} />
      </button>
      {open && (
        <div role="dialog" className="card fade-up absolute end-0 top-9 z-40 w-[22rem] p-4 text-start text-[0.85rem] leading-relaxed text-ink">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="font-semibold">{title}</div>
            <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="close">
              <X size={14} />
            </button>
          </div>
          {children}
        </div>
      )}
    </div>
  )
}

export function Card({ children, className = '', title, actions, pad = true }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; pad?: boolean }) {
  return (
    <section className={`card ${pad ? 'p-5' : ''} ${className}`}>
      {(title || actions) && (
        <header className={`mb-3 flex items-center justify-between gap-3 ${pad ? '' : 'px-5 pt-4'}`}>
          {typeof title === 'string' ? <h2 className="section-title">{title}</h2> : title}
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange, ariaLabel }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; ariaLabel: string }) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Ltr({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`ltr ${className}`}>{children}</span>
}
