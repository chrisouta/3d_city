# Weifang in 3D (潍坊三维城市)

An interactive 3D model of Weifang, Shandong, for the web browser.

## View it

Online: https://chrisouta.github.io/3d_city/

Or run it on your own computer, from this folder:

    python3 -m http.server 8000

Then open http://localhost:8000. The page needs WebGL 2 and an internet connection,
because three.js and the fonts load from public CDNs.

The interface is in Chinese by default. The English/中文 button at the top right switches it and remembers the
choice. Add `?lang=en` to a link to open it in English: https://chrisouta.github.io/3d_city/?lang=en

Add a landmark id to open it directly, for example `http://localhost:8000/#towers`. The ids are in
`js/places.js`. When running locally, `#place=towers&t=19.3&q=high` also sets the hour and detail level.

The page can orbit, fly at street level, ride along (bus, train, airliner, kite and more) and run a
tour. "Places" has a search box that takes Chinese, pinyin or English. "Layers" holds weather, sound,
fireworks, detail level and a button that copies a link to the current view.

## What is real

- Streets, water, rail, parks, power lines, bus stops, the coastline and mapped footprints come from
  OpenStreetMap at true scale.
- 3,829 buildings use mapped footprints. About 44,000 more are inferred to fill unmapped blocks.
  Most heights are estimates. "Colour by data source" in Layers shows which is which.
- The 48 places in the list are modelled by hand, with shapes judged from photographs and descriptions.
  Layouts inside the temples, the People's Park garden and the power station are guesses, and the
  cards say so.
- Placed by rule or invented: street furniture, shop signs, posters, parked cars and aircraft, works
  yards, equipment inside substations and filling stations, name boards, the shapes of the public
  sculptures, coastal sheds, food stalls, the exact site of the kite-flying
  ground, crowds, trees, kites, sounds and weather.

Map data © OpenStreetMap contributors, Open Database License.

## Rebuild the map data

    tools/fetch_osm.sh raw                     # optional: download fresh extracts
    pip install numpy shapely mapbox_earcut
    python3 tools/build_city.py raw data       # a few minutes; run the four in this order
    python3 tools/build_street.py raw data
    python3 tools/build_coast.py raw data
    python3 tools/build_names.py raw data      # needs: pip install pypinyin

## Files

| Path | Holds |
| --- | --- |
| `index.html`, `css/` | page and styling |
| `js/main.js` | camera, modes, interface, frame loop |
| `js/landmarks.js`, `landmarks2.js`, `landmarks3.js` | landmark geometry |
| `js/places.js`, `js/places-zh.js` | names, facts, sources, tour order; the same texts in Chinese |
| `js/i18n.js` | language switch; Chinese is in `index.html`, English in its `data-en` attributes |
| `js/coast.js` | shoreline, salt pans, wind farm and kite-flying ground |
| `js/detail.js`, `js/yards.js`, `js/grass.js` | street furniture and shop signs; works yards and substations; grass and shrubs near the camera |
| `js/rides.js`, `js/weather.js`, `js/smoke.js`, `js/birds.js`, `js/sound.js` | rides; rain, snow and fireworks; steam; flocks; generated sound |
| `js/facade.js`, `js/ground.js`, `js/sky.js`, `js/nature.js` | materials: walls, ground and water, sky and sun, trees |
| `js/buildings.js`, `js/life.js`, `js/city.js`, `js/mesher.js` | city fabric; cars, trains, kites, people; lookups; mesh builder |
| `data/` | generated map files the page loads |
| `raw/`, `tools/` | source extracts and the scripts that process them |
