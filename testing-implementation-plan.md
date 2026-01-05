# Simulation Testing System Implementation Plan

## Overview

This plan outlines the implementation of a deterministic replay testing system for verifying mee-mop behaviors. The system allows recording simulation runs and replaying them to ensure behaviors haven't regressed when adding new features.

**Reference Document:** [`simulation-testing.md`](simulation-testing.md)

---

## Phase 1: Seeded Random Number Generator

**Goal:** Replace all randomness with a seedable PRNG so simulations can be deterministically replayed.

### Tasks

1. Create `random.js` with Mulberry32 PRNG implementation:
   - `seedRandom(seed)` - Initialize the PRNG with a seed
   - `random()` - Returns float 0-1 (replacement for Math.random)
   - `randomInt(min, max)` - Returns integer in range [min, max]
   - `randomFloat(min, max)` - Returns float in range [min, max]
   - `randomChoice(array)` - Returns random element from array
   - `randomChance(probability)` - Returns true with given probability (0-1)
   - `getSeed()` - Returns current seed for saving
   - `generateSeed()` - Creates a random seed (using Date.now or crypto)

2. Update `index.html` to load `random.js` first (before grid.js)

3. Audit and replace all random calls in `grid.js`:
   - Food spawn position selection
   - Burrow placement (if any randomness)
   - Any other random tile selection

4. Audit and replace all random calls in `meemop.js`:
   - Color generation
   - Movement decisions (random wandering)
   - Trait inheritance variations
   - Reproduction logic
   - Any dice rolls for future combat

5. Audit and replace all random calls in `sketch.js`:
   - Initial meemop spawning
   - Any other game setup randomness

6. Add seed display to UI:
   - Show current seed in stats panel
   - Add seed input field (text input)
   - Add "Randomize Seed" button
   - Add "Apply Seed" button to restart with entered seed

7. Auto-seed on simulation start if no seed set

### Files to Modify
- Create: `random.js`
- Modify: `index.html`, `grid.js`, `meemop.js`, `sketch.js`, `style.css`

### Acceptance Criteria
- Running simulation with same seed produces identical results
- All existing randomness now goes through seeded PRNG
- Seed is visible in UI and can be changed
- Simulation can be restarted with a specific seed

---

## Phase 2: Map Editor

**Goal:** Create an editor mode for placing meemops, food, and configuring test scenarios.

### Tasks

#### 2a: Editor State and Mode System

1. Create `map-editor.js` with editor state:
   - `editorEnabled` - Boolean toggle for editor mode
   - `editorMode` - Current mode: 'select', 'meemop', 'food', 'meat', 'erase'
   - `selectedMeemop` - Reference to currently selected meemop (or null)

2. Add editor toggle function:
   - `toggleEditor()` - Enable/disable editor mode
   - When enabling: pause simulation, show editor panel
   - When disabling: hide editor panel

#### 2b: Editor UI Panel

3. Add editor panel to `index.html`:
   - Mode buttons: Select, Place Meemop, Place Food, Place Meat, Erase
   - Selected meemop info display
   - Trait editor (when meemop selected)
   - Scenario controls section

4. Add editor styles to `style.css`:
   - Editor panel styling (similar to existing control panel)
   - Mode button active states
   - Trait editor styling

5. Add scenario controls:
   - Seed input field
   - Turns per cycle input
   - Target cycles input (for test recording)
   - Clear All button

#### 2c: Click Handling

6. Implement grid click detection:
   - Convert mouse position to grid coordinates
   - Handle click based on current editor mode

7. Implement mode behaviors:
   - **Select mode**: Click meemop to select, click empty to deselect
   - **Meemop mode**: Click empty tile to place new meemop (auto-assigns as burrow/home)
   - **Food mode**: Click empty tile to place plant food
   - **Meat mode**: Click empty tile to place meat
   - **Erase mode**: Click to remove food/meat/meemop from tile

8. Add visual feedback:
   - Highlight tile under cursor in editor mode
   - Different highlight colors per mode
   - Show placement preview

#### 2d: Meemop Trait Editor

9. Implement trait editing for selected meemop:
   - Display current traits
   - Dropdown to add new trait
   - Value input for spectrum traits (-1, 0, +1)
   - Toggle for binary traits
   - Delete trait button
   - Delete meemop button

10. Update meemop when traits change

#### 2e: Import/Export

11. Implement Export JSON:
    - Gather current seed
    - Gather all meemop positions and traits
    - Gather all food/meat positions
    - Format as setup JSON object
    - Copy to clipboard or download as file

12. Implement Import JSON:
    - Parse JSON from text input or file
    - Clear current state
    - Apply seed
    - Place meemops with traits
    - Place food/meat
    - Update display

13. Implement Clear All:
    - Remove all meemops
    - Remove all food/meat
    - Keep burrow positions
    - Reset to empty grid

### Files to Modify
- Create: `map-editor.js`
- Modify: `index.html`, `style.css`, `sketch.js` (for click handling integration)

### Acceptance Criteria
- Editor mode can be toggled on/off
- Can place meemops, food, and meat by clicking
- Can select meemops and edit their traits
- Can export current setup as JSON
- Can import JSON to recreate a setup
- Clear All resets the grid properly

---

## Phase 3: Test Recording

**Goal:** Record simulation runs step-by-step and export them as JSON test files.

### Tasks

#### 3a: Recording State

1. Add recording state to `sketch.js` or new `test-recorder.js`:
   - `isRecording` - Boolean flag
   - `recordingData` - Object accumulating recorded data
   - `recordingStartState` - Snapshot of initial state

2. Implement `startRecording()`:
   - Set `isRecording = true`
   - Capture initial state snapshot:
     - Current seed
     - Grid configuration
     - All meemop positions, traits, IDs
     - All food/meat positions
   - Initialize empty steps array

3. Implement `stopRecording()`:
   - Set `isRecording = false`
   - Finalize recording data
   - Return complete recording object

#### 3b: Step-by-Step Capture

4. Hook into turn execution to capture every step:
   - After each turn completes, if recording:
     - Capture current cycle and turn number
     - Capture all meemop states (positions, food, isHome, isDead)
     - Capture food/meat positions
     - Capture any events (deaths, reproductions, food collection)
     - Store as step snapshot

5. Create step snapshot function:
   - `captureStep(cycleNumber, turnNumber)` - Returns step object for current state

6. Hook into cycle end to capture cycle summary:
   - After each cycle ends, if recording:
     - Capture cycle summary (total alive/dead, reproductions)
     - Mark cycle boundaries in step data

#### 3c: Recording UI

7. Add recording controls to editor panel:
   - "Start Recording" button (disabled if not in editor mode)
   - "Stop Recording" button (only shown while recording)
   - Recording indicator (red dot or similar)

8. Add recording status display:
   - "Recording: Cycle X, Turn Y"
   - Number of steps captured

#### 3d: Export Test File

9. Implement test export:
   - Generate complete test JSON object:
     ```javascript
     {
       meta: { name, description, created, version, skip, needsRerecord },
       setup: { seed, turnsPerCycle, targetCycles, meemops, food, meat },
       steps: [
         { cycle: 1, turn: 1, meemops: [...], food: [...], events: [...] },
         { cycle: 1, turn: 2, meemops: [...], food: [...], events: [...] },
         ...
       ],
       cycleSummaries: [
         { afterCycle: 1, totalAlive: X, totalDead: Y, reproductions: Z },
         ...
       ]
     }
     ```
   - Prompt for test name and description
   - Export as pure JSON file (.json extension)
   - Offer download

### Files to Modify
- Create: `test-recorder.js` (or add to `sketch.js`)
- Modify: `index.html`, `style.css`, `sketch.js`

### Acceptance Criteria
- Can start and stop recording
- Recording captures initial state correctly
- Every step is captured during recording
- Cycle summaries are captured at end of each cycle
- Can export recording as JSON file
- Recording indicator visible during recording

---

## Phase 4: Test Runner

**Goal:** Load test files, replay them, and verify outcomes match.

### Tasks

#### 4a: Test Runner Core

1. Create `test-runner.js` with core functions:
   - `loadTest(jsonOrMarkdown)` - Parse test from JSON or markdown string
   - `runTest(testData)` - Execute test and return results
   - `compareOutcomes(expected, actual)` - Compare and return differences

2. Implement test parsing:
   - If markdown: extract JSON from code block
   - Parse JSON into test object
   - Validate required fields exist

3. Implement test execution:
   - Initialize simulation with test setup (seed, meemops, food)
   - Run simulation for `targetCycles` cycles
   - Capture actual outcomes at specified cycle checkpoints
   - Run at maximum speed (no delays, no rendering)

4. Implement outcome comparison:
   - Compare each expected outcome with actual
   - Check meemop states (alive, food count, isHome)
   - Check totals (totalAlive, totalDead, reproductions)
   - Return list of differences (or empty if match)

#### 4b: Headless Execution

5. Implement headless simulation run:
   - Function to run N cycles without rendering
   - Use existing simulation logic
   - Skip all draw calls and delays
   - Return final state

6. Ensure simulation can be reset and re-initialized:
   - `initializeFromSetup(setup)` - Clear state and apply test setup
   - Must work without affecting UI state

#### 4c: Test Runner UI

7. Add test panel to `index.html`:
   - "Load Test" button (file picker)
   - "Paste Test" button (opens text area for pasting)
   - "Run All" button
   - Results display area

8. Add test panel styles to `style.css`:
   - Panel layout
   - Result item styling (pass/fail/skip/needs-rerecord icons)
   - Expandable details for failures

9. Implement results display:
   - Show each test with status icon
   - ✓ = passed (green)
   - ✗ = failed (red) with expandable details
   - ⚠ = needs re-record (yellow)
   - ○ = skipped (gray)
   - Show summary: "X passed, Y failed, Z needs re-record"

#### 4d: Multiple Tests

10. Implement batch test loading:
    - Allow selecting multiple files
    - Or paste multiple JSON objects
    - Queue and run sequentially

11. Implement test queue management:
    - Track loaded tests
    - Run button executes all
    - Show progress during run

#### 4e: Debug Mode

12. Implement "Debug This Test" for failed tests:
    - Load test setup into main simulation
    - Show expected outcomes in a panel
    - Allow stepping through manually
    - Highlight differences from expected

13. Add debug panel:
    - Shows expected outcome for current cycle
    - Updates as you step through
    - Indicates where divergence occurred

### Files to Modify
- Create: `test-runner.js`
- Modify: `index.html`, `style.css`, `sketch.js`

### Acceptance Criteria
- Can load test files (single or multiple)
- Tests run to completion without rendering
- Pass/fail correctly detected
- Results displayed clearly with details on failures
- Debug mode loads failed test for investigation
- Skipped and needs-rerecord tests handled appropriately

---

## Phase 5: Polish and Integration

**Goal:** Refine the system and ensure everything works together smoothly.

### Tasks

1. Add keyboard shortcuts:
   - `E` - Toggle editor mode
   - `R` - Start/stop recording
   - `T` - Open test runner panel

2. Add editor mode indication:
   - Visual border or overlay on canvas when in editor mode
   - Different cursor styles per mode

3. Ensure simulation controls work correctly with editor:
   - Disable play/step buttons while in pure editor mode
   - Enable when ready to record

4. Add confirmation dialogs:
   - Confirm before Clear All
   - Confirm before stopping recording without export
   - Confirm before loading new setup (will overwrite current)

5. Add help/instructions:
   - Tooltip on hover for editor mode buttons
   - Brief instructions in editor panel
   - Link to full documentation

6. Create `tests/scenarios/` folder structure:
   - Add README explaining test format
   - Add one example test file

7. Update `AGENTS.md` with testing system documentation

### Files to Modify
- Modify: All JS files for keyboard shortcuts
- Modify: `style.css` for visual refinements
- Create: `tests/scenarios/README.md`
- Create: `tests/scenarios/example-test.md`
- Modify: `AGENTS.md`

### Acceptance Criteria
- Keyboard shortcuts work
- Editor mode is clearly indicated
- Confirmation dialogs prevent accidental data loss
- Example test exists and passes
- Documentation updated

---

## Script Load Order (Final)

Update `index.html` to load scripts in this order:

```html
<script src="random.js"></script>
<script src="grid.js"></script>
<script src="meemop.js"></script>
<script src="map-editor.js"></script>
<script src="test-recorder.js"></script>
<script src="test-runner.js"></script>
<script src="sketch.js"></script>
```

---

## Implementation Order Recommendation

For a smooth rollout with testable increments:

1. **Phase 1** → Seeded random (foundation for everything)
2. **Phase 2a-2c** → Basic editor (place things, click handling)
3. **Phase 2d-2e** → Trait editing and import/export
4. **Phase 3** → Recording system
5. **Phase 4a-4b** → Test runner core (headless execution)
6. **Phase 4c-4e** → Test runner UI and debug mode
7. **Phase 5** → Polish

Each phase builds on the previous and can be tested independently.

---

## Test File Format Reference

### JSON Structure

```json
{
  "meta": {
    "name": "test-name-kebab-case",
    "description": "Human-readable description of the behavior being verified",
    "created": "2026-01-05",
    "version": 1,
    "skip": false,
    "needsRerecord": false
  },
  "setup": {
    "seed": 12345,
    "turnsPerCycle": 5,
    "targetCycles": 1,
    "gridSize": 20,
    "meemops": [
      {
        "id": "m0",
        "x": 0,
        "y": 2,
        "homeX": 0,
        "homeY": 2,
        "traits": { "greed": 0, "speed": 0 },
        "binaryTraits": {}
      }
    ],
    "food": [
      { "x": 2, "y": 2 }
    ],
    "meat": []
  },
  "steps": [
    {
      "cycle": 1,
      "turn": 1,
      "meemops": [
        {
          "id": "m0",
          "x": 0,
          "y": 2,
          "food": 0,
          "isHome": true,
          "isDead": false
        }
      ],
      "food": [
        { "x": 2, "y": 2 }
      ],
      "meat": [],
      "events": []
    },
    {
      "cycle": 1,
      "turn": 2,
      "meemops": [
        {
          "id": "m0",
          "x": 1,
          "y": 2,
          "food": 0,
          "isHome": false,
          "isDead": false
        }
      ],
      "food": [
        { "x": 2, "y": 2 }
      ],
      "meat": [],
      "events": []
    }
  ],
  "cycleSummaries": [
    {
      "afterCycle": 1,
      "totalAlive": 1,
      "totalDead": 0,
      "reproductions": 0
    }
  ]
}
```

---

## Notes for Agents

- Phase 1 is critical - all other phases depend on deterministic randomness
- Test the seeded random thoroughly before moving on
- The editor can be useful even before recording is implemented
- Keep UI consistent with existing control panel styling
- Reference `simulation-testing.md` for design decisions
- Reference `AGENTS.md` for project context and existing code structure


