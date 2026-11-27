import { createRuntime } from './runtime.mjs';
const runtime = await createRuntime({ port: 8787 });
console.log('ChickMart available at ' + (await runtime.ready).origin);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => void runtime.dispose().then(() => process.exit(0)));
