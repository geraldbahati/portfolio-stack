/// <reference types="@cloudflare/workers-types" />
/// <reference path="../env.d.ts" />
import { env as workerEnv } from "cloudflare:workers";

import { describeEnvFailure } from "./validate";

let checked = false;
let failure: string | null = null;

// Checked on first access. Cloudflare runs the module once at upload, before bindings are attached,
// so a check out here would fail the deployment with `ScriptStartupError`.
export const env = new Proxy(workerEnv, {
  get(target, property, receiver) {
    if (!checked) {
      checked = true;
      failure = describeEnvFailure(target as unknown as Record<string, unknown>);
    }
    if (failure) {
      throw new Error(`Worker environment is invalid — ${failure}`);
    }
    return Reflect.get(target, property, receiver);
  },
});
