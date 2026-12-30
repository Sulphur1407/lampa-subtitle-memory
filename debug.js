// Subtitle Memory Diagnostics 0.2.0 — local, read-only, no network.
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
    var menu, menuState, panelState, seenCue, resource, observer;
    function inspectMenu(e) {
        if (!active || !e.active || !Array.isArray(e.active.items)) return;
        var rows=e.active.items, v=app.PlayerVideo.video() || {};
        var shared=rows===v.customSubs || rows===currentList;
        var title=app.Lang && app.Lang.translate('player_subs');
        if(!shared && !(title && e.active.title===title) &&
           !rows.some(function(s){return s && s.mode==='showing';})){
            note('other menu ('+rows.length+')');
            return;
        }
        menu=rows;
        var visible=rows.filter(function(s){return s && !s.hide && !s.separator;});
        menuState=rows===v.customSubs?'custom':shared?'event':'separate';
        note('open '+menuState+' ('+visible.length+')');
        if(!e.html || !e.html.find) return;
        var n=session;
        e.html.find('.selectbox-item').each(function(i){
            var row=visible[i];
            if(!row || !window.$) return;
            window.$(this).one('hover:enter',function(){
                if(!active || session!==n) return;
                note('enter '+(row.index===-1?'OFF':label(row)));
            });
        });
    }
    function watchResources(){
        if(!window.PerformanceObserver) return;
        try {
            observer=new window.PerformanceObserver(function(batch){
                if(!active) return;
                var list=(app.PlayerVideo.video()||{}).customSubs || [];
                batch.getEntries().forEach(function(entry){
                    for(var i=0;i<list.length;i++){
                        if(list[i].url && list[i].url===entry.name){
                            resource=label(list[i]);
                            break;
                        }
                    }
                });
            });
            observer.observe({entryTypes:['resource']});
        } catch (_) {resource='n/a';}
    }
    function draw() {
        if (!box || !active) return;
        var v = app.PlayerVideo.video() || {};
        var target = v.customSubs;
        var status = target && target.length ? describe(target) : '0';
        var layer=document.querySelector('.player-video__subtitles');
        var inner=layer && layer.querySelector('div');
        var shown=layer && !layer.classList.contains('hide') && layer.getClientRects().length;
        if(shown && inner && inner.getClientRects().length && inner.textContent.trim()) seenCue=true;
        var lines = [
            'SUB DEBUG 0.2   #'+session+'  '+Math.floor((Date.now()-started)/1000)+'s'+'   '+(app.Manifest.app_version || '?')+' / '+app.Platform.get(),
            'Memory: '+(window.lampaSubtitleMemory?'loaded':'NOT loaded')+'   '+component,
            (key || '—')+'   filter: '+reason,
            'Saved: '+savedAtStart+' → '+saved(),
            'custom: '+status,
            'webOS/native: '+(v.webos_subs||[]).length+'/'+(v.textTracks||[]).length,
            'event: '+describe(currentList),
            'menu '+menuState+': '+describe(menu),
            'subsview: '+panelState+'  request: '+resource,
            'layer: '+(!layer?'—':shown?'ON':'OFF')+'  text seen: '+(seenCue?'YES':'no'),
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
        if(observer) observer.disconnect();
        menu=null; menuState='—'; panelState='—'; seenCue=false; resource='—';
        watchResources();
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
            panelState=e.status===true?'ON':e.status===false?'OFF':'?';
            note('menu '+(e.status===true?'ON':e.status===false?'OFF':'?'));
            var n=session;
            setTimeout(function(){if(active && session===n) note('after menu: '+saved());},150);
        });
        follow(app.PlayerVideo.listener,'timeupdate',function(e){
            if(active && !sampled && e.current>0){sampled=true;note('playing');draw();}
        });
        follow(app.Player.listener,'destroy,close',function(){
            if(observer) observer.disconnect();
            menu=null;clearInterval(timer);active=false;currentList=null;box.style.display='none';
        });
        if(app.Select && app.Select.listener){
            follow(app.Select.listener,'fullshow',inspectMenu);
            follow(app.Select.listener,'hide,close',function(e){
                if(!active || !menu || !e.active || e.active.items!==menu) return;
                var n=session, rows=menu;
                setTimeout(function(){
                    if(active && n===session) note('after: '+describe(rows));
                },250);
            });
        }
    }
    if(window.appready) init();
    else app.Listener.follow('app',function(e){if(e.type==='ready') init();});
})(window.Lampa);
