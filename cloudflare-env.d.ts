import type { VoiceEnvironment } from "./lib/voice/config";
export {};
declare global {
declare namespace Cloudflare {
  interface Env extends VoiceEnvironment {
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}

}
