import { create } from 'zustand'
import gacaLogoAr from '../assets/brand/gaca-wordmark-provisional-ar.svg?url'
import gacaLogoEn from '../assets/brand/gaca-wordmark-provisional-en.svg?url'
import clouderaLogo from '../assets/brand/cloudera-logo.png?url'
import type { Bilingual, Locale } from '../domain/types'

/**
 * Every brand the app can wear. Colours live in index.css under `html[data-brand=…]`;
 * the `hex` values here mirror them for the few places that cannot read CSS variables
 * (MapLibre paint, the standalone brief HTML). Add a brand by adding an entry here and
 * a matching CSS block.
 */
export type BrandId = 'cloudera' | 'gaca'

export interface Brand {
  id: BrandId
  /** Short label for the switch. */
  label: string
  /** Owner name shown as the logo's alt text. */
  name: Bilingual
  logo: Record<Locale, string>
  /** Wordmark logos read wide and short; a crest is square-ish. */
  logoShape: 'wordmark' | 'crest'
  /** True when the mark is a placeholder, not a verified brand asset. */
  provisional?: boolean
  hex: { primary: string; navy: string; pale: string; accent: string }
  /** Customer-impact fill, lightest to darkest (map regions and legend). */
  ramp: [string, string, string]
}

export const BRANDS: Record<BrandId, Brand> = {
  cloudera: {
    id: 'cloudera',
    label: 'Cloudera',
    name: { en: 'Cloudera', ar: 'كلاوديرا' },
    logo: { en: clouderaLogo, ar: clouderaLogo },
    logoShape: 'wordmark',
    hex: { primary: '#413CC3', navy: '#120046', pale: '#ECEBFA', accent: '#FF550D' },
    ramp: ['#ECEBFA', '#CFCCF4', '#A6A2E6'],
  },
  gaca: {
    id: 'gaca',
    label: 'GACA (provisional)',
    name: { en: 'General Authority of Civil Aviation (provisional branding)', ar: 'الهيئة العامة للطيران المدني (هوية مؤقتة)' },
    logo: { en: gacaLogoEn, ar: gacaLogoAr },
    logoShape: 'wordmark',
    provisional: true,
    hex: { primary: '#0F7C7A', navy: '#0B2A4A', pale: '#E3F3F2', accent: '#C9A227' },
    ramp: ['#E3F3F2', '#B5DEDB', '#74BDB8'],
  },
}

const isBrand = (v: unknown): v is BrandId => typeof v === 'string' && v in BRANDS

/** Build default; `VITE_BRAND=gaca` switches a whole deployment to the provisional GACA palette. */
export const DEFAULT_BRAND: BrandId = isBrand(import.meta.env.VITE_BRAND) ? import.meta.env.VITE_BRAND : 'cloudera'
const LS_KEY = 'gaca-aviation-intel:brand'

function urlBrand(): BrandId | undefined {
  if (typeof window === 'undefined') return undefined
  const q = new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search)
  const b = q.get('brand') ?? new URLSearchParams(window.location.search).get('brand')
  return isBrand(b) ? b : undefined
}

function storedBrand(): BrandId | undefined {
  try {
    const b = localStorage.getItem(LS_KEY)
    return isBrand(b) ? b : undefined
  } catch {
    return undefined
  }
}

/** `?brand=` wins (so a kiosk URL pins its brand), then the viewer's last choice, then the build default. */
export const startBrand = (): BrandId => urlBrand() ?? storedBrand() ?? DEFAULT_BRAND

export function applyBrand(id: BrandId) {
  if (typeof document === 'undefined') return
  const b = BRANDS[id]
  document.documentElement.dataset.brand = id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', b.hex.navy)
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (icon) icon.href = id === 'gaca' ? '/favicon-gaca.svg' : '/favicon-cloudera.svg'
}

interface BrandState {
  brand: BrandId
  setBrand: (b: BrandId) => void
}

export const useBrandStore = create<BrandState>((set) => ({
  brand: startBrand(),
  setBrand: (brand) => {
    try {
      localStorage.setItem(LS_KEY, brand)
    } catch {
      /* storage unavailable */
    }
    applyBrand(brand)
    set({ brand })
  },
}))

applyBrand(useBrandStore.getState().brand)

export const useBrand = () => BRANDS[useBrandStore((s) => s.brand)]
/** Current brand outside React (MapLibre styles, exported HTML). */
export const currentBrand = () => BRANDS[useBrandStore.getState().brand]

const VAR_TO_HEX: Record<string, keyof Brand['hex']> = {
  'var(--color-se-blue)': 'primary',
  'var(--color-se-navy)': 'navy',
  'var(--color-se-pale)': 'pale',
}
/** A brand colour as a plain hex, for consumers that cannot resolve CSS variables (MapLibre). */
export const toHex = (c: string, brand: Brand = currentBrand()) => (c in VAR_TO_HEX ? brand.hex[VAR_TO_HEX[c]] : c)
