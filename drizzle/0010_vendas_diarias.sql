CREATE TYPE "public"."sales_channel" AS ENUM('email', 'site', 'telefone', 'sem_canal');--> statement-breakpoint
CREATE TYPE "public"."sales_message_kind" AS ENUM('primeiro_contato', 'retorno', 'retomada', 'resposta');--> statement-breakpoint
CREATE TYPE "public"."sales_message_status" AS ENUM('pendente', 'aprovada', 'enviando', 'enviada', 'descartada');--> statement-breakpoint
CREATE TYPE "public"."sales_reply_outcome" AS ENUM('interessada', 'reuniao', 'mais_tarde', 'sem_interesse', 'nao_contatar');--> statement-breakpoint
CREATE TABLE "sales_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" "sales_message_kind" NOT NULL,
	"step" smallint DEFAULT 1 NOT NULL,
	"channel" "sales_channel" NOT NULL,
	"recipient" text,
	"subject" text,
	"body" text NOT NULL,
	"reason" text,
	"status" "sales_message_status" DEFAULT 'pendente' NOT NULL,
	"approval_id" uuid,
	"agent_task_id" uuid,
	"prepared_by_agent" text,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"discard_reason" text,
	"sent_at" timestamp with time zone,
	"sent_by" uuid,
	"sent_via" text,
	"error" text,
	"replied_at" timestamp with time zone,
	"reply_text" text,
	"reply_outcome" "sales_reply_outcome",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "contact_opt_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "contact_opt_out_reason" text;--> statement-breakpoint
ALTER TABLE "sales_messages" ADD CONSTRAINT "sales_messages_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_messages" ADD CONSTRAINT "sales_messages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_messages" ADD CONSTRAINT "sales_messages_approval_id_approvals_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."approvals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_messages" ADD CONSTRAINT "sales_messages_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_messages" ADD CONSTRAINT "sales_messages_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sales_messages_status_idx" ON "sales_messages" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "sales_messages_opp_idx" ON "sales_messages" USING btree ("opportunity_id","created_at");--> statement-breakpoint
CREATE INDEX "sales_messages_company_idx" ON "sales_messages" USING btree ("company_id","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_messages_open_uq" ON "sales_messages" USING btree ("company_id") WHERE "sales_messages"."status" in ('pendente','aprovada','enviando');