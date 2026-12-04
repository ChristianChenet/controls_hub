import sqlite3, json, sys
path = r'C:\Users\Daikin\.n8n\database.sqlite'
conn = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=10)
conn.row_factory = sqlite3.Row
cur = conn.cursor()
for row in cur.execute("SELECT id, name, active, updatedAt FROM workflow_entity WHERE name LIKE '%Frota%' OR id='VG3sj6yy87GSCSYw' LIMIT 20"):
    print(dict(row))
conn.close()
