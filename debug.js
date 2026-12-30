// Subtitle Memory Diagnostics 0.1.0 — local, read-only, no network.
(function (app) {
    'use strict';
    if (!app || window.subtitleMemoryDebug) return;
    window.subtitleMemoryDebug = true;
    var box, timer, events = [], started, key, savedAtStart, component, reason, last, active;
    var currentList, sampled, session = 0;
    var languages = /^(english|eng|en|uk|ukr|ua|українська|українські|українською|укр|англійська|английская|английский|английские|англ|ru|rus|русский|русские|російська|russian|de|deu|german|deutsch|ja|japanese|sdh|cc|forced|full|dub|srt|vtt)$/i;
    function label(s) {
        var words = String(s.label || s.language || s.lang || s.srclang || '').split(/[^a-zа-яёіїєґ]+/i);
        return words.filter(function (w) { return languages.test(w); }).slice(0,3).join(' ') || '?';
    }
    function saved() {
        if (!key) return '—';
        try {
            var obj = JSON.parse(window.localStorage.getItem('subtitle_memory_v1') || '{}')[key];
            return !obj ? '∅' : obj.off ? 'OFF' : label(obj);
        } catch (_) { return 'read error'; }
    }
    function identify(data) {
        var a = app.Activity.active() || {};
        var card = data.card || a.movie || a.card || {};
        component = /^[a-z0-9_-]{1,28}$/i.test(a.component || '') ? a.component : '?';
        key = /^\d+$/.test(card.id) && Number(card.id) ? 'tv_' + card.id : '';
        reason = component !== 'online_mod' ? 'component' : data.iptv || data.torrent_hash ? 'source' :
            !key ? 'no ID' : (card.media_type ? card.media_type !== 'tv' :
            !(card.original_name || card.first_air_date || card.number_of_seasons)) ? 'not TV' : 'OK';
    }
    function describe(list) {
        if (!list || !list.length) return '0';
        var chosen = [], items = [];
        for (var i=0; i<list.length; i++) {
            var s=list[i];
            if (!s || s.index === -1) continue;
            var name = (typeof s.index === 'number' ? s.index : i) + ':' + label(s);
            if (s.selected || s.mode === 'showing') chosen.push('*'+name);
            else items.push(name);
        }
        return (chosen.length+items.length)+'  '+chosen.concat(items).slice(0,4).join('  ');
    }
    function draw() {
        if (!box || !active) return;
        var v = app.PlayerVideo.video() || {};
        var target = v.customSubs;
        var status = target && target.length ? describe(target) : '0';
        var lines = [
            'SUB DEBUG 0.1   #'+session+'   '+(app.Manifest.app_version || '?')+' / '+app.Platform.get(),
            'Memory: '+(window.lampaSubtitleMemory?'loaded':'NOT loaded')+'   '+component,
            (key || '—')+'   filter: '+reason,
            'Saved: '+savedAtStart+' → '+saved(),
            'custom: '+status,
            'webOS: '+describe(v.webos_subs),
            'native: '+describe(v.textTracks),
            'event: '+describe(currentList),
            '──────────────────────'
        ];
        var text=lines.concat(events).join('\n');
        if(text!==last) box.textContent=last=text;
    }
    function note(msg) {
        events.push(((Date.now()-started)/1000).toFixed(1)+'s  '+msg);
        if(events.length>7) events.shift();
    }
    function reset(data) {
        clearInterval(timer);
        active=true; started=Date.now(); events=[]; currentList=null; sampled=false;
        session++; identify(data); savedAtStart=saved(); box.style.display='block';
        timer=setInterval(function(){try { draw(); } catch (_) { box.textContent='SUB DEBUG · read error'; }},500);
    }
    function follow(bus, name, cb) {
        bus.follow(name,function(e){
            try { cb(e || {}); if(name !== 'timeupdate') draw(); } catch (_) { if(active) note('error: '+name); }
        });
    }
    function init() {
        if(box) return;
        box=document.createElement('div');
        box.style.cssText='display:none;pointer-events:none;position:fixed;top:4%;left:3%;z-index:2147483647;background:rgba(6,12,22,.92);color:#e2fff7;padding:1vw;border-radius:.6vw;font:1.28vw/1.32 monospace;white-space:pre;max-width:52vw;overflow:hidden;text-align:left';
        document.body.appendChild(box);
        follow(app.Player.listener,'create',function(e){reset(e.data||{});note('create');});
        follow(app.Player.listener,'start',function(e){
            if(!active) reset(e);
            identify(e); savedAtStart=saved();note('start '+reason);
        });
        follow(app.Player.listener,'ready',function(){note('ready');});
        follow(app.Player.listener,'external',function(){note('external player');});
        follow(app.PlayerVideo.listener,'subs',function(e){
            currentList=e.subs;
            var v=app.PlayerVideo.video()||{};
            note('subs '+(currentList && currentList===v.customSubs?'same list':'different list'));
        });
        follow(app.PlayerPanel.listener,'subsview',function(e){
            note('menu '+(e.status===true?'ON':e.status===false?'OFF':'?'));
            var n=session;
            setTimeout(function(){if(active && session===n) note('after menu: '+saved());},150);
        });
        follow(app.PlayerVideo.listener,'timeupdate',function(e){
            if(active && !sampled && e.current>0){sampled=true;note('playing');draw();}
        });
        follow(app.Player.listener,'destroy,close',function(){
            clearInterval(timer);active=false;currentList=null;box.style.display='none';
        });
    }
    if(window.appready) init();
    else app.Listener.follow('app',function(e){if(e.type==='ready') init();});
})(window.Lampa);
