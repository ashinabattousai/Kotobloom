'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {candidates}=require('../assets/deinflect.js');

test('Japanese candidates carry the required base-form class through compound inflections',()=>{
 for(const [surface,base,rule] of [
  ['食べさせられなかった','食べる','v1'],['申し込ませられなかった','申し込む','v5'],
  ['書かされました','書く','v5'],['読んでいた','読む','v5'],['行って','行く','v5'],
  ['勉強しませんでした','勉強する','vs'],['来なかった','来る','vk'],['早くなかった','早い','adj-i']
 ]){
  assert.ok(candidates(surface,'ja').some(row=>row[0]===base&&row[2]===rule),surface);
 }
});

test('point lookup tries longest source spans before individual tokens',()=>{
 const rows=candidates('気にしなかった。次の文','ja',true);
 assert.ok(rows.some(([term,length,rule])=>term==='気にする'&&length===7&&rule==='vs'));
 assert.ok(rows.every((row,i)=>!i||row[1]<=rows[i-1][1]));
 assert.ok(rows.every(([term])=>!term.includes('次')));
 assert.equal(candidates('これは長い文をさらに続けて調べてみましょう','ja',true)[0][1],18);
});

test('English word forms and normalized exact matches are also available',()=>{
 for(const [surface,base] of [['ＲＵＮＮＩＮＧ','run'],['studied','study'],['went','go'],['children','child'],['taken off','taken off']]){
  assert.ok(candidates(surface,'en').some(row=>row[0]===base),surface);
 }
 assert.deepEqual(candidates('  ','all'),[]);
});
