-- OPERATOR-ONLY STEP. Never run from application migrations.
-- David reported on August 2, 2026 that this setting is already true on the
-- wever-relay cluster. Confirm that fact read-only in the live preflight. Do
-- not execute this statement when the setting is true. If it is false, stop
-- and obtain separate authorization because this is a cluster-wide change.
SET CLUSTER SETTING feature.vector_index.enabled = true;
