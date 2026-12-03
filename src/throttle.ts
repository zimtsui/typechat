import type { InferenceContext } from './inference-context.ts';
import { Mutex } from '@zimtsui/typelocks';
import { setTimeout } from 'node:timers/promises';


export class Throttle {
    protected valve = new Mutex.Void();
    protected interval: number;
    protected ac = new AbortController();
    public constructor(protected rpm: number) {
        this.interval = Math.ceil(60*1000 / this.rpm);
    }

    public async requests(wfctx: InferenceContext): Promise<void> {
        if (this.interval === 0) return;
        const signal = wfctx.signal ? AbortSignal.any([wfctx.signal, this.ac.signal]) : this.ac.signal;
        await using busyAcquisition = await wfctx.busy?.acquireReadRaii(signal);
        await this.valve.acquire(signal);
        setTimeout(this.interval, undefined, { signal: this.ac.signal }).then(() => this.valve.release(), e => this.valve.abort(e));
    }

    public abort(e: unknown) {
        this.ac.abort(e);
    }
}
