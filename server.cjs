// Compatibility with the original launcher. Run npm ci before starting.
import('./server.mjs').then(({startServer})=>startServer()).then(app=>{
  console.log(`Serendipity: http://localhost:${app.port} | Online rooms support 1v1 to 4v4`);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
}).catch(error=>{console.error(error.message);process.exitCode=1;});
