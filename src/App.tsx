import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { ArchitecturePage } from './pages/ArchitecturePage'
import { ExpertPage } from './pages/ExpertPage'
import { MarketplacePage } from './pages/MarketplacePage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/expert/customer-revenue" replace />} />
          <Route path="/expert/:expertId" element={<ExpertPage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/marketplace/:productId" element={<MarketplacePage />} />
          <Route path="/architecture" element={<ArchitecturePage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
