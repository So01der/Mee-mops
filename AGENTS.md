# Mee-mops Project - Agent Context Document

## Project Overview

Mee-mops is a browser-based, grid-based artificial life simulation. Simple creatures called "mee-mops" emerge from burrows on the edge of a map to search for food. They must find food and return home before the cycle ends, or they die. Successful mee-mops with surplus food can reproduce, passing traits to offspring.

## Technology Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| **p5.js** | 1.9.0 (CDN) | Canvas rendering, animation, game loop |
| **Vanilla JavaScript** | ES6+ | Game logic, no framework |
| **HTML5/CSS3** | - | Structure and styling |

**No build step required** - just open `index.html` in a browser.

## File Structure

```
Mee-mops/
├── index.html      # Main HTML page, loads scripts, contains UI
├── style.css       # All styling (dark theme, controls, stats)
├── grid.js         # Grid management, tiles, food spawning
├── meemop.js       # Meemop class, AI behavior, reproduction
├── sketch.js       # p5.js setup/draw loop, game controls
├── readme.md       # User-facing project description
└── AGENTS.md       # This file - technical documentation
```

## Script Load Order (Important!)

Scripts must load in this order (defined in `index.html`):
1. `grid.js` - Defines grid constants and functions
2. `meemop.js` - Uses grid functions, defines Meemop class
3. `sketch.js` - Uses both, runs the game

## Core Concepts

### Grid System

- **Size**: 20×20 cells (`GRID_SIZE` in `grid.js`)
- **Cell Size**: 28 pixels (`CELL_SIZE`)
- **Tile Types**:
  - `TILE_EMPTY (0)` - Walkable ground
  - `TILE_BURROW (1)` - Mee-mop homes on map edges
  - `TILE_FOOD (2)` - Plant food (green)
  - `TILE_MEAT (3)` - Meat from dead mee-mops (red)

### Cycles and Turns

- **Cycle** = One "day" in the simulation
- **Turn** = One move per mee-mop
- **Turns per Cycle**: 5 (configurable via `TURNS_PER_CYCLE` in `sketch.js`)

**Cycle Flow**:
1. Mee-mops leave burrows
2. Each turn: all mee-mops move, collect food
3. After 5 turns: cycle ends
4. End-of-cycle: survival check, reproduction, food respawn

### Mee-mop Behavior

Each mee-mop has:
- **Position** (`x`, `y`) - Current grid location
- **Home** (`homeX`, `homeY`) - Their burrow location
- **Food** - Amount of food carrying
- **State**: `isHome`, `isReturning`, `isDead`

**AI Logic** (in `takeTurn()`):
1. If home with enough food → stay
2. If has enough food → set `isReturning = true`
3. If returning → move towards home burrow
4. Else → move towards nearest food (or wander randomly)
5. If standing on food → pick it up

**Survival Rules**:
- Must return home by end of cycle
- Must have at least 1 food (`FOOD_NEEDED`)
- Extra food (2+) triggers reproduction
- Dead mee-mops leave meat behind

### Traits System (Partially Implemented)

Traits are stored in `meemop.traits` object:

| Trait | Current Status | Description |
|-------|----------------|-------------|
| `speed` | Defined, not used | Moves per turn |
| `greed` | Implemented | Multiplier for food goal |
| `carnivore` | Partially implemented | Can eat meat |

**Planned Traits** (from readme.md):
- `carnivorous` - Eats meat
- `cannibalistic` - Attacks other mee-mops
- `fast` - Moves more per turn
- `greedy` - Needs 2× food to return
- `sensible` - Detects food further, avoids danger
- `strong` - Combat advantage
- `fertile` - Higher reproduction chance
- `infertile` - Cannot reproduce

## Key Global Variables

### In `grid.js`:
```javascript
let grid = [];           // 2D array of tile types
let burrows = [];        // Array of {x, y} burrow positions
let foodPositions = [];  // Array of {x, y, isMeat?} food locations
```

### In `meemop.js`:
```javascript
let meemops = [];        // Array of all Meemop instances
```

### In `sketch.js`:
```javascript
let currentCycle = 1;
let currentTurn = 1;
let isPlaying = false;   // Auto-advance mode
```

## Key Functions

### Grid Functions (`grid.js`):
- `initGrid()` - Reset grid, place burrows, spawn initial food
- `spawnFood(count)` - Add food to random empty tiles
- `removeFood(x, y)` - Remove food when eaten
- `placeMeat(x, y)` - Place meat when mee-mop dies
- `getTile(x, y)` - Get tile type at position
- `drawGrid()` - Render the entire grid

### Meemop Functions (`meemop.js`):
- `new Meemop(x, y, homeX, homeY, traits)` - Create mee-mop
- `meemop.takeTurn()` - Execute one turn of AI
- `meemop.endCycle()` - Handle survival/reproduction, returns offspring array
- `meemop.die()` - Mark dead, place meat
- `spawnMeemops(count)` - Create mee-mops at burrows
- `countMeemops()` - Count living mee-mops

### Game Control (`sketch.js`):
- `setup()` - p5.js initialization
- `draw()` - p5.js render loop (runs every frame)
- `stepTurn()` - Advance one turn
- `completeCycle()` - Run remaining turns + end cycle
- `endCycle()` - Process survival, reproduction, respawn food
- `resetSimulation()` - Start over

## UI Elements

HTML IDs for JavaScript access:
- `#canvas-container` - Where p5.js canvas is inserted
- `#cycle-count` - Current cycle number display
- `#turn-count` - Current turn display
- `#meemop-count` - Living mee-mop count
- `#food-count` - Food on grid count
- `#btn-step`, `#btn-cycle`, `#btn-play`, `#btn-reset` - Control buttons

## Color Scheme

Defined in `sketch.js setup()` and `style.css`:
- Grid: Dark green checkerboard (`#2d5541` / `#284b3a`)
- Burrows: Brown (`#8b5a2b`)
- Food: Bright green (`#7cfc00`)
- Meat: Red (`#b43c3c`)
- Mee-mops: Random pastel colors

## Implementation Notes

### What's Working:
- Grid rendering with burrows and food
- Mee-mop movement and pathfinding to food
- Food collection
- Return-to-home behavior
- Cycle/turn system
- Death (leaves meat) and reproduction
- Basic trait inheritance (copies parent traits)
- Play/pause/step controls

### What's NOT Implemented Yet:
1. **Most traits** - Only `greed` and partial `carnivore` work
2. **Combat system** - For cannibalistic trait
3. **Trait mutations** - Random trait changes on reproduction
4. **Grandparent inheritance** - Mentioned in readme
5. **Sensible trait** - Food detection range, danger avoidance
6. **Settings UI** - Adjustable parameters
7. **Statistics/graphs** - Population tracking over time

## How to Extend

### Adding a New Trait:

1. Add trait to default in `Meemop` constructor:
```javascript
this.traits = {
    // ... existing traits
    newTrait: traits.newTrait || false,
};
```

2. Implement behavior in appropriate method (usually `takeTurn()` or `endCycle()`)

3. Optionally add visual indicator in `draw()` method

4. Update `generateColor()` if trait should affect appearance

### Adding Combat:

Will need:
- Collision detection between mee-mops
- Combat resolution (compare `strong` trait)
- Winner gets meat, loser dies

### Adding Settings Panel:

Configurable values to expose:
- `GRID_SIZE` - Map size
- `TURNS_PER_CYCLE` - Day length
- `FOOD_NEEDED` - Survival threshold
- Initial mee-mop count
- Food spawn rate

## Running the Project

Simply open `index.html` in any modern browser. No server required (all assets load from CDN or local files).

For development, a local server is optional but can help avoid CORS issues if you add assets:
```bash
# Python 3
python -m http.server 8000

# Node.js (if http-server is installed)
npx http-server
```

Then visit `http://localhost:8000`



