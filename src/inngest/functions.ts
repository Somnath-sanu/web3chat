import {
  SYSTEM_PROMPT,
  TOOLS_DOCUMENTATION,
  HEADER_AGENT_PROMPT,
  HERO_AGENT_PROMPT,
  TESTIMONIALS_AGENT_PROMPT,
  LANDING_AGENT_PROMPT,
  FORM_AGENT_PROMPT,
  FOOTER_AGENT_PROMPT,
  LINT_CHECKER_AGENT_PROMPT,
  SERVER_GUARDIAN_AGENT_PROMPT,
  ENHANCED_SYSTEM_PROMPT,
  FRAGMENT_TITLE_PROMPT,
  RESPONSE_PROMPT,
  ERROR_DETECTIVE_AGENT_PROMPT,
  ENHANCED_PROMPT,
  ERROR_DETECTIVE_AGENT_PROMPT_V2,
  ENHANCED_SYSTEM_PROMPT_V2,
} from "@/constants/prompt";
import { inngest } from "./client";
import { Sandbox } from "@e2b/code-interpreter";
import {
  createAgent,
  createNetwork,
  createState,
  createTool,
  gemini,
  type Message,
} from "@inngest/agent-kit";
import { z } from "zod";
import { getSandbox, lastAssistantTextMessageContent } from "./utils";
import { createDebugSandboxTool } from "./debug-tools";
import { firecrawl } from "@/firecrawl";
import { SANDBOX_TIMEOUT } from "@/types";
import prisma from "@/lib/db";

export const multiAgentWebsiteBuilder = inngest.createFunction(
  { id: "multi-agent-website-builder" },
  { event: "website-builder/run" },
  async ({ event, step }) => {
    const sandboxId = await step.run("initialize-sandbox", async () => {
      const sandbox = await Sandbox.create("web3chat-nextjs");
      await sandbox.setTimeout(SANDBOX_TIMEOUT);
      const host = sandbox.getHost(3000);
      console.log(`Sandbox initialized: https://${host}`);
      return sandbox.sandboxId;
    });

    const previousMessages = await step.run(
      "get-previous-messages",
      async () => {
        const formattedMessages: Message[] = [];
        const messages = await prisma.message.findMany({
          where: { projectId: event.data.projectId },
          orderBy: { createdAt: "desc" },
          take: 5,
        });

        for (const message of messages) {
          formattedMessages.push({
            type: "text",
            role: message.role === "ASSISTANT" ? "assistant" : "user",
            content: message.content,
          });
        }

        return formattedMessages.reverse();
      }
    );

    // Shared file handler for all agents
    async function createOrUpdateFilesHandler(
      { files }: { files: Array<{ path: string; content: string }> },
      { step, network }: { step?: any; network?: any }
    ) {
      const newFiles = await step?.run("createOrUpdateFiles", async () => {
        try {
          const updatedFiles =
            (network && network.state && network.state.data.files) || {};
          const sandbox = await getSandbox(sandboxId);

          for (const file of files) {
            const safePath = file.path.replace(/\s+/g, "");
            if (safePath.includes("/home/user")) continue;
            await sandbox.files.write(safePath, file.content);
            updatedFiles[safePath] = file.content;
          }

          return updatedFiles;
        } catch (error) {
          return "Error: " + error;
        }
      });

      if (typeof newFiles === "object" && network) {
        network.state.data = network.state.data || {};
        network.state.data.files = newFiles;
      }

      return newFiles;
    }

    const enhancerState = createState({
      enhancedPrompt: "",
    });

    const promptEnhancerAgent = createAgent({
      name: "prompt-enhancer",
      description:
        "Enhances user prompts for better clarity and structure while keeping the user's message essence.",
      system: ENHANCED_PROMPT,
      model: gemini({
        model: "gemini-2.5-pro",
        defaultParameters: {
          generationConfig: {
            temperature: 0.1,
          },
        },
      }),
      tools: [
        createTool({
          name: "firecrawlSearch",
          description:
            "Search the web for latest Web3/Solana/DeFi websites to understand design patterns.",
          parameters: z.object({
            query: z
              .string()
              .describe("Search query for Web3/Solana/DeFi websites"),
            limit: z
              .number()
              .optional()
              .default(5)
              .describe("Number of results to return"),
          }),
          handler: async ({ query, limit }, { step }) => {
            return step?.run("firecrawlSearch", async () => {
              try {
                const searchResults = await firecrawl.search(query, {
                  limit: limit,
                  sources: [{ type: "web" }],
                });

                return JSON.stringify(searchResults, null, 2);
              } catch (error) {
                return `Firecrawl search error: ${error}`;
              }
            });
          },
        }),

        createTool({
          name: "firecrawlScrape",
          description:
            "Scrape specific URLs for detailed Web3/Solana/DeFi design pattern understanding",
          parameters: z.object({
            url: z
              .string()
              .describe("URL to scrape for Web3/Solana/DeFi website"),
            formats: z
              .array(z.string())
              .optional()
              .default(["markdown"])
              .describe("Output formats"),
          }),
          handler: async ({ url, formats }, { step }) => {
            return step?.run("firecrawlScrape", async () => {
              try {
                const scrapeResult = await firecrawl.scrape(url, {
                  formats: formats as any,
                  onlyMainContent: true,
                });

                return JSON.stringify(scrapeResult, null, 2);
              } catch (error) {
                return `Firecrawl scrape error: ${error}`;
              }
            });
          },
        }),
      ],
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const enhanced = lastAssistantTextMessageContent(result);
          if (enhanced && network) {
            network.state.data.enhancedPrompt = enhanced;
          }
          return result;
        },
      },
    });

    const promptNetwork = createNetwork({
      name: "prompt-enhancer-network",
      agents: [promptEnhancerAgent],
      maxIter: 2,
      defaultState: enhancerState,
      router: async () => promptEnhancerAgent,
    });

    const enhancerResult = await promptNetwork.run(event.data.text, {
      state: enhancerState,
    });
    const enhancedPrompt =
      enhancerResult.state.data.enhancedPrompt || event.data.text; // Fallback to original if enhancement fails

    // Shared tools for all agents
    const sharedTools = [
      createDebugSandboxTool(sandboxId),
      createTool({
        name: "terminal",
        description:
          "Execute terminal commands. Install packages ONE at a time to avoid timeouts.",
        parameters: z.object({ command: z.string() }),
        handler: async ({ command }, { step }) => {
          return await step?.run("terminal", async () => {
            const buffers = { stdout: "", stderr: "" };
            try {
              const sandbox = await getSandbox(sandboxId);
              const result = await sandbox.commands.run(command, {
                timeoutMs: 1800000,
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
                `Command failed: ${error}\nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`
              );
              return `Command failed: ${error}\nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`;
            }
          });
        },
      }),
      createTool({
        name: "createOrUpdateFiles",
        description: "Create or update files in the sandbox",
        parameters: z.object({
          files: z.array(
            z.object({
              path: z.string(),
              content: z.string(),
            })
          ),
        }),
        handler: async ({ files }, { step, network }) => {
          const newFiles = await step?.run("createOrUpdateFiles", async () => {
            try {
              const updatedFiles = network.state.data.files || {};
              const sandbox = await getSandbox(sandboxId);
              for (const file of files) {
                await sandbox.files.write(file.path, file.content);
                updatedFiles[file.path] = file.content;
              }

              return updatedFiles;
            } catch (error) {
              return "Error :" + error;
            }
          });

          if (typeof newFiles === "object") {
            network.state.data.files = newFiles;
          }
        },
      }),
      createTool({
        name: "readFiles",
        description: "Read files from the sandbox",
        parameters: z.object({ files: z.array(z.string()) }),
        handler: async ({ files }, { step }) => {
          return step?.run("readFiles", async () => {
            try {
              const sandbox = await getSandbox(sandboxId);
              const contents = [];
              for (const file of files) {
                const content = await sandbox.files.read(file);
                contents.push({ path: file, content });
              }
              return JSON.stringify(contents);
            } catch (error) {
              return "Error: " + error;
            }
          });
        },
      }),
      createTool({
        name: "firecrawlSearch",
        description: "Search the web for design patterns and examples",
        parameters: z.object({
          query: z.string(),
          limit: z.number().optional().default(5),
        }),
        handler: async ({ query, limit }, { step }) => {
          return step?.run("firecrawlSearch", async () => {
            try {
              const searchResults = await firecrawl.search(query, {
                limit,
                sources: [{ type: "web" }],
              });
              return JSON.stringify(searchResults, null, 2);
            } catch (error) {
              return `Firecrawl search error: ${error}`;
            }
          });
        },
      }),
      createTool({
        name: "firecrawlScrape",
        description: "Scrape specific URLs for detailed content",
        parameters: z.object({
          url: z.string(),
          formats: z.array(z.string()).optional().default(["markdown"]),
        }),
        handler: async ({ url, formats }, { step }) => {
          return step?.run("firecrawlScrape", async () => {
            try {
              const scrapeResult = await firecrawl.scrape(url, {
                formats: formats as any,
                onlyMainContent: true,
              });
              return JSON.stringify(scrapeResult, null, 2);
            } catch (error) {
              return `Firecrawl scrape error: ${error}`;
            }
          });
        },
      }),
    ];

    // Main state for orchestration
    const mainState = createState(
      {
        summary: "",
        files: {},
        components: {
          header: false,
          hero: false,
          testimonials: false,
          landing: false,
          form: false,
          footer: false,
        },
        lintingPassed: false,
        errorsFixed: false,
        serverRunning: false,
        isWeb3: false,
        networkType: "devnet",
        hasErrors: false,
        errorDetails: "",
      },
      { messages: previousMessages }
    );

    // HEADER AGENT
    const headerAgent = createAgent({
      name: "header-agent",
      description:
        "Creates responsive, modern header components with navigation",
      system: HEADER_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.header = true;
          }
          return result;
        },
      },
    });

    // HERO AGENT
    const heroAgent = createAgent({
      name: "hero-agent",
      description: "Creates compelling hero sections with CTAs",
      system: HERO_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.hero = true;
          }
          return result;
        },
      },
    });

    // TESTIMONIALS AGENT
    const testimonialsAgent = createAgent({
      name: "testimonials-agent",
      description: "Creates testimonial sections with cards and reviews",
      system: TESTIMONIALS_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.testimonials = true;
          }
          return result;
        },
      },
    });

    // LANDING AGENT
    const landingAgent = createAgent({
      name: "landing-agent",
      description: "Creates complete landing pages with features and pricing",
      system: LANDING_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.landing = true;
          }
          return result;
        },
      },
    });

    // FORM AGENT
    const formAgent = createAgent({
      name: "form-agent",
      description:
        "Creates forms with validation and Web3 submission capabilities",
      system: FORM_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.form = true;
          }
          return result;
        },
      },
    });

    // FOOTER AGENT
    const footerAgent = createAgent({
      name: "footer-agent",
      description: "Creates footer components with links and social media",
      system: FOOTER_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: sharedTools,
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            network.state.data.components.footer = true;
          }
          return result;
        },
      },
    });

    // LINT CHECKER AGENT
    const lintCheckerAgent = createAgent({
      name: "lint-checker-agent",
      description:
        "Validates code, fixes linting errors, and ensures code quality",
      system: LINT_CHECKER_AGENT_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: [
        ...sharedTools,
        createTool({
          name: "validateCode",
          description: "Validate code for ESLint errors",
          parameters: z.object({
            filePath: z.string().optional(),
          }),
          handler: async ({ filePath }, { step }) => {
            return step?.run("validateCode", async () => {
              try {
                const sandbox = await getSandbox(sandboxId);
                // const tscCommand = filePath
                //   ? `npx tsc --noEmit --skipLibCheck ${filePath}`
                //   : `npx tsc --noEmit --skipLibCheck`;
                // const tscResult = await sandbox.commands.run(tscCommand, {
                //   timeoutMs: 1800000,
                // });

                const eslintResult = await sandbox.commands.run(
                  `npm run lint`,
                  {
                    timeoutMs: 1800000,
                  }
                );

                return JSON.stringify(
                  {
                    // typescript:
                    //   tscResult.stdout +
                    //   (tscResult.stderr ? `\nErrors: ${tscResult.stderr}` : ""),
                    eslint:
                      eslintResult.stdout +
                      (eslintResult.stderr
                        ? `\nErrors: ${eslintResult.stderr}`
                        : ""),
                    hasErrors: eslintResult.exitCode !== 0, // tscResult.exitCode !== 0 ||
                  },
                  null,
                  2
                );
              } catch (error) {
                return `Code validation error: ${error}`;
              }
            });
          },
        }),
      ],
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network && text.includes("✓ All linting checks passed")) {
            network.state.data.lintingPassed = true;
          }
          return result;
        },
      },
    });

    // ERROR DETECTIVE AGENT
    const errorDetectiveAgent = createAgent({
      name: "error-detective-agent",
      description:
        "Detects and fixes all runtime errors, module resolution errors, and build failures",
      system: ERROR_DETECTIVE_AGENT_PROMPT_V2,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: [
        ...sharedTools,
        createTool({
          name: "checkServerLogs",
          description: "Read server logs to detect runtime errors",
          parameters: z.object({}),
          handler: async (_, { step }) => {
            return step?.run("checkServerLogs", async () => {
              try {
                const sandbox = await getSandbox(sandboxId);
                const result = await sandbox.commands.run(
                  'cat server.log | tail -n 100 | grep -i "error\\|module not found\\|cannot find\\|failed" || echo "No errors found"',
                  { timeoutMs: 30000 }
                );
                return result.stdout || "No log file found";
              } catch (error) {
                return `Error reading logs: ${error}`;
              }
            });
          },
        }),
        createTool({
          name: "validateAllImports",
          description:
            "Check if all imports can be resolved and all dependencies exist",
          parameters: z.object({}),
          handler: async (_, { step }) => {
            return step?.run("validateAllImports", async () => {
              try {
                const sandbox = await getSandbox(sandboxId);
                const result = await sandbox.commands.run(
                  'cat server.log | grep "Module not found" | sort -u || echo "All modules resolved"',
                  { timeoutMs: 30000 }
                );
                return result.stdout;
              } catch (error) {
                return `Error checking imports: ${error}`;
              }
            });
          },
        }),
        // createTool({
        //   name: "validateCode",
        //   description: "Validate code for TypeScript errors",
        //   parameters: z.object({
        //     filePath: z.string().optional(),
        //   }),
        //   handler: async ({ filePath }, { step }) => {
        //     return step?.run("validateCode", async () => {
        //       try {
        //         const sandbox = await getSandbox(sandboxId);
        //         const tscCommand = filePath
        //           ? `npx tsc --noEmit --skipLibCheck ${filePath}`
        //           : `npx tsc --noEmit --skipLibCheck`;
        //         const tscResult = await sandbox.commands.run(tscCommand, {
        //           timeoutMs: 1800000,
        //         });

        //         return JSON.stringify(
        //           {
        //             typescript:
        //               tscResult.stdout +
        //               (tscResult.stderr ? `\nErrors: ${tscResult.stderr}` : ""),
        //             hasErrors: tscResult.exitCode !== 0,
        //           },
        //           null,
        //           2
        //         );
        //       } catch (error) {
        //         return `Code validation error: ${error}`;
        //       }
        //     });
        //   },
        // }),
      ],
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            if (
              text.includes("✓ No module resolution errors") &&
              text.includes("✓ All imports valid") &&
              text.includes("✓ No runtime errors")
            ) {
              network.state.data.errorsFixed = true;
              network.state.data.hasErrors = false;
            }
            if (text.includes("❌ Critical error")) {
              network.state.data.hasErrors = true;
              network.state.data.errorDetails = text;
            }
          }
          return result;
        },
      },
    });

    // SERVER GUARDIAN AGENT
    // const serverGuardianAgent = createAgent({
    //   name: "server-guardian-agent",
    //   description:
    //     "Ensures the dev server runs on port 3000 and handles restarts",
    //   system: SERVER_GUARDIAN_AGENT_PROMPT,
    //   model: gemini({ model: "gemini-2.5-pro" }),
    //   tools: [
    //     ...sharedTools,
    //     createTool({
    //       name: "restartServer",
    //       description: "Restart the Next.js dev server on port 3000",
    //       parameters: z.object({}),
    //       handler: async (_, { step }) => {
    //         return step?.run("restartServer", async () => {
    //           const sandbox = await getSandbox(sandboxId);
    //           await sandbox.commands.run("killall node || true");
    //           const result = await sandbox.commands.run(
    //             "nohup npm dev --port 3000 > server.log 2>&1 &",
    //             { timeoutMs: 10000 }
    //           );
    //           return result.stdout;
    //         });
    //       },
    //     }),
    //   ],
    //   lifecycle: {
    //     onResponse: async ({ result, network }) => {
    //       const text = lastAssistantTextMessageContent(result);
    //       if (
    //         text &&
    //         network &&
    //         text.includes("Server is running on port 3000")
    //       ) {
    //         network.state.data.serverRunning = true;
    //       }
    //       return result;
    //     },
    //   },
    // });

    // MAIN ORCHESTRATOR AGENT
    const orchestratorAgent = createAgent({
      name: "orchestrator-agent",
      description:
        "Main agent that analyzes requirements and delegates to sub-agents",
      system: ENHANCED_SYSTEM_PROMPT,
      model: gemini({ model: "gemini-2.5-pro" }),
      tools: [
        ...sharedTools,
        createTool({
          name: "researchWeb3Packages",
          description: "Research latest Web3/Solana packages",
          parameters: z.object({
            packageName: z.string().optional(),
            category: z
              .enum(["solana", "ethereum", "defi", "wallet", "nft", "dao"])
              .optional(),
          }),
          handler: async ({ packageName, category }, { step }) => {
            return step?.run("researchWeb3Packages", async () => {
              try {
                let searchQuery = "";
                if (packageName) {
                  searchQuery = `${packageName} npm package latest version usage examples 2025`;
                } else if (category) {
                  searchQuery = `latest ${category} packages npm 2025 examples solana`;
                } else {
                  searchQuery = "latest solana web3 packages npm 2025";
                }

                const searchResults = await firecrawl.search(searchQuery, {
                  limit: 8,
                  sources: [{ type: "web" }],
                });

                const githubQuery = packageName
                  ? `${packageName} github examples solana 2025`
                  : `${category || "solana"} web3 examples github 2025`;

                const githubResults = await firecrawl.search(githubQuery, {
                  limit: 5,
                  sources: [{ type: "web" }],
                });

                return JSON.stringify(
                  {
                    npmResearch: searchResults,
                    githubExamples: githubResults,
                  },
                  null,
                  2
                );
              } catch (error) {
                return `Web3 package research error: ${error}`;
              }
            });
          },
        }),
      ],
      lifecycle: {
        onResponse: async ({ result, network }) => {
          const text = lastAssistantTextMessageContent(result);
          if (text && network) {
            // Detect if it's a Web3 project
            if (
              text.toLowerCase().includes("web3") ||
              text.toLowerCase().includes("wallet") ||
              text.toLowerCase().includes("blockchain")
            ) {
              network.state.data.isWeb3 = true;
            }

            // Detect network type
            if (text.toLowerCase().includes("mainnet")) {
              network.state.data.networkType = "mainnet-beta";
            }

            if (text.includes("<task_summary>")) {
              network.state.data.summary = text;
            }
          }
          return result;
        },
      },
    });

    // Create network with intelligent routing
    const network = createNetwork({
      name: "multi-agent-website-builder-network",
      agents: [
        // orchestratorAgent,
        headerAgent,
        heroAgent,
        testimonialsAgent,
        landingAgent,
        formAgent,
        footerAgent,
        // lintCheckerAgent,
        errorDetectiveAgent,
        // serverGuardianAgent,
      ],
      maxIter: 35,
      defaultState: mainState,
      router: async ({ network }) => {
        const state = network.state.data;

        // If summary exists, we're done
        if (state.summary && !state.hasErrors) {
          return;
        }

        // If critical errors detected, stop
        if (state.hasErrors && state.errorDetails) {
          return;
        }

        // Server guardian runs last
        if (
          !state.serverRunning ||
          state.errorsFixed ||
          state.components.header ||
          state.components.hero
        ) {
          return orchestratorAgent;
        }

        // Error detective runs after linting, before server guardian
        if (
          !state.errorsFixed &&
          state.lintingPassed &&
          state.components.header &&
          state.components.hero
        ) {
          return errorDetectiveAgent;
        }

        // Lint checker runs after all components are created
        if (
          !state.lintingPassed &&
          state.components.header &&
          state.components.hero
        ) {
          return lintCheckerAgent;
        }

        // Component agents run based on requirements
        if (!state.components.footer) {
          return footerAgent;
        }

        if (!state.components.form) {
          return formAgent;
        }

        if (!state.components.landing) {
          return landingAgent;
        }

        if (!state.components.testimonials) {
          return testimonialsAgent;
        }

        if (!state.components.hero) {
          return heroAgent;
        }

        if (!state.components.header) {
          return headerAgent;
        }

        // Default to orchestrator
        return orchestratorAgent;
      },
    });

    const result = await network.run(enhancedPrompt, { state: mainState });

    const fragmentTitleGenerator = createAgent({
      name: "fragment-title-code-agent",
      description: "A fragment title generator.",
      system: FRAGMENT_TITLE_PROMPT,
      model: gemini({ model: "gemini-2.0-flash" }),
    });
    const responseGenerator = createAgent({
      name: "response-generator-code-agent",
      description: "A response generator.",
      system: RESPONSE_PROMPT,
      model: gemini({ model: "gemini-2.0-flash" }),
    });

    const { output: fragmentTitleOutput } = await fragmentTitleGenerator.run(
      result.state.data.summary
    );
    const { output: responseOutput } = await responseGenerator.run(
      result.state.data.summary
    );

    const generateFragmentTitle = (): string => {
      if (fragmentTitleOutput[0].type !== "text") {
        return "Fragment";
      }

      if (Array.isArray(fragmentTitleOutput[0].content)) {
        return fragmentTitleOutput[0].content.map((txt) => txt).join("");
      } else {
        return fragmentTitleOutput[0].content;
      }
    };

    const generateResponse = (): string => {
      if (responseOutput[0].type !== "text") {
        return "Here you go";
      }

      if (Array.isArray(responseOutput[0].content)) {
        return responseOutput[0].content.map((txt) => txt).join("");
      } else {
        return responseOutput[0].content;
      }
    };

    const isError =
      !result.state.data.summary ||
      Object.keys(result.state.data.files || {}).length === 0;

    const sandboxUrl = await step.run("get-sandbox-url", async () => {
      const sandbox = await getSandbox(sandboxId);
      const host = sandbox.getHost(3000);
      return `https://${host}`;
    });

    await step.run("save-result", async () => {
      if (isError) {
        return await prisma.message.create({
          data: {
            content: "Something went wrong. Please try again.",
            role: "ASSISTANT",
            type: "ERROR",
            projectId: event.data.projectId,
          },
        });
      }
      return await prisma.message.create({
        data: {
          content: generateResponse(),
          role: "ASSISTANT",
          type: "RESULT",
          projectId: event.data.projectId,
          fragment: {
            create: {
              sandboxUrl: sandboxUrl,
              title: generateFragmentTitle(),
              files: result.state.data.files,
            },
          },
        },
      });
    });

    return {
      url: sandboxUrl,
      title: result.state.data.isWeb3 ? "Web3 Application" : "Website",
      files: result.state.data.files,
      summary: result.state.data.summary,
      components: result.state.data.components,
      isWeb3: result.state.data.isWeb3,
      networkType: result.state.data.networkType,
      lintingPassed: result.state.data.lintingPassed,
      serverRunning: result.state.data.serverRunning,
    };
  }
);
