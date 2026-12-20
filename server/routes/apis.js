const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { Api, Log } = require('../models');
const { check, safeUrl } = require('../services/checker');
const { getInsights, summarize } = require('../services/ai');

router.use((req, res, next) => {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    req.userId = jwt.verify(token, process.env.JWT_SECRET).id;
    next();
  } catch { res.status(401).json({ error: 'Please log in again' }); }
});

const owned = (req) => Api.findOne({ _id: req.params.id, user: req.userId });

async function withStats(api) {
  const logs = await Log.find({ api: api._id }).sort({ at: -1 }).limit(100);
  const s = summarize(logs);
  return { ...api.toObject(), stats: { ...s, lastStatus: logs[0]?.ok ?? null, lastMs: logs[0]?.ms ?? null } };
}

router.get('/', async (req, res) => {
  const apis = await Api.find({ user: req.userId }).sort({ createdAt: -1 });
  res.json(await Promise.all(apis.map(withStats)));
});

router.post('/', async (req, res) => {
  try {
    const { name, url, method, intervalMin } = req.body;
    if (!name || !url) return res.status(400).json({ error: 'Name and URL are required' });
    if ((await Api.countDocuments({ user: req.userId })) >= 20)
      return res.status(400).json({ error: 'Limit of 20 APIs per account' });
    await safeUrl(url);
    const api = await Api.create({ user: req.userId, name, url, method, intervalMin });
    await check(api);
    res.json(await withStats(api));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  const api = await owned(req);
  if (!api) return res.sendStatus(404);
  await Log.deleteMany({ api: api._id });
  await api.deleteOne();
  res.json({ ok: true });
});

router.post('/:id/check', async (req, res) => {
  const api = await owned(req);
  if (!api) return res.sendStatus(404);
  await check(api);
  res.json(await withStats(api));
});

router.get('/:id/logs', async (req, res) => {
  const api = await owned(req);
  if (!api) return res.sendStatus(404);
  const logs = await Log.find({ api: api._id }).sort({ at: -1 }).limit(60);
  res.json(logs.reverse());
});

router.post('/:id/insights', async (req, res) => {
  const api = await owned(req);
  if (!api) return res.sendStatus(404);
  const logs = await Log.find({ api: api._id }).sort({ at: -1 }).limit(100);
  res.json(await getInsights(api, logs));
});

module.exports = router;
