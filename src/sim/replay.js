// Scrapline — replay recording + playback.
// A replay is the seed plus the exact command stream, so playback reproduces
// the match tick-for-tick. During playback the recorder pauses; the UI shows
// REPLAY so live sim and recorded playback are never confused.
window.SCRAP = window.SCRAP || {};

SCRAP.Replay = (() => {
  function recorder(seed) {
    return { v: 1, seed: seed >>> 0, commands: [] };
  }

  // Called once per applied command.
  function record(rec, tick, team, cmd) {
    rec.commands.push([tick, team, cmd]);
  }

  function serialize(rec) {
    return JSON.stringify(rec);
  }

  function deserialize(json) {
    const r = JSON.parse(json);
    if (!r || r.v !== 1 || typeof r.seed !== 'number' || !Array.isArray(r.commands))
      throw new Error('Not a scrapline replay');
    return r;
  }

  // Index commands by tick for playback.
  function index(rec) {
    const byTick = new Map();
    for (const [tick, team, cmd] of rec.commands) {
      if (!byTick.has(tick)) byTick.set(tick, []);
      byTick.get(tick).push({ team, cmd });
    }
    return byTick;
  }

  return { recorder, record, serialize, deserialize, index };
})();
