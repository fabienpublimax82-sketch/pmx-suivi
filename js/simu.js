/* =====================================================================
   pmx-suivi · simu.js — FAUX SERVEUR (mode démo)
   ---------------------------------------------------------------------
   Actif tant que PMX_CONFIG.API est vide. Imite le futur script Apps Script,
   au format du classeur Suivi_Production (onglet Detail : 1 ligne = 1 dossier x 1 fiche ;
   colonnes Horodatage, Client, Reference, Fiche, Dessinateur, Commercial, Date livraison,
   Statut, Operateur, Début le, Date validation, Temps Globale, Temps Usinage).
   Tout est FICTIF. Les saisies restent dans CE navigateur (localStorage).
   Code de démo : 1234.
   ===================================================================== */
(function () {
  'use strict';

  var CODE_DEMO = '1234', CLE = 'pmx-suivi-simu-2';
  var BUREAU = ['Opérateur', 'Commerciaux', 'Bureau d\'étude'];   // choix de l'écran « Qui es-tu ? »
  var STATUTS = ['A faire', 'En cours', 'Fait'];

  function jour(dec) {
    var d = new Date(); d.setDate(d.getDate() + dec);
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  }
  function iso(dec, h) { var d = new Date(); d.setDate(d.getDate() + dec); d.setHours(h || 9, 0, 0, 0); return d.toISOString(); }

  /* postes : 'Meca' = à faire ; 'Meca:Hugo' = en cours (Hugo) ; 'Meca:Hugo:-2:90:22' = fait il y a 2 j, 90 min dont 22 d'usinage */
  function dossier(client, ref, livr, commercial, dessinateur, cree, postes) {
    return { cle: client + '|' + ref, client: client, reference: ref, livraison: jour(livr), commercial: commercial, dessinateur: dessinateur,
      horodatage: iso(cree, 11), lien: '', controles: [],
      postes: postes.map(function (p) {
        var x = p.split(':'), fait = x.length > 2, enCours = x.length === 2;
        return { fiche: x[0], statut: fait ? 'Fait' : enCours ? 'En cours' : 'A faire', operateur: x[1] || '',
          debut: x[1] ? iso(fait ? +x[2] - 1 : -1, 8) : '', date: fait ? iso(+x[2], 15) : '',
          tempsGlobal: fait ? +(x[3] || 60) : 0, tempsUsinage: fait ? +(x[4] || 0) : 0 };
      }) };
  }

  function depart() {
    var d = {
      operateurs: ['Hugo', 'Lucas', 'Nathan', 'Théo', 'Yanis'],
      commerciaux: ['Marc', 'Julie', 'Karim'],
      dessinateurs: ['Paul', 'Inès'],
      bureau: BUREAU.slice(), statuts: STATUTS.slice(),
      dossiers: [
        dossier('BOULANGERIE DEMO', '269001 ENSEIGNE DRAPEAU', 2, 'Marc', 'Paul', -6, ['Meca:Hugo:-3:95:30', 'Bender:Théo', 'Peinture', 'Montage']),
        dossier('GARAGE FICTIF', '269002 TOTEM', 4, 'Julie', 'Inès', -8, ['Chassis:Lucas:-2:240:0', 'Meca:Hugo:-1:120:45', 'Peinture:Yanis']),
        dossier('PHARMACIE TEST', '269003 CROIX LED', -1, 'Marc', 'Paul', -12, ['Meca:Nathan:-4:60:18', 'Montage:Nathan']),
        dossier('RESTAURANT EXEMPLE', '269004 LETTRES DECOUPEES', 7, 'Karim', 'Inès', -3, ['Meca', 'Peinture']),
        dossier('OPTICIEN DEMO', '269005 CAISSON + VITRO', 9, 'Julie', 'Paul', -2, ['Meca', 'Bender', 'Calepinage', 'Plan de Pose']),
        dossier('BOUCHERIE FICTIVE', '269006 LETTRES BOITIERS', 1, 'Marc', 'Inès', -10, ['Meca:Hugo:-5:150:55', 'Bender:Théo:-3:80:0', 'Peinture:Yanis:-2:110:0', 'Montage:Lucas']),
        dossier('CAVE A VINS TEST', '269007 PANNEAU DIBOND', 12, 'Karim', 'Paul', -1, ['Meca', 'Calepinage']),
        dossier('AUTO-ECOLE DEMO', '269008 ENSEIGNE BANDEAU', -3, 'Julie', 'Inès', -15, ['Chassis:Lucas:-6:180:0', 'Meca:Hugo:-5:90:22', 'Peinture:Yanis', 'Montage', 'Plan de Pose']),
        dossier('FLEURISTE EXEMPLE', '269009 VITROPHANIE', 3, 'Marc', 'Paul', -4, ['Calepinage:Nathan:-1:45:0', 'Plan de Pose']),
        dossier('HOTEL FICTIF', '269010 TOTEM DOUBLE FACE', 18, 'Karim', 'Inès', -1, ['Chassis', 'Meca', 'Peinture', 'Montage', 'Plan de Pose']),
        dossier('SALON DEMO', '269011 CAISSON LUMINEUX', 6, 'Julie', 'Paul', -5, ['Meca:Nathan:-1:75:25', 'Bender', 'Montage']),
        dossier('MAGASIN TEST', '269012 LETTRES PVC', 0, 'Marc', 'Inès', -9, ['Meca:Hugo:-2:100:35', 'Peinture:Yanis:-1:90:0', 'Montage:Théo'])
      ],
      archive: [
        dossier('BAR EXEMPLE', '268990 ENSEIGNE DRAPEAU', -9, 'Karim', 'Paul', -25, ['Meca:Hugo:-14:85:28', 'Peinture:Yanis:-12:120:0', 'Montage:Lucas:-10:200:0']),
        dossier('CLINIQUE DEMO', '268985 SIGNALETIQUE', -15, 'Julie', 'Inès', -30, ['Meca:Nathan:-20:70:20', 'Calepinage:Nathan:-19:40:0', 'Plan de Pose:Théo:-17:60:0'])
      ],
      historique: []
    };
    d.dossiers[5].controles = [{ date: iso(-1, 16), qui: 'Bureau d\'étude', resultat: 'Réserve', texte: 'Lettre « O » rayée, à reprendre avant montage' }];
    d.dossiers[1].controles = [{ date: iso(-1, 11), qui: 'Bureau d\'étude', resultat: 'OK', texte: 'Châssis conforme au plan' }];
    d.archive.forEach(function (x) { x.archive = iso(-8); x.controles = [{ date: iso(-11, 10), qui: 'Bureau d\'étude', resultat: 'OK', texte: 'Contrôle final avant livraison' }]; });
    d.dossiers.concat(d.archive).forEach(function (x) {
      x.postes.forEach(function (p) { if (p.date) d.historique.push({ date: p.date, qui: 'Opérateur', cle: x.cle, reference: x.reference, quoi: p.fiche + ' fait', par: p.operateur }); });
    });
    trier(d);
    return d;
  }
  function trier(d) { d.historique.sort(function (a, b) { return a.date < b.date ? 1 : -1; }); d.historique = d.historique.slice(0, 300); }

  function lireEtat() {
    try { var x = JSON.parse(localStorage.getItem(CLE)); if (x && x.dossiers) { x.bureau = BUREAU.slice(); return x; } } catch (e) {}
    return depart();
  }
  function ecrire(d) { localStorage.setItem(CLE, JSON.stringify(d)); }

  function err(m) { return Promise.reject(Object.assign(new Error(m === 'code' ? 'Code refusé' : m), { code: m })); }
  function lent(x) { return new Promise(function (ok) { setTimeout(function () { ok(JSON.parse(JSON.stringify(x))); }, 200); }); }
  function jetonOk(j) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(window.PMX_CONFIG.SEL + CODE_DEMO)).then(function (h) {
      return [].map.call(new Uint8Array(h), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('') === j;
    });
  }

  function get(p, j) {
    return jetonOk(j).then(function (ok) {
      if (!ok) return err('code');
      if (p.a === 'init') return lent(lireEtat());
      return err('action inconnue');
    });
  }

  function post(b) {
    return jetonOk(b.j).then(function (ok) {
      if (!ok) return err('code');
      var d = lireEtat();
      if (d.bureau.indexOf(b.qui) < 0) return err('profil inconnu');
      // mêmes droits que l'appli (le vrai serveur devra faire pareil)
      if (b.a === 'poste' && b.qui === 'Commerciaux') return err('les commerciaux ne modifient pas les fiches');
      if ((b.a === 'archiver' || b.a === 'restaurer' || b.a === 'controle') && b.qui !== 'Bureau d\'étude') return err('réservé au bureau d\'étude');
      var x = d.dossiers.filter(function (y) { return y.cle === b.cle; })[0];
      var arch = d.archive.filter(function (y) { return y.cle === b.cle; })[0];
      function trace(quoi, par) { d.historique.push({ date: new Date().toISOString(), qui: b.qui, cle: b.cle, reference: (x || arch).reference, quoi: quoi, par: par || '' }); trier(d); }

      if (b.a === 'poste') {
        if (!x) return err('dossier introuvable');
        var p = x.postes.filter(function (y) { return y.fiche === b.fiche; })[0];
        if (!p) return err('fiche introuvable');
        if (b.operateur && d.operateurs.indexOf(b.operateur) < 0) return err('opérateur inconnu');
        if (b.statut && STATUTS.indexOf(b.statut) < 0) return err('statut inconnu');
        var avant = p.statut;
        if (b.operateur != null) p.operateur = b.operateur;
        if (b.tempsGlobal != null) p.tempsGlobal = Math.max(0, Math.round(+b.tempsGlobal) || 0);
        if (b.tempsUsinage != null) p.tempsUsinage = Math.max(0, Math.round(+b.tempsUsinage) || 0);
        if (b.statut && b.statut !== avant) {
          p.statut = b.statut;
          if (b.statut === 'A faire') p.debut = '';
          else if (!p.debut) p.debut = new Date().toISOString();
          p.date = b.statut === 'Fait' ? new Date().toISOString() : '';
          trace(p.fiche + ' ' + (b.statut === 'Fait' ? 'fait' : b.statut === 'En cours' ? 'en cours' : 'remis à faire'), p.operateur);
        } else trace(p.fiche + ' mis à jour', p.operateur);
        ecrire(d); return lent({ ok: true, dossier: x, historique: d.historique });
      }
      if (b.a === 'controle') {
        var c = x || arch; if (!c) return err('dossier introuvable');
        c.controles = c.controles || [];
        c.controles.unshift({ date: new Date().toISOString(), qui: b.qui, resultat: b.resultat === 'OK' ? 'OK' : 'Réserve', texte: String(b.texte || '').slice(0, 300) });
        trace('Contrôle qualité ' + (b.resultat === 'OK' ? 'OK' : 'avec réserve')); ecrire(d); return lent({ ok: true, etat: d });
      }
      if (b.a === 'archiver') {
        if (!x) return err('dossier introuvable');
        d.dossiers = d.dossiers.filter(function (y) { return y !== x; }); x.archive = new Date().toISOString(); d.archive.unshift(x);
        trace('Dossier archivé'); ecrire(d); return lent({ ok: true, etat: d });
      }
      if (b.a === 'restaurer') {
        if (!arch) return err('dossier introuvable');
        d.archive = d.archive.filter(function (y) { return y !== arch; }); delete arch.archive; d.dossiers.push(arch);
        trace('Dossier ressorti des archives'); ecrire(d); return lent({ ok: true, etat: d });
      }
      return err('action inconnue');
    });
  }

  function remettreAZero() { localStorage.removeItem(CLE); }

  window.PMX_SIMU = { get: get, post: post, remettreAZero: remettreAZero, CODE: CODE_DEMO };
})();
