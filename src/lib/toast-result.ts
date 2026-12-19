"use client";
import { toast } from "@/lib/toast";

/** Error toast for a failed server action. */
export function showError(error: string) {
  return toast.error(error);
}
