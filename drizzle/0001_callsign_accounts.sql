CREATE TABLE "pulangi_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "callsign" varchar(10) NOT NULL,
  "password_salt" varchar(22) NOT NULL,
  "password_hash" varchar(86) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pulangi_accounts_callsign_unique" UNIQUE("callsign"),
  CONSTRAINT "pulangi_accounts_callsign_format_check"
    CHECK ("callsign" ~ '^[A-Z0-9][A-Z0-9/-]{1,9}$')
);
--> statement-breakpoint
CREATE TABLE "pulangi_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL,
  "token_hash" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "pulangi_sessions_token_hash_unique" UNIQUE("token_hash"),
  CONSTRAINT "pulangi_sessions_account_id_pulangi_accounts_id_fk"
    FOREIGN KEY ("account_id") REFERENCES "public"."pulangi_accounts"("id")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE "pulangi_auth_attempts" (
  "callsign" varchar(10) PRIMARY KEY NOT NULL,
  "failed_attempts" integer DEFAULT 0 NOT NULL,
  "window_started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "locked_until" timestamp with time zone,
  CONSTRAINT "pulangi_auth_attempts_callsign_pulangi_accounts_callsign_fk"
    FOREIGN KEY ("callsign") REFERENCES "public"."pulangi_accounts"("callsign")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "pulangi_sessions_account_idx"
  ON "pulangi_sessions" USING btree ("account_id");
--> statement-breakpoint
CREATE INDEX "pulangi_sessions_expires_at_idx"
  ON "pulangi_sessions" USING btree ("expires_at");
