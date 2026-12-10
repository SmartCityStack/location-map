<template>
  <section ref="container" class="smartcity-map"
    :class="{ 'is-list-open': showList, 'is-mobile-locations-open': mobileLocationsVisible }" aria-label="Standortkarte">
    <div class="smartcity-map__switch" role="group" aria-label="Ansicht wechseln">
      <button type="button" :aria-pressed="!showList" @click="setListView(false)">Kartenansicht</button>
      <button type="button" :aria-pressed="showList" @click="setListView(true)">Listenansicht</button>
    </div>
    <aside class="smartcity-map__sidebar" aria-label="Standorte">
      <div class="smartcity-map__heading">
        <h2>Standorte</h2>
      </div>
      <input v-if="searchable" v-model="query" type="search" placeholder="Standort suchen" aria-label="Standorte suchen">
      <div v-if="categories.length" class="smartcity-map__filters" role="group" aria-label="Standortkategorien">
        <button type="button" :aria-pressed="!selected.length" @click="selected = []">Alle</button>
        <button v-for="category in categories" :key="category.value" type="button"
          :aria-pressed="selected.includes(category.value)" @click="toggleCategory(category.value)">
          {{ category.label }}
        </button>
      </div>
      <p class="smartcity-map__count" aria-live="polite">
        {{ visibleMarkers.length }} {{ visibleMarkers.length === 1 ? 'Standort' : 'Standorte' }}
      </p>
      <div v-if="$slots.status" class="smartcity-map__sidebar-status"><slot name="status" /></div>
      <ul class="smartcity-map__locations">
        <li v-for="marker in visibleMarkers" :key="marker.id">
          <button type="button" class="smartcity-map__location" :aria-current="activeId === marker.id ? 'true' : undefined"
            @click="focusMarker(marker)">
            <span class="smartcity-map__location-pin" :data-icon="markerAppearance(marker)"
              :style="{ backgroundColor: marker.color }" aria-hidden="true">
              {{ markerBadge(marker) }}
            </span>
            <span>
              <strong>{{ marker.title }}</strong>
              <small v-if="marker.description">{{ marker.description }}</small>
              <small v-for="(detail, index) in marker.details" :key="index">{{ detail }}</small>
              <span v-if="parkingAvailability(marker)" class="smartcity-map__parking-bar" aria-hidden="true"
                :style="{ '--parking-free': parkingAvailability(marker) }"></span>
            </span>
          </button>
        </li>
      </ul>
    </aside>
    <div v-show="!showList" class="smartcity-map__stage">
      <div ref="canvas" class="smartcity-map__canvas" aria-label="Interaktive Karte"></div>
      <p v-if="mapError" role="alert" class="smartcity-map__map-error">Die Karte konnte nicht geladen werden.</p>
      <div class="smartcity-map__actions">
        <button type="button" aria-label="Ausschnitt anpassen" title="Ausschnitt anpassen"
          :disabled="!mapReady || !visibleMarkers.length" @click="fitVisible">
          <span class="smartcity-map__action-icon" aria-hidden="true">⌖</span>
          <span class="smartcity-map__action-label">Ausschnitt anpassen</span>
        </button>
        <button v-if="fullscreenAvailable" type="button" :aria-pressed="isFullscreen"
          :aria-label="isFullscreen ? 'Vollbild beenden' : 'Vollbild'"
          :title="isFullscreen ? 'Vollbild beenden' : 'Vollbild'" @click="toggleFullscreen">
          <span class="smartcity-map__action-icon" aria-hidden="true">{{ isFullscreen ? '⤡' : '⤢' }}</span>
          <span class="smartcity-map__action-label">{{ isFullscreen ? 'Vollbild beenden' : 'Vollbild' }}</span>
        </button>
      </div>
      <div v-if="showMobileFilters && categories.length" class="smartcity-map__mobile-filters smartcity-map__filters"
        role="group" aria-label="Standortkategorien auf der Karte">
        <button type="button" :aria-pressed="!selected.length" @click="selected = []">Alle</button>
        <button v-for="category in categories" :key="category.value" type="button"
          :aria-pressed="selected.includes(category.value)" @click="toggleCategory(category.value)">
          {{ category.label }}
        </button>
      </div>
      <div class="smartcity-map__mobile-tools" role="group" aria-label="Kartennavigation">
        <button type="button" :aria-expanded="mobileLocationsVisible" :disabled="!visibleMarkers.length" @click="toggleMobileLocations">
          {{ mobileLocationsVisible ? 'Standorte ausblenden' : `Standorte (${visibleMarkers.length})` }}
        </button>
        <button v-if="categories.length" type="button" :aria-expanded="showMobileFilters" @click="toggleMobileFilters">
          Filter
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { filterLocations, routeLinks, websiteUrl } from './locations'

const props = defineProps({
  center: { type: Array, required: true },
  zoom: { type: Number, default: 13 },
  minZoom: { type: Number, default: 3 },
  maxZoom: { type: Number, default: 18 },
  bounds: { type: Array, default: undefined },
  tileUrl: { type: String, default: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' },
  tileAttribution: {
    type: String,
    default: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  },
  markers: { type: Array, default: () => [] },
  searchable: { type: Boolean, default: true },
  categories: { type: Array, default: () => [] }
})

const canvas = ref(null)
const container = ref(null)
const query = ref('')
const selected = ref([])
const showList = ref(false)
const showMobileLocations = ref(true)
const showMobileFilters = ref(false)
const activeId = ref(null)
const mapReady = ref(false)
const mapError = ref(false)
const fullscreenAvailable = ref(false)
const isFullscreen = ref(false)
const visibleMarkers = computed(() => filterLocations(props.markers, selected.value, props.searchable ? query.value : ''))
const parkingAvailability = marker => parkingBars.value.get(marker.id)
const parkingBars = computed(() => new Map(props.markers.map(marker => [marker.id, parkingFreeWidth(marker)])))
const mobileLocationsVisible = computed(() =>
  showMobileLocations.value && !showMobileFilters.value && visibleMarkers.value.length > 0
)
const markerLayers = new Map()
let leaflet
let map
let resizeObserver
let disposed = false

function toggleCategory(value) {
  selected.value = selected.value.includes(value)
    ? selected.value.filter(category => category !== value)
    : [...selected.value, value]
}

function setListView(value) {
  showList.value = value
  showMobileFilters.value = false
}

function toggleMobileLocations() {
  showMobileLocations.value = !mobileLocationsVisible.value
  showMobileFilters.value = false
}

function toggleMobileFilters() {
  showMobileFilters.value = !showMobileFilters.value
}

function parkingFreeWidth(marker) {
  const { available, capacity } = marker.parking ?? {}
  if (marker.icon !== 'parking' || !Number.isInteger(available) || !Number.isInteger(capacity) ||
      capacity <= 0 || available < 0 || available > capacity) return undefined
  return `${available / capacity * 100}%`
}

function popupContent(marker) {
  const popup = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = marker.title
  popup.append(title)
  for (const text of [marker.description, ...(marker.details ?? [])].filter(Boolean)) {
    const line = document.createElement('div')
    line.textContent = text
    popup.append(line)
  }
  const freeWidth = parkingFreeWidth(marker)
  if (freeWidth) {
    const bar = document.createElement('span')
    bar.className = 'smartcity-map__parking-bar'
    bar.setAttribute('aria-hidden', 'true')
    bar.style.setProperty('--parking-free', freeWidth)
    popup.append(bar)
  }
  const directions = document.createElement('div')
  directions.className = 'smartcity-map__directions'
  directions.setAttribute('role', 'group')
  directions.setAttribute('aria-label', 'Route planen')
  for (const { label, href } of routeLinks(marker.position)) {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = label
    link.setAttribute('aria-label', `Route mit ${label} planen`)
    directions.append(link)
  }
  popup.append(directions)
  const href = websiteUrl(marker.website)
  if (href) {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'Website öffnen'
    popup.append(link)
  }
  return popup
}

function markerAppearance(marker) {
  if (marker.icon === 'parking' || marker.icon === 'charging') return marker.icon
  return marker.badge || marker.color ? 'badge' : 'pin'
}

function markerBadge(marker) {
  const appearance = markerAppearance(marker)
  if (appearance === 'parking') return 'P'
  if (appearance === 'charging' || appearance === 'pin') return ''
  return marker.badge || '•'
}

function leafletIcon(marker) {
  const appearance = markerAppearance(marker)
  const isPin = appearance === 'pin'
  const pin = document.createElement('span')
  pin.className = 'smartcity-map__pin'
  pin.dataset.icon = appearance
  pin.textContent = markerBadge(marker)
  if (marker.color) pin.style.backgroundColor = marker.color
  return leaflet.divIcon({
    html: pin,
    className: 'smartcity-map__pin-host',
    iconSize: isPin ? [32, 38] : [30, 30],
    iconAnchor: isPin ? [16, 35] : [15, 15],
    popupAnchor: isPin ? [0, -33] : [0, -15]
  })
}

function syncMarkers(markers) {
  if (!map) return
  const next = new Map(markers.map(marker => [marker.id, marker]))
  for (const [id, entry] of markerLayers) {
    if (next.get(id) === entry.marker) continue
    entry.layer.remove()
    markerLayers.delete(id)
    if (activeId.value === id) activeId.value = null
  }
  for (const [id, marker] of next) {
    if (markerLayers.has(id)) continue
    const icon = leafletIcon(marker)
    const layer = leaflet.marker(marker.position, { icon, title: marker.title, alt: marker.title })
    layer.bindPopup(() => popupContent(marker)).on('popupopen', () => { activeId.value = id }).addTo(map)
    markerLayers.set(id, { marker, layer })
  }
}

async function focusMarker(marker) {
  if (!map) return
  const returnToMap = showList.value
  setListView(false)
  if (returnToMap) {
    await nextTick()
    if (disposed) return
    map.invalidateSize({ pan: false })
  }
  map.setView(marker.position, Math.min(17, props.maxZoom))
  markerLayers.get(marker.id)?.layer.openPopup()
}

function fitVisible() {
  if (!map || !visibleMarkers.value.length) return
  if (visibleMarkers.value.length === 1) {
    focusMarker(visibleMarkers.value[0])
    return
  }
  map.fitBounds(visibleMarkers.value.map(marker => marker.position), { padding: [32, 32], maxZoom: 16 })
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement === container.value) await document.exitFullscreen()
    else await container.value.requestFullscreen()
  } catch {
    fullscreenAvailable.value = false
  }
}

function onFullscreenChange() {
  isFullscreen.value = document.fullscreenElement === container.value
  map?.invalidateSize({ pan: false })
}

watch(visibleMarkers, syncMarkers)

onMounted(async () => {
  try {
    const { default: library } = await import('leaflet')
    if (disposed || !canvas.value) return
    leaflet = library
    map = leaflet.map(canvas.value, {
      minZoom: props.minZoom,
      maxZoom: props.maxZoom,
      maxBounds: props.bounds,
      scrollWheelZoom: false,
      zoomControl: false
    }).setView(props.center, props.zoom)
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    leaflet.tileLayer(props.tileUrl, { attribution: props.tileAttribution, maxZoom: props.maxZoom }).addTo(map)
    leaflet.control.zoom({ position: 'bottomright' }).addTo(map)
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(() => map?.invalidateSize({ pan: false }))
      resizeObserver.observe(canvas.value)
    }
    fullscreenAvailable.value = Boolean(document.fullscreenEnabled && container.value.requestFullscreen)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    syncMarkers(visibleMarkers.value)
    mapReady.value = true
  } catch {
    if (!disposed) mapError.value = true
  }
})

onUnmounted(() => {
  disposed = true
  resizeObserver?.disconnect()
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  map?.remove()
})
</script>

<style scoped>
.smartcity-map {
  --map-accent: #1d645c;
  --map-border: #dce5e2;
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(230px, 310px) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 420px;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--map-border);
  border-radius: 16px;
  background: #fff;
  color: #233834;
}

.smartcity-map:fullscreen {
  border: 0;
  border-radius: 0;
}

.smartcity-map__switch {
  display: flex;
  justify-content: center;
  gap: 5px;
  grid-column: 1 / -1;
  padding: 6px 10px;
  border-bottom: 1px solid var(--map-border);
  background: #f8fbfa;
}

.smartcity-map .smartcity-map__switch button {
  min-height: 36px;
  border-radius: 18px;
  font-size: 0.88rem;
}

.smartcity-map .smartcity-map__switch button[aria-pressed='true'] {
  border-color: var(--map-accent);
  background: #e4f2ee;
  font-weight: 700;
}

.smartcity-map.is-list-open .smartcity-map__sidebar {
  grid-column: 1 / -1;
  border-inline-end: 0;
}

.smartcity-map.is-list-open .smartcity-map__locations {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
}

.smartcity-map.is-list-open .smartcity-map__location {
  height: 100%;
}

.smartcity-map__sidebar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  border-inline-end: 1px solid var(--map-border);
  background: #f8fbfa;
}

.smartcity-map__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.smartcity-map__heading h2 {
  margin: 0;
  font-size: 1.15rem;
}

.smartcity-map input[type='search'] {
  box-sizing: border-box;
  width: 100%;
  min-height: 38px;
  padding: 6px 12px;
  border: 1px solid var(--map-border);
  border-radius: 10px;
  background: #fff;
  color: inherit;
  font: inherit;
}

.smartcity-map button {
  padding: 5px 10px;
  border: 1px solid var(--map-border);
  border-radius: 8px;
  background: #fff;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.smartcity-map button:focus-visible,
.smartcity-map input:focus-visible {
  outline: 2px solid var(--map-accent);
  outline-offset: 2px;
}

.smartcity-map button:disabled {
  opacity: 0.55;
  cursor: default;
}

.smartcity-map__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.smartcity-map__filters button {
  border-radius: 18px;
  font-size: 0.82rem;
}

.smartcity-map__filters button[aria-pressed='true'] {
  border-color: var(--map-accent);
  background: #e4f2ee;
}

.smartcity-map__count {
  margin: 0;
  color: #45605a;
  font-size: 0.85rem;
}

.smartcity-map__locations {
  display: grid;
  align-content: start;
  gap: 6px;
  min-height: 0;
  margin: 0;
  padding: 2px 3px 4px;
  overflow: auto;
  list-style: none;
}

.smartcity-map .smartcity-map__location {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 9px;
  width: 100%;
  padding: 9px;
  text-align: start;
  overflow-wrap: anywhere;
}

.smartcity-map__location:hover,
.smartcity-map__location[aria-current='true'] {
  border-color: var(--map-accent);
}

.smartcity-map__location small {
  display: block;
  color: #45605a;
}

.smartcity-map__location-pin,
.smartcity-map :deep(.smartcity-map__pin) {
  display: grid;
  width: 24px;
  aspect-ratio: 1;
  place-items: center;
  border-radius: 50%;
  background: var(--map-accent);
  color: #fff;
  font: 700 14px/1 system-ui, sans-serif;
}

.smartcity-map__location-pin[data-icon='pin'],
.smartcity-map :deep(.smartcity-map__pin[data-icon='pin']) {
  box-sizing: border-box;
  border: 2px solid #fff;
  border-radius: 50% 50% 50% 0;
  transform: rotate(-45deg);
  box-shadow: 0 2px 6px #21302e55;
}

.smartcity-map__location-pin[data-icon='pin'] {
  width: 20px;
  margin: 3px 2px 5px;
}

.smartcity-map :deep(.smartcity-map__pin[data-icon='pin']) {
  width: 27px;
  margin: 2.5px;
}

.smartcity-map__location-pin[data-icon='pin']::before,
.smartcity-map :deep(.smartcity-map__pin[data-icon='pin']::before) {
  content: '';
  width: 35%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #fff;
}

.smartcity-map__location-pin[data-icon='parking'],
.smartcity-map :deep(.smartcity-map__pin[data-icon='parking']) {
  border-radius: 4px;
  background: #1a73e8;
}

.smartcity-map__location-pin[data-icon='charging'],
.smartcity-map :deep(.smartcity-map__pin[data-icon='charging']) {
  background: #00a3c4;
}

.smartcity-map__location-pin[data-icon='charging']::before,
.smartcity-map :deep(.smartcity-map__pin[data-icon='charging']::before) {
  content: '';
  width: 15px;
  height: 15px;
  background: currentColor;
  clip-path: polygon(54% 8%, 12% 58%, 48% 58%, 43% 92%, 88% 42%, 52% 42%);
}

.smartcity-map__parking-bar,
.smartcity-map :deep(.smartcity-map__parking-bar) {
  display: block;
  min-width: 5rem;
  height: 10px;
  margin-top: 6px;
  border-radius: 5px;
  background: linear-gradient(to right, #639922 var(--parking-free), #e24b4a var(--parking-free));
}

.smartcity-map :deep(.smartcity-map__directions) {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0 6px;
}

.smartcity-map :deep(.smartcity-map__directions a) {
  padding: 4px 8px;
  border: 1px solid var(--map-border);
  border-radius: 7px;
  color: var(--map-accent);
  font-weight: 600;
}

.smartcity-map :deep(.smartcity-map__directions a:hover) {
  background: #e4f2ee;
}

.smartcity-map :deep(.smartcity-map__pin) {
  width: 30px;
  box-sizing: border-box;
  box-shadow: 0 2px 5px #21302e66;
}

.smartcity-map__stage {
  position: relative;
  min-width: 0;
  isolation: isolate;
}

.smartcity-map__canvas {
  position: absolute;
  inset: 0;
  background: #e8efeb;
}

.smartcity-map__actions {
  position: absolute;
  z-index: 500;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 6px;
}

.smartcity-map__actions button {
  min-height: 36px;
  font-size: 0.82rem;
}

.smartcity-map__action-icon {
  display: none;
}

.smartcity-map__map-error {
  position: absolute;
  z-index: 500;
  top: 52px;
  left: 12px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #fff;
}

.smartcity-map__mobile-tools,
.smartcity-map__mobile-filters {
  display: none;
}

@media (max-width: 800px) {
  .smartcity-map {
    grid-template-columns: minmax(0, 1fr);
  }

  .smartcity-map__sidebar {
    display: none;
  }

  .smartcity-map.is-list-open .smartcity-map__sidebar {
    display: flex;
  }

  .smartcity-map__mobile-tools,
  .smartcity-map__mobile-filters {
    position: absolute;
    z-index: 500;
    left: 10px;
    display: flex;
    gap: 6px;
  }

  .smartcity-map__mobile-tools {
    top: 10px;
  }

  .smartcity-map__mobile-tools button {
    min-height: 36px;
    border-radius: 18px;
    font-size: 0.82rem;
  }

  .smartcity-map__mobile-filters {
    top: 54px;
    box-sizing: border-box;
    max-width: calc(100% - 20px);
    max-height: 55%;
    padding: 8px;
    overflow-y: auto;
    border: 1px solid var(--map-border);
    border-radius: 10px;
    background: #fff;
  }

  .smartcity-map.is-mobile-locations-open:not(.is-list-open) .smartcity-map__sidebar {
    position: absolute;
    inset: auto 54px 22px 8px;
    z-index: 2;
    display: block;
    padding: 0;
    border: 0;
    background: transparent;
  }

  .smartcity-map.is-mobile-locations-open:not(.is-list-open) .smartcity-map__sidebar > :not(.smartcity-map__locations) {
    display: none;
  }

  .smartcity-map.is-mobile-locations-open:not(.is-list-open) .smartcity-map__locations {
    grid-auto-flow: column;
    grid-auto-columns: clamp(180px, 62vw, 240px);
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    scroll-snap-type: x proximity;
  }

  .smartcity-map.is-mobile-locations-open .smartcity-map__locations li {
    scroll-snap-align: start;
  }

  .smartcity-map.is-mobile-locations-open:not(.is-list-open) .smartcity-map__location {
    box-sizing: border-box;
    height: 100%;
  }

  .smartcity-map :deep(.leaflet-control-zoom a) {
    width: 36px;
    height: 36px;
    line-height: 36px;
  }
}

@media (max-width: 520px) {
  .smartcity-map__actions button {
    display: grid;
    place-items: center;
    width: 36px;
    padding: 0;
  }

  .smartcity-map__action-icon {
    display: block;
    font-size: 1.15rem;
  }

  .smartcity-map__action-label {
    display: none;
  }
}
</style>
