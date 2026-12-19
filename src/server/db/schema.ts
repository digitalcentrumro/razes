import { bigint, boolean, customType, index, integer, jsonb, numeric, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ───────────── Better Auth (core + organization plugin) ───────────── */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("user"),
  /** Better Auth twoFactor plugin: true once the user confirmed an authenticator app. */
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  /** The owner asked to delete the account: it is purged on this date (src/server/jobs/deletion.ts) unless cancelled. */
  deletionScheduledAt: timestamp("deletion_scheduled_at", { withTimezone: true }),
  /** A temporary password given by an administrator: the person chooses their own at the next sign-in. */
  passwordTemporary: boolean("password_temporary").notNull().default(false),
  /** Last archive of all the person's commons (/api/export/cont): one every 10 minutes at most. */
  accountExportAt: timestamp("account_export_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

/** Better Auth twoFactor plugin: encrypted TOTP secret and backup codes, one row per user. */
export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [index("two_factor_secret_idx").on(t.secret), index("two_factor_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  metadata: text("metadata"),
  createdAt: createdAt(),
});

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    /** What the person is in this commons, in their own words (Președinte, Cenzor, Contabil…). Describes, never grants access. */
    jobTitle: text("job_title"),
    createdAt: createdAt(),
  },
  (t) => [index("member_org_idx").on(t.organizationId), index("member_user_idx").on(t.userId)],
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    /** The function the inviter wrote for the person; copied to their membership when they accept. */
    jobTitle: text("job_title"),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("invitation_org_idx").on(t.organizationId)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ───────────── Răzeș domain ───────────── */

export const commonsProfile = pgTable("commons_profile", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("composesorat"),
  legalName: text("legal_name").notNull(),
  cif: text("cif"),
  county: text("county"),
  locality: text("locality"),
  registryInfo: text("registry_info"),
  /** The forest district (ocol silvic) that manages the commons' forest, as written by the board, even if it has no account here. */
  forestOffice: text("forest_office"),
  /** "shares": each member holds a share (composesorate, obști pe cote). "egalitarian": one equal right per member (obști devălmașe). */
  registerMode: text("register_mode").notNull().default("shares"),
  shareUnit: text("share_unit").notNull().default("stânjeni"),
  shareDecimals: integer("share_decimals").notNull().default(2),
  votingMode: text("voting_mode").notNull().default("weighted"),
  quorumBasis: text("quorum_basis").notNull().default("shares"),
  quorumPct: integer("quorum_pct").notNull().default(51),
  secondCallQuorumPct: integer("second_call_quorum_pct").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  /** Owner asked to delete the commons: hidden from everyone now, purged after this date unless restored. */
  deletionScheduledAt: timestamp("deletion_scheduled_at", { withTimezone: true }),
  deletionRequestedBy: text("deletion_requested_by"),
  onboarding: jsonb("onboarding").$type<Record<string, boolean>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const commoner = pgTable(
  "commoner",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    registryNo: integer("registry_no").notNull(),
    fullName: text("full_name").notNull(),
    locality: text("locality"),
    address: text("address"),
    phone: text("phone"),
    email: text("email"),
    status: text("status").notNull().default("active"),
    /** ISO date; used by egalitarian commons (right from age 18). */
    birthDate: text("birth_date"),
    deathDate: text("death_date"),
    notes: text("notes"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    /**
     * Set with deletedAt when the entry was a mistake (a wrong import, a duplicate) rather than a member who left: the
     * register number is free again for a corrected import. Members archived for any other reason keep their number.
     */
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    /** The import that created this member, so undoing that import takes them out again (members with no share too). */
    importMutationId: text("import_mutation_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("commoner_org_idx").on(t.organizationId), index("commoner_org_reg_idx").on(t.organizationId, t.registryNo)],
);

export const mutation = pgTable(
  "mutation",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    docType: text("doc_type"),
    docNumber: text("doc_number"),
    docDate: text("doc_date"),
    docIssuer: text("doc_issuer"),
    effectiveDate: text("effective_date").notNull(),
    summary: text("summary").notNull(),
    notes: text("notes"),
    reversesId: text("reverses_id"),
    reversedById: text("reversed_by_id"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("mutation_org_idx").on(t.organizationId, t.createdAt)],
);

export const shareEntry = pgTable(
  "share_entry",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    mutationId: text("mutation_id")
      .notNull()
      .references(() => mutation.id, { onDelete: "cascade" }),
    commonerId: text("commoner_id")
      .notNull()
      .references(() => commoner.id, { onDelete: "cascade" }),
    deltaUnits: bigint("delta_units", { mode: "number" }).notNull(),
  },
  (t) => [
    index("share_entry_org_idx").on(t.organizationId),
    index("share_entry_commoner_idx").on(t.commonerId),
    index("share_entry_mutation_idx").on(t.mutationId),
  ],
);

export const assembly = pgTable(
  "assembly",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("ordinary"),
    title: text("title").notNull(),
    heldAt: text("held_at").notNull(),
    location: text("location"),
    call: text("call").notNull().default("first"),
    status: text("status").notNull().default("draft"),
    votingMode: text("voting_mode").notNull(),
    quorumBasis: text("quorum_basis").notNull(),
    quorumPct: integer("quorum_pct").notNull(),
    chair: text("chair"),
    secretary: text("secretary"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("assembly_org_idx").on(t.organizationId)],
);

export const assemblyRoll = pgTable(
  "assembly_roll",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assemblyId: text("assembly_id")
      .notNull()
      .references(() => assembly.id, { onDelete: "cascade" }),
    commonerId: text("commoner_id")
      .notNull()
      .references(() => commoner.id, { onDelete: "cascade" }),
    sharesUnits: bigint("shares_units", { mode: "number" }).notNull(),
    presence: text("presence").notNull().default("absent"),
    proxyName: text("proxy_name"),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  },
  (t) => [index("roll_assembly_idx").on(t.assemblyId), uniqueIndex("roll_assembly_commoner_uq").on(t.assemblyId, t.commonerId)],
);

export const agendaItem = pgTable(
  "agenda_item",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assemblyId: text("assembly_id")
      .notNull()
      .references(() => assembly.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    majority: text("majority").notNull().default("simple"),
    /**
     * Follow-up of an adopted decision, after the assembly is closed: "todo" | "in_progress" | "done" (null = not
     * tracked yet, shown as "todo"). Who carries it out, by when, and a short note for the next assembly's report.
     */
    followStatus: text("follow_status"),
    followOwner: text("follow_owner"),
    followDue: text("follow_due"),
    followNote: text("follow_note"),
    followUpdatedAt: timestamp("follow_updated_at", { withTimezone: true }),
  },
  (t) => [index("agenda_assembly_idx").on(t.assemblyId)],
);

/**
 * Who leads the commons and until when: president, vice-president, council members, auditors, secretary. The person is
 * written as on the assembly's decision (often a member, but not always); `commonerId` links the member when there is one.
 * A mandate ends on `endDate` (the term) or earlier on `endedOn` (resignation, revocation, death).
 */
export const boardMandate = pgTable(
  "board_mandate",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    /** Own title when role is "other" (e.g. "Casier", "Pădurar-șef"). */
    roleTitle: text("role_title"),
    personName: text("person_name").notNull(),
    commonerId: text("commoner_id").references(() => commoner.id, { onDelete: "set null" }),
    startDate: text("start_date").notNull(),
    /** End of the term; null = no fixed term in the statute. */
    endDate: text("end_date"),
    /** The decision that elected them, as text ("AGA din 16.03.2025, hotărârea nr. 4"). */
    electedBy: text("elected_by"),
    endedOn: text("ended_on"),
    endReason: text("end_reason"),
    createdAt: createdAt(),
  },
  (t) => [index("board_mandate_org_idx").on(t.organizationId)],
);

export const vote = pgTable(
  "vote",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    agendaItemId: text("agenda_item_id")
      .notNull()
      .references(() => agendaItem.id, { onDelete: "cascade" }),
    commonerId: text("commoner_id")
      .notNull()
      .references(() => commoner.id, { onDelete: "cascade" }),
    choice: text("choice").notNull(),
  },
  (t) => [uniqueIndex("vote_item_commoner_uq").on(t.agendaItemId, t.commonerId)],
);

export const distribution = pgTable(
  "distribution",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: text("kind").notNull().default("wood"),
    unit: text("unit").notNull().default("m³"),
    totalAmount: numeric("total_amount", { precision: 14, scale: 2 }).notNull(),
    basis: text("basis").notNull().default("shares"),
    capPerMember: numeric("cap_per_member", { precision: 14, scale: 2 }),
    taxPct: numeric("tax_pct", { precision: 5, scale: 2 }).notNull().default("0"),
    status: text("status").notNull().default("draft"),
    decidedBy: text("decided_by"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("distribution_org_idx").on(t.organizationId)],
);

export const allocation = pgTable(
  "allocation",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    distributionId: text("distribution_id")
      .notNull()
      .references(() => distribution.id, { onDelete: "cascade" }),
    commonerId: text("commoner_id")
      .notNull()
      .references(() => commoner.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    tax: numeric("tax", { precision: 14, scale: 2 }).notNull().default("0"),
    net: numeric("net", { precision: 14, scale: 2 }).notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (t) => [index("allocation_distribution_idx").on(t.distributionId), index("allocation_commoner_idx").on(t.commonerId)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data"),
    at: createdAt(),
  },
  (t) => [index("audit_org_idx").on(t.organizationId, t.at)],
);

/** Raw bytes (Postgres bytea): archive documents when no S3 bucket is configured. */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

/**
 * Codes that let a person set a new password without anyone's help (Răzeș sends no email). Generated in Contul meu
 * (and at the first start, for whoever installs Răzeș); only their SHA-256 is kept; each works once.
 */
export const recoveryCode = pgTable(
  "recovery_code",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("recovery_code_user_idx").on(t.userId)],
);

/** Small operational key–value store (registration open, last backups). Never holds secrets. */
export const systemState = pgTable("system_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: updatedAt(),
});

/**
 * The commons' archive: scanned or digital documents (statute, court decision, inheritance certificates, contracts,
 * signed minutes…). A document may be linked to a member, a register change and/or an assembly. The bytes live in the
 * documents bucket (server/file-store.ts), or in document_file when no bucket is configured; never in this table.
 */
export const document = pgTable(
  "document",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** statute | court | title | inheritance | contract | minutes | other */
    kind: text("kind").notNull().default("other"),
    docNumber: text("doc_number"),
    docDate: text("doc_date"),
    fileName: text("file_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    /** Where the bytes are: "s3" (the documents bucket) or "db" (document_file, when no bucket is configured). */
    storage: text("storage").notNull().default("db"),
    commonerId: text("commoner_id").references(() => commoner.id, { onDelete: "set null" }),
    mutationId: text("mutation_id").references(() => mutation.id, { onDelete: "set null" }),
    assemblyId: text("assembly_id").references(() => assembly.id, { onDelete: "set null" }),
    uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("document_org_idx").on(t.organizationId, t.createdAt), index("document_commoner_idx").on(t.commonerId)],
);

export const documentFile = pgTable("document_file", {
  documentId: text("document_id")
    .primaryKey()
    .references(() => document.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});
