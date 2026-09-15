# Third-party assets and credits

Reviewed on 13 September 2026. This record covers the media used by the current
project. These assets retain their authors' rights and their own licenses; the
repository's root license does not replace them. Attribution does not imply endorsement.

## Music

Music: **MaouDamashii**, composed by **Koichi Morita**.

| Track and official source | File under `assets/music/` | Use |
| --- | --- | --- |
| [Piano 39](https://maou.audio/bgm_piano39/) | `mainmenu/maou_bgm_piano39.mp3` | Main menu |
| [Neorock 82](https://maou.audio/bgm_neorock82/) | `battle/maou_bgm_neorock82.mp3` | Battle |
| [Neorock 83](https://maou.audio/bgm_neorock83/) | `battle/maou_bgm_neorock83.mp3` | Battle |

The [official usage rules](https://maou.audio/rule/) offer these tracks under
[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/),
which is the license recorded here. Copyright remains with Koichi Morita.
The project stores MP3 copies and controls playback volume, looping and fades.
Any encoding changes made before this review were not recorded separately;
the bundled files should not be described as unmodified originals.

## Sound effects

**Pixel Combat** by **Helton Yan**, copyright 2025 Helton Yan (Pixel Combat).
[Official pack](https://heltonyan.itch.io/pixelcombat) ·
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| File under `assets/sfx/` | Original file name | Use |
| --- | --- | --- |
| `ui_click.mp3` | `UIClick_INTERFACE-Metallic Click_HY_PC-001.wav` | Button feedback |
| `denied.mp3` | `UIMisc_INTERFACE-Denied_HY_PC-001.wav` | Unavailable action |
| `encounter_whoosh.mp3` | `WHSH_MOVEMENT-Simple Whoosh_HY_PC-001.wav` | Encounter transition |
| `battle_summon.mp3` | `MAGSpel_CAST-Sharp Summon_HY_PC-001.wav` | Battle summon |
| `chain_buff.mp3` | `DSGNSynth_BUFF-Bubbly Buff_HY_PC-001.wav` | Chain bonus |
| `attack_impact.mp3` | `DSGNImpt_EXPLOSION-Electric Hit_HY_PC-001.wav` | Attack impact |
| `hit.mp3` | `DSGNMisc_HIT-Hit Noise_HY_PC-001.wav` | Hit feedback |

Changes: files were renamed and converted from 96 kHz, 24-bit stereo WAV to
44.1 kHz mono MP3 at 96 kbps for the project preview. These are adapted copies.

Provenance: all seven original WAV files in Git revision `7d26f6e` contain
Helton Yan / Pixel Combat author, library and copyright metadata. Revision
`e4a14dc` records the old-to-new file mapping. The author's current pack page
confirms CC BY 4.0. This identifies the source without asserting who downloaded it.

## Environment textures

Created using the following **ambientCG** materials, licensed under
[Creative Commons CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).
See the [official license page](https://docs.ambientcg.com/license/).

| Material and official source | Current file | Use |
| --- | --- | --- |
| [Rock057](https://ambientcg.com/view?id=Rock057) | `src/assets/textures/Rock057.png` | Stone walls and panel backgrounds |
| [Moss002](https://ambientcg.com/view?id=Moss002) | `src/assets/textures/Moss002.png` | Moss wall material |
| [Bricks075B](https://ambientcg.com/view?id=Bricks075B) | `src/assets/textures/Bricks075B.png` | Brick wall material |
| [Asphalt027C](https://ambientcg.com/view?id=Asphalt027C) | `src/assets/textures/Asphalt027C.png` | Floor material |

The project uses PNG color maps and blends them in its shaders. Official asset
pages and the CC0 license were checked during this review. Asset identities follow
the existing repository record and file names; original download receipts and a
byte comparison with the upstream archives are not available in this review.

The older Ground037, Ground103, Onyx015, PaintedPlaster017, Rocks001, Tiles107 and
WoodenFloor004 sets are absent from the current source tree. They are historical
references, not assets shipped by the current tree.

## Icons and fonts

| Asset | Author / source | License |
| --- | --- | --- |
| Ionicons | [Ionic](https://github.com/ionic-team/ionicons) | MIT; [notice](licenses/ionicons.md) |
| Material Design Icons font, exposed as MaterialCommunityIcons | [Pictogrammers and contributors](https://pictogrammers.com/library/mdi/) | Apache 2.0 for the font; [upstream notice](licenses/material-design-icons.md), [license text](licenses/apache-2.0.md) |
| `@expo/vector-icons` integration | [Expo and Joel Arvidsson](https://github.com/expo/vector-icons) | MIT; [notice](licenses/expo-vector-icons.md) |

The icon fonts are used through the installed package without editing their
glyphs. The wrapper's MIT license does not replace the fonts' individual licenses.

## Project graphics and retained scaffold assets

The node/prop atlases and the Yggdrasil theme's procedural textures have generator
code in `scripts/gen-theme-textures.ts` and `scripts/gen-stone-ruins-props.ts`.
They are project-generated graphics rather than an external art pack.

Application icons and splash images under `assets/` were retained from the
project scaffold. Their individual creation history was not independently
verified in this review; no claim of original authorship is made for them.
The existing root `LICENSE` retains the Expo copyright notice.

## Software notices and distribution

Software dependencies keep their package licenses. This media inventory is not
an exhaustive dependency license audit. The Snack adapter also contains a copy
of the Zustand runtime: its full MIT notice remains in
`scripts/vendor/zustand.js`, with provenance in `scripts/vendor/README.md`.

Include this file and `assets/licenses/` with the source submission. In Snack,
they are mirrored to `scripts/assets/THIRD_PARTY.md` and
`scripts/assets/licenses/`. The main menu's Credits panel provides a short
English attribution with source and license links.

When adding or replacing media, update the source, author, license, file mapping
and modification notes here, then update the visible Credits panel.
