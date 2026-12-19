"use client";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n/client";

type ConfirmOptions = {
  title: string;
  description?: string;
  /** The button that goes ahead (e.g. "Trimite linkul"). */
  confirmLabel: string;
  /** Red button for what takes something away (cancel, remove, leave). */
  destructive?: boolean;
};

/**
 * The app's own confirmation, in place of the browser's window.confirm (which looks foreign, says "razes.ro says" and
 * cannot be styled or translated). Usage:
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title, confirmLabel }))) return;
 *   …and render {confirmDialog} once in the component.
 */
export function useConfirm() {
  const t = useT();
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setOpts(o);
      }),
    [],
  );
  const close = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpts(null);
  };

  const dialog = (
    <Dialog open={!!opts} onOpenChange={(o) => !o && close(false)}>
      <DialogContent className="sm:max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>{opts?.title}</DialogTitle>
          {opts?.description && <DialogDescription>{opts.description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            {t("Renunță")}
          </Button>
          <Button type="button" variant={opts?.destructive ? "destructive" : "default"} onClick={() => close(true)} autoFocus>
            {opts?.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return [confirm, dialog] as const;
}
