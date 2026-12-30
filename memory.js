// Lampa Subtitle Memory 0.1.0
(function (app) {
    'use strict';
    if (!app || window.lampaSubtitleMemory) return;
    window.lampaSubtitleMemory = true;

    var store = 'subtitle_memory_v1';
    var key = '';
    var languages = {
        en: 'en eng english англійська английский английские англ',
        uk: 'uk ukr ua ukrainian українська українські украинский украинские укр',
        de: 'de deu ger german deutsch німецька немецкий немецкие',
        ja: 'ja jpn japanese японська японский японские',
        fr: 'fr fra fre french français французька французский',
        es: 'es spa spanish español іспанська испанский'
    };

    function normalize(value) {
        return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    function describe(track) {
        var label = normalize(track.label);
        var words = normalize(track.language || track.lang || track.srclang || label)
            .split(/[^a-zа-яіїєґёçñ]+/);
        var lang = Object.keys(languages).find(function (code) {
            var names = languages[code].split(' ');
            return words.some(function (word) { return names.indexOf(word) >= 0; });
        });
        return {label: label, lang: lang || ''};
    }

    function begin(data) {
        key = '';
        var active = app.Activity.active() || {};
        if (active.component !== 'online_mod' || data.iptv || data.torrent_hash) return;
        var card = data.card || active.movie || active.card;
        if (!card || !/^\d+$/.test(card.id) || !Number(card.id)) return;
        if (card.media_type ? card.media_type !== 'tv' : !(card.original_name || card.first_air_date || card.number_of_seasons)) return;
        key = 'tv_' + card.id;
    }

    function tracks() {
        var video = app.PlayerVideo.video();
        return video && video.customSubs;
    }

    // Only the manual menu event writes a preference. Never store stream URLs.
    function remember(event) {
        if (!key) return;
        var list = tracks();
        if (!list || !list.length || typeof event.status !== 'boolean') return;
        var choice = {off: true};
        if (event.status) {
            var picked = list.find(function (s) { return s.index !== -1 && s.selected; });
            if (!picked) return;
            choice = describe(picked);
            if (!choice.lang && !choice.label) return;
        }
        var saved = app.Storage.get(store, '{}');
        saved[key] = choice;
        app.Storage.set(store, saved);
    }

    // Lampa may apply the previous episode's numeric track index after ready.
    // Reconcile each external list when Lampa announces it, including late loads.
    function restore(event) {
        if (!key) return;
        var list = tracks();
        if (!list || !list.length || list !== event.subs) return;
        var choice = app.Storage.get(store, '{}')[key];
        if (!choice) return;
        var available = list.filter(function (s) { return s.index !== -1; });
        var pick;
        if (!choice.off) {
            if (choice.label) pick = available.find(function (s) {
                var info = describe(s);
                return info.label === choice.label && !(choice.lang && info.lang && choice.lang !== info.lang);
            });
            if (!pick && choice.lang) pick = available.find(function (s) {
                return describe(s).lang === choice.lang;
            });
        }
        list.forEach(function (s) {
            s.selected = s.index === -1 ? !pick : s === pick;
            if (s !== pick && s.index !== -1) s.mode = 'disabled';
        });
        if (pick) pick.mode = 'showing';
        app.PlayerVideo.subsview(!!pick);
    }

    function listen(bus, name, fn) {
        bus.follow(name, function (e) {
            try { fn(e); } catch (err) { console.warn('Subtitle Memory:', name, err.message); }
        });
    }

    function init() {
        listen(app.Player.listener, 'create,destroy', function () { key = ''; });
        listen(app.Player.listener, 'start', begin);
        listen(app.PlayerVideo.listener, 'subs', restore);
        listen(app.PlayerPanel.listener, 'subsview', remember);
    }
    if (window.appready) init();
    else app.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})(window.Lampa);
