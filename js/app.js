/* =====================================================================
   pmx-suivi · app.js — écrans (même look que l'appli Atelier r4)
     #/tableau          vue d'ensemble : retards, à faire par poste, livraisons, dernières actions
     #/dossiers         grille dossiers x postes (filtres poste / retard / recherche)
     #/dossier/CLE      fiche dossier : valider un poste, confier à un opérateur, archiver
     #/operateurs       charge par opérateur
     #/archives         dossiers terminés
     #/moi              compte, démo
   ===================================================================== */
(function () {
  'use strict';

  var A = window.PMX_API, C = window.PMX_CONFIG, app = document.getElementById('app');
  var D = null;
  var etat = { q: new URLSearchParams(location.search).get('dossier') || '', poste: '', quand: 'tous' };
  var ORDRE_POSTES = ['Chassis', 'Meca', 'Bender', 'Peinture', 'Montage', 'Calepinage', 'Plan de Pose'];

  /* ---------- outils ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function tous(sel) { return [].slice.call(document.querySelectorAll(sel)); }
  function dateDe(s) { var m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
  function jours(s) { var d = dateDe(s); if (!d) return null; var t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 864e5); }
  function urgence(d) { if (termine(d)) return 'fini'; var j = jours(d.livraison); return j == null ? 'ok' : j < 0 ? 'res' : j <= 3 ? 'np' : 'ok'; }
  function texteJours(s) { var j = jours(s); return j == null ? '' : j < 0 ? 'Retard ' + (-j) + ' j' : j === 0 ? "Aujourd'hui" : 'J-' + j; }
  function quand(iso) {
    if (!iso) return ''; var d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
    var j = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t) / 864e5);
    var h = ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2);
    return j === 0 ? "aujourd'hui " + h : j === -1 ? 'hier ' + h : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + h;
  }
  function fait(p) { return /^fait/i.test(String(p.statut).trim()); }
  function termine(d) { return d.postes.length > 0 && d.postes.every(fait); }
  function decoupe(ref) { var m = String(ref).match(/^(\d{5,})\s*(.*)$/); return m ? { num: m[1], nom: m[2] } : { num: '', nom: ref }; }
  function refHtml(ref) { var r = decoupe(ref); return (r.num ? '<span class="num">' + esc(r.num) + '</span> ' : '') + esc(r.nom); }
  function nomPoste(p) { return ({ Meca: 'Méca', Chassis: 'Châssis' })[p] || p; }
  function court(p) { return ({ Chassis: 'Châs.', Meca: 'Méca', Bender: 'Bend.', Peinture: 'Peint.', Montage: 'Mont.', Calepinage: 'Calep.', 'Plan de Pose': 'Pose' })[p] || p.slice(0, 5); }
  function listePostes() {
    var vus = {}; D.dossiers.concat(D.archive).forEach(function (d) { d.postes.forEach(function (p) { vus[p.fiche] = 1; }); });
    return Object.keys(vus).sort(function (a, b) {
      var i = ORDRE_POSTES.indexOf(a), j = ORDRE_POSTES.indexOf(b);
      return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b);
    });
  }
  function posteDe(d, nom) { return d.postes.filter(function (p) { return p.fiche === nom; })[0]; }
  function dossierDe(cle) { return D.dossiers.filter(function (x) { return x.cle === cle; })[0] || D.archive.filter(function (x) { return x.cle === cle; })[0]; }
  function parLivraison(l) { return l.slice().sort(function (a, b) { var x = jours(a.livraison), y = jours(b.livraison); return (x == null ? 1e4 : x) - (y == null ? 1e4 : y); }); }
  var tt; function toast(t) { var el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(tt); tt = setTimeout(function () { el.hidden = true; }, 2600); }

  /* ---------- accès ---------- */
  function gate(contenu) {
    app.innerHTML = '<div id="gate"><div class="gbg"></div><div class="gate-box"><img class="glogo" src="img/logo.png" alt="Publimax">' + contenu + '</div></div>';
  }
  function ecranCode(msg) {
    gate('<h2>Suivi de prod</h2><p class="gsub">Dossiers, postes et retards, sans toucher au tableur</p>' +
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
    gate('<h2>Qui es-tu ?</h2><p class="gsub">Ton choix signe chaque validation dans l\'historique.</p><div class="gcard"><div class="prenoms">' +
      D.bureau.map(function (p) { return '<button data-p="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div></div>');
    tous('.prenoms button').forEach(function (b) {
      b.onclick = function () { A.majSession({ prenom: b.getAttribute('data-p') }); if (location.hash !== '#/tableau') location.hash = '#/tableau'; else route(); };
    });
  }

  /* ---------- cadre commun ---------- */
  var ONGLETS = [['tableau', 'Tableau'], ['dossiers', 'Dossiers'], ['operateurs', 'Opérateurs'], ['archives', 'Archives']];
  /* Droits par profil (choisi sur l'écran « Qui es-tu ? »). Le faux serveur applique les mêmes règles.
       postes   : voit le détail des postes (fiches)     valider  : valide un poste / confie à un opérateur
       archiver : archive ou ressort un dossier          historique : voit qui a fait quoi */
  var DROITS = {
    'Opérateur':      { onglets: ['tableau', 'dossiers', 'operateurs'], postes: true, valider: true, archiver: false, historique: true },
    'Commerciaux':    { onglets: ['tableau', 'dossiers', 'archives'], postes: false, valider: false, archiver: false, historique: false },
    'Bureau d\'étude': { onglets: ['tableau', 'dossiers', 'operateurs', 'archives'], postes: true, valider: true, archiver: true, historique: true }
  };
  function droits() { return DROITS[A.session().prenom] || DROITS['Commerciaux']; }
  function etatFab(d) {   // état lisible sans détail des postes (pour les commerciaux)
    if (termine(d)) return { t: 'Prêt à livrer', c: 'fini' };
    if (d.postes.some(fait)) return { t: 'En fabrication', c: 'ac' };
    return { t: 'À lancer', c: 'gris' };
  }
  function cadre(onglet, haut, corps) {
    var s = A.session();
    app.innerHTML = '<div class="wrap large">' +
      '<header class="head"><div class="logos"><img src="img/logo.png" alt="Publimax"><h1>Suivi de prod</h1></div>' +
      '<div class="sync"><span class="dot ' + (D.horsLigne ? 'off' : 'on') + '"></span><span>' + (D.horsLigne ? 'Hors réseau' : A.demo() ? 'Démo · enregistré sur cet appareil' : 'À jour') + '</span>' +
      '<a class="qui" href="#/moi"><b>' + esc(s.prenom) + '</b> ▾</a></div></header>' +
      (A.demo() ? '<div class="demo-bar">Mode démo : dossiers fictifs. Les validations restent sur cet appareil, le vrai tableur n\'est pas touché.</div>' : '') +
      '<div class="top"><nav class="tabs">' + ONGLETS.filter(function (o) { return droits().onglets.indexOf(o[0]) >= 0; }).map(function (o) {
        return '<a class="tab' + (onglet === o[0] ? ' on' : '') + '" href="#/' + o[0] + '">' + o[1] + '</a>';
      }).join('') + '</nav>' + (haut || '') + '</div>' + corps + '</div>';
  }

  /* ---------- tableau de bord ---------- */
  function ecranTableau() {
    if (!droits().postes) return ecranTableauCom();
    var l = D.dossiers, postes = listePostes();
    var enRetard = l.filter(function (d) { return urgence(d) === 'res'; }).length;
    var proches = l.filter(function (d) { return urgence(d) === 'np'; }).length;
    var aFaire = 0, finis = l.filter(termine).length;
    l.forEach(function (d) { d.postes.forEach(function (p) { if (!fait(p)) aFaire++; }); });
    var parPoste = postes.map(function (p) {
      var a = 0, r = 0, sansOp = 0;
      l.forEach(function (d) { var x = posteDe(d, p); if (x && !fait(x)) { a++; if (urgence(d) === 'res') r++; if (!x.operateur) sansOp++; } });
      return { p: p, a: a, r: r, s: sansOp };
    }).filter(function (x) { return x.a > 0; });
    var max = Math.max.apply(null, parPoste.map(function (x) { return x.a; }).concat([1]));
    var prochaines = parLivraison(l.filter(function (d) { return !termine(d); })).slice(0, 6);

    cadre('tableau', '',
      '<div class="kpis big">' +
        '<a href="#/dossiers" data-q="tous"><b>' + l.length + '</b><span>Dossiers en cours</span></a>' +
        '<a class="res" href="#/dossiers" data-q="retard"><b>' + enRetard + '</b><span>En retard</span></a>' +
        '<a class="np" href="#/dossiers" data-q="proche"><b>' + proches + '</b><span>Livraison ≤ 3 jours</span></a>' +
        '<a class="ac" href="#/dossiers" data-q="tous"><b>' + aFaire + '</b><span>Postes à faire</span></a>' +
      '</div>' +
      (finis && droits().archiver ? '<a class="alerte ok" href="#/dossiers" data-q="finis">' + finis + ' dossier(s) terminé(s) à archiver ›</a>' : '') +
      '<div class="grille2">' +
        '<section class="carte"><h3>À faire par poste</h3>' + (parPoste.length ? parPoste.map(function (x) {
          return '<a class="barre" href="#/dossiers" data-p="' + esc(x.p) + '"><span class="nom">' + esc(nomPoste(x.p)) + '</span>' +
            '<span class="jauge"><i style="width:' + Math.round(100 * x.a / max) + '%"></i>' + (x.r ? '<i class="r" style="width:' + Math.round(100 * x.r / max) + '%"></i>' : '') + '</span>' +
            '<span class="n"><b>' + x.a + '</b>' + (x.r ? ' <em>' + x.r + ' en retard</em>' : '') + (x.s ? ' <small>' + x.s + ' sans opérateur</small>' : '') + '</span></a>';
        }).join('') : '<p class="mute">Rien à faire. Profites-en.</p>') + '</section>' +
        '<section class="carte"><h3>Prochaines livraisons</h3>' + prochaines.map(function (d) {
          var f = d.postes.filter(fait).length, u = urgence(d);
          return '<a class="ligne" href="#/dossier/' + encodeURIComponent(d.cle) + '"><span><b>' + refHtml(d.reference) + '</b><small>' + esc(d.client) + ' · ' + f + '/' + d.postes.length + ' postes</small></span>' +
            '<span class="badge ' + u + '">' + esc(texteJours(d.livraison)) + '</span></a>';
        }).join('') + '</section>' +
      '</div>' +
      '<section class="carte"><h3>Dernières actions</h3>' + historiqueHtml(D.historique.slice(0, 8), true) + '</section>');

    tous('[data-q]').forEach(function (a) { a.onclick = function () { etat.quand = a.getAttribute('data-q'); etat.poste = ''; etat.q = ''; }; });
    tous('[data-p]').forEach(function (a) { a.onclick = function () { etat.poste = a.getAttribute('data-p'); etat.quand = 'tous'; etat.q = ''; }; });
  }

  /* ---------- vues commerciaux : dates et état, sans le détail des postes ---------- */
  function ligneCom(d) {
    var e = etatFab(d), u = urgence(d);
    return '<a class="item ' + (u === 'fini' ? 'ok' : u) + '" data-u="' + u + '" data-t="' + esc((d.reference + ' ' + d.client + ' ' + d.commercial).toLowerCase()) + '" href="#/dossier/' + encodeURIComponent(d.cle) + '">' +
      '<span class="l1"><span class="ref">' + refHtml(d.reference) + '</span><span class="badge ' + (u === 'fini' ? 'fini' : u) + '">' + esc(u === 'fini' ? 'Prêt' : texteJours(d.livraison) || '—') + '</span></span>' +
      '<span class="sub">' + esc(d.client) + (d.commercial ? ' · ' + esc(d.commercial) : '') + ' · livraison ' + esc(d.livraison || '—') + '</span>' +
      '<span class="etat ' + e.c + '">' + esc(e.t) + '</span></a>';
  }
  function ecranTableauCom() {
    var l = D.dossiers;
    var enRetard = l.filter(function (d) { return urgence(d) === 'res'; }).length;
    var proches = l.filter(function (d) { return urgence(d) === 'np'; }).length;
    var prets = l.filter(termine);
    var prochaines = parLivraison(l.filter(function (d) { return !termine(d); })).slice(0, 8);
    cadre('tableau', '',
      '<div class="kpis big trois">' +
        '<a href="#/dossiers" data-q="tous"><b>' + l.length + '</b><span>Dossiers en cours</span></a>' +
        '<a class="res" href="#/dossiers" data-q="retard"><b>' + enRetard + '</b><span>En retard</span></a>' +
        '<a class="np" href="#/dossiers" data-q="proche"><b>' + proches + '</b><span>Livraison ≤ 3 jours</span></a>' +
      '</div>' +
      '<div class="grille2">' +
        '<section class="carte"><h3>Prochaines livraisons</h3>' + prochaines.map(function (d) {
          var e = etatFab(d);
          return '<a class="ligne" href="#/dossier/' + encodeURIComponent(d.cle) + '"><span><b>' + refHtml(d.reference) + '</b><small>' + esc(d.client) + ' · ' + esc(e.t) + '</small></span>' +
            '<span class="badge ' + urgence(d) + '">' + esc(texteJours(d.livraison)) + '</span></a>';
        }).join('') + '</section>' +
        '<section class="carte"><h3>Prêts à livrer</h3>' + (prets.length ? prets.map(function (d) {
          return '<a class="ligne" href="#/dossier/' + encodeURIComponent(d.cle) + '"><span><b>' + refHtml(d.reference) + '</b><small>' + esc(d.client) + '</small></span>' +
            '<span class="badge fini">livraison ' + esc(d.livraison) + '</span></a>';
        }).join('') : '<p class="mute">Aucun pour l\'instant.</p>') + '</section>' +
      '</div>');
    tous('[data-q]').forEach(function (a) { a.onclick = function () { etat.quand = a.getAttribute('data-q'); etat.q = ''; }; });
  }
  function ecranDossiersCom() {
    cadre('dossiers',
      '<div class="filtres"><input class="search" id="q" type="search" placeholder="N° de dossier, client ou commercial" value="' + esc(etat.q) + '">' +
      '<div class="chips">' + [['tous', 'Tous'], ['retard', 'En retard'], ['proche', '≤ 3 jours'], ['finis', 'Prêts à livrer']].map(function (c) {
        return '<button class="chip' + (etat.quand === c[0] ? ' on' : '') + '" data-c="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div></div>',
      '<div id="liste">' + parLivraison(D.dossiers).map(ligneCom).join('') + '</div><div class="vide" id="rien" hidden>Aucun dossier ne correspond.</div>');
    function appliquer() {
      var q = $('q').value.trim().toLowerCase(), vus = 0; etat.q = $('q').value;
      tous('#liste .item').forEach(function (c) {
        var u = c.getAttribute('data-u');
        c.hidden = (q && c.getAttribute('data-t').indexOf(q) < 0) || (etat.quand === 'retard' && u !== 'res') || (etat.quand === 'proche' && u !== 'np') || (etat.quand === 'finis' && u !== 'fini');
        if (!c.hidden) vus++;
      });
      $('rien').hidden = vus > 0;
    }
    $('q').oninput = appliquer;
    tous('.chip').forEach(function (b) { b.onclick = function () { etat.quand = b.getAttribute('data-c'); tous('.chip').forEach(function (x) { x.classList.toggle('on', x === b); }); appliquer(); }; });
    appliquer();
  }

  function historiqueHtml(h, avecDossier) {
    if (!h.length) return '<p class="mute">Rien pour l\'instant.</p>';
    return '<div class="histo">' + h.map(function (x) {
      return '<div class="h"><span class="quand">' + esc(quand(x.date)) + '</span><span>' +
        (avecDossier ? '<a href="#/dossier/' + encodeURIComponent(x.cle) + '">' + esc(decoupe(x.reference).num || x.reference) + '</a> · ' : '') +
        '<b>' + esc(x.quoi.replace(/^(\S+)/, function (m) { return nomPoste(m); })) + '</b>' + (x.par ? ' par ' + esc(x.par) : '') +
        ' <small>(' + esc(x.qui) + ')</small></span></div>';
    }).join('') + '</div>';
  }

  /* ---------- grille des dossiers ---------- */
  function ecranDossiers() {
    if (!droits().postes) return ecranDossiersCom();
    if (etat.quand === 'finis' && !droits().archiver) etat.quand = 'tous';
    var postes = listePostes(), l = parLivraison(D.dossiers);
    var cols = postes.filter(function (p) { return D.dossiers.some(function (d) { return posteDe(d, p); }); });
    cadre('dossiers',
      '<div class="filtres"><input class="search" id="q" type="search" placeholder="N° de dossier, client ou commercial" value="' + esc(etat.q) + '">' +
      '<div class="chips">' + [['tous', 'Tous'], ['retard', 'En retard'], ['proche', '≤ 3 jours'], ['finis', 'Terminés']].map(function (c) {
        return '<button class="chip' + (etat.quand === c[0] ? ' on' : '') + '" data-c="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="postes-choix"><button class="pc' + (etat.poste ? '' : ' on') + '" data-p="">Tous les postes</button>' + cols.map(function (p) {
        return '<button class="pc' + (etat.poste === p ? ' on' : '') + '" data-p="' + esc(p) + '">' + esc(nomPoste(p)) + '</button>';
      }).join('') + '</div></div>',
      '<div class="table-zone"><table class="grille"><thead><tr><th class="g-ref">Dossier</th><th>Livraison</th>' + cols.map(function (p) {
        return '<th class="g-p" data-col="' + esc(p) + '" title="' + esc(nomPoste(p)) + '">' + esc(court(p)) + '</th>';
      }).join('') + '<th>Avancement</th></tr></thead><tbody>' + l.map(function (d) {
        var f = d.postes.filter(fait).length, t = d.postes.length, u = urgence(d);
        return '<tr class="' + u + '" data-u="' + u + '" data-cle="' + esc(d.cle) + '" data-t="' + esc((d.reference + ' ' + d.client + ' ' + d.commercial).toLowerCase()) + '"' +
          ' data-af="|' + esc(d.postes.filter(function (p) { return !fait(p); }).map(function (p) { return p.fiche; }).join('|')) + '|">' +
          '<td class="g-ref"><a href="#/dossier/' + encodeURIComponent(d.cle) + '"><b>' + refHtml(d.reference) + '</b><small>' + esc(d.client) + '</small></a></td>' +
          '<td><span class="badge ' + u + '">' + esc(u === 'fini' ? 'Terminé' : texteJours(d.livraison) || '—') + '</span><small class="d">' + esc(d.livraison) + '</small></td>' +
          cols.map(function (p) {
            var x = posteDe(d, p);
            if (!x) return '<td class="g-p"><span class="pt vide">·</span></td>';
            return '<td class="g-p" data-col="' + esc(p) + '"><button class="pt ' + (fait(x) ? 'fait' : 'af') + '" data-cle="' + esc(d.cle) + '" data-f="' + esc(p) + '" title="' +
              esc(nomPoste(p) + ' : ' + (fait(x) ? 'fait' : 'à faire') + (x.operateur ? ' · ' + x.operateur : '')) + '">' +
              (fait(x) ? '✓' : '') + '<small>' + esc(x.operateur ? x.operateur.slice(0, 3) : '') + '</small></button></td>';
          }).join('') +
          '<td><span class="prog"><span class="bar"><i style="width:' + (t ? Math.round(100 * f / t) : 0) + '%"></i></span>' + f + '/' + t + '</span></td></tr>';
      }).join('') + '</tbody></table></div><div class="vide" id="rien" hidden>Aucun dossier ne correspond.</div>' +
      '<p class="mute petit">Clique sur une case pour valider ou remettre à faire un poste. Orange : à faire. Vert : fait. Les 3 lettres : l\'opérateur.</p>');

    function appliquer() {
      var q = $('q').value.trim().toLowerCase(), vus = 0; etat.q = $('q').value;
      tous('.grille tbody tr').forEach(function (r) {
        var u = r.getAttribute('data-u');
        r.hidden = (q && r.getAttribute('data-t').indexOf(q) < 0) ||
          (etat.quand === 'retard' && u !== 'res') || (etat.quand === 'proche' && u !== 'np') || (etat.quand === 'finis' && u !== 'fini') ||
          (etat.poste && r.getAttribute('data-af').indexOf('|' + etat.poste + '|') < 0);
        if (!r.hidden) vus++;
      });
      tous('[data-col]').forEach(function (c) { c.classList.toggle('sel', !!etat.poste && c.getAttribute('data-col') === etat.poste); });
      $('rien').hidden = vus > 0;
    }
    $('q').oninput = appliquer;
    tous('.chip').forEach(function (b) { b.onclick = function () { etat.quand = b.getAttribute('data-c'); tous('.chip').forEach(function (x) { x.classList.toggle('on', x === b); }); appliquer(); }; });
    tous('.pc').forEach(function (b) { b.onclick = function () { etat.poste = b.getAttribute('data-p'); tous('.pc').forEach(function (x) { x.classList.toggle('on', x === b); }); appliquer(); }; });
    tous('button.pt').forEach(function (b) {
      if (!droits().valider) { b.disabled = true; return; }
      b.onclick = function () {
        var d = dossierDe(b.getAttribute('data-cle')), p = posteDe(d, b.getAttribute('data-f'));
        basculer(d, p, function () { ecranDossiers(); });
      };
    });
    appliquer();
  }

  /* ---------- actions ---------- */
  function basculer(d, p, ensuite) {
    var versFait = !fait(p);
    var msg = decoupe(d.reference).num + ' · ' + nomPoste(p.fiche) + ' : ' + (versFait ? 'marquer FAIT' : 'remettre À FAIRE') + (versFait && p.operateur ? ' (par ' + p.operateur + ')' : '') + ' ?';
    if (!confirm(msg)) return;
    envoyer({ a: 'poste', cle: d.cle, fiche: p.fiche, statut: versFait ? 'Fait' : 'A faire' }, versFait ? nomPoste(p.fiche) + ' validé' : nomPoste(p.fiche) + ' remis à faire', ensuite);
  }
  function envoyer(obj, ok, ensuite) {
    A.action(obj).then(function (r) {
      if (r.etat) { D = Object.assign(r.etat, { horsLigne: false }); }
      else if (r.dossier) {
        D.dossiers = D.dossiers.map(function (x) { return x.cle === r.dossier.cle ? r.dossier : x; });
        if (r.historique) D.historique = r.historique;
      }
      A.garderCache(D); toast(ok); if (ensuite) ensuite();
    }).catch(function (e) { toast('Pas enregistré : ' + e.message); });
  }

  /* ---------- fiche dossier ---------- */
  function ecranDossier(cle) {
    var d = dossierDe(cle);
    if (!d) { cadre('dossiers', '', '<div class="vide">Dossier introuvable.<br><a href="#/dossiers">‹ Retour aux dossiers</a></div>'); return; }
    var archive = !!d.archive, f = d.postes.filter(fait).length, t = d.postes.length, u = urgence(d), num = decoupe(d.reference).num;
    var h = D.historique.filter(function (x) { return x.cle === d.cle; }), dr = droits(), e = etatFab(d);
    cadre(archive ? 'archives' : 'dossiers', '<a class="btn sec small" href="#/' + (archive ? 'archives' : 'dossiers') + '" style="align-self:flex-start">‹ ' + (archive ? 'Archives' : 'Dossiers') + '</a>',
      '<div class="fd"><div class="ref">' + refHtml(d.reference) + '</div><div class="cli">' + esc(d.client) + (d.commercial ? ' · ' + esc(d.commercial) : '') + '</div>' +
      '<div class="livr ' + (u === 'fini' ? 'ok' : u) + '"><div><span>Livraison</span><b>' + esc(d.livraison || '—') + '</b></div><div class="j">' + esc(archive ? 'Archivé' : u === 'fini' ? 'Terminé' : texteJours(d.livraison)) + '</div></div>' +
      (dr.postes ? '<div class="prog"><span class="bar"><i style="width:' + (t ? Math.round(100 * f / t) : 0) + '%"></i></span>' + f + '/' + t + ' postes</div>' :
        '<div class="etat grand ' + (archive ? 'fini' : e.c) + '">' + esc(archive ? 'Archivé' : e.t) + '</div>') +
      '<div class="actions">' + (num ? '<a class="btn sec" href="' + esc(C.ATELIER) + '?dossier=' + encodeURIComponent(num) + '" target="_blank" rel="noopener">Photos (appli Atelier) ↗</a>' : '') +
      (d.lien ? '<a class="btn sec" href="' + esc(d.lien) + '" target="_blank" rel="noopener">Dossier ↗</a>' : '') +
      (!dr.archiver ? '' : archive ? '<button class="btn sec" id="restaurer">Ressortir des archives</button>' : termine(d) ? '<button class="btn" id="archiver">Archiver le dossier</button>' : '') + '</div></div>' +
      (!dr.postes ? '' : '<div class="ray">Postes</div><div class="postes">' + d.postes.map(function (p, i) {
        return '<div class="poste' + (fait(p) ? ' fait' : '') + '"><div><b>' + esc(nomPoste(p.fiche)) + '</b><small>' + (fait(p) ? 'Fait ' + esc(quand(p.date)) : 'À faire') + '</small></div>' +
          '<div class="pctl">' + (archive || !dr.valider ? (p.operateur ? '<span class="tag">' + esc(p.operateur) + '</span>' : '') :
          '<select data-i="' + i + '" aria-label="Opérateur"><option value="">— opérateur —</option>' + D.operateurs.map(function (o) {
            return '<option' + (o === p.operateur ? ' selected' : '') + '>' + esc(o) + '</option>';
          }).join('') + '</select><button class="btn ' + (fait(p) ? 'sec' : '') + '" data-v="' + i + '">' + (fait(p) ? 'Remettre à faire' : 'Valider ✓') + '</button>') + '</div></div>';
      }).join('') + '</div>') +
      (dr.historique ? '<div class="ray">Historique du dossier</div><section class="carte">' + historiqueHtml(h, false) + '</section>' : ''));

    var ici = function () { ecranDossier(cle); };
    tous('select[data-i]').forEach(function (s) {
      s.onchange = function () {
        var p = d.postes[+s.getAttribute('data-i')];
        envoyer({ a: 'poste', cle: d.cle, fiche: p.fiche, operateur: s.value }, s.value ? nomPoste(p.fiche) + ' confié à ' + s.value : 'Opérateur retiré', ici);
      };
    });
    tous('button[data-v]').forEach(function (b) { b.onclick = function () { basculer(d, d.postes[+b.getAttribute('data-v')], ici); }; });
    if ($('archiver')) $('archiver').onclick = function () {
      if (confirm('Archiver ' + d.reference + ' ? Il quitte la liste des dossiers en cours.')) envoyer({ a: 'archiver', cle: d.cle }, 'Dossier archivé', function () { location.hash = '#/dossiers'; });
    };
    if ($('restaurer')) $('restaurer').onclick = function () { envoyer({ a: 'restaurer', cle: d.cle }, 'Dossier ressorti', ici); };
  }

  /* ---------- opérateurs ---------- */
  function ecranOperateurs() {
    var lundi = new Date(); lundi.setHours(0, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
    var sansOp = [];
    var fiches = D.operateurs.map(function (o) {
      var enCours = [], semaine = 0, total = 0;
      D.dossiers.concat(D.archive).forEach(function (d) {
        d.postes.forEach(function (p) {
          if (p.operateur !== o) return;
          if (fait(p)) { total++; if (p.date && new Date(p.date) >= lundi) semaine++; }
          else if (!d.archive) enCours.push({ d: d, p: p });
        });
      });
      enCours.sort(function (a, b) { return (jours(a.d.livraison) || 0) - (jours(b.d.livraison) || 0); });
      return { o: o, enCours: enCours, semaine: semaine, total: total };
    });
    D.dossiers.forEach(function (d) { d.postes.forEach(function (p) { if (!fait(p) && !p.operateur) sansOp.push({ d: d, p: p }); }); });
    var max = Math.max.apply(null, fiches.map(function (x) { return x.enCours.length; }).concat([1]));

    function ligne(x) {
      var u = urgence(x.d);
      return '<a class="ligne" href="#/dossier/' + encodeURIComponent(x.d.cle) + '"><span><b>' + esc(nomPoste(x.p.fiche)) + '</b> · ' + refHtml(x.d.reference) + '</span>' +
        '<span class="badge ' + u + '">' + esc(texteJours(x.d.livraison)) + '</span></a>';
    }
    cadre('operateurs', '',
      '<div class="grille-op">' + fiches.map(function (f) {
        return '<section class="carte op"><div class="op-t"><h3>' + esc(f.o) + '</h3><span class="mute">' + f.semaine + ' fait(s) cette semaine</span></div>' +
          '<div class="jauge"><i style="width:' + Math.round(100 * f.enCours.length / max) + '%"></i></div>' +
          '<p class="petit"><b>' + f.enCours.length + '</b> poste(s) confié(s), à faire</p>' + f.enCours.map(ligne).join('') + '</section>';
      }).join('') + '</div>' +
      '<div class="ray">Postes à faire sans opérateur <span>' + sansOp.length + '</span></div><section class="carte">' +
      (sansOp.length ? parLivraison(sansOp.map(function (x) { return x.d; })).filter(function (d, i, a) { return a.indexOf(d) === i; }).map(function (d) {
        return sansOp.filter(function (x) { return x.d === d; }).map(ligne).join('');
      }).join('') : '<p class="mute">Tout est attribué.</p>') + '</section>' +
      '<p class="mute petit">« Cette semaine » = depuis lundi. On confie un poste depuis la fiche du dossier.</p>');
  }

  /* ---------- archives ---------- */
  function ecranArchives() {
    var l = D.archive.slice().sort(function (a, b) { return (a.archive || '') < (b.archive || '') ? 1 : -1; });
    cadre('archives', '<input class="search" id="q" type="search" placeholder="Chercher dans les archives">',
      '<div id="liste">' + (l.length ? l.map(function (d) {
        return '<a class="item ok" data-t="' + esc((d.reference + ' ' + d.client).toLowerCase()) + '" href="#/dossier/' + encodeURIComponent(d.cle) + '">' +
          '<span class="l1"><span class="ref">' + refHtml(d.reference) + '</span><span class="badge gris">archivé ' + esc(quand(d.archive)) + '</span></span>' +
          '<span class="sub">' + esc(d.client) + ' · livraison ' + esc(d.livraison) + ' · ' + d.postes.length + ' postes</span></a>';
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
    if ($('zero')) $('zero').onclick = function () { if (confirm('Effacer toutes les validations faites en démo ?')) { window.PMX_SIMU.remettreAZero(); recharger(true); } };
    $('out').onclick = function () { A.deconnecter(); D = null; location.hash = ''; ecranCode(); };
  }

  /* ---------- navigation ---------- */
  function route() {
    var s = A.session();
    if (!s.jeton) return ecranCode();
    if (!D) return recharger(false);
    if (!s.prenom || D.bureau.indexOf(s.prenom) < 0) return ecranQui();
    var h = location.hash.replace(/^#/, ''), m;
    window.scrollTo(0, 0);
    if ((m = h.match(/^\/dossier\/(.+)$/))) return ecranDossier(decodeURIComponent(m[1]));
    var ong = h.replace(/^\//, '');
    if (ONGLETS.some(function (o) { return o[0] === ong; }) && droits().onglets.indexOf(ong) < 0) { history.replaceState(null, '', '#/tableau'); return ecranTableau(); }
    if (h === '/dossiers' || etat.q && !h) { if (!h) history.replaceState(null, '', '#/dossiers'); return ecranDossiers(); }
    if (h === '/operateurs') return ecranOperateurs();
    if (h === '/archives') return ecranArchives();
    if (h === '/moi') return ecranMoi();
    return ecranTableau();
  }
  function recharger(msg) {
    if (!D) app.innerHTML = '<p class="mute centre" style="padding:40px">Chargement…</p>';
    A.charger().then(function (d) { D = d; route(); if (msg) toast('Données à jour'); })
      .catch(function (e) { if (e.code === 'code') { A.deconnecter(); ecranCode('Le code a changé, saisis le nouveau.'); } else app.innerHTML = '<div class="vide" style="margin:20px">' + esc(e.message) + '<br><button class="btn" onclick="location.reload()">Réessayer</button></div>'; });
  }
  window.addEventListener('hashchange', route);
  route();
})();
