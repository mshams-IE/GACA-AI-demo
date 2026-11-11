import { PlanningCompare } from '../features/planning/PlanningCompare'
import { AgentOpsPanel } from '../features/agents/AgentOpsPanel'
import { useDashboard } from '../app/store'

export function PlanningPage() {
  const agentRun = useDashboard((s) => s.agentRun)
  const locale = useDashboard((s) => s.locale)
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <PlanningCompare />
      <div>
        <h2 className="text-lg font-bold mb-2">{locale === 'ar' ? 'مسار الوكلاء' : 'Agent execution'}</h2>
        <AgentOpsPanel run={agentRun} />
      </div>
    </div>
  )
}
