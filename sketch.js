// sketch.js - Main p5.js game loop and controls

// Game state
let currentCycle = 1;
let currentTurn = 1;
const TURNS_PER_CYCLE = 5;
let isPlaying = false;
let playSpeed = 500;  // Milliseconds between turns when playing

// Turn order system
let turnOrder = [];           // Array of mee-mop indices in current order
let turnDirection = 1;         // 1 = forward, -1 = backward
let currentTurnIndex = 0;      // Current position in turnOrder array
let roundTripCount = 0;        // Tracks forward+backward completion

// Settings
let FOOD_PER_CYCLE = 20;  // Base food spawned per cycle (configurable)
let FOOD_RANDOM_RANGE = 5;  // Random variation added to food spawn
let INITIAL_MEEMOPS = 6;  // Number of mee-mops to spawn at start of each cycle

/**
 * p5.js setup - runs once at start
 */
function setup() {
    // Update canvas size based on current grid size
    CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
    
    // Create canvas and attach to container
    let canvas = createCanvas(CANVAS_SIZE, CANVAS_SIZE);
    canvas.parent('canvas-container');
    
    // Initialize colors (must be done after p5.js setup)
    COLOR_EMPTY = color(45, 85, 65);
    COLOR_EMPTY_ALT = color(40, 75, 58);
    COLOR_BURROW = color(139, 90, 43);
    COLOR_FOOD = color(124, 252, 0);
    COLOR_MEAT = color(180, 60, 60);
    
    // Initialize the simulation
    initSimulation();
}

/**
 * Initialize/reset the simulation
 */
function initSimulation() {
    currentCycle = 1;
    currentTurn = 1;
    isPlaying = false;
    
    // Initialize grid with burrows and food (use FOOD_PER_CYCLE for initial food)
    initGrid(FOOD_PER_CYCLE);
    
    // Clear and spawn mee-mops
    clearMeemops();
    spawnMeemopsRandomly(INITIAL_MEEMOPS);
    
    // Initialize turn order
    initializeTurnOrder();
    
    // Update UI
    updateStats();
    updatePlayButton();
}

/**
 * Initialize the turn order with a random starting mee-mop
 */
function initializeTurnOrder() {
    // Create array of indices for all living mee-mops
    turnOrder = [];
    for (let i = 0; i < meemops.length; i++) {
        if (!meemops[i].isDead) {
            turnOrder.push(i);
        }
    }
    
    // Shuffle the array
    for (let i = turnOrder.length - 1; i > 0; i--) {
        let j = floor(random(i + 1));
        [turnOrder[i], turnOrder[j]] = [turnOrder[j], turnOrder[i]];
    }
    
    // Pick random starting position
    if (turnOrder.length > 0) {
        currentTurnIndex = floor(random(turnOrder.length));
    } else {
        currentTurnIndex = 0;
    }
    
    // Start in forward direction
    turnDirection = 1;
    roundTripCount = 0;
}

/**
 * p5.js draw - runs every frame
 */
function draw() {
    // Clear background
    background(30);
    
    // Draw the grid (tiles, burrows, food)
    drawGrid();
    
    // Draw all mee-mops
    drawMeemops();
    
    // If playing, advance automatically
    if (isPlaying && frameCount % Math.floor(playSpeed / 16) === 0) {
        stepTurn();
    }
}

/**
 * Advance one turn - all mee-mops move in order
 */
function stepTurn() {
    // Decompose old meat (meat older than 1 turn)
    decomposeMeat(currentCycle, currentTurn);
    
    // Process all mee-mops in turn order
    if (turnOrder.length > 0) {
        // Process all mee-mops starting from currentTurnIndex in the current direction
        let index = currentTurnIndex;
        let lastProcessedIndex = index;
        
        // Process all mee-mops in order
        for (let i = 0; i < turnOrder.length; i++) {
            // Get current mee-mop index
            let meemopIndex = turnOrder[index];
            
            // Make sure index is valid and mee-mop is alive
            if (meemopIndex >= 0 && meemopIndex < meemops.length && meemops[meemopIndex] && !meemops[meemopIndex].isDead) {
                meemops[meemopIndex].takeTurn(currentTurn);
            }
            
            lastProcessedIndex = index;
            
            // Advance to next mee-mop in order
            index += turnDirection;
            
            // Wrap around if we've reached the end (going forward)
            if (index >= turnOrder.length) {
                index = 0; // Wrap to beginning
            } 
            // Wrap around if we've reached the beginning (going backward)
            else if (index < 0) {
                index = turnOrder.length - 1; // Wrap to end
            }
        }
        
        // Update currentTurnIndex for next turn - start from where we ended
        currentTurnIndex = lastProcessedIndex;
        
        // Check if we've completed a forward pass (ended at the last mee-mop)
        if (turnDirection === 1 && lastProcessedIndex === turnOrder.length - 1) {
            // Switch to backward direction for next turn
            turnDirection = -1;
            roundTripCount++;
        } 
        // Check if we've completed a backward pass (ended at the first mee-mop)
        else if (turnDirection === -1 && lastProcessedIndex === 0) {
            // Completed round trip - reset with new random starting mee-mop
            roundTripCount++;
            initializeTurnOrder();
        }
    }
    
    currentTurn++;
    
    // Check if cycle is complete
    if (currentTurn > TURNS_PER_CYCLE) {
        endCycle();
    }
    
    updateStats();
}

/**
 * Complete the rest of the current cycle
 */
function completeCycle() {
    while (currentTurn <= TURNS_PER_CYCLE) {
        stepTurn();
    }
    endCycle();
    updateStats();
}

/**
 * End the current cycle - handle survival and reproduction
 */
function endCycle() {
    let allOffspring = [];
    
    // Process each mee-mop (pass currentCycle and currentTurn for meat placement tracking)
    for (let meemop of meemops) {
        let offspring = meemop.endCycle(currentCycle, currentTurn);
        allOffspring.push(...offspring);
    }
    
    // Remove dead mee-mops
    meemops = meemops.filter(m => !m.isDead);
    
    // Add offspring
    meemops.push(...allOffspring);
    
    // At the beginning of each new cycle, spawn initial mee-mops randomly distributed
    spawnMeemopsRandomly(INITIAL_MEEMOPS);
    
    // Rebuild turn order to include new mee-mops
    initializeTurnOrder();
    
    // Spawn new food for next cycle
    spawnFood(FOOD_PER_CYCLE + floor(random(FOOD_RANDOM_RANGE)));
    
    // Advance cycle
    currentCycle++;
    currentTurn = 1;
    
    // Check for extinction
    if (meemops.length === 0) {
        isPlaying = false;
        updatePlayButton();
        console.log("All mee-mops have perished!");
    }
}

/**
 * Toggle auto-play
 */
function togglePlay() {
    isPlaying = !isPlaying;
    updatePlayButton();
}

/**
 * Reset the simulation
 */
function resetSimulation() {
    initSimulation();
}

/**
 * Update the stats display
 */
function updateStats() {
    document.getElementById('cycle-count').textContent = currentCycle;
    document.getElementById('turn-count').textContent = currentTurn + '/' + TURNS_PER_CYCLE;
    document.getElementById('meemop-count').textContent = countMeemops();
    document.getElementById('food-count').textContent = countFood();
}

/**
 * Update play button text
 */
function updatePlayButton() {
    let btn = document.getElementById('btn-play');
    btn.textContent = isPlaying ? 'Pause' : 'Play';
}

/**
 * Update grid size and reset simulation
 */
function updateGridSize() {
    let sizeInput = document.getElementById('setting-grid-size');
    let newSize = parseInt(sizeInput.value);
    
    // Validate: must be between 10 and 50
    if (newSize < 10) newSize = 10;
    if (newSize > 50) newSize = 50;
    sizeInput.value = newSize;
    
    // Update global grid size
    GRID_SIZE = newSize;
    CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
    
    // Remove old canvas and create new one
    let container = document.getElementById('canvas-container');
    let oldCanvas = container.querySelector('canvas');
    if (oldCanvas) {
        oldCanvas.remove();
    }
    
    // Create new canvas with updated size
    let canvas = createCanvas(CANVAS_SIZE, CANVAS_SIZE);
    canvas.parent('canvas-container');
    
    // Reset simulation with new grid size
    initSimulation();
}

/**
 * Update food per cycle setting
 */
function updateFoodPerCycle() {
    let foodInput = document.getElementById('setting-food-per-cycle');
    let newFood = parseInt(foodInput.value);
    
    // Validate: must be between 1 and 50
    if (newFood < 1) newFood = 1;
    if (newFood > 50) newFood = 50;
    foodInput.value = newFood;
    
    FOOD_PER_CYCLE = newFood;
}

/**
 * Update initial mee-mops setting
 */
function updateInitialMeemops() {
    let meemopsInput = document.getElementById('setting-initial-meemops');
    let newCount = parseInt(meemopsInput.value);
    
    // Validate: must be between 1 and 100
    if (newCount < 1) newCount = 1;
    if (newCount > 100) newCount = 100;
    meemopsInput.value = newCount;
    
    INITIAL_MEEMOPS = newCount;
}

/**
 * Toggle settings panel visibility
 */
function toggleSettings() {
    let panel = document.getElementById('settings-panel');
    let btn = document.getElementById('btn-settings');
    
    if (panel.style.display === 'none' || panel.style.display === '') {
        panel.style.display = 'block';
        btn.textContent = 'Hide Settings';
    } else {
        panel.style.display = 'none';
        btn.textContent = 'Settings';
    }
}


