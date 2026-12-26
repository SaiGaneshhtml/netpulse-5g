# The Agent 5G chat

An AI agent that every visitor can try on the demo network, without an account.

![The agent found the hot server and asks for a yes](screenshots/agent-chat.png)

```mermaid
flowchart LR
  Q[Question] --> S[Code adds the state<br/>of the network]
  S --> G[Gemini thinks]
  G -->|uses a tool| T[Read a site, a KPI<br/>or the guide]
  T --> G
  G -->|answer| C{Code checks<br/>the numbers}
  C -->|made up| G
  C -->|fine| A[Answer and<br/>maybe a button]
  A -->|your yes| F[Code fixes it<br/>and looks twice]
```

## What keeps it honest

- **It always looks first.** Code puts the current state in front of every question. In an early test it said "all healthy" without looking.
- **No invented numbers.** Code compares every number in an answer with what the tools returned. A wrong one is sent back once, then simple rules answer.
- **The AI cannot fix anything.** It can only ask for a button. Code writes the text on the button, and only a person can press it.
- **"Fixed" comes from code, not from the AI.** Code looks at the network right after the fix and again at the next measurement.
- **It works without AI.** With no key, or when Gemini's free limit is reached, simple rules answer. "What I did" under each answer says which one it was.

## Safe for a public demo

- A visitor can start only one fault, only when nothing is broken, and it ends after 4 minutes. All visitors share one demo network.
- Questions are limited to 12 a minute for each address, and AI answers to 200 a day (`AGENT_AI_PER_DAY`).
- The key stays on the server. Questions and demo data go to Google Gemini, and the chat says so.
- With real network data (`DATA_SOURCE=prometheus`) the chat does not exist, so real data never goes to an AI service.

## The chat and the Agent 5G project

They follow the same idea: look, find proof, suggest, wait for a yes, check twice. They are separate programs. This chat is TypeScript inside NetPulse and works on simulated data. [Agent 5G](https://github.com/SaiGaneshhtml/agent-5g) is Python with LangGraph, watches real containers and logs, and has a memory. [How it watches NetPulse](AGENT5G.md).

## Try the AI part

`cd backend && GEMINI_API_KEY=... npx tsx scripts/ask-gemini.ts` asks ten questions with real Gemini, also a trick question and one in Hindi.
