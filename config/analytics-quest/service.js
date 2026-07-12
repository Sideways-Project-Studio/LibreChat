const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { randomUUID } = require('crypto');

const QUEST_TYPES = new Set(['export', 'analyze', 'full']);

function createAnalyticsQuestService(repoRoot) {
  const analysisDir = path.join(repoRoot, 'analysis');
  const questsDir = path.join(analysisDir, 'quests');
  const indexFile = path.join(questsDir, 'index.json');
  const exportScript = path.join(repoRoot, 'config', 'export-chats-by-day.js');
  const analyzeScript = path.join(repoRoot, 'config', 'analyze-chats-by-day.js');

  let activeQuest = null;
  let activeProcess = null;

  function ensureDirs() {
    fs.mkdirSync(questsDir, { recursive: true });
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
      if (quest.type === 'export' || (quest.type === 'full' && !quest.date)) {
        const exportArgs = ['--markdown'];
        if (quest.timezone) {
          exportArgs.push('--timezone', quest.timezone);
        }
        if (quest.type === 'export' && quest.date) {
          exportArgs.push('--from', quest.date, '--to', quest.date);
        }
        await runStep(quest, 'export', exportScript, exportArgs);
      } else if (quest.type === 'full' && quest.date) {
        const exportStep = quest.steps.find((item) => item.name === 'export');
        if (exportStep) {
          exportStep.status = 'skipped';
          exportStep.completedAt = new Date().toISOString();
          exportStep.durationMs = 0;
          appendLog(quest, `Skipped export — analyzing only ${quest.date}\n`);
          saveQuestRecord(quest);
        }
      }

      if (quest.type === 'analyze' || quest.type === 'full') {
        const analyzeArgs = [];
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
        export: path.join('analysis', 'chats-by-day.json'),
        analysis: path.join('analysis', 'chat-analysis.json'),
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

  function createQuest(payload) {
    if (activeQuest && ['queued', 'running'].includes(activeQuest.status)) {
      throw new Error('A quest is already running');
    }

    const type = payload?.type;
    if (!QUEST_TYPES.has(type)) {
      throw new Error('Quest type must be export, analyze, or full');
    }

    const questDate =
      typeof payload?.date === 'string' && payload.date.trim() ? payload.date.trim() : null;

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
      steps:
        type === 'full'
          ? [
              { name: 'export', status: 'queued' },
              { name: 'analyze', status: 'queued' },
            ]
          : [{ name: type, status: 'queued' }],
      outputs: null,
      logs: '',
      error: null,
    };

    saveQuestRecord(quest);
    void executeQuest(quest);
    return quest;
  }

  function getQuest(id) {
    const filePath = path.join(questsDir, `${id}.json`);
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    return readIndex().find((quest) => quest.id === id) || null;
  }

  function listQuests() {
    return readIndex();
  }

  function getActiveQuest() {
    if (activeQuest) {
      return activeQuest;
    }
    return readIndex().find((quest) => quest.status === 'running' || quest.status === 'queued') || null;
  }

  function cancelActiveQuest() {
    if (!activeProcess) {
      return false;
    }
    activeProcess.kill('SIGTERM');
    if (activeQuest) {
      activeQuest.status = 'failed';
      activeQuest.error = 'Quest cancelled';
      activeQuest.completedAt = new Date().toISOString();
      saveQuestRecord(activeQuest);
      activeQuest = null;
    }
    activeProcess = null;
    return true;
  }

  return {
    createQuest,
    getQuest,
    listQuests,
    getActiveQuest,
    cancelActiveQuest,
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
  const service = createAnalyticsQuestService(repoRoot);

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
  createAnalyticsQuestMiddleware,
};
