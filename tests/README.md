# Test Files Directory

This directory contains test files for the Mee-mops simulation test runner.

## Test File Format

Test files should be JSON files (`.json`) or Markdown files (`.md`) containing JSON code blocks.

### Structure

```json
{
  "meta": {
    "name": "test-name-kebab-case",
    "description": "Human-readable description",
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
    "meemops": [...],
    "food": [...],
    "meat": [...],
    "rocks": [...]
  },
  "steps": [...],
  "cycleSummaries": [...]
}
```

## Running Tests

### Node.js Validation (No Browser Required)

```bash
npm test
# or
node test-runner-node-test.js
```

This will:
- ✅ Load all test files from this directory
- ✅ Validate JSON structure
- ✅ Check required fields
- ✅ Report warnings for missing optional fields
- ✅ Show test statistics

### Full Test Execution (Requires Browser)

1. Start the server:
   ```bash
   npm run server
   ```

2. Open `http://localhost:8000/index.html` in your browser

3. Run tests in browser console:
   ```javascript
   fetch('tests/test-example.json')
     .then(r => r.text())
     .then(json => {
       let test = loadTest(json);
       let result = runTest(test);
       console.log(result);
     });
   ```

## Test Files

- `test-example.json` - Simple example test case
- `test-*.json` - Other test files

## Adding New Tests

1. Create a new JSON file in this directory
2. Follow the test file format above
3. Run `npm test` to validate
4. Use the test recorder in the browser to generate new tests


