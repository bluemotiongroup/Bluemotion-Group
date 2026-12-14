CREATE TYPE "public"."agent_capability" AS ENUM('operational', 'limited', 'planned');--> statement-breakpoint
CREATE TYPE "public"."agent_kind" AS ENUM('ceo', 'director', 'manager', 'specialist');--> statement-breakpoint
CREATE TYPE "public"."agent_message_kind" AS ENUM('delegation', 'report', 'escalation', 'info', 'approval');--> statement-breakpoint
CREATE TYPE "public"."agent_state" AS ENUM('idle', 'working', 'waiting_approval', 'blocked', 'error', 'paused');--> statement-breakpoint
CREATE TYPE "public"."agent_task_origin" AS ENUM('owner', 'jarvis', 'agent', 'automation');--> statement-breakpoint
CREATE TYPE "public"."agent_task_status" AS ENUM('queued', 'running', 'waiting_approval', 'waiting_subtasks', 'done', 'failed', 'escalated', 'cancelled');--> statement-breakpoint
CREATE TABLE "agent_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"kind" "agent_message_kind" NOT NULL,
	"from_agent_key" text,
	"from_user_id" uuid,
	"to_agent_key" text,
	"body" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" bigserial NOT NULL,
	"title" text NOT NULL,
	"instructions" text NOT NULL,
	"agent_id" uuid NOT NULL,
	"parent_task_id" uuid,
	"root_task_id" uuid,
	"depth" smallint DEFAULT 0 NOT NULL,
	"origin" "agent_task_origin" NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"requested_by_agent_key" text,
	"priority" "task_priority" DEFAULT 'medium' NOT NULL,
	"status" "agent_task_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" text,
	"due_date" date,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"result" text,
	"error" text,
	"escalated_to" text,
	"human_interventions" integer DEFAULT 0 NOT NULL,
	"steps" integer DEFAULT 0 NOT NULL,
	"related_entity_type" text,
	"related_entity_id" text,
	"conversation_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_tasks_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"kind" "agent_kind" NOT NULL,
	"department_id" uuid NOT NULL,
	"reports_to_key" text,
	"capability" "agent_capability" NOT NULL,
	"depends_on" text,
	"responsibilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"autonomy_ceiling" smallint DEFAULT 2 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"state" "agent_state" DEFAULT 'idle' NOT NULL,
	"state_reason" text,
	"current_task_id" uuid,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"last_active_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agents_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "tool_autonomy" (
	"tool_name" text PRIMARY KEY NOT NULL,
	"level" smallint NOT NULL,
	"note" text,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_tool_executions" ADD COLUMN "agent_task_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "agent_task_id" uuid;--> statement-breakpoint
ALTER TABLE "departments" ADD COLUMN "mission" text;--> statement-breakpoint
ALTER TABLE "departments" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "departments" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_task_id_agent_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."agent_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tasks" ADD CONSTRAINT "agent_tasks_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_tasks" ADD CONSTRAINT "agent_tasks_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_autonomy" ADD CONSTRAINT "tool_autonomy_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_messages_task_idx" ON "agent_messages" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_messages_created_idx" ON "agent_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "agent_tasks_queue_idx" ON "agent_tasks" USING btree ("status","run_after");--> statement-breakpoint
CREATE INDEX "agent_tasks_agent_idx" ON "agent_tasks" USING btree ("agent_id","status");--> statement-breakpoint
CREATE INDEX "agent_tasks_parent_idx" ON "agent_tasks" USING btree ("parent_task_id");--> statement-breakpoint
CREATE INDEX "agent_tasks_requester_idx" ON "agent_tasks" USING btree ("requested_by_user_id","status");--> statement-breakpoint
CREATE INDEX "agents_department_idx" ON "agents" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "ai_tool_exec_task_idx" ON "ai_tool_executions" USING btree ("agent_task_id");--> statement-breakpoint
CREATE INDEX "ai_usage_agent_task_idx" ON "ai_usage" USING btree ("agent_task_id");