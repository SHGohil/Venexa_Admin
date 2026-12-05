#!/bin/bash
# poll the SQL Server status views (read-only) every second for N seconds
end=$((SECONDS+$1))
while [ $SECONDS -lt $end ]; do
  "/c/Program Files/Microsoft SQL Server/Client SDK/ODBC/170/Tools/Binn/sqlcmd" -S 'localhost\SQLEXPRESS' -E -h -1 -W -s '|' -i waits.sql 2>&1 | grep -v '^$'
  sleep 1
done
