/* =====================================================================
   pmx-suivi · app.js — écrans, organisés comme le classeur Suivi_Production
     ATELIER       #/suivi       Suivi trié : dossiers par jours ouvrés restants, fiches faites / total, progression
                   #/operateur   Opérateur : par type de fiche, prénom, statut, temps global, temps d'usinage
     COMMERCIAUX   #/dossier     Recherche dossier : résumé, fiches actives, contrôle qualité, archive
                   #/personne    Vue personne : les fiches d'un commercial
     BUREAU D'ÉTUDE  tout, plus #/tableau (vue d'ensemble) et #/archives
   Jours ouvrés = NB.JOURS.OUVRES du tableur (aujourd'hui compris, week-ends et fériés exclus).
   ===================================================================== */
(function () {
  'use strict';

  var A = window.PMX_API, C = window.PMX_CONFIG, app = document.getElementById('app');
  var D = null;
  var etat = { q: '', quand: 'tous', fiche: '', statutOp: 'reste', personne: '', masquerFaits: false };
  var depuisHub = new URLSearchParams(location.search).get('dossier') || '';
  var ORDRE_FICHES = ['Chassis', 'Meca', 'Bender', 'Peinture', 'Montage', 'Calepinage', 'Plan de Pose'];

  var ONGLETS = [['tableau', 'Tableau'], ['suivi', 'Suivi trié'], ['operateur', 'Opérateur'], ['dossier', 'Dossier'], ['personne', 'Personne'], ['archives', 'Archives']];
  /* Droits par profil. Le faux serveur applique les mêmes règles. */
  var DROITS = {
    'Opérateur':        { onglets: ['suivi', 'operateur'], modifier: true, bureau: false, temps: true },
    'Commerciaux':      { onglets: ['dossier', 'personne'], modifier: false, bureau: false, temps: false },
    'Bureau d\'étude':  { onglets: ['tableau', 'suivi', 'operateur', 'dossier', 'personne', 'archives'], modifier: true, bureau: true, temps: true }
  };
  function droits() { return DROITS[A.session().prenom] || DROITS['Commerciaux']; }

  /* ---------- outils ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function tous(sel) { return [].slice.call(document.querySelectorAll(sel)); }
  function dateDe(s) { var m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
  function auj() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }

  // jours fériés français (fixes + Pâques)
  var feries = {};
  function fériés(an) {
    if (feries[an]) return feries[an];
    var a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mois = Math.floor((h + l - 7 * m + 114) / 31), jr = ((h + l - 7 * m + 114) % 31) + 1, paques = new Date(an, mois - 1, jr);
    function plus(n) { var x = new Date(paques); x.setDate(x.getDate() + n); return x; }
    var l2 = [new Date(an, 0, 1), plus(1), new Date(an, 4, 1), new Date(an, 4, 8), plus(39), plus(50), new Date(an, 6, 14), new Date(an, 7, 15), new Date(an, 10, 1), new Date(an, 10, 11), new Date(an, 11, 25)];
    feries[an] = {}; l2.forEach(function (x) { feries[an][x.toDateString()] = 1; });
    return feries[an];
  }
  function ouvre(x) { var j = x.getDay(); return j !== 0 && j !== 6 && !fériés(x.getFullYear())[x.toDateString()]; }
  function joursOuvres(s) {   // = NB.JOURS.OUVRES(aujourd'hui ; livraison ; fériés)
    var d = dateDe(s); if (!d) return null;
    var t = auj(), sens = d >= t ? 1 : -1, a = sens > 0 ? t : d, b = sens > 0 ? d : t, n = 0, x = new Date(a);
    while (x <= b) { if (ouvre(x)) n++; x.setDate(x.getDate() + 1); }
    return sens * n;
  }
  function enRetard(d) { var x = dateDe(d.livraison); return !!x && x < auj() && !termine(d); }
  function urgence(d) { if (termine(d)) return 'fini'; if (enRetard(d)) return 'res'; var j = joursOuvres(d.livraison); return j != null && j <= 3 ? 'np' : 'ok'; }
  function joHtml(d) { var j = joursOuvres(d.livraison); return '<span class="jo ' + urgence(d) + '">' + (j == null ? '—' : j) + '</span>'; }
  function quand(iso, court) {
    if (!iso) return ''; var d = new Date(iso), t = auj();
    var j = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t) / 864e5);
    var h = ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2);
    var dt = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: court ? undefined : 'numeric' });
    return j === 0 ? "aujourd'hui " + h : j === -1 ? 'hier ' + h : dt + (court ? '' : ' ' + h);
  }
  function minutes(n) { n = +n || 0; if (!n) return '—'; return n >= 60 ? Math.floor(n / 60) + ' h ' + ('0' + n % 60).slice(-2) : n + ' min'; }
  function fait(p) { return /^fait/i.test(String(p.statut).trim()); }
  function enCours(p) { return /^en cours/i.test(String(p.statut).trim()); }
  function termine(d) { return d.postes.length > 0 && d.postes.every(fait); }
  function decoupe(ref) { var m = String(ref).match(/^(\d{5,})\s*(.*)$/); return m ? { num: m[1], nom: m[2] } : { num: '', nom: ref }; }
  function refHtml(ref) { var r = decoupe(ref); return (r.num ? '<span class="num">' + esc(r.num) + '</span> ' : '') + esc(r.nom); }
  function nomFiche(p) { return ({ Meca: 'Méca', Chassis: 'Châssis' })[p] || p; }
  function ficheHtml(f) { return '<span class="fi f-' + esc(String(f).toLowerCase().replace(/[^a-z]/g, '')) + '">' + esc(nomFiche(f)) + '</span>'; }
  function statutHtml(p) { var c = fait(p) ? 'fait' : enCours(p) ? 'encours' : 'afaire'; return '<span class="st ' + c + '">' + (fait(p) ? 'Fait' : enCours(p) ? 'En cours' : 'À faire') + '</span>'; }
  function progHtml(f, t) { var pc = t ? Math.round(100 * f / t) : 0; return '<span class="prog"><span class="bar"><i style="width:' + pc + '%"></i></span><b>' + pc + ' %</b></span>'; }
  function listeFiches() {
    var vus = {}; D.dossiers.concat(D.archive).forEach(function (d) { d.postes.forEach(function (p) { vus[p.fiche] = 1; }); });
    return Object.keys(vus).sort(function (a, b) { var i = ORDRE_FICHES.indexOf(a), j = ORDRE_FICHES.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); });
  }
  function dossierDe(cle) { return D.dossiers.filter(function (x) { return x.cle === cle; })[0] || D.archive.filter(function (x) { return x.cle === cle; })[0]; }
  function parJours(l) { return l.slice().sort(function (a, b) { var x = joursOuvres(a.livraison), y = joursOuvres(b.livraison); return (x == null ? 1e4 : x) - (y == null ? 1e4 : y) || (a.reference < b.reference ? -1 : 1); }); }
  function lienDossier(d) { return '#/dossier/' + encodeURIComponent(d.cle); }
  var tt; function toast(t) { var el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(tt); tt = setTimeout(function () { el.hidden = true; }, 2600); }
  function chips(id, liste, actif) {
    return '<div class="chips" id="' + id + '">' + liste.map(function (c) { return '<button class="chip' + (actif === c[0] ? ' on' : '') + '" data-v="' + esc(c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>';
  }
  function surChips(id, fn) { tous('#' + id + ' .chip').forEach(function (b) { b.onclick = function () { tous('#' + id + ' .chip').forEach(function (x) { x.classList.toggle('on', x === b); }); fn(b.getAttribute('data-v')); }; }); }

  /* ---------- accès ---------- */
  function gate(contenu) { app.innerHTML = '<div id="gate"><div class="gbg"></div><div class="gate-box"><img class="glogo" src="img/logo.png" alt="Publimax">' + contenu + '</div></div>'; }
  function ecranCode(msg) {
    gate('<h2>Suivi de prod</h2><p class="gsub">Dossiers, fiches et retards, sans toucher au tableur</p>' +
      '<form class="gcard" id="f">' + (A.demo() ? '<div class="gdemo">Mode démo : le code est <b>' + esc(window.PMX_SIMU.CODE) + '</b></div>' : '') +
      '<label class="t" for="code">Code d\'accès</label>' +
      '<input class="code" id="code" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">' +
      '<label class="gshow"><input type="checkbox" id="voir"> Afficher le code</label>' +
      '<button class="btn big" id="go">Se connecter ›</button><p class="gmsg" id="msg">' + esc(msg || '') + '</p></form>');
    $('voir').onchange = function () { $('code').classList.toggle('vis', this.checked); };
    $('code').focus();
    $('f').onsubmit = function (e) {
      e.preventDefault();
      var c = $('code').value.trim();
      if (!c) { $('msg').textContent = 'Saisis le code d\'accès.'; return; }
      $('go').disabled = true; $('go').textContent = 'Vérification…';
      A.connecter(c).then(function (d) { D = d; ecranQui(); })
        .catch(function (err) { ecranCode(/fetch|network/i.test(err.message) ? 'Pas de réseau.' : err.message); });
    };
  }
  function ecranQui() {
    gate('<h2>Qui es-tu ?</h2><p class="gsub">Chaque profil a ses écrans.</p><div class="gcard"><div class="prenoms">' +
      D.bureau.map(function (p) { return '<button data-p="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div></div>');
    tous('.prenoms button').forEach(function (b) {
      b.onclick = function () { A.majSession({ prenom: b.getAttribute('data-p') }); location.hash = '#/' + droits().onglets[0]; route(); };
    });
  }

  /* ---------- cadre commun ---------- */
  function cadre(onglet, haut, corps) {
    var s = A.session();
    app.innerHTML = '<div class="wrap large">' +
      '<header class="head"><div class="logos"><img src="img/logo.png" alt="Publimax"><h1>Suivi de prod</h1></div>' +
      '<div class="sync"><span class="dot ' + (D.horsLigne ? 'off' : 'on') + '"></span><span>' + (D.horsLigne ? 'Hors réseau' : A.demo() ? 'Démo · enregistré sur cet appareil' : 'À jour') + '</span>' +
      '<a class="qui" href="#/moi"><b>' + esc(s.prenom) + '</b> ▾</a></div></header>' +
      (A.demo() ? '<div class="demo-bar">Mode démo : dossiers fictifs. Les saisies restent sur cet appareil, le vrai tableur n\'est pas touché.</div>' : '') +
      '<div class="top"><nav class="tabs">' + ONGLETS.filter(function (o) { return droits().onglets.indexOf(o[0]) >= 0; }).map(function (o) {
        return '<a class="tab' + (onglet === o[0] ? ' on' : '') + '" href="#/' + o[0] + '">' + o[1] + '</a>';
      }).join('') + '</nav>' + (haut || '') + '</div>' + corps + '</div>';
  }

  /* =================== TABLEAU (bureau d'étude) =================== */
  function ecranTableau() {
    var l = D.dossiers, fiches = listeFiches();
    var nRetard = l.filter(enRetard).length, nProche = l.filter(function (d) { return urgence(d) === 'np'; }).length;
    var reste = 0, cours = 0, finis = l.filter(termine).length;
    l.forEach(function (d) { d.postes.forEach(function (p) { if (!fait(p)) reste++; if (enCours(p)) cours++; }); });
    var parFiche = fiches.map(function (f) {
      var a = 0, r = 0, c = 0;
      l.forEach(function (d) { d.postes.forEach(function (p) { if (p.fiche === f && !fait(p)) { a++; if (enRetard(d)) r++; if (enCours(p)) c++; } }); });
      return { f: f, a: a, r: r, c: c };
    }).filter(function (x) { return x.a > 0; });
    var max = Math.max.apply(null, parFiche.map(function (x) { return x.a; }).concat([1]));
    cadre('tableau', '',
      '<div class="kpis big">' +
        '<a href="#/suivi" data-q="tous"><b>' + l.length + '</b><span>Dossiers en cours</span></a>' +
        '<a class="res" href="#/suivi" data-q="retard"><b>' + nRetard + '</b><span>En retard</span></a>' +
        '<a class="np" href="#/suivi" data-q="proche"><b>' + nProche + '</b><span>≤ 3 jours ouvrés</span></a>' +
        '<a class="ac" href="#/operateur"><b>' + reste + '</b><span>Fiches à faire · ' + cours + ' en cours</span></a>' +
      '</div>' +
      (finis ? '<a class="alerte ok" href="#/suivi" data-q="finis">' + finis + ' dossier(s) terminé(s) à archiver ›</a>' : '') +
      '<div class="grille2"><section class="carte"><h3>Fiches à faire par type</h3>' + parFiche.map(function (x) {
          return '<a class="barre" href="#/operateur" data-f="' + esc(x.f) + '"><span class="nom">' + ficheHtml(x.f) + '</span>' +
            '<span class="jauge"><i style="width:' + Math.round(100 * x.a / max) + '%"></i>' + (x.r ? '<i class="r" style="width:' + Math.round(100 * x.r / max) + '%"></i>' : '') + '</span>' +
            '<span class="n"><b>' + x.a + '</b>' + (x.r ? ' <em>' + x.r + ' en retard</em>' : '') + (x.c ? ' <small>' + x.c + ' en cours</small>' : '') + '</span></a>';
        }).join('') + '</section>' +
        '<section class="carte"><h3>Dernières actions</h3>' + historiqueHtml(D.historique.slice(0, 9), true) + '</section></div>');
    tous('[data-q]').forEach(function (a) { a.onclick = function () { etat.quand = a.getAttribute('data-q'); etat.q = ''; }; });
    tous('[data-f]').forEach(function (a) { a.onclick = function () { etat.fiche = a.getAttribute('data-f'); }; });
  }
  function historiqueHtml(h, avecDossier) {
    if (!h.length) return '<p class="mute">Rien pour l\'instant.</p>';
    return '<div class="histo">' + h.map(function (x) {
      return '<div class="h"><span class="quand">' + esc(quand(x.date, true)) + '</span><span>' +
        (avecDossier ? '<a href="#/dossier/' + encodeURIComponent(x.cle) + '">' + esc(decoupe(x.reference).num || x.reference) + '</a> · ' : '') +
        '<b>' + esc(x.quoi.replace(/^(\S+)/, function (m) { return nomFiche(m); })) + '</b>' + (x.par ? ' par ' + esc(x.par) : '') + ' <small>(' + esc(x.qui) + ')</small></span></div>';
    }).join('') + '</div>';
  }

  /* =================== SUIVI TRIÉ (atelier) =================== */
  function ecranSuivi() {
    var l = parJours(D.dossiers);
    cadre('suivi',
      '<div class="filtres"><input class="search" id="q" type="search" placeholder="N° de dossier ou client" value="' + esc(etat.q) + '">' +
      chips('cq', [['tous', 'Tous'], ['retard', 'En retard'], ['proche', '≤ 3 jours ouvrés'], ['finis', 'Terminés']], etat.quand) + '</div>',
      '<div class="table-zone"><table class="tab-s"><thead><tr><th>Dossier</th><th class="m-cache">Client</th><th class="c">Jours ouvrés<br>restants</th><th class="c">Fiches<br>faites</th><th class="c">Total<br>fiches</th><th>Progression</th></tr></thead><tbody>' +
      l.map(function (d) {
        var f = d.postes.filter(fait).length, t = d.postes.length;
        return '<tr data-u="' + urgence(d) + '" data-t="' + esc((d.reference + ' ' + d.client).toLowerCase()) + '" data-h="' + lienDossier(d) + '">' +
          '<td><b>' + refHtml(d.reference) + '</b><small class="m-seul">' + esc(d.client) + '</small></td><td class="m-cache">' + esc(d.client) + '</td>' +
          '<td class="c">' + joHtml(d) + '</td><td class="c mono">' + f + '</td><td class="c mono">' + t + '</td><td>' + progHtml(f, t) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="vide" id="rien" hidden>Aucun dossier ne correspond.</div>' +
      '<p class="mute petit">Trié par jours ouvrés restants (week-ends et fériés exclus, aujourd\'hui compris, comme le tableur). Touche une ligne pour ouvrir le dossier.</p>');
    function appliquer() {
      var q = $('q').value.trim().toLowerCase(), vus = 0; etat.q = $('q').value;
      tous('.tab-s tbody tr').forEach(function (r) {
        var u = r.getAttribute('data-u');
        r.hidden = (q && r.getAttribute('data-t').indexOf(q) < 0) || (etat.quand === 'retard' && u !== 'res') || (etat.quand === 'proche' && u !== 'np') || (etat.quand === 'finis' && u !== 'fini');
        if (!r.hidden) vus++;
      });
      $('rien').hidden = vus > 0;
    }
    $('q').oninput = appliquer; surChips('cq', function (v) { etat.quand = v; appliquer(); });
    tous('tr[data-h]').forEach(function (r) { r.onclick = function () { location.hash = r.getAttribute('data-h'); }; });
    appliquer();
  }

  /* =================== OPÉRATEUR (atelier) =================== */
  function ecranOperateur() {
    var fiches = listeFiches().filter(function (f) { return D.dossiers.some(function (d) { return d.postes.some(function (p) { return p.fiche === f; }); }); });
    if (fiches.indexOf(etat.fiche) < 0) etat.fiche = fiches[0] || '';
    var lignes = [];
    parJours(D.dossiers).forEach(function (d) { d.postes.forEach(function (p) { if (p.fiche === etat.fiche) lignes.push({ d: d, p: p }); }); });
    var tg = 0, tu = 0; lignes.forEach(function (x) { tg += +x.p.tempsGlobal || 0; tu += +x.p.tempsUsinage || 0; });
    var dr = droits();
    cadre('operateur',
      '<div class="filtres"><div class="postes-choix">' + fiches.map(function (f) {
        var n = 0; D.dossiers.forEach(function (d) { d.postes.forEach(function (p) { if (p.fiche === f && !fait(p)) n++; }); });
        return '<button class="pc' + (etat.fiche === f ? ' on' : '') + '" data-p="' + esc(f) + '">' + esc(nomFiche(f)) + '<small>' + n + '</small></button>';
      }).join('') + '</div>' +
      chips('cs', [['reste', 'À faire + En cours'], ['tous', 'Toutes']], etat.statutOp) + '</div>',
      '<div class="resume-op"><div>' + ficheHtml(etat.fiche) + ' <b>' + lignes.filter(function (x) { return !fait(x.p); }).length + '</b> à faire ou en cours</div>' +
      (dr.temps ? '<div class="temps">Temps global <b>' + minutes(tg) + '</b> dont <b>' + minutes(tu) + '</b> d\'usinage</div>' : '') + '</div>' +
      '<div class="table-zone"><table class="tab-s"><thead><tr><th>Dossier</th><th class="m-cache">Dessinateur</th><th>Livraison</th><th class="m-cache">Commercial</th><th>Opérateur</th><th>Statut</th><th class="c">Jours<br>ouvrés</th>' +
      (dr.temps ? '<th class="c">Temps<br>global</th><th class="c">Temps<br>usinage</th>' : '') + '</tr></thead><tbody>' +
      lignes.map(function (x, i) {
        return '<tr data-i="' + i + '" data-f="' + (fait(x.p) ? 1 : 0) + '"' + (dr.modifier ? ' class="edit"' : '') + '>' +
          '<td><b>' + refHtml(x.d.reference) + '</b><small>' + esc(x.d.client) + '</small></td><td class="m-cache">' + esc(x.d.dessinateur) + '</td>' +
          '<td class="mono">' + esc(x.d.livraison) + '</td><td class="m-cache">' + esc(x.d.commercial) + '</td>' +
          '<td>' + (x.p.operateur ? '<b>' + esc(x.p.operateur) + '</b>' : '<span class="mute">—</span>') + '</td><td>' + statutHtml(x.p) + '</td><td class="c">' + joHtml(x.d) + '</td>' +
          (dr.temps ? '<td class="c mono">' + minutes(x.p.tempsGlobal) + '</td><td class="c mono">' + minutes(x.p.tempsUsinage) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div><div class="vide" id="rien" hidden>Rien à faire sur cette fiche.</div>' +
      (dr.modifier ? '<p class="mute petit">Touche une ligne pour saisir le prénom, le statut et les temps.</p>' : ''));
    function appliquer() {
      var vus = 0;
      tous('.tab-s tbody tr').forEach(function (r) { r.hidden = etat.statutOp === 'reste' && r.getAttribute('data-f') === '1'; if (!r.hidden) vus++; });
      $('rien').hidden = vus > 0;
    }
    tous('.pc').forEach(function (b) { b.onclick = function () { etat.fiche = b.getAttribute('data-p'); ecranOperateur(); }; });
    surChips('cs', function (v) { etat.statutOp = v; appliquer(); });
    if (dr.modifier) tous('tr.edit').forEach(function (r) { r.onclick = function () { var x = lignes[+r.getAttribute('data-i')]; saisie(x.d, x.p, ecranOperateur); }; });
    appliquer();
  }

  /* fenêtre de saisie d'une fiche : prénom, statut, temps */
  function saisie(d, p, ensuite) {
    var ov = document.createElement('div'); ov.className = 'panneau';
    var st = fait(p) ? 'Fait' : enCours(p) ? 'En cours' : 'A faire';
    ov.innerHTML = '<div class="pn"><div class="pn-t"><div>' + ficheHtml(p.fiche) + ' <b>' + refHtml(d.reference) + '</b><small>' + esc(d.client) + ' · livraison ' + esc(d.livraison) + '</small></div><button class="x" id="pn-x" aria-label="Fermer">✕</button></div>' +
      '<label class="t">Opérateur</label><div class="prenoms petits" id="pn-op">' + D.operateurs.map(function (o) {
        return '<button class="' + (o === p.operateur ? 'on' : '') + '" data-o="' + esc(o) + '">' + esc(o) + '</button>';
      }).join('') + '</div>' +
      '<label class="t">Statut</label><div class="stat3" id="pn-st">' + [['A faire', 'À faire', 'afaire'], ['En cours', 'En cours', 'encours'], ['Fait', 'Fait ✓', 'fait']].map(function (s) {
        return '<button class="' + s[2] + (s[0] === st ? ' on' : '') + '" data-s="' + s[0] + '">' + s[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="tps"><label>Temps global (min)<input id="pn-tg" type="number" inputmode="numeric" min="0" step="5" value="' + (+p.tempsGlobal || '') + '"></label>' +
      '<label>dont usinage (min)<input id="pn-tu" type="number" inputmode="numeric" min="0" step="5" value="' + (+p.tempsUsinage || '') + '"></label></div>' +
      '<p class="gmsg" id="pn-msg"></p><button class="btn big" id="pn-ok">Enregistrer</button></div>';
    document.body.appendChild(ov);
    var choix = { op: p.operateur, st: st };
    function fermer() { ov.remove(); }
    $('pn-x').onclick = fermer; ov.onclick = function (e) { if (e.target === ov) fermer(); };
    tous('#pn-op button').forEach(function (b) { b.onclick = function () { choix.op = b.classList.contains('on') ? '' : b.getAttribute('data-o'); tous('#pn-op button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-o') === choix.op); }); }; });
    tous('#pn-st button').forEach(function (b) { b.onclick = function () { choix.st = b.getAttribute('data-s'); tous('#pn-st button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $('pn-ok').onclick = function () {
      var tg = $('pn-tg').value === '' ? 0 : +$('pn-tg').value, tu = $('pn-tu').value === '' ? 0 : +$('pn-tu').value;
      if (choix.st !== 'A faire' && !choix.op) { $('pn-msg').textContent = 'Choisis l\'opérateur.'; return; }
      if (tu > tg) { $('pn-msg').textContent = 'L\'usinage ne peut pas dépasser le temps global.'; return; }
      $('pn-ok').disabled = true;
      envoyer({ a: 'poste', cle: d.cle, fiche: p.fiche, operateur: choix.op, statut: choix.st, tempsGlobal: tg, tempsUsinage: tu },
        nomFiche(p.fiche) + ' · ' + (choix.st === 'A faire' ? 'à faire' : choix.st.toLowerCase()), function () { fermer(); ensuite(); }, function () { $('pn-ok').disabled = false; });
    };
  }
  function envoyer(obj, ok, ensuite, echec) {
    A.action(obj).then(function (r) {
      if (r.etat) D = Object.assign(r.etat, { horsLigne: false });
      else if (r.dossier) { D.dossiers = D.dossiers.map(function (x) { return x.cle === r.dossier.cle ? r.dossier : x; }); if (r.historique) D.historique = r.historique; }
      A.garderCache(D); toast(ok); if (ensuite) ensuite();
    }).catch(function (e) { toast('Pas enregistré : ' + e.message); if (echec) echec(); });
  }

  /* =================== RECHERCHE DOSSIER =================== */
  function ecranDossier(cle) {
    var d = cle ? dossierDe(cle) : null, dr = droits();
    var tousD = D.dossiers.concat(D.archive);
    var haut = '<form class="cherche" id="fc"><input class="search" id="q" list="refs" type="search" placeholder="N° de dossier, référence ou client" value="' + esc(d ? d.reference : etat.q) + '" autocomplete="off">' +
      '<datalist id="refs">' + tousD.map(function (x) { return '<option value="' + esc(x.reference) + '">' + esc(x.client) + '</option>'; }).join('') + '</datalist></form>';
    if (!d) {
      var q = (etat.q || '').trim().toLowerCase();
      var res = q ? tousD.filter(function (x) { return (x.reference + ' ' + x.client).toLowerCase().indexOf(q) >= 0; }) : [];
      cadre('dossier', haut, q ? (res.length ? '<div id="liste">' + res.map(function (x) {
        return '<a class="item ' + urgence(x) + '" href="' + lienDossier(x) + '"><span class="l1"><span class="ref">' + refHtml(x.reference) + '</span>' + (x.archive ? '<span class="badge gris">archivé</span>' : joHtml(x)) + '</span><span class="sub">' + esc(x.client) + ' · ' + esc(x.commercial) + '</span></a>';
      }).join('') + '</div>' : '<div class="vide">Aucun dossier ne correspond.</div>') :
        '<div class="vide">Tape un n° de dossier, une référence ou un client.</div>');
      brancherRecherche(); return;
    }
    var f = d.postes.filter(fait).length, t = d.postes.length, archive = !!d.archive, num = decoupe(d.reference).num;
    var h = D.historique.filter(function (x) { return x.cle === d.cle; });
    cadre('dossier', haut,
      '<div class="fd"><div class="ref">' + refHtml(d.reference) + '</div><div class="cli">' + esc(d.client) + ' · commercial ' + esc(d.commercial) + ' · dessinateur ' + esc(d.dessinateur) + '</div>' +
      '<div class="actions">' + (num ? '<a class="btn sec" href="' + esc(C.ATELIER) + '?dossier=' + encodeURIComponent(num) + '" target="_blank" rel="noopener">Photos (appli Atelier) ↗</a>' : '') +
      (d.lien ? '<a class="btn sec" href="' + esc(d.lien) + '" target="_blank" rel="noopener">Dossier ↗</a>' : '') + '</div></div>' +
      '<div class="ray">Résumé</div><div class="table-zone"><table class="tab-s"><thead><tr><th>Livraison</th><th class="c">Jours ouvrés<br>restants</th><th class="c">Fiches<br>faites</th><th class="c">Total<br>fiches</th><th>Progression</th></tr></thead>' +
      '<tbody><tr><td class="mono">' + esc(d.livraison) + '</td><td class="c">' + (archive ? '<span class="jo fini">—</span>' : joHtml(d)) + '</td><td class="c mono">' + f + '</td><td class="c mono">' + t + '</td><td>' + progHtml(f, t) + '</td></tr></tbody></table></div>' +
      '<div class="ray">Fiches actives</div><div class="table-zone"><table class="tab-s"><thead><tr><th class="m-cache">Horodatage</th><th>Fiche</th><th>Statut</th><th>Opérateur</th><th class="m-cache">Début le</th><th>Validée le</th>' +
      (dr.temps ? '<th class="c">Temps<br>global</th><th class="c">Temps<br>usinage</th>' : '') + '</tr></thead><tbody>' +
      d.postes.map(function (p, i) {
        return '<tr data-i="' + i + '"' + (dr.modifier && !archive ? ' class="edit"' : '') + '><td class="m-cache mono">' + esc(quand(d.horodatage)) + '</td><td>' + ficheHtml(p.fiche) + '</td><td>' + statutHtml(p) + '</td>' +
          '<td>' + esc(p.operateur || '—') + '</td><td class="m-cache mono">' + esc(quand(p.debut, true) || '—') + '</td><td class="mono">' + esc(quand(p.date, true) || '—') + '</td>' +
          (dr.temps ? '<td class="c mono">' + minutes(p.tempsGlobal) + '</td><td class="c mono">' + minutes(p.tempsUsinage) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="ray">Contrôle qualité</div><section class="carte">' + ((d.controles || []).length ? d.controles.map(function (c) {
        return '<div class="cq"><span class="st ' + (c.resultat === 'OK' ? 'fait' : 'encours') + '">' + esc(c.resultat) + '</span><span>' + esc(c.texte) + '<small>' + esc(quand(c.date)) + ' · ' + esc(c.qui) + '</small></span></div>';
      }).join('') : '<p class="mute">Pas encore de contrôle qualité pour ce dossier.</p>') +
      (dr.bureau ? '<form class="cq-f" id="fcq"><input id="cq-t" placeholder="Remarque du contrôle (facultatif)" maxlength="300"><button class="btn" type="button" data-r="OK">Contrôle OK</button><button class="btn sec" type="button" data-r="Réserve">Avec réserve</button></form>' : '') + '</section>' +
      '<div class="ray">Archive</div><section class="carte">' + (archive ? '<p>Archivé ' + esc(quand(d.archive)) + '.</p>' : '<p class="mute">Pas archivé' + (termine(d) ? ' : toutes les fiches sont faites.' : '.') + '</p>') +
      (dr.bureau ? (archive ? '<button class="btn sec" id="restaurer">Ressortir des archives</button>' : termine(d) ? '<button class="btn" id="archiver">Archiver le dossier</button>' : '') : '') + '</section>' +
      (dr.bureau ? '<div class="ray">Historique</div><section class="carte">' + historiqueHtml(h, false) + '</section>' : ''));
    brancherRecherche();
    var ici = function () { ecranDossier(cle); };
    if (dr.modifier && !archive) tous('tr.edit').forEach(function (r) { r.onclick = function () { saisie(d, d.postes[+r.getAttribute('data-i')], ici); }; });
    tous('#fcq button').forEach(function (b) { b.onclick = function () { envoyer({ a: 'controle', cle: d.cle, resultat: b.getAttribute('data-r'), texte: $('cq-t').value.trim() }, 'Contrôle enregistré', ici); }; });
    if ($('archiver')) $('archiver').onclick = function () { if (confirm('Archiver ' + d.reference + ' ? Il quitte les dossiers en cours.')) envoyer({ a: 'archiver', cle: d.cle }, 'Dossier archivé', ici); };
    if ($('restaurer')) $('restaurer').onclick = function () { envoyer({ a: 'restaurer', cle: d.cle }, 'Dossier ressorti', ici); };
  }
  function brancherRecherche() {
    var tousD = D.dossiers.concat(D.archive);
    function aller() {
      var v = $('q').value.trim(), x = tousD.filter(function (y) { return y.reference === v; })[0];
      if (!x && /^\d{5,}$/.test(v)) x = tousD.filter(function (y) { return decoupe(y.reference).num === v; })[0];
      etat.q = v;
      if (x) location.hash = lienDossier(x); else { if (location.hash !== '#/dossier') location.hash = '#/dossier'; else ecranDossier(''); }
    }
    $('fc').onsubmit = function (e) { e.preventDefault(); aller(); };
    $('q').onchange = aller;
  }

  /* =================== VUE PERSONNE (commerciaux) =================== */
  function ecranPersonne() {
    var gens = D.commerciaux || [];
    if (gens.indexOf(etat.personne) < 0) { try { etat.personne = localStorage.getItem('pmx-suivi-personne') || ''; } catch (e) {} }
    if (gens.indexOf(etat.personne) < 0) etat.personne = gens[0] || '';
    var lignes = [];
    parJours(D.dossiers.filter(function (d) { return d.commercial === etat.personne; })).forEach(function (d) {
      d.postes.forEach(function (p) { lignes.push({ d: d, p: p }); });
    });
    cadre('personne',
      '<div class="filtres"><div class="postes-choix">' + gens.map(function (g) { return '<button class="pc' + (g === etat.personne ? ' on' : '') + '" data-p="' + esc(g) + '">' + esc(g) + '</button>'; }).join('') + '</div>' +
      '<label class="gshow"><input type="checkbox" id="mf"' + (etat.masquerFaits ? ' checked' : '') + '> Masquer les fiches faites</label></div>',
      '<div class="table-zone"><table class="tab-s"><thead><tr><th class="m-cache">Horodatage</th><th>Dossier</th><th>Fiche</th><th class="m-cache">Dessinateur</th><th class="m-cache">Livraison</th><th>Statut</th><th class="c">Jours<br>ouvrés</th></tr></thead><tbody>' +
      lignes.map(function (x) {
        return '<tr data-f="' + (fait(x.p) ? 1 : 0) + '" data-h="' + lienDossier(x.d) + '"><td class="m-cache mono">' + esc(quand(x.d.horodatage)) + '</td>' +
          '<td><b>' + refHtml(x.d.reference) + '</b><small>' + esc(x.d.client) + '</small></td><td>' + ficheHtml(x.p.fiche) + '</td><td class="m-cache">' + esc(x.d.dessinateur) + '</td>' +
          '<td class="mono m-cache">' + esc(x.d.livraison) + '</td><td>' + statutHtml(x.p) + '</td><td class="c">' + joHtml(x.d) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="vide" id="rien" hidden>Aucune fiche pour ' + esc(etat.personne) + '.</div>');
    function appliquer() {
      var vus = 0; tous('.tab-s tbody tr').forEach(function (r) { r.hidden = etat.masquerFaits && r.getAttribute('data-f') === '1'; if (!r.hidden) vus++; });
      $('rien').hidden = vus > 0;
    }
    tous('.pc').forEach(function (b) { b.onclick = function () { etat.personne = b.getAttribute('data-p'); try { localStorage.setItem('pmx-suivi-personne', etat.personne); } catch (e) {} ecranPersonne(); }; });
    $('mf').onchange = function () { etat.masquerFaits = this.checked; appliquer(); };
    tous('tr[data-h]').forEach(function (r) { r.onclick = function () { location.hash = r.getAttribute('data-h'); }; });
    appliquer();
  }

  /* =================== ARCHIVES (bureau d'étude) =================== */
  function ecranArchives() {
    var l = D.archive.slice().sort(function (a, b) { return (a.archive || '') < (b.archive || '') ? 1 : -1; });
    cadre('archives', '<input class="search" id="q" type="search" placeholder="Chercher dans les archives">',
      '<div id="liste">' + (l.length ? l.map(function (d) {
        return '<a class="item ok" data-t="' + esc((d.reference + ' ' + d.client).toLowerCase()) + '" href="' + lienDossier(d) + '">' +
          '<span class="l1"><span class="ref">' + refHtml(d.reference) + '</span><span class="badge gris">archivé ' + esc(quand(d.archive, true)) + '</span></span>' +
          '<span class="sub">' + esc(d.client) + ' · livraison ' + esc(d.livraison) + ' · ' + d.postes.length + ' fiches</span></a>';
      }).join('') : '<div class="vide">Aucun dossier archivé.</div>') + '</div>');
    $('q').oninput = function () { var q = this.value.trim().toLowerCase(); tous('#liste .item').forEach(function (c) { c.hidden = q && c.getAttribute('data-t').indexOf(q) < 0; }); };
  }

  /* ---------- compte ---------- */
  function ecranMoi() {
    cadre('', '', '<div class="menu"><h3 style="margin:0">' + esc(A.session().prenom) + '</h3>' +
      '<button class="btn sec" id="rel">Recharger les données</button>' +
      '<button class="btn sec" id="qui">Changer de profil</button>' +
      (A.demo() ? '<button class="btn sec" id="zero">Remettre la démo à zéro</button>' : '') +
      '<button class="btn danger" id="out">Se déconnecter</button>' +
      '<p class="mute petit">Version ' + esc(C.VERSION) + (A.demo() ? ' · mode démo' : '') + ' · <a href="' + esc(C.HUB) + '">Retour au hub</a></p></div>');
    $('rel').onclick = function () { recharger(true); };
    $('qui').onclick = ecranQui;
    if ($('zero')) $('zero').onclick = function () { if (confirm('Effacer toutes les saisies faites en démo ?')) { window.PMX_SIMU.remettreAZero(); recharger(true); } };
    $('out').onclick = function () { A.deconnecter(); D = null; location.hash = ''; ecranCode(); };
  }

  /* ---------- navigation ---------- */
  function route() {
    var s = A.session();
    if (!s.jeton) return ecranCode();
    if (!D) return recharger(false);
    if (!s.prenom || D.bureau.indexOf(s.prenom) < 0) return ecranQui();
    var pan = document.querySelector('.panneau'); if (pan) pan.remove();
    var h = location.hash.replace(/^#\/?/, ''), m, dr = droits();
    window.scrollTo(0, 0);
    if (depuisHub) {   // lien du hub : ?dossier=N
      var x = D.dossiers.concat(D.archive).filter(function (y) { return decoupe(y.reference).num === depuisHub; })[0];
      etat.q = depuisHub; depuisHub = '';
      if (x) { history.replaceState(null, '', lienDossier(x)); return ecranDossier(x.cle); }
    }
    if ((m = h.match(/^dossier\/(.+)$/))) return ecranDossier(decodeURIComponent(m[1]));
    if (h === 'moi') return ecranMoi();
    if (dr.onglets.indexOf(h) < 0) { h = dr.onglets[0]; history.replaceState(null, '', '#/' + h); }
    return ({ tableau: ecranTableau, suivi: ecranSuivi, operateur: ecranOperateur, dossier: function () { ecranDossier(''); }, personne: ecranPersonne, archives: ecranArchives })[h]();
  }
  function recharger(msg) {
    if (!D) app.innerHTML = '<p class="mute centre" style="padding:40px">Chargement…</p>';
    A.charger().then(function (d) { D = d; route(); if (msg) toast('Données à jour'); })
      .catch(function (e) { if (e.code === 'code') { A.deconnecter(); ecranCode('Le code a changé, saisis le nouveau.'); } else app.innerHTML = '<div class="vide" style="margin:20px">' + esc(e.message) + '<br><button class="btn" onclick="location.reload()">Réessayer</button></div>'; });
  }
  window.addEventListener('hashchange', route);
  route();
})();
