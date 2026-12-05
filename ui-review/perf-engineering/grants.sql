SET NOCOUNT ON;
SELECT TOP 12 qs.execution_count AS runs, qs.max_grant_kb AS max_grant_kb, qs.max_used_grant_kb AS used_kb,
  qs.max_elapsed_time/1000 AS max_ms, (qs.total_elapsed_time/qs.execution_count)/1000 AS avg_ms, qs.max_logical_reads AS max_reads,
  LEFT(REPLACE(REPLACE(SUBSTRING(t.text, 1, 600), CHAR(10), ' '), CHAR(13), ' '), 330) AS sql_text
FROM sys.dm_exec_query_stats qs CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) t
WHERE qs.last_execution_time > DATEADD(minute, -10, SYSDATETIME())
ORDER BY qs.max_grant_kb DESC;
SELECT COUNT(*) AS waits_recorded FROM (SELECT 1 x) z;
