import { preview } from 'astro';

const server = await preview({ server: { host: '127.0.0.1', port: 0 } });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await server.stop();
    process.exit(0);
  });
}
console.log('Site QA ready on ' + server.port);
