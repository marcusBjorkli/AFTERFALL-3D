/* AFTERFALL EarthLab local development server.
 * Avoids Windows/Python MIME defaults that can return octet-stream for .mjs,
 * which browsers reject for ES-module imports.
 *
 * Usage: node scripts/earth-lab-server.cjs [port]
 * Binds ONLY to 127.0.0.1, disables caching, and provides a health endpoint.
 */
'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');

const ROOT=path.resolve(__dirname,'..');
const HOST='127.0.0.1';
const input=process.argv[2]??'8765';
const PORT=Number(input);
if(!Number.isInteger(PORT)||PORT<1024||PORT>65535){
  console.error('Invalid port. Use 1024 through 65535.');
  process.exit(2);
}
const MIME=Object.freeze({
  '.html':'text/html; charset=utf-8',
  '.htm':'text/html; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.cjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.css':'text/css; charset=utf-8',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.svg':'image/svg+xml',
  '.ico':'image/x-icon','.txt':'text/plain; charset=utf-8',
  '.wasm':'application/wasm'
});
const START_PAGE='cube-sphere/earth-lab/index.html';
const REQUIRED=[
  START_PAGE,
  'cube-sphere/earth-lab/earth-app.mjs',
  'cube-sphere/earth-lab/earth-model.mjs',
  'cube-sphere/earth-lab/hydrology-model.mjs',
  'cube-sphere/earth-lab/hydrology-calibration.mjs',
  'cube-sphere/earth-lab/regional-hydrology.mjs',
  'cube-sphere/earth-lab/coupled-hydrology.mjs',
  'cube-sphere/earth-lab/hydrology-inspector.mjs',
  'cube-sphere/earth-lab/hydrology-analysis-map.mjs',
  'cube-sphere/earth-lab/watershed-supercluster.mjs',
  'cube-sphere/earth-lab/planet-climate-biomes.mjs',
  'cube-sphere/earth-lab/polar-seasonal-lighting.mjs',
  'cube-sphere/earth-lab/climate-hydrology-h5.mjs',
  'cube-sphere/earth-lab/watershed-inflow-h51.mjs',
  'cube-sphere/planet-scale.mjs'
];
function send(res,code,body,type='text/plain; charset=utf-8',method='GET'){
  const data=Buffer.from(body,'utf8');
  res.writeHead(code,{'Content-Type':type,'Content-Length':data.byteLength,
    'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff'});
  if(method==='HEAD')res.end();else res.end(data);
}
const server=http.createServer((req,res)=>{
  const method=req.method;
  if(method!=='GET'&&method!=='HEAD'){
    res.writeHead(405,{'Allow':'GET, HEAD','Cache-Control':'no-store'});
    res.end();return;
  }
  let route;
  try{
    route=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  }catch{
    send(res,400,'Invalid URL',undefined,method);return;
  }
  if(route==='/_afterfall/health'){
    const missing=REQUIRED.filter(file=>!fs.existsSync(path.join(ROOT,file)));
    send(res,missing.length?503:200,JSON.stringify({
      name:'AFTERFALL EarthLab local server',ready:missing.length===0,
      root:ROOT,missing,mjsMime:MIME['.mjs'],version:'A.3.9.1.3.4.3.L1.1'
    }), 'application/json; charset=utf-8',method);
    return;
  }
  if(route==='/'||route==='')route='/'+START_PAGE;
  const segments=route.split('/').filter(Boolean);
  if(segments.some(segment=>segment==='.git'||segment==='.env'||segment==='node_modules')){
    send(res,403,'Forbidden local path',undefined,method);return;
  }
  if(route.includes('\\')||route.includes('\0')){
    send(res,400,'Invalid path',undefined,method);return;
  }
  const file=path.resolve(ROOT,'.'+route);
  if(!file.startsWith(ROOT+path.sep)){
    send(res,403,'Path forbidden',undefined,method);return;
  }
  let stat;
  try{stat=fs.statSync(file)}
  catch{send(res,404,'Not found: '+route,undefined,method);return}
  if(!stat.isFile()){send(res,404,'Not a file',undefined,method);return}
  res.writeHead(200,{
    'Content-Type':MIME[path.extname(file).toLowerCase()]||'application/octet-stream',
    'Content-Length':stat.size,'Cache-Control':'no-store, max-age=0',
    'X-Content-Type-Options':'nosniff'
  });
  if(method==='HEAD'){res.end();return}
  const stream=fs.createReadStream(file);
  stream.on('error',error=>{console.error('File stream error:',error);res.destroy(error)});
  stream.pipe(res);
});
server.on('error',error=>{
  if(error.code==='EADDRINUSE')console.error('Port '+PORT+' is already in use. Choose another local port.');
  else console.error(error);
  process.exitCode=1;
});
server.listen(PORT,HOST,()=>{
  console.log('AFTERFALL EarthLab ready at http://'+HOST+':'+PORT+'/'+START_PAGE);
  console.log('Local root:',ROOT);
});
