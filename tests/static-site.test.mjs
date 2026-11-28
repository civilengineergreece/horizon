import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

test('all root scripts and inline HTML scripts parse; local assets and anchors exist',()=>{
  for(const file of readdirSync('.')){
    if(file.endsWith('.js'))new vm.Script(readFileSync(file,'utf8'),{filename:file});
    if(!file.endsWith('.html'))continue;
    const html=readFileSync(file,'utf8');
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]).filter(id=>!id.includes('${'));
    // Template strings can reuse IDs in mutually exclusive render branches.
    const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    const staticIds=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(staticIds).size,staticIds.length,`${file}: duplicate static ID`);
    for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
      if(!/\bsrc=/.test(match[1])&&match[2].trim())new vm.Script(match[2],{filename:file});
    }
    for(const [,url] of markup.matchAll(/(?:src|href)="([^"]+)"/g)){
      if(/^(https?:|data:|mailto:|tel:)/.test(url))continue;
      if(url.startsWith('#')){assert.ok(ids.includes(url.slice(1)),`${file}: broken anchor ${url}`);continue;}
      assert.ok(!url.startsWith('/'),`${file}: asset must support GitHub Pages subpath`);
      assert.ok(existsSync(join('.',url.split(/[?#]/)[0])),`${file}: missing ${url}`);
    }
  }
  for(const [,src] of readFileSync('live-config.js','utf8').matchAll(/(?:loadScript\(|s\.src=)'([^']+\.js)[^']*'/g))assert.ok(existsSync(src),`Missing enhancement ${src}`);
});
