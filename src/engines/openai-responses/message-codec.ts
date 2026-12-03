import { Engine } from '../../engine.ts';
import { Function } from '../../function.ts';
import OpenAI from 'openai';
import type { ToolCodec } from './tool-codec.ts';
import { Text } from '../../text.ts';
import { encodeInputContent } from './input-content.ts';

export class MessageCodec<
    in out fdm extends Function.Decl.Map.Proto,
> {
    protected cacheDeveloperMessages = new WeakMap<Engine.Message.Developer, OpenAI.Responses.ResponseInputItem.Message>();
    protected cacheInputMessages = new WeakMap<Engine.Message.Input<Function.Decl.Proto>, OpenAI.Responses.ResponseInput>();
    protected cacheOutputMessages = new WeakMap<Engine.Message.Output<Function.Decl.Proto>, OpenAI.Responses.ResponseInput>();
    protected toolCodec: ToolCodec<fdm>;
    protected messageValidator: Engine.MessageValidator.From<fdm>;
    public constructor(options: MessageCodec.Options<fdm>) {
        this.toolCodec = options.toolCodec;
        this.messageValidator = options.messageValidator;
    }

    public decodeOutputMessage(
        raw: OpenAI.Responses.Response,
    ): Engine.Message.Output.From<fdm> {
        const parts: Engine.Message.Output.Part.From<fdm>[] = [];
        for (const item of raw.output) {
            if (item.type === 'message')
                for (const part of item.content)
                    if (part.type === 'output_text')
                        parts.push(new Text(part.text));
                    else if (part.type === 'refusal')
                        throw new Engine.Exceptions.InferenceError('Refusal', { cause: raw });
                    else throw new Error('Unsupported API output message part.', { cause: part });
            else if (item.type === 'function_call')
                parts.push(this.toolCodec.decodeFunctionCall(item));
            else if (item.type === 'reasoning') {}
            else throw new Error('Unsupported API output item.', { cause: item });
        }
        const outm = new Engine.Message.Output(parts);
        this.messageValidator.validateOutputMessage(outm);
        if (raw.output.every(item => item.type !== 'computer_call_output' && item.type !== 'additional_tools')) {} else
            throw new Error('Computer calls are not supported yet.');
        this.cacheOutputMessages.set(outm, raw.output);
        return outm;
    }

    public async encodeInputMessage(
        inm: Engine.Message.Input.From<fdm>,
    ): Promise<OpenAI.Responses.ResponseInput> {
        if (this.cacheInputMessages.has(inm)) return this.cacheInputMessages.get(inm)!;
        this.messageValidator.validateInputMessage(inm);
        const responseInput: OpenAI.Responses.ResponseInput = [];
        const content: OpenAI.Responses.ResponseInputContent[] = [];
        for (const part of inm.parts)
            if (part instanceof Function.Response) {
                const fr = part as Function.Response.From<fdm>;
                responseInput.push(await this.toolCodec.encodeFunctionResponse(fr));
            } else
                content.push(await encodeInputContent(part));
        if (content.length) responseInput.push({
            type: 'message',
            role: 'user',
            content,
        });
        this.cacheInputMessages.set(inm, responseInput);
        return responseInput;
    }

    public encodeOutputMessage(
        outm: Engine.Message.Output.From<fdm>,
    ): OpenAI.Responses.ResponseInput {
        if (this.cacheOutputMessages.has(outm)) return this.cacheOutputMessages.get(outm)!;
        else throw new Error('Only native output message allowed.', { cause: outm });
    }

    public async encodeDeveloperMessage(devm: Engine.Message.Developer): Promise<OpenAI.Responses.ResponseInputItem.Message> {
        if (this.cacheDeveloperMessages.has(devm)) return this.cacheDeveloperMessages.get(devm)!;
        const content: OpenAI.Responses.ResponseInputContent[] = [];
        for (const part of devm.parts)
            content.push(await encodeInputContent(part));
        const raw: OpenAI.Responses.ResponseInputItem.Message = {
            type: 'message',
            role: 'developer',
            content,
        };
        this.cacheDeveloperMessages.set(devm, raw);
        return raw;
    }

    public async encodeChatMessage(
        chatMessage: Engine.Session.ChatMessage.From<fdm>,
    ): Promise<OpenAI.Responses.ResponseInput> {
        if (chatMessage instanceof Engine.Message.Input) {
            const inm = chatMessage as Engine.Message.Input.From<fdm>;
            return await this.encodeInputMessage(inm);
        } else if (chatMessage instanceof Engine.Message.Output) {
            const outm = chatMessage as Engine.Message.Output.From<fdm>;
            return this.encodeOutputMessage(outm);
        } else throw new Error();
    }
}

export namespace MessageCodec {
    export interface Options<
        in out fdm extends Function.Decl.Map.Proto,
    > {
        toolCodec: ToolCodec<fdm>;
        messageValidator: Engine.MessageValidator.From<fdm>;
    }
}
