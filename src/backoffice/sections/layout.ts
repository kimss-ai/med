import type {
  BranchConfig,
  PartConfig,
  ParallaxLayerConfig,
  SocketConfig,
  WorldConfig,
} from '../../schemas/WorldSchema';

type OnChange = () => void;

function numInput(value: number, onInput: (v: number) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.step = 'any';
  input.value = String(value);
  input.addEventListener('input', () => onInput(Number(input.value)));
  return input;
}

function textInput(value: string, onInput: (v: string) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

function fieldNum(
  parent: HTMLElement,
  label: string,
  value: number,
  onInput: (v: number) => void
): void {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  wrap.appendChild(numInput(value, onInput));
  parent.appendChild(wrap);
}

function fieldText(
  parent: HTMLElement,
  label: string,
  value: string,
  onInput: (v: string) => void
): void {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  wrap.appendChild(textInput(value, onInput));
  parent.appendChild(wrap);
}

function makeTable(headers: string[]): { wrap: HTMLElement; table: HTMLTableElement; body: HTMLTableSectionElement } {
  const wrap = document.createElement('div');
  wrap.className = 'bo-table-wrap';
  const table = document.createElement('table');
  table.className = 'bo-table';
  const thead = document.createElement('thead');
  const tr = document.createElement('tr');
  headers.forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    tr.appendChild(th);
  });
  thead.appendChild(tr);
  table.appendChild(thead);
  const body = document.createElement('tbody');
  table.appendChild(body);
  wrap.appendChild(table);
  return { wrap, table, body };
}

export function renderLayout(
  panel: HTMLElement,
  cfg: WorldConfig,
  onChange: OnChange,
  remount: () => void
): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Layout & tuning';
  panel.appendChild(h);

  fieldText(panel, 'World ID', cfg.worldId, (v) => {
    cfg.worldId = v;
    onChange();
  });

  const top = document.createElement('div');
  top.className = 'bo-grid-2';
  panel.appendChild(top);
  fieldNum(top, 'World width', cfg.worldWidth, (v) => {
    cfg.worldWidth = v;
    onChange();
  });
  fieldNum(top, 'Character start X', cfg.characterStartX, (v) => {
    cfg.characterStartX = v;
    onChange();
  });
  fieldNum(top, 'Night destination X', cfg.nightDestinationX, (v) => {
    cfg.nightDestinationX = v;
    onChange();
  });
  fieldNum(top, 'Walk to fork (sec)', cfg.decor.walkToForkDurationSec, (v) => {
    cfg.decor.walkToForkDurationSec = v;
    onChange();
  });

  const h3a = document.createElement('h3');
  h3a.textContent = 'Assembly';
  panel.appendChild(h3a);
  fieldText(panel, 'Task ID', cfg.stage1_assembly.taskId, (v) => {
    cfg.stage1_assembly.taskId = v;
    onChange();
  });
  const rig = document.createElement('div');
  rig.className = 'bo-grid-3';
  panel.appendChild(rig);
  fieldNum(rig, 'Rig base X', cfg.stage1_assembly.rigBasePosition.x, (v) => {
    cfg.stage1_assembly.rigBasePosition.x = v;
    onChange();
  });
  fieldNum(rig, 'Rig base Y', cfg.stage1_assembly.rigBasePosition.y, (v) => {
    cfg.stage1_assembly.rigBasePosition.y = v;
    onChange();
  });
  const hints = document.createElement('div');
  hints.className = 'bo-grid-3';
  panel.appendChild(hints);
  fieldNum(hints, 'Hint tier1 (s)', cfg.stage1_assembly.hintTimersSeconds.tier1, (v) => {
    cfg.stage1_assembly.hintTimersSeconds.tier1 = v;
    onChange();
  });
  fieldNum(hints, 'Hint tier2 (s)', cfg.stage1_assembly.hintTimersSeconds.tier2, (v) => {
    cfg.stage1_assembly.hintTimersSeconds.tier2 = v;
    onChange();
  });
  fieldNum(hints, 'Hint tier3 (s)', cfg.stage1_assembly.hintTimersSeconds.tier3, (v) => {
    cfg.stage1_assembly.hintTimersSeconds.tier3 = v;
    onChange();
  });

  // Source asset for cut-from-one-image kit
  const sourceWrap = document.createElement('div');
  sourceWrap.className = 'bo-field';
  const sourceLab = document.createElement('label');
  sourceLab.textContent = 'sourceAsset (complete object art key)';
  sourceWrap.appendChild(sourceLab);
  const sourceInput = textInput(cfg.stage1_assembly.sourceAsset ?? '', (v) => {
    cfg.stage1_assembly.sourceAsset = v.trim() || undefined;
    onChange();
    remount();
  });
  sourceWrap.appendChild(sourceInput);
  panel.appendChild(sourceWrap);

  const sourceKey = cfg.stage1_assembly.sourceAsset ?? 'flashlightShell';
  const sourceRef = (cfg.art as unknown as Record<string, { anchors?: Array<{ id: string }> }>)[
    sourceKey
  ];
  const sourceAnchorIds = (sourceRef?.anchors ?? []).map((a) => a.id);

  // Sockets
  const h3s = document.createElement('h3');
  h3s.textContent = 'Sockets';
  panel.appendChild(h3s);
  const sockTable = makeTable(['id', 'anchorId', 'localX', 'localY', 'predecessor', 'radius', '']);
  panel.appendChild(sockTable.wrap);
  cfg.stage1_assembly.sockets.forEach((sock, i) => {
    const tr = document.createElement('tr');
    const cells: Array<HTMLElement> = [];
    const idTd = document.createElement('td');
    idTd.appendChild(
      textInput(sock.id, (v) => {
        sock.id = v;
        onChange();
      })
    );
    cells.push(idTd);

    const ancTd = document.createElement('td');
    const ancSel = document.createElement('select');
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = '(manual)';
    ancSel.appendChild(blank);
    for (const aid of sourceAnchorIds) {
      const opt = document.createElement('option');
      opt.value = aid;
      opt.textContent = aid;
      ancSel.appendChild(opt);
    }
    ancSel.value = sock.anchorId ?? '';
    ancSel.addEventListener('change', () => {
      const v = ancSel.value.trim();
      if (v) {
        sock.anchorId = v;
        delete sock.localX;
        delete sock.localY;
        delete sock.magneticRadiusPx;
      } else {
        delete sock.anchorId;
        sock.localX = sock.localX ?? 0;
        sock.localY = sock.localY ?? 0;
        sock.magneticRadiusPx = sock.magneticRadiusPx ?? 54;
      }
      onChange();
      remount();
    });
    ancTd.appendChild(ancSel);
    cells.push(ancTd);

    const lx = document.createElement('td');
    if (sock.anchorId) {
      lx.textContent = 'derived';
      lx.style.opacity = '0.6';
    } else {
      lx.appendChild(
        numInput(sock.localX ?? 0, (v) => {
          sock.localX = v;
          onChange();
        })
      );
    }
    cells.push(lx);
    const ly = document.createElement('td');
    if (sock.anchorId) {
      ly.textContent = 'derived';
      ly.style.opacity = '0.6';
    } else {
      ly.appendChild(
        numInput(sock.localY ?? 0, (v) => {
          sock.localY = v;
          onChange();
        })
      );
    }
    cells.push(ly);
    const pred = document.createElement('td');
    pred.appendChild(
      textInput(sock.requiredPredecessorId ?? '', (v) => {
        sock.requiredPredecessorId = v.trim() ? v.trim() : undefined;
        onChange();
      })
    );
    cells.push(pred);
    const rad = document.createElement('td');
    if (sock.anchorId) {
      rad.textContent = 'derived';
      rad.style.opacity = '0.6';
    } else {
      rad.appendChild(
        numInput(sock.magneticRadiusPx ?? 54, (v) => {
          sock.magneticRadiusPx = v;
          onChange();
        })
      );
    }
    cells.push(rad);
    const act = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'bo-btn bo-btn-sm bo-btn-danger';
    del.textContent = 'Del';
    del.addEventListener('click', () => {
      cfg.stage1_assembly.sockets.splice(i, 1);
      onChange();
      remount();
    });
    act.appendChild(del);
    cells.push(act);
    cells.forEach((c) => tr.appendChild(c));
    sockTable.body.appendChild(tr);
  });
  const sockActions = document.createElement('div');
  sockActions.className = 'bo-row-actions';
  const addSock = document.createElement('button');
  addSock.type = 'button';
  addSock.className = 'bo-btn bo-btn-sm';
  addSock.textContent = 'Add socket';
  addSock.addEventListener('click', () => {
    const unused = sourceAnchorIds.find(
      (id) => !cfg.stage1_assembly.sockets.some((s) => s.anchorId === id)
    );
    const s: SocketConfig = unused
      ? { id: unused, anchorId: unused }
      : {
          id: `socket_${cfg.stage1_assembly.sockets.length + 1}`,
          localX: 0,
          localY: 0,
          magneticRadiusPx: 54,
        };
    cfg.stage1_assembly.sockets.push(s);
    onChange();
    remount();
  });
  sockActions.appendChild(addSock);
  panel.appendChild(sockActions);

  // Parts
  const h3p = document.createElement('h3');
  h3p.textContent = 'Parts';
  panel.appendChild(h3p);
  const partTable = makeTable([
    'id',
    'socket',
    'homeX',
    'homeY',
    'rot',
    'prop',
    'worldX',
    'worldY',
    'peekX',
    'peekY',
    'propX',
    'propY',
    '',
  ]);
  panel.appendChild(partTable.wrap);
  cfg.stage1_assembly.parts.forEach((part, i) => {
    const tr = document.createElement('tr');
    const add = (el: HTMLElement) => tr.appendChild(el);

    const tdId = document.createElement('td');
    tdId.appendChild(
      textInput(part.id, (v) => {
        part.id = v;
        onChange();
      })
    );
    add(tdId);

    const tdSock = document.createElement('td');
    tdSock.appendChild(
      textInput(part.targetSocketId, (v) => {
        part.targetSocketId = v;
        onChange();
      })
    );
    add(tdSock);

    const tdHx = document.createElement('td');
    tdHx.appendChild(
      numInput(part.homeX, (v) => {
        part.homeX = v;
        onChange();
      })
    );
    add(tdHx);
    const tdHy = document.createElement('td');
    tdHy.appendChild(
      numInput(part.homeY, (v) => {
        part.homeY = v;
        onChange();
      })
    );
    add(tdHy);
    const tdRot = document.createElement('td');
    tdRot.appendChild(
      numInput(part.initialRotation, (v) => {
        part.initialRotation = v;
        onChange();
      })
    );
    add(tdRot);

    const tdProp = document.createElement('td');
    const sel = document.createElement('select');
    for (const p of ['rock', 'hollow_tree', 'branch', 'path', 'bush'] as const) {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = p;
      if (part.hidingSpot.prop === p) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      part.hidingSpot.prop = sel.value as PartConfig['hidingSpot']['prop'];
      onChange();
    });
    tdProp.appendChild(sel);
    add(tdProp);

    const tdWx = document.createElement('td');
    tdWx.appendChild(
      numInput(part.hidingSpot.worldX, (v) => {
        part.hidingSpot.worldX = v;
        onChange();
      })
    );
    add(tdWx);
    const tdWy = document.createElement('td');
    tdWy.appendChild(
      numInput(part.hidingSpot.worldY, (v) => {
        part.hidingSpot.worldY = v;
        onChange();
      })
    );
    add(tdWy);
    const tdPx = document.createElement('td');
    tdPx.appendChild(
      numInput(part.hidingSpot.peekOffset.x, (v) => {
        part.hidingSpot.peekOffset.x = v;
        onChange();
      })
    );
    add(tdPx);
    const tdPy = document.createElement('td');
    tdPy.appendChild(
      numInput(part.hidingSpot.peekOffset.y, (v) => {
        part.hidingSpot.peekOffset.y = v;
        onChange();
      })
    );
    add(tdPy);
    const tdPropX = document.createElement('td');
    tdPropX.appendChild(
      numInput(part.hidingSpot.propX ?? part.hidingSpot.worldX, (v) => {
        part.hidingSpot.propX = v;
        onChange();
      })
    );
    add(tdPropX);
    const tdPropY = document.createElement('td');
    tdPropY.appendChild(
      numInput(part.hidingSpot.propY ?? part.hidingSpot.worldY, (v) => {
        part.hidingSpot.propY = v;
        onChange();
      })
    );
    add(tdPropY);

    const act = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'bo-btn bo-btn-sm bo-btn-danger';
    del.textContent = 'Del';
    del.addEventListener('click', () => {
      cfg.stage1_assembly.parts.splice(i, 1);
      onChange();
      remount();
    });
    act.appendChild(del);
    add(act);

    partTable.body.appendChild(tr);
  });
  const partActions = document.createElement('div');
  partActions.className = 'bo-row-actions';
  const addPart = document.createElement('button');
  addPart.type = 'button';
  addPart.className = 'bo-btn bo-btn-sm';
  addPart.textContent = 'Add part';
  addPart.addEventListener('click', () => {
    const p: PartConfig = {
      id: `part_new_${cfg.stage1_assembly.parts.length + 1}`,
      targetSocketId: cfg.stage1_assembly.sockets[0]?.id ?? 'battery',
      homeX: 400,
      homeY: 500,
      initialRotation: 0,
      hidingSpot: {
        prop: 'bush',
        worldX: 400,
        worldY: 500,
        peekOffset: { x: 0, y: 0 },
      },
    };
    cfg.stage1_assembly.parts.push(p);
    onChange();
    remount();
  });
  partActions.appendChild(addPart);
  panel.appendChild(partActions);

  // Fork
  const h3f = document.createElement('h3');
  h3f.textContent = 'Fork';
  panel.appendChild(h3f);
  fieldNum(panel, 'Fork world X', cfg.stoppingPoint_fork.forkWorldX, (v) => {
    cfg.stoppingPoint_fork.forkWorldX = v;
    onChange();
  });
  const forkAnchorIds = (cfg.art.forkSign.anchors ?? []).map((a) => a.id);
  const forkTable = makeTable(['id', 'label', 'previewCameraX', 'signAnchorId', '']);
  panel.appendChild(forkTable.wrap);
  cfg.stoppingPoint_fork.branches.forEach((branch, i) => {
    const tr = document.createElement('tr');
    const tdId = document.createElement('td');
    tdId.appendChild(
      textInput(branch.id, (v) => {
        branch.id = v;
        onChange();
      })
    );
    tr.appendChild(tdId);
    const tdLabel = document.createElement('td');
    tdLabel.appendChild(
      textInput(branch.label, (v) => {
        branch.label = v;
        onChange();
      })
    );
    tr.appendChild(tdLabel);
    const tdCam = document.createElement('td');
    tdCam.appendChild(
      numInput(branch.previewCameraX, (v) => {
        branch.previewCameraX = v;
        onChange();
      })
    );
    tr.appendChild(tdCam);
    const tdSign = document.createElement('td');
    const signSel = document.createElement('select');
    const signBlank = document.createElement('option');
    signBlank.value = '';
    signBlank.textContent = '(none)';
    signSel.appendChild(signBlank);
    for (const aid of forkAnchorIds) {
      const opt = document.createElement('option');
      opt.value = aid;
      opt.textContent = aid;
      signSel.appendChild(opt);
    }
    signSel.value = branch.signAnchorId ?? '';
    signSel.addEventListener('change', () => {
      const v = signSel.value.trim();
      branch.signAnchorId = v || undefined;
      onChange();
    });
    tdSign.appendChild(signSel);
    tr.appendChild(tdSign);
    const act = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'bo-btn bo-btn-sm bo-btn-danger';
    del.textContent = 'Del';
    del.addEventListener('click', () => {
      cfg.stoppingPoint_fork.branches.splice(i, 1);
      onChange();
      remount();
    });
    act.appendChild(del);
    tr.appendChild(act);
    forkTable.body.appendChild(tr);
  });
  const forkActions = document.createElement('div');
  forkActions.className = 'bo-row-actions';
  const addBranch = document.createElement('button');
  addBranch.type = 'button';
  addBranch.className = 'bo-btn bo-btn-sm';
  addBranch.textContent = 'Add branch';
  addBranch.addEventListener('click', () => {
    const b: BranchConfig = {
      id: `path_${cfg.stoppingPoint_fork.branches.length + 1}`,
      label: 'New Trail',
      previewCameraX: 1700,
    };
    cfg.stoppingPoint_fork.branches.push(b);
    onChange();
    remount();
  });
  forkActions.appendChild(addBranch);
  panel.appendChild(forkActions);

  // Transition
  const h3t = document.createElement('h3');
  h3t.textContent = 'Day → Night transition';
  panel.appendChild(h3t);
  const tg = document.createElement('div');
  tg.className = 'bo-grid-2';
  panel.appendChild(tg);
  fieldNum(tg, 'Start X', cfg.transition_dayToNight.startX, (v) => {
    cfg.transition_dayToNight.startX = v;
    onChange();
  });
  fieldNum(tg, 'End X', cfg.transition_dayToNight.endX, (v) => {
    cfg.transition_dayToNight.endX = v;
    onChange();
  });

  // Parallax
  const h3par = document.createElement('h3');
  h3par.textContent = 'Parallax';
  panel.appendChild(h3par);
  const parTable = makeTable(['asset', 'factor', 'y', 'height', '']);
  panel.appendChild(parTable.wrap);
  cfg.parallax.forEach((layer, i) => {
    const tr = document.createElement('tr');
    const tdAsset = document.createElement('td');
    const sel = document.createElement('select');
    for (const a of ['hillsFar', 'treesMid', 'ground'] as const) {
      const opt = document.createElement('option');
      opt.value = a;
      opt.textContent = a;
      if (layer.asset === a) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      layer.asset = sel.value as ParallaxLayerConfig['asset'];
      onChange();
    });
    tdAsset.appendChild(sel);
    tr.appendChild(tdAsset);
    const tdF = document.createElement('td');
    tdF.appendChild(
      numInput(layer.factor, (v) => {
        layer.factor = v;
        onChange();
      })
    );
    tr.appendChild(tdF);
    const tdY = document.createElement('td');
    tdY.appendChild(
      numInput(layer.y, (v) => {
        layer.y = v;
        onChange();
      })
    );
    tr.appendChild(tdY);
    const tdH = document.createElement('td');
    tdH.appendChild(
      numInput(layer.height, (v) => {
        layer.height = v;
        onChange();
      })
    );
    tr.appendChild(tdH);
    const act = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'bo-btn bo-btn-sm bo-btn-danger';
    del.textContent = 'Del';
    del.addEventListener('click', () => {
      cfg.parallax.splice(i, 1);
      onChange();
      remount();
    });
    act.appendChild(del);
    tr.appendChild(act);
    parTable.body.appendChild(tr);
  });
  const parActions = document.createElement('div');
  parActions.className = 'bo-row-actions';
  const addPar = document.createElement('button');
  addPar.type = 'button';
  addPar.className = 'bo-btn bo-btn-sm';
  addPar.textContent = 'Add parallax layer';
  addPar.addEventListener('click', () => {
    cfg.parallax.push({ asset: 'ground', factor: 1, y: 420, height: 300 });
    onChange();
    remount();
  });
  parActions.appendChild(addPar);
  panel.appendChild(parActions);

  // Decor bushes
  const h3d = document.createElement('h3');
  h3d.textContent = 'Decor bush X positions (comma-separated)';
  panel.appendChild(h3d);
  fieldText(panel, 'bushXs', cfg.decor.bushXs.join(', '), (v) => {
    cfg.decor.bushXs = v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    onChange();
  });
}
