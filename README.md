# Weifang in 3D (潍坊三维城市)

An interactive 3D model of Weifang, Shandong, for the web browser.

## View it

Online: https://chrisouta.github.io/3d_city/

Or run it on your own computer, from this folder:

    python3 -m http.server 8000

Then open http://localhost:8000. The page needs WebGL 2. Three.js r170, OrbitControls and
their MIT licence are in `vendor/`. The fonts are part of the site (`fonts/`, made by `tools/fonts.py`).
The local server works offline. Serve the full folder over HTTP so that module workers can load.

The interface is in Chinese by default. The English/中文 button at the top right switches it and remembers the
choice. Add `?lang=en` to a link to open it in English: https://chrisouta.github.io/3d_city/?lang=en

Add a landmark id to open it directly, for example `http://localhost:8000/#towers`. The ids are in
`js/places.js`. `#place=towers&t=19.3&q=high` also sets the hour and detail level.

The page can orbit, fly at street level, ride along (bus, train, airliner, kite and more) and run a
tour. "Places" has a search box that takes Chinese, pinyin or English. "Layers" holds weather, sound,
fireworks, detail level and a button that copies a link to the current view.

## How loading works

The city and coast load separately. A module worker builds one kilometre of buildings at a time,
starting around the selected place. The main thread receives typed arrays by transfer. Nearby
blocks include roof details and industrial yards. Distant blocks use simpler geometry. The
quality setting controls the distance, traffic, walkers, shadows and post-processing.

Tree data loads in four-kilometre regions as the camera moves. The building index stays available
for picking and flight collisions while the meshes are generated. After a WebGL context interruption
the map rebuilds the visible meshes from the same data and retains the camera and settings.

## Build and test

GitHub Pages serves the prebuilt scripts in `assets/`. After editing `js/` or `vendor/`, run
`npm run build` and commit the updated `index.html` and `assets/` with your source changes.
The entry script includes Three.js and references a worker by its content hash. This keeps
cached scripts from different versions separate and removes the need for browser import maps.
The page retries a failed script download once. Manual retry refreshes the page while keeping
the current location and settings from the URL.

Use Node.js 20 or newer. The browser test launches Chrome with WebGL 2 and runs a temporary
HTTP server on the loopback interface. Set `CHROME` to a Chromium executable if needed.

    npm ci
    npm run build
    npm test
    npm run test:browser

`npm test` verifies that the bundles are current, compares unpacked records with their JSON
sources and checks translations and tour references. The browser suite covers both maps, search, rides, streaming, layer and quality
changes, repeated WebGL recovery, mobile layout, fallbacks and interrupted downloads.

Run `npm run benchmark` for three high-quality launches in isolated browser contexts.
The measurements cover time to `weifang.ready`, compressed map requests and CPU geometry
arrays 500 ms after startup and again after the queue drains. These counts exclude GPU memory.
Use the same hardware and Chrome configuration for comparisons.

On the development machine (RTX 5090, Chrome, 1440 × 900, loopback HTTP) the median time
to readiness dropped from 6.96 s to about 3.9 s. With all 406 city blocks present,
about 330 MB remained in CPU geometry arrays. The original build used 818 MB at startup.
Distant blocks can still be building when the camera becomes available.

## What is real

- Streets, water, rail, parks, power lines, bus stops, the coastline and 3,829 building footprints come from
  OpenStreetMap at true scale.
- About 86,000 more building outlines were traced from satellite photos (East Asian Buildings and GlobalBuildingAtlas). They
  are squared up here, and villages that ran together are split into houses. Place and size are close to the truth, while
  windows, balconies and roof shapes follow the building type.
- About 18,000 buildings are inferred. They stand only where photos from 2026 show something built and no outline exists.
  "Colour by data source" in Layers shows which building is which.
- Most heights are estimates, corrected with the length of shadows in a photo of January 2026. A building can be
  off by a few metres, a tall one by more than ten.
- Most trees stand where a canopy height map shows a crown. Roof, field, salt pan and ground colours come from
  satellite photos of May 2026. The same photos show which open ground is paved, and 42 school running tracks.
- Wide streets follow their true cross-section: the map gives the middle line of each carriageway, and satellite greenness shows
  whether the strip between them is planted or plain asphalt with a rail, as on photographs. Railings, hedges and lane counts
  are placed by rule.
- The 60 places in the list are modelled by hand, with shapes judged from photographs and descriptions.
  Along the Bailang River, at the station square, on Kite Square and on People's Square, the camera position of real photographs was
  worked out first, and heights and positions of the buildings were then measured in the picture.
  Layouts inside the temples, the People's Park garden and the power station are guesses, and the
  cards say so.
- Placed by rule or invented: street furniture, shop signs, posters, parked cars and aircraft, works
  yards, equipment inside substations and filling stations, name boards, the shapes of the public
  sculptures, coastal sheds, food stalls, the exact site of the kite-flying
  ground, crowds, trees, kites, sounds and weather.

## Licences of the data

- Map data © OpenStreetMap contributors, Open Database License.
- Fonts: Noto Serif SC, Ma Shan Zheng and Alegreya Sans, cut down to the characters in use, SIL Open Font License 1.1 (`fonts/OFL.txt`).
- Traced buildings (`raw/atlas/city.json`, `raw/atlas/binhai.json`, `data/*-atlas.json`) are adapted from
  [GlobalBuildingAtlas](https://github.com/zhu-xlab/GlobalBuildingAtlas), Zhu et al. 2025, Technical University of
  Munich, **CC BY-NC 4.0: non-commercial use only**.
- Traced buildings also use [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931), Shi et al. 2024, CC BY 4.0.
- Some chain shops, hotels and filling stations (`raw/city/overture.json`) come from Overture Maps, release 2026-12-16.0,
  CDLA-Permissive-2.0, with data from AllThePlaces (CC0-1.0) and Foursquare (Apache-2.0).
- Trees: canopy height maps by Meta and the World Resources Institute, CC BY 4.0.
- Colours and shadows contain modified Copernicus Sentinel data 2026.

Details are in `raw/atlas/LICENCE.txt`. The same data licences cover the corresponding compressed
copies in `data/packed/`.

## Rebuild the map data

    tools/fetch_osm.sh raw                     # optional: download fresh extracts
    pip install numpy scipy shapely mapbox_earcut opencv-python-headless Pillow pypinyin
    python3 tools/build_city.py raw data       # a few minutes. Run in this order
    python3 tools/build_fronts.py raw data     # which walls face a street
    python3 tools/build_fronts.py raw data binhai
    python3 tools/build_street.py raw data
    python3 tools/build_parking.py data      # rows of parked cars; needs numpy and Pillow
    python3 tools/build_coast.py raw data
    python3 tools/build_names.py raw data      # also refreshes data/packed/ and data/meta.json

To repack existing JSON after edits, run `python3 tools/pack.py data` and `npm test`.
The packer uses the Python standard library. Its gzip-compressed files store regular buildings
and trees as little-endian binary records. Variable-length polygons and other layers retain their
JSON structure. Keep the original JSON for browsers without streaming decompression and for
recovery if a pack cannot be loaded. GitHub Pages excludes raw inputs, development tools and
tests through `_config.yml`.

The satellite data in `raw/atlas/` is made by the scripts in `tools/satellite/`, run in this order:
`fetch_images.py`, `fetch_buildings.py`, `fetch_outlines.py`, `buildings.py`, `trees.py`, `tracks.py`, `water.py` (river banks the map draws too coarsely), then `build_city.py`, then
`land.py city` and `land.py binhai`.
They also need `pip install rasterio pyproj scikit-learn` and download about 900 MB into `raw/sat/`.

## Files

| Path | Holds |
| --- | --- |
| `index.html`, `css/` | page and styling |
| `js/main.js` | camera, modes, interface, WebGL recovery and frame loop |
| `js/world.js`, `js/data.js`, `js/packed.js` | scene construction, regional requests and decoding |
| `js/tiles.js`, `js/tile-worker.js`, `js/tile-geometry.js` | mesh scheduling, level of detail, generation and disposal |
| `js/search.js` | search index for Chinese, pinyin and English |
| `js/landmarks.js`, `landmarks2.js`, `landmarks3.js` | landmark geometry |
| `js/mural.js` | the two reliefs on the kite museum, redrawn from photographs |
| `js/palace.js` | People's Square: Workers' Palace, observation towers, city hall, the mosaics in the paving |
| `js/theatre.js` | the Grand Theatre, the Concert Hall and the glazed gallery of the culture centre |
| `js/science.js`, `js/library.js`, `js/planning.js` | the Science Museum, the City Library and the City Planning Art Center, each measured in a photograph |
| `js/parkgate.js` | the street front of Fuhua amusement park, measured in a photograph |
| `js/yangjiabu.js` | Yangjiabu: the kite hall, the painted pavilion and the gateway avenue |
| `js/rainbow.js` | the arched bridge over the Bailang River, measured in a photograph |
| `js/store.js` | Department store on Heping Road, front measured from a street photograph |
| `js/guandi.js` | Guandi Temple gate, pavilions, incense trough, and the stone lions |
| `js/kuiwen.js` | Kuiwen Gate, the city wall beside it and the square in front, measured in a photograph |
| `js/shihu.js` | pond, rockery and pavilions of Shihu Garden, laid out from a photograph |
| `js/westbank.js` | River arcade, floating fountain, the teal corner office and the white building with glass tubes behind the department store, from a photograph across the river |
| `js/tongji.js` | Tongji Gate: battered walls that open towards the footbridge, raised court and two-roofed pavilion, measured from a frontal photograph |
| `js/fuwah.js` | Fuhua Hotel with its terraces, the villas behind it and the standing parts of the amusement park, measured from a ferris wheel photograph |
| `js/service.js` | Citizens' service centre with its forecourt, and the stone office tower beside it |
| `js/citymuseum.js` | the City Museum with the relief on its drums, redrawn by hand, and the buildings behind it |
| `js/campus.js`, `heritage.js`, `civic.js`, `riverside.js`, `oldtown.js`, `center.js`, `colleges.js`, `spots.js`, `camp.js`, `town.js`, `taihua.js`, `clinics.js`, `corners.js` | Weifang University; the 1532 tobacco plant and Xinhua Printing Factory; coach station and hospital; river garden; cemetery, gun platform and mosque; domed corner house, cultural palace and Ledao church; the colleges, newspaper tower, city wall and Dongyuan Park; school and college gates, park waterfall, plank bridge; the Weihsien internment camp and Ledao Square; the corners known from single photographs (station hotels, Peace Square, old houses, offices); the Taihua towers; two hospitals; schools, offices and gates |
| `js/cars.js` | cars, four kinds of city bus, the yellow school bus, lorries, taxi and delivery tricycle seen from close by |
| `js/places.js`, `js/places-zh.js` | names, facts, sources, tour order; the same texts in Chinese |
| `js/i18n.js` | language switch; Chinese is in `index.html`, English in its `data-en` attributes |
| `js/footbridges.js` | the 26 mapped footbridges over streets, placed by `tools/crossings.py` |
| `js/coast.js` | shoreline, salt pans, wind farm and kite-flying ground |
| `js/detail.js`, `js/yards.js`, `js/grass.js` | street furniture and shop signs; works yards and substations; grass and shrubs near the camera |
| `js/rides.js`, `js/weather.js`, `js/smoke.js`, `js/birds.js`, `js/sound.js` | rides; rain, snow and fireworks; steam; flocks; generated sound |
| `js/facade.js`, `js/ground.js`, `js/sky.js`, `js/nature.js` | materials: walls, ground and water, sky and sun, trees |
| `js/post.js` | contact shading and night glow, added after the scene is drawn |
| `js/buildings.js`, `js/life.js`, `js/city.js`, `js/mesher.js` | city fabric; cars, trains, kites, people; lookups; mesh builder |
| `fonts/` | the three typefaces cut down to the characters in use |
| `data/` | generated map files the page loads |
| `raw/`, `tools/` | source extracts and the scripts that process them; `tools/atlas.py` squares and types the traced buildings |
