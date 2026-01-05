// test-recorder.js - Test recording system for deterministic replay testing

// Recording state
let isRecording = false;
let recordingData = null;
let recordingStartState = null;
let meemopIdMap = new Map(); // Map from mee-mop objects to their IDs

/**
 * Start recording a test run
 */
function startRecording() {
    if (isRecording) {
        console.warn('Recording already in progress');
        return;
    }
    
    // Only allow recording in editor mode
    if (!editorEnabled) {
        alert('Please enable Editor mode before starting recording.');
        return;
    }
    
    isRecording = true;
    
    // Capture initial state snapshot
    recordingStartState = captureInitialState();
    
    // Initialize mee-mop ID mapping
    meemopIdMap.clear();
    for (let i = 0; i < meemops.length; i++) {
        let m = meemops[i];
        if (!m.isDead && !m.isDying) {
            meemopIdMap.set(m, recordingStartState.meemops[i].id);
        }
    }
    
    // Initialize recording data
    recordingData = {
        startCycle: currentCycle,
        startTurn: currentTurn,
        steps: [],
        cycleSummaries: []
    };
    
    // Capture initial step (before any turns)
    captureStep(currentCycle, currentTurn);
    
    // Update UI
    updateRecordingUI();
    
    console.log('Recording started');
}

/**
 * Stop recording and return the complete recording data
 */
function stopRecording() {
    if (!isRecording) {
        console.warn('No recording in progress');
        return null;
    }
    
    isRecording = false;
    
    // Finalize recording data
    let finalData = {
        startState: recordingStartState,
        steps: recordingData.steps,
        cycleSummaries: recordingData.cycleSummaries
    };
    
    // Clear recording state
    recordingData = null;
    recordingStartState = null;
    meemopIdMap.clear();
    
    // Update UI
    updateRecordingUI();
    
    console.log('Recording stopped');
    
    return finalData;
}

/**
 * Capture initial state snapshot
 */
function captureInitialState() {
    // Gather mee-mops with their traits and IDs
    let meemopsData = [];
    for (let i = 0; i < meemops.length; i++) {
        let m = meemops[i];
        if (m.isDead || m.isDying) continue;
        
        meemopsData.push({
            id: `m${i}`,
            x: m.x,
            y: m.y,
            homeX: m.homeX,
            homeY: m.homeY,
            food: m.food,
            traits: { ...m.traits },
            binaryTraits: { ...m.binaryTraits }
        });
    }
    
    // Gather food positions
    let foodData = [];
    for (let food of foodPositions) {
        if (food.animating || food.pendingCollection) continue;
        if (food.isMeat) {
            foodData.push({ x: food.x, y: food.y, isMeat: true });
        } else {
            foodData.push({ x: food.x, y: food.y });
        }
    }
    
    // Gather rock positions
    let rockData = [];
    for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
            if (grid[x][y] === TILE_ROCK) {
                rockData.push({ x: x, y: y });
            }
        }
    }
    
    return {
        seed: getSeed(),
        turnsPerCycle: TURNS_PER_CYCLE,
        targetCycles: getTargetCycles(),
        gridSize: GRID_SIZE,
        // Save turn order state for deterministic replay
        turnOrder: turnOrder ? [...turnOrder] : [],
        turnDirection: turnDirection || 1,
        currentTurnIndex: currentTurnIndex || 0,
        meemops: meemopsData,
        food: foodData.filter(f => !f.isMeat),
        meat: foodData.filter(f => f.isMeat),
        rocks: rockData
    };
}

/**
 * Capture step snapshot after each turn
 * Called from stepTurn() in sketch.js
 * @param {number} cycleNumber - Current cycle number
 * @param {number} turnNumber - Current turn number
 */
function captureStep(cycleNumber, turnNumber) {
    if (!isRecording || !recordingData) return;
    
    // Gather current mee-mop states
    let meemopsData = [];
    let events = [];
    
    for (let m of meemops) {
        if (m.isDead || m.isDying) {
            // Dead mee-mops are not included in step data
            // Their death is recorded as an event
            continue;
        }
        
        // Get ID for this mee-mop
        let id = meemopIdMap.get(m);
        if (!id) {
            // New mee-mop (offspring) - assign new ID
            let nextId = recordingStartState.meemops.length + recordingData.steps.reduce((count, step) => {
                return count + (step.events ? step.events.filter(e => e.type === 'reproduction').length : 0);
            }, 0);
            id = `m${nextId}`;
            meemopIdMap.set(m, id);
        }
        
        meemopsData.push({
            id: id,
            x: m.x,
            y: m.y,
            food: m.food,
            isHome: m.isHome,
            isDead: false
        });
    }
    
    // Gather current food positions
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
    
    // Create step object
    let step = {
        cycle: cycleNumber,
        turn: turnNumber,
        meemops: meemopsData,
        food: foodData,
        meat: meatData,
        events: events // Events will be populated by event tracking functions
    };
    
    // Add to recording data
    recordingData.steps.push(step);
    
    // Update UI
    updateRecordingUI();
}

/**
 * Record an event during a step (death, reproduction, food collection, etc.)
 * @param {string} eventType - Type of event: 'death', 'reproduction', 'foodCollected', etc.
 * @param {Object} eventData - Event-specific data
 */
function recordEvent(eventType, eventData) {
    if (!isRecording || !recordingData || recordingData.steps.length === 0) return;
    
    let currentStep = recordingData.steps[recordingData.steps.length - 1];
    if (!currentStep.events) {
        currentStep.events = [];
    }
    
    currentStep.events.push({
        type: eventType,
        ...eventData
    });
}

/**
 * Capture cycle summary at end of cycle
 * Called from endCycle() in sketch.js
 * @param {number} cycleNumber - The cycle that just ended
 * @param {number} reproductionCount - Number of reproductions that occurred
 */
function captureCycleSummary(cycleNumber, reproductionCount = 0) {
    if (!isRecording || !recordingData) return;
    
    // Count alive and dead mee-mops
    let totalAlive = 0;
    let totalDead = 0;
    
    for (let m of meemops) {
        if (m.isDead || m.isDying) {
            totalDead++;
        } else {
            totalAlive++;
        }
    }
    
    // Create cycle summary
    let summary = {
        afterCycle: cycleNumber,
        totalAlive: totalAlive,
        totalDead: totalDead,
        reproductions: reproductionCount
    };
    
    // Add to recording data
    recordingData.cycleSummaries.push(summary);
    
    // Update UI
    updateRecordingUI();
}

/**
 * Get target cycles from editor panel
 */
function getTargetCycles() {
    let input = document.getElementById('editor-target-cycles-input');
    if (input) {
        let value = parseInt(input.value, 10);
        if (!isNaN(value) && value > 0) {
            return value;
        }
    }
    return 1; // Default to 1 cycle
}

/**
 * Update recording UI elements
 */
function updateRecordingUI() {
    // Update recording status display
    let statusDiv = document.getElementById('recording-status');
    if (statusDiv) {
        if (isRecording) {
            let stepsCount = recordingData ? recordingData.steps.length : 0;
            let cycleNum = (typeof currentCycle !== 'undefined') ? currentCycle : '?';
            let turnNum = (typeof currentTurn !== 'undefined') ? currentTurn : '?';
            statusDiv.innerHTML = `
                <div style="color: var(--accent-primary); font-weight: 600;">
                    <span style="display: inline-block; width: 10px; height: 10px; background: var(--accent-primary); border-radius: 50%; margin-right: 8px; animation: pulse 1s infinite;"></span>
                    Recording: Cycle ${cycleNum}, Turn ${turnNum}
                </div>
                <div style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">
                    Steps captured: ${stepsCount}
                </div>
            `;
            statusDiv.style.display = 'block';
        } else {
            statusDiv.style.display = 'none';
        }
    }
    
    // Update recording buttons
    let startBtn = document.getElementById('btn-start-recording');
    let stopBtn = document.getElementById('btn-stop-recording');
    
    if (startBtn) {
        let editorEnabledState = (typeof editorEnabled !== 'undefined') ? editorEnabled : false;
        startBtn.disabled = isRecording || !editorEnabledState;
        startBtn.style.display = isRecording ? 'none' : 'block';
    }
    
    if (stopBtn) {
        stopBtn.style.display = isRecording ? 'block' : 'none';
    }
}

/**
 * Export test as JSON file
 */
function exportTest() {
    // If not currently recording, check if we have recording data
    if (!isRecording) {
        if (!recordingData || !recordingStartState) {
            // No recording data - prompt user to start recording first
            if (!confirm('No recording data found. Would you like to export current state as a test setup (without steps)?')) {
                return;
            }
            // Use current state as setup
            recordingStartState = captureInitialState();
            recordingData = {
                startCycle: (typeof currentCycle !== 'undefined') ? currentCycle : 1,
                startTurn: (typeof currentTurn !== 'undefined') ? currentTurn : 1,
                steps: [],
                cycleSummaries: []
            };
        }
    }
    
    // Prompt for test name and description
    let testName = prompt('Enter test name (kebab-case, e.g., "basic-survival"):', 'test-' + Date.now());
    if (!testName) {
        return; // User cancelled
    }
    
    let description = prompt('Enter test description:', 'Test case for mee-mop behavior');
    if (description === null) {
        return; // User cancelled
    }
    
    // Generate test JSON object
    let testJson = {
        meta: {
            name: testName,
            description: description || 'Test case for mee-mop behavior',
            created: new Date().toISOString().split('T')[0], // YYYY-MM-DD format
            version: 1,
            skip: false,
            needsRerecord: false
        },
        setup: {
            seed: recordingStartState.seed,
            turnsPerCycle: recordingStartState.turnsPerCycle,
            targetCycles: recordingStartState.targetCycles || 1,
            gridSize: recordingStartState.gridSize,
            // Include turn order for deterministic replay
            turnOrder: recordingStartState.turnOrder || [],
            turnDirection: recordingStartState.turnDirection || 1,
            currentTurnIndex: recordingStartState.currentTurnIndex || 0,
            meemops: recordingStartState.meemops.map(m => ({
                id: m.id,
                x: m.x,
                y: m.y,
                homeX: m.homeX,
                homeY: m.homeY,
                traits: m.traits,
                binaryTraits: m.binaryTraits
            })),
            food: recordingStartState.food.map(f => ({ x: f.x, y: f.y })),
            meat: recordingStartState.meat ? recordingStartState.meat.map(m => ({ x: m.x, y: m.y })) : []
        },
        steps: recordingData ? recordingData.steps : [],
        cycleSummaries: recordingData ? recordingData.cycleSummaries : []
    };
    
    // Export as JSON
    let jsonString = JSON.stringify(testJson, null, 2);
    
    // Create download link
    let blob = new Blob([jsonString], { type: 'application/json' });
    let url = URL.createObjectURL(blob);
    let a = document.createElement('a');
    a.href = url;
    a.download = testName + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    // If recording, stop it after export
    if (isRecording) {
        stopRecording();
    }
    
    console.log('Test exported:', testName);
}
