import dotenv from 'dotenv';
dotenv.config();

import { createServer } from 'node:http';
import app, { frontendOrigin } from './app';
import { attachRoadmapSocket } from './services/roadmapSocket';

const PORT = process.env.PORT || 5001;

const server = createServer(app);
attachRoadmapSocket(server, frontendOrigin);
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
