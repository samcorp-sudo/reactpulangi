CREATE TYPE "public"."announcement_priority" AS ENUM('Urgent', 'General');--> statement-breakpoint
CREATE TYPE "public"."pulangi_member_role" AS ENUM('Admin', 'Responder');--> statement-breakpoint
CREATE TABLE "announcement_reads" (
	"announcement_id" uuid NOT NULL,
	"member_user_id" text NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_reads_pkey" PRIMARY KEY("announcement_id","member_user_id")
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(120) NOT NULL,
	"body" text NOT NULL,
	"priority" "announcement_priority" DEFAULT 'General' NOT NULL,
	"author_user_id" text NOT NULL,
	"author_callsign" varchar(32) NOT NULL,
	"author_role" "pulangi_member_role" NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pulangi_members" (
	"auth_user_id" text PRIMARY KEY NOT NULL,
	"member_id" varchar(32) NOT NULL,
	"callsign" varchar(32) NOT NULL,
	"role" "pulangi_member_role" DEFAULT 'Responder' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pulangi_members_member_id_unique" UNIQUE("member_id")
);
--> statement-breakpoint
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_member_user_id_pulangi_members_auth_user_id_fk" FOREIGN KEY ("member_user_id") REFERENCES "public"."pulangi_members"("auth_user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "announcement_reads_member_idx" ON "announcement_reads" USING btree ("member_user_id");--> statement-breakpoint
CREATE INDEX "announcements_created_at_idx" ON "announcements" USING btree ("created_at");