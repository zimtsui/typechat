import assert from 'node:assert/strict';
import test from 'node:test';
import { Throttle } from '../build/throttle.js';


test('Throttle bypasses locking when rpm is unlimited', async () => {
    const throttle = new Throttle(Number.POSITIVE_INFINITY);
    let acquireReadCalls = 0;
    let releaseReadCalls = 0;

    await throttle.requests({
        busy: {
            acquireReadRaii: async () => {
                acquireReadCalls++;
                return {
                    [Symbol.dispose]: () => {
                        releaseReadCalls++;
                    },
                };
            },
        },
    });

    assert.strictEqual(acquireReadCalls, 0);
    assert.strictEqual(releaseReadCalls, 0);
});

test('Throttle acquires and releases busy lock when rpm is finite', async () => {
    const throttle = new Throttle(60000);
    let acquireReadCalls = 0;
    let releaseReadCalls = 0;

    await throttle.requests({
        busy: {
            acquireReadRaii: async () => {
                acquireReadCalls++;
                return {
                    [Symbol.dispose]: () => {
                        releaseReadCalls++;
                    },
                };
            },
        },
    });

    assert.strictEqual(acquireReadCalls, 1);
    assert.strictEqual(releaseReadCalls, 1);
});

test('Throttle abort rejects current waiters', async () => {
    const throttle = new Throttle(1000);
    await throttle.requests({});

    const failure = new Error('throttle failed');
    const request = throttle.requests({});
    await Promise.resolve();
    throttle.abort(failure);

    let error;
    try {
        await request;
    } catch (caught) {
        error = caught;
    }

    assert.strictEqual(error, failure);
});
