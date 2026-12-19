/**
 * Demo sandboxes create made-up people with addresses on a reserved domain (RFC 2606 ".invalid"): no e-mail can ever
 * reach a real person. They identify demo accounts; on screen they are left out, since they mean nothing to a visitor.
 */
export const DEMO_DOMAIN = "demo.razes.invalid";
export const isDemoEmail = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${DEMO_DOMAIN}`);
