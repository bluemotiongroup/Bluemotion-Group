CREATE TABLE "opportunity_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	"received_on" date NOT NULL,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "opportunity_receipts" ADD CONSTRAINT "opportunity_receipts_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_receipts" ADD CONSTRAINT "opportunity_receipts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "opp_receipts_opp_idx" ON "opportunity_receipts" USING btree ("opportunity_id");--> statement-breakpoint
CREATE INDEX "opp_receipts_date_idx" ON "opportunity_receipts" USING btree ("received_on");--> statement-breakpoint
ALTER TABLE "opportunity_receipts" ADD CONSTRAINT "opp_receipts_amount_positive" CHECK ("amount_cents" > 0);
