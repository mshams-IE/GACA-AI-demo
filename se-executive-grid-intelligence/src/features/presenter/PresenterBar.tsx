import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toMs } from '../../domain/time'
import { useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { STORY } from './story'

export function PresenterBar() {
  const { t, p, locale } = useT()
  const open = useApp((s) => s.presenterOpen)
  const setOpen = useApp((s) => s.setPresenterOpen)
  const [step, setStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const enter = useCallback((i: number) => {
    const clamped = Math.max(0, Math.min(STORY.length - 1, i))
    setStep(clamped)
    STORY[clamped].enter()
  }, [])

  useEffect(() => {
    const s = step >= 0 ? STORY[step] : undefined
    if (!s?.playUntilUtc) return
    const until = toMs(s.playUntilUtc)
    return useApp.subscribe((st) => {
      if (st.clockPlaying && st.clockMs >= until) {
        st.setClockPlaying(false)
        st.setClock(until)
      }
    })
  }, [step])

  useEffect(() => {
    clearTimeout(timer.current)
    if (!playing || step < 0) return
    const s = STORY[step]
    const started = Date.now()
    const tick = () => {
      const elapsed = Date.now() - started
      if (elapsed >= s.durationMs && (!s.ready || s.ready())) {
        if (step >= STORY.length - 1) setPlaying(false)
        else enter(step + 1)
        return
      }
      timer.current = setTimeout(tick, 400)
    }
    timer.current = setTimeout(tick, 400)
    return () => clearTimeout(timer.current)
  }, [playing, step, enter])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') enter(step + (locale === 'ar' && e.key === 'ArrowRight' ? -1 : 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') enter(step + (locale === 'ar' && e.key === 'ArrowLeft' ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, step, enter, locale])

  if (!open) return null
  const cur = step >= 0 ? STORY[step] : undefined
  const Prev = locale === 'ar' ? ChevronRight : ChevronLeft
  const Next = locale === 'ar' ? ChevronLeft : ChevronRight
  return (
    <div className="no-print fixed bottom-5 left-1/2 z-[72] w-[min(60rem,calc(100vw-2rem))] -translate-x-1/2" data-testid="presenter-bar">
      <div className="flex items-center gap-4 rounded-3xl bg-se-navy px-5 py-3.5 text-white shadow-2xl">
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40" onClick={() => enter(step - 1)} disabled={step <= 0} aria-label={t('previous')} data-testid="presenter-prev">
            <Prev size={20} />
          </button>
          <button
            type="button"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-se-green text-se-navy hover:brightness-105"
            onClick={() => {
              if (step < 0) enter(0)
              setPlaying((pl) => !pl)
            }}
            aria-label={playing ? t('pause') : t('start')}
            data-testid="presenter-play"
          >
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40" onClick={() => enter(step + 1)} disabled={step >= STORY.length - 1} aria-label={t('next')} data-testid="presenter-next">
            <Next size={20} />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[0.72rem] text-white/60">
            <span className="num">{step >= 0 ? `${step + 1} / ${STORY.length}` : `0 / ${STORY.length}`}</span>
            <div className="flex gap-1" dir="ltr">
              {STORY.map((_, i) => (
                <button key={i} type="button" onClick={() => enter(i)} className="h-1.5 rounded-full transition-all" style={{ width: i === step ? 22 : 10, background: i <= step ? '#1FBC8E' : 'rgba(255,255,255,0.25)' }} aria-label={`step ${i + 1}`} />
              ))}
            </div>
          </div>
          <div className="mt-0.5 truncate text-[1.05rem] font-semibold" data-testid="presenter-title">
            {cur ? p(cur.title) : t('presenter')}
          </div>
          <div className="line-clamp-2 text-[0.82rem] leading-snug text-white/80">{cur ? p(cur.narration) : locale === 'ar' ? 'رحلة من ثماني خطوات: من الوضع الوطني إلى الملخص التنفيذي والإجراء.' : 'An eight-step journey from the national situation to the executive brief and action.'}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
            onClick={() => {
              setPlaying(false)
              setStep(-1)
              useApp.getState().resetSession()
              useApp.getState().setClock(toMs('2026-08-12T11:30:00Z'))
            }}
            aria-label={t('reset')}
            title={t('reset')}
            data-testid="presenter-reset"
          >
            <RotateCcw size={17} />
          </button>
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10" onClick={() => { setPlaying(false); setOpen(false) }} aria-label={t('collapse')}>
            <X size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
