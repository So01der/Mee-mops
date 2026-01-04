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
        // Position
        this.x = x;
        this.y = y;
        
        // Home burrow position
        this.homeX = homeX;
        this.homeY = homeY;
        
        // State
        this.food = 0;              // Food currently carrying
        this.isReturning = false;   // Heading back to burrow?
        this.isHome = true;         // Currently at home?
        this.isDead = false;        // Is this mee-mop dead?
        
        // Traits (for future expansion)
        this.traits = {
            speed: traits.speed || 1,           // How many tiles per turn
            greed: traits.greed || 1,           // Multiplier for food needed
            carnivore: traits.carnivore || false,
            // More traits can be added later!
        };
        
        // Visual properties
        this.color = this.generateColor();
        this.eyeOffset = random(-1, 1);     // Slight variation
        this.bobOffset = random(0, TWO_PI); // Animation offset
    }
    
    /**
     * Generate a color for this mee-mop based on traits
     */
    generateColor() {
        // Base colors - cute pastel creatures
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
     */
    takeTurn() {
        if (this.isDead) return;
        
        // If at home and have enough food, stay home
        if (this.isHome && this.food >= FOOD_NEEDED) {
            return;
        }
        
        // Leave home to find food
        if (this.isHome) {
            this.isHome = false;
        }
        
        // Check if should return home
        let foodGoal = FOOD_NEEDED * this.traits.greed;
        if (this.food >= foodGoal) {
            this.isReturning = true;
        }
        
        // Move
        if (this.isReturning) {
            this.moveTowardsHome();
        } else {
            this.searchForFood();
        }
        
        // Check for food at current position
        this.checkForFood();
        
        // Check if arrived home
        if (this.x === this.homeX && this.y === this.homeY) {
            this.isHome = true;
            this.isReturning = false;
        }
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
            
            let dx = this.homeX - this.x;
            let dy = this.homeY - this.y;
            
            // Move one step towards home
            if (abs(dx) > abs(dy)) {
                this.x += dx > 0 ? 1 : -1;
            } else if (dy !== 0) {
                this.y += dy > 0 ? 1 : -1;
            } else if (dx !== 0) {
                this.x += dx > 0 ? 1 : -1;
            }
            
            // Keep within bounds
            this.x = constrain(this.x, 0, GRID_SIZE - 1);
            this.y = constrain(this.y, 0, GRID_SIZE - 1);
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
                // Move towards food
                let dx = nearest.x - this.x;
                let dy = nearest.y - this.y;
                
                if (abs(dx) > abs(dy)) {
                    this.x += dx > 0 ? 1 : -1;
                } else if (dy !== 0) {
                    this.y += dy > 0 ? 1 : -1;
                } else if (dx !== 0) {
                    this.x += dx > 0 ? 1 : -1;
                }
            } else {
                // Wander randomly
                this.wander();
            }
            
            // Keep within bounds
            this.x = constrain(this.x, 0, GRID_SIZE - 1);
            this.y = constrain(this.y, 0, GRID_SIZE - 1);
        }
    }
    
    /**
     * Find the nearest food item
     */
    findNearestFood() {
        let nearest = null;
        let nearestDist = Infinity;
        
        for (let food of foodPositions) {
            // Skip meat if not carnivore (for future)
            if (food.isMeat && !this.traits.carnivore) continue;
            
            let d = abs(food.x - this.x) + abs(food.y - this.y); // Manhattan distance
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
        
        let dir = random(directions);
        let newX = this.x + dir.dx;
        let newY = this.y + dir.dy;
        
        if (isWalkable(newX, newY)) {
            this.x = newX;
            this.y = newY;
        }
    }
    
    /**
     * Check if there's food at current position and eat it
     */
    checkForFood() {
        let tile = getTile(this.x, this.y);
        
        if (tile === TILE_FOOD) {
            this.food++;
            removeFood(this.x, this.y);
        } else if (tile === TILE_MEAT && this.traits.carnivore) {
            this.food++;
            removeFood(this.x, this.y);
        }
    }
    
    /**
     * End of cycle - check survival and reproduction
     * Returns array of offspring (or empty array)
     */
    endCycle() {
        let offspring = [];
        
        // If not home, die
        if (!this.isHome) {
            this.die();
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
                let child = new Meemop(this.homeX, this.homeY, this.homeX, this.homeY, {
                    ...this.traits  // Copy traits (for now)
                });
                offspring.push(child);
            }
            this.food = 0;  // All food used for reproduction
        } else {
            // Normal case: need FOOD_NEEDED for survival
            if (this.food < FOOD_NEEDED) {
                this.die();
                return offspring;
            }
            
            // Consume food for survival
            this.food -= FOOD_NEEDED;
            
            // Handle reproduction
            if (shouldReproduce) {
                // Create offspring
                for (let i = 0; i < numOffspring; i++) {
                    let child = new Meemop(this.homeX, this.homeY, this.homeX, this.homeY, {
                        ...this.traits  // Copy traits (for now)
                    });
                    offspring.push(child);
                }
                // Consume food used for reproduction (1 food per offspring)
                this.food -= numOffspring;
            }
        }
        
        // Reset for new cycle
        this.isReturning = false;
        
        return offspring;
    }
    
    /**
     * This mee-mop dies
     */
    die() {
        this.isDead = true;
        // Leave meat behind (if not at home)
        if (!this.isHome) {
            placeMeat(this.x, this.y);
        }
    }
    
    /**
     * Draw this mee-mop
     */
    draw() {
        if (this.isDead) return;
        
        let screenX = this.x * CELL_SIZE + CELL_SIZE / 2;
        let screenY = this.y * CELL_SIZE + CELL_SIZE / 2;
        
        // Bobbing animation
        let bob = sin(frameCount * 0.1 + this.bobOffset) * 2;
        screenY += bob;
        
        // Body
        fill(this.color);
        noStroke();
        ellipse(screenX, screenY, CELL_SIZE * 0.7, CELL_SIZE * 0.6);
        
        // Eyes
        fill(255);
        let eyeY = screenY - 2;
        ellipse(screenX - 4, eyeY, 8, 8);
        ellipse(screenX + 4, eyeY, 8, 8);
        
        // Pupils (look towards movement direction or food)
        fill(30);
        let pupilOffsetX = 0;
        let pupilOffsetY = 0;
        
        if (this.isReturning) {
            pupilOffsetX = (this.homeX - this.x) > 0 ? 1 : -1;
            pupilOffsetY = (this.homeY - this.y) > 0 ? 1 : -1;
        }
        
        ellipse(screenX - 4 + pupilOffsetX, eyeY + pupilOffsetY, 4, 4);
        ellipse(screenX + 4 + pupilOffsetX, eyeY + pupilOffsetY, 4, 4);
        
        // Happy or worried expression
        if (this.food >= FOOD_NEEDED || this.isHome) {
            // Happy smile
            noFill();
            stroke(80);
            strokeWeight(1.5);
            arc(screenX, screenY + 3, 8, 6, 0, PI);
        } else {
            // Worried
            noFill();
            stroke(80);
            strokeWeight(1.5);
            arc(screenX, screenY + 6, 6, 4, PI, TWO_PI);
        }
        
        // Food indicator (small dots)
        if (this.food > 0) {
            fill(COLOR_FOOD);
            noStroke();
            for (let i = 0; i < min(this.food, 3); i++) {
                ellipse(screenX - 6 + i * 6, screenY + CELL_SIZE * 0.35, 5, 5);
            }
        }
    }
}

/**
 * Spawn mee-mops at burrows
 */
function spawnMeemops(count) {
    for (let i = 0; i < count && i < burrows.length; i++) {
        let burrow = burrows[i];
        let meemop = new Meemop(burrow.x, burrow.y, burrow.x, burrow.y);
        meemops.push(meemop);
    }
}

/**
 * Clear all mee-mops
 */
function clearMeemops() {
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


