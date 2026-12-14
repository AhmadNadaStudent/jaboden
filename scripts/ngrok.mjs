import ngrok from '@ngrok/ngrok';
import { build, loadEnv, preview } from 'vite';

const token = loadEnv('production', process.cwd(), 'NGROK_').NGROK_AUTHTOKEN?.trim();
if (!token) {
  console.error('Isi NGROK_AUTHTOKEN di .env.local lalu jalankan ulang npm run ngrok.');
  console.error('https://dashboard.ngrok.com/get-started/your-authtoken');
  process.exit(1);
}

await build();

let session, server;
try {
  session = await new ngrok.SessionBuilder().authtoken(token).connect();
  const listener = await session.httpEndpoint().listen();
  const url = new URL(listener.url());
  server = await preview({
    preview: { host: '127.0.0.1', port: 0, open: false, allowedHosts: [url.hostname] },
  });
  const { port } = server.httpServer.address();
  const forwarding = listener.forward(`127.0.0.1:${port}`);
  console.log(`\nURL publik: ${url.href}\nTekan Ctrl+C untuk menutup tunnel.`);
  await forwarding;
} catch (error) {
  console.error('Tunnel ngrok gagal.', String(error.message ?? error).replaceAll(token, '[disembunyikan]'));
  process.exitCode = 1;
} finally {
  await Promise.all([server?.close(), session?.close()]);
}
