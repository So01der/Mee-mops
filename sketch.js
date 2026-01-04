// sketch.js - Main p5.js game loop and controls

// Game state
let currentCycle = 1;
let currentTurn = 1;
const TURNS_PER_CYCLE = 5;
let isPlaying = false;
let playSpeed = 500;  // Milliseconds between turns when playing

/**
 * p5.js setup - runs once at start
 */
function setup() {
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
    
    // Initialize grid with burrows and food
    initGrid();
    
    // Clear and spawn mee-mops
    clearMeemops();
    spawnMeemops(6);  // Start with 6 mee-mops
    
    // Update UI
    updateStats();
    updatePlayButton();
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
 * Advance one turn
 */
function stepTurn() {
    // Each mee-mop takes its turn
    for (let meemop of meemops) {
        meemop.takeTurn();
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
        for (let meemop of meemops) {
            meemop.takeTurn();
        }
        currentTurn++;
    }
    endCycle();
    updateStats();
}

/**
 * End the current cycle - handle survival and reproduction
 */
function endCycle() {
    let allOffspring = [];
    
    // Process each mee-mop
    for (let meemop of meemops) {
        let offspring = meemop.endCycle();
        allOffspring.push(...offspring);
    }
    
    // Remove dead mee-mops
    meemops = meemops.filter(m => !m.isDead);
    
    // Add offspring
    meemops.push(...allOffspring);
    
    // Spawn new food for next cycle
    spawnFood(8 + floor(random(5)));
    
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


