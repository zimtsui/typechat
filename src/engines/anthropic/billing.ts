import type { Pricing } from '../../engine.ts';
import Anthropic from '@anthropic-ai/sdk';


export class Billing {
    protected pricing: Pricing;
    public constructor(options: Billing.Options) {
        this.pricing = options.pricing;
    }

    public charge(usage: Anthropic.Usage): number {
        const cacheReadTokenCount = usage.cache_read_input_tokens ?? 0;
        const cacheWriteTokenCount = usage.cache_creation_input_tokens ?? 0;
        return (
            this.pricing.inputPrice * usage.input_tokens / 1e6 +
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

