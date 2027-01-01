<script setup>
import {computed,reactive,ref,watch} from 'vue'
import {DECK_PHI,sdiDeckDesignFy} from '../deckslab/lrfdResistanceFactors.js'
import RatioRing from './RatioRing.vue'
import DeckDecimalInput from './DeckDecimalInput.vue'
import DeckRebarIllustration from './DeckRebarIllustration.vue'
import DeckEmbossmentPicker from './DeckEmbossmentPicker.vue'
import DeckBearingIllustration from './DeckBearingIllustration.vue'
import {deckStatus,deckMessage} from '../deckslab/deckMessages.js'
import {SERVICE_DEFAULTS,endBearing} from '../deckslab/deckCompleteChecks.js'
import {detailingWarnings} from '../deckslab/detailingWarnings.js'
import {CONFIRMATION_GROUPS,isConfirmed,confirmationData} from '../deckslab/confirmations.js'
import {endBearingNotes,detailingText} from '../deckslab/deckReportText.js'
import {completeCheckLabel,completeStatusLabel,completeReason} from '../deckslab/deckReportText.js'
import {sdiEmbossmentFactor,embossmentPreset} from '../deckslab/sdiEmbossmentFactor.js'
import {deckText} from '../deckslab/deckI18n.js'
import DeckQualifiedKReferenceTable from './DeckQualifiedKReferenceTable.vue'
import {CONCRETE_TCVN_OPTIONS,REBAR_TCVN_OPTIONS,concreteFromTcvn,mainTopRebar} from '../deckslab/serviceMaterialPresets.js'
const props=defineProps({
 stage:{type:String,required:true},geometry:{type:Object,default:null},
 profile:{type:Object,required:true},envelope:{type:Object,required:true},
 bearingWidthMm:{type:Number,default:150},
 // Result of deckCompleteChecks(); this panel only displays it.
 calculation:{type:Object,default:null},
 locale:{type:String,default:'en'}
})
const emit=defineEmits(['report-update','update:bearingWidthMm'])
const t=key=>deckText(props.locale,key)
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const form=reactive({
 // Deck geometry, steel and fastening are entered once, in Section 01.
 concreteClass:'B30',fcMPa:24,confirmedCylinderFcMPa:null,K:null,selectedReferenceId:'',qualifiedK:false,qualifiedProfile:false,
 positiveSource:'',topCoverMm:25,rebarGrade:'CB400',topBarDiameterMm:10,topBarSpacingMm:200,
 compositeMethod:'prequalified',testedVtKnPerM:null,testSource:'',testedQualified:false,
 testedGeometryMatch:false,testedMaterialMatch:false,testedSpanMatch:false,testedAnchorageMatch:false,
 verifiedEIknM2:null,flexureAvailablePositive:null,flexureAvailableNegative:null,shearAvailable:null,
 ...SERVICE_DEFAULTS,deflectionInertiaMm4M:null,endBearingMm:null,
 // SDI C-2017 Appendix 2 calculates K from the embossment dimensions.
 kMethod:'embossment',...embossmentPreset(Number(props.profile?.deckDepthMm)||50),
})
const endNotes=computed(()=>endBearingNotes(props.locale,{lengthMm:endBearing(props.bearingWidthMm,form),entered:form.endBearingMm>0}))
function useEmbossmentPreset(){embossmentReset.value=false;Object.assign(form,embossmentPreset(Number(props.profile.deckDepthMm)))}
const embossmentReset=ref(false)
// Another deck means other embossments: an earlier confirmation no longer applies.
watch(()=>[props.profile?.libraryId,props.profile?.deckDepthMm],()=>{
 const preset=embossmentPreset(Number(props.profile.deckDepthMm)),changed=Object.keys(preset).some(k=>form[k]!==preset[k])
 useEmbossmentPreset()
 if(changed)embossmentReset.value=true
})
// Data at the moment of each confirmation; a later change gives a notice and keeps the tick.
const confirmedData=reactive({})
const currentData=group=>confirmationData(group,{form,profile:props.profile,spansM:props.envelope?.spansM})
watch(()=>CONFIRMATION_GROUPS.map(g=>isConfirmed(g,form)),now=>CONFIRMATION_GROUPS.forEach((g,i)=>{
 if(!now[i])delete confirmedData[g]
 else if(!confirmedData[g])confirmedData[g]=currentData(g)
}),{immediate:true})
const stale=computed(()=>CONFIRMATION_GROUPS.filter(g=>confirmedData[g]&&confirmedData[g]!==currentData(g)))
const staleText=group=>({
 K:L('Tôn, chiều dày, Fy hoặc K đã đổi sau khi xác nhận hồ sơ K. Cần đối chiếu lại hồ sơ.','The deck, thickness, Fy or K changed after the K document was confirmed. Check the document again.'),
 VT:L('Tôn, vật liệu, nhịp, đinh hoặc Vt đã đổi sau khi xác nhận báo cáo thí nghiệm. Cần đối chiếu lại báo cáo.','The deck, materials, span, studs or Vt changed after the test report was confirmed. Check the report again.'),
 EMBOSSMENT:L('Tôn hoặc gân dập đã đổi sau khi đối chiếu bản vẽ. Cần đối chiếu lại bản vẽ.','The deck or the embossments changed after they were checked against the drawing. Check the drawing again.'),
}[group])
const detailing=computed(()=>construction.value?[]:detailingWarnings({profile:props.profile,topCoverMm:form.topCoverMm,topBarMm:props.envelope?.spansM?.length>1?form.topBarDiameterMm:0,tempBarMm:form.tempBarDiameterMm,tempBarDepthMm:form.tempBarDepthMm}))
const tempSpacingLimit=computed(()=>Math.min(5*(Number(props.profile.slabTotalDepthMm)-Number(props.profile.deckDepthMm)),450))
const bearing=computed(()=>props.calculation?.construction?.data?.bearing??null)
const construction=computed(()=>props.stage==='construction')
const steelFy=computed(()=>Number(props.profile.steelFyMPa))
const topRebar=computed(()=>mainTopRebar({diameterMm:form.topBarDiameterMm,spacingMm:form.topBarSpacingMm,grade:form.rebarGrade}))
const mainDesignation=computed(()=>topRebar.value.designation||'')
function updateConcreteGrade(code){form.concreteClass=code;form.confirmedCylinderFcMPa=null;form.fcMPa=concreteFromTcvn(code).fcMPa}
function updateConfirmedFc(value){form.confirmedCylinderFcMPa=value;form.fcMPa=concreteFromTcvn(form.concreteClass,{confirmedFcMPa:value}).fcMPa}
const embossment=computed(()=>props.geometry?sdiEmbossmentFactor(props.profile,props.geometry,form):null)
const embossmentFields=computed(()=>{
 const type=Number(form.embossmentType),f=(key,vi,en)=>({key,label:L(vi,en)})
 return [f('embossmentHeightMm','Chiều cao gân dập ph (mm)','Embossment height ph (mm)'),
  ...(type===1?[f('embossmentL1Mm','Chiều dài một gân le (mm)','Length of one embossment le (mm)'),f('embossmentS1Mm','Bước gân S (mm)','Embossment spacing S (mm)')]
   :type===2?[f('embossmentL1Mm','Chiều dài gân hàng dưới l1 (mm)','Length in the lower row l1 (mm)'),f('embossmentL2Mm','Chiều dài gân hàng trên l2 (mm)','Length in the upper row l2 (mm)'),f('embossmentS1Mm','Bước gân S (mm)','Embossment spacing S (mm)')]
   :[f('embossmentL1Mm','Tổng chiều dài gân đứng trong S1 (mm)','Total vertical embossment length within S1 (mm)'),f('embossmentS1Mm','Bước lặp gân đứng S1 (mm)','Vertical repeat S1 (mm)'),
    f('embossmentL2Mm','Tổng chiều dài gân ngang trong S2 (mm)','Total horizontal embossment length within S2 (mm)'),f('embossmentS2Mm','Bước lặp gân ngang S2 (mm)','Horizontal repeat S2 (mm)')])]
})
function useKReference(row){
 // A published K belongs to that manufacturer's profile, so the user must
 // still confirm that the project deck is the same one.
 form.K=row.K
 form.selectedReferenceId=row.id
 form.qualifiedK=false
 form.qualifiedProfile=false
 form.positiveSource=`${row.manufacturer} ${row.name}; ${row.sourceSection}; ${row.source}`
 form.kMethod='entered'
 form.compositeMethod='prequalified'
}
const result=computed(()=>props.calculation?.[props.stage]??null)
const rowOf=id=>result.value?.rows.find(r=>r.id===id)?.data??null
const fmt=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(3):'—'
/** Main intermediate values; every equation is in the calculation report. */
const details=computed(()=>{
 const d=result.value?.data
 if(!d)return []
 if(construction.value){
  const e=d.effective
  return [
   [L('S hữu hiệu, uốn dương / uốn âm (mm³/m)','Effective S, positive / negative (mm³/m)'),`${fmt(e?.positive?.effectiveSectionModulusMm3M)} / ${fmt(e?.negative?.effectiveSectionModulusMm3M)}`,'AISI App. 1'],
   [L('I hữu hiệu, uốn dương / uốn âm (mm⁴/m)','Effective I, positive / negative (mm⁴/m)'),`${fmt(e?.positive?.inertiaMm4M)} / ${fmt(e?.negative?.inertiaMm4M)}`,'AISI App. 1'],
   ['φMn+ · φMn− (kN·m/m)',`${fmt(d.phiMp)} · ${fmt(d.phiMn)}`,'AISI F2.1, F3.1'],
   [L('Độ mảnh khi cắt λv','Shear slenderness λv'),fmt(d.g2?.lambdaV),'AISI G2.1'],
   ['φVn (kN/m)',fmt(d.phiV),'AISI G2.1'],
  ].map(([label,value,clause])=>({label,value,clause}))
 }
 const m=rowOf('S1'),n=rowOf('S3'),s=rowOf('S4'),k=rowOf('S5'),q=rowOf('S11')
 return [
  [L('Phân loại tiết diện','Section classification'),deckStatus(props.locale,d.classification?.classification),'SDI App. 2, A2-5, A2-6'],
  ['K',m?.tested?'—':fmt(m?.K),'SDI A2-10'],
  ['Icr (mm⁴/m) · My (kN·m/m)',`${fmt(m?.IcrMm4M)} · ${fmt(m?.MyKnMPerM)}`,'SDI A5-1, A5-2, A2-9'],
  [L('Chiều dài neo ld / nối chồng thép lớp trên (mm)','Top bar development ld / lap length (mm)'),`${fmt(n?.development?.ldMm)} / ${fmt(n?.development?.lapMm)}`,'ACI §25.4.2.3, §25.5.2'],
  [L('Diện tích chịu cắt Ac (mm²/m)','Shear area Ac (mm²/m)'),fmt(s?.Ac),'SDI Fig. 2-1'],
  [L('Độ cứng EI (kN·m²/m)','Stiffness EI (kN·m²/m)'),fmt(k?.EI),'SDI A5-5'],
  ...(q?[[L('Qn một đinh (kN) · số đinh Ns / Nsu (1/m)','Qn per stud (kN) · studs Ns / Nsu (1/m)'),`${fmt(q.QnKn)} · ${fmt(q.Ns)} / ${fmt(q.Nsu)}`,'SDI A4-6, A4-8']]:[]),
 ].map(([label,value,clause])=>({label,value,clause}))
})
watch(()=>({form:{...form,rebarFyMPa:topRebar.value.fyMPa,staleConfirmations:stale.value}}),value=>emit('report-update',props.stage,value),{immediate:true,deep:true})
</script>
<template>
 <section class="auto-strength">
  <h4>06.{{construction?'1':'2'}} · {{construction?L('Sức kháng của tôn theo AISI khi thi công','AISI Resistance of the Deck, Construction Stage'):L('Sức kháng sàn liên hợp theo SDI và ACI khi sử dụng','SDI/ACI Resistance of the Composite Slab, Service Stage')}}</h4>
  <p class="intro"><strong><template v-if="vi">Hệ số sức kháng φ theo LRFD:</template><template v-else>LRFD resistance factors (φ), not load factors:</template></strong>{{' '}}
  <template v-if="construction"><template v-if="vi">AISI, uốn φb =</template><template v-else>AISI bending φb =</template> {{DECK_PHI.aisiNonBoxFlexure.toFixed(3)}}<template v-if="vi">, cắt G2 φv =</template><template v-else>, G2 shear φv =</template> {{DECK_PHI.aisiShearUnstiffened.toFixed(3)}}<template v-if="vi">; ép bụng G5 dùng φ theo từng trường hợp của Bảng G5-5.</template><template v-else>; G5 web crippling uses case-specific φ from Table G5-5.</template></template>
    <template v-else><template v-if="vi">SDI, uốn dương φs =</template><template v-else>SDI prequalified positive flexure φs =</template> {{DECK_PHI.sdiPrequalifiedCompositeFlexure.toFixed(3)}}<template v-if="vi">; ACI, uốn khống chế kéo φ =</template><template v-else>; ACI tension-controlled flexure φ =</template> {{DECK_PHI.aciTensionControlledFlexure.toFixed(3)}}<template v-if="vi">; SDI, ACI, cắt bê tông φ =</template><template v-else>; SDI, ACI concrete shear φ =</template> {{DECK_PHI.aciConcreteShear.toFixed(3)}}.</template>
  </p>
  <p class="intro">{{L('Sức kháng tự tính từ hình học và vật liệu đã nhập.','Strengths are calculated from the entered geometry and materials.')}}</p>
  <section v-if="!construction" id="deckslab-service-materials" class="service-material-card">
    <h5>06.2.0 · {{t('mat')}} &amp; {{t('upper')}}</h5>
    <div class="service-material-layout">
      <div class="service-material-fields">
    <h6>A · {{t('mat')}}</h6>
    <div class="inputs">
      <label><template v-if="vi">Cấp độ bền bê tông TCVN</template><template v-else>TCVN concrete strength class</template>
        <select :value="form.concreteClass" @change="updateConcreteGrade($event.target.value)">
          <option v-for="c in CONCRETE_TCVN_OPTIONS" :key="c.code" :value="c.code">{{c.code}} · {{L('mẫu lập phương','cube')}} {{fmt(c.cubeMpa)}} MPa</option>
        </select>
      </label>
      <label><template v-if="vi">f'<sub>c</sub> mẫu trụ theo ACI, quy đổi (MPa)</template><template v-else>Estimated ACI cylinder f'<sub>c</sub> (MPa)</template>
        <input type="text" readonly :value="fmt(form.fcMPa)" :aria-label="L('Cường độ mẫu trụ f\'c','Estimated or confirmed ACI cylinder concrete strength')"/>
      </label>
      <label><template v-if="vi">f'<sub>c</sub> mẫu trụ đã xác nhận (MPa), nếu có</template><template v-else>Project-verified cylinder f'<sub>c</sub> (MPa), optional</template>
        <DeckDecimalInput :model-value="form.confirmedCylinderFcMPa" :field-label="L('Cường độ mẫu trụ đã xác nhận','Project confirmed cylinder strength')"
          :min="1e-9" @update:model-value="updateConfirmedFc" :placeholder="L('Chưa xác nhận','Unconfirmed')" />
      </label>
    </div>
    <h6>B · {{t('rebars')}}</h6>
    <div class="inputs">
      <label><template v-if="vi">Mác thép lớp trên</template><template v-else>Main upper rebar grade</template>
        <select v-model="form.rebarGrade">
          <option v-for="r in REBAR_TCVN_OPTIONS" :key="r.code" :value="r.code">{{r.code}} — Fy {{r.fyMPa}} MPa</option>
        </select>
      </label>
      <label><template v-if="vi">Đường kính thép lớp trên D (mm)</template><template v-else>Main top rebar diameter D (mm)</template>
        <DeckDecimalInput :model-value="form.topBarDiameterMm" :field-label="L('Đường kính thép lớp trên','Main top steel diameter mm')"
          :min="1e-9" :required="true" @update:model-value="form.topBarDiameterMm=$event" />
      </label>
      <label><template v-if="vi">Bước thép lớp trên (mm)</template><template v-else>Main top rebar spacing (mm)</template>
        <DeckDecimalInput :model-value="form.topBarSpacingMm" :field-label="L('Bước thép lớp trên','Main top steel spacing mm')"
          :min="1e-9" :required="true" @update:model-value="form.topBarSpacingMm=$event" />
      </label>
      <label><template v-if="vi">Lớp bê tông bảo vệ trên (mm)</template><template v-else>Top concrete cover (mm)</template>
        <DeckDecimalInput :model-value="form.topCoverMm" :field-label="L('Lớp bảo vệ trên','Top concrete cover mm')"
          :min="0" :required="true" @update:model-value="form.topCoverMm=$event" />
      </label>
      <div class="resistance-readout">
        <small><template v-if="vi">Thép lớp trên chịu mô men âm</template><template v-else>Main top reinforcement (negative bending)</template></small>
        <strong>{{mainDesignation||'—'}} · A<sub>s</sub> = {{fmt(topRebar.AsMm2M)}} mm²/m</strong>
      </div>
    </div>
      </div>
      <DeckRebarIllustration :locale="locale" :diameter="form.topBarDiameterMm"
        :spacing="form.topBarSpacingMm" :cover="form.topCoverMm"
        :depth="Number(profile.slabTotalDepthMm)" :rib-depth="Number(profile.deckDepthMm)" />
    </div>
    <p class="service-rebar-scope">{{t('topNotice')}}</p>
    <details class="cylinder-explanation">
      <summary>{{t('useConfirmed')}}</summary>
      <p>{{t('confirmedNote')}}</p>
    </details>
    <p class="caution"><template v-if="vi">Cấp B theo mẫu lập phương, quy đổi gần đúng f'<sub>c</sub> = 0.8 × B. Bản vẽ phải ghi f'<sub>c</sub> mẫu trụ không nhỏ hơn giá trị này.</template><template v-else>Class B is a cube strength, converted as f'<sub>c</sub> ≈ 0.8 × B. The drawings must specify a cylinder f'<sub>c</sub> not less than this value.</template> <strong v-if="form.fcMPa<21">{{completeReason(locale,'FC_BELOW_SDI')}}</strong></p>
  </section>
  <div class="inputs">
    <div class="profile-source"><strong><template v-if="vi">Số liệu tôn từ mục 01</template><template v-else>Steel Deck data from Section 01</template></strong> · Fy = {{fmt(steelFy)}} MPa.
      <span v-if="construction"> R = {{fmt(profile.insideRadiusMm)}} mm · {{L('có liên kết gối','fastened to supports')}} = {{profile.deckFastenedToSupport?L('Có','Yes'):L('Không','No')}} · {{L('bước liên kết','fastener spacing')}} = {{fmt(profile.fastenerSpacingMm)}} mm · {{L('bề rộng gối','bearing width')}} = {{fmt(bearingWidthMm)}} mm.</span>
    </div>
  </div>
  <template v-if="construction">
    <div class="inputs">
      <label>{{L('I để tính võng khi thi công (mm⁴/m), để trống = tự tính','I for construction deflection (mm⁴/m), blank = automatic')}}<DeckDecimalInput :model-value="form.deflectionInertiaMm4M" :field-label="L('I để tính võng khi thi công (mm⁴/m), để trống = tự tính','I for construction deflection (mm⁴/m), blank = automatic')" :min="1e-9" @update:model-value="form.deflectionInertiaMm4M=$event" /></label>
      <details class="verified-resistance-details">
        <summary><template v-if="vi">Tùy chọn · Dùng sức kháng tôn của nhà sản xuất</template><template v-else>Optional · Use manufacturer deck strengths</template></summary>
        <p class="caution"><template v-if="vi">Nhập <strong>sức kháng LRFD đã nhân φ</strong>, không phải nội lực Mu, Vu. Giá trị nhập thay cho giá trị tự tính, để trống thì tự tính.</template><template v-else>Enter <strong>LRFD strengths including φ</strong>, not the demands Mu, Vu. An entered value replaces the calculated one, blank means automatic.</template></p>
        <div class="inputs">
          <label>φMn+ (kN·m/m)<DeckDecimalInput :model-value="form.flexureAvailablePositive" field-label="φMn+ (kN·m/m)" :min="1e-9" @update:model-value="form.flexureAvailablePositive=$event" /></label>
          <label>φMn− (kN·m/m)<DeckDecimalInput :model-value="form.flexureAvailableNegative" field-label="φMn− (kN·m/m)" :min="1e-9" @update:model-value="form.flexureAvailableNegative=$event" /></label>
          <label>φVn (kN/m)<DeckDecimalInput :model-value="form.shearAvailable" field-label="φVn (kN/m)" :min="1e-9" @update:model-value="form.shearAvailable=$event" /></label>
        </div>
      </details>
    </div>
    <div class="inputs bearing-width"><label>{{L('Bề rộng cánh dầm phụ / gối N (mm)','Beam flange / support width N (mm)')}}<DeckDecimalInput :model-value="bearingWidthMm" :field-label="L('Bề rộng cánh dầm phụ / gối N (mm)','Beam flange / support width N (mm)')" :min="1" :required="true" @update:model-value="emit('update:bearingWidthMm',$event)" />
      <small>{{L('Cùng một giá trị với ô ở mục 03, sửa ở đâu cũng được. Dùng cho ép bụng C5, C7 và nhịp thông thủy C8.','The same value as in Section 03; either field changes it. Used for web crippling C5, C7 and the clear span in C8.')}}</small></label>
      <label>{{L('Chiều dài tựa tại gối biên (mm), để trống = nửa cánh dầm','Bearing length at end supports (mm), blank = half the flange')}}<DeckDecimalInput :model-value="form.endBearingMm" :field-label="L('Chiều dài tựa tại gối biên','Bearing length at end supports')" :placeholder="fmt(bearingWidthMm/2)" :min="1e-9" @update:model-value="form.endBearingMm=$event" />
      <small>{{L(`Dùng cho C4. Đang tính ${fmt(endBearing(bearingWidthMm,form))} mm. Xem lưu ý bên dưới.`,`Used for C4. Now ${fmt(endBearing(bearingWidthMm,form))} mm. See the notes below.`)}}</small></label></div>
    <div class="bearing-notes" role="note"><strong>{{L('Lưu ý về chiều dài tựa tại gối biên (C4)','Notes on the bearing length at end supports (C4)')}}</strong>
      <ul><li v-for="n in endNotes" :key="n.id" :class="{short:n.id==='SHORT'}">{{n.text}}</li></ul></div>
    <DeckBearingIllustration v-if="bearing" :data="bearing" :locale="locale" />
  </template>
  <template v-else>
    <ul v-if="detailing.length" class="input-warning" role="alert"><li v-for="x in detailing" :key="x.id">{{detailingText(locale,x)}}</li></ul>
    <h5>{{L('06.2.1 · Uốn dương liên hợp — SDI C-2017','06.2.1 · Composite Positive Flexure — SDI C-2017')}}</h5>
    <div class="inputs">
      <label class="wide">{{L('Độ giãn dài của thép tôn trên 50 mm','Deck steel elongation over 50 mm')}}
        <select v-model="form.deckElongation">
          <option value="unconfirmed">{{L('Chưa có chứng chỉ, tạm tính như ≥ 10%','No certificate yet, calculated as ≥ 10%')}}</option>
          <option value="atLeast10">{{L('≥ 10%: Fy tính toán = min(345, Fy)','≥ 10%: design Fy = min(345, Fy)')}}</option>
          <option value="below10">{{L('< 10%: Fy tính toán = min(345, 0.75Fy)','< 10%: design Fy = min(345, 0.75Fy)')}}</option>
        </select>
        <small>{{L('SDI C-2017 §2.1.C.2. Fy tính toán của sàn liên hợp','SDI C-2017 §2.1.C.2. Design Fy of the composite slab')}} = {{fmt(sdiDeckDesignFy(steelFy,form.deckElongation))}} MPa</small>
      </label>
      <label class="wide">{{L('Phương pháp tính uốn dương','Positive flexure method')}}
        <select v-model="form.compositeMethod">
          <option value="prequalified">{{L('Phụ lục 2 · K × My','Appendix 2 · K × My')}}</option>
          <option value="testedShearBond">{{L('Phụ lục 3 · Vt thí nghiệm và My','Appendix 3 · Tested shear bond Vt and My')}}</option>
        </select>
      </label>
      <label v-if="form.compositeMethod==='prequalified'" class="wide">{{L('Cách xác định K','Source of K')}}
        <select v-model="form.kMethod">
          <option value="embossment">{{L('Tính từ kích thước gân dập (pt. A2-1 đến A2-14)','Calculated from the embossment dimensions (Eqs. A2-1 to A2-14)')}}</option>
          <option value="entered">{{L('Nhập K của nhà sản xuất','Enter the manufacturer K')}}</option>
        </select>
      </label>
    </div>
    <div v-if="stale.length||embossmentReset" class="input-warning" role="status">
      <p v-for="g in stale" :key="g">{{staleText(g)}} <button type="button" @click="confirmedData[g]=currentData(g)">{{L('Đã đối chiếu lại','Checked again')}}</button></p>
      <p v-if="embossmentReset">{{L('Mục 01 vừa thay đổi nên kích thước gân dập đã trở về giá trị nhập sẵn. Nhập lại nếu có bản vẽ.','Section 01 changed, so the embossment dimensions went back to the preset. Enter them again if you have the drawing.')}} <button type="button" @click="embossmentReset=false">{{L('Đã hiểu','Got it')}}</button></p>
    </div>
    <template v-if="form.compositeMethod==='prequalified'">
      <div v-if="form.kMethod==='embossment'" class="inputs">
        <div class="wide embossment-type"><DeckEmbossmentPicker v-model="form.embossmentType" :locale="locale" />
          <small>{{L('Lấy từ bản vẽ tôn của nhà sản xuất. Chiều dài gân đo ở nửa chiều cao ph.','From the manufacturer deck drawing. Lengths are measured at half of ph.')}}</small>
        </div>
        <label v-for="x in embossmentFields" :key="x.key">{{x.label}}<DeckDecimalInput :model-value="form[x.key]" :field-label="x.label" :min="1e-9" @update:model-value="form[x.key]=$event" /></label>
        <label class="check"><input type="checkbox" :checked="!form.embossmentAssumed" @change="form.embossmentAssumed=!$event.target.checked"/> {{L('Đã đối chiếu gân dập với bản vẽ nhà cung cấp','Embossments checked against the supplier drawing')}}</label>
        <div class="wide preset-note">
          <button type="button" @click="useEmbossmentPreset">{{L('Dùng giá trị nhập sẵn','Use the preset')}}</button>
          <small>{{L('Nhà cung cấp Việt Nam công bố tiết diện tôn và cho thấy gân dập rời trên bụng, nhưng không công bố kích thước gân. Giá trị nhập sẵn là giả thiết vừa đủ Bảng A2-1 theo chiều cao sóng: loại 1, ph = 1.5, S = 35 mm, le = 35 mm (tôn cao 50) hoặc 52.5 mm (tôn cao 75). Nếu gân thật ngắn hoặc thưa hơn, S1 chuyển sang tính theo sức bền vật liệu.','Vietnamese suppliers publish the deck profile and show separate web embossments, but no embossment dimensions. The preset is an assumption that just meets Table A2-1 for the deck depth: type 1, ph = 1.5, S = 35 mm, le = 35 mm (50 mm deck) or 52.5 mm (75 mm deck). If the real embossments are shorter or wider apart, S1 switches to strength of materials.')}}</small>
        </div>
        <div class="resistance-readout"><small>K</small><strong>{{fmt(rowOf('S1')?.mech?.K??rowOf('S1')?.K)}}</strong>
          <span v-if="embossment?.status==='COMPUTED'">ps = {{fmt(embossment.ps)}} ≥ {{fmt(embossment.psMin)}} · K1 = {{fmt(embossment.K1)}} · Dw = {{fmt(embossment.Dw)}} mm</span>
          <span v-else-if="rowOf('S1')?.minimumK">{{L('K nhỏ nhất theo Phụ lục 2 cho tôn này. Nhập gân dập để có K chính xác.','Smallest Appendix 2 K for this deck. Enter the embossments for the exact K.')}}</span>
          <span v-else-if="embossment">{{completeReason(locale,embossment.reasonCode)}}</span>
        </div>
      </div>
      <div v-else>
        <DeckQualifiedKReferenceTable :locale="locale" :current-profile="profile"
          :selected-reference-id="form.selectedReferenceId" @select-k-reference="useKReference" />
        <div class="inputs">
          <label>{{L('Hệ số K (≤ 1)','K factor (≤ 1)')}}<DeckDecimalInput :model-value="form.K" field-label="K" :min="1e-9" :max="1.000000001" @update:model-value="form.K=$event" /></label>
          <label class="wide">{{L('Hồ sơ nguồn K','Source of K')}}<input type="text" v-model="form.positiveSource" :placeholder="L('Nhà sản xuất, mã tôn, chiều dày, số báo cáo','Manufacturer, profile, thickness, report number')"/></label>
          <label class="check"><input type="checkbox" v-model="form.qualifiedK"/> {{L('Đã có hồ sơ chứng nhận K','K document on file')}}</label>
          <label class="check"><input type="checkbox" v-model="form.qualifiedProfile"/> {{L('Tôn, gân dập và chiều dày trùng với hồ sơ','Profile, embossments and thickness match the document')}}</label>
        </div>
      </div>
    </template>
    <div v-else class="inputs">
      <label>{{L('Vt danh nghĩa từ thí nghiệm (kN/m)','Tested nominal Vt (kN/m)')}}<DeckDecimalInput :model-value="form.testedVtKnPerM" :field-label="L('Vt danh nghĩa từ thí nghiệm (kN/m)','Tested nominal Vt (kN/m)')" :min="1e-9" @update:model-value="form.testedVtKnPerM=$event" /></label>
      <label class="wide">{{L('Báo cáo thí nghiệm SDI T-CD','SDI T-CD test report')}}<input type="text" v-model="form.testSource" :placeholder="L('Phòng thí nghiệm, số báo cáo, loại tôn, nhịp thí nghiệm','Laboratory, report number, profile, test span')"/></label>
      <label class="check"><input type="checkbox" v-model="form.testedQualified"/> {{L('Đã có báo cáo thí nghiệm','Test report on file')}}</label>
      <label class="check"><input type="checkbox" v-model="form.testedGeometryMatch"/> {{L('Gân dập, loại tôn và chiều dày trùng thí nghiệm','Embossments, profile and thickness match the test')}}</label>
      <label class="check"><input type="checkbox" v-model="form.testedMaterialMatch"/> {{L('Vật liệu trùng thí nghiệm','Materials match the test')}}</label>
      <label class="check"><input type="checkbox" v-model="form.testedSpanMatch"/> {{L('Nhịp cắt và cách đặt tải trùng thí nghiệm','Shear span and loading match the test')}}</label>
      <label class="check"><input type="checkbox" v-model="form.testedAnchorageMatch"/> {{L('Neo đầu tôn trùng thí nghiệm','End anchorage matches the test')}}</label>
    </div>
    <h5>{{L('06.2.2 · Cốt thép phân bố và lực cắt','06.2.2 · Distribution Steel and Shear')}}</h5>
    <div class="inputs">
      <label>{{L('Đường kính thép phân bố D (mm)','Distribution bar diameter D (mm)')}}<DeckDecimalInput :model-value="form.tempBarDiameterMm" :field-label="L('Đường kính thép phân bố D (mm)','Distribution bar diameter D (mm)')" :min="1e-9" :required="true" @update:model-value="form.tempBarDiameterMm=$event" /></label>
      <label>{{L('Bước thép phân bố (mm)','Distribution bar spacing (mm)')}}<DeckDecimalInput :model-value="form.tempBarSpacingMm" :field-label="L('Bước thép phân bố (mm)','Distribution bar spacing (mm)')" :min="1e-9" :required="true" @update:model-value="form.tempBarSpacingMm=$event" /></label>
      <label>{{L('Diện tích chịu cắt Ac (mm²/m), để trống = tự tính','Shear area Ac (mm²/m), blank = automatic')}}<DeckDecimalInput :model-value="form.shearAreaMm2M" :field-label="L('Diện tích chịu cắt Ac (mm²/m), để trống = tự tính','Shear area Ac (mm²/m), blank = automatic')" :min="1e-9" @update:model-value="form.shearAreaMm2M=$event" /></label>
      <label v-if="form.shearAreaMm2M" class="check"><input type="checkbox" v-model="form.shearAreaVerified"/> {{L('Ac tự nhập đã đối chiếu với Hình 2-1 của SDI C-2017','Entered Ac checked against SDI C-2017 Figure 2-1')}}</label>
    </div>
    <p v-if="form.tempBarSpacingMm>tempSpacingLimit" class="intro">{{completeReason(locale,'TEMP_SPACING_ADVICE')}}</p>
    <ul v-if="detailing.some(x=>x.id==='BARS_FIT')" class="input-warning" role="alert"><li>{{detailingText(locale,detailing.find(x=>x.id==='BARS_FIT'))}}</li></ul>
    <h5>{{L('06.2.3 · Độ võng khi sử dụng','06.2.3 · Service Deflection')}}</h5>
    <div class="inputs">
      <label>{{L('EI (kN·m²/m), để trống = tự tính','EI (kN·m²/m), blank = automatic')}}<DeckDecimalInput :model-value="form.verifiedEIknM2" :field-label="L('EI (kN·m²/m), để trống = tự tính','EI (kN·m²/m), blank = automatic')" :min="1e-9" @update:model-value="form.verifiedEIknM2=$event" /></label>
      <label>{{L('Giới hạn võng do hoạt tải L / ...','Live-load deflection limit L / ...')}}<DeckDecimalInput :model-value="form.deflectionRatio" :field-label="L('Giới hạn võng do hoạt tải L / ...','Live-load deflection limit L / ...')" :min="1" :required="true" @update:model-value="form.deflectionRatio=$event" /></label>
      <label>{{L('Giới hạn võng tổng L / ...','Total deflection limit L / ...')}}<DeckDecimalInput :model-value="form.totalDeflectionRatio" :field-label="L('Giới hạn võng tổng L / ...','Total deflection limit L / ...')" :min="1" :required="true" @update:model-value="form.totalDeflectionRatio=$event" /></label>
      <label>{{L('Hệ số dài hạn ξ (SDI §2.4.B.7.b: 1.0, 1.2, 1.4 hoặc 2.0)','Time factor ξ (SDI §2.4.B.7.b: 1.0, 1.2, 1.4 or 2.0)')}}<DeckDecimalInput :model-value="form.creepXi" :field-label="L('Hệ số dài hạn ξ','Time factor ξ')" :min="0" :required="true" @update:model-value="form.creepXi=$event" /></label>
      <label>{{L('Phần hoạt tải tác dụng dài hạn (%)','Sustained share of live load (%)')}}<DeckDecimalInput :model-value="form.sustainedLivePercent" :field-label="L('Phần hoạt tải tác dụng dài hạn (%)','Sustained share of live load (%)')" :min="0" :required="true" @update:model-value="form.sustainedLivePercent=$event" /></label>
    </div>
    <h5>{{L('06.2.4 · Tải tập trung và chọc thủng','06.2.4 · Concentrated Load and Punching')}}</h5>
    <p class="intro">{{L('P thay cho hoạt tải phân bố, không cộng. Giá trị sẵn có theo ASCE 7-16 Bảng 4.3-1 cho sàn văn phòng (8.90 kN trên 762 × 762 mm). Với kho, chân kệ hoặc máy, nhập tải và kích thước bản đế thực tế. Nhập P = 0 nếu không có.','P replaces the uniform live load and is not added to it. The preset follows ASCE 7-16 Table 4.3-1 for office floors (8.90 kN on 762 × 762 mm). For storage, rack posts or machines, enter the actual load and base plate. Enter P = 0 if there is none.')}}</p>
    <div class="inputs">
      <label>{{L('Tải tập trung P, chưa nhân hệ số (kN)','Concentrated load P, unfactored (kN)')}}<DeckDecimalInput :model-value="form.concentratedKn" :field-label="L('Tải tập trung P, chưa nhân hệ số (kN)','Concentrated load P, unfactored (kN)')" :min="0" :required="true" @update:model-value="form.concentratedKn=$event" /></label>
      <label>{{L('Bề rộng diện tải vuông góc sóng b2 (mm)','Loaded width perpendicular to the ribs b2 (mm)')}}<DeckDecimalInput :model-value="form.concentratedB2Mm" :field-label="L('Bề rộng diện tải vuông góc sóng b2 (mm)','Loaded width perpendicular to the ribs b2 (mm)')" :min="1" :required="true" @update:model-value="form.concentratedB2Mm=$event" /></label>
      <label>{{L('Chiều dài diện tải dọc sóng b3 (mm)','Loaded length parallel to the ribs b3 (mm)')}}<DeckDecimalInput :model-value="form.concentratedB3Mm" :field-label="L('Chiều dài diện tải dọc sóng b3 (mm)','Loaded length parallel to the ribs b3 (mm)')" :min="1" :required="true" @update:model-value="form.concentratedB3Mm=$event" /></label>
      <label>{{L('Lớp láng cứng trên sàn tt (mm)','Rigid topping above the slab tt (mm)')}}<DeckDecimalInput :model-value="form.rigidToppingMm" :field-label="L('Lớp láng cứng trên sàn tt (mm)','Rigid topping above the slab tt (mm)')" :min="0" :required="true" @update:model-value="form.rigidToppingMm=$event" /></label>
      <label>{{L('Mặt sàn đến tâm thép phân bố (mm), để trống = ngay dưới thép lớp trên','Slab surface to distribution bar centre (mm), blank = directly under the top bars')}}<DeckDecimalInput :model-value="form.tempBarDepthMm" :field-label="L('Mặt sàn đến tâm thép phân bố (mm), để trống = ngay dưới thép lớp trên','Slab surface to distribution bar centre (mm), blank = directly under the top bars')" :min="1" @update:model-value="form.tempBarDepthMm=$event" /></label>
    </div>
  </template>
  <template v-if="result">
    <h5>{{L('Kết quả kiểm tra','Check results')}}</h5>
    <div class="result-scroll"><table class="check-results"><thead><tr><th>{{L('Kiểm tra','Check')}}</th><th>{{t('demand')}}</th><th>{{t('resistance')}}</th><th>D/C</th><th>{{t('status')}}</th></tr></thead>
      <tbody><tr v-for="r in result.rows" :key="r.id"><td>{{r.id}} · {{completeCheckLabel(locale,r.id)}}</td><td>{{fmt(r.demand)}}</td><td>{{fmt(r.capacity)}} {{r.unit==='—'||r.capacity===null?'':r.unit}}</td><td><RatioRing v-if="Number.isFinite(r.ratio)" :ratio="r.ratio" :text="fmt(r.ratio)" /><strong v-else>—</strong></td>
        <td>{{completeStatusLabel(locale,r.status)}}<small v-if="r.reasonCode">{{completeReason(locale,r.reasonCode)}}</small></td></tr></tbody></table></div>
    <h5>{{L('Giá trị tính chính','Main calculated values')}}</h5>
    <div class="result-scroll"><table class="check-results"><tbody><tr v-for="x in details" :key="x.label"><td>{{x.label}}</td><td>{{x.value}}</td><td>{{x.clause}}</td></tr></tbody></table></div>
  </template>
  <p class="intro">{{L('Công thức và phép thế số nằm trong thuyết minh ở mục 07.4.','Equations and substitutions are in the calculation report, Section 07.4.')}}</p>
 </section>
</template>
<style scoped>
.input-warning{margin:12px 0;padding:10px 14px;border-left:4px solid #b36b00;background:#fff6e5;color:#6b4200;font-size:13px;line-height:1.6;list-style:none}
.input-warning p{margin:0}.input-warning button{margin-left:6px;cursor:pointer}
.auto-strength{margin:18px 0;padding:17px;border:1px solid #b3d0df;border-radius:10px;background:#f8fbfd}
.auto-strength h4{font-size:18px;color:#1e4867;margin:0 0 10px}
.auto-strength h5{font-size:15px;margin:18px 0 10px;color:#315c7d}
.intro{font-size:13px;color:#526d80;line-height:1.65}
.inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:15px 0}
.inputs label{display:flex;flex-direction:column;gap:5px;color:#45647b;font-size:13px}
.inputs input:not([type=checkbox]){width:100%;box-sizing:border-box;min-height:39px;padding:8px;border:1px solid #aec7d8;border-radius:6px;background:white;font-size:15px}
.inputs label.check{flex-direction:row;align-items:center;line-height:1.5}.inputs .wide{grid-column:1/-1}
.auto-strength table{width:100%;border-collapse:collapse;font-size:13px}
.auto-strength td,.auto-strength th{padding:10px 8px;border-bottom:1px solid #dae5ed;text-align:right}
.auto-strength td:first-child,.auto-strength th:first-child{text-align:left}
.result-scroll{overflow-x:auto}.auto-strength .check-results td:last-child,.auto-strength .check-results th:last-child{text-align:left}.check-results td small{display:block;font-size:11px;line-height:1.5;color:#5c7285}
.preset-note{display:flex;flex-direction:column;gap:6px;align-items:flex-start}.preset-note button{padding:7px 12px;border:1px solid #b5cedf;border-radius:7px;background:#f0f5f9;color:#224461;cursor:pointer}.preset-note small{font-size:12px;line-height:1.6;color:#5c7285}
.embossment-type{display:flex;flex-direction:column;gap:5px;color:#45647b;font-size:13px}
.bearing-notes{margin:12px 0;padding:10px 14px;border-left:4px solid #c98a1b;border-radius:6px;background:#fff8ea;color:#4d3a14;font-size:13px;line-height:1.6}.bearing-notes ul{margin:4px 0 0;padding-left:20px}.bearing-notes .short{color:#b4232c;font-weight:600}
.caution{font-size:12px;color:#875f27;line-height:1.6;margin:10px 0}
.profile-source{grid-column:1/-1;font-size:13px;line-height:1.65;padding:12px;background:#eaf3fa;color:#315b7c;border-radius:7px}
.resistance-readout{display:flex;flex-direction:column;gap:5px;border:1px solid #dae7f0;background:#eef5fa;border-radius:7px;padding:11px;min-width:0}
.resistance-readout small{font-size:12px;color:#51738c}
.resistance-readout strong{font-size:19px;font-variant-numeric:tabular-nums;color:#244968}
.resistance-readout span{font-size:11px;line-height:1.5;color:#698194}
.verified-resistance-details{grid-column:1/-1;border:1px solid #d6e5ee;border-radius:8px;padding:10px;background:white}
.verified-resistance-details summary{cursor:pointer;font-weight:650;font-size:13px;color:#315a75}
.support-design-card{border:1px solid #d5e3ee;border-radius:8px;padding:13px;margin:12px 0;background:#f9fcff}
.support-design-card h5{margin-top:0}
.copy-rebar-btn{padding:9px 13px;border:1px solid #abc3d6;color:#214768;background:#ecf4fa;border-radius:7px;font-size:13px;cursor:pointer}
.auto-strength select{width:100%;min-height:40px;border:1px solid #aec7d8;border-radius:6px;background:white;color:#244866;padding:8px;font-size:14px}
.service-material-card{border:1px solid #bfd5e5;border-radius:9px;padding:16px;background:#f4f9fc;margin:16px 0}
.service-material-card h5{margin:0 0 12px;font-size:16px;color:#111}
.service-material-card .inputs label,.service-material-card .inputs select,.service-material-card .inputs input{color:#111}
.service-material-card .inputs input[readonly]{background:#e9eff3;cursor:default}
.service-material-card .resistance-readout strong{font-size:16px;color:#111}
.service-material-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(300px,1fr);gap:17px;align-items:start}
.service-material-fields{min-width:0}
.service-material-fields h6{font-size:15px;color:#1b374b;margin:12px 0 9px;border-bottom:1px solid #d5e2eb;padding-bottom:6px}
.service-material-fields .inputs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.service-material-fields label{min-width:0;font-size:13px;line-height:1.5}
.service-material-fields .resistance-readout{grid-column:1/-1}
.cylinder-explanation{margin:14px 0;padding:11px 13px;border-radius:8px;border:1px solid #c7d9e8;background:white}
.cylinder-explanation summary{font-weight:700;font-size:13px;cursor:pointer;color:#234e71}
.cylinder-explanation p{font-size:13px;line-height:1.7;color:#2e4c61}
@media(max-width:950px){.service-material-layout{grid-template-columns:1fr}}
@media(max-width:540px){.service-material-fields .inputs{grid-template-columns:1fr}}
.k-guidance{border:1px solid #cfdee9;background:#f0f6fa;border-radius:8px;padding:12px 14px;color:#213e53;font-size:13px;line-height:1.65}
.k-guidance p{margin:7px 0}
</style>