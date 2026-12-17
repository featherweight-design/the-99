CREATE TABLE "bracket_rules_moves" (
	"deck_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"rules_version" integer NOT NULL,
	"from_permits" integer[] NOT NULL,
	"from_fingerprint" text NOT NULL,
	"to_permits" integer[],
	"recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "game_changer_category" text;--> statement-breakpoint
ALTER TABLE "bracket_rules_moves" ADD CONSTRAINT "bracket_rules_moves_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bracket_rules_moves_user_idx" ON "bracket_rules_moves" USING btree ("user_id");--> statement-breakpoint
-- Seed: Wizards' category for each of the 59 Game Changers, as Scryfall published it on Dec 17, 2026, so the first
-- readings this build makes count fast mana before the daily catalog refresh writes the column from Scryfall itself.
-- The refresh then owns it. A card missing from this catalog is skipped by the join.
UPDATE "cards" SET "game_changer_category" = v.category FROM (VALUES
  ('981b0e21-e5e6-4a1e-bfde-679d56623f7f'::uuid, 'combo'),
  ('23467047-6dba-4498-b783-1ebc4f74b8c2'::uuid, 'fastmana'),
  ('8d03d050-391c-4311-8c42-4ee632d40fdc'::uuid, 'disruption'),
  ('2bd111bb-ce02-414c-b5b7-e0e037d8d96b'::uuid, 'advantage'),
  ('d85aa59b-c6aa-4b2f-885c-59d6e5e6e8b9'::uuid, 'disruption'),
  ('ec3d4466-547c-4e02-b1b5-a156ec4637e9'::uuid, 'fastmana'),
  ('28b46183-c62f-47b1-9fee-3ba148202cab'::uuid, 'tutor'),
  ('d75b9c82-1b49-4c3e-a1b5-aeef57d6644b'::uuid, 'disruption'),
  ('9a1412db-45ad-46ea-8f12-a85d203113d8'::uuid, 'tutor'),
  ('82004860-e589-4e38-8d61-8c0210e4ea39'::uuid, 'tutor'),
  ('09ef446c-a13d-49d9-a94c-cd5f5a2d440b'::uuid, 'combo'),
  ('aadd10d0-6dd0-4bdc-8d93-ff08e29a5863'::uuid, 'disruption'),
  ('c5229c17-b7be-4b05-b683-f2277edc4849'::uuid, 'tutor'),
  ('299fc083-0834-4064-8344-f895aff68867'::uuid, 'tutor'),
  ('4eb813fd-2d5a-4b02-8193-662681ef4e7d'::uuid, 'disruption'),
  ('aa959340-c869-4caa-92c7-572bd8d23eef'::uuid, 'advantage'),
  ('d09c9cba-fdd2-479b-ad5d-d05181c3e3f9'::uuid, 'disruption'),
  ('956381ba-6d37-4a8a-846c-bad79222dbee'::uuid, 'disruption'),
  ('7c427c3d-ecd8-45ef-bebd-8f10f4a311db'::uuid, 'fastmana'),
  ('a54f0869-94c8-42af-9080-166efb9486a4'::uuid, 'tutor'),
  ('c0adbddc-b070-4c5f-afe0-0474c72a9251'::uuid, 'fastmana'),
  ('58aec411-167d-4709-8560-793eaaed62c5'::uuid, 'tutor'),
  ('73e7a2ad-d11c-4867-b97d-f971809da778'::uuid, 'disruption'),
  ('1f8d4d5f-e82f-45f3-823e-1bb6b536eb18'::uuid, 'disruption'),
  ('229d6627-1292-4ae1-8849-b0f956fa6540'::uuid, 'fastmana'),
  ('f759d112-76db-4091-a22b-b9f19ab6fa5f'::uuid, 'advantage'),
  ('ed7bdb3e-5c51-4547-9266-76a791e0b2b0'::uuid, 'disruption'),
  ('16cd0b90-f70c-4efa-b252-8de8784ef9a3'::uuid, 'tutor'),
  ('3c9faba7-f2d3-4978-be94-020dc8003dc0'::uuid, 'tutor'),
  ('0fd114c4-092b-4e28-b0dc-ef529f3bc73e'::uuid, 'advantage'),
  ('ee6099b0-fb1f-42f1-b862-7708c6e36d05'::uuid, 'fastmana'),
  ('74d3277a-38e5-4732-afed-084a56148f20'::uuid, 'advantage'),
  ('736892cb-a34b-4bb9-b56c-e26e3db207a2'::uuid, 'fastmana'),
  ('ba284fe6-bb29-455c-8321-9714a0cdc05e'::uuid, 'fastmana'),
  ('7a43bd27-fdd8-41f0-9bc4-92568f3408f1'::uuid, 'fastmana'),
  ('f3c5978a-70fa-431f-933b-b954bd0db0ea'::uuid, 'fastmana'),
  ('de2440de-e948-4811-903c-0bbe376ff64d'::uuid, 'fastmana'),
  ('fb81f95c-70f8-4eb7-8d15-15d0ae23ec03'::uuid, 'tutor'),
  ('ab26fbe2-e808-48b9-8d0d-3fbb6c3d554f'::uuid, 'disruption'),
  ('8c1fe337-375a-4add-93b6-0ac39ed72b4f'::uuid, 'tutor'),
  ('94a844d2-0574-45a7-b347-e0e329767c42'::uuid, 'advantage'),
  ('f8dab16e-1d50-443e-9431-8b6f1cf61c9c'::uuid, 'disruption'),
  ('1f438b8f-fe23-4f3b-ab2e-f6c33676c462'::uuid, 'disruption'),
  ('ea5103f5-27e0-4eb1-902c-7f34652d6bf3'::uuid, 'disruption'),
  ('53236dd7-845a-444c-96d5-f41ed7325d8f'::uuid, 'advantage'),
  ('463865bc-087e-477b-9e86-84e77f1ad931'::uuid, 'advantage'),
  ('34187c71-6033-4058-aadc-2bc266f762be'::uuid, 'fastmana'),
  ('153376c9-dffd-458c-8ce3-a4c8269bc4e9'::uuid, 'advantage'),
  ('119d719d-e965-45b4-9bc9-ac03211b10c2'::uuid, 'tutor'),
  ('52b88034-bf0f-4d29-b776-40ce421f1107'::uuid, 'advantage'),
  ('1a85ba2b-ae10-4917-954a-7709b75a9740'::uuid, 'tutor'),
  ('0d4ecdb1-ec90-497f-a7a4-1c68092b8757'::uuid, 'disruption'),
  ('8485cfaa-1dbf-432b-b5d0-92a6aa6a329b'::uuid, 'disruption'),
  ('1de1b591-a73f-4974-b507-8c63e07a0868'::uuid, 'combo'),
  ('3aa83ed2-f48b-4ce6-a614-2c54ddf50538'::uuid, 'advantage'),
  ('69b409b3-fa16-4c79-8b46-215a7036ed46'::uuid, 'disruption'),
  ('27e0948b-9916-473b-8d8c-a51bdfbc7457'::uuid, 'combo'),
  ('ededbdae-d9dc-4206-9335-d7158f2d7700'::uuid, 'tutor'),
  ('e8863518-0bfa-49c3-8c6e-6c9116a81051'::uuid, 'tutor')
) AS v(oracle_id, category) WHERE "cards"."oracle_id" = v.oracle_id;--> statement-breakpoint
-- The snapshot (rules history P4): every stored reading's range under the old rules, and the list it read, taken in the
-- deploy's migration step, before this build serves and any reading is rebuilt. Only rows an older PROFILE_VERSION wrote
-- (6 is the version that reads the Dec 14, 2026 rules): a row already at 6 was read under the new rules, and its old
-- range is gone, so it is left out rather than recorded wrongly. The rules bump that reads these rows ships later.
INSERT INTO "bracket_rules_moves" ("deck_id", "user_id", "rules_version", "from_permits", "from_fingerprint")
SELECT "deck_id", "user_id", 2, "permits", "fingerprint" FROM "deck_profiles" WHERE "profile_version" < 6
ON CONFLICT ("deck_id") DO NOTHING;
--> statement-breakpoint
-- Ranges the Dec 14, 2026 rules no longer produce. A lone [4] (Optimized, its tutors able to assemble a combo) is a
-- two-card combo deck, which now reads High-Power or Unlimited: stored as [4,5] until its reading is rebuilt, because
-- every chip refuses [4]. Taken after the snapshot above, which keeps the old range as it was.
UPDATE "deck_profiles" SET "permits" = ARRAY[4,5] WHERE "permits" = ARRAY[4];--> statement-breakpoint
UPDATE "deck_suggestion_items" SET "bracket_after" = ARRAY[4,5] WHERE "bracket_after" = ARRAY[4];--> statement-breakpoint
UPDATE "precon_synopses" SET "reading_permits" = ARRAY[4,5] WHERE "reading_permits" = ARRAY[4];--> statement-breakpoint
-- A committed version's range was read under the old rules, and comparing it with today's reading would show a move
-- the list never made. Each is forgotten ("unrecorded", which draws no comparison row); the next commit records anew.
UPDATE "deck_versions" SET "permits" = NULL WHERE "permits" IS NOT NULL;
