// The picture of each expected view, shown in an empty slot. The drawings are static SVG files in
// public/imaging/slots, made by scripts/imaging-slot-art.mjs (one grey line style for all of them).
import type { SlotId } from "@/lib/imaging/types";

export function SlotArt({ slot, className = "" }: { slot: SlotId; className?: string }) {
  return (
    <img src={`/imaging/slots/${slot}.svg`} alt="" aria-hidden="true" draggable={false} className={`pointer-events-none select-none object-contain ${className}`} />
  );
}
