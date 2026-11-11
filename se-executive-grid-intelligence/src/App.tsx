import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { BriefsPage } from './pages/BriefsPage'
import { OutagesPage } from './pages/OutagesPage'
import { OverviewPage } from './pages/OverviewPage'
import { PlanningPage } from './pages/PlanningPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/outages" element={<OutagesPage />} />
          <Route path="/planning" element={<PlanningPage />} />
          <Route path="/briefs" element={<BriefsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
