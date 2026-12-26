# Orbit AI chat

A lightweight ChatGPT-style chat app with a responsive interface, saved conversation history, and an OpenAI-compatible server-side API connection. Your API key stays on the server and is never sent to the browser.

## Run locally

1. Install [Node.js 18.18 or newer](https://nodejs.org/).
2. Set your API key in the server environment:

   ```powershell
   $env:OPENAI_API_KEY = "your-api-key"
   ```

3. Optionally select a model or OpenAI-compatible API endpoint:

   ```powershell
   $env:OPENAI_MODEL = "gpt-4o-mini"
   $env:OPENAI_BASE_URL = "https://api.openai.com/v1"
   ```

4. Start the app:

   ```powershell
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000).

The app runs without an API key, but sending a message requires `OPENAI_API_KEY`. Conversations are stored in the browser's local storage. Do not expose this development server directly to the public internet.
