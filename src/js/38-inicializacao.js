// ================= inicialização =================
async function boot() {
  render();
  const local = () => {
    mode = 'local';
    const s = LS.get('og.data', null);
    if (s) COLS.forEach(c => (D[c] = s[c] || {}));
    render();
  };
  if (typeof claude === 'undefined' || !claude.use) {
    local();
    return;
  }
  claude
    .use('user')
    .then(async u => {
      userNS = u;
      if (u) {
        try {
          const m = await u.me();
          if (m && m.id) me = m;
          else if (m) me = { ...m, id: 'local' };
          ACC.owner = !!(m && m.isOwner);
          ACC.userAdmin = !!(m && (m.isOwner || m.canEdit));
        } catch (e) {}
      }
      ACC.idOk = true;
      schedule();
    })
    .catch(() => {
      ACC.idOk = true;
      schedule();
    });
  claude
    .use('assets')
    .then(a => {
      assets = protegeAssets(a);
    })
    .catch(() => {});
  claude
    .use('downloads')
    .then(x => {
      downloads = x;
    })
    .catch(() => {});
  const pdb = claude.use('db').catch(() => null);
  let r = await Promise.race([pdb, new Promise(ok => setTimeout(() => ok('t'), 12000))]);
  if (r === 't') {
    CONN.lento = true;
    render();
    r = await pdb;
    CONN.lento = false;
  }
  if (!r) {
    mode = 'semdb';
    render();
    return;
  }
  db = r;
  const got = GOT;
  const tm = setTimeout(() => {
    if (mode === 'loading') {
      mode = 'db';
      render();
    }
  }, 10000);
  COLS.forEach(c =>
    db.collection(c).onSnapshot(
      s => {
        const o = {};
        s.docs.forEach(d => {
          const v = d.data();
          o[d.id] = { ...v, id: v.id || d.id };
        });
        D[c] = o;
        if (!(s.metadata && s.metadata.fromCache && !s.docs.length)) got.add(c);
        if (got.size === COLS.length && mode === 'loading') {
          clearTimeout(tm);
          mode = 'db';
        }
        schedule();
      },
      err => {
        console.warn(c, err);
        // erro ao ler os usuários não conta como "carregado": o login continua exigido (loginGate espera)
        if (c !== 'contas') got.add(c);
        if (got.size === COLS.length) {
          clearTimeout(tm);
          mode = 'db';
        }
        schedule();
      }
    )
  );
}
boot();
