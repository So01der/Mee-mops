// test-runner-node-test.js - Node.js test script for test runner
// Tests the parts that don't require browser APIs

const fs = require('fs');
const path = require('path');

// Mock minimal browser globals for testing
global.window = {};
global.document = {};

// We'll test the pure logic functions that don't require browser APIs
// For full testing, use the browser with a Node.js HTTP server

console.log('🧪 Testing Test Runner (Node.js)\n');

// Test 1: Load test from JSON file
console.log('Test 1: Loading test from JSON file...');
try {
    const testJson = fs.readFileSync('test-example.json', 'utf8');
    console.log('✅ Test file loaded successfully');
    console.log('   File size:', testJson.length, 'bytes\n');
} catch (error) {
    console.error('❌ Failed to load test file:', error.message);
    console.error('   Make sure test-example.json exists in the current directory\n');
    process.exit(1);
}

// Test 2: Parse JSON
console.log('Test 2: Parsing JSON...');
try {
    const testJson = fs.readFileSync('test-example.json', 'utf8');
    const testData = JSON.parse(testJson);
    
    // Validate structure
    if (!testData.meta) {
        throw new Error('Missing meta field');
    }
    if (!testData.setup) {
        throw new Error('Missing setup field');
    }
    if (!testData.setup.seed && testData.setup.seed !== 0) {
        throw new Error('Missing setup.seed');
    }
    
    console.log('✅ JSON parsed successfully');
    console.log('   Test name:', testData.meta.name);
    console.log('   Description:', testData.meta.description);
    console.log('   Seed:', testData.setup.seed);
    console.log('   Mee-mops:', testData.setup.meemops.length);
    console.log('   Food items:', testData.setup.food.length);
    console.log('   Target cycles:', testData.setup.targetCycles, '\n');
} catch (error) {
    console.error('❌ Failed to parse JSON:', error.message);
    process.exit(1);
}

// Test 3: Test markdown extraction (simulated)
console.log('Test 3: Testing markdown extraction logic...');
try {
    const testJson = fs.readFileSync('test-example.json', 'utf8');
    const markdownWrapped = '```json\n' + testJson + '\n```';
    
    // Simulate loadTest markdown extraction
    let jsonString = markdownWrapped.trim();
    if (jsonString.startsWith('```')) {
        const match = jsonString.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) {
            jsonString = match[1].trim();
        }
    }
    
    const parsed = JSON.parse(jsonString);
    console.log('✅ Markdown extraction works');
    console.log('   Extracted test name:', parsed.meta.name, '\n');
} catch (error) {
    console.error('❌ Markdown extraction failed:', error.message);
    process.exit(1);
}

// Test 4: Test compareOutcomes logic (pure function)
console.log('Test 4: Testing compareOutcomes logic...');
function compareOutcomes(expected, actual) {
    const differences = [];
    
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
    
    // Compare meemop states
    if (expected.meemops && actual.meemops) {
        const expectedMap = new Map();
        for (let m of expected.meemops) {
            expectedMap.set(m.id, m);
        }
        
        const actualMap = new Map();
        for (let m of actual.meemops) {
            actualMap.set(m.id, m);
        }
        
        for (let [id, expectedM] of expectedMap) {
            const actualM = actualMap.get(id);
            if (!actualM) {
                differences.push({
                    type: 'meemop_missing',
                    id: id
                });
                continue;
            }
            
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
        }
    }
    
    return differences;
}

// Test case 1: Matching outcomes
const expected1 = {
    totalAlive: 1,
    totalDead: 0,
    meemops: [{ id: 'm0', x: 0, y: 1, food: 1, isHome: true }]
};

const actual1 = {
    totalAlive: 1,
    totalDead: 0,
    meemops: [{ id: 'm0', x: 0, y: 1, food: 1, isHome: true }]
};

const diff1 = compareOutcomes(expected1, actual1);
if (diff1.length === 0) {
    console.log('✅ Compare outcomes: Matching case works');
} else {
    console.error('❌ Compare outcomes: Matching case failed');
    console.error('   Differences:', diff1);
}

// Test case 2: Different outcomes
const expected2 = {
    totalAlive: 1,
    totalDead: 0,
    meemops: [{ id: 'm0', x: 0, y: 1, food: 1 }]
};

const actual2 = {
    totalAlive: 0,
    totalDead: 1,
    meemops: []
};

const diff2 = compareOutcomes(expected2, actual2);
if (diff2.length > 0) {
    console.log('✅ Compare outcomes: Difference detection works');
    console.log('   Found', diff2.length, 'differences');
} else {
    console.error('❌ Compare outcomes: Should have found differences');
}

console.log('');

// Test 5: Validate test structure
console.log('Test 5: Validating test structure...');
try {
    const testData = JSON.parse(fs.readFileSync('test-example.json', 'utf8'));
    
    const requiredFields = [
        'meta.name',
        'meta.description',
        'meta.created',
        'meta.version',
        'setup.seed',
        'setup.turnsPerCycle',
        'setup.targetCycles',
        'setup.gridSize',
        'setup.meemops',
        'setup.food'
    ];
    
    const missingFields = [];
    for (const field of requiredFields) {
        const parts = field.split('.');
        let obj = testData;
        for (const part of parts) {
            if (obj[part] === undefined) {
                missingFields.push(field);
                break;
            }
            obj = obj[part];
        }
    }
    
    if (missingFields.length === 0) {
        console.log('✅ Test structure is valid');
        console.log('   All required fields present\n');
    } else {
        console.error('❌ Missing required fields:', missingFields.join(', '));
    }
} catch (error) {
    console.error('❌ Validation failed:', error.message);
}

// Summary
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('📋 Summary');
console.log('');
console.log('✅ Node.js tests completed!');
console.log('');
console.log('⚠️  Note: Full test execution requires browser environment');
console.log('   (p5.js, DOM APIs, canvas rendering)');
console.log('');
console.log('💡 To test the full runner:');
console.log('   1. Run: npx http-server -p 8000');
console.log('   2. Open: http://localhost:8000/index.html');
console.log('   3. Use browser console to run: runTest(loadTest(...))');
console.log('');

