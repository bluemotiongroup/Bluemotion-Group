CREATE TYPE "public"."media_booking_status" AS ENUM('em_analise', 'recusado', 'aguardando_pagamento', 'pago', 'cancelado', 'expirado');--> statement-breakpoint
CREATE TABLE "media_booking_screens" (
	"booking_id" uuid NOT NULL,
	"screen_id" uuid NOT NULL,
	"price_cents" bigint NOT NULL,
	CONSTRAINT "media_booking_screens_booking_id_screen_id_pk" PRIMARY KEY("booking_id","screen_id")
);
--> statement-breakpoint
CREATE TABLE "media_bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" bigserial NOT NULL,
	"public_token" text NOT NULL,
	"status" "media_booking_status" DEFAULT 'em_analise' NOT NULL,
	"advertiser_name" text NOT NULL,
	"advertiser_doc" text NOT NULL,
	"advertiser_email" text NOT NULL,
	"advertiser_phone" text,
	"company_id" uuid,
	"category" text NOT NULL,
	"ad_description" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"weeks" smallint NOT NULL,
	"total_cents" bigint NOT NULL,
	"creative_id" uuid NOT NULL,
	"review" jsonb,
	"review_attempts" integer DEFAULT 0 NOT NULL,
	"reviewed_at" timestamp with time zone,
	"asaas_customer_id" text,
	"asaas_payment_id" text,
	"invoice_url" text,
	"payment_due_date" date,
	"paid_at" timestamp with time zone,
	"paid_cents" bigint,
	"invoice_status" text,
	"asaas_invoice_id" text,
	"terms_version" text NOT NULL,
	"accepted_terms_at" timestamp with time zone NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_bookings_number_unique" UNIQUE("number"),
	CONSTRAINT "media_bookings_public_token_unique" UNIQUE("public_token"),
	CONSTRAINT "media_bookings_asaas_payment_id_unique" UNIQUE("asaas_payment_id")
);
--> statement-breakpoint
CREATE TABLE "media_creatives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sha256" text NOT NULL,
	"mime" text NOT NULL,
	"width_px" integer NOT NULL,
	"height_px" integer NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_payment_events" (
	"id" text PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"payment_id" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_play_counts" (
	"screen_id" uuid NOT NULL,
	"booking_id" uuid NOT NULL,
	"day" date NOT NULL,
	"plays" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "media_play_counts_screen_id_booking_id_day_pk" PRIMARY KEY("screen_id","booking_id","day")
);
--> statement-breakpoint
CREATE TABLE "media_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"venue_type" text NOT NULL,
	"description" text,
	"apply_shopping_restriction" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_points_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "media_screens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"point_id" uuid NOT NULL,
	"name" text NOT NULL,
	"placement" text NOT NULL,
	"width_px" integer NOT NULL,
	"height_px" integer NOT NULL,
	"slot_seconds" smallint DEFAULT 15 NOT NULL,
	"loop_seconds" smallint DEFAULT 180 NOT NULL,
	"open_time" text DEFAULT '10:00' NOT NULL,
	"close_time" text DEFAULT '22:00' NOT NULL,
	"weekly_price_cents" bigint,
	"active" boolean DEFAULT true NOT NULL,
	"player_token" text NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_screens_player_token_unique" UNIQUE("player_token")
);
--> statement-breakpoint
ALTER TABLE "media_booking_screens" ADD CONSTRAINT "media_booking_screens_booking_id_media_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."media_bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_booking_screens" ADD CONSTRAINT "media_booking_screens_screen_id_media_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "public"."media_screens"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_bookings" ADD CONSTRAINT "media_bookings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_bookings" ADD CONSTRAINT "media_bookings_creative_id_media_creatives_id_fk" FOREIGN KEY ("creative_id") REFERENCES "public"."media_creatives"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_play_counts" ADD CONSTRAINT "media_play_counts_screen_id_media_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "public"."media_screens"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_play_counts" ADD CONSTRAINT "media_play_counts_booking_id_media_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."media_bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_screens" ADD CONSTRAINT "media_screens_point_id_media_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."media_points"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_booking_screens_screen_idx" ON "media_booking_screens" USING btree ("screen_id");--> statement-breakpoint
CREATE INDEX "media_bookings_status_idx" ON "media_bookings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "media_bookings_dates_idx" ON "media_bookings" USING btree ("start_date","end_date");--> statement-breakpoint
CREATE INDEX "media_screens_point_idx" ON "media_screens" USING btree ("point_id");