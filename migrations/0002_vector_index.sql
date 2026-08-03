-- PRECONDITION: an authorized CockroachDB operator has separately enabled
-- feature.vector_index.enabled. See migrations/operator/enable_vector_index.sql.
-- The project_id prefix is mandatory in retrieval queries. vector_cosine_ops
-- matches semantic retrieval using cosine distance.
CREATE VECTOR INDEX IF NOT EXISTS memory_embeddings_project_cosine_idx
  ON memory_embeddings (project_id, embedding vector_cosine_ops);
