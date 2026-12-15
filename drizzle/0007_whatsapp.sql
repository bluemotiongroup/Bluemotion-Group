CREATE TYPE "public"."wa_consent" AS ENUM('nao_informado', 'aceito', 'recusado');--> statement-breakpoint
CREATE TYPE "public"."wa_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."wa_mode" AS ENUM('agente', 'humano');--> statement-breakpoint
CREATE TABLE "wa_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wa_id" text NOT NULL,
	"profile_name" text,
	"name" text,
	"company_id" uuid,
	"contact_id" uuid,
	"opportunity_id" uuid,
	"mode" "wa_mode" DEFAULT 'agente' NOT NULL,
	"handoff_reason" text,
	"handoff_at" timestamp with time zone,
	"consent" "wa_consent" DEFAULT 'nao_informado' NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_source" text,
	"consent_asked_at" timestamp with time zone,
	"last_inbound_at" timestamp with time zone,
	"last_outbound_at" timestamp with time zone,
	"last_followup_at" timestamp with time zone,
	"followup_count" smallint DEFAULT 0 NOT NULL,
	"processing_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wa_contacts_wa_id_unique" UNIQUE("wa_id")
);
--> statement-breakpoint
CREATE TABLE "wa_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"direction" "wa_direction" NOT NULL,
	"wa_message_id" text,
	"kind" text DEFAULT 'text' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"author" text NOT NULL,
	"user_id" uuid,
	"template_name" text,
	"status" text NOT NULL,
	"error" text,
	"pricing_category" text,
	"pricing_type" text,
	"cost_e4" integer,
	"status_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wa_messages_wa_message_id_unique" UNIQUE("wa_message_id")
);
--> statement-breakpoint
ALTER TABLE "wa_contacts" ADD CONSTRAINT "wa_contacts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_contacts" ADD CONSTRAINT "wa_contacts_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_contacts" ADD CONSTRAINT "wa_contacts_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_contact_id_wa_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."wa_contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wa_contacts_inbound_idx" ON "wa_contacts" USING btree ("last_inbound_at");--> statement-breakpoint
CREATE INDEX "wa_messages_contact_idx" ON "wa_messages" USING btree ("contact_id","created_at");--> statement-breakpoint
CREATE INDEX "wa_messages_created_idx" ON "wa_messages" USING btree ("created_at");