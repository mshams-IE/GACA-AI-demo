import { saudiRegions } from '../data/regions'
import { useAppStore } from '../store/appStore'

export function SaudiMap() {
  const selectedRegionId = useAppStore((s) => s.scenario.selectedRegionId)
  const patchScenario = useAppStore((s) => s.patchScenario)
  const locale = useAppStore((s) => s.locale)

  return (
    <svg viewBox="80 40 580 500" className="w-full max-h-72 rounded-lg border border-se-green/20 bg-white">
      <rect x="80" y="40" width="580" height="500" fill="#e8f0ec" rx="8" />
      {saudiRegions.map((r) => {
        const active = r.id === selectedRegionId
        return (
          <g
            key={r.id}
            className="cursor-pointer"
            onClick={() => patchScenario({ selectedRegionId: r.id })}
          >
            <path
              d={r.path}
              fill={active ? '#006341' : '#b8d4c8'}
              stroke="#004d32"
              strokeWidth={active ? 2.5 : 1}
              opacity={active ? 1 : 0.85}
            />
            <text
              x={r.cx}
              y={r.cy}
              textAnchor="middle"
              fontSize="11"
              fill={active ? '#fff' : '#1a1f1d'}
              style={{ pointerEvents: 'none' }}
            >
              {locale === 'ar' ? r.nameAr : r.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
