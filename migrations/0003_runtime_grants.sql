-- Apply only after an authorized operator has created the LOGIN identity
-- wever_relay_app through a secure process. This file does not create an
-- identity, set a password, grant role-management options, or grant DDL.
USE wever_relay;
SET search_path TO public;

REVOKE CREATE ON DATABASE wever_relay FROM wever_relay_app;
REVOKE CREATE ON SCHEMA public FROM wever_relay_app;

GRANT CONNECT ON DATABASE wever_relay TO wever_relay_app;
GRANT USAGE ON SCHEMA public TO wever_relay_app;
GRANT USAGE ON TYPE actor_kind, memory_type, authority_level,
  provenance_kind, continuation_status, audit_event_type, packet_section
  TO wever_relay_app;

GRANT INSERT ON TABLE
  projects,
  actors,
  work_sessions,
  evidence_references,
  memory_records,
  memory_evidence,
  memory_supersessions,
  memory_embeddings,
  continuation_requests,
  continuation_packets,
  packet_citations,
  packet_acknowledgments,
  audit_events
  TO wever_relay_app;

-- SELECT covers explicit reads plus every INSERT ... ON CONFLICT target,
-- because CockroachDB requires SELECT authority for conflict handling.
GRANT SELECT ON TABLE
  projects,
  actors,
  work_sessions,
  evidence_references,
  memory_records,
  memory_evidence,
  memory_supersessions,
  memory_embeddings,
  continuation_requests,
  continuation_packets,
  packet_citations,
  packet_acknowledgments,
  audit_events
  TO wever_relay_app;

-- These are the only state transitions in the current model. CockroachDB
-- grants UPDATE at table level, so application code must restrict changed
-- columns to ended_at or request status/completed_at and retain audit events.
GRANT UPDATE ON TABLE work_sessions, continuation_requests TO wever_relay_app;
