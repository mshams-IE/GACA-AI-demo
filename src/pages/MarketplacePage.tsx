import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { dataProducts } from '../data/products'
import { useAppStore } from '../store/appStore'

export function MarketplacePage() {
  const { productId } = useParams()
  const { t } = useTranslation()
  const locale = useAppStore((s) => s.locale)
  const productStatus = useAppStore((s) => s.productStatus)
  const setProductStatus = useAppStore((s) => s.setProductStatus)

  const product = productId ? dataProducts.find((p) => p.id === productId) : null

  if (product) {
    const status = productStatus[product.id] ?? 'available'
    return (
      <div className="space-y-4 max-w-3xl">
        <Link to="/marketplace" className="text-sm text-se-green underline">
          ← {t('marketplace.title')}
        </Link>
        <h1 className="text-2xl font-bold text-se-green">
          {locale === 'ar' ? product.nameAr : product.name}
        </h1>
        <p className="text-sm text-gray-700">
          {locale === 'ar' ? product.descriptionAr : product.description}
        </p>
        <p className="text-xs">
          <span className="font-semibold">{t('marketplace.tier')}:</span> {product.tier}
        </p>
        <p className="text-xs">
          <span className="font-semibold">{t('marketplace.status')}:</span> {status}
        </p>
        <section>
          <h2 className="font-semibold text-se-green">{t('marketplace.schema')}</h2>
          <table className="w-full text-sm mt-2 border-collapse">
            <thead>
              <tr className="border-b">
                <th className="text-start py-1">Field</th>
                <th className="text-start py-1">Type</th>
                <th className="text-start py-1">Description</th>
              </tr>
            </thead>
            <tbody>
              {product.schema.map((f) => (
                <tr key={f.field} className="border-b border-gray-100">
                  <td className="py-1 font-mono text-xs">{f.field}</td>
                  <td className="py-1">{f.type}</td>
                  <td className="py-1">{f.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="font-semibold text-se-green">{t('marketplace.lineage')}</h2>
          <ol className="list-decimal ps-5 text-sm mt-2">
            {product.lineage.map((node) => (
              <li key={node}>{node}</li>
            ))}
          </ol>
        </section>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            className="rounded-lg bg-se-green text-white px-3 py-2 text-sm disabled:opacity-40"
            disabled={status !== 'available'}
            onClick={() => setProductStatus(product.id, 'pending')}
          >
            {t('actions.requestAccess')}
          </button>
          <button
            type="button"
            className="rounded-lg border border-se-green text-se-green px-3 py-2 text-sm disabled:opacity-40"
            disabled={status !== 'pending' && status !== 'requested'}
            onClick={() => setProductStatus(product.id, 'approved')}
          >
            {t('actions.approve')}
          </button>
          <button
            type="button"
            className="rounded-lg border border-se-gold text-se-ink px-3 py-2 text-sm disabled:opacity-40"
            disabled={status !== 'approved'}
            onClick={() => setProductStatus(product.id, 'reused')}
          >
            {t('actions.reuse')}
          </button>
          {(status === 'requested' || status === 'pending') && (
            <span className="text-xs self-center text-amber-700">
              pending governance review (simulated)
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-se-green">{t('marketplace.title')}</h1>
        <p className="text-sm text-gray-600">{t('marketplace.subtitle')}</p>
      </header>
      <div className="grid md:grid-cols-2 gap-3">
        {dataProducts.map((p) => {
          const status = productStatus[p.id] ?? 'available'
          return (
            <Link
              key={p.id}
              to={`/marketplace/${p.id}`}
              className="rounded-xl border border-se-green/15 bg-white p-4 hover:border-se-green"
            >
              <h2 className="font-semibold text-se-ink">{locale === 'ar' ? p.nameAr : p.name}</h2>
              <p className="text-xs text-gray-600 mt-1">
                {locale === 'ar' ? p.domainAr : p.domain}
              </p>
              <p className="text-xs mt-2 text-se-green">
                {p.tier} · {status}
              </p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
