# Developing Alderwatch

Alderwatch is a static browser game built with ES modules and a vendored Three.js renderer. Serve this directory with `python3 -m http.server 8080 --bind 127.0.0.1`. Open localhost:8080. Run `node --test test/*.test.mjs` before publishing. Work locally and let the user review changes at localhost:8080. Do not push or deploy changes until the user explicitly asks. The main branch deploys directly to GitHub Pages when pushed. Preserve existing user edits. No bundler or backend is required.

## Where to work

- campaign.js owns the saved village, migrations, simulation clock, waves, damage, defeat and restart. Preserve existing saves, including older villages with two starter bridges. Keep automatic systems running during rider respawn. Town Hall destruction ends the run.
- map.js describes plots, doors, buildings and roads. navigation.js handles routing and bridge approaches. atlas.js renders the strategic map. New villages have one active approach and one tower site. Quiet plots add income and space. Risky expansion opens additional attack routes. Spawn raiders at the current outer boundary.
- economy.js and market.js handle physical inventory, hauling, buyer patience, demand, exchange throughput and capacity. Collectors deliver helmets to the warehouse. Traders sell and carry proceeds to the treasury. Couriers deliver treasury coins to the rider. Personal sales fill the pocket and overflow into treasury space. Preserve inventory across partial trades, full stores, deaths and saves.
- army.js handles units, assignments, target restrictions, healing and retreats. Enemies prefer military units, rider and buildings before workers. Friendly units retreat below 35% HP and resume after reaching 85%. The rider regenerates faster by the hall. Respawn begins at ten seconds and grows by 50% per death. Space attacks nearby enemies and has its own cooldown.
- staffing.js stores replacement slots and payment logic. Each workplace has a simulation clock. Hires track class, assignment and purchase time. Automatic hiring replaces only eligible vacancies, using treasury then pocket coins. Failed payments must never debit either account. Manual hiring uses pocket coins; Recruit fills a vacancy immediately and Add slot increases capacity up to the class limit. The first two slots use the base interval, later slots add 25% of base per slot. Barracks upgrades shorten intervals. Roster is read-only and accessible from the field. Keep hiring and upgrades on site.
- game.js coordinates input, HUD and saves. management.js owns workplace menus. scene.js, village.js, valley.js and actors.js render the simulation. Keep gameplay rules testable independently of rendering. Use existing meshes, icons and effects when suitable.

## Interface and verification

Follow [UI-STYLE.md](UI-STYLE.md) for fonts, radii, focus, colors, hit targets and spacing. Use the existing primary and secondary buttons and coin icon. Group building actions in one centered row that wraps on small screens. Keep hire controls stationary while roster entries grow. Preserve keyboard, touch, pause, save and restart behavior. Lessons are actionable and remember completion across runs. Introduce workers and guards before expansion.

See [README.md](README.md) for the player guide, progression, combat classes and public URL. For a mechanics change, exercise the actual player entry point and add a regression test when needed. Include old saves, insufficient funds, multiple simultaneous vacancies, and time spent paused where relevant. Visually check desktop and narrow portrait or landscape layouts. Report what was tested and whether the release is live.

## Troop and cargo balance

Use the fixed price for each troop type and doctrine tier for every recruit, extra slot and replacement. Preserve independent replacement timers. Barracks doctrine affects existing and future units, and costs 200 coins times the current tier. Barracks speed is a separate upgrade. Field healers follow their road's frontline, heal living allies and use the same retreat rules as other troops. Saddle capacity includes both Town Hall capacity and the paid Treasury saddle rank. Worker role training controls hauling capacity.


Enemy frequency uses enemyRatio (default 0.65, range 0.1–2), which scales all wave countdowns independently of difficulty. Do not scale simulation time, player regeneration, salaries or replacement timers with this control. Longbow guards attack ground units from range. Fire throwers apply cluster damage and burning. Towers gain splash and range per level. An armed tower bomb is consumed on destruction and damage must flow through the normal enemy death resolution. Auto-hire remains pending until enough funds exist.

Stone is a shared resource stored in state.stones. stone.js defines the quarry location and fence upgrade stone requirements. Miners are a worker role with independent replacement slots, HP, healing, and physically delivered stoneLoad. Do not include stone in helmet cargo or gold accounting. The rider mines while alive and within quarry reach. Fence upgrade payments must check both resources before debiting either.

Fence HP auto-restores only on day 6 and every fifth day after that. Market reconstruction costs zero and still requires visiting its ruins.
