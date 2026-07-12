const fs = require('fs');
const path = require('path');
const express = require('express');
const { requireJwtAuth } = require('~/server/middleware');
const {
  createAnalyticsQuestService,
} = require('../../../config/analytics-quest/service');

const router = express.Router();

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const analysisDir = path.join(repoRoot, 'analysis');
const ALLOWED_FILES = new Set(['chat-analysis.json', 'chats-by-day.json']);

const questService = createAnalyticsQuestService(repoRoot);

function sendAnalysisFile(res, filename) {
  if (!ALLOWED_FILES.has(filename)) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  const filePath = path.join(analysisDir, filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({
      error: `${filename} not found. Run export/analyze or upload a file in the Analytics panel.`,
    });
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(fs.readFileSync(filePath, 'utf8'));
}

router.use(requireJwtAuth);

router.get('/chat-analysis', (_req, res) => {
  try {
    sendAnalysisFile(res, 'chat-analysis.json');
  } catch (error) {
    console.error('[analytics] Failed to read chat-analysis.json', error);
    res.status(500).json({ error: 'Failed to read analysis file' });
  }
});

router.get('/chats-by-day', (_req, res) => {
  try {
    sendAnalysisFile(res, 'chats-by-day.json');
  } catch (error) {
    console.error('[analytics] Failed to read chats-by-day.json', error);
    res.status(500).json({ error: 'Failed to read export file' });
  }
});

router.get('/quests', (_req, res) => {
  try {
    res.status(200).json({
      active: questService.getActiveQuest(),
      quests: questService.listQuests(),
    });
  } catch (error) {
    console.error('[analytics] Failed to list quests', error);
    res.status(500).json({ error: error.message || 'Failed to list quests' });
  }
});

router.post('/quests', (req, res) => {
  try {
    const quest = questService.createQuest(req.body || {});
    res.status(202).json(quest);
  } catch (error) {
    console.error('[analytics] Failed to create quest', error);
    res.status(500).json({ error: error.message || 'Failed to create quest' });
  }
});

router.get('/quests/active', (_req, res) => {
  try {
    res.status(200).json(questService.getActiveQuest());
  } catch (error) {
    console.error('[analytics] Failed to get active quest', error);
    res.status(500).json({ error: error.message || 'Failed to get active quest' });
  }
});

router.post('/quests/active/cancel', (_req, res) => {
  try {
    res.status(200).json({ cancelled: questService.cancelActiveQuest() });
  } catch (error) {
    console.error('[analytics] Failed to cancel quest', error);
    res.status(500).json({ error: error.message || 'Failed to cancel quest' });
  }
});

router.post('/quests/clear-day', (req, res) => {
  try {
    const result = questService.clearDayAnalysis(req.body?.date);
    res.status(200).json(result);
  } catch (error) {
    console.error('[analytics] Failed to clear day analysis', error);
    const status = /not found/i.test(error.message || '')
      ? 404
      : /Invalid date|Cannot clear/i.test(error.message || '')
        ? 400
        : 500;
    res.status(status).json({ error: error.message || 'Failed to clear day analysis' });
  }
});

router.get('/quests/:id', (req, res) => {
  try {
    const quest = questService.getQuest(req.params.id);
    if (!quest) {
      res.status(404).json({ error: 'Quest not found' });
      return;
    }
    res.status(200).json(quest);
  } catch (error) {
    console.error('[analytics] Failed to get quest', error);
    res.status(500).json({ error: error.message || 'Failed to get quest' });
  }
});

module.exports = router;
