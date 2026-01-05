// meemop.js - The Mee-mop creature class

// List of all mee-mops in the simulation
let meemops = [];

// Mee-mop configuration
const FOOD_NEEDED = 1;           // Food needed to survive a cycle
const FOOD_TO_REPRODUCE = 2;     // Food needed to reproduce

/**
 * Mee-mop class - represents a single creature
 */
class Meemop {
    constructor(x, y, homeX, homeY, traits = {}) {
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
        this.isReturning = false;   // Heading back to burrow?
        this.isHome = true;         // Currently at home?
        this.isDead = false;        // Is this mee-mop dead?
        this.stayingHomeThisCycle = false;  // Stay home for entire cycle if has extra food
        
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
            diet: traits.diet !== undefined ? traits.diet : 0,           // -1=herbivore, 0=omnivore, +1=carnivore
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
            carnivorous: traits.carnivorous || false,
            judo: traits.judo || false,
            antiVirus: traits.antiVirus || false
        };
        
        // Backward compatibility: map old trait format to new format
        // Old format: speed: 1 (unused), greed: 1 (1x multiplier = normal), carnivore: false
        // New format: speed: 0 (normal), greed: 0 (normal), diet: +1 if carnivore
        // Note: Old speed trait wasn't actually used, so we keep it as 0 (normal)
        
        // Map old greed format: greed=1 (1x multiplier) → greed=0 (normal), greed>1 → greed=1 (greedy)
        if (traits.greed !== undefined) {
            if (traits.greed === 1) {
                // Old default (1x multiplier) maps to normal (0)
                this.traits.greed = 0;
            } else if (traits.greed > 1) {
                // Old multiplier > 1 maps to greedy (+1)
                this.traits.greed = 1;
            }
            // If traits.greed < 1, keep as-is (might be -1 for kind, or 0 for normal)
        }
        
        // Map old carnivore boolean to diet trait
        if (traits.carnivore === true) {
            // Old carnivore: true → diet: +1 (carnivore)
            this.traits.diet = 1;
        }
        
        // Visual properties
        this.color = this.generateColor();
        this.eyeOffset = random(-1, 1);     // Slight variation
        this.bobOffset = random(0, TWO_PI); // Animation offset
        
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
        return random(colors);
    }
    
    /**
     * Take a turn - move and interact with the world
     * @param {number} currentTurn - Current turn number in the cycle (1-5)
     * @param {boolean} recordOnly - If true, record movements but don't animate (for deferred animation)
     */
    takeTurn(currentTurn = 1, recordOnly = false) {
        if (this.isDead || this.isDying) return;
        
        // Store recordOnly flag for this turn (used by movement functions)
        this._recordOnly = recordOnly;
        this.pendingAnimation = null;
        
        // If staying home this cycle (has extra food), stay home for entire cycle
        if (this.stayingHomeThisCycle && this.isHome) {
            this._recordOnly = false;
            return;
        }
        
        // If at home and have enough food, stay home
        if (this.isHome && this.food >= FOOD_NEEDED) {
            this._recordOnly = false;
            return;
        }
        
        // Leave home to find food (clear stayingHomeThisCycle flag when leaving)
        if (this.isHome) {
            this.isHome = false;
            this.stayingHomeThisCycle = false;
        }
        
        // Check if should return home
        // Greed trait affects food goal: -1 (kind) = 0.8x, 0 (normal) = 1x, +1 (greedy) = 2x
        let greedMultiplier = 1.0;
        if (this.traits.greed === -1) {
            greedMultiplier = 0.8;  // Kind/generous
        } else if (this.traits.greed === 1) {
            greedMultiplier = 2.0;  // Greedy
        }
        let foodGoal = FOOD_NEEDED * greedMultiplier;
        
        // On turns 1 and 2, continue gathering food even if we have enough (to get surplus)
        const shouldGatherSurplus = (currentTurn === 1 || currentTurn === 2);
        if (this.food >= foodGoal && !shouldGatherSurplus) {
            this.isReturning = true;
        }
        
        // Move
        if (this.isReturning) {
            this.moveTowardsHome();
        } else {
            this.searchForFood();
        }
        
        // Check for food at current position ONLY
        this.checkForFood();
        
        // Check if arrived home
        if (this.x === this.homeX && this.y === this.homeY) {
            this.isHome = true;
            this.isReturning = false;
            // If they have extra food when returning home, stay home for rest of cycle
            if (this.food > FOOD_NEEDED) {
                this.stayingHomeThisCycle = true;
            }
        }
        
        // Clear recordOnly flag
        this._recordOnly = false;
    }
    
    /**
     * Move towards home burrow
     */
    moveTowardsHome() {
        // Move 2 steps towards home
        for (let step = 0; step < 2; step++) {
            // Check if already at home
            if (this.x === this.homeX && this.y === this.homeY) {
                break;
            }
            
            this.tryMoveTowards(this.homeX, this.homeY);
        }
    }
    
    /**
     * Search for food - move towards nearest food or wander
     */
    searchForFood() {
        // Move 2 steps
        for (let step = 0; step < 2; step++) {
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
     * Find the nearest food item (within 5 spaces)
     */
    findNearestFood() {
        let nearest = null;
        let nearestDist = Infinity;
        const MAX_DETECTION_RANGE = 5; // Only detect food up to 5 spaces away
        
        for (let food of foodPositions) {
            // Skip animating food (already being collected)
            if (food.animating) continue;
            
            // Skip pending food (already claimed by another mee-mop)
            if (food.pendingCollection) continue;
            
            // Skip meat if herbivore (diet -1), skip plants if carnivore (diet +1)
            if (food.isMeat && this.traits.diet === -1) continue;  // Herbivore can't eat meat
            if (!food.isMeat && this.traits.diet === 1) continue;  // Carnivore can't eat plants
            
            let d = abs(food.x - this.x) + abs(food.y - this.y); // Manhattan distance
            
            // Only consider food within detection range
            if (d > MAX_DETECTION_RANGE) continue;
            
            if (d < nearestDist) {
                nearestDist = d;
                nearest = food;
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
            let j = floor(random(i + 1));
            [directions[i], directions[j]] = [directions[j], directions[i]];
        }
        
        // Try each direction until we find an unoccupied one
        for (let dir of directions) {
            let newX = this.x + dir.dx;
            let newY = this.y + dir.dy;
            
            if (isWalkable(newX, newY) && !isOccupied(newX, newY)) {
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
        // If all directions blocked, stay in place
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
            if (!isOccupied(preferredX, this.y)) {
                newX = preferredX;
            } else {
                // Try alternatives: prioritize left, then up
                let moved = this.tryAlternativeMove(preferredX, this.y);
                if (!moved) return; // Stay in place if all blocked
                return;
            }
        } else if (dy !== 0) {
            // Prefer vertical movement
            if (!isOccupied(this.x, preferredY)) {
                newY = preferredY;
            } else {
                // Try alternatives: prioritize left, then up
                let moved = this.tryAlternativeMove(this.x, preferredY);
                if (!moved) return; // Stay in place if all blocked
                return;
            }
        } else if (dx !== 0) {
            // Only horizontal option
            if (!isOccupied(preferredX, this.y)) {
                newX = preferredX;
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
        
        // Update position if valid
        if (newX !== this.x || newY !== this.y) {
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
            if (isWalkable(alt.x, alt.y) && !isOccupied(alt.x, alt.y)) {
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
            removeFood(this.x, this.y, this);
        }
    }
    
    /**
     * End of cycle - check survival and reproduction
     * @param {number} currentCycle - Current cycle number
     * @param {number} currentTurn - Current turn number
     * Returns array of offspring (or empty array)
     */
    endCycle(currentCycle, currentTurn) {
        let offspring = [];
        
        // If not home, die
        if (!this.isHome) {
            this.die(currentCycle, currentTurn);
            return offspring;
        }
        
        // Determine reproduction based on TOTAL food (before survival consumption)
        // This allows mee-mops with exactly 1 food to reproduce
        let shouldReproduce = false;
        let numOffspring = 0;
        
        if (this.food === 1) {
            // 1 food total: 25% chance of reproducing
            if (Math.random() < 0.25) {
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
        
        // If reproducing with only 1 food, they use that food for reproduction
        // Otherwise, they need FOOD_NEEDED for survival
        if (this.food === 1 && shouldReproduce) {
            // Special case: 1 food used for reproduction, survival is waived
            // Create offspring
            for (let i = 0; i < numOffspring; i++) {
                let spawnBurrow = findNearestAvailableBurrow(this.homeX, this.homeY);
                if (spawnBurrow) {
                    // Inherit traits from parent (both spectrum and binary)
                    let inheritedTraits = {
                        ...this.traits,        // Spectrum traits
                        ...this.binaryTraits   // Binary traits
                    };
                    let child = new Meemop(spawnBurrow.x, spawnBurrow.y, spawnBurrow.x, spawnBurrow.y, inheritedTraits);
                    offspring.push(child);
                }
            }
            this.food = 0;  // All food used for reproduction
        } else {
            // Normal case: need FOOD_NEEDED for survival
            if (this.food < FOOD_NEEDED) {
                this.die(currentCycle, currentTurn);
                return offspring;
            }
            
            // Consume food for survival
            this.food -= FOOD_NEEDED;
            
            // Handle reproduction
            if (shouldReproduce) {
                // Create offspring
                for (let i = 0; i < numOffspring; i++) {
                    let spawnBurrow = findNearestAvailableBurrow(this.homeX, this.homeY);
                    if (spawnBurrow) {
                        let child = new Meemop(spawnBurrow.x, spawnBurrow.y, spawnBurrow.x, spawnBurrow.y, {
                            ...this.traits  // Copy traits (for now)
                        });
                        offspring.push(child);
                    }
                }
                // Consume food used for reproduction (1 food per offspring)
                this.food -= numOffspring;
            }
        }
        
        // Reset for new cycle
        this.isReturning = false;
        
        // If mee-mop has leftover food after consumption (more than FOOD_NEEDED), they stay home next cycle
        if (this.food > FOOD_NEEDED) {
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
     */
    die(currentCycle, currentTurn) {
        // Start death animation instead of immediately marking as dead
        this.isDying = true;
        this.deathAnimProgress = 0;
        // Clear occupancy immediately (so other mee-mops can move here)
        clearOccupied(this.x, this.y);
        // Leave meat behind (if not at home) - but mark it as pending until animation completes
        if (!this.isHome) {
            placeMeat(this.x, this.y, currentCycle, currentTurn);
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
        
        // Bobbing animation (only if not dying)
        let bob = 0;
        if (!this.isDying) {
            bob = sin(frameCount * 0.1 + this.bobOffset) * 2;
        }
        screenY += bob;
        
        // Apply transformations
        push();
        translate(screenX, screenY);
        rotate(deathRotation);
        scale(finalScale);
        
        // Body with alpha
        colorMode(RGB, 255);
        fill(red(this.color), green(this.color), blue(this.color), finalAlpha);
        noStroke();
        ellipse(0, 0, CELL_SIZE * 0.7, CELL_SIZE * 0.6);
        
        // Eyes (only if not dying or if early in death animation)
        if (!this.isDying || this.deathAnimProgress < this.deathAnimDuration * 0.5) {
            fill(255, 255, 255, finalAlpha);
            let eyeY = -2;
            ellipse(-4, eyeY, 8, 8);
            ellipse(4, eyeY, 8, 8);
            
            // Pupils (look towards movement direction or food)
            fill(30, 30, 30, finalAlpha);
            let pupilOffsetX = 0;
            let pupilOffsetY = 0;
            
            if (this.isReturning) {
                pupilOffsetX = (this.homeX - this.x) > 0 ? 1 : -1;
                pupilOffsetY = (this.homeY - this.y) > 0 ? 1 : -1;
            }
            
            ellipse(-4 + pupilOffsetX, eyeY + pupilOffsetY, 4, 4);
            ellipse(4 + pupilOffsetX, eyeY + pupilOffsetY, 4, 4);
            
            // Happy or worried expression
            if (this.food >= FOOD_NEEDED || this.isHome) {
                // Happy smile
                noFill();
                stroke(80, 80, 80, finalAlpha);
                strokeWeight(1.5);
                arc(0, 3, 8, 6, 0, PI);
            } else {
                // Worried
                noFill();
                stroke(80, 80, 80, finalAlpha);
                strokeWeight(1.5);
                arc(0, 6, 6, 4, PI, TWO_PI);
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
        }
        
        pop();
    }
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
        let j = floor(random(i + 1));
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
}

/**
 * Count living mee-mops
 */
function countMeemops() {
    return meemops.filter(m => !m.isDead).length;
}

/**
 * Draw all mee-mops
 */
function drawMeemops() {
    for (let meemop of meemops) {
        meemop.draw();
    }
}


