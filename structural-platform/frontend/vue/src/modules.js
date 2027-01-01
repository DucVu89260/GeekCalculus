import { CONNECTION_TYPES } from './connections/catalog.js'
export const moduleGroups = [
  { code: 'loads', title: 'structureLoading', description: 'structureLoadingDescription' },
  { code: 'steel', title: 'structureSteel', description: 'structureSteelDescription' },
  { code: 'concrete', title: 'structureRC', description: 'structureRCDescription' },
]
export const groupTools = {
  steel: [
    { code: 'design', title: 'toolSteelDesign', description: 'steelDescription', route: 'steel' },
    { code: 'cfs', title: 'toolCfsDesign', description: 'cfsDescription', route: 'steel/cfs' },
    { code: 'sap2000-api', title: 'toolSap2000Api', description: 'sap2000ApiDescription', route: 'steel/sap2000-api', external: true },
    { code: 'sap2000-design', title: 'toolSap2000Design', description: 'sap2000DesignDescription', route: 'steel/sap2000-design' },
    { code: 'section-properties', title: 'toolSectionProperties', description: 'analysisDescription', route: 'steel/section-properties' },
    { code: 'library', title: 'toolSteelLibrary', description: 'libraryDescription', route: 'steel/library' },

    { code: 'future', title: 'toolFutureLab', description: 'futureDescription', route: 'steel/future' },
  ],
  concrete: [
    { code: 'design', title: 'toolRCDesign', description: 'concreteDescription', route: 'concrete' },
    { code: 'section-properties', title: 'toolSectionProperties', description: 'analysisDescription', route: 'concrete/section-properties' },
    { code: 'library', title: 'toolRCLibrary', description: 'libraryDescription', route: 'concrete/library' },
    { code: 'future', title: 'toolFutureLab', description: 'futureDescription', route: 'concrete/future' },
  ],
  loads: [
    { code: 's2k', title: 'toolS2k', description: 's2kDescription', route: 'loads/s2k' },
    { code: 'wind', title: 'toolWind', description: 'windDescription', route: 'loads/wind' },
    { code: 'dead', title: 'toolDead', description: 'deadDescription', route: 'loads/dead' },
    { code: 'seismic', title: 'toolSeismic', description: 'seismicDescription', route: 'loads/seismic' },
    { code: 'snow', title: 'toolSnow', description: 'snowDescription', route: 'loads/snow' },
    { code: 'temperature', title: 'toolTemperature', description: 'temperatureDescription', route: 'loads/temperature' },
    { code: 'library', title: 'toolLoadingLibrary', description: 'loadingLibraryDescription', route: 'loads/library' },
  ],
}

// Existing bookmarks continue to reach the same calculators and library.
const legacyRoutes = {
  analysis: 'steel/section-properties',
  library: 'steel/library',
  future: 'steel/future',
  'loads/combo': 'loads/s2k',
  'steel/library/vietnam-location': 'loads/library/vietnam-location',
}
export function resolveModuleRoute(code) {
  const normalized = legacyRoutes[code] ?? code
  if (/^loads\/wind\/[a-z-]+$/.test(normalized)) return { group: moduleGroups.find(g => g.code === 'loads'), tool: { code:'wind',title:'toolWind',description:'windDescription',route:normalized } }
  const [groupCode, toolCode, extra] = String(normalized).split('/')
  if (normalized === 'loads/library/vietnam-location') return { group: moduleGroups.find(g => g.code === 'loads'), tool: { code: 'vietnam-location', title: 'toolVietnamLocation', description: 'vietnamLocationDescription', route: normalized } }
  if (normalized === 'loads/library/notes') return { group: moduleGroups.find(g => g.code === 'loads'), tool: { code: 'personal-pdf-notes', title: 'toolPersonalPdfNotes', description: 'personalPdfNotesDescription', route: normalized } }
  if (['steel/cfs/lapping-node', 'steel/cfs/beam'].includes(normalized)) return { group: moduleGroups.find(g => g.code === 'steel'), tool: groupTools.steel.find(tool => tool.code === 'cfs') }
  if (normalized === 'steel/deckslab') return { group: moduleGroups.find(g => g.code === 'steel'), tool: { code: 'deckslab', title: 'DeckSlab', description: 'Standalone steel floor deck design · SDI', route: 'steel/deckslab' } }
  if (normalized === 'steel/end-plate') return { group: moduleGroups.find(g => g.code === 'steel'), tool: { code: 'end-plate', title: 'toolEndPlate', description: 'endPlateDescription', route: 'steel/end-plate' } }
  if (/^steel\/connection\/[a-z-]+$/.test(normalized)) {
    const id = extra.replaceAll('-', '_')
    return CONNECTION_TYPES.some(c => c.id === id && c.status === 'calculation_available' && id !== 'extended_end_plate') ? { group: moduleGroups.find(g => g.code === 'steel'), tool: { code: 'connection', title: 'toolConnection', description: 'connectionDescription', route: normalized, connection: id } } : null
  }
  if (normalized === 'steel/crane-beam') return { group: moduleGroups.find(g => g.code === 'steel'), tool: { code: 'crane-beam', title: 'Crane Beam', description: 'steelDescription', route: 'steel/crane-beam' } }
  if (normalized === 'steel/library/standards') return { group: moduleGroups.find(g => g.code === 'steel'), tool: { code: 'standards', title: 'toolSteelLibrary', description: 'libraryDescription', route: 'steel/library/standards' } }
  if (extra !== undefined) return null
  const group = moduleGroups.find(item => item.code === groupCode)
  const tool = groupTools[groupCode]?.find(item => item.code === (toolCode || groupTools[groupCode][0].code))
  return group && tool ? { group, tool } : null
}
export const moduleHref = code => `${import.meta.env.BASE_URL}#/modules/${code}`
export function moduleFromHash() {
  const match = window.location.hash.match(/^#\/modules\/([a-z]+(?:\/[a-z0-9-]+){0,2})$/)
  return match && resolveModuleRoute(match[1]) ? match[1] : null
}

/** Project pages: #/projects, #/projects/<id>, #/projects/<id>/items/<item>. */
export const projectHref = (id = '', item = '') => `${import.meta.env.BASE_URL}#/projects${id && `/${id}`}${item && `/items/${item}`}`
export function projectFromHash() {
  const match = window.location.hash.match(/^#\/projects(?:\/([A-Za-z0-9-]+)(?:\/items\/([A-Za-z0-9-]+))?)?$/)
  return match ? { id: match[1] ?? '', item: match[2] ?? '' } : null
}

/** The launcher hands its private code to the design workspace. With a pairing code the page collects it itself and no tab opens. */
export const sap2000DesignHref = (locale, pair = '') => `${sap2000ApiHref(locale)}&view=design${pair && `&pair=${pair}`}`
export const sap2000ApiHref = locale => `geekcalculus-sap2000://launch/26.2.0/?lang=${locale === 'en' ? 'en' : 'vi'}`
