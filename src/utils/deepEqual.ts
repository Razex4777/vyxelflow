/**
 * Deep equality comparison utility
 * Replaces deprecated lodash.isequal with native implementation
 */

/**
 * Performs a deep equality comparison between two values
 * Includes circular reference protection to prevent stack overflow
 * @param a First value to compare
 * @param b Second value to compare
 * @returns true if values are deeply equal, false otherwise
 */
export function deepEqual(a: unknown, b: unknown): boolean {
    // Use WeakMap to track seen object pairs for circular reference protection
    const seen = new WeakMap<object, WeakSet<object>>();

    return deepEqualInner(a, b, seen);
}

/**
 * Internal recursive comparison with circular reference tracking
 */
function deepEqualInner(a: unknown, b: unknown, seen: WeakMap<object, WeakSet<object>>): boolean {
    // Same reference or primitive equality
    if (a === b) return true;

    // Handle null/undefined
    if (a == null || b == null) return a === b;

    // Different types
    if (typeof a !== typeof b) return false;

    // Handle Date objects
    if (a instanceof Date && b instanceof Date) {
        return a.getTime() === b.getTime();
    }

    // Handle RegExp
    if (a instanceof RegExp && b instanceof RegExp) {
        return a.toString() === b.toString();
    }

    // Handle Map instances
    if (a instanceof Map) {
        if (!(b instanceof Map)) return false;
        if (a.size !== b.size) return false;

        // Check for circular reference
        if (checkCircular(a, b, seen)) return true;

        for (const [key, valueA] of a) {
            if (!b.has(key)) return false;
            if (!deepEqualInner(valueA, b.get(key), seen)) return false;
        }
        return true;
    }

    // Handle Set instances
    if (a instanceof Set) {
        if (!(b instanceof Set)) return false;
        if (a.size !== b.size) return false;

        // Check for circular reference
        if (checkCircular(a, b, seen)) return true;

        // For Sets, we need O(n^2) comparison using deepEqualInner
        // because Set elements may be objects that need deep comparison.
        // We track matched elements in 'b' to ensure a proper bijection.
        const matchedB = new Set<unknown>();
        for (const elemA of a) {
            let found = false;
            for (const elemB of b) {
                if (!matchedB.has(elemB) && deepEqualInner(elemA, elemB, seen)) {
                    matchedB.add(elemB);
                    found = true;
                    break;
                }
            }
            if (!found) return false;
        }
        return true;
    }

    // Handle arrays
    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;

        // Check for circular reference
        if (checkCircular(a, b, seen)) return true;

        return a.every((item, index) => deepEqualInner(item, b[index], seen));
    }

    // Handle plain objects (not Map, Set, Date, RegExp, or Array)
    if (typeof a === 'object' && typeof b === 'object') {
        // Ensure neither is a Map or Set (already handled above)
        if (a instanceof Map || b instanceof Map || a instanceof Set || b instanceof Set) {
            return false;
        }

        const objA = a as Record<string, unknown>;
        const objB = b as Record<string, unknown>;

        const keysA = Object.keys(objA);
        const keysB = Object.keys(objB);

        if (keysA.length !== keysB.length) return false;

        // Check for circular reference before recursing
        if (checkCircular(objA, objB, seen)) return true;

        return keysA.every(key =>
            Object.prototype.hasOwnProperty.call(objB, key) &&
            deepEqualInner(objA[key], objB[key], seen)
        );
    }

    return false;
}

/**
 * Check if we've already seen this pair of objects (circular reference)
 * If not seen, record the pair and return false
 * If seen, return true (they were equal when we first saw them)
 */
function checkCircular(a: object, b: object, seen: WeakMap<object, WeakSet<object>>): boolean {
    // Check if we've seen 'a' paired with 'b' before
    let seenSet = seen.get(a);
    if (seenSet) {
        if (seenSet.has(b)) {
            // We've already compared these objects - assume equal to break cycle
            return true;
        }
    } else {
        seenSet = new WeakSet();
        seen.set(a, seenSet);
    }

    // Record that we're comparing a with b
    seenSet.add(b);

    // Also record b -> a for symmetry
    let seenSetB = seen.get(b);
    if (!seenSetB) {
        seenSetB = new WeakSet();
        seen.set(b, seenSetB);
    }
    seenSetB.add(a);

    return false;
}

export default deepEqual;
