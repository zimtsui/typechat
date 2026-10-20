import assert from 'node:assert/strict';
import test from 'node:test';
import { Adaptor } from '../build/adaptor.js';
import { OpenAIResponsesEngine } from '../build/engines/openai-responses.js';
import { GoogleEngine } from '../build/engines/google.js';
import { OpenAIChatCompletionsEngine } from '../build/engines/openai-chatcompletions.js';
import { AnthropicEngine } from '../build/engines/anthropic.js';
import { functionDeclarationMap } from './helpers.js';


test('Adaptor creates engines matching endpoint apiType', () => {
    const adaptor = Adaptor.create({
        config: {
            endpoints: {
                openai: {
                    apiType: 'openai-responses',
                    baseUrl: 'https://example.invalid/openai',
                    model: 'test-model',
                    name: 'OpenAI Responses',
                },
                google: {
                    apiType: 'google',
                    baseUrl: 'https://example.invalid/google',
                    model: 'test-model',
                    name: 'Google',
                },
                openaiChatCompletions: {
                    apiType: 'openai-chatcompletions',
                    baseUrl: 'https://example.invalid/openai-chatcompletions',
                    model: 'test-model',
                    name: 'OpenAI Chat Completions',
                },
                anthropic: {
                    apiType: 'anthropic',
                    baseUrl: 'https://example.invalid/anthropic',
                    model: 'test-model',
                    name: 'Anthropic',
                },
            },
        },
        secret: {
            endpoints: {
                openai: { apiKey: 'test-key' },
                google: { apiKey: 'test-key' },
                openaiChatCompletions: { apiKey: 'test-key' },
                anthropic: { apiKey: 'test-key' },
            },
        },
    });

    const openaiEngine = adaptor.makeEngine({
        endpoint: 'openai',
        functionDeclarationMap,
    });
    const googleEngine = adaptor.makeEngine({
        endpoint: 'google',
        functionDeclarationMap,
    });
    const openaiChatCompletionsEngine = adaptor.makeEngine({
        endpoint: 'openaiChatCompletions',
        functionDeclarationMap,
    });
    const anthropicEngine = adaptor.makeEngine({
        endpoint: 'anthropic',
        functionDeclarationMap,
    });

    assert.strictEqual(openaiEngine instanceof OpenAIResponsesEngine.Instance, true);
    assert.strictEqual(googleEngine instanceof GoogleEngine.Instance, true);
    assert.strictEqual(openaiChatCompletionsEngine instanceof OpenAIChatCompletionsEngine.Instance, true);
    assert.strictEqual(anthropicEngine instanceof AnthropicEngine.Instance, true);
});

const pricingCases = [
    {
        name: 'defaults all omitted prices to zero',
        config: {},
        expected: { inputPrice: 0, cacheReadPrice: 0, cacheWritePrice: 0, outputPrice: 0 },
    },
    {
        name: 'defaults both cache prices to the input price',
        config: { inputPrice: 1.25, outputPrice: 5 },
        expected: { inputPrice: 1.25, cacheReadPrice: 1.25, cacheWritePrice: 1.25, outputPrice: 5 },
    },
    {
        name: 'overrides only the cache read price',
        config: { inputPrice: 1.25, cacheReadPrice: 0.125 },
        expected: { inputPrice: 1.25, cacheReadPrice: 0.125, cacheWritePrice: 1.25, outputPrice: 0 },
    },
    {
        name: 'overrides only the cache write price',
        config: { inputPrice: 1.25, cacheWritePrice: 1.5 },
        expected: { inputPrice: 1.25, cacheReadPrice: 1.25, cacheWritePrice: 1.5, outputPrice: 0 },
    },
    {
        name: 'overrides both cache prices independently',
        config: { inputPrice: 1.25, cacheReadPrice: 0.125, cacheWritePrice: 1.5 },
        expected: { inputPrice: 1.25, cacheReadPrice: 0.125, cacheWritePrice: 1.5, outputPrice: 0 },
    },
    {
        name: 'preserves an explicit zero cache read price',
        config: { inputPrice: 1.25, cacheReadPrice: 0 },
        expected: { inputPrice: 1.25, cacheReadPrice: 0, cacheWritePrice: 1.25, outputPrice: 0 },
    },
    {
        name: 'preserves an explicit zero cache write price',
        config: { inputPrice: 1.25, cacheWritePrice: 0 },
        expected: { inputPrice: 1.25, cacheReadPrice: 1.25, cacheWritePrice: 0, outputPrice: 0 },
    },
];

for (const pricingCase of pricingCases) {
    test(`Adaptor ${pricingCase.name}`, async t => {
        const adaptor = Adaptor.create({
            config: {
                endpoints: {
                    endpoint: {
                        apiType: 'openai-responses',
                        baseUrl: 'https://example.invalid/openai',
                        model: 'test-model',
                        name: 'OpenAI Responses',
                        ...pricingCase.config,
                    },
                },
            },
            secret: { endpoints: { endpoint: { apiKey: 'test-key' } } },
        });
        t.after(() => adaptor[Symbol.dispose]());
        const engine = adaptor.makeEngine({ endpoint: 'endpoint', functionDeclarationMap });
        t.after(() => engine.providerSpecs.dispatcher.close());

        assert.deepStrictEqual(engine.pricing, pricingCase.expected);
    });
}

test('Adaptor rejects unknown endpoint ids', () => {
    const adaptor = Adaptor.create({
        config: { endpoints: {} },
        secret: { endpoints: {} },
    });

    assert.throws(() => adaptor.makeEngine({
        endpoint: 'missing',
        functionDeclarationMap,
    }));
});
