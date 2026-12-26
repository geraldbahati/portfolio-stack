import { captureBrowserException } from "@portfolio-stack/analytics/error-tracking/browser";

export function report(error: unknown, operation: string) {
  console.error(error);
  captureBrowserException(error, { operation: `doors.${operation}` });
}
