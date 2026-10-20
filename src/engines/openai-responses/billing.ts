import OpenAI from 'openai';
import type { Pricing } from '../../engine.ts';


export class Billing {
    protected pricing: Pricing;
    public constructor(options: Billing.Options) {
        this.pricing = options.pricing;
    }

    public charge(usage: OpenAI.Responses.ResponseUsage): number {
        const cacheReadTokenCount = usage.input_tokens_details.cached_tokens ?? 0;
        const cacheWriteTokenCount = usage.input_tokens_details.cache_write_tokens ?? 0;
        const cacheMissTokenCount = usage.input_tokens - cacheReadTokenCount - cacheWriteTokenCount;
        return (
            this.pricing.inputPrice * cacheMissTokenCount / 1e6 +
            this.pricing.cacheReadPrice * cacheReadTokenCount / 1e6 +
            this.pricing.cacheWritePrice * cacheWriteTokenCount / 1e6 +
            this.pricing.outputPrice * usage.output_tokens / 1e6
        );
    }
}

export namespace Billing {
    export interface Options {
        pricing: Pricing;
    }
}
