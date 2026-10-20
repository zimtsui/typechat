import assert from 'node:assert/strict';
import test from 'node:test';
import { Billing as OpenAIResponsesBilling } from '../../build/engines/openai-responses/billing.js';
import { Billing as OpenAIChatCompletionsBilling } from '../../build/engines/openai-chatcompletions/billing.js';
import { Billing as AnthropicBilling } from '../../build/engines/anthropic/billing.js';
import { Billing as GoogleBilling } from '../../build/engines/google/billing.js';


const pricing = { inputPrice: 2, cacheReadPrice: 0.5, cacheWritePrice: 3, outputPrice: 4 };

const openaiCases = [
    { name: 'without caching', details: { cached_tokens: 0, cache_write_tokens: 0 }, expected: 2.5 },
    { name: 'with cache reads only', details: { cached_tokens: 250000, cache_write_tokens: 0 }, expected: 2.125 },
    { name: 'with cache writes only', details: { cached_tokens: 0, cache_write_tokens: 250000 }, expected: 2.75 },
    { name: 'with cache reads and writes', details: { cached_tokens: 250000, cache_write_tokens: 250000 }, expected: 2.375 },
    { name: 'with no ordinary input', details: { cached_tokens: 500000, cache_write_tokens: 500000 }, expected: 2.25 },
    { name: 'without the cache write field', details: { cached_tokens: 250000 }, expected: 2.125 },
    { name: 'without the cache read field', details: { cache_write_tokens: 250000 }, expected: 2.75 },
    { name: 'with empty cache details', details: {}, expected: 2.5 },
    { name: 'with null cache counts', details: { cached_tokens: null, cache_write_tokens: null }, expected: 2.5 },
];

const openaiProviders = [
    {
        name: 'OpenAI Responses',
        Billing: OpenAIResponsesBilling,
        usage(details) {
            return {
                input_tokens: 1000000,
                input_tokens_details: details,
                output_tokens: 125000,
                output_tokens_details: { reasoning_tokens: 25000 },
                total_tokens: 1125000,
            };
        },
    },
    {
        name: 'OpenAI Chat Completions',
        Billing: OpenAIChatCompletionsBilling,
        usage(details) {
            return {
                prompt_tokens: 1000000,
                prompt_tokens_details: details,
                completion_tokens: 125000,
                completion_tokens_details: { reasoning_tokens: 25000 },
                total_tokens: 1125000,
            };
        },
    },
];

for (const provider of openaiProviders) {
    for (const billingCase of openaiCases) {
        test(`${provider.name} billing ${billingCase.name}`, () => {
            const billing = new provider.Billing({ pricing });

            assert.strictEqual(billing.charge(provider.usage(billingCase.details)), billingCase.expected);
        });
    }
}

test('OpenAI Chat Completions billing without prompt token details', () => {
    const billing = new OpenAIChatCompletionsBilling({ pricing });

    assert.strictEqual(billing.charge({
        prompt_tokens: 1000000,
        completion_tokens: 125000,
        total_tokens: 1125000,
    }), 2.5);
});

const anthropicCases = [
    { name: 'without caching', usage: { cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, expected: 2.5 },
    { name: 'with cache reads only', usage: { cache_read_input_tokens: 250000, cache_creation_input_tokens: 0 }, expected: 2.625 },
    { name: 'with cache writes only', usage: { cache_read_input_tokens: 0, cache_creation_input_tokens: 250000 }, expected: 3.25 },
    { name: 'with cache reads and writes', usage: { cache_read_input_tokens: 250000, cache_creation_input_tokens: 250000 }, expected: 3.375 },
    { name: 'with no ordinary input', usage: { input_tokens: 0, cache_read_input_tokens: 500000, cache_creation_input_tokens: 500000 }, expected: 2.25 },
    { name: 'with more cached than ordinary input', usage: { input_tokens: 125000, cache_read_input_tokens: 750000, cache_creation_input_tokens: 125000 }, expected: 1.5 },
    { name: 'without cache counts', usage: {}, expected: 2.5 },
    { name: 'with null cache counts', usage: { cache_read_input_tokens: null, cache_creation_input_tokens: null }, expected: 2.5 },
    {
        name: 'with mixed cache lifetimes at one write price',
        usage: {
            cache_creation_input_tokens: 250000,
            cache_creation: { ephemeral_5m_input_tokens: 125000, ephemeral_1h_input_tokens: 125000 },
        },
        expected: 3.25,
    },
];

for (const billingCase of anthropicCases) {
    test(`Anthropic billing ${billingCase.name}`, () => {
        const billing = new AnthropicBilling({ pricing });

        assert.strictEqual(billing.charge({
            input_tokens: 1000000,
            output_tokens: 125000,
            ...billingCase.usage,
        }), billingCase.expected);
    });
}

const googleCases = [
    { name: 'without caching', usage: {}, expected: 2.5 },
    { name: 'with cache reads', usage: { cachedContentTokenCount: 250000 }, expected: 2.125 },
    { name: 'with no ordinary input', usage: { cachedContentTokenCount: 1000000 }, expected: 1 },
    { name: 'with cache reads and thinking output', usage: { cachedContentTokenCount: 250000, thoughtsTokenCount: 125000 }, expected: 2.625 },
    { name: 'with thinking output only', usage: { candidatesTokenCount: 0, thoughtsTokenCount: 125000 }, expected: 2.5 },
];

for (const billingCase of googleCases) {
    test(`Google billing ${billingCase.name}`, () => {
        const billing = new GoogleBilling({ pricing });

        assert.strictEqual(billing.charge({
            promptTokenCount: 1000000,
            candidatesTokenCount: 125000,
            ...billingCase.usage,
        }), billingCase.expected);
    });
}

test('Google billing without optional cache and output counts', () => {
    const billing = new GoogleBilling({ pricing });

    assert.strictEqual(billing.charge({ promptTokenCount: 1000000 }), 2);
});

const zeroPriceCases = [
    { name: 'cache reads', pricing: { cacheReadPrice: 0 }, expected: 2.25 },
    { name: 'cache writes', pricing: { cacheWritePrice: 0 }, expected: 1.625 },
];

for (const provider of [
    ...openaiProviders.map(provider => ({
        name: provider.name,
        Billing: provider.Billing,
        usage: provider.usage({ cached_tokens: 250000, cache_write_tokens: 250000 }),
    })),
    {
        name: 'Anthropic',
        Billing: AnthropicBilling,
        usage: { input_tokens: 500000, cache_read_input_tokens: 250000, cache_creation_input_tokens: 250000, output_tokens: 125000 },
    },
]) {
    for (const priceCase of zeroPriceCases) {
        test(`${provider.name} billing allows free ${priceCase.name}`, () => {
            const billing = new provider.Billing({ pricing: { ...pricing, ...priceCase.pricing } });

            assert.strictEqual(billing.charge(provider.usage), priceCase.expected);
        });
    }
}

test('Google billing allows free cache reads', () => {
    const billing = new GoogleBilling({ pricing: { ...pricing, cacheReadPrice: 0 } });

    assert.strictEqual(billing.charge({
        promptTokenCount: 1000000,
        cachedContentTokenCount: 250000,
        candidatesTokenCount: 125000,
    }), 2);
});
