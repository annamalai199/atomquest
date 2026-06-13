FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm install

# Copy prisma schema
COPY prisma ./prisma/

# Generate Prisma client
RUN npx prisma generate

# Copy source code
COPY src ./src/

# Build TypeScript
RUN npm run build

# Create directories
RUN mkdir -p /app/data /app/recordings

# Expose port
EXPOSE 3001

# Start app
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
