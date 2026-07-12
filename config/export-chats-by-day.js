const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { silentExit, isDockerRunning } = require('./helpers');

const DEFAULT_CONTAINER = 'chat-mongodb';
const DEFAULT_DATABASE = 'LibreChat';
const DEFAULT_TIMEZONE = 'Australia/Sydney';
const DEFAULT_OUTPUT = path.join('analysis', 'chats-by-day.json');
const FETCH_SCRIPT = path.join(__dirname, 'export-chats-fetch.mongodb.js');

function parseArgs(argv) {
  const options = {
    output: DEFAULT_OUTPUT,
    timezone: process.env.TZ || DEFAULT_TIMEZONE,
    container: process.env.MONGO_CONTAINER || DEFAULT_CONTAINER,
    database: DEFAULT_DATABASE,
    markdown: false,
    from: null,
    to: null,
    user: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--output' || arg === '-o') {
      options.output = argv[i + 1];
      i += 1;
    } else if (arg === '--timezone' || arg === '-t') {
      options.timezone = argv[i + 1];
      i += 1;
    } else if (arg === '--container') {
      options.container = argv[i + 1];
      i += 1;
    } else if (arg === '--database') {
      options.database = argv[i + 1];
      i += 1;
    } else if (arg === '--from') {
      options.from = argv[i + 1];
      i += 1;
    } else if (arg === '--to') {
      options.to = argv[i + 1];
      i += 1;
    } else if (arg === '--user') {
      options.user = argv[i + 1];
      i += 1;
    } else if (arg === '--markdown') {
      options.markdown = true;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      silentExit(0);
    }
  }

  return options;
}

function printHelp() {
  console.log(`Export LibreChat conversations grouped by day and conversation.

Usage:
  node config/export-chats-by-day.js [options]

Options:
  -o, --output <path>     Output JSON path (default: analysis/chats-by-day.json)
  -t, --timezone <tz>     IANA timezone for day grouping (default: Australia/Sydney)
      --container <name>  MongoDB Docker container (default: chat-mongodb)
      --database <name>   MongoDB database (default: LibreChat)
      --from <YYYY-MM-DD> Only include days on or after this date
      --to <YYYY-MM-DD>   Only include days on or before this date
      --user <id>         Only include messages for this user id
      --markdown          Also write a readable .md file next to the JSON
  -h, --help              Show this help

Examples:
  npm run export-chats-by-day
  node config/export-chats-by-day.js --from 2026-07-01 --markdown
  node config/export-chats-by-day.js -o analysis/july.json -t UTC
`);
}

function canUseDockerCli() {
  try {
    const result = spawnSync('docker', ['version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

function fetchFromDocker(container, database) {
  if (!isDockerRunning()) {
    throw new Error('Docker is not running. Start Docker Desktop and your LibreChat stack first.');
  }

  const running = spawnSync('docker', ['inspect', '-f', '{{.State.Running}}', container], {
    encoding: 'utf8',
  });

  if (running.status !== 0 || running.stdout.trim() !== 'true') {
    throw new Error(
      `MongoDB container "${container}" is not running. Start it with: docker compose up -d`,
    );
  }

  const remoteScript = '/tmp/librechat-export-chats-fetch.js';
  const copy = spawnSync('docker', ['cp', FETCH_SCRIPT, `${container}:${remoteScript}`], {
    encoding: 'utf8',
  });

  if (copy.status !== 0) {
    throw new Error(copy.stderr || copy.stdout || 'Failed to copy fetch script into container');
  }

  const result = spawnSync(
    'docker',
    ['exec', container, 'mongosh', database, '--quiet', remoteScript],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'Failed to fetch data from MongoDB');
  }

  const payload = result.stdout.trim();
  if (!payload) {
    throw new Error('MongoDB returned no data');
  }

  return JSON.parse(payload);
}

async function fetchFromMongoUri(mongoUri, database) {
  const { MongoClient } = require('mongodb');
  const client = new MongoClient(mongoUri);

  await client.connect();
  try {
    const db = client.db(database);
    const [conversations, messages] = await Promise.all([
      db
        .collection('conversations')
        .find(
          { isTemporary: { $ne: true } },
          {
            projection: {
              conversationId: 1,
              title: 1,
              user: 1,
              createdAt: 1,
              updatedAt: 1,
            },
          },
        )
        .toArray(),
      db
        .collection('messages')
        .find(
          { isTemporary: { $ne: true } },
          {
            projection: {
              messageId: 1,
              conversationId: 1,
              sender: 1,
              text: 1,
              content: 1,
              isCreatedByUser: 1,
              createdAt: 1,
              model: 1,
              endpoint: 1,
              user: 1,
            },
          },
        )
        .sort({ createdAt: 1 })
        .toArray(),
    ]);

    return { conversations, messages };
  } finally {
    await client.close();
  }
}

async function fetchChatData(options) {
  const mongoUri = process.env.MONGO_URI;
  if (mongoUri) {
    console.cyan('Source: MONGO_URI');
    return fetchFromMongoUri(mongoUri, options.database);
  }

  if (canUseDockerCli()) {
    console.cyan(`Source: docker container ${options.container}`);
    return fetchFromDocker(options.container, options.database);
  }

  throw new Error(
    'No MongoDB source available. Set MONGO_URI or run with Docker CLI access to chat-mongodb.',
  );
}

function mergeExportPayload(existingPayload, nextPayload) {
  if (!existingPayload?.days?.length) {
    return nextPayload;
  }

  const dayMap = new Map(existingPayload.days.map((day) => [day.date, day]));
  for (const day of nextPayload.days) {
    dayMap.set(day.date, day);
  }

  const days = [...dayMap.values()].sort((left, right) => right.date.localeCompare(left.date));
  const uniqueConversationIds = new Set();
  let messageCount = 0;

  for (const day of days) {
    messageCount += day.messageCount;
    for (const conversation of day.conversations) {
      uniqueConversationIds.add(conversation.conversationId);
    }
  }

  return {
    exportedAt: nextPayload.exportedAt,
    timezone: nextPayload.timezone,
    stats: {
      days: days.length,
      conversations: uniqueConversationIds.size,
      messages: messageCount,
    },
    days,
  };
}

function toLocalDateString(value, timeZone) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function extractMessageText(message) {
  if (typeof message.text === 'string' && message.text.trim()) {
    return message.text.trim();
  }

  if (!Array.isArray(message.content)) {
    return '';
  }

  return message.content
    .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join('\n');
}

function isWithinDateRange(date, from, to) {
  if (from && date < from) {
    return false;
  }
  if (to && date > to) {
    return false;
  }
  return true;
}

function groupByDayAndConversation({ conversations, messages }, options) {
  const conversationMeta = new Map(
    conversations.map((conversation) => [conversation.conversationId, conversation]),
  );

  const dayMap = new Map();

  for (const message of messages) {
    if (options.user && message.user !== options.user) {
      continue;
    }

    const localDate = toLocalDateString(message.createdAt, options.timezone);
    if (!localDate || !isWithinDateRange(localDate, options.from, options.to)) {
      continue;
    }

    const conversationId = message.conversationId;
    if (!conversationId) {
      continue;
    }

    if (!dayMap.has(localDate)) {
      dayMap.set(localDate, new Map());
    }

    const conversationsForDay = dayMap.get(localDate);
    if (!conversationsForDay.has(conversationId)) {
      const meta = conversationMeta.get(conversationId);
      conversationsForDay.set(conversationId, {
        conversationId,
        title: meta?.title || 'Untitled',
        user: meta?.user || message.user || null,
        messages: [],
      });
    }

    conversationsForDay.get(conversationId).messages.push({
      messageId: message.messageId,
      role: message.isCreatedByUser ? 'user' : 'assistant',
      sender: message.sender || (message.isCreatedByUser ? 'User' : 'Assistant'),
      text: extractMessageText(message),
      createdAt: message.createdAt,
      model: message.model || null,
      endpoint: message.endpoint || null,
    });
  }

  const days = [...dayMap.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([date, conversationsForDay]) => {
      const conversationsList = [...conversationsForDay.values()]
        .map((conversation) => {
          conversation.messages.sort(
            (left, right) => new Date(left.createdAt) - new Date(right.createdAt),
          );

          return {
            ...conversation,
            messageCount: conversation.messages.length,
            firstMessageAt: conversation.messages[0]?.createdAt || null,
            lastMessageAt: conversation.messages.at(-1)?.createdAt || null,
          };
        })
        .sort(
          (left, right) =>
            new Date(left.firstMessageAt || 0) - new Date(right.firstMessageAt || 0),
        );

      return {
        date,
        conversationCount: conversationsList.length,
        messageCount: conversationsList.reduce((total, item) => total + item.messageCount, 0),
        conversations: conversationsList,
      };
    });

  const uniqueConversationIds = new Set();
  let messageCount = 0;

  for (const day of days) {
    messageCount += day.messageCount;
    for (const conversation of day.conversations) {
      uniqueConversationIds.add(conversation.conversationId);
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    timezone: options.timezone,
    stats: {
      days: days.length,
      conversations: uniqueConversationIds.size,
      messages: messageCount,
    },
    days,
  };
}

function writeJson(outputPath, payload) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

function writeMarkdown(outputPath, payload) {
  const markdownPath = outputPath.replace(/\.json$/i, '.md');
  const lines = [
    '# LibreChat export by day',
    '',
    `- Exported: ${payload.exportedAt}`,
    `- Timezone: ${payload.timezone}`,
    `- Days: ${payload.stats.days}`,
    `- Conversations: ${payload.stats.conversations}`,
    `- Messages: ${payload.stats.messages}`,
    '',
  ];

  for (const day of payload.days) {
    lines.push(`## ${day.date}`);
    lines.push('');
    lines.push(
      `${day.conversationCount} conversation(s), ${day.messageCount} message(s)`,
    );
    lines.push('');

    for (const conversation of day.conversations) {
      lines.push(`### ${conversation.title}`);
      lines.push('');
      lines.push(`- Conversation ID: \`${conversation.conversationId}\``);
      lines.push(`- Messages this day: ${conversation.messageCount}`);
      lines.push('');

      for (const message of conversation.messages) {
        const timestamp = new Date(message.createdAt).toISOString();
        lines.push(`**${message.sender}** (${timestamp})`);
        lines.push('');
        lines.push(message.text || '_(empty message)_');
        lines.push('');
      }
    }
  }

  fs.writeFileSync(markdownPath, `${lines.join('\n')}\n`, 'utf8');
  return markdownPath;
}

(async () => {
  const options = parseArgs(process.argv.slice(2));

  console.purple('-----------------------------');
  console.purple('Export chats by day');
  console.purple('-----------------------------');
  console.cyan(`Database: ${options.database}`);
  console.cyan(`Timezone: ${options.timezone}`);
  if (options.from || options.to) {
    console.cyan(`Date range: ${options.from || '...'} → ${options.to || '...'}`);
  }
  if (options.user) {
    console.cyan(`User filter: ${options.user}`);
  }

  const raw = await fetchChatData(options);
  let payload = groupByDayAndConversation(raw, options);
  const outputPath = path.resolve(options.output);

  if ((options.from || options.to) && fs.existsSync(outputPath)) {
    try {
      const existingPayload = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
      payload = mergeExportPayload(existingPayload, payload);
      console.cyan('Merged date-filtered export into existing chats-by-day.json');
    } catch {
      console.yellow('Could not merge existing export; writing filtered export only');
    }
  }

  writeJson(outputPath, payload);

  console.green(`Wrote ${payload.stats.days} day(s) to ${outputPath}`);
  console.green(
    `${payload.stats.conversations} conversation(s), ${payload.stats.messages} message(s)`,
  );

  if (options.markdown) {
    const markdownPath = writeMarkdown(outputPath, payload);
    console.green(`Wrote markdown summary to ${markdownPath}`);
  }

  silentExit(0);
})().catch((error) => {
  console.red(error.message || error);
  silentExit(1);
});
