"use client";

import { Printer } from "lucide-react";

/**
 * Prints one part of the page: everything outside `target` is hidden for the print, its folded
 * sections are opened, and all is put back after the print dialog closes.
 */
export function PrintButton({ target, label }: { target: string; label: string }) {
  const print = () => {
    const root = document.getElementById(target);
    if (!root) return window.print();
    const closed = [...root.querySelectorAll("details:not([open])")] as HTMLDetailsElement[];
    closed.forEach((d) => (d.open = true));
    // Hide every sibling on the way up to <body>.
    const hidden: Element[] = [];
    const chain: Element[] = [];
    for (let el: Element | null = root; el && el !== document.body; el = el.parentElement) {
      if (el !== root) chain.push(el);
      for (const sib of el.parentElement ? [...el.parentElement.children] : []) {
        if (sib !== el && !sib.classList.contains("print-hide")) {
          sib.classList.add("print-hide");
          hidden.push(sib);
        }
      }
    }
    root.classList.add("print-target");
    chain.forEach((c) => c.classList.add("print-chain"));
    const restore = () => {
      closed.forEach((d) => (d.open = false));
      hidden.forEach((h) => h.classList.remove("print-hide"));
      root.classList.remove("print-target");
      chain.forEach((c) => c.classList.remove("print-chain"));
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
  };
  return (
    <button type="button" onClick={print} className="btn-outline inline-flex items-center gap-1.5 py-2 text-sm print:hidden">
      <Printer className="h-4 w-4" />
      {label}
    </button>
  );
}
