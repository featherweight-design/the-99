ALTER TABLE "token_hand_counts" ADD COLUMN "foil_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "token_hand_printings" ADD COLUMN "finish" text DEFAULT 'nonfoil' NOT NULL;--> statement-breakpoint
ALTER TABLE "token_hand_printings" DROP CONSTRAINT "token_hand_printings_user_id_token_printing_id_pk";--> statement-breakpoint
ALTER TABLE "token_hand_printings" ADD CONSTRAINT "token_hand_printings_user_id_token_printing_id_finish_pk" PRIMARY KEY("user_id","token_printing_id","finish");--> statement-breakpoint
ALTER TABLE "token_hand_counts" ADD CONSTRAINT "token_hand_counts_foil_nonneg" CHECK ("token_hand_counts"."foil_quantity" >= 0);--> statement-breakpoint
ALTER TABLE "token_hand_printings" ADD CONSTRAINT "token_hand_printings_finish_known" CHECK ("token_hand_printings"."finish" in ('nonfoil', 'foil'));
