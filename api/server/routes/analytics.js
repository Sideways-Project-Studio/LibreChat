const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const { requireJwtAuth } = require('~/server/middleware');
const {
  getAnalyticsQuestService,
} = require('../../../config/analytics-quest/service');

const router = express.Router();

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const questService = getAnalyticsQuestService(repoRoot);
const DEFAULT_TIMEZONE = process.env.TZ || 'Australia/Sydney';

function requireUserId(req, res) {
  const userId = req.user?.id ? String(req.user.id) : null;
  if (!userId || !questService.normalizeUserId(userId)) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  return userId;
}

function resolveTimezone(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return DEFAULT_TIMEZONE;
  }
  return value.trim();
}

router.use(requireJwtAuth);

router.get('/chat-analysis', (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    res.status(200).json(questService.readUserAnalysis(userId));
  } catch (error) {
    console.error('[analytics] Failed to read chat-analysis.json', error);
    res.status(500).json({ error: 'Failed to read analysis file' });
  }
});

router.get('/chats-by-day', (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    res.status(200).json(questService.readUserExport(userId));
  } catch (error) {
    console.error('[analytics] Failed to read chats-by-day.json', error);
    res.status(500).json({ error: 'Failed to read export file' });
  }
});

/**
 * Live chat days from Mongo — not the stale export file.
 * Powers the analytics day picker so recent history shows without a manual export.
 */
router.get('/chat-days', async (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    const Message = mongoose.models.Message;
    if (!Message) {
      res.status(503).json({ error: 'Message model is not ready' });
      return;
    }

    const timezone = resolveTimezone(req.query.timezone);
    const days = await Message.aggregate([
      {
        $match: {
          user: userId,
          isTemporary: { $ne: true },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone,
            },
          },
          messageCount: { $sum: 1 },
        },
      },
      {
        $match: {
          _id: { $ne: null },
        },
      },
      {
        $sort: {
          _id: -1,
        },
      },
      {
        $project: {
          _id: 0,
          date: '$_id',
          messageCount: 1,
        },
      },
    ]);

    res.status(200).json({ timezone, days });
  } catch (error) {
    console.error('[analytics] Failed to list chat days', error);
    res.status(500).json({ error: error.message || 'Failed to list chat days' });
  }
});

router.get('/quests', (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    res.status(200).json({
      active: questService.getActiveQuest(userId),
      pending: questService.listPending(userId),
      quests: questService.listQuests(userId),
    });
  } catch (error) {
    console.error('[analytics] Failed to list quests', error);
    res.status(500).json({ error: error.message || 'Failed to list quests' });
  }
});

router.post('/quests', (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    const quest = questService.createQuest({
      ...(req.body || {}),
      user: userId,
      source: 'manual',
      skipIfAnalyzed: false,
    });
    res.status(202).json(quest);
  } catch (error) {
    console.error('[analytics] Failed to create quest', error);
    res.status(500).json({ error: error.message || 'Failed to create quest' });
  }
});

router.get('/quests/active', (req, res) => {
  try {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    res.status(200).json(questService.getActiveQuest(userId));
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
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    const result = questService.clearDayAnalysis(req.body?.date, userId);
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
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }
    const quest = questService.getQuest(req.params.id);
    if (!quest || quest.user !== userId) {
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
module.exports.questService = questService;
module.exports.repoRoot = repoRoot;
