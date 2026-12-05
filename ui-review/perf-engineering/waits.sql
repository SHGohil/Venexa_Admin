SET NOCOUNT ON;
SELECT CONVERT(varchar(8), SYSDATETIME(), 108) AS at, r.session_id, r.blocking_session_id AS blocker, r.wait_type, r.wait_time, r.command, DB_NAME(r.database_id) AS db,
       LEFT(REPLACE(REPLACE(t.text, CHAR(10), ' '), CHAR(13), ' '), 120) AS sql_text
FROM sys.dm_exec_requests r CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE r.session_id <> @@SPID AND r.wait_time > 1000;
