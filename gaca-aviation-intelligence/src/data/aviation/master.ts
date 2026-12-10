import type { Airport, Bilingual, Destination, InfraProject, MaintenanceWindow, Organization, OrgId, RailCorridor, RailStation, RegionId } from '../../domain/types'

/**
 * Master data shared by every synthetic dataset. Airport codes, names and locations follow public sources
 * (approximate coordinates). Volumes, capacities, operators' figures and project dates are synthetic and
 * illustrative: they are calibrated to GACA's published 2025 totals where noted, and are not production records.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

/** Simulated "now" of the demonstration: 2 May 2027, 10:00 AST, the run-up to Hajj 1448. */
export const SIM_NOW_UTC = '2027-05-02T07:00:00Z'
export const SIM_TODAY = '2027-05-02'
/** Approximate Day of Arafah 1448 (astronomical estimate; the official date follows the moon sighting). */
export const ARAFAH_1448 = '2027-05-15'
export const DATA_VERSION = 'GACA-SYN-2027.05.02-1000'

export const ORGS: Organization[] = [
  {
    id: 'gaca',
    name: L('General Authority of Civil Aviation', 'الهيئة العامة للطيران المدني'),
    short: L('GACA', 'الهيئة'),
    domains: [L('Regulatory oversight', 'الرقابة التنظيمية'), L('Strategic KPIs', 'مؤشرات الأداء الاستراتيجية'), L('Passenger rights', 'حقوق المسافرين')],
    color: '#0F6E6E',
  },
  {
    id: 'sar',
    name: L('Saudi Arabia Railways', 'الخطوط الحديدية السعودية'),
    short: L('SAR', 'سار'),
    domains: [L('Train schedules and seats', 'جداول القطارات والمقاعد'), L('Haramain High-Speed Railway', 'قطار الحرمين السريع'), L('Station demand', 'الطلب في المحطات')],
    color: '#2E7D32',
  },
  {
    id: 'sal',
    name: L('SAL Saudi Logistics Services', 'سال للخدمات اللوجستية'),
    short: L('SAL', 'سال'),
    domains: [L('Air waybills and manifests', 'بوالص الشحن والبيانات'), L('Cargo handling capacity', 'طاقة مناولة الشحن'), L('Warehouse utilisation', 'إشغال المستودعات')],
    color: '#C46A00',
  },
  {
    id: 'airports',
    name: L('Airports across the Kingdom', 'مطارات المملكة'),
    short: L('Airports', 'المطارات'),
    domains: [L('Flights and movements', 'الرحلات والحركات'), L('Passenger processing', 'معالجة المسافرين'), L('Service quality', 'جودة الخدمة')],
    color: '#413CC3',
  },
  {
    id: 'matarat',
    name: L('Matarat Holding', 'مطارات القابضة'),
    short: L('Matarat', 'مطارات'),
    domains: [L('Infrastructure readiness', 'جاهزية البنية التحتية'), L('Maintenance schedules', 'جداول الصيانة'), L('Expansion programmes', 'برامج التوسعة')],
    color: '#7A3E9D',
  },
  {
    id: 'motls',
    name: L('Ministry of Transport and Logistic Services', 'وزارة النقل والخدمات اللوجستية'),
    short: L('MoTLS', 'النقل'),
    domains: [L('Ground transport capacity', 'طاقة النقل البري'), L('Road and bus networks', 'شبكات الطرق والحافلات'), L('National mobility KPIs', 'مؤشرات التنقل الوطنية')],
    color: '#1565C0',
  },
]
export const orgById = (id: OrgId) => ORGS.find((o) => o.id === id)!

const OP = {
  riyadh: L('Riyadh Airports', 'مطارات الرياض'),
  jeddah: L('Jeddah Airports', 'مطارات جدة'),
  dammam: L('Dammam Airports', 'مطارات الدمام'),
  tibah: L('Tibah Airports (PPP)', 'طيبة لتشغيل المطارات'),
  cluster2: L('Cluster2 Airports', 'تجمع مطارات الثاني'),
  redsea: L('Red Sea Global', 'البحر الأحمر الدولية'),
  neom: L('NEOM', 'نيوم'),
}

type Row = [string, string, string, string, string, string, RegionId, number, number, Airport['category'], keyof typeof OP, number, number, number, boolean, number]
// id, icao, nameEn, nameAr, cityEn, cityAr, region, lng, lat, category, operator, pax2025M, capacityM, intlShare, hajj, cargoKt
const ROWS: Row[] = [
  ['JED', 'OEJN', 'King Abdulaziz International', 'مطار الملك عبدالعزيز الدولي', 'Jeddah', 'جدة', 'makkah', 39.1565, 21.6796, 'hub', 'jeddah', 53.5, 50, 0.66, true, 395],
  ['RUH', 'OERK', 'King Khalid International', 'مطار الملك خالد الدولي', 'Riyadh', 'الرياض', 'riyadh', 46.6988, 24.9576, 'hub', 'riyadh', 40.9, 45, 0.52, true, 412],
  ['DMM', 'OEDF', 'King Fahd International', 'مطار الملك فهد الدولي', 'Dammam', 'الدمام', 'eastern', 49.7979, 26.4712, 'hub', 'dammam', 13.5, 12, 0.55, true, 238],
  ['MED', 'OEMA', 'Prince Mohammad bin Abdulaziz International', 'مطار الأمير محمد بن عبدالعزيز الدولي', 'Madinah', 'المدينة المنورة', 'madinah', 39.7051, 24.5534, 'international', 'tibah', 11.0, 8, 0.62, true, 41],
  ['AHB', 'OEAB', 'Abha International', 'مطار أبها الدولي', 'Abha', 'أبها', 'asir', 42.6566, 18.2404, 'international', 'cluster2', 4.6, 4.5, 0.1, false, 9],
  ['ELQ', 'OEGS', 'Prince Naif bin Abdulaziz International', 'مطار الأمير نايف بن عبدالعزيز الدولي', 'Qassim', 'القصيم', 'qassim', 43.7744, 26.3028, 'international', 'cluster2', 3.0, 3.2, 0.12, false, 7],
  ['TUU', 'OETB', 'Prince Sultan bin Abdulaziz International', 'مطار الأمير سلطان بن عبدالعزيز الدولي', 'Tabuk', 'تبوك', 'tabuk', 36.6189, 28.3654, 'international', 'tibah', 2.4, 3.0, 0.1, false, 5],
  ['GIZ', 'OEGN', 'King Abdullah bin Abdulaziz', 'مطار الملك عبدالله بن عبدالعزيز', 'Jazan', 'جازان', 'jazan', 42.5858, 16.9011, 'regional', 'cluster2', 2.3, 2.8, 0.05, false, 4],
  ['TIF', 'OETF', 'Taif International', 'مطار الطائف الدولي', 'Taif', 'الطائف', 'makkah', 40.5443, 21.4834, 'international', 'cluster2', 1.6, 2.0, 0.22, true, 3],
  ['HAS', 'OEHL', 'Hail International', 'مطار حائل الدولي', 'Hail', 'حائل', 'hail', 41.6863, 27.4379, 'international', 'tibah', 1.2, 1.6, 0.08, false, 2],
  ['HOF', 'OEAH', 'Al-Ahsa International', 'مطار الأحساء الدولي', 'Al-Ahsa', 'الأحساء', 'eastern', 49.4852, 25.2853, 'international', 'cluster2', 0.9, 1.4, 0.2, false, 2],
  ['EAM', 'OENG', 'Najran', 'مطار نجران', 'Najran', 'نجران', 'najran', 44.4192, 17.6114, 'regional', 'cluster2', 0.9, 1.2, 0.04, false, 1],
  ['YNB', 'OEYN', 'Prince Abdulmohsen bin Abdulaziz International', 'مطار الأمير عبدالمحسن بن عبدالعزيز الدولي', 'Yanbu', 'ينبع', 'madinah', 38.0634, 24.1442, 'international', 'tibah', 0.8, 1.2, 0.25, true, 2],
  ['AJF', 'OESK', 'Al-Jouf', 'مطار الجوف', 'Al-Jouf', 'الجوف', 'jawf', 40.1, 29.7851, 'regional', 'cluster2', 0.8, 1.0, 0.03, false, 1],
  ['ULH', 'OEAO', 'Prince Abdulmajeed bin Abdulaziz International', 'مطار الأمير عبدالمجيد بن عبدالعزيز الدولي', 'AlUla', 'العلا', 'madinah', 38.1169, 26.4833, 'international', 'tibah', 0.45, 0.8, 0.3, false, 0.5],
  ['AQI', 'OEPA', 'Al-Qaisumah', 'مطار القيصومة', 'Hafr Al-Batin', 'حفر الباطن', 'eastern', 46.125, 28.3352, 'domestic', 'cluster2', 0.4, 0.6, 0, false, 0.3],
  ['ABT', 'OEBA', 'King Saud (Al-Aqiq)', 'مطار الملك سعود (العقيق)', 'Al-Baha', 'الباحة', 'bahah', 41.6343, 20.2961, 'domestic', 'cluster2', 0.4, 0.6, 0, false, 0.3],
  ['RAE', 'OERR', 'Arar', 'مطار عرعر', 'Arar', 'عرعر', 'northern', 41.1382, 30.9066, 'domestic', 'cluster2', 0.35, 0.5, 0, false, 0.3],
  ['URY', 'OEGT', 'Gurayat', 'مطار القريات', 'Qurayyat', 'القريات', 'jawf', 37.2795, 31.4119, 'domestic', 'cluster2', 0.35, 0.5, 0, false, 0.2],
  ['RSI', 'OERS', 'Red Sea International', 'مطار البحر الأحمر الدولي', 'Red Sea', 'البحر الأحمر', 'tabuk', 37.12, 25.43, 'international', 'redsea', 0.25, 1.0, 0.35, false, 0.2],
  ['BHH', 'OEBH', 'Bisha', 'مطار بيشة', 'Bisha', 'بيشة', 'asir', 42.6209, 19.9844, 'domestic', 'cluster2', 0.25, 0.4, 0, false, 0.2],
  ['SHW', 'OESH', 'Sharurah', 'مطار شرورة', 'Sharurah', 'شرورة', 'najran', 47.1214, 17.4669, 'domestic', 'cluster2', 0.25, 0.4, 0, false, 0.2],
  ['TUI', 'OETR', 'Turaif', 'مطار طريف', 'Turaif', 'طريف', 'northern', 38.7312, 31.6927, 'domestic', 'cluster2', 0.2, 0.3, 0, false, 0.1],
  ['NUM', 'OENN', 'NEOM Bay', 'مطار خليج نيوم', 'NEOM', 'نيوم', 'tabuk', 35.2881, 27.9279, 'domestic', 'neom', 0.15, 0.6, 0.2, false, 0.1],
  ['WAE', 'OEWD', 'Wadi al-Dawasir', 'مطار وادي الدواسر', 'Wadi al-Dawasir', 'وادي الدواسر', 'riyadh', 45.1996, 20.5043, 'domestic', 'cluster2', 0.15, 0.3, 0, false, 0.1],
  ['EJH', 'OEWJ', 'Al-Wajh', 'مطار الوجه', 'Al-Wajh', 'الوجه', 'tabuk', 36.4764, 26.1986, 'domestic', 'cluster2', 0.12, 0.3, 0, false, 0.1],
  ['RAH', 'OERF', 'Rafha', 'مطار رفحاء', 'Rafha', 'رفحاء', 'northern', 43.4906, 29.6264, 'domestic', 'cluster2', 0.12, 0.2, 0, false, 0.1],
  ['DWD', 'OEDW', 'Dawadmi', 'مطار الدوادمي', 'Dawadmi', 'الدوادمي', 'riyadh', 44.1212, 24.4499, 'domestic', 'cluster2', 0.06, 0.2, 0, false, 0.05],
]

export const AIRPORTS: Airport[] = ROWS.map(([id, icao, ne, na, ce, ca, regionId, lng, lat, category, op, pax2025M, capacityM, intlShare, hajj, cargo2025Kt]) => ({
  id,
  icao,
  name: L(ne, na),
  city: L(ce, ca),
  regionId,
  coordinates: [lng, lat],
  category,
  operator: OP[op],
  pax2025M,
  capacityM,
  intlShare,
  hajj,
  cargo2025Kt,
}))
export const AIRPORT_IDS = AIRPORTS.map((a) => a.id)
export const airportById = (id: string) => AIRPORTS.find((a) => a.id === id)
/** Airports that receive pilgrim flights (GACA names six for Hajj 1446, including Riyadh and Dammam as connecting hubs). */
export const HAJJ_AIRPORTS = AIRPORTS.filter((a) => a.hajj).map((a) => a.id)

export const REGION_NAMES: Record<RegionId, Bilingual> = {
  riyadh: L('Riyadh', 'الرياض'),
  makkah: L('Makkah', 'مكة المكرمة'),
  madinah: L('Madinah', 'المدينة المنورة'),
  eastern: L('Eastern Province', 'المنطقة الشرقية'),
  asir: L('Asir', 'عسير'),
  tabuk: L('Tabuk', 'تبوك'),
  qassim: L('Al-Qassim', 'القصيم'),
  hail: L('Hail', 'حائل'),
  jazan: L('Jazan', 'جازان'),
  najran: L('Najran', 'نجران'),
  bahah: L('Al-Bahah', 'الباحة'),
  jawf: L('Al-Jawf', 'الجوف'),
  northern: L('Northern Borders', 'الحدود الشمالية'),
}

export const RAIL_STATIONS: RailStation[] = [
  { id: 'HHR-MAK', name: L('Makkah', 'مكة المكرمة'), coordinates: [39.8, 21.4], corridorId: 'HHR' },
  { id: 'HHR-JED', name: L('Jeddah Al-Sulaimaniyah', 'جدة السليمانية'), coordinates: [39.2108, 21.5094], corridorId: 'HHR' },
  { id: 'HHR-KAIA', name: L('King Abdulaziz Airport', 'مطار الملك عبدالعزيز'), coordinates: [39.165, 21.69], corridorId: 'HHR', airportId: 'JED' },
  { id: 'HHR-KAEC', name: L('King Abdullah Economic City', 'مدينة الملك عبدالله الاقتصادية'), coordinates: [39.13, 22.39], corridorId: 'HHR' },
  { id: 'HHR-MED', name: L('Madinah', 'المدينة المنورة'), coordinates: [39.693, 24.5536], corridorId: 'HHR' },
  { id: 'EAST-RUH', name: L('Riyadh', 'الرياض'), coordinates: [46.735, 24.642], corridorId: 'EAST' },
  { id: 'EAST-HOF', name: L('Hofuf', 'الهفوف'), coordinates: [49.58, 25.36], corridorId: 'EAST' },
  { id: 'EAST-ABQ', name: L('Abqaiq', 'بقيق'), coordinates: [49.66, 25.93], corridorId: 'EAST' },
  { id: 'EAST-DMM', name: L('Dammam', 'الدمام'), coordinates: [50.1, 26.4], corridorId: 'EAST' },
  { id: 'NORTH-RUH', name: L('Riyadh North', 'الرياض الشمالية'), coordinates: [46.71, 24.84], corridorId: 'NORTH' },
  { id: 'NORTH-MAJ', name: L('Majmaah', 'المجمعة'), coordinates: [45.35, 25.9], corridorId: 'NORTH' },
  { id: 'NORTH-QAS', name: L('Qassim', 'القصيم'), coordinates: [43.9, 26.32], corridorId: 'NORTH' },
  { id: 'NORTH-HAS', name: L('Hail', 'حائل'), coordinates: [41.75, 27.47], corridorId: 'NORTH' },
  { id: 'NORTH-JOF', name: L('Al-Jouf', 'الجوف'), coordinates: [40.2, 29.8], corridorId: 'NORTH' },
  { id: 'NORTH-URY', name: L('Qurayyat', 'القريات'), coordinates: [37.35, 31.33], corridorId: 'NORTH' },
]

export const RAIL_CORRIDORS: RailCorridor[] = [
  { id: 'HHR', name: L('Haramain High-Speed Railway', 'قطار الحرمين السريع'), operator: 'sar', stationIds: ['HHR-MAK', 'HHR-JED', 'HHR-KAIA', 'HHR-KAEC', 'HHR-MED'], color: '#2E7D32' },
  { id: 'EAST', name: L('East Line (Riyadh–Dammam)', 'الخط الشرقي (الرياض–الدمام)'), operator: 'sar', stationIds: ['EAST-RUH', 'EAST-HOF', 'EAST-ABQ', 'EAST-DMM'], color: '#558B2F' },
  { id: 'NORTH', name: L('North–South Line', 'خط الشمال–الجنوب'), operator: 'sar', stationIds: ['NORTH-RUH', 'NORTH-MAJ', 'NORTH-QAS', 'NORTH-HAS', 'NORTH-JOF', 'NORTH-URY'], color: '#689F38' },
]

/**
 * Capacity programmes. Names follow public announcements where they exist; added capacity, dates,
 * investment and acceleration limits are illustrative assumptions for the simulator.
 */
export const PROJECTS: InfraProject[] = [
  { id: 'PRJ-KSIA-1', name: L('King Salman International Airport · phase 1', 'مطار الملك سلمان الدولي · المرحلة الأولى'), airportId: 'RUH', owner: 'matarat', status: 'construction', addsCapacityM: 45, plannedYear: 2030, capexSarB: 38, maxAccelerationYears: 1, note: L('Largest single lever for 2030 capacity', 'أكبر رافعة منفردة لطاقة 2030') },
  { id: 'PRJ-JED-T1', name: L('Jeddah Terminal 1 full ramp-up', 'التشغيل الكامل للصالة 1 بجدة'), airportId: 'JED', owner: 'matarat', status: 'construction', addsCapacityM: 10, plannedYear: 2028, capexSarB: 4.2, maxAccelerationYears: 1, note: L('Adds processing at the busiest hub', 'يضيف طاقة معالجة في أكثر المحاور ازدحاماً') },
  { id: 'PRJ-AHB-NT', name: L('Abha new terminal', 'الصالة الجديدة في مطار أبها'), airportId: 'AHB', owner: 'matarat', status: 'construction', addsCapacityM: 8.5, plannedYear: 2028, capexSarB: 3.1, maxAccelerationYears: 1, note: L('Tourism-led demand in Asir', 'طلب مدفوع بالسياحة في عسير') },
  { id: 'PRJ-TIF-NEW', name: L('New Taif International Airport', 'مطار الطائف الدولي الجديد'), airportId: 'TIF', owner: 'matarat', status: 'design', addsCapacityM: 7.5, plannedYear: 2030, capexSarB: 5.6, maxAccelerationYears: 1, note: L('Relieves Jeddah in Hajj and Umrah peaks', 'يخفف الضغط عن جدة في مواسم الحج والعمرة') },
  { id: 'PRJ-MED-EXP', name: L('Madinah capacity expansion', 'توسعة طاقة مطار المدينة المنورة'), airportId: 'MED', owner: 'airports', status: 'design', addsCapacityM: 7, plannedYear: 2029, capexSarB: 3.4, maxAccelerationYears: 1, note: L('Runs above 130% of design capacity today', 'يعمل اليوم فوق 130% من الطاقة التصميمية') },
  { id: 'PRJ-DMM-EXP', name: L('Dammam terminal expansion', 'توسعة صالات مطار الدمام'), airportId: 'DMM', owner: 'matarat', status: 'design', addsCapacityM: 6, plannedYear: 2029, capexSarB: 2.7, maxAccelerationYears: 1, note: L('Above design capacity since 2024', 'فوق الطاقة التصميمية منذ 2024') },
  { id: 'PRJ-ELQ-EXP', name: L('Qassim terminal extension', 'توسعة صالة مطار القصيم'), airportId: 'ELQ', owner: 'matarat', status: 'planned', addsCapacityM: 2.5, plannedYear: 2029, capexSarB: 0.9, maxAccelerationYears: 1, note: L('Regional growth corridor', 'ممر نمو إقليمي') },
  { id: 'PRJ-RSI-2', name: L('Red Sea International · phase 2', 'مطار البحر الأحمر الدولي · المرحلة الثانية'), airportId: 'RSI', owner: 'airports', status: 'planned', addsCapacityM: 0.6, plannedYear: 2029, capexSarB: 0.8, maxAccelerationYears: 0, note: L('Destination tourism', 'سياحة الوجهات') },
]

/** Planned works that remove processing capacity during the Hajj arrival window (synthetic). */
export const MAINTENANCE: MaintenanceWindow[] = [
  {
    id: 'MW-JED-0417',
    airportId: 'JED',
    owner: 'matarat',
    asset: L('Terminal 1 immigration e-gate bank (north hall)', 'بوابات الجوازات الإلكترونية في الصالة 1 (القاعة الشمالية)'),
    fromDate: '2027-05-03',
    toDate: '2027-05-09',
    capacityLoss: 7000,
    deferrable: true,
    note: L('Firmware and reader replacement planned in January; can move to after the departures peak.', 'استبدال القارئات والبرمجيات المخطط منذ يناير؛ يمكن تأجيله إلى ما بعد ذروة المغادرة.'),
  },
  {
    id: 'MW-JED-0421',
    airportId: 'JED',
    owner: 'airports',
    asset: L('Hajj Terminal baggage reclaim belts 5–8', 'سيور استلام الأمتعة 5–8 في صالة الحجاج'),
    fromDate: '2027-05-04',
    toDate: '2027-05-10',
    capacityLoss: 5000,
    deferrable: true,
    note: L('Belt drive replacement; two belts can stay in service if the work is split.', 'استبدال محركات السيور؛ يمكن إبقاء سيرين في الخدمة إذا قُسم العمل.'),
  },
  {
    id: 'MW-MED-0402',
    airportId: 'MED',
    owner: 'airports',
    asset: L('Apron stands 10–14 resurfacing', 'إعادة رصف مواقف الطائرات 10–14'),
    fromDate: '2027-04-28',
    toDate: '2027-05-06',
    capacityLoss: 2500,
    deferrable: false,
    note: L('Safety-critical surface repair; cannot be deferred.', 'إصلاح سطح حرج للسلامة؛ لا يمكن تأجيله.'),
  },
  {
    id: 'MW-RUH-0430',
    airportId: 'RUH',
    owner: 'matarat',
    asset: L('Terminal 2 check-in islands C–D', 'جزر إنهاء الإجراءات C–D في الصالة 2'),
    fromDate: '2027-05-10',
    toDate: '2027-05-16',
    capacityLoss: 3000,
    deferrable: true,
    note: L('Planned after the Hajj connecting peak.', 'مخطط بعد ذروة الرحلات الواصلة للحج.'),
  },
]

type D = [string, string, string, string, string, number, number, Destination['market'], number, boolean?, boolean?]
const DEST_ROWS: D[] = [
  ['CAI', 'Cairo', 'القاهرة', 'Egypt', 'مصر', 31.24, 30.04, 'mena', 610, false, true],
  ['DXB', 'Dubai', 'دبي', 'UAE', 'الإمارات', 55.27, 25.2, 'gcc', 520],
  ['IST', 'Istanbul', 'إسطنبول', 'Türkiye', 'تركيا', 28.98, 41.01, 'europe', 230, false, true],
  ['CGK', 'Jakarta', 'جاكرتا', 'Indonesia', 'إندونيسيا', 106.85, -6.21, 'asia', 120, false, true],
  ['KHI', 'Karachi', 'كراتشي', 'Pakistan', 'باكستان', 67.0, 24.86, 'asia', 190, false, true],
  ['LHE', 'Lahore', 'لاهور', 'Pakistan', 'باكستان', 74.34, 31.55, 'asia', 140, false, true],
  ['DAC', 'Dhaka', 'دكا', 'Bangladesh', 'بنغلاديش', 90.41, 23.81, 'asia', 110, false, true],
  ['KUL', 'Kuala Lumpur', 'كوالالمبور', 'Malaysia', 'ماليزيا', 101.69, 3.14, 'asia', 70, false, true],
  ['DEL', 'Delhi', 'دلهي', 'India', 'الهند', 77.1, 28.7, 'asia', 130, false, true],
  ['BOM', 'Mumbai', 'مومباي', 'India', 'الهند', 72.88, 19.08, 'asia', 120],
  ['KAN', 'Kano', 'كانو', 'Nigeria', 'نيجيريا', 8.52, 12.0, 'africa', 18, false, true],
  ['DKR', 'Dakar', 'داكار', 'Senegal', 'السنغال', -17.47, 14.72, 'africa', 6, false, true],
  ['ALG', 'Algiers', 'الجزائر', 'Algeria', 'الجزائر', 3.06, 36.75, 'mena', 28, false, true],
  ['CMN', 'Casablanca', 'الدار البيضاء', 'Morocco', 'المغرب', -7.59, 33.57, 'mena', 24, false, true],
  ['AMM', 'Amman', 'عمّان', 'Jordan', 'الأردن', 35.93, 31.95, 'mena', 160],
  ['KWI', 'Kuwait', 'الكويت', 'Kuwait', 'الكويت', 47.98, 29.38, 'gcc', 210],
  ['DOH', 'Doha', 'الدوحة', 'Qatar', 'قطر', 51.53, 25.29, 'gcc', 190],
  ['MCT', 'Muscat', 'مسقط', 'Oman', 'عُمان', 58.41, 23.59, 'gcc', 80],
  ['LHR', 'London', 'لندن', 'United Kingdom', 'المملكة المتحدة', -0.45, 51.47, 'europe', 75],
  ['CDG', 'Paris', 'باريس', 'France', 'فرنسا', 2.55, 49.01, 'europe', 42],
  ['FRA', 'Frankfurt', 'فرانكفورت', 'Germany', 'ألمانيا', 8.57, 50.04, 'europe', 30],
  ['MAN', 'Manila', 'مانيلا', 'Philippines', 'الفلبين', 120.98, 14.6, 'asia', 64],
  ['PEK', 'Beijing', 'بكين', 'China', 'الصين', 116.4, 39.9, 'asia', 12, true],
  ['CAN', 'Guangzhou', 'قوانغتشو', 'China', 'الصين', 113.26, 23.13, 'asia', 10],
  ['NRT', 'Tokyo', 'طوكيو', 'Japan', 'اليابان', 140.39, 35.77, 'asia', 0, true],
  ['ICN', 'Seoul', 'سيول', 'South Korea', 'كوريا الجنوبية', 126.45, 37.46, 'asia', 0, true],
  ['JFK', 'New York', 'نيويورك', 'United States', 'الولايات المتحدة', -73.78, 40.64, 'americas', 14],
  ['GRU', 'São Paulo', 'ساو باولو', 'Brazil', 'البرازيل', -46.47, -23.43, 'americas', 0, true],
  ['ADD', 'Addis Ababa', 'أديس أبابا', 'Ethiopia', 'إثيوبيا', 38.8, 8.98, 'africa', 35],
  ['NBO', 'Nairobi', 'نيروبي', 'Kenya', 'كينيا', 36.93, -1.32, 'africa', 12, true],
  ['TAS', 'Tashkent', 'طشقند', 'Uzbekistan', 'أوزبكستان', 69.28, 41.31, 'asia', 8, true, true],
  ['ALA', 'Almaty', 'ألماتي', 'Kazakhstan', 'كازاخستان', 76.95, 43.24, 'asia', 4, true],
  ['JNB', 'Johannesburg', 'جوهانسبرغ', 'South Africa', 'جنوب أفريقيا', 28.24, -26.14, 'africa', 6, true],
  ['MAD', 'Madrid', 'مدريد', 'Spain', 'إسبانيا', -3.57, 40.49, 'europe', 8, true],
]
export const DESTINATIONS: Destination[] = DEST_ROWS.map(([id, ce, ca, ke, ka, lng, lat, market, weeklyFlights, opportunity, hajjSource]) => ({
  id,
  city: L(ce, ca),
  country: L(ke, ka),
  coordinates: [lng, lat],
  market,
  weeklyFlights,
  opportunity: opportunity || undefined,
  hajjSource: hajjSource || undefined,
}))

/**
 * Published national targets (Saudi Aviation Strategy, gaca.gov.sa) and published 2025 results (GACA news, 2026).
 * These are the only figures in the app that are not synthetic.
 */
export const PUBLISHED = {
  targets2030: { passengersM: 330, destinations: 250, cargoMt: 4.5 },
  results2025: { passengersM: 140.9, intlM: 76, domM: 65, flights: 980_400, intlDestinations: 176, cargoMt: 1.18, jedDailyAvg: 146_000, jedUtilisation: 1.07, medUtilisation: 1.37, dmmUtilisation: 1.12 },
  hajj1446: { airPassengersM: 19, flights: 128_000, pilgrimsByAir: 1_400_000, haramainPilgrims: 253_000 },
  sources: [
    { id: 'PUB-SAS', title: L('Saudi Aviation Strategy (GACA)', 'الاستراتيجية الوطنية للطيران (الهيئة العامة للطيران المدني)'), url: 'https://gaca.gov.sa/en/Saudi-Aviation-Strategy' },
    { id: 'PUB-2025', title: L('GACA: Saudi aviation 2025 results (140.9M passengers)', 'الهيئة: نتائج الطيران 2025 (140.9 مليون مسافر)'), url: 'https://gaca.gov.sa/en/News/saudi-aviation-growth-2025-140-million-passengers' },
    { id: 'PUB-HAJJ1446', title: L('GACA: Hajj 1446 air operations', 'الهيئة: العمليات الجوية لموسم حج 1446'), url: 'https://gaca.gov.sa/en/News/gaca-19-million-air-passengers-hajj-1446' },
  ],
}
