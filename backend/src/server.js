import http from 'http';
import app from './app.js';
import env from './config/env.js';
import { ensureDatabaseSchema, testDatabaseConnection } from './config/db.js';
import { initSocket } from './socket/index.js';

async function startServer() {
  try {
    await testDatabaseConnection();
    await ensureDatabaseSchema();
    console.log(`Connected to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
  } catch (error) {
    console.error('Failed to connect to MySQL database:', error.message);
    console.error('Make sure MySQL is running and database credentials in .env are valid.');
    process.exit(1);
  }

  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.port, () => {
    console.log(`ChatWave backend listening on http://localhost:${env.port}`);
  });
}

startServer();
