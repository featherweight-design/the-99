CREATE TABLE "account_sources" (
	"user_id" text PRIMARY KEY NOT NULL,
	"link_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"visits" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_links_slug_unique" UNIQUE("slug"),
	CONSTRAINT "source_links_slug_check" CHECK ("source_links"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length("source_links"."slug") <= 40),
	CONSTRAINT "source_links_visits_check" CHECK ("source_links"."visits" >= 0)
);
--> statement-breakpoint
ALTER TABLE "account_sources" ADD CONSTRAINT "account_sources_link_id_source_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."source_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_sources_link_idx" ON "account_sources" USING btree ("link_id");