import { createApp } from "./app.js";
import { parsePort } from "./config.js";

const port = parsePort(process.env.PORT);

// Express 5 invokes the listen callback with the error when binding fails (e.g. EADDRINUSE).
createApp().listen(port, (error?: Error) => {
  if (error) {
    console.error(`API failed to listen on port ${port}:`, error);
    process.exit(1);
  }
  console.log(`API listening on http://localhost:${port}`);
});
