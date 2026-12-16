(function(){
const n = v => (v === null || v === undefined || v === '') ? 0 : +v;
const r2 = v => Math.round(v*100)/100;
const agg = (g) => {
  const area = d3.sum(g, r => n(r.area_rai)), cut = d3.sum(g, r => n(r.sat_cut_area));
  const u = g.filter(r => r.upd);
  return {plots:g.length, area:r2(area), est:r2(d3.sum(g, r => n(r.est_tons))), cut:r2(cut), cutShare: area ? cut/area : 0,
    del:r2(d3.sum(g, r => n(r.del_tons))), seed:r2(d3.sum(g, r => n(r.seed_tons))), tot:r2(d3.sum(g, r => n(r.tot_tons))), bill:r2(d3.sum(g, r => n(r.bill_tons))), upd:u.length, updArea:r2(d3.sum(u, r => n(r.area_rai))),
    estD:r2(d3.sum(g.filter(r => r.deliver_seed === 'เข้าหีบ'), r => n(r.est_tons))), estS:r2(d3.sum(g.filter(r => r.deliver_seed === 'ทำพันธุ์'), r => n(r.est_tons))), estC:r2(d3.sum(g.filter(r => r.deliver_seed === 'เข้าหีบ+ทำพันธุ์'), r => n(r.est_tons))),
    chg:g.filter(r => r.ds_changed).length,
    ...yld(g)};
};
// Yield จริง = (ตันเข้าหีบ + ตันตัดพันธุ์) ÷ พื้นที่ เฉพาะแปลงที่ตัดเสร็จ (yflag = ใช่); Yield CC2 = ตันประเมิน Cropcutting รอบ 2 ÷ พื้นที่ ของแปลงเดียวกัน
function yld(g){
  const d = g.filter(r => r.yflag === 'ใช่'), a = d3.sum(d, r => n(r.area_rai));
  if (!a) return {yPlots:d.length, yAct:null, yCC2:null, yRatio:null};
  const ya = d3.sum(d, r => n(r.tot_tons))/a, yc = d3.sum(d, r => n(r.est_tons))/a;
  return {yPlots:d.length, yAct:r2(ya), yCC2:r2(yc), yRatio: yc ? ya/yc : null};
}
dash.calc('byDS', {inputs:['plots'], title:'สรุปแยก 3 สถานะ', description:'ตัวชี้วัดรวมตามสถานะแปลง เข้าหีบ / ทำพันธุ์ / เข้าหีบ+ทำพันธุ์ ตามไฟล์ตัดพันธุ์จริงและบิลรับอ้อย',
  fn:(plots) => d3.groups(plots, r => r.deliver_seed).map(([k,g]) => Object.assign({key:String(k)}, agg(g))).sort((a,b) => d3.descending(a.plots, b.plots))});
dash.calc('kpi', {inputs:['plots'], title:'ตัวชี้วัดภาพรวม', description:'รวมทุกแปลงในระบบ: พื้นที่ อ้อยประเมิน พื้นที่ตัดแล้วจากดาวเทียม อ้อยเข้าหีบ และแปลงที่ยังไม่อัปเดตการตัด',
  fn:(plots) => [agg(plots)]});
const by = (key) => (plots) => d3.groups(plots, r => r[key]).map(([k,g]) => Object.assign({key:String(k)}, agg(g)));
dash.calc('byZone', {inputs:['plots'], title:'สรุปรายเขต', description:'ตัวชี้วัดรวมตามเขต',
  fn:(plots) => by('zone')(plots).sort((a,b) => d3.ascending(+a.key, +b.key))});
dash.calc('byCane', {inputs:['plots'], title:'สรุปรายประเภทอ้อย', description:'ตัวชี้วัดรวมตามประเภทอ้อย (ปลายฝน / ตอ)', fn:(plots) => by('cane_type')(plots)});
dash.calc('byUse', {inputs:['plots'], title:'สรุปรายประเภทไร่', description:'ตัวชี้วัดรวมตามประเภทไร่ (ส่งเสริม / บริษัท / มืออาชีพ)', fn:(plots) => by('usetype')(plots).sort((a,b) => d3.descending(a.plots, b.plots))});
dash.calc('bySup', {inputs:['plots'], title:'สรุปรายหัวหน้าแปลง', description:'ตัวชี้วัดรวมตามซับโซนและหัวหน้าแปลง',
  fn:(plots) => d3.groups(plots, r => r.sub_zone).map(([k,g]) => Object.assign({key:String(k), name:g[0].subzone_name, zone:Array.from(new Set(g.map(r => r.zone))).join(', ')}, agg(g)))
    .sort((a,b) => d3.descending(a.upd, b.upd) || d3.descending(a.area, b.area))});
dash.calc('updCat', {inputs:['plots'], title:'แปลงที่ยังไม่อัปเดตการตัด แยกตามประเภท', description:'จำนวนแปลงและพื้นที่ของแต่ละประเภทที่ต้องอัปเดต',
  fn:(plots) => d3.groups(plots.filter(r => r.upd), r => r.upd).map(([k,g]) => ({cat:k, action:g[0].action, plots:g.length, area:r2(d3.sum(g, r => n(r.area_rai)))})).sort((a,b) => d3.ascending(a.cat, b.cat))});
dash.calc('updPlots', {inputs:['plots'], title:'รายแปลงที่ยังไม่อัปเดตการตัด', description:'แปลงที่ดาวเทียมหรือบิลบอกว่าตัดแล้ว แต่สถานะในระบบยังไม่อัปเดต',
  fn:(plots) => plots.filter(r => r.upd).map(r => ({plot:r.plot, zone:r.zone, subzone_name:r.subzone_name, farmer:r.farmer, area_rai:n(r.area_rai), upd:r.upd, sat_pct: r.sat_pct === '' || r.sat_pct == null ? null : n(r.sat_pct), del_tons: r.del_tons === '' || r.del_tons == null ? null : n(r.del_tons)}))});
})();
