# ⚡ Glitch Agent Stack

Your personal AI agent system. Clone it. Configure it. Deploy it.

## Quick Start

```bash
# 1. Clone
git clone https://github.com/glitchforever/agent-stack.git ~/glitch-agent
cd ~/glitch-agent

# 2. Install
npm install

# 3. Configure
cp .env.example .env
# Edit .env with your API keys

# 4. Run
npm run weather    # Weather scanner
npm run crypto     # Crypto scanner
npm run social     # Social autopilot
npm run deals      # Deal finder
npm run outreach   # Outreach bot
```

## Dashboard

Open `dashboard/index.html` in your browser to monitor your agents.

## Structure

```
agents/        — Individual agent scripts
config/        — Risk limits + agent configuration
dashboard/     — Web dashboard (single HTML file)
lib/           — Shared utilities (alerts, guardrails)
scripts/       — Launch scripts
spirit/        — SOUL.md template for Claude Code
```

## Guardrails

Every agent enforces risk limits defined in `config/risk_limits.yaml`:
- Max $5 per trade
- $15 daily loss cap
- 5 trades max per day
- Kill switch at 40% drawdown
- **Paper mode ON by default**

## Go Live Checklist

- [ ] 50+ paper trades completed
- [ ] 50%+ win rate achieved
- [ ] Profit factor > 1.2
- [ ] All API keys configured
- [ ] Telegram alerts working
- [ ] Guardrails tested
