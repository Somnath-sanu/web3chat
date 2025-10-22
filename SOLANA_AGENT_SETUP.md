# Solana Web3 Builder - Setup Guide

## Overview
This application provides AI-powered agents that can build production-ready Solana decentralized applications. The agents use Firecrawl to research the latest Web3 packages and automatically generate error-free code.

## Key Features

### 🤖 AI-Powered Solana Agents
- **Research-First Approach**: Agents automatically research latest Solana packages using Firecrawl
- **Auto-Installation**: Dependencies are automatically installed with latest versions
- **Error-Free Code**: Generated code is validated for TypeScript errors and best practices
- **Production Ready**: Built with proper wallet integration and responsive design

### 🔧 Technical Stack
- **Frontend**: Next.js 15.3.3 with TypeScript
- **Backend**: Inngest for background processing
- **Web Scraping**: Firecrawl for package research
- **Sandbox**: E2B for code execution and preview
- **Blockchain**: Solana Web3.js 2.0 SDK
- **UI**: Tailwind CSS with shadcn/ui components

## Environment Setup

Create a `.env.local` file with the following variables:

```bash
# Inngest Configuration
INNGEST_EVENT_KEY=your_inngest_event_key_here
INNGEST_SIGNING_KEY=your_inngest_signing_key_here

# Firecrawl Configuration
FIRECRAWL_API_KEY=your_firecrawl_api_key_here

# E2B Sandbox Configuration
E2B_API_KEY=your_e2b_api_key_here

# Solana RPC Configuration
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL=https://api.devnet.solana.com

# Optional: Helius RPC (for better performance)
# NEXT_PUBLIC_HELIUS_RPC_URL=https://mainnet.helius-rpc.com/?api-key=your_helius_api_key

# Next.js Configuration
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your_nextauth_secret_here
```

## API Keys Setup

### 1. Firecrawl API Key
- Sign up at [firecrawl.dev](https://www.firecrawl.dev)
- Get your API key from the dashboard
- Used for researching latest Web3 packages and documentation

### 2. Inngest Configuration
- Sign up at [inngest.com](https://www.inngest.com)
- Create a new app and get your event key and signing key
- Used for background processing of agent tasks

### 3. E2B Sandbox
- Sign up at [e2b.dev](https://www.e2b.dev)
- Get your API key from the dashboard
- Used for code execution and preview environments

### 4. Solana RPC (Optional)
- For better performance, use Helius or other premium RPC providers
- Default configuration uses public Solana RPC endpoints

## How It Works

### 1. User Input
- User describes their Solana DApp idea
- Can choose from pre-built templates (NFT Marketplace, DeFi Dashboard, etc.)

### 2. Agent Research
- Solana agent uses Firecrawl to research latest packages
- Searches for current versions and usage patterns
- Finds GitHub examples and documentation

### 3. Package Installation
- Agent automatically installs required dependencies
- Uses latest versions of Solana Web3.js 2.0 SDK
- Configures wallet adapters and other Web3 libraries

### 4. Code Generation
- Generates production-ready TypeScript code
- Includes proper wallet integration
- Follows Next.js best practices

### 5. Validation & Preview
- Code is validated for TypeScript errors
- ESLint checks ensure code quality
- Live preview is generated in sandbox environment

## Supported Project Types

### NFT Marketplace
- Wallet connection and NFT minting
- Collection browsing and search
- Transaction history and user profiles

### DeFi Dashboard
- Wallet balance tracking
- Staking rewards and liquidity pools
- Portfolio analytics and charts

### Token Swap DEX
- Real-time price feeds
- Slippage protection
- Multi-token support

### DAO Governance
- Proposal creation and voting
- Treasury management
- Member management

## Agent Capabilities

### Research Tools
- `firecrawlSearch`: Search for latest Web3 information
- `firecrawlScrape`: Scrape detailed documentation
- `researchWeb3Packages`: Research specific packages and versions

### Development Tools
- `terminal`: Install packages and run commands
- `createOrUpdateFiles`: Generate and update code files
- `readFiles`: Read existing files for context
- `validateCode`: Check for TypeScript and ESLint errors

### Sandbox Integration
- Automatic sandbox creation and management
- Live preview URLs for testing
- File system operations and command execution

## Best Practices

### For Users
1. **Be Specific**: Provide detailed descriptions of your DApp requirements
2. **Use Templates**: Start with pre-built templates for common use cases
3. **Test Thoroughly**: Always test the generated application in the preview environment

### For Developers
1. **Research First**: Always research latest packages before implementation
2. **Validate Code**: Ensure all generated code passes TypeScript and ESLint checks
3. **Follow Standards**: Use Next.js best practices and proper error handling

## Troubleshooting

### Common Issues
1. **API Key Errors**: Ensure all required API keys are properly configured
2. **Sandbox Timeouts**: Large applications may take longer to build
3. **Package Conflicts**: Agent automatically resolves dependency conflicts

### Support
- Check the console for detailed error messages
- Verify all environment variables are set correctly
- Ensure API keys have proper permissions

## Future Enhancements

### Planned Features
- Support for additional blockchain networks (Ethereum, Polygon)
- Advanced code templates and patterns
- Integration with more Web3 services
- Enhanced error handling and debugging tools

### Contributing
- This is an open-source project
- Contributions are welcome for new features and improvements
- Follow the existing code style and patterns

## License
This project is licensed under the MIT License.
