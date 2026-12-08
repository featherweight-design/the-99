CREATE TABLE "refused_model_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"feature" text NOT NULL,
	"source" text NOT NULL,
	"cause" text NOT NULL,
	"limit_applied" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "refused_model_calls_user_feature_idx" ON "refused_model_calls" USING btree ("user_id","feature","created_at");--> statement-breakpoint
CREATE INDEX "refused_model_calls_created_at_idx" ON "refused_model_calls" USING btree ("created_at");