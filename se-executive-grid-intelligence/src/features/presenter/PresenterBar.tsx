import { Captions, ChevronLeft, ChevronRight, GripVertical, Hand, Languages, Maximize2, Minimize2, Pause, Play, Repeat, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { canSpeak, speak, stopSpeaking } from '../voice/voice'
import { SNAPSHOT } from '../../data/snapshot'
import { toMs } from '../../domain/time'
import type { Bilingual } from '../../domain/types'
import { useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { loopPlan, savedLoop, saveLoop, useKioskScreen } from './kiosk'
import { clearStepTimers, cuesOf, getTourScale, narrationOf, setTourScale, storyById, STORIES, type Story } from './story'

const POS_KEY = 'se-grid-intel:presenter-pos'
type Pos = { x: number; y: number }
function savedPos(): Pos | null {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null')
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? v : null
  } catch {
    return null
  }
}

const asList = (s?: string | string[]) => (s === undefined ? [] : Array.isArray(s) ? s : [s])

/** Dims the page around the element(s) a step talks about; several selectors share one frame. */
function Spotlight({ selectors }: { selectors: string[] }) {
  const [rect, setRect] = useState<{
    left: number
    top: number
    right: number
    bottom: number
  } | null>(null)
  const key = selectors.join('|')
  useEffect(() => {
    setRect(null)
    if (!key) return
    let raf = 0
    let last = ''
    const poll = () => {
      const rects = key
        .split('|')
        .map((sel) => document.querySelector(sel)?.getBoundingClientRect())
        .filter((r): r is DOMRect => !!r && r.width > 0 && r.height > 0)
      // Clamp to the screen: a tall section is framed where it is visible, not off the bottom edge.
      const vh = window.innerHeight
      const r = rects.length
        ? {
            left: Math.min(...rects.map((x) => x.left)),
            top: Math.max(0, Math.min(...rects.map((x) => x.top))),
            right: Math.max(...rects.map((x) => x.right)),
            bottom: Math.min(vh, Math.max(...rects.map((x) => x.bottom))),
          }
        : null
      const k = r ? `${r.left},${r.top},${r.right},${r.bottom}` : ''
      if (k !== last) {
        last = k
        setRect(r && r.bottom > r.top ? r : null)
      }
      raf = requestAnimationFrame(poll)
    }
    const start = setTimeout(() => (raf = requestAnimationFrame(poll)), 350)
    return () => {
      clearTimeout(start)
      cancelAnimationFrame(raf)
    }
  }, [key])
  if (!rect) return null
  const pad = 10
  return createPortal(
    <div
      className="spotlight pointer-events-none fixed z-[70] rounded-[24px]"
      style={{
        left: rect.left - pad,
        top: rect.top - pad,
        width: rect.right - rect.left + pad * 2,
        height: rect.bottom - rect.top + pad * 2,
      }}
      data-testid="presenter-spotlight"
    />,
    document.body,
  )
}

/** The nearest ancestor that actually scrolls. */
function scrollerOf(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p
  }
  return null
}

/**
 * Frames an element in the part of its scroller that the presenter bar leaves free: centred when it
 * fits, its top edge at the top when it is taller. Nobody at an exhibition screen should have to scroll.
 */
export function frameInView(el: Element, smooth = true) {
  const sc = scrollerOf(el)
  if (!sc) return
  const sr = sc.getBoundingClientRect()
  let top = Math.max(0, sr.top) + 12
  let bottom = Math.min(window.innerHeight, sr.bottom) - 12
  const bar = document.querySelector('[data-testid=presenter-bar]')?.getBoundingClientRect()
  if (bar && bar.height > 0 && bar.right > sr.left && bar.left < sr.right) {
    if (bar.top + bar.height / 2 > window.innerHeight / 2) bottom = Math.min(bottom, bar.top - 16)
    else top = Math.max(top, bar.bottom + 16)
  }
  const r = el.getBoundingClientRect()
  const band = bottom - top
  if (band < 80) return
  const delta = r.height > band ? r.top - top : r.top + r.height / 2 - (top + band / 2)
  if (Math.abs(delta) < 4) return
  sc.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' })
}

/** Frames an element once it has rendered (the page may still be mounting). */
function scrollWhenReady(selector: string, isCurrent: () => boolean) {
  let tries = 0
  const attempt = () => {
    if (!isCurrent()) return
    const el = document.querySelector(selector)
    if (el && el.getBoundingClientRect().height > 0) {
      const reduced = useApp.getState().reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      frameInView(el, !reduced)
      // Pages settle (charts, maps, late sections): frame again once they have.
      setTimeout(() => isCurrent() && frameInView(el, !reduced), 1200)
    } else if (tries++ < 20) setTimeout(attempt, 150)
  }
  setTimeout(attempt, 250)
}

const scrollMainTop = () => document.getElementById('main')?.scrollTo({ top: 0 })

/** Shown between loops on an exhibition screen. */
function Interlude({ title, summary }: { title: string; summary: string }) {
  return createPortal(
    <div className="fade-up fixed inset-0 z-[90] flex flex-col items-center justify-center bg-se-navy px-8 text-center text-white" data-testid="kiosk-interlude">
      <div className="text-[clamp(2rem,4vw,3.6rem)] font-semibold leading-tight">{title}</div>
      <div className="mt-4 max-w-[48rem] text-[clamp(1.1rem,1.8vw,1.6rem)] text-white/75">{summary}</div>
    </div>,
    document.body,
  )
}

export function PresenterBar() {
  const { t, p, locale } = useT()
  const open = useApp((s) => s.presenterOpen)
  const setOpen = useApp((s) => s.setPresenterOpen)
  const kiosk = useApp((s) => s.kiosk)
  const [story, setStory] = useState<Story>(STORIES[0])
  const STORY = story.steps
  const [step, setStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [captions, setCaptions] = useState(!!kiosk)
  const [narrate, setNarrate] = useState(!!kiosk?.voice)
  const [spokenTo, setSpokenTo] = useState(0)
  const [spot, setSpot] = useState<string[]>([])
  const [interlude, setInterlude] = useState<{
    title: Bilingual
    summary: Bilingual
  }>()
  // Kiosk: someone has taken over by hand; the tour resumes after the idle time.
  const [visitor, setVisitor] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const lastInput = useRef(0)
  // Where the bar was dragged to (null: bottom centre), and whether it is folded down to its buttons.
  const [pos, setPos] = useState<Pos | null>(savedPos)
  const [mini, setMini] = useState(false)
  const barRef = useRef<HTMLDivElement>(null)
  // On by default: the presenter may be left running on a screen with nobody beside it.
  const [looping, setLooping] = useState(true)
  const speaking = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const interludeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stepToken = useRef(0)
  const loop = useRef(kiosk ? savedLoop() : 0)
  const errors = useRef(0)
  const playUntil = useRef<number | undefined>(undefined)

  useKioskScreen(!!kiosk)
  useEffect(() => {
    if (kiosk) setTourScale(kiosk.tourScale)
    else {
      const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
      const tour = Number(q.get('tour'))
      if (tour > 0) setTourScale(tour)
    }
  }, [kiosk])

  const enter = useCallback(
    (i: number, steps: Story['steps'] = STORY) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, i))
      clearStepTimers()
      stepToken.current++
      // Set before the step starts the clock, so the previous step's stop time cannot halt it.
      playUntil.current = steps[clamped].playUntilUtc ? toMs(steps[clamped].playUntilUtc!) : undefined
      setStep(clamped)
      scrollMainTop()
      steps[clamped].enter()
    },
    [STORY],
  )

  /** Start a story from its first step, clean: what an exhibition loop or a visitor's idle restart does. */
  const startStory = useCallback(
    (s: Story, l = useApp.getState().locale) => {
      const st = useApp.getState()
      clearStepTimers()
      clearTimeout(interludeTimer.current)
      st.resetSession()
      st.clearHistory()
      st.setLocale(l)
      st.setPresenterOpen(true)
      setStory(s)
      setInterlude(undefined)
      setVisitor(false)
      errors.current = 0
      enter(0, s.steps)
      setPlaying(true)
    },
    [enter],
  )

  /** A title card, then the next story starts on its own. */
  const showNext = useCallback(
    (next: Story, l = useApp.getState().locale) => {
      clearStepTimers()
      setPlaying(false)
      setStep(-1)
      useApp.getState().setLocale(l)
      setInterlude({ title: next.title, summary: next.summary })
      clearTimeout(interludeTimer.current)
      interludeTimer.current = setTimeout(() => startStory(next, l), 5000 * getTourScale())
    },
    [startStory],
  )

  /**
   * After the last step. Kiosk: the next story and language of the rotation. Otherwise, with the
   * loop on: the next story of the picker, in the current language, round and round.
   */
  const nextLoop = useCallback(() => {
    if (!kiosk) {
      const i = STORIES.findIndex((s) => s.id === story.id)
      showNext(STORIES[(i + 1) % STORIES.length])
      return
    }
    loop.current += 1
    saveLoop(loop.current)
    if (kiosk.reloadEvery && loop.current % kiosk.reloadEvery === 0) {
      window.location.reload()
      return
    }
    const plan = loopPlan(kiosk, loop.current)
    showNext(storyById(plan.storyId), plan.locale)
  }, [kiosk, story, showNext])

  // Kiosk: open straight into the loop, no click needed.
  useEffect(() => {
    if (!kiosk) return
    const plan = loopPlan(kiosk, loop.current)
    startStory(storyById(plan.storyId), plan.locale)
    // Run once on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Spotlight and scroll cues within the current step.
  useEffect(() => {
    setSpot([])
    if (step < 0 || !open) return
    const token = stepToken.current
    const isCurrent = () => stepToken.current === token
    const ids = cuesOf(STORY[step]).map((c) =>
      setTimeout(() => {
        if (!isCurrent()) return
        if (c.spotlight !== undefined || c.atMs === 0) setSpot(asList(c.spotlight))
        // A spotlight with no scroll of its own is framed too: what the narration talks about must be on screen.
        const target = c.scrollTo ?? asList(c.spotlight)[0]
        if (target) scrollWhenReady(target, isCurrent)
      }, c.atMs * getTourScale()),
    )
    return () => ids.forEach(clearTimeout)
  }, [step, STORY, open])

  useEffect(() => {
    setSpokenTo(0)
    if (!narrate || step < 0) return
    const text = narrationOf(STORY[step])[locale]
    speaking.current = true
    void speak(text, locale, (i) => setSpokenTo(i)).then(() => {
      speaking.current = false
      setSpokenTo(0)
    })
    return () => {
      stopSpeaking()
      speaking.current = false
    }
  }, [narrate, step, locale, STORY])

  // A step that replays the clock stops it at its own moment.
  useEffect(
    () =>
      useApp.subscribe((st) => {
        const until = playUntil.current
        if (until !== undefined && st.clockPlaying && st.clockMs >= until) {
          st.setClockPlaying(false)
          st.setClock(until)
        }
      }),
    [],
  )

  // While presenting, pages can scroll their last section clear of the bar.
  useEffect(() => {
    if (!open) return
    document.documentElement.dataset.presenting = 'true'
    return () => {
      delete document.documentElement.dataset.presenting
    }
  }, [open])

  // Autoplay. A step that waits on `ready` or on the narration is still moved on after twice its
  // duration: an unattended screen must never stall on one step.
  useEffect(() => {
    clearTimeout(timer.current)
    if (!playing || step < 0) return
    const s = STORY[step]
    const started = Date.now()
    const duration = s.durationMs * getTourScale()
    const tick = () => {
      const elapsed = Date.now() - started
      const done = elapsed >= duration && !speaking.current && (!s.ready || s.ready())
      if (done || elapsed >= duration * 2 + 4000) {
        if (step < STORY.length - 1) enter(step + 1)
        else if (kiosk || looping) nextLoop()
        else setPlaying(false)
        return
      }
      timer.current = setTimeout(tick, 400)
    }
    timer.current = setTimeout(tick, 400)
    return () => clearTimeout(timer.current)
  }, [playing, step, enter, STORY, kiosk, looping, nextLoop])

  /** Kiosk: a person steers by hand. Autoplay stops until they press play or leave it alone for the idle time. */
  const takeOver = useCallback(() => {
    if (!kiosk) return
    lastInput.current = Date.now()
    setNow(Date.now())
    clearStepTimers()
    setPlaying(false)
    setVisitor(true)
  }, [kiosk])

  const resume = useRef<() => void>(() => undefined)
  resume.current = () => {
    setVisitor(false)
    if (step >= 0) {
      enter(step)
      setPlaying(true)
    } else if (kiosk && !interlude) {
      const plan = loopPlan(kiosk, loop.current)
      startStory(storyById(plan.storyId), plan.locale)
    }
  }

  // Kiosk: a touch on the page (not on the bar's own buttons) takes over; idle time hands back to the tour.
  useEffect(() => {
    if (!kiosk) return
    const onInput = (e: Event) => {
      lastInput.current = Date.now()
      const inBar = (e.target as Element | null)?.closest?.('[data-presenter-ui]')
      if (!inBar) takeOver()
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, onInput, { capture: true, passive: true }))
    return () => events.forEach((e) => window.removeEventListener(e, onInput, { capture: true }))
  }, [kiosk, takeOver])
  useEffect(() => {
    if (!kiosk || !visitor) return
    const idle = setInterval(() => {
      setNow(Date.now())
      if (Date.now() - lastInput.current >= kiosk.idleMs) resume.current()
    }, 1000)
    return () => clearInterval(idle)
  }, [kiosk, visitor])

  /** Step by hand: in kiosk mode this also pauses the tour until it is idle again. */
  const goTo = (i: number) => {
    takeOver()
    enter(i)
  }

  // Keep a dragged bar on screen when the window or the bar changes size.
  const clampPos = useCallback((p: Pos): Pos => {
    const el = barRef.current
    const w = el?.offsetWidth ?? 320
    const h = el?.offsetHeight ?? 90
    return {
      x: Math.min(Math.max(8, p.x), Math.max(8, window.innerWidth - w - 8)),
      y: Math.min(Math.max(8, p.y), Math.max(8, window.innerHeight - h - 8)),
    }
  }, [])
  useEffect(() => {
    if (!pos) return
    const fit = () =>
      setPos((p) => {
        if (!p) return p
        const c = clampPos(p)
        return c.x === p.x && c.y === p.y ? p : c
      })
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [pos, clampPos, mini, step, open])
  useEffect(() => {
    try {
      if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos))
      else localStorage.removeItem(POS_KEY)
    } catch {
      /* storage unavailable */
    }
  }, [pos])
  const startDrag = (e: React.PointerEvent) => {
    const el = barRef.current
    if (!el) return
    e.preventDefault()
    const r = el.getBoundingClientRect()
    const dx = e.clientX - r.left
    const dy = e.clientY - r.top
    const move = (ev: PointerEvent) => setPos(clampPos({ x: ev.clientX - dx, y: ev.clientY - dy }))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // Kiosk: an error moves on to the next step; repeated errors reload the page.
  const advance = useRef<() => void>(() => undefined)
  advance.current = () => {
    if (step < 0) return
    if (step < STORY.length - 1) enter(step + 1)
    else nextLoop()
  }
  useEffect(() => {
    if (!kiosk) return
    const onError = (e: ErrorEvent | PromiseRejectionEvent) => {
      // Chrome reports a benign ResizeObserver notice as an error; it is not a fault.
      const message = 'message' in e ? e.message : String(e.reason)
      if (/ResizeObserver/i.test(message)) return
      errors.current += 1
      if (errors.current >= 3) window.location.reload()
      else advance.current()
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onError)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onError)
    }
  }, [kiosk])

  // Closing the presenter stops it (not the first render, when it has not opened yet).
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      clearStepTimers()
      clearTimeout(interludeTimer.current)
      setInterlude(undefined)
      stopSpeaking()
      setPlaying(false)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') enter(step + (locale === 'ar' && e.key === 'ArrowRight' ? -1 : 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') enter(step + (locale === 'ar' && e.key === 'ArrowLeft' ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, step, enter, locale, kiosk])

  if (interlude) return <Interlude title={p(interlude.title)} summary={p(interlude.summary)} />
  if (!open) return null
  const resumeIn = kiosk && visitor ? Math.min(Math.round(kiosk.idleMs / 1000), Math.max(0, Math.ceil((kiosk.idleMs - (now - lastInput.current)) / 1000))) : 0

  const cur = step >= 0 ? STORY[step] : undefined
  const narration = cur ? p(narrationOf(cur)) : p(story.summary)
  const Prev = locale === 'ar' ? ChevronRight : ChevronLeft
  const Next = locale === 'ar' ? ChevronLeft : ChevronRight
  const big = captions && !!cur && !mini
  const iconBtn = 'flex h-9 w-9 items-center justify-center rounded-full'
  return (
    <>
      {cur && <Spotlight selectors={spot} />}
      <div
        ref={barRef}
        className={`no-print fixed z-[72] ${pos ? '' : 'bottom-5 left-1/2 -translate-x-1/2'} ${mini ? 'w-auto' : big ? 'w-[min(78rem,calc(100vw-2rem))]' : 'w-[min(64rem,calc(100vw-2rem))]'}`}
        style={pos ? { left: pos.x, top: pos.y } : undefined}
        data-presenter-ui
        data-testid="presenter-bar"
      >
        {kiosk && visitor && (
          <div className="mb-2 flex justify-center">
            <div className="rounded-full bg-se-navy px-4 py-1.5 text-[0.85rem] text-white shadow-xl" data-testid="kiosk-paused">
              <Hand size={14} className="me-2 inline" />
              {locale === 'ar' ? `تحكم يدوي. تستأنف الجولة بعد ${resumeIn} ثانية دون لمس.` : `Manual control. The tour resumes after ${resumeIn} s without a touch.`}
            </div>
          </div>
        )}
        {step < 0 && !kiosk && (
          <div className="mb-2 grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="story-picker">
            {STORIES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStory(s)}
                aria-pressed={story.id === s.id}
                className={`rounded-2xl border px-4 py-3 text-start shadow-xl transition-colors ${story.id === s.id ? 'border-se-green bg-se-navy text-white' : 'border-white/20 bg-se-navy/85 text-white/80 hover:bg-se-navy'}`}
                data-testid={`story-${s.id}`}
              >
                <div className="text-[0.95rem] font-semibold">{p(s.title)}</div>
                <div className="mt-0.5 line-clamp-2 text-[0.76rem] text-white/65">{p(s.summary)}</div>
                <div className="num mt-1 text-[0.7rem] text-se-green">
                  {s.steps.length} {locale === 'ar' ? 'خطوات' : 'steps'}
                </div>
              </button>
            ))}
          </div>
        )}
        <div className={`flex items-center rounded-3xl bg-se-navy text-white shadow-2xl ${mini ? 'gap-2 px-2 py-2' : 'gap-4 py-3.5 pe-5 ps-2'}`}>
          <button
            type="button"
            className="flex h-10 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-white/50 hover:text-white active:cursor-grabbing"
            onPointerDown={startDrag}
            onDoubleClick={() => setPos(null)}
            aria-label={locale === 'ar' ? 'اسحب لتحريك الشريط' : 'Drag to move the bar'}
            title={locale === 'ar' ? 'اسحب لتحريك الشريط، انقر مرتين لإعادته' : 'Drag to move the bar; double-click to put it back'}
            data-testid="presenter-drag"
          >
            <GripVertical size={18} />
          </button>
          {
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40"
                onClick={() => goTo(step - 1)}
                disabled={step <= 0}
                aria-label={t('previous')}
                data-testid="presenter-prev"
              >
                <Prev size={20} />
              </button>
              <button
                type="button"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-se-green text-se-navy hover:brightness-105"
                onClick={() => {
                  if (kiosk) {
                    if (playing) takeOver()
                    else resume.current()
                    return
                  }
                  if (step < 0) enter(0)
                  setPlaying((pl) => !pl)
                }}
                aria-label={playing ? t('pause') : t('start')}
                data-testid="presenter-play"
              >
                {playing ? <Pause size={20} /> : <Play size={20} />}
              </button>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40"
                onClick={() => goTo(step + 1)}
                disabled={step >= STORY.length - 1}
                aria-label={t('next')}
                data-testid="presenter-next"
              >
                <Next size={20} />
              </button>
            </div>
          }
          {!mini && (
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[0.72rem] text-white/60">
                <span className="num">{step >= 0 ? `${step + 1} / ${STORY.length}` : `0 / ${STORY.length}`}</span>
                <div className="flex gap-1" dir="ltr">
                  {STORY.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => goTo(i)}
                      className="h-1.5 rounded-full transition-all"
                      style={{
                        width: i === step ? 22 : 10,
                        background: i <= step ? '#1FBC8E' : 'rgba(255,255,255,0.25)',
                      }}
                      aria-label={`step ${i + 1}`}
                    />
                  ))}
                </div>
                {kiosk && <span className="ms-auto truncate">{p(story.title)}</span>}
              </div>
              <div className={`mt-0.5 truncate font-semibold ${big ? 'text-[clamp(1.05rem,1.3vw,1.3rem)]' : 'text-[1.05rem]'}`} data-testid="presenter-title">
                {cur ? p(cur.title) : t('presenter')}
              </div>
              {big ? (
                <p key={narration} className="fade-up mt-1 text-[clamp(1.05rem,1.45vw,1.45rem)] font-medium leading-snug" data-testid="presenter-caption">
                  {narrate && spokenTo > 0 ? (
                    <>
                      <span>{narration.slice(0, spokenTo)}</span>
                      <span className="text-white/55">{narration.slice(spokenTo)}</span>
                    </>
                  ) : (
                    narration
                  )}
                </p>
              ) : (
                <div className="line-clamp-2 text-[0.82rem] leading-snug text-white/80">{narration}</div>
              )}
            </div>
          )}
          {
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                className={`${iconBtn} text-[0.8rem] font-semibold hover:bg-white/10`}
                onClick={() => useApp.getState().setLocale(locale === 'ar' ? 'en' : 'ar')}
                aria-label={locale === 'ar' ? 'English' : 'العربية'}
                title={locale === 'ar' ? 'English' : 'العربية'}
                data-testid="presenter-lang"
              >
                {locale === 'ar' ? 'EN' : <Languages size={17} />}
              </button>
              <button
                type="button"
                className={`flex h-9 w-9 items-center justify-center rounded-full ${captions ? 'bg-white/20' : 'hover:bg-white/10'}`}
                onClick={() => setCaptions(!captions)}
                aria-pressed={captions}
                aria-label={locale === 'ar' ? 'الترجمة النصية' : 'Captions'}
                title={locale === 'ar' ? 'الترجمة النصية' : 'Captions'}
                data-testid="presenter-captions"
              >
                <Captions size={17} />
              </button>
              {canSpeak() && (
                <button
                  type="button"
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${narrate ? 'bg-white/20' : 'hover:bg-white/10'}`}
                  onClick={() => setNarrate(!narrate)}
                  aria-pressed={narrate}
                  aria-label={locale === 'ar' ? 'السرد الصوتي' : 'Narration'}
                  title={locale === 'ar' ? 'السرد الصوتي' : 'Narration'}
                  data-testid="presenter-narrate"
                >
                  {narrate ? <Volume2 size={17} /> : <VolumeX size={17} />}
                </button>
              )}
              {!kiosk && (
                <button
                  type="button"
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${looping ? 'bg-white/20' : 'hover:bg-white/10'}`}
                  onClick={() => setLooping(!looping)}
                  aria-pressed={looping}
                  aria-label={locale === 'ar' ? 'تكرار القصص تلقائياً' : 'Loop the stories'}
                  title={locale === 'ar' ? 'تكرار القصص تلقائياً' : 'Loop the stories'}
                  data-testid="presenter-loop"
                >
                  <Repeat size={17} />
                </button>
              )}
              <button
                type="button"
                className={`${iconBtn} hover:bg-white/10`}
                onClick={() => setMini(!mini)}
                aria-pressed={mini}
                aria-label={mini ? (locale === 'ar' ? 'توسيع الشريط' : 'Expand the bar') : locale === 'ar' ? 'تصغير الشريط' : 'Shrink the bar'}
                title={mini ? (locale === 'ar' ? 'توسيع الشريط' : 'Expand the bar') : locale === 'ar' ? 'تصغير الشريط' : 'Shrink the bar'}
                data-testid="presenter-mini"
              >
                {mini ? <Maximize2 size={17} /> : <Minimize2 size={17} />}
              </button>
              {!kiosk && (
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
                  onClick={() => {
                    clearStepTimers()
                    setPlaying(false)
                    setStep(-1)
                    const s = useApp.getState()
                    s.resetSession()
                    s.setClock(toMs(SNAPSHOT.defaultClockUtc))
                  }}
                  aria-label={t('reset')}
                  title={t('reset')}
                  data-testid="presenter-reset"
                >
                  <RotateCcw size={17} />
                </button>
              )}
              {!kiosk && (
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
                  onClick={() => {
                    setPlaying(false)
                    setOpen(false)
                  }}
                  aria-label={t('collapse')}
                >
                  <X size={17} />
                </button>
              )}
            </div>
          }
        </div>
      </div>
    </>
  )
}
