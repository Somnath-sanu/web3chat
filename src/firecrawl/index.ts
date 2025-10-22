import Firecrawl from '@mendable/firecrawl-js';

export const firecrawl = new Firecrawl({ apiKey: process.env.FIRECRAWL_API_KEY });

// Helper function to analyze user request and determine required Web3 packages
export const analyzeWeb3Requirements = async (userRequest: string) => {
  try {
    // Search for the specific functionality requested
    const searchQuery = `web3 ${userRequest} required packages libraries`;
    const searchResults = await firecrawl.search(searchQuery);

    // Extract package information from search results
    const packages = new Set<string>();
    
    // Common package patterns to look for
    const packagePatterns = {
      'solana': ['@solana/web3.js', '@solana/wallet-adapter-react', '@solana/wallet-adapter-react-ui'],
      'ethereum': ['ethers', 'viem', 'wagmi', 'web3.js'],
      'wallet': ['@solana/wallet-adapter-base', '@solana/wallet-adapter-wallets'],
      'multichain': ['thirdweb']
    };

    // Analyze search results for package mentions
    if (searchResults && Array.isArray(searchResults)) {
      searchResults.forEach((result: any) => {
        const content = result.content?.toLowerCase() || '';
        
        // Check for specific functionality mentions
        if (content.includes('wallet') && content.includes('connect')) {
          packagePatterns.wallet.forEach(pkg => packages.add(pkg));
        }
        
        if (content.includes('solana') || content.includes('spl')) {
          packages.add('@solana/web3.js');
        }
        
        if (content.includes('ethereum') || content.includes('eth')) {
          packages.add('ethers');
        }
        
        if (content.includes('multichain') || content.includes('cross-chain')) {
          packages.add('thirdweb');
        }
      });
    }

    return {
      requiredPackages: Array.from(packages),
      isSimpleProject: packages.size <= 1,
      needsWallet: Array.from(packages).some(pkg => pkg.includes('wallet-adapter')),
      searchResults: Array.isArray(searchResults) ? searchResults.slice(0, 3) : []
    };
  } catch (error) {
    console.error('Error analyzing Web3 requirements:', error);
    // Fallback to basic analysis
    return {
      requiredPackages: ['@solana/web3.js'], // Minimal fallback
      isSimpleProject: true,
      needsWallet: false,
      searchResults: []
    };
  }
};

// Helper function to get specific implementation examples
export const getImplementationExample = async (functionality: string, packages: string[]) => {
  try {
    const query = `${functionality} implementation example ${packages.join(' ')}`;
    const searchResults = await firecrawl.search(query);

    if (Array.isArray(searchResults)) {
      return searchResults.map((result: any) => ({
        title: result.title,
        content: result.content?.substring(0, 500), // First 500 chars
        url: result.url
      }));
    }
    
    return [];
  } catch (error) {
    console.error('Error getting implementation examples:', error);
    return [];
  }
};