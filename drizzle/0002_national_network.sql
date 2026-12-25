CREATE TYPE "incident_status" AS ENUM (
  'Draft',
  'Monitoring',
  'Active',
  'Resolved'
);
--> statement-breakpoint
CREATE TYPE "incident_severity" AS ENUM (
  'Low',
  'Moderate',
  'High',
  'Critical'
);
--> statement-breakpoint
CREATE TYPE "push_delivery_status" AS ENUM ('Pending', 'Sent', 'Failed');
--> statement-breakpoint
CREATE TABLE "regions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(12) NOT NULL,
  "name" text NOT NULL,
  "island_group" varchar(16) NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  CONSTRAINT "regions_code_unique" UNIQUE("code"),
  CONSTRAINT "regions_island_group_check"
    CHECK ("island_group" IN ('Luzon', 'Visayas', 'Mindanao'))
);
--> statement-breakpoint
CREATE TABLE "chapters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "region_id" uuid NOT NULL,
  "code" varchar(32) NOT NULL,
  "name" varchar(120) NOT NULL,
  "description" text,
  "coordinator_callsign" varchar(10),
  "contact_url" text,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chapters_region_code_unique" UNIQUE("region_id", "code"),
  CONSTRAINT "chapters_region_id_regions_id_fk"
    FOREIGN KEY ("region_id") REFERENCES "regions"("id")
    ON DELETE restrict ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "chapters_region_active_idx"
  ON "chapters" USING btree ("region_id", "active");
--> statement-breakpoint
INSERT INTO "regions" ("code", "name", "island_group") VALUES
  ('NCR', 'National Capital Region', 'Luzon'),
  ('CAR', 'Cordillera Administrative Region', 'Luzon'),
  ('I', 'Ilocos Region', 'Luzon'),
  ('II', 'Cagayan Valley', 'Luzon'),
  ('III', 'Central Luzon', 'Luzon'),
  ('CALABARZON', 'CALABARZON', 'Luzon'),
  ('MIMAROPA', 'MIMAROPA', 'Luzon'),
  ('V', 'Bicol Region', 'Luzon'),
  ('VI', 'Western Visayas', 'Visayas'),
  ('VII', 'Central Visayas', 'Visayas'),
  ('VIII', 'Eastern Visayas', 'Visayas'),
  ('IX', 'Zamboanga Peninsula', 'Mindanao'),
  ('X', 'Northern Mindanao', 'Mindanao'),
  ('XI', 'Davao Region', 'Mindanao'),
  ('XII', 'SOCCSKSARGEN', 'Mindanao'),
  ('XIII', 'Caraga', 'Mindanao'),
  ('BARMM', 'Bangsamoro Autonomous Region in Muslim Mindanao', 'Mindanao');
--> statement-breakpoint
CREATE TABLE "member_chapters" (
  "member_user_id" text NOT NULL,
  "chapter_id" uuid NOT NULL,
  "is_primary" boolean DEFAULT false NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "member_chapters_pkey"
    PRIMARY KEY("member_user_id", "chapter_id"),
  CONSTRAINT "member_chapters_member_user_id_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("member_user_id") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "member_chapters_chapter_id_chapters_id_fk"
    FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id")
    ON DELETE restrict ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "member_chapters_chapter_idx"
  ON "member_chapters" USING btree ("chapter_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "member_chapters_one_primary_per_member_idx"
  ON "member_chapters" USING btree ("member_user_id")
  WHERE "is_primary" = true;
--> statement-breakpoint
ALTER TABLE "announcements"
  ADD COLUMN "chapter_id" uuid;
--> statement-breakpoint
ALTER TABLE "announcements"
  ADD CONSTRAINT "announcements_chapter_id_chapters_id_fk"
  FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id")
  ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "announcements_chapter_created_at_idx"
  ON "announcements" USING btree ("chapter_id", "created_at");
--> statement-breakpoint
CREATE TABLE "incident_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "chapter_id" uuid,
  "title" varchar(120) NOT NULL,
  "status" "incident_status" DEFAULT 'Draft' NOT NULL,
  "severity" "incident_severity" NOT NULL,
  "summary" text NOT NULL,
  "location_text" varchar(255) NOT NULL,
  "latitude" double precision,
  "longitude" double precision,
  "reported_by" text NOT NULL,
  "verified_by" text,
  "published_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "incident_reports_coordinates_check" CHECK (
    ("latitude" IS NULL AND "longitude" IS NULL)
    OR (
      "latitude" BETWEEN -90 AND 90
      AND "longitude" BETWEEN -180 AND 180
    )
  ),
  CONSTRAINT "incident_reports_chapter_id_chapters_id_fk"
    FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id")
    ON DELETE restrict ON UPDATE no action,
  CONSTRAINT "incident_reports_reported_by_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("reported_by") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE restrict ON UPDATE no action,
  CONSTRAINT "incident_reports_verified_by_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("verified_by") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "incident_reports_status_published_idx"
  ON "incident_reports" USING btree ("status", "published_at");
--> statement-breakpoint
CREATE INDEX "incident_reports_chapter_idx"
  ON "incident_reports" USING btree ("chapter_id");
--> statement-breakpoint
CREATE TABLE "incident_acknowledgements" (
  "incident_id" uuid NOT NULL,
  "member_user_id" text NOT NULL,
  "acknowledged_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "incident_acknowledgements_pkey"
    PRIMARY KEY("incident_id", "member_user_id"),
  CONSTRAINT "incident_acknowledgements_incident_id_incident_reports_id_fk"
    FOREIGN KEY ("incident_id") REFERENCES "incident_reports"("id")
    ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "incident_acknowledgements_member_user_id_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("member_user_id") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "incident_acknowledgements_member_idx"
  ON "incident_acknowledgements" USING btree ("member_user_id");
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "member_user_id" text NOT NULL,
  "endpoint" text NOT NULL,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "expiration_time" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint"),
  CONSTRAINT "push_subscriptions_member_user_id_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("member_user_id") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "push_subscriptions_member_idx"
  ON "push_subscriptions" USING btree ("member_user_id");
--> statement-breakpoint
CREATE TABLE "push_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "announcement_id" uuid NOT NULL,
  "subscription_id" uuid NOT NULL,
  "status" "push_delivery_status" DEFAULT 'Pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_error_code" integer,
  "sent_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "push_deliveries_announcement_subscription_unique"
    UNIQUE("announcement_id", "subscription_id"),
  CONSTRAINT "push_deliveries_announcement_id_announcements_id_fk"
    FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id")
    ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "push_deliveries_subscription_id_push_subscriptions_id_fk"
    FOREIGN KEY ("subscription_id") REFERENCES "push_subscriptions"("id")
    ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "push_deliveries_status_created_idx"
  ON "push_deliveries" USING btree ("status", "created_at");
