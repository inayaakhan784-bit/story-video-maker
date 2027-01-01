// Core pipeline: story text -> scenes -> drawn-by-code scene.js -> MP4.
// AI (Gemini) is used when GEMINI_API_KEY is set; otherwise a local keyword
// parser (same logic as the browser app) produces the scenes.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { buildSceneJs } = require('./makeScene');

const MALE_NAMES = ['aarav','rahul','rohan','arjun','krishna','kabir','vihaan','aditya','ayaan','vivaan','aryan','ishaan','dev','aman','raj','suraj','vikram','karan','manoj','sandeep','amit','anil','vijay','ajay','sanjay','deepak','rakesh','mohan','sohan','gopal','hari','ram','shyam','bheem','chotu','golu','appu','pappu','tinku','munna','bachu','chintu','raju','bunty','gappu','sunny','rocky','monty','vicky','sonu','monu','bablu','guddu','lucky','papa','pita','father','राहुल','रोहन','आरव','अर्जुन','कृष्ण','कबीर','विहान','आदित्य','आयान','विवान','आर्यन','ईशान','देव','अमन','राज','सूरज','विक्रम','करण','मनोज','संदीप','अमित','अनिल','विजय','अजय','संजय','दीपक','राकेश','मोहन','सोहन','गोपाल','हरी','राम','श्याम','भीम','छोटू','गोलू','चिंटू','राजू','बंटी','गप्पू','सन्नी','रॉकी','सोनू','मोनू','बबलू','गुड्डू','लकी','पिता','पापा','भाई'];
const FEMALE_NAMES = ['meera','priya','ananya','diya','ishita','kavya','myra','aadhya','sara','riya','tanvi','neha','pooja','simran','anika','shreya','isha','muskan','khushi','payal','kajal','preeti','sunita','kavita','rekha','deepa','nisha','ritu','geeta','seeta','radha','lakshmi','durga','parvati','kamla','shanti','munni','gudiya','chinnu','rani','seema','guddi','meenu','reena','naina','pihu','kiara','siya','aisha','fatima','zoya','noor','maa','mummy','mata','ma','mom','mother','मीरा','प्रिया','अनन्या','दिया','इशिता','काव्या','मायरा','आराध्या','सारा','रिया','तन्वी','नेहा','पूजा','सिमरन','अनिका','श्रेया','ईशा','मुस्कान','खुशी','पायल','काजल','प्रीति','सुनीता','कविता','रेखा','दीपा','निशा','रितु','गीता','सीता','राधा','लक्ष्मी','दुर्गा','कमला','शांति','मुन्नी','गुड़िया','रानी','सीमा','गुड्डी','मीनू','रीना','नैना','पिहू','सिया','आयशा','फातिमा','ज़ोया','नूर','माँ','मां','माता','मम्मी','बहन'];
const ELDER_NAMES = ['dada','dadi','nana','nani','babaji','dadaji','dadima','nanaji','buzurg','tau','tauji','chacha','chachi','mausi','bua','mama','mami','दादा','दादी','नाना','नानी','बाबाजी','दादाजी','दादीमा','बुज़ुर्ग','ताऊ','चाचा','चाची','मौसी','बुआ','मामा','मामी'];
const ANIMAL_WORDS = {sher:'🦁',sinh:'🦁',bagh:'🐯',khargosh:'🐰',billi:'🐱',kutta:'🐶',kutiya:'🐶',haathi:'🐘',bandar:'🐵',kaua:'🐦',kauwa:'🐦',mor:'🦚',gadha:'🐴',ghoda:'🐴',bakri:'🐐',murga:'🐓',machhli:'🐟',saanp:'🐍',chuha:'🐁',tota:'🦜',ullu:'🦉',puppy:'🐶',dog:'🐶',cat:'🐱',lion:'🦁',elephant:'🐘',monkey:'🐵',rabbit:'🐰',bird:'🐦',horse:'🐴',cow:'🐄',hen:'🐓',fish:'🐟',snake:'🐍',mouse:'🐁',parrot:'🦜',owl:'🦉',peacock:'🦚','शेर':'🦁','बाघ':'🐯','खरगोश':'🐰','बिल्ली':'🐱','कुत्ता':'🐶','कुत्ते':'🐶','पिल्ला':'🐶','पिल्ले':'🐶','पिल्लों':'🐶','हाथी':'🐘','बंदर':'🐵','कौआ':'🐦','मोर':'🦚','घोड़ा':'🐴','बकरी':'🐐','मुर्गा':'🐓','मछली':'🐟','सांप':'🐍','चूहा':'🐁','तोता':'🦜','उल्लू':'🦉'};
const NAME_STOP = ['the','school','india','happy','new','year','gaon','poora','phir','ek','aur','wo','woh','dono','has','pada','sab','unka','unki','uski','uska','apna','apni','bhi','tha','thi','hain','hai','kabhi'];
const BG_KEYS = ['rain','night','school','hospital','market','podcast','office','bedroom','goldenbeach','beach','mountain','city','jungle','village','home','park'];
const EMOTIONS = ['happy','sad','fear','love','surprised','angry','none'];

function tokenList(text){ return (String(text).toLowerCase().match(/[\p{L}\p{M}]+/gu) || []); }
function capName(tok){ return tok.charAt(0).toUpperCase() + tok.slice(1); }

function buildRoster(text){
  const toks = tokenList(text), roster = [], seen = {};
  function addChar(name, kind, label){
    const key = String(name).toLowerCase();
    if (seen[key] || roster.length >= 4) return;
    seen[key] = 1;
    roster.push({name: label || name, key, kind, phase: roster.length * 1.3, emoji: ANIMAL_WORDS[key] || ''});
  }
  toks.forEach(tok => {
    if (tok === 'teacher' || tok === 'टीचर' || tok === 'masterji') addChar(tok, 'elder', 'Teacher');
    else if (ELDER_NAMES.indexOf(tok) >= 0) addChar(tok, 'elder', capName(tok) + (tok.indexOf('dada') === 0 || tok.indexOf('dadi') === 0 ? ' ji' : ''));
    else if (FEMALE_NAMES.indexOf(tok) >= 0) addChar(tok, 'girl', capName(tok));
    else if (MALE_NAMES.indexOf(tok) >= 0) addChar(tok, 'boy', capName(tok));
  });
  (text.match(/\b[A-Z][a-z]{2,}\b/g) || []).forEach(cap => {
    const low = cap.toLowerCase();
    if (NAME_STOP.indexOf(low) >= 0 || seen[low]) return;
    if (MALE_NAMES.indexOf(low) >= 0 || FEMALE_NAMES.indexOf(low) >= 0) return;
    addChar(low, roster.length % 2 ? 'girl' : 'boy', cap);
  });
  toks.forEach(tok => {
    if (ANIMAL_WORDS[tok]){
      const canon = tok.indexOf('पिल्ल') === 0 ? 'पिल्ला' : tok;
      addChar(canon, 'animal', canon);
    }
  });
  if (roster.length === 0){ addChar('aarav', 'boy', 'Aarav'); addChar('meera', 'girl', 'Meera'); }
  const ageM = text.match(/(\d+)\s*साल/);
  if (ageM){
    const age = parseInt(ageM[1], 10);
    if (age <= 14) for (const c of roster) if (c.kind === 'boy'){ c.hScale = 0.78; break; }
  }
  return roster;
}
function findCharIn(str, roster){
  if (!str) return null;
  const toks = tokenList(str); let best = null, bestIdx = -1;
  roster.forEach(ch => { const ix = toks.indexOf(ch.key); if (ix > bestIdx){ bestIdx = ix; best = ch; } });
  return best;
}
function detectBg(text){
  const t = ' ' + text.toLowerCase() + ' ';
  const has = ws => ws.some(w => t.indexOf(w) >= 0);
  if (has(['बारिश','barish','baarish','rain','barsaat'])) return 'rain';
  if (has(['रात','raat','night','चाँद','चांद','chaand','taare','सितारे'])) return 'night';
  if (has(['स्कूल','school','class','कक्षा','teacher','टीचर','पढ़ाई','padhai'])) return 'school';
  if (has(['अस्पताल','hospital','doctor','डॉक्टर','बीमार','dawai','दवाई'])) return 'hospital';
  if (has(['बाज़ार','बाजार','market','दुकान','dukaan','haat'])) return 'market';
  if (has(['podcast','माइक','mic','studio','recording','रिकॉर्डिंग'])) return 'podcast';
  if (has(['office','daftar','दफ्तर','computer','कंप्यूटर'])) return 'office';
  if (has(['palang','bedroom','बिस्तर','bed room'])) return 'bedroom';
  if (has(['golden beach','sunehra','sunset','सूर्यास्त','सुनेहरा'])) return 'goldenbeach';
  if (has(['समुंदर','समुद्र','samandar','beach','samudra','नदी','nadi','river','kinara','किनारा'])) return 'beach';
  if (has(['sheher','शहर','city','metro','mela','मेला','mandir','मंदिर','masjid','मस्जिद'])) return 'city';
  if (has(['pahad','पहाड़','mountain','valley','घाटी'])) return 'mountain';
  if (has(['जंगल','jangal','jungle','वन','ped','पेड़','forest'])) return 'jungle';
  if (has(['गाँव','गांव','gaon','village','khet','खेत','fasal'])) return 'village';
  if (has(['घर','ghar','home','कमरा','kamra','rasoi','kitchen','aangan','आँगन','आंगन'])) return 'home';
  return 'park';
}
function detectEmotion(text){
  const t = text.toLowerCase();
  const toks = tokenList(text);
  const hasTok = list => list.some(w => toks.indexOf(w) >= 0);
  if (/(dar nahi|daro mat|डर नहीं|दरो मत)/.test(t)) return 'happy';
  if (hasTok(['गुस्सा','गुस्से','नाराज़','नाराज','क्रोध','gussa','angry','krodh'])) return 'angry';
  if (hasTok(['डर','डरा','डरी','डरे','भयभीत','सहमा','dar','dara','bhay'])) return 'fear';
  if (hasTok(['प्यार','प्रेम','मोहब्बत','pyar','pyaar','love','mohabbat'])) return 'love';
  if (hasTok(['रोया','रोई','रोते','रोना','उदास','दुखी','दुख','आंसू','आँसू','गरीब','गरीबी','udaas','dukh','rona','aansu','gareeb'])) return 'sad';
  if (hasTok(['हैरान','चकित','अचंभित','hairan','ashcharya','wow','surprised'])) return 'surprised';
  if (hasTok(['खुश','खुशी','मुस्कुराया','मुस्कुराकर','मुस्कुराई','हंस','हँस','हंसा','हँसा','झूम','आनंद','प्रसन्न','khush','khushi','happy','muskura','jhoom','dost','दोस्त'])) return 'happy';
  return 'none';
}
function parseStoryLocal(text){
  const roster = buildRoster(text);
  const rawParts = text.replace(/\r/g, '\n').match(/[^.!?।\n]+[.!?।]*["”']?/g) || [];
  let sentences = rawParts.map(s => s.trim()).filter(s => s.length > 1);
  if (!sentences.length) sentences = [text.trim() || 'Ek chhoti si kahani'];
  let lastBg = 'park';
  return sentences.map(sent => {
    let disp = sent, speaker = null;
    const qm = sent.match(/["“‘]([^”"’]+)["”’]/);
    if (qm){
      disp = qm[1].trim();
      const before = sent.slice(0, sent.indexOf(qm[0]));
      const after = sent.slice(sent.indexOf(qm[0]) + qm[0].length);
      speaker = findCharIn(after, roster) || findCharIn(before, roster);
    } else {
      const cm = sent.match(/^([\p{L}\p{M}]+)\s*[:：]\s*(.+)$/u);
      if (cm){
        const c = findCharIn(cm[1], roster);
        if (c && c.key === cm[1].toLowerCase()){ speaker = c; disp = cm[2].trim(); }
      } else {
        for (const ch of roster){
          const re = new RegExp(ch.key + '\\s+(ने\\s+)?(कहा|बोला|बोली|बोले|पूछा|पूछी|kaha|bola|boli|kahaa|bolaa|poochha)', 'i');
          if (re.test(sent)){
            speaker = ch;
            disp = sent.replace(re, '').replace(/^\s*[,:।.!?]+/, '').trim();
            if (disp.length < 2) disp = sent;
            break;
          }
        }
      }
    }
    if (/^सीख\s*[:：]/.test(sent)){ disp = sent.replace(/^सीख\s*[:：]\s*/, ''); speaker = null; }
    else if (/वीडियो का अंत/.test(sent)){
      const ep = sent.split(/[:：]/);
      if (ep.length > 1) disp = ep.slice(1).join(':').trim();
      speaker = null;
    }
    const sentToks = tokenList(sent);
    let present = roster.filter(ch => {
      if (sentToks.indexOf(ch.key) >= 0) return true;
      if (ch.kind === 'animal') return sentToks.some(t => t.indexOf(ch.key.slice(0, 5)) === 0);
      return false;
    });
    if (speaker && present.indexOf(speaker) < 0) present.unshift(speaker);
    const pronouns = ['वह','वो','उसने','उस','उसे','उसका','उसकी','उनका','उनकी','दोनों','wah','woh','usne','usko','use','dono'];
    const hasPron = pronouns.some(p => sentToks.indexOf(p) >= 0);
    const firstHuman = roster.filter(c => c.kind !== 'animal')[0] || null;
    if (hasPron && firstHuman && present.indexOf(firstHuman) < 0) present.unshift(firstHuman);
    if (speaker && present.length === 1){
      let companion = null;
      if (speaker !== firstHuman) companion = firstHuman;
      else roster.forEach(c => { if (!companion && c !== speaker && c.kind !== 'animal') companion = c; });
      if (companion) present.push(companion);
    }
    if (!present.length){
      const animCh = roster.filter(c => c.kind === 'animal')[0];
      present = (animCh && firstHuman) ? [firstHuman, animCh] : roster.slice(0, 2);
    }
    let bgHere = detectBg(sent);
    if (bgHere === 'park' && lastBg !== 'park') bgHere = lastBg; else lastBg = bgHere;
    return {text: disp, speaker, present: present.slice(0, 3), bg: bgHere, emotion: detectEmotion(sent)};
  }).filter(s => s.text && s.text.length > 1);
}

async function parseWithGemini(story){
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const prompt = [
    'Split the following story or song lyrics into short video scenes.',
    'Return ONLY JSON: {"scenes":[{"text":"spoken line for this scene","speakerName":string|null,"speakerKind":"boy"|"girl"|"elder"|"animal"|null,"bg":"village"|"school"|"home"|"jungle"|"beach"|"goldenbeach"|"night"|"rain"|"hospital"|"market"|"office"|"podcast"|"bedroom"|"mountain"|"city"|"park","emotion":"happy"|"sad"|"fear"|"love"|"surprised"|"angry"|"none","present":[{"name":string,"kind":"boy"|"girl"|"elder"|"animal"}]}]}.',
    'Keep narration in the same language as the input. 6-12 scenes maximum. Dialogue goes in text; speaker is who speaks it.',
    'Story/lyrics:\n' + story.slice(0, 6000),
  ].join('\n');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  let res;
  try {
    res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + key, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: ctrl.signal,
      body: JSON.stringify({contents: [{parts: [{text: prompt}]}], generationConfig: {responseMimeType: 'application/json', temperature: 0.4}}),
    });
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new Error('gemini http ' + res.status);
  const data = await res.json();
  const txt = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
    ? data.candidates[0].content.parts.map(p => p.text || '').join('') : '';
  const parsed = JSON.parse(txt);
  const raw = Array.isArray(parsed.scenes) ? parsed.scenes : [];
  const scenes = raw.slice(0, 14).map(sc => {
    const kinds = ['boy','girl','elder','animal'];
    const cleanChar = (c, fallbackKind) => {
      if (!c) return null;
      const nm = String(c.name || '').slice(0, 40).trim();
      if (!nm) return null;
      const kind = kinds.indexOf(c.kind) >= 0 ? c.kind : (fallbackKind || 'boy');
      return {name: nm, key: nm.toLowerCase(), kind, phase: 0, emoji: ANIMAL_WORDS[nm.toLowerCase()] || ''};
    };
    let present = (Array.isArray(sc.present) ? sc.present.map(c => cleanChar(c)).filter(Boolean) : []);
    let speaker = cleanChar({name: sc.speakerName, kind: sc.speakerKind});
    if (speaker && !present.some(p => p.name.toLowerCase() === speaker.name.toLowerCase())) present.unshift(speaker);
    if (!present.length) present = speaker ? [speaker] : [{name: 'Aarav', key: 'aarav', kind: 'boy', phase: 0, emoji: ''}];
    present.forEach((c, i) => { c.phase = i * 1.3; });
    if (speaker) speaker = present.filter(p => p.name.toLowerCase() === speaker.name.toLowerCase())[0] || speaker;
    return {
      text: String(sc.text || '').slice(0, 400).trim(),
      speaker: speaker || null,
      present: present.slice(0, 3),
      bg: BG_KEYS.indexOf(sc.bg) >= 0 ? sc.bg : 'park',
      emotion: EMOTIONS.indexOf(sc.emotion) >= 0 ? sc.emotion : 'none',
    };
  }).filter(s => s.text.length > 1);
  if (!scenes.length) throw new Error('gemini empty scenes');
  return scenes;
}

function runCmd(cmd, args, opts){
  opts = opts || {};
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {cwd: opts.cwd, env: process.env, timeout: opts.timeout || 120000});
    let out = '';
    child.stdout.on('data', d => { out += d.toString(); if (out.length > 20000) out = out.slice(-20000); });
    child.stderr.on('data', d => { out += d.toString(); if (out.length > 20000) out = out.slice(-20000); });
    child.on('error', err => reject(new Error(cmd + ' start failed: ' + err.message)));
    child.on('close', code => {
      if (code === 0) resolve(out);
      else reject(new Error(cmd + ' exited ' + code + ': ' + out.slice(-1500)));
    });
  });
}

async function tryTtsMix(scenes, durEach, workDir){
  const voiceFor = (kind) => {
    if (kind === 'boy' || kind === 'elder') return {voice: 'hi-IN-MadhurNeural', rate: kind === 'elder' ? '-12%' : '0%', pitch: '+0Hz'};
    if (kind === 'animal') return {voice: 'hi-IN-SwaraNeural', rate: '+5%', pitch: '+18Hz'};
    return {voice: 'hi-IN-SwaraNeural', rate: '0%', pitch: '+0Hz'};
  };
  const files = [];
  for (let i = 0; i < scenes.length; i++){
    const sc = scenes[i];
    const out = path.join(workDir, 'voice' + i + '.mp3');
    const v = voiceFor(sc.speaker ? sc.speaker.kind : 'narrator');
    try {
      await runCmd('edge-tts', ['--voice', v.voice, '--rate=' + v.rate, '--pitch=' + v.pitch, '--text', sc.text.slice(0, 300), '--file', out], {timeout: 30000});
      if (fs.existsSync(out) && fs.statSync(out).size > 1000) files.push({i, out});
    } catch (e) { /* next scene / silent fallback */ }
  }
  if (!files.length) return null;
  const totalDur = scenes.length * durEach;
  const inputs = [];
  files.forEach(f => { inputs.push('-i', f.out); });
  const parts = [], labels = [];
  files.forEach((f, k) => {
    const ms = Math.round((f.i * durEach + 0.15) * 1000);
    parts.push('[' + k + ':a]adelay=' + ms + '|' + ms + ',apad=whole_dur=' + totalDur + '[v' + k + ']');
    labels.push('[v' + k + ']');
  });
  parts.push(labels.join('') + 'amix=inputs=' + files.length + ':duration=longest:normalize=0[out]');
  const mix = path.join(workDir, 'mix.wav');
  await runCmd('ffmpeg', ['-y', ...inputs, '-filter_complex', parts.join(';'), '-map', '[out]', '-ar', '44100', mix], {timeout: 120000});
  return mix;
}

async function processStoryToVideo(story, workDir, opts){
  opts = opts || {};
  const onP = opts.onProgress || function(){};
  workDir = path.resolve(workDir);
  fs.mkdirSync(workDir, {recursive: true});
  // drawn-by-code external-scene marker: scene.js yahan se engine serve karega
  try { fs.writeFileSync(path.join(workDir, 'drawn-by-code.json'), '{}'); } catch (e) {}
  onP(10, 'ai');
  let scenes = null, usedAI = false;
  try {
    scenes = await parseWithGemini(story);
    usedAI = true;
  } catch (e) {
    scenes = parseStoryLocal(story);
  }
  if (!scenes || !scenes.length) throw new Error('no scenes from story');
  const durEach = Math.max(2, Math.min(5, 30 / scenes.length));
  const totalDur = +(scenes.length * durEach).toFixed(2);
  onP(30, 'scene');
  const scenePath = path.join(workDir, 'scene.js');
  fs.writeFileSync(scenePath, buildSceneJs(scenes, totalDur));
  await runCmd(process.execPath, ['--check', scenePath], {timeout: 30000});

  onP(45, 'voice');
  let mixPath = null;
  if (!opts.mock){
    try { mixPath = await tryTtsMix(scenes, durEach, workDir); } catch (e) { mixPath = null; }
  }

  onP(60, 'render');
  const videoPath = path.join(workDir, 'video.mp4');
  const dbcDir = opts.dbcDir || process.env.DRAWN_BY_CODE_DIR || '';
  const mock = opts.mock || process.env.MOCK_RENDER === '1' || !dbcDir || !fs.existsSync(path.join(dbcDir, 'engine', 'render.mjs'));
  if (mock){
    await runCmd('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=blue:s=540x960:d=2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', videoPath], {timeout: 60000});
  } else {
    const args = [path.join(dbcDir, 'engine', 'render.mjs'), scenePath, '--size', '720'];
    if (mixPath) args.push('--audio', mixPath);
    await runCmd(process.execPath, args, {cwd: dbcDir, timeout: 600000});
    const rendered = path.join(workDir, 'out', path.basename(workDir) + '.mp4');
    if (!fs.existsSync(rendered)) throw new Error('render output not found: ' + rendered);
    fs.copyFileSync(rendered, videoPath);
  }
  onP(100, 'done');
  return {scenes, totalDur, videoPath, usedAI, ttsUsed: !!mixPath};
}

module.exports = {parseStoryLocal, parseWithGemini, processStoryToVideo, buildSceneJs};
