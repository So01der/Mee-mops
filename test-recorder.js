// test-recorder.js - Test recording system for deterministic replay testing

// Recording state
let isRecording = false;
let recordingData = null;
let recordingStartState = null;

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
    
    // Initialize recording data
    recordingData = {
        startCycle: currentCycle,
        startTurn: currentTurn,
        expectedOutcomes: []
    };
    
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
        outcomes: recordingData.expectedOutcomes
    };
    
    // Clear recording state
    recordingData = null;
    recordingStartState = null;
    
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
        meemops: meemopsData,
        food: foodData,
        meat: foodData.filter(f => f.isMeat),
        rocks: rockData
    };
}

/**
 * Capture outcome snapshot at end of cycle
 * Called from endCycle() in sketch.js
 * @param {number} cycleNumber - The cycle that just ended
 * @param {number} reproductionCount - Number of reproductions that occurred (passed from endCycle)
 */
function captureOutcome(cycleNumber, reproductionCount = 0) {
    if (!isRecording || !recordingData) return;
    
    // Gather current mee-mop states
    let meemopsData = [];
    let totalAlive = 0;
    let totalDead = 0;
    
    // Create a map of mee-mops by their position in the initial state
    // We'll assign IDs based on their order, trying to match with initial state where possible
    // For new mee-mops (offspring), we'll assign new IDs
    let nextId = recordingStartState ? recordingStartState.meemops.length : 0;
    
    for (let i = 0; i < meemops.length; i++) {
        let m = meemops[i];
        
        if (m.isDead || m.isDying) {
            totalDead++;
        } else {
            totalAlive++;
            
            // Try to match with initial state mee-mop by position and traits
            // This is approximate - for exact matching, we'd need persistent IDs
            let id = `m${i}`;
            
            // If we have initial state, try to find matching mee-mop
            if (recordingStartState && i < recordingStartState.meemops.length) {
                id = recordingStartState.meemops[i].id;
            } else {
                // New mee-mop (offspring) - assign new ID
                id = `m${nextId++}`;
            }
            
            meemopsData.push({
                id: id,
                alive: true,
                food: m.food,
                isHome: m.isHome,
                x: m.x,
                y: m.y
            });
        }
    }
    
    // Use reproduction count passed from endCycle
    let reproductions = reproductionCount || 0;
    
    // Create outcome object
    let outcome = {
        afterCycle: cycleNumber,
        meemops: meemopsData,
        totalAlive: totalAlive,
        totalDead: totalDead,
        reproductions: reproductions
    };
    
    // Add to recording data
    recordingData.expectedOutcomes.push(outcome);
    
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
            let outcomesCount = recordingData ? recordingData.expectedOutcomes.length : 0;
            let cycleNum = (typeof currentCycle !== 'undefined') ? currentCycle : '?';
            let turnNum = (typeof currentTurn !== 'undefined') ? currentTurn : '?';
            statusDiv.innerHTML = `
                <div style="color: var(--accent-primary); font-weight: 600;">
                    <span style="display: inline-block; width: 10px; height: 10px; background: var(--accent-primary); border-radius: 50%; margin-right: 8px; animation: pulse 1s infinite;"></span>
                    Recording: Cycle ${cycleNum}, Turn ${turnNum}
                </div>
                <div style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">
                    Outcomes captured: ${outcomesCount}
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
 * Export test as markdown file with embedded JSON
 */
function exportTest() {
    // If not currently recording, check if we have recording data
    if (!isRecording) {
        if (!recordingData || !recordingStartState) {
            // No recording data - prompt user to start recording first
            if (!confirm('No recording data found. Would you like to export current state as a test setup (without outcomes)?')) {
                return;
            }
            // Use current state as setup
            recordingStartState = captureInitialState();
            recordingData = {
                startCycle: (typeof currentCycle !== 'undefined') ? currentCycle : 1,
                startTurn: (typeof currentTurn !== 'undefined') ? currentTurn : 1,
                expectedOutcomes: []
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
            meemops: recordingStartState.meemops.map(m => ({
                id: m.id,
                x: m.x,
                y: m.y,
                homeX: m.homeX,
                homeY: m.homeY,
                traits: m.traits,
                binaryTraits: m.binaryTraits
            })),
            food: recordingStartState.food.filter(f => !f.isMeat).map(f => ({ x: f.x, y: f.y })),
            meat: recordingStartState.meat ? recordingStartState.meat.map(m => ({ x: m.x, y: m.y })) : []
        },
        expectedOutcomes: recordingData ? recordingData.expectedOutcomes : []
    };
    
    // Generate markdown content
    let markdown = generateTestMarkdown(testName, description || 'Test case for mee-mop behavior', testJson);
    
    // Create download link
    let blob = new Blob([markdown], { type: 'text/markdown' });
    let url = URL.createObjectURL(blob);
    let a = document.createElement('a');
    a.href = url;
    a.download = testName + '.md';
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

/**
 * Generate markdown content for test file
 */
function generateTestMarkdown(name, description, testJson) {
    // Format test name for display
    let displayName = name.split('-').map(word => 
        word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
    
    let markdown = `# Test: ${displayName}\n\n`;
    markdown += `## What We're Testing\n\n`;
    markdown += `${description}\n\n`;
    markdown += `## Setup\n\n`;
    
    // Add setup details
    markdown += `- **Seed**: ${testJson.setup.seed}\n`;
    markdown += `- **Turns per Cycle**: ${testJson.setup.turnsPerCycle}\n`;
    markdown += `- **Target Cycles**: ${testJson.setup.targetCycles}\n`;
    markdown += `- **Grid Size**: ${testJson.setup.gridSize || GRID_SIZE}\n`;
    markdown += `- **Initial Mee-mops**: ${testJson.setup.meemops.length}\n`;
    markdown += `- **Initial Food**: ${testJson.setup.food.length}\n`;
    markdown += `- **Initial Meat**: ${testJson.setup.meat ? testJson.setup.meat.length : 0}\n\n`;
    
    // Add mee-mop details
    if (testJson.setup.meemops.length > 0) {
        markdown += `### Mee-mops\n\n`;
        for (let m of testJson.setup.meemops) {
            markdown += `- **${m.id}**: Position (${m.x}, ${m.y}), Home (${m.homeX}, ${m.homeY})`;
            let traitList = [];
            for (let [trait, value] of Object.entries(m.traits)) {
                if (value !== 0) {
                    traitList.push(`${trait}: ${value > 0 ? '+' : ''}${value}`);
                }
            }
            for (let [trait, value] of Object.entries(m.binaryTraits)) {
                if (value) {
                    traitList.push(trait);
                }
            }
            if (traitList.length > 0) {
                markdown += `, Traits: ${traitList.join(', ')}`;
            }
            markdown += `\n`;
        }
        markdown += `\n`;
    }
    
    // Add food details
    if (testJson.setup.food.length > 0) {
        markdown += `### Food Positions\n\n`;
        for (let f of testJson.setup.food) {
            markdown += `- Plant food at (${f.x}, ${f.y})\n`;
        }
        markdown += `\n`;
    }
    
    if (testJson.setup.meat && testJson.setup.meat.length > 0) {
        markdown += `### Meat Positions\n\n`;
        for (let m of testJson.setup.meat) {
            markdown += `- Meat at (${m.x}, ${m.y})\n`;
        }
        markdown += `\n`;
    }
    
    markdown += `## Expected Behavior\n\n`;
    markdown += `After ${testJson.setup.targetCycles} cycle(s), the following outcomes are expected:\n\n`;
    
    if (testJson.expectedOutcomes.length === 0) {
        markdown += `*No outcomes recorded yet. Run the simulation and capture outcomes.*\n\n`;
    } else {
        for (let outcome of testJson.expectedOutcomes) {
            markdown += `### After Cycle ${outcome.afterCycle}\n\n`;
            markdown += `- **Total Alive**: ${outcome.totalAlive}\n`;
            markdown += `- **Total Dead**: ${outcome.totalDead}\n`;
            markdown += `- **Reproductions**: ${outcome.reproductions}\n\n`;
            
            if (outcome.meemops.length > 0) {
                markdown += `**Mee-mop States:**\n\n`;
                for (let m of outcome.meemops) {
                    markdown += `- **${m.id}**: Alive: ${m.alive}, Food: ${m.food}, At Home: ${m.isHome}, Position: (${m.x}, ${m.y})\n`;
                }
                markdown += `\n`;
            }
        }
    }
    
    markdown += `## Recording\n\n`;
    markdown += `\`\`\`json\n`;
    markdown += JSON.stringify(testJson, null, 2);
    markdown += `\n\`\`\`\n`;
    
    return markdown;
}

