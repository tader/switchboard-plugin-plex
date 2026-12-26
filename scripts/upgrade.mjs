// Exercise the previous release, database migration and the new Deno sign-ins offline.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const core=resolve(process.env.SWITCHBOARD_CORE);
const load=name=>import(pathToFileURL(join(core,'server',name+'.ts')).href);
const root=mkdtempSync(join(tmpdir(),'pairing-test-'));
process.env.SWITCHBOARD_DATA_DIR=root;
const db=await load('db');
const {run,one,initDb}=db;
const {initKey,encrypt,decrypt}=await load('crypto');
const {connectionStamp,protectSettings}=await load('plugins/upgrade-settings');
const {approve,saveDecision,isolatedPackage}=await load('plugins/sandbox/approval');
const {isolatedInstance}=await load('plugins/sandbox/instance');
const {inspectHost}=await load('plugins/migrate-host');
const {pairingService}=await load('plugins/sandbox/pairing');
const {connectionBindings}=await load('plugins/sandbox/local');

const id='plex',repo='tader/switchboard-plugin-plex',path='plugins/plex';
const from='79f5ec4ae9bf0e6883cd50a75b90d969fc3c569e',to='b'.repeat(40);
const account='https://plex.tv',server='https://media.example.org';
const accountToken='synthetic-account',serverToken='synthetic-server';
let issued;
function reply(input,method,headers) {
  const url=new URL(input);
  const h=new Headers(headers);
  const token=h.get('x-plex-token'),client=h.get('x-plex-client-identifier');
  assert.equal(h.get('x-plex-product'),'Switchboard');
  if(url.origin===server) {
    assert.equal(url.pathname,'/identity');
    assert.equal(token,serverToken);
    return Response.json({});
  }
  assert.equal(url.origin,account);
  if(url.pathname==='/api/v2/pins') {
    issued=client;
    assert.equal(method,'POST');
    assert.equal(token,null);
    return Response.json({code:'ABC1',id:5,expiresIn:900});
  }
  if(url.pathname==='/api/v2/pins/5') {
    assert.equal(client,issued);
    assert.equal(token,null);
    return Response.json({authToken:accountToken});
  }
  assert.equal(token,accountToken);
  if(url.pathname==='/api/v2/user') return Response.json({uuid:'abc',username:'Example',authToken:accountToken});
  assert.equal(url.pathname,'/api/v2/resources');
  assert.equal(url.searchParams.get('includeHttps'),'1');
  return Response.json([{name:'Example',provides:'server',owned:true,accessToken:serverToken,
    connections:[{uri:server,local:false,protocol:'https'}]}]);
}
async function login(auth,method,mode) {
  const args={config:{...(mode?{mode}:{}),...(method==='token'?{token:accountToken}:{})},state:'test-pairing',callbackUrl:'https://example.test/return'};
  const step=await auth.connect(args);
  if(step.redirect) {
    const url=new URL(step.redirect);
    assert.equal(url.origin+url.pathname,'https://app.plex.tv/auth');
    const params=new URLSearchParams(url.hash.slice(2));
    assert.equal(params.get('clientID'),issued);
    assert.equal(params.get('code'),'ABC1');
    assert.equal(new URL(params.get('forwardUrl')).searchParams.get('state'),args.state);
    return auth.callback({...args,pending:step.pending,params:{state:args.state}});
  }
  if(step.device) {
    assert.equal(step.device.userCode,'ABC1');
    assert.equal(step.device.verificationUri,'https://plex.tv/link');
    return auth.poll({...args,pending:step.pending});
  }
  return step;
}
try {
  initKey();initDb();
  run("INSERT INTO users(id,username,created_at) VALUES('u','sample',1)");
  const get=cid=>one('SELECT * FROM connections WHERE id=?',cid);
  const old=join(root,'previous');
  mkdirSync(old);
  for(const file of ['index.ts','plugin.json']) writeFileSync(join(old,file),execFileSync('git',['show',from+':'+path+'/'+file]));
  const legacy=(await import(pathToFileURL(join(old,'index.ts')).href)).default({dataDir:old}).services[0];
  const clientId=readFileSync(join(old,'client-id'),'utf8');
  const before=JSON.parse(readFileSync(join(old,'plugin.json')));
  const dir=join(root,'plugins',id);
  cpSync(path,dir,{recursive:true});
  const manifest=JSON.parse(readFileSync(join(path,'plugin.json')));
  const source={type:'github',repo,path,commit:to};
  const pkg=isolatedPackage(dir,manifest,source);
  saveDecision(id,approve(pkg,'admin',[],[server]));
  const rows=[];
  for(const auth of legacy.authMethods) {
    globalThis.fetch=async (url,options)=>reply(url,options.method??'GET',options.headers);
    const result=await login(auth,auth.id);
    assert.equal(result.config.serverUrl,server);
    assert.equal(result.credentials.serverToken,serverToken);
    run(`INSERT INTO connections(id,user_id,service_id,method_id,name,account_id,account_label,config_enc,credentials_enc,created_at,updated_at)
      VALUES(?,'u',?,?,?,?,?,?,?,1,1)`,auth.id,id,auth.id,auth.id,result.account.id,result.account.label,encrypt(result.config),encrypt(result.credentials));
    rows.push(get(auth.id));
  }
  globalThis.fetch=()=>{throw new Error('Unexpected request')};
  const retired=protectSettings({manifest:before,source:{...source,commit:from}},{manifest,source},null,rows.map(connectionStamp));
  run('INSERT INTO plugins(id,source,settings_enc) VALUES(?,?,?)',id,JSON.stringify(source),retired);
  const instance=await isolatedInstance({id,manifest,source,dir,enabled:true,origin:'installed',services:[],logs:[],status:'active'});
  const live=instance.services[0];
  const {service}=pairingService(id,manifest.name,isolatedPackage(dir,manifest,source),new AbortController().signal,
    async (grants,url,_signal,verb,_body,_cookies,_values,_stream,_upload,_check,headers)=>{
      assert.deepEqual(grants,[{type:'network.connect'}]);
      return reply(url,verb,headers);
    });
  for(const row of rows) {
    const method=row.method_id;
    const pairing={digest:pkg.digest,method,mode:'approved',target:server,clientId};
    const pin={id,repo,path,from,to,permissions:manifest.permissions,pairing};
    for(const change of [{target:'https://example.invalid'},{digest:'0'.repeat(64)},{mode:'local'}])
      await assert.rejects(inspectHost({...pin,pairing:{...pairing,...change}},row.id));
    const review=await inspectHost(pin,row.id);
    assert.doesNotMatch(JSON.stringify(review),/synthetic-account|synthetic-server/);
    db.db.exec('BEGIN IMMEDIATE');
    try {
      await inspectHost(pin,row.id,review.review);
      db.db.exec('COMMIT');
    } catch(error) {db.db.exec('ROLLBACK');throw error;}
    await assert.rejects(inspectHost(pin,row.id));
    const current=get(row.id);
    for(const field of ['id','account_id','credentials_enc','binding_revision','user_id']) assert.equal(current[field],row[field]);
    const conn={id:row.id,serviceId:row.service_id,methodId:current.method_id,credentials:decrypt(current.credentials_enc),config:decrypt(current.config_enc)};
    assert.ok(connectionBindings.get(live)(conn));
    assert.equal(live.baseUrl(conn),server);
    const auth=service.authMethods.find(m=>m.id===current.method_id);
    const fresh=await login(auth,method,'approved');
    assert.equal(fresh.account.id,row.account_id);
    assert.deepEqual(fresh.credentials,conn.credentials);
    assert.equal(fresh.config.serverUrl,server);
    const request=url=>({url:new URL(url),method:'GET',headers:new Headers()});
    for(const [target,key] of [[server,serverToken],[account,accountToken]]) {
      const req=request(target+'/test');
      await auth.authorize(req,conn,{});
      assert.equal(req.headers.get('x-plex-token'),key);
      assert.equal(req.headers.get('x-plex-client-identifier'),clientId);
    }
    await assert.rejects(async()=>auth.authorize(request('https://another.invalid/'),conn,{}));
    await assert.rejects(async()=>auth.authorize(request('https://another.plex.tv/'),conn,{}));
  }
  await instance.dispose();
  console.log('Verified browser, code and token upgrades with retained client identifier and separate account and server tokens.');
} finally {db.db?.close();rmSync(root,{recursive:true,force:true,maxRetries:5});}
