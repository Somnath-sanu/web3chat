import { SANDBOX_TIMEOUT } from "@/types";
import { Sandbox } from "@e2b/code-interpreter";
import { AgentResult, TextMessage } from "@inngest/agent-kit";

export async function getSandbox(sandboxId: string) {
  const sandbox = await Sandbox.connect(sandboxId);
  await sandbox.setTimeout(SANDBOX_TIMEOUT);

  return sandbox;
}

export function lastAssistantTextMessageContent(result: AgentResult) {
  const lastAssistantTextMessageIndex = result.output.findLastIndex(
    (message) => message.role === "assistant"
  );

  const message = result.output[lastAssistantTextMessageIndex] as
    | TextMessage
    | undefined;

  return message?.content
    ? typeof message.content === "string"
      ? message.content
      : message.content.map((c) => c.text).join("")
    : undefined;
}

export async function executeTerminalCommand(
  sandboxId: string,
  command: string
): Promise<string> {
  const buffers = { stdout: "", stderr: "" };

  try {
    const sandbox = await getSandbox(sandboxId);

    // Handle npm install commands with special timeout and flags
    let timeoutMs = 30000; // Default 30 seconds
    let processedCommand = command;

    if (command.includes("npm install")) {
      timeoutMs = 300000; // 5 minutes for npm install
      // Add flags to handle peer dependency issues
      if (
        !command.includes("--legacy-peer-deps") &&
        !command.includes("--force")
      ) {
        processedCommand = command.replace(
          "npm install",
          "npm install --legacy-peer-deps --no-audit --no-fund"
        );
      }
    }

    const result = await sandbox.commands.run(processedCommand, {
      timeoutMs,
      onStdout: (data: string) => {
        buffers.stdout += data;
      },
      onStderr: (data: string) => {
        buffers.stderr += data;
      },
    });

    return result.stdout;
  } catch (error) {
    console.error(
      `Command failed: ${error} \nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`
    );

    // If npm install failed, try with force flag
    if (command.includes("npm install") && !command.includes("--force")) {
      try {
        console.log("Retrying npm install with --force flag...");
        const sandbox = await getSandbox(sandboxId);
        const forceCommand = command.replace(
          "npm install",
          "npm install --force --legacy-peer-deps"
        );
        const retryResult = await sandbox.commands.run(forceCommand, {
          timeoutMs: 300000,
          onStdout: (data: string) => {
            buffers.stdout += data;
          },
          onStderr: (data: string) => {
            buffers.stderr += data;
          },
        });
        return `Retry successful: ${retryResult.stdout}`;
      } catch (retryError) {
        console.error("Retry also failed:", retryError);
      }
    }

    return `Command failed: ${error} \nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`;
  }
}

export async function validateSandboxHealth(sandboxId: string): Promise<{
  isHealthy: boolean;
  issues: string[];
  details: any;
}> {
  const issues: string[] = [];
  const details: any = {};

  try {
    const sandbox = await Sandbox.connect(sandboxId);

    // Check if sandbox is responsive
    try {
      const pingResult = await sandbox.commands.run("echo 'sandbox-ping'", {
        timeoutMs: 10000,
      });
      details.ping = pingResult.stdout.includes("sandbox-ping")
        ? "OK"
        : "FAILED";
    } catch (error) {
      issues.push("Sandbox not responsive");
      details.ping = "FAILED";
    }

    // Check if port 3000 is open
    try {
      const portCheck = await sandbox.commands.run(
        "curl -f http://localhost:3000 > /dev/null 2>&1 && echo 'port-open' || echo 'port-closed'",
        {
          timeoutMs: 10000,
        }
      );
      details.port3000 = portCheck.stdout.includes("port-open")
        ? "OK"
        : "FAILED";
      if (!portCheck.stdout.includes("port-open")) {
        issues.push("Port 3000 not accessible");
      }
    } catch (error) {
      issues.push("Port 3000 check failed");
      details.port3000 = "FAILED";
    }

    // Check if Next.js process is running
    try {
      const processCheck = await sandbox.commands.run(
        "ps aux | grep 'next dev' | grep -v grep || echo 'no-next-process'",
        {
          timeoutMs: 10000,
        }
      );
      details.nextProcess = processCheck.stdout.includes("next dev")
        ? "OK"
        : "FAILED";
      if (!processCheck.stdout.includes("next dev")) {
        issues.push("Next.js dev process not running");
      }
    } catch (error) {
      issues.push("Process check failed");
      details.nextProcess = "FAILED";
    }

    // Check npm/node versions
    try {
      const nodeVersion = await sandbox.commands.run("node --version", {
        timeoutMs: 5000,
      });
      const npmVersion = await sandbox.commands.run("npm --version", {
        timeoutMs: 5000,
      });
      details.nodeVersion = nodeVersion.stdout.trim();
      details.npmVersion = npmVersion.stdout.trim();
    } catch (error) {
      issues.push("Node/npm version check failed");
    }

    // Check if package.json exists and is valid
    try {
      const packageCheck = await sandbox.commands.run(
        "test -f package.json && echo 'exists' || echo 'missing'",
        {
          timeoutMs: 5000,
        }
      );
      details.packageJson = packageCheck.stdout.includes("exists")
        ? "OK"
        : "MISSING";
      if (!packageCheck.stdout.includes("exists")) {
        issues.push("package.json not found");
      }
    } catch (error) {
      issues.push("package.json check failed");
    }

    return {
      isHealthy: issues.length === 0,
      issues,
      details,
    };
  } catch (error) {
    return {
      isHealthy: false,
      issues: [`Sandbox connection failed: ${error}`],
      details: { error: String(error) },
    };
  }
}
