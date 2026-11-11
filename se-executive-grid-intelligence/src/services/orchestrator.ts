import type { AgentRun, AgentStepId, AgentStepRun, ToolCallRecord } from '../domain/types'
import type { OperationalSnapshot } from '../domain/types'
import {
  assessSubstationCondition,
  buildExecutiveBrief,
  calculateCustomerImpact,
  evaluateRestorationOptions,
  getIncidentContext,
  traceAffectedNetwork,
  validateRecommendation,
  type ToolContext,
} from './tools'

let runSeq = 0

function toolRecord(
  tool: string,
  inputs: Record<string, unknown>,
  outputs: Record<string, unknown>,
  start: number,
): ToolCallRecord {
  return {
    tool,
    inputs,
    outputs,
    durationMs: Date.now() - start,
    evidenceRefs: [`snap:${inputs.snapshotAt ?? 'current'}`],
  }
}

function baseSteps(): AgentStepRun[] {
  const ids: AgentStepId[] = [
    'orchestrator',
    'topology',
    'diagnostics',
    'customer',
    'planning',
    'validation',
    'briefing',
  ]
  return ids.map((id) => ({ id, state: 'queued', toolCalls: [] }))
}

export async function runAgentPipeline(
  snapshot: OperationalSnapshot,
  question: string,
  ctx: Omit<ToolContext, 'snapshot'>,
  onEvent: (type: string, payload?: Record<string, unknown>) => void,
  signal?: AbortSignal,
): Promise<AgentRun> {
  const runId = `run-${++runSeq}-${Date.now()}`
  const toolCtx: ToolContext = { snapshot, ...ctx }
  const steps = baseSteps()
  const run: AgentRun = {
    id: runId,
    question,
    scope: {
      regionId: ctx.regionId,
      substationId: ctx.substationId,
      incidentId: ctx.incidentId,
      budgetSarM: ctx.budgetSarM,
      snapshotAtUtc: ctx.clockUtc,
    },
    state: 'running',
    steps,
    events: [],
  }

  const emit = (type: string, payload?: Record<string, unknown>) => {
    run.events.push({ type, at: new Date().toISOString(), payload })
    onEvent(type, payload)
  }

  emit('run.started', { runId })

  const step = (id: AgentStepId) => steps.find((s) => s.id === id)!

  const runStep = async (
    id: AgentStepId,
    work: () => Promise<void>,
    deps: AgentStepId[] = [],
  ) => {
    if (signal?.aborted) throw new Error('cancelled')
    for (const d of deps) {
      if (step(d).state !== 'completed') {
        step(id).state = 'failed'
        step(id).error = `dependency ${d} incomplete`
        emit('step.failed', { step: id })
        throw new Error(step(id).error)
      }
    }
    step(id).state = 'running'
    step(id).startedAt = new Date().toISOString()
    emit('step.started', { step: id })
    try {
      await work()
      step(id).state = 'completed'
      step(id).completedAt = new Date().toISOString()
      emit('tool.completed', { step: id })
    } catch (e) {
      step(id).state = 'failed'
      step(id).error = e instanceof Error ? e.message : 'error'
      emit('step.failed', { step: id })
      throw e
    }
  }

  await runStep('orchestrator', async () => {
    const t0 = Date.now()
    const out = getIncidentContext(toolCtx)
    step('orchestrator').toolCalls.push(
      toolRecord('getIncidentContext', { clock: ctx.clockUtc }, out as unknown as Record<string, unknown>, t0),
    )
    step('orchestrator').summaryEn = `Scope: ${out.incident?.titleEn ?? 'national'}`
    step('orchestrator').summaryAr = `النطاق: ${out.incident?.titleAr ?? 'وطني'}`
  })

  await Promise.all([
    runStep('topology', async () => {
      const t0 = Date.now()
      const out = traceAffectedNetwork(toolCtx)
      step('topology').toolCalls.push(
        toolRecord('traceAffectedNetwork', { incidentId: ctx.incidentId }, out as unknown as Record<string, unknown>, t0),
      )
      step('topology').summaryEn = `${out.feeders.length} feeders, ties: ${out.ties.join(',') || 'none'}`
      step('topology').summaryAr = `${out.feeders.length} مغذيات`
    }, ['orchestrator']),
    runStep('diagnostics', async () => {
      const t0 = Date.now()
      const out = assessSubstationCondition(toolCtx)
      step('diagnostics').toolCalls.push(
        toolRecord('assessSubstationCondition', { substationId: ctx.substationId }, out as unknown as Record<string, unknown>, t0),
      )
      step('diagnostics').summaryEn = `${out.alarms.length} transformer alarm(s)`
      step('diagnostics').summaryAr = `تنبيهات محول: ${out.alarms.length}`
    }, ['orchestrator']),
    runStep('customer', async () => {
      const t0 = Date.now()
      const out = calculateCustomerImpact(toolCtx)
      step('customer').toolCalls.push(
        toolRecord('calculateCustomerImpact', {}, out as unknown as Record<string, unknown>, t0),
      )
      step('customer').summaryEn = `${out.connections} connections interrupted`
      step('customer').summaryAr = `${out.connections} توصيلة متأثرة`
    }, ['orchestrator']),
  ])

  let chosenOption = 'opt-transfer'
  await runStep('planning', async () => {
    const t0 = Date.now()
    const out = evaluateRestorationOptions(toolCtx)
    step('planning').toolCalls.push(
      toolRecord('evaluateRestorationOptions', { budget: ctx.budgetSarM }, out as unknown as Record<string, unknown>, t0),
    )
    chosenOption = out.options[0]?.id ?? 'opt-inspect'
    step('planning').summaryEn = `Top option under SAR ${ctx.budgetSarM}M: ${chosenOption}`
    step('planning').summaryAr = `أفضل خيار ضمن ${ctx.budgetSarM} مليون: ${chosenOption}`
  }, ['topology', 'diagnostics', 'customer'])

  await runStep('validation', async () => {
    const t0 = Date.now()
    const out = validateRecommendation(toolCtx, chosenOption)
    if (!out.valid) {
      throw new Error(out.issues.join(','))
    }
    step('validation').toolCalls.push(
      toolRecord('validateRecommendation', { optionId: chosenOption }, out as unknown as Record<string, unknown>, t0),
    )
    step('validation').summaryEn = out.issues.length ? `Review: ${out.issues.join('; ')}` : 'Validation passed'
    step('validation').summaryAr = 'اكتمل التحقق'
  }, ['planning'])

  await runStep('briefing', async () => {
    const t0 = Date.now()
    const out = buildExecutiveBrief(toolCtx, chosenOption)
    step('briefing').toolCalls.push(
      toolRecord('buildExecutiveBrief', { optionId: chosenOption }, out as unknown as Record<string, unknown>, t0),
    )
    const opt = out.option
    run.recommendation = {
      optionId: chosenOption,
      narrativeEn: `Recommend ${opt?.labelEn}. Restores ~${opt?.customersRestored} connections within ${opt?.durationHoursMin}–${opt?.durationHoursMax}h. Remaining exposure ${opt?.remainingExposure}.`,
      narrativeAr: `يوصى بـ ${opt?.labelAr}. استعادة ~${opt?.customersRestored} توصيلة خلال ${opt?.durationHoursMin}–${opt?.durationHoursMax} ساعة.`,
    }
    step('briefing').summaryEn = run.recommendation.narrativeEn
    step('briefing').summaryAr = run.recommendation.narrativeAr
  }, ['validation'])

  run.state = 'completed'
  emit('recommendation.ready', { optionId: chosenOption })
  return run
}
