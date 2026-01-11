// genealogy.js - Genealogy tree tracking and rendering

// Genealogy history - array of cycle snapshots
let genealogyHistory = [];

// Snapshot structure for each cycle:
// {
//   cycle: number,
//   meemopCount: number,
//   foodCount: number,
//   meemops: [{
//     id, parentId, x, y, homeX, homeY,
//     color (RGB values), traits, binaryTraits,
//     food, isAlive, causeOfDeath
//   }]
// }

// Canvas and rendering constants
const GENEALOGY_ROW_HEIGHT = 120;  // Height of each cycle row
const GENEALOGY_NODE_SIZE = 16;    // Size of mee-mop circle
const GENEALOGY_NODE_SPACING = 24; // Minimum spacing between nodes
const GENEALOGY_LEFT_MARGIN = 80;  // Space for cycle info
const GENEALOGY_TOP_MARGIN = 20;   // Top padding
const GENEALOGY_ROW_PADDING = 10;   // Padding between rows

// Death marker colors
const DEATH_COLOR_STARVATION = '#2d5541';  // Dark green
const DEATH_COLOR_COMBAT = '#b43c3c';      // Red
const DEATH_COLOR_OTHER = '#8b4c8b';       // Purple

let genealogyCanvas = null;
let genealogyCtx = null;
let genealogyPanelVisible = false;
let highlightedMeemopId = null; // ID of mee-mop highlighted from genealogy tree
let genealogyNodePositions = {}; // Store node positions for click detection: { cycleIdx: { meemopId: {x, y} } }

/**
 * Record a snapshot of all mee-mops at the start of a cycle
 * @param {number} cycle - Current cycle number
 */
function recordCycleSnapshot(cycle) {
    // Get current food count
    let foodCount = typeof countFood === 'function' ? countFood() : 0;
    
    // Create snapshot of all mee-mops
    let meemopSnapshots = [];
    for (let meemop of meemops) {
        // Extract RGB values from p5.js color object
        let colorRgb = { r: 0, g: 0, b: 0 };
        if (meemop.color) {
            // p5.js color object has red(), green(), blue() methods
            try {
                if (typeof meemop.color.red === 'function') {
                    colorRgb.r = meemop.color.red();
                    colorRgb.g = meemop.color.green();
                    colorRgb.b = meemop.color.blue();
                } else if (meemop.color.levels && Array.isArray(meemop.color.levels)) {
                    // Alternative format (p5.js internal representation)
                    colorRgb.r = meemop.color.levels[0] || 0;
                    colorRgb.g = meemop.color.levels[1] || 0;
                    colorRgb.b = meemop.color.levels[2] || 0;
                } else if (typeof meemop.color === 'object' && meemop.color.r !== undefined) {
                    // Already an RGB object
                    colorRgb = { r: meemop.color.r, g: meemop.color.g, b: meemop.color.b };
                }
            } catch (e) {
                // Fallback to default color if extraction fails
                console.warn('Failed to extract color for mee-mop', meemop.id, e);
            }
        }
        
        // Extract colors using helper methods
        let dietColorRgb = { r: 0, g: 0, b: 0 };
        let behaviorColorRgb = { r: 0, g: 0, b: 0 };
        let borderColorRgb = { r: 0, g: 0, b: 0 };
        
        try {
            if (typeof meemop.getDietColor === 'function') {
                let dietColor = meemop.getDietColor();
                if (typeof dietColor.red === 'function') {
                    dietColorRgb = { r: dietColor.red(), g: dietColor.green(), b: dietColor.blue() };
                } else if (dietColor.levels) {
                    dietColorRgb = { r: dietColor.levels[0] || 0, g: dietColor.levels[1] || 0, b: dietColor.levels[2] || 0 };
                }
            }
            if (typeof meemop.getBehaviorColor === 'function') {
                let behaviorColor = meemop.getBehaviorColor();
                if (typeof behaviorColor.red === 'function') {
                    behaviorColorRgb = { r: behaviorColor.red(), g: behaviorColor.green(), b: behaviorColor.blue() };
                } else if (behaviorColor.levels) {
                    behaviorColorRgb = { r: behaviorColor.levels[0] || 0, g: behaviorColor.levels[1] || 0, b: behaviorColor.levels[2] || 0 };
                }
            }
            if (typeof meemop.getBorderColor === 'function') {
                let borderColor = meemop.getBorderColor();
                if (typeof borderColor.red === 'function') {
                    borderColorRgb = { r: borderColor.red(), g: borderColor.green(), b: borderColor.blue() };
                } else if (borderColor.levels) {
                    borderColorRgb = { r: borderColor.levels[0] || 0, g: borderColor.levels[1] || 0, b: borderColor.levels[2] || 0 };
                }
            }
        } catch (e) {
            console.warn('Failed to extract colors for mee-mop', meemop.id, e);
        }
        
        meemopSnapshots.push({
            id: meemop.id,
            parentId: meemop.parentId,
            x: meemop.x,
            y: meemop.y,
            homeX: meemop.homeX,
            homeY: meemop.homeY,
            color: colorRgb, // Legacy, kept for compatibility
            dietColor: dietColorRgb,
            behaviorColor: behaviorColorRgb,
            borderColor: borderColorRgb,
            traits: { ...meemop.traits },
            binaryTraits: { ...meemop.binaryTraits },
            food: meemop.food,
            hp: meemop.hp !== undefined ? meemop.hp : meemop.maxHp,
            maxHp: meemop.maxHp !== undefined ? meemop.maxHp : 2,
            isPoisoned: meemop.isPoisoned || false,
            tint: meemop.tint || { r: 0, g: 0, b: 0 },
            isAlive: !meemop.isDead && !meemop.isDying,
            causeOfDeath: meemop.causeOfDeath || null
        });
    }
    
    // Add snapshot to history
    genealogyHistory.push({
        cycle: cycle,
        meemopCount: meemopSnapshots.filter(m => m.isAlive).length,
        foodCount: foodCount,
        meemops: meemopSnapshots
    });
    
    // Update display if panel is visible
    if (genealogyPanelVisible) {
        drawGenealogyTree();
    }
}

/**
 * Update death cause for a mee-mop in the current cycle snapshot
 * @param {number} meemopId - ID of the mee-mop that died
 * @param {string} cause - Cause of death
 */
function recordDeath(meemopId, cause) {
    // Update the most recent snapshot (current cycle)
    if (genealogyHistory.length > 0) {
        let lastSnapshot = genealogyHistory[genealogyHistory.length - 1];
        let meemop = lastSnapshot.meemops.find(m => m.id === meemopId);
        if (meemop) {
            meemop.isAlive = false;
            meemop.causeOfDeath = cause;
            // Update meemop count
            lastSnapshot.meemopCount = lastSnapshot.meemops.filter(m => m.isAlive).length;
        }
    }
    
    // Update display if panel is visible
    if (genealogyPanelVisible) {
        drawGenealogyTree();
    }
}

/**
 * Clear genealogy history (called on simulation reset)
 */
function clearGenealogyHistory() {
    genealogyHistory = [];
    if (genealogyPanelVisible) {
        drawGenealogyTree();
    }
}

/**
 * Initialize genealogy canvas
 */
function initGenealogyCanvas() {
    let canvas = document.getElementById('genealogy-canvas');
    if (!canvas) return;
    
    genealogyCanvas = canvas;
    genealogyCtx = canvas.getContext('2d');
    
    // Set canvas size
    updateGenealogyCanvasSize();
}

/**
 * Update canvas size based on content
 */
function updateGenealogyCanvasSize() {
    if (!genealogyCanvas || !genealogyCtx) return;
    
    // Calculate required dimensions
    let maxWidth = 0;
    let height = GENEALOGY_TOP_MARGIN;
    
    for (let i = 0; i < genealogyHistory.length; i++) {
        let snapshot = genealogyHistory[i];
        let nodeCount = snapshot.meemops.length;
        let rowWidth = GENEALOGY_LEFT_MARGIN + (nodeCount * GENEALOGY_NODE_SPACING);
        maxWidth = Math.max(maxWidth, rowWidth);
        height += GENEALOGY_ROW_HEIGHT + GENEALOGY_ROW_PADDING;
    }
    
    // Add some padding
    height += GENEALOGY_TOP_MARGIN;
    maxWidth = Math.max(maxWidth, 400); // Minimum width
    
    // Set canvas size
    genealogyCanvas.width = maxWidth;
    genealogyCanvas.height = height;
    
    // Set display size (CSS)
    genealogyCanvas.style.width = maxWidth + 'px';
    genealogyCanvas.style.height = height + 'px';
}

/**
 * Draw the genealogy tree
 */
function drawGenealogyTree() {
    if (!genealogyCanvas || !genealogyCtx || genealogyHistory.length === 0) {
        if (genealogyCanvas && genealogyCtx) {
            // Clear canvas
            genealogyCtx.clearRect(0, 0, genealogyCanvas.width, genealogyCanvas.height);
        }
        return;
    }
    
    // Update canvas size
    updateGenealogyCanvasSize();
    
    // Clear canvas
    genealogyCtx.clearRect(0, 0, genealogyCanvas.width, genealogyCanvas.height);
    
    // Layout algorithm: calculate positions for all nodes
    let nodePositions = {}; // { cycle: { meemopId: {x, y} } }
    
    // First pass: calculate x-positions for each cycle
    for (let cycleIdx = 0; cycleIdx < genealogyHistory.length; cycleIdx++) {
        let snapshot = genealogyHistory[cycleIdx];
        let positions = {};
        
        // Sort mee-mops by parentId to group families
        let sortedMeemops = [...snapshot.meemops].sort((a, b) => {
            // Group by parentId, then by ID
            if (a.parentId !== b.parentId) {
                if (a.parentId === null) return -1;
                if (b.parentId === null) return 1;
                return a.parentId - b.parentId;
            }
            return a.id - b.id;
        });
        
        // Calculate x-positions with minimum spacing
        let currentX = GENEALOGY_LEFT_MARGIN;
        for (let meemop of sortedMeemops) {
            positions[meemop.id] = {
                x: currentX,
                y: GENEALOGY_TOP_MARGIN + cycleIdx * (GENEALOGY_ROW_HEIGHT + GENEALOGY_ROW_PADDING) + GENEALOGY_ROW_HEIGHT / 2
            };
            currentX += GENEALOGY_NODE_SPACING;
        }
        
        nodePositions[cycleIdx] = positions;
    }
    
    // Store positions globally for click detection
    genealogyNodePositions = nodePositions;
    
    // Draw connections (lines) first, so nodes appear on top
    for (let cycleIdx = 0; cycleIdx < genealogyHistory.length - 1; cycleIdx++) {
        let currentSnapshot = genealogyHistory[cycleIdx];
        let nextSnapshot = genealogyHistory[cycleIdx + 1];
        let currentPositions = nodePositions[cycleIdx];
        let nextPositions = nodePositions[cycleIdx + 1];
        
        // Draw survival lines (dotted) - same mee-mop in next cycle
        for (let meemop of currentSnapshot.meemops) {
            if (!meemop.isAlive) continue; // Skip dead mee-mops
            
            let nextMeemop = nextSnapshot.meemops.find(m => m.id === meemop.id);
            if (nextMeemop) {
                // Same mee-mop survived to next cycle
                let startPos = currentPositions[meemop.id];
                let endPos = nextPositions[nextMeemop.id];
                
                // Draw dotted line
                genealogyCtx.strokeStyle = '#888';
                genealogyCtx.setLineDash([3, 3]);
                genealogyCtx.lineWidth = 1;
                genealogyCtx.beginPath();
                genealogyCtx.moveTo(startPos.x, startPos.y);
                genealogyCtx.lineTo(endPos.x, endPos.y);
                genealogyCtx.stroke();
                genealogyCtx.setLineDash([]); // Reset line dash
            }
        }
        
        // Draw parent-child lines (solid) - only on the cycle when child is born
        for (let meemop of nextSnapshot.meemops) {
            if (meemop.parentId !== null) {
                // Check if this mee-mop appeared in any previous cycle
                let appearedBefore = false;
                for (let prevCycleIdx = 0; prevCycleIdx <= cycleIdx; prevCycleIdx++) {
                    let prevSnapshot = genealogyHistory[prevCycleIdx];
                    if (prevSnapshot.meemops.some(m => m.id === meemop.id)) {
                        appearedBefore = true;
                        break;
                    }
                }
                
                // Only draw line if this is the first appearance (birth cycle)
                if (!appearedBefore) {
                    let parent = currentSnapshot.meemops.find(m => m.id === meemop.parentId);
                    if (parent) {
                        let parentPos = currentPositions[parent.id];
                        let childPos = nextPositions[meemop.id];
                        
                        // Draw solid line
                        genealogyCtx.strokeStyle = '#666';
                        genealogyCtx.lineWidth = 1.5;
                        genealogyCtx.beginPath();
                        genealogyCtx.moveTo(parentPos.x, parentPos.y);
                        genealogyCtx.lineTo(childPos.x, childPos.y);
                        genealogyCtx.stroke();
                    }
                }
            }
        }
    }
    
    // Draw nodes and cycle info
    for (let cycleIdx = 0; cycleIdx < genealogyHistory.length; cycleIdx++) {
        let snapshot = genealogyHistory[cycleIdx];
        let positions = nodePositions[cycleIdx];
        
        // Draw cycle info on left margin
        let rowY = GENEALOGY_TOP_MARGIN + cycleIdx * (GENEALOGY_ROW_HEIGHT + GENEALOGY_ROW_PADDING) + GENEALOGY_ROW_HEIGHT / 2;
        
        genealogyCtx.fillStyle = '#fff';
        genealogyCtx.font = 'bold 14px monospace';
        genealogyCtx.textAlign = 'right';
        genealogyCtx.fillText(`Cycle ${snapshot.cycle}`, GENEALOGY_LEFT_MARGIN - 10, rowY - 8);
        
        genealogyCtx.fillStyle = '#aaa';
        genealogyCtx.font = '12px monospace';
        genealogyCtx.fillText(`${snapshot.meemopCount} mee-mops`, GENEALOGY_LEFT_MARGIN - 10, rowY + 4);
        genealogyCtx.fillText(`${snapshot.foodCount} food`, GENEALOGY_LEFT_MARGIN - 10, rowY + 16);
        
        // Draw mee-mop nodes
        for (let meemop of snapshot.meemops) {
            let pos = positions[meemop.id];
            
            // Draw highlight if this mee-mop is currently highlighted
            if (highlightedMeemopId === meemop.id) {
                genealogyCtx.strokeStyle = '#ffff00'; // Yellow highlight
                genealogyCtx.lineWidth = 3;
                genealogyCtx.beginPath();
                genealogyCtx.arc(pos.x, pos.y, GENEALOGY_NODE_SIZE / 2 + 4, 0, Math.PI * 2);
                genealogyCtx.stroke();
            }
            
            // Draw mini mee-mop (exact appearance from that cycle)
            drawMiniMeemop(genealogyCtx, pos.x, pos.y, meemop);
            
            // Draw death marker if dead
            if (!meemop.isAlive && meemop.causeOfDeath) {
                let deathColor = DEATH_COLOR_STARVATION;
                if (meemop.causeOfDeath === 'combat') {
                    deathColor = DEATH_COLOR_COMBAT;
                } else if (meemop.causeOfDeath === 'other') {
                    deathColor = DEATH_COLOR_OTHER;
                }
                
                // Draw X marker below the node
                genealogyCtx.strokeStyle = deathColor;
                genealogyCtx.lineWidth = 2;
                let markerY = pos.y + GENEALOGY_NODE_SIZE / 2 + 8;
                let markerSize = 6;
                genealogyCtx.beginPath();
                genealogyCtx.moveTo(pos.x - markerSize, markerY - markerSize);
                genealogyCtx.lineTo(pos.x + markerSize, markerY + markerSize);
                genealogyCtx.moveTo(pos.x + markerSize, markerY - markerSize);
                genealogyCtx.lineTo(pos.x - markerSize, markerY + markerSize);
                genealogyCtx.stroke();
            }
        }
    }
}

/**
 * Draw a mini mee-mop that looks exactly like the real one (scaled down)
 */
function drawMiniMeemop(ctx, x, y, meemopSnapshot) {
    // Scale factor - genealogy nodes are smaller than game mee-mops
    // Game mee-mops use CELL_SIZE * 0.6 for circle size
    // We'll use GENEALOGY_NODE_SIZE as the base size
    const scale = GENEALOGY_NODE_SIZE / (28 * 0.6); // CELL_SIZE is typically 28
    
    // Circle size (scaled)
    let circleSize = GENEALOGY_NODE_SIZE;
    
    // Strength trait affects size
    let strengthScale = 1.0;
    if (meemopSnapshot.traits.strength === -1) {
        strengthScale = 0.85; // Weak: smaller
    } else if (meemopSnapshot.traits.strength === 1) {
        strengthScale = 1.15; // Strong: larger
    }
    circleSize *= strengthScale;
    
    // Vertical offset for stacking (overlap by ~30% of diameter)
    let verticalOffset = circleSize * 0.35;
    
    // Save context state
    ctx.save();
    ctx.translate(x, y);
    
    // Draw bottom circle (behavior/temperament)
    let behaviorColor = meemopSnapshot.behaviorColor || { r: 150, g: 100, b: 50 };
    ctx.fillStyle = `rgb(${behaviorColor.r}, ${behaviorColor.g}, ${behaviorColor.b})`;
    ctx.beginPath();
    ctx.arc(0, verticalOffset, circleSize / 2, 0, Math.PI * 2);
    ctx.fill();
    
    // Border color based on trait indicators
    let borderColor = meemopSnapshot.borderColor || behaviorColor;
    let outlineSize = circleSize * 1.1;
    
    // Draw border based on speed trait (bottom portion only)
    ctx.strokeStyle = `rgb(${borderColor.r}, ${borderColor.g}, ${borderColor.b})`;
    if (meemopSnapshot.traits.speed === -1) {
        // Slow: Dashed outline (bottom portion only)
        ctx.setLineDash([2, 2]);
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(0, verticalOffset, outlineSize / 2, 0, Math.PI);
        ctx.stroke();
        ctx.setLineDash([]);
    } else if (meemopSnapshot.traits.speed === 1) {
        // Fast: Thicker glowing outline (bottom portion only)
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, verticalOffset, outlineSize / 2, 0, Math.PI);
        ctx.stroke();
    } else {
        // Normal: Solid outline (bottom portion only)
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(0, verticalOffset, outlineSize / 2, 0, Math.PI);
        ctx.stroke();
    }
    
    // Draw Judo belt (blue line across lower circle)
    if (meemopSnapshot.binaryTraits.judo) {
        ctx.strokeStyle = 'rgb(50, 100, 255)'; // Blue belt
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-circleSize * 0.4, verticalOffset);
        ctx.lineTo(circleSize * 0.4, verticalOffset);
        ctx.stroke();
    }
    
    // Draw top circle (diet)
    let dietColor = meemopSnapshot.dietColor || { r: 100, g: 200, b: 100 };
    ctx.fillStyle = `rgb(${dietColor.r}, ${dietColor.g}, ${dietColor.b})`;
    ctx.beginPath();
    ctx.arc(0, -verticalOffset, circleSize / 2, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw scratch mark on top half if injured (HP < maxHp)
    if (meemopSnapshot.hp !== undefined && meemopSnapshot.maxHp !== undefined && meemopSnapshot.hp < meemopSnapshot.maxHp) {
        ctx.strokeStyle = 'rgb(100, 0, 0)'; // Dark red scratch
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-circleSize * 0.3, -verticalOffset - circleSize * 0.2);
        ctx.lineTo(circleSize * 0.3, -verticalOffset + circleSize * 0.2);
        ctx.stroke();
    }
    
    // Food indicator (small dots)
    if (meemopSnapshot.food > 0) {
        const FOOD_NEEDED = 1; // From meemop.js constant
        let dotCount = Math.min(meemopSnapshot.food, 3); // Show up to 3 dots
        let baseFood = Math.min(meemopSnapshot.food, FOOD_NEEDED);
        let extraFood = Math.max(0, meemopSnapshot.food - FOOD_NEEDED);
        
        // Draw green dots first (for FOOD_NEEDED)
        ctx.fillStyle = 'rgb(124, 252, 0)'; // COLOR_FOOD
        for (let i = 0; i < Math.min(baseFood, dotCount); i++) {
            ctx.beginPath();
            ctx.arc(-3 + i * 3, verticalOffset + 2, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
        
        // Draw yellow dots on top for extra food
        if (extraFood > 0) {
            ctx.fillStyle = 'rgb(255, 255, 0)'; // Yellow
            let startIndex = baseFood;
            let extraDotCount = Math.min(extraFood, dotCount - baseFood);
            for (let i = 0; i < extraDotCount; i++) {
                ctx.beginPath();
                ctx.arc(-3 + (startIndex + i) * 3, verticalOffset + 2, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    
    // Draw binary trait indicators (small dots around body perimeter)
    drawBinaryTraitIndicatorsMini(ctx, 0, 0, circleSize, meemopSnapshot.binaryTraits);
    
    // Restore context state
    ctx.restore();
}

/**
 * Draw binary trait indicators as small dots around the mini mee-mop body
 */
function drawBinaryTraitIndicatorsMini(ctx, x, y, circleSize, binaryTraits) {
    if (!binaryTraits) return; // Safety check
    
    let indicators = [];
    let angleStep = (Math.PI * 2) / 8; // 8 positions around the circle
    let radius = circleSize * 0.5 + 4; // Position dots just outside the body
    
    // Collect all active binary traits with their colors
    if (binaryTraits.timid) {
        indicators.push({ angle: 0, color: 'rgb(150, 255, 150)' }); // Light green
    }
    if (binaryTraits.nomadic) {
        indicators.push({ angle: angleStep, color: 'rgb(150, 100, 50)' }); // Brown
    }
    if (binaryTraits.homeBound) {
        indicators.push({ angle: angleStep * 2, color: 'rgb(100, 150, 200)' }); // Blue-gray
    }
    if (binaryTraits.scavenger) {
        indicators.push({ angle: angleStep * 3, color: 'rgb(100, 100, 100)' }); // Dark gray
    }
    if (binaryTraits.cannibalism) {
        indicators.push({ angle: angleStep * 4, color: 'rgb(150, 50, 50)' }); // Dark red
    }
    if (binaryTraits.robber) {
        indicators.push({ angle: angleStep * 5, color: 'rgb(255, 150, 50)' }); // Orange
    }
    if (binaryTraits.poisonous) {
        indicators.push({ angle: angleStep * 6, color: 'rgb(150, 50, 150)' }); // Purple dot
    }
    if (binaryTraits.smart) {
        indicators.push({ angle: angleStep * 7, color: 'rgb(255, 215, 0)' }); // Gold
    }
    if (binaryTraits.territorial) {
        indicators.push({ angle: angleStep * 1.5, color: 'rgb(200, 100, 0)' }); // Dark orange
    }
    
    // Draw each indicator dot
    for (let indicator of indicators) {
        let dotX = x + Math.cos(indicator.angle) * radius;
        let dotY = y + Math.sin(indicator.angle) * radius;
        
        ctx.fillStyle = indicator.color;
        // Make poisonous indicator slightly larger (2px) for better visibility
        let dotSize = (indicator.angle === angleStep * 6 && binaryTraits.poisonous) ? 2 : 1.5;
        ctx.beginPath();
        ctx.arc(dotX, dotY, dotSize, 0, Math.PI * 2);
        ctx.fill();
    }
}

/**
 * Handle click on genealogy canvas
 */
function handleGenealogyClick(event) {
    if (!genealogyCanvas || !genealogyPanelVisible) return;
    
    // Get mouse position relative to canvas
    let rect = genealogyCanvas.getBoundingClientRect();
    let x = event.clientX - rect.left;
    let y = event.clientY - rect.top;
    
    // Scale coordinates based on canvas display size vs actual size
    let scaleX = genealogyCanvas.width / rect.width;
    let scaleY = genealogyCanvas.height / rect.height;
    x *= scaleX;
    y *= scaleY;
    
    // Check each cycle's mee-mops to see if we clicked on one
    for (let cycleIdx in genealogyNodePositions) {
        let positions = genealogyNodePositions[cycleIdx];
        for (let meemopId in positions) {
            let pos = positions[meemopId];
            let distance = Math.sqrt(Math.pow(x - pos.x, 2) + Math.pow(y - pos.y, 2));
            
            // If click is within node radius
            if (distance <= GENEALOGY_NODE_SIZE / 2 + 2) {
                let clickedId = parseInt(meemopId);
                
                // Toggle highlight (click again to deselect)
                if (highlightedMeemopId === clickedId) {
                    highlightedMeemopId = null;
                } else {
                    highlightedMeemopId = clickedId;
                }
                
                // Redraw tree to show highlight
                drawGenealogyTree();
                
                // Notify sketch.js to highlight mee-mop on grid
                if (typeof highlightMeemopById === 'function') {
                    highlightMeemopById(highlightedMeemopId);
                }
                
                return;
            }
        }
    }
}

/**
 * Clear genealogy highlight (called from sketch.js when mee-mop dies)
 */
function clearGenealogyHighlight() {
    highlightedMeemopId = null;
    if (genealogyPanelVisible) {
        drawGenealogyTree();
    }
}

/**
 * Toggle fullscreen mode for genealogy panel
 */
function toggleGenealogyFullscreen() {
    let panel = document.getElementById('genealogy-panel');
    let btn = document.getElementById('btn-genealogy-fullscreen');
    
    if (!panel || !btn) return;
    
    // Toggle fullscreen class
    panel.classList.toggle('fullscreen');
    
    // Update button text/symbol
    if (panel.classList.contains('fullscreen')) {
        btn.textContent = '⤓'; // Exit fullscreen symbol
        btn.title = 'Exit Fullscreen';
    } else {
        btn.textContent = '⛶'; // Enter fullscreen symbol
        btn.title = 'Enter Fullscreen';
    }
    
    // Redraw tree to fit new size
    if (genealogyPanelVisible) {
        // Small delay to allow CSS transition to complete
        setTimeout(() => {
            drawGenealogyTree();
        }, 100);
    }
}

/**
 * Toggle genealogy panel visibility
 */
function toggleGenealogy() {
    let panel = document.getElementById('genealogy-panel');
    let btn = document.getElementById('btn-genealogy');
    
    if (!panel || !btn) return;
    
    genealogyPanelVisible = !genealogyPanelVisible;
    
    if (genealogyPanelVisible) {
        panel.style.display = 'block';
        btn.textContent = 'Hide Family Tree';
        btn.classList.add('active');
        
        // Initialize canvas if needed
        if (!genealogyCanvas) {
            initGenealogyCanvas();
        }
        
        // Add click event listener
        if (genealogyCanvas) {
            genealogyCanvas.addEventListener('click', handleGenealogyClick);
        }
        
        // Draw tree
        drawGenealogyTree();
    } else {
        panel.style.display = 'none';
        btn.textContent = 'Family Tree';
        btn.classList.remove('active');
        
        // Exit fullscreen when closing
        panel.classList.remove('fullscreen');
        let fullscreenBtn = document.getElementById('btn-genealogy-fullscreen');
        if (fullscreenBtn) {
            fullscreenBtn.textContent = '⛶';
            fullscreenBtn.title = 'Enter Fullscreen';
        }
        
        // Clear highlight when closing
        highlightedMeemopId = null;
        if (typeof highlightMeemopById === 'function') {
            highlightMeemopById(null);
        }
    }
}

