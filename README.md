# Pixel Bug

**Version 1.5.41 · Open-source desktop creative toolkit by KeyOuts**

Pixel Bug brings pixel art, sprite animation, voxel modeling and rigging, printable stationery, terrain design, and small-game creation together in one Electron desktop application. Draw an asset, animate it, turn it into a voxel model, build a playable world, or prepare it for print without switching between several editors.

[![Pixel Bug Beta Demo](https://img.youtube.com/vi/qi2VMMoDybs/maxresdefault.jpg)](https://youtu.be/qi2VMMoDybs)

[Watch the Play Mode demo](https://youtu.be/5ITtf6u3Zmo) · [User manual (PDF)](PixelBug_UserManual.pdf) · [Privacy policy](PRIVACY_POLICY.md) · [License](LICENSE)

![Pixel Bug screenshot](PixelBugScreenshot.jpg)

[Getting started](#getting-started) · [Features](#features) · [Examples](#included-examples) · [Shortcuts](#shortcuts) · [Development](#development-and-testing)

## What you can make

- **Pixel art & animation:** sprites, character sheets, tiles, backgrounds, animation clips, and custom brushes.
- **Voxel models:** sculpted landscapes, poseable characters, rigs, animation cycles, and 3D exports for Blender.
- **Games:** standalone 2D side-scrollers, 3D voxel worlds, or hybrid adventures that connect both through visual rules.
- **Print products:** stickers, washi tape, stationery, display trays, and miniature patterns with physical sizing.
- **Extensions & audio:** reusable brush and effect mods, Play UI changes, and simple sound cues.

## Getting started

Install a recent Node.js release meeting the project's requirement of **Node.js 22.12.0 or newer**, with npm. Download or clone this repository, then open a terminal in its root folder (the folder containing this README).

```bash
cd PixelBugv1.5.41
npm ci
npm start
```

The included lockfile and install guard check the pinned dependencies. The initial install needs an internet connection; editing projects after installation is local. `npm run dev` also launches the app.

### Build an installer

From the same application folder:

```bash
npm run build
```

The Windows NSIS installer is generated in `PixelBugv1.5.41/dist/` as `Pixel-Bug-Setup-1.5.41.exe`. The same build is available through `npm run dist`.

The project also defines macOS DMG and Linux AppImage targets through `npm run build:platform`. Platform-specific prerequisites may apply; the default build command targets Windows.

## Features

[Base Mode](#base-mode--pixel-art-and-2d-animation) · [Tiles & Terrain](#tiles--terrain-studio) · [Voxel Mode](#voxel-mode--modeling-rigging-and-animation) · [Print Mode](#print-mode--stationery-and-physical-products) · [Play Mode](#play-mode--build-and-test-small-games) · [Mod Mode](#mod-mode)

### Base Mode — Pixel art and 2D animation

- Pencil, eraser, magic eraser, fill, pick color, clone stamp, line, rectangle, ellipse, move, selection, and pixel text tools
- Adjustable brush size, symmetry, grid, onion skin, reference image, and story/reference views
- Rectangle, ellipse, lasso, polygon lasso, magic wand, and color-based selections
- Replace, add, subtract, and intersect selection modes
- Selection grow, shrink, fill, stroke, border, flip, rotate, move, resize, copy, cut, paste, and delete
- Nearest-neighbor Selection Transform with position, size, rotation, flip, frame scope, and layer scope controls
- Layer folders, visibility, opacity, ordering, alpha lock, clipping, merge, flatten, copy, and delete
- Layer color controls for hue, saturation, lightness, brightness, contrast, and gamma
- Layer blend modes: Normal, Multiply, Screen, Overlay, Darken, Lighten, Color Dodge, Color Burn, Hard Light, Soft Light, Difference, and Exclusion
- Animation frames with multi-select, copy, delete, reverse, frame duration, frame tags, and linked cels
- Animation clips with named ranges, loop, play once, ping-pong, and range timing
- Adjustable onion skin colors, opacity, and range
- Palette presets, color wheel, ramps, color extraction, sorting, remapping, import, GPL export, and text export
- Brush Lab for saved brushes and procedural dither, noise, cluster, hatch, selective eraser, and replace patterns
- Effects Stack with outline, shadow, dither, and palette limiting
- Pixel cleanup tools for replace color, color-to-transparent, threshold, posterize, gradient map, palette map, and seamless offsets
- Crop selection, trim content, resize canvas space, nearest-neighbor scaling, flip, and rotate
- Reusable selection tiles
- Tile Map Editor with layers, collision painting, tile flip/rotation, and Tiled JSON import/export
- Rearrangeable Base Mode panels

### Touch Mode

- Compact touch layout for Base Mode
- One-finger drawing and two-finger canvas panning
- Left-handed layout option
- Touch-safe undo and redo handling
- Rearrange remains available in Touch Mode

### Tiles & Terrain Studio

- Dedicated Tiles & Terrain Studio with separate Patterns and Elevation tools, independent of Base artwork
- Repeat saved tiles across the canvas or a fixed grid, with spacing, offsets, staggered rows, and undoable application to a layer
- Paint terrain height, biome, and material separately using a saved repeating tile or the Tile Map Editor layout
- Edit shared tile terrain or individual repeat placements; wraparound strokes help keep tile edges continuous
- Raise, lower, smooth, erode, flatten, terrace, texture, sharpen, and stamp exact voxel heights; adjustable brush strength, sensitivity, shape, and edge gradient
- Contour lines, height labels, topographic palettes, geological strata, solid terrain, and a live rotatable 3D preview
- Transfer landscapes directly to Play Mode or replace/merge the Voxel Mode model while preserving Base artwork
- Terrain-specific undo/redo and keyboard painting controls

### Image Tools

- Pixelize imported images and bring the result into the active layer
- 3D Model to Pixel Art converter
- OBJ, MTL, STL, and texture import for the 3D converter
- Six-view model conversion for front, back, left, right, top, and isometric layers
- Turntable model conversion for a chosen camera angle
- Model-color or single-ink output
- Quick Voxel Preview from Base Mode artwork

### Voxel Mode — Modeling, rigging and animation

- Slice-based voxel editor with a live 3D preview
- Front, right, back, left, top, bottom, and isometric views
- Orbit, pan, zoom, focus, reset, and turntable camera controls
- Paint, erase, fill, pick, surface paint, extrude, replace, select, box, line, sphere, and cylinder tools
- Adjustable voxel color, material, brush size, brush depth, shape style, and model origin
- Nearby-slice guides and filled-slice navigation
- Transfer between Base Mode frames and voxel slices
- Voxel selection copy, paste, duplicate, delete, recolor, select all, connected select, and same-color select
- Selection move, flip, rotate, scale, mirror copy, pivot, snap, and saved stamps
- Array, radial, noise, and hollow modifiers
- Parts system with add, duplicate, delete, assign selection, select voxels, solo, and part pivots
- Blender-style armature building with joint placement and endpoint extrusion
- Bone naming, roll, joint editing, insertion, dissolve, selection, and chain editing
- Auto Bind, Bind Paint, Weight Paint, rig checks, and pose controls
- Smooth pose deformation for connected voxel cells
- Quick pose reset and pose editing
- Voxel animation workspace with frames, playback, pose data, and animation export
- Import Voxel Preview or Voxel JSON
- Export Preview PNG, Transparent PNG, Spin GIF, Animation GIF, Animation Sheet, GLB, Blender Script, Blender Animation, VOX, OBJ, STL, Voxel JSON, and Animation JSON

#### Rigging and posing

- Dedicated Rigging & Parts workspace with a shared 3D viewport, armature editing, and named Pose Library
- Root and bone translation/rotation through viewport handles and numeric controls; draggable live IK targets and bend poles
- Two-bone inverse kinematics (IK), reach limiting, bend reversal, optional level-foot control, and saved live IK constraints
- Local-axis joint limits, including locked axes; switch between IK and forward kinematics (FK) without losing the current pose
- Mirror Branch builds a matching bone hierarchy across the model's X center; Flip Pose reflects paired transforms and compatible IK controls
- Capture posed voxel characters into isolated Base Mode sprite frames, including a flat-color sprite option and optional pixel cleanup
- Reuse pose captures as Play Mode idle, walk, or jump frames

To try live IK, open **Voxel Mode → Rigging & Parts**, create and bind a two-bone limb, and select the end bone in Inverse Kinematics. Use Current Tip initializes the target; Apply IK solves a pose, while Save Live IK keeps the target and pole editable. Chains must be connected and non-overlapping. The two limb parts must be unlocked at unit scale, without pose translations on connected limb bones; ancestor scales must be uniform and within the solver's supported range. Mirroring bones does not duplicate voxels or weights; bind the opposite geometry separately.

#### Voxel animation

- Enlarged responsive 3D viewport above the Dope Sheet and Frame Strip; timeline and inspector scrolling remain separate
- Capture geometry and pose together, or manually key only the bone transforms with **Insert Key (I)** while the pose viewport is focused
- Auto Capture toggle, frame duplication, onion skinning, and frame-duration controls; turn off Auto Capture for manual keying
- Stepped, Smooth, and Curves motion with per-transition ease-in/out controls, plus Loop, Play Once, and Ping-Pong playback
- Insert Breakdown to create an intermediate pose while splitting the existing transition time
- Horizontally drag dope sheet keys (or use Alt+Left/Right) to retime adjacent durations without reordering key poses
- Motion Trail shows a selected bone tip's recorded path, key locations, and current position during editing and playback
- Bake Curves into ordinary in-between frames for GIF, sheet, and GLB animation exports (Loop and Play Once; undoable after confirmation)
- Pose updates reuse skinning and transformed geometry caches; secondary views and overlays pause during pose drags to reduce redraw work

Motion curves interpolate recorded bone transforms rather than re-solving live IK between keys. Motion trails are preview-only. Save an editable copy before baking if you want to retain the original key timeline.

#### Blender workflow

Voxel Mode's **Blender Script** export generates a self-contained Python scene containing the colored mesh, exact armature, vertex groups, Bendy Bones, supported native IK constraints and joint limits. Run the exported script in Blender's Scripting workspace.

**Blender Animation** exports a separate editable Blender Action at 24 fps. It requires at least two recorded pose frames with identical voxel geometry, colors, bindings and weights. Stepped motion uses constant keys, while Smooth and Curves use sampled linear keys. Recorded limb poses are keyed in FK; live IK controls remain available for further editing. Blender's native solver may behave differently from Pixel Bug when joint limits are involved.

The optional [Pixel Bug Blender Bridge](PixelBugv1.5.41/integrations/blender/pixelbug_blender_importer.py) is also included (declares Blender 3.6 or newer). Base Mode's Quick Voxel Preview supports Geometry Nodes JSON, Grease Pencil JSON, and Pack for Blender exports in addition to image and OBJ output.

### Print Mode — Stationery and physical products

- DPI and inch-based print sizing
- Bleed, safe area, page size, page margin, and resampling controls
- Presets for Single Art, Seamless Tile, Washi Strip, Stamp Washi, Sticker Sheet, Memo Pad, Bookmark, Fold-over Bag Topper, Coordinated Stationery Sheet, Custom Open Tray Dieline, Miniature Wallpaper / Flooring, and Miniature Rug
- Repeat previews for patterns and stationery layouts
- Sticker rows, columns, gaps, and cutline preview
- Stamp-washi perforation, spacing, curl, edge, and roundness controls
- Custom print templates from PNG, JPG, SVG, and supported flattened 8-bit RLE PSD composites
- Template placement behind artwork, above artwork, or as a preview-only guide
- Large Print Preview with a movable layer stack
- Import Base Mode layers as separate print layers
- Print layer move, resize, center, fit, rotate, flip, opacity, and ordering controls
- Print Undo and Redo
- Shift-drag axis locking and keyboard nudging
- Print blend modes: Normal, Multiply, Screen, Overlay, Darken, Lighten, Color Dodge, Color Burn, Hard Light, Soft Light, Difference, and Exclusion
- Nondestructive brightness, contrast, saturation, hue, grayscale, sepia, and invert controls
- Separate locked guides and cutline preview layers
- Export Print PNG, Cutline SVG, and Calibration PNG
- Straight, half-drop, offset-row, and mirrored repeat layouts (availability depends on preset)
- Die-cut contours, kiss-cut backing outlines, tray cut/score lines, and physical 1:12 or 1:24 miniature scaling
- Frame-sequence layouts and named Product Collection presets for reusing print settings; artwork and imported templates are not included in the presets
- Memory and dimension limits before oversized print operations

### Play Mode — Build and test small games

- Modular Builder, Scene, Player & World, Layers, Objects, Characters, Dialogue, Voxel Assets, and Rules workspaces
- Shared live game preview across Play workspaces
- Multiple scenes with add, duplicate, delete, names, starting items, and checkpoints
- Idle, walk, and jump frames, multi-frame idle/run cycles, and directional sprite animations
- Scene size, world width, ground position, player scale, move speed, jump strength, and gravity controls
- Background image fitting, tiling, grid overlay, camera follow, and auto-scroll
- Multiple visual layers with scale, parallax, position, opacity, repeat, and visibility controls
- Place scene objects with scale, collision, ordering, reusable object presets, and scene transitions
- Object collision can respond to saved values
- Scene objects can start character interactions
- Character/NPC setup with sprite frame, position, scale, facing, and dialogue assignment
- Reusable dialogue and message text events with portraits, names, links, and optional typewriter reveal
- Visual Rule Editor for game logic
- Scene-scoped touch and character interaction rules, with older unscoped rules kept as Any Scene rules
- Rules can work with scene changes, dialogue, messages, variables, conditions, inventory, checkpoints, audio, and finish states
- Play Undo and Redo for authoring and Rule Editor changes
- Live tester with run, reset, pause, resume, step frame, interact, and center actor controls
- Keyboard and gamepad play testing
- Runtime Inspector for scene, player position, checkpoints, rules, values, and inventory
- Validate Game before export
- Export Scene PNG, Preview GIF, and standalone Tiny Game HTML

#### 2D, voxel and hybrid worlds

- Build 2D side-scrollers and 3D voxel scenes within the same project, with scene portals and optional entry coordinates
- Paint voxel blocks, stamp reusable voxel objects, set player spawns, and generate seeded Forest Hills, Desert Mesa, Snowy Peaks, and Small Islands landscapes
- Import VOX or Pixel Bug voxel JSON as playable terrain or reusable objects; import PNG, JPEG, or WebP sprite sheets with alignment, clip, and directional-row controls
- Use Base sprites or posed voxel models as characters; convert stacked Base layers into depth slices and animation frames into voxel poses
- Import individual model parts and bake rig poses as reusable assets, assign voxel actor animations, and place voxel scenery or interactive markers
- Connect 2D objects and voxel markers through an editable world diagram; preview worlds, create and rewire portal/rule connections, and manage scenes
- Hybrid standalone HTML exports preserve supported inventory, variables, and game state when transitioning between 2D and voxel scenes

#### Gameplay and visual scripting

- Quick Gameplay Pieces for collectibles, enemies/hazards, checkpoints, locked doors, and level goals; generated rules remain editable
- Enemy patrol, follow, guard/return, wander, or stationary behavior, with optional obstacle routing and platform jumping for supported 2D enemies
- Visual rule nodes for arithmetic, conditions, random values, inventory, dialogue, audio, state changes, checkpoints, and scene transitions; learning examples help explain node behavior
- Jump buffering and coyote-time assistance; fixed-tick simulation and seeded behavior
- Play-test session saves and recordings/replays, including portable game-state files; runtime state stays separate from authored projects
- Standalone HTML game export with save/session controls and no requirement for the editor to be installed to play

### Audio Studio

- Create simple game audio inside Pixel Bug
- Tone and noise waveforms including sine, square, triangle, sawtooth, and noise
- Create reusable audio cues
- Export generated audio as WAV
- Use saved audio assets in Play Mode rules

### Mod Mode

- Create Pixel Bug brush, effect, and Play UI mods
- Choose exactly which components are included in a mod package
- Permission controls for canvas reading, pixel changes, and Play UI changes
- Validate mods before install or export
- Safe test canvas with Undo, Redo, Clear, Reset Test, Stamp Center, and Use Current Canvas
- Test custom code or installed brushes and effects
- Nondestructive Live Effect preview
- Apply Effect Once to commit an effect to the test canvas
- Built-in brush and effect examples
- Load and test current Play UI settings
- Automatic Mod Mode draft saving
- Install a draft without exporting it
- Import and export `.pbmod` files

### Projects and Recovery

- Multiple open project tabs
- Local autosave
- Project save/open using `.pxbuild`
- Save As and Recent Projects
- Local project gallery
- Local project snapshots and restore points
- Rotating recovery backups
- Project Overview for large files, embedded assets, and memory-heavy features
- Command Palette for editor actions

### Export and Import

- PNG export
- Spritesheet export with columns, padding, margin, scale, trimming, and frame names
- Pixel Bug or Aseprite-style atlas JSON
- GIF export
- APNG export
- WebP export
- Project export
- Reusable export profiles and batch export
- Export Preflight before saving
- Import Atlas from PNG and JSON
- Import Sheet by frame width, frame height, margin, spacing, and row/column order

### Settings and Accessibility

- Interface scale from 80% to 200%
- System, light, dark, and custom interface palettes
- Save and reuse custom interface palettes
- Keyboard cursor crosshair and high-contrast cursor options
- Pointer stabilization for Base and Voxel painting
- Reduced motion
- Stronger focus outlines
- Larger control targets
- Interface font choices using local fonts
- Text size, weight, line spacing, and letter spacing controls
- Extra-bold text, increased contrast, reduced transparency, reduced shadows, and stronger active-tool highlighting
- Optional screen-reader action announcements
- Editable keyboard shortcuts with reserved shortcut checks

## Included examples

The application folder contains editable projects, Blender scripts, and playable HTML demos. Open a `.pxbuild` file using File → Open in Pixel Bug; open an HTML demo directly in a desktop browser.

| Example | What it demonstrates |
| --- | --- |
| [Crystal Ridge project](PixelBugv1.5.41/examples/Crystal-Ridge-Hybrid-Adventure-Pass-3.pxbuild) · [Play HTML](PixelBugv1.5.41/examples/Crystal-Ridge-Hybrid-Adventure-Pass-3.html) · [Guide](PixelBugv1.5.41/examples/Crystal-Ridge-Hybrid-Adventure-Guide.md) | A 2D village connected to a voxel mountain, with collectibles, checkpoints, enemies, doors and a shared rule graph |
| [Hybrid starter](PixelBugv1.5.41/examples/Hybrid-2D-Voxel-Editable-Starter.pxbuild) | Editable 2D/voxel world transitions |
| [Mallow Rabbit](PixelBugv1.5.41/examples/Mallow-Rabbit.pxbuild) · [Walk cycle](PixelBugv1.5.41/examples/Mallow-Walk-Cycle.pxbuild) · [Blender script](PixelBugv1.5.41/examples/Mallow-Walk-Cycle.py) | Rigged character and an eight-key, one-second animation loop; try manual keys, timing edits, curves and motion trails |
| [IK test](PixelBugv1.5.41/examples/IK-Test-Character.pxbuild) · [Blender script](PixelBugv1.5.41/examples/IK-Test-Character.py) | Live two-bone limb IK and target/pole controls |
| [Joint limits & IK/FK](PixelBugv1.5.41/examples/IK-FK-Limits-Test.pxbuild) · [Blender script](PixelBugv1.5.41/examples/IK-FK-Limits-Test.py) | Local-axis limits and IK/FK switching |
| [Mirror branch](PixelBugv1.5.41/examples/Mirror-Branch-Test.pxbuild) | Mirroring an armature branch and binding its opposite-side geometry |
| [Curve test](PixelBugv1.5.41/examples/Curve-Test-Character.pxbuild) | Comparing stepped, smooth, and eased pose motion |

For Blender examples, open a generated Python script in the Scripting workspace and choose Run Script. The Mallow walk cycle sets the playback range to frames 1–24.

## Shortcuts

Shortcuts can be changed in Settings.

| Shortcut | Action |
|---|---|
| `B` | Pencil |
| `E` | Eraser |
| `K` | Magic Eraser |
| `G` | Fill |
| `I` | Pick Color |
| `C` | Clone Stamp |
| `L` | Line |
| `R` | Rectangle |
| `O` | Ellipse |
| `M` | Select |
| `V` | Move |
| `T` | Text |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` | Redo |
| `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + C` | Copy Selection |
| `Ctrl/Cmd + X` | Cut Selection |
| `Ctrl/Cmd + V` | Paste Selection |
| `Delete` | Delete Selection |
| `Escape` | Unselect |
| `Ctrl/Cmd + S` | Save Project |
| `Ctrl/Cmd + Shift + S` | Save As |
| `Ctrl/Cmd + O` | Open Project |
| `Ctrl/Cmd + K` | Commands |
| `Ctrl/Cmd + ,` | Settings |

**Context-specific controls:** In Play Mode, move with A/D or arrow keys (WASD or arrows in voxel scenes), jump with Space, and interact with E. In Voxel Animation, I inserts a pose key only when Viewport Pose is active and the 3D viewport is focused.

## Development and testing

All commands below run from `PixelBugv1.5.41/` after installing dependencies.

| Command | Purpose |
| --- | --- |
| `npm test` | Run Node.js regression tests |
| `npm run check:install` | Verify the pinned dependency lockfile and install policy |
| `npm run check:source` | Run source checks |
| `npm run test:smoke` | Launch the Electron smoke test |
| `npm run test:security` | Run the security and file-boundary tests |
| `npm run test:release` | Run source checks, Node tests and release preflight |
| `npm run test:browser` | Run browser integration tests (requires Python and browser-test tooling) |
| `npm run test:blender-ik` / `npm run test:blender-limits` | Run Blender regression tests (requires Blender on PATH) |
| `npm run benchmark:voxel` | Benchmark voxel streaming |

### Repository layout

```text
PixelBugv1.5.41/
  src/             Electron main process, preload, renderer, and editor modules
  src/workers/     Project parsing, serialization, and voxel mesh workers
  assets/          App icons
  integrations/    Blender bridge
  examples/        Editable sample projects and generated demos
  scripts/         Install, source, release and benchmark tools
  test/            Regression and integration tests
```

## Privacy, recovery and safety

Pixel Bug is designed for local editing, with no accounts, cloud sync, analytics, or telemetry. Artwork, imports, autosave/recovery data, and preferences are stored or processed locally. User-created exports are written when you choose to save or export. Installation and development commands can use the network; the README's external demo links open third-party sites.

Mod execution uses a restricted process and explicit permissions; only install mods you trust. See the [privacy policy](PRIVACY_POLICY.md) for further details.

Autosave and recovery snapshots are not a replacement for backups. Save important projects as separate `.pxbuild` files, and keep copies outside app storage. Clearing app storage or uninstalling can remove local recovery data and preferences.

## License

Pixel Bug is distributed under the [GNU General Public License v3.0 or later](LICENSE), as declared in the application package.

Forks, experiments, contributions and modifications are welcome. If you distribute a modified version, follow the GPL's license, corresponding-source and notice requirements.
