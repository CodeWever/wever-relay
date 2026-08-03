-- OPERATOR-ONLY STEP. Never run from application migrations.
-- Requires cluster-setting authority and was not executed during foundation work.
SET CLUSTER SETTING feature.vector_index.enabled = true;
