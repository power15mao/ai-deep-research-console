import express from "express";
import { resolve } from "node:path";
import { createApiRouter } from "./api/routes";

type ServerOptions = {
  projectRoot?: string;
};

export function createApp(options: ServerOptions = {}) {
  const app = express();
  const projectRoot = resolve(options.projectRoot ?? ".");

  app.use(express.json());
  app.use("/api", createApiRouter({ projectRoot }));
  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    response.status(500).json({ error: (error as Error).message });
  });

  return app;
}

export function startServer(options: ServerOptions & { port?: number } = {}) {
  const port = options.port ?? Number(process.env.PORT ?? 3217);
  const app = createApp(options);
  return app.listen(port, "127.0.0.1", () => {
    console.log(`decision console listening on http://127.0.0.1:${port}`);
  });
}

if (process.argv[1]?.endsWith("server.ts") || process.argv[1]?.endsWith("server.js")) {
  startServer();
}
