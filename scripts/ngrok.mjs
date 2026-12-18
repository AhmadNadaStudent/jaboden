import { timingSafeEqual } from 'node:crypto';
import ngrok from '@ngrok/ngrok';
import { build, createServer, loadEnv, preview } from 'vite';

const previewMode = process.argv.includes('--preview');
const env = loadEnv(previewMode ? 'production' : 'development', process.cwd(), 'NGROK_');
const token = env.NGROK_AUTHTOKEN?.trim();
if (!token) {
  console.error('Isi NGROK_AUTHTOKEN di .env.local lalu jalankan ulang npm run ngrok.');
  console.error('https://dashboard.ngrok.com/get-started/your-authtoken');
  process.exit(1);
}

const authUser = (env.NGROK_USER?.trim() || 'admin');
const authPass = env.NGROK_PASS?.trim() || '';

function basicAuthPlugin(user, pass) {
  const expected = Buffer.from(`${user}:${pass}`);
  return {
    name: 'jaboden-ngrok-auth',
    configureServer(srv) {
      srv.middlewares.use((req, res, next) => {
        const header = req.headers.authorization || '';
        if (header.startsWith('Basic ')) {
          const provided = Buffer.from(header.slice(6), 'base64');
          if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
            return next();
          }
        }
        res.statusCode = 401;
        res.setHeader('WWW-Authenticate', 'Basic realm="Jaboden Remote Editor"');
        res.end('Autentikasi diperlukan untuk mengakses editor remote.');
      });
    },
  };
}

if (previewMode) {
  await build();
}

let session, server;
try {
  session = await new ngrok.SessionBuilder().authtoken(token).connect();
  const listener = await session.httpEndpoint().listen();
  const url = new URL(listener.url());

  if (previewMode) {
    server = await preview({
      preview: { host: '127.0.0.1', port: 0, open: false, allowedHosts: [url.hostname] },
    });
  } else {
    server = await createServer({
      plugins: authPass ? [basicAuthPlugin(authUser, authPass)] : [],
      server: {
        host: '127.0.0.1',
        port: 0,
        open: false,
        allowedHosts: [url.hostname, '.ngrok-free.app', '.ngrok-free.dev', '.ngrok.io', '.ngrok.app'],
        hmr: { host: url.hostname, clientPort: 443, protocol: 'wss' },
      },
    });
    await server.listen();
  }

  const { port } = server.httpServer.address();
  const forwarding = listener.forward(`127.0.0.1:${port}`);

  if (previewMode) {
    console.log(`\nURL publik (Pratinjau Produksi): ${url.href}`);
    console.log('Catatan: Mode pratinjau produksi tidak memuat /world. Gunakan "npm run ngrok" untuk remote working.');
  } else {
    console.log(`\nURL publik (Simulator):  ${url.href}`);
    console.log(`URL publik (World):      ${url.origin}/world`);
    console.log(`URL publik (Editor 3D):  ${url.origin}/world?edit=1`);
    console.log(authPass
      ? `Keamanan: Basic Auth aktif (user: ${authUser}).`
      : 'Tip keamanan: Tambahkan NGROK_PASS=sandi_anda di .env.local agar tunnel editor terkunci sandi.');
  }
  console.log('Tekan Ctrl+C untuk menutup tunnel.\n');
  await forwarding;
} catch (error) {
  console.error('Tunnel ngrok gagal.', String(error.message ?? error).replaceAll(token, '[disembunyikan]'));
  process.exitCode = 1;
} finally {
  await Promise.all([server?.close(), session?.close()]);
}
