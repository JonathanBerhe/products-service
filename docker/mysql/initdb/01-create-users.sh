#!/bin/bash
# The MySQL image runs this once, on the first start with an empty data volume.
# It creates two users with least privilege:
#   - the API user can read and write rows, but cannot change the schema
#   - the migration user owns the schema of the application database
set -euo pipefail

mysql --protocol=socket -uroot -p"${MYSQL_ROOT_PASSWORD}" <<SQL
CREATE USER IF NOT EXISTS '${APP_DB_USER}'@'%' IDENTIFIED BY '${APP_DB_PASSWORD}';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`${MYSQL_DATABASE}\`.* TO '${APP_DB_USER}'@'%';

CREATE USER IF NOT EXISTS '${MIGRATOR_DB_USER}'@'%' IDENTIFIED BY '${MIGRATOR_DB_PASSWORD}';
GRANT ALL PRIVILEGES ON \`${MYSQL_DATABASE}\`.* TO '${MIGRATOR_DB_USER}'@'%';

FLUSH PRIVILEGES;
SQL
