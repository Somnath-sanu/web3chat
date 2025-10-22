# Use a slim Node base image
FROM node:21-slim

# Install curl and pnpm, and set a fixed pnpm store directory
# RUN apt-get update && apt-get install -y curl && apt-get clean && rm -rf /var/lib/apt/lists/* \
#   && npm install -g pnpm \
#   && pnpm config set store-dir /home/user/.pnpm-store --global \
#   && mkdir -p /home/user/.pnpm-store && chmod -R 777 /home/user/.pnpm-store

# Copy any helper scripts
COPY compile_page.sh /compile_page.sh
RUN chmod +x /compile_page.sh

# Create and move into working directory
WORKDIR /home/user/nextjs-app

# Create new Next.js app using pnpm
RUN npx create-next-app@latest . --yes --no-install

# Install dependencies with pnpm
RUN npm install

# Initialize Shadcn UI and add all components using pnpm
RUN npx shadcn@latest init --yes -b neutral --force
RUN npx shadcn@latest add --all --yes

# ✅ Install Radix UI (required by Shadcn)
RUN npm install \
  @radix-ui/react-avatar \
  @radix-ui/react-dialog \
  @radix-ui/react-dropdown-menu \
  @radix-ui/react-hover-card \
  @radix-ui/react-label \
  @radix-ui/react-menubar \
  @radix-ui/react-navigation-menu \
  @radix-ui/react-popover \
  @radix-ui/react-scroll-area \
  @radix-ui/react-select \
  @radix-ui/react-separator \
  @radix-ui/react-slider \
  @radix-ui/react-switch \
  @radix-ui/react-tabs \
  @radix-ui/react-toast \
  @radix-ui/react-tooltip \
  tailwindcss-animate \
  motion

# Move everything to /home/user and clean up
RUN mv /home/user/nextjs-app/* /home/user/ && mv /home/user/nextjs-app/.* /home/user/ 2>/dev/null || true \
  && rm -rf /home/user/nextjs-app

# Set final working directory
WORKDIR /home/user

# ✅ Install Web3 libraries
RUN npm install \
  @solana/web3.js \
  @solana/spl-token \
  @solana/wallet-adapter-base \
  @solana/wallet-adapter-react \
  @solana/wallet-adapter-react-ui \
  @solana/wallet-adapter-wallets \
  ethers \
  viem \
  wagmi \
  web3 \
  thirdweb

# Install ESLint if not already present
RUN npm add -D eslint eslint-config-next

# Add ESLint config (eslint.config.js) for ESLint v9+
RUN printf "const next = require('eslint-config-next');\n\nmodule.exports = [\n  {\n    files: ['**/*.{js,ts,jsx,tsx}'],\n    ...next,\n  },\n];\n" > eslint.config.js

# Add lint script to package.json
RUN node -e "const fs=require('fs');let p=require('./package.json');p.scripts=p.scripts||{};p.scripts.lint='eslint .';fs.writeFileSync('package.json',JSON.stringify(p,null,2));"

# Final install
RUN npm install

# Start Next.js automatically on port 3000
CMD ["npm", "dev", "--port", "3000", "--hostname", "0.0.0.0"]
