// random.js - Seeded PRNG using Mulberry32 algorithm
// This replaces Math.random() and p5.js random() for deterministic simulation

let prngState = 0;

// Store reference to our seeded random function so we can use it even if p5.js overrides random()
let seededRandomFunction = null;

/**
 * Seed the PRNG with a specific value
 * @param {number} seed - Seed value (integer)
 */
function seedRandom(seed) {
    prngState = seed;
}

/**
 * Generate a random seed using current time or crypto
 * @returns {number} Random seed
 */
function generateSeed() {
    // Try to use crypto.getRandomValues if available (more secure)
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        let array = new Uint32Array(1);
        crypto.getRandomValues(array);
        return array[0];
    }
    // Fallback to Date.now() for older browsers
    return Date.now();
}

/**
 * Get current seed value
 * @returns {number} Current seed
 */
function getSeed() {
    return prngState;
}

/**
 * Mulberry32 PRNG - returns a float between 0 and 1
 * @returns {number} Random float in range [0, 1)
 */
function random() {
    prngState += 0x6D2B79F5;
    let t = Math.imul(prngState ^ (prngState >>> 15), 1 | prngState);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Store reference to our random function
seededRandomFunction = random;

// Override Math.random() to use our seeded PRNG
// This ensures any code using Math.random() gets deterministic results
let originalMathRandom = Math.random;
Math.random = function() {
    return seededRandomFunction();
};

/**
 * Generate a random integer in range [min, max] (inclusive)
 * @param {number} min - Minimum value (inclusive)
 * @param {number} max - Maximum value (inclusive)
 * @returns {number} Random integer
 */
function randomInt(min, max) {
    if (min === undefined && max === undefined) {
        // p5.js compatibility: random() with no args returns 0-1
        return random();
    }
    if (max === undefined) {
        // p5.js compatibility: random(max) returns 0 to max
        max = min;
        min = 0;
    }
    return Math.floor(random() * (max - min + 1)) + min;
}

/**
 * Generate a random float in range [min, max)
 * @param {number} min - Minimum value (inclusive)
 * @param {number} max - Maximum value (exclusive, unless min is undefined)
 * @returns {number} Random float
 */
function randomFloat(min, max) {
    if (min === undefined && max === undefined) {
        // p5.js compatibility: random() with no args returns 0-1
        return random();
    }
    if (max === undefined) {
        // p5.js compatibility: random(max) returns 0 to max
        max = min;
        min = 0;
    }
    return random() * (max - min) + min;
}

/**
 * Choose a random element from an array
 * @param {Array} array - Array to choose from
 * @returns {*} Random element from array
 */
function randomChoice(array) {
    if (!array || array.length === 0) {
        return undefined;
    }
    return array[Math.floor(random() * array.length)];
}

/**
 * Return true with given probability (0-1)
 * @param {number} probability - Probability between 0 and 1
 * @returns {boolean} True with given probability
 */
function randomChance(probability) {
    return random() < probability;
}

// Immediately override the global random() function (p5.js creates this)
// This must happen as soon as random.js loads, before any other code uses random()
if (typeof window !== 'undefined') {
    window.random = function(min, max) {
        if (min === undefined && max === undefined) {
            return seededRandomFunction();
        }
        if (max === undefined) {
            return seededRandomFunction() * min;
        }
        return seededRandomFunction() * (max - min) + min;
    };
}

// Auto-seed on load if no seed has been set
// This ensures we always have a seed, but allows manual seeding before this runs
if (prngState === 0) {
    seedRandom(generateSeed());
}

