import "server-only";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { organization, twoFactor } from "better-auth/plugins";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { CLIENT_IP_HEADER } from "@/lib/client-ip";
import { fixedUrl } from "@/lib/env";
import { isPasswordBreached } from "@/lib/password";
import { requestOrigins } from "@/lib/request-origin";
import { db, schema } from "./db";
import { readonlyDemo } from "./demo-mode";
import { instanceSecret, signupOpen, userCount } from "./instance";

export const auth = betterAuth({
  appName: "Răzeș",
  // A fixed address (BETTER_AUTH_URL, e.g. a domain with https), or whatever address the installation is opened with:
  // localhost, the computer's address on the local network, its name. Sign-in still only accepts requests whose origin
  // is that same address.
  baseURL: fixedUrl ?? { allowedHosts: ["*"], fallback: "http://localhost:3000" },
  // With allowedHosts "*" Better Auth itself trusts only https origins, so plain http (localhost, the local network)
  // would be refused. Trust the address the request was sent to, as the browser sees it; the hook below refuses the
  // other sites that "*" lets through.
  trustedOrigins: fixedUrl ? undefined : (request) => requestOrigins(request),
  secret: instanceSecret(),
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  advanced: {
    // Set by src/proxy.ts for every /api/auth request: Cloudflare's visitor IP only when the connection really comes from Cloudflare.
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    // Behind a proxy that terminates https (Caddy, Cloudflare Tunnel), the address the browser sees comes in these headers.
    trustedProxyHeaders: !fixedUrl,
    // "Secure" cookies only travel over https: a computer or local network without a certificate uses plain cookies.
    useSecureCookies: !!fixedUrl?.startsWith("https://"),
  },
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Răzeș sends no email: no address confirmation and no reset link. A forgotten password is replaced by the commons'
  // owner or an administrator (a temporary password, src/server/actions/password.ts) or from the server
  // (scripts/reset-password.mjs).
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "user", input: false },
      deletionScheduledAt: { type: "date", required: false, input: false },
      // A temporary password given by an administrator: the person must choose their own before using the app.
      passwordTemporary: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const body = (ctx.body ?? {}) as Record<string, unknown>;
      // Without a fixed address, Better Auth's own origin check also trusts every https site (allowedHosts "*"): a
      // browser request that names an origin must come from the address it was sent to.
      const origin = ctx.request?.headers.get("origin");
      if (!fixedUrl && ctx.request && ctx.request.method !== "GET" && origin && !requestOrigins(ctx.request).includes(origin.toLowerCase()))
        throw new APIError("FORBIDDEN", { code: "INVALID_ORIGIN", message: "Invalid origin." });
      // The public demo only signs the visitor in and out and switches between the example commons.
      if (readonlyDemo && !["/sign-in/email", "/sign-out", "/get-session", "/organization/set-active"].includes(ctx.path) && !ctx.path.startsWith("/list-"))
        throw new APIError("FORBIDDEN", { code: "DEMO_READONLY", message: "The demo is read-only." });
      // After the first account (the setup), only someone with a pending invitation can create one, unless the
      // installation's administrator opened registration.
      if (ctx.path === "/sign-up/email" && (await userCount()) > 0 && !(await signupOpen())) {
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const [inv] = await db
          .select({ id: schema.invitation.id })
          .from(schema.invitation)
          .where(and(sql`lower(${schema.invitation.email}) = ${email}`, eq(schema.invitation.status, "pending"), gt(schema.invitation.expiresAt, new Date())))
          .limit(1);
        if (!inv) throw new APIError("FORBIDDEN", { code: "SIGNUP_CLOSED", message: "New accounts need an invitation." });
      }
      const pwd = ctx.path === "/sign-up/email" ? body.password : ctx.path === "/change-password" ? body.newPassword : null;
      if (typeof pwd === "string" && pwd.length >= 10 && (await isPasswordBreached(pwd)))
        throw new APIError("BAD_REQUEST", { code: "PASSWORD_COMPROMISED", message: "This password appeared in public data breaches." });
    }),
  },
  // The organization plugin's HTTP endpoints that change a commons or its team are closed: the app changes them only
  // through its own server actions (createObsteAction, inviteAction, team actions, the 30-day deletion), which check the
  // role and the demo flag. Server-side auth.api.* calls are not affected.
  disabledPaths: [
    "/organization/create",
    "/organization/update",
    "/organization/delete",
    "/organization/set-active",
    "/organization/invite-member",
    "/organization/cancel-invitation",
    "/organization/accept-invitation",
    "/organization/reject-invitation",
    "/organization/remove-member",
    "/organization/update-member-role",
    "/organization/leave",
    "/organization/add-member",
    // No email: these endpoints would only ever try to send one.
    "/request-password-reset",
    "/reset-password",
    "/send-verification-email",
    "/verify-email",
    "/change-email",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
  ],
  rateLimit: {
    enabled: true,
    storage: "database", // survives deploys; keyed on the visitor IP from lib/client-ip
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 300, max: 10 },
      "/sign-up/email": { window: 600, max: 5 },
      "/organization/create": { window: 3600, max: 5 },
      "/organization/invite-member": { window: 3600, max: 20 },
      // 2FA: a 6-digit code is guessable only by brute force, so verification is tightly limited per IP.
      "/two-factor/verify-totp": { window: 300, max: 10 },
      "/two-factor/verify-backup-code": { window: 300, max: 5 },
      "/two-factor/enable": { window: 600, max: 10 },
      "/two-factor/disable": { window: 600, max: 10 },
      "/two-factor/generate-backup-codes": { window: 600, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // The first account of an installation is its administrator (Contul meu → Instalare).
        before: async (user) => ({ data: { ...user, role: (await userCount()) === 0 ? "admin" : "user" } }),
      },
    },
    session: {
      create: {
        before: async (session) => {
          // Prefer the oldest commons that is not scheduled for deletion.
          const [first] = await db
            .select({ organizationId: schema.member.organizationId })
            .from(schema.member)
            .leftJoin(schema.commonsProfile, eq(schema.commonsProfile.organizationId, schema.member.organizationId))
            .where(eq(schema.member.userId, session.userId))
            .orderBy(sql`${schema.commonsProfile.deletionScheduledAt} is not null`, asc(schema.member.createdAt))
            .limit(1);
          return { data: { ...session, activeOrganizationId: first?.organizationId ?? null } };
        },
      },
    },
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: true,
      creatorRole: "owner",
      organizationLimit: 100,
      // No limit on a commons' team. Better Auth falls back to 100 when this is 0, so "no limit" is the largest safe integer.
      membershipLimit: Number.MAX_SAFE_INTEGER,
      invitationExpiresIn: 60 * 60 * 24 * 7,
      requireEmailVerificationOnInvitation: false,
      // No email: the inviter copies the invitation link (Setări → Echipă) and sends it however they like.
      sendInvitationEmail: async () => {},
    }),
    // Optional per user: an authenticator app (TOTP) + 10 single-use backup codes; "trust this computer" 30 days.
    twoFactor({
      issuer: "Răzeș",
      backupCodeOptions: { amount: 10, length: 10 },
      trustDeviceMaxAge: 60 * 60 * 24 * 30,
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

export async function isOrgMember(userId: string, organizationId: string) {
  const [row] = await db
    .select({ role: schema.member.role })
    .from(schema.member)
    .where(and(eq(schema.member.userId, userId), eq(schema.member.organizationId, organizationId)))
    .limit(1);
  return row?.role ?? null;
}
