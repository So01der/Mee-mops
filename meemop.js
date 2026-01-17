// meemop.js - The Mee-mop creature class

// List of all mee-mops in the simulation
let meemops = [];

// ID counter for mee-mops (increments each time a mee-mop is created)
let nextMeemopId = 1;

// Mee-mop configuration
const FOOD_NEEDED = 1;           // Food needed to survive a cycle
const FOOD_TO_REPRODUCE = 2;     // Food needed to reproduce

// Base stay factors for genetic mutations (higher = less likely to mutate)
// Diet has a stay factor of 5, all others have 1
const BASE_STAY_FACTORS = {
    // Spectrum traits
    diet: 5,
    speed: 1,
    greed: 1,
    sense: 1,
    strength: 1,
    fertility: 1,
    immunity: 1,
    // Binary traits
    cannibalism: 1,
    robber: 1,
    timid: 1,
    poisonous: 1,
    venomous: 1,
    nomadic: 1,
    territorial: 1,
    parasitic: 1,
    scavenger: 1,
    friendly: 1,
    homeBound: 1,
    smart: 1,
    thickSkin: 1,
    mutable: 1,
    immutable: 1,
    unstable: 1,
    judo: 1,
    antiVirus: 1
};

// List of implemented traits that can mutate
// Only traits that are actually used in game logic should be included here
const IMPLEMENTED_SPECTRUM_TRAITS = ['diet', 'speed', 'greed', 'sense', 'strength', 'fertility', 'immunity'];
const IMPLEMENTED_BINARY_TRAITS = ['cannibalism', 'robber', 'timid', 'poisonous', 'judo', 'territorial', 'nomadic', 'homeBound', 'scavenger', 'smart'];

// Behavior state constants
const STATE_ASLEEP = 'ASLEEP';
const STATE_STOCKPILE = 'STOCKPILE';
const STATE_FORAGE = 'FORAGE';
const STATE_WANDER = 'WANDER';
const STATE_RETURN_HOME = 'RETURN_HOME';
const STATE_FLEE = 'FLEE';
const STATE_HUNT = 'HUNT';
const STATE_STEAL = 'STEAL';  // Phase 7: Robber trait state

/**
 * Mee-mop class - represents a single creature
 */
class Meemop {
    constructor(x, y, homeX, homeY, traits = {}) {
        // Unique ID based on birth order
        this.id = nextMeemopId++;
        
        // Grid position (for logic)
        this.x = x;
        this.y = y;
        
        // Display position (for animation)
        this.displayX = x;
        this.displayY = y;
        
        // Home burrow position
        this.homeX = homeX;
        this.homeY = homeY;
        
        // State
        this.food = 0;              // Food currently carrying
        this.isReturning = false;   // Heading back to burrow? (legacy, will be replaced by state)
        this.isHome = true;         // Currently at home?
        this.isDead = false;        // Is this mee-mop dead?
        this.stayingHomeThisCycle = false;  // Stay home for entire cycle if has extra food
        this.state = STATE_ASLEEP;  // Current behavior state
        
        // Phase 6: Combat system - HP
        // Phase 7a: Cannibals get +1 max HP
        // Phase 7e: Judo trait gets +1 max HP
        let baseMaxHp = 2;
        if (traits.cannibalism || false) baseMaxHp += 1;
        if (traits.judo || false) baseMaxHp += 1;
        this.maxHp = baseMaxHp;
        this.hp = traits.hp !== undefined ? traits.hp : this.maxHp;  // Start with full HP
        this.hasCombatThisTurn = false;  // Track if this meemop has already fought this turn
        
        // Phase 7d: Poisonous trait - track poisoned status
        this.isPoisoned = traits.isPoisoned || false;
        
        // Animation state
        this.animating = false;
        this.animStartX = x;
        this.animStartY = y;
        this.animTargetX = x;
        this.animTargetY = y;
        this.animProgress = 0;
        const BASE_ANIMATION_DURATION = 10; // Base frames per movement
        this.baseAnimationDuration = BASE_ANIMATION_DURATION;
        this.animationDuration = BASE_ANIMATION_DURATION;
        
        // Movement recording (for deferred animation)
        this.pendingAnimation = null;
        
        // Death animation state
        this.isDying = false;
        this.deathAnimProgress = 0;
        this.deathAnimDuration = 20; // Frames for death animation
        
        // Birth animation state
        this.isBeingBorn = true; // New mee-mops start with birth animation
        this.birthAnimProgress = 0;
        this.birthAnimDuration = 15; // Frames for birth animation
        
        // Spectrum traits (-1, 0, or +1)
        this.traits = {
            diet: traits.diet !== undefined ? traits.diet : -1,           // -1=herbivore, 0=omnivore, +1=carnivore (default herbivore)
            speed: traits.speed !== undefined ? traits.speed : 0,       // -1=slow, 0=normal, +1=fast
            greed: traits.greed !== undefined ? traits.greed : 0,       // -1=kind, 0=normal, +1=greedy
            sense: traits.sense !== undefined ? traits.sense : 0,        // -1=oblivious, 0=normal, +1=sensible
            strength: traits.strength !== undefined ? traits.strength : 0, // -1=weak, 0=normal, +1=strong
            fertility: traits.fertility !== undefined ? traits.fertility : 0, // -1=infertile, 0=normal, +1=fertile
            immunity: traits.immunity !== undefined ? traits.immunity : 0  // -1=weak immune, 0=normal, +1=immune (future)
        };
        
        // Binary traits (true/false) - empty for now, to be populated in later phases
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
            judo: traits.judo || false,
            antiVirus: traits.antiVirus || false
        };
        
        // Enforce rule: Herbivores (diet: -1) cannot be cannibalistic
        if (this.traits.diet === -1 && this.binaryTraits.cannibalism) {
            this.binaryTraits.cannibalism = false;
        }
        
        // Nomadic trait: track visited burrows
        this.visitedBurrows = traits.visitedBurrows || [];
        
        // Home Bound trait: store original burrow
        this.originalHomeX = traits.originalHomeX !== undefined ? traits.originalHomeX : homeX;
        this.originalHomeY = traits.originalHomeY !== undefined ? traits.originalHomeY : homeY;
        
        // Scavenger trait: track if has eaten meat (activates scavenger behavior)
        this.hasEatenMeat = traits.hasEatenMeat || false;
        
        // Genealogy tracking
        this.parentId = traits.parentId || null;  // ID of parent (null for initial mee-mops)
        this.causeOfDeath = null;  // Will be set when die() is called: 'starvation', 'combat', or 'other'
        
        // Backward compatibility: map old trait format to new format
        // Old format: speed: 1 (unused), greed: 1 (1x multiplier = normal), carnivore: false
        // New format: speed: 0 (normal), greed: 0 (normal), diet: +1 if carnivore
        // Note: Old speed trait wasn't actually used, so we keep it as 0 (normal)
        
        // Detect if we're using NEW format by checking for:
        // - diet trait (only exists in new format)
        // - any trait value being -1 (old format didn't have negative values)
        // - binaryTrait keys (cannibalism, robber, etc. - only in new format)
        let isNewFormat = traits.diet !== undefined || 
                          Object.values(traits).some(v => v === -1) ||
                          traits.cannibalism !== undefined ||
                          traits.robber !== undefined ||
                          traits.timid !== undefined;
        
        // Map old greed format: greed=1 (1x multiplier) → greed=0 (normal), greed>1 → greed=1 (greedy)
        // ONLY apply this mapping if we're in OLD format
        if (!isNewFormat && traits.greed !== undefined) {
            if (traits.greed === 1) {
                // Old default (1x multiplier) maps to normal (0)
                this.traits.greed = 0;
            } else if (traits.greed > 1) {
                // Old multiplier > 1 maps to greedy (+1)
                this.traits.greed = 1;
            }
            // If traits.greed < 1, keep as-is (might be -1 for kind, or 0 for normal)
        }
        
        // Map old carnivore boolean to diet trait (only in old format)
        if (!isNewFormat && traits.carnivore === true) {
            // Old carnivore: true → diet: +1 (carnivore)
            this.traits.diet = 1;
        }
        
        // Food wanted: defaults to FOOD_NEEDED, greedy trait (+1) adds +1
        this.foodWanted = FOOD_NEEDED;
        if (this.traits.greed === 1) {
            this.foodWanted += 1;  // Greedy: wants 1 more food
        }
        
        // Visual properties
        this.color = this.generateColor();
        this.eyeOffset = randomFloat(-1, 1);     // Slight variation
        this.bobOffset = randomFloat(0, TWO_PI); // Animation offset
        
        // Tint for visual variation (inherited by descendants)
        // Generate random tint if not provided (new mee-mop)
        // If provided, use it (descendant inheriting parent's tint)
        if (traits.tint !== undefined) {
            this.tint = traits.tint; // Inherit from parent
        } else {
            // Generate random tint: small RGB offsets (-20 to +20)
            this.tint = {
                r: randomInt(-20, 20),
                g: randomInt(-20, 20),
                b: randomInt(-20, 20)
            };
        }
        
        // Register in occupancy grid
        setOccupied(x, y, this);
    }
    
    /**
     * Generate a color for this mee-mop based on traits
     * TEMPORARY: Will be replaced in Phase 3 with new visual design
     */
    generateColor() {
        // Base colors - cute pastel creatures
        // Temporary: slight variation based on diet trait (will be replaced in Phase 3)
        let colors = [
            color(255, 150, 180),   // Pink
            color(180, 150, 255),   // Purple
            color(150, 200, 255),   // Blue
            color(255, 200, 150),   // Orange
            color(200, 255, 180),   // Green
            color(255, 255, 150),   // Yellow
        ];
        return randomChoice(colors);
    }
    
    /**
     * Calculate food goal based on foodWanted (which accounts for greedy trait)
     */
    calculateFoodGoal() {
        return this.foodWanted;
    }
    
    /**
     * Get number of movement steps per turn based on speed trait
     * Phase 4: -1 = 1 step, 0 = 2 steps, +1 = 4 steps
     * Weak mee-mops (strength -1) get +1 extra step
     * Phase 7a: Carnivorous mee-mops (diet +1) get +1 extra step (stronger muscles from meat diet)
     */
    getStepsPerTurn() {
        let baseSteps;
        if (this.traits.speed === -1) {
            baseSteps = 1;  // Slow
        } else if (this.traits.speed === 1) {
            baseSteps = 4;  // Fast
        } else {
            baseSteps = 2;  // Normal
        }
        
        // Weak mee-mops get an extra step
        if (this.traits.strength === -1) {
            baseSteps += 1;
        }
        
        // Phase 7a: Carnivorous mee-mops get an extra step (stronger muscles from meat diet)
        if (this.traits.diet === 1) {
            baseSteps += 1;
        }
        
        return baseSteps;
    }
    
    /**
     * Get attack power based on strength trait
     * Base attack strength: 10
     * -1 (weak): 5, 0 (normal): 10, +1 (strong): 20
     * Phase 7e: Judo trait adds +5 attack power
     */
    getAttackPower() {
        const BASE_ATTACK_STRENGTH = 10;
        let attackPower;
        if (this.traits.strength === -1) {
            attackPower = BASE_ATTACK_STRENGTH * 0.5;  // Weak: 5
        } else if (this.traits.strength === 1) {
            attackPower = BASE_ATTACK_STRENGTH * 2.0;  // Strong: 20
        } else {
            attackPower = BASE_ATTACK_STRENGTH;  // Normal: 10
        }
        
        // Phase 7e: Judo trait adds +5 attack power
        if (this.binaryTraits.judo) {
            attackPower += 5;
        }
        
        return attackPower;
    }
    
    /**
     * Calculate detection range based on sense trait
     */
    getDetectionRange() {
        const BASE_DETECTION_RANGE = 5;
        if (this.traits.sense === -1) {
            return BASE_DETECTION_RANGE - 1;  // Oblivious
        } else if (this.traits.sense === 1) {
            return BASE_DETECTION_RANGE + 2;  // Sensible
        }
        return BASE_DETECTION_RANGE;
    }
    
    /**
     * Check if this mee-mop is immune to poison
     * Phase 7d: Poisonous mee-mops and mee-mops with immunity +1 are immune
     */
    isImmuneToPoison() {
        // Poisonous mee-mops are immune to poison
        if (this.binaryTraits.poisonous) {
            return true;
        }
        // Immunity +1 makes mee-mop immune to poison
        if (this.traits.immunity === 1) {
            return true;
        }
        return false;
    }
    
    /**
     * Find nearby mee-mops within detection range
     */
    findNearbyMeemops() {
        let nearby = [];
        let detectionRange = this.getDetectionRange();
        
        for (let meemop of meemops) {
            if (meemop === this || meemop.isDead || meemop.isDying) continue;
            
            let dist = abs(meemop.x - this.x) + abs(meemop.y - this.y);
            if (dist <= detectionRange) {
                nearby.push(meemop);
            }
        }
        
        return nearby;
    }
    
    /**
     * Calculate Manhattan distance between two points
     */
    manhattanDistance(x1, y1, x2, y2) {
        return abs(x1 - x2) + abs(y1 - y2);
    }
    
    /**
     * Check if a state is allowed based on trait requirements
     * Returns false if the state should be permanently disabled
     * 
     * State restrictions:
     * - HUNT: Only allowed if cannibalistic
     * - STOCKPILE: Disabled if infertile (fertility === -1)
     * 
     * Add more restrictions here as needed for future traits
     */
    isStateAllowed(state) {
        switch (state) {
            case STATE_HUNT:
                // HUNT state only allowed for cannibals
                return this.binaryTraits.cannibalism === true;
                
            case STATE_STOCKPILE:
                // STOCKPILE state disabled for infertile mee-mops
                return this.traits.fertility !== -1;
                
            case STATE_STEAL:
                // Phase 7c: STEAL state only allowed for robbers
                return this.binaryTraits.robber === true;
                
            // Add more state restrictions here as needed:
            // case STATE_FLEE:
            //     return !this.binaryTraits.someTrait; // Example
            
            // case STATE_FORAGE:
            //     return this.traits.someTrait !== -1; // Example
            
            default:
                // All other states are allowed by default
                return true;
        }
    }
    
    /**
     * Calculate priority for ASLEEP state
     * Base P = 0. Gains 10 priority if in a burrow with at least enough food to survive.
     */
    calculateAsleepPriority() {
        let priority = 0;  // Base priority
        
        // Must be at home (in a burrow)
        if (!this.isHome) return -100;
        
        // Must have at least enough food wanted (foodWanted)
        if (this.food >= this.foodWanted) {
            priority += 10;  // +10 priority when conditions met
        }
        
        return priority;
    }
    
    /**
     * Calculate priority for STOCKPILE state
     * Base P = 1. If Food >= Required Food add 7 P
     */
    calculateStockpilePriority(currentTurn, turnsPerCycle = 5) {
        // Check if state is allowed based on traits
        if (!this.isStateAllowed(STATE_STOCKPILE)) return -100;
        
        let priority = 1;  // Base priority
        
        // Can't stockpile if at home (should be ASLEEP)
        if (this.isHome) return -100;
        
        // If Food >= Food Wanted, add 7 priority
        if (this.food >= this.foodWanted) {
            priority += 7;
        }
        
        return priority;
    }
    
    /**
     * Calculate priority for FORAGE state
     * Base P = 2. Gain 1 P every turn (turn 1 +1, turn 2 +2, etc.)
     */
    calculateForagePriority(currentTurn, turnsPerCycle = 5) {
        let priority = 2;  // Base priority
        
        // Can't forage if at home with enough food wanted (should be ASLEEP)
        if (this.isHome && this.food >= this.foodWanted) return -100;
        
        // Check if food is detected
        let nearestFood = this.findNearestFood();
        
        // If at home and no food detected, prefer wander instead
        if (this.isHome && !nearestFood) return -100;
        
        // If no food detected, lower priority (wander should be preferred)
        if (!nearestFood) {
            priority -= 5;  // Lower than wander's base priority when no food detected
        }
        
        // Gain 1 P every turn (turn 1 +1, turn 2 +2, turn 3 +3, etc.)
        priority += currentTurn;
        
        return priority;
    }
    
    /**
     * Calculate priority for WANDER state
     * Base P = 1. If there is no food in sensory range and Food < Required Food gain +8 P
     * Phase 7a: For cannibals, also check for mee-mops - Wander gets +8 when no mee-mops AND no food
     */
    calculateWanderPriority(currentTurn, turnsPerCycle = 5) {
        let priority = 1;  // Base priority
        
        // Can't wander if at home with enough food wanted (should be ASLEEP)
        if (this.isHome && this.food >= this.foodWanted) return -100;
        
        // Check if food is in sensory range
        let nearestFood = this.findNearestFood();
        
        // Phase 7a: For cannibals, check for mee-mops in detection range
        if (this.binaryTraits.cannibalism) {
            let nearbyMeemops = this.findNearbyMeemops();
            
            // If no mee-mops AND no food in detection range, gain +8 P
            if (nearbyMeemops.length === 0 && !nearestFood) {
                priority += 8;
            }
            // If there are mee-mops or food, use normal priority (no bonus)
            // This ensures Hunt state (which has higher priority when mee-mops are present) is preferred
        } else {
            // Non-cannibals: If no food in sensory range and Food < Food Wanted, gain +8 P
            if (!nearestFood && this.food < this.foodWanted) {
                priority += 8;
            }
        }
        
        return priority;
    }
    
    /**
     * Calculate priority for RETURN_HOME state
     * Base P = 0. Gain 1 P every turn. If Food >= Required Food +5 P
     * If no food, -5 P penalty (no point returning home without food)
     */
    calculateReturnHomePriority(currentTurn, turnsPerCycle = 5) {
        let priority = 0;  // Base priority
        
        // Can't return home if already home (should be ASLEEP)
        if (this.isHome) return -100;
        
        // Penalty if no food (no point returning home without food)
        if (this.food === 0) {
            priority -= 5;
        }
        
        // Gain 1 P every turn (turn 1 +1, turn 2 +2, turn 3 +3, etc.)
        priority += currentTurn;
        
        // If Food >= Food Wanted, add 5 P
        if (this.food >= this.foodWanted) {
            priority += 5;
        }
        
        return priority;
    }
    
    /**
     * Check if a meemop is cardinally adjacent (north, south, east, west)
     */
    isCardinallyAdjacent(otherX, otherY) {
        let dx = abs(this.x - otherX);
        let dy = abs(this.y - otherY);
        return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
    }
    
    /**
     * Find cardinally adjacent meemops
     */
    findCardinallyAdjacentMeemops() {
        let adjacent = [];
        for (let meemop of meemops) {
            if (meemop === this || meemop.isDead || meemop.isDying) continue;
            if (this.isCardinallyAdjacent(meemop.x, meemop.y)) {
                adjacent.push(meemop);
            }
        }
        return adjacent;
    }
    
    /**
     * Calculate priority for FLEE state
     * Phase 6: Detect stronger enemies nearby
     */
    calculateFleePriority() {
        let priority = -100; // Base low priority (disabled by default)
        
        // Timid trait - add +10 priority when cardinally adjacent to another meemop
        if (this.binaryTraits.timid) {
            let adjacentMeemops = this.findCardinallyAdjacentMeemops();
            if (adjacentMeemops.length > 0) {
                priority += 10; // +10 priority to flee when adjacent to others
            }
        }
        
        // Phase 6: Detect stronger enemies nearby
        let nearbyMeemops = this.findNearbyMeemops();
        let strongerEnemies = 0;
        for (let meemop of nearbyMeemops) {
            if (meemop.getAttackPower() > this.getAttackPower()) {
                strongerEnemies++;
            }
        }
        
        if (strongerEnemies > 0) {
            priority += 50; // High priority to flee from stronger enemies
        }
        
        // Phase 6: Low HP increases flee priority
        if (this.hp < this.maxHp) {
            priority += 30; // Injured meemops more likely to flee
        }
        
        return priority;
    }
    
    /**
     * Calculate priority for HUNT state
     * Phase 7a: Cannibals use Forage Priority (equal, not +1) when mee-mops are in detection range
     */
    calculateHuntPriority(currentTurn, turnsPerCycle = 5) {
        // Check if state is allowed based on traits
        if (!this.isStateAllowed(STATE_HUNT)) return -100;
        
        // Phase 7a: Cannibalism trait - Hunt priority = Forage Priority when mee-mops in range
        if (this.binaryTraits.cannibalism) {
            let nearbyMeemops = this.findNearbyMeemops();
            
            // If no mee-mops in detection range, Hunt priority is 0
            if (nearbyMeemops.length === 0) {
                return 0;
            }
            
            // Hunt priority = Forage Priority (equal, not +1)
            // Tie-breaking will ensure Hunt wins ties
            let foragePriority = this.calculateForagePriority(currentTurn, turnsPerCycle);
            return foragePriority;
        }
        
        // Phase 6: Original behavior for carnivores (non-cannibals)
        let priority = -100; // Base low priority (disabled by default)
        
        // Only carnivores can hunt (cannibals handled above)
        if (this.traits.diet !== 1) {
            return priority;
        }
        
        // Find weaker prey nearby
        let nearbyMeemops = this.findNearbyMeemops();
        let weakerPrey = [];
        
        for (let meemop of nearbyMeemops) {
            // Only hunt if we're stronger than the target
            if (this.getAttackPower() > meemop.getAttackPower()) {
                weakerPrey.push(meemop);
            }
        }
        
        if (weakerPrey.length > 0) {
            priority += 20; // Base priority for hunting
            // Higher priority if we're much stronger
            for (let prey of weakerPrey) {
                let powerDiff = this.getAttackPower() - prey.getAttackPower();
                if (powerDiff >= 10) {
                    priority += 10; // Much stronger = higher priority
                }
            }
        }
        
        return priority;
    }
    
    /**
     * Calculate priority for STEAL state
     * Phase 7c: Robber trait - Base Priority: 2. If detects another mee-mop and food < food wanted, gain +10 Priority
     */
    calculateStealPriority() {
        // Check if state is allowed based on traits
        if (!this.isStateAllowed(STATE_STEAL)) return -100;
        
        let priority = 2;  // Base priority
        
        // Can't steal if at home with enough food wanted (should be ASLEEP)
        if (this.isHome && this.food >= this.foodWanted) return -100;
        
        // Check if there are nearby mee-mops
        let nearbyMeemops = this.findNearbyMeemops();
        
        // If detects another mee-mop and food < food wanted, gain +10 Priority
        if (nearbyMeemops.length > 0 && this.food < this.foodWanted) {
            priority += 10;
        }
        
        return priority;
    }
    
    /**
     * Find the nearest prey for hunting
     * Phase 7a: Cannibals hunt ANY mee-mop in detection range (except those in burrows)
     * Phase 6: Non-cannibals hunt only weaker mee-mops
     */
    findNearestPrey() {
        let nearest = null;
        let nearestDist = Infinity;
        let detectionRange = this.getDetectionRange();
        
        for (let meemop of meemops) {
            if (meemop === this || meemop.isDead || meemop.isDying) continue;
            
            // Phase 7a: Cannibals cannot hunt mee-mops in burrows
            if (this.binaryTraits.cannibalism) {
                if (getTile(meemop.x, meemop.y) === TILE_BURROW) continue;
            }
            
            // Phase 7a: Cannibals hunt ANY mee-mop in range (not in burrows)
            // Phase 6: Non-cannibals only hunt if we're stronger
            if (!this.binaryTraits.cannibalism) {
                if (this.getAttackPower() <= meemop.getAttackPower()) continue;
            }
            
            let dist = this.manhattanDistance(meemop.x, meemop.y, this.x, this.y);
            if (dist <= detectionRange && dist < nearestDist) {
                nearestDist = dist;
                nearest = meemop;
            }
        }
        
        return nearest;
    }
    
    /**
     * Phase 6: Combat resolution system
     * Resolves combat between two meemops using probability-based rounds
     * Returns combat result without applying it (for deferred execution)
     * @param {Meemop} attacker - The attacking meemop
     * @param {Meemop} defender - The defending meemop
     * @param {number} currentCycle - Current cycle number
     * @param {number} currentTurn - Current turn number
     * @returns {Object} - Combat result: {winner, attackerFinalHp, defenderFinalHp, attackerDied, defenderDied}
     */
    static resolveCombat(attacker, defender, currentCycle, currentTurn) {
        const MAX_ROUNDS = 3;
        let attackerHp = attacker.hp;
        let defenderHp = defender.hp;
        
        for (let round = 0; round < MAX_ROUNDS; round++) {
            // Check if either is dead
            if (attackerHp <= 0) {
                // Defender wins
                return {
                    winner: defender,
                    attackerFinalHp: 0,
                    defenderFinalHp: defenderHp,
                    attackerDied: true,
                    defenderDied: false
                };
            }
            if (defenderHp <= 0) {
                // Attacker wins
                return {
                    winner: attacker,
                    attackerFinalHp: attackerHp,
                    defenderFinalHp: 0,
                    attackerDied: false,
                    defenderDied: true
                };
            }
            
            // Calculate win probabilities for this round
            let attackerPower = attacker.getAttackPower();
            let defenderPower = defender.getAttackPower();
            
            // Probability calculation: power1/defenderPower and power2/attackerPower
            // Then normalize by sum
            let attackerRatio = attackerPower / defenderPower;
            let defenderRatio = defenderPower / attackerPower;
            let totalRatio = attackerRatio + defenderRatio;
            
            let attackerWinChance = attackerRatio / totalRatio;
            let defenderWinChance = defenderRatio / totalRatio;
            
            // Determine round winner
            if (randomChance(attackerWinChance)) {
                // Attacker wins this round
                defenderHp -= 1;
            } else {
                // Defender wins this round
                attackerHp -= 1;
            }
        }
        
        // After 3 rounds, determine result
        let attackerDied = attackerHp <= 0;
        let defenderDied = defenderHp <= 0;
        let winner = null;
        
        if (attackerDied) {
            winner = defender;
        } else if (defenderDied) {
            winner = attacker;
        }
        
        return {
            winner: winner,
            attackerFinalHp: attackerHp,
            defenderFinalHp: defenderHp,
            attackerDied: attackerDied,
            defenderDied: defenderDied
        };
    }
    
    /**
     * Phase 6: Apply deferred combat results
     * Called after animation completes to apply combat effects
     */
    static applyCombatResult(result, currentCycle, currentTurn) {
        // Apply HP changes
        result.attacker.hp = max(0, result.attackerFinalHp);
        result.defender.hp = max(0, result.defenderFinalHp);
        
        // Handle deaths
        if (result.attackerDied) {
            // Clear occupancy if attacker dies
            clearOccupied(result.attacker.x, result.attacker.y);
            result.attacker.die(currentCycle, currentTurn, 'combat');
        }
        if (result.defenderDied) {
            // Clear defender's position (attacker has already moved there visually)
            clearOccupied(result.battleX, result.battleY);
            result.defender.die(currentCycle, currentTurn, 'combat');
            
            // Set attacker's occupancy at battle location (defender is now gone)
            if (!result.attackerDied) {
                setOccupied(result.battleX, result.battleY, result.attacker);
            }
        } else {
            // Defender survived, set attacker's occupancy at battle location
            if (!result.attackerDied) {
                setOccupied(result.battleX, result.battleY, result.attacker);
            }
        }
        
        // If defender died, attacker may gain food (if carnivore/cannibal)
        if (result.defenderDied && result.winner === result.attacker) {
            if (result.attacker.traits.diet === 1 || result.attacker.binaryTraits.cannibalism) {
                // Carnivores/cannibals gain food from kills
                result.attacker.food += 1;
            }
            
            // Phase 7d: If defender was poisonous, poison the attacker (unless immune)
            if ((result.defender.binaryTraits.poisonous || result.defender.isPoisoned) && !result.attacker.isImmuneToPoison()) {
                result.attacker.isPoisoned = true;
            }
        }
    }
    
    /**
     * Phase 7c: Steal food from other mee-mops
     * Robbers move toward closest mee-mop and steal food if adjacent
     */
    stealFood(currentTurn) {
        // Find closest mee-mop
        let target = null;
        let nearestDist = Infinity;
        let detectionRange = this.getDetectionRange();
        
        for (let meemop of meemops) {
            if (meemop === this || meemop.isDead || meemop.isDying) continue;
            
            // Skip mee-mops in burrows
            if (getTile(meemop.x, meemop.y) === TILE_BURROW) continue;
            
            let dist = this.manhattanDistance(meemop.x, meemop.y, this.x, this.y);
            if (dist <= detectionRange && dist < nearestDist) {
                nearestDist = dist;
                target = meemop;
            }
        }
        
        if (target) {
            // Move based on speed trait
            let steps = this.getStepsPerTurn();
            for (let step = 0; step < steps; step++) {
                // Check if already adjacent (can steal)
                if (this.isCardinallyAdjacent(target.x, target.y)) {
                    // Steal food: this mee-mop gains 1 food, target loses 1 food
                    if (target.food > 0) {
                        this.food += 1;
                        target.food -= 1;
                    }
                    // Stay in place after stealing
                    break;
                }
                
                // Move towards target
                this.tryMoveTowards(target.x, target.y);
                
                // Re-check if we're now adjacent (or if target moved/died)
                if (!target.isDead && !target.isDying && this.isCardinallyAdjacent(target.x, target.y)) {
                    // Steal food
                    if (target.food > 0) {
                        this.food += 1;
                        target.food -= 1;
                    }
                    break;
                }
                
                // If target died or moved, find new target
                if (target.isDead || target.isDying) {
                    target = null;
                    // Find new closest mee-mop
                    nearestDist = Infinity;
                    for (let meemop of meemops) {
                        if (meemop === this || meemop.isDead || meemop.isDying) continue;
                        if (getTile(meemop.x, meemop.y) === TILE_BURROW) continue;
                        let dist = this.manhattanDistance(meemop.x, meemop.y, this.x, this.y);
                        if (dist <= detectionRange && dist < nearestDist) {
                            nearestDist = dist;
                            target = meemop;
                        }
                    }
                    if (!target) break;
                }
            }
        } else {
            // No target found, wander
            this.wander();
        }
    }
    
    /**
     * Phase 7a: Hunt prey - chase and attack mee-mops
     * Cannibals hunt ANY mee-mop in detection range
     * Non-cannibals hunt only weaker mee-mops
     */
    huntPrey(currentTurn) {
        let target = this.findNearestPrey();
        
        if (target) {
            // Move towards target
            let steps = this.getStepsPerTurn();
            for (let step = 0; step < steps; step++) {
                // Check if already adjacent (can attack)
                if (this.isCardinallyAdjacent(target.x, target.y)) {
                    // Already adjacent - explicitly try to move INTO the target's space to trigger combat
                    // Get currentCycle and currentTurn from stored values
                    let currentCycle = typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1;
                    let currentTurn = typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1;
                    
                    // Try combat move directly
                    let combatResult = this.attemptCombatMove(target.x, target.y, currentCycle, currentTurn);
                    if (combatResult) {
                        // Combat succeeded, target is dead
                        break;
                    } else {
                        // Combat failed or didn't occur, try normal move towards (might get closer)
                        this.tryMoveTowards(target.x, target.y);
                        break;
                    }
                }
                
                // Move towards target
                this.tryMoveTowards(target.x, target.y);
                
                // Re-check if we're now adjacent (or if target moved/died)
                if (!target.isDead && !target.isDying && this.isCardinallyAdjacent(target.x, target.y)) {
                    // Try to attack by moving into their space
                    let currentCycle = typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1;
                    let currentTurn = typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1;
                    let combatResult = this.attemptCombatMove(target.x, target.y, currentCycle, currentTurn);
                    if (combatResult) {
                        // Combat succeeded
                        break;
                    }
                }
                
                // If target died or moved, find new target
                if (target.isDead || target.isDying) {
                    target = this.findNearestPrey();
                    if (!target) break;
                }
            }
        } else {
            // No prey found, wander
            this.wander();
        }
    }
    
    /**
     * Phase 6: Attempt to move into an occupied space and resolve combat
     * Works when in HUNT state or when territorial in RETURN_HOME state
     * Phase 7b: Territorial mee-mops can attack blocking mee-mops when returning home
     * @param {number} newX - Target X position
     * @param {number} newY - Target Y position
     * @param {number} currentCycle - Current cycle number
     * @param {number} currentTurn - Current turn number
     * @returns {boolean} - True if combat occurred and attacker won, false otherwise
     */
    attemptCombatMove(newX, newY, currentCycle, currentTurn) {
        // Only allow combat moves when in HUNT state or territorial in RETURN_HOME state
        // Phase 7b: Territorial mee-mops can attack when returning home
        if (this.state !== STATE_HUNT && !(this.state === STATE_RETURN_HOME && this.binaryTraits.territorial)) {
            return false;
        }
        
        // Skip if already fought this turn
        if (this.hasCombatThisTurn) return false;
        
        // Phase 6: HUNT state cannot move into burrows
        if (getTile(newX, newY) === TILE_BURROW) return false;
        
        // Check if target position is occupied
        if (!isOccupied(newX, newY)) return false;
        
        // Find the meemop at that position
        let defender = null;
        for (let meemop of meemops) {
            if (meemop.x === newX && meemop.y === newY && meemop !== this) {
                defender = meemop;
                break;
            }
        }
        
        if (!defender) return false;
        
        // Skip if defender is dead or dying
        if (defender.isDead || defender.isDying) return false;
        
        // Skip if defender has already fought this turn
        if (defender.hasCombatThisTurn) return false;
        
        // Mark both as having fought this turn
        this.hasCombatThisTurn = true;
        defender.hasCombatThisTurn = true;
        
        // Phase 6: Resolve combat but defer results until animation completes
        let combatResult = Meemop.resolveCombat(this, defender, currentCycle, currentTurn);
        
        // Store combat result for deferred application
        // Access deferredCombatResults from global scope
        if (typeof deferredCombatResults !== 'undefined') {
            deferredCombatResults.push({
                attacker: this,
                defender: defender,
                winner: combatResult.winner,
                attackerFinalHp: combatResult.attackerFinalHp,
                defenderFinalHp: combatResult.defenderFinalHp,
                attackerDied: combatResult.attackerDied,
                defenderDied: combatResult.defenderDied,
                battleX: newX,
                battleY: newY,
                currentCycle: currentCycle,
                currentTurn: currentTurn
            });
        }
        
        // Phase 6: If attacker won, move into the space (but don't apply combat results yet)
        // The defender will be removed when combat results are applied after animation
        if (combatResult.winner === this) {
            // Clear old position
            clearOccupied(this.x, this.y);
            
            // Move to new position (defender is still there visually, will be removed after animation)
            this.x = constrain(newX, 0, GRID_SIZE - 1);
            this.y = constrain(newY, 0, GRID_SIZE - 1);
            
            // Don't set occupancy yet - defender is still there visually
            // Occupancy will be set when combat results are applied after animation
            // For now, both mee-mops can be at the same position visually
            
            // Record or animate movement
            if (this._recordOnly) {
                this.pendingAnimation = { toX: this.x, toY: this.y };
            } else {
                this.startAnimation(this.x, this.y);
            }
            
            return true;
        } else {
            // Attacker lost, don't move
            return false;
        }
    }
    
    /**
     * Determine the current behavior state based on priorities
     * @param {number} currentTurn - Current turn number in cycle
     * @param {number} turnsPerCycle - Total turns per cycle (default 5)
     */
    determineState(currentTurn, turnsPerCycle = 5) {
        let priorities = {
            [STATE_ASLEEP]: this.calculateAsleepPriority(),
            [STATE_STOCKPILE]: this.calculateStockpilePriority(currentTurn, turnsPerCycle),
            [STATE_FORAGE]: this.calculateForagePriority(currentTurn, turnsPerCycle),
            [STATE_WANDER]: this.calculateWanderPriority(currentTurn, turnsPerCycle),
            [STATE_RETURN_HOME]: this.calculateReturnHomePriority(currentTurn, turnsPerCycle),
            [STATE_FLEE]: this.calculateFleePriority(),
            [STATE_HUNT]: this.calculateHuntPriority(currentTurn, turnsPerCycle),
            [STATE_STEAL]: this.calculateStealPriority()  // Phase 7c: Robber trait
        };
        
        // Store priorities for debug display
        this.lastCalculatedPriorities = priorities;
        this.lastTurnCalculated = currentTurn;
        
        // Find highest priority state
        let maxPriority = -Infinity;
        let chosenState = STATE_ASLEEP;
        
        // First pass: find maximum priority
        for (let [state, priority] of Object.entries(priorities)) {
            if (priority > maxPriority) {
                maxPriority = priority;
                chosenState = state;
            }
        }
        
        // Handle tie-breaking: 
        // Phase 7a: For cannibals, HUNT wins all ties
        // Then Forage takes priority, then Return_home
        if (this.binaryTraits.cannibalism && priorities[STATE_HUNT] === maxPriority) {
            chosenState = STATE_HUNT;
        }
        // Check if Forage has the max priority (it wins all ties, except HUNT for cannibals)
        else if (priorities[STATE_FORAGE] === maxPriority) {
            chosenState = STATE_FORAGE;
        }
        // Otherwise, check if Return_home has the max priority (it wins ties except with Forage/HUNT)
        else if (priorities[STATE_RETURN_HOME] === maxPriority) {
            chosenState = STATE_RETURN_HOME;
        }
        // Otherwise, use the state we found in the first pass
        
        return chosenState;
    }
    
    /**
     * Take a turn - move and interact with the world
     * @param {number} currentTurn - Current turn number in the cycle (1-5)
     * @param {boolean} recordOnly - If true, record movements but don't animate (for deferred animation)
     * @param {number} currentCycle - Current cycle number (for combat)
     */
    takeTurn(currentTurn = 1, recordOnly = false, currentCycle = 1) {
        if (this.isDead || this.isDying) return;
        
        // Phase 6: Check if HP is 0 or below (die from combat damage)
        if (this.hp <= 0 && !this.isDying) {
            this.die(currentCycle, currentTurn, 'combat');
            return;
        }
        
        // Phase 7d: Immunity -1: Die immediately if poisoned
        if (this.traits.immunity === -1 && this.isPoisoned && !this.isDying) {
            this.die(currentCycle, currentTurn, 'other');
            return;
        }
        
        // Phase 7d: Poison damage - lose 1 HP on turn 2 if poisoned (unless immune)
        if (this.isPoisoned && currentTurn === 2 && !this.isImmuneToPoison()) {
            this.hp = max(0, this.hp - 1);
            // If HP reaches 0, die from poison
            if (this.hp <= 0 && !this.isDying) {
                this.die(currentCycle, currentTurn, 'other');
                return;
            }
        }
        
        // Phase 4: Speed +1 death check during turn 5
        // Fast mee-mops must be in a burrow with food by end of turn 5
        if (this.traits.speed === 1 && currentTurn === 5) {
            // Check if in burrow with food - if not, will die at end of cycle
            // This is a warning check (actual death happens in endCycle)
        }
        
        // Store recordOnly flag for this turn (used by movement functions)
        this._recordOnly = recordOnly;
        this.pendingAnimation = null;
        
        // Phase 6: Store cycle/turn for combat moves
        this._currentCycle = currentCycle;
        this._currentTurn = currentTurn;
        
        // Phase 6: Reset combat flag for new turn
        this.hasCombatThisTurn = false;
        
        // Get turns per cycle (default 5, but check if available globally)
        const turnsPerCycle = typeof TURNS_PER_CYCLE !== 'undefined' ? TURNS_PER_CYCLE : 5;
        
        // If staying home this cycle (has extra food), force ASLEEP state
        if (this.stayingHomeThisCycle && this.isHome) {
            this.state = STATE_ASLEEP;
        } else {
            // Determine current state based on priorities
            this.state = this.determineState(currentTurn, turnsPerCycle);
        }
        
        // Execute behavior based on state
        switch (this.state) {
            case STATE_ASLEEP:
                // At home with food, don't move
                this._recordOnly = false;
                return;
                
            case STATE_STOCKPILE:
                // Search for food even though we have enough (early in cycle)
                if (this.isHome) {
                    this.isHome = false;
                    this.stayingHomeThisCycle = false;
                }
                this.searchForFood();
                break;
                
            case STATE_FORAGE:
                // Search for necessary amount of food
                if (this.isHome) {
                    this.isHome = false;
                    this.stayingHomeThisCycle = false;
                }
                this.searchForFood();
                break;
                
            case STATE_WANDER:
                // Move away from burrow when no food in detection range
                if (this.isHome) {
                    this.isHome = false;
                    this.stayingHomeThisCycle = false;
                }
                this.wanderAwayFromBurrow();
                break;
                
            case STATE_RETURN_HOME:
                // Head to nearest unoccupied burrow
                if (this.isHome) {
                    // Already home, but state might have changed
                    this.isHome = false;
                }
                this.moveTowardsNearestBurrow();
                break;
                
            case STATE_FLEE:
                // Move away from mee-mops
                if (this.isHome) {
                    this.isHome = false;
                }
                // Phase 5: FLEE behavior - move away from all nearby meemops
                this.fleeFromMeemops();
                break;
                
            case STATE_HUNT:
                // Phase 6: Chase and attack weaker prey
                if (this.isHome) {
                    this.isHome = false;
                }
                this.huntPrey(currentTurn);
                break;
                
            case STATE_STEAL:
                // Phase 7c: Robber trait - steal food from other mee-mops
                if (this.isHome) {
                    this.isHome = false;
                }
                this.stealFood(currentTurn);
                break;
        }
        
        // Check for food at current position ONLY
        this.checkForFood();
        
        // Check if arrived at a burrow (update isHome status)
        if (getTile(this.x, this.y) === TILE_BURROW) {
            // Phase 5: Nomadic trait - track visited burrows
            if (this.binaryTraits.nomadic) {
                // Check if this burrow hasn't been visited yet
                let alreadyVisited = this.visitedBurrows.some(b => b.x === this.x && b.y === this.y);
                if (!alreadyVisited) {
                    this.visitedBurrows.push({ x: this.x, y: this.y });
                }
            }
            
            // Check if this is our home burrow or we're returning to any burrow
            if (this.x === this.homeX && this.y === this.homeY) {
                this.isHome = true;
                this.isReturning = false;
                // If they have enough food wanted when returning home, stay home for rest of cycle
                if (this.food >= this.foodWanted) {
                    this.stayingHomeThisCycle = true;
                }
            } else if (this.state === STATE_RETURN_HOME) {
                // Arrived at a different burrow, update home (unless Home Bound)
                if (!this.binaryTraits.homeBound) {
                    this.homeX = this.x;
                    this.homeY = this.y;
                    this.isHome = true;
                }
            }
        }
        
        // Clear recordOnly flag
        this._recordOnly = false;
    }
    
    /**
     * Move towards nearest unoccupied burrow (for RETURN_HOME state)
     */
    moveTowardsNearestBurrow() {
        let targetBurrow;
        
        // Phase 5: Home Bound trait - always return to original burrow
        if (this.binaryTraits.homeBound) {
            targetBurrow = { x: this.originalHomeX, y: this.originalHomeY };
        }
        // Phase 5: Nomadic trait - never return to same burrow
        else if (this.binaryTraits.nomadic) {
            // Find nearest unoccupied burrow that hasn't been visited
            targetBurrow = null;
            let nearestDist = Infinity;
            
            for (let burrow of burrows) {
                // Skip if occupied
                if (isOccupied(burrow.x, burrow.y)) continue;
                
                // Skip if already visited
                if (this.visitedBurrows.some(b => b.x === burrow.x && b.y === burrow.y)) continue;
                
                // Calculate distance
                let dist = this.manhattanDistance(burrow.x, burrow.y, this.x, this.y);
                if (dist < nearestDist) {
                    nearestDist = dist;
                    targetBurrow = burrow;
                }
            }
            
            // If no unvisited burrow found, pick any unoccupied burrow
            if (!targetBurrow) {
                targetBurrow = findNearestAvailableBurrow(this.x, this.y);
            }
        }
        // Normal behavior - find nearest unoccupied burrow
        else {
            // Find nearest unoccupied burrow
            targetBurrow = findNearestAvailableBurrow(this.x, this.y);
            
            // If no unoccupied burrow found, try to go to home burrow anyway
            if (!targetBurrow) {
                targetBurrow = { x: this.homeX, y: this.homeY };
            }
        }
        
        // Move based on speed trait
        let steps = this.getStepsPerTurn();
        for (let step = 0; step < steps; step++) {
            // Check if already at target
            if (this.x === targetBurrow.x && this.y === targetBurrow.y) {
                break;
            }
            
            // Phase 7b: Territorial trait - attack mee-mops blocking path
            if (this.binaryTraits.territorial) {
                // Check if there's a mee-mop in the direction we want to move
                let dx = targetBurrow.x - this.x;
                let dy = targetBurrow.y - this.y;
                
                // Determine preferred direction
                let preferredX = this.x + (dx > 0 ? 1 : (dx < 0 ? -1 : 0));
                let preferredY = this.y + (dy > 0 ? 1 : (dy < 0 ? -1 : 0));
                
                // If preferred direction is blocked by a mee-mop, attack it
                if (isOccupied(preferredX, preferredY) && isWalkable(preferredX, preferredY)) {
                    // Find the mee-mop at that position
                    let blockingMeemop = null;
                    for (let meemop of meemops) {
                        if (meemop.x === preferredX && meemop.y === preferredY && meemop !== this) {
                            blockingMeemop = meemop;
                            break;
                        }
                    }
                    
                    if (blockingMeemop && !blockingMeemop.isDead && !blockingMeemop.isDying) {
                        // Attack the blocking mee-mop
                        let currentCycle = typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1;
                        let currentTurn = typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1;
                        let combatResult = this.attemptCombatMove(preferredX, preferredY, currentCycle, currentTurn);
                        if (combatResult) {
                            // Combat succeeded, continue moving
                            continue;
                        } else {
                            // Combat failed, try normal movement
                            this.tryMoveTowards(targetBurrow.x, targetBurrow.y);
                        }
                    } else {
                        // No blocking mee-mop, move normally
                        this.tryMoveTowards(targetBurrow.x, targetBurrow.y);
                    }
                } else {
                    // Preferred direction not blocked, move normally
                    this.tryMoveTowards(targetBurrow.x, targetBurrow.y);
                }
            } else {
                // Not territorial, move normally
                this.tryMoveTowards(targetBurrow.x, targetBurrow.y);
            }
        }
    }
    
    /**
     * Move towards home burrow (legacy method, kept for compatibility)
     */
    moveTowardsHome() {
        this.moveTowardsNearestBurrow();
    }
    
    /**
     * Search for food - move towards nearest food or wander
     */
    searchForFood() {
        // Move based on speed trait
        let steps = this.getStepsPerTurn();
        for (let step = 0; step < steps; step++) {
            // Find nearest food (recalculate each step)
            let nearest = this.findNearestFood();
            
            if (nearest) {
                this.tryMoveTowards(nearest.x, nearest.y);
            } else {
                // Wander randomly
                this.wander();
            }
        }
    }
    
    /**
     * Find the nearest food item within detection range
     */
    findNearestFood() {
        let nearest = null;
        let nearestDist = Infinity;
        let maxDetectionRange = this.getDetectionRange();
        
        // Phase 5: Scavenger trait - prefer meat over plants
        let meatCandidates = [];
        let plantCandidates = [];
        
        for (let food of foodPositions) {
            // Skip animating food (already being collected)
            if (food.animating) continue;
            
            // Skip pending food (already claimed by another mee-mop)
            if (food.pendingCollection) continue;
            
            let d = this.manhattanDistance(food.x, food.y, this.x, this.y);
            
            // Only consider food within detection range
            if (d > maxDetectionRange) continue;
            
            // Phase 5: Scavenger behavior - non-scavenger meemops won't pathfind to meat
            // (unless they're carnivores who always can, or omnivores who can still pick it up if they land on it)
            if (food.isMeat) {
                // Herbivores can't eat meat
                if (this.traits.diet === -1) continue;
                
                // Carnivores always pathfind to meat (regardless of scavenger trait)
                if (this.traits.diet === 1) {
                    // Carnivores can always see meat - add to candidates
                    if (this.binaryTraits.scavenger) {
                        meatCandidates.push({ food: food, dist: d });
                    } else {
                        // Non-scavenger carnivores treat meat like normal food
                        if (d < nearestDist) {
                            nearestDist = d;
                            nearest = food;
                        }
                    }
                }
                // Omnivores without scavenger won't pathfind to meat (but can pick it up if they land on it)
                else if (!this.binaryTraits.scavenger && this.traits.diet === 0) {
                    continue; // Omnivores without scavenger won't pathfind to meat
                }
                // Scavenger omnivores can see meat
                else if (this.binaryTraits.scavenger && this.traits.diet === 0) {
                    meatCandidates.push({ food: food, dist: d });
                }
            } else {
                // Plants - skip if carnivore
                if (this.traits.diet === 1) continue;  // Carnivore can't eat plants
                
                // Add plants to candidates (scavengers prefer meat, but will take plants if no meat)
                if (this.binaryTraits.scavenger) {
                    plantCandidates.push({ food: food, dist: d });
                } else {
                    // Non-scavenger meemops treat plants like normal food
                    if (d < nearestDist) {
                        nearestDist = d;
                        nearest = food;
                    }
                }
            }
        }
        
        // Phase 5: Scavenger trait - prefer meat over plants
        if (this.binaryTraits.scavenger) {
            // First check meat candidates
            for (let candidate of meatCandidates) {
                if (candidate.dist < nearestDist) {
                    nearestDist = candidate.dist;
                    nearest = candidate.food;
                }
            }
            // Then check plant candidates (only if no meat found)
            if (!nearest) {
                for (let candidate of plantCandidates) {
                    if (candidate.dist < nearestDist) {
                        nearestDist = candidate.dist;
                        nearest = candidate.food;
                    }
                }
            }
        }
        
        return nearest;
    }
    
    /**
     * Wander in a random direction
     */
    wander() {
        let directions = [
            { dx: 0, dy: -1 },  // Up
            { dx: 0, dy: 1 },   // Down
            { dx: -1, dy: 0 },  // Left
            { dx: 1, dy: 0 },   // Right
        ];
        
        // Shuffle directions for randomness
        for (let i = directions.length - 1; i > 0; i--) {
            let j = randomInt(0, i);
            [directions[i], directions[j]] = [directions[j], directions[i]];
        }
        
        // Try each direction until we find a walkable, unoccupied one
        for (let dir of directions) {
            let newX = this.x + dir.dx;
            let newY = this.y + dir.dy;
            
            // Check if walkable
            if (isWalkable(newX, newY)) {
                // Phase 6: If occupied and in HUNT state, attempt combat move
                if (isOccupied(newX, newY) && this.state === STATE_HUNT) {
                    let combatResult = this.attemptCombatMove(newX, newY, 
                        typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1,
                        typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1);
                    if (combatResult) {
                        // Combat succeeded, already moved
                        return;
                    } else {
                        // Combat failed or didn't occur, try next direction
                        continue;
                    }
                }
                
                // Normal movement - check if not occupied
                if (!isOccupied(newX, newY)) {
                    // Check if trying to move into a burrow (and if this state allows it)
                    if (getTile(newX, newY) === TILE_BURROW && !this.canMoveIntoBurrow()) {
                        continue; // Skip this direction - cannot move into burrow in this state
                    }
                    
                    // Phase 5: Timid trait - don't move next to another meemop
                    if (this.binaryTraits.timid && this.wouldBeAdjacentToMeemop(newX, newY)) {
                        continue; // Skip this direction
                    }
                    
                    clearOccupied(this.x, this.y);
                    this.x = newX;
                    this.y = newY;
                    setOccupied(this.x, this.y, this);
                    
                    // Record or animate movement
                    if (this._recordOnly) {
                        this.pendingAnimation = { toX: this.x, toY: this.y };
                    } else {
                        this.startAnimation(this.x, this.y);
                    }
                    return;
                }
            }
        }
        // If all directions blocked, stay in place
    }
    
    /**
     * Flee from nearby meemops (for FLEE state)
     * Moves away from all nearby meemops
     */
    fleeFromMeemops() {
        // Move based on speed trait
        let steps = this.getStepsPerTurn();
        for (let step = 0; step < steps; step++) {
            let nearbyMeemops = this.findNearbyMeemops();
            
            if (nearbyMeemops.length === 0) {
                // No threats nearby, can wander
                this.wander();
                continue;
            }
            
            // Calculate direction away from all nearby meemops
            let avgDx = 0;
            let avgDy = 0;
            let count = 0;
            
            for (let meemop of nearbyMeemops) {
                let dx = this.x - meemop.x;
                let dy = this.y - meemop.y;
                // Normalize direction (avoid division by zero)
                let dist = max(abs(dx) + abs(dy), 1);
                avgDx += dx / dist;
                avgDy += dy / dist;
                count++;
            }
            
            if (count > 0) {
                avgDx /= count;
                avgDy /= count;
                
                // Determine preferred direction (away from threats)
                let preferredX = this.x + (avgDx > 0 ? 1 : (avgDx < 0 ? -1 : 0));
                let preferredY = this.y + (avgDy > 0 ? 1 : (avgDy < 0 ? -1 : 0));
                
                // Try to move in preferred direction
                if (isWalkable(preferredX, preferredY) && !isOccupied(preferredX, preferredY)) {
                    // Check if trying to move into a burrow (and if this state allows it)
                    if (getTile(preferredX, preferredY) === TILE_BURROW && !this.canMoveIntoBurrow()) {
                        // Can't move into burrow, try alternatives
                        let moved = this.tryAlternativeMove(preferredX, preferredY);
                        if (!moved) {
                            // Can't move away, try random wander
                            this.wander();
                        }
                        continue;
                    }
                    
                    // Phase 5: Timid trait - don't move next to another meemop
                    if (!this.binaryTraits.timid || !this.wouldBeAdjacentToMeemop(preferredX, preferredY)) {
                        clearOccupied(this.x, this.y);
                        this.x = constrain(preferredX, 0, GRID_SIZE - 1);
                        this.y = constrain(preferredY, 0, GRID_SIZE - 1);
                        setOccupied(this.x, this.y, this);
                        
                        // Record or animate movement
                        if (this._recordOnly) {
                            this.pendingAnimation = { toX: this.x, toY: this.y };
                        } else {
                            this.startAnimation(this.x, this.y);
                        }
                        continue;
                    }
                }
                
                // If preferred direction blocked, try alternatives
                let moved = this.tryAlternativeMove(preferredX, preferredY);
                if (!moved) {
                    // Can't move away, try random wander
                    this.wander();
                }
            } else {
                // No valid threats, wander
                this.wander();
            }
        }
    }
    
    /**
     * Wander away from burrow (for WANDER state)
     * Moves away from home burrow when no food is in detection range
     */
    wanderAwayFromBurrow() {
        // Move based on speed trait
        let steps = this.getStepsPerTurn();
        for (let step = 0; step < steps; step++) {
            // Calculate direction away from burrow
            let dx = this.x - this.homeX;
            let dy = this.y - this.homeY;
            
            // If at burrow, pick a random direction
            if (dx === 0 && dy === 0) {
                this.wander();
                continue;
            }
            
            // Prefer directions that move away from burrow
            let preferredDirections = [];
            
            // Prioritize directions that increase distance from burrow
            if (dx > 0) {
                preferredDirections.push({ dx: 1, dy: 0 });  // Right (away)
            } else if (dx < 0) {
                preferredDirections.push({ dx: -1, dy: 0 }); // Left (away)
            }
            
            if (dy > 0) {
                preferredDirections.push({ dx: 0, dy: 1 });  // Down (away)
            } else if (dy < 0) {
                preferredDirections.push({ dx: 0, dy: -1 });  // Up (away)
            }
            
            // Add perpendicular directions as alternatives
            if (dx === 0) {
                preferredDirections.push({ dx: 1, dy: 0 }, { dx: -1, dy: 0 });
            } else if (dy === 0) {
                preferredDirections.push({ dx: 0, dy: 1 }, { dx: 0, dy: -1 });
            }
            
            // Shuffle for some randomness
            for (let i = preferredDirections.length - 1; i > 0; i--) {
                let j = randomInt(0, i);
                [preferredDirections[i], preferredDirections[j]] = [preferredDirections[j], preferredDirections[i]];
            }
            
            // Try each preferred direction
            let moved = false;
            for (let dir of preferredDirections) {
                let newX = this.x + dir.dx;
                let newY = this.y + dir.dy;
                
                if (isWalkable(newX, newY) && !isOccupied(newX, newY)) {
                    // Check if trying to move into a burrow (and if this state allows it)
                    if (getTile(newX, newY) === TILE_BURROW && !this.canMoveIntoBurrow()) {
                        continue; // Skip this direction - cannot move into burrow in this state
                    }
                    
                    clearOccupied(this.x, this.y);
                    this.x = newX;
                    this.y = newY;
                    setOccupied(this.x, this.y, this);
                    
                    // Record or animate movement
                    if (this._recordOnly) {
                        this.pendingAnimation = { toX: this.x, toY: this.y };
                    } else {
                        this.startAnimation(this.x, this.y);
                    }
                    moved = true;
                    break;
                }
            }
            
            // If couldn't move in preferred direction, try random wander
            if (!moved) {
                this.wander();
            }
        }
    }
    
    /**
     * Check if a position would be adjacent to another meemop (for Timid trait)
     * Only checks mee-mops within detection range (mee-mops the timid mee-mop "knows" are there)
     */
    wouldBeAdjacentToMeemop(newX, newY) {
        let detectionRange = this.getDetectionRange();
        
        for (let meemop of meemops) {
            if (meemop === this || meemop.isDead || meemop.isDying) continue;
            
            // Only check mee-mops within detection range (mee-mops this mee-mop "knows" are there)
            let dist = abs(meemop.x - this.x) + abs(meemop.y - this.y);
            if (dist > detectionRange) continue;
            
            // Check if new position would be cardinally adjacent
            let dx = abs(newX - meemop.x);
            let dy = abs(newY - meemop.y);
            if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) {
                return true;
            }
        }
        return false;
    }
    
    /**
     * Check if this mee-mop can move into a burrow based on current state
     * STOCKPILE, FORAGE, HUNT, and WANDER states cannot move into burrows
     * Other states (ASLEEP, RETURN_HOME, FLEE) can move into burrows
     */
    canMoveIntoBurrow() {
        // States that cannot move into burrows
        if (this.state === STATE_STOCKPILE || 
            this.state === STATE_FORAGE || 
            this.state === STATE_HUNT || 
            this.state === STATE_WANDER ||
            this.state === STATE_STEAL) {  // Phase 7c: Robbers cannot move into burrows
            return false;
        }
        // Other states can move into burrows
        return true;
    }
    
    /**
     * Try to move towards a target position, checking for collisions
     * If preferred direction is blocked, tries alternatives (prioritizing left, then up)
     */
    tryMoveTowards(targetX, targetY) {
        let dx = targetX - this.x;
        let dy = targetY - this.y;
        
        // Determine preferred direction
        let preferredX = this.x + (dx > 0 ? 1 : (dx < 0 ? -1 : 0));
        let preferredY = this.y + (dy > 0 ? 1 : (dy < 0 ? -1 : 0));
        
        // Try preferred direction first
        let newX = this.x;
        let newY = this.y;
        
        if (abs(dx) > abs(dy)) {
            // Prefer horizontal movement
            if (isWalkable(preferredX, this.y)) {
                // Phase 6: If occupied and in HUNT state, attempt combat move
                if (isOccupied(preferredX, this.y) && this.state === STATE_HUNT) {
                    let combatResult = this.attemptCombatMove(preferredX, this.y, 
                        typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1,
                        typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1);
                    if (combatResult) {
                        // Combat succeeded, already moved
                        return;
                    }
                    // Combat failed, try alternatives
                } else if (!isOccupied(preferredX, this.y) && 
                    (getTile(preferredX, this.y) !== TILE_BURROW || this.canMoveIntoBurrow()) &&
                    (!this.binaryTraits.timid || !this.wouldBeAdjacentToMeemop(preferredX, this.y))) {
                    newX = preferredX;
                } else {
                    // Try alternatives: prioritize left, then up
                    let moved = this.tryAlternativeMove(preferredX, this.y);
                    if (!moved) return; // Stay in place if all blocked
                    return;
                }
            } else {
                // Try alternatives: prioritize left, then up
                let moved = this.tryAlternativeMove(preferredX, this.y);
                if (!moved) return; // Stay in place if all blocked
                return;
            }
        } else if (dy !== 0) {
            // Prefer vertical movement
            if (isWalkable(this.x, preferredY)) {
                // Phase 6: If occupied and in HUNT state, attempt combat move
                if (isOccupied(this.x, preferredY) && this.state === STATE_HUNT) {
                    let combatResult = this.attemptCombatMove(this.x, preferredY, 
                        typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1,
                        typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1);
                    if (combatResult) {
                        // Combat succeeded, already moved
                        return;
                    }
                    // Combat failed, try alternatives
                } else if (!isOccupied(this.x, preferredY) && 
                    (getTile(this.x, preferredY) !== TILE_BURROW || this.canMoveIntoBurrow()) &&
                    (!this.binaryTraits.timid || !this.wouldBeAdjacentToMeemop(this.x, preferredY))) {
                    newY = preferredY;
                } else {
                    // Try alternatives: prioritize left, then up
                    let moved = this.tryAlternativeMove(this.x, preferredY);
                    if (!moved) return; // Stay in place if all blocked
                    return;
                }
            } else {
                // Try alternatives: prioritize left, then up
                let moved = this.tryAlternativeMove(this.x, preferredY);
                if (!moved) return; // Stay in place if all blocked
                return;
            }
        } else if (dx !== 0) {
            // Only horizontal option
            if (isWalkable(preferredX, this.y)) {
                // Phase 6: If occupied and in HUNT state, attempt combat move
                if (isOccupied(preferredX, this.y) && this.state === STATE_HUNT) {
                    let combatResult = this.attemptCombatMove(preferredX, this.y, 
                        typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1,
                        typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1);
                    if (combatResult) {
                        // Combat succeeded, already moved
                        return;
                    }
                    // Combat failed, try alternatives
                } else if (!isOccupied(preferredX, this.y) && 
                    (getTile(preferredX, this.y) !== TILE_BURROW || this.canMoveIntoBurrow()) &&
                    (!this.binaryTraits.timid || !this.wouldBeAdjacentToMeemop(preferredX, this.y))) {
                    newX = preferredX;
                } else {
                    // Try alternatives
                    let moved = this.tryAlternativeMove(preferredX, this.y);
                    if (!moved) return;
                    return;
                }
            } else {
                // Try alternatives
                let moved = this.tryAlternativeMove(preferredX, this.y);
                if (!moved) return;
                return;
            }
        } else {
            // Already at target
            return;
        }
        
        // Update position if valid (space should not be occupied at this point, combat was handled above)
        if ((newX !== this.x || newY !== this.y) && !isOccupied(newX, newY)) {
            clearOccupied(this.x, this.y);
            this.x = constrain(newX, 0, GRID_SIZE - 1);
            this.y = constrain(newY, 0, GRID_SIZE - 1);
            setOccupied(this.x, this.y, this);
            
            // Record or animate movement
            if (this._recordOnly) {
                this.pendingAnimation = { toX: this.x, toY: this.y };
            } else {
                this.startAnimation(this.x, this.y);
            }
        }
    }
    
    /**
     * Try to find an alternative move when preferred direction is blocked
     * Prioritizes left, then up, then other directions
     * Returns true if moved, false if all directions blocked
     */
    tryAlternativeMove(blockedX, blockedY) {
        // Try alternatives in order: left, up, right, down
        let alternatives = [
            { x: this.x - 1, y: this.y },      // Left (prioritized)
            { x: this.x, y: this.y - 1 },      // Up (prioritized)
            { x: this.x + 1, y: this.y },      // Right
            { x: this.x, y: this.y + 1 },      // Down
        ];
        
        // Try each alternative
        for (let alt of alternatives) {
            if (isWalkable(alt.x, alt.y)) {
                // Phase 6: If occupied and in HUNT state, attempt combat move
                if (isOccupied(alt.x, alt.y) && this.state === STATE_HUNT) {
                    let combatResult = this.attemptCombatMove(alt.x, alt.y, 
                        typeof this._currentCycle !== 'undefined' ? this._currentCycle : 1,
                        typeof this._currentTurn !== 'undefined' ? this._currentTurn : 1);
                    if (combatResult) {
                        // Combat succeeded, already moved
                        return true;
                    } else {
                        // Combat failed or didn't occur, try next direction
                        continue;
                    }
                }
                
                // Normal movement - check if not occupied
                if (!isOccupied(alt.x, alt.y)) {
                    // Check if trying to move into a burrow (and if this state allows it)
                    if (getTile(alt.x, alt.y) === TILE_BURROW && !this.canMoveIntoBurrow()) {
                        continue; // Skip this direction - cannot move into burrow in this state
                    }
                    
                    // Phase 5: Timid trait - don't move next to another meemop
                    if (this.binaryTraits.timid && this.wouldBeAdjacentToMeemop(alt.x, alt.y)) {
                        continue; // Skip this direction
                    }
                    
                    clearOccupied(this.x, this.y);
                    this.x = constrain(alt.x, 0, GRID_SIZE - 1);
                    this.y = constrain(alt.y, 0, GRID_SIZE - 1);
                    setOccupied(this.x, this.y, this);
                    
                    // Record or animate movement
                    if (this._recordOnly) {
                        this.pendingAnimation = { toX: this.x, toY: this.y };
                    } else {
                        this.startAnimation(this.x, this.y);
                    }
                    return true;
                }
            }
        }
        return false; // All directions blocked
    }
    
    /**
     * Check if there's food at current position and eat it
     */
    checkForFood() {
        // Check current position only
        let tile = getTile(this.x, this.y);
        
        // Diet trait determines what can be eaten:
        // -1 (herbivore): only plants, 0 (omnivore): both, +1 (carnivore): only meat
        if (tile === TILE_FOOD && this.traits.diet !== 1) {
            // Can eat plants if not carnivore
            this.food++;
            removeFood(this.x, this.y, this);
        } else if (tile === TILE_MEAT && this.traits.diet !== -1) {
            // Can eat meat if not herbivore
            this.food++;
            
            // Phase 7d: Check if meat is poisonous before removing it
            let foodItem = foodPositions.find(f => f.x === this.x && f.y === this.y);
            let meatIsPoisonous = foodItem && foodItem.isPoisonous === true;
            
            removeFood(this.x, this.y, this);
            
            // Phase 7d: Apply poison effect if meat was poisonous (unless immune)
            if (meatIsPoisonous && !this.isImmuneToPoison()) {
                this.isPoisoned = true;
            }
            
            // Phase 5: Scavenger trait - activate when omnivore picks up meat
            if (this.traits.diet === 0 && !this.binaryTraits.scavenger) {
                // Omnivore picking up meat activates scavenger trait
                this.binaryTraits.scavenger = true;
                this.hasEatenMeat = true;
            } else if (this.traits.diet === 1 || this.binaryTraits.scavenger) {
                // Carnivores and scavengers track that they've eaten meat
                this.hasEatenMeat = true;
            }
        }
    }
    
    /**
     * End of cycle - check survival and reproduction
     * @param {number} currentCycle - Current cycle number
     * @param {number} currentTurn - Current turn number (will be 6 when cycle ends)
     * Returns array of offspring (or empty array)
     */
    endCycle(currentCycle, currentTurn) {
        let offspring = [];

        if (this.isDead) {
            return offspring;
        }
        
        // Phase 4: Speed +1 death condition - die if not in burrow with food by turn 5
        // Check happens at end of cycle (currentTurn is 6, meaning turn 5 just completed)
        if (this.traits.speed === 1 && currentTurn === 6) {
            // Fast mee-mops must be in a burrow AND have food by end of turn 5
            if (!this.isHome || this.food < FOOD_NEEDED) {
                this.die(currentCycle, currentTurn, 'starvation');
                return offspring;
            }
        }
        
        // If not home, die (normal survival check)
        if (!this.isHome) {
            this.die(currentCycle, currentTurn, 'starvation');
            return offspring;
        }
        
        // Phase 4: Fertility trait - -1 can never reproduce
        if (this.traits.fertility === -1) {
            // Infertile: cannot reproduce, just check survival
            if (this.food < FOOD_NEEDED) {
                this.die(currentCycle, currentTurn, 'starvation');
                return offspring;
            }
            // Consume food for survival
            this.food -= FOOD_NEEDED;
            // Reset for new cycle
            this.isReturning = false;
            if (this.food >= this.foodWanted) {
                this.stayingHomeThisCycle = true;
            } else {
                this.stayingHomeThisCycle = false;
            }
            return offspring;
        }
        
        // Determine reproduction based on TOTAL food (before survival consumption)
        // This allows mee-mops with exactly 1 food to reproduce
        let shouldReproduce = false;
        let numOffspring = 0;
        
        if (this.food === 1) {
            // 1 food total: 25% chance of reproducing
            if (randomChance(0.25)) {
                shouldReproduce = true;
                numOffspring = 1;
            }
        } else if (this.food === 2) {
            // 2 food total: 100% chance, 1 offspring
            shouldReproduce = true;
            numOffspring = 1;
        } else if (this.food === 3) {
            // 3 food total: 100% chance, 2 offspring
            shouldReproduce = true;
            numOffspring = 2;
        } else if (this.food >= 4) {
            // 4+ food total: 100% chance, 3 offspring (max)
            shouldReproduce = true;
            numOffspring = 3;
        }
        
        // Phase 4: Fertility +1 - always produces one more offspring than normal
        if (this.traits.fertility === 1 && shouldReproduce) {
            numOffspring += 1;  // Add one more offspring
        }
        
        // Helper function to find spawn location for child
        let findChildSpawnLocation = (parentX, parentY) => {
            // First, check for adjacent burrows (even if occupied)
            let adjacentBurrows = findAdjacentBurrows(parentX, parentY);
            if (adjacentBurrows.length > 0) {
                // Use the first adjacent burrow (even if occupied)
                let burrow = adjacentBurrows[0];
                return { x: burrow.x, y: burrow.y, isBurrow: true };
            }
            
            // No adjacent burrows, find adjacent empty tile outside burrow
            let directions = [
                { dx: 0, dy: -1 }, // North
                { dx: 1, dy: 0 },  // East
                { dx: 0, dy: 1 },  // South
                { dx: -1, dy: 0 }   // West
            ];
            
            // Try each direction to find an empty, walkable tile
            for (let dir of directions) {
                let x = parentX + dir.dx;
                let y = parentY + dir.dy;
                
                if (isValidPosition(x, y) && isWalkable(x, y) && !isOccupied(x, y) && getTile(x, y) === TILE_EMPTY) {
                    return { x: x, y: y, isBurrow: false };
                }
            }
            
            // If no adjacent empty tile found, try to find nearest available burrow
            let spawnBurrow = findNearestAvailableBurrow(parentX, parentY);
            if (spawnBurrow) {
                return { x: spawnBurrow.x, y: spawnBurrow.y, isBurrow: true };
            }
            
            // Last resort: return null (shouldn't happen in normal gameplay)
            return null;
        };
        
        // If reproducing with only 1 food, they use that food for reproduction
        // Otherwise, they need FOOD_NEEDED for survival
        if (this.food === 1 && shouldReproduce) {
            // Special case: 1 food used for reproduction, survival is waived
            // Create offspring
            for (let i = 0; i < numOffspring; i++) {
                let spawnLocation = findChildSpawnLocation(this.homeX, this.homeY);
                if (spawnLocation) {
                    // Inherit traits from parent (both spectrum and binary) and tint
                    let inheritedTraits = {
                        ...this.traits,        // Spectrum traits
                        ...this.binaryTraits,  // Binary traits
                        tint: this.tint,       // Inherit parent's tint
                        visitedBurrows: [],    // Reset visited burrows for Nomadic
                        originalHomeX: spawnLocation.isBurrow ? spawnLocation.x : this.homeX,  // Set original home for Home Bound
                        originalHomeY: spawnLocation.isBurrow ? spawnLocation.y : this.homeY,
                        hasEatenMeat: false,   // Reset meat eating status
                        parentId: this.id     // Track parent for genealogy
                        // HP will be initialized to maxHp in constructor (3 for cannibals, 2 for others)
                    };
                    
                    // Apply mutations if enabled
                    if (typeof MUTATIONS_ENABLED !== 'undefined' && MUTATIONS_ENABLED) {
                        if (typeof MUTATION_CHANCE !== 'undefined' && typeof MUTATION_COUNT !== 'undefined') {
                            if (randomChance(MUTATION_CHANCE)) {
                                inheritedTraits = applyMutations(inheritedTraits, this.id, MUTATION_COUNT);
                            }
                        }
                    }
                    
                    // If spawning outside burrow, use parent's home as the child's home
                    let childHomeX = spawnLocation.isBurrow ? spawnLocation.x : this.homeX;
                    let childHomeY = spawnLocation.isBurrow ? spawnLocation.y : this.homeY;
                    
                    let child = new Meemop(spawnLocation.x, spawnLocation.y, childHomeX, childHomeY, inheritedTraits);
                    offspring.push(child);
                }
            }
            this.food = 0;  // All food used for reproduction
        } else {
            // Normal case: need FOOD_NEEDED for survival
            if (this.food < FOOD_NEEDED) {
                this.die(currentCycle, currentTurn, 'starvation');
                return offspring;
            }
            
            // Consume food for survival
            this.food -= FOOD_NEEDED;
            
            // Handle reproduction
            if (shouldReproduce) {
                // Create offspring
                for (let i = 0; i < numOffspring; i++) {
                    let spawnLocation = findChildSpawnLocation(this.homeX, this.homeY);
                    if (spawnLocation) {
                        // Inherit traits and tint from parent
                        let inheritedTraits = {
                            ...this.traits,        // Spectrum traits
                            ...this.binaryTraits,  // Binary traits
                            tint: this.tint,       // Inherit parent's tint
                            visitedBurrows: [],    // Reset visited burrows for Nomadic
                            originalHomeX: spawnLocation.isBurrow ? spawnLocation.x : this.homeX,  // Set original home for Home Bound
                            originalHomeY: spawnLocation.isBurrow ? spawnLocation.y : this.homeY,
                            hasEatenMeat: false,   // Reset meat eating status
                            parentId: this.id     // Track parent for genealogy
                            // HP will be initialized to maxHp in constructor (3 for cannibals, 2 for others)
                        };
                        
                        // Apply mutations if enabled
                        if (typeof MUTATIONS_ENABLED !== 'undefined' && MUTATIONS_ENABLED) {
                            if (typeof MUTATION_CHANCE !== 'undefined' && typeof MUTATION_COUNT !== 'undefined') {
                                if (randomChance(MUTATION_CHANCE)) {
                                    inheritedTraits = applyMutations(inheritedTraits, this.id, MUTATION_COUNT);
                                }
                            }
                        }
                        
                        // If spawning outside burrow, use parent's home as the child's home
                        let childHomeX = spawnLocation.isBurrow ? spawnLocation.x : this.homeX;
                        let childHomeY = spawnLocation.isBurrow ? spawnLocation.y : this.homeY;
                        
                        let child = new Meemop(spawnLocation.x, spawnLocation.y, childHomeX, childHomeY, inheritedTraits);
                        offspring.push(child);
                    }
                }
                // Consume food used for reproduction (1 food per offspring)
                this.food -= numOffspring;
            }
        }
        
        // Reset for new cycle
        this.isReturning = false;
        
        // Phase 6: HP regeneration - gain 1 HP per cycle survived, max 2
        // Phase 7d: Poisoned mee-mops cannot regenerate HP
        if (!this.isPoisoned && this.hp < this.maxHp) {
            this.hp = min(this.hp + 1, this.maxHp);
        }
        
        // Phase 5: Nomadic trait - select new home burrow at cycle end
        if (this.binaryTraits.nomadic && this.isHome) {
            // Find a new unvisited burrow that's at least 3 spaces away from current burrow
            let availableBurrows = [];
            let currentBurrow = { x: this.homeX, y: this.homeY };
            
            for (let burrow of burrows) {
                // Skip if occupied
                if (isOccupied(burrow.x, burrow.y)) continue;
                
                // Skip if already visited
                if (this.visitedBurrows.some(b => b.x === burrow.x && b.y === burrow.y)) continue;
                
                // Skip if too close to current burrow (must be at least 3 spaces away)
                let distance = this.manhattanDistance(burrow.x, burrow.y, currentBurrow.x, currentBurrow.y);
                if (distance < 3) continue;
                
                availableBurrows.push(burrow);
            }
            
            // If no suitable burrows found, reset visited list and try again (still requiring 3 spaces away)
            if (availableBurrows.length === 0) {
                this.visitedBurrows = [];
                // Try again with reset visited list
                for (let burrow of burrows) {
                    // Skip if occupied
                    if (isOccupied(burrow.x, burrow.y)) continue;
                    
                    // Skip if same as current burrow
                    if (burrow.x === currentBurrow.x && burrow.y === currentBurrow.y) continue;
                    
                    // Skip if too close to current burrow (must be at least 3 spaces away)
                    let distance = this.manhattanDistance(burrow.x, burrow.y, currentBurrow.x, currentBurrow.y);
                    if (distance < 3) continue;
                    
                    availableBurrows.push(burrow);
                }
            }
            
            // Randomly select new home burrow
            if (availableBurrows.length > 0) {
                let newHome = availableBurrows[randomInt(0, availableBurrows.length - 1)];
                this.homeX = newHome.x;
                this.homeY = newHome.y;
                // Mark as visited
                this.visitedBurrows.push({ x: newHome.x, y: newHome.y });
            }
        }
        
        // If mee-mop has enough food wanted after consumption, they stay home next cycle
        if (this.food >= this.foodWanted) {
            this.stayingHomeThisCycle = true;
        } else {
            this.stayingHomeThisCycle = false;
        }
        
        return offspring;
    }
    
    /**
     * This mee-mop dies
     * @param {number} currentCycle - Current cycle number when dying
     * @param {number} currentTurn - Current turn number when dying
     * @param {string} cause - Cause of death: 'starvation', 'combat', or 'other'
     */
    die(currentCycle, currentTurn, cause = 'other') {
        // Record cause of death for genealogy
        this.causeOfDeath = cause;
        
        // Notify genealogy system of death
        if (typeof recordDeath === 'function') {
            recordDeath(this.id, cause);
        }
        
        // Start death animation instead of immediately marking as dead
        this.isDying = true;
        this.deathAnimProgress = 0;
        // Clear occupancy immediately (so other mee-mops can move here)
        clearOccupied(this.x, this.y);
        // Leave meat behind (if not at home) - but mark it as pending until animation completes
        // Phase 7d: Place poisonous meat if mee-mop is poisonous or poisoned
        // Phase 7d: Fix bug - if dying during endCycle (turn > TURNS_PER_CYCLE), treat meat as placed at end of cycle
        if (!this.isHome) {
            let isPoisonousMeat = this.binaryTraits.poisonous || this.isPoisoned;
            // If currentTurn exceeds TURNS_PER_CYCLE, we're in endCycle(), so treat meat as placed at end of current cycle
            // This ensures meat placed during endCycle() doesn't get removed immediately
            let meatCycle = currentCycle;
            let meatTurn = currentTurn;
            const turnsPerCycle = typeof TURNS_PER_CYCLE !== 'undefined' ? TURNS_PER_CYCLE : 5;
            if (currentTurn > turnsPerCycle) {
                // Meat placed during endCycle() is treated as placed at the end of the current cycle
                // Use turn = turnsPerCycle to indicate it was placed at end of cycle
                meatTurn = turnsPerCycle;
            }
            placeMeat(this.x, this.y, meatCycle, meatTurn, isPoisonousMeat);
        }
    }
    
    /**
     * Update death animation
     * Returns true if animation is complete
     */
    updateDeathAnimation() {
        if (!this.isDying) return false;
        
        this.deathAnimProgress++;
        
        // When animation completes, mark as dead
        if (this.deathAnimProgress >= this.deathAnimDuration) {
            this.isDead = true;
            this.isDying = false;
            return true;
        }
        return false;
    }
    
    /**
     * Update birth animation
     */
    updateBirthAnimation() {
        if (!this.isBeingBorn) return;
        
        this.birthAnimProgress++;
        
        // When animation completes, mark as fully born
        if (this.birthAnimProgress >= this.birthAnimDuration) {
            this.isBeingBorn = false;
        }
    }
    
    /**
     * Start animation to a target position
     * @param {number} targetX - Target grid X position
     * @param {number} targetY - Target grid Y position
     */
    startAnimation(targetX, targetY) {
        // Update animation duration based on global speed (if available)
        if (typeof ANIMATION_SPEED !== 'undefined') {
            this.animationDuration = Math.max(1, Math.floor(this.baseAnimationDuration / ANIMATION_SPEED));
        } else {
            this.animationDuration = this.baseAnimationDuration;
        }
        
        // If already animating, smoothly transition to new target
        if (this.animating) {
            // Continue from current display position (mid-animation)
            this.animStartX = this.displayX;
            this.animStartY = this.displayY;
            // Reset progress to continue animation smoothly
            this.animProgress = 0;
        } else {
            // Start from current display position
            this.animStartX = this.displayX;
            this.animStartY = this.displayY;
            this.animProgress = 0;
        }
        
        this.animTargetX = targetX;
        this.animTargetY = targetY;
        this.animating = true;
    }
    
    /**
     * Update animation progress (call each frame)
     */
    updateAnimation() {
        if (!this.animating) return;
        
        this.animProgress++;
        
        // Calculate interpolation factor (ease-in-out for smooth movement)
        let t = this.animProgress / this.animationDuration;
        if (t > 1) t = 1;
        
        // Ease-in-out function for smoother animation
        let eased = t < 0.5 
            ? 2 * t * t 
            : 1 - Math.pow(-2 * t + 2, 2) / 2;
        
        // Interpolate position
        this.displayX = lerp(this.animStartX, this.animTargetX, eased);
        this.displayY = lerp(this.animStartY, this.animTargetY, eased);
        
        // Check if animation is complete
        if (this.animProgress >= this.animationDuration) {
            this.displayX = this.animTargetX;
            this.displayY = this.animTargetY;
            this.animating = false;
        }
    }
    
    /**
     * Apply tint to a color
     */
    applyTint(baseColor) {
        let r = constrain(red(baseColor) + this.tint.r, 0, 255);
        let g = constrain(green(baseColor) + this.tint.g, 0, 255);
        let b = constrain(blue(baseColor) + this.tint.b, 0, 255);
        return color(r, g, b);
    }
    
    /**
     * Get color for top circle based on Diet trait
     */
    getDietColor() {
        let baseColor;
        if (this.traits.diet === -1) {
            baseColor = color(100, 200, 100); // Light green (herbivore)
        } else if (this.traits.diet === 1) {
            baseColor = color(220, 100, 100); // Light red (carnivore)
        } else {
            baseColor = color(255, 220, 100); // Yellow/gold (omnivore)
        }
        let tintedColor = this.applyTint(baseColor);
        
        // Phase 7d: Add purple tint if poisoned
        if (this.isPoisoned) {
            let r = red(tintedColor);
            let g = green(tintedColor);
            let b = blue(tintedColor);
            // Blend with purple (150, 50, 150) - 50% purple, 50% base
            r = Math.round(r * 0.5 + 150 * 0.5);
            g = Math.round(g * 0.5 + 50 * 0.5);
            b = Math.round(b * 0.5 + 150 * 0.5);
            tintedColor = color(r, g, b);
        }
        
        return tintedColor;
    }
    
    /**
     * Get color for bottom circle based on behavior/temperament traits
     * Greed +1 adds yellow tint, Greed -1 adds pink tint
     */
    getBehaviorColor() {
        let baseColor;
        // Check for aggressive traits (but cannibalism gets special treatment below)
        if (this.binaryTraits.territorial) {
            baseColor = color(200, 100, 100); // Reddish (aggressive)
        }
        // Check for Smart trait
        else if (this.binaryTraits.smart) {
            baseColor = color(255, 200, 100); // Gold/yellow
        }
        // Default: brown (neutral)
        else {
            baseColor = color(150, 100, 50); // Brown (neutral)
        }
        
        // Phase 7a: Cannibalism - pronounced dark red tint
        let finalColor = baseColor;
        if (this.binaryTraits.cannibalism) {
            // Cannibalism: Add pronounced dark red tint
            let r = red(baseColor);
            let g = green(baseColor);
            let b = blue(baseColor);
            // Blend with dark red (139, 0, 0) - 70% dark red, 30% base for pronounced effect
            r = Math.round(r * 0.3 + 139 * 0.7);
            g = Math.round(g * 0.3 + 0 * 0.7);
            b = Math.round(b * 0.3 + 0 * 0.7);
            finalColor = color(r, g, b);
        } else if (this.traits.greed === 1) {
            // Greedy: Add pronounced yellow tint
            let r = red(baseColor);
            let g = green(baseColor);
            let b = blue(baseColor);
            // Blend with yellow (255, 255, 0) - 60% yellow, 40% base
            r = Math.round(r * 0.4 + 255 * 0.6);
            g = Math.round(g * 0.4 + 255 * 0.6);
            b = Math.round(b * 0.4 + 0 * 0.6);
            finalColor = color(r, g, b);
        } else if (this.traits.greed === -1) {
            // Kind/Generous: Add pink tint
            let r = red(baseColor);
            let g = green(baseColor);
            let b = blue(baseColor);
            // Blend with pink (255, 192, 203) - 60% pink, 40% base
            r = Math.round(r * 0.4 + 255 * 0.6);
            g = Math.round(g * 0.4 + 192 * 0.6);
            b = Math.round(b * 0.4 + 203 * 0.6);
            finalColor = color(r, g, b);
        }
        
        let tintedColor = this.applyTint(finalColor);
        
        // Phase 7d: Add purple tint if poisoned
        if (this.isPoisoned) {
            let r = red(tintedColor);
            let g = green(tintedColor);
            let b = blue(tintedColor);
            // Blend with purple (150, 50, 150) - 50% purple, 50% base
            r = Math.round(r * 0.5 + 150 * 0.5);
            g = Math.round(g * 0.5 + 50 * 0.5);
            b = Math.round(b * 0.5 + 150 * 0.5);
            tintedColor = color(r, g, b);
        }
        
        return tintedColor;
    }
    
    /**
     * Get border color based on trait indicators
     * Fast (speed +1) = Blue, Fertile (fertility +1) = Orange, Infertile (fertility -1) = Gray
     * Sensible (sense +1) = Dark green
     * Blends colors if multiple traits are present
     */
    getBorderColor() {
        let colors = [];
        let weights = [];
        
        // Fast (speed +1) → Blue
        if (this.traits.speed === 1) {
            colors.push(color(100, 150, 255)); // Blue
            weights.push(1);
        }
        
        // Fertile (fertility +1) → Orange
        if (this.traits.fertility === 1) {
            colors.push(color(255, 165, 0)); // Orange
            weights.push(1);
        }
        
        // Infertile (fertility -1) → Gray
        if (this.traits.fertility === -1) {
            colors.push(color(128, 128, 128)); // Gray
            weights.push(1);
        }
        
        // Sensible (sense +1) → Dark green
        if (this.traits.sense === 1) {
            colors.push(color(0, 100, 0)); // Dark green
            weights.push(1);
        }
        
        // If no trait indicators, use default (behavior color)
        if (colors.length === 0) {
            return this.getBehaviorColor();
        }
        
        // Blend colors together
        let totalWeight = weights.reduce((sum, w) => sum + w, 0);
        let r = 0, g = 0, b = 0;
        
        for (let i = 0; i < colors.length; i++) {
            let weight = weights[i] / totalWeight;
            r += red(colors[i]) * weight;
            g += green(colors[i]) * weight;
            b += blue(colors[i]) * weight;
        }
        
        return color(Math.round(r), Math.round(g), Math.round(b));
    }
    
    /**
     * Draw this mee-mop
     */
    draw() {
        // Update animations
        this.updateAnimation();
        this.updateBirthAnimation();
        let deathComplete = this.updateDeathAnimation();
        
        // Don't draw if fully dead (after death animation completes)
        if (this.isDead && !this.isDying) return;
        
        // Use display position for rendering
        let screenX = this.displayX * CELL_SIZE + CELL_SIZE / 2;
        let screenY = this.displayY * CELL_SIZE + CELL_SIZE / 2;
        
        // Calculate death animation effects
        let deathAlpha = 255;
        let deathScale = 1.0;
        let deathRotation = 0;
        if (this.isDying) {
            let t = this.deathAnimProgress / this.deathAnimDuration;
            deathAlpha = 255 * (1 - t); // Fade out
            deathScale = 1 - t * 0.5; // Shrink to 50%
            deathRotation = t * PI; // Rotate 180 degrees
        }
        
        // Calculate birth animation effects
        let birthAlpha = 255;
        let birthScale = 1.0;
        if (this.isBeingBorn) {
            let t = this.birthAnimProgress / this.birthAnimDuration;
            birthAlpha = 255 * t; // Fade in
            birthScale = 0.3 + t * 0.7; // Grow from 30% to 100%
        }
        
        // Apply combined effects
        let finalAlpha = min(deathAlpha, birthAlpha);
        let finalScale = deathScale * birthScale;
        
        // Strength trait affects size
        let strengthScale = 1.0;
        if (this.traits.strength === -1) {
            strengthScale = 0.85; // Weak: smaller
        } else if (this.traits.strength === 1) {
            strengthScale = 1.15; // Strong: larger
        }
        
        // Apply strength scaling to final scale
        finalScale *= strengthScale;
        
        // Bobbing animation (only if not dying)
        let bob = 0;
        if (!this.isDying) {
            bob = sin(frameCount * 0.1 + this.bobOffset) * 2;
        }
        screenY += bob;
        
        // Circle size (both circles same size)
        let circleSize = CELL_SIZE * 0.6;
        
        // Vertical offset for stacking (overlap by ~30% of diameter)
        // If overlap is 30% of diameter, centers are 70% of diameter apart
        // So offset = 0.7 * diameter / 2 = 0.35 * diameter
        let verticalOffset = circleSize * 0.35;
        
        // Apply transformations
        push();
        translate(screenX, screenY);
        rotate(deathRotation);
        scale(finalScale);
        
        colorMode(RGB, 255);
        
        // Draw bottom circle (behavior/temperament)
        let behaviorColor = this.getBehaviorColor();
        fill(red(behaviorColor), green(behaviorColor), blue(behaviorColor), finalAlpha);
        noStroke();
        ellipse(0, verticalOffset, circleSize, circleSize);
        
        // Border color based on trait indicators (fast, fertile, sensible)
        // Border style still based on speed trait
        noFill();
        let outlineSize = circleSize * 1.1;
        let borderColor = this.getBorderColor();
        
        if (this.traits.speed === -1) {
            // Slow: Dashed outline (bottom portion only)
            stroke(red(borderColor), green(borderColor), blue(borderColor), finalAlpha);
            strokeWeight(1);
            drawingContext.setLineDash([3, 3]);
            // Draw bottom arc: from 0 to PI (bottom half of circle)
            arc(0, verticalOffset, outlineSize, outlineSize, 0, PI);
            drawingContext.setLineDash([]);
        } else if (this.traits.speed === 1) {
            // Fast: Thicker glowing outline (bottom portion only)
            stroke(red(borderColor), green(borderColor), blue(borderColor), finalAlpha);
            strokeWeight(2);
            // Draw bottom arc: from 0 to PI (bottom half of circle)
            arc(0, verticalOffset, outlineSize, outlineSize, 0, PI);
        } else {
            // Normal: Solid outline (bottom portion only)
            stroke(red(borderColor), green(borderColor), blue(borderColor), finalAlpha);
            strokeWeight(1);
            // Draw bottom arc: from 0 to PI (bottom half of circle)
            arc(0, verticalOffset, outlineSize, outlineSize, 0, PI);
        }
        
        // Phase 7e: Draw Judo belt (blue line across lower circle)
        if (this.binaryTraits.judo && !this.isDying) {
            stroke(50, 100, 255, finalAlpha); // Blue belt
            strokeWeight(3);
            // Draw horizontal line across the bottom circle (at its center)
            line(-circleSize * 0.4, verticalOffset, circleSize * 0.4, verticalOffset);
            noStroke();
        }
        
        // Draw top circle (diet) - this covers any outline that might show through
        let dietColor = this.getDietColor();
        fill(red(dietColor), green(dietColor), blue(dietColor), finalAlpha);
        noStroke();
        ellipse(0, -verticalOffset, circleSize, circleSize);
        
        // Phase 6: Draw scratch mark on top half if injured (HP < 2)
        if (this.hp < this.maxHp && !this.isDying) {
            stroke(100, 0, 0, finalAlpha); // Dark red scratch
            strokeWeight(2);
            // Draw diagonal scratch mark on top circle
            line(-circleSize * 0.3, -verticalOffset - circleSize * 0.2, 
                 circleSize * 0.3, -verticalOffset + circleSize * 0.2);
            noStroke();
        }
        
        // Food indicator (small dots)
        // Green dots for food up to FOOD_NEEDED, yellow dots for extra food
        if (this.food > 0) {
            noStroke();
            let dotCount = min(this.food, 3); // Show up to 3 dots
            let baseFood = min(this.food, FOOD_NEEDED); // Green dots for base food
            let extraFood = max(0, this.food - FOOD_NEEDED); // Yellow dots for extra
            
            // Draw green dots first (for FOOD_NEEDED)
            colorMode(RGB, 255);
            fill(red(COLOR_FOOD), green(COLOR_FOOD), blue(COLOR_FOOD), finalAlpha);
            for (let i = 0; i < min(baseFood, dotCount); i++) {
                ellipse(-6 + i * 6, CELL_SIZE * 0.35, 5, 5);
            }
            
            // Draw yellow dots on top for extra food
            if (extraFood > 0) {
                fill(255, 255, 0, finalAlpha); // Yellow
                let startIndex = baseFood;
                let extraDotCount = min(extraFood, dotCount - baseFood);
                for (let i = 0; i < extraDotCount; i++) {
                    ellipse(-6 + (startIndex + i) * 6, CELL_SIZE * 0.35, 5, 5);
                }
            }
        }
        
        // Phase 5: Binary trait indicators (small dots around body perimeter)
        this.drawBinaryTraitIndicators(finalAlpha, circleSize);
        
        pop();
    }
    
    /**
     * Draw binary trait indicators as small dots around the body
     */
    drawBinaryTraitIndicators(alpha, circleSize) {
        let indicators = [];
        let angleStep = TWO_PI / 8; // 8 positions around the circle
        let radius = circleSize * 0.5 + 8; // Position dots just outside the body
        
        // Phase 5: Collect all active binary traits with their colors
        if (this.binaryTraits.timid) {
            indicators.push({ angle: 0, color: color(150, 255, 150, alpha) }); // Light green
        }
        if (this.binaryTraits.nomadic) {
            indicators.push({ angle: angleStep, color: color(150, 100, 50, alpha) }); // Brown
        }
        if (this.binaryTraits.homeBound) {
            indicators.push({ angle: angleStep * 2, color: color(100, 150, 200, alpha) }); // Blue-gray
        }
        if (this.binaryTraits.scavenger) {
            indicators.push({ angle: angleStep * 3, color: color(100, 100, 100, alpha) }); // Dark gray
        }
        if (this.binaryTraits.cannibalism) {
            indicators.push({ angle: angleStep * 4, color: color(150, 50, 50, alpha) }); // Dark red
        }
        if (this.binaryTraits.robber) {
            indicators.push({ angle: angleStep * 5, color: color(255, 150, 50, alpha) }); // Orange
        }
        // Phase 7d: Poisonous trait indicator
        if (this.binaryTraits.poisonous) {
            indicators.push({ angle: angleStep * 6, color: color(150, 50, 150, alpha) }); // Purple dot
        }
        if (this.binaryTraits.smart) {
            indicators.push({ angle: angleStep * 7, color: color(255, 215, 0, alpha) }); // Gold
        }
        // Phase 7b: Territorial trait indicator (use angleStep * 1.5 to avoid conflicts)
        if (this.binaryTraits.territorial) {
            indicators.push({ angle: angleStep * 1.5, color: color(200, 100, 0, alpha) }); // Dark orange
        }
        
        // Draw each indicator dot
        noStroke();
        for (let indicator of indicators) {
            let x = cos(indicator.angle) * radius;
            let y = sin(indicator.angle) * radius;
            fill(indicator.color);
            // Phase 7d: Make poisonous indicator slightly larger (4px) for better visibility
            let dotSize = (indicator.angle === angleStep * 6 && this.binaryTraits.poisonous) ? 4 : 3;
            ellipse(x, y, dotSize, dotSize);
        }
    }
}

/**
 * Get ancestor chain for a mee-mop (parent, grandparent, etc.)
 * Returns array of ancestor snapshots from genealogyHistory, ordered from parent to oldest ancestor
 * @param {number} meemopId - ID of the mee-mop to trace ancestry for
 * @returns {Array} Array of ancestor trait snapshots, ordered [parent, grandparent, ...]
 */
function getAncestorChain(meemopId) {
    let ancestors = [];
    
    // Check if genealogyHistory is available (from genealogy.js)
    if (typeof genealogyHistory === 'undefined' || !genealogyHistory || genealogyHistory.length === 0) {
        return ancestors; // No genealogy data available
    }
    
    // Find the mee-mop in the most recent snapshot
    let currentId = meemopId;
    let foundInCurrentCycle = false;
    
    // Search backwards through genealogy history
    for (let cycleIdx = genealogyHistory.length - 1; cycleIdx >= 0; cycleIdx--) {
        let snapshot = genealogyHistory[cycleIdx];
        let meemop = snapshot.meemops.find(m => m.id === currentId);
        
        if (meemop && meemop.parentId !== null) {
            // Find parent in previous cycles
            let parentId = meemop.parentId;
            
            // Search backwards to find when parent was born/alive
            for (let prevCycleIdx = cycleIdx - 1; prevCycleIdx >= 0; prevCycleIdx--) {
                let prevSnapshot = genealogyHistory[prevCycleIdx];
                let parent = prevSnapshot.meemops.find(m => m.id === parentId);
                
                if (parent) {
                    ancestors.push(parent);
                    currentId = parentId;
                    foundInCurrentCycle = true;
                    break; // Found parent, continue searching for grandparent
                }
            }
            
            // If we didn't find parent in previous cycles, stop searching
            if (!foundInCurrentCycle) {
                break;
            }
            foundInCurrentCycle = false;
        } else {
            // No parent found, stop searching
            break;
        }
    }
    
    return ancestors;
}

/**
 * Check if an ancestor has a specific trait value
 * @param {Object} ancestor - Ancestor snapshot from genealogyHistory
 * @param {string} traitName - Name of the trait to check
 * @param {*} traitValue - Value to check for (must match exactly)
 * @returns {boolean} True if ancestor has the same trait value
 */
function ancestorHasTrait(ancestor, traitName, traitValue) {
    if (!ancestor) return false;
    
    // Check if it's a spectrum trait
    if (ancestor.traits && ancestor.traits.hasOwnProperty(traitName)) {
        return ancestor.traits[traitName] === traitValue;
    }
    
    // Check if it's a binary trait
    if (ancestor.binaryTraits && ancestor.binaryTraits.hasOwnProperty(traitName)) {
        return ancestor.binaryTraits[traitName] === traitValue;
    }
    
    return false;
}

/**
 * Calculate stay factor for a trait based on ancestral lineage
 * @param {string} traitName - Name of the trait
 * @param {*} traitValue - Current value of the trait
 * @param {number} parentId - ID of the parent mee-mop
 * @returns {number} Stay factor (higher = less likely to mutate)
 */
function calculateStayFactor(traitName, traitValue, parentId) {
    // Start with base stay factor
    let factor = BASE_STAY_FACTORS[traitName] || 1;
    
    // Get ancestor chain
    let ancestors = getAncestorChain(parentId);
    
    // Add bonuses based on ancestors having the same trait value
    ancestors.forEach((ancestor, depth) => {
        if (ancestorHasTrait(ancestor, traitName, traitValue)) {
            if (depth === 0) {
                // Parent: +2
                factor += 2;
            } else {
                // Grandparent and beyond: +1 each
                factor += 1;
            }
        }
    });
    
    return factor;
}

/**
 * Apply mutations to inherited traits
 * @param {Object} inheritedTraits - Traits object to mutate
 * @param {number} parentId - ID of the parent mee-mop
 * @param {number} mutationCount - Number of traits to mutate
 * @returns {Object} Mutated traits object
 */
function applyMutations(inheritedTraits, parentId, mutationCount) {
    // Create a copy to avoid mutating the original
    let mutatedTraits = {
        ...inheritedTraits
    };
    
    // Build list of all traits with their current values and stay factors
    // Only include implemented traits
    let traitList = [];
    
    // Spectrum traits - only include implemented ones
    for (let traitName of IMPLEMENTED_SPECTRUM_TRAITS) {
        if (mutatedTraits.hasOwnProperty(traitName)) {
            let traitValue = mutatedTraits[traitName];
            let stayFactor = calculateStayFactor(traitName, traitValue, parentId);
            traitList.push({
                name: traitName,
                value: traitValue,
                stayFactor: stayFactor,
                type: 'spectrum'
            });
        }
    }
    
    // Binary traits - only include implemented ones
    for (let traitName of IMPLEMENTED_BINARY_TRAITS) {
        if (mutatedTraits.hasOwnProperty(traitName)) {
            let traitValue = mutatedTraits[traitName];
            let stayFactor = calculateStayFactor(traitName, traitValue, parentId);
            traitList.push({
                name: traitName,
                value: traitValue,
                stayFactor: stayFactor,
                type: 'binary'
            });
        }
    }
    
    // Calculate inverse weights (lower stay factor = higher weight = more likely to mutate)
    let weights = traitList.map(t => 1 / t.stayFactor);
    let totalWeight = weights.reduce((sum, w) => sum + w, 0);
    
    // Select traits to mutate using weighted random selection
    let traitsToMutate = [];
    let availableTraits = [...traitList];
    let availableWeights = [...weights];
    
    for (let i = 0; i < mutationCount && availableTraits.length > 0; i++) {
        // Generate random value between 0 and totalWeight
        let randomValue = randomFloat(0, totalWeight);
        
        // Find which trait this corresponds to
        let cumulativeWeight = 0;
        let selectedIndex = 0;
        
        for (let j = 0; j < availableWeights.length; j++) {
            cumulativeWeight += availableWeights[j];
            if (randomValue <= cumulativeWeight) {
                selectedIndex = j;
                break;
            }
        }
        
        // Add selected trait to mutation list
        let selectedTrait = availableTraits[selectedIndex];
        traitsToMutate.push(selectedTrait);
        
        // Remove from available pool
        totalWeight -= availableWeights[selectedIndex];
        availableTraits.splice(selectedIndex, 1);
        availableWeights.splice(selectedIndex, 1);
    }
    
    // Mutate selected traits
    for (let trait of traitsToMutate) {
        if (trait.type === 'spectrum') {
            // Spectrum traits: can only change by 1 step per mutation
            // -1 can only mutate to 0
            // 0 can mutate to either -1 or +1
            // +1 can only mutate to 0
            let possibleValues = [];
            if (trait.value === -1) {
                // Can only go to 0
                possibleValues = [0];
            } else if (trait.value === 0) {
                // Can go to either -1 or +1
                possibleValues = [-1, 1];
            } else if (trait.value === 1) {
                // Can only go to 0
                possibleValues = [0];
            } else {
                // Fallback (shouldn't happen, but handle edge cases)
                possibleValues = [-1, 0, 1].filter(v => v !== trait.value);
            }
            mutatedTraits[trait.name] = possibleValues[randomInt(0, possibleValues.length - 1)];
        } else {
            // Binary traits: toggle to opposite value
            mutatedTraits[trait.name] = !trait.value;
        }
    }
    
    // Enforce rule: Herbivores (diet: -1) cannot be cannibalistic
    // Check if diet mutated to -1 while cannibalism is true, or cannibalism mutated to true while diet is -1
    if (mutatedTraits.diet === -1 && mutatedTraits.cannibalism === true) {
        mutatedTraits.cannibalism = false;
    }
    
    return mutatedTraits;
}

/**
 * Spawn mee-mops at burrows (legacy function, kept for compatibility)
 */
function spawnMeemops(count) {
    spawnMeemopsRandomly(count);
}

/**
 * Spawn mee-mops randomly at burrows
 */
function spawnMeemopsRandomly(count) {
    // Get list of available (unoccupied) burrows
    let availableBurrows = [];
    for (let burrow of burrows) {
        if (!isOccupied(burrow.x, burrow.y)) {
            availableBurrows.push(burrow);
        }
    }
    
    // Shuffle available burrows
    for (let i = availableBurrows.length - 1; i > 0; i--) {
        let j = randomInt(0, i);
        [availableBurrows[i], availableBurrows[j]] = [availableBurrows[j], availableBurrows[i]];
    }
    
    // Spawn mee-mops at available burrows
    let spawned = 0;
    for (let i = 0; i < count && i < availableBurrows.length; i++) {
        let burrow = availableBurrows[i];
        let meemop = new Meemop(burrow.x, burrow.y, burrow.x, burrow.y);
        meemops.push(meemop);
        spawned++;
    }
}

/**
 * Clear all mee-mops
 */
function clearMeemops() {
    // Clear occupancy grid
    clearOccupancyGrid();
    meemops = [];
    // Reset ID counter when clearing all mee-mops
    nextMeemopId = 1;
}

/**
 * Count living mee-mops
 */
function countMeemops() {
    return meemops.filter(m => !m.isDead && !m.isDying).length;
}

/**
 * Draw all mee-mops
 */
function drawMeemops() {
    for (let meemop of meemops) {
        meemop.draw();
    }
}


