export const ACTIVE_PROJECT_MEMORY_QUERY = `
SELECT m.id, m.session_id, m.actor_id, m.type, m.authority, m.content,
       m.reasoning, m.content_sha256, m.provenance_type, m.provenance_uri,
       m.captured_at,
       e.embedding <=> $2::VECTOR AS cosine_distance
FROM memory_embeddings AS e
JOIN memory_records AS m
  ON e.project_id = m.project_id AND e.memory_id = m.id
LEFT JOIN memory_supersessions AS s
  ON s.project_id = m.project_id AND s.superseded_memory_id = m.id
WHERE e.project_id = $1::UUID
  AND m.project_id = $1::UUID
  AND s.id IS NULL
  AND m.type != 'proposed_next_step'
  AND (m.type != 'authorized_next_step' OR m.authority IN ('approved', 'mandated'))
ORDER BY e.embedding <=> $2::VECTOR, m.captured_at DESC, m.id ASC
LIMIT $3
`;

export interface SqlExecutor { query<T>(sql: string, parameters: readonly unknown[]): Promise<readonly T[]> }

export async function retrieveActiveProjectMemory<T>(db: SqlExecutor, projectId: string, embeddingLiteral: string, limit: number): Promise<readonly T[]> {
  if (limit < 1 || limit > 100) throw new Error("Retrieval limit must be between 1 and 100");
  return db.query<T>(ACTIVE_PROJECT_MEMORY_QUERY, [projectId, embeddingLiteral, limit]);
}
