/** What the agent may read about the project and about 5G. One note for each topic. */
export interface Note { title: string; words: string; text: string }

export const NOTES: Note[] = [
  { title: 'What NetPulse 5G is', words: 'netpulse project app website dashboard purpose what is this', text: 'NetPulse 5G is a dashboard that shows if a 5G network is healthy: KPIs, alarms and equipment in one place, updated live. This demo runs on a simulator. NetPulse can also read a real Open5GS core through Prometheus.' },
  { title: 'How NetPulse is built', words: 'built build tech technology stack made framework language frontend backend database angular node express mongodb docker code hosting', text: 'The website is Angular with TypeScript, and its charts are drawn with SVG, without a chart library. The API is Node.js with Express and TypeScript. MongoDB keeps the accounts. Live updates use server-sent events. It runs with Docker Compose, and the live demo is on Netlify, Render and MongoDB Atlas. GitHub Actions runs the tests on every push.' },
  { title: 'How this agent works', words: 'you agent chatbot yourself ai gemini llm work built made tools how who are', text: 'This chat uses Google Gemini with tools. It is a guide to this network and answers nothing else. Gemini chooses which tool to use, such as reading a site or a KPI. Code checks that the numbers in an answer come from the data. The agent can only suggest a fix. A person must press the button, then code does it and checks the result twice. If Gemini is not available, simple rules answer instead.' },
  { title: 'The full Agent 5G project', words: 'agent 5g project github docker containers langgraph python rag memory full real logs repository', text: 'This chat is the small version, a guide to the demo network. The full Agent 5G is a separate program that does a different job: it watches real apps in Docker. It is written in Python with LangGraph, FastAPI and React. It reads container status and logs, explains the cause with exact quotes, remembers past problems with RAG, and starts or restarts a container after a yes. On its first run on NetPulse it found a real bug: the website container could not start when the code was cloned on Windows. The code is at github.com/SaiGaneshhtml/agent-5g' },
  { title: 'Finding your way', words: 'page pages find where see show open menu navigate download csv export overview kpis alarms inventory map charts', text: 'Overview shows all sites at a glance. KPIs shows 13 measures as charts, for each site and time range. Alarms lists active and past problems. Inventory shows the servers and radios. Guide explains 5G in simple words. Everybody can look; downloading data needs a free account.' },
  { title: 'Demo data', words: 'demo real data fake simulator simulated live true', text: 'The sites, servers, radios and faults here are simulated. Faults start by themselves now and then, and a visitor can start one from this chat. A real AI model answers the questions, but no real network is touched.' },
  { title: 'Server overheats', words: 'server overheat hot temperature heat cpu critical 85 cooling reboot', text: 'When a server gets too hot, its processor load climbs and it answers slowly. So latency rises at its site and more registrations and data sessions fail. Restarting the server clears it in this demo. In a real data centre, somebody would also check the fans and the cooling.' },
  { title: 'Radio is down', words: 'radio unit down unreachable off air cell availability tower offline no signal', text: 'When a radio is off air, phones at that site have no signal from it. Availability, throughput and connected devices drop to zero there, and handovers to it fail. Restarting the radio brings it back in this demo. In a real network, somebody would also check its power and its fibre link.' },
  { title: 'High load', words: 'high load busy prb capacity full congestion crowded traffic utilisation overload', text: 'When too many devices use one site, its radio capacity (PRB) fills up. Then latency and packet loss rise and some phones cannot connect. Moving traffic to neighbour sites helps. In a real network, more capacity may be needed if it happens often.' },
  { title: '5G words', words: 'meaning mean explain word ue rrc pdu prb handover registration core amf upf', text: 'UE means a device, such as a phone. RRC setup is a phone connecting to a cell. Registration is a device signing in to the 5G core. A PDU session is a data connection. PRB is a small piece of radio capacity. A handover is moving from one cell to the next without losing the connection.' },
  { title: 'Who made it', words: 'who made developer author creator sai contact owner source code github repository', text: 'Sai Ganesh built NetPulse 5G and Agent 5G. The code of both is public at github.com/SaiGaneshhtml' }
];

/** Words that are in every question say nothing about the topic. */
const COMMON = new Set('the an is are was be to of in on it this that what how who which can could you your me my do does did for and or with give tell please about'.split(' '));
const plain = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The notes that share the most words with the question, best first. At least `words` words must be the same. */
export function searchNotes(question: string, limit = 2, words = 1): Note[] {
  const asked = new Set(plain(question).filter(w => w.length > 1 && !COMMON.has(w)));
  return NOTES
    .map(note => ({ note, score: [...new Set(plain(`${note.title} ${note.words}`))].filter(w => asked.has(w)).length }))
    .filter(n => n.score >= words)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(n => n.note);
}
