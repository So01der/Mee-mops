// test-runner.js - Test runner for deterministic replay testing

// Test execution state
let isRunningTest = false;
// Declare headlessMode globally so sketch.js can access it
var headlessMode = false; // When true, skip all rendering

/**
 * Load and parse a test from JSON or markdown string
 * @param {string} jsonOrMarkdown - Test data as JSON string or markdown with JSON code block
 * @returns {Object|null} Parsed test object or null if invalid
 */
function loadTest(jsonOrMarkdown) {
    let jsonString = jsonOrMarkdown.trim();
    
    // Check if it's markdown (contains code block)
    if (jsonString.startsWith('```')) {
        // Extract JSON from markdown code block
        let match = jsonString.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) {
            jsonString = match[1].trim();
        } else {
            console.error('Could not extract JSON from markdown code block');
            return null;
        }
    }
    
    // Parse JSON
    let testData;
    try {
        testData = JSON.parse(jsonString);
    } catch (e) {
        console.error('Failed to parse test JSON:', e);
        return null;
    }
    
    // Validate required fields
    if (!testData.meta || !testData.setup) {
        console.error('Test missing required fields: meta and setup');
        return null;
    }
    
    if (!testData.setup.seed && testData.setup.seed !== 0) {
        console.error('Test setup missing seed');
        return null;
    }
    
    // Validate structure
    if (!Array.isArray(testData.setup.meemops)) {
        console.error('Test setup.meemops must be an array');
        return null;
    }
    
    if (!Array.isArray(testData.setup.food)) {
        console.error('Test setup.food must be an array');
        return null;
    }
    
    return testData;
}

/**
 * Initialize simulation from test setup
 * @param {Object} setup - Test setup object
 */
function initializeFromSetup(setup) {
    // Set headless mode temporarily to avoid rendering during initialization
    let wasHeadless = headlessMode;
    headlessMode = true;
    
    // Apply seed
    seedRandom(setup.seed);
    
    // Set grid size if provided
    if (setup.gridSize && setup.gridSize !== GRID_SIZE) {
        GRID_SIZE = setup.gridSize;
        CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
    }
    
    // Set turns per cycle if provided
    if (setup.turnsPerCycle !== undefined) {
        TURNS_PER_CYCLE = setup.turnsPerCycle;
    }
    
    // Initialize grid (without food, we'll place it manually)
    initGrid(0);
    
    // Clear all mee-mops
    clearMeemops();
    
    // Place food
    for (let food of setup.food || []) {
        if (isValidPosition(food.x, food.y) && getTile(food.x, food.y) === TILE_EMPTY) {
            grid[food.x][food.y] = TILE_FOOD;
            foodPositions.push({ x: food.x, y: food.y });
        }
    }
    
    // Place meat
    for (let meat of setup.meat || []) {
        if (isValidPosition(meat.x, meat.y) && getTile(meat.x, meat.y) === TILE_EMPTY) {
            grid[meat.x][meat.y] = TILE_MEAT;
            foodPositions.push({ 
                x: meat.x, 
                y: meat.y, 
                isMeat: true, 
                cyclePlaced: 1, 
                turnPlaced: 1 
            });
        }
    }
    
    // Place rocks if provided
    for (let rock of setup.rocks || []) {
        if (isValidPosition(rock.x, rock.y) && getTile(rock.x, rock.y) === TILE_EMPTY) {
            grid[rock.x][rock.y] = TILE_ROCK;
        }
    }
    
    // Create mee-mops from setup
    for (let mData of setup.meemops || []) {
        // Combine traits and binaryTraits for constructor
        let traits = {
            ...mData.traits,
            ...mData.binaryTraits
        };
        
        let meemop = new Meemop(
            mData.x,
            mData.y,
            mData.homeX !== undefined ? mData.homeX : mData.x,
            mData.homeY !== undefined ? mData.homeY : mData.y,
            traits
        );
        
        // Set initial food if provided
        if (mData.food !== undefined) {
            meemop.food = mData.food;
        }
        
        // Set initial state
        if (mData.isHome !== undefined) {
            meemop.isHome = mData.isHome;
        }
        
        meemops.push(meemop);
    }
    
    // Initialize turn order
    initializeTurnOrder();
    
    // Reset cycle and turn
    currentCycle = 1;
    currentTurn = 1;
    
    // Restore headless mode
    headlessMode = wasHeadless;
}

/**
 * Run simulation headlessly for N cycles
 * @param {number} cycles - Number of cycles to run
 * @returns {Object} Final state snapshot
 */
function runHeadlessCycles(cycles) {
    let wasHeadless = headlessMode;
    headlessMode = true;
    
    let startCycle = currentCycle;
    let targetCycle = startCycle + cycles;
    
    // Temporarily disable recording hooks to avoid interference
    let wasRecording = false;
    if (typeof isRecording !== 'undefined') {
        wasRecording = isRecording;
        isRecording = false;
    }
    
    try {
        // Run cycles
        while (currentCycle < targetCycle) {
            // Complete current cycle
            while (currentTurn <= TURNS_PER_CYCLE) {
                // Execute turn logic without animations
                stepTurnHeadless();
            }
            
            // End cycle (this advances currentCycle)
            // Note: endCycle() will advance currentCycle and reset currentTurn to 1
            endCycle();
        }
        
        // Capture final state
        let finalState = captureCurrentState();
        
        // Restore recording state
        if (typeof isRecording !== 'undefined') {
            isRecording = wasRecording;
        }
        
        // Restore headless mode
        headlessMode = wasHeadless;
        
        return finalState;
    } catch (error) {
        // Restore states even on error
        if (typeof isRecording !== 'undefined') {
            isRecording = wasRecording;
        }
        headlessMode = wasHeadless;
        throw error;
    }
}

/**
 * Execute a turn headlessly (without animations)
 */
function stepTurnHeadless() {
    // Don't allow new turns while animations are playing (shouldn't happen in headless mode)
    if (isPlayingAnimation && !headlessMode) {
        return;
    }
    
    // Decompose old meat
    decomposeMeat(currentCycle, currentTurn);
    
    // Clear animation queue (not used in headless mode, but keep for consistency)
    animationQueue = [];
    
    // Execute ALL game logic immediately (positions, food, state all update)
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
                // Execute turn logic (this updates x, y immediately)
                meemops[meemopIndex].takeTurn(currentTurn, true); // Pass true to record instead of animate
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
        
        // Update currentTurnIndex for next turn
        currentTurnIndex = lastProcessedIndex;
        
        // Check if we've completed a forward pass
        if (turnDirection === 1 && lastProcessedIndex === turnOrder.length - 1) {
            turnDirection = -1;
            roundTripCount++;
        } 
        // Check if we've completed a backward pass
        else if (turnDirection === -1 && lastProcessedIndex === 0) {
            roundTripCount++;
            initializeTurnOrder();
        }
    }
    
    // Complete turn logic (advances turn and checks for cycle end)
    currentTurn++;
    
    // Check if cycle is complete
    if (currentTurn > TURNS_PER_CYCLE) {
        endCycle();
    }
}

/**
 * Capture current simulation state
 * @returns {Object} State snapshot
 */
function captureCurrentState() {
    // Gather mee-mops with their states
    let meemopsData = [];
    for (let m of meemops) {
        if (m.isDead || m.isDying) continue;
        
        meemopsData.push({
            id: `m${meemops.indexOf(m)}`, // Simple ID based on index
            x: m.x,
            y: m.y,
            food: m.food,
            isHome: m.isHome,
            isDead: false
        });
    }
    
    // Gather food positions
    let foodData = [];
    let meatData = [];
    for (let food of foodPositions) {
        if (food.animating || food.pendingCollection) continue;
        if (food.isMeat) {
            meatData.push({ x: food.x, y: food.y });
        } else {
            foodData.push({ x: food.x, y: food.y });
        }
    }
    
    // Count totals
    let totalAlive = meemops.filter(m => !m.isDead && !m.isDying).length;
    let totalDead = meemops.filter(m => m.isDead || m.isDying).length;
    
    return {
        cycle: currentCycle,
        turn: currentTurn,
        meemops: meemopsData,
        food: foodData,
        meat: meatData,
        totalAlive: totalAlive,
        totalDead: totalDead
    };
}

/**
 * Run a test and return results
 * @param {Object} testData - Parsed test data
 * @returns {Object} Test results with pass/fail status and differences
 */
function runTest(testData) {
    if (isRunningTest) {
        console.warn('Test already running');
        return { passed: false, error: 'Test already running' };
    }
    
    isRunningTest = true;
    
    try {
        // Skip test if marked as skip
        if (testData.meta.skip) {
            return {
                passed: true,
                skipped: true,
                testName: testData.meta.name
            };
        }
        
        // Mark as needs re-record if flagged
        if (testData.meta.needsRerecord) {
            return {
                passed: true,
                needsRerecord: true,
                testName: testData.meta.name
            };
        }
        
        // Initialize simulation from setup
        initializeFromSetup(testData.setup);
        
        // Run simulation for targetCycles
        let targetCycles = testData.setup.targetCycles || 1;
        runHeadlessCycles(targetCycles);
        
        // Capture final state
        let actualState = captureCurrentState();
        
        // Compare with expected outcomes
        // For now, we'll compare against cycle summaries if available
        let differences = [];
        
        if (testData.cycleSummaries && testData.cycleSummaries.length > 0) {
            // Compare against cycle summaries
            for (let expectedSummary of testData.cycleSummaries) {
                // Find matching cycle in actual state
                // Since we ran headlessly, we need to check if we reached the expected cycle
                if (currentCycle >= expectedSummary.afterCycle) {
                    // Compare totals
                    let actualAlive = meemops.filter(m => !m.isDead && !m.isDying).length;
                    let actualDead = meemops.filter(m => m.isDead || m.isDying).length;
                    
                    // Count reproductions (we'd need to track this during headless run)
                    // For now, we'll skip reproduction count comparison
                    
                    if (actualAlive !== expectedSummary.totalAlive) {
                        differences.push({
                            cycle: expectedSummary.afterCycle,
                            type: 'totalAlive',
                            expected: expectedSummary.totalAlive,
                            actual: actualAlive
                        });
                    }
                    
                    if (actualDead !== expectedSummary.totalDead) {
                        differences.push({
                            cycle: expectedSummary.afterCycle,
                            type: 'totalDead',
                            expected: expectedSummary.totalDead,
                            actual: actualDead
                        });
                    }
                }
            }
        }
        
        // Compare step-by-step if steps are provided
        // This is more detailed but requires running step-by-step
        // For Phase 4a-4b, we'll focus on cycle summaries
        
        // Determine pass/fail
        let passed = differences.length === 0;
        
        return {
            passed: passed,
            testName: testData.meta.name,
            differences: differences,
            actualState: actualState
        };
        
    } catch (error) {
        console.error('Test execution error:', error);
        return {
            passed: false,
            testName: testData.meta.name,
            error: error.message,
            stack: error.stack
        };
    } finally {
        isRunningTest = false;
    }
}

/**
 * Compare expected and actual outcomes
 * @param {Object} expected - Expected outcome
 * @param {Object} actual - Actual outcome
 * @returns {Array} List of differences (empty if match)
 */
function compareOutcomes(expected, actual) {
    let differences = [];
    
    // Compare meemop states
    if (expected.meemops && actual.meemops) {
        // Create maps by ID for easier comparison
        let expectedMap = new Map();
        for (let m of expected.meemops) {
            expectedMap.set(m.id, m);
        }
        
        let actualMap = new Map();
        for (let m of actual.meemops) {
            actualMap.set(m.id, m);
        }
        
        // Check all expected mee-mops exist and match
        for (let [id, expectedM] of expectedMap) {
            let actualM = actualMap.get(id);
            if (!actualM) {
                differences.push({
                    type: 'meemop_missing',
                    id: id,
                    expected: expectedM
                });
                continue;
            }
            
            // Compare properties
            if (actualM.x !== expectedM.x || actualM.y !== expectedM.y) {
                differences.push({
                    type: 'meemop_position',
                    id: id,
                    expected: { x: expectedM.x, y: expectedM.y },
                    actual: { x: actualM.x, y: actualM.y }
                });
            }
            
            if (actualM.food !== expectedM.food) {
                differences.push({
                    type: 'meemop_food',
                    id: id,
                    expected: expectedM.food,
                    actual: actualM.food
                });
            }
            
            if (actualM.isHome !== expectedM.isHome) {
                differences.push({
                    type: 'meemop_home',
                    id: id,
                    expected: expectedM.isHome,
                    actual: actualM.isHome
                });
            }
            
            if (actualM.isDead !== expectedM.isDead) {
                differences.push({
                    type: 'meemop_dead',
                    id: id,
                    expected: expectedM.isDead,
                    actual: actualM.isDead
                });
            }
        }
        
        // Check for unexpected mee-mops
        for (let [id, actualM] of actualMap) {
            if (!expectedMap.has(id)) {
                differences.push({
                    type: 'meemop_unexpected',
                    id: id,
                    actual: actualM
                });
            }
        }
    }
    
    // Compare food positions
    if (expected.food && actual.food) {
        let expectedFoodSet = new Set(expected.food.map(f => `${f.x},${f.y}`));
        let actualFoodSet = new Set(actual.food.map(f => `${f.x},${f.y}`));
        
        for (let pos of expectedFoodSet) {
            if (!actualFoodSet.has(pos)) {
                differences.push({
                    type: 'food_missing',
                    position: pos
                });
            }
        }
        
        for (let pos of actualFoodSet) {
            if (!expectedFoodSet.has(pos)) {
                differences.push({
                    type: 'food_unexpected',
                    position: pos
                });
            }
        }
    }
    
    // Compare meat positions
    if (expected.meat && actual.meat) {
        let expectedMeatSet = new Set(expected.meat.map(m => `${m.x},${m.y}`));
        let actualMeatSet = new Set(actual.meat.map(m => `${m.x},${m.y}`));
        
        for (let pos of expectedMeatSet) {
            if (!actualMeatSet.has(pos)) {
                differences.push({
                    type: 'meat_missing',
                    position: pos
                });
            }
        }
        
        for (let pos of actualMeatSet) {
            if (!expectedMeatSet.has(pos)) {
                differences.push({
                    type: 'meat_unexpected',
                    position: pos
                });
            }
        }
    }
    
    // Compare totals
    if (expected.totalAlive !== undefined && actual.totalAlive !== undefined) {
        if (expected.totalAlive !== actual.totalAlive) {
            differences.push({
                type: 'totalAlive',
                expected: expected.totalAlive,
                actual: actual.totalAlive
            });
        }
    }
    
    if (expected.totalDead !== undefined && actual.totalDead !== undefined) {
        if (expected.totalDead !== actual.totalDead) {
            differences.push({
                type: 'totalDead',
                expected: expected.totalDead,
                actual: actual.totalDead
            });
        }
    }
    
    return differences;
}

