## EchoLearn Tutor Frontend

This package contains the Next.js UI for EchoLearn (AI tutor workspace, PDF annotator, and supporting pages).

### Prerequisites

- Node.js 18.17+ (or any version supported by Next.js 15)
- npm, pnpm, yarn, or bun for dependency management

### Environment Variables

Create a `.env.local` in `tutor/` with at least:

```
OPENROUTER_API_KEY=sk-or-...

# Optional but recommended
OPENROUTER_SITE_URL=https://your-deployed-site
OPENROUTER_APP_TITLE=EchoLearn Tutor
```

`OPENROUTER_API_KEY` is used solely by the server-side proxy in `app/api/chat/route.js`; it is never exposed to the browser.

### Development

Install dependencies and run the dev server:

```bash
npm install
npm run dev
```

Then visit [http://localhost:3000](http://localhost:3000) to explore the app. The tutor chat will call the Gemini model through OpenRouter as soon as the API key is configured.

### Production Build

```bash
npm run build
npm start
```

### Deployments

Deploy to any platform that supports Next.js (Vercel, Netlify, etc.). Ensure the environment variables above are configured in the hosting provider before promoting the build.
