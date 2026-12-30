const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('fs').readFileSync('memory.js','utf8');

function bus() {
    const events = {};
    return {follow(names, fn) {
        for (const n of names.split(',')) (events[n] ||= []).push(fn);
    }, send(n,e) { for(const fn of events[n] || []) fn(e); }};
}
function setup(db={}) {
    const player=bus(), video=bus(), panel=bus(), current={};
    const active={component:'online_mod'};
    const app={Player:{listener:player},PlayerPanel:{listener:panel},
        PlayerVideo:{listener:video, video:()=>current, subsview:v=>current.visible=v},
        Activity:{active:()=>active}, Storage:{
            get:(k,f)=>JSON.parse(db[k]||f), set:(k,v)=>db[k]=JSON.stringify(v)
        }};
    const env={window:{appready:true,Lampa:app},console};
    vm.runInNewContext(code,env);
    vm.runInNewContext(code,env);
    return {current, active, player, video, db,
        open(id,labels,card={id,original_name:'Series'}) {
            player.send('destroy'); player.send('create',{data:{}});
            active.movie=card;
            player.send('start',{});
            current.visible=null;
            current.customSubs=labels.map((label,index)=>({label,index,url:'private-stream'}));
            video.send('subs',{subs:current.customSubs});
        },
        pick(i) {
            current.customSubs.forEach(t=>t.selected=t.index===i);
            panel.send('subsview',{status:i!==-1});
        }};
}
test('first episode unchanged, restart, new season and reordered labels',()=>{
    const f=setup();
    f.open(1398,['English','Українська']);
    assert.equal(f.current.visible,null);
    f.pick(0);
    assert.ok(!JSON.stringify(f.db).includes('private-stream'));
    const g=setup(f.db);
    g.open(1398,['Українська','English']);
    assert.equal(g.current.customSubs[1].mode,'showing');
    g.pick(0);
    g.open(1398,['English','Ukrainian']);
    assert.equal(g.current.customSubs[1].selected,true);
});
test('off overrides Lampa index, persists and can be changed',()=>{
    const f=setup();
    f.open(1,['English']); f.pick(0); f.pick(-1);
    f.open(1,['English']);
    const list=f.current.customSubs;
    list.unshift({index:-1});list[1].selected=true;
    f.video.send('subs',{subs:list});
    assert.equal(list[1].mode,'disabled');
    assert.equal(list[0].selected,true);
    assert.equal(f.current.visible,false);
    f.pick(0);f.open(1,['English']);assert.equal(f.current.visible,true);
});
test('missing language does not overwrite preference; exact label wins',()=>{
    const f=setup();
    f.open(1,['English SDH']);f.pick(0);
    f.open(1,['Deutsch']);assert.equal(f.current.visible,false);
    f.open(1,['English','English SDH']);assert.equal(f.current.customSubs[1].selected,true);
});
test('other series, movies, unknown cards and non-Online Mod remain untouched',()=>{
    const f=setup();f.open(1,['English']);f.pick(0);
    f.open(2,['English']);assert.equal(f.current.visible,null);
    f.open(1,['English'],{id:1,media_type:'movie'});assert.equal(f.current.visible,null);
    f.open(1,['English'],{});assert.equal(f.current.visible,null);
    f.active.component='other';f.open(1,['English']);assert.equal(f.current.visible,null);
});
test('late list restored; stale list and events after destroy ignored',()=>{
    const f=setup(); f.open(1,['English']);f.pick(0);
    const old=f.current.customSubs;
    f.open(1,[]);f.video.send('subs',{subs:old});assert.equal(f.current.visible,null);
    f.current.customSubs=[{label:'ENG',index:0}];f.video.send('subs',{subs:f.current.customSubs});
    assert.equal(f.current.visible,true);
    f.player.send('destroy');f.pick(-1);f.open(1,['English']);assert.equal(f.current.visible,true);
});
