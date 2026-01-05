# Testing Guide for Test Runner

This guide shows you how to test the test runner implementation (Phase 4a-4b).

## Quick Test in Browser Console

### Option A: Using a Local Server (Recommended)

1. **Start a local server** in the project directory:
   ```bash
   # Python 3
   python -m http.server 8000
   
   # Or Node.js (if you have http-server installed)
   npx http-server -p 8000
   ```

2. **Open** `http://localhost:8000/index.html` in your browser

3. **Open the browser console** (F12 or right-click → Inspect → Console)

4. **Load and run a test**:
   ```javascript
   // Load the test file
   fetch('tests/test-example.json')
     .then(response => response.text())
     .then(jsonText => {
       // Parse and run the test
       let testData = loadTest(jsonText);
       console.log('Test loaded:', testData.meta.name);
       
       // Run the test
       let result = runTest(testData);
       console.log('Test result:', result);
       
       if (result.passed) {
         console.log('✅ Test PASSED!');
       } else {
         console.log('❌ Test FAILED:', result.differences || result.error);
       }
     })
     .catch(error => console.error('Error:', error));
   ```

### Option B: Direct JSON (No Server Needed)

If you're opening the HTML file directly (`file://`), you'll get CORS errors with `fetch()`. Instead, paste the JSON directly:

1. **Open the simulation** in your browser (`index.html`)

2. **Open the browser console** (F12)

3. **Paste this code** (includes the test JSON):
   ```javascript
   // Paste the test JSON directly
   let testJson = `{
     "meta": {
       "name": "simple-survival-test",
       "description": "A simple test to verify a mee-mop can survive one cycle",
       "created": "2026-01-05",
       "version": 1,
       "skip": false,
       "needsRerecord": false
     },
     "setup": {
       "seed": 12345,
       "turnsPerCycle": 5,
       "targetCycles": 1,
       "gridSize": 16,
       "meemops": [{
         "id": "m0",
         "x": 0,
         "y": 1,
         "homeX": 0,
         "homeY": 1,
         "traits": {
           "diet": -1,
           "speed": 0,
           "greed": 0,
           "sense": 0,
           "strength": 0,
           "fertility": 0,
           "immunity": 0
         },
         "binaryTraits": {}
       }],
       "food": [{"x": 2, "y": 2}],
       "meat": [],
       "rocks": []
     },
     "steps": [],
     "cycleSummaries": [{
       "afterCycle": 1,
       "totalAlive": 1,
       "totalDead": 0,
       "reproductions": 0
     }]
   }`;
   
   // Load and run the test
   let testData = loadTest(testJson);
   console.log('✅ Test loaded:', testData.meta.name);
   
   let result = runTest(testData);
   console.log('Test result:', result);
   
   if (result.passed) {
     console.log('✅ Test PASSED!');
   } else {
     console.log('❌ Test FAILED:', result.differences || result.error);
   }
   ```

## Manual Testing Steps

### Test 1: Load Test from JSON

```javascript
// Create a simple test JSON string
let testJson = `{
  "meta": {
    "name": "test-1",
    "description": "Simple test",
    "created": "2026-01-05",
    "version": 1,
    "skip": false,
    "needsRerecord": false
  },
  "setup": {
    "seed": 12345,
    "turnsPerCycle": 5,
    "targetCycles": 1,
    "gridSize": 16,
    "meemops": [{
      "id": "m0",
      "x": 0,
      "y": 1,
      "homeX": 0,
      "homeY": 1,
      "traits": {"diet": -1, "speed": 0, "greed": 0, "sense": 0, "strength": 0, "fertility": 0, "immunity": 0},
      "binaryTraits": {}
    }],
    "food": [{"x": 2, "y": 2}],
    "meat": [],
    "rocks": []
  },
  "steps": [],
  "cycleSummaries": [{
    "afterCycle": 1,
    "totalAlive": 1,
    "totalDead": 0,
    "reproductions": 0
  }]
}`;

// Load it
let testData = loadTest(testJson);
console.log('Loaded test:', testData);
```

### Test 2: Initialize from Setup

```javascript
// Initialize simulation from test setup
initializeFromSetup(testData.setup);

// Check that simulation was initialized correctly
console.log('Current cycle:', currentCycle);
console.log('Current turn:', currentTurn);
console.log('Mee-mops:', meemops.length);
console.log('Food positions:', foodPositions.length);
console.log('Seed:', getSeed());
```

### Test 3: Run Headless Cycles

```javascript
// Run 1 cycle headlessly
let finalState = runHeadlessCycles(1);

console.log('Final state:', finalState);
console.log('Total alive:', finalState.totalAlive);
console.log('Total dead:', finalState.totalDead);
```

### Test 4: Run Complete Test

```javascript
// Run the full test
let result = runTest(testData);

console.log('Test passed:', result.passed);
console.log('Test name:', result.testName);
if (result.differences) {
  console.log('Differences:', result.differences);
}
if (result.error) {
  console.error('Error:', result.error);
}
```

### Test 5: Compare Outcomes

```javascript
// Create expected and actual outcomes
let expected = {
  totalAlive: 1,
  totalDead: 0,
  meemops: [{
    id: "m0",
    x: 0,
    y: 1,
    food: 1,
    isHome: true,
    isDead: false
  }]
};

let actual = captureCurrentState();

// Compare
let differences = compareOutcomes(expected, actual);
console.log('Differences:', differences);
```

## Testing Skipped Tests

```javascript
let skippedTest = {
  ...testData,
  meta: { ...testData.meta, skip: true }
};

let result = runTest(skippedTest);
console.log('Skipped:', result.skipped); // Should be true
```

## Testing Needs-Rerecord Tests

```javascript
let needsRerecordTest = {
  ...testData,
  meta: { ...testData.meta, needsRerecord: true }
};

let result = runTest(needsRerecordTest);
console.log('Needs re-record:', result.needsRerecord); // Should be true
```

## Expected Results

### Successful Test Run
- `result.passed` should be `true`
- `result.testName` should match the test name
- `result.differences` should be an empty array (or undefined)
- No errors should occur

### Failed Test Run
- `result.passed` should be `false`
- `result.differences` should contain an array of differences
- Each difference should have:
  - `type`: Type of difference (e.g., 'totalAlive', 'meemop_position')
  - `expected`: Expected value
  - `actual`: Actual value

## Troubleshooting

### "Test already running" error
- Wait for the previous test to complete
- Check `isRunningTest` variable

### "Test missing required fields" error
- Ensure test JSON has `meta` and `setup` objects
- Check that `setup.seed` is present

### Simulation state not resetting
- The test runner should reset state automatically
- If issues persist, manually call `initSimulation()` before running tests

### Headless mode not working
- Check that `headlessMode` is set to `true` during test execution
- Verify that `draw()` function checks `headlessMode` before rendering

## Next Steps

Once basic testing works, you can:
1. Create more complex test scenarios
2. Test with multiple mee-mops
3. Test reproduction scenarios
4. Test death scenarios
5. Test trait-specific behaviors

