import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './app/Shell'
import { OverviewPage } from './pages/OverviewPage'
import { OutagesPage } from './pages/OutagesPage'
import { PlanningPage } from './pages/PlanningPage'
import { BriefsPage } from './pages/BriefsPage'
import { ArchitecturePage } from './pages/ArchitecturePage'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<OverviewPage />} />
          <Route path="outages" element={<OutagesPage />} />
          <Route path="planning" element={<PlanningPage />} />
          <Route path="briefs" element={<BriefsPage />} />
          <Route path="architecture" element={<ArchitecturePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
