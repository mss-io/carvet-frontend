import { handleRequest } from "./proxy";

type WorkerEnv = Env & {
  ACCESS_CLIENT_ID?: string;
  ACCESS_CLIENT_SECRET?: string;
};

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<WorkerEnv>;
