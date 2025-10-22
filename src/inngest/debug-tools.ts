import { z } from "zod";
import { validateSandboxHealth } from "./utils";

export const createDebugSandboxTool = (sandboxId: string) => ({
  name: "debugSandbox",
  description: "Debug sandbox health and diagnose issues",
  parameters: z.object({}),
  handler: async ({}, { step }: any) => {
    return await step?.run("debugSandbox", async () => {
      const healthCheck = await validateSandboxHealth(sandboxId);
      const debugInfo = {
        sandboxId,
        timestamp: new Date().toISOString(),
        health: healthCheck,
        recommendations: [] as string[]
      };

      // Add recommendations based on issues
      if (healthCheck.issues.includes("Port 3000 not accessible")) {
        debugInfo.recommendations.push("Try restarting the Next.js dev server");
      }
      if (healthCheck.issues.includes("Next.js dev process not running")) {
        debugInfo.recommendations.push("Start the Next.js dev server with 'npm run dev'");
      }
      if (healthCheck.issues.includes("package.json not found")) {
        debugInfo.recommendations.push("Ensure you're in the correct directory with package.json");
      }
      if (healthCheck.issues.includes("Sandbox not responsive")) {
        debugInfo.recommendations.push("Sandbox may have timed out, try creating a new one");
      }

      return JSON.stringify(debugInfo, null, 2);
    });
  },
});
