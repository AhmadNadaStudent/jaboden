import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function worldEditorPlugin(): Plugin {
  const overridesPath = resolve('src/world-overrides.json');
  const backupDir = resolve('work/editor-backups');
  const sfxOverridesPath = resolve('src/sfx-overrides.json');
  const sfxBackupDir = resolve('work/sfx-backups');
  const sfxCustomDir = resolve('public/sfx-custom');
  const audioRoot = resolve('SFX');
  const replacedAudio = new Set<string>();
  const MAX_BACKUPS = 40;
  let lastAutoBackupAt = 0;
  let lastSfxAutoBackupAt = 0;

  const emptyStore = () => ({ version: 1, updatedAt: '', edits: {}, custom: [] });
  const emptySfxStore = () => ({ version: 1, updatedAt: '', clips: {}, zones: [] });

  function readJsonRaw(file: string, fallback: () => unknown): string {
    if (!existsSync(file)) return JSON.stringify(fallback(), null, 2) + '\n';
    return readFileSync(file, 'utf8');
  }

  function readStoreRaw(): string {
    return readJsonRaw(overridesPath, emptyStore);
  }

  function readSfxStoreRaw(): string {
    return readJsonRaw(sfxOverridesPath, emptySfxStore);
  }

  function atomicWrite(file: string, content: string) {
    const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, file);
  }

  function timestamp() {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function sanitizeLabel(label: string) {
    return label.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  }

  function pruneBackups(dir = backupDir) {
    if (!existsSync(dir)) return;
    const files = readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .map(f => ({ name: f, mtime: statSync(join(dir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const old of files.slice(MAX_BACKUPS)) {
      try { unlinkSync(join(dir, old.name)); } catch {}
    }
  }

  function writeBackup(content: string, prefix = 'auto', label = '', dir = backupDir) {
    mkdirSync(dir, { recursive: true });
    const suffix = label ? '-' + sanitizeLabel(label) : '';
    const file = `${prefix}-${timestamp()}${suffix}.json`;
    atomicWrite(join(dir, file), content);
    pruneBackups(dir);
    return file;
  }

  function listBackups(dir = backupDir, kind: 'world' | 'sfx' = 'world') {
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .map(name => {
        const full = join(dir, name);
        const st = statSync(full);
        let editCount = 0;
        let customCount = 0;
        try {
          const parsed = JSON.parse(readFileSync(full, 'utf8'));
          if (kind === 'sfx') {
            editCount = Object.keys(parsed.clips ?? {}).length;
            customCount = Array.isArray(parsed.zones) ? parsed.zones.length : 0;
          } else {
            editCount = Object.keys(parsed.edits ?? {}).length;
            customCount = (parsed.custom?.length ?? 0) + (parsed.curves?.length ?? 0) + (parsed.prefabs?.length ?? 0) + (parsed.groups?.length ?? 0);
          }
        } catch {}
        return { file: name, mtime: st.mtime.toISOString(), size: st.size, editCount, customCount };
      })
      .sort((a, b) => b.mtime.localeCompare(a.mtime));
  }

  function readBuffer(req: NodeJS.ReadableStream, maxBytes = 20 * 1024 * 1024): Promise<Buffer> {
    return new Promise((res, rej) => {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (chunk: Buffer | string) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += buf.length;
        if (size > maxBytes) { rej(new Error('Payload terlalu besar')); return; }
        chunks.push(buf);
      });
      req.on('end', () => res(Buffer.concat(chunks)));
      req.on('error', rej);
    });
  }

  async function readBody(req: NodeJS.ReadableStream): Promise<string> {
    return (await readBuffer(req)).toString('utf8');
  }

  function validateStore(input: unknown) {
    if (!input || typeof input !== 'object') throw new Error('Format JSON tidak valid');
    const obj = input as Record<string, unknown>;
    const edits = obj.edits && typeof obj.edits === 'object' && !Array.isArray(obj.edits) ? obj.edits : {};
    const custom = Array.isArray(obj.custom) ? obj.custom : [];
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      edits,
      custom,
      groups: Array.isArray(obj.groups) ? obj.groups : [],
      ungrouped: Array.isArray(obj.ungrouped) ? obj.ungrouped : [],
      prefabs: Array.isArray(obj.prefabs) ? obj.prefabs : [],
      curves: Array.isArray(obj.curves) ? obj.curves : [],
    };
  }

  function validateSfxStore(input: unknown) {
    if (!input || typeof input !== 'object') throw new Error('Format SFX JSON tidak valid');
    const obj = input as Record<string, unknown>;
    const clips = obj.clips && typeof obj.clips === 'object' && !Array.isArray(obj.clips) ? obj.clips : {};
    const zones = Array.isArray(obj.zones) ? obj.zones : [];
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      clips,
      zones,
    };
  }

  return {
    name: 'jaboden-world-editor',
    apply: 'serve',
    handleHotUpdate({ file }) {
      // The editor refreshes this buffer itself. Keep the current scene open.
      if (replacedAudio.has(resolve(file))) return [];
      const norm = resolve(file).toLowerCase();
      if (
        norm === overridesPath.toLowerCase() ||
        norm.startsWith(overridesPath.toLowerCase() + '.tmp') ||
        norm === sfxOverridesPath.toLowerCase() ||
        norm.startsWith(sfxOverridesPath.toLowerCase() + '.tmp') ||
        norm.startsWith(sfxCustomDir.toLowerCase())
      ) return [];
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0];
        // Vite's public-file index excludes this unwatched upload directory.
        // Serve new clips immediately, without restarting the dev server.
        if (url?.startsWith('/sfx-custom/') && req.method === 'GET') {
          const name = url.slice('/sfx-custom/'.length);
          const type = name.match(/^[\w-]+\.(wav|mp3|ogg|flac|m4a)$/)?.[1];
          const file = join(sfxCustomDir, name);
          if (!type || !existsSync(file) || realpathSync.native(file) !== file) {
            res.statusCode = 404;
            return res.end();
          }
          res.setHeader('Content-Type', 'audio/' + (type === 'mp3' ? 'mpeg' : type === 'm4a' ? 'mp4' : type));
          res.setHeader('X-Content-Type-Options', 'nosniff');
          return createReadStream(file).on('error', next).pipe(res);
        }
        if (!url?.startsWith('/__editor/')) return next();

        const sendJson = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(body));
        };

        try {
          if (url === '/__editor/overrides' && req.method === 'GET') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(readStoreRaw());
            return;
          }

          if (url === '/__editor/overrides' && req.method === 'POST') {
            const raw = await readBody(req);
            const payload = JSON.parse(raw);
            const store = validateStore(payload.store ?? payload);
            const forceBackup = Boolean(payload.forceBackup);
            const label = typeof payload.label === 'string' ? payload.label : '';
            const nextText = JSON.stringify(store, null, 2) + '\n';
            const prevText = readStoreRaw();

            let backupFile: string | null = null;
            const now = Date.now();
            if (forceBackup) {
              backupFile = writeBackup(nextText, 'manual', label);
              lastAutoBackupAt = now;
            } else if (prevText !== nextText && now - lastAutoBackupAt >= 30_000) {
              backupFile = writeBackup(prevText, 'auto');
              lastAutoBackupAt = now;
            }
            atomicWrite(overridesPath, nextText);
            sendJson(200, { ok: true, updatedAt: store.updatedAt, backupFile });
            return;
          }

          if (url === '/__editor/snapshot' && req.method === 'POST') {
            const raw = await readBody(req);
            const payload = raw ? JSON.parse(raw) : {};
            const store = payload.store ? validateStore(payload.store) : validateStore(JSON.parse(readStoreRaw()));
            const label = typeof payload.label === 'string' ? payload.label : '';
            const text = JSON.stringify(store, null, 2) + '\n';
            atomicWrite(overridesPath, text);
            const backupFile = writeBackup(text, 'snapshot', label);
            sendJson(200, { ok: true, backupFile, updatedAt: store.updatedAt });
            return;
          }

          if (url === '/__editor/backups' && req.method === 'GET') {
            sendJson(200, { ok: true, backups: listBackups() });
            return;
          }

          if (url === '/__editor/restore' && req.method === 'POST') {
            const raw = await readBody(req);
            const payload = JSON.parse(raw);
            const file = basename(String(payload.file ?? ''));
            if (!file.endsWith('.json')) {
              sendJson(400, { ok: false, error: 'Nama file backup tidak valid' });
              return;
            }
            const target = join(backupDir, file);
            if (!existsSync(target)) {
              sendJson(404, { ok: false, error: 'File backup tidak ditemukan' });
              return;
            }
            const safetyFile = writeBackup(readStoreRaw(), 'pre-restore');
            const restored = validateStore(JSON.parse(readFileSync(target, 'utf8')));
            const text = JSON.stringify(restored, null, 2) + '\n';
            atomicWrite(overridesPath, text);
            sendJson(200, { ok: true, store: restored, safetyFile });
            return;
          }

          if (url === '/__editor/sfx' && req.method === 'GET') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(readSfxStoreRaw());
            return;
          }

          if (url === '/__editor/sfx' && req.method === 'POST') {
            const raw = await readBody(req);
            const payload = JSON.parse(raw);
            const store = validateSfxStore(payload.store ?? payload);
            const forceBackup = Boolean(payload.forceBackup);
            const label = typeof payload.label === 'string' ? payload.label : '';
            const nextText = JSON.stringify(store, null, 2) + '\n';
            const prevText = readSfxStoreRaw();

            let backupFile: string | null = null;
            const now = Date.now();
            if (forceBackup) {
              backupFile = writeBackup(nextText, 'manual', label, sfxBackupDir);
              lastSfxAutoBackupAt = now;
            } else if (prevText !== nextText && now - lastSfxAutoBackupAt >= 30_000) {
              backupFile = writeBackup(prevText, 'auto', '', sfxBackupDir);
              lastSfxAutoBackupAt = now;
            }
            atomicWrite(sfxOverridesPath, nextText);
            sendJson(200, { ok: true, updatedAt: store.updatedAt, backupFile });
            return;
          }

          if (url === '/__editor/sfx/backups' && req.method === 'GET') {
            sendJson(200, { ok: true, backups: listBackups(sfxBackupDir, 'sfx') });
            return;
          }

          if (url === '/__editor/sfx/restore' && req.method === 'POST') {
            const raw = await readBody(req);
            const payload = JSON.parse(raw);
            const file = basename(String(payload.file ?? ''));
            if (!file.endsWith('.json')) {
              sendJson(400, { ok: false, error: 'Nama file backup SFX tidak valid' });
              return;
            }
            const target = join(sfxBackupDir, file);
            if (!existsSync(target)) {
              sendJson(404, { ok: false, error: 'File backup SFX tidak ditemukan' });
              return;
            }
            const safetyFile = writeBackup(readSfxStoreRaw(), 'pre-restore', '', sfxBackupDir);
            const restored = validateSfxStore(JSON.parse(readFileSync(target, 'utf8')));
            const text = JSON.stringify(restored, null, 2) + '\n';
            atomicWrite(sfxOverridesPath, text);
            sendJson(200, { ok: true, store: restored, safetyFile });
            return;
          }

          if (url === '/__editor/sfx/replace' && req.method === 'POST') {
            // Direct project writes are only available in the local editor.
            const origin = req.headers.origin;
            if (!origin || !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin) ||
                new URL(origin).host !== req.headers.host ||
                !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) {
              return sendJson(403, { ok: false, error: 'Buka editor melalui localhost untuk menimpa sumber.' });
            }
            const params = new URLSearchParams(req.url?.split('?')[1]);
            const target = params.get('target') ?? '';
            if (!/^\/SFX\/(?:(?:ads|announcer\/jaboden)\/[\w+-]+\.mp3|announcer\/chime-(?:station|terminus)\.mp3|[\w+-]+\.(?:wav|mp3))$/i.test(target)) {
              return sendJson(400, { ok: false, error: 'Sumber klip tidak valid.' });
            }
            const file = join(audioRoot, target.slice(5));
            if (!existsSync(file) || !statSync(file).isFile() || realpathSync.native(file) !== file) {
              return sendJson(404, { ok: false, error: 'File sumber tidak ditemukan.' });
            }
            const data = await readBuffer(req, 15 * 1024 * 1024);
            const wav = data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WAVE';
            const mp3 = data.toString('ascii', 0, 3) === 'ID3' || (data[0] === 255 && (data[1] & 0xe0) === 0xe0);
            if (data.length < 44 || !(/\.wav$/i.test(file) ? wav : mp3)) {
              return sendJson(400, { ok: false, error: 'Format audio harus sama dengan file sumber.' });
            }
            const revision = createHash('sha256').update(data).digest('hex').slice(0, 16);
            const previous = readFileSync(file);
            const dir = join(sfxBackupDir, 'audio');
            mkdirSync(dir, { recursive: true });
            const backup = join(dir, `${timestamp()}-${Date.now()}-${basename(file)}`);
            writeFileSync(backup, previous, { flag: 'wx' });
            const tmp = file + '.tmp.' + process.pid;
            writeFileSync(tmp, data, { flag: 'wx' });
            replacedAudio.add(file);
            try {
              renameSync(tmp, file);
            } finally {
              setTimeout(() => replacedAudio.delete(file), 2000);
              if (existsSync(tmp)) unlinkSync(tmp);
            }
            return sendJson(200, { ok: true, revision, backup: basename(backup) });
          }

          if (url === '/__editor/sfx/upload' && req.method === 'POST') {
            const qs = new URLSearchParams(req.url?.split('?')[1] ?? '');
            const origName = basename(qs.get('name') || 'custom.wav');
            const extMatch = origName.match(/\.(wav|mp3|ogg|flac|m4a)$/i);
            const ext = extMatch ? extMatch[0].toLowerCase() : '.wav';
            const stem = sanitizeLabel(origName.replace(/\.[^.]+$/, '')) || 'sfx';
            const data = await readBuffer(req, 15 * 1024 * 1024);
            if (!data.length) {
              sendJson(400, { ok: false, error: 'File audio kosong' });
              return;
            }
            mkdirSync(sfxCustomDir, { recursive: true });
            const filename = `${stem}-${createHash('sha256').update(data).digest('hex').slice(0, 16)}${ext}`;
            const fullPath = join(sfxCustomDir, filename);
            const tmpPath = fullPath + '.tmp.' + process.pid;
            writeFileSync(tmpPath, data);
            renameSync(tmpPath, fullPath);
            sendJson(200, { ok: true, url: `/sfx-custom/${filename}`, filename, size: data.length });
            return;
          }

          sendJson(404, { ok: false, error: 'Endpoint editor tidak dikenal' });
        } catch (err) {
          sendJson(500, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [worldEditorPlugin(), {
    name:'jaboden-offline',
    apply:'build',
    writeBundle(options){
      const dir=resolve(options.dir!);
      const files:string[]=[];
      function scan(path:string){
        for(const item of readdirSync(path,{withFileTypes:true})){
          const file=join(path,item.name);
          if(item.isDirectory())scan(file);
          else if(item.name!=='sw.js')files.push(relative(dir,file).replaceAll('\\','/'));
        }
      }
      scan(dir);
      const source=readFileSync('scripts/service-worker.js','utf8');
      const hash=createHash('sha256').update(source);
      for(const file of files.sort())hash.update(file).update(readFileSync(join(dir,file)));
      const version=hash.digest('hex').slice(0,16);
      writeFileSync(join(dir,'sw.js'),'const version="'+version+'",files='+JSON.stringify(files)+';\n'+source);
    }
  }],
  optimizeDeps: { entries: ['index.html'] },
  resolve: { dedupe: ['three'] },
  server: {
    allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.io', '.ngrok.app'],
    watch: { ignored: ['**/work/**', '**/src/world-overrides.json*', '**/src/sfx-overrides.json*', '**/public/sfx-custom/**'] },
  },
});
