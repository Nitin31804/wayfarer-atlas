import cluster from 'node:cluster';
import os from 'node:os';

if (cluster.isPrimary) {
  const numCPUs = Math.min(os.cpus().length, 8);
  console.log(`Wayfarer Cluster Primary ${process.pid} spawning ${numCPUs} workers...`);
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }
  cluster.on('exit', (worker) => {
    console.warn(`Worker ${worker.process.pid} exited — restarting...`);
    cluster.fork();
  });
} else {
  await import('./index.mjs');
}
