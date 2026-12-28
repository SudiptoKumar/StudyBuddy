# Study Buddy setup for Karn

## Live AI teacher
Add in Vercel Project Settings, Environment Variables:
- AI_API_KEY (your provider key, paste only in Vercel)
- AI_BASE_URL (example https://api.cerebras.ai/v1)
- AI_MODEL (example llama-3.3-70b)
Redeploy. Demo mode label disappears when live AI answers.

## Database memory
Create free Neon project named StudyBuddy. Copy connection string into Vercel as DATABASE_URL. Schema is in prisma/schema.prisma. Browser memory works until then.

## Telegram bot
1. Telegram app, search BotFather, send /newbot, name: Study Buddy, username ending with bot.
2. Copy token, paste only in Vercel as TELEGRAM_BOT_TOKEN. Also add TELEGRAM_WEBHOOK_SECRET with any long random text.
3. Set webhook: https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://YOUR-DOMAIN/api/telegram&secret_token=<SECRET>
Never send token in chat. If token leaks, use BotFather /revoke and make a new one.

## AI provider options
- Server key: AI_API_KEY, AI_BASE_URL, AI_MODEL in Vercel.
- Student own key: AI Settings screen, browser session only.
- ChatGPT sign-in: DeepTutor Codex OAuth route, self-hosted server,
  each student own ChatGPT plan. Not enabled on public Vercel deploy.
- Claude: API key only. Anthropic does not permit Claude.ai login
  inside third-party applications.
