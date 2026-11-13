import { Background, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { AlertTriangle, Bot, CheckCircle2, ClipboardCheck, FileText, Gauge, Maximize2, Network, Play, ShieldCheck, Square, Users, Workflow, X } from 'lucide-react'
import { memo, useMemo } from 'react'
import { SNAPSHOT } from '../../data/snapshot'
import type { AgentRun, AgentStepId, StepRun } from '../../domain/types'
import { STEP_DEPS, STEP_ORDER, STEP_TOOL, stepLabel } from '../../services/orchestrator'
import { cancelInvestigation, go, startInvestigation } from '../../app/controllers'
import { useT } from '../../app/i18n'
import { activeRun, useApp } from '../../app/store'
import { KeyValueList, STEP_STATE_STYLE, StepStateChip } from '../shared/ui'

const ICON: Record<AgentStepId, typeof Bot> = {
  orchestrator: Workflow,
  topology: Network,
  diagnostics: Gauge,
  customer: Users,
  planning: ClipboardCheck,
  validation: ShieldCheck,
  briefing: FileText,
}

const SHORT: Record<AgentStepId, { en: string; ar: string }> = {
  orchestrator: { en: 'Orchestrator', ar: 'المنسق' },
  topology: { en: 'Topology', ar: 'الطوبولوجيا' },
  diagnostics: { en: 'Diagnostics', ar: 'التشخيص' },
  customer: { en: 'Customers', ar: 'العملاء' },
  planning: { en: 'Planning', ar: 'التخطيط' },
  validation: { en: 'Validation', ar: 'التحقق' },
  briefing: { en: 'Briefing', ar: 'الإحاطة' },
}

type StepNodeData = { step: StepRun; label: string; tool: string; compact: boolean; rtl: boolean; selected: boolean; durationMs?: number }

const StepNode = memo(function StepNode({ data }: NodeProps<Node<StepNodeData>>) {
  const { step, label, tool, compact, rtl, selected, durationMs } = data
  const st = STEP_STATE_STYLE[step.state]
  const Icon = ICON[step.id]
  const live = useApp((s) => s.liveSteps.includes(step.id))
  return (
    <div
      className={`relative overflow-hidden rounded-xl border-2 bg-white text-start shadow-sm transition-colors ${live ? 'agent-live' : ''}`}
      data-live={live || undefined}
      style={{ borderColor: selected ? '#001F5E' : step.state === 'queued' ? '#E6E9EF' : st.fg, width: compact ? 138 : 210, padding: compact ? '6px 8px' : '10px 12px' }}
      data-testid={`agent-node-${step.id}`}
      data-state={step.state}
    >
      <Handle type="target" position={compact ? Position.Top : rtl ? Position.Right : Position.Left} />
      <div className="flex items-center gap-1.5">
        <span className="flex shrink-0 items-center justify-center rounded-md" style={{ background: st.bg, color: st.fg, width: compact ? 20 : 28, height: compact ? 20 : 28 }}>
          {step.state === 'completed' ? <CheckCircle2 size={compact ? 13 : 16} /> : step.state === 'failed' ? <AlertTriangle size={compact ? 13 : 16} /> : <Icon size={compact ? 13 : 16} />}
        </span>
        <span className="truncate font-semibold text-se-navy" style={{ fontSize: compact ? 12.5 : 14 }}>
          {label}
        </span>
      </div>
      {!compact && (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <code className="truncate text-[10.5px] text-muted" dir="ltr">
            {tool}
          </code>
          <span className="num text-[10.5px] text-muted">{durationMs !== undefined ? `${(durationMs / 1000).toFixed(1)}s` : ''}</span>
        </div>
      )}
      {(step.state === 'running' || live) && <div className="running-bar absolute inset-x-0 bottom-0 h-1" />}
      <Handle type="source" position={compact ? Position.Bottom : rtl ? Position.Left : Position.Right} />
    </div>
  )
})

const nodeTypes = { step: StepNode }

function layout(compact: boolean, rtl: boolean): Record<AgentStepId, { x: number; y: number }> {
  if (compact) {
    const cx = 150
    return {
      orchestrator: { x: cx, y: 0 },
      topology: { x: cx - 146, y: 62 },
      diagnostics: { x: cx, y: 62 },
      customer: { x: cx + 146, y: 62 },
      planning: { x: cx, y: 124 },
      validation: { x: cx, y: 186 },
      briefing: { x: cx, y: 248 },
    }
  }
  const col = (i: number) => (rtl ? (4 - i) * 260 : i * 260)
  return {
    orchestrator: { x: col(0), y: 120 },
    topology: { x: col(1), y: 0 },
    diagnostics: { x: col(1), y: 120 },
    customer: { x: col(1), y: 240 },
    planning: { x: col(2), y: 120 },
    validation: { x: col(3), y: 120 },
    briefing: { x: col(4), y: 120 },
  }
}

function emptySteps(): StepRun[] {
  return STEP_ORDER.map((id) => ({ id, state: 'queued', dependsOn: STEP_DEPS[id], attempts: 0, toolCalls: [], assumptions: [] }))
}

function AgentGraph({ run, compact }: { run?: AgentRun; compact: boolean }) {
  const { p, locale } = useT()
  const selected = useApp((s) => s.selectedStep)
  const selectStep = useApp((s) => s.selectStep)
  const steps = run?.steps ?? emptySteps()
  const pos = layout(compact, locale === 'ar')
  const nodes: Node<StepNodeData>[] = steps.map((s) => ({
    id: s.id,
    type: 'step',
    position: pos[s.id],
    data: {
      step: s,
      label: p(compact ? SHORT[s.id] : stepLabel(s.id)),
      tool: STEP_TOOL[s.id],
      compact,
      rtl: locale === 'ar',
      selected: selected === s.id,
      durationMs: s.startedAtMs && s.finishedAtMs ? s.finishedAtMs - s.startedAtMs : undefined,
    },
    draggable: false,
    selectable: true,
  }))
  const edges: Edge[] = steps.flatMap((s) =>
    s.dependsOn.map((d) => {
      const src = steps.find((x) => x.id === d)!
      const active = s.state === 'running'
      const done = src.state === 'completed'
      return {
        id: `${d}-${s.id}`,
        source: d,
        target: s.id,
        animated: active,
        style: { stroke: s.state === 'failed' || src.state === 'failed' ? '#D92D20' : done ? '#0066CC' : '#C9D3E3', strokeWidth: done ? 2 : 1.5 },
      }
    }),
  )
  return (
    <ReactFlow
      key={`${compact}-${locale}`}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: compact ? 0.08 : 0.15 }}
      nodesDraggable={false}
      nodesConnectable={false}
      panOnDrag={!compact}
      zoomOnScroll={!compact}
      zoomOnPinch={!compact}
      zoomOnDoubleClick={false}
      preventScrolling={!compact}
      onNodeClick={(_, n) => selectStep(n.id as AgentStepId)}
    >
      <Background gap={18} size={1} color="#E6E9EF" />
    </ReactFlow>
  )
}

function RunHeader({ run }: { run?: AgentRun }) {
  const { t, locale } = useT()
  const setExpanded = useApp((s) => s.setAgentExpanded)
  const expanded = useApp((s) => s.agentExpanded)
  const runState = run?.state
  const done = run?.steps.filter((s) => s.state === 'completed').length ?? 0
  return (
    <div className="flex items-center gap-2">
      <div className="me-auto min-w-0">
        <div className="flex items-center gap-2">
          <Bot size={18} className="text-se-blue" />
          <h2 className="truncate text-[1.02rem] font-semibold">{t('opsTeam')}</h2>
        </div>
        <div className="num truncate text-[0.72rem] text-muted" data-testid="run-meta">
          {run ? `${run.id} · ${done}/7 · ${run.scope.incidentId}` : locale === 'ar' ? 'جاهز' : 'Ready'}
          {runState && <span className="ms-1">· {STEP_STATE_STYLE[runState][locale]}</span>}
        </div>
      </div>
      {run?.state === 'running' ? (
        <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-[0.8rem]" onClick={cancelInvestigation} data-testid="cancel-run">
          <Square size={13} /> {t('cancel')}
        </button>
      ) : (
        <button type="button" className="btn btn-primary !px-3 !py-1.5 !text-[0.8rem]" onClick={() => startInvestigation()} data-testid="run-investigation">
          <Play size={13} /> {run ? (locale === 'ar' ? 'إعادة التشغيل' : 'Re-run') : t('runInvestigation')}
        </button>
      )}
      {!expanded && (
        <button type="button" className="btn btn-ghost !px-2.5 !py-1.5" onClick={() => setExpanded(true)} aria-label={t('expand')} title={t('expand')} data-testid="expand-agents">
          <Maximize2 size={14} />
        </button>
      )}
    </div>
  )
}

function RunBanner({ run }: { run?: AgentRun }) {
  const { t, p } = useT()
  if (!run) return null
  if (run.state === 'stale')
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl bg-sev-amber-soft px-3 py-2 text-[0.8rem] text-[#7a4d00]" data-testid="stale-banner">
        <span>{t('staleNotice')}</span>
        <button type="button" className="font-semibold underline" onClick={() => startInvestigation()}>
          {t('rerun')}
        </button>
      </div>
    )
  if (run.recommendation && run.state === 'completed')
    return (
      <div className="fade-up rounded-xl bg-[#E3F7F0] px-3 py-2 text-[0.82rem] text-[#0B5E47]" data-testid="recommendation-ready">
        <div className="font-semibold">{p(run.recommendation.headline)}</div>
        <div className="mt-1 flex gap-3 text-[0.78rem]">
          <button type="button" className="font-semibold underline" onClick={() => go('/planning')}>
            {t('navPlanning')}
          </button>
          <button type="button" className="font-semibold underline" onClick={() => go('/briefs')}>
            {t('navBriefs')}
          </button>
        </div>
      </div>
    )
  if (run.events.some((e) => e.type === 'recommendation.withheld'))
    return (
      <div className="rounded-xl bg-sev-red-soft px-3 py-2 text-[0.82rem] text-sev-red" data-testid="recommendation-withheld">
        <div className="font-semibold">{t('recommendationWithheld')}</div>
        <div>{p(run.events.find((e) => e.type === 'step.failed')?.message ?? run.events.find((e) => e.type === 'recommendation.withheld')!.message)}</div>
      </div>
    )
  return null
}

function StepDetail({ run, stepId, full }: { run?: AgentRun; stepId?: AgentStepId; full?: boolean }) {
  const { t, p, locale } = useT()
  const step = run?.steps.find((s) => s.id === stepId) ?? run?.steps.slice().reverse().find((s) => s.state === 'running' || s.state === 'completed' || s.state === 'failed')
  if (!run || !step) return <p className="text-[0.82rem] text-muted">{t('noRun')}</p>
  const call = step.toolCalls.at(-1)
  return (
    <div className="space-y-3 text-[0.85rem]" data-testid="step-detail">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-semibold">{p(stepLabel(step.id))}</div>
          <code className="text-[0.72rem] text-muted" dir="ltr">
            {STEP_TOOL[step.id]}()
          </code>
        </div>
        <StepStateChip state={step.state} />
      </div>
      {step.summary && <p className="leading-relaxed">{p(step.summary)}</p>}
      {step.error && <p className="rounded-lg bg-sev-red-soft px-3 py-2 text-sev-red">{p(step.error)}</p>}
      {step.note && <p className="text-muted">{p(step.note)}</p>}
      {call && call.findings.length > 0 && (
        <div>
          <div className="eyebrow mb-1">{t('findings')}</div>
          <KeyValueList items={full ? call.findings : call.findings.slice(0, 4)} compact />
        </div>
      )}
      {full && call && call.inputs.length > 0 && (
        <div>
          <div className="eyebrow mb-1">{t('inputs')}</div>
          <KeyValueList items={call.inputs} compact />
        </div>
      )}
      {full && step.assumptions.length > 0 && (
        <div>
          <div className="eyebrow mb-1">{t('assumptions')}</div>
          <ul className="list-disc space-y-0.5 ps-5 text-muted">
            {step.assumptions.map((a, i) => (
              <li key={i}>{p(a)}</li>
            ))}
          </ul>
        </div>
      )}
      {full && call && call.evidenceRefs.length > 0 && (
        <div>
          <div className="eyebrow mb-1">{t('evidence')}</div>
          <div className="flex flex-wrap gap-1">
            {call.evidenceRefs.slice(0, 10).map((e) => (
              <code key={e} className="rounded bg-se-surface px-1.5 py-0.5 text-[0.7rem]" dir="ltr">
                {e}
              </code>
            ))}
          </div>
        </div>
      )}
      {full && step.toolCalls.length > 0 && (
        <div className="text-[0.75rem] text-muted">
          {step.toolCalls.map((c, i) => (
            <div key={i} className="num">
              {locale === 'ar' ? 'محاولة' : 'attempt'} {c.attempt}: {c.error ? p(c.error) : 'ok'} · {c.finishedAtMs ? ((c.finishedAtMs - c.startedAtMs) / 1000).toFixed(1) : '…'}s
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function EventStream({ run, limit }: { run?: AgentRun; limit?: number }) {
  const { p } = useT()
  if (!run) return null
  const evs = run.events.slice().reverse().slice(0, limit)
  const color = (type: string) => (type.includes('failed') || type.includes('withheld') ? '#D92D20' : type.includes('ready') || type === 'run.completed' ? '#0E8A66' : type.includes('stale') || type.includes('retry') || type.includes('cancel') || type.includes('blocked') ? '#9A6200' : '#5B6B8C')
  return (
    <ol className="space-y-1 text-[0.75rem]" data-testid="event-stream">
      {evs.map((e, i) => (
        <li key={i} className="flex gap-2">
          <span className="num w-12 shrink-0 text-muted">+{((e.atMs - run.startedAtMs) / 1000).toFixed(1)}s</span>
          <code className="w-36 shrink-0 truncate" style={{ color: color(e.type) }} dir="ltr">
            {e.type}
          </code>
          <span className="truncate">{p(e.message)}</span>
        </li>
      ))}
    </ol>
  )
}

export function AgentDock({ fill }: { fill?: boolean }) {
  const run = useApp(activeRun)
  const selected = useApp((s) => s.selectedStep)
  return (
    <section className={`flex flex-col gap-2 border-b border-se-line p-4 ${fill ? 'min-h-0 flex-1' : 'h-[46%] shrink-0'}`} data-testid="agent-dock">
      <RunHeader run={run} />
      <div className="relative min-h-[11rem] flex-1 rounded-xl border border-se-line bg-se-surface/60">
        <AgentGraph run={run} compact />
      </div>
      <RunBanner run={run} />
      <div className="scroll-thin max-h-[9.5rem] overflow-y-auto">
        <StepDetail run={run} stepId={selected} />
      </div>
    </section>
  )
}

export function AgentExpanded() {
  const { t, p, locale } = useT()
  const run = useApp(activeRun)
  const selected = useApp((s) => s.selectedStep)
  const setExpanded = useApp((s) => s.setAgentExpanded)
  const failure = useApp((s) => s.failure)
  const setFailure = useApp((s) => s.setFailure)
  const scopeLine = useMemo(() => {
    if (!run) return ''
    const ss = SNAPSHOT.substations.find((s) => s.id === run.scope.substationId)
    return `${ss ? p(ss.name) : ''} · ${run.scope.incidentId} · SAR ${run.scope.budgetSarM}M · ${run.scope.windowHours} h · +${run.scope.demandGrowthPct}%`
  }, [run, p])
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-se-surface/95 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" data-testid="agents-expanded">
      <div className="card flex min-h-0 flex-1 flex-col p-5">
        <div className="mb-3 flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <RunHeader run={run} />
            <div className="num mt-1 text-[0.8rem] text-muted">{scopeLine}</div>
          </div>
          <label className="flex items-center gap-2 text-[0.8rem] text-muted">
            {t('injectFailure')}
            <select
              className="rounded-lg border border-se-line bg-white px-2 py-1 text-ink"
              value={failure ? `${failure.stepId}:${failure.mode}` : ''}
              onChange={(e) => {
                const v = e.target.value
                if (!v) return setFailure(undefined)
                const [stepId, mode] = v.split(':') as [AgentStepId, 'transient' | 'permanent']
                setFailure({ stepId, mode })
              }}
              data-testid="failure-select"
            >
              <option value="">{t('none')}</option>
              {(['topology', 'diagnostics', 'customer', 'planning'] as AgentStepId[]).flatMap((s) =>
                (['transient', 'permanent'] as const).map((m) => (
                  <option key={`${s}:${m}`} value={`${s}:${m}`}>
                    {p(stepLabel(s))} · {t(m)}
                  </option>
                )),
              )}
            </select>
          </label>
          <button type="button" className="btn btn-ghost" onClick={() => setExpanded(false)} data-testid="close-agents">
            <X size={16} /> {t('collapse')}
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_26rem] gap-5">
          <div className="flex min-h-0 flex-col gap-3">
            <div className="relative min-h-0 flex-1 rounded-xl border border-se-line bg-se-surface/60">
              <AgentGraph run={run} compact={false} />
            </div>
            <RunBanner run={run} />
            <div className="scroll-thin h-44 overflow-y-auto rounded-xl border border-se-line p-3">
              <div className="eyebrow mb-2">{t('events')}</div>
              <EventStream run={run} />
            </div>
          </div>
          <div className="scroll-thin min-h-0 overflow-y-auto rounded-xl border border-se-line p-4" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            <StepDetail run={run} stepId={selected} full />
            {run?.recommendation && (
              <div className="mt-4 border-t border-se-line pt-3 text-[0.82rem]">
                <div className="eyebrow mb-1">{t('recommendation')}</div>
                <div className="font-semibold">{p(run.recommendation.headline)}</div>
                <div className="mt-1 text-muted">{p(run.recommendation.narrative)}</div>
                {run.recommendation.unresolved.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 ps-5 text-[#7a4d00]">
                    {run.recommendation.unresolved.map((u, i) => (
                      <li key={i}>{p(u)}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
