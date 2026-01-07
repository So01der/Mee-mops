// test-runner-node.js - Node.js test runner for deterministic simulation tests
// Runs simulation directly in Node.js without any browser dependency

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TESTS_DIR = 'tests';

// ============================================================================
// Create simulation context with mocked p5.js functions
// ============================================================================

function createSimulationContext() {
    const context = {
        // Math utilities that p5.js provides
        TWO_PI: Math.PI * 2,
        PI: Math.PI,
        HALF_PI: Math.PI / 2,
        
        abs: Math.abs,
        min: Math.min,
        max: Math.max,
        floor: Math.floor,
        ceil: Math.ceil,
        round: Math.round,
        sqrt: Math.sqrt,
        pow: Math.pow,
        sin: Math.sin,
        cos: Math.cos,
        
        Math: Math,
        console: console,
        
        constrain: function(val, low, high) {
            return Math.max(low, Math.min(high, val));
        },
        
        lerp: function(start, stop, amt) {
            return start + (stop - start) * amt;
        },
        
        dist: function(x1, y1, x2, y2) {
            return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
        },
        
        // Mock color function
        color: function(r, g, b, a) {
            return { r: r || 0, g: g || 0, b: b || 0, a: a !== undefined ? a : 255 };
        },
        
        red: function(c) { return c ? (c.r || 0) : 0; },
        green: function(c) { return c ? (c.g || 0) : 0; },
        blue: function(c) { return c ? (c.b || 0) : 0; },
        alpha: function(c) { return c ? (c.a !== undefined ? c.a : 255) : 255; },
        
        // Mock drawing functions (no-ops)
        fill: function() {},
        noFill: function() {},
        stroke: function() {},
        noStroke: function() {},
        strokeWeight: function() {},
        rect: function() {},
        ellipse: function() {},
        line: function() {},
        arc: function() {},
        push: function() {},
        pop: function() {},
        translate: function() {},
        rotate: function() {},
        scale: function() {},
        colorMode: function() {},
        drawingContext: { setLineDash: function() {} },
        frameCount: 0,
        
        // Mock window
        window: {},
        
        // Grid constants and state
        GRID_SIZE: 16,
        CELL_SIZE: 28,
        CANVAS_SIZE: 16 * 28,
        
        TILE_EMPTY: 0,
        TILE_BURROW: 1,
        TILE_FOOD: 2,
        TILE_MEAT: 3,
        TILE_BLOCKED_BURROW: 4,
        TILE_ROCK: 5,
        
        COLOR_EMPTY: null,
        COLOR_EMPTY_ALT: null,
        COLOR_BURROW: null,
        COLOR_FOOD: null,
        COLOR_MEAT: null,
        COLOR_ROCK: null,
        
        grid: [],
        burrows: [],
        foodPositions: [],
        occupancyGrid: [],
        FOOD_ANIMATION_DURATION: 15,
        
        // Meemop constants and state
        meemops: [],
        FOOD_NEEDED: 1,
        FOOD_TO_REPRODUCE: 2,
        
        STATE_ASLEEP: 'ASLEEP',
        STATE_STOCKPILE: 'STOCKPILE',
        STATE_FORAGE: 'FORAGE',
        STATE_WANDER: 'WANDER',
        STATE_RETURN_HOME: 'RETURN_HOME',
        STATE_FLEE: 'FLEE',
        STATE_HUNT: 'HUNT',
        
        // Sketch state
        currentCycle: 1,
        currentTurn: 1,
        TURNS_PER_CYCLE: 5,
        isPlaying: false,
        turnOrder: [],
        turnDirection: 1,
        currentTurnIndex: 0,
        roundTripCount: 0,
        FOOD_PER_CYCLE: 20,
        FOOD_RANDOM_RANGE: 5,
        INITIAL_MEEMOPS: 6,
        animationMode: 'sequential',
        ANIMATION_SPEED: 1.0,
        isPlayingAnimation: false,
        animationQueue: [],
        currentAnimatingIndex: 0,
        shouldCompleteCycle: false,
        headlessMode: true,
        
        // PRNG state
        prngState: 0,
        seededRandomFunction: null
    };
    
    return context;
}

// ============================================================================
// Load and execute simulation code in context
// ============================================================================

function loadSimulation(context) {
    // Create VM context
    vm.createContext(context);
    
    // Helper to convert let/const/class to var for VM compatibility
    // (let/const/class declarations in VM scripts don't become context properties)
    function convertToVar(code) {
        // Convert top-level let/const declarations to var
        let result = code
            .replace(/^let /gm, 'var ')
            .replace(/^const /gm, 'var ');
        
        // Convert class declarations to var assignments
        // class Foo { ... } becomes var Foo = class Foo { ... }
        result = result.replace(/^class (\w+)/gm, 'var $1 = class $1');
        
        return result;
    }
    
    // Load random.js
    let randomCode = fs.readFileSync('random.js', 'utf8');
    randomCode = convertToVar(randomCode);
    vm.runInContext(randomCode, context, { filename: 'random.js' });
    
    // Load grid.js
    let gridCode = fs.readFileSync('grid.js', 'utf8');
    gridCode = convertToVar(gridCode);
    vm.runInContext(gridCode, context, { filename: 'grid.js' });
    
    // Load meemop.js  
    let meemopCode = fs.readFileSync('meemop.js', 'utf8');
    meemopCode = convertToVar(meemopCode);
    vm.runInContext(meemopCode, context, { filename: 'meemop.js' });
    
    // Add sketch.js functions needed for tests (already using var)
    const sketchFunctions = `
        // Initialize turn order function
        function initializeTurnOrder() {
            turnOrder = [];
            for (var i = 0; i < meemops.length; i++) {
                if (!meemops[i].isDead && !meemops[i].isDying) {
                    turnOrder.push(i);
                }
            }
            
            // Shuffle the array
            for (var i = turnOrder.length - 1; i > 0; i--) {
                var j = randomInt(0, i);
                var temp = turnOrder[i];
                turnOrder[i] = turnOrder[j];
                turnOrder[j] = temp;
            }
            
            // Pick random starting position
            if (turnOrder.length > 0) {
                currentTurnIndex = randomInt(0, turnOrder.length - 1);
            } else {
                currentTurnIndex = 0;
            }
            
            turnDirection = 1;
            roundTripCount = 0;
        }

        // End cycle function
        function endCycle() {
            var allOffspring = [];
            
            for (var k = 0; k < meemops.length; k++) {
                var meemop = meemops[k];
                var offspring = meemop.endCycle(currentCycle, currentTurn);
                for (var m = 0; m < offspring.length; m++) {
                    allOffspring.push(offspring[m]);
                }
            }
            
            meemops = meemops.filter(function(m) { return !m.isDead && !m.isDying; });
            for (var n = 0; n < allOffspring.length; n++) {
                meemops.push(allOffspring[n]);
            }
            
            initializeTurnOrder();
            spawnFood(FOOD_PER_CYCLE + randomInt(0, FOOD_RANDOM_RANGE - 1));
            
            currentCycle++;
            currentTurn = 1;
        }
    `;
    vm.runInContext(sketchFunctions, context, { filename: 'sketch-functions.js' });
    
    return context;
}

// ============================================================================
// Test execution functions
// ============================================================================

function initializeFromSetup(ctx, setup) {
    // Apply seed
    ctx.seedRandom(setup.seed);
    
    // Set grid size if provided
    if (setup.gridSize !== undefined) {
        ctx.GRID_SIZE = setup.gridSize;
        ctx.CANVAS_SIZE = ctx.GRID_SIZE * ctx.CELL_SIZE;
    }
    
    // Set turns per cycle if provided
    if (setup.turnsPerCycle !== undefined) {
        ctx.TURNS_PER_CYCLE = setup.turnsPerCycle;
    }
    
    // Initialize grid (without food)
    ctx.initGrid(0);
    
    // Clear all mee-mops
    ctx.clearMeemops();
    
    // Place food
    for (let food of setup.food || []) {
        if (ctx.isValidPosition(food.x, food.y) && ctx.getTile(food.x, food.y) === ctx.TILE_EMPTY) {
            ctx.grid[food.x][food.y] = ctx.TILE_FOOD;
            ctx.foodPositions.push({ x: food.x, y: food.y });
        }
    }
    
    // Place meat
    for (let meat of setup.meat || []) {
        if (ctx.isValidPosition(meat.x, meat.y) && ctx.getTile(meat.x, meat.y) === ctx.TILE_EMPTY) {
            ctx.grid[meat.x][meat.y] = ctx.TILE_MEAT;
            ctx.foodPositions.push({ 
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
        if (ctx.isValidPosition(rock.x, rock.y) && ctx.getTile(rock.x, rock.y) === ctx.TILE_EMPTY) {
            ctx.grid[rock.x][rock.y] = ctx.TILE_ROCK;
        }
    }
    
    // CRITICAL: The test recorder saves the seed AFTER meemops were already created.
    // So in the browser, the PRNG state at recording start reflects the state AFTER
    // all meemop visual properties (color, tint, etc.) were generated.
    // We must NOT consume any random values during meemop creation in the test runner
    // to keep the PRNG state exactly matching the browser.
    
    // Save original random functions
    let originalRandomFloat = ctx.randomFloat;
    let originalRandomInt = ctx.randomInt;
    let originalRandomChoice = ctx.randomChoice;
    let originalRandom = ctx.random;
    
    // Stub random functions to return fixed values WITHOUT consuming PRNG state
    ctx.randomFloat = function(min, max) {
        if (min === undefined) return 0.5;
        if (max === undefined) return min * 0.5;
        return (min + max) / 2;
    };
    ctx.randomInt = function(min, max) {
        if (min === undefined) return 0;
        if (max === undefined) { max = min; min = 0; }
        return Math.floor((min + max) / 2);
    };
    ctx.randomChoice = function(arr) {
        return arr && arr.length > 0 ? arr[0] : undefined;
    };
    ctx.random = function() {
        return 0.5;
    };
    
    // Create mee-mops from setup (using stubbed random)
    for (let mData of setup.meemops || []) {
        let traits = {
            ...mData.traits,
            ...mData.binaryTraits,
            // Provide tint to avoid random generation in constructor
            tint: { r: 0, g: 0, b: 0 }
        };
        
        let meemop = new ctx.Meemop(
            mData.x,
            mData.y,
            mData.homeX !== undefined ? mData.homeX : mData.x,
            mData.homeY !== undefined ? mData.homeY : mData.y,
            traits
        );
        
        // Skip birth animation in tests
        meemop.isBeingBorn = false;
        
        // Set initial food if provided
        if (mData.food !== undefined) {
            meemop.food = mData.food;
        }
        
        // Set initial state
        if (mData.isHome !== undefined) {
            meemop.isHome = mData.isHome;
        }
        
        // Store test ID for comparison
        meemop._testId = mData.id;
        
        ctx.meemops.push(meemop);
    }
    
    // Use saved turn order if available (for exact replay)
    // Otherwise fall back to sequential order
    if (setup.turnOrder && setup.turnOrder.length > 0) {
        ctx.turnOrder = [...setup.turnOrder];
        ctx.currentTurnIndex = setup.currentTurnIndex || 0;
        ctx.turnDirection = setup.turnDirection || 1;
    } else {
        // Fallback: simple sequential order (won't match browser exactly)
        ctx.turnOrder = [];
        for (let i = 0; i < ctx.meemops.length; i++) {
            ctx.turnOrder.push(i);
        }
        ctx.currentTurnIndex = 0;
        ctx.turnDirection = 1;
    }
    ctx.roundTripCount = 0;
    
    // NOW restore original random functions (for actual simulation)
    ctx.randomFloat = originalRandomFloat;
    ctx.randomInt = originalRandomInt;
    ctx.randomChoice = originalRandomChoice;
    ctx.random = originalRandom;
    
    // Reset cycle and turn
    ctx.currentCycle = 1;
    ctx.currentTurn = 1;
}

function stepTurnHeadless(ctx) {
    // Decompose old meat
    ctx.decomposeMeat(ctx.currentCycle, ctx.currentTurn);
    
    // Execute all mee-mops
    if (ctx.turnOrder.length > 0) {
        let index = ctx.currentTurnIndex;
        let lastProcessedIndex = index;
        
        for (let i = 0; i < ctx.turnOrder.length; i++) {
            let meemopIndex = ctx.turnOrder[index];
            
            if (meemopIndex >= 0 && meemopIndex < ctx.meemops.length && 
                ctx.meemops[meemopIndex] && !ctx.meemops[meemopIndex].isDead && !ctx.meemops[meemopIndex].isDying) {
                ctx.meemops[meemopIndex].takeTurn(ctx.currentTurn, true);
            }
            
            lastProcessedIndex = index;
            index += ctx.turnDirection;
            
            if (index >= ctx.turnOrder.length) {
                index = 0;
            } else if (index < 0) {
                index = ctx.turnOrder.length - 1;
            }
        }
        
        ctx.currentTurnIndex = lastProcessedIndex;
        
        if (ctx.turnDirection === 1 && lastProcessedIndex === ctx.turnOrder.length - 1) {
            ctx.turnDirection = -1;
            ctx.roundTripCount++;
        } else if (ctx.turnDirection === -1 && lastProcessedIndex === 0) {
            ctx.roundTripCount++;
            ctx.initializeTurnOrder();
        }
    }
    
    // Note: Turn increment and endCycle are handled by the caller
    // to allow state capture before food is reset
}

function captureCurrentState(ctx) {
    let meemopsData = [];
    for (let m of ctx.meemops) {
        if (m.isDead || m.isDying) continue;
        
        meemopsData.push({
            id: m._testId || `m${ctx.meemops.indexOf(m)}`,
            x: m.x,
            y: m.y,
            food: m.food,
            isHome: m.isHome,
            isDead: false
        });
    }
    
    let foodData = [];
    let meatData = [];
    for (let food of ctx.foodPositions) {
        if (food.animating || food.pendingCollection) continue;
        if (food.isMeat) {
            meatData.push({ x: food.x, y: food.y });
        } else {
            foodData.push({ x: food.x, y: food.y });
        }
    }
    
    return {
        cycle: ctx.currentCycle,
        turn: ctx.currentTurn,
        meemops: meemopsData,
        food: foodData,
        meat: meatData,
        totalAlive: ctx.meemops.filter(m => !m.isDead && !m.isDying).length,
        totalDead: ctx.meemops.filter(m => m.isDead || m.isDying).length
    };
}

function compareStates(expected, actual, stepLabel) {
    let differences = [];
    
    if (expected.meemops && actual.meemops) {
        // Create maps by ID
        let expectedMap = new Map();
        for (let m of expected.meemops) {
            expectedMap.set(m.id, m);
        }
        
        let actualMap = new Map();
        for (let m of actual.meemops) {
            actualMap.set(m.id, m);
        }
        
        // Check expected mee-mops
        for (let [id, expectedM] of expectedMap) {
            let actualM = actualMap.get(id);
            if (!actualM) {
                differences.push({
                    step: stepLabel,
                    type: 'meemop_missing',
                    id: id
                });
                continue;
            }
            
            if (actualM.x !== expectedM.x || actualM.y !== expectedM.y) {
                differences.push({
                    step: stepLabel,
                    type: 'meemop_position',
                    id: id,
                    expected: { x: expectedM.x, y: expectedM.y },
                    actual: { x: actualM.x, y: actualM.y }
                });
            }
            
            if (actualM.food !== expectedM.food) {
                differences.push({
                    step: stepLabel,
                    type: 'meemop_food',
                    id: id,
                    expected: expectedM.food,
                    actual: actualM.food
                });
            }
            
            if (actualM.isHome !== expectedM.isHome) {
                differences.push({
                    step: stepLabel,
                    type: 'meemop_home',
                    id: id,
                    expected: expectedM.isHome,
                    actual: actualM.isHome
                });
            }
        }
        
        // Check for unexpected mee-mops (but only report if IDs don't match)
        for (let [id, actualM] of actualMap) {
            if (!expectedMap.has(id)) {
                // Don't flag as error if we just have different ID naming
                // This can happen with offspring
            }
        }
    }
    
    return differences;
}

function compareCycleSummary(expected, actual, afterCycle) {
    let differences = [];
    
    if (expected.totalAlive !== actual.totalAlive) {
        differences.push({
            cycle: afterCycle,
            type: 'totalAlive',
            expected: expected.totalAlive,
            actual: actual.totalAlive
        });
    }
    
    if (expected.totalDead !== actual.totalDead) {
        differences.push({
            cycle: afterCycle,
            type: 'totalDead',
            expected: expected.totalDead,
            actual: actual.totalDead
        });
    }
    
    return differences;
}

function runTest(testData) {
    let differences = [];
    
    try {
        // Create fresh context for each test
        const ctx = createSimulationContext();
        loadSimulation(ctx);
        
        // Initialize from setup
        initializeFromSetup(ctx, testData.setup);
        
        let targetCycles = testData.setup.targetCycles || 1;
        let maxTurns = 1000; // Safety limit
        let turnCount = 0;
        
        // If steps are provided, validate step-by-step
        if (testData.steps && testData.steps.length > 0) {
            // Find the max cycle in steps data
            let maxCycleInSteps = Math.max(...testData.steps.map(s => s.cycle));
            
            while (ctx.currentCycle <= maxCycleInSteps && turnCount < maxTurns) {
                turnCount++;
                
                // Store current cycle/turn before executing (since it advances after)
                let checkCycle = ctx.currentCycle;
                let checkTurn = ctx.currentTurn;
                
                // Execute the turn FIRST
                if (ctx.currentTurn <= ctx.TURNS_PER_CYCLE) {
                    stepTurnHeadless(ctx);
                } else {
                    break;
                }
                
                // CAPTURE STATE BEFORE incrementing turn (before endCycle might reset food)
                let actualState = captureCurrentState(ctx);
                actualState.cycle = checkCycle;
                actualState.turn = checkTurn;
                
                // Now find matching step(s) for the turn we just executed
                let matchingSteps = testData.steps.filter(s => 
                    s.cycle === checkCycle && s.turn === checkTurn
                );
                
                if (matchingSteps.length > 0) {
                    // Use the last matching step (final state after all mee-mops moved)
                    let expectedStep = matchingSteps[matchingSteps.length - 1];
                    let stepDiffs = compareStates(expectedStep, actualState, `C${checkCycle}T${checkTurn}`);
                    differences.push(...stepDiffs);
                }
                
                // NOW increment turn and handle cycle end
                ctx.currentTurn++;
                if (ctx.currentTurn > ctx.TURNS_PER_CYCLE) {
                    ctx.endCycle();
                    ctx.currentCycle++;
                    ctx.currentTurn = 1;
                }
                
                // Safety check
                if (differences.length > 50) {
                    differences.push({ type: 'too_many_differences', message: 'Stopped after 50 differences' });
                    break;
                }
            }
            
            if (turnCount >= maxTurns) {
                differences.push({ type: 'timeout', message: 'Max turns exceeded' });
            }
        }
        
        // Compare cycle summaries if provided
        if (testData.cycleSummaries && testData.cycleSummaries.length > 0) {
            for (let expectedSummary of testData.cycleSummaries) {
                // Re-initialize and run to that cycle
                const ctx2 = createSimulationContext();
                loadSimulation(ctx2);
                initializeFromSetup(ctx2, testData.setup);
                
                let safeTurns = 0;
                // Run to the end of the target cycle
                while (ctx2.currentCycle <= expectedSummary.afterCycle && safeTurns < maxTurns) {
                    safeTurns++;
                    stepTurnHeadless(ctx2);
                    
                    // Handle turn increment and cycle end
                    ctx2.currentTurn++;
                    if (ctx2.currentTurn > ctx2.TURNS_PER_CYCLE) {
                        ctx2.endCycle();
                        ctx2.currentCycle++;
                        ctx2.currentTurn = 1;
                    }
                }
                
                // Compare summary
                let actualSummary = {
                    totalAlive: ctx2.meemops.filter(m => !m.isDead && !m.isDying).length,
                    totalDead: ctx2.meemops.filter(m => m.isDead || m.isDying).length
                };
                
                let summaryDiffs = compareCycleSummary(expectedSummary, actualSummary, expectedSummary.afterCycle);
                differences.push(...summaryDiffs);
            }
        }
        
        return {
            passed: differences.length === 0,
            testName: testData.meta.name,
            differences: differences
        };
        
    } catch (error) {
        return {
            passed: false,
            testName: testData.meta.name,
            error: error.message,
            stack: error.stack
        };
    }
}

// ============================================================================
// Test loading and validation
// ============================================================================

function loadTestFile(filePath) {
    try {
        const content = fs.readFileSync(filePath, 'utf8');
        let jsonString = content.trim();
        
        if (jsonString.startsWith('```')) {
            const match = jsonString.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (match) {
                jsonString = match[1].trim();
            } else {
                throw new Error('Could not extract JSON from markdown code block');
            }
        }
        
        return { success: true, data: JSON.parse(jsonString) };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

function validateTestStructure(testData) {
    const errors = [];
    
    if (!testData.meta) errors.push('Missing "meta" field');
    else if (!testData.meta.name) errors.push('Missing "meta.name"');
    
    if (!testData.setup) errors.push('Missing "setup" field');
    else {
        if (testData.setup.seed === undefined) errors.push('Missing "setup.seed"');
        if (!Array.isArray(testData.setup.meemops)) errors.push('"setup.meemops" must be an array');
        if (!Array.isArray(testData.setup.food)) errors.push('"setup.food" must be an array');
    }
    
    return { isValid: errors.length === 0, errors };
}

function getTestFiles() {
    if (!fs.existsSync(TESTS_DIR)) {
        console.error(`❌ Tests directory "${TESTS_DIR}" not found`);
        process.exit(1);
    }
    
    const files = fs.readdirSync(TESTS_DIR);
    return files
        .filter(file => {
            if (file.endsWith('.json')) return true;
            if (file.endsWith('.md') && !file.toLowerCase().startsWith('readme')) return true;
            return false;
        })
        .map(file => path.join(TESTS_DIR, file))
        .sort();
}

// ============================================================================
// Main execution
// ============================================================================

console.log('🧪 Mee-mops Test Runner (Node.js - No Browser Required)');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const testFiles = getTestFiles();

if (testFiles.length === 0) {
    console.log(`⚠️  No test files found in "${TESTS_DIR}" directory`);
    process.exit(0);
}

console.log(`📁 Found ${testFiles.length} test file(s)\n`);

const results = {
    total: testFiles.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    needsRerecord: 0,
    details: []
};

for (let i = 0; i < testFiles.length; i++) {
    const filePath = testFiles[i];
    const fileName = path.basename(filePath);
    
    console.log(`[${i + 1}/${testFiles.length}] ${fileName}`);
    
    // Load test
    const loadResult = loadTestFile(filePath);
    if (!loadResult.success) {
        console.log(`   ❌ Load failed: ${loadResult.error}`);
        results.failed++;
        results.details.push({ file: fileName, status: 'failed', error: loadResult.error });
        console.log('');
        continue;
    }
    
    const testData = loadResult.data;
    
    // Display test info
    console.log(`   📋 ${testData.meta?.description || 'No description'}`);
    
    // Check skip/needsRerecord flags
    if (testData.meta?.skip) {
        console.log('   ⏭️  SKIPPED');
        results.skipped++;
        results.details.push({ file: fileName, status: 'skipped', name: testData.meta.name });
        console.log('');
        continue;
    }
    
    if (testData.meta?.needsRerecord) {
        console.log('   ⚠️  NEEDS RE-RECORD');
        results.needsRerecord++;
        results.details.push({ file: fileName, status: 'needsRerecord', name: testData.meta.name });
        console.log('');
        continue;
    }
    
    // Validate structure
    const validation = validateTestStructure(testData);
    if (!validation.isValid) {
        console.log('   ❌ Validation failed:');
        validation.errors.forEach(err => console.log(`      • ${err}`));
        results.failed++;
        results.details.push({ file: fileName, status: 'failed', errors: validation.errors });
        console.log('');
        continue;
    }
    
    // Run test
    const testResult = runTest(testData);
    
    if (testResult.error) {
        console.log(`   ❌ Error: ${testResult.error}`);
        if (testResult.stack) {
            console.log(`      ${testResult.stack.split('\n').slice(0, 3).join('\n      ')}`);
        }
        results.failed++;
        results.details.push({ file: fileName, status: 'failed', error: testResult.error });
    } else if (testResult.passed) {
        console.log('   ✅ PASSED');
        results.passed++;
        results.details.push({ file: fileName, status: 'passed', name: testData.meta.name });
    } else {
        console.log(`   ❌ FAILED - ${testResult.differences.length} difference(s):`);
        const showCount = Math.min(testResult.differences.length, 5);
        for (let j = 0; j < showCount; j++) {
            const diff = testResult.differences[j];
            if (diff.step) {
                console.log(`      • [${diff.step}] ${diff.type}: expected ${JSON.stringify(diff.expected)}, got ${JSON.stringify(diff.actual)}`);
            } else if (diff.cycle) {
                console.log(`      • [Cycle ${diff.cycle}] ${diff.type}: expected ${diff.expected}, got ${diff.actual}`);
            } else {
                console.log(`      • ${diff.type}: ${JSON.stringify(diff)}`);
            }
        }
        if (testResult.differences.length > 5) {
            console.log(`      ... and ${testResult.differences.length - 5} more`);
        }
        results.failed++;
        results.details.push({ 
            file: fileName, 
            status: 'failed', 
            name: testData.meta.name,
            differences: testResult.differences 
        });
    }
    
    console.log('');
}

// Print summary
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('📋 Test Summary');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`Total:    ${results.total}`);
console.log(`✅ Passed: ${results.passed}`);
console.log(`❌ Failed: ${results.failed}`);
console.log(`⏭️  Skipped: ${results.skipped}`);
console.log(`⚠️  Needs re-record: ${results.needsRerecord}`);
console.log('');

if (results.failed > 0) {
    console.log('❌ Failed Tests:');
    results.details
        .filter(r => r.status === 'failed')
        .forEach(r => {
            console.log(`   • ${r.file}`);
            if (r.error) console.log(`     Error: ${r.error}`);
            if (r.errors) r.errors.forEach(e => console.log(`     - ${e}`));
        });
    console.log('');
}

// Exit with appropriate code
process.exit(results.failed > 0 ? 1 : 0);
