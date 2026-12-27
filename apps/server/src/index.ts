import { config } from './config.js';
import { createServer } from './server.js';

await createServer().listen(config.port);
console.log(`Realms of Eternia relay listening on port ${config.port}`);
