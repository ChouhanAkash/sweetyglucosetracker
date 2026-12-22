const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

async function initDatabase() {
  const sqlPath = path.join(__dirname, 'init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await pool.query(sql);
}

if (require.main === module) {
  initDatabase()
    .then(() => {
      console.log('Database initialized successfully.');
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}

module.exports = initDatabase;
