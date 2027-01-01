// Story -> AI scenes -> drawn-by-code render -> MP4 download.
// Plain Node http server (no dependencies). Run: node server/server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { processStoryToVideo } = require('./core');

const PORT = parseInt(process.env.PORT || '8787', 10);
const OUT_DIR = process.env.OUTPUT_DIR || path.join(__dirname, '..', 'output', 'jobs');
fs.mkdirSync(OUT_DIR, {recursive: true});

const jobs = new Map();
let queue = Promise.resolve();

function sendJson(res, code, obj){
  const body = JSON.stringify(obj);
  res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body)});
  res.end(body);
}
function cors(res){
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function processJob(job){
  job.status = 'working'; job.stage = 'ai'; job.progress = 5;
  try {
    const result = await processStoryToVideo(job.story, path.join(OUT_DIR, job.id), {
      onProgress: (p, stage) => { job.progress = p; job.stage = stage; },
    });
    job.status = 'done'; job.stage = 'done'; job.progress = 100;
    job.videoPath = result.videoPath;
    job.sceneCount = result.scenes.length;
    job.usedAI = result.usedAI;
    job.ttsUsed = result.ttsUsed;
  } catch (e) {
    job.status = 'error'; job.stage = 'error';
    job.error = String(e && e.message || e).slice(0, 600);
  }
}

const server = http.createServer((req, res) => {
  cors(res);
  if (req.method === 'OPTIONS'){ res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health'){
    sendJson(res, 200, {ok: true, hasGemini: !!process.env.GEMINI_API_KEY, mock: process.env.MOCK_RENDER === '1'});
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/jobs'){
    let body = '';
    req.on('data', ch => { body += ch; if (body.length > 300000) req.destroy(); });
    req.on('end', () => {
      let data = {};
      try { data = JSON.parse(body || '{}'); } catch(e){ sendJson(res, 400, {error: 'invalid json'}); return; }
      const story = typeof data.story === 'string' ? data.story.trim() : '';
      if (story.length < 10){ sendJson(res, 400, {error: 'story too short'}); return; }
      const id = crypto.randomUUID().replace(/-/g, '');
      const job = {id, story: story.slice(0, 12000), status: 'queued', stage: 'queued', progress: 0, error: null, createdAt: Date.now()};
      jobs.set(id, job);
      queue = queue.then(() => processJob(job), () => processJob(job));
      sendJson(res, 202, {id, status: job.status});
    });
    return;
  }

  const mStatus = url.pathname.match(/^\/api\/jobs\/([a-z0-9]+)$/);
  if (req.method === 'GET' && mStatus){
    const job = jobs.get(mStatus[1]);
    if (!job){ sendJson(res, 404, {error: 'job not found'}); return; }
    sendJson(res, 200, {
      id: job.id, status: job.status, stage: job.stage, progress: job.progress,
      error: job.error, sceneCount: job.sceneCount || null,
      downloadUrl: job.status === 'done' ? '/api/jobs/' + job.id + '/download' : null,
    });
    return;
  }

  const mDl = url.pathname.match(/^\/api\/jobs\/([a-z0-9]+)\/download$/);
  if (req.method === 'GET' && mDl){
    const job = jobs.get(mDl[1]);
    const file = job && job.videoPath && fs.existsSync(job.videoPath) ? job.videoPath : null;
    if (!file){ sendJson(res, 404, {error: 'video not ready'}); return; }
    const st = fs.statSync(file);
    res.writeHead(200, {'Content-Type': 'video/mp4', 'Content-Length': st.size, 'Content-Disposition': 'attachment; filename="story-video.mp4"'});
    fs.createReadStream(file).pipe(res);
    return;
  }

  if (req.method === 'GET' && url.pathname === '/'){
    sendJson(res, 200, {service: 'Story Video Maker server', health: '/health', jobs: 'POST /api/jobs'});
    return;
  }

  sendJson(res, 404, {error: 'not found'});
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('story-video server on port ' + PORT + ' (gemini=' + (!!process.env.GEMINI_API_KEY) + ', mock=' + (process.env.MOCK_RENDER === '1') + ')');
});
