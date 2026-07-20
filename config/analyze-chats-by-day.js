const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const { silentExit } = require('./helpers');

const DEFAULT_INPUT = path.join('analysis', 'chats-by-day.json');
const DEFAULT_OUTPUT = path.join('analysis', 'chat-analysis.json');
const DEFAULT_RUBRIC = path.join(__dirname, 'chat-analysis-rubric.json');
const DEFAULT_MODEL = 'openai/gpt-4o-mini';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_TRANSCRIPT_CHARS = 16000;
const REQUEST_DELAY_MS = 500;

function parseArgs(argv) {
  const options = {
    input: DEFAULT_INPUT,
    output: DEFAULT_OUTPUT,
    rubric: DEFAULT_RUBRIC,
    model: process.env.CHAT_ANALYSIS_MODEL || DEFAULT_MODEL,
    date: null,
    limit: null,
    dryRun: false,
    resume: true,
    daySummary: true,
    metaSummary: true,
    delayMs: REQUEST_DELAY_MS,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input' || arg === '-i') {
      options.input = argv[i + 1];
      i += 1;
    } else if (arg === '--output' || arg === '-o') {
      options.output = argv[i + 1];
      i += 1;
    } else if (arg === '--rubric') {
      options.rubric = argv[i + 1];
      i += 1;
    } else if (arg === '--model') {
      options.model = argv[i + 1];
      i += 1;
    } else if (arg === '--date') {
      options.date = argv[i + 1];
      i += 1;
    } else if (arg === '--limit') {
      options.limit = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--delay-ms') {
      options.delayMs = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--no-resume') {
      options.resume = false;
    } else if (arg === '--no-day-summary') {
      options.daySummary = false;
    } else if (arg === '--no-meta-summary') {
      options.metaSummary = false;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      silentExit(0);
    }
  }

  return options;
}

function printHelp() {
  console.log(`Analyze exported LibreChat conversations with OpenRouter.

Usage:
  npm run analyze-chats-by-day -- [options]

Prerequisites:
  1. npm run export-chats-by-day
  2. OPENROUTER_KEY in .env

Options:
  -i, --input <path>       Export JSON (default: analysis/chats-by-day.json)
  -o, --output <path>      Analysis output (default: analysis/chat-analysis.json)
      --rubric <path>      Rubric JSON (default: config/chat-analysis-rubric.json)
      --model <id>         OpenRouter model (default: openai/gpt-4o-mini)
      --date <YYYY-MM-DD>  Analyze only one day
      --limit <n>          Analyze only the first n conversation segments
      --delay-ms <n>       Delay between API calls (default: 500)
      --dry-run            Show work items without calling OpenRouter
      --no-resume          Re-analyze everything instead of skipping completed items
      --no-day-summary     Skip the per-day rollup call
      --no-meta-summary    Skip the overall meta summary call
  -h, --help               Show this help

Examples:
  npm run analyze-chats-by-day -- --dry-run
  npm run analyze-chats-by-day -- --date 2026-07-10 --limit 2
  npm run analyze-chats-by-day -- --model google/gemini-2.5-flash-preview
`);
}

function loadJson(filePath, label) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`${label} not found: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function loadRubric(rubricPath) {
  const rubric = loadJson(rubricPath, 'Rubric file');
  if (!rubric.fields || typeof rubric.fields !== 'object') {
    throw new Error('Rubric file must include a "fields" object');
  }
  return rubric;
}

function buildSchemaDescription(fields) {
  const properties = {};
  const required = [];

  for (const [name, field] of Object.entries(fields)) {
    properties[name] = { ...field };
    required.push(name);
  }

  return {
    type: 'object',
    required,
    properties,
  };
}

function buildAnalysisPrompt(rubric) {
  const schema = buildSchemaDescription(rubric.fields);
  return `${rubric.systemPrompt}

Return JSON with exactly these fields:
${JSON.stringify(schema, null, 2)}`;
}

function formatTranscript(conversation) {
  const lines = conversation.messages.map((message) => {
    const timestamp = new Date(message.createdAt).toISOString();
    const modelSuffix = message.model ? ` [${message.model}]` : '';
    return `[${timestamp}] ${message.sender}${modelSuffix}:\n${message.text || '(empty message)'}`;
  });

  let transcript = lines.join('\n\n');
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    transcript = `${transcript.slice(0, MAX_TRANSCRIPT_CHARS)}\n\n[Transcript truncated for analysis]`;
  }

  return transcript;
}

function buildConversationUserPrompt(day, conversation) {
  return `Date: ${day.date}
Conversation ID: ${conversation.conversationId}
Title: ${conversation.title}
Messages this day: ${conversation.messageCount}

Transcript:
${formatTranscript(conversation)}`;
}

function buildDaySummaryPrompt(day, conversationAnalyses) {
  const summaries = conversationAnalyses.map((item) => ({
    conversationId: item.conversationId,
    title: item.title,
    summary: item.analysis?.summary || '',
    category: item.analysis?.category || null,
    feeling: item.analysis?.feeling ?? null,
    topics: item.analysis?.topics || [],
    tags: item.analysis?.tags || [],
    intent: item.analysis?.intent || null,
    quality_score: item.analysis?.quality_score || null,
  }));

  return `Date: ${day.date}
Conversation analyses for this day:
${JSON.stringify(summaries, null, 2)}

Return JSON with:
{
  "summary": "string - 3-5 sentence overview of the day's chats",
  "feeling": "integer -2|-1|0|1|2 or null - holistic mood for the day based only on conversations that have a non-null feeling; ignore factual/null-feeling chats; use null if every conversation skipped mood",
  "themes": ["string"],
  "dominant_category": "Learning & Curiosity|Work & Productivity|Personal & Reflection|Creation & Play",
  "dominant_intent": "question|task|brainstorm|debugging|personal|research|other",
  "highlights": ["string"],
  "action_items": ["string"],
  "notes": "string"
}`;
}

function segmentKey(date, conversationId) {
  return `${date}::${conversationId}`;
}

function loadExistingOutput(outputPath, resume) {
  if (!resume || !fs.existsSync(outputPath)) {
    return null;
  }

  try {
    return loadJson(outputPath, 'Existing analysis output');
  } catch {
    return null;
  }
}

function indexExistingSegments(existingOutput, rubricVersion) {
  const completed = new Set();
  if (!existingOutput?.days) {
    return completed;
  }

  if (existingOutput.rubricVersion && existingOutput.rubricVersion !== rubricVersion) {
    return completed;
  }

  for (const day of existingOutput.days) {
    for (const conversation of day.conversations || []) {
      if (conversation.analysis && !conversation.error) {
        completed.add(segmentKey(day.date, conversation.conversationId));
      }
    }
  }

  return completed;
}

function clearStaleSummaries(output) {
  for (const day of output.days) {
    day.daySummary = null;
    day.daySummaryError = null;
    day.daySummaryUsage = null;
    day.feelingStats = null;
  }

  if (output.metaSummary) {
    output.metaSummary.summary = null;
    output.metaSummary.error = null;
    output.metaSummary.usageDetails = null;
  }

  output.feelingStats = null;
}

function collectFeelings(entries) {
  return entries.filter((value) => typeof value === 'number' && Number.isFinite(value));
}

function computeFeelingStats(feelings) {
  if (feelings.length === 0) {
    return null;
  }

  const total = feelings.reduce((sum, value) => sum + value, 0);

  return {
    average: Number((total / feelings.length).toFixed(2)),
    min: Math.min(...feelings),
    max: Math.max(...feelings),
    count: feelings.length,
  };
}

function attachFeelingStats(output) {
  const allFeelings = [];

  for (const day of output.days) {
    const dayFeelings = collectFeelings(
      day.conversations.map((conversation) => conversation.analysis?.feeling),
    );
    day.feelingStats = computeFeelingStats(dayFeelings);
    allFeelings.push(...dayFeelings);
  }

  output.feelingStats = computeFeelingStats(allFeelings);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function callOpenRouter({ apiKey, model, systemPrompt, userPrompt }) {
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message || response.statusText || 'OpenRouter request failed';
    throw new Error(message);
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenRouter returned no message content');
  }

  return {
    analysis: JSON.parse(content),
    usage: payload.usage || null,
  };
}

function createEmptyConversationEntry(conversation) {
  return {
    conversationId: conversation.conversationId,
    title: conversation.title,
    messageCount: conversation.messageCount,
    firstMessageAt: conversation.firstMessageAt,
    lastMessageAt: conversation.lastMessageAt,
    analysis: null,
    error: null,
    usage: null,
  };
}

function createEmptyDayEntry(day) {
  return {
    date: day.date,
    conversationCount: day.conversationCount,
    messageCount: day.messageCount,
    conversations: day.conversations.map(createEmptyConversationEntry),
    daySummary: null,
    daySummaryError: null,
    daySummaryUsage: null,
    feelingStats: null,
  };
}

function ensureOutputShape(existingOutput, exportPayload, rubric, model) {
  if (!existingOutput?.days) {
    return {
      analyzedAt: null,
      model,
      rubricVersion: rubric.version || '1',
      sourceExport: {
        exportedAt: exportPayload.exportedAt,
        timezone: exportPayload.timezone,
      },
      stats: {
        conversationSegments: 0,
        analyzedSegments: 0,
        failedSegments: 0,
        daySummaries: 0,
      },
      metaSummary: null,
      feelingStats: null,
      days: exportPayload.days.map(createEmptyDayEntry),
    };
  }

  const dayByDate = new Map(existingOutput.days.map((day) => [day.date, day]));

  for (const day of exportPayload.days) {
    let dayEntry = dayByDate.get(day.date);
    if (!dayEntry) {
      dayEntry = createEmptyDayEntry(day);
      existingOutput.days.push(dayEntry);
      dayByDate.set(day.date, dayEntry);
      continue;
    }

    dayEntry.conversationCount = day.conversationCount;
    dayEntry.messageCount = day.messageCount;

    const conversationById = new Map(
      dayEntry.conversations.map((conversation) => [conversation.conversationId, conversation]),
    );

    for (const conversation of day.conversations) {
      const existingConversation = conversationById.get(conversation.conversationId);
      if (!existingConversation) {
        dayEntry.conversations.push(createEmptyConversationEntry(conversation));
        continue;
      }

      existingConversation.title = conversation.title;
      existingConversation.messageCount = conversation.messageCount;
      existingConversation.firstMessageAt = conversation.firstMessageAt;
      existingConversation.lastMessageAt = conversation.lastMessageAt;
    }
  }

  existingOutput.days.sort((left, right) => right.date.localeCompare(left.date));
  existingOutput.model = model;
  existingOutput.rubricVersion = rubric.version || existingOutput.rubricVersion || '1';
  existingOutput.sourceExport = {
    exportedAt: exportPayload.exportedAt,
    timezone: exportPayload.timezone,
  };

  return existingOutput;
}

function writeOutput(outputPath, payload) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

function buildMetaSummaryPrompt(output) {
  const daySummaries = output.days
    .filter((day) => day.daySummary)
    .map((day) => ({
      date: day.date,
      conversationCount: day.conversationCount,
      ...day.daySummary,
    }));

  return `Cross-day chat analysis export.

Days covered: ${daySummaries.length}
Conversation segments analyzed: ${output.stats.analyzedSegments}
Timezone: ${output.sourceExport?.timezone || 'unknown'}

Daily summaries:
${JSON.stringify(daySummaries, null, 2)}

Return JSON with:
{
  "overview": "string - 4-6 sentence overview of the whole period",
  "feeling": "integer -2|-1|0|1|2 or null - holistic mood for the period based only on days/conversations with non-null feeling; use null if no mood data",
  "themes": ["string"],
  "dominant_categories": ["Learning & Curiosity|Work & Productivity|Personal & Reflection|Creation & Play"],
  "dominant_intents": ["string"],
  "highlights": ["string"],
  "recurring_topics": ["string"],
  "action_items": ["string"],
  "notes": "string"
}`;
}

function sumUsage(target, usage) {
  if (!usage) {
    return;
  }

  target.promptTokens += usage.prompt_tokens || 0;
  target.completionTokens += usage.completion_tokens || 0;
  target.totalTokens += usage.total_tokens || 0;
  target.costUsd += usage.cost || 0;
}

function createEmptyUsageTotals() {
  return {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    requests: {
      conversationAnalyses: 0,
      daySummaries: 0,
      metaSummary: 0,
      total: 0,
    },
  };
}

function addSessionUsage(sessionUsage, usage, requestType) {
  sumUsage(sessionUsage, usage);
  sessionUsage.requests[requestType] += 1;
  sessionUsage.requests.total += 1;
  sessionUsage.costUsd = Number(sessionUsage.costUsd.toFixed(6));
}

function collectUsageTotals(output) {
  const totals = createEmptyUsageTotals();

  for (const day of output.days) {
    for (const conversation of day.conversations) {
      if (!conversation.usage) {
        continue;
      }
      sumUsage(totals, conversation.usage);
      totals.requests.conversationAnalyses += 1;
    }

    if (day.daySummaryUsage) {
      sumUsage(totals, day.daySummaryUsage);
      totals.requests.daySummaries += 1;
    }
  }

  if (output.metaSummary?.usageDetails) {
    sumUsage(totals, output.metaSummary.usageDetails);
    totals.requests.metaSummary = 1;
  }

  totals.requests.total =
    totals.requests.conversationAnalyses +
    totals.requests.daySummaries +
    totals.requests.metaSummary;

  totals.costUsd = Number(totals.costUsd.toFixed(6));
  return totals;
}

function formatUsd(amount) {
  return `$${amount.toFixed(6)}`;
}

function formatTokenCount(count) {
  return count.toLocaleString('en-US');
}

function ensureMetaSummary(output, model) {
  if (!output.metaSummary) {
    output.metaSummary = {
      model,
      provider: 'OpenRouter',
      updatedAt: null,
      usage: null,
      thisRun: null,
      summary: null,
      error: null,
      usageDetails: null,
    };
  }

  output.metaSummary.model = model;
  output.metaSummary.provider = 'OpenRouter';
  return output.metaSummary;
}

function printUsageTotals(label, usage, model) {
  console.green(
    `${label}: ${formatTokenCount(usage.totalTokens)} tokens (${formatTokenCount(usage.promptTokens)} prompt + ${formatTokenCount(usage.completionTokens)} completion)`,
  );
  console.green(`${label} cost: ${formatUsd(usage.costUsd)} using model ${model}`);
  console.green(
    `${label} requests: ${usage.requests.total} (${usage.requests.conversationAnalyses} conversation, ${usage.requests.daySummaries} day, ${usage.requests.metaSummary} meta)`,
  );
}

function shouldGenerateMetaSummary(output, options, workItems, daySummariesGenerated) {
  if (!options.metaSummary) {
    return false;
  }

  if (output.stats.analyzedSegments < output.stats.conversationSegments) {
    return false;
  }

  if (output.stats.daySummaries === 0) {
    return false;
  }

  if (output.metaSummary?.summary && options.resume && workItems.length === 0 && !daySummariesGenerated) {
    if (output.metaSummary.summary.feeling != null) {
      return false;
    }
  }

  return true;
}

function recomputeStats(output, model) {
  let analyzedSegments = 0;
  let failedSegments = 0;
  let daySummaries = 0;
  let conversationSegments = 0;

  for (const day of output.days) {
    for (const conversation of day.conversations) {
      conversationSegments += 1;
      if (conversation.analysis) {
        analyzedSegments += 1;
      }
      if (conversation.error) {
        failedSegments += 1;
      }
    }
    if (day.daySummary) {
      daySummaries += 1;
    }
  }

  output.stats = {
    conversationSegments,
    analyzedSegments,
    failedSegments,
    daySummaries,
  };

  const metaSummary = ensureMetaSummary(output, model || output.model);
  metaSummary.usage = collectUsageTotals(output);
  metaSummary.updatedAt = new Date().toISOString();
}

function finalizeOutput(output, options, sessionUsage) {
  recomputeStats(output, options.model);
  attachFeelingStats(output);
  ensureMetaSummary(output, options.model).thisRun = sessionUsage;
  return reorderOutput(output);
}

function reorderOutput(output) {
  return {
    analyzedAt: output.analyzedAt,
    model: output.model,
    rubricVersion: output.rubricVersion,
    sourceExport: output.sourceExport,
    stats: output.stats,
    feelingStats: output.feelingStats,
    metaSummary: output.metaSummary,
    days: output.days,
  };
}

function findDay(output, date) {
  return output.days.find((day) => day.date === date);
}

function collectWorkItems(exportPayload, options, completed) {
  const items = [];

  for (const day of exportPayload.days) {
    if (options.date && day.date !== options.date) {
      continue;
    }

    for (const conversation of day.conversations) {
      const key = segmentKey(day.date, conversation.conversationId);
      if (options.resume && completed.has(key)) {
        continue;
      }

      items.push({ day, conversation, key });
      if (options.limit && items.length >= options.limit) {
        return items;
      }
    }
  }

  return items;
}

(async () => {
  const options = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(options.input);
  const outputPath = path.resolve(options.output);
  const rubric = loadRubric(options.rubric);
  const exportPayload = loadJson(inputPath, 'Export file');
  const systemPrompt = buildAnalysisPrompt(rubric);
  const existingOutput = loadExistingOutput(outputPath, options.resume);
  const completed = indexExistingSegments(existingOutput, rubric.version || '1');
  const workItems = collectWorkItems(exportPayload, options, completed);

  if (
    existingOutput?.rubricVersion &&
    existingOutput.rubricVersion !== (rubric.version || '1') &&
    options.resume
  ) {
    console.yellow(
      `Rubric updated (${existingOutput.rubricVersion} -> ${rubric.version}). Re-analyzing conversations for new fields.`,
    );
  }

  console.purple('-----------------------------');
  console.purple('Analyze chats by day');
  console.purple('-----------------------------');
  console.cyan(`Input: ${inputPath}`);
  console.cyan(`Output: ${outputPath}`);
  console.cyan(`Model: ${options.model}`);
  if (options.date) {
    console.cyan(`Date filter: ${options.date}`);
  }
  console.cyan(`Pending conversation segments: ${workItems.length}`);

  if (options.dryRun) {
    for (const item of workItems) {
      console.white(`${item.day.date} | ${item.conversation.title} (${item.conversation.messageCount} msgs)`);
    }
    silentExit(0);
  }

  const apiKey = process.env.OPENROUTER_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_KEY is missing from .env');
  }

  let output = ensureOutputShape(existingOutput, exportPayload, rubric, options.model);
  output.model = options.model;
  output.rubricVersion = rubric.version || '1';

  if (
    existingOutput?.rubricVersion &&
    existingOutput.rubricVersion !== output.rubricVersion &&
    options.resume
  ) {
    clearStaleSummaries(output);
  }

  const sessionUsage = createEmptyUsageTotals();
  let daySummariesGenerated = false;

  for (const item of workItems) {
    const dayEntry = findDay(output, item.day.date);
    const conversationEntry = dayEntry?.conversations.find(
      (conversation) => conversation.conversationId === item.conversation.conversationId,
    );

    if (!conversationEntry) {
      continue;
    }

    console.cyan(`Analyzing ${item.day.date} | ${item.conversation.title}`);

    try {
      const result = await callOpenRouter({
        apiKey,
        model: options.model,
        systemPrompt,
        userPrompt: buildConversationUserPrompt(item.day, item.conversation),
      });

      conversationEntry.analysis = result.analysis;
      conversationEntry.error = null;
      conversationEntry.usage = result.usage;
      addSessionUsage(sessionUsage, result.usage, 'conversationAnalyses');
    } catch (error) {
      conversationEntry.analysis = null;
      conversationEntry.error = error.message || String(error);
      conversationEntry.usage = null;
      console.red(`Failed: ${conversationEntry.error}`);
    }

    output.analyzedAt = new Date().toISOString();
    output = finalizeOutput(output, options, sessionUsage);
    writeOutput(outputPath, output);

    if (options.delayMs > 0) {
      await sleep(options.delayMs);
    }
  }

  if (options.daySummary) {
    for (const day of output.days) {
      if (options.date && day.date !== options.date) {
        continue;
      }

      const analyzedConversations = day.conversations.filter((conversation) => conversation.analysis);
      if (analyzedConversations.length === 0 || (day.daySummary && day.daySummary.feeling != null)) {
        continue;
      }

      console.cyan(`Summarizing day ${day.date}`);

      try {
        const result = await callOpenRouter({
          apiKey,
          model: options.model,
          systemPrompt:
            'You summarize a day of chat analyses. Return only valid JSON using the requested schema.',
          userPrompt: buildDaySummaryPrompt(day, analyzedConversations),
        });

        day.daySummary = result.analysis;
        day.daySummaryError = null;
        day.daySummaryUsage = result.usage;
        addSessionUsage(sessionUsage, result.usage, 'daySummaries');
        daySummariesGenerated = true;
      } catch (error) {
        day.daySummary = null;
        day.daySummaryError = error.message || String(error);
        day.daySummaryUsage = null;
        console.red(`Day summary failed for ${day.date}: ${day.daySummaryError}`);
      }

      output.analyzedAt = new Date().toISOString();
      output = finalizeOutput(output, options, sessionUsage);
      writeOutput(outputPath, output);

      if (options.delayMs > 0) {
        await sleep(options.delayMs);
      }
    }
  }

  if (shouldGenerateMetaSummary(output, options, workItems, daySummariesGenerated)) {
    console.cyan(`Generating meta summary with ${options.model}`);

    try {
      const result = await callOpenRouter({
        apiKey,
        model: options.model,
        systemPrompt:
          'You synthesize multi-day chat analysis exports. Return only valid JSON using the requested schema.',
        userPrompt: buildMetaSummaryPrompt(output),
      });

      output.metaSummary.summary = result.analysis;
      output.metaSummary.error = null;
      output.metaSummary.usageDetails = result.usage;
      addSessionUsage(sessionUsage, result.usage, 'metaSummary');
    } catch (error) {
      output.metaSummary.summary = null;
      output.metaSummary.error = error.message || String(error);
      output.metaSummary.usageDetails = null;
      console.red(`Meta summary failed: ${output.metaSummary.error}`);
    }
  }

  output = finalizeOutput(output, options, sessionUsage);
  writeOutput(outputPath, output);

  console.green(`Wrote analysis to ${outputPath}`);
  console.green(
    `${output.stats.analyzedSegments}/${output.stats.conversationSegments} conversation segment(s) analyzed`,
  );
  if (output.stats.failedSegments > 0) {
    console.yellow(`${output.stats.failedSegments} segment(s) failed`);
  }
  if (options.daySummary) {
    console.green(`${output.stats.daySummaries} day summar(ies) written`);
  }
  if (output.metaSummary?.summary) {
    console.green('Meta summary written');
  }

  console.purple('-----------------------------');
  console.purple('Usage totals');
  console.purple('-----------------------------');
  printUsageTotals('This run', sessionUsage, options.model);
  printUsageTotals('All runs', output.metaSummary.usage, output.metaSummary.model);

  silentExit(output.stats.failedSegments > 0 ? 1 : 0);
})().catch((error) => {
  console.red(error.message || error);
  silentExit(1);
});
