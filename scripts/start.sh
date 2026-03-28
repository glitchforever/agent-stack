#!/bin/bash
# ═══ GLITCH AGENT STACK — LAUNCHER ═══
echo "⚡ GLITCH NETWORK — AGENT STACK"
echo "================================"
echo ""

if [ ! -f .env ]; then
  echo "❌ Missing .env file. Copy .env.example to .env and add your keys."
  exit 1
fi

echo "Available agents:"
echo "  npm run weather   — Weather scanner (Kalshi)"
echo "  npm run crypto    — Crypto scanner (BTC/ETH/SOL)"
echo "  npm run social    — Social autopilot"
echo "  npm run deals     — Deal finder"
echo "  npm run outreach  — Outreach bot"
echo ""
echo "Starting weather agent..."
node agents/weather.js
