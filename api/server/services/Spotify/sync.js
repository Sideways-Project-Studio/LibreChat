const { startSpotifySyncScheduler } = require('@librechat/api');
const db = require('~/models');

let scheduler;

function initializeSpotifySync() {
  if (scheduler) {
    return scheduler;
  }

  scheduler = startSpotifySyncScheduler({
    findToken: db.findToken,
    createToken: db.createToken,
    updateToken: db.updateToken,
    deleteTokens: db.deleteTokens,
    listSpotifySyncUsers: db.listSpotifySyncUsers,
    upsertSpotifyListens: db.upsertSpotifyListens,
    createSpotifySyncLog: db.createSpotifySyncLog,
    getSpotifyVibes: db.getSpotifyVibes,
    upsertSpotifyVibe: db.upsertSpotifyVibe,
  });
  return scheduler;
}

module.exports = {
  initializeSpotifySync,
};
