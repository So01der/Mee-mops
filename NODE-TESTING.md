# Node.js Testing Guide

This guide shows you how to test the test runner using Node.js.

## Quick Start

### 1. Run Node.js Tests (No Browser Required)

Tests the core logic functions that don't require browser APIs:

```bash
npm test
# or
node test-runner-node-test.js
```

This will test:
- ✅ JSON file loading
- ✅ JSON parsing and validation
- ✅ Markdown extraction logic
- ✅ Outcome comparison functions
- ✅ Test structure validation

### 2. Start HTTP Server for Full Testing

To test the full runner (requires browser):

**Option A: Use the custom server**
```bash
npm run server
# or
node start-server.js
```

**Option B: Use npx http-server**
```bash
npm run server:npx
# or
npx http-server -p 8000 -c-1
```

Then open `http://localhost:8000/index.html` in your browser.

### 3. Test in Browser Console

Once the server is running:

1. Open `http://localhost:8000/index.html`
2. Open browser console (F12)
3. Paste this code:

```javascript
// Load and run test
fetch('tests/test-example.json')
  .then(response => response.text())
  .then(jsonText => {
    let testData = loadTest(jsonText);
    console.log('✅ Test loaded:', testData.meta.name);
    
    let result = runTest(testData);
    console.log('Test result:', result);
    
    if (result.passed) {
      console.log('✅ Test PASSED!');
    } else {
      console.log('❌ Test FAILED:', result.differences || result.error);
    }
  });
```

## What Gets Tested

### Node.js Tests (test-runner-node-test.js)
- ✅ File I/O operations
- ✅ JSON parsing
- ✅ Markdown code block extraction
- ✅ Pure comparison logic
- ✅ Test structure validation

### Browser Tests (requires server)
- ✅ Full test execution
- ✅ Simulation initialization
- ✅ Headless cycle execution
- ✅ State capture and comparison
- ✅ Integration with game logic

## Troubleshooting

### "Cannot find module 'http-server'"
If using `npm run server:npx`, it will automatically download http-server.
If using the custom server (`npm run server`), no dependencies needed.

### "Port 8000 already in use"
Change the port in `start-server.js` or use:
```bash
npx http-server -p 8001
```

### CORS Errors
Make sure you're accessing via `http://localhost:8000` not `file://`.
The server must be running.

## Files

- `test-runner-node-test.js` - Node.js test script
- `start-server.js` - Custom HTTP server (no dependencies)
- `package.json` - npm scripts and dependencies
- `test-example.json` - Example test file

