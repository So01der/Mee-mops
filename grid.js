// grid.js - Manages the game grid, tiles, burrows, and food

// Grid configuration
const GRID_SIZE = 20;        // 20x20 grid
const CELL_SIZE = 28;        // Each cell is 28 pixels
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;

// Tile types
const TILE_EMPTY = 0;
const TILE_BURROW = 1;
const TILE_FOOD = 2;
const TILE_MEAT = 3;

// Colors (will be set up in setup())
let COLOR_EMPTY;
let COLOR_EMPTY_ALT;
let COLOR_BURROW;
let COLOR_FOOD;
let COLOR_MEAT;

// The grid is a 2D array of tiles
let grid = [];

// List of all burrow positions (for spawning mee-mops)
let burrows = [];

// List of all food positions
let foodPositions = [];

/**
 * Initialize the grid with empty tiles and burrows on edges
 */
function initGrid() {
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
    
    // Place burrows on edges (not corners)
    // Top and bottom edges
    for (let x = 2; x < GRID_SIZE - 2; x += 4) {
        setBurrow(x, 0);                    // Top edge
        setBurrow(x, GRID_SIZE - 1);        // Bottom edge
    }
    
    // Left and right edges
    for (let y = 2; y < GRID_SIZE - 2; y += 4) {
        setBurrow(0, y);                    // Left edge
        setBurrow(GRID_SIZE - 1, y);        // Right edge
    }
    
    // Spawn initial food
    spawnFood(15);
}

/**
 * Place a burrow at the given position
 */
function setBurrow(x, y) {
    grid[x][y] = TILE_BURROW;
    burrows.push({ x: x, y: y });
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
        let x = floor(random(2, GRID_SIZE - 2));
        let y = floor(random(2, GRID_SIZE - 2));
        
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
 */
function removeFood(x, y) {
    if (grid[x][y] === TILE_FOOD || grid[x][y] === TILE_MEAT) {
        grid[x][y] = TILE_EMPTY;
        // Remove from foodPositions array
        foodPositions = foodPositions.filter(f => !(f.x === x && f.y === y));
    }
}

/**
 * Place meat at a position (when a mee-mop dies)
 */
function placeMeat(x, y) {
    if (grid[x][y] === TILE_EMPTY) {
        grid[x][y] = TILE_MEAT;
        foodPositions.push({ x: x, y: y, isMeat: true });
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
    return isValidPosition(x, y);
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
            // Burrow
            else if (tile === TILE_BURROW) {
                // Background
                fill((x + y) % 2 === 0 ? COLOR_EMPTY : COLOR_EMPTY_ALT);
                noStroke();
                rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
                
                // Burrow hole
                fill(COLOR_BURROW);
                ellipse(screenX + CELL_SIZE/2, screenY + CELL_SIZE/2, CELL_SIZE * 0.7, CELL_SIZE * 0.5);
                
                // Darker inner hole
                fill(40, 25, 10);
                ellipse(screenX + CELL_SIZE/2, screenY + CELL_SIZE/2, CELL_SIZE * 0.4, CELL_SIZE * 0.25);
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
                
                // Meat item
                fill(COLOR_MEAT);
                let cx = screenX + CELL_SIZE/2;
                let cy = screenY + CELL_SIZE/2;
                ellipse(cx, cy, CELL_SIZE * 0.5, CELL_SIZE * 0.4);
                
                // Bone
                fill(240);
                ellipse(cx - 6, cy, 5, 5);
                ellipse(cx + 6, cy, 5, 5);
                rect(cx - 5, cy - 1.5, 10, 3);
            }
        }
    }
}

/**
 * Count total food on the grid
 */
function countFood() {
    return foodPositions.length;
}


