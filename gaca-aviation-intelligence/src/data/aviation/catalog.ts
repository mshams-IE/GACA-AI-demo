import type { Bilingual, OrgId } from '../../domain/types'

/**
 * Lakehouse catalogue: the governed tables the intelligence layer reads. Names follow an illustrative Iceberg
 * namespace per provider. Every table in this build is synthetic; the source schemas at GACA are not available.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export interface Dataset {
  id: string
  table: string
  owner: OrgId
  title: Bilingual
  grain: Bilingual
  keys: string[]
  refresh: Bilingual
}

export const DATASETS: Dataset[] = [
  { id: 'airports.flight_schedule', table: 'lakehouse.airports.flight_schedule', owner: 'airports', title: L('Flight schedule and seats', 'جدول الرحلات والمقاعد'), grain: L('flight × day', 'رحلة × يوم'), keys: ['airport_id', 'flight_id', 'airline_id', 'date', 'hour'], refresh: L('every 15 min', 'كل 15 دقيقة') },
  { id: 'airports.ops_daily', table: 'lakehouse.airports.ops_daily', owner: 'airports', title: L('Daily airport operations', 'العمليات اليومية للمطارات'), grain: L('airport × day', 'مطار × يوم'), keys: ['airport_id', 'date'], refresh: L('hourly', 'كل ساعة') },
  { id: 'airports.passenger_processing', table: 'lakehouse.airports.passenger_processing', owner: 'airports', title: L('Passenger processing and queues', 'معالجة المسافرين والطوابير'), grain: L('airport × hour', 'مطار × ساعة'), keys: ['airport_id', 'date', 'hour'], refresh: L('every 5 min (stream)', 'كل 5 دقائق (تدفق)') },
  { id: 'airports.monthly_traffic', table: 'lakehouse.airports.monthly_traffic', owner: 'airports', title: L('Monthly traffic history 2019–2027', 'تاريخ الحركة الشهري 2019–2027'), grain: L('airport × month', 'مطار × شهر'), keys: ['airport_id', 'month'], refresh: L('monthly', 'شهرياً') },
  { id: 'airports.passenger_feedback', table: 'lakehouse.airports.passenger_feedback', owner: 'airports', title: L('Passenger feedback and complaints', 'آراء وشكاوى المسافرين'), grain: L('response', 'استجابة'), keys: ['airport_id', 'date', 'journey_stage'], refresh: L('daily', 'يومياً') },
  { id: 'matarat.maintenance_plan', table: 'lakehouse.matarat.maintenance_plan', owner: 'matarat', title: L('Planned maintenance windows', 'نوافذ الصيانة المخططة'), grain: L('work order', 'أمر عمل'), keys: ['airport_id', 'asset_id', 'from_date', 'to_date'], refresh: L('daily', 'يومياً') },
  { id: 'matarat.capital_projects', table: 'lakehouse.matarat.capital_projects', owner: 'matarat', title: L('Capital programmes and milestones', 'برامج رأس المال والمعالم'), grain: L('project × milestone', 'مشروع × معلم'), keys: ['project_id', 'airport_id'], refresh: L('weekly', 'أسبوعياً') },
  { id: 'sar.haramain_seats', table: 'lakehouse.sar.haramain_seats', owner: 'sar', title: L('Haramain services and seat inventory', 'رحلات قطار الحرمين ومخزون المقاعد'), grain: L('service × station', 'رحلة × محطة'), keys: ['service_id', 'station_id', 'date', 'hour'], refresh: L('every 15 min', 'كل 15 دقيقة') },
  { id: 'sar.station_demand', table: 'lakehouse.sar.station_demand', owner: 'sar', title: L('Station bookings and demand', 'الحجوزات والطلب في المحطات'), grain: L('station × hour', 'محطة × ساعة'), keys: ['station_id', 'date', 'hour'], refresh: L('hourly', 'كل ساعة') },
  { id: 'sal.cargo_handling', table: 'lakehouse.sal.cargo_handling', owner: 'sal', title: L('Air waybills and handling', 'بوالص الشحن والمناولة'), grain: L('AWB', 'بوليصة'), keys: ['awb_id', 'airport_id', 'flight_id', 'date'], refresh: L('every 15 min', 'كل 15 دقيقة') },
  { id: 'sal.gse_pool', table: 'lakehouse.sal.gse_pool', owner: 'sal', title: L('Shared ground-handling equipment', 'معدات المناولة الأرضية المشتركة'), grain: L('airport × hour', 'مطار × ساعة'), keys: ['airport_id', 'date', 'hour'], refresh: L('hourly', 'كل ساعة') },
  { id: 'motls.hajj_bus_plan', table: 'lakehouse.motls.hajj_bus_plan', owner: 'motls', title: L('Hajj bus dispatch plan', 'خطة تشغيل حافلات الحج'), grain: L('departure', 'رحلة حافلة'), keys: ['corridor_id', 'airport_id', 'date', 'hour'], refresh: L('hourly', 'كل ساعة') },
  { id: 'motls.mobility_kpis', table: 'lakehouse.motls.mobility_kpis', owner: 'motls', title: L('National mobility indicators', 'مؤشرات التنقل الوطنية'), grain: L('corridor × day', 'ممر × يوم'), keys: ['corridor_id', 'date'], refresh: L('daily', 'يومياً') },
  { id: 'gaca.strategic_kpis', table: 'lakehouse.gaca.strategic_kpis', owner: 'gaca', title: L('Strategic KPIs and targets', 'المؤشرات الاستراتيجية والمستهدفات'), grain: L('KPI × year', 'مؤشر × سنة'), keys: ['kpi_id', 'year'], refresh: L('monthly', 'شهرياً') },
  { id: 'gaca.compliance', table: 'lakehouse.gaca.compliance', owner: 'gaca', title: L('Service-level and passenger-rights compliance', 'الامتثال لمستويات الخدمة وحقوق المسافرين'), grain: L('operator × month', 'مشغل × شهر'), keys: ['operator_id', 'month'], refresh: L('monthly', 'شهرياً') },
]

export const datasetById = (id: string) => DATASETS.find((d) => d.id === id)
