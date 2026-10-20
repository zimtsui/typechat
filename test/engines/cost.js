import assert from 'node:assert/strict';
import test from 'node:test';
import { MockAgent } from 'undici';
import { Engine } from '../../build/engine.js';
import { Text } from '../../build/text.js';
import { Throttle } from '../../build/throttle.js';
import { OpenAIChatCompletionsEngine } from '../../build/engines/openai-chatcompletions.js';
import { OpenAIResponsesEngine } from '../../build/engines/openai-responses.js';
import { AnthropicEngine } from '../../build/engines/anthropic.js';
import { GoogleEngine } from '../../build/engines/google.js';


const providers = [
    {
        name: 'OpenAI Chat Completions',
        expectedCost: 2.375,
        apiType: 'openai-chatcompletions',
        Engine: OpenAIChatCompletionsEngine.Instance,
        prepare(transport) {
            transport.client = {
                chat: {
                    completions: {
                        create: async function* () {
                            yield {
                                id: 'completion_1',
                                object: 'chat.completion.chunk',
                                created: 0,
                                model: 'test-model',
                                choices: [{
                                    index: 0,
                                    delta: { role: 'assistant', content: 'done' },
                                    finish_reason: 'stop',
                                }],
                            };
                            yield {
                                id: 'completion_1',
                                object: 'chat.completion.chunk',
                                created: 0,
                                model: 'test-model',
                                choices: [],
                                usage: {
                                    prompt_tokens: 1000000,
                                    prompt_tokens_details: { cached_tokens: 250000, cache_write_tokens: 250000 },
                                    completion_tokens: 125000,
                                    total_tokens: 1125000,
                                },
                            };
                        },
                    },
                },
            };
        },
    },
    {
        name: 'OpenAI Responses',
        expectedCost: 2.375,
        apiType: 'openai-responses',
        Engine: OpenAIResponsesEngine.Instance,
        prepare(transport) {
            transport.client = {
                responses: {
                    create: async function* () {
                        yield {
                            type: 'response.completed',
                            response: {
                                id: 'response_1',
                                status: 'completed',
                                output: [{
                                    id: 'message_1',
                                    type: 'message',
                                    role: 'assistant',
                                    status: 'completed',
                                    content: [{ type: 'output_text', text: 'done', annotations: [] }],
                                }],
                                usage: {
                                    input_tokens: 1000000,
                                    input_tokens_details: { cached_tokens: 250000, cache_write_tokens: 250000 },
                                    output_tokens: 125000,
                                    output_tokens_details: { reasoning_tokens: 0 },
                                    total_tokens: 1125000,
                                },
                            },
                        };
                    },
                },
            };
        },
    },
    {
        name: 'Anthropic',
        expectedCost: 2.375,
        apiType: 'anthropic',
        Engine: AnthropicEngine.Instance,
        prepare(transport) {
            transport.client = {
                messages: {
                    stream: async function* () {
                        yield {
                            type: 'message_start',
                            message: {
                                id: 'message_1',
                                type: 'message',
                                role: 'assistant',
                                model: 'test-model',
                                content: [],
                                stop_reason: null,
                                stop_sequence: null,
                                usage: {
                                    input_tokens: 500000,
                                    output_tokens: 0,
                                    cache_read_input_tokens: 250000,
                                    cache_creation_input_tokens: 250000,
                                },
                            },
                        };
                        yield {
                            type: 'content_block_start',
                            index: 0,
                            content_block: { type: 'text', text: '' },
                        };
                        yield {
                            type: 'content_block_delta',
                            index: 0,
                            delta: { type: 'text_delta', text: 'done' },
                        };
                        yield { type: 'content_block_stop', index: 0 };
                        yield {
                            type: 'message_delta',
                            delta: { stop_reason: 'end_turn', stop_sequence: null },
                            usage: { output_tokens: 125000 },
                        };
                        yield { type: 'message_stop' };
                    },
                },
            };
        },
    },
    {
        name: 'Google',
        expectedCost: 2.25,
        apiType: 'google',
        Engine: GoogleEngine.Instance,
        prepare(transport, t) {
            const dispatcher = new MockAgent();
            dispatcher.disableNetConnect();
            t.after(() => dispatcher.close());
            dispatcher.get('https://example.invalid')
                .intercept({ method: 'POST', path: '/v1beta/models/test-model:generateContent' })
                .reply(200, {
                    candidates: [{
                        content: { role: 'model', parts: [{ text: 'done' }] },
                        finishReason: 'STOP',
                    }],
                    usageMetadata: {
                        promptTokenCount: 1000000,
                        cachedContentTokenCount: 500000,
                        candidatesTokenCount: 250000,
                        totalTokenCount: 1250000,
                    },
                }, { headers: { 'Content-Type': 'application/json' } });
            transport.providerSpec.dispatcher = dispatcher;
        },
    },
];

function makeTransport(provider, t) {
    const engine = new provider.Engine({
        throttle: new Throttle(Number.POSITIVE_INFINITY),
        endpointConfig: {
            name: provider.name,
            apiType: provider.apiType,
            baseUrl: 'https://example.invalid',
            model: 'test-model',
            inputPrice: 2,
            cacheReadPrice: 0.5,
            cacheWritePrice: 3,
            outputPrice: 4,
        },
        endpointSecret: { apiKey: 'test-key' },
        functionDeclarationMap: {},
    });
    const dispatcher = engine.providerSpecs.dispatcher;
    t.after(() => dispatcher.close());
    provider.prepare(engine.transport, t);
    return engine.transport;
}

function makeSession() {
    return { chatMessages: [new Engine.Message.Input([new Text('Hello.\n')])] };
}

for (const provider of providers) {
    test(`${provider.name} transport waits for cost before decoding and returning output`, async t => {
        const transport = makeTransport(provider, t);
        const decode = t.mock.method(transport.messageCodec, 'decodeOutputMessage');
        const started = Promise.withResolvers();
        const cost = Promise.withResolvers();
        t.after(() => cost.resolve());
        const receivedCosts = [];
        let settled = false;

        const request = transport.fetch({
            cost(deltaCost) {
                receivedCosts.push(deltaCost);
                started.resolve();
                return cost.promise;
            },
        }, makeSession());
        request.then(() => { settled = true; }, () => { settled = true; });

        await started.promise;
        await new Promise(setImmediate);
        assert.strictEqual(settled, false);
        assert.strictEqual(decode.mock.callCount(), 0);
        assert.deepStrictEqual(receivedCosts, [provider.expectedCost]);

        cost.resolve();
        const response = await request;
        assert.strictEqual(response.joinText(), 'done');
        assert.strictEqual(decode.mock.callCount(), 1);
        assert.deepStrictEqual(receivedCosts, [provider.expectedCost]);
    });

    test(`${provider.name} transport propagates an asynchronous cost rejection`, async t => {
        const transport = makeTransport(provider, t);
        const decode = t.mock.method(transport.messageCodec, 'decodeOutputMessage');
        const started = Promise.withResolvers();
        const cost = Promise.withResolvers();
        t.after(() => cost.resolve());
        const failure = new TypeError('cost failed');
        const receivedCosts = [];

        const request = transport.fetch({
            cost(deltaCost) {
                receivedCosts.push(deltaCost);
                started.resolve();
                return cost.promise;
            },
        }, makeSession());
        const rejected = assert.rejects(request, error => error === failure);

        await started.promise;
        cost.reject(failure);
        await rejected;
        assert.strictEqual(decode.mock.callCount(), 0);
        assert.deepStrictEqual(receivedCosts, [provider.expectedCost]);
    });

    test(`${provider.name} transport returns output without a cost callback`, async t => {
        const transport = makeTransport(provider, t);

        const response = await transport.fetch({}, makeSession());

        assert.strictEqual(response.joinText(), 'done');
    });
}
