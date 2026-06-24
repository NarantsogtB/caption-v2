import type { CaptionBlock } from "./types";

// Binary search: find caption where start <= t < end
export function findActiveIndex(captions: CaptionBlock[], t: number): number {
  let lo = 0;
  let hi = captions.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (captions[mid].end <= t) {
      lo = mid + 1;
    } else if (captions[mid].start > t) {
      hi = mid - 1;
    } else {
      return mid;
    }
  }
  return -1;
}
