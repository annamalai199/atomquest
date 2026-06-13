#!/bin/bash

# AtomQuest Session Console - Quick Setup Script
# This script sets up the entire platform in one command

set -e

echo "========================================"
echo "AtomQuest Session Console - Quick Setup"
echo "========================================"
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed!"
    echo "Please install Docker Desktop from: https://www.docker.com/products/docker-desktop"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "❌ Docker Compose is not installed!"
    echo "Please install Docker Compose"
    exit 1
fi

echo "✅ Docker is installed"
echo ""

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "✅ .env file created (using default values)"
else
    echo "✅ .env file already exists"
fi
echo ""

# Start Docker containers
echo "🐳 Starting Docker containers..."
echo "   (This may take 2-3 minutes on first run)"
docker-compose up -d

echo ""
echo "⏳ Waiting for services to be ready..."
sleep 10

# Initialize database
echo ""
echo "🗄️  Initializing database..."
docker-compose exec -T backend npx prisma migrate deploy

echo ""
echo "========================================"
echo "✅ Setup Complete!"
echo "========================================"
echo ""
echo "🚀 The backend is now running!"
echo ""
echo "📋 Next steps:"
echo ""
echo "1. Start the frontend:"
echo "   cd frontend"
echo "   npm install"
echo "   npm run dev"
echo ""
echo "2. Access the application:"
echo "   Frontend: http://localhost:5173"
echo "   Backend:  http://localhost:3001"
echo "   Admin:    http://localhost:5173/admin"
echo ""
echo "3. Test it out:"
echo "   - Create a session as an agent"
echo "   - Copy the invite link"
echo "   - Open it in an incognito window to join as customer"
echo ""
echo "📖 For more information, see:"
echo "   - QUICKSTART.md for getting started"
echo "   - TESTING.md for testing scenarios"
echo "   - README.md for full documentation"
echo ""
echo "❓ Troubleshooting:"
echo "   docker-compose logs     # View all logs"
echo "   docker-compose ps       # Check service status"
echo "   docker-compose restart  # Restart services"
echo ""
