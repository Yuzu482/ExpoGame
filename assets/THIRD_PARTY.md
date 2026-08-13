# Third-Party Assets & Licenses (Academic Use)

This file records the source and license of **non-original** visual assets in the project, so they can be disclosed accurately in coursework, papers, or portfolios.  
**Do not** present these icons or art as original artwork created by you.

## Currently in use

| Asset | Source | License / terms | Usage in repo |
|------|--------|-----------------|---------------|
| Ionicons and related icon fonts | [`@expo/vector-icons`](https://github.com/expo/vector-icons) (Expo; icon sets from Ionicons et al.) | MIT (package and most icon sets) | `import Ionicons from '@expo/vector-icons/Ionicons'` |
| PBR surface textures (Ground037, Ground103, Onyx015, PaintedPlaster017, Rocks001, Tiles107, WoodenFloor004) | `src/assets/textures/<Set>/` — ambientCG-style 1K PNG sets | Typically **CC0** on ambientCG; **confirm on the page you downloaded from** | Active theme `STONE_RUINS` uses **Rocks001** (walls) + **Ground037** (floor) Color only; other sets unused until assigned to a map theme. |

## Audio filename map (Snack branch)

Snack has trouble resolving asset paths that contain spaces, so the sound
effects were renamed to ASCII slugs and transcoded from 96 kHz / 24-bit stereo
WAV to 44.1 kHz mono 96 kbps MP3. The original vendor filenames are recorded
here so the source pack can still be identified; **their license still needs to
be confirmed against the pack you purchased or downloaded.**

| Shipped file | Original filename |
|---|---|
| `assets/sfx/ui_click.mp3` | `UIClick_INTERFACE-Metallic Click_HY_PC-001.wav` |
| `assets/sfx/denied.mp3` | `UIMisc_INTERFACE-Denied_HY_PC-001.wav` |
| `assets/sfx/encounter_whoosh.mp3` | `WHSH_MOVEMENT-Simple Whoosh_HY_PC-001.wav` |
| `assets/sfx/battle_summon.mp3` | `MAGSpel_CAST-Sharp Summon_HY_PC-001.wav` |
| `assets/sfx/chain_buff.mp3` | `DSGNSynth_BUFF-Bubbly Buff_HY_PC-001.wav` |
| `assets/sfx/attack_impact.mp3` | `DSGNImpt_EXPLOSION-Electric Hit_HY_PC-001.wav` |
| `assets/sfx/hit.mp3` | `DSGNMisc_HIT-Hit Noise_HY_PC-001.wav` |

BGM under `assets/music/` keeps its original `maou_bgm_*` filenames and was
re-encoded from 160 kbps to 96 kbps stereo MP3 to fit the Snack payload. Confirm
and record the BGM license here before publishing a public Snack link.

Explore albedo textures (`Rocks001`, `Ground037`) keep their 1024×1024
resolution but were requantised to a 256-colour palette on this branch, cutting
them from 4.6 MB to 2.0 MB. `master` keeps the full-depth originals.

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
