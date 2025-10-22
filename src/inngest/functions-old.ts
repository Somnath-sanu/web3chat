// import {
//   ENHANCED_PROMPT,
//   PROMPT,
//   SYSTEM_PROMPT,
//   TOOLS_DOCUMENTATION,
// } from "@/constants/prompt";
// import { inngest } from "./client";
// import { Sandbox } from "@e2b/code-interpreter";
// import {
//   createAgent,
//   createNetwork,
//   createState,
//   createTool,
//   gemini,
//   type Message,
// } from "@inngest/agent-kit";
// import { z } from "zod";
// import {
//   getSandbox,
//   lastAssistantTextMessageContent,
//   executeTerminalCommand,
//   validateSandboxHealth,
// } from "./utils";
// import { createDebugSandboxTool } from "./debug-tools";
// import { firecrawl } from "@/firecrawl";
// import { SANDBOX_TIMEOUT } from "@/types";
// import prisma from "@/lib/db";

// // Attempt to recover file writes from malformed assistant outputs that try to call
// // createOrUpdateFiles inline (for example: "print(default_api.createOrUpdateFiles(...))").
// async function tryRecoverCreateOrUpdateFilesFromText(
//   text: string,
//   sandboxId: string,
//   network: any
// ) {
//   if (!text) return false;

//   // Quick detection
//   if (
//     !/createOrUpdateFiles|createorupdatefiles|default_api\.createOrUpdateFiles/i.test(
//       text
//     )
//   ) {
//     return false;
//   }

//   const files: Array<{ path: string; content: string }> = [];

//   // Match patterns like: path='app/page.tsx', content='''...''' (triple single quotes)
//   const triplePattern =
//     /path=['"]([^'"]+)['"][\s\S]*?content=('{3}|"{3})([\s\S]*?)\1/gi;
//   let m: RegExpExecArray | null;
//   while ((m = triplePattern.exec(text)) !== null) {
//     files.push({ path: m[1], content: m[2] });
//   }

//   // Fallback: match path='...' and then capture the next large quoted block (```...``` or content='...')
//   if (files.length === 0) {
//     const inlinePattern =
//       /path=['"]([^'"]+)['"][\s\S]*?content=\s*(["'`]{1,3})([\s\S]*?)\2/gi;
//     while ((m = inlinePattern.exec(text)) !== null) {
//       files.push({ path: m[1], content: m[3] });
//     }
//   }

//   if (files.length === 0) {
//     return false;
//   }

//   try {
//     const sandbox = await getSandbox(sandboxId);
//     const updatedFiles = network.state.data.files || {};

//     for (const f of files) {
//       // Ensure path is relative and not containing /home/user
//       const safePath = f.path.replace(/\s+/g, "");
//       if (safePath.includes("/home/user")) continue;

//       await sandbox.files.write(safePath, f.content);
//       updatedFiles[safePath] = f.content;
//     }

//     network.state.data.files = updatedFiles;
//     return true;
//   } catch (error) {
//     console.error("Recovery write failed:", error);
//     return false;
//   }
// }

// export const solanaAgentFunction = inngest.createFunction(
//   { id: "solana-agent" },
//   { event: "solana-agent/run" },
//   async ({ event, step }) => {
//     const sandboxId = await step.run("get-sandbox-id", async () => {
//       const sandbox = await Sandbox.create("web3chat-nextjs");
//       await sandbox.setTimeout(SANDBOX_TIMEOUT);
//       const host = sandbox.getHost(3000);
//       console.log(`https://${host}`);

//       return sandbox.sandboxId;
//     });

//     const previousMessages = await step.run(
//       "get-previous-messages",
//       async () => {
//         const formattedMessages: Message[] = [];

//         const messages = await prisma.message.findMany({
//           where: {
//             projectId: event.data.projectId,
//           },
//           orderBy: {
//             createdAt: "desc",
//           },
//           take: 5,
//         });

//         for (const message of messages) {
//           formattedMessages.push({
//             type: "text",
//             role: message.role === "ASSISTANT" ? "assistant" : "user",
//             content: message.content,
//           });
//         }

//         return formattedMessages.reverse();
//       }
//     );

//     async function createOrUpdateFilesHandler(
//       { files }: { files: Array<{ path: string; content: string }> },
//       { step, network }: { step?: any; network?: any }
//     ) {
//       const newFiles = await step?.run("createOrUpdateFiles", async () => {
//         try {
//           const updatedFiles =
//             (network && network.state && network.state.data.files) || {};
//           const sandbox = await getSandbox(sandboxId);
//           for (const file of files) {
//             // ensure safe relative path
//             const safePath = file.path.replace(/\s+/g, "");
//             if (safePath.includes("/home/user")) continue;
//             await sandbox.files.write(safePath, file.content);
//             updatedFiles[safePath] = file.content;
//           }

//           return updatedFiles;
//         } catch (error) {
//           return "Error :" + error;
//         }
//       });

//       if (typeof newFiles === "object" && network) {
//         network.state.data = network.state.data || {};
//         network.state.data.files = newFiles;
//       }

//       return newFiles;
//     }

//     // Prompt Enhancer State and Agent
//     const enhancerState = createState({
//       enhancedPrompt: "",
//     });

//     const promptEnhancerAgent = createAgent({
//       name: "prompt-enhancer",
//       description:
//         "Enhances user prompts for better clarity and structure while keeping the user's message essence.",
//       system: ENHANCED_PROMPT,
//       model: gemini({ model: "gemini-2.5-flash" }),
//       tools: [
//         createTool({
//           name: "firecrawlSearch",
//           description:
//             "Search the web for latest Web3/Solana/DeFi websites to understand design patterns.",
//           parameters: z.object({
//             query: z
//               .string()
//               .describe("Search query for Web3/Solana/DeFi websites"),
//             limit: z
//               .number()
//               .optional()
//               .default(5)
//               .describe("Number of results to return"),
//           }),
//           handler: async ({ query, limit }, { step }) => {
//             return step?.run("firecrawlSearch", async () => {
//               try {
//                 const searchResults = await firecrawl.search(query, {
//                   limit: limit,
//                   sources: [{ type: "web" }],
//                 });

//                 return JSON.stringify(searchResults, null, 2);
//               } catch (error) {
//                 return `Firecrawl search error: ${error}`;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "firecrawlScrape",
//           description:
//             "Scrape specific URLs for detailed Web3/Solana/DeFi design pattern understanding",
//           parameters: z.object({
//             url: z
//               .string()
//               .describe("URL to scrape for Web3/Solana/DeFi website"),
//             formats: z
//               .array(z.string())
//               .optional()
//               .default(["markdown"])
//               .describe("Output formats"),
//           }),
//           handler: async ({ url, formats }, { step }) => {
//             return step?.run("firecrawlScrape", async () => {
//               try {
//                 const scrapeResult = await firecrawl.scrape(url, {
//                   formats: formats as any,
//                   onlyMainContent: true,
//                 });

//                 return JSON.stringify(scrapeResult, null, 2);
//               } catch (error) {
//                 return `Firecrawl scrape error: ${error}`;
//               }
//             });
//           },
//         }),
//       ],
//       lifecycle: {
//         onResponse: async ({ result, network }) => {
//           const enhanced = lastAssistantTextMessageContent(result);
//           if (enhanced && network) {
//             network.state.data.enhancedPrompt = enhanced;
//           }
//           return result;
//         },
//       },
//     });

//     const promptNetwork = createNetwork({
//       name: "prompt-enhancer-network",
//       agents: [promptEnhancerAgent],
//       maxIter: 2,
//       defaultState: enhancerState,
//       router: async () => promptEnhancerAgent,
//     });

//     const enhancerResult = await promptNetwork.run(event.data.text, {
//       state: enhancerState,
//     });
//     const enhancedPrompt =
//       enhancerResult.state.data.enhancedPrompt || event.data.text; // Fallback to original if enhancement fails

//     // Main Agent State
//     const mainState = createState(
//       {
//         summary: "",
//         files: {},
//         researchData: {},
//         installedPackages: [],
//       },
//       {
//         messages: previousMessages,
//       }
//     );

//     const solanaAgent = createAgent({
//       name: "solana-web3-agent",
//       description:
//         "A specialized Solana Web3 development agent that researches latest packages, and generates production-ready decentralized applications.",
//       system: SYSTEM_PROMPT + TOOLS_DOCUMENTATION,
//       model: gemini({ model: "gemini-2.5-pro" }),
//       tools: [
//         createDebugSandboxTool(sandboxId),
//         createTool({
//           name: "terminal",
//           description:
//             "Use the terminal to run commands one command at a time, especially for installing npm packages. NEVER install multiple packages in a single command - install them one by one to avoid timeouts.",
//           parameters: z.object({
//             command: z.string(),
//           }),
//           handler: async ({ command }, { step }) => {
//             return await step?.run("terminal", async () => {
//               const buffers = { stdout: "", stderr: "" };

//               try {
//                 const sandbox = await getSandbox(sandboxId);
//                 const result = await sandbox.commands.run(command, {
//                   timeoutMs: 1800000, // 30 minutes
//                   onStdout: (data: string) => {
//                     buffers.stdout += data;
//                   },
//                   onStderr: (data: string) => {
//                     buffers.stderr += data;
//                   },
//                 });

//                 return result.stdout;
//               } catch (error) {
//                 console.error(
//                   `Command failed: ${error} \nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`
//                 );
//                 return `Command failed: ${error} \nstdout: ${buffers.stdout}\nstderr: ${buffers.stderr}`;
//               }
//             });
//           },
//         }),

//         // Register canonical and common alias tool names that delegate to the same handler
//         createTool({
//           name: "createOrUpdateFiles",
//           description: "Create or update files in the sandbox (canonical)",
//           parameters: z.object({
//             files: z.array(
//               z.object({
//                 path: z.string(),
//                 content: z.string(),
//               })
//             ),
//           }),
//           handler: async (args, ctx) => createOrUpdateFilesHandler(args, ctx),
//         }),
//         createTool({
//           name: "createOr-UpdateFiles",
//           description:
//             "Alias for createOrUpdateFiles to tolerate model variants",
//           parameters: z.object({
//             files: z.array(
//               z.object({
//                 path: z.string(),
//                 content: z.string(),
//               })
//             ),
//           }),
//           handler: async (args, ctx) => createOrUpdateFilesHandler(args, ctx),
//         }),
//         createTool({
//           name: "create-or-update-files",
//           description:
//             "Alias for createOrUpdateFiles to tolerate model variants",
//           parameters: z.object({
//             files: z.array(
//               z.object({
//                 path: z.string(),
//                 content: z.string(),
//               })
//             ),
//           }),
//           handler: async (args, ctx) => createOrUpdateFilesHandler(args, ctx),
//         }),
//         createTool({
//           name: "createorupdatefiles",
//           description: "Alias for createOrUpdateFiles (no separators)",
//           parameters: z.object({
//             files: z.array(
//               z.object({
//                 path: z.string(),
//                 content: z.string(),
//               })
//             ),
//           }),
//           handler: async (args, ctx) => createOrUpdateFilesHandler(args, ctx),
//         }),

//         createTool({
//           name: "readFiles",
//           description: "Read files from the sandbox",
//           parameters: z.object({
//             files: z.array(z.string()),
//           }),
//           handler: async ({ files }, { step }) => {
//             return step?.run("readFiles", async () => {
//               try {
//                 const sandbox = await getSandbox(sandboxId);
//                 const contents = [];
//                 for (const file of files) {
//                   const content = await sandbox.files.read(file);
//                   contents.push({
//                     path: file,
//                     content,
//                   });
//                 }

//                 return JSON.stringify(contents);
//               } catch (error) {
//                 return "Error :" + error;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "firecrawlSearch",
//           description:
//             "Search the web for latest Web3/Solana/DeFi information, packages, and code examples",
//           parameters: z.object({
//             query: z
//               .string()
//               .describe("Search query for Web3/Solana/DeFi topics"),
//             limit: z
//               .number()
//               .optional()
//               .default(5)
//               .describe("Number of results to return"),
//           }),
//           handler: async ({ query, limit }, { step }) => {
//             return step?.run("firecrawlSearch", async () => {
//               try {
//                 const searchResults = await firecrawl.search(query, {
//                   limit: limit,
//                   sources: [{ type: "web" }],
//                 });

//                 return JSON.stringify(searchResults, null, 2);
//               } catch (error) {
//                 return `Firecrawl search error: ${error}`;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "firecrawlScrape",
//           description:
//             "Scrape specific URLs for detailed Web3/Solana/DeFi documentation and code examples",
//           parameters: z.object({
//             url: z
//               .string()
//               .describe("URL to scrape for Web3/Solana/DeFi content"),
//             formats: z
//               .array(z.string())
//               .optional()
//               .default(["markdown"])
//               .describe("Output formats"),
//           }),
//           handler: async ({ url, formats }, { step }) => {
//             return step?.run("firecrawlScrape", async () => {
//               try {
//                 const scrapeResult = await firecrawl.scrape(url, {
//                   formats: formats as any,
//                   onlyMainContent: true,
//                 });

//                 return JSON.stringify(scrapeResult, null, 2);
//               } catch (error) {
//                 return `Firecrawl scrape error: ${error}`;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "researchWeb3Packages",
//           description:
//             "Research latest Web3/Solana packages and their usage patterns",
//           parameters: z.object({
//             packageName: z
//               .string()
//               .optional()
//               .describe("Specific package to research"),
//             category: z
//               .enum(["solana", "ethereum", "defi", "wallet", "nft", "dao"])
//               .optional()
//               .describe("Category of Web3 packages to research"),
//           }),
//           handler: async ({ packageName, category }, { step }) => {
//             return step?.run("researchWeb3Packages", async () => {
//               try {
//                 let searchQuery = "";
//                 if (packageName) {
//                   searchQuery = `${packageName} npm package latest version usage examples 2025`;
//                 } else if (category) {
//                   searchQuery = `latest ${category} packages npm 2025 examples solana`;
//                 } else {
//                   searchQuery = "latest solana web3 packages npm 2025";
//                 }

//                 const searchResults = await firecrawl.search(searchQuery, {
//                   limit: 8,
//                   sources: [{ type: "web" }],
//                 });

//                 // Also search GitHub for open source examples
//                 const githubQuery = packageName
//                   ? `${packageName} github examples solana 2025`
//                   : `${category || "solana"} web3 examples github 2025`;

//                 const githubResults = await firecrawl.search(githubQuery, {
//                   limit: 5,
//                   sources: [{ type: "web" }],
//                 });

//                 return JSON.stringify(
//                   {
//                     npmResearch: searchResults,
//                     githubExamples: githubResults,
//                   },
//                   null,
//                   2
//                 );
//               } catch (error) {
//                 return `Web3 package research error: ${error}`;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "validateCode",
//           description: "Validate generated code for errors and best practices",
//           parameters: z.object({
//             filePath: z
//               .string()
//               .optional()
//               .describe(
//                 "Path to the file to validate, or omit for whole project"
//               ),
//           }),
//           handler: async ({ filePath }, { step }) => {
//             return step?.run("validateCode", async () => {
//               try {
//                 const sandbox = await getSandbox(sandboxId);

//                 // Check for TypeScript compilation errors (whole project or specific file)
//                 const tscCommand = filePath
//                   ? `npm dlx tsc --noEmit --skipLibCheck ${filePath}`
//                   : `npm dlx tsc --noEmit --skipLibCheck`;
//                 const tscResult = await sandbox.commands.run(tscCommand, {
//                   timeoutMs: 1800000, // 30 minutes
//                 });

//                 // Check for ESLint errors (uses npm lint for whole project)
//                 const eslintResult = await sandbox.commands.run(`npm lint`, {
//                   timeoutMs: 1800000, // 30 minutes
//                 });

//                 return JSON.stringify(
//                   {
//                     typescript:
//                       tscResult.stdout +
//                       (tscResult.stderr ? `\nErrors: ${tscResult.stderr}` : ""),
//                     eslint:
//                       eslintResult.stdout +
//                       (eslintResult.stderr
//                         ? `\nErrors: ${eslintResult.stderr}`
//                         : ""),
//                     hasErrors:
//                       tscResult.exitCode !== 0 || eslintResult.exitCode !== 0,
//                   },
//                   null,
//                   2
//                 );
//               } catch (error) {
//                 return `Code validation error: ${error}`;
//               }
//             });
//           },
//         }),

//         createTool({
//           name: "restartServer",
//           description:
//             "Restart the server if port 3000 is not running. Use only after confirming with debugSandbox.",
//           parameters: z.object({}),
//           handler: async (_, { step }) => {
//             return step?.run("restartServer", async () => {
//               const sandbox = await getSandbox(sandboxId);
//               // First, attempt to kill any existing Next.js process safely
//               await sandbox.commands.run("killall node || true");
//               // Then restart
//               const result = await sandbox.commands.run(
//                 "nohup npm dev --port 3000 > server.log 2>&1 &",
//                 {
//                   timeoutMs: 10000, // only wait a few seconds to start
//                 }
//               );
//               return result.stdout;
//             });
//           },
//         }),
//       ],
//       lifecycle: {
//         onResponse: async ({ result, network }) => {
//           const lastAssistantMessageText =
//             lastAssistantTextMessageContent(result);

//           // If assistant produced a <task_summary>, capture it as the final summary.
//           if (lastAssistantMessageText && network) {
//             if (lastAssistantMessageText.includes("<task_summary>")) {
//               network.state.data.summary = lastAssistantMessageText;
//             }
//           }

//           // Resilience: Detect malformed inline createOrUpdateFiles outputs and attempt to recover.
//           try {
//             if (
//               lastAssistantMessageText &&
//               /createOrUpdateFiles|default_api\.createOrUpdateFiles|print\(/i.test(lastAssistantMessageText)
//             ) {
//               const recovered = await tryRecoverCreateOrUpdateFilesFromText(
//                 lastAssistantMessageText,
//                 sandboxId,
//                 network
//               );

//               if (recovered && network) {
//                 // If we recovered files, set a small marker in the state so downstream logic knows
//                 network.state.data = network.state.data || {};
//                 network.state.data.lastRecovery = {
//                   recoveredAt: new Date().toISOString(),
//                 };
//               }
//             }
//           } catch (e) {
//             console.error('Recovery attempt failed', e);
//           }

//           return result;
//         },
//       },
//     });

//     const network = createNetwork({
//       name: "solana-agent-network",
//       agents: [solanaAgent],
//       maxIter: 20,
//       defaultState: mainState,
//       router: async ({ network }) => {
//         const summary = network.state.data.summary;

//         if (summary) {
//           return;
//         }

//         return solanaAgent;
//       },
//     });

//     const result = await network.run(enhancedPrompt, { state: mainState });

//     const sandboxUrl = await step.run("get-sandbox-url", async () => {
//       const sandbox = await getSandbox(sandboxId);
//       const host = sandbox.getHost(3000);
//       return `https://${host}`;
//     });

//     return {
//       url: sandboxUrl,
//       title: "Solana Web3 Application",
//       files: result.state.data.files,
//       summary: result.state.data.summary,
//       researchData: result.state.data.researchData,
//       installedPackages: result.state.data.installedPackages,
//     };
//   }
// );
