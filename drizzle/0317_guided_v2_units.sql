-- Guided build v2 costs 3 credits (GUIDED_V2_UNITS), so model_calls.units may now be 3. Without this every v2 run failed at reserve.
-- Reversal (only once no row holds units = 3): ALTER TABLE "model_calls" DROP CONSTRAINT "model_calls_units_check"; ALTER TABLE "model_calls" ADD CONSTRAINT "model_calls_units_check" CHECK ("model_calls"."units" between 0 and 2);
ALTER TABLE "model_calls" DROP CONSTRAINT "model_calls_units_check";--> statement-breakpoint
ALTER TABLE "model_calls" ADD CONSTRAINT "model_calls_units_check" CHECK ("model_calls"."units" between 0 and 3);