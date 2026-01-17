// sketch.js - Main p5.js game loop and controls

// Game state
let currentCycle = 1;
let currentTurn = 1;
let TURNS_PER_CYCLE = 5;  // Changed from const to let for editor control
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
let INITIAL_MEEMOPS = 6;  // Number of mee-mops at simulation start (only reproduction adds more)

// Genetic mutation settings
let MUTATIONS_ENABLED = true;   // Enable/disable mutations (default: enabled)
let MUTATION_CHANCE = 0.15;      // Probability of mutation (0.0 to 1.0, default 15%)
let MUTATION_COUNT = 1;         // Number of traits to mutate when mutation occurs (1-5)

// Animation system
let animationMode = 'sequential';  // 'sequential' (default) or 'simultaneous'
let ANIMATION_SPEED = 1.0;  // Speed multiplier (0.25 = slow, 4.0 = fast)
let isPlayingAnimation = false;  // True when animating movements
let animationQueue = [];  // Array of mee-mops with pending animations
let currentAnimatingIndex = 0;  // Current position in queue (sequential mode)
let shouldCompleteCycle = false;  // Flag to continue completing cycle after animations

// Phase 6: Deferred combat results - applied when animations complete
let deferredCombatResults = [];  // Array of {attacker, defender, winner, battleX, battleY}

// Debug system
let debugEnabled = false;
let hoveredMeemop = null;
// Note: selectedMeemop is declared in map-editor.js and shared between debug and editor

// Genealogy highlighting
let highlightedMeemopFromGenealogy = null; // Mee-mop highlighted from genealogy tree

/**
 * p5.js setup - runs once at start
 */
function setup() {
    // Ensure random() and Math.random() are still using our seeded version
    // (They should already be overridden in random.js, but double-check)
    if (typeof seededRandomFunction !== 'undefined') {
        // Re-override in case p5.js tried to change it
        if (typeof window !== 'undefined') {
            window.random = function(min, max) {
                if (min === undefined && max === undefined) {
                    return seededRandomFunction();
                }
                if (max === undefined) {
                    return seededRandomFunction() * min;
                }
                return seededRandomFunction() * (max - min) + min;
            };
        }
        
        // Ensure Math.random() is still using our seeded version
        Math.random = function() {
            return seededRandomFunction();
        };
    }
    
    // Update canvas size based on current grid size
    CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
    
    // Create canvas and attach to container
    let canvas = createCanvas(CANVAS_SIZE, CANVAS_SIZE);
    canvas.parent('canvas-container');
    
    // Initialize colors (must be done after p5.js setup)
    COLOR_EMPTY = color(45, 85, 65);
    COLOR_EMPTY_ALT = color(40, 75, 58);
    COLOR_BURROW = color(60, 40, 20);  // Much darker brown
    COLOR_FOOD = color(124, 252, 0);
    COLOR_MEAT = color(180, 60, 60);
    COLOR_ROCK = color(50, 50, 50);  // Dark gray
    
    // Initialize the simulation
    initSimulation();
    
    // Initialize animation speed display
    updateAnimationSpeed(ANIMATION_SPEED);
    
    // Initialize seed display
    updateSeedDisplay();
    
    // Initialize genealogy canvas (will be created when panel is first opened)
    // The canvas will be initialized in toggleGenealogy() when needed
}

/**
 * Initialize/reset the simulation
 */
function initSimulation() {
    currentCycle = 1;
    currentTurn = 1;
    isPlaying = false;
    
    // Reset animation state
    isPlayingAnimation = false;
    animationQueue = [];
    currentAnimatingIndex = 0;
    shouldCompleteCycle = false;
    
    // Initialize grid with burrows and food (use FOOD_PER_CYCLE for initial food)
    initGrid(FOOD_PER_CYCLE);
    
    // Clear and spawn mee-mops
    clearMeemops();
    spawnMeemopsRandomly(INITIAL_MEEMOPS);
    
    // Initialize turn order
    initializeTurnOrder();
    
    // Record genealogy snapshot for cycle 1
    if (typeof recordCycleSnapshot === 'function') {
        recordCycleSnapshot(currentCycle);
    }
    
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
        if (!meemops[i].isDead && !meemops[i].isDying) {
            turnOrder.push(i);
        }
    }
    
    // Shuffle the array
    for (let i = turnOrder.length - 1; i > 0; i--) {
        let j = randomInt(0, i);
        [turnOrder[i], turnOrder[j]] = [turnOrder[j], turnOrder[i]];
    }
    
    // Pick random starting position
    if (turnOrder.length > 0) {
        currentTurnIndex = randomInt(0, turnOrder.length - 1);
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
    // Skip rendering in headless mode (for test execution)
    if (typeof headlessMode !== 'undefined' && headlessMode) {
        return;
    }
    
    // Clear background
    background(30);
    
    // Draw the grid (tiles, burrows, food)
    drawGrid();
    
    // Update food animations
    updateFoodAnimations();
    
    // Handle animation playback
    if (isPlayingAnimation) {
        if (animationMode === 'sequential') {
            // Check if current mee-mop finished animating
            if (currentAnimatingIndex < animationQueue.length) {
                let currentAnim = animationQueue[currentAnimatingIndex];
                if (!currentAnim.meemop.animating) {
                    // Current animation complete, move to next
                    currentAnimatingIndex++;
                    if (currentAnimatingIndex < animationQueue.length) {
                        // Start next animation
                        let nextAnim = animationQueue[currentAnimatingIndex];
                        // Ensure display position matches starting position
                        nextAnim.meemop.displayX = nextAnim.fromX;
                        nextAnim.meemop.displayY = nextAnim.fromY;
                        nextAnim.meemop.startAnimation(nextAnim.toX, nextAnim.toY);
                    } else {
                        // All animations complete
                        isPlayingAnimation = false;
                        // Phase 6: Apply deferred combat results after animations
                        processDeferredCombat();
                        completeTurnLogic();
                        
                        // If we were completing a cycle, continue
                        if (shouldCompleteCycle) {
                            completeCycle();
                        }
                    }
                }
            }
        } else {
            // Simultaneous mode: check if all animations are complete
            let allComplete = true;
            for (let anim of animationQueue) {
                if (anim.meemop.animating) {
                    allComplete = false;
                    break;
                }
            }
            if (allComplete) {
                isPlayingAnimation = false;
                // Phase 6: Apply deferred combat results after animations
                processDeferredCombat();
                completeTurnLogic();
                
                // If we were completing a cycle, continue
                if (shouldCompleteCycle) {
                    completeCycle();
                }
            }
        }
    }
    
    // Draw all mee-mops
    drawMeemops();
    
    // Draw highlight for mee-mop selected from genealogy tree
    // Check if highlighted mee-mop still exists and is alive
    if (highlightedMeemopFromGenealogy) {
        // Verify it still exists in the current mee-mops array
        let stillExists = meemops.includes(highlightedMeemopFromGenealogy);
        if (!stillExists || highlightedMeemopFromGenealogy.isDead || highlightedMeemopFromGenealogy.isDying) {
            // Clear highlight if mee-mop no longer exists or is dead
            highlightedMeemopFromGenealogy = null;
            if (typeof clearGenealogyHighlight === 'function') {
                clearGenealogyHighlight();
            }
        } else {
            drawMeemopHighlight(highlightedMeemopFromGenealogy);
        }
    }
    
    // Editor: Draw visual feedback (highlight hovered tile)
    if (editorEnabled) {
        drawEditorFeedback();
    }
    
    // Debug: Check mouse hover over mee-mops
    if (debugEnabled) {
        checkMeemopHover();
    }
    
    // Editor: Update hover position for visual feedback
    if (editorEnabled) {
        updateEditorHover(mouseX, mouseY);
    }
    
    // If playing, advance automatically (only if not animating)
    if (isPlaying && !isPlayingAnimation && frameCount % Math.floor(playSpeed / 16) === 0) {
        stepTurn();
    }
}

/**
 * Advance one turn - all mee-mops move in order
 * CRITICAL: All game logic executes immediately, then animations play back
 */
function stepTurn() {
    // Don't allow new turns while animations are playing
    if (isPlayingAnimation) {
        return;
    }
    
    // Decompose old meat (meat older than 2 cycles)
    decomposeMeat(currentCycle, currentTurn);
    
    // Clear animation queue from previous turn
    animationQueue = [];
    
    // Phase 6: Clear deferred combat results from previous turn (should be empty, but ensure)
    if (typeof deferredCombatResults !== 'undefined') {
        deferredCombatResults = [];
    }
    
    // STEP 1: Execute ALL game logic immediately (positions, food, state all update)
    if (turnOrder.length > 0) {
        // Process all mee-mops starting from currentTurnIndex in the current direction
        let index = currentTurnIndex;
        let lastProcessedIndex = index;
        
        // Process all mee-mops in order
        for (let i = 0; i < turnOrder.length; i++) {
            // Get current mee-mop index
            let meemopIndex = turnOrder[index];
            
            // Make sure index is valid and mee-mop is alive
            if (meemopIndex >= 0 && meemopIndex < meemops.length && meemops[meemopIndex] && !meemops[meemopIndex].isDead && !meemops[meemopIndex].isDying) {
                // Record starting position before turn
                let startX = meemops[meemopIndex].x;
                let startY = meemops[meemopIndex].y;
                
                // Execute turn logic (this updates x, y immediately)
                meemops[meemopIndex].takeTurn(currentTurn, true, currentCycle); // Pass true to record instead of animate
                
                // If position changed, add to animation queue
                if (meemops[meemopIndex].x !== startX || meemops[meemopIndex].y !== startY) {
                    animationQueue.push({
                        meemop: meemops[meemopIndex],
                        fromX: startX,
                        fromY: startY,
                        toX: meemops[meemopIndex].x,
                        toY: meemops[meemopIndex].y
                    });
                }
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
    
    // Capture step for test recording (after all mee-mops have moved)
    if (typeof captureStep === 'function') {
        captureStep(currentCycle, currentTurn);
    }
    
    // STEP 2: Start animation playback
    if (animationQueue.length > 0) {
        isPlayingAnimation = true;
        currentAnimatingIndex = 0;
        
        if (animationMode === 'simultaneous') {
            // Start all animations at once
            for (let anim of animationQueue) {
                // Ensure display position matches starting position
                anim.meemop.displayX = anim.fromX;
                anim.meemop.displayY = anim.fromY;
                anim.meemop.startAnimation(anim.toX, anim.toY);
            }
        } else {
            // Sequential mode: start first animation
            let firstAnim = animationQueue[0];
            // Ensure display position matches starting position
            firstAnim.meemop.displayX = firstAnim.fromX;
            firstAnim.meemop.displayY = firstAnim.fromY;
            firstAnim.meemop.startAnimation(firstAnim.toX, firstAnim.toY);
        }
    } else {
        // No animations, complete turn immediately
        completeTurnLogic();
    }
    
    updateStats();
}

/**
 * Phase 6: Process deferred combat results after animations complete
 */
function processDeferredCombat() {
    if (typeof deferredCombatResults === 'undefined' || deferredCombatResults.length === 0) {
        return;
    }
    
    // Process each deferred combat result
    for (let result of deferredCombatResults) {
        // Apply combat results (HP changes, deaths, food rewards)
        Meemop.applyCombatResult(result, result.currentCycle, result.currentTurn);
        
        // Add blood mark at battle location
        if (typeof bloodMarks !== 'undefined') {
            // Check if blood mark already exists at this location
            let exists = bloodMarks.some(mark => mark.x === result.battleX && mark.y === result.battleY);
            if (!exists) {
                bloodMarks.push({ x: result.battleX, y: result.battleY });
            }
        }
    }
    
    // Clear deferred combat results after processing
    deferredCombatResults = [];
}

/**
 * Complete turn logic (called after animations finish or if no animations)
 */
function completeTurnLogic() {
    // Phase 6: Process deferred combat if no animations (headless mode or no movement)
    if (!isPlayingAnimation && typeof deferredCombatResults !== 'undefined' && deferredCombatResults.length > 0) {
        processDeferredCombat();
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
    // Don't allow if animations are playing (unless we're continuing)
    if (isPlayingAnimation && !shouldCompleteCycle) {
        return;
    }
    
    // Set flag to continue after animations
    shouldCompleteCycle = true;
    
    // Complete remaining turns (animations will play automatically)
    while (currentTurn <= TURNS_PER_CYCLE && !isPlayingAnimation) {
        stepTurn();
        // If stepTurn started animations, wait for draw loop to continue
        if (isPlayingAnimation) {
            return;
        }
    }
    
    // If we get here and cycle is complete, end it
    if (currentTurn > TURNS_PER_CYCLE) {
        shouldCompleteCycle = false;
        endCycle();
        updateStats();
    } else {
        // Reset flag if we're done
        shouldCompleteCycle = false;
    }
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
    
    // Count reproductions for test recording
    let reproductionCount = allOffspring.length;
    
    // Remove dead and dying mee-mops
    meemops = meemops.filter(m => !m.isDead && !m.isDying);
    
    // Add offspring
    meemops.push(...allOffspring);
    
    // Rebuild turn order to include new mee-mops
    initializeTurnOrder();
    
    // Spawn new food for next cycle
    spawnFood(FOOD_PER_CYCLE + randomInt(0, FOOD_RANDOM_RANGE - 1));
    
    // Capture cycle summary for test recording (before advancing cycle)
    if (typeof captureCycleSummary === 'function') {
        captureCycleSummary(currentCycle, reproductionCount);
    }
    
    // Phase 6: Clear blood marks at cycle end
    if (typeof bloodMarks !== 'undefined') {
        bloodMarks = [];
    }
    
    // Advance cycle
    currentCycle++;
    currentTurn = 1;
    
    // Record genealogy snapshot at start of new cycle
    if (typeof recordCycleSnapshot === 'function') {
        recordCycleSnapshot(currentCycle);
    }
    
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
    // Clear genealogy history
    if (typeof clearGenealogyHistory === 'function') {
        clearGenealogyHistory();
    }
    
    // Clear genealogy highlight
    highlightedMeemopFromGenealogy = null;
    
    // Generate a new seed when resetting
    let newSeed = generateSeed();
    seedRandom(newSeed);
    initSimulation();
    updateSeedDisplay();
}

/**
 * Update the stats display
 */
function updateStats() {
    document.getElementById('cycle-count').textContent = currentCycle;
    document.getElementById('turn-count').textContent = currentTurn + '/' + TURNS_PER_CYCLE;
    document.getElementById('meemop-count').textContent = countMeemops();
    document.getElementById('food-count').textContent = countFood();
    updateSeedDisplay();
}

/**
 * Update the seed display
 */
function updateSeedDisplay() {
    let seedDisplay = document.getElementById('seed-display');
    if (seedDisplay) {
        seedDisplay.textContent = getSeed();
    }
}

/**
 * Apply a seed and restart the simulation
 */
function applySeed() {
    let seedInput = document.getElementById('seed-input');
    if (!seedInput) return;
    
    let seedValue = seedInput.value.trim();
    
    // If empty, generate a new seed
    if (seedValue === '') {
        randomizeSeed();
        return;
    }
    
    // Parse seed as integer
    let seed = parseInt(seedValue, 10);
    if (isNaN(seed)) {
        alert('Please enter a valid number for the seed.');
        return;
    }
    
    // Apply seed and reinitialize (don't call resetSimulation as it generates new seed)
    seedRandom(seed);
    initSimulation();
    updateSeedDisplay();
    seedInput.value = ''; // Clear input after applying
}

/**
 * Randomize the seed and restart the simulation
 */
function randomizeSeed() {
    let newSeed = generateSeed();
    seedRandom(newSeed);
    // Don't call resetSimulation() here as it will generate another seed
    // Instead, just reinitialize
    initSimulation();
    updateSeedDisplay();
    
    // Clear seed input
    let seedInput = document.getElementById('seed-input');
    if (seedInput) {
        seedInput.value = '';
    }
}

/**
 * Highlight a mee-mop by ID (called from genealogy tree)
 * @param {number|null} meemopId - ID of mee-mop to highlight, or null to clear highlight
 */
function highlightMeemopById(meemopId) {
    if (meemopId === null) {
        highlightedMeemopFromGenealogy = null;
        return;
    }
    
    // Find mee-mop by ID
    highlightedMeemopFromGenealogy = meemops.find(m => m.id === meemopId && !m.isDead && !m.isDying);
    
    // If not found in current mee-mops, it might be dead or from a past cycle
    if (!highlightedMeemopFromGenealogy) {
        // Try to find it even if dead (for historical reference)
        highlightedMeemopFromGenealogy = meemops.find(m => m.id === meemopId);
    }
}

/**
 * Draw highlight around a mee-mop
 */
function drawMeemopHighlight(meemop) {
    if (!meemop) return;
    
    // Use display position for highlighting
    let screenX = meemop.displayX * CELL_SIZE + CELL_SIZE / 2;
    let screenY = meemop.displayY * CELL_SIZE + CELL_SIZE / 2;
    
    // Draw pulsing yellow highlight circle
    let pulse = sin(frameCount * 0.2) * 0.3 + 0.7; // Pulse between 0.4 and 1.0
    let highlightSize = CELL_SIZE * 0.7 * pulse;
    
    push();
    noFill();
    stroke(255, 255, 0, 200); // Yellow highlight
    strokeWeight(3);
    ellipse(screenX, screenY, highlightSize, highlightSize);
    
    // Draw outer glow
    stroke(255, 255, 0, 100);
    strokeWeight(1);
    ellipse(screenX, screenY, highlightSize + 4, highlightSize + 4);
    pop();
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
 * Update mutations enabled setting
 */
function updateMutationsEnabled() {
    let checkbox = document.getElementById('setting-mutations-enabled');
    MUTATIONS_ENABLED = checkbox.checked;
}

/**
 * Update mutation chance setting
 */
function updateMutationChance() {
    let chanceInput = document.getElementById('setting-mutation-chance');
    let newChance = parseInt(chanceInput.value);
    
    // Validate: must be between 0 and 100
    if (newChance < 0) newChance = 0;
    if (newChance > 100) newChance = 100;
    chanceInput.value = newChance;
    
    // Convert percentage to decimal (0.0 to 1.0)
    MUTATION_CHANCE = newChance / 100;
}

/**
 * Update mutation count setting
 */
function updateMutationCount() {
    let countInput = document.getElementById('setting-mutation-count');
    let newCount = parseInt(countInput.value);
    
    // Validate: must be between 1 and 5
    if (newCount < 1) newCount = 1;
    if (newCount > 5) newCount = 5;
    countInput.value = newCount;
    
    MUTATION_COUNT = newCount;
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

/**
 * Update animation mode setting
 */
function updateAnimationMode() {
    let checkbox = document.getElementById('setting-animation-mode');
    animationMode = checkbox.checked ? 'sequential' : 'simultaneous';
}

/**
 * Update animation speed setting
 */
function updateAnimationSpeed(value) {
    ANIMATION_SPEED = parseFloat(value);
    let display = document.getElementById('animation-speed-display');
    if (display) {
        display.textContent = ANIMATION_SPEED.toFixed(2) + 'x';
    }
}

/**
 * Toggle debug panel visibility
 */
function toggleDebug() {
    debugEnabled = !debugEnabled;
    let panel = document.getElementById('debug-panel');
    let btn = document.getElementById('btn-debug');
    
    if (panel) {
        panel.style.display = debugEnabled ? 'block' : 'none';
    }
    
    if (btn) {
        if (debugEnabled) {
            btn.classList.add('active');
            btn.textContent = 'Debug ON';
        } else {
            btn.classList.remove('active');
            btn.textContent = 'Debug';
            hoveredMeemop = null;
            updateDebugPanel(null);
        }
    }
}

/**
 * Check if mouse is hovering over a mee-mop
 */
function checkMeemopHover() {
    // p5.js mouseX and mouseY are already relative to canvas
    // Check if mouse is over any mee-mop
    let foundMeemop = null;
    
    for (let meemop of meemops) {
        if (meemop.isDead || meemop.isDying) continue;
        
        // Check if mouse is near the mee-mop's display position
        let meemopScreenX = meemop.displayX * CELL_SIZE + CELL_SIZE / 2;
        let meemopScreenY = meemop.displayY * CELL_SIZE + CELL_SIZE / 2;
        
        let distance = dist(mouseX, mouseY, meemopScreenX, meemopScreenY);
        
        // Consider hovering if within half a cell size
        if (distance < CELL_SIZE / 2) {
            foundMeemop = meemop;
            break;
        }
    }
    
    // Update hovered mee-mop
    if (foundMeemop !== hoveredMeemop) {
        hoveredMeemop = foundMeemop;
        // Only update if no mee-mop is selected, or if hovering over selected one
        if (!selectedMeemop || foundMeemop === selectedMeemop) {
            updateDebugPanel(foundMeemop);
        }
    }
}

/**
 * Handle mouse click to select mee-mop for editing or editor actions
 */
function mouseClicked() {
    // Editor mode takes priority
    if (editorEnabled) {
        handleEditorClick(mouseX, mouseY);
        return;
    }
    
    // Debug mode (only if editor not enabled)
    if (!debugEnabled) return;
    
    // Check if clicking on a mee-mop
    let foundMeemop = null;
    
    for (let meemop of meemops) {
        if (meemop.isDead || meemop.isDying) continue;
        
        // Check if mouse is near the mee-mop's display position
        let meemopScreenX = meemop.displayX * CELL_SIZE + CELL_SIZE / 2;
        let meemopScreenY = meemop.displayY * CELL_SIZE + CELL_SIZE / 2;
        
        let distance = dist(mouseX, mouseY, meemopScreenX, meemopScreenY);
        
        // Consider clicking if within half a cell size
        if (distance < CELL_SIZE / 2) {
            foundMeemop = meemop;
            break;
        }
    }
    
    // Select mee-mop for editing
    if (foundMeemop) {
        selectedMeemop = foundMeemop;
        updateDebugPanel(foundMeemop);
    }
}

/**
 * Update debug panel with mee-mop information (editable)
 */
function updateDebugPanel(meemop) {
    let debugContent = document.getElementById('debug-content');
    if (!debugContent) return;
    
    if (!meemop) {
        debugContent.innerHTML = '<p class="debug-placeholder">Hover over a mee-mop to see its state</p>';
        selectedMeemop = null;
        return;
    }
    
    // Store reference to selected mee-mop
    selectedMeemop = meemop;
    
    // Format trait values
    function formatTraitValue(value) {
        if (value === -1) return '-1';
        if (value === 0) return '0';
        if (value === 1) return '+1';
        return value.toString();
    }
    
    function getTraitLabel(traitName, value) {
        const labels = {
            diet: { '-1': 'Herbivore', '0': 'Omnivore', '1': 'Carnivore' },
            speed: { '-1': 'Slow', '0': 'Normal', '1': 'Fast' },
            greed: { '-1': 'Kind', '0': 'Normal', '1': 'Greedy' },
            sense: { '-1': 'Oblivious', '0': 'Normal', '1': 'Sensible' },
            strength: { '-1': 'Weak', '0': 'Normal', '1': 'Strong' },
            fertility: { '-1': 'Infertile', '0': 'Normal', '1': 'Fertile' },
            immunity: { '-1': 'Weak Immune', '0': 'Normal', '1': 'Immune' }
        };
        return labels[traitName] && labels[traitName][value.toString()] ? labels[traitName][value.toString()] : value.toString();
    }
    
    let html = '';
    
    // Basic Info
    html += '<div class="debug-section">';
    html += '<div class="debug-section-title">Basic Info</div>';
    html += `<div class="debug-item"><span class="debug-label">ID:</span><span class="debug-value">${meemop.id}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Parent ID:</span><span class="debug-value">${meemop.parentId !== null && meemop.parentId !== undefined ? meemop.parentId : 'None'}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">State:</span><span class="debug-value">${meemop.state || 'N/A'}</span></div>`;
    
    // State Priorities (Collapsible)
    if (meemop.lastCalculatedPriorities) {
        const priorities = meemop.lastCalculatedPriorities;
        const currentState = meemop.state;
        const turn = meemop.lastTurnCalculated || '?';
        
        html += '<div class="debug-priorities-section">';
        html += '<div class="debug-priorities-header" onclick="togglePriorities()">';
        html += '<span class="debug-priorities-title">State Priorities (Turn ' + turn + ')</span>';
        html += '<span class="debug-priorities-toggle">▼</span>';
        html += '</div>';
        html += '<div class="debug-priorities-content" id="debug-priorities-content" style="display: none;">';
        
        // Sort states by priority (highest first)
        // State constants are strings, so we can use them directly as keys
        const stateOrder = [
            'ASLEEP',
            'STOCKPILE',
            'FORAGE',
            'WANDER',
            'RETURN_HOME',
            'FLEE',
            'HUNT',
            'STEAL'  // Phase 7c: Robber trait state
        ];
        
        // Map state names to their priorities
        const sortedStates = stateOrder.map(stateName => ({
            state: stateName,
            priority: priorities[stateName] !== undefined ? priorities[stateName] : -100
        })).sort((a, b) => b.priority - a.priority);
        
        for (let item of sortedStates) {
            const isActive = item.state === currentState;
            const isDisabled = item.priority === -100;
            const priorityClass = isActive ? 'debug-priority-active' : (isDisabled ? 'debug-priority-disabled' : 'debug-priority-normal');
            
            html += `<div class="debug-priority-item ${priorityClass}">`;
            html += `<span class="debug-priority-state">${item.state}</span>`;
            html += `<span class="debug-priority-value">${item.priority}</span>`;
            if (isActive) {
                html += '<span class="debug-priority-badge">SELECTED</span>';
            }
            html += '</div>';
        }
        
        html += '</div>';
        html += '</div>';
    }
    
    html += `<div class="debug-item"><span class="debug-label">Position:</span><span class="debug-value">(${meemop.x}, ${meemop.y})</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Home:</span><span class="debug-value">(${meemop.homeX}, ${meemop.homeY})</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Food:</span><span class="debug-value">${meemop.food}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Food Goal:</span><span class="debug-value">${meemop.calculateFoodGoal().toFixed(1)}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">At Home:</span><span class="debug-value">${meemop.isHome ? 'Yes' : 'No'}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Returning:</span><span class="debug-value">${meemop.isReturning ? 'Yes' : 'No'}</span></div>`;
    html += '</div>';
    
    // Spectrum Traits (Editable)
    html += '<div class="debug-section">';
    html += '<div class="debug-section-title">Spectrum Traits (Editable)</div>';
    for (let [traitName, value] of Object.entries(meemop.traits)) {
        let label = getTraitLabel(traitName, value);
        
        // Calculate stay factor - show base stay factor even for initial mee-mops
        let stayFactorHtml = '';
        if (typeof BASE_STAY_FACTORS !== 'undefined') {
            try {
                let stayFactor;
                if (typeof calculateStayFactor === 'function' && meemop.parentId !== null && meemop.parentId !== undefined) {
                    // Calculate full stay factor including ancestry bonuses
                    stayFactor = calculateStayFactor(traitName, value, meemop.parentId);
                } else {
                    // Show base stay factor for initial mee-mops (no parent)
                    stayFactor = BASE_STAY_FACTORS[traitName] || 1;
                }
                stayFactorHtml = `<span class="debug-stay-factor" title="Stay Factor: Higher values make this trait less likely to mutate"> (SF: ${stayFactor})</span>`;
            } catch (e) {
                // Silently fail if stay factor calculation fails
            }
        }
        
        html += `<div class="debug-item debug-editable">`;
        html += `<span class="debug-label">${traitName.charAt(0).toUpperCase() + traitName.slice(1)}:</span>`;
        html += `<select class="debug-trait-select" data-trait="${traitName}" onchange="updateTrait('${traitName}', this.value)">`;
        html += `<option value="-1" ${value === -1 ? 'selected' : ''}>-1 (${getTraitLabel(traitName, -1)})</option>`;
        html += `<option value="0" ${value === 0 ? 'selected' : ''}>0 (${getTraitLabel(traitName, 0)})</option>`;
        html += `<option value="1" ${value === 1 ? 'selected' : ''}>+1 (${getTraitLabel(traitName, 1)})</option>`;
        html += `</select>`;
        html += stayFactorHtml;
        html += `</div>`;
    }
    html += '</div>';
    
    // Binary Traits (Editable)
    html += '<div class="debug-section">';
    html += '<div class="debug-section-title">Binary Traits (Editable)</div>';
    html += '<div class="debug-binary-traits">';
    for (let [traitName, value] of Object.entries(meemop.binaryTraits)) {
        let displayName = traitName.charAt(0).toUpperCase() + traitName.slice(1).replace(/([A-Z])/g, ' $1').trim();
        
        // Calculate stay factor - show base stay factor even for initial mee-mops
        let stayFactorHtml = '';
        if (typeof BASE_STAY_FACTORS !== 'undefined') {
            try {
                let stayFactor;
                if (typeof calculateStayFactor === 'function' && meemop.parentId !== null && meemop.parentId !== undefined) {
                    // Calculate full stay factor including ancestry bonuses
                    stayFactor = calculateStayFactor(traitName, value, meemop.parentId);
                } else {
                    // Show base stay factor for initial mee-mops (no parent)
                    stayFactor = BASE_STAY_FACTORS[traitName] || 1;
                }
                stayFactorHtml = `<span class="debug-stay-factor" title="Stay Factor: Higher values make this trait less likely to mutate"> (SF: ${stayFactor})</span>`;
            } catch (e) {
                // Silently fail if stay factor calculation fails
            }
        }
        
        html += `<label class="debug-checkbox-label">`;
        html += `<input type="checkbox" class="debug-trait-checkbox" data-trait="${traitName}" ${value ? 'checked' : ''} onchange="updateBinaryTrait('${traitName}', this.checked)">`;
        html += `<span class="debug-checkbox-text">${displayName}${stayFactorHtml}</span>`;
        html += `</label>`;
    }
    html += '</div>';
    html += '</div>';
    
    // Additional Info
    html += '<div class="debug-section">';
    html += '<div class="debug-section-title">Additional Info</div>';
    html += `<div class="debug-item"><span class="debug-label">Detection Range:</span><span class="debug-value">${meemop.getDetectionRange()}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Steps Per Turn:</span><span class="debug-value">${meemop.getStepsPerTurn()}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Attack Power:</span><span class="debug-value">${meemop.getAttackPower().toFixed(0)}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">HP:</span><span class="debug-value">${meemop.hp}/${meemop.maxHp}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Poisoned:</span><span class="debug-value">${meemop.isPoisoned ? 'Yes' : 'No'}</span></div>`;
    html += `<div class="debug-item">`;
    html += `<button class="debug-button" onclick="togglePoisoned()" style="margin-top: 5px;">${meemop.isPoisoned ? 'Cure Poison' : 'Poison'}</button>`;
    html += `</div>`;
    html += `<div class="debug-item"><span class="debug-label">Staying Home:</span><span class="debug-value">${meemop.stayingHomeThisCycle ? 'Yes' : 'No'}</span></div>`;
    html += `<div class="debug-item"><span class="debug-label">Animating:</span><span class="debug-value">${meemop.animating ? 'Yes' : 'No'}</span></div>`;
    html += '</div>';
    
    debugContent.innerHTML = html;
}

/**
 * Toggle the priorities dropdown visibility
 */
function togglePriorities() {
    let content = document.getElementById('debug-priorities-content');
    let toggle = document.querySelector('.debug-priorities-toggle');
    if (content && toggle) {
        if (content.style.display === 'none') {
            content.style.display = 'block';
            toggle.textContent = '▲';
        } else {
            content.style.display = 'none';
            toggle.textContent = '▼';
        }
    }
}

/**
 * Update a spectrum trait value
 */
function updateTrait(traitName, value) {
    if (!selectedMeemop) return;
    
    // Convert string to number - ensure it's a proper integer
    let numValue = parseInt(value, 10);
    if (isNaN(numValue) || numValue < -1 || numValue > 1) {
        console.error('Invalid trait value:', value);
        return;
    }
    
    // Ensure the value is stored as a number (not string)
    // This is critical for strict equality checks (===) in draw()
    selectedMeemop.traits[traitName] = numValue;
    
    // Enforce rule: Herbivores (diet: -1) cannot be cannibalistic
    if (traitName === 'diet' && numValue === -1 && selectedMeemop.binaryTraits.cannibalism) {
        selectedMeemop.binaryTraits.cannibalism = false;
    }
    
    // Visual appearance updates automatically since draw() reads traits directly each frame
    // All visual aspects read traits directly:
    // - Diet: getDietColor() reads this.traits.diet
    // - Speed: border style reads this.traits.speed  
    // - Strength: size scaling reads this.traits.strength
    // - Behavior: getBehaviorColor() reads this.binaryTraits and this.traits.greed
    
    // Refresh the debug panel to show updated values
    updateDebugPanel(selectedMeemop);
}

/**
 * Update a binary trait value
 */
function updateBinaryTrait(traitName, value) {
    if (!selectedMeemop) return;
    
    // Enforce rule: Herbivores (diet: -1) cannot be cannibalistic
    if (traitName === 'cannibalism' && Boolean(value) === true && selectedMeemop.traits.diet === -1) {
        // Prevent setting cannibalism to true for herbivores
        console.warn('Herbivores cannot be cannibalistic. Diet must be Omnivore (0) or Carnivore (+1).');
        return;
    }
    
    // Update the binary trait - ensure it's a boolean
    selectedMeemop.binaryTraits[traitName] = Boolean(value);
    
    // Visual appearance updates automatically since draw() reads traits directly each frame
    // Behavior color (bottom circle) reads binary traits directly in getBehaviorColor()
    
    // Refresh the debug panel to show updated values
    updateDebugPanel(selectedMeemop);
}

/**
 * Toggle poisoned status for selected mee-mop
 */
function togglePoisoned() {
    if (!selectedMeemop) return;
    
    // Toggle poisoned status
    selectedMeemop.isPoisoned = !selectedMeemop.isPoisoned;
    
    // Visual appearance updates automatically since draw() reads isPoisoned directly each frame
    // Both getDietColor() and getBehaviorColor() check isPoisoned and apply purple tint
    
    // Refresh the debug panel to show updated values
    updateDebugPanel(selectedMeemop);
}

/**
 * Apply seed from editor panel
 */
function applyEditorSeed() {
    let seedInput = document.getElementById('editor-seed-input');
    if (!seedInput) return;
    
    let seedValue = seedInput.value.trim();
    
    // If empty, generate a new seed
    if (seedValue === '') {
        randomizeSeed();
        seedInput.value = '';
        return;
    }
    
    // Parse seed as integer
    let seed = parseInt(seedValue, 10);
    if (isNaN(seed)) {
        alert('Please enter a valid number for the seed.');
        return;
    }
    
    // Apply seed and reinitialize
    seedRandom(seed);
    initSimulation();
    updateSeedDisplay();
    seedInput.value = '';
}

/**
 * Apply turns per cycle from editor panel
 */
function applyEditorTurns() {
    let turnsInput = document.getElementById('editor-turns-input');
    if (!turnsInput) return;
    
    let newTurns = parseInt(turnsInput.value, 10);
    
    // Validate: must be between 1 and 20
    if (newTurns < 1) newTurns = 1;
    if (newTurns > 20) newTurns = 20;
    turnsInput.value = newTurns;
    
    // Update global TURNS_PER_CYCLE
    TURNS_PER_CYCLE = newTurns;
    
    // Update stats display
    updateStats();
}


