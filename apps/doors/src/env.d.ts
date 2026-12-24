declare module "hls.js/light" {
  export { default } from "hls.js";
}

declare namespace App {
  interface Locals {
    /** What Cloudflare knows about the request. Local servers know nothing. */
    cfContext?: { waitUntil: (task: Promise<unknown>) => void };
  }
}
