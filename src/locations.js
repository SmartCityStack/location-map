export function validPosition(position) {
  if (!Array.isArray(position) || position.length !== 2) return false
  const [latitude, longitude] = position
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90
    && Number.isFinite(longitude) && Math.abs(longitude) <= 180
}

export function websiteUrl(value) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

export function routeLinks(position) {
  if (!validPosition(position)) return []
  const destination = encodeURIComponent(position.join(','))
  return [
    { label: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${destination}` },
    { label: 'Apple Karten', href: `https://maps.apple.com/directions?destination=${destination}` }
  ]
}

function searchKey(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replaceAll('ß', 'ss')
}

export function filterLocations(markers, selected, query) {
  const tokens = searchKey(query).trim().split(/\s+/).filter(Boolean)
  return markers.filter(marker => {
    if (!validPosition(marker.position)) return false
    if (selected.length && !marker.categories?.some(category => selected.includes(category))) return false
    const searchable = searchKey(`${marker.title} ${marker.description ?? ''}`)
    return tokens.every(token => searchable.includes(token))
  })
}
