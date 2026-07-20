const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { randomUUID } = require('crypto');

const QUEST_TYPES = new Set(['export', 'analyze', 'full']);
const SAFE_USER_ID = /^[a-fA-F0-9]{24}$|^[0-9a-fA-F-]{36}$|^[a-zA-Z0-9_-]{1,128}$/;

let sharedService = null;

function getAnalyticsQuestService(repoRoot) {
  if (!sharedService) {
    sharedService = createAnalyticsQuestService(repoRoot);
  }
  return sharedService;
}

function createAnalyticsQuestService(repoRoot) {
  const analysisDir = path.join(repoRoot, 'analysis');
  const questsDir = path.join(analysisDir, 'quests');
  const indexFile = path.join(questsDir, 'index.json');
  const pendingFile = path.join(questsDir, 'pending.json');
  const exportScript = path.join(repoRoot, 'config', 'export-chats-by-day.js');
  const analyzeScript = path.join(repoRoot, 'config', 'analyze-chats-by-day.js');

  let activeQuest = null;
  let activeProcess = null;
  let draining = false;

  function ensureDirs() {
    fs.mkdirSync(questsDir, { recursive: true });
  }

  function makeDedupeKey(userId, date, type) {
    return `${userId || 'anon'}:${date || '*'}:${type}`;
  }

  function readPendingIds() {
    ensureDirs();
    if (!fs.existsSync(pendingFile)) {
      return [];
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(pendingFile, 'utf8'));
      return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  function writePendingIds(ids) {
    ensureDirs();
    fs.writeFileSync(pendingFile, `${JSON.stringify(ids, null, 2)}\n`, 'utf8');
  }

  function appendPendingId(questId) {
    const ids = readPendingIds();
    if (!ids.includes(questId)) {
      ids.push(questId);
      writePendingIds(ids);
    }
  }

  function shiftPendingId() {
    const ids = readPendingIds();
    if (ids.length === 0) {
      return null;
    }
    const [nextId, ...rest] = ids;
    writePendingIds(rest);
    return nextId;
  }

  function isWorkerBusy() {
    return Boolean(activeQuest && ['queued', 'running'].includes(activeQuest.status));
  }

  function normalizeUserId(userId) {
    if (typeof userId !== 'string') {
      return null;
    }
    const trimmed = userId.trim();
    if (!trimmed || !SAFE_USER_ID.test(trimmed)) {
      return null;
    }
    return trimmed;
  }

  function userDataDir(userId) {
    const safeUserId = normalizeUserId(userId);
    if (!safeUserId) {
      return analysisDir;
    }
    return path.join(analysisDir, 'users', safeUserId);
  }

  function userExportPath(userId) {
    return path.join(userDataDir(userId), 'chats-by-day.json');
  }

  function userAnalysisPath(userId) {
    return path.join(userDataDir(userId), 'chat-analysis.json');
  }

  function relativeFromRepo(absolutePath) {
    return path.relative(repoRoot, absolutePath);
  }

  function readIndex() {
    ensureDirs();
    if (!fs.existsSync(indexFile)) {
      return [];
    }
    return JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  }

  function writeIndex(quests) {
    ensureDirs();
    fs.writeFileSync(indexFile, `${JSON.stringify(quests, null, 2)}\n`, 'utf8');
  }

  function saveQuestRecord(quest) {
    const quests = readIndex();
    const index = quests.findIndex((item) => item.id === quest.id);
    if (index >= 0) {
      quests[index] = quest;
    } else {
      quests.unshift(quest);
    }
    writeIndex(quests.slice(0, 50));
    fs.writeFileSync(path.join(questsDir, `${quest.id}.json`), `${JSON.stringify(quest, null, 2)}\n`, 'utf8');
  }

  function appendLog(quest, chunk) {
    quest.logs = `${quest.logs || ''}${chunk}`.slice(-12000);
  }

  function runScript(scriptPath, args) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [scriptPath, ...args], {
        cwd: repoRoot,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      activeProcess = child;
      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (buffer) => {
        const text = buffer.toString();
        stdout += text;
        if (activeQuest) {
          appendLog(activeQuest, text);
          saveQuestRecord(activeQuest);
        }
      });

      child.stderr.on('data', (buffer) => {
        const text = buffer.toString();
        stderr += text;
        if (activeQuest) {
          appendLog(activeQuest, text);
          saveQuestRecord(activeQuest);
        }
      });

      child.on('error', reject);
      child.on('close', (code) => {
        activeProcess = null;
        if (code === 0) {
          resolve({ stdout, stderr });
          return;
        }
        reject(new Error(stderr || stdout || `Script exited with code ${code}`));
      });
    });
  }

  async function runStep(quest, stepName, scriptPath, args) {
    const step = quest.steps.find((item) => item.name === stepName);
    step.status = 'running';
    step.startedAt = new Date().toISOString();
    appendLog(quest, `Command: node ${path.basename(scriptPath)} ${args.join(' ')}\n`);
    saveQuestRecord(quest);

    const started = Date.now();
    try {
      await runScript(scriptPath, args);
      step.status = 'completed';
      step.completedAt = new Date().toISOString();
      step.durationMs = Date.now() - started;
      saveQuestRecord(quest);
    } catch (error) {
      step.status = 'failed';
      step.completedAt = new Date().toISOString();
      step.durationMs = Date.now() - started;
      step.error = error.message || String(error);
      saveQuestRecord(quest);
      throw error;
    }
  }

  async function executeQuest(quest) {
    activeQuest = quest;
    quest.status = 'running';
    quest.startedAt = new Date().toISOString();
    saveQuestRecord(quest);

    try {
      const needsExport = quest.type === 'export' || quest.type === 'analyze' || quest.type === 'full';
      const needsAnalyze = quest.type === 'analyze' || quest.type === 'full';

      if (needsExport) {
        let exportStep = quest.steps.find((item) => item.name === 'export');
        if (!exportStep) {
          exportStep = { name: 'export', status: 'queued' };
          quest.steps.unshift(exportStep);
          saveQuestRecord(quest);
        }

        const exportPath = userExportPath(quest.user);
        const exportArgs = ['--markdown', '--output', exportPath];
        if (quest.timezone) {
          exportArgs.push('--timezone', quest.timezone);
        }
        if (quest.date) {
          exportArgs.push('--from', quest.date, '--to', quest.date);
        }
        if (quest.user) {
          exportArgs.push('--user', quest.user);
        }
        await runStep(quest, 'export', exportScript, exportArgs);
      }

      if (needsAnalyze) {
        const exportPath = userExportPath(quest.user);
        const analysisPath = userAnalysisPath(quest.user);
        const analyzeArgs = ['--input', exportPath, '--output', analysisPath];
        if (quest.model) {
          analyzeArgs.push('--model', quest.model);
        }
        if (quest.date) {
          analyzeArgs.push('--date', quest.date);
        }
        await runStep(quest, 'analyze', analyzeScript, analyzeArgs);
      }

      quest.status = 'completed';
      quest.completedAt = new Date().toISOString();
      quest.outputs = {
        export: relativeFromRepo(userExportPath(quest.user)),
        analysis: relativeFromRepo(userAnalysisPath(quest.user)),
      };
      saveQuestRecord(quest);
    } catch (error) {
      quest.status = 'failed';
      quest.completedAt = new Date().toISOString();
      quest.error = error.message || String(error);
      saveQuestRecord(quest);
    } finally {
      activeQuest = null;
      activeProcess = null;
    }
  }

  async function drainPending() {
    if (draining) {
      return;
    }

    draining = true;
    try {
      while (!isWorkerBusy()) {
        const nextId = shiftPendingId();
        if (!nextId) {
          break;
        }

        const quest = getQuest(nextId);
        if (!quest || quest.status !== 'queued') {
          continue;
        }

        await executeQuest(quest);
      }
    } finally {
      draining = false;
    }
  }

  async function runQuestAndDrain(quest) {
    await executeQuest(quest);
    await drainPending();
  }

  function hasCompletedDayAnalysis(userId, date) {
    if (!userId || !date) {
      return false;
    }

    try {
      const analysis = readUserAnalysis(userId);
      const day = (analysis.days || []).find((item) => item.date === date);
      if (!day) {
        return false;
      }
      if (day.daySummary) {
        return true;
      }
      const conversations = day.conversations || [];
      if (conversations.length === 0) {
        return false;
      }
      return conversations.every((conversation) => conversation.analysis || conversation.error);
    } catch {
      return false;
    }
  }

  function findDuplicateQuest(dedupeKey) {
    if (activeQuest && activeQuest.dedupeKey === dedupeKey) {
      if (['queued', 'running'].includes(activeQuest.status)) {
        return activeQuest;
      }
    }

    for (const questId of readPendingIds()) {
      const quest = getQuest(questId);
      if (quest && quest.dedupeKey === dedupeKey && ['queued', 'running'].includes(quest.status)) {
        return quest;
      }
    }

    return null;
  }

  function recoverInterruptedQuests() {
    const quests = readIndex();
    for (const quest of quests) {
      if (quest.status === 'running') {
        quest.status = 'failed';
        quest.error = quest.error || 'Interrupted by server restart';
        quest.completedAt = new Date().toISOString();
        saveQuestRecord(quest);
      }
    }
  }

  function enqueueQuest(payload) {
    const type = payload?.type;
    if (!QUEST_TYPES.has(type)) {
      throw new Error('Quest type must be export, analyze, or full');
    }

    const questDate =
      typeof payload?.date === 'string' && payload.date.trim() ? payload.date.trim() : null;

    const userId =
      typeof payload?.user === 'string' && payload.user.trim()
        ? normalizeUserId(payload.user.trim())
        : null;

    if (payload?.user && !userId) {
      throw new Error('Invalid user id');
    }

    if (
      payload?.skipIfAnalyzed === true &&
      questDate &&
      userId &&
      hasCompletedDayAnalysis(userId, questDate)
    ) {
      return {
        skipped: true,
        reason: 'already_analyzed',
        date: questDate,
        user: userId,
      };
    }

    const dedupeKey = makeDedupeKey(userId, questDate, type);
    const duplicate = findDuplicateQuest(dedupeKey);
    if (duplicate) {
      return duplicate;
    }

    const source =
      payload?.source === 'nightly' || payload?.source === 'manual' ? payload.source : 'manual';

    const quest = {
      id: randomUUID(),
      type,
      status: 'queued',
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      model: payload?.model || process.env.CHAT_ANALYSIS_MODEL || 'openai/gpt-4o-mini',
      timezone: payload?.timezone || process.env.TZ || 'Australia/Sydney',
      date: questDate,
      user: userId,
      source,
      dedupeKey,
      steps:
        type === 'export'
          ? [{ name: 'export', status: 'queued' }]
          : [
              { name: 'export', status: 'queued' },
              { name: 'analyze', status: 'queued' },
            ],
      outputs: null,
      logs: '',
      error: null,
    };

    saveQuestRecord(quest);

    if (isWorkerBusy() || draining) {
      appendPendingId(quest.id);
      return quest;
    }

    void runQuestAndDrain(quest);
    return quest;
  }

  function createQuest(payload) {
    return enqueueQuest(payload);
  }

  function listPending(userId) {
    const safeUserId = normalizeUserId(userId);
    const pending = [];
    for (const questId of readPendingIds()) {
      const quest = getQuest(questId);
      if (!quest || quest.status !== 'queued') {
        continue;
      }
      if (safeUserId && quest.user !== safeUserId) {
        continue;
      }
      pending.push(quest);
    }
    return pending;
  }

  function startPendingWorker() {
    recoverInterruptedQuests();
    void drainPending();
  }

  function getQuest(id) {
    const filePath = path.join(questsDir, `${id}.json`);
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    return readIndex().find((quest) => quest.id === id) || null;
  }

  function listQuests(userId) {
    const quests = readIndex();
    const safeUserId = normalizeUserId(userId);
    if (!safeUserId) {
      return quests;
    }
    return quests.filter((quest) => quest.user === safeUserId);
  }

  function getActiveQuest(userId) {
    const safeUserId = normalizeUserId(userId);
    if (activeQuest) {
      if (!safeUserId || activeQuest.user === safeUserId) {
        return activeQuest;
      }
      return null;
    }
    return (
      readIndex().find((quest) => {
        if (quest.status !== 'running' && quest.status !== 'queued') {
          return false;
        }
        return !safeUserId || quest.user === safeUserId;
      }) || null
    );
  }

  function cancelActiveQuest() {
    if (!activeProcess && !activeQuest) {
      return false;
    }

    if (activeProcess) {
      activeProcess.kill('SIGTERM');
    }

    if (activeQuest) {
      activeQuest.status = 'failed';
      activeQuest.error = 'Quest cancelled';
      activeQuest.completedAt = new Date().toISOString();
      saveQuestRecord(activeQuest);
    }

    // Keep activeQuest set until executeQuest finally clears it, so the
    // worker stays "busy" and enqueueQuest appends to pending instead of
    // starting a second concurrent run.
    if (!activeProcess) {
      activeQuest = null;
      void drainPending();
    }

    return true;
  }

  function emptyExportPayload() {
    return {
      exportedAt: null,
      timezone: process.env.TZ || 'Australia/Sydney',
      stats: { days: 0, conversations: 0, messages: 0 },
      days: [],
    };
  }

  function emptyAnalysisPayload() {
    return {
      analyzedAt: null,
      model: null,
      stats: {
        conversationSegments: 0,
        analyzedSegments: 0,
        failedSegments: 0,
        daySummaries: 0,
      },
      feelingStats: null,
      days: [],
    };
  }

  function filterExportByUser(payload, userId) {
    const days = [];
    let conversations = 0;
    let messages = 0;

    for (const day of payload.days || []) {
      const filtered = (day.conversations || []).filter(
        (conversation) => conversation.user === userId,
      );
      if (filtered.length === 0) {
        continue;
      }

      const messageCount = filtered.reduce(
        (total, conversation) => total + (conversation.messages?.length || 0),
        0,
      );
      conversations += filtered.length;
      messages += messageCount;
      days.push({
        ...day,
        conversations: filtered,
        conversationCount: filtered.length,
        messageCount,
      });
    }

    return {
      ...payload,
      stats: {
        days: days.length,
        conversations,
        messages,
      },
      days,
    };
  }

  function filterAnalysisByUser(payload, userId, allowedConversationIds) {
    const allowed =
      allowedConversationIds instanceof Set
        ? allowedConversationIds
        : new Set(allowedConversationIds || []);

    const days = [];

    for (const day of payload.days || []) {
      const filtered = (day.conversations || []).filter((conversation) => {
        if (conversation.user === userId) {
          return true;
        }
        return allowed.has(conversation.conversationId);
      });
      if (filtered.length === 0) {
        continue;
      }

      days.push({
        ...day,
        conversations: filtered,
        conversationCount: filtered.length,
        daySummary: null,
        daySummaryError: null,
        daySummaryUsage: null,
        feelingStats: null,
      });
    }

    const output = {
      ...payload,
      days,
      metaSummary: payload.metaSummary
        ? {
            ...payload.metaSummary,
            summary: null,
          }
        : null,
    };
    recomputeAnalysisAggregates(output);
    return output;
  }

  function writeUserJson(filePath, payload) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }

  function collectUserConversationIds(exportPayload) {
    const ids = new Set();
    for (const day of exportPayload.days || []) {
      for (const conversation of day.conversations || []) {
        if (conversation.conversationId) {
          ids.add(conversation.conversationId);
        }
      }
    }
    return ids;
  }

  function readOrMigrateUserFile(userId, kind) {
    const safeUserId = normalizeUserId(userId);
    if (!safeUserId) {
      return kind === 'export' ? emptyExportPayload() : emptyAnalysisPayload();
    }

    const userPath = kind === 'export' ? userExportPath(safeUserId) : userAnalysisPath(safeUserId);
    if (fs.existsSync(userPath)) {
      return JSON.parse(fs.readFileSync(userPath, 'utf8'));
    }

    const sharedName = kind === 'export' ? 'chats-by-day.json' : 'chat-analysis.json';
    const sharedPath = path.join(analysisDir, sharedName);
    if (!fs.existsSync(sharedPath)) {
      return kind === 'export' ? emptyExportPayload() : emptyAnalysisPayload();
    }

    const shared = JSON.parse(fs.readFileSync(sharedPath, 'utf8'));
    let filtered;
    if (kind === 'export') {
      filtered = filterExportByUser(shared, safeUserId);
    } else {
      const userExport = readOrMigrateUserFile(safeUserId, 'export');
      filtered = filterAnalysisByUser(
        shared,
        safeUserId,
        collectUserConversationIds(userExport),
      );
    }

    if ((filtered.days || []).length > 0) {
      writeUserJson(userPath, filtered);
    }

    return filtered;
  }

  function readUserExport(userId) {
    return readOrMigrateUserFile(userId, 'export');
  }

  function readUserAnalysis(userId) {
    return readOrMigrateUserFile(userId, 'analysis');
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

  function recomputeAnalysisAggregates(output) {
    let analyzedSegments = 0;
    let failedSegments = 0;
    let daySummaries = 0;
    let conversationSegments = 0;
    const allFeelings = [];

    for (const day of output.days || []) {
      const dayFeelings = [];
      for (const conversation of day.conversations || []) {
        conversationSegments += 1;
        if (conversation.analysis) {
          analyzedSegments += 1;
        }
        if (conversation.error) {
          failedSegments += 1;
        }
        if (typeof conversation.analysis?.feeling === 'number') {
          dayFeelings.push(conversation.analysis.feeling);
        }
      }
      day.feelingStats = computeFeelingStats(dayFeelings);
      allFeelings.push(...dayFeelings);
      if (day.daySummary) {
        daySummaries += 1;
      }
    }

    output.stats = {
      ...(output.stats || {}),
      conversationSegments,
      analyzedSegments,
      failedSegments,
      daySummaries,
    };
    output.feelingStats = computeFeelingStats(allFeelings);
  }

  function clearDayAnalysis(date, userId) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Invalid date. Use YYYY-MM-DD.');
    }

    if (activeQuest && ['queued', 'running'].includes(activeQuest.status)) {
      throw new Error('Cannot clear a day while a quest is running.');
    }

    const analysisPath = userAnalysisPath(userId);
    if (!fs.existsSync(analysisPath)) {
      throw new Error('chat-analysis.json not found. Run analyze first.');
    }

    const output = JSON.parse(fs.readFileSync(analysisPath, 'utf8'));
    const day = (output.days || []).find((item) => item.date === date);
    if (!day) {
      throw new Error(`Day ${date} not found in analysis.`);
    }

    let clearedConversations = 0;
    for (const conversation of day.conversations || []) {
      if (conversation.analysis || conversation.error || conversation.usage) {
        clearedConversations += 1;
      }
      conversation.analysis = null;
      conversation.error = null;
      conversation.usage = null;
    }

    day.daySummary = null;
    day.daySummaryError = null;
    day.daySummaryUsage = null;
    day.feelingStats = null;

    if (output.metaSummary) {
      output.metaSummary.summary = null;
      output.metaSummary.error = null;
      output.metaSummary.usageDetails = null;
      output.metaSummary.updatedAt = new Date().toISOString();
    }

    recomputeAnalysisAggregates(output);
    output.analyzedAt = new Date().toISOString();
    fs.writeFileSync(analysisPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

    return {
      date,
      clearedConversations,
      conversationCount: (day.conversations || []).length,
      stats: output.stats,
      feelingStats: output.feelingStats,
    };
  }

  startPendingWorker();

  return {
    createQuest,
    enqueueQuest,
    getQuest,
    listQuests,
    listPending,
    getActiveQuest,
    cancelActiveQuest,
    clearDayAnalysis,
    hasCompletedDayAnalysis,
    userExportPath,
    userAnalysisPath,
    normalizeUserId,
    readUserExport,
    readUserAnalysis,
    startPendingWorker,
  };
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function sendJson(response, statusCode, payload) {
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(`${JSON.stringify(payload)}\n`);
}

function createAnalyticsQuestMiddleware(repoRoot) {
  require('dotenv').config({ path: path.join(repoRoot, '.env') });
  const service = getAnalyticsQuestService(repoRoot);

  return async function analyticsQuestMiddleware(request, response, next) {
    if (!request.url?.startsWith('/api/quests')) {
      next();
      return;
    }

    const url = new URL(request.url, 'http://localhost');

    try {
      if (url.pathname === '/api/quests' && request.method === 'GET') {
        sendJson(response, 200, {
          active: service.getActiveQuest(),
          pending: service.listPending(),
          quests: service.listQuests(),
        });
        return;
      }

      if (url.pathname === '/api/quests' && request.method === 'POST') {
        const payload = await readJsonBody(request);
        const quest = service.createQuest(payload);
        sendJson(response, 202, quest);
        return;
      }

      if (url.pathname === '/api/quests/active' && request.method === 'GET') {
        sendJson(response, 200, service.getActiveQuest());
        return;
      }

      if (url.pathname === '/api/quests/active/cancel' && request.method === 'POST') {
        sendJson(response, 200, { cancelled: service.cancelActiveQuest() });
        return;
      }

      if (url.pathname === '/api/quests/clear-day' && request.method === 'POST') {
        const payload = await readJsonBody(request);
        const result = service.clearDayAnalysis(payload.date, payload.user);
        sendJson(response, 200, result);
        return;
      }

      const match = url.pathname.match(/^\/api\/quests\/([^/]+)$/);
      if (match && request.method === 'GET') {
        const quest = service.getQuest(match[1]);
        if (!quest) {
          sendJson(response, 404, { error: 'Quest not found' });
          return;
        }
        sendJson(response, 200, quest);
        return;
      }

      sendJson(response, 404, { error: 'Not found' });
    } catch (error) {
      sendJson(response, 500, { error: error.message || String(error) });
    }
  };
}

module.exports = {
  createAnalyticsQuestService,
  getAnalyticsQuestService,
  createAnalyticsQuestMiddleware,
};
