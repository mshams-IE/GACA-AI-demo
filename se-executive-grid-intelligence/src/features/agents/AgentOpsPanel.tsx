import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useMemo } from 'react'
import type { AgentRun, AgentStepId } from '../../domain/types'
import { useDashboard } from '../../app/store'

const labels: Record<AgentStepId, { en: string; ar: string }> = {
  orchestrator: { en: 'Incident & Context', ar: 'الحادث والسياق' },
  topology: { en: 'Network Topology', ar: 'طوبولوجيا الشبكة' },
  diagnostics: { en: 'Asset Diagnostics', ar: 'تشخيص الأصول' },
  customer: { en: 'Customer Impact', ar: 'تأثير العملاء' },
  planning: { en: 'Restoration Planning', ar: 'تخطيط الاستعادة' },
  validation: { en: 'Validation', ar: 'التحقق' },
  briefing: { en: 'Executive Briefing', ar: 'الإحاطة التنفيذية' },
}

function StepNode({ data }: { data: { label: string; state: string; summary?: string } }) {
  const colors: Record<string, string> = {
    queued: 'bg-white border-se-border',
    running: 'bg-se-pale border-se-blue',
    completed: 'bg-white border-se-green',
    failed: 'bg-red-50 border-red-400',
    stale: 'bg-gray-100 border-gray-400',
    cancelled: 'bg-gray-50 border-gray-300',
  }
  return (
    <div className={`px-3 py-2 rounded-lg border text-xs min-w-[140px] ${colors[data.state] ?? colors.queued}`}>
      <Handle type="target" position={Position.Top} />
      <p className="font-semibold text-se-navy">{data.label}</p>
      <p className="text-[10px] uppercase text-gray-500">{data.state}</p>
      {data.summary && <p className="mt-1 text-gray-700 line-clamp-2">{data.summary}</p>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}

const nodeTypes = { step: StepNode }

export function AgentOpsPanel({ run, compact }: { run?: AgentRun; compact?: boolean }) {
  const locale = useDashboard((s) => s.locale)
  const { nodes, edges } = useMemo(() => {
    const steps: AgentStepId[] = [
      'orchestrator',
      'topology',
      'diagnostics',
      'customer',
      'planning',
      'validation',
      'briefing',
    ]
    const ns: Node[] = steps.map((id) => {
      const row = id === 'orchestrator' ? 0 : id === 'planning' || id === 'validation' || id === 'briefing' ? 2 : 1
      const col =
        id === 'orchestrator'
          ? 1
          : id === 'topology'
            ? 0
            : id === 'diagnostics'
              ? 1
              : id === 'customer'
                ? 2
                : id === 'planning'
                  ? 0
                  : id === 'validation'
                    ? 1
                    : 2
      const st = run?.steps.find((s) => s.id === id)
      return {
        id,
        type: 'step',
        position: { x: col * 180, y: row * 100 },
        data: {
          label: locale === 'ar' ? labels[id].ar : labels[id].en,
          state: st?.state ?? 'queued',
          summary: locale === 'ar' ? st?.summaryAr : st?.summaryEn,
        },
      }
    })
    const es: Edge[] = [
      { id: 'e1', source: 'orchestrator', target: 'topology', animated: run?.steps.find((s) => s.id === 'topology')?.state === 'running' },
      { id: 'e2', source: 'orchestrator', target: 'diagnostics', animated: run?.steps.find((s) => s.id === 'diagnostics')?.state === 'running' },
      { id: 'e3', source: 'orchestrator', target: 'customer', animated: run?.steps.find((s) => s.id === 'customer')?.state === 'running' },
      { id: 'e4', source: 'topology', target: 'planning' },
      { id: 'e5', source: 'diagnostics', target: 'planning' },
      { id: 'e6', source: 'customer', target: 'planning' },
      { id: 'e7', source: 'planning', target: 'validation', animated: run?.steps.find((s) => s.id === 'validation')?.state === 'running' },
      { id: 'e8', source: 'validation', target: 'briefing' },
    ]
    return { nodes: ns, edges: es }
  }, [run, locale])

  return (
    <div className={`rounded-xl border border-se-border bg-white ${compact ? 'h-[280px]' : 'h-[420px]'}`}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
        <Background color="#E6E9EF" gap={16} />
        {!compact && <Controls />}
      </ReactFlow>
    </div>
  )
}
