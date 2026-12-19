import { type ExternalToast, toast as sonner } from "sonner";

/**
 * The app's notifications (use this instead of importing from "sonner").
 *
 * - They appear bottom-right on a computer (never over the page title, the plan banner or the top bar) and above the tab
 *   bar on a phone (Toaster in app/layout.tsx).
 * - Errors stay 10 s, long enough to read a sentence; successes 6 s; a notification with an action (Undo) sets its own.
 * - An error raised while a dialog is open shows at the top, so it never covers the dialog's buttons at the bottom.
 */
const dialogOpen = () => typeof document !== "undefined" && !!document.querySelector('[role="dialog"], [role="alertdialog"]');

function error(message: Parameters<typeof sonner.error>[0], data?: ExternalToast) {
  return sonner.error(message, { duration: 10000, ...(dialogOpen() ? { position: "top-center" as const } : {}), ...data });
}

export const toast: typeof sonner = Object.assign((...args: Parameters<typeof sonner>) => sonner(...args), sonner, { error });
