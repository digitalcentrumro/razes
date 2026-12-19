"use client";
import { organizationClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// No onTwoFactorRedirect: the sign-in form checks `twoFactorRedirect` itself and routes without a full reload.
export const authClient = createAuthClient({ plugins: [organizationClient(), twoFactorClient()] });
