# SmartCityStack Location Map

Responsive Leaflet map with a searchable location list, optional category filters, map fitting and fullscreen. The consuming application supplies location data and map settings.

The view switch opens a full-width list or the map. On mobile, a swipeable location strip is shown by default and can be hidden from the map controls. The category filters are also available directly on the map. Selecting a location opens the corresponding map popup, while the search and category filters stay active.

```js
import { SmartCityMap } from '@smartcitystack/location-map'
import '@smartcitystack/location-map/style.css'
```

```vue
<SmartCityMap
  :center="[49.2400, 6.9893]"
  :zoom="13"
  :markers="locations"
  :categories="[{ value: 'public', label: 'Öffentliche Einrichtungen' }]"
/>
```

Each marker has a unique string or numeric `id`, a `title` and a numeric `position` in latitude, longitude order. Optional properties are `description`, `categories` (an array of category keys), `website` (HTTP(S)), `icon` (`parking` or `charging`), `badge` (short marker text), `color` and `details` (an array of plain-text strings). The default marker is a teardrop pin in the map accent color. Marker content is rendered as text.

Clicking a marker or selecting it in the list opens a popup with directions links for Google Maps and Apple Maps. Both services receive the marker coordinates as the destination.

Parking markers can provide `parking: { available, capacity }` with exact integer counts. The map shows a green and red availability bar in the location list and popup when the counts are valid and capacity is positive. Add the counts to `details` to display them as text alongside the bar.

The map uses OpenStreetMap tiles by default. Set `tileUrl` and `tileAttribution` to configure another provider. Optional map props include `minZoom`, `maxZoom` and `bounds` in Leaflet latitude/longitude order. Set `searchable` to `false` to hide the search field. The `status` slot displays application loading or error messages next to the list.

Vue 3.5 and Leaflet 1.9 are peer dependencies. Leaflet initializes after the component mounts in the browser.

## Development

Run `npm ci` and `npm run build` from this repository. `npm pack` rebuilds and packages the compiled JavaScript and stylesheet for consumers.

When installed from a Git commit, npm runs the same build through the `prepare` lifecycle script.
