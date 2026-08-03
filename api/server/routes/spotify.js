const express = require('express');
const { createSpotifyHandlers, setOAuthSession } = require('@librechat/api');
const {
  findToken,
  createToken,
  updateToken,
  deleteTokens,
  upsertSpotifyListens,
  getSpotifyListens,
} = require('~/models');
const { requireJwtAuth } = require('~/server/middleware');

const router = express.Router();
const handlers = createSpotifyHandlers({
  findToken,
  createToken,
  updateToken,
  deleteTokens,
  upsertSpotifyListens,
  getSpotifyListens,
});

router.get('/status', requireJwtAuth, handlers.status);
router.get('/oauth/connect', requireJwtAuth, setOAuthSession, handlers.connect);
router.get('/oauth/callback', handlers.callback);
router.delete('/connection', requireJwtAuth, handlers.disconnect);
router.post('/import', requireJwtAuth, handlers.importListens);
router.get('/listens', requireJwtAuth, handlers.listListens);

module.exports = router;
