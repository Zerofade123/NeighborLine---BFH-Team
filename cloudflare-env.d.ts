import type {MatchingEnvironment} from "./lib/community/enrichment";
import type { VoiceEnvironment } from "./lib/voice/config";
export {};
declare global {
declare namespace Cloudflare {
  interface Env extends VoiceEnvironment, MatchingEnvironment {
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}

}
