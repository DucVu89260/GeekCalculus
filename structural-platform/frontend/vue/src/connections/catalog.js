import registry from '../../../../connection-catalog/connection-registry.json' with { type: 'json' }

export const CONNECTION_REGISTRY = registry
export const CONNECTION_GROUPS = Object.freeze(registry.groups)
export const CONNECTION_FAMILIES = Object.freeze(registry.families)
export const CONNECTION_TYPES = Object.freeze(registry.connections)
/** [Vietnamese, English] name of a connection as its catalogue card shows it. */
export const nameOf = id => { const c = CONNECTION_TYPES.find(type => type.id === id); return c && [c.name_vi, c.name_en] }
