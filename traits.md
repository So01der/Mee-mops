# Mee-mops Trait System Design

## Overview

This document defines the comprehensive trait system for mee-mops, including trait definitions, visual representation, and behavior priority system. The system is designed to be modular and easily extensible.

---

## 1. Trait Value System

### Hybrid Approach

The trait system uses a hybrid approach combining:
- **Spectrum traits** (-1, 0, +1): Traits that exist on a continuum
- **Binary traits** (true/false): Traits that are either present or absent

### Spectrum Traits

| Trait | -1 | 0 | +1 | Effects |
|-------|----|----|-----|---------|
| **Diet** | Herbivore | Omnivore | Carnivore | Determines what food sources can be consumed |
| **Speed** | Slow | Normal | Fast | Movement tiles per turn, food consumption rate |
| **Greed** | Kind/Generous | Normal | Greedy | Food goal multiplier, sharing behavior |
| **Sense** | Oblivious | Normal | Sensible | Detection range, risk assessment |
| **Strength** | Weak | Normal | Strong | Combat effectiveness, carrying capacity |
| **Fertility** | Infertile | Normal | Fertile | Reproduction chance and offspring count |
| **Immunity** | Weak Immune | Normal | Immune | Disease resistance *(future - virus system)* |

**Trait Consolidations:**
- **Kind** → Greed at -1 (generous mee-mops share food with others)
- **Weak Immune / Immune** → Immunity spectrum (to be implemented with virus system later)

### Binary Traits

| Trait | Type | Obtainment | Effect | Notes |
|-------|------|------------|--------|-------|
| **Cannibalism** | Genetic | Birth | Attacks and eats other mee-mops | Unlocks HUNT state |
| **Robber** | Genetic | Birth | May steal food from other mee-mops | Requires proximity |
| **Timid** | Genetic | Birth | Stays one cell away from other mee-mops | Increases FLEE priority |
| **Poisonous** | Feature | 1/20 × 4/6 chance | Deals damage when eaten, reduces sense | Visual indicator needed |
| **Venomous** | Feature | TBD | TBD | To be defined |
| **Nomadic** | Behaviour | After moving to multiple burrows | Never sleeps in same burrow twice | Changes home selection |
| **Territorial** | Behaviour | In crowded conditions (2/6 chance) | Attacks nearby mee-mops | Aggressive behavior |
| **Parasitic** | Behaviour | After unsuccessful attack (1/6 chance) | Latches onto mee-mop, forces food sharing | Requires combat system |
| **Scavenger** | Behaviour | After picking up meat | Seeks out dead creature meat | Changes food preference |
| **Friendly** | Behaviour | In Kind family | Won't harm close relatives | Requires relationship tracking |
| **Home Bound** | Behaviour | After staying in one burrow | Always returns to same burrow, boots intruders | Territorial variant |
| **Smart** | Genetic | Birth | Always makes best decision | Modifies priority calculations |
| **Thick Skin** | Feature | 1/20 chance | Higher defense, can't last as long without food | Physical modifier |
| **Mutable** | Feature | After "broken gene combo" (4/6 chance) | All traits random | Mutation system |
| **Immutable** | Feature | After exact replica birth | No traits random | Prevents mutations |
| **Unstable** | Feature | 1/20 chance (if parent had extra food) | Deals damage to nearby mee-mops, kills viruses, needs 2 food | High risk/reward |
| **Carnivorous** | Feature | After eating only meat for 3 rounds | May only eat meat, stronger muscles, faster movement | Evolved trait |
| **Judo** | Knowledge | When fighting, rolls highest number | Judo throw, deals more damage, stuns | Combat technique |
| **Anti-Virus** | Knowledge | After becoming very sick | Avoids viruses | Future virus system |

---

## 2. Visual Design System

### Current Design (To Be Replaced)

Currently, mee-mops are drawn as:
- Single colored ellipse (body)
- Two white eyes with black pupils
- Mouth expression (happy/worried)
- Food indicator dots

### New Design: Stacked Body Segments

Replace the single ellipse with **two stacked circles** representing primary traits:

#### Body Structure

```
     [Top Circle]     ← Primary trait (e.g., Diet)
     [Bottom Circle] ← Secondary trait (e.g., Behavior/Temperament)
```

**Dimensions:**
- Top circle: `CELL_SIZE * 0.5` diameter
- Bottom circle: `CELL_SIZE * 0.6` diameter
- Vertical offset: Overlap by ~30% for stacked appearance
- Total height: ~`CELL_SIZE * 0.8`

#### Color Mapping

**Primary Circle (Top) - Diet:**
- `-1 (Herbivore)`: `rgb(100, 200, 100)` - Light green
- `0 (Omnivore)`: `rgb(255, 220, 100)` - Yellow/gold
- `+1 (Carnivore)`: `rgb(220, 100, 100)` - Light red

**Secondary Circle (Bottom) - Behavior/Temperament:**
- Aggressive traits (Cannibalism, Territorial): `rgb(200, 100, 100)` - Reddish
- Passive traits (Kind, Timid): `rgb(100, 150, 200)` - Blueish
- Neutral: `rgb(150, 150, 150)` - Gray
- Smart: `rgb(255, 200, 100)` - Gold/yellow

**Default (no strong traits):**
- Random pastel color from existing palette

#### Visual Indicators

**Speed Indicator (Border/Outline):**
- `-1 (Slow)`: Dashed outline, `strokeWeight(1)`
- `0 (Normal)`: Solid outline, `strokeWeight(1)`
- `+1 (Fast)`: Glowing outline, `strokeWeight(2)`, slight blur effect

**Strength Indicator (Size Modifier):**
- `-1 (Weak)`: Scale `0.85x`
- `0 (Normal)`: Scale `1.0x`
- `+1 (Strong)`: Scale `1.15x`

**Binary Trait Indicators (Small Dots/Pips):**
- Positioned around the body perimeter
- Size: `3px` diameter
- Colors:
  - **Cannibalism**: Dark red `rgb(150, 50, 50)`
  - **Robber**: Orange `rgb(255, 150, 50)`
  - **Poisonous**: Purple `rgb(150, 50, 150)`
  - **Venomous**: Dark purple `rgb(100, 0, 100)`
  - **Timid**: Light blue `rgb(150, 200, 255)`
  - **Nomadic**: Brown `rgb(150, 100, 50)`
  - **Territorial**: Dark orange `rgb(200, 100, 0)`
  - **Parasitic**: Pink `rgb(255, 150, 200)`
  - **Scavenger**: Dark gray `rgb(100, 100, 100)`
  - **Smart**: Gold `rgb(255, 215, 0)`

**Special Visual Effects:**
- **Thick Skin**: Slightly thicker outline
- **Unstable**: Pulsing/glowing effect
- **Mutable**: Slight color shift animation
- **Food dots**: Keep existing system (green/yellow dots)

---

## 3. Priority/Behavior State System

### State Machine

Mee-mops operate in one of these states at any given time:

```mermaid
stateDiagram-v2
    [*] --> IDLE: At home, satisfied
    IDLE --> FORAGE: Need food, leave home
    FORAGE --> RETURN_HOME: Have enough food
    FORAGE --> HUNT: Carnivore/Cannibal sees prey
    FORAGE --> FLEE: Danger detected
    HUNT --> RETURN_HOME: Killed prey, have food
    HUNT --> FLEE: Stronger enemy appears
    RETURN_HOME --> IDLE: Arrived home
    RETURN_HOME --> FLEE: Danger on path home
    FLEE --> FORAGE: Safe, need food
    FLEE --> RETURN_HOME: Safe, have food
```

### State Definitions

| State | Description | Triggers |
|-------|-------------|----------|
| **FORAGE** | Searching for food | Low food, not at home |
| **RETURN_HOME** | Heading back to burrow | Has enough food, or late in cycle |
| **FLEE** | Running from danger | Stronger enemy nearby, low health |
| **HUNT** | Actively pursuing prey | Carnivore/cannibal sees weaker mee-mop |
| **IDLE** | At home, satisfied | At home with enough food |

### Priority Calculation

Each state has a **base priority** that is modified by situation and traits:

```javascript
statePriority = basePriority + situationModifier + traitModifier
```

The state with the **highest priority** becomes the active behavior.

#### Base Priorities

```javascript
const BASE_PRIORITIES = {
    FLEE: 100,        // Highest - survival first
    RETURN_HOME: 50,  // Medium-high - must get home
    FORAGE: 30,       // Medium - need food
    HUNT: 20,         // Low-medium - optional aggression
    IDLE: 10          // Lowest - default state
};
```

#### Situation Modifiers

```javascript
// FLEE modifier
if (strongerEnemyNearby) {
    fleeModifier += 50;
}
if (lowHealth) {
    fleeModifier += 30;
}

// RETURN_HOME modifier
const turnsRemaining = TURNS_PER_CYCLE - currentTurn;
const distanceFromHome = manhattanDistance(x, y, homeX, homeY);
if (hasEnoughFood) {
    returnHomeModifier += 40;
}
if (turnsRemaining <= distanceFromHome) {
    returnHomeModifier += 30; // Must hurry home
}

// FORAGE modifier
const foodGoal = FOOD_NEEDED * (1 + greedTrait);
if (food < foodGoal) {
    forageModifier += 20;
}
if (turnsRemaining > 3) {
    forageModifier += 10; // Plenty of time
}

// HUNT modifier
if (isCarnivore || hasCannibalism) {
    if (weakerPreyNearby) {
        huntModifier += 15;
    }
}
if (hasRobber && targetHasFood) {
    huntModifier += 10; // Steal food
}
```

#### Trait Modifiers

```javascript
// Greed trait affects food goal and FORAGE priority
if (traits.greed === 1) {
    // Greedy: needs 2x food before returning
    foodGoal *= 2;
    forageModifier += 10;
} else if (traits.greed === -1) {
    // Kind/Generous: lower food goal, may share
    foodGoal *= 0.8;
    forageModifier -= 5;
}

// Sense trait affects detection and FLEE priority
if (traits.sense === 1) {
    // Sensible: detects danger further, avoids risks
    detectionRange += 2;
    fleeModifier += 15;
} else if (traits.sense === -1) {
    // Oblivious: shorter detection, takes risks
    detectionRange -= 1;
    fleeModifier -= 10;
}

// Speed trait affects movement
if (traits.speed === 1) {
    movesPerTurn = 3; // Fast
    foodConsumptionRate = 1.2; // Needs more food
} else if (traits.speed === -1) {
    movesPerTurn = 1; // Slow
    foodConsumptionRate = 0.8; // Needs less food
}

// Strength trait affects combat and HUNT priority
if (traits.strength === 1) {
    attackPower = 1.5;
    huntModifier += 10;
} else if (traits.strength === -1) {
    attackPower = 0.7;
    fleeModifier += 5; // Weaker, more likely to flee
}

// Binary trait modifiers
if (traits.cannibalism) {
    huntModifier += 20; // Very aggressive
    fleeModifier -= 5; // Less likely to flee
}

if (traits.timid) {
    fleeModifier += 25; // Very skittish
    huntModifier -= 15; // Won't hunt
    // Stay 1 cell away from others
}

if (traits.territorial) {
    huntModifier += 15; // Attacks nearby mee-mops
}

if (traits.smart) {
    // Always chooses highest priority state (no random variation)
    // Applies all modifiers optimally
}
```

### Decision Flow

```javascript
function determineState(meemop, currentTurn, nearbyMeeMops, nearbyFood) {
    // Calculate all state priorities
    let priorities = {
        FLEE: calculateFleePriority(meemop, nearbyMeeMops),
        RETURN_HOME: calculateReturnHomePriority(meemop, currentTurn),
        FORAGE: calculateForagePriority(meemop, currentTurn, nearbyFood),
        HUNT: calculateHuntPriority(meemop, nearbyMeeMops),
        IDLE: calculateIdlePriority(meemop)
    };
    
    // Find highest priority state
    let maxPriority = -Infinity;
    let chosenState = 'IDLE';
    
    for (let [state, priority] of Object.entries(priorities)) {
        if (priority > maxPriority) {
            maxPriority = priority;
            chosenState = state;
        }
    }
    
    return chosenState;
}
```

---

## 4. Implementation Notes

### Trait Data Structure

```javascript
class Meemop {
    constructor(x, y, homeX, homeY, traits = {}) {
        // Spectrum traits (-1, 0, or +1)
        this.traits = {
            diet: traits.diet || 0,           // -1=herbivore, 0=omnivore, +1=carnivore
            speed: traits.speed || 0,         // -1=slow, 0=normal, +1=fast
            greed: traits.greed || 0,         // -1=kind, 0=normal, +1=greedy
            sense: traits.sense || 0,         // -1=oblivious, 0=normal, +1=sensible
            strength: traits.strength || 0,    // -1=weak, 0=normal, +1=strong
            fertility: traits.fertility || 0,  // -1=infertile, 0=normal, +1=fertile
            immunity: traits.immunity || 0     // -1=weak immune, 0=normal, +1=immune (future)
        };
        
        // Binary traits (true/false)
        this.binaryTraits = {
            cannibalism: traits.cannibalism || false,
            robber: traits.robber || false,
            timid: traits.timid || false,
            poisonous: traits.poisonous || false,
            venomous: traits.venomous || false,
            nomadic: traits.nomadic || false,
            territorial: traits.territorial || false,
            parasitic: traits.parasitic || false,
            scavenger: traits.scavenger || false,
            friendly: traits.friendly || false,
            homeBound: traits.homeBound || false,
            smart: traits.smart || false,
            thickSkin: traits.thickSkin || false,
            mutable: traits.mutable || false,
            immutable: traits.immutable || false,
            unstable: traits.unstable || false,
            carnivorous: traits.carnivorous || false,
            judo: traits.judo || false,
            antiVirus: traits.antiVirus || false
        };
        
        // Current behavior state
        this.state = 'IDLE';
    }
}
```

### Adding New Traits

To add a new trait:

1. **Determine trait type:**
   - Spectrum: Does it make sense as -1/0/+1? (e.g., Size, Aggression)
   - Binary: Is it simply present/absent? (e.g., Wings, Glowing)

2. **Add to data structure:**
   - Spectrum: Add to `this.traits` object
   - Binary: Add to `this.binaryTraits` object

3. **Implement effects:**
   - Add modifier to priority calculations if it affects behavior
   - Add visual indicator if it should be visible
   - Add gameplay effect in appropriate method (`takeTurn()`, `endCycle()`, etc.)

4. **Update visual system:**
   - Add color mapping if spectrum trait
   - Add icon/dot if binary trait
   - Update `draw()` method

5. **Update inheritance:**
   - Modify `endCycle()` reproduction logic to pass trait to offspring
   - Add mutation chance if applicable

### Trait Inheritance

```javascript
function inheritTraits(parent1, parent2) {
    let childTraits = {};
    
    // Inherit spectrum traits (average with mutation chance)
    for (let traitName in parent1.traits) {
        let parent1Value = parent1.traits[traitName];
        let parent2Value = parent2.traits[traitName] || 0;
        
        // Average with 10% mutation chance
        if (Math.random() < 0.1) {
            // Mutation: random value
            childTraits[traitName] = random([-1, 0, 1]);
        } else {
            // Average (round to nearest)
            let avg = (parent1Value + parent2Value) / 2;
            childTraits[traitName] = Math.round(avg);
        }
    }
    
    // Inherit binary traits (50% chance from each parent, or both)
    for (let traitName in parent1.binaryTraits) {
        let hasTrait1 = parent1.binaryTraits[traitName];
        let hasTrait2 = parent2.binaryTraits[traitName] || false;
        
        if (hasTrait1 && hasTrait2) {
            // Both parents have it: 75% chance
            childTraits[traitName] = Math.random() < 0.75;
        } else if (hasTrait1 || hasTrait2) {
            // One parent has it: 50% chance
            childTraits[traitName] = Math.random() < 0.5;
        } else {
            // Neither parent has it: 5% chance (spontaneous)
            childTraits[traitName] = Math.random() < 0.05;
        }
    }
    
    return childTraits;
}
```

### Extensibility Guidelines

1. **Keep trait definitions separate from behavior logic**
   - Traits should modify behavior, not define it
   - Use modifier functions that can be easily extended

2. **Visual system should be data-driven**
   - Trait-to-color mapping in a lookup table
   - Icon positions calculated from trait list
   - Easy to add new visual indicators

3. **Priority system should be modular**
   - Each state has its own calculation function
   - Trait modifiers are additive
   - Easy to add new states or modify priorities

4. **Documentation**
   - Each new trait should be documented in this file
   - Include expected gameplay impact
   - Note any interactions with other traits

---

## 5. Trait Interactions

Some traits interact with each other in meaningful ways:

| Trait Combination | Effect |
|-------------------|--------|
| **Carnivorous + Greedy** | +1/6 chance of carnivorous trait (from CSV) |
| **Cannibalism + Greedy** | +1/6 chance of carnivorous trait (from CSV) |
| **Kind + Friendly** | Won't harm family members |
| **Territorial + Home Bound** | Strong territorial behavior, defends burrow |
| **Smart + Any Trait** | Optimizes all trait effects |
| **Mutable + Immutable** | Conflicting traits (immutable takes precedence) |
| **Poisonous + Venomous** | Double damage potential |
| **Weak + Strong Enemy** | High FLEE priority |
| **Fast + Greedy** | Can gather more food, but needs more |

---

## 6. Future Considerations

### Virus System (Future)
- Immunity spectrum will become relevant
- Weak Immune mee-mops more susceptible
- Immune mee-mops resist all diseases
- Anti-Virus knowledge trait enables avoidance

### Combat System (Future)
- Strength trait affects attack/defense
- Cannibalism enables combat
- Judo knowledge adds special moves
- Thick Skin provides defense

### Relationship System (Future)
- Friendly trait requires family tracking
- Kind mee-mops form bonds
- Territorial mee-mops recognize intruders

### Evolution System (Future)
- Mutable trait enables rapid evolution
- Immutable trait preserves traits
- Trait combinations create new behaviors
- Environmental pressures select traits

---

## Appendix: Trait Reference Quick Lookup

### Spectrum Traits Quick Reference
- **Diet**: -1=Herbivore, 0=Omnivore, +1=Carnivore
- **Speed**: -1=Slow (1 move), 0=Normal (2 moves), +1=Fast (3 moves)
- **Greed**: -1=Kind (shares), 0=Normal, +1=Greedy (2x food goal)
- **Sense**: -1=Oblivious (-1 range), 0=Normal, +1=Sensible (+2 range, avoids risks)
- **Strength**: -1=Weak (0.7x attack), 0=Normal, +1=Strong (1.5x attack)
- **Fertility**: -1=Infertile (0% chance), 0=Normal, +1=Fertile (higher chance, more offspring)
- **Immunity**: -1=Weak Immune, 0=Normal, +1=Immune *(future)*

### Binary Traits Quick Reference
- **Cannibalism**: Attacks other mee-mops
- **Robber**: Steals food from others
- **Timid**: Stays 1 cell away from others
- **Poisonous**: Damages attackers when eaten
- **Venomous**: TBD
- **Nomadic**: Never sleeps in same burrow twice
- **Territorial**: Attacks nearby mee-mops when crowded
- **Parasitic**: Latches onto others, forces food sharing
- **Scavenger**: Seeks dead creature meat
- **Friendly**: Won't harm family
- **Home Bound**: Always returns to same burrow
- **Smart**: Always makes optimal decisions
- **Thick Skin**: Higher defense, needs more food
- **Mutable**: All traits random
- **Immutable**: No random traits
- **Unstable**: Damages nearby, kills viruses, needs 2 food
- **Carnivorous**: Evolved - only eats meat, stronger
- **Judo**: Combat technique - throws and stuns
- **Anti-Virus**: Avoids viruses *(future)*


