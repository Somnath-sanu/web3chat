import { messagesRouter } from "@/modules/messages/server/routers";
import { createTRPCRouter } from "../init";
import { projectsRouter } from "@/modules/projects/server/routers";

export const appRouter = createTRPCRouter({
  projects: projectsRouter,
  messages: messagesRouter
});

// export type definition of API
export type AppRouter = typeof appRouter;
