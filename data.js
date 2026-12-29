/**
 * Tacloban DRR — Public Configuration & Reference Data (No Admin)
 */

const APP_CONFIG = {
  CITY_CENTER: [11.2421, 125.0014],
  CITY_ZOOM: 13,
  STORM_CENTER: [12.3, 125.0],
  STORM_ZOOM: 6,
  CARTO_API_KEY: "", // Optional: leave blank for zero-key OpenStreetMap dark mode
  OPEN_METEO_URL: "https://api.open-meteo.com/v1/forecast",
  RAINVIEWER_URL: "https://api.rainviewer.com/public/weather-maps.json",
  OSRM_FOOT_URL: "https://router.project-osrm.org/route/v1/foot",
};

// Official Philippine Area of Responsibility (PAR) bounding polygon
const PAR_BOUNDARY = [
  [5, 115],
  [15, 115],
  [21, 120],
  [25, 120],
  [25, 135],
  [5, 135],
  [5, 115],
];

// Live monitoring reference stations across the Philippines (Eastern Seaboard priority)
const PH_STATIONS = [
  { id: "tacloban", name: "Tacloban", lat: 11.2421, lng: 125.0014 },
  { id: "guiuan", name: "Guiuan", lat: 11.0333, lng: 125.7247 },
  { id: "borongan", name: "Borongan", lat: 11.6081, lng: 125.4319 },
  { id: "catarman", name: "Catarman", lat: 12.4989, lng: 124.6377 },
  { id: "ormoc", name: "Ormoc", lat: 11.005, lng: 124.6075 },
  { id: "maasin", name: "Maasin", lat: 10.1335, lng: 124.8447 },
  { id: "virac", name: "Virac", lat: 13.5848, lng: 124.2374 },
  { id: "legazpi", name: "Legazpi", lat: 13.1391, lng: 123.7438 },
  { id: "surigao", name: "Surigao", lat: 9.789, lng: 125.4958 },
  { id: "cebu", name: "Cebu", lat: 10.3157, lng: 123.8854 },
  { id: "roxas", name: "Roxas", lat: 11.5853, lng: 122.7511 },
  { id: "manila", name: "Manila", lat: 14.5995, lng: 120.9842 },
  { id: "aparri", name: "Aparri", lat: 18.3563, lng: 121.6378 },
  { id: "davao", name: "Davao", lat: 7.1907, lng: 125.4553 },
];

// Official external weather & typhoon trackers
const OFFICIAL_STORM_LINKS = [
  {
    title: "PAGASA Tropical Cyclone Bulletin",
    sub: "Official PH signals, storm track & warnings",
    url: "https://www.pagasa.dost.gov.ph/tropical-cyclone/severe-weather-bulletin",
  },
  {
    title: "Zoom Earth — Live Typhoon Map",
    sub: "Real-time satellite imagery & storm cone",
    url: "https://zoom.earth/",
  },
  {
    title: "Windy — Live Wind & Rain (Tacloban)",
    sub: "ECMWF wind gusts, pressure & storm path",
    url: "https://www.windy.com/11.242/125.001?rain,11.242,125.001,6",
  },
  {
    title: "UP NOAH Flood & Surge Maps",
    sub: "Official hazard overlays for Tacloban City",
    url: "https://noah.up.edu.ph/",
  },
];

// Smart severity options matched strictly to Incident Type (prevents invalid combinations)
const REPORT_SEVERITY_OPTIONS = {
  "Flooded Road": [
    "Ankle-deep (~15 cm)",
    "Knee-deep (~45 cm)",
    "Waist-deep (~90 cm)",
    "Chest-deep / Impassable",
  ],
  "Blocked Drain": [
    "Minor clog / Ponding",
    "Ankle-deep overflow (~15 cm)",
    "Knee-deep overflow (~45 cm)",
    "Severe flooding / Impassable",
  ],
  "Fallen Tree/Pole": [
    "Passable (1 lane blocked)",
    "Impassable (Road blocked)",
    "Downed power line (DANGER)",
  ],
  "Damaged Bridge": [
    "Cracks / Caution advised",
    "Light vehicles only",
    "Impassable / Collapsed",
  ],
};

// Evacuation Centers — sample reference statuses; verify live status with CDRRMO
const DEFAULT_CENTERS = [
  {
    id: "ec-astrodome",
    name: "Tacloban City Convention Center (Astrodome)",
    barangay: "Brgy. 63 / Sagkahan District",
    lat: 11.2217,
    lng: 125.005,
    status: "OPEN",
    occupancy: 820,
    capacity: 2500,
    notes:
      "Primary city shelter. Reference data — confirm live availability with CDRRMO.",
  },
  {
    id: "ec-cityhall",
    name: "Kanhuraw Hill Command Hub",
    barangay: "Brgy. 25 / Kanhuraw Hill",
    lat: 11.2437,
    lng: 125.008,
    status: "NEAR FULL",
    occupancy: 340,
    capacity: 400,
    notes: "Adjacent to Tacloban City Hall. Reference status only.",
  },
  {
    id: "ec-sagkahan",
    name: "Sagkahan High School Evacuation Site",
    barangay: "Brgy. 61-64 / Sagkahan",
    lat: 11.2278,
    lng: 125.0018,
    status: "OPEN",
    occupancy: 210,
    capacity: 600,
    notes: "Multi-storey classrooms (approx. coordinates — verify locally).",
  },
  {
    id: "ec-utap",
    name: "Utap Barangay Covered Court",
    barangay: "Brgy. 110 / Utap",
    lat: 11.2335,
    lng: 124.9965,
    status: "OPEN",
    occupancy: 120,
    capacity: 350,
    notes: "Elevated inland staging site (approx. coordinates).",
  },
  {
    id: "ec-fatima",
    name: "Fatima Village Community Shelter",
    barangay: "Brgy. 75-77 / Fatima Village",
    lat: 11.2155,
    lng: 125.0128,
    status: "NEAR FULL",
    occupancy: 280,
    capacity: 350,
    notes: "Monitor storm-surge advisories along coast (approx. coordinates).",
  },
  {
    id: "ec-sanjose",
    name: "San Jose Coastal Holding Point",
    barangay: "Brgy. 88 / San Jose",
    lat: 11.2098,
    lng: 125.0252,
    status: "FULL",
    occupancy: 400,
    capacity: 400,
    notes:
      "Coastal holding site; prioritize inland shelters during storm surge.",
  },
];

// Illustrative flood / storm-surge polygons — verify against official NOAH / CDRRMO maps
const HAZARD_ZONES = [
  {
    id: "hz-naganaga",
    name: "Naga-Naga / Anibong High Flood & Surge Zone",
    level: "high",
    description:
      "Illustrative high-risk coastal & creek zone. Pre-emptive evacuation advised during heavy rain.",
    coords: [
      [11.2528, 124.9805],
      [11.2512, 124.9922],
      [11.2422, 124.9935],
      [11.2395, 124.9818],
    ],
  },
  {
    id: "hz-downtown-coast",
    name: "Panalaron / Downtown Storm-Surge Strip",
    level: "moderate",
    description:
      "Illustrative moderate storm-surge watch zone along Cancabato & Panalaron waterfront.",
    coords: [
      [11.2478, 125.0022],
      [11.2465, 125.0108],
      [11.2355, 125.0096],
      [11.2368, 125.0018],
    ],
  },
  {
    id: "hz-sanjose-coast",
    name: "San Jose Shoreline Surge Zone",
    level: "high",
    description:
      "Illustrative high storm-surge vulnerability area near eastern coast.",
    coords: [
      [11.2195, 125.0195],
      [11.2188, 125.0298],
      [11.2028, 125.0285],
      [11.2045, 125.0185],
    ],
  },
];

const DEFAULT_REPORTS = [
  {
    id: "rep-sample-1",
    type: "Flooded Road",
    depth: "Knee-deep (~45 cm)",
    barangay: "Brgy. 71 / Naga-Naga",
    note: "Sample report — slow passage for low vehicles near drainage junction.",
    lat: 11.2455,
    lng: 124.9875,
    upvotes: 6,
    createdAt: "2026-12-29T12:00:00Z",
  },
  {
    id: "rep-sample-2",
    type: "Blocked Drain",
    depth: "Ankle-deep overflow (~15 cm)",
    barangay: "Brgy. 60 / Sagkahan",
    note: "Sample report — debris buildup beside road culvert.",
    lat: 11.2248,
    lng: 125.0042,
    upvotes: 2,
    createdAt: "2026-12-29T13:15:00Z",
  },
];

const EMERGENCY_HOTLINES = [
  {
    name: "National Emergency Hotline",
    number: "911",
    tel: "911",
    note: "24/7 Police, Fire, Medical & Rescue",
  },
  {
    name: "Tacloban City CDRRMO",
    number: "0962-146-1947",
    tel: "09621461947",
    note: "Disaster Risk Reduction & Management",
  },
  {
    name: "TACRU (Rescue Unit)",
    number: "0923-880-0245",
    tel: "09238800245",
    note: "Alt: 0945-785-5469",
  },
  {
    name: "BFP Tacloban Fire Station",
    number: "(053) 325-7123",
    tel: "0533257123",
    note: "Mobile: 0929-347-5028",
  },
  {
    name: "Philippine Red Cross – Leyte",
    number: "(053) 321-3330",
    tel: "0533213330",
    note: "Mobile: 0919-683-0801",
  },
  {
    name: "Tacloban City Police Office",
    number: "(053) 888-0628",
    tel: "0538880628",
    note: "Mobile: 0917-631-7752",
  },
  {
    name: "Tacloban City Hospital",
    number: "(053) 323-8254",
    tel: "0533238254",
    note: "Emergency Medical Care",
  },
];

const GOBAG_ITEMS = [
  {
    id: "gb-water",
    en: "Drinking water (3L per person for 3 days)",
    war: "Tubig nga maiinom (3 ka litro kada tawo para hin 3 ka adlaw)",
  },
  {
    id: "gb-food",
    en: "Ready-to-eat non-perishable food & manual opener",
    war: "Pagkaon nga diri madali madaot ngan manual nga abre-lata",
  },
  {
    id: "gb-meds",
    en: "First aid kit & 7-day maintenance medicines",
    war: "First aid kit ngan 7 ka adlaw nga maintenance nga bulong",
  },
  {
    id: "gb-light",
    en: "Flashlight, extra batteries & headlamp",
    war: "Flashlight, ekstra nga baterya ngan headlamp",
  },
  {
    id: "gb-power",
    en: "Fully charged power bank & phone cables",
    war: "Puno nga power bank ngan charging cable han cellphone",
  },
  {
    id: "gb-radio",
    en: "Battery-operated radio & emergency whistle",
    war: "Radiong de-baterya ngan pito (whistle)",
  },
  {
    id: "gb-docs",
    en: "IDs, medical cards & key documents in waterproof pouch",
    war: "Mga ID ngan importante nga dokumento ha waterproof nga sudlanan",
  },
  {
    id: "gb-cash",
    en: "Small bills cash & coins (ATMs may go offline)",
    war: "Pera nga cash (mga gagmay nga bills ngan sinsilyo)",
  },
  {
    id: "gb-clothes",
    en: "Dry clothes, rain poncho & sturdy footwear",
    war: "Uga nga bado, kapote ngan lig-on nga sapatos o tsinelas",
  },
  {
    id: "gb-hygiene",
    en: "Sanitizer, soap, face masks & wet wipes",
    war: "Alcohol/sanitizer, sabon, face mask ngan wet wipes",
  },
];
