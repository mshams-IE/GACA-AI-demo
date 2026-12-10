import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './app/Shell'
import { OverviewPage } from './pages/OverviewPage'
import { PredictPage } from './pages/PredictPage'
import { EcosystemPage } from './pages/EcosystemPage'
import { SimulatorPage } from './pages/SimulatorPage'
import { StrategyPage } from './pages/StrategyPage'
import { BriefsPage } from './pages/BriefsPage'
import { ArchitecturePage } from './pages/ArchitecturePage'
import { CommandWall } from './pages/CommandWall'
import { ExecutivePack } from './pages/ExecutivePack'
import { ExpertsHome } from './pages/ExpertsHome'
import { ExpertIntro } from './pages/ExpertIntro'
import { ExpertWorkspace } from './pages/ExpertWorkspace'
import { PresenterBar } from './features/presenter/PresenterBar'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<ExpertsHome />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="experts/:expertId" element={<ExpertIntro />} />
          <Route path="experts/:expertId/chat" element={<ExpertWorkspace />} />
          <Route path="predict" element={<PredictPage />} />
          <Route path="ecosystem" element={<EcosystemPage />} />
          <Route path="simulator" element={<SimulatorPage />} />
          <Route path="strategy" element={<StrategyPage />} />
          <Route path="briefs" element={<BriefsPage />} />
          <Route path="architecture" element={<ArchitecturePage />} />
          <Route path="wall" element={<CommandWall />} />
          <Route path="pack" element={<ExecutivePack />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      {/* Outside the routed shell: a story that switches view or page must never unmount the presenter
          (the shell redirects, and so unmounts, when an expert page is shown in the report view). */}
      <PresenterBar />
    </HashRouter>
  )
}
