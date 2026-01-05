# Mee-mops State System Documentation

## Overview

Mee-mops use a priority-based state system to determine their behavior. Each turn, all possible states are evaluated, their priorities calculated, and the state with the highest priority becomes the active behavior.

---

## State Constants

There are **7 possible states** a mee-mop can be in:

| State Constant | Value | Description |
|----------------|-------|-------------|
| `STATE_ASLEEP` | `'ASLEEP'` | At home with enough food, staying put |
| `STATE_STOCKPILE` | `'STOCKPILE'` | Searching for extra food even though they have enough |
| `STATE_FORAGE` | `'FORAGE'` | Actively searching for food |
| `STATE_WANDER` | `'WANDER'` | Moving away from burrow when no food detected |
| `STATE_RETURN_HOME` | `'RETURN_HOME'` | Heading back to a burrow |
| `STATE_FLEE` | `'FLEE'` | Running away from threats |
| `STATE_HUNT` | `'HUNT'` | Chasing and attacking prey |

---

## State-Related Properties

Each mee-mop has the following state-related properties:

### Core State Properties

```javascript
this.state = STATE_ASLEEP;  // Current behavior state (one of the 7 states above)
this.isHome = true;         // Whether currently at a burrow
this.isReturning = false;   // Legacy flag (deprecated, replaced by state)
this.isDead = false;        // Whether the mee-mop is dead
this.isDying = false;       // Whether death animation is playing
this.stayingHomeThisCycle = false;  // Force ASLEEP state if has extra food
```

### Combat-Related State Properties

```javascript
this.hp = 2;                // Current hit points (2 for normal, 3 for cannibals)
this.maxHp = 2;             // Maximum hit points
this.hasCombatThisTurn = false;  // Prevents multiple combats per turn
```

### Food-Related Properties

```javascript
this.food = 0;              // Amount of food currently carrying
```

**Constants:**
- `FOOD_NEEDED = 1` - Minimum food required to survive a cycle
- `FOOD_TO_REPRODUCE = 2` - Food needed to reproduce

---

## State Restrictions Based on Traits

Some states are **permanently disabled** unless the mee-mop possesses certain traits. This is checked before priority calculation - if a state is not allowed, it returns `-100` priority (disabled).

### Trait-Based Restrictions

| State | Required Trait | Notes |
|-------|----------------|-------|
| `STATE_HUNT` | `cannibalism === true` | Only cannibals can hunt other mee-mops |
| `STATE_STOCKPILE` | `fertility !== -1` | Infertile mee-mops cannot stockpile food |

### Implementation

The `isStateAllowed(state)` method checks trait requirements:

```javascript
isStateAllowed(state) {
    switch (state) {
        case STATE_HUNT:
            return this.binaryTraits.cannibalism === true;
            
        case STATE_STOCKPILE:
            return this.traits.fertility !== -1;
            
        default:
            return true; // All other states allowed by default
    }
}
```

**To add new restrictions:** Simply add a new `case` statement in `isStateAllowed()` with the trait check.

---

## Priority Calculation System

### How Priority Works

1. **Each state calculates its priority** using a dedicated function
2. **All priorities are compared** - the highest priority wins
3. **Tie-breaking rules** apply when multiple states have the same priority
4. **The winning state** becomes `this.state` and determines behavior

### Priority Calculation Formula

Each state's priority is calculated independently:

```javascript
priority = basePriority + situationModifiers + traitModifiers
```

**Important:** Negative priorities (like `-100`) effectively disable a state.

---

## Detailed Priority Calculations

### 1. ASLEEP Priority

**Function:** `calculateAsleepPriority()`

**Base Priority:** `0`

**Modifiers:**
- **Must be at home:** If `!this.isHome`, returns `-100` (disabled)
- **Must have enough food:** If `this.food >= FOOD_NEEDED`, adds `+10`

**Final Priority Range:** `-100` (disabled) or `0-10`

**Example Calculations:**
- At home with 1 food: `0 + 10 = 10`
- At home with 0 food: `0` (no bonus)
- Not at home: `-100` (disabled)

---

### 2. STOCKPILE Priority

**Function:** `calculateStockpilePriority(currentTurn, turnsPerCycle)`

**Base Priority:** `1`

**Trait Restriction:** **Disabled if infertile** (`fertility === -1`)

**Modifiers:**
- **Trait check:** If `!isStateAllowed(STATE_STOCKPILE)`, returns `-100` (disabled)
- **Cannot be at home:** If `this.isHome`, returns `-100` (disabled)
- **Has enough food:** If `this.food >= FOOD_NEEDED`, adds `+7`

**Final Priority Range:** `-100` (disabled) or `1-8`

**Example Calculations:**
- Away from home with 1 food: `1 + 7 = 8`
- Away from home with 0 food: `1`
- At home: `-100` (disabled)

---

### 3. FORAGE Priority

**Function:** `calculateForagePriority(currentTurn, turnsPerCycle)`

**Base Priority:** `2`

**Modifiers:**
- **Cannot be at home with enough food:** If `this.isHome && this.food >= FOOD_NEEDED`, returns `-100` (disabled)
- **At home with no food detected:** If `this.isHome && !nearestFood`, returns `-100` (disabled)
- **No food detected:** If `!nearestFood`, subtracts `-5`
- **Turn-based increase:** Adds `+currentTurn` (turn 1 = +1, turn 2 = +2, etc.)

**Final Priority Range:** `-100` (disabled) or `-3` to `7+` (depending on turn)

**Example Calculations:**
- Turn 1, food detected: `2 + 1 = 3`
- Turn 2, food detected: `2 + 2 = 4`
- Turn 3, no food detected: `2 - 5 + 3 = 0`
- Turn 5, food detected: `2 + 5 = 7`
- At home with enough food: `-100` (disabled)

---

### 4. WANDER Priority

**Function:** `calculateWanderPriority(currentTurn, turnsPerCycle)`

**Base Priority:** `1`

**Modifiers:**
- **Cannot be at home with enough food:** If `this.isHome && this.food >= FOOD_NEEDED`, returns `-100` (disabled)
- **For cannibals:** If no mee-mops AND no food detected, adds `+8`
- **For non-cannibals:** If no food detected AND `food < FOOD_NEEDED`, adds `+8`

**Final Priority Range:** `-100` (disabled) or `1-9`

**Example Calculations:**
- Non-cannibal, no food detected, has 0 food: `1 + 8 = 9`
- Non-cannibal, no food detected, has 1 food: `1` (no bonus)
- Cannibal, no mee-mops and no food: `1 + 8 = 9`
- Cannibal, mee-mops detected: `1` (no bonus)
- At home with enough food: `-100` (disabled)

---

### 5. RETURN_HOME Priority

**Function:** `calculateReturnHomePriority(currentTurn, turnsPerCycle)`

**Base Priority:** `0`

**Modifiers:**
- **Cannot already be home:** If `this.isHome`, returns `-100` (disabled)
- **Turn-based increase:** Adds `+currentTurn` (turn 1 = +1, turn 2 = +2, etc.)
- **Has enough food:** If `this.food >= FOOD_NEEDED`, adds `+5`

**Final Priority Range:** `-100` (disabled) or `1-10+` (depending on turn)

**Example Calculations:**
- Turn 1, has 0 food: `0 + 1 = 1`
- Turn 1, has 1 food: `0 + 1 + 5 = 6`
- Turn 3, has 0 food: `0 + 3 = 3`
- Turn 3, has 1 food: `0 + 3 + 5 = 8`
- Turn 5, has 1 food: `0 + 5 + 5 = 10`
- Already at home: `-100` (disabled)

---

### 6. FLEE Priority

**Function:** `calculateFleePriority()`

**Base Priority:** `-100` (disabled by default)

**Modifiers:**
- **Timid trait:** If cardinally adjacent to another mee-mop, adds `+10`
- **Stronger enemies nearby:** If any nearby mee-mop has higher attack power, adds `+50`
- **Low HP:** If `this.hp < this.maxHp`, adds `+30`

**Final Priority Range:** `-100` (disabled) to `-60` (timid only) to `-20` (timid + low HP) to `+50` (stronger enemy) to `+90` (all conditions)

**Example Calculations:**
- No threats: `-100` (disabled)
- Timid, adjacent to mee-mop: `-100 + 10 = -90`
- Injured (HP < maxHP): `-100 + 30 = -70`
- Stronger enemy nearby: `-100 + 50 = -50`
- Timid + injured + stronger enemy: `-100 + 10 + 30 + 50 = -10`

---

### 7. HUNT Priority

**Function:** `calculateHuntPriority(currentTurn, turnsPerCycle)`

**Trait Restriction:** **Only allowed for cannibals** (`cannibalism === true`)

**Special Case - Cannibals:**
- **Trait check:** If `!isStateAllowed(STATE_HUNT)`, returns `-100` (disabled)
- If `this.binaryTraits.cannibalism` is true:
  - If no mee-mops in detection range: returns `0`
  - If mee-mops detected: returns **same priority as FORAGE** (equal, not +1)
  - Tie-breaking ensures HUNT wins ties for cannibals

**Normal Case - Non-Cannibals:**
- **Base Priority:** `-100` (disabled by default)
- **Trait restriction:** Non-cannibals cannot hunt (returns `-100` immediately)

**Final Priority Range:** 
- Cannibals: `0` (no prey) or `FORAGE priority` (prey detected)
- Non-cannibals: `-100` (permanently disabled)

**Example Calculations:**
- Cannibal, no mee-mops: `0`
- Cannibal, mee-mops detected (turn 3): `FORAGE priority = 2 + 3 = 5`
- Carnivore, weaker prey: `-100 + 20 = -80`
- Carnivore, much stronger prey: `-100 + 20 + 10 = -70`
- Herbivore/Omnivore: `-100` (disabled)

---

## State Selection Process

### Step 1: Calculate All Priorities

```javascript
let priorities = {
    [STATE_ASLEEP]: this.calculateAsleepPriority(),
    [STATE_STOCKPILE]: this.calculateStockpilePriority(currentTurn, turnsPerCycle),
    [STATE_FORAGE]: this.calculateForagePriority(currentTurn, turnsPerCycle),
    [STATE_WANDER]: this.calculateWanderPriority(currentTurn, turnsPerCycle),
    [STATE_RETURN_HOME]: this.calculateReturnHomePriority(currentTurn, turnsPerCycle),
    [STATE_FLEE]: this.calculateFleePriority(),
    [STATE_HUNT]: this.calculateHuntPriority(currentTurn, turnsPerCycle)
};
```

### Step 2: Find Maximum Priority

```javascript
let maxPriority = -Infinity;
let chosenState = STATE_ASLEEP;

for (let [state, priority] of Object.entries(priorities)) {
    if (priority > maxPriority) {
        maxPriority = priority;
        chosenState = state;
    }
}
```

### Step 3: Apply Tie-Breaking Rules

Tie-breaking happens **in this order**:

1. **Cannibals - HUNT wins ties:**
   ```javascript
   if (this.binaryTraits.cannibalism && priorities[STATE_HUNT] === maxPriority) {
       chosenState = STATE_HUNT;
   }
   ```

2. **FORAGE wins all ties** (except HUNT for cannibals):
   ```javascript
   else if (priorities[STATE_FORAGE] === maxPriority) {
       chosenState = STATE_FORAGE;
   }
   ```

3. **RETURN_HOME wins ties** (except with FORAGE/HUNT):
   ```javascript
   else if (priorities[STATE_RETURN_HOME] === maxPriority) {
       chosenState = STATE_RETURN_HOME;
   }
   ```

4. **Otherwise:** Use the state found in Step 2

---

## State Behavior Execution

Once a state is selected, the `takeTurn()` method executes behavior based on the state:

### ASLEEP
- Does nothing (stays in place)
- Only occurs when `stayingHomeThisCycle` is true OR priority calculation determines it

### STOCKPILE
- Leaves home if at home
- Calls `searchForFood()` to find food

### FORAGE
- Leaves home if at home
- Calls `searchForFood()` to find food

### WANDER
- Leaves home if at home
- Calls `wanderAwayFromBurrow()` to move away from burrow

### RETURN_HOME
- Leaves home flag if somehow set
- Calls `moveTowardsNearestBurrow()` to pathfind to nearest burrow

### FLEE
- Leaves home if at home
- Calls `fleeFromMeemops()` to move away from threats

### HUNT
- Leaves home if at home
- Calls `huntPrey(currentTurn)` to chase and attack prey

---

## State Restrictions

### Burrow Movement Restrictions

Some states **cannot move into burrows**:

```javascript
canMoveIntoBurrow() {
    // These states CANNOT move into burrows:
    if (this.state === STATE_STOCKPILE || 
        this.state === STATE_FORAGE || 
        this.state === STATE_HUNT || 
        this.state === STATE_WANDER) {
        return false;
    }
    // These states CAN move into burrows:
    // STATE_ASLEEP, STATE_RETURN_HOME, STATE_FLEE
    return true;
}
```

### Combat Restrictions

- **HUNT state only:** Combat moves (`attemptCombatMove()`) only work when `this.state === STATE_HUNT`
- **One combat per turn:** `hasCombatThisTurn` flag prevents multiple combats

---

## Common Priority Scenarios

### Early Turn (Turn 1-2), Away from Home, No Food

| State | Priority | Notes |
|-------|----------|-------|
| ASLEEP | `-100` | Not at home |
| STOCKPILE | `1` | No food bonus |
| FORAGE | `3-4` | Turn bonus + base |
| WANDER | `9` | No food detected bonus |
| RETURN_HOME | `1-2` | Low turn bonus |
| FLEE | `-100` | No threats |
| HUNT | `0` or `-100` | Depends on traits |

**Winner:** WANDER (priority 9)

---

### Mid Turn (Turn 3), Away from Home, Has Food

| State | Priority | Notes |
|-------|----------|-------|
| ASLEEP | `-100` | Not at home |
| STOCKPILE | `8` | Has food bonus |
| FORAGE | `5` | Turn bonus |
| WANDER | `1` | No bonus (has food) |
| RETURN_HOME | `8` | Turn + food bonus |
| FLEE | `-100` | No threats |
| HUNT | `0` or `-100` | Depends on traits |

**Winner:** Tie between STOCKPILE and RETURN_HOME (both 8)
**Tie-breaker:** RETURN_HOME wins (tie-breaking rule #3)

---

### Late Turn (Turn 5), Away from Home, Has Food

| State | Priority | Notes |
|-------|----------|-------|
| ASLEEP | `-100` | Not at home |
| STOCKPILE | `8` | Has food bonus |
| FORAGE | `7` | Turn bonus |
| WANDER | `1` | No bonus |
| RETURN_HOME | `10` | High turn + food bonus |
| FLEE | `-100` | No threats |
| HUNT | `0` or `-100` | Depends on traits |

**Winner:** RETURN_HOME (priority 10)

---

### At Home, Has Enough Food

| State | Priority | Notes |
|-------|----------|-------|
| ASLEEP | `10` | At home + food bonus |
| STOCKPILE | `-100` | Disabled (at home) |
| FORAGE | `-100` | Disabled (at home + food) |
| WANDER | `-100` | Disabled (at home + food) |
| RETURN_HOME | `-100` | Disabled (at home) |
| FLEE | `-100` | No threats |
| HUNT | `0` or `-100` | Depends on traits |

**Winner:** ASLEEP (priority 10)

---

### Cannibal with Prey Detected (Turn 3)

| State | Priority | Notes |
|-------|----------|-------|
| ASLEEP | `-100` or `10` | Depends on location |
| STOCKPILE | `1-8` | Depends on location |
| FORAGE | `5` | Turn bonus |
| WANDER | `1` | No bonus |
| RETURN_HOME | `3-8` | Depends on location/food |
| FLEE | `-100` | No threats |
| HUNT | `5` | **Same as FORAGE** |

**Winner:** Tie between FORAGE and HUNT (both 5)
**Tie-breaker:** HUNT wins (cannibal tie-breaking rule #1)

---

## Debugging Priority Issues

### Common Problems

1. **State not activating when expected:**
   - Check if state is disabled (`-100` priority)
   - Verify conditions (e.g., `isHome`, `food` level)
   - Check tie-breaking rules

2. **Wrong state selected:**
   - Calculate all priorities manually
   - Check for tie-breaking order
   - Verify trait conditions (cannibalism, timid, etc.)

3. **State stuck:**
   - Check `stayingHomeThisCycle` flag (forces ASLEEP)
   - Verify `isHome` status is updating correctly
   - Check if state allows burrow movement

### Priority Calculation Checklist

For each state, verify:
- [ ] Base priority is correct
- [ ] Disabling conditions (`-100` returns) are correct
- [ ] Modifiers are applied correctly
- [ ] Turn-based modifiers use `currentTurn` correctly
- [ ] Trait checks match trait values
- [ ] Food checks use `FOOD_NEEDED` constant

---

## Summary

The priority system works by:
1. **Calculating** each state's priority independently
2. **Comparing** all priorities to find the maximum
3. **Applying** tie-breaking rules when needed
4. **Executing** behavior based on the selected state

Priority values are **relative** - the highest priority wins, regardless of absolute value. Negative priorities effectively disable states, while positive priorities compete for selection.

