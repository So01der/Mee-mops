# Simulation Recording & Verification Tests

## The Problem

Traditional unit tests for this simulation would be:
- **Complex to set up** - lots of state to initialize for each scenario
- **Brittle** - testing implementation details that might change during refactoring
- **Hard to read** - difficult to understand what's actually being verified
- **Awkward with randomness** - need to mock random functions

What we actually want to verify:
- When I add a new trait, I haven't broken existing traits
- Specific behaviors work as expected in realistic scenarios
- We can **see** what happened when something breaks

## Proposed Solution: Deterministic Replay Testing

### Core Idea

1. **Seed the randomness** - Use a seedable PRNG so runs are reproducible
2. **Record scenarios** - Capture what happens step-by-step during a test run
3. **Save recordings** - Export to files with human-readable notes about what's being tested
4. **Replay & verify** - Re-run scenarios and compare outcomes to recordings
5. **Debug visually** - When tests fail, load them into the simulation to see what changed

---

## Key Components

### 1. Seeded Random Number Generator

JavaScript's `Math.random()` can't be seeded. We need a custom PRNG.

**Options:**
- **Mulberry32** - Simple, fast, good quality for games
- **xoshiro128** - Higher quality, slightly more complex

**Implementation approach:**
```javascript
// Global random state
let randomSeed = null;
let randomState = null;

function seedRandom(seed) {
    randomSeed = seed;
    randomState = seed;
}

function random() {
    // Mulberry32 algorithm
    let t = randomState += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

// Convenience functions matching p5.js API
function randomInt(min, max) { ... }
function randomChoice(array) { ... }
```

**Migration:** Replace all `Math.random()` and p5's `random()` calls with our seeded version.

---

### 2. Recording Format

What needs to be captured:

**Initial State:**
- Random seed used
- Grid size and configuration
- Initial food positions
- Initial meemop positions, traits, and home burrows

**Per-Turn Events:**
- Each meemop's decision/action
- Movement (from → to)
- Food collected (position, type)
- Attacks/interactions
- Deaths

**End-of-Cycle Events:**
- Survival outcomes per meemop
- Reproductions (parent → offspring traits)
- Food respawns

**Example JSON structure:**
```json
{
  "meta": {
    "name": "greedy-trait-collects-two-food",
    "description": "Verify greedy meemops collect 2 food before returning",
    "created": "2026-01-05",
    "version": 1
  },
  "setup": {
    "seed": 12345,
    "gridSize": 5,
    "turnsPerCycle": 10,
    "initialState": {
      "meemops": [
        { "id": 0, "x": 0, "y": 2, "homeX": 0, "homeY": 2, "traits": { "greed": 2 } }
      ],
      "food": [
        { "x": 2, "y": 2 },
        { "x": 3, "y": 2 }
      ]
    }
  },
  "events": [
    { "cycle": 1, "turn": 1, "type": "move", "meemopId": 0, "from": [0,2], "to": [1,2] },
    { "cycle": 1, "turn": 2, "type": "move", "meemopId": 0, "from": [1,2], "to": [2,2] },
    { "cycle": 1, "turn": 2, "type": "collect", "meemopId": 0, "position": [2,2], "foodType": "plant" },
    // ... etc
  ],
  "outcome": {
    "finalCycle": 1,
    "meemops": [
      { "id": 0, "alive": true, "food": 2, "isHome": true }
    ]
  }
}
```

---

### 3. Test Scenario Files

**Format options:**

**Option A: Pure JSON files**
- `tests/scenarios/greedy-collects-two.json`
- Simple, easy to parse
- Comments would need a separate field

**Option B: Markdown with embedded JSON**
- `tests/scenarios/greedy-collects-two.md`
- Human-readable description + JSON code block
- More context, but needs parsing

**Option C: Companion files**
- `tests/scenarios/greedy-collects-two.md` (description)
- `tests/scenarios/greedy-collects-two.json` (data)
- Clean separation, but two files per test

**My suggestion:** Option B - Markdown with embedded JSON. Single file, human readable, and we can extract the JSON programmatically.

```markdown
# Test: Greedy Trait Collects Two Food

## What We're Testing
A meemop with the greedy trait (greed: 2) should collect 2 food before
returning home, even if it could survive with 1.

## Setup
- 5x5 grid
- Single meemop at burrow (0, 2) with greedy trait
- Two food items placed in reachable positions

## Expected Behavior
1. Meemop moves toward first food
2. Collects first food, but doesn't return yet
3. Moves toward second food
4. Collects second food
5. Now returns home
6. Survives cycle with 2 food

## Recording

​```json
{ ... full recording JSON ... }
​```
```

---

### 4. Test Runner

**Modes:**

1. **Record Mode** - Play simulation, capture events, export to file
2. **Verify Mode** - Load recording, replay with same seed, compare outcomes
3. **Debug Mode** - Load recording, step through visually, show expected vs actual

**Verification approach:**
- Don't compare every single event (too brittle)
- Compare **key outcomes**: 
  - Did meemops survive/die as expected?
  - Did they collect the right amount of food?
  - Did reproduction happen as expected?
  - Were traits inherited correctly?

**Failure reporting:**
```
❌ TEST FAILED: greedy-collects-two
   Expected: meemop 0 collected 2 food
   Actual: meemop 0 collected 1 food
   Diverged at: Cycle 1, Turn 3
   → Load in debug mode to investigate
```

---

### 5. UI Integration

**Test Controls Panel** (maybe hidden by default, toggled with a hotkey):

- **[Record]** - Start recording current session
- **[Stop & Export]** - Save recording to file
- **[Load Test]** - File picker to load a scenario
- **[Run All Tests]** - Execute all tests in /tests folder
- **Scenario Setup** - Quick setup for test conditions:
  - Grid size slider
  - "Clear all" button
  - "Add meemop at click" mode
  - "Add food at click" mode
  - Trait selector for new meemops

**Debug/Replay View:**
- Load a failed test
- Step through expected vs actual side-by-side (two canvases?)
- Or: single canvas with overlays showing divergence

---

## Implementation Phases

### Phase 1: Foundation
- [ ] Implement seeded PRNG
- [ ] Replace all random calls with seeded version
- [ ] Add seed display/input to UI

### Phase 2: Recording
- [ ] Create event recording system
- [ ] Capture initial state
- [ ] Capture per-turn events
- [ ] Capture end-of-cycle events
- [ ] Export to JSON

### Phase 3: Test Runner
- [ ] Load scenario files
- [ ] Replay with recorded seed
- [ ] Compare outcomes
- [ ] Report pass/fail

### Phase 4: UI & Debug
- [ ] Test controls panel
- [ ] Scenario setup mode
- [ ] Visual replay/debug mode

---

## Design Decisions

1. **Event granularity** - Record **outcomes only**, not every decision/movement. This keeps tests stable when refactoring pathfinding or decision logic, as long as the end results are correct.

2. **Grid setup** - Use **standard grid size** with custom initial conditions (meemop positions, food placement, traits). No need for variable grid sizes in tests.

3. **Multi-cycle tests** - Support **both** single and multi-cycle tests. The `targetCycles` field specifies how many cycles to run.

4. **Test discovery** - **Folder scan** of `tests/scenarios/*.md` files. Simple, no manifest to maintain. Files can have a `skip: true` flag in metadata if needed.

5. **Versioning** - Tests can be marked with `needsRerecord: true` when intentional logic changes invalidate them. The test runner will flag these for attention rather than failing.

---

## Refined Recording Format

Based on decisions above - outcome-focused, simpler structure:

```json
{
  "meta": {
    "name": "greedy-trait-collects-two-food",
    "description": "Verify greedy meemops collect 2 food before returning",
    "created": "2026-01-05",
    "version": 1,
    "skip": false,
    "needsRerecord": false
  },
  "setup": {
    "seed": 12345,
    "turnsPerCycle": 10,
    "targetCycles": 1,
    "meemops": [
      { 
        "id": "m0", 
        "x": 0, "y": 2, 
        "homeX": 0, "homeY": 2, 
        "traits": { "greed": 2 } 
      }
    ],
    "food": [
      { "x": 2, "y": 2 },
      { "x": 3, "y": 2 }
    ],
    "meat": []
  },
  "expectedOutcomes": {
    "afterCycle": 1,
    "meemops": [
      { 
        "id": "m0", 
        "alive": true, 
        "food": 2, 
        "isHome": true 
      }
    ],
    "totalAlive": 1,
    "totalDead": 0,
    "reproductions": 0
  }
}
```

**Key simplifications:**
- No per-turn event log (just outcomes)
- `expectedOutcomes.afterCycle` specifies which cycle to check (for multi-cycle tests, could have multiple outcome checkpoints)
- Meemop IDs are strings for clarity (`"m0"` vs `0`)

---

## Multi-Cycle Test Example

For tests spanning multiple cycles, we can specify multiple outcome checkpoints:

```json
{
  "meta": {
    "name": "reproduction-creates-offspring",
    "description": "Meemop with 2+ food reproduces at end of cycle"
  },
  "setup": {
    "seed": 67890,
    "turnsPerCycle": 8,
    "targetCycles": 2,
    "meemops": [
      { "id": "m0", "x": 0, "y": 2, "homeX": 0, "homeY": 2, "traits": {} }
    ],
    "food": [
      { "x": 1, "y": 2 },
      { "x": 2, "y": 2 }
    ]
  },
  "expectedOutcomes": [
    {
      "afterCycle": 1,
      "meemops": [
        { "id": "m0", "alive": true, "food": 1, "isHome": true }
      ],
      "totalAlive": 1,
      "reproductions": 1
    },
    {
      "afterCycle": 2,
      "totalAlive": 2,
      "comment": "Original + 1 offspring"
    }
  ]
}
```

---

## Test File Template

```markdown
# Test: [Short Name]

## What We're Testing

[Description of the behavior being verified]

## Setup

- [Key setup details in human-readable form]
- [Initial meemop positions and traits]
- [Food placement rationale]

## Expected Behavior

1. [Step-by-step what should happen]
2. [...]

## Recording

​```json
{
  "meta": { ... },
  "setup": { ... },
  "expectedOutcomes": { ... }
}
​```
```

---

## Test Runner Behavior

```
Running tests from tests/scenarios/

  ✓ basic-food-collection.md (23ms)
  ✓ greedy-trait-collects-two.md (45ms)
  ⚠ carnivore-eats-meat.md (NEEDS RE-RECORD)
  ✗ reproduction-inherits-traits.md
      Expected: offspring has greed trait
      Actual: offspring has no traits
      Diverged after cycle 1
  ○ speed-trait-movement.md (SKIPPED)

Results: 2 passed, 1 failed, 1 needs re-record, 1 skipped
```

---

## Folder Structure

```
Mee-mops/
├── tests/
│   └── scenarios/
│       ├── basic-food-collection.md
│       ├── greedy-trait-collects-two.md
│       ├── carnivore-eats-meat.md
│       └── reproduction-inherits-traits.md
├── random.js                   # Seeded PRNG module
├── test-runner.js              # Browser-based test runner
├── map-editor.js               # Map editor functionality
├── index.html
└── ... other files
```

---

## Map Editor

A general-purpose map editor that's useful for:
- Setting up test scenarios
- Experimenting with different configurations
- Creating interesting starting conditions for fun

### Editor Modes

| Mode | Click Action |
|------|--------------|
| **Select** | Click meemop to view/edit traits |
| **Place Meemop** | Click empty tile to add meemop at that position (becomes their home burrow) |
| **Place Food** | Click empty tile to add plant food |
| **Place Meat** | Click empty tile to add meat |
| **Erase** | Click to remove food/meat/meemop from tile |

### Editor UI

```
┌─────────────────────────────────────────┐
│  MODE: [Select] [Meemop] [Food] [Meat] [Erase]
│  
│  SELECTED MEEMOP: m0 at (2, 3)
│  ├─ Traits: [greed: 2] [+ Add Trait]
│  └─ [Delete Meemop]
│
│  ─────────────────────────────
│  SCENARIO
│  ├─ Seed: [12345] [Randomize]
│  ├─ Turns/Cycle: [5]
│  ├─ Target Cycles: [1]
│  └─ [Clear All] [Export JSON] [Import JSON]
└─────────────────────────────────────────┘
```

### Editor Features

- **Click grid** to place/select based on current mode
- **Trait editor** for selected meemop (dropdown + value input)
- **Export JSON** generates the `setup` portion for a test file
- **Import JSON** loads a setup to continue editing or replay
- **Clear All** resets to empty grid with just burrows

### Integration with Test Recording

Workflow for creating a test:
1. Open editor mode
2. Place meemops with desired traits
3. Place food where needed
4. Set seed and cycle count
5. Click "Start Recording"
6. Run simulation (step or auto-play)
7. When done, click "Export Test"
8. Save the `.md` file with your notes

---

## Test Runner (Browser-Based)

Since the test runner lives in the browser, it can reuse all existing simulation code.

### Test Panel UI

```
┌─────────────────────────────────────────┐
│  TEST RUNNER
│  
│  [Load Tests] [Run All] [Stop]
│  
│  ─────────────────────────────
│  Results:
│  ✓ basic-food-collection (23ms)
│  ✓ greedy-trait-collects-two (45ms)  
│  ✗ reproduction-inherits-traits
│      Expected: totalAlive = 2
│      Actual: totalAlive = 1
│      [Debug This Test]
│  ⚠ carnivore-eats-meat (NEEDS RE-RECORD)
│      [Re-record]
│  
│  2 passed, 1 failed, 1 needs re-record
└─────────────────────────────────────────┘
```

### Loading Tests

Since we're browser-based and can't scan folders, options:
1. **File picker** - User selects `.md` files to load
2. **Paste JSON** - User pastes test JSON directly
3. **Test manifest** - A `tests/manifest.json` listing all test files (needs manual update)

**Recommendation:** File picker + paste JSON. Simple, no manifest maintenance.

### Running Tests

1. Parse the JSON from the loaded test file
2. Initialize simulation with the setup (seed, meemops, food)
3. Run cycles at max speed (no animation delays)
4. After `targetCycles`, compare state to `expectedOutcomes`
5. Report pass/fail with details

### Debug Mode

When a test fails:
1. Click "Debug This Test"
2. Loads the test setup into the main simulation
3. You can step through manually to see what's happening
4. Shows expected outcomes in a panel for comparison

---

## Implementation Plan

### Phase 1: Seeded Randomness
1. Create `random.js` with seedable PRNG (Mulberry32)
2. Add wrapper functions: `random()`, `randomInt(min, max)`, `randomChoice(array)`
3. Replace all `Math.random()` calls in existing code
4. Replace p5.js `random()` calls with our seeded version
5. Add seed display to UI (shows current seed)
6. Add seed input to UI (set custom seed)

### Phase 2: Map Editor
1. Create `map-editor.js` 
2. Add editor panel to HTML/CSS
3. Implement click-to-place for meemops, food, meat
4. Implement select mode with trait editing
5. Add scenario controls (seed, turns, cycles)
6. Add Clear All functionality
7. Add Export JSON (generates setup object)
8. Add Import JSON (loads setup into editor)

### Phase 3: Test Recording
1. Add recording state tracking
2. Capture initial state when recording starts
3. Capture outcomes at end of each cycle
4. Export complete test JSON
5. Add "Start Recording" / "Stop & Export" buttons

### Phase 4: Test Runner
1. Create `test-runner.js`
2. Add test panel to HTML/CSS
3. Implement test file loading (file picker + paste)
4. Implement test execution (headless, fast)
5. Implement outcome comparison
6. Display results with pass/fail/details
7. Implement "Debug This Test" to load failed test into simulation

---

## Final Design Summary

| Component | Location | Purpose |
|-----------|----------|---------|
| `random.js` | Root | Seeded PRNG, replaces Math.random |
| `map-editor.js` | Root | Map editing UI and logic |
| `test-runner.js` | Root | Test loading, execution, comparison |
| `tests/scenarios/*.md` | Folder | Test files with embedded JSON |

**Script load order** (updated):
1. `random.js` - PRNG (no dependencies)
2. `grid.js` - Uses random.js
3. `meemop.js` - Uses random.js, grid.js
4. `map-editor.js` - Uses grid.js, meemop.js
5. `test-runner.js` - Uses everything
6. `sketch.js` - Main entry, uses everything



