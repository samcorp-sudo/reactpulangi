ALTER TYPE "pulangi_member_role" ADD VALUE 'ChapterAdmin' BEFORE 'Responder';
--> statement-breakpoint
ALTER TABLE "pulangi_accounts"
  ADD COLUMN "requested_chapter_id" uuid;
--> statement-breakpoint
ALTER TABLE "pulangi_accounts"
  ADD CONSTRAINT "pulangi_accounts_requested_chapter_id_chapters_id_fk"
  FOREIGN KEY ("requested_chapter_id") REFERENCES "chapters"("id")
  ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "pulangi_accounts_requested_chapter_idx"
  ON "pulangi_accounts" USING btree ("requested_chapter_id");
--> statement-breakpoint
CREATE TABLE "chapter_admins" (
  "member_user_id" text NOT NULL,
  "chapter_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chapter_admins_pkey"
    PRIMARY KEY("member_user_id", "chapter_id"),
  CONSTRAINT "chapter_admins_member_user_id_pulangi_members_auth_user_id_fk"
    FOREIGN KEY ("member_user_id") REFERENCES "pulangi_members"("auth_user_id")
    ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "chapter_admins_chapter_id_chapters_id_fk"
    FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id")
    ON DELETE restrict ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "chapter_admins_chapter_idx"
  ON "chapter_admins" USING btree ("chapter_id");
