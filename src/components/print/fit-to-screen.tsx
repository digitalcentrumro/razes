"use client";
import { useEffect } from "react";

/**
 * Phones and tablets (< 1024px): an A4 document keeps its exact printed layout and is scaled down to the screen width,
 * so tables never squeeze into one-letter columns. Desktop and printing are untouched (no zoom at 1024px and up; the
 * print stylesheet resets it).
 */
export function FitDocumentsToScreen() {
  useEffect(() => {
    const fit = () => {
      const w = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>(".document-page")) {
        el.style.zoom = w < 1024 ? String(Math.min(1, (w - 16) / 800)) : "";
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return null;
}
