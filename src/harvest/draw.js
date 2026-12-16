(function(){
const f0 = d3.format(',.0f'), f2 = d3.format(',.2f'), fp = d3.format('.1%');
const st = id => dash.data(id).status;
const unskel = (el, id) => { if (st(id) !== 'loading') el.classList.remove('dash-skeleton'); };
const kv = (field, fmt) => (el) => { unskel(el,'kpi'); const d = dash.data('kpi'); el.textContent = d.status === 'ok' && d.data[0] ? fmt(d.data[0][field]) : '—'; };
[['k-area','area',f0],['k-plots','plots',f0],['k-est','est',f0],['k-cut','cut',f0],['k-del','del',f0],['k-seed','seed',f0],['k-tot','tot',f0],['k-chg','chg',f0],['k-upd','upd',f0],['k-upd2','upd',f0],['k-updarea','updArea',f0],['k-share','cutShare',fp]].forEach(([nm,f,fmt]) => dash.draw(nm, kv(f,fmt)));

function rows(el, id, cols, colspan, decorate){
  el.replaceChildren(); const d = dash.data(id);
  if (d.status !== 'ok'){ if (d.status === 'error'){ const c = el.insertRow().insertCell(); c.colSpan = colspan; c.textContent = 'โหลดข้อมูลไม่สำเร็จ'; } return; }
  d.data.forEach((r,i) => { const tr = el.insertRow(); cols.forEach(([k,fmt,cls]) => { const c = tr.insertCell(); c.textContent = r[k] == null ? '—' : (fmt ? fmt(r[k]) : r[k]); if (cls) c.className = cls; }); if (decorate) decorate(tr, r, i); });
}
const fy = d3.format('.2f'), YC = [['yAct',fy],['yCC2',fy],['yRatio',d3.format('.0%')]];
const sumCols = [['key'],['plots',f0],['area',f0],['cutShare',fp],['del',f0],['upd',f0],...YC];
[['k-yact','yAct',fy],['k-ycc2','yCC2',fy],['k-yratio','yRatio',d3.format('.0%')]].forEach(([nm,f,fmt]) => dash.draw(nm, kv(f,fmt)));
dash.draw('updBody', el => rows(el,'updCat',[['cat'],['action',null,'txt'],['plots',f0],['area',f2]],4));
dash.draw('zoneBody', el => rows(el,'byZone',[['key'],['plots',f0],['area',f0],['est',f0],['cutShare',fp],['del',f0],['upd',f0],...YC],10));
dash.draw('caneBody', el => rows(el,'byCane',sumCols,6));
dash.draw('dsBody', el => rows(el,'byDS',[['key'],['plots',f0],['area',f0],['est',f0],['cutShare',fp],['del',f0],['seed',f0],['chg',f0],['upd',f0],...YC],12));
[['k-estD','estD',f0],['k-estS','estS',f0],['k-estC','estC',f0]].forEach(([nm,f,fmt]) => dash.draw(nm, kv(f,fmt)));
dash.draw('useBody', el => rows(el,'byUse',sumCols,6));
dash.draw('supBody', el => rows(el,'bySup',[['key'],['name',null,'txt'],['zone'],['plots',f0],['area',f0],['cutShare',fp],['del',f0],['upd',f0],...YC],11,
  (tr,r,i) => { if (i < 10 && r.upd > 0) tr.cells[7].className = 'hot'; }));
dash.draw('plotBody', el => rows(el,'updPlots',[['plot'],['zone'],['subzone_name',null,'txt'],['farmer',null,'txt'],['area_rai',f2],['upd',null,'txt'],['sat_pct',d3.format('.0f')],['del_tons',f2]],8));

dash.draw('zoneChart', el => { unskel(el,'byZone'); const d = dash.data('byZone');
  if (d.status !== 'ok'){ el.textContent = d.status === 'error' ? 'โหลดข้อมูลไม่สำเร็จ' : ''; return; }
  el.replaceChildren();
  const data = d.data, W = el.clientWidth || 320, rowH = 26, H = data.length*rowH + 8;
  const svg = d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img')
    .attr('aria-label','% พื้นที่ตัดแล้วรายเขต: ' + data.map(r => `เขต ${r.key} ${fp(r.cutShare)}`).join(', '));
  const lt = svg.append('g').selectAll('text').data(data).join('text').attr('x',0).attr('y',(r,i)=>i*rowH+rowH/2+4).text(r => 'เขต ' + r.key);
  const lw = d3.max(lt.nodes(), n => n.getComputedTextLength()) || 50;
  const vt = svg.append('g').selectAll('text').data(data).join('text').attr('class','val').text(r => fp(r.cutShare));
  const vw = d3.max(vt.nodes(), n => n.getComputedTextLength()) || 40;
  const x0 = lw + 10, x = d3.scaleLinear().domain([0, d3.max(data, r => r.cutShare) || 1]).range([0, Math.max(20, W - x0 - vw - 10)]);
  const tip = d3.select(el).append('div').attr('class','tip').style('display','none');
  svg.insert('g',':first-child').selectAll('rect').data(data).join('rect').attr('x',x0).attr('y',(r,i)=>i*rowH+5).attr('height',rowH-10).attr('rx',3)
    .attr('width', r => Math.max(1, x(r.cutShare))).style('fill', '#1F4E9A')
    .on('pointermove',(ev,r)=>{ const [mx,my] = d3.pointer(ev,el); tip.style('display',null).text(`เขต ${r.key}: ตัดแล้ว ${f0(r.cut)} จาก ${f0(r.area)} ไร่ · เข้าหีบ ${f0(r.del)} ตัน`).style('left',Math.max(0,Math.min(mx+12,W-260))+'px').style('top',(my-30)+'px'); })
    .on('pointerleave',()=>tip.style('display','none'));
  vt.attr('x', r => x0 + x(r.cutShare) + 6).attr('y',(r,i)=>i*rowH+rowH/2+4);
});

dash.draw('yieldChart', el => { unskel(el,'byZone'); const d = dash.data('byZone');
  if (d.status !== 'ok'){ el.textContent = d.status === 'error' ? 'โหลดข้อมูลไม่สำเร็จ' : ''; return; }
  el.replaceChildren();
  const data = d.data.filter(r => r.yAct != null);
  const W = el.clientWidth || 320, H = 280, m = {t:22, r:8, b:28, l:34};
  const svg = d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img')
    .attr('aria-label','Yield จริง เทียบ CC2 รายเขต: ' + data.map(r => `เขต ${r.key} จริง ${fy(r.yAct)} CC2 ${fy(r.yCC2)}`).join(', '));
  const x0 = d3.scaleBand().domain(data.map(r => r.key)).range([m.l, W - m.r]).paddingInner(0.25).paddingOuter(0.1);
  const x1 = d3.scaleBand().domain(['yAct','yCC2']).range([0, x0.bandwidth()]).padding(0.08);
  const y = d3.scaleLinear().domain([0, d3.max(data, r => Math.max(r.yAct, r.yCC2)) * 1.15 || 1]).nice().range([H - m.b, m.t]);
  svg.append('g').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)))
    .call(g => g.select('.domain').remove()).call(g => g.selectAll('line').style('stroke','var(--cds-chart-grid)'));
  svg.append('g').attr('transform',`translate(0,${H - m.b})`).call(d3.axisBottom(x0).tickFormat(k => 'เขต ' + k).tickSizeOuter(0))
    .call(g => g.select('.domain').style('stroke','var(--cds-chart-axis)'));
  const col = {yAct:'#C9A227', yCC2:'#1F4E9A'}, lab = {yAct:'Yield จริง', yCC2:'Yield CC2'};
  const tip = d3.select(el).append('div').attr('class','tip').style('display','none');
  const g = svg.append('g').selectAll('g').data(data).join('g').attr('transform', r => `translate(${x0(r.key)},0)`);
  g.selectAll('rect').data(r => ['yAct','yCC2'].map(k => ({k, r}))).join('rect')
    .attr('x', o => x1(o.k)).attr('width', x1.bandwidth()).attr('y', o => y(o.r[o.k])).attr('height', o => y(0) - y(o.r[o.k])).attr('rx',2)
    .style('fill', o => col[o.k])
    .on('pointermove',(ev,o)=>{ const [mx,my] = d3.pointer(ev,el); tip.style('display',null).text(`เขต ${o.r.key}: จริง ${fy(o.r.yAct)} · CC2 ${fy(o.r.yCC2)} ตัน/ไร่ · ${o.r.yPlots} แปลงตัดเสร็จ`).style('left',Math.max(0,Math.min(mx+12,W-280))+'px').style('top',(my-30)+'px'); })
    .on('pointerleave',()=>tip.style('display','none'));
  if (x1.bandwidth() > 16) g.selectAll('text.val').data(r => ['yAct','yCC2'].map(k => ({k, r}))).join('text').attr('class','val')
    .attr('x', o => x1(o.k) + x1.bandwidth()/2).attr('y', o => y(o.r[o.k]) - 4).attr('text-anchor','middle').style('font-size','10px').text(o => d3.format('.1f')(o.r[o.k]));
});
})();
