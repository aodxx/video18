import type { ResolvedPost } from "../types.js";

export interface MediaResolver {
  canHandle(url: string): boolean;
  resolve(url: string): Promise<ResolvedPost>;
}
