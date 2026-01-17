// grid.js - Manages the game grid, tiles, burrows, and food

// Grid configuration
let GRID_SIZE = 16;        // 16x16 grid (configurable)
const CELL_SIZE = 28;        // Each cell is 28 pixels
let CANVAS_SIZE = GRID_SIZE * CELL_SIZE;

// Tile types
const TILE_EMPTY = 0;
const TILE_BURROW = 1;
const TILE_FOOD = 2;
const TILE_MEAT = 3;
const TILE_BLOCKED_BURROW = 4;  // Corner burrows that are blocked off
const TILE_ROCK = 5;  // Rock tiles (blocked, editor-only)

// Colors (will be set up in setup())
let COLOR_EMPTY;
let COLOR_EMPTY_ALT;
let COLOR_BURROW;
let COLOR_FOOD;
let COLOR_MEAT;
let COLOR_ROCK;

// The grid is a 2D array of tiles
let grid = [];

// List of all burrow positions (for spawning mee-mops)
let burrows = [];

// List of all food positions
let foodPositions = [];

// Food animation settings
const FOOD_ANIMATION_DURATION = 15; // Frames for food to disappear

// Occupancy grid - tracks which mee-mops are at which positions
// occupancyGrid[y][x] = mee-mop reference or null
let occupancyGrid = [];

// Phase 6: Blood marks from combat - cleared at cycle end
let bloodMarks = [];  // Array of {x, y} positions where battles occurred

/**
 * Initialize the grid with empty tiles and burrows on edges
 * @param {number} initialFood - Amount of food to spawn initially (optional)
 */
function initGrid(initialFood = 20) {
    grid = [];
    burrows = [];
    foodPositions = [];
    
    // Create empty grid
    for (let x = 0; x < GRID_SIZE; x++) {
        grid[x] = [];
        for (let y = 0; y < GRID_SIZE; y++) {
            grid[x][y] = TILE_EMPTY;
        }
    }
    
    // Initialize occupancy grid
    clearOccupancyGrid();
    
    // Place burrows on all edge squares
    // Top and bottom edges
    for (let x = 0; x < GRID_SIZE; x++) {
        // Check if this is a corner - corners are blocked
        if (x === 0 || x === GRID_SIZE - 1) {
            // Corner position - make it a blocked burrow
            setBlockedBurrow(x, 0);                    // Top corners
            setBlockedBurrow(x, GRID_SIZE - 1);        // Bottom corners
        } else {
            // Regular edge position - normal burrow
            setBurrow(x, 0);                    // Top edge
            setBurrow(x, GRID_SIZE - 1);        // Bottom edge
        }
    }
    
    // Left and right edges (skip corners, already handled above)
    for (let y = 1; y < GRID_SIZE - 1; y++) {
        setBurrow(0, y);                    // Left edge
        setBurrow(GRID_SIZE - 1, y);        // Right edge
    }
    
    // Spawn initial food
    spawnFood(initialFood);
}

/**
 * Place a burrow at the given position
 */
function setBurrow(x, y) {
    grid[x][y] = TILE_BURROW;
    // Only add to burrows array if not already present (avoid duplicates for corners)
    if (!burrows.some(b => b.x === x && b.y === y)) {
        burrows.push({ x: x, y: y });
    }
}

/**
 * Place a blocked burrow at the given position (corner burrows)
 */
function setBlockedBurrow(x, y) {
    grid[x][y] = TILE_BLOCKED_BURROW;
    // Do NOT add to burrows array - mee-mops can't use these
}

/**
 * Spawn a number of food items randomly on empty tiles
 */
function spawnFood(count) {
    let placed = 0;
    let attempts = 0;
    const maxAttempts = count * 10;
    
    while (placed < count && attempts < maxAttempts) {
        // Random position away from edges
        let x = randomInt(2, GRID_SIZE - 2);
        let y = randomInt(2, GRID_SIZE - 2);
        
        // Only place on empty tiles
        if (grid[x][y] === TILE_EMPTY) {
            grid[x][y] = TILE_FOOD;
            foodPositions.push({ x: x, y: y });
            placed++;
        }
        attempts++;
    }
}

/**
 * Remove food from a position (when eaten)
 * Marks food as pending collection - animation starts when mee-mop reaches it
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 * @param {Object} collector - The mee-mop that collected this food
 */
function removeFood(x, y, collector = null) {
    if (grid[x][y] === TILE_FOOD || grid[x][y] === TILE_MEAT) {
        // Clear tile immediately (so logic knows food is gone)
        grid[x][y] = TILE_EMPTY;
        
        // Find the food in foodPositions and mark it as pending collection
        let food = foodPositions.find(f => f.x === x && f.y === y);
        if (food && !food.animating && !food.pendingCollection) {
            food.pendingCollection = true;
            food.collector = collector; // Store reference to mee-mop collecting it
        }
    }
}

/**
 * Place meat at a position (when a mee-mop dies)
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 * @param {number} cyclePlaced - Cycle number when meat was placed
 * @param {number} turnPlaced - Turn number when meat was placed
 * @param {boolean} isPoisonous - Whether the meat is poisonous (Phase 7d)
 */
function placeMeat(x, y, cyclePlaced, turnPlaced, isPoisonous = false) {
    if (grid[x][y] === TILE_EMPTY) {
        grid[x][y] = TILE_MEAT;
        foodPositions.push({ x: x, y: y, isMeat: true, isPoisonous: isPoisonous, cyclePlaced: cyclePlaced, turnPlaced: turnPlaced });
    }
}

/**
 * Decompose meat that is older than 2 cycles
 * @param {number} currentCycle - Current cycle number
 * @param {number} currentTurn - Current turn number
 */
function decomposeMeat(currentCycle, currentTurn) {
    // Find and remove meat that is older than 2 cycles
    for (let i = foodPositions.length - 1; i >= 0; i--) {
        let food = foodPositions[i];
        if (food.isMeat && food.cyclePlaced !== undefined) {
            // Skip meat that is being animated (eaten) - let the animation system handle removal
            if (food.pendingCollection || food.animating) {
                continue;
            }
            
            // Meat decomposes after 2 cycles
            // If placed during cycle N, it's available during cycles N+1 and N+2, decomposes at start of cycle N+3
            // Use > instead of >= to ensure meat placed during cycle N doesn't decompose until after cycle N+2 completes
            if (currentCycle > food.cyclePlaced + 2) {
                // Only clear the grid if it's still TILE_MEAT at this position
                // (prevents accidentally clearing food that was spawned at the same location)
                if (grid[food.x][food.y] === TILE_MEAT) {
                    grid[food.x][food.y] = TILE_EMPTY;
                }
                foodPositions.splice(i, 1);
            }
        }
    }
}

/**
 * Check if a position is valid (within bounds)
 */
function isValidPosition(x, y) {
    return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
}

/**
 * Check if a position is walkable (not blocked)
 */
function isWalkable(x, y) {
    if (!isValidPosition(x, y)) return false;
    // Blocked burrows and rocks are not walkable
    if (grid[x][y] === TILE_BLOCKED_BURROW) return false;
    if (grid[x][y] === TILE_ROCK) return false;
    return true;
}

/**
 * Get tile type at position
 */
function getTile(x, y) {
    if (!isValidPosition(x, y)) return -1;
    return grid[x][y];
}

/**
 * Draw the entire grid
 */
function drawGrid() {
    // Draw each cell
    for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
            let tile = grid[x][y];
            let screenX = x * CELL_SIZE;
            let screenY = y * CELL_SIZE;
            
            // Checkerboard pattern for empty tiles
            if (tile === TILE_EMPTY) {
                if ((x + y) % 2 === 0) {
                    fill(COLOR_EMPTY);
                } else {
                    fill(COLOR_EMPTY_ALT);
                }
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
            }
            // Burrow - just brown square
            else if (tile === TILE_BURROW) {
                fill(COLOR_BURROW);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
            }
            // Blocked burrow (corner) - black square
            else if (tile === TILE_BLOCKED_BURROW) {
                fill(0);  // Black
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
            }
            // Food (plant)
            else if (tile === TILE_FOOD) {
                // Background
                fill((x + y) % 2 === 0 ? COLOR_EMPTY : COLOR_EMPTY_ALT);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
                
                // Food item (little plant/berry)
                fill(COLOR_FOOD);
                let cx = screenX + CELL_SIZE/2;
                let cy = screenY + CELL_SIZE/2;
                
                // Draw a cute little plant
                stroke(60, 140, 60);
                strokeWeight(2);
                line(cx, cy + 6, cx, cy - 2);
                
                noStroke();
                fill(COLOR_FOOD);
                ellipse(cx - 4, cy - 4, 8, 8);
                ellipse(cx + 4, cy - 4, 8, 8);
                ellipse(cx, cy - 7, 8, 8);
            }
            // Meat
            else if (tile === TILE_MEAT) {
                // Background
                fill((x + y) % 2 === 0 ? COLOR_EMPTY : COLOR_EMPTY_ALT);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
                
                // Find the meat in foodPositions to check if it's poisonous
                let meatItem = foodPositions.find(f => f.x === x && f.y === y && f.isMeat);
                let isPoisonous = meatItem && meatItem.isPoisonous === true;
                
                // Meat item - apply purple tint if poisonous
                let meatColor = COLOR_MEAT;
                if (isPoisonous) {
                    // Phase 7d: Apply purple tint to poisonous meat
                    let r = red(COLOR_MEAT);
                    let g = green(COLOR_MEAT);
                    let b = blue(COLOR_MEAT);
                    // Blend with purple (150, 50, 150) - 60% purple, 40% base meat color
                    r = Math.round(r * 0.4 + 150 * 0.6);
                    g = Math.round(g * 0.4 + 50 * 0.6);
                    b = Math.round(b * 0.4 + 150 * 0.6);
                    meatColor = color(r, g, b);
                }
                
                fill(meatColor);
                let cx = screenX + CELL_SIZE/2;
                let cy = screenY + CELL_SIZE/2;
                ellipse(cx, cy, CELL_SIZE * 0.5, CELL_SIZE * 0.4);
                
                // Bone
                fill(240);
                ellipse(cx - 6, cy, 5, 5);
                ellipse(cx + 6, cy, 5, 5);
                rect(cx - 5, cy - 1.5, 10, 3);
            }
            // Rock - dark gray, blocked tile
            else if (tile === TILE_ROCK) {
                fill(COLOR_ROCK);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
            }
        }
    }
    
    // Draw pending food (waiting for mee-mop to reach it)
    drawPendingFood();
    
    // Draw animating food (being collected)
    drawAnimatingFood();
    
    // Phase 6: Draw blood marks from combat
    drawBloodMarks();
}

/**
 * Draw food items that are pending collection (waiting for mee-mop to reach them)
 */
function drawPendingFood() {
    for (let food of foodPositions) {
        if (food && food.pendingCollection && !food.animating) {
            let x = food.x;
            let y = food.y;
            let screenX = x * CELL_SIZE;
            let screenY = y * CELL_SIZE;
            let cx = screenX + CELL_SIZE/2;
            let cy = screenY + CELL_SIZE/2;
            
            // Draw based on food type (same as normal food)
            if (food.isMeat) {
                // Background
                fill((x + y) % 2 === 0 ? COLOR_EMPTY : COLOR_EMPTY_ALT);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
                
                // Phase 7d: Apply purple tint if meat is poisonous
                let meatColor = COLOR_MEAT;
                if (food.isPoisonous) {
                    let r = red(COLOR_MEAT);
                    let g = green(COLOR_MEAT);
                    let b = blue(COLOR_MEAT);
                    // Blend with purple (150, 50, 150) - 60% purple, 40% base meat color
                    r = Math.round(r * 0.4 + 150 * 0.6);
                    g = Math.round(g * 0.4 + 50 * 0.6);
                    b = Math.round(b * 0.4 + 150 * 0.6);
                    meatColor = color(r, g, b);
                }
                
                // Meat item
                fill(meatColor);
                ellipse(cx, cy, CELL_SIZE * 0.5, CELL_SIZE * 0.4);
                
                // Bone
                fill(240);
                ellipse(cx - 6, cy, 5, 5);
                ellipse(cx + 6, cy, 5, 5);
                rect(cx - 5, cy - 1.5, 10, 3);
            } else {
                // Background
                fill((x + y) % 2 === 0 ? COLOR_EMPTY : COLOR_EMPTY_ALT);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
                
                // Food item (little plant/berry)
                fill(COLOR_FOOD);
                
                // Draw a cute little plant
                stroke(60, 140, 60);
                strokeWeight(2);
                line(cx, cy + 6, cx, cy - 2);
                
                noStroke();
                fill(COLOR_FOOD);
                ellipse(cx - 4, cy - 4, 8, 8);
                ellipse(cx + 4, cy - 4, 8, 8);
                ellipse(cx, cy - 7, 8, 8);
            }
        }
    }
}

/**
 * Draw food items that are animating (disappearing)
 */
function drawAnimatingFood() {
    for (let food of foodPositions) {
        if (food && food.animating && food.animProgress !== undefined) {
            let x = food.x;
            let y = food.y;
            let screenX = x * CELL_SIZE;
            let screenY = y * CELL_SIZE;
            let cx = screenX + CELL_SIZE/2;
            let cy = screenY + CELL_SIZE/2;
            
            // Calculate animation progress (0 to 1)
            let t = food.animProgress / food.animDuration;
            let scaleFactor = 1 - t; // Shrink from 1 to 0
            let alpha = 255 * (1 - t); // Fade from 255 to 0
            
            // Draw based on food type
            push();
            colorMode(RGB, 255);
            
            if (food.isMeat) {
                // Meat with fade and shrink
                push();
                translate(cx, cy);
                scale(scaleFactor);
                
                // Phase 7d: Apply purple tint if meat is poisonous
                let meatR = 180;
                let meatG = 60;
                let meatB = 60;
                if (food.isPoisonous) {
                    // Blend with purple (150, 50, 150) - 60% purple, 40% base meat color
                    meatR = Math.round(meatR * 0.4 + 150 * 0.6);
                    meatG = Math.round(meatG * 0.4 + 50 * 0.6);
                    meatB = Math.round(meatB * 0.4 + 150 * 0.6);
                }
                
                // Meat color with alpha
                fill(meatR, meatG, meatB, alpha);
                ellipse(0, 0, CELL_SIZE * 0.5, CELL_SIZE * 0.4);
                
                // Bone
                fill(240, 240, 240, alpha);
                ellipse(-6, 0, 5, 5);
                ellipse(6, 0, 5, 5);
                rect(-5, -1.5, 10, 3);
                pop();
            } else {
                // Plant food with fade and shrink
                push();
                translate(cx, cy);
                scale(scaleFactor);
                
                // Stem
                stroke(60, 140, 60, alpha);
                strokeWeight(2);
                line(0, 6, 0, -2);
                
                // Leaves - food color with alpha
                noStroke();
                fill(124, 252, 0, alpha);
                ellipse(-4, -4, 8, 8);
                ellipse(4, -4, 8, 8);
                ellipse(0, -7, 8, 8);
                pop();
            }
            
            pop();
        }
    }
}

/**
 * Check if mee-mops have reached food they're collecting and start animations
 */
function checkFoodCollection() {
    for (let i = foodPositions.length - 1; i >= 0; i--) {
        let food = foodPositions[i];
        if (food && food.pendingCollection && !food.animating && food.collector) {
            // Check if collector mee-mop's display position matches food position
            let meemop = food.collector;
            
            // If collector died or is dying, remove the entry (grid is already clear)
            if (!meemop || meemop.isDead || meemop.isDying) {
                foodPositions.splice(i, 1);
                continue;
            }
            
            // Check if mee-mop's display position is close to food (within 0.5 tiles)
            let dx = abs(meemop.displayX - food.x);
            let dy = abs(meemop.displayY - food.y);
            
            if (dx < 0.5 && dy < 0.5) {
                // Mee-mop has reached the food! Start animation
                food.animating = true;
                food.animProgress = 0;
                food.animDuration = FOOD_ANIMATION_DURATION;
                food.pendingCollection = false;
            }
        }
    }
}

/**
 * Update food animations and remove completed ones
 */
function updateFoodAnimations() {
    // Check if mee-mops have reached food they're collecting
    checkFoodCollection();
    
    // Update animation progress and remove completed animations
    for (let i = foodPositions.length - 1; i >= 0; i--) {
        let food = foodPositions[i];
        if (food.animating) {
            food.animProgress++;
            // Remove food once animation is complete
            if (food.animProgress >= food.animDuration) {
                foodPositions.splice(i, 1);
            }
        }
    }
}

/**
 * Count total food on the grid (excluding animating and pending food)
 */
function countFood() {
    return foodPositions.filter(f => !f.animating && !f.pendingCollection).length;
}

/**
 * Initialize or clear the occupancy grid
 */
function clearOccupancyGrid() {
    occupancyGrid = [];
    for (let y = 0; y < GRID_SIZE; y++) {
        occupancyGrid[y] = [];
        for (let x = 0; x < GRID_SIZE; x++) {
            occupancyGrid[y][x] = null;
        }
    }
}

/**
 * Check if a position is occupied by a mee-mop
 */
function isOccupied(x, y) {
    if (!isValidPosition(x, y)) return true; // Out of bounds counts as occupied
    return occupancyGrid[y][x] !== null;
}

/**
 * Set a position as occupied by a mee-mop
 */
function setOccupied(x, y, meemop) {
    if (!isValidPosition(x, y)) return;
    occupancyGrid[y][x] = meemop;
}

/**
 * Clear occupancy at a position
 */
function clearOccupied(x, y) {
    if (!isValidPosition(x, y)) return;
    occupancyGrid[y][x] = null;
}

/**
 * Phase 6: Draw blood marks from combat
 */
function drawBloodMarks() {
    if (typeof bloodMarks === 'undefined') return;
    
    colorMode(RGB, 255);
    noStroke();
    
    for (let mark of bloodMarks) {
        let screenX = mark.x * CELL_SIZE;
        let screenY = mark.y * CELL_SIZE;
        let cx = screenX + CELL_SIZE / 2;
        let cy = screenY + CELL_SIZE / 2;
        
        // Draw dark red blood splatter
        fill(120, 0, 0, 200); // Dark red with some transparency
        // Draw multiple small splatters for effect
        ellipse(cx, cy, 6, 6);
        ellipse(cx - 3, cy + 2, 4, 4);
        ellipse(cx + 3, cy + 2, 4, 4);
        ellipse(cx - 2, cy - 2, 3, 3);
        ellipse(cx + 2, cy - 2, 3, 3);
    }
}

/**
 * Find the nearest unoccupied burrow to a given position
 * Favor left (lower x), then up (lower y) in case of ties
 * Returns {x, y} or null if no burrow available
 */
function findNearestAvailableBurrow(fromX, fromY) {
    let nearest = null;
    let nearestDist = Infinity;
    
    for (let burrow of burrows) {
        // Skip if occupied
        if (isOccupied(burrow.x, burrow.y)) continue;
        
        // Manhattan distance
        let dist = abs(burrow.x - fromX) + abs(burrow.y - fromY);
        
        if (dist < nearestDist) {
            nearestDist = dist;
            nearest = burrow;
        } else if (dist === nearestDist && nearest) {
            // Tie-breaker: favor left (lower x)
            if (burrow.x < nearest.x) {
                nearest = burrow;
            } else if (burrow.x === nearest.x && burrow.y < nearest.y) {
                // If same x, favor up (lower y)
                nearest = burrow;
            }
        }
    }
    
    return nearest;
}

/**
 * Find the nearest burrow to a given position (even if occupied)
 * Favor left (lower x), then up (lower y) in case of ties
 * Returns {x, y} or null if no burrow available
 */
function findNearestBurrow(fromX, fromY) {
    let nearest = null;
    let nearestDist = Infinity;
    
    for (let burrow of burrows) {
        // Manhattan distance
        let dist = abs(burrow.x - fromX) + abs(burrow.y - fromY);
        
        if (dist < nearestDist) {
            nearestDist = dist;
            nearest = burrow;
        } else if (dist === nearestDist && nearest) {
            // Tie-breaker: favor left (lower x)
            if (burrow.x < nearest.x) {
                nearest = burrow;
            } else if (burrow.x === nearest.x && burrow.y < nearest.y) {
                // If same x, favor up (lower y)
                nearest = burrow;
            }
        }
    }
    
    return nearest;
}

/**
 * Find adjacent burrows to a given position (cardinally adjacent)
 * Returns array of {x, y} burrow positions
 */
function findAdjacentBurrows(fromX, fromY) {
    let adjacent = [];
    let directions = [
        { dx: 0, dy: -1 }, // North
        { dx: 1, dy: 0 },  // East
        { dx: 0, dy: 1 },  // South
        { dx: -1, dy: 0 }   // West
    ];
    
    for (let dir of directions) {
        let x = fromX + dir.dx;
        let y = fromY + dir.dy;
        
        // Check if this position is a burrow
        if (isValidPosition(x, y) && (getTile(x, y) === TILE_BURROW || getTile(x, y) === TILE_BLOCKED_BURROW)) {
            // Only include regular burrows (not blocked burrows)
            if (getTile(x, y) === TILE_BURROW) {
                adjacent.push({ x: x, y: y });
            }
        }
    }
    
    return adjacent;
}


