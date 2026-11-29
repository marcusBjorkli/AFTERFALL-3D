'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const net=require('node:net');
const path=require('node:path');
const {spawn}=require('node:child_process');

function findPort(){
  return new Promise((resolve,reject)=>{
    const server=net.createServer();
    server.listen(0,'127.0.0.1',()=>{
      const port=server.address().port;
      server.close(()=>resolve(port));
    });
    server.on('error',reject);
  });
}
function request(port,route,method='GET'){
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port,path:route,method,timeout:3000},res=>{
      const parts=[];
      res.on('data',data=>parts.push(data));
      res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(parts).toString('utf8')}));
    });
    req.on('error',reject);req.on('timeout',()=>req.destroy(new Error('request timeout')));
    req.end();
  });
}
test('Local Windows-safe development server serves .mjs as JavaScript and verifies all dependencies',async()=>{
  const port=await findPort();
  const script=path.resolve(__dirname,'earth-lab-server.cjs');
  const child=spawn(process.execPath,[script,String(port)],{
    cwd:path.resolve(__dirname,'..'),
    stdio:['ignore','pipe','pipe']
  });
  let stderr='';
  child.stderr.on('data',b=>stderr+=b);
  try{
    let health;
    for(let i=0;i<60;i++){
      try{health=await request(port,'/_afterfall/health');break}
      catch{await new Promise(r=>setTimeout(r,60))}
    }
    assert.ok(health,'local server never became ready: '+stderr);
    assert.equal(health.code,200,health.body);
    const info=JSON.parse(health.body);
    assert.equal(info.ready,true);
    assert.deepEqual(info.missing,[]);
    assert.match(info.mjsMime,/^text\/javascript/);
    for(const route of [
      '/cube-sphere/earth-lab/earth-app.mjs',
      '/cube-sphere/earth-lab/earth-model.mjs',
      '/cube-sphere/earth-lab/hydrology-model.mjs',
      '/cube-sphere/planet-scale.mjs'
    ]){
      const head=await request(port,route,'HEAD');
      assert.equal(head.code,200,'missing '+route);
      assert.match(head.headers['content-type'],/^text\/javascript/,'incorrect MIME '+route);
      assert.equal(head.headers['cache-control'],'no-store, max-age=0');
      assert.equal(head.body,'');
      assert.equal(head.headers['x-content-type-options'],'nosniff');
      const body=await request(port,route);
      assert.equal(body.code,200);
      assert.ok(body.body.length>100);
    }
    const index=await request(port,'/cube-sphere/earth-lab/index.html');
    assert.equal(index.code,200);
    assert.match(index.headers['content-type'],/^text\/html/);
    assert.match(index.body,/AFTERFALL/);
    const missing=await request(port,'/cube-sphere/earth-lab/nonexistent.mjs');
    assert.equal(missing.code,404);
    const traversal=await request(port,'/../.git/config');
    assert.notEqual(traversal.code,200);
  }finally{
    child.kill();
  }
});
