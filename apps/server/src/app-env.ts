import type { ServerTelemetry } from "@portfolio-stack/analytics/server";

export type AppEnv = {
  Variables: {
    requestId: string;
    telemetry: ServerTelemetry;
  };
};
