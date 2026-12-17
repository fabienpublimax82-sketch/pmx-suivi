/* =====================================================================
   pmx-suivi · simu.js — FAUX SERVEUR (mode démo)
   ---------------------------------------------------------------------
   Actif tant que PMX_CONFIG.API est vide. Imite le futur script Apps Script :
     - dossiers, opérateurs et personnes du bureau FICTIFS,
       au format de l'onglet Detail (1 ligne = 1 dossier x 1 poste) ;
     - les validations sont gardées dans CE navigateur (localStorage),
       rien n'est envoyé nulle part.
   Code de démo : 1234.
   ===================================================================== */
(function () {
  'use strict';

  var CODE_DEMO = '1234', CLE = 'pmx-suivi-simu';
  var BUREAU = ['Opérateur', 'Commerciaux', 'Bureau d\'étude'];   // choix de l'écran « Qui es-tu ? »

  function jour(dec) {
    var d = new Date(); d.setDate(d.getDate() + dec);
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  }
  function iso(dec, h) { var d = new Date(); d.setDate(d.getDate() + dec); d.setHours(h || 9, 0, 0, 0); return d.toISOString(); }

  // postes : 'Meca' = à faire, 'Meca:Hugo' = assigné, 'Meca:Hugo:-2' = fait par Hugo il y a 2 jours
  function dossier(client, ref, livr, commercial, postes) {
    return { cle: client + '|' + ref, client: client, reference: ref, livraison: jour(livr), commercial: commercial, lien: '',
      postes: postes.map(function (p) {
        var x = p.split(':'), fait = x.length > 2;
        return { fiche: x[0], statut: fait ? 'Fait' : 'A faire', operateur: x[1] || '', date: fait ? iso(+x[2], 10 + (x[1] || '').length % 6) : '' };
      }) };
  }

  function depart() {
    var d = {
      operateurs: ['Hugo', 'Lucas', 'Nathan', 'Théo', 'Yanis'],
      bureau: BUREAU.slice(),
      dossiers: [
        dossier('BOULANGERIE DEMO', '269001 ENSEIGNE DRAPEAU', 2, 'Commercial A', ['Meca:Hugo:-3', 'Bender:Théo', 'Peinture', 'Montage']),
        dossier('GARAGE FICTIF', '269002 TOTEM', 4, 'Commercial B', ['Chassis:Lucas:-2', 'Meca:Hugo:-1', 'Peinture:Yanis']),
        dossier('PHARMACIE TEST', '269003 CROIX LED', -1, 'Commercial A', ['Meca:Nathan:-4', 'Montage:Nathan']),
        dossier('RESTAURANT EXEMPLE', '269004 LETTRES DECOUPEES', 7, 'Commercial B', ['Meca', 'Peinture']),
        dossier('OPTICIEN DEMO', '269005 CAISSON + VITRO', 9, 'Commercial A', ['Meca', 'Bender', 'Calepinage', 'Plan de Pose']),
        dossier('BOUCHERIE FICTIVE', '269006 LETTRES BOITIERS', 1, 'Commercial B', ['Meca:Hugo:-5', 'Bender:Théo:-3', 'Peinture:Yanis:-2', 'Montage:Lucas']),
        dossier('CAVE A VINS TEST', '269007 PANNEAU DIBOND', 12, 'Commercial A', ['Meca', 'Calepinage']),
        dossier('AUTO-ECOLE DEMO', '269008 ENSEIGNE BANDEAU', -3, 'Commercial B', ['Chassis:Lucas:-6', 'Meca:Hugo:-5', 'Peinture:Yanis', 'Montage', 'Plan de Pose']),
        dossier('FLEURISTE EXEMPLE', '269009 VITROPHANIE', 3, 'Commercial A', ['Calepinage:Nathan:-1', 'Plan de Pose']),
        dossier('HOTEL FICTIF', '269010 TOTEM DOUBLE FACE', 18, 'Commercial B', ['Chassis', 'Meca', 'Peinture', 'Montage', 'Plan de Pose']),
        dossier('SALON DEMO', '269011 CAISSON LUMINEUX', 6, 'Commercial A', ['Meca:Nathan:-1', 'Bender', 'Montage']),
        dossier('MAGASIN TEST', '269012 LETTRES PVC', 0, 'Commercial B', ['Meca:Hugo:-2', 'Peinture:Yanis:-1', 'Montage:Théo'])
      ],
      archive: [
        dossier('BAR EXEMPLE', '268990 ENSEIGNE DRAPEAU', -9, 'Commercial A', ['Meca:Hugo:-14', 'Peinture:Yanis:-12', 'Montage:Lucas:-10']),
        dossier('CLINIQUE DEMO', '268985 SIGNALETIQUE', -15, 'Commercial B', ['Meca:Nathan:-20', 'Calepinage:Nathan:-19', 'Plan de Pose:Théo:-17'])
      ],
      historique: []
    };
    d.archive.forEach(function (x) { x.archive = iso(-8); });
    // l'historique de départ = les postes déjà faits
    d.dossiers.concat(d.archive).forEach(function (x) {
      x.postes.forEach(function (p) {
        if (p.date) d.historique.push({ date: p.date, qui: 'Bureau d\'étude', cle: x.cle, reference: x.reference, quoi: p.fiche + ' fait', par: p.operateur });
      });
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
      if (d.bureau.indexOf(b.qui) < 0) return err('personne inconnue');
      var x = d.dossiers.filter(function (y) { return y.cle === b.cle; })[0];
      var arch = d.archive.filter(function (y) { return y.cle === b.cle; })[0];
      function trace(quoi, par) { d.historique.push({ date: new Date().toISOString(), qui: b.qui, cle: b.cle, reference: (x || arch).reference, quoi: quoi, par: par || '' }); trier(d); }

      // mêmes droits que l'appli (le vrai serveur devra faire pareil)
      if (b.a === 'poste' && b.qui === 'Commerciaux') return err('les commerciaux ne valident pas les postes');
      if ((b.a === 'archiver' || b.a === 'restaurer') && b.qui !== 'Bureau d\'étude') return err('seul le bureau d\'étude archive');
      if (b.a === 'poste') {
        if (!x) return err('dossier introuvable');
        var p = x.postes.filter(function (y) { return y.fiche === b.fiche; })[0];
        if (!p) return err('poste introuvable');
        if (b.operateur != null && b.operateur !== '' && d.operateurs.indexOf(b.operateur) < 0) return err('opérateur inconnu');
        if (b.operateur != null && b.operateur !== p.operateur) { p.operateur = b.operateur; if (!b.statut) trace(p.fiche + (b.operateur ? ' confié à ' + b.operateur : ' : opérateur retiré')); }
        if (b.statut && b.statut !== p.statut) {
          p.statut = b.statut; p.date = b.statut === 'Fait' ? new Date().toISOString() : '';
          trace(p.fiche + (b.statut === 'Fait' ? ' fait' : ' remis à faire'), p.operateur);
        }
        ecrire(d); return lent({ ok: true, dossier: x, historique: d.historique });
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
