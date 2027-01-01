// CLI entry (used by GitHub Actions): node server/renderCli.js --story-file story.txt --out-dir out
const fs = require('fs');
const path = require('path');
const { processStoryToVideo } = require('./core');

async function main(){
  const args = process.argv.slice(2);
  const opt = {};
  for (let i=0;i<args.length;i++){
    if (args[i] === '--story-file') opt.storyFile = args[++i];
    else if (args[i] === '--out-dir') opt.outDir = args[++i];
    else if (args[i] === '--story') opt.story = args[++i];
  }
  const story = opt.storyFile ? fs.readFileSync(opt.storyFile, 'utf8') : (opt.story || '');
  if (!story.trim()){ console.error('story empty'); process.exit(2); }
  const outDir = opt.outDir || 'out';
  fs.mkdirSync(outDir, {recursive: true});
  const workDir = path.join(outDir, 'job');
  const result = await processStoryToVideo(story, workDir, {
    onProgress: (p, stage) => console.log('progress ' + p + '% ' + stage),
  });
  const finalPath = path.join(outDir, 'story-video.mp4');
  fs.copyFileSync(result.videoPath, finalPath);
  console.log(JSON.stringify({ok: true, video: finalPath, scenes: result.scenes.length, totalDur: result.totalDur, usedAI: result.usedAI, ttsUsed: result.ttsUsed}));
}
main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
