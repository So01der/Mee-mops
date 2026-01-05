# Mee-mops Trait System Implementation Plan

## Overview

This plan outlines the incremental implementation of the trait system described in `traits.md`. Each phase is designed to be handed off to an agent for independent implementation.

**Reference Document:** [`traits.md`](traits.md)

---

## Phase 1: Core Trait Data Structure

**Goal:** Refactor the Meemop class to use the new trait system.

### Tasks
1. Replace current `this.traits` object with new structure:
   - Spectrum traits object (diet, speed, greed, sense, strength, fertility)
   - Binary traits object (empty for now, to be populated in later phases)
2. Update constructor to accept and initialize new trait format
3. Update `generateColor()` to use new trait structure (temporary - will be replaced in Phase 3)
4. Update trait inheritance in `endCycle()` reproduction logic
5. Ensure backward compatibility with existing simulation

### Acceptance Criteria
- Meemops spawn with spectrum traits defaulting to 0
- Traits are properly passed to offspring
- Existing simulation still runs without errors

---

## Phase 2: Behavior State Machine

**Goal:** Implement the priority-based state system.

### Tasks
1. Add behavior state property to Meemop (`this.state`)
2. Define state constants: `IDLE`, `FORAGE`, `RETURN_HOME`, `FLEE`, `HUNT`
3. Implement priority calculation functions:
   - `calculateIdlePriority()`
   - `calculateForagePriority(currentTurn)`
   - `calculateReturnHomePriority(currentTurn)`
   - `calculateFleePriority(nearbyMeemops)` (stub for now)
   - `calculateHuntPriority(nearbyMeemops)` (stub for now)
4. Implement `determineState()` function that selects highest priority
5. Refactor `takeTurn()` to use state-based decision making
6. Keep existing pathfinding logic, just change when it's triggered

### Acceptance Criteria
- Meemops transition between IDLE, FORAGE, and RETURN_HOME states
- State changes are visible in console/debug (optional)
- Existing behavior preserved (should act similar to before)

---

## Phase 3: Visual Redesign

**Goal:** Replace current face design with stacked circles and trait indicators.

### Tasks
1. Redesign `draw()` method:
   - Remove eyes, pupils, and mouth
   - Draw two stacked circles (top smaller, bottom larger)
2. Implement color mapping for Diet trait (top circle):
   - -1 = Green (herbivore)
   - 0 = Yellow (omnivore)
   - +1 = Red (carnivore)
3. Implement secondary circle coloring (bottom circle):
   - Based on behavior/temperament traits (aggressive vs passive)
   - Default to neutral gray for now
4. Add speed indicator (border style):
   - -1 = Dashed outline
   - 0 = Solid outline
   - +1 = Thicker glowing outline
5. Add strength indicator (size modifier):
   - -1 = 0.85x scale
   - 0 = 1.0x scale
   - +1 = 1.15x scale
6. Keep food indicator dots
7. Keep birth/death animations (adjust for new shape)

### Acceptance Criteria
- Meemops display as two stacked circles
- Diet trait clearly visible via top circle color
- Speed visible via border style
- Strength visible via size
- Animations still work

---

## Phase 4: Core Spectrum Trait Effects

**Goal:** Implement gameplay effects for spectrum traits.

### Tasks

#### 4a: Speed Trait
- Modify movement in `takeTurn()`:
  - -1 = 1 step per turn
  - 0 = 2 steps per turn (current behavior)
  - +1 = 4 steps per turn
- Implement death condition for speed +1:
  - Fast mee-mops (+1) die if not in a burrow with food by turn 5
  - Effectively has one turn less to get food and return home
  - Check in `endCycle()` or survival logic

#### 4b: Greed Trait
- Modify food goal calculation:
  - -1 = Deferred for later implementation (kind/generous behavior)
  - 0 = 1x food goal (current behavior)
  - +1 = 2x food goal
- Note: Greedy mee-mops (+1) still reproduce normally (same reproduction logic as normal)
- Note: Kind behavior (sharing) deferred to Phase 8

#### 4c: Sense Trait
- Modify `findNearestFood()` detection range:
  - -1 = 4 tiles (oblivious)
  - 0 = 5 tiles (current behavior)
  - +1 = 7 tiles (sensible)
- As specified in `traits.md`

#### 4d: Strength Trait
- Store attack/defense values (for future combat):
  - -1 = 0.5x attack power
  - 0 = 1.0x attack power
  - +1 = 2.0x attack power
- Effect on FLEE priority (weaker = more likely to flee)

#### 4e: Fertility Trait
- Modify reproduction in `endCycle()`:
  - -1 = Can never reproduce (0% reproduction chance, infertile)
  - 0 = Normal reproduction logic (current behavior)
  - +1 = Always produces one more offspring than a normal mee-mop would
    - If normal reproduction would produce N offspring, fertile produces N+1
    - Applies to base reproduction count

#### 4f: Diet Trait
- Modify `checkForFood()`:
  - -1 = Can only eat plants (TILE_FOOD)
  - 0 = Can eat plants and meat (current behavior if carnivore)
  - +1 = Can only eat meat (TILE_MEAT)
- Update `findNearestFood()` to respect diet preference
- As specified in `traits.md`

### Acceptance Criteria
- Each trait has measurable gameplay effect
- Traits interact correctly (fast + greedy needs lots of food)
- Herbivores ignore meat, carnivores ignore plants

---

## Phase 5: Binary Traits (First Batch)

**Goal:** Implement first set of binary traits that work with current systems.

### Traits to Implement

#### 5a: Timid
- Stay 1 cell away from other meemops when moving
- Increase FLEE priority modifier
- Add visual indicator (light blue dot)

#### 5b: Nomadic  
- Track previous burrows visited
- Never return to same burrow
- Randomly select new home burrow at cycle end
- Add visual indicator (brown dot)

#### 5c: Home Bound
- Always return to original burrow
- Add visual indicator
- (Boot intruders deferred until combat system)

#### 5d: Scavenger
- Prefer meat over plant food in `findNearestFood()`
- Only activates if meemop has eaten meat before
- Add visual indicator (dark gray dot)

#### 5e: Smart
- In `determineState()`, always pick optimal choice
- No random variation in decisions
- Add visual indicator (gold dot)

### Acceptance Criteria
- Each binary trait has working gameplay effect
- Visual indicators visible on meemops with traits
- Traits can be inherited

---

## Phase 6: Combat System Foundation

**Goal:** Enable meemop-on-meemop interactions.

### Tasks
1. Mee-mops should have HP. Their base HP is 2. If it is less then two, they are injured and have a scratch mark on their top half. If it is 0, they die. They gain 1 HP every cycle they survive, but may not exceed 2.
2. Implement collision detection between meemops
3. Implement basic combat resolution:
   - Combat should take place over multiple rounds
   - I think I want the system to take the attack power of the first combatant and divide it by the power of the second combatant. Then do the same for the second combatant. Each result is divided by the sum of both results and the results is the chance of each Mee-mop winning the round.
   - The loser of the round loses one HP. The battle continues until three rounds have been finished or one of the combatants is dead.
   e.g. The attacker has an attack power of 10, and so does the defender. They both have 1/2 chance of winning hte round, or 50%.
   Or the attacker has an attack power of 10, but the defender has an attack power of 20. The Defender has a 2/3 cchancee of winning, while the attacker has only 1/3.
4. Implement death from combat (use existing death system)
5. Update HUNT state to actually chase and attack
6. Update FLEE state to run from threats

### Acceptance Criteria
- Meemops can fight each other
- Stronger meemops win more often
- Defeated meemops die and leave meat

---

## Phase 7: Combat-Dependent Binary Traits

**Goal:** Implement traits that require combat system.

### Traits to Implement

#### 7a: Cannibalism
- Enable HUNT state for this meemop
- Target other meemops as prey
- Add visual indicator (dark red dot)

#### 7b: Territorial
- Attack nearby meemops when crowded
- Triggered by proximity threshold
- Add visual indicator (dark orange dot)

#### 7c: Robber
- Can steal food instead of killing
- Target meemops with food
- Add visual indicator (orange dot)

#### 7d: Poisonous
- When eaten, deal damage to attacker
- Add visual indicator (purple dot)

#### 7e: Judo (Knowledge trait)
- When fighting and rolling highest, special attack
- Stuns opponent
- Add visual indicator

### Acceptance Criteria
- Each trait creates unique combat behavior
- Cannibals hunt other meemops
- Robbers steal instead of kill
- Poisonous meemops are dangerous to eat

---

## Phase 8: Advanced Binary Traits

**Goal:** Implement remaining complex traits.

### Traits to Implement

#### 8a: Kind (Greed -1) - Sharing Behavior
- If adjacent meemop has 0 food and self has 2+, share 1 food
- Track friendships formed through sharing
- Requires proximity detection

#### 8b: Friendly
- Won't attack relatives (requires relationship tracking)
- Requires family tree or generation tracking

#### 8c: Parasitic
- After failed attack, may latch onto target
- Forced food sharing each turn
- Complex multi-turn interaction

#### 8d: Thick Skin
- Reduce damage taken
- Increase food consumption slightly
- Add visual indicator (thicker outline)

#### 8e: Unstable
- Deal damage to adjacent meemops each turn
- Need 2 food to survive
- Add pulsing visual effect

### Acceptance Criteria
- Kind meemops share food
- Parasitic attachment works
- Unstable area damage works

---

## Phase 9: Mutation & Evolution System

**Goal:** Implement trait mutation and evolution mechanics.

### Tasks
1. Implement mutation chance on reproduction (10% default)
2. Implement Mutable trait (all traits random on birth)
3. Implement Immutable trait (no mutations, exact copy)
4. Add spontaneous trait generation (5% chance for new binary traits)
5. Track trait frequency in population (for future statistics)

### Acceptance Criteria
- Offspring occasionally have different traits than parents
- Mutable meemops have completely random offspring
- Immutable meemops produce exact copies
- Population evolves over many cycles

---

## Phase 10: Future Systems (Deferred)

These are noted for future implementation but not part of initial rollout:

### 10a: Virus System
- Implement diseases that spread between meemops
- Immunity trait becomes relevant
- Weak Immune / Immune spectrum affects susceptibility
- Anti-Virus knowledge trait enables avoidance

### 10b: Venomous Trait
- Active venom attack (vs Poisonous which is passive)
- Requires combat system extension

### 10c: Carnivorous (Evolved Trait)
- Trigger: Eating only meat for 3 cycles
- Permanently changes diet to +1
- Grants strength and speed bonus

### 10d: Relationship/Family System
- Track parent-child relationships
- Enable Friendly trait functionality
- Track "friendships" from Kind interactions

---

## Traits Requiring Revision

The following traits from the original CSV need adjustment for this system:

| Trait | Issue | Recommended Change |
|-------|-------|-------------------|
| **Speed** | Original: "Can not last as long without food" | Implemented: +1 = 4 steps/turn, dies if not in burrow with food by turn 5 |
| **Sensible** | Vague "takes less risks" | Define: +2 detection range, +15 FLEE priority |
| **Smart** | "Always makes best decision" is complex | Simplify: Removes randomness from decisions |
| **Carnivorous** | Originally an evolved feature | Keep as evolved, triggered by diet behavior |
| **Thick Skin** | "Can't last as long without food" | Clarify: Needs 1.2x food for defense bonus |
| **Judo** | "Rolls highest number" unclear | Clarify: 10% chance on attack for bonus damage + stun |
| **Mutable** | "Broken gene combo" unclear trigger | Simplify: Rare spontaneous trait (2% chance at birth) |
| **Immutable** | "Exact replica" trigger unclear | Simplify: Rare spontaneous trait (2% chance at birth) |
| **Venomous** | Completely undefined | Define: Active attack that poisons, vs Poisonous (passive) |
| **Parasitic** | Complex multi-turn mechanic | Simplify: Steal 1 food per turn while attached |
| **Anti-Virus** | Requires virus system | Defer to Phase 10 |

---

## Implementation Order Recommendation

For a smooth rollout with testable increments:

1. **Phase 1** → Foundation (required for everything)
2. **Phase 3** → Visual (can see traits immediately)
3. **Phase 4** → Spectrum effects (core gameplay changes)
4. **Phase 2** → State machine (enables complex behavior)
5. **Phase 5** → First binary traits (expand variety)
6. **Phase 6** → Combat (big feature unlock)
7. **Phase 7** → Combat traits (utilize combat system)
8. **Phase 9** → Mutation (enables evolution)
9. **Phase 8** → Advanced traits (polish)
10. **Phase 10** → Future (expansion)

---

## Notes for Agents

- Each phase should be implementable independently (with dependencies noted)
- Test after each phase before moving to next
- Reference `traits.md` for detailed specifications
- Reference `meemop.js` for current implementation
- Reference `AGENTS.md` for project context
- Keep backward compatibility until Phase 3 (visual change is breaking)

