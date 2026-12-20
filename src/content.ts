/**
 * Offline guide content for the Guides page. Plain data only: views.tsx renders it.
 * Crop facts that the model already holds (crops[c].plant, feed, scout, harvest, store, range,
 * source) are not repeated here; this file adds what the model lacks.
 *
 * Tone: planning assumptions in plain English. No pesticide products or doses and no fertilizer
 * rates; where a figure depends on variety or place, say so.
 */
import type { Crop } from './model'

export type Topic = 'start' | 'crops' | 'seasons' | 'pests' | 'safety' | 'storage' | 'records' | 'help'
export const topics: { id: Topic; label: string }[] = [
  { id: 'start', label: 'Getting started' },
  { id: 'crops', label: 'Crops' },
  { id: 'seasons', label: 'Seasons' },
  { id: 'pests', label: 'Pests & disease' },
  { id: 'safety', label: 'Spray safety' },
  { id: 'storage', label: 'Storage' },
  { id: 'records', label: 'Records & profit' },
  { id: 'help', label: 'FAQ & glossary' },
]

export type Block = {
  /** Sub-heading. */
  h?: string
  p?: string
  list?: string[]
  /** A caution shown with a warning style. */
  warn?: string
  /** Definition list: [term, explanation]. */
  terms?: [string, string][]
}
export type Source = { label: string; url: string }
export type Guide = {
  id: string
  topic: Topic
  title: string
  summary: string
  blocks: Block[]
  /** Ids of other guides (or crop guides, see cropGuideId) worth reading next. */
  related?: string[]
  sources?: Source[]
}

/** Latitude bands used by the model's `seasonal()`. */
export type Band = 'northern' | 'central' | 'southern'
export const bands: { id: Band; label: string; hint: string }[] = [
  { id: 'northern', label: 'North', hint: 'Sudan and Sahel savanna, roughly north of Kaduna' },
  { id: 'central', label: 'Middle Belt', hint: 'Guinea savanna, roughly Minna to Makurdi' },
  { id: 'southern', label: 'South', hint: 'Forest and derived savanna, two rainy seasons' },
]
/** Months are 1–12. An empty `sow` list means the crop is not commonly grown in that band. */
export type Months = { sow: number[]; harvest: number[]; note?: string }
export type CropNotes = {
  group: 'Cereal' | 'Root and tuber' | 'Legume' | 'Vegetable'
  intro: string
  land: string
  spacing: string
  weeds: string
  mistakes: string[]
  calendar: Record<Band, Months>
  related?: string[]
}

export const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export const cropGuideId = (c: string) => 'crop-' + c.toLowerCase()

export const NIMET: Source = { label: 'Nigerian Meteorological Agency (NiMet)', url: 'https://nimet.gov.ng/' }
const IITA: Source = { label: 'IITA · International Institute of Tropical Agriculture', url: 'https://www.iita.org/' }
const NAERLS: Source = { label: 'NAERLS · National Agricultural Extension and Research Liaison Services', url: 'https://naerls.gov.ng/' }
const FAO: Source = { label: 'FAO · Food and Agriculture Organization', url: 'https://www.fao.org/' }

export const cropNotes: Record<Crop, CropNotes> = {
  Maize: {
    group: 'Cereal',
    intro:
      'A staple and cash crop across Nigeria. It needs steady moisture around flowering and responds strongly to good weed control and timely feeding.',
    land: 'Clear and plough or ridge the land before the rains settle. Avoid low spots that hold water.',
    spacing:
      'Rows about 75 cm apart are common, with one plant every 20–25 cm or two plants every 50 cm. Follow the seed supplier’s advice for your variety.',
    weeds:
      'Keep the field weed-free for the first 6–8 weeks. Two weedings, around 3 and 6 weeks after planting, are common. Watch for Striga (witchweed) in the savanna.',
    mistakes: [
      'Planting after the first heavy shower instead of waiting for steady rains.',
      'Weeding late, after weeds have already competed with young plants.',
      'Drying cobs or grain on bare ground, which raises the risk of mould and aflatoxin.',
      'Storing grain before it is properly dry.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [9, 10] },
      central: { sow: [4, 5], harvest: [8, 9], note: 'A later planting in July is also used in some areas.' },
      southern: { sow: [3, 4, 8], harvest: [7, 11], note: 'Two seasons: early (March–April) and late (August).' },
    },
    related: ['pests-scouting', 'storage-drying', 'storage-aflatoxin'],
  },
  Cassava: {
    group: 'Root and tuber',
    intro:
      'A hardy root crop that tolerates poor soils and dry spells once established. Most of the work is in clean planting material and early weed control.',
    land: 'Plough, ridge or mound the soil. Ridges or mounds help drainage on heavy soils.',
    spacing:
      'About 1 m by 1 m is common (around 10,000 stands per hectare). Use healthy stem cuttings about 20–25 cm long with several nodes, planted slanting or upright.',
    weeds:
      'Weed early and often in the first 3–4 months until the canopy closes. Later weeds matter less.',
    mistakes: [
      'Taking cuttings from plants with mosaic or other disease symptoms.',
      'Letting cuttings dry out in the sun before planting.',
      'Neglecting weeds in the first three months.',
      'Lifting roots before transport or processing is arranged: roots spoil within a few days.',
    ],
    calendar: {
      northern: { sow: [5, 6, 7], harvest: [], note: 'Harvest 9–18 months after planting, depending on variety.' },
      central: { sow: [4, 5, 6], harvest: [], note: 'Harvest 9–18 months after planting, depending on variety.' },
      southern: { sow: [3, 4, 5, 9, 10], harvest: [], note: 'Harvest 9–18 months after planting, depending on variety.' },
    },
    related: ['pests-scouting', 'pests-signs'],
  },
  Rice: {
    group: 'Cereal',
    intro:
      'Grown in lowland (flooded or wet) fields and on upland fields. Water control and timely transplanting or weeding drive yield.',
    land: 'For lowland rice, build bunds and level the plot so water stands evenly. Puddle the soil before transplanting.',
    spacing:
      'Transplanted rice is often set at about 20 cm by 20 cm with 2–3 seedlings per hill. Seedlings are usually moved from the nursery at 2–3 weeks. Direct-seeded rice is drilled in rows.',
    weeds:
      'Good water depth suppresses many weeds in lowland fields. Weed early; upland rice needs more weeding than lowland rice.',
    mistakes: [
      'Uneven land, leaving dry patches and deep spots in the same plot.',
      'Transplanting old seedlings.',
      'Harvesting late, which causes grain to shatter and lowers milling quality.',
      'Drying paddy on the road or bare soil, which adds stones and dirt.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [10, 11], note: 'Irrigated dry-season rice is also planted around November–January.' },
      central: { sow: [5, 6], harvest: [9, 10] },
      southern: { sow: [4, 5], harvest: [8, 9] },
    },
    related: ['storage-drying', 'pests-scouting'],
  },
  Tomato: {
    group: 'Vegetable',
    intro:
      'A high-value crop with high risk. Most tomato in the north is grown in the dry season under irrigation; rainy-season tomato faces more disease.',
    land: 'Raise a nursery on clean soil. Prepare well-drained beds or ridges with a reliable water supply.',
    spacing:
      'Transplant at about 3–5 weeks when seedlings have 4–6 true leaves. Rows of 60–75 cm and plants 45–60 cm apart are common; adjust for variety and staking.',
    weeds: 'Keep beds clean, especially in the first month after transplanting. Mulch helps where available.',
    mistakes: [
      'Planting tomato after tomato, pepper or garden egg on the same land.',
      'Overhead watering late in the day, which keeps leaves wet and favours disease.',
      'Ignoring the first signs of Tuta absoluta (leaf miner) until damage is severe.',
      'Packing fruit too deep in baskets, which crushes the bottom layers.',
    ],
    calendar: {
      northern: { sow: [9, 10], harvest: [1, 2, 3], note: 'Dry-season crop under irrigation; nursery sowing shown.' },
      central: { sow: [8, 9], harvest: [11, 12, 1], note: 'Mostly late-season or irrigated.' },
      southern: { sow: [3, 4, 9], harvest: [6, 7, 12], note: 'Rainy-season tomato needs extra disease scouting.' },
    },
    related: ['pests-signs', 'safety-spraying', 'storage-fresh'],
  },
  Yam: {
    group: 'Root and tuber',
    intro:
      'A valued food and cash crop grown mainly in the Middle Belt and south. Seed yam is a large part of the cost, so healthy setts matter.',
    land: 'Make large mounds or ridges in loose, well-drained soil. Avoid waterlogged sites.',
    spacing:
      'Mounds or ridges about 1 m apart are common. Plant whole seed yams or setts cut from healthy tubers; size depends on variety and local practice.',
    weeds: 'Weed two or three times before the vines cover the ground. Stake vines where possible.',
    mistakes: [
      'Planting setts from rotten or nematode-damaged tubers.',
      'Bruising tubers at harvest, which lets rot start in storage.',
      'Storing yams in a closed, damp room instead of a shaded, airy barn.',
    ],
    calendar: {
      northern: { sow: [4, 5], harvest: [9, 10, 11], note: 'Less common in the far north.' },
      central: { sow: [3, 4], harvest: [8, 9, 10, 11] },
      southern: { sow: [2, 3, 4], harvest: [8, 9, 10, 11], note: 'Some farmers plant in the dry season with mulch.' },
    },
    related: ['storage-fresh'],
  },
  Sorghum: {
    group: 'Cereal',
    intro:
      'A drought-tolerant grain for the savanna. Many local varieties respond to day length, so planting date affects when they flower.',
    land: 'Prepare ridges before planting. Sorghum tolerates poorer soils than maize but still benefits from good preparation.',
    spacing:
      'Rows about 75 cm apart with stands every 20–30 cm are common; thin to two plants per stand. Follow advice for your variety.',
    weeds: 'Weed early. Striga is a major problem in sorghum fields; pull it before it flowers and sets seed.',
    mistakes: [
      'Not thinning, leaving crowded stands that produce small heads.',
      'Letting Striga flower and spread seed for future seasons.',
      'Harvesting heads before the grain is hard.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [10, 11] },
      central: { sow: [5, 6], harvest: [10, 11] },
      southern: { sow: [], harvest: [], note: 'Not commonly grown in the humid south.' },
    },
    related: ['pests-signs', 'storage-drying'],
  },
  Millet: {
    group: 'Cereal',
    intro:
      'Pearl millet is the hardiest cereal for short, dry seasons in the far north and is often intercropped with cowpea or sorghum.',
    land: 'Light, sandy soils suit millet. Plant on ridges or the flat with the first good rains.',
    spacing:
      'Wide spacing is common in dry areas, with rows about 75 cm apart and stands every 30–60 cm. Thin to two or three plants per stand.',
    weeds: 'One or two early weedings are usually enough. Watch for Striga.',
    mistakes: [
      'Planting late in a short season, so the crop runs out of rain.',
      'Not scaring birds as heads fill.',
      'Storing heads damp, which invites mould and insects.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [9, 10] },
      central: { sow: [5, 6], harvest: [8, 9], note: 'Less common than sorghum or maize here.' },
      southern: { sow: [], harvest: [], note: 'Not commonly grown in the humid south.' },
    },
    related: ['storage-drying'],
  },
  Cowpea: {
    group: 'Legume',
    intro:
      'A protein-rich legume that fixes nitrogen. It is often planted later in the season so pods dry after the heaviest rains.',
    land: 'Ridges or flat beds on well-drained soil. Cowpea does poorly in waterlogged ground.',
    spacing:
      'Rows about 75 cm apart with stands every 20–25 cm are common for sole cowpea. Intercropped cowpea is spaced more widely.',
    weeds: 'Weed early, at about 2–3 weeks and again before the canopy closes.',
    mistakes: [
      'Planting so early that pods mature in heavy rain and rot.',
      'Missing flower and pod pests: they can destroy a crop within days.',
      'Storing grain in open sacks, where bruchid weevils multiply.',
    ],
    calendar: {
      northern: { sow: [7, 8], harvest: [10, 11] },
      central: { sow: [7, 8], harvest: [10, 11] },
      southern: { sow: [4, 8, 9], harvest: [7, 11] },
    },
    related: ['pests-scouting', 'storage-hermetic'],
  },
  Groundnut: {
    group: 'Legume',
    intro:
      'A legume grown for nuts, oil and haulms (livestock feed). Clean drying is essential because groundnut is prone to aflatoxin.',
    land: 'Loose, sandy-loam soils let pegs enter the soil and make lifting easier.',
    spacing:
      'Ridges about 75 cm apart with seeds every 20–25 cm, or closer rows on the flat. Plant one or two seeds per hole.',
    weeds: 'Weed early; avoid disturbing pegs once flowering starts.',
    mistakes: [
      'Lifting late, leaving pods in the soil to sprout or rot.',
      'Drying pods on bare ground or in heaps, which favours mould.',
      'Mixing damaged or mouldy nuts with good ones.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [9, 10] },
      central: { sow: [5, 6], harvest: [8, 9] },
      southern: { sow: [4, 5], harvest: [7, 8] },
    },
    related: ['storage-aflatoxin', 'storage-drying'],
  },
  Soybean: {
    group: 'Legume',
    intro:
      'A legume grown mainly in the Middle Belt for oil and feed markets. Seed quality and timely harvest before pods shatter matter most.',
    land: 'Well-drained ridges or flat beds. Where soybean has not been grown before, ask an agro-dealer about seed inoculant.',
    spacing:
      'Rows about 60–75 cm apart with seeds drilled 5–10 cm apart in the row are common. Follow advice for your variety.',
    weeds: 'Weed at about 3 and 6 weeks. Soybean is weak against weeds early on.',
    mistakes: [
      'Using old seed with poor germination: do a simple germination test first.',
      'Harvesting late, so pods shatter in the field.',
      'Threshing too hard, which splits the beans.',
    ],
    calendar: {
      northern: { sow: [6, 7], harvest: [10, 11] },
      central: { sow: [6, 7], harvest: [10, 11] },
      southern: { sow: [5, 6], harvest: [9, 10] },
    },
    related: ['storage-drying'],
  },
}

export const guides: Guide[] = [
  {
    id: 'start-quick',
    topic: 'start',
    title: 'How to use Farmwise',
    summary: 'Set up a farm, add fields, work through tasks and keep records.',
    blocks: [
      {
        list: [
          'Set up your farm. Open the farm menu (your initials, top right) to create a farm and choose the nearest town for local weather.',
          'Add your fields. For each plot, enter its crop, area, planting date and the maturity period from your seed supplier. Farmwise drafts a task plan from these details. Adjust it to your situation.',
          'Work through tasks. Tick a task when it is done or move it to another day. Overdue tasks are marked on the calendar and on field cards.',
          'Keep records. Use Log activity for expenses, sales, harvests and observations. On the Records page you can filter them, see totals per field and export a spreadsheet file.',
          'Back up regularly. Your farm is stored only in this browser. Export a backup from the farm menu.',
        ],
      },
      {
        h: 'What the estimates mean',
        p: 'Growth stages and harvest dates are worked out from days since planting and the maturity period you entered. They do not see your plants. Walk the field before acting.',
      },
    ],
    related: ['start-backup', 'records-keeping'],
  },
  {
    id: 'start-backup',
    topic: 'start',
    title: 'Offline use and backups',
    summary: 'What works without a connection and how to keep your records safe.',
    blocks: [
      {
        p: 'After the first online visit to the installed app, you can open fields, tick tasks, read guides and keep records offline. The weather forecast needs a connection to update.',
      },
      {
        h: 'Keep a backup',
        list: [
          'Each farm is stored only in this browser on this phone.',
          'Use Export backup in the farm menu every week or two, and always before clearing browser data or changing phones.',
          'Keep the backup file somewhere else too: send it to yourself or copy it to another device.',
          'Import adds a separate copy of the farm; it does not overwrite the one you have.',
        ],
      },
      {
        warn: 'Clearing browser data, “cleaning” apps and some phone resets delete your farm. Only a backup file can bring it back.',
      },
    ],
  },
  {
    id: 'season-onset',
    topic: 'seasons',
    title: 'Knowing when the rains have started',
    summary: 'Avoid planting on a false start; check the seasonal forecast.',
    blocks: [
      {
        p: 'One heavy shower is not the start of the season. A false start, followed by a dry spell of two or three weeks, can kill young seedlings and waste seed.',
      },
      {
        h: 'Signs the season has settled',
        list: [
          'Several good rains over one to two weeks, not a single storm.',
          'Soil that is moist to about a hand’s depth when you dig.',
          'Neighbours and extension workers in your area starting to plant.',
          'The NiMet Seasonal Climate Prediction for your state agrees.',
        ],
      },
      {
        h: 'Dry spells and the end of the rains',
        p: 'Choose a variety whose maturity period fits the rain left in the season. In the north the season is short, so late planting needs an early-maturing variety. NiMet also publishes expected dry spells and cessation dates for each state.',
      },
      {
        warn: 'The 7-day forecast in Farmwise cannot tell you when the season starts. Use it for day-to-day field work only.',
      },
    ],
    related: ['season-calendar'],
    sources: [NIMET],
  },
  {
    id: 'season-calendar',
    topic: 'seasons',
    title: 'Planting calendar by region',
    summary: 'Broad sowing and harvest months for each crop in the north, Middle Belt and south.',
    blocks: [
      {
        p: 'These months are a broad planning guide only. Rains start earlier in the south and later in the north, and they vary from year to year and between nearby areas. Confirm with NiMet and your local extension service before planting.',
      },
    ],
    related: ['season-onset'],
    sources: [NIMET],
  },
  {
    id: 'pests-scouting',
    topic: 'pests',
    title: 'How to scout a field',
    summary: 'A simple walk that finds problems early, before they spread.',
    blocks: [
      {
        p: 'Scouting means walking the field on a regular day each week and looking closely at plants. Problems found early are cheaper to deal with.',
      },
      {
        h: 'A simple routine',
        list: [
          'Walk in a W or zig-zag across the whole field, not just along the edge.',
          'Stop at five to ten places and look at several plants at each stop.',
          'Check the tops and undersides of leaves, the stem, the growing point and any flowers, pods or cobs.',
          'Note what you see, how many plants are affected and where. Log it as an Observation in Farmwise.',
          'Take a clear photo of anything you do not recognise to show an extension worker or agro-dealer.',
        ],
      },
      {
        h: 'Before you spray',
        list: [
          'Confirm what the problem is. Spraying the wrong product wastes money and harms helpful insects.',
          'Ask whether the damage is spreading and large enough to cost more than the treatment.',
          'Consider other options first: removing affected plants, hand-picking, weeding, or better drainage.',
        ],
      },
    ],
    related: ['pests-signs', 'safety-spraying'],
    sources: [IITA, NAERLS],
  },
  {
    id: 'pests-signs',
    topic: 'pests',
    title: 'Common signs and what they may mean',
    summary: 'A first guide to leaf, stem and fruit symptoms. Confirm before acting.',
    blocks: [
      {
        warn: 'Many problems look alike. Use this list to decide what to check, then confirm with an extension worker before treating.',
      },
      {
        terms: [
          [
            'Ragged holes and sawdust-like droppings in the maize whorl',
            'Often caterpillars such as fall armyworm. Check several plants; young larvae are easier to manage.',
          ],
          [
            'Purple-flowered weeds attached to cereal roots, stunted crop',
            'Striga (witchweed). Pull before it flowers; rotation with legumes helps over time.',
          ],
          [
            'Yellow-green mottled, twisted cassava leaves',
            'May be cassava mosaic disease. Do not take cuttings from these plants.',
          ],
          [
            'Tomato leaves with pale tunnels or blotches, holes in fruit',
            'Possibly Tuta absoluta (tomato leaf miner). Remove badly affected leaves and fruit.',
          ],
          [
            'Plants wilting in moist soil, often in patches',
            'May be a root or stem disease, such as bacterial wilt in tomato. Remove affected plants and avoid moving soil from those spots.',
          ],
          [
            'Yellowing of older, lower leaves first',
            'Often a nutrient shortage such as nitrogen, or waterlogging. Compare with healthy plants and discuss with an adviser.',
          ],
          [
            'Cowpea flowers dropping, pods with holes',
            'Flower thrips or pod borers are likely. Scout at flowering; damage builds quickly.',
          ],
          [
            'Groundnut plants stunted and bushy with yellow or mottled leaves',
            'May be groundnut rosette, spread by aphids. Early planting and good plant stands reduce it.',
          ],
          [
            'Grey-white or brown spots on rice leaves, broken necks',
            'May be rice blast. Note how widespread it is and seek advice quickly.',
          ],
        ],
      },
    ],
    related: ['pests-scouting'],
    sources: [IITA],
  },
  {
    id: 'safety-spraying',
    topic: 'safety',
    title: 'Spraying safely',
    summary: 'Protect yourself, your family and your buyers when using farm chemicals.',
    blocks: [
      {
        warn: 'Always read and follow the product label. The label is the legal guide to rates, protective clothing and waiting periods.',
      },
      {
        h: 'Before spraying',
        list: [
          'Buy from a registered dealer. Avoid unlabelled or repacked products.',
          'Check the sprayer for leaks and wash it with clean water.',
          'Wear long sleeves, long trousers, boots, gloves and eye protection; add a mask if the label says so.',
          'Keep children, pregnant women and animals away from mixing and spraying.',
        ],
      },
      {
        h: 'While spraying',
        list: [
          'Spray in calm weather, usually early morning or late afternoon. Do not spray in strong wind or when rain is expected.',
          'Walk so the wind carries spray away from you.',
          'Never eat, drink or smoke while mixing or spraying.',
          'Do not clear a blocked nozzle by blowing on it.',
        ],
      },
      {
        h: 'After spraying',
        list: [
          'Wash yourself and your clothes, separately from household washing.',
          'Respect the waiting period on the label before harvest and before people re-enter the field.',
          'Store chemicals locked away, in the original container, away from food and water.',
          'Never use empty chemical containers for water, food or palm oil. Puncture them and dispose of them as the label says.',
        ],
      },
      {
        warn: 'If someone feels dizzy, sick or has trouble breathing after contact with a chemical, move them to fresh air, wash the skin and go to a clinic with the product label.',
      },
    ],
    related: ['pests-scouting'],
    sources: [FAO],
  },
  {
    id: 'storage-drying',
    topic: 'storage',
    title: 'Drying grain and legumes',
    summary: 'Dry crops properly before storage to avoid mould, insects and weight loss.',
    blocks: [
      {
        list: [
          'Dry on tarpaulins, mats or a raised platform, never on bare soil or the road.',
          'Spread thinly and turn several times a day. Cover at night and before rain.',
          'Dry grain is hard and cracks cleanly when bitten.',
          'Salt test: shake a handful of grain with a spoon of dry salt in a dry, closed bottle and wait about 15 minutes. If salt sticks to the inside of the bottle, the grain is still too wet. This is a rough check, not a moisture meter.',
          'Safe moisture levels vary by crop and buyer; cereal grain is commonly stored at about 12–13%. Ask your buyer or extension service.',
        ],
      },
    ],
    related: ['storage-aflatoxin', 'storage-hermetic'],
    sources: [FAO],
  },
  {
    id: 'storage-aflatoxin',
    topic: 'storage',
    title: 'Aflatoxin: what it is and how to reduce it',
    summary: 'A poison from moulds on maize, groundnut and other crops. Prevention starts in the field.',
    blocks: [
      {
        p: 'Aflatoxin is produced by moulds that grow on maize, groundnut, sorghum and other crops, especially when they are damaged or stored damp. It cannot be seen, smelt or cooked out, and it harms people and livestock.',
      },
      {
        h: 'Reduce the risk',
        list: [
          'Harvest on time; do not leave the crop in the field through rains.',
          'Avoid damaging grain and pods during harvest and threshing.',
          'Dry quickly and fully, off the ground.',
          'Sort out mouldy, discoloured, shrivelled or broken grain and nuts.',
          'Store in clean, dry bags on pallets, away from walls and the floor.',
        ],
      },
      {
        warn: 'Do not eat, sell or feed mouldy grain or nuts to animals. Ask an extension worker about biocontrol products approved in Nigeria.',
      },
    ],
    related: ['storage-drying'],
    sources: [IITA],
  },
  {
    id: 'storage-hermetic',
    topic: 'storage',
    title: 'Storing grain in hermetic bags',
    summary: 'Airtight bags keep insects in check without chemicals.',
    blocks: [
      {
        p: 'Hermetic (airtight) bags use layers of plastic liner inside a woven bag. Insects trapped inside use up the oxygen and stop feeding. They work well for cowpea, maize and other dry grain.',
      },
      {
        list: [
          'Use only well-dried, clean grain.',
          'Fill the inner liner fully, squeeze out the air, twist and tie each layer tightly.',
          'Store off the floor, away from rats and sharp objects. A small hole lets air in and stops the bag working.',
          'Open as little as possible; each opening lets fresh air in.',
        ],
      },
    ],
    related: ['storage-drying'],
  },
  {
    id: 'storage-fresh',
    topic: 'storage',
    title: 'Handling tubers and fresh produce',
    summary: 'Yam, cassava and tomato spoil quickly if bruised or kept hot.',
    blocks: [
      {
        list: [
          'Harvest in the cool of the morning and keep produce in shade.',
          'Handle gently: bruises and cuts let rot in.',
          'Store yams in a shaded, airy barn or rack, not in a closed damp room. Check regularly and remove rotting tubers.',
          'Cassava roots spoil within two or three days of lifting: plan processing or sale first.',
          'Pack tomatoes in shallow crates rather than deep baskets, and sell or process quickly.',
        ],
      },
    ],
  },
  {
    id: 'records-keeping',
    topic: 'records',
    title: 'What to record and why',
    summary: 'Good records show which fields and crops actually pay.',
    blocks: [
      {
        list: [
          'Log every cost, including small ones: transport, food for workers, bags and repairs add up.',
          'Choose an expense type so you can see where money goes.',
          'When you sell, enter the weight sold as well as the amount, so Farmwise can show your price per kg.',
          'Log the harvest weight for each field to see your yield per hectare.',
          'Use Observations for pests, dry spells, flooding and other events. They explain good and bad seasons later.',
          'Record on the day if you can. Memory fades quickly.',
        ],
      },
    ],
    related: ['records-profit'],
  },
  {
    id: 'records-profit',
    topic: 'records',
    title: 'Working out profit',
    summary: 'Gross margin, cost per kg and comparing fields.',
    blocks: [
      {
        terms: [
          ['Balance (gross margin)', 'Sales minus the costs you logged. During the season it is usually negative because costs come before sales.'],
          ['Cost per hectare', 'Total costs for a field divided by its area. Useful for comparing fields of different sizes.'],
          ['Cost per kg', 'Total costs divided by the kg harvested. If your selling price per kg is below this, the crop lost money.'],
          ['Price per kg', 'Sales divided by the kg sold. Compare it with market prices and with other buyers.'],
        ],
      },
      {
        p: 'These figures only cover what you log. Your own and your family’s labour, land you own, and tools used for many seasons are not counted unless you add them.',
      },
    ],
    related: ['records-keeping'],
  },
  {
    id: 'help-faq',
    topic: 'help',
    title: 'Frequently asked questions',
    summary: 'Short answers to common questions about Farmwise.',
    blocks: [
      {
        h: 'Why is the growth stage wrong for my crop?',
        p: 'It is an estimate from the planting date and maturity period only. Edit the field to correct either, or trust what you see in the field.',
      },
      {
        h: 'Can I use Farmwise without data?',
        p: 'Yes. After the first online visit, fields, tasks, records and guides all work offline. The weather forecast needs a connection to update; the last saved forecast is still shown offline for up to 3 days.',
      },
      {
        h: 'I changed phones. Where is my farm?',
        p: 'Farms are stored on each phone separately. Import the backup file you exported from the old phone.',
      },
      {
        h: 'Why does the plan not give fertilizer rates?',
        p: 'The right rate depends on soil, variety, previous crops and prices. Farmwise reminds you when to review feeding; confirm the rate with a soil test and an extension worker.',
      },
      {
        h: 'How do I start the next season on the same field?',
        p: 'Mark the season harvested from the field panel. Your records are kept. Then start a new season for that plot with its new planting date.',
      },
      {
        h: 'Can several people use the same farm?',
        p: 'Not at the same time on different phones. You can share a backup file, but changes on one phone do not reach the other.',
      },
    ],
    related: ['start-backup'],
  },
  {
    id: 'help-glossary',
    topic: 'help',
    title: 'Glossary',
    summary: 'Words used in Farmwise and in the guides.',
    blocks: [
      {
        terms: [
          ['Est. stage', 'An estimated growth stage worked out only from days since planting and the maturity period you entered. Check the field before acting.'],
          ['Est. harvest', 'Planting date plus the maturity period. Weather, variety and management can move the real date by weeks.'],
          ['Maturity period', 'Days from planting (or nursery sowing) to harvest for your variety. Use the figure from your seed supplier.'],
          ['Overdue', 'An open task whose date is before today (Nigerian time).'],
          ['Rainfed / Irrigated', 'Rainfed fields depend on rainfall; irrigated fields have a managed water supply. This changes the planting advice shown.'],
          ['Cash balance', 'Sales minus expenses for the records shown. It only covers what you have logged.'],
          ['kg/ha', 'Kilograms harvested per hectare: harvest weight for a field divided by its area.'],
          ['Hectare (ha)', '10,000 square metres, for example 100 m by 100 m. About 2.5 acres.'],
          ['Top dressing', 'Fertilizer applied beside growing plants after planting, usually nitrogen.'],
          ['Scouting', 'Walking the field regularly to look for pests, disease, weeds and other problems.'],
          ['IPM', 'Integrated pest management: combining good practice, monitoring and, only when needed, careful use of chemicals.'],
          ['PPE', 'Personal protective equipment: gloves, boots, long clothing, eye protection and masks.'],
          ['Striga (witchweed)', 'A parasitic weed with purple flowers that attaches to the roots of cereals and some legumes.'],
          ['Aflatoxin', 'A poison made by moulds on stored or damaged crops such as maize and groundnut.'],
          ['Hermetic bag', 'An airtight storage bag that stops insects without chemicals.'],
          ['Sett', 'A piece of yam tuber used for planting.'],
          ['Thinning', 'Removing extra seedlings so the remaining plants have room to grow.'],
          ['Gross margin', 'Sales minus the direct costs of growing the crop.'],
        ],
      },
    ],
  },
]

/** All searchable text of a guide, lower-cased. */
export function guideText(g: Guide): string {
  return [
    g.title,
    g.summary,
    ...g.blocks.flatMap((b) => [b.h, b.p, b.warn, ...(b.list ?? []), ...(b.terms ?? []).flat()]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}
