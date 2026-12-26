import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handle from '../plugins/plex/isolated.ts';

test('manifest limits account calls and keeps server zones independent', () => {
  const pkg = JSON.parse(readFileSync('plugins/plex/plugin.json','utf8'));
  assert.equal(pkg.main,'isolated.ts');
  assert.equal(pkg.permissions.required.length,1);
  assert.equal(pkg.permissions.required[0].rules[0].origin,'https://plex.tv');
  assert.deepEqual(pkg.permissions.optional.map((o: any) => o.grants[0].type),['network.connect','network.local']);
});
test('only servers are ranked, preferring owned servers, direct connections and local TLS', () => {
  const sample = {kind:'server',secure:true,local:true,owned:true,relay:false};
  assert.deepEqual(handle({}, {action:'rank',resources:[
    {...sample,kind:'client'}, {...sample,owned:false}, {...sample,relay:true}, {...sample,secure:false},
    {...sample,local:false}, sample,
  ]}),[5,4,3,2,1]);
});
test('account identity keeps the existing UUID and optional server name', () => {
  assert.deepEqual(handle({}, {action:'account',user:{uuid:'id',email:'user@example.test'},serverName:'Lab'}),
    {id:'id',label:'user@example.test · Lab',avatarUrl:undefined});
});
