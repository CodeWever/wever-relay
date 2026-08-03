-- Apply only to the selected empty wever_relay database. CockroachDB schema
-- changes run as individual implicit transactions. Do not wrap this file in
-- BEGIN/COMMIT. IF NOT EXISTS checks names only, not object definitions, so
-- the live runbook requires a clean preflight and post-apply SHOW CREATE audit.
USE wever_relay;
SET search_path TO public;

CREATE TYPE IF NOT EXISTS actor_kind AS ENUM ('human', 'agent', 'system');
CREATE TYPE IF NOT EXISTS memory_type AS ENUM ('objective', 'decision', 'constraint', 'protected_asset', 'evidence', 'failed_approach', 'open_question', 'proposed_next_step', 'authorized_next_step');
CREATE TYPE IF NOT EXISTS authority_level AS ENUM ('observation', 'proposal', 'approved', 'mandated');
CREATE TYPE IF NOT EXISTS provenance_kind AS ENUM ('human_instruction', 'agent_observation', 'tool_result', 'document');
CREATE TYPE IF NOT EXISTS continuation_status AS ENUM ('pending', 'completed', 'failed');
CREATE TYPE IF NOT EXISTS audit_event_type AS ENUM ('retrieval_requested', 'memory_retrieved', 'packet_created', 'packet_acknowledged', 'mcp_tool_called');
CREATE TYPE IF NOT EXISTS packet_section AS ENUM ('objective', 'constraints', 'decisions', 'failed_approaches', 'evidence', 'open_questions', 'next_authorized_action');

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name STRING NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS actors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  external_subject STRING NULL,
  display_name STRING NOT NULL,
  kind actor_kind NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, id)
);

CREATE TABLE IF NOT EXISTS work_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  actor_id UUID NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ NULL,
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id),
  UNIQUE (project_id, id)
);

CREATE TABLE IF NOT EXISTS evidence_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  storage_uri STRING NOT NULL,
  media_type STRING NOT NULL,
  content_sha256 STRING NOT NULL CHECK (length(content_sha256) = 64),
  byte_length INT8 NULL CHECK (byte_length IS NULL OR byte_length >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, id),
  UNIQUE (project_id, content_sha256)
);

-- Memory rows are append-only. Active status is derived from the absence of a
-- supersession edge, so prior guidance remains attributable and auditable.
CREATE TABLE IF NOT EXISTS memory_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  session_id UUID NOT NULL,
  actor_id UUID NOT NULL,
  type memory_type NOT NULL,
  authority authority_level NOT NULL,
  content STRING NOT NULL CHECK (length(trim(content)) > 0),
  reasoning STRING NULL,
  content_sha256 STRING NOT NULL CHECK (length(content_sha256) = 64),
  provenance_type provenance_kind NOT NULL,
  provenance_uri STRING NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, session_id) REFERENCES work_sessions(project_id, id),
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id),
  UNIQUE (project_id, id),
  CHECK (type != 'authorized_next_step' OR authority IN ('approved', 'mandated'))
);

CREATE TABLE IF NOT EXISTS memory_evidence (
  project_id UUID NOT NULL,
  memory_id UUID NOT NULL,
  evidence_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, memory_id, evidence_id),
  FOREIGN KEY (project_id, memory_id) REFERENCES memory_records(project_id, id),
  FOREIGN KEY (project_id, evidence_id) REFERENCES evidence_references(project_id, id)
);

CREATE TABLE IF NOT EXISTS memory_supersessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  superseded_memory_id UUID NOT NULL,
  superseding_memory_id UUID NOT NULL,
  actor_id UUID NOT NULL,
  reason STRING NOT NULL CHECK (length(trim(reason)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, superseded_memory_id) REFERENCES memory_records(project_id, id),
  FOREIGN KEY (project_id, superseding_memory_id) REFERENCES memory_records(project_id, id),
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id),
  UNIQUE (project_id, superseded_memory_id),
  CHECK (superseded_memory_id != superseding_memory_id)
);

-- Lifecycle status is derived rather than mutated, preserving append-only
-- history while exposing active versus superseded state explicitly.
CREATE VIEW IF NOT EXISTS memory_record_state AS
SELECT m.id,
       m.project_id,
       m.session_id,
       m.actor_id,
       m.type,
       m.authority,
       m.content,
       m.reasoning,
       m.content_sha256,
       m.provenance_type,
       m.provenance_uri,
       m.captured_at,
       CASE WHEN s.id IS NULL THEN 'active' ELSE 'superseded' END AS status,
       s.superseding_memory_id,
       s.reason AS supersession_reason,
       s.created_at AS superseded_at
FROM memory_records AS m
LEFT JOIN memory_supersessions AS s
  ON s.project_id = m.project_id AND s.superseded_memory_id = m.id;

CREATE TABLE IF NOT EXISTS memory_embeddings (
  project_id UUID NOT NULL,
  memory_id UUID NOT NULL,
  embedding_model STRING NOT NULL,
  embedding VECTOR(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, memory_id),
  FOREIGN KEY (project_id, memory_id) REFERENCES memory_records(project_id, id)
);

CREATE TABLE IF NOT EXISTS continuation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  actor_id UUID NOT NULL,
  goal STRING NOT NULL CHECK (length(trim(goal)) > 0),
  goal_sha256 STRING NOT NULL CHECK (length(goal_sha256) = 64),
  idempotency_key STRING NOT NULL CHECK (length(trim(idempotency_key)) > 0),
  status continuation_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL,
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id),
  UNIQUE (project_id, id),
  UNIQUE (project_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS continuation_packets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  request_id UUID NOT NULL,
  packet_content JSONB NOT NULL,
  packet_sha256 STRING NOT NULL CHECK (length(packet_sha256) = 64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, request_id) REFERENCES continuation_requests(project_id, id),
  UNIQUE (project_id, id),
  UNIQUE (project_id, request_id)
);

CREATE TABLE IF NOT EXISTS packet_citations (
  project_id UUID NOT NULL,
  packet_id UUID NOT NULL,
  memory_id UUID NOT NULL,
  section packet_section NOT NULL,
  ordinal INT4 NOT NULL CHECK (ordinal >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, packet_id, section, ordinal),
  FOREIGN KEY (project_id, packet_id) REFERENCES continuation_packets(project_id, id),
  FOREIGN KEY (project_id, memory_id) REFERENCES memory_records(project_id, id),
  UNIQUE (project_id, packet_id, memory_id, section)
);

CREATE TABLE IF NOT EXISTS packet_acknowledgments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  packet_id UUID NOT NULL,
  actor_id UUID NOT NULL,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, packet_id) REFERENCES continuation_packets(project_id, id),
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id),
  UNIQUE (project_id, packet_id, actor_id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  actor_id UUID NULL,
  type audit_event_type NOT NULL,
  subject_id UUID NULL,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  content_sha256 STRING NULL CHECK (content_sha256 IS NULL OR length(content_sha256) = 64),
  FOREIGN KEY (project_id, actor_id) REFERENCES actors(project_id, id)
);

CREATE INDEX IF NOT EXISTS memory_project_type_recency_idx ON memory_records (project_id, type, captured_at DESC);
CREATE INDEX IF NOT EXISTS memory_project_recency_idx ON memory_records (project_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS memory_project_session_idx ON memory_records (project_id, session_id, captured_at);
CREATE INDEX IF NOT EXISTS memory_project_authority_idx ON memory_records (project_id, authority, captured_at DESC);
CREATE INDEX IF NOT EXISTS memory_project_hash_idx ON memory_records (project_id, content_sha256);
CREATE INDEX IF NOT EXISTS supersession_project_new_idx ON memory_supersessions (project_id, superseding_memory_id);
CREATE INDEX IF NOT EXISTS request_project_status_recency_idx ON continuation_requests (project_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS citation_project_memory_packet_idx ON packet_citations (project_id, memory_id, packet_id);
CREATE UNIQUE INDEX IF NOT EXISTS packet_single_authorized_action_idx
  ON packet_citations (project_id, packet_id)
  WHERE section = 'next_authorized_action';
CREATE INDEX IF NOT EXISTS audit_project_recency_idx ON audit_events (project_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_project_type_recency_idx ON audit_events (project_id, type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_project_subject_idx ON audit_events (project_id, subject_id, occurred_at);
