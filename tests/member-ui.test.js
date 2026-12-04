import test from 'node:test';
import assert from 'node:assert/strict';
import {gameInviteText,parseGameInvite,sendGameInvite,loadMemberDirectory} from '../public/member-ui.js';
test('only exact supported game invitation messages are interactive',()=>{
 const id='1234567890abcdef12345678';
 assert.deepEqual(parseGameInvite(gameInviteText('chess',id)),{kind:'chess',id});
 assert.equal(parseGameInvite('hello '+gameInviteText('chess',id)),null);
 assert.equal(parseGameInvite('Chroma game invite: stack '+id),null);
 assert.throws(()=>gameInviteText('quad','invalid'));
});
test('invites are sent through private threads, not public chat',async()=>{
 const calls=[],api=async(path,data)=>{calls.push({path,data});return {thread:'thread'};};
 await sendGameInvite(api,'friend',{kind:'quad',id:'1234567890abcdef12345678'});
 assert.equal(calls.length,1);
 assert.equal(calls[0].path,'/api/connections/game-invite');
 assert.deepEqual(calls[0].data,{username:'friend',kind:'quad',roomId:'1234567890abcdef12345678'});
});
test('member directory deduplicates and marks failed requests partial',async()=>{
 const result=await loadMemberDirectory(async path=>{if(path.endsWith('=z'))throw Error('failed');return {members:path.endsWith('=a')?['Alice','alice']:[]};});
 assert.deepEqual(result.names,['alice']);assert.equal(result.partial,true);
});
