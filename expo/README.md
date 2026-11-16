# Summr

An offline bet tracker for iPhone: log bets by hand or from a screenshot of the slip, settle them, and see how you're doing. Everything stays on the phone.

Built with Expo SDK 54 and Expo Router. Installs use Bun (`bun.lock`).

```bash
bun install
bun run start        # Expo dev server
bun run typecheck    # TypeScript
bun run lint         # ESLint
bun run test         # Jest
```

Builds go through EAS:

```bash
eas build -p ios --profile production --auto-submit
```

`modules/slip-ocr` is the app's own native module for reading slips (Apple's Vision).
