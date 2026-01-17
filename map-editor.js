// map-editor.js - Map editor for placing meemops, food, and configuring test scenarios

// Editor state
let editorEnabled = false;
let editorMode = 'select';  // 'select', 'meemop', 'food', 'meat', 'erase'
let selectedMeemop = null;   // Currently selected mee-mop (shared between debug and editor)
let hoveredGridX = -1;       // Grid X position under cursor
let hoveredGridY = -1;       // Grid Y position under cursor

/**
 * Toggle editor mode on/off
 */
function toggleEditor() {
    editorEnabled = !editorEnabled;
    
    // Pause simulation when enabling editor
    if (editorEnabled) {
        isPlaying = false;
        // updatePlayButton may not be defined yet if sketch.js hasn't loaded
        if (typeof updatePlayButton === 'function') {
            updatePlayButton();
        }
    }
    
    // Show/hide editor panel
    let panel = document.getElementById('editor-panel');
    if (panel) {
        panel.style.display = editorEnabled ? 'block' : 'none';
    }
    
    // Update editor button
    let btn = document.getElementById('btn-editor');
    if (btn) {
        if (editorEnabled) {
            btn.classList.add('active');
            btn.textContent = 'Editor ON';
        } else {
            btn.classList.remove('active');
            btn.textContent = 'Editor';
            // Deselect mee-mop when closing editor
            selectedMeemop = null;
            updateEditorPanel();
        }
    }
    
    // Update editor mode buttons
    updateEditorModeButtons();
    
    // Update recording UI (to enable/disable start button)
    if (typeof updateRecordingUI === 'function') {
        updateRecordingUI();
    }
}

/**
 * Set the current editor mode
 * @param {string} mode - Mode: 'select', 'meemop', 'food', 'meat', 'erase'
 */
function setEditorMode(mode) {
    if (!editorEnabled) return;
    
    editorMode = mode;
    
    // Deselect mee-mop when switching modes (except select mode)
    if (mode !== 'select') {
        selectedMeemop = null;
    }
    
    updateEditorModeButtons();
    updateEditorPanel();
}

/**
 * Update editor mode button active states
 */
function updateEditorModeButtons() {
    const modes = ['select', 'meemop', 'food', 'meat', 'rock', 'burrow', 'erase'];
    for (let mode of modes) {
        let btn = document.getElementById(`btn-editor-mode-${mode}`);
        if (btn) {
            if (mode === editorMode) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        }
    }
}

/**
 * Convert mouse position to grid coordinates
 * @param {number} mouseX - Mouse X position (screen coordinates)
 * @param {number} mouseY - Mouse Y position (screen coordinates)
 * @returns {Object} Grid coordinates {x, y} or null if outside grid
 */
function mouseToGrid(mouseX, mouseY) {
    // Get canvas element
    let canvas = document.querySelector('#canvas-container canvas');
    if (!canvas) return null;
    
    // Get canvas bounding rect (accounts for scroll/position)
    let rect = canvas.getBoundingClientRect();
    
    // Calculate relative position within canvas
    let relativeX = mouseX - rect.left;
    let relativeY = mouseY - rect.top;
    
    // Convert to grid coordinates
    let gridX = Math.floor(relativeX / CELL_SIZE);
    let gridY = Math.floor(relativeY / CELL_SIZE);
    
    // Check bounds
    if (gridX < 0 || gridX >= GRID_SIZE || gridY < 0 || gridY >= GRID_SIZE) {
        return null;
    }
    
    return { x: gridX, y: gridY };
}

/**
 * Handle grid click in editor mode
 * @param {number} canvasMouseX - Mouse X position relative to canvas (from p5.js mouseX)
 * @param {number} canvasMouseY - Mouse Y position relative to canvas (from p5.js mouseY)
 */
function handleEditorClick(canvasMouseX, canvasMouseY) {
    if (!editorEnabled) return;
    
    // Convert canvas-relative coordinates to grid coordinates
    let gridX = Math.floor(canvasMouseX / CELL_SIZE);
    let gridY = Math.floor(canvasMouseY / CELL_SIZE);
    
    // Check bounds
    if (gridX < 0 || gridX >= GRID_SIZE || gridY < 0 || gridY >= GRID_SIZE) {
        return;
    }
    
    let x = gridX;
    let y = gridY;
    
    switch (editorMode) {
        case 'select':
            // Click on mee-mop to select, click empty to deselect
            let clickedMeemop = findMeemopAt(x, y);
            if (clickedMeemop) {
                selectedMeemop = clickedMeemop;
            } else {
                selectedMeemop = null;
            }
            updateEditorPanel();
            break;
            
        case 'meemop':
            // Place new mee-mop at empty tile or burrow (not occupied, not on rocks)
            let tile = getTile(x, y);
            if ((tile === TILE_EMPTY || tile === TILE_BURROW) && !isOccupied(x, y)) {
                // Use this position as both spawn and home
                let meemop = new Meemop(x, y, x, y);
                meemops.push(meemop);
                // Update turn order to include new mee-mop
                initializeTurnOrder();
            }
            break;
            
        case 'food':
            // Place plant food at empty tile (not on rocks)
            if (getTile(x, y) === TILE_EMPTY) {
                grid[x][y] = TILE_FOOD;
                foodPositions.push({ x: x, y: y });
            }
            break;
            
        case 'meat':
            // Place meat at empty tile (not on rocks)
            if (getTile(x, y) === TILE_EMPTY) {
                grid[x][y] = TILE_MEAT;
                foodPositions.push({ x: x, y: y, isMeat: true, cyclePlaced: currentCycle, turnPlaced: currentTurn });
            }
            break;
            
        case 'rock':
            // Place rock at empty tile (rocks block everything)
            if (getTile(x, y) === TILE_EMPTY) {
                grid[x][y] = TILE_ROCK;
            }
            break;
            
        case 'burrow':
            // Place burrow at empty tile (not on rocks)
            if (getTile(x, y) === TILE_EMPTY) {
                setBurrow(x, y);
            } else if (getTile(x, y) === TILE_BURROW) {
                // Remove burrow if clicking on existing burrow
                grid[x][y] = TILE_EMPTY;
                burrows = burrows.filter(b => !(b.x === x && b.y === y));
            }
            break;
            
        case 'erase':
            // Remove food/meat/meemop/rock/burrow from tile
            // Check for mee-mop first
            let meemopToRemove = findMeemopAt(x, y);
            if (meemopToRemove) {
                // Remove mee-mop
                meemopToRemove.isDead = true;
                clearOccupied(x, y);
                meemops = meemops.filter(m => m !== meemopToRemove);
                initializeTurnOrder();
                if (selectedMeemop === meemopToRemove) {
                    selectedMeemop = null;
                    updateEditorPanel();
                }
            } else {
                let currentTile = getTile(x, y);
                if (currentTile === TILE_FOOD || currentTile === TILE_MEAT) {
                    // Remove food/meat
                    grid[x][y] = TILE_EMPTY;
                    foodPositions = foodPositions.filter(f => !(f.x === x && f.y === y));
                } else if (currentTile === TILE_ROCK) {
                    // Remove rock
                    grid[x][y] = TILE_EMPTY;
                } else if (currentTile === TILE_BURROW) {
                    // Remove burrow
                    grid[x][y] = TILE_EMPTY;
                    burrows = burrows.filter(b => !(b.x === x && b.y === y));
                }
            }
            break;
    }
    
    // Update stats after changes
    updateStats();
}

/**
 * Find mee-mop at grid position
 * @param {number} x - Grid X coordinate
 * @param {number} y - Grid Y coordinate
 * @returns {Meemop|null} Mee-mop at position or null
 */
function findMeemopAt(x, y) {
    for (let meemop of meemops) {
        if (meemop.isDead || meemop.isDying) continue;
        if (meemop.x === x && meemop.y === y) {
            return meemop;
        }
    }
    return null;
}

/**
 * Update editor panel display
 */
function updateEditorPanel() {
    let panel = document.getElementById('editor-panel');
    if (!panel) return;
    
    // Update selected mee-mop info
    let infoDiv = document.getElementById('editor-selected-info');
    if (infoDiv) {
        if (selectedMeemop) {
            let html = `
                <div class="editor-meemop-info">
                    <strong>Selected Mee-mop</strong><br>
                    Position: (${selectedMeemop.x}, ${selectedMeemop.y})<br>
                    Home: (${selectedMeemop.homeX}, ${selectedMeemop.homeY})<br>
                    Food: ${selectedMeemop.food}<br>
                    <button onclick="deleteSelectedMeemop()" class="editor-btn-danger" style="margin-top: 10px; padding: 6px 12px; font-size: 0.85rem;">Delete Mee-mop</button>
                </div>
            `;
            
            // Trait editor section (using debug panel styling)
            // Helper function for trait labels (same as debug panel)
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
            
            // Spectrum Traits (Editable) - same structure as debug panel
            html += '<div class="debug-section">';
            html += '<div class="debug-section-title">Spectrum Traits (Editable)</div>';
            for (let [traitName, value] of Object.entries(selectedMeemop.traits)) {
                html += `<div class="debug-item debug-editable">`;
                html += `<span class="debug-label">${traitName.charAt(0).toUpperCase() + traitName.slice(1)}:</span>`;
                html += `<select class="debug-trait-select" data-trait="${traitName}" onchange="updateMeemopTrait('${traitName}', this.value)">`;
                html += `<option value="-1" ${value === -1 ? 'selected' : ''}>-1 (${getTraitLabel(traitName, -1)})</option>`;
                html += `<option value="0" ${value === 0 ? 'selected' : ''}>0 (${getTraitLabel(traitName, 0)})</option>`;
                html += `<option value="1" ${value === 1 ? 'selected' : ''}>+1 (${getTraitLabel(traitName, 1)})</option>`;
                html += `</select>`;
                html += `<button onclick="removeMeemopTrait('${traitName}')" class="editor-trait-delete" title="Remove trait" style="margin-left: 8px;">×</button>`;
                html += `</div>`;
            }
            
            // Add new spectrum trait
            html += `<div class="debug-item debug-editable">`;
            html += `<span class="debug-label">Add:</span>`;
            html += `<select id="editor-add-spectrum-trait" class="debug-trait-select">`;
            html += `<option value="">Add Spectrum Trait...</option>`;
            const spectrumTraits = ['diet', 'speed', 'greed', 'sense', 'strength', 'fertility', 'immunity'];
            for (let trait of spectrumTraits) {
                if (!selectedMeemop.traits.hasOwnProperty(trait)) {
                    html += `<option value="${trait}">${trait.charAt(0).toUpperCase() + trait.slice(1)}</option>`;
                }
            }
            html += `</select>`;
            html += `<button onclick="addMeemopSpectrumTrait()" class="editor-trait-add" style="margin-left: 8px; padding: 4px 8px;">Add</button>`;
            html += `</div>`;
            html += '</div>';
            
            // Binary Traits (Editable) - same structure as debug panel
            html += '<div class="debug-section">';
            html += '<div class="debug-section-title">Binary Traits (Editable)</div>';
            html += '<div class="debug-binary-traits">';
            for (let [traitName, value] of Object.entries(selectedMeemop.binaryTraits)) {
                let displayName = traitName.charAt(0).toUpperCase() + traitName.slice(1).replace(/([A-Z])/g, ' $1').trim();
                html += `<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">`;
                html += `<label class="debug-checkbox-label">`;
                html += `<input type="checkbox" class="debug-trait-checkbox" data-trait="${traitName}" ${value ? 'checked' : ''} onchange="updateMeemopBinaryTrait('${traitName}', this.checked)">`;
                html += `<span class="debug-checkbox-text">${displayName}</span>`;
                html += `</label>`;
                html += `<button onclick="removeMeemopBinaryTrait('${traitName}')" class="editor-trait-delete" title="Remove trait">×</button>`;
                html += `</div>`;
            }
            
            // Add new binary trait
            html += `<div style="display: flex; align-items: center; gap: 8px; margin-top: 8px;">`;
            html += `<span class="debug-label" style="min-width: 60px;">Add:</span>`;
            html += `<select id="editor-add-binary-trait" class="debug-trait-select" style="flex: 1;">`;
            html += `<option value="">Add Binary Trait...</option>`;
            const binaryTraits = ['cannibalism', 'robber', 'timid', 'poisonous', 'venomous', 'nomadic', 'territorial', 'parasitic', 'scavenger', 'friendly', 'homeBound', 'smart', 'thickSkin', 'mutable', 'immutable', 'unstable', 'carnivorous', 'judo', 'antiVirus'];
            for (let trait of binaryTraits) {
                if (!selectedMeemop.binaryTraits.hasOwnProperty(trait)) {
                    let displayName = trait.charAt(0).toUpperCase() + trait.slice(1).replace(/([A-Z])/g, ' $1').trim();
                    html += `<option value="${trait}">${displayName}</option>`;
                }
            }
            html += `</select>`;
            html += `<button onclick="addMeemopBinaryTrait()" class="editor-trait-add" style="padding: 4px 8px;">Add</button>`;
            html += `</div>`;
            html += '</div>';
            html += '</div>';
            
            infoDiv.innerHTML = html;
        } else {
            infoDiv.innerHTML = '<div class="editor-placeholder">Click a mee-mop to select it</div>';
        }
    }
}

/**
 * Update a spectrum trait value for selected mee-mop
 */
function updateMeemopTrait(traitName, value) {
    if (!selectedMeemop) return;
    
    let numValue = parseInt(value, 10);
    if (isNaN(numValue) || numValue < -1 || numValue > 1) {
        console.error('Invalid trait value:', value);
        return;
    }
    
    selectedMeemop.traits[traitName] = numValue;
    updateEditorPanel();
}

/**
 * Update a binary trait value for selected mee-mop
 */
function updateMeemopBinaryTrait(traitName, value) {
    if (!selectedMeemop) return;
    
    selectedMeemop.binaryTraits[traitName] = Boolean(value);
    updateEditorPanel();
}

/**
 * Add a new spectrum trait to selected mee-mop
 */
function addMeemopSpectrumTrait() {
    if (!selectedMeemop) return;
    
    let select = document.getElementById('editor-add-spectrum-trait');
    if (!select) return;
    
    let traitName = select.value;
    if (!traitName) return;
    
    // Add trait with default value of 0
    selectedMeemop.traits[traitName] = 0;
    updateEditorPanel();
}

/**
 * Add a new binary trait to selected mee-mop
 */
function addMeemopBinaryTrait() {
    if (!selectedMeemop) return;
    
    let select = document.getElementById('editor-add-binary-trait');
    if (!select) return;
    
    let traitName = select.value;
    if (!traitName) return;
    
    // Add trait with default value of false
    selectedMeemop.binaryTraits[traitName] = false;
    updateEditorPanel();
}

/**
 * Remove a spectrum trait from selected mee-mop
 */
function removeMeemopTrait(traitName) {
    if (!selectedMeemop) return;
    
    delete selectedMeemop.traits[traitName];
    updateEditorPanel();
}

/**
 * Remove a binary trait from selected mee-mop
 */
function removeMeemopBinaryTrait(traitName) {
    if (!selectedMeemop) return;
    
    delete selectedMeemop.binaryTraits[traitName];
    updateEditorPanel();
}

/**
 * Delete the selected mee-mop
 */
function deleteSelectedMeemop() {
    if (!selectedMeemop) return;
    
    if (!confirm('Delete this mee-mop?')) {
        return;
    }
    
    // Remove mee-mop
    selectedMeemop.isDead = true;
    clearOccupied(selectedMeemop.x, selectedMeemop.y);
    meemops = meemops.filter(m => m !== selectedMeemop);
    initializeTurnOrder();
    
    // Deselect
    selectedMeemop = null;
    updateEditorPanel();
    updateStats();
}

/**
 * Clear all meemops, food, meat, and rocks (keeps burrows)
 */
function clearAll() {
    if (!confirm('Clear all meemops, food, meat, and rocks? This cannot be undone.')) {
        return;
    }
    
    // Remove all mee-mops
    clearMeemops();
    
    // Remove all food, meat, and rocks
    for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
            if (grid[x][y] === TILE_FOOD || grid[x][y] === TILE_MEAT || grid[x][y] === TILE_ROCK) {
                grid[x][y] = TILE_EMPTY;
            }
        }
    }
    foodPositions = [];
    
    // Deselect mee-mop
    selectedMeemop = null;
    
    // Update displays
    updateEditorPanel();
    updateStats();
    initializeTurnOrder();
}

/**
 * Update hovered grid position (for visual feedback)
 * @param {number} canvasMouseX - Mouse X position relative to canvas (from p5.js mouseX)
 * @param {number} canvasMouseY - Mouse Y position relative to canvas (from p5.js mouseY)
 */
function updateEditorHover(canvasMouseX, canvasMouseY) {
    if (!editorEnabled) {
        hoveredGridX = -1;
        hoveredGridY = -1;
        return;
    }
    
    // Convert canvas-relative coordinates to grid coordinates
    let gridX = Math.floor(canvasMouseX / CELL_SIZE);
    let gridY = Math.floor(canvasMouseY / CELL_SIZE);
    
    // Check bounds
    if (gridX >= 0 && gridX < GRID_SIZE && gridY >= 0 && gridY < GRID_SIZE) {
        hoveredGridX = gridX;
        hoveredGridY = gridY;
    } else {
        hoveredGridX = -1;
        hoveredGridY = -1;
    }
}

/**
 * Draw editor visual feedback (highlight hovered tile)
 */
function drawEditorFeedback() {
    if (!editorEnabled || hoveredGridX < 0 || hoveredGridY < 0) return;
    
    let screenX = hoveredGridX * CELL_SIZE;
    let screenY = hoveredGridY * CELL_SIZE;
    
    // Choose highlight color based on mode
    let highlightColor;
    switch (editorMode) {
        case 'select':
            highlightColor = color(255, 255, 255, 50);  // White, semi-transparent
            break;
        case 'meemop':
            highlightColor = color(150, 200, 255, 100);  // Light blue
            break;
        case 'food':
            highlightColor = color(124, 252, 0, 100);   // Green (food color)
            break;
        case 'meat':
            highlightColor = color(180, 60, 60, 100);   // Red (meat color)
            break;
        case 'rock':
            highlightColor = color(50, 50, 50, 150);   // Dark gray (rock color)
            break;
        case 'burrow':
            highlightColor = color(139, 90, 43, 100);   // Brown (burrow color)
            break;
        case 'erase':
            highlightColor = color(255, 100, 100, 100); // Red
            break;
        default:
            highlightColor = color(255, 255, 255, 50);
    }
    
    // Draw highlight rectangle
    fill(highlightColor);
    noStroke();
    rect(screenX, screenY, CELL_SIZE, CELL_SIZE);
    
    // Draw mode indicator in corner
    push();
    fill(255, 255, 255, 200);
    textAlign(LEFT, TOP);
    textSize(10);
    let modeLabel = editorMode.charAt(0).toUpperCase() + editorMode.slice(1);
    text(modeLabel, screenX + 2, screenY + 2);
    pop();
}

/**
 * Export current setup as JSON
 */
function exportSetup() {
    let setup = gatherSetupData();
    let json = JSON.stringify(setup, null, 2);
    
    // Create download link
    let blob = new Blob([json], { type: 'application/json' });
    let url = URL.createObjectURL(blob);
    let a = document.createElement('a');
    a.href = url;
    a.download = 'mee-mops-setup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Copy setup JSON to clipboard
 */
function copySetupToClipboard() {
    let setup = gatherSetupData();
    let json = JSON.stringify(setup, null, 2);
    
    navigator.clipboard.writeText(json).then(() => {
        alert('Setup JSON copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy to clipboard:', err);
        alert('Failed to copy to clipboard. Use Export instead.');
    });
}

/**
 * Gather current setup data
 */
function gatherSetupData() {
    // Gather mee-mops with their traits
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
        gridSize: GRID_SIZE,
        meemops: meemopsData,
        food: foodData,
        rocks: rockData
    };
}

/**
 * Import setup from JSON
 */
function importSetup() {
    let textarea = document.getElementById('editor-import-input');
    if (!textarea) return;
    
    let jsonText = textarea.value.trim();
    if (!jsonText) {
        alert('Please paste JSON into the text area.');
        return;
    }
    
    try {
        let setup = JSON.parse(jsonText);
        
        if (!confirm('Import this setup? This will replace the current simulation state.')) {
            return;
        }
        
        // Clear current state
        clearMeemops();
        for (let x = 0; x < GRID_SIZE; x++) {
            for (let y = 0; y < GRID_SIZE; y++) {
                if (grid[x][y] === TILE_FOOD || grid[x][y] === TILE_MEAT || grid[x][y] === TILE_ROCK) {
                    grid[x][y] = TILE_EMPTY;
                }
            }
        }
        foodPositions = [];
        
        // Apply seed if provided
        if (setup.seed !== undefined) {
            seedRandom(setup.seed);
            updateSeedDisplay();
        }
        
        // Apply grid size if provided and different
        if (setup.gridSize !== undefined && setup.gridSize !== GRID_SIZE) {
            GRID_SIZE = setup.gridSize;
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
            
            // Reinitialize grid
            initGrid(0); // Don't spawn food, we'll place it from import
        }
        
        // Apply turns per cycle if provided
        if (setup.turnsPerCycle !== undefined) {
            TURNS_PER_CYCLE = setup.turnsPerCycle;
            let turnsInput = document.getElementById('editor-turns-input');
            if (turnsInput) {
                turnsInput.value = TURNS_PER_CYCLE;
            }
        }
        
        // Place mee-mops
        if (setup.meemops) {
            for (let mData of setup.meemops) {
                let traits = {
                    ...mData.traits,
                    ...mData.binaryTraits
                };
                
                // Ensure position is valid
                if (mData.x >= 0 && mData.x < GRID_SIZE && mData.y >= 0 && mData.y < GRID_SIZE) {
                    let meemop = new Meemop(mData.x, mData.y, mData.homeX || mData.x, mData.homeY || mData.y, traits);
                    if (mData.food !== undefined) {
                        meemop.food = mData.food;
                    }
                    meemops.push(meemop);
                }
            }
        }
        
        // Place food and meat
        if (setup.food) {
            for (let foodData of setup.food) {
                if (foodData.x >= 0 && foodData.x < GRID_SIZE && foodData.y >= 0 && foodData.y < GRID_SIZE) {
                    if (foodData.isMeat) {
                        grid[foodData.x][foodData.y] = TILE_MEAT;
                        foodPositions.push({ 
                            x: foodData.x, 
                            y: foodData.y, 
                            isMeat: true, 
                            cyclePlaced: currentCycle, 
                            turnPlaced: currentTurn 
                        });
                    } else {
                        grid[foodData.x][foodData.y] = TILE_FOOD;
                        foodPositions.push({ x: foodData.x, y: foodData.y });
                    }
                }
            }
        }
        
        // Place rocks
        if (setup.rocks) {
            for (let rockData of setup.rocks) {
                if (rockData.x >= 0 && rockData.x < GRID_SIZE && rockData.y >= 0 && rockData.y < GRID_SIZE) {
                    grid[rockData.x][rockData.y] = TILE_ROCK;
                }
            }
        }
        
        // Deselect mee-mop
        selectedMeemop = null;
        
        // Update displays
        initializeTurnOrder();
        updateEditorPanel();
        updateStats();
        
        // Clear import textarea
        textarea.value = '';
        
        alert('Setup imported successfully!');
    } catch (err) {
        console.error('Failed to parse JSON:', err);
        alert('Failed to parse JSON. Please check the format.\n\nError: ' + err.message);
    }
}

