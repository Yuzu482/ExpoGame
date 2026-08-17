# Third-Party Assets & Licenses (Academic Use)

This file records the source and license of **non-original** visual assets in the project, so they can be disclosed accurately in coursework, papers, or portfolios.  
**Do not** present these icons or art as original artwork created by you.

## Currently in use

| Asset | Source | License / terms | Usage in repo |
|------|--------|-----------------|---------------|
| Ionicons and related icon fonts | [`@expo/vector-icons`](https://github.com/expo/vector-icons) (Expo; icon sets from Ionicons et al.) | MIT (package and most icon sets) | `import Ionicons from '@expo/vector-icons/Ionicons'` |
| Stone-ruins material textures (Rock057, Moss002, Bricks075B, Asphalt027C) | `src/assets/textures/` — ambientCG-style 1K PNG Color maps | Typically **CC0** on ambientCG; **confirm on the page you downloaded from** | Active theme `STONE_RUINS` uses all four maps; the scene shader blends stone, moss, brick, and floor materials with soft masks. |
| PBR surface textures (Ground037, Ground103, Onyx015, PaintedPlaster017, Rocks001, Tiles107, WoodenFloor004) | `src/assets/textures/<Set>/` — ambientCG-style 1K PNG sets | Typically **CC0** on ambientCG; **confirm on the page you downloaded from** | **Ground037** and **Rocks001** removed from the active runtime; remaining sets are unused until assigned to a map theme. |

## Intentionally not included (lower academic risk)

- Asset packs from unknown cloud drives or forums without a clear license  
- Paid kits used outside their EULA  
- AI-generated images presented as original art without disclosure  
- Assets ripped from commercial games  
- Top-down / Tiled tilesets that do not fit first-person DRPG (previously tried EPIC Ancient Ruins demo and Dead Swamp; removed)

## Suggested wording for reports / README

> UI icons come from `@expo/vector-icons` (MIT). Explore environment albedo uses ambientCG-style CC0 PBR Color maps (confirm license on the download page). Node/prop placeholders are project-generated. Gameplay, map logic, and FP rendering code are project-original.

## Adding assets later

Only add assets that meet all of the following, then update this table:

1. License is clear (**MIT / Apache-2.0 / CC0 / CC-BY**, or an explicit free-demo / commercial grant)  
2. There is an official release page or documented README  
3. A new row is added here with source and license  
4. Runtime copies live under `src/assets/themes/<id>/` or `src/assets/textures/` with credit noted here

Recommended CC0 library: [Kenney.nl](https://kenney.nl/assets) and [ambientCG](https://ambientcg.com/) (still note in Credits).
