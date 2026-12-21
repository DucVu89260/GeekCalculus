// Apply only to the six section actions. Preserve the SAP diagram and input for re-export.
export function designActions(raw) {
  const forces = {...raw}, changes = []
  for (const key of ['axial_kN','moment_x_kNm','moment_y_kNm','shear_x_kN','shear_y_kN','torsion_kNm']) {
    const v = raw[key]
    if (Number.isFinite(v) && v !== 0 && Math.abs(v) < .001) {
      forces[key] = Math.sign(v) * .001
      changes.push({key, original:v, design:forces[key]})
    }
  }
  return {forces, changes}
}

// Expand the solver trace for both the live tables and the paginated report.
export function expandSteps(groups, result, input, section, fmt) {
  const {classification:c, limit_states:s, mode} = result
  const {member:m, material:{fy_mpa:F,e_mpa:E}, section:{h_mm:d,tf_mm:tf,tw_mm:tw,bf_mm:b}} = input
  const {area_mm2:A,sx_mm3:S,torsion_constant_j_mm4:J} = section
  const {classification:B, axial:D, limits:L, ltb:T, strength:R} = groups
  const calc = key => s[key]?.status === 'CALCULATED' ? s[key] : null
  function put(rows,before,label,expr,value,unit,id) {
    if (!Number.isFinite(value)) return
    const index = before ? rows.findIndex(r=>r[0]===before) : -1
    rows.splice(index<0?rows.length:index,0,[label,expr,fmt(value)+(unit?' '+unit:''),id])
  }
  function capacity(rows,before,label,r,unit,id) {
    if (!(r?.nominal>0 && r.available>0)) return
    const factor = mode==='LRFD' ? 'φ × Rn = '+fmt(r.available/r.nominal)+' × ' : 'Rn / Ω = '+fmt(r.nominal)+' / '
    put(rows,before,label+' · '+mode,factor+fmt(mode==='LRFD'?r.nominal:r.nominal/r.available),r.available,unit,id)
  }
  const start=B[0]?.[0]
  put(B,start,'hw','d − 2tf = '+fmt(d)+' − 2 × '+fmt(tf),c.hw,'mm','B4.1')
  put(B,start,'λf','bf / (2tf) = '+fmt(b)+' / '+fmt(2*tf),c.lf,'','B4.1')
  put(B,start,'λw','hw / tw = '+fmt(c.hw)+' / '+fmt(tw),c.lw,'','B4.1')
  put(B,start,'kc','max(0.35, min(0.76, 4/√λw))',c.kc,'','B4.1b')
  const comp=calc('compression')
  if(comp) {
    const a=comp.trace, fe=Math.min(a.fex_mpa,a.fey_mpa,a.fez_mpa), f=a.reference_fcr_q1_mpa
    const slender=c.axial==='SLENDER', built=input.section.fabrication==='BUILT_UP'
    const axial=(label,expr,v,unit,id)=>put(D,'Pn · compression',label,expr,v,unit,id)
    for(const axis of ['x','y','z']){
      const k=m['k'+axis], len=m['l'+axis+'_mm']
      put(D,'Fe,'+axis,'K'+axis+' L'+axis,fmt(k)+' × '+fmt(len),k*len,'mm',axis==='z'?'E4-4':'E3-4')
    }
    axial('Fe','min(Fe,x, Fe,y, Fe,z)',fe,'MPa','E3-4 / E4-4')
    if(slender) {
      axial('f · Q = 1',F/fe<=2.25?'Fy × 0.658^(Fy/Fe)':'0.877 Fe',f,'MPa','E7-17')
      const u=c.lf*Math.sqrt(F/(E*(built?c.kc:1)))
      axial('u',built?'λf √(Fy/(E kc))':'λf √(Fy/E)',u,'',built?'E7-7/E7-9':'E7-4/E7-6')
      axial('Qs',c.axialFlange!=='SLENDER'?'λf ≤ λr,f → 1':built?(u<=1.17?'1.415 − 0.65u':'0.90/u²'):(u<=1.03?'1.415 − 0.74u':'0.69/u²'),a.qs,'',built?'E7-7/E7-9':'E7-4/E7-6')
      const threshold=1.49*Math.sqrt(E/f)
      axial('λe','1.49 √(E/f)',threshold,'','E7-17')
      axial('be',c.lw>=threshold?'min(hw, 1.92 tw √(E/f) [1 − 0.34 √(E/f)/λw])':'λw < λe → hw',a.effective_web_mm,'mm','E7-17')
      axial('Ae','Ag − (hw − be) tw',A-(c.hw-a.effective_web_mm)*tw,'mm²','E7-16')
      axial('Qa','Ae / Ag',a.qa,'','E7-16')
      axial('Q','Qs × Qa',a.q,'','E7-1')
    }
    if(!slender) axial('Q','Qs = Qa = 1',a.q,'','E3')
    const ratio=a.q*F/fe, id=(slender?'E7':'E3')+(ratio<=2.25?'-2':'-3')
    axial('QFy/Fe',(slender?'Q':'1')+' × Fy / Fe '+(ratio<=2.25?'≤':'>' )+' 2.25',ratio,'',id)
    axial('Fcr',ratio<=2.25?'Q Fy × 0.658^(QFy/Fe)':'0.877 Fe',a.governing_fcr_mpa,'MPa',id)
    D.find(row=>row[0]==='Pn · compression')[1]+=' → '+fmt(a.governing_fcr_mpa)+' × '+fmt(A)+' / 10³'
    capacity(D,'Pn · tension','Pc',comp,'kN','E1')
  }
  capacity(D,null,'Pt',calc('tension'),'kN','D2-1')
  const major=calc('major_flexure'), minor=calc('minor_flexure')
  if(major) {
    const t=major.trace, f4=c.flexureChapter==='F4', f5=c.flexureChapter==='F5'
    const lim=(label,expr,v,unit,id)=>put(L,'Lp',label,expr,v,unit,id)
    const ho=d-tf, FL=.7*F
    lim('ho','d − tf',ho,'mm',f4||f5?'F4-11':'F2-6')
    if(f4||f5) {
      lim('aw',f5?'min(10, hw tw / (bf tf))':'hw tw / (bf tf)',t.aw,'',f5?'F5-6':'F4-12')
      lim('rt','bf / √[12(ho/d + aw hw²/(6 ho d))]',t.rt_mm,'mm','F4-11')
    } else lim('rts','√[√(Iy Cw) / Sx]',t.rts_mm,'mm','F2-7')
    if(f4) {
      lim('Iyc/Iy','tf bf³ / (12 Iy)',t.i_yc_over_i_y,'','F4.2')
      lim('Mp','min(Fy Zx, 1.6 Fy Sxc) / 10⁶',t.mp_kNm,'kN·m','F4.2')
      lim('Myc','Fy Sxc / 10⁶',t.myc_kNm,'kN·m','F4-4')
      lim('Rpc',t.i_yc_over_i_y<=.23?'Iyc/Iy ≤ 0.23 → 1':'Mp/Myc − (Mp/Myc − 1)(λw − λpw)/(λrw − λpw)',t.rpc,'',t.i_yc_over_i_y<=.23?'F4-10':'F4-9b')
    }
    if(!f5) {
      lim('FL','0.7 Fy',FL,'MPa',f4?'F4-6a':'F2-6')
      lim('q','J / (Sx ho)',f4?t.q_j_over_sxho:J/(S*ho),'',f4?'F4-8':'F2-6')
    }
    const lb=t.lb_mm, lp=t.lp_mm, lr=t.lr_mm, cb=t.cb
    const cap=f4?t.mn_compression_flange_yielding_kNm:t.mp_kNm
    if(lb>lp && lb<=lr) {
      const u=(lb-lp)/(lr-lp)
      put(T,'Mn · LTB','uLTB','Lp < Lb ≤ Lr → (Lb − Lp)/(Lr − Lp)',u,'',t.ltb_clause)
      if(f5) put(T,'Mn · LTB','Fcr,LTB','min(Fy, Cb Fy (1 − 0.3 uLTB))',Math.min(F,cb*F*(1-.3*u)),'MPa','F5-3')
      else {
        const base=cap-(cap-FL*S/1e6)*u
        put(T,'Mn · LTB','M₀',(f4?'Rpc Myc':'Mp')+' × (1 − uLTB) + FL Sx uLTB / 10⁶',base,'kN·m',t.ltb_clause)
        put(T,'Mn · LTB','Cb M₀','Cb × M₀ ≈ '+fmt(cb)+' × '+fmt(base),cb*base,'kN·m',t.ltb_clause)
      }
    } else if(lb>lr) {
      const v=lb/(t.rt_mm??t.rts_mm)
      put(T,'Mn · LTB','Fcr,LTB',f5?'min(Fy, Cb π² E / (Lb/rt)²)':'Cb π² E √(1 + 0.078 q v²) / v², v = Lb/'+(f4?'rt':'rts'),f5?Math.min(F,cb*Math.PI**2*E/v**2):t.fcr_mpa??cb*Math.PI**2*E/v**2*Math.sqrt(1+.078*J/(S*ho)*v**2),'MPa',f5?'F5-4':f4?'F4-5':'F2-4')
    }
    if(c.flexureFlange==='NONCOMPACT')put(R,'Mn · FLB','uf,x','(λf − λpf)/(λrf,x − λpf)',(c.lf-c.limits.lpFlange)/(c.limits.lrMajorFlange-c.limits.lpFlange),'',t.flb_clause)
    if(f4) put(R,'Mn,y','Sxt / Sxc','Sxt = Sxc → TFY N/A',1,'','F4.4')
    const candidates=t.candidates?.map(x=>x.nominal_kNm)??[t.mn_yield_kNm,t.mn_ltb_kNm,t.mn_flb_kNm]
    const minimum='min('+candidates.filter(Number.isFinite).map(fmt).join(', ')+')'
    put(R,'Mn,y','Mn,x',t.flange_hole_cap?'min(Mn,gross, Mn,F13)':minimum,major.nominal,'kN·m',t.governing_clause||major.clause)
    capacity(R,'Mn,y','Mcx',major,'kN·m','F1')
  }
  if(minor) {
    put(R,'Mn,y','Mp,y','min(Fy Zy, 1.6 Fy Sy) / 10⁶',minor.trace.mp_kNm,'kN·m','F6-1')
    if(c.minorFlange==='NONCOMPACT')put(R,'Mn,y','uf,y','(λf − λpf)/(λrf,y − λpf)',(c.lf-c.limits.lpFlange)/(c.limits.lrMinorFlange-c.limits.lpFlange),'','F6-2')
    if(c.minorFlange==='SLENDER')put(R,'Mn,y','Fcr,y','0.69 E / λf²',.69*E/c.lf**2,'MPa','F6-4')
    capacity(R,calc('shear_web')?'Vn · web':calc('shear_flange')?'Vn · per flange':'η','Mcy',minor,'kN·m','F1')
  }
  for(const key of ['shear_web','shear_flange']){
    const r=calc(key)
    if(!r)continue
    const a=r.trace, web=key==='shear_web', target=web?'Vn · web':'Vn · per flange'
    const shear=(name,expr,value,unit,id)=>put(R,target,name,expr,value,unit,id)
    shear('Aw',web?'d tw':'bf tf',web?a.aw_mm2:a.aw_per_flange_mm2,'mm²',web?'G2-1':'G7')
    if(a.kv_trace?.aOverH) shear('a/h','a / hw',a.kv_trace.aOverH,'','G2-6')
    shear('kv',!web?'1.2':a.kv_branch==='G2-6'&&a.kv>5?'5 + 5/(a/h)²':'5',a.kv,'',web?'G2.1':'G7')
    shear('λv₁','1.10 √(kv E/Fy)',a.cv_lower_threshold,'','G2-3')
    shear('λv₂','1.37 √(kv E/Fy)',a.cv_upper_threshold,'','G2-5')
    shear('Cv',({ 'G2-4':'1.10 √(kv E/Fy) / λ','G2-5':'1.51 kv E / (λ² Fy)' }[a.cv_branch]||'1')+'  (λ = '+(web?'hw/tw':'bf/(2tf)')+')',a.cv,'',a.cv_branch)
    if(r.clause==='G3-2')shear('Vn,G2','0.6 Fy Aw Cv / 10³',r.nominal_g2_kN,'kN','G2-1')
    if(!web)put(R,'η','Vn,x','2 × Vn,flange',r.nominal,'kN','G7')
    capacity(R,web&&calc('shear_flange')?'Vn · per flange':'η',web?'Vc,y':'Vc,x',r,'kN',r.clause)
  }
  const h=calc('interaction')
  if(h) {
    const {p_ratio:p,mx_ratio:x,my_ratio:y}=h.trace
    const tension=input.forces.axial_kN>0
    const axial=tension?'Pt':'Pc'
    for(const [name,expr,v] of [['p','|N| / '+axial+' '+(p>=.2?'≥':'<')+' 0.2',p],['x','|Mx| / Mcx',x],['y','|My| / Mcy',y]])
      put(R,'η',name,expr,v,'',h.clause)
    const row=R.find(r=>r[0]==='η')
    if(row)row[1]=row[1].replace('Pc',axial)+' ≈ '+fmt(p)+(p>=.2?' + 8/9 × (':' / 2 + (')+fmt(x)+' + '+fmt(y)+')'
  }
}
