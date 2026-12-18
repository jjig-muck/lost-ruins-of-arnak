import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const VMOD_URL = 'https://obj.vassalengine.org/images/f/f0/Lost_Ruins_of_Arnak_1.0.vmod';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'assets');
const SCRATCH_ENTRIES =
  'C:\\Users\\DW-PC\\.gemini\\antigravity\\brain\\de8f20e9-f7c4-40d9-a332-99d52ea4f63a\\scratch\\arnak-inspect\\entries.json';

function mapEntryToTarget(entryName) {
  if (!entryName.startsWith('images/')) return null;
  const f = entryName.slice('images/'.length);

  // 보드
  if (f === 'Main Board Bird Temple 2.jpg') return 'boards/bird-temple.jpg';
  if (f === 'Main Board Snake Temple 2.jpg') return 'boards/snake-temple.jpg';
  if (f === 'Player Board (Blue).jpg') return 'boards/player-blue.jpg';
  if (f === 'Player Board (Red).jpg') return 'boards/player-red.jpg';
  if (f === 'Player Board (Green).jpg') return 'boards/player-green.jpg';
  if (f === 'Player Board (Yellow).jpg') return 'boards/player-yellow.jpg';
  if (f === 'Player Board Back.jpg') return 'boards/player-back.jpg';

  // 카드
  if (f === 'Card Back.jpg') return 'cards/back.jpg';
  if (f === 'Fear Card.jpg') return 'cards/fear.jpg';
  let m;
  if ((m = f.match(/^Basic (Blue|Red|Green|Yellow) \((\d+)\)\.jpg$/))) {
    return `cards/basic-${m[1].toLowerCase()}-${m[2]}.jpg`;
  }
  if ((m = f.match(/^Item \((\d+)\)\.jpg$/))) {
    return `cards/item-${m[1]}.jpg`;
  }
  if ((m = f.match(/^Artifact \((\d+)\)\.jpg$/))) {
    return `cards/artifact-${m[1]}.jpg`;
  }

  // 수호자 (.png 투명 배경 우선)
  if ((m = f.match(/^Guardian \((\d+)\)\.png$/))) {
    return `guardians/guardian-${m[1]}.png`;
  }
  if (f === 'Guardian Back.png') return 'guardians/back.png';

  // 조수 (앞=실버, Back=골드)
  if ((m = f.match(/^Assistant \((\d+)\)\.jpg$/))) {
    return `assistants/assistant-${m[1]}.jpg`;
  }
  if ((m = f.match(/^Assistant \((\d+)\) Back\.jpg$/))) {
    return `assistants/assistant-${m[1]}-gold.jpg`;
  }

  // 발굴지
  if ((m = f.match(/^Site L6 \((\d+)\)\.png$/))) {
    return `sites/site-l6-${m[1]}.png`;
  }
  if (f === 'Site L6 Back.png') return 'sites/site-l6-back.png';
  if ((m = f.match(/^Site L10 \((\d+)\)\.png$/))) {
    return `sites/site-l10-${m[1]}.png`;
  }
  if (f === 'Site L10 Back.png') return 'sites/site-l10-back.png';

  // 우상 · 연구 토큰 · 사원 점수 타일 · 봉쇄 타일
  if ((m = f.match(/^Idol \((\d+)\)\.png$/))) return `tokens/idol-${m[1]}.png`;
  if (f === 'Idol Token Back.png') return 'tokens/idol-back.png';
  if ((m = f.match(/^Research Token \((\d+)\)\.jpg$/))) return `tokens/research-${m[1]}.jpg`;
  if ((m = f.match(/^Temple (\d+) Points \((\d+)\)\.png$/))) return `tokens/temple-${m[1]}-${m[2]}.png`;
  if ((m = f.match(/^Blocking Tile \((\d+)\)\.png$/))) return `tokens/blocking-${m[1]}.png`;
  if (f === 'Blocking Tile Back.png') return 'tokens/blocking-back.png';

  // 자원 · 워커 · 돋보기 · 노트북
  const directTokens = {
    'Coin Token.png': 'tokens/coin.png',
    'Compass Token.png': 'tokens/compass.png',
    'Tablet Token.png': 'tokens/tablet.png',
    'Arrowhead.png': 'tokens/arrowhead.png',
    'Jewel .png': 'tokens/jewel.png',
    'Moon Staff.png': 'tokens/moon-staff.png',
    'Fear Token.png': 'tokens/fear-token.png',
    'Blue Worker.png': 'tokens/worker-blue.png',
    'Red Worker.png': 'tokens/worker-red.png',
    'Green Worker.png': 'tokens/worker-green.png',
    'Yellow Worker.png': 'tokens/worker-yellow.png',
    'Rival Worker.png': 'tokens/worker-rival.png',
    'Blue magnifying glass.png': 'tokens/glass-blue.png',
    'Red magnifying glass.png': 'tokens/glass-red.png',
    'Green magnifying glass.png': 'tokens/glass-green.png',
    'Yellow magnifying glass.png': 'tokens/glass-yellow.png',
    'Blue Notebook.jpg': 'tokens/book-blue.jpg',
    'Red Notebook.jpg': 'tokens/book-red.jpg',
    'Green Notebook.jpg': 'tokens/book-green.jpg',
    'Yellow Notebook.png': 'tokens/book-yellow.png',
  };
  if (directTokens[f]) return directTokens[f];

  // 솔로 라이벌 타일
  if ((m = f.match(/^Solo \((\d+)\)\.jpg$/))) return `solo/solo-${m[1]}.jpg`;
  if ((m = f.match(/^Solo \((\d+)\) (Red|Purple|Base|Back)\.jpg$/))) {
    return `solo/solo-${m[1]}-${m[2].toLowerCase()}.jpg`;
  }
  if ((m = f.match(/^Rival Objective \((\d+)\)\.jpg$/))) return `solo/obj-${m[1]}.jpg`;
  if (f === 'Rival Objective Back.jpg') return 'solo/obj-back.jpg';
  if (f === 'Rival Icon.png') return 'solo/rival-icon.png';

  return null;
}

async function fetchCentralDirectory() {
  if (fs.existsSync(SCRATCH_ENTRIES)) {
    return JSON.parse(fs.readFileSync(SCRATCH_ENTRIES, 'utf8'));
  }
  const head = await fetch(VMOD_URL, { method: 'HEAD' });
  const total = Number(head.headers.get('content-length'));
  const tailSize = 131072;
  const res = await fetch(VMOD_URL, {
    headers: { Range: `bytes=${total - tailSize}-${total - 1}` },
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const eocdOff = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const cdOffset = buf.readUInt32LE(eocdOff + 16);
  let p = cdOffset - (total - tailSize);
  const out = [];
  while (p < eocdOff && buf.readUInt32LE(p) === 0x02014b50) {
    const compMethod = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const uncompSize = buf.readUInt32LE(p + 24);
    const nLen = buf.readUInt16LE(p + 28);
    const eLen = buf.readUInt16LE(p + 30);
    const cLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nLen);
    out.push({ name, compMethod, compSize, uncompSize, localOff });
    p += 46 + nLen + eLen + cLen;
  }
  return out;
}

async function downloadEntry(ent, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const end = ent.localOff + ent.compSize + 512;
      const res = await fetch(VMOD_URL, {
        headers: { Range: `bytes=${ent.localOff}-${end}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const nLen = buf.readUInt16LE(26);
      const eLen = buf.readUInt16LE(28);
      const start = 30 + nLen + eLen;
      const compData = buf.subarray(start, start + ent.compSize);
      const data = ent.compMethod === 0 ? compData : zlib.inflateRawSync(compData);
      fs.writeFileSync(outPath, data);
      return;
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

const entries = await fetchCentralDirectory();
const tasks = [];
for (const ent of entries) {
  const rel = mapEntryToTarget(ent.name);
  if (!rel) continue;
  const outPath = path.join(OUT_DIR, rel);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size === ent.uncompSize) continue;
  tasks.push({ ent, outPath, rel });
}

console.log(`추출 대상 에셋: ${tasks.length}개`);
let done = 0;
let idx = 0;
const CONCURRENCY = 12;

async function worker() {
  while (idx < tasks.length) {
    const cur = tasks[idx++];
    await downloadEntry(cur.ent, cur.outPath);
    done += 1;
    if (done % 25 === 0 || done === tasks.length) {
      console.log(`진행: ${done}/${tasks.length}`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log('에셋 추출 완료!');
